import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { requireUser, assertSession } from './session';
import type { Job } from '../types';
export const toApplicationJobSnapshot = (job: Job) => ({
  jobId: job.id,
  title: job.title,
  company: job.company,
  location: job.location,
  applyUrl: job.applyUrl,
});
export async function isApplicationConfirmed(job: Job | { jobId: string }) {
  const uid = requireUser().uid;
  const snapshot = await getDoc(
    doc(db!, 'users', uid, 'applications', 'jobId' in job ? job.jobId : job.id),
  );
  assertSession(uid);
  return snapshot.exists();
}
export async function confirmApplication(
  job: ReturnType<typeof toApplicationJobSnapshot>,
  applicationSource: string,
) {
  const uid = requireUser().uid;
  await runTransaction(db!, async (tx) => {
    const target = doc(db!, 'users', uid, 'applications', job.jobId);
    const current = await tx.get(target);
    assertSession(uid);
    if (!current.exists())
      tx.set(target, {
        ...job,
        applicationSource,
        status: 'applied',
        confirmedByUser: true,
        appliedAt: serverTimestamp(),
        snapshotAt: serverTimestamp(),
      });
  });
  assertSession(uid);
}
