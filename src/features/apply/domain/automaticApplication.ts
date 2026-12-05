export const APPLICATION_DELIVERY_MODES = ['official_api', 'manual_assist'];
export const APPLICATION_SUBMISSION_STATES = [
  'created',
  'submitting',
  'submitted',
  'unknown',
  'failed',
];
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function validate(value: any, owner?: string, kind = 'attempt') {
  const issues: { path: string; code: string }[] = [];
  if (
    !value ||
    value.schemaVersion !== '2026-09-09' ||
    !value.id ||
    !value.candidateId ||
    (owner && value.candidateId !== owner)
  )
    issues.push({ path: 'candidateId', code: 'invariant' });
  if (kind === 'form' || kind === 'consent') {
    if (!hash(value?.fingerprint) || !/^https:\/\//.test(value?.destinationUrl || ''))
      issues.push({ path: 'fingerprint', code: 'invalid' });
  }
  if (
    kind === 'form' &&
    (!Array.isArray(value?.questions) || !Array.isArray(value?.requiredDocuments))
  )
    issues.push({ path: 'questions', code: 'invalid' });
  if (
    kind === 'consent' &&
    value?.mode === 'official_api' &&
    (!hash(value.packageFingerprint) ||
      !hash(value.payloadFingerprint) ||
      !hash(value.form?.fingerprint) ||
      !hash(value.resume?.contentFingerprint))
  )
    issues.push({ path: 'fingerprint', code: 'invariant' });
  if (kind === 'attempt' || kind === 'projection') {
    if (
      !APPLICATION_DELIVERY_MODES.includes(value?.mode) ||
      !APPLICATION_SUBMISSION_STATES.includes(value?.state)
    )
      issues.push({ path: 'state', code: 'invalid_enum' });
    if (value?.state === 'unknown' && value.requiresReconciliation !== true)
      issues.push({ path: 'requiresReconciliation', code: 'invariant' });
    if (
      value?.state === 'submitted' &&
      (value.mode === 'official_api'
        ? value.confirmationSource !== 'provider' || !value.providerReference
        : value.confirmationSource !== 'candidate')
    )
      issues.push({ path: 'confirmationSource', code: 'invariant' });
  }
  if (
    kind === 'projection' &&
    ['answers', 'resume', 'storagePath', 'payloadFingerprint', 'consentFingerprint'].some(
      (key) => key in (value || {}),
    )
  )
    issues.push({ path: '', code: 'private_data' });
  return issues.length
    ? { success: false as const, issues }
    : { success: true as const, data: value };
}
export const validateProviderApplicationForm = (value: unknown, owner?: string) =>
  validate(value, owner, 'form');
export const validateApplicationConsent = (value: unknown, owner?: string) =>
  validate(value, owner, 'consent');
export const validateApplicationSubmissionAttempt = (value: unknown, owner?: string) =>
  validate(value, owner, 'attempt');
export const validateApplicationSubmissionProjection = (value: unknown, owner?: string) =>
  validate(value, owner, 'projection');
export const mapLegacyExternalSessionToSubmissionAttempt = (session: any, now: unknown) => ({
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
  schemaVersion: '2026-09-09',
});
