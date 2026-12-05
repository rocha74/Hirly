import AsyncStorage from '@react-native-async-storage/async-storage';
import { assertSession, requireUser } from './session';
export const CV_NUDGE_DELAY_MS = 20000;
export async function claimCvNudge() {
  const uid = requireUser().uid;
  const key = `hirly:cv-nudge:${uid}`;
  const last = Number(await AsyncStorage.getItem(key));
  assertSession(uid);
  if (last && Date.now() - last < 14 * 86400000) return false;
  await AsyncStorage.setItem(key, String(Date.now()));
  assertSession(uid);
  return true;
}
