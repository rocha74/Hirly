const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { submitEmail, deliverEmail, advance, reviewFor } = require('../../functions/emailApply');
const { loadPdf, handleEvent } = require('../../functions/emailTransport');
const { getStorage } = require('firebase-admin/storage');
const { PDFDocument } = require('pdf-lib');
const { createHmac, randomUUID } = require('node:crypto');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('LOCAL_EMULATOR_REQUIRED');
const app = initializeApp({ projectId: 'demo-hirly-rules' }, 'one-tap-' + process.pid),
  firestore = getFirestore(app);
after(() => deleteApp(app));
test('versioned Storage Emulator PDF reaches transport with exact bytes and reply address', async () => {
  if (!process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw Error('LOCAL_STORAGE_REQUIRED');
  const f = await fixture(),
    packet = f.request.data.review,
    bucket = getStorage(app).bucket('demo-hirly-rules.appspot.com');
  const file = bucket.file(packet.path),
    pdf = await PDFDocument.create();
  pdf.addPage();
  const bytes = Buffer.from(await pdf.save());
  await file.save(bytes, { resumable: false, metadata: { contentType: 'application/pdf' } });
  try {
    const [meta] = await file.getMetadata();
    packet.generation = meta.generation;
    await f.owner.update({ 'cv.storageGeneration': meta.generation });
    const a = await f.submit(f.request);
    let received;
    await deliverEmail({
      ...f.deps,
      readPdf: loadPdf(bucket, async (b) => assert.deepEqual(b, bytes)),
      send: async (p, b) => {
        received = { bytes: b, email: p.email };
        return { id: 'storage-fixture' };
      },
    })(f.uid, a.attemptId);
    assert.deepEqual(received, { bytes, email: f.request.auth.token.email });
  } finally {
    await file.delete({ ignoreNotFound: true });
  }
});
async function fixture() {
  const uid = randomUUID(),
    jobId = randomUUID(),
    email = 'p@example.invalid',
    now = Date.now();
  const owner = firestore.doc('users/' + uid),
    jobRef = firestore.doc('jobs/' + jobId);
  const profile = {
    name: 'Candidata',
    termsAccepted: true,
    termsVersion: '2026-12-05',
    privacyVersion: '2026-12-05',
    cv: { fileName: 'cv.pdf', storagePath: 'users/' + uid + '/cv/cv.pdf', storageGeneration: '42' },
  };
  const job = {
    title: 'Estágio',
    company: 'Empresa',
    applyUrl: 'https://example.invalid/vaga',
    isActive: true,
    status: 'live',
    verificationStatus: 'verified',
    curationStatus: 'approved',
    lastVerifiedAt: now,
    emailApply: {
      verified: true,
      to: 'hr-' + jobId + '@example.invalid',
      questions: ['Qual horário?'],
    },
  };
  await Promise.all([owner.set(profile), jobRef.set(job)]);
  const request = {
    auth: { uid, token: { email, email_verified: true } },
    data: {
      jobId,
      review: reviewFor(job, profile, email, uid, now),
      answers: ['Manhã'],
      remember: [true],
    },
  };
  const deps = {
    firestore,
    settings: () => ({ allows: () => true }),
    readPdf: async () => Buffer.from('synthetic'),
    verifyIdentity: async () => {},
  };
  return {
    uid,
    jobId,
    owner,
    jobRef,
    request,
    deps,
    submit: submitEmail(deps),
    receipt: owner.collection('emailApplicationProjections').doc(jobId),
  };
}
test('concurrent approvals, competing workers and signed events produce one delivery history', async () => {
  const f = await fixture(),
    [a, b] = await Promise.all([f.submit(f.request), f.submit(f.request)]);
  assert.equal(a.attemptId, b.attemptId);
  assert.equal((await f.owner.collection('approvedAnswers').get()).size, 1);
  let sent = 0;
  const worker = deliverEmail({
    ...f.deps,
    send: async () => {
      sent++;
      return { id: 'provider-id' };
    },
  });
  await Promise.all([worker(f.uid, a.attemptId), worker(f.uid, a.attemptId)]);
  assert.equal(sent, 1);
  const secret = Buffer.from('local fixture'),
    now = String(Math.floor(Date.now() / 1000));
  async function event(type) {
    const rawBody = Buffer.from(
      JSON.stringify({
        type,
        data: { email_id: 'provider-id', tags: { hirly_attempt: a.attemptId } },
      }),
    );
    const signature = createHmac('sha256', secret)
      .update('msg.' + now + '.')
      .update(rawBody)
      .digest('base64');
    await handleEvent({ firestore, secret: () => 'whsec_' + secret.toString('base64') })(
      {
        method: 'POST',
        rawBody,
        headers: { 'svix-id': 'msg', 'svix-timestamp': now, 'svix-signature': 'v1,' + signature },
      },
      { sendStatus: (code) => assert.equal(code, 204) },
    );
  }
  await event('email.delivered');
  await event('email.sent');
  await event('email.delivered');
  assert.equal((await f.receipt.get()).data().state, 'delivered');
  assert.equal((await f.submit(f.request)).state, 'delivered');
});
test('timeout after dispatch never replays; later acceptance can reconcile by attempt', async () => {
  const f = await fixture(),
    a = await f.submit(f.request);
  let count = 0;
  const worker = deliverEmail({
    ...f.deps,
    send: async () => {
      count++;
      throw Error('timeout');
    },
  });
  await worker(f.uid, a.attemptId);
  await worker(f.uid, a.attemptId);
  assert.equal(count, 1);
  assert.equal((await f.submit(f.request)).state, 'verifying');
  assert.equal(
    await advance({
      firestore,
      uid: f.uid,
      id: a.attemptId,
      state: 'delivered',
      providerId: 'recovered',
    }),
    true,
  );
});
test('changed CV before delivery and stale approval cannot transmit or requeue silently', async () => {
  const f = await fixture(),
    a = await f.submit(f.request);
  let sends = 0;
  await f.owner.update({ 'cv.storageGeneration': '43' });
  await deliverEmail({
    ...f.deps,
    send: async () => {
      sends++;
    },
  })(f.uid, a.attemptId);
  assert.equal((await f.submit(f.request)).state, 'retryable');
  assert.equal(sends, 0);
  f.request.data.retryOf = a.attemptId;
  await assert.rejects(f.submit(f.request), /mudou/);
  f.request.data.review.generation = '43';
  const retry = await f.submit(f.request);
  assert.notEqual(retry.attemptId, a.attemptId);
});
test('auth, manual receipt, stale destination and deletion fence block submissions', async () => {
  const f = await fixture(),
    bad = { ...f.request, auth: { ...f.request.auth, token: { email_verified: false } } };
  await assert.rejects(f.submit(bad), /Confirme/);
  await assert.rejects(
    f.submit({
      ...f.request,
      data: {
        ...f.request.data,
        review: { ...f.request.data.review, to: 'other@example.invalid' },
      },
    }),
    /mudou/,
  );
  const manual = f.owner.collection('applications').doc(f.jobId);
  await manual.set({ confirmedByUser: true });
  await assert.rejects(f.submit(f.request), /registrou/);
  await manual.delete();
  await firestore.doc('accountLifecycle/' + f.uid).set({ state: 'deleting' });
  await assert.rejects(f.submit(f.request), /ACCOUNT_UNAVAILABLE/);
});
