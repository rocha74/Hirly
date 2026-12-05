import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { privateCallable } from './privateData';
import { assertSession, requireUser } from './session';
import type { Job } from '../types';
async function record(job: Job, field: string) {
  const uid = requireUser().uid;
  await setDoc(
    doc(db!, 'users', uid, 'interactions', job.id),
    { jobId: job.id, [field]: serverTimestamp(), lastActionAt: serverTimestamp() },
    { merge: true },
  );
  assertSession(uid);
}
export const recordApplyOpened = (job: Job, _source?: string) => record(job, 'applyOpenedAt');
export const passJob = (job: Job) => record(job, 'passedAt');
export const recordJobImpression = (job: Job) => record(job, 'viewedAt');
export const reportJob = (jobId: string, reason: string, details = '') =>
  privateCallable('reportJob', { jobId, reason, details });
