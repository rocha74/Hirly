import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { assertSession, requireUser } from './session';
import {
  documentError,
  removeDocument,
  uploadDocument,
  type DocumentInput,
} from './documentUpload';
import type { CVMetadata } from '../types';
const busy = new Set<string>();
export async function uploadCV(input: DocumentInput) {
  const uid = requireUser().uid;
  if (busy.has(uid)) throw documentError('upload_in_progress');
  busy.add(uid);
  let uploaded: CVMetadata | null = null;
  try {
    uploaded = await uploadDocument(input, 'cv');
    assertSession(uid);
    let previous: string | null = null;
    await runTransaction(db!, async (transaction) => {
      const target = doc(db!, 'users', uid);
      const current = await transaction.get(target);
      assertSession(uid);
      previous = current.data()?.cv?.storagePath || null;
      transaction.update(target, { cv: uploaded, cvUploaded: true });
    });
    const result = uploaded;
    uploaded = null;
    if (previous && previous !== result.storagePath)
      await removeDocument(previous).catch(() => undefined);
    assertSession(uid);
    return result;
  } catch (error) {
    if (uploaded) await removeDocument(uploaded.storagePath).catch(() => undefined);
    throw error;
  } finally {
    busy.delete(uid);
  }
}
export async function deleteCV() {
  const uid = requireUser().uid;
  if (busy.has(uid)) throw documentError('upload_in_progress');
  busy.add(uid);
  try {
    const target = doc(db!, 'users', uid);
    const snapshot = await getDoc(target);
    assertSession(uid);
    const path = snapshot.data()?.cv?.storagePath;
    if (!path) return;
    await removeDocument(path);
    await runTransaction(db!, async (transaction) => {
      const current = await transaction.get(target);
      assertSession(uid);
      if (current.data()?.cv?.storagePath === path)
        transaction.update(target, { cv: null, cvUploaded: false });
    });
  } catch {
    throw documentError('delete');
  } finally {
    busy.delete(uid);
  }
}
