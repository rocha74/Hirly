'use strict';
const { safeUrl } = require('./jobPipeline');
const FAILURE_REASONS = new Set([
  'broken_link',
  'expired_job',
  'login_required',
  'unexpected_question',
  'site_error',
  'missing_document',
  'abandoned',
  'other',
]);
const safeExternalUrl = (value) => safeUrl(value)?.toString() || null;
const resumeStoragePathForPackage = (p, profile) => {
  const approved = p.resumeStoragePath || p.resumeSnapshot?.storagePath || null;
  const current = profile.cv?.storagePath || null;
  if (approved && approved !== current) throw new Error('STALE_RESUME');
  return approved;
};
const createExternalApplicationSession = ({
  applicationPackage: p,
  job,
  profile,
  nowTimestamp,
}) => {
  const url = safeExternalUrl(job.applyUrl);
  if (!url) throw new Error('INVALID_EXTERNAL_URL');
  const fields = [];
  for (const [id, label] of [
    ['name', 'Nome'],
    ['email', 'E-mail'],
    ['phone', 'Telefone'],
    ['course', 'Curso'],
    ['university', 'Instituição'],
  ]) {
    if (profile[id])
      fields.push({
        id,
        label,
        value: String(profile[id]),
        source: 'candidate_profile',
        confirmed: true,
        sensitive: ['email', 'phone'].includes(id),
      });
  }
  return {
    id: `${job.id}:${p.revision}`,
    candidateId: p.candidateId,
    jobId: job.id,
    packageId: p.id,
    packageRevision: p.revision,
    externalUrl: url,
    resumeId: p.recommendedResumeId || null,
    resumeStoragePath: resumeStoragePathForPackage(p, profile),
    adapterId: 'generic_form',
    adapterMode: 'manual_assist',
    status: 'created',
    startedAt: nowTimestamp,
    createdAt: nowTimestamp,
    updatedAt: nowTimestamp,
    completedAt: null,
    lastOpenedAt: null,
    copiedAnswers: [],
    pendingFields: [],
    completedFieldIds: [],
    preparedFields: fields,
    checklist: [
      {
        id: 'open_external_site',
        label: 'Abrir o site da empresa',
        completed: false,
        required: true,
      },
      ...(p.resumeStoragePath
        ? [
            {
              id: 'attach_resume',
              label: 'Anexar currículo no site',
              completed: false,
              required: false,
            },
          ]
        : []),
    ],
    userConfirmation: 'pending',
    errors: [],
    failureReason: null,
    failureDetail: null,
    jobSnapshot: { title: job.title, company: job.company, location: job.location, applyUrl: url },
    schemaVersion: '2026-07-31',
  };
};
const markSessionOpened = (session, now) => ({
  ...session,
  status: 'in_progress',
  lastOpenedAt: now,
  updatedAt: now,
});
const markAnswerCopied = (session, answerId, now) => ({
  ...session,
  copiedAnswers: [
    ...session.copiedAnswers.filter((item) => item.answerId !== answerId),
    { answerId, copiedAt: now },
  ],
  updatedAt: now,
});
const toggleSessionTarget = (session, type, id, completed, now) => {
  if (type === 'field') {
    if (!session.preparedFields.some((field) => field.id === id))
      throw new Error('TARGET_NOT_FOUND');
    return {
      ...session,
      completedFieldIds: completed
        ? [...new Set([...session.completedFieldIds, id])]
        : session.completedFieldIds.filter((value) => value !== id),
      updatedAt: now,
    };
  }
  if (!session.checklist.some((item) => item.id === id)) throw new Error('TARGET_NOT_FOUND');
  return {
    ...session,
    checklist: session.checklist.map((item) => (item.id === id ? { ...item, completed } : item)),
    updatedAt: now,
  };
};
const completeExternalSession = (session, outcome, reason, detail, now) => ({
  ...session,
  status:
    outcome === 'submitted'
      ? 'completed'
      : outcome === 'failed'
        ? 'failed'
        : 'awaiting_confirmation',
  userConfirmation:
    outcome === 'submitted' ? 'submitted' : outcome === 'failed' ? 'not_submitted' : 'pending',
  failureReason: reason || null,
  failureDetail: detail || null,
  completedAt: outcome === 'remind_later' ? null : now,
  updatedAt: now,
});
module.exports = {
  FAILURE_REASONS,
  safeExternalUrl,
  resumeStoragePathForPackage,
  createExternalApplicationSession,
  markSessionOpened,
  markAnswerCopied,
  toggleSessionTarget,
  completeExternalSession,
};
