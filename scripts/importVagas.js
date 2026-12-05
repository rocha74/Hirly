#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const requireFromFunctions = createRequire(path.join(__dirname, '../functions/package.json'));
const admin = requireFromFunctions('firebase-admin');
const {
  prepareImportedJob,
  stableJobId,
} = require('../functions/shared/jobPipeline');

const args = process.argv.slice(2);
const input = args.find((value) => !value.startsWith('--'));
const dryRun = args.includes('--dry-run');

if (!input) {
  console.error('Uso: node scripts/importVagas.js <arquivo.json> [--dry-run]');
  process.exit(1);
}
if (args.some((value) => value === '--replace' || value === '--force-live')) {
  console.error('As opções --replace e --force-live foram removidas por segurança.');
  process.exit(1);
}

const file = path.resolve(input);
if (!fs.existsSync(file)) {
  console.error(`Arquivo não encontrado: ${file}`);
  process.exit(1);
}

const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
const jobs = Array.isArray(parsed) ? parsed : [parsed];
const fingerprint = (job) => crypto
  .createHash('sha256')
  .update(JSON.stringify(job, Object.keys(job).sort()))
  .digest('hex');

const main = async () => {
  if (dryRun) {
    for (const raw of jobs) {
      const prepared = prepareImportedJob(raw);
      console.log(`${stableJobId(prepared)} | ${prepared.curationStatus} | ${prepared.qualityScore}`);
    }
    console.log(`Dry-run concluído: ${jobs.length} registro(s), nenhuma escrita.`);
    return;
  }

  if (admin.apps.length === 0) {
    admin.initializeApp({ credential: admin.credential.applicationDefault() });
  }
  const db = admin.firestore();
  let created = 0;
  let unchanged = 0;
  let changed = 0;

  for (const raw of jobs) {
    const prepared = prepareImportedJob(raw);
    const id = stableJobId(prepared);
    const ref = db.collection('jobs').doc(id);
    const snapshot = await ref.get();
    const previous = snapshot.exists ? snapshot.data() : null;
    const importFingerprint = fingerprint(raw);

    if (previous && previous.importFingerprint === importFingerprint) {
      unchanged += 1;
      await ref.set({ lastImportedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      continue;
    }

    const changedExisting = previous != null;
    const document = {
      ...prepared,
      importFingerprint,
      importedAt: previous?.importedAt ?? admin.firestore.FieldValue.serverTimestamp(),
      lastImportedAt: admin.firestore.FieldValue.serverTimestamp(),
      ...(changedExisting ? {
        verificationStatus: 'needs_review',
        reviewedAt: admin.firestore.FieldValue.delete(),
        reviewedBy: admin.firestore.FieldValue.delete(),
        status: 'draft',
        isActive: false,
      } : {}),
      ...(previous?.createdAt ? {} : { createdAt: admin.firestore.FieldValue.serverTimestamp() }),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    await ref.set(document, { merge: true });
    if (changedExisting) changed += 1;
    else created += 1;
  }

  console.log(`Importação concluída: ${created} criada(s), ${unchanged} inalterada(s), ${changed} alterada(s) para revisão.`);
};

main().catch((error) => {
  console.error(`Importação falhou: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
  process.exitCode = 1;
});
