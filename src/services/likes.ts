import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { requireUser, assertSession } from './session';
import type { Job } from '../types';
export async function likeJob(job: Job, saved = true) {
  const uid = requireUser().uid;
  const target = doc(db!, 'users', uid, 'likes', job.id);
  if (saved)
    await setDoc(target, {
      jobId: job.id,
      createdAt: serverTimestamp(),
      job: {
        title: job.title,
        company: job.company,
        location: job.location,
        applyUrl: job.applyUrl,
      },
    });
  else await deleteDoc(target);
  assertSession(uid);
}
