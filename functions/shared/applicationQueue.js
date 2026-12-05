'use strict';
const { timestampMillis } = require('./jobPipeline');
const applicationQueuePriorityRank = (value) =>
  ({ low: 1, medium: 2, high: 3, urgent: 4 })[value] || 1;
const bulkApprovalBlockers = (item, applicationPackage, nowMs = Date.now()) => {
  const reasons = [];
  if (!applicationPackage || !item) return ['not_found'];
  if (timestampMillis(item.expiresAt) != null && timestampMillis(item.expiresAt) <= nowMs)
    reasons.push('expired');
  if (!['prepared', 'needs_information', 'deferred', 'failed'].includes(item.status))
    reasons.push('invalid_status');
  if (item.packageRevision != null && item.packageRevision !== applicationPackage.revision)
    reasons.push('stale_package');
  if (
    applicationPackage.pendingInformation?.some((value) => value.blocking) ||
    applicationPackage.warnings?.some((value) => value.blocking)
  )
    reasons.push('pending_information');
  if (
    applicationPackage.risks?.some(
      (value) => value.blocking || (value.requiresConfirmation && !value.confirmed),
    ) ||
    applicationPackage.missingRequirements?.some((value) => value.eliminatory)
  )
    reasons.push('blocking_risk');
  const contents = [
    applicationPackage.jobSummary,
    applicationPackage.pitch,
    applicationPackage.coverLetter,
    applicationPackage.adaptedResume,
    ...(applicationPackage.answers || []),
  ].filter(Boolean);
  if (contents.some((value) => value.confidence === 'low')) reasons.push('low_confidence');
  if (
    (applicationPackage.answers || []).some(
      (value) => value.sensitive && (value.generated || !value.reviewed || !value.approved),
    )
  )
    reasons.push('sensitive_answer_unconfirmed');
  return reasons;
};
const evaluateBulkApproval = ({ jobIds, entries, nowMs }) => {
  const unique = [...new Set(jobIds)];
  const approvedIds = [];
  const blocked = [];
  for (const jobId of unique) {
    const entry = entries.get(jobId);
    const reasons = bulkApprovalBlockers(entry?.queueItem, entry?.applicationPackage, nowMs);
    if (reasons.length) blocked.push({ jobId, reasons });
    else approvedIds.push(jobId);
  }
  return { approvedIds, blocked, duplicateCount: jobIds.length - unique.length };
};
const projectApplicationQueueItem = ({
  applicationPackage: p,
  job,
  recommendation,
  existing,
  nowTimestamp,
  nowMs = Date.now(),
}) => {
  const expiresAt = job.applicationDeadline || job.expiresAt || existing?.expiresAt || null;
  const expired = timestampMillis(expiresAt) != null && timestampMillis(expiresAt) <= nowMs;
  const status = expired
    ? 'expired'
    : {
        package_ready: 'prepared',
        package_approved: 'approved',
        package_needs_information: 'needs_information',
        package_generating: 'needs_information',
      }[p.status] || p.status;
  const priority = p.matchScore >= 80 ? 'high' : p.matchScore >= 55 ? 'medium' : 'low';
  return {
    id: p.jobId,
    packageId: p.id,
    jobId: p.jobId,
    candidateId: p.candidateId,
    status,
    priority,
    priorityRank: applicationQueuePriorityRank(priority),
    packageRevision: p.revision,
    matchScore: p.matchScore,
    reason: recommendation?.reason || 'Confira a vaga e os materiais preparados.',
    pendingCount: p.pendingInformation?.filter((item) => item.blocking).length || 0,
    estimatedCompletionMinutes: 8,
    candidateDecision: p.approvedRevision === p.revision ? 'approved' : 'pending',
    rejectionReason: existing?.rejectionReason || null,
    expiresAt,
    approvedAt: p.approvedAt || null,
    submittedAt: existing?.submittedAt || null,
    createdAt: existing?.createdAt || nowTimestamp,
    updatedAt: nowTimestamp,
    jobSnapshot: Object.fromEntries(
      ['title', 'company', 'location', 'applyUrl', 'companyLogoUrl'].map((key) => [
        key,
        job[key] || null,
      ]),
    ),
    schemaVersion: '2026-07-31',
  };
};
module.exports = {
  timestampMillis,
  applicationQueuePriorityRank,
  bulkApprovalBlockers,
  evaluateBulkApproval,
  projectApplicationQueueItem,
};
