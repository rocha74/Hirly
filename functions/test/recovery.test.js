const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PDFDocument } = require('pdf-lib');
const { accountFirestore } = require('../shared/accountLifecycle');
const { isJobDiscoverable, prepareImportedJob } = require('../shared/jobPipeline');
const { validatePdf } = require('../shared/pdfValidation');
const { generateApplicationPackage } = require('../shared/applicationPackage');
const { assertApplyJourneyTransition } = require('../shared/applyJourneyState');
test('a delayed backend write is refused after deletion begins', async () => {
  let state = 'active', written = false;
  const raw = { doc: path => ({ path }), runTransaction: async action => action({ get: async () => ({ exists: true, data: () => ({ state }) }), set: () => { written = true; } }) };
  const db = accountFirestore(raw, 'alice'); const target = db.doc('users/alice/private/x');
  state = 'deleting'; await assert.rejects(target.set({ secret: 'private' }), /ACCOUNT_UNAVAILABLE/); assert.equal(written, false);
});
test('imported historical jobs remain inactive and cannot enter feed', () => {
  const job = prepareImportedJob({ title: 'Old position', applyUrl: 'https://example.test/apply' });
  assert.equal(job.isActive, false); assert.equal(isJobDiscoverable(job), false);
});
test('a malformed PDF is rejected and a normal PDF is structurally checked', async () => {
  await assert.rejects(validatePdf(Buffer.from('not a pdf')));
  const pdf = await PDFDocument.create(); pdf.addPage(); const bytes = await pdf.save();
  const result = await validatePdf(bytes); assert.equal(result.pageCount, 1); assert.equal(result.sha256.length, 64);
});
test('prepared package never creates a submitted or approved application', async () => {
  const p = await generateApplicationPackage({ candidateId: 'alice', job: { id: 'job', title: 'Intern', company: 'Example', requiredSkills: ['SQL'] }, profile: { skills: ['Excel'] } });
  assert.equal(p.approvedRevision, null); assert.equal(p.status, 'package_ready'); assert.equal(p.matchedRequirements.length, 0); assert.equal(p.answers.length, 0);
});
test('external submission requires explicit candidate confirmation', () => {
  assert.throws(() => assertApplyJourneyTransition('external_pending', 'submitted'), /EXPLICIT_CONFIRMATION_REQUIRED/);
  assert.equal(assertApplyJourneyTransition('external_pending', 'submitted', { explicitConfirmation: true }), true);
});
