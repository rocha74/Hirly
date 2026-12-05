import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import type { UserProfile } from '../types';
import { normalizeUserProfile } from '../utils/storedData';
interface AuthValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  profileMissing: boolean;
  onboardingState: 'complete' | 'needs_onboarding';
  refreshProfile(): Promise<void>;
}
export const AuthContext = createContext<AuthValue | null>(null);
export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null),
    [profile, setProfile] = useState<UserProfile | null>(null),
    [loading, setLoading] = useState(!!auth),
    [profileLoading, setProfileLoading] = useState(false),
    [profileError, setProfileError] = useState<string | null>(null),
    [profileMissing, setProfileMissing] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    if (!auth) return;
    let stopProfile: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, (next) => {
      const current = ++generation.current;
      stopProfile?.();
      setUser(next);
      setProfile(null);
      setProfileError(null);
      setProfileMissing(false);
      setLoading(false);
      setProfileLoading(!!next);
      if (!next) return;
      stopProfile = onSnapshot(
        doc(db!, 'users', next.uid),
        (snapshot) => {
          if (current !== generation.current || auth?.currentUser?.uid !== next.uid) return;
          setProfile(snapshot.exists() ? normalizeUserProfile(next.uid, snapshot.data()) : null);
          setProfileMissing(!snapshot.exists());
          setProfileLoading(false);
          setProfileError(null);
        },
        () => {
          if (current === generation.current) {
            setProfileLoading(false);
            setProfileError('Não foi possível carregar o perfil.');
          }
        },
      );
    });
    return () => {
      generation.current++;
      stopProfile?.();
      stopAuth();
    };
  }, []);
  const refreshProfile = useCallback(async () => {
    const uid = auth?.currentUser?.uid;
    const current = generation.current;
    if (!uid) return;
    try {
      const snapshot = await getDoc(doc(db!, 'users', uid));
      if (current === generation.current && auth?.currentUser?.uid === uid) {
        setProfile(snapshot.exists() ? normalizeUserProfile(uid, snapshot.data()) : null);
        setProfileMissing(!snapshot.exists());
        setProfileError(null);
      }
    } catch (error) {
      if (current !== generation.current || auth?.currentUser?.uid !== uid) return;
      if (/permission-denied|unauthenticated/.test(String((error as { code?: string }).code)))
        setProfileError('Acesso ao perfil bloqueado. Entre novamente.');
      throw new Error('PROFILE_REFRESH_FAILED');
    }
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        profileLoading,
        profileError,
        profileMissing,
        refreshProfile,
        onboardingState: profile?.onboardingCompleted ? 'complete' : 'needs_onboarding',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
