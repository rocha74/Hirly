import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { httpsCallable } from 'firebase/functions';
import { deleteObject, ref, uploadBytes } from 'firebase/storage';
import { auth, functions, storage } from './firebase';
import { assertSession, requireUser } from './session';
import type { CVMetadata } from '../types';
export interface DocumentInput {
  uri: string;
  fileName: string;
  sizeBytes: number;
  contentType?: string;
}
export const documentError = (code: string) => Object.assign(new Error(code), { code });
export async function removeDocument(path: string) {
  const uid = requireUser().uid;
  if (!path.startsWith(`users/${uid}/`)) throw documentError('permission_denied');
  if (!storage) throw documentError('configuration');
  try {
    await deleteObject(ref(storage, path));
  } catch (error) {
    if ((error as { code?: string }).code !== 'storage/object-not-found') throw error;
  }
  assertSession(uid);
}
export async function uploadDocument(
  input: DocumentInput,
  kind: 'cv' | 'attachments',
): Promise<CVMetadata & { id: string }> {
  const user = requireUser();
  if (
    (input.contentType && input.contentType !== 'application/pdf') ||
    !/\.pdf$/i.test(input.fileName)
  )
    throw documentError('invalid_type');
  if (!input.sizeBytes || input.sizeBytes > 10 * 1024 * 1024) throw documentError('invalid_size');
  if (!storage) throw documentError('configuration');
  const bucket = storage.app.options.storageBucket;
  if (!bucket) throw documentError('configuration');
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const storagePath = `users/${user.uid}/${kind}/${id}.pdf`;
  let uploaded = false;
  try {
    const token = await user.getIdToken();
    assertSession(user.uid);
    if (Platform.OS === 'web') {
      const response = await fetch(input.uri);
      const blob = await response.blob();
      assertSession(user.uid);
      await uploadBytes(ref(storage, storagePath), blob, { contentType: 'application/pdf' });
    } else {
      const response = await fetch(
        `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?name=${encodeURIComponent(storagePath)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Firebase ${token}`,
            'X-Goog-Upload-Protocol': 'resumable',
            'X-Goog-Upload-Command': 'start',
            'X-Goog-Upload-Header-Content-Length': String(input.sizeBytes),
            'X-Goog-Upload-Header-Content-Type': 'application/pdf',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: storagePath, contentType: 'application/pdf' }),
        },
      );
      assertSession(user.uid);
      if (!response.ok)
        throw documentError(response.status === 403 ? 'permission_denied' : 'upload');
      const uploadUrl = response.headers.get('X-Goog-Upload-URL');
      // The session URL comes from the authenticated, fixed Storage endpoint,
      // never from document metadata or an arbitrary user-provided destination.
      const destination = uploadUrl ? new URL(uploadUrl) : null;
      if (
        !destination ||
        destination.protocol !== 'https:' ||
        destination.username ||
        destination.password
      )
        throw documentError('upload');
      const result = await FileSystem.uploadAsync(uploadUrl!, input.uri, {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          'X-Goog-Upload-Command': 'upload, finalize',
          'X-Goog-Upload-Offset': '0',
          'Content-Type': 'application/pdf',
        },
      });
      if (result.status < 200 || result.status >= 300) throw documentError('upload');
    }
    uploaded = true;
    assertSession(user.uid);
    const response = await httpsCallable(functions!, 'validateUploadedDocument')({ storagePath });
    assertSession(user.uid);
    const validation = response.data as { valid?: boolean; storageGeneration?: string };
    if (!validation.valid) throw documentError('invalid_file');
    return {
      id,
      storagePath,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      contentType: 'application/pdf',
      uploadedAt: Date.now(),
      ...(validation.storageGeneration ? { storageGeneration: validation.storageGeneration } : {}),
    };
  } catch (error) {
    if (uploaded && storage && user.uid === auth?.currentUser?.uid)
      await removeDocument(storagePath).catch(() => undefined);
    throw error;
  }
}
