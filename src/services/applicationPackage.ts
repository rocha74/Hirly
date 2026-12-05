import { privateCallable, privateCollection, privateDocument } from './privateData';
import { assertSession, requireUser } from './session';
import {
  hydrateStoredApplicationPackage,
  validateApplicationPackage,
  type ApplicationPackage,
  type ApplicationAnswer,
} from '../features/apply/domain';
export async function loadApplicationPackage(jobId: string): Promise<ApplicationPackage | null> {
  const uid = requireUser().uid;
  const [metadata, answers] = await Promise.all([
    privateDocument('applicationPackages', jobId),
    privateCollection(`applicationPackages/${jobId}/answers`),
  ]);
  assertSession(uid);
  if (!metadata) return null;
  const value = hydrateStoredApplicationPackage(metadata, answers.items as ApplicationAnswer[]);
  if (!validateApplicationPackage(value, uid).success) throw new Error('INVALID_PACKAGE');
  return value;
}
export async function prepareApplicationPackage(jobId: string) {
  const uid = requireUser().uid;
  await privateCallable('prepareApplicationPackage', { jobId });
  assertSession(uid);
  return loadApplicationPackage(jobId);
}
export async function approveApplicationPackage(jobId: string, expectedRevision: number) {
  await privateCallable('approveApplicationPackage', { jobId, expectedRevision });
  return loadApplicationPackage(jobId);
}
export async function updateApplicationPackageContent(
  jobId: string,
  target: string,
  value: string,
  expectedRevision: number,
  answerId?: string,
) {
  await privateCallable('updateApplicationPackageContent', {
    jobId,
    target,
    value,
    expectedRevision,
    ...(answerId ? { answerId } : {}),
  });
  return loadApplicationPackage(jobId);
}
export const rejectApplicationPackage = (jobId: string, reason = 'candidate_decision') =>
  privateCallable('rejectApplicationPackage', { jobId, reason });
