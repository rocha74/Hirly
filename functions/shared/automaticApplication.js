'use strict';
// Data contracts only. There is deliberately no transport or ATS integration.
const { createHash } = require('node:crypto');
const { canonical } = require('./applicationPackage');
const APPLICATION_DELIVERY_MODES = ['official_api', 'manual_assist'];
const APPLICATION_SUBMISSION_STATES = ['created', 'submitting', 'submitted', 'unknown', 'failed'];
const SCHEMA_VERSION = '2026-09-09';
const hash = (value) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');
const createProviderApplicationForm = (input) => ({
  ...input,
  schemaVersion: SCHEMA_VERSION,
  fingerprint: hash(input),
});
const createApplicationConsent = (input) => ({
  ...input,
  schemaVersion: SCHEMA_VERSION,
  fingerprint: hash(input),
});
const createApplicationSubmissionAttempt = ({ id, consent, createdAt }) => ({
  id,
  candidateId: consent.candidateId,
  jobId: consent.jobId,
  company: consent.company,
  destinationUrl: consent.destinationUrl,
  providerId: consent.providerId,
  providerJobId: consent.providerJobId,
  mode: consent.mode,
  state: 'created',
  consentId: consent.id,
  consentFingerprint: consent.fingerprint,
  packageId: consent.packageId,
  packageRevision: consent.packageRevision,
  payloadFingerprint: consent.payloadFingerprint,
  idempotencyKey: hash({ consentId: consent.id, fingerprint: consent.fingerprint }),
  attemptCount: 0,
  confirmationSource: null,
  providerReference: null,
  requiresReconciliation: false,
  createdAt,
  updatedAt: createdAt,
  submittedAt: null,
  schemaVersion: SCHEMA_VERSION,
});
const projectApplicationSubmission = (attempt, consent) => ({
  id: attempt.id,
  candidateId: attempt.candidateId,
  jobId: attempt.jobId,
  company: consent?.company || attempt.company || '',
  mode: attempt.mode,
  state: attempt.state,
  confirmationSource: attempt.confirmationSource,
  providerReference: attempt.providerReference,
  requiresReconciliation: attempt.state === 'unknown',
  createdAt: attempt.createdAt,
  updatedAt: attempt.updatedAt,
  submittedAt: attempt.submittedAt || null,
  schemaVersion: SCHEMA_VERSION,
});
const mapLegacyExternalSessionToSubmissionAttempt = (session, now) => ({
  id: `legacy-${session.id}`.slice(0, 160),
  candidateId: session.candidateId,
  jobId: session.jobId,
  packageId: session.packageId,
  packageRevision: session.packageRevision || null,
  company: session.jobSnapshot?.company || '',
  mode: 'manual_assist',
  state:
    session.status === 'completed' && session.userConfirmation === 'submitted'
      ? 'submitted'
      : session.status === 'failed'
        ? 'failed'
        : 'created',
  consentId: null,
  confirmationSource:
    session.status === 'completed' && session.userConfirmation === 'submitted' ? 'candidate' : null,
  providerReference: null,
  requiresReconciliation: false,
  createdAt: session.startedAt || now,
  updatedAt: session.updatedAt || now,
  submittedAt: session.completedAt || null,
  schemaVersion: SCHEMA_VERSION,
});
module.exports = {
  APPLICATION_DELIVERY_MODES,
  APPLICATION_SUBMISSION_STATES,
  SCHEMA_VERSION,
  createProviderApplicationForm,
  createApplicationConsent,
  createApplicationSubmissionAttempt,
  projectApplicationSubmission,
  mapLegacyExternalSessionToSubmissionAttempt,
};
