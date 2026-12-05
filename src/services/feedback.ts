import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from './firebase';
import { assertSession, requireUser } from './session';
const actions = new Map<string, number>();
export function recordFeedbackEligibleAction() {
  const uid = requireUser().uid;
  actions.set(uid, Math.min(20, (actions.get(uid) || 0) + 1));
}
export async function sendFeedback(rating: number, text: string) {
  const uid = requireUser().uid;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || text.length > 1000)
    throw new Error('INVALID_FEEDBACK');
  await addDoc(collection(db!, 'feedback'), {
    uid,
    rating,
    text,
    category: 'other',
    sourceScreen: 'profile',
    allowContact: false,
    appVersion: '1.0.0-recovery',
    platform: Platform.OS,
    status: 'new',
    createdAt: serverTimestamp(),
  });
  assertSession(uid);
}
