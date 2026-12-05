import { Linking } from 'react-native';
import { getDownloadURL, ref } from 'firebase/storage';
import { storage } from './firebase';
import { assertSession, requireUser } from './session';
import { privateCallable, privateDocument } from './privateData';
import {
  validateExternalApplicationSession,
  type ExternalApplicationSession,
} from '../features/apply/domain';
export function getExternalApplicationSessionErrorMessage(error: unknown, fallback: string) {
  return /aborted|STALE_/.test(
    String((error as { code?: string })?.code || '') +
      String((error as { message?: string })?.message || ''),
  )
    ? 'Os dados foram alterados. Recarregue a candidatura e revise novamente.'
    : fallback;
}
export async function loadExternalApplicationSession(
  id: string,
): Promise<ExternalApplicationSession | null> {
  const uid = requireUser().uid;
  const value = await privateDocument('externalApplicationSessions', id);
  if (!value) return null;
  const validated = validateExternalApplicationSession(value, uid);
  if (!validated.success) throw new Error('INVALID_SESSION');
  return validated.data;
}
export async function startExternalApplicationSession(jobId: string) {
  const result = await privateCallable<{ sessionId: string }>('startExternalApplicationSession', {
    jobId,
  });
  return loadExternalApplicationSession(result.sessionId);
}
export async function markExternalApplicationSessionOpened(sessionId: string) {
  await privateCallable('markExternalApplicationSessionOpened', { sessionId });
  return loadExternalApplicationSession(sessionId);
}
export async function markExternalAnswerCopied(sessionId: string, answerId: string) {
  await privateCallable('markExternalAnswerCopied', { sessionId, answerId });
}
export async function toggleExternalSessionTarget(
  sessionId: string,
  targetType: string,
  targetId: string,
  completed: boolean,
) {
  await privateCallable('toggleExternalSessionTarget', {
    sessionId,
    targetType,
    targetId,
    completed,
  });
  return loadExternalApplicationSession(sessionId);
}
export async function completeExternalApplicationSession(
  sessionId: string,
  outcome: string,
  options: { failureReason?: string } = {},
) {
  await privateCallable('completeExternalApplicationSession', {
    sessionId,
    outcome,
    ...(options.failureReason ? { failureReason: options.failureReason } : {}),
  });
  return loadExternalApplicationSession(sessionId);
}
export async function openSessionResume(session: ExternalApplicationSession) {
  const uid = requireUser().uid;
  const path = session.resumeStoragePath;
  if (!path || !path.startsWith(`users/${uid}/`)) throw new Error('RESUME_UNAVAILABLE');
  const url = await getDownloadURL(ref(storage!, path));
  assertSession(uid);
  await Linking.openURL(url);
}
