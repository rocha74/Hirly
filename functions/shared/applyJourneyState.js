'use strict';
const { HttpsError } = require('firebase-functions/v2/https');
const { timestampMillis } = require('./jobPipeline');
const packageState = (value) =>
  ({
    package_approved: 'approved',
    ready_for_review: 'package_ready',
    needs_information: 'package_needs_information',
    generating: 'package_generating',
  })[value] ||
  value ||
  'discovered';
const deriveApplyJourneyState = ({
  application,
  externalSession,
  queueItem,
  applicationPackage,
  recommendation,
  expiresAt,
  nowMs = Date.now(),
} = {}) => {
  if (
    application ||
    externalSession?.userConfirmation === 'submitted' ||
    queueItem?.status === 'submitted' ||
    applicationPackage?.status === 'submitted'
  )
    return 'submitted';
  const expiry = timestampMillis(expiresAt || queueItem?.expiresAt);
  if (expiry != null && expiry <= nowMs) return 'expired';
  if (queueItem?.status === 'rejected' || applicationPackage?.status === 'rejected')
    return 'rejected';
  if (externalSession)
    return (
      {
        created: 'external_pending',
        awaiting_confirmation: 'external_pending',
        in_progress: 'external_in_progress',
        failed: 'failed',
        abandoned: 'failed',
      }[externalSession.status] || 'external_pending'
    );
  if (queueItem && !['deferred', 'prepared', 'needs_information'].includes(queueItem.status))
    return packageState(queueItem.status);
  if (applicationPackage) return packageState(applicationPackage.status);
  return recommendation ? 'shortlisted' : 'discovered';
};
const transitions = {
  discovered: ['shortlisted', 'package_generating', 'rejected', 'expired'],
  shortlisted: ['package_generating', 'rejected', 'expired'],
  package_generating: ['package_needs_information', 'package_ready', 'failed', 'expired'],
  package_needs_information: ['package_generating', 'package_ready', 'rejected', 'expired'],
  package_ready: [
    'package_generating',
    'package_ready',
    'package_needs_information',
    'approved',
    'rejected',
    'expired',
  ],
  approved: [
    'external_pending',
    'package_generating',
    'package_ready',
    'package_needs_information',
    'rejected',
    'expired',
  ],
  external_pending: ['external_pending', 'external_in_progress', 'submitted', 'failed', 'expired'],
  external_in_progress: ['external_pending', 'external_in_progress', 'submitted', 'failed'],
  failed: [
    'package_generating',
    'package_ready',
    'package_needs_information',
    'approved',
    'external_pending',
    'rejected',
    'expired',
  ],
};
const assertApplyJourneyTransition = (from, to, options = {}) => {
  const current = packageState(from);
  const next = packageState(to);
  const expiry = timestampMillis(options.expiresAt);
  if (
    expiry != null &&
    expiry <= (options.nowMs || Date.now()) &&
    !['expired', 'submitted'].includes(next)
  )
    throw new HttpsError('failed-precondition', 'JOB_EXPIRED');
  if (current === next && ['submitted', 'rejected', 'expired'].includes(current)) return true;
  if (!transitions[current]?.includes(next))
    throw new HttpsError('failed-precondition', 'INVALID_JOURNEY_TRANSITION');
  if (next === 'submitted' && options.explicitConfirmation !== true)
    throw new HttpsError('failed-precondition', 'EXPLICIT_CONFIRMATION_REQUIRED');
  if (
    next === 'approved' &&
    options.packageRevision != null &&
    options.packageRevision !== options.approvedRevision
  )
    throw new HttpsError('aborted', 'STALE_PACKAGE');
  return true;
};
module.exports = { packageState, deriveApplyJourneyState, assertApplyJourneyTransition };
