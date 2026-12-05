import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { assertSession, requireUser } from './session';
import { TERMS_VERSION, PRIVACY_VERSION } from '../constants/legal';
export async function createMissingProfile(name: string, accepted: boolean) {
  const user = requireUser();
  if (!accepted || name.trim().length < 2) throw new Error('PROFILE_INPUT_REQUIRED');
  await runTransaction(db!, async (transaction) => {
    const target = doc(db!, 'users', user.uid);
    const existing = await transaction.get(target);
    assertSession(user.uid);
    if (existing.exists()) return;
    transaction.set(target, {
      uid: user.uid,
      name: name.trim().slice(0, 200),
      email: user.email || '',
      skills: [],
      interests: [],
      areas: [],
      preferredModes: [],
      onboardingCompleted: false,
      termsAccepted: true,
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      consentAcceptedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
  });
  assertSession(user.uid);
}
