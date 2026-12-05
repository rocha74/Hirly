import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import { assertSession, requireUser, isOfflineError } from './session';
export async function privateDocument(group: string, id: string) {
  const uid = requireUser().uid;
  const target = doc(db!, 'users', uid, group, id);
  let snapshot;
  try {
    snapshot = await getDoc(target);
  } catch (error) {
    assertSession(uid);
    if (!isOfflineError(error)) throw error;
    snapshot = await getDocFromCache(target);
  }
  assertSession(uid);
  return snapshot.exists() ? { ...snapshot.data(), id } : null;
}
export async function privateCollection(group: string) {
  const uid = requireUser().uid;
  const target = collection(db!, 'users', uid, group);
  let snapshot;
  let cache = false;
  try {
    snapshot = await getDocs(target);
  } catch (error) {
    assertSession(uid);
    if (!isOfflineError(error)) throw error;
    snapshot = await getDocsFromCache(target);
    cache = true;
  }
  assertSession(uid);
  return {
    items: snapshot.docs.map((item) => ({ ...item.data(), id: item.id })),
    source: cache || snapshot.metadata?.fromCache ? ('cache' as const) : ('server' as const),
  };
}
export async function privateCallable<T = Record<string, unknown>>(
  name: string,
  payload: Record<string, unknown>,
) {
  const uid = requireUser().uid;
  const response = await httpsCallable(functions!, name)(payload);
  assertSession(uid);
  return response.data as T;
}
