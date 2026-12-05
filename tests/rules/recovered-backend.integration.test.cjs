const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { PDFDocument } = require('pdf-lib');
const { withActiveAccount } = require('../../functions/shared/accountLifecycle');
const {
  createPrepareApplicationPackageHandler,
  createApproveApplicationPackageHandler,
} = require('../../functions/applicationPackages');
const {
  createStartExternalApplicationSessionHandler,
  createMarkExternalApplicationSessionOpenedHandler,
  createCompleteExternalApplicationSessionHandler,
} = require('../../functions/externalApplicationSessions');
const { createValidateUploadedDocumentHandler } = require('../../functions/documentSecurity');

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST)
  throw new Error('LOCAL_EMULATORS_REQUIRED');
const projectId = 'demo-hirly-rules';
const app = initializeApp(
  { projectId, storageBucket: `${projectId}.appspot.com` },
  `recovery-backend-${process.pid}`,
);
const firestore = getFirestore(app),
  bucket = getStorage(app).bucket();
const logger = { info() {}, warn() {}, error() {} };
const now = Date.now();
const dependencies = {
  firestore,
  logger,
  now: () => now,
  timestampFromMillis: Timestamp.fromMillis,
};
const request = (uid, data) => ({
  auth: { uid, token: { auth_time: Math.floor(now / 1000) } },
  data,
});
after(async () => deleteApp(app));

test('backend persiste preparação, aprovação, sessão e confirmação sem enviar a empresa', async () => {
  const uid = `recovery-journey-${process.pid}`,
    jobId = `recovery-job-${process.pid}`;
  await firestore
    .doc(`users/${uid}`)
    .set({
      uid,
      name: 'Pessoa sintética',
      email: 'test@example.invalid',
      course: 'Administração',
      skills: ['Excel'],
      area: 'Finanças & Contabilidade',
      preferredModes: ['Remoto'],
      opportunityType: 'Internship',
      preferredCity: 'São Paulo',
    });
  await firestore
    .doc(`jobs/${jobId}`)
    .set({
      title: 'Estágio sintético em finanças',
      company: 'Empresa fictícia',
      applyUrl: 'https://example.invalid/jobs/test',
      sourceUrl: 'https://example.invalid/jobs/test',
      location: 'Remoto',
      type: 'Remoto',
      workMode: 'Remoto',
      contractType: 'Estágio',
      area: 'Finanças & Contabilidade',
      description: 'Fixture de teste sem envio externo.',
      requiredSkills: ['Excel'],
      differentials: [],
      benefits: [],
      createdAt: Timestamp.fromMillis(now),
      publishedAt: Timestamp.fromMillis(now),
      lastVerifiedAt: Timestamp.fromMillis(now),
      expiresAt: Timestamp.fromMillis(now + 86400000),
      isActive: true,
      status: 'live',
      verificationStatus: 'verified',
      curationStatus: 'approved',
    });
  try {
    await withActiveAccount(createPrepareApplicationPackageHandler)(dependencies)(
      request(uid, { jobId }),
    );
    let saved = (await firestore.doc(`users/${uid}/applicationPackages/${jobId}`).get()).data();
    assert.equal(saved.status, 'package_ready');
    assert.equal(saved.approvedRevision, null);
    assert.equal((await firestore.doc(`users/${uid}/applications/${jobId}`).get()).exists, false);
    await withActiveAccount(createApproveApplicationPackageHandler)(dependencies)(
      request(uid, { jobId, expectedRevision: saved.revision }),
    );
    saved = (await firestore.doc(`users/${uid}/applicationPackages/${jobId}`).get()).data();
    assert.equal(saved.status, 'package_approved');
    const session = await withActiveAccount(createStartExternalApplicationSessionHandler)(
      dependencies,
    )(request(uid, { jobId }));
    assert.equal((await firestore.doc(`users/${uid}/applications/${jobId}`).get()).exists, false);
    await withActiveAccount(createMarkExternalApplicationSessionOpenedHandler)(dependencies)(
      request(uid, { sessionId: session.sessionId }),
    );
    assert.equal((await firestore.doc(`users/${uid}/applications/${jobId}`).get()).exists, false);
    await withActiveAccount(createCompleteExternalApplicationSessionHandler)(dependencies)(
      request(uid, { sessionId: session.sessionId, outcome: 'submitted' }),
    );
    const application = (await firestore.doc(`users/${uid}/applications/${jobId}`).get()).data();
    assert.equal(application.confirmedByUser, true);
    assert.equal(application.status, 'applied');
    const duplicate = await withActiveAccount(createCompleteExternalApplicationSessionHandler)(
      dependencies,
    )(request(uid, { sessionId: session.sessionId, outcome: 'submitted' }));
    assert.equal(duplicate.duplicate, true);
  } finally {
    await firestore.recursiveDelete(firestore.doc(`users/${uid}`));
    await firestore.doc(`jobs/${jobId}`).delete();
  }
});

test('transação real bloqueia escrita tardia após tombstone de exclusão', async () => {
  const uid = `recovery-fence-${process.pid}`;
  let release, started;
  const entered = new Promise((resolve) => {
    started = resolve;
  });
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  const handler = withActiveAccount(({ firestore: scoped }) => async () => {
    started();
    await barrier;
    await scoped.doc(`users/${uid}/events/late`).set({ kind: 'synthetic' });
  })({ firestore });
  const pending = handler(request(uid, {}));
  await entered;
  await firestore.doc(`accountLifecycle/${uid}`).set({ state: 'deleting' });
  release();
  try {
    await assert.rejects(pending, (error) => error.code === 'failed-precondition');
    assert.equal((await firestore.doc(`users/${uid}/events/late`).get()).exists, false);
  } finally {
    await firestore.doc(`accountLifecycle/${uid}`).delete();
  }
});

test('validação de PDF lê a geração real do Storage Emulator e grava hash', async () => {
  const uid = `recovery-pdf-${process.pid}`,
    storagePath = `users/${uid}/cv/test-document.pdf`;
  const pdf = await PDFDocument.create();
  pdf.addPage();
  await bucket
    .file(storagePath)
    .save(Buffer.from(await pdf.save()), {
      resumable: false,
      metadata: { contentType: 'application/pdf' },
    });
  try {
    const response = await createValidateUploadedDocumentHandler({ firestore, bucket })(
      request(uid, { storagePath }),
    );
    assert.equal(response.valid, true);
    assert.match(response.sha256, /^[a-f0-9]{64}$/);
    assert.match(response.storageGeneration, /^\d+$/);
    assert.equal((await firestore.collection(`users/${uid}/documentValidations`).get()).size, 1);
  } finally {
    await bucket.file(storagePath).delete({ ignoreNotFound: true });
    await firestore.recursiveDelete(firestore.doc(`users/${uid}`));
  }
});
