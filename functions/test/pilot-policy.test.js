const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createAiFeatureHandler } = require('../ai/handler');
const dependencies = () => ({
  firestore: { collection: () => ({ add: async () => undefined }) },
  logger: { info() {}, warn() {} },
  apiKey: () => {
    throw new Error('SECRET_MUST_NOT_BE_READ');
  },
  enabledFeatures: () => '',
  fetchImpl: async () => {
    throw new Error('NETWORK_MUST_NOT_BE_CALLED');
  },
  requireVerifiedEmail: true,
});
test('pilot AI refuses unverified accounts before reading secrets or sending data', async () => {
  await assert.rejects(
    createAiFeatureHandler(dependencies())({
      auth: { uid: 'alice', token: { email_verified: false } },
      data: {},
    }),
    (error) =>
      error.code === 'permission-denied' && error.message === 'AI_EMAIL_VERIFICATION_REQUIRED',
  );
});
test('pilot AI stays disabled until features are explicitly configured', async () => {
  const job = {
    id: 'job-1',
    title: 'Estágio',
    company: 'Empresa',
    type: 'Remoto',
    contractType: 'Estágio',
    location: 'Remoto',
    area: 'Dados',
    description: 'Fixture.',
    salary: '',
    skills: [],
    requiredSkills: [],
    differentials: [],
    benefits: [],
  };
  await assert.rejects(
    createAiFeatureHandler(dependencies())({
      auth: { uid: 'alice', token: { email_verified: true } },
      data: { feature: 'job_summary', schemaVersion: '1', payload: { job, regenerate: false } },
    }),
    (error) => error.code === 'failed-precondition' && error.message === 'AI_FEATURE_DISABLED',
  );
});
