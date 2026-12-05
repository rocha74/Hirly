import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '../services/firebase';
import { normalizeInitialNavigationUrl, parseDeepLink } from '../utils/deepLinks';
import { parsePendingJobLink } from '../utils/deepLinkRouting';
import { isJobDiscoverable } from '../utils/jobs';
import { useAuth } from './useAuth';
import type { Job } from '../types';
import { normalizeJob } from '../utils/storedData';
const KEY = 'hirly:pending-job-link';
export function useIncomingJobLink(onJob: (job: Job) => void, onError: (message: string) => void) {
  const { user, profile } = useAuth();
  const [pendingId, setPendingId] = useState<string | null>(null),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const receive = (value: string | null) => {
      if (!value || !normalizeInitialNavigationUrl(value) || /^exps?:/.test(value)) return false;
      const link = parseDeepLink(value);
      if (link.type === 'invalid') {
        onError('Este link de vaga não é válido. Você pode continuar pelo feed.');
        return false;
      }
      setPendingId(link.jobId);
      void AsyncStorage.setItem(
        KEY,
        JSON.stringify({ jobId: link.jobId, savedAt: Date.now() }),
      ).catch(() => undefined);
      return true;
    };
    void Promise.all([Linking.getInitialURL(), AsyncStorage.getItem(KEY)])
      .then(([initial, stored]) => {
        if (alive && !receive(initial)) setPendingId(parsePendingJobLink(stored));
      })
      .catch(() => undefined);
    const listener = Linking.addEventListener('url', (event) => {
      if (alive) receive(event.url);
    });
    return () => {
      alive = false;
      listener.remove();
    };
  }, [onError]);
  useEffect(() => {
    const uid = user?.uid;
    if (!uid || !profile?.onboardingCompleted || !pendingId || !functions || !db) return;
    let active = true;
    void (async () => {
      try {
        const response = await httpsCallable(functions, 'resolveJobLink')({ jobId: pendingId });
        if (!active || auth?.currentUser?.uid !== uid) return;
        if ((response.data as { status?: string }).status !== 'available') {
          onError('Esta vaga não está mais disponível. Você pode buscar outras oportunidades.');
          setPendingId(null);
          await AsyncStorage.removeItem(KEY);
          return;
        }
        const snapshot = await getDoc(doc(db!, 'jobs', pendingId));
        if (!active || auth?.currentUser?.uid !== uid) return;
        const job = normalizeJob(pendingId, snapshot.data());
        if (!snapshot.exists() || !isJobDiscoverable(job)) throw new Error('JOB_UNAVAILABLE');
        onJob(job);
        setPendingId(null);
        await AsyncStorage.removeItem(KEY);
      } catch {
        if (active && auth?.currentUser?.uid === uid)
          onError(
            'Não foi possível abrir a vaga compartilhada. Tente novamente quando estiver conectado.',
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.uid, profile?.onboardingCompleted, pendingId, attempt, onJob, onError]);
  return { pendingId, retry: useCallback(() => setAttempt((value) => value + 1), []) };
}
