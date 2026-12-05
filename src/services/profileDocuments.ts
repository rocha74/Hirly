import { doc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { assertSession, requireUser } from './session';
import {
  documentError,
  removeDocument,
  uploadDocument,
  type DocumentInput,
} from './documentUpload';
import type { CVMetadata } from '../types';
export type ProfileDocument = CVMetadata & { id: string };
export async function uploadProfileDocument(input: DocumentInput, _screenCount = 0) {
  const uid = requireUser().uid;
  let result: ProfileDocument | null = null;
  try {
    result = await uploadDocument(input, 'attachments');
    const next = result;
    await runTransaction(db!, async (transaction) => {
      const target = doc(db!, 'users', uid);
      const snapshot = await transaction.get(target);
      assertSession(uid);
      const current: ProfileDocument[] = snapshot.data()?.supportingDocuments || [];
      if (current.length >= 5) throw documentError('limit');
      transaction.update(target, { supportingDocuments: [...current, next] });
    });
    return result;
  } catch (error) {
    if (result) await removeDocument(result.storagePath).catch(() => undefined);
    if ((error as { code?: string }).code === 'limit') throw error;
    throw documentError('upload');
  }
}
export async function deleteProfileDocument(document: ProfileDocument) {
  const uid = requireUser().uid;
  try {
    await removeDocument(document.storagePath);
    await runTransaction(db!, async (transaction) => {
      const target = doc(db!, 'users', uid);
      const snapshot = await transaction.get(target);
      assertSession(uid);
      transaction.update(target, {
        supportingDocuments: (snapshot.data()?.supportingDocuments || []).filter(
          (item: ProfileDocument) =>
            item.id !== document.id || item.storagePath !== document.storagePath,
        ),
      });
    });
  } catch {
    throw documentError('delete');
  }
}
