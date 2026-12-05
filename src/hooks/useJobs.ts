import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from './useAuth';
import { isJobDiscoverable } from '../utils/jobs';
import type { Job } from '../types';
import { normalizeJob } from '../utils/storedData';
export function useJobs() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]),
    [loading, setLoading] = useState(false),
    [loadingMore, setLoadingMore] = useState(false),
    [error, setError] = useState<string | null>(null),
    [refreshError, setRefreshError] = useState<string | null>(null),
    [loadMoreError, setLoadMoreError] = useState<string | null>(null),
    [endReached, setEndReached] = useState(false);
  const cursor = useRef<QueryDocumentSnapshot | null>(null),
    request = useRef(0),
    owner = useRef(user?.uid),
    locked = useRef(false);
  owner.current = user?.uid;
  const load = useCallback(
    async (more: boolean) => {
      const uid = user?.uid;
      if (!uid || !db || locked.current) return;
      const generation = ++request.current;
      locked.current = true;
      if (more) {
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setLoading(true);
        setError(null);
        setRefreshError(null);
      }
      try {
        const constraints = [
          where('isActive', '==', true),
          where('status', '==', 'live'),
          where('verificationStatus', '==', 'verified'),
          where('curationStatus', '==', 'approved'),
          orderBy('createdAt', 'desc'),
          ...(more && cursor.current ? [startAfter(cursor.current)] : []),
          limit(30),
        ];
        const snapshot = await getDocs(query(collection(db, 'jobs'), ...constraints));
        if (generation !== request.current || owner.current !== uid) return;
        cursor.current = snapshot.docs.at(-1) || null;
        setEndReached(snapshot.size < 30);
        const next = snapshot.docs
          .map((item) => normalizeJob(item.id, item.data()))
          .filter((job) => isJobDiscoverable(job));
        setJobs((previous) =>
          more ? [...new Map([...previous, ...next].map((job) => [job.id, job])).values()] : next,
        );
      } catch {
        if (generation !== request.current || owner.current !== uid) return;
        const message = 'Não foi possível carregar as vagas. Tente novamente.';
        if (more) setLoadMoreError(message);
        else {
          setError(message);
          setRefreshError(message);
        }
      } finally {
        if (generation === request.current) {
          locked.current = false;
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [user?.uid],
  );
  useEffect(() => {
    request.current++;
    locked.current = false;
    cursor.current = null;
    setJobs([]);
    setEndReached(false);
    setLoading(false);
    setError(null);
    setLoadMoreError(null);
    if (user) void load(false);
    return () => {
      request.current++;
    };
  }, [load, user?.uid]);
  return {
    jobs,
    loading,
    loadingMore,
    error,
    refreshError,
    loadMoreError,
    endReached,
    refetch: () => load(false),
    loadMore: () => load(true),
  };
}
