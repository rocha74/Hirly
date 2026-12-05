import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import type { UserProfile } from '../types';
import { callAiFeature } from './aiClient';
export type ExtractedCV = Partial<UserProfile> & {
  city?: string;
  state?: string;
  aiCanonical?: Record<string, unknown>;
  aiEvidence?: Record<string, unknown>;
};
export async function parseCVFromUri(uri: string, sizeBytes: number) {
  let documentBase64: string;
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    documentBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('PDF_READ_FAILED'));
      reader.readAsDataURL(blob);
    });
  } else
    documentBase64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  return callAiFeature<ExtractedCV>({
    feature: 'cv_parse',
    payload: { documentBase64, contentType: 'application/pdf', fileSizeBytes: sizeBytes },
  });
}
