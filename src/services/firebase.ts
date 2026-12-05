import { initializeApp, getApps } from 'firebase/app';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { getStorage } from 'firebase/storage';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const configuration = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
export const firebaseConfigured = Object.values(configuration).every((value) => value?.trim());
export const firebaseApp = firebaseConfigured ? getApps()[0] || initializeApp(configuration) : null;
function initializeSession(): Auth | null {
  if (!firebaseApp) return null;
  if (Platform.OS === 'web') return getAuth(firebaseApp);
  // Firebase exposes this export only through its React Native resolver.
  const nativePersistence = (
    FirebaseAuth as unknown as {
      getReactNativePersistence(store: typeof AsyncStorage): Persistence;
    }
  ).getReactNativePersistence;
  try {
    return initializeAuth(firebaseApp, { persistence: nativePersistence(AsyncStorage) });
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/already-initialized')
      return getAuth(firebaseApp);
    throw error;
  }
}
export const auth = initializeSession();
export const db = firebaseApp ? getFirestore(firebaseApp) : null;
export const functions = firebaseApp ? getFunctions(firebaseApp, 'us-central1') : null;
export const storage = firebaseApp ? getStorage(firebaseApp) : null;
