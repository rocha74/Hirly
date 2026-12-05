import { auth } from './firebase';
export function requireUser() {
  const user = auth?.currentUser;
  if (!user) throw Object.assign(new Error('LOGIN_REQUIRED'), { code: 'unauthenticated' });
  return user;
}
export function assertSession(uid: string) {
  if (auth?.currentUser?.uid !== uid)
    throw Object.assign(new Error('AUTH_SESSION_CHANGED'), { code: 'auth/session-changed' });
}
export const isOfflineError = (error: unknown) =>
  !!error &&
  typeof error === 'object' &&
  'code' in error &&
  [
    'unavailable',
    'deadline-exceeded',
    'firestore/unavailable',
    'firestore/deadline-exceeded',
  ].includes(String(error.code));
