import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from './useAuth';
const empty = () => ({
  passedIds: new Set<string>(),
  explicitlyRejectedIds: new Set<string>(),
  likedIds: new Set<string>(),
  appliedIds: new Set<string>(),
  recentlyViewedIds: new Set<string>(),
  lastViewedAtById: new Map<string, unknown>(),
});
export function useFeedInteractions() {
  const { user } = useAuth();
  const [state, setState] = useState(empty),
    [loading, setLoading] = useState(true),
    [error, setError] = useState<string | null>(null),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(empty());
    setError(null);
    setLoading(!!user);
    if (!user || !db) return;
    const received = new Set<string>();
    const records: Record<string, { id: string; value: Record<string, unknown> }[]> = {};
    const stops = ['interactions', 'likes', 'applications'].map((group) =>
      onSnapshot(
        collection(db!, 'users', user.uid, group),
        (snapshot) => {
          if (!alive) return;
          received.add(group);
          records[group] = snapshot.docs.map((item) => ({ id: item.id, value: item.data() }));
          const next = empty();
          for (const item of records.interactions || []) {
            if (item.value.passedAt) next.passedIds.add(item.id);
            if (item.value.rejectedAt) next.explicitlyRejectedIds.add(item.id);
            if (item.value.viewedAt) {
              next.recentlyViewedIds.add(item.id);
              next.lastViewedAtById.set(item.id, item.value.viewedAt);
            }
          }
          // The authoritative collections supersede legacy interaction timestamps.
          for (const item of records.likes || []) next.likedIds.add(item.id);
          for (const item of records.applications || []) next.appliedIds.add(item.id);
          setState(next);
          setLoading(received.size !== 3);
        },
        () => {
          if (alive) {
            setLoading(false);
            setError('Não foi possível atualizar as interações.');
          }
        },
      ),
    );
    return () => {
      alive = false;
      stops.forEach((stop) => stop());
    };
  }, [user?.uid, attempt]);
  return { ...state, loading, error, retry: () => setAttempt((value) => value + 1) };
}
