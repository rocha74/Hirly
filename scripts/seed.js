#!/usr/bin/env node
'use strict';

const { createRequire } = require('node:module');
const path = require('node:path');

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Seed bloqueado: configure FIRESTORE_EMULATOR_HOST e use apenas o Emulator.');
  process.exit(1);
}

const requireFromFunctions = createRequire(path.join(__dirname, '../functions/package.json'));
const admin = requireFromFunctions('firebase-admin');
if (admin.apps.length === 0) admin.initializeApp({ projectId: 'demo-hirly-seed' });

const seed = async () => {
  const db = admin.firestore();
  await db.collection('devJobs').doc('example-internship').set({
    title: 'Vaga fictícia exclusiva do Emulator',
    company: 'Empresa de demonstração',
    status: 'draft',
    isActive: false,
    source: 'development_seed',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  console.log('Seed criado em devJobs no Emulator.');
};

seed().catch((error) => {
  console.error(`Seed falhou: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
  process.exitCode = 1;
});
