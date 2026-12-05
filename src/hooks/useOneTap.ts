import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { privateCallable } from '../services/privateData';
import type { AnswerMemory, EmailReceipt, EmailReview } from '../features/apply/oneTap';
export const DEMO_APPLY_KEY = 'hirly:demo:email:v1';
type History = { receipts: EmailReceipt[]; memory: AnswerMemory };
const empty: History = { receipts: [], memory: [] };
let demoWrites: Promise<unknown> = Promise.resolve();
export function useOneTap(uid: string, demo: boolean) {
  const owner = demo ? 'demo' : uid;
  const active = useRef(owner);
  active.current = owner;
  const [snapshot, setSnapshot] = useState({ owner: '', ...empty });
  const [ready, setReady] = useState(false),
    [historyError, setHistoryError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let current = true;
    setReady(false);
    setHistoryError('');
    setSnapshot({ owner, ...empty });
    const fail = () => {
      if (current) {
        setHistoryError('Histórico indisponível. Confira a conexão e atualize.');
        setReady(false);
      }
    };
    if (demo) {
      void AsyncStorage.getItem(DEMO_APPLY_KEY)
        .then((raw) => {
          const data = raw ? JSON.parse(raw) : empty;
          if (current) {
            setSnapshot({
              owner,
              receipts: Array.isArray(data.receipts) ? data.receipts : [],
              memory: Array.isArray(data.memory) ? data.memory : [],
            });
            setReady(true);
          }
        })
        .catch(fail);
      return () => {
        current = false;
      };
    }
    if (!uid || !db) return;
    let receiptsLoaded = false,
      memoryLoaded = false;
    const stops = [
      onSnapshot(
        collection(db, 'users', uid, 'emailApplicationProjections'),
        (s) => {
          if (current) {
            setSnapshot((p) => ({
              ...p,
              owner,
              receipts: s.docs.map((d) => d.data() as EmailReceipt),
            }));
            receiptsLoaded = true;
            setReady(memoryLoaded);
          }
        },
        fail,
      ),
      onSnapshot(
        query(collection(db, 'users', uid, 'approvedAnswers'), where('channel', '==', 'oneTap')),
        (s) => {
          if (current) {
            setSnapshot((p) => ({
              ...p,
              owner,
              memory: s.docs
                .filter((d) => d.id.startsWith('email-'))
                .map((d) => d.data() as AnswerMemory[number]),
            }));
            memoryLoaded = true;
            setReady(receiptsLoaded);
          }
        },
        fail,
      ),
    ];
    return () => {
      current = false;
      stops.forEach((stop) => stop());
    };
  }, [uid, demo, owner, reload]);
  async function submit(
    jobId: string,
    review: EmailReview,
    answers: string[],
    remember: boolean[],
  ) {
    if (active.current !== owner || !ready || snapshot.owner !== owner)
      throw new Error('Histórico indisponível.');
    if (!demo)
      return privateCallable<EmailReceipt>('submitOneTap', {
        jobId,
        review,
        answers,
        remember,
        retryOf:
          snapshot.receipts.find((r) => r.jobId === jobId && r.state === 'retryable')?.attemptId ||
          null,
      });
    const write = async () => {
      if (active.current !== owner) throw new Error('Sessão encerrada.');
      const current = await AsyncStorage.getItem(DEMO_APPLY_KEY);
      const old: History = current ? JSON.parse(current) : empty;
      const existing = old.receipts.find((r) => r.jobId === jobId);
      if (existing) return existing;
      const receipt: EmailReceipt = {
        jobId,
        title: review.title,
        company: review.company,
        attemptId: 'demo-' + jobId,
        state: 'demo',
        createdAtMs: Date.now(),
      };
      const memory = old.memory.filter((a) => !review.questions.includes(a.question));
      review.questions.forEach((question, i) => {
        if (remember[i]) memory.push({ question, answer: answers[i] });
      });
      const next = { receipts: [receipt, ...old.receipts], memory };
      if (active.current !== owner) throw new Error('Sessão encerrada.');
      await AsyncStorage.setItem(DEMO_APPLY_KEY, JSON.stringify(next));
      if (active.current === owner) setSnapshot({ owner, ...next });
      return receipt;
    };
    const result = demoWrites.then(write);
    demoWrites = result.catch(() => undefined);
    return result;
  }
  return {
    ...(snapshot.owner === owner ? snapshot : empty),
    ready: snapshot.owner === owner && ready,
    historyError,
    reload: () => setReload((n) => n + 1),
    submit,
  };
}
