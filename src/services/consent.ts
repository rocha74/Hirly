import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { requireUser, assertSession } from './session';
import { CV_AI_CONSENT_VERSION, CV_AI_PROVIDER } from '../constants/legal';
export async function recordCvAiConsent(granted: boolean) {
  const uid = requireUser().uid;
  await setDoc(
    doc(db!, 'users', uid),
    {
      cvAiConsentGranted: granted,
      cvAiConsentVersion: CV_AI_CONSENT_VERSION,
      cvAiConsentProvider: CV_AI_PROVIDER,
      cvAiConsentAt: serverTimestamp(),
    },
    { merge: true },
  );
  assertSession(uid);
}
