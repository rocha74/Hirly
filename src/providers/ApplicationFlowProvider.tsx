import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Modal, Platform, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApplicationFlowContext } from '../contexts/ApplicationFlowContext';
import { useAuth } from '../hooks/useAuth';
import { auth } from '../services/firebase';
import {
  confirmApplication,
  isApplicationConfirmed,
  toApplicationJobSnapshot,
} from '../services/applications';
import { recordApplyOpened } from '../services/jobInteractions';
import { validateApplicationUrl } from '../services/externalApplication';
import {
  type PendingApplicationConfirmation,
  removePendingApplication,
  shouldShowConfirmationOnAppState,
  upsertPendingApplication,
} from '../services/applicationFlowState';
import { Button } from '../components/common/Button';
import { ui } from '../theme/styles';
import type { Job } from '../types';
export function ApplicationFlowProvider({ children }: React.PropsWithChildren) {
  const { user, onboardingState } = useAuth();
  const uid = user?.uid || '';
  const current = useRef(uid);
  current.current = uid;
  const queue = useRef<PendingApplicationConfirmation[]>([]);
  const [webPending, setWebPending] = useState<PendingApplicationConfirmation | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const active = (owner: string) => current.current === owner && auth?.currentUser?.uid === owner;
  const key = (owner: string) => `hirly:pending-applications:${owner}`;
  async function persist(owner: string, values: PendingApplicationConfirmation[]) {
    if (!active(owner)) return;
    await AsyncStorage.setItem(key(owner), JSON.stringify(values));
    if (active(owner)) queue.current = values;
  }
  async function finish(owner: string, item: PendingApplicationConfirmation, completed: boolean) {
    if (!active(owner)) return;
    setBusy(true);
    setError('');
    try {
      if (completed) await confirmApplication(item.job, item.applicationSource);
      if (!active(owner)) return;
      await persist(owner, removePendingApplication(queue.current, item.job.jobId));
      setWebPending(null);
    } catch {
      if (active(owner)) {
        setError('Não foi possível salvar sua confirmação. O lembrete foi mantido.');
        if (Platform.OS !== 'web')
          Alert.alert(
            'Não foi possível salvar',
            'Tente novamente mais tarde. O lembrete foi mantido.',
          );
      }
    } finally {
      setBusy(false);
    }
  }
  function prompt(owner: string, item: PendingApplicationConfirmation) {
    if (!active(owner)) return;
    if (Platform.OS === 'web') {
      setWebPending(item);
      return;
    }
    Alert.alert('Você concluiu a candidatura no site?', 'Abrir o site não confirma o envio.', [
      {
        text: 'Sim, me candidatei',
        onPress: () => {
          if (active(owner)) void finish(owner, item, true);
        },
      },
      {
        text: 'Ainda não',
        onPress: () => {
          if (active(owner)) void finish(owner, item, false);
        },
      },
      { text: 'Lembrar depois', style: 'cancel' },
    ]);
  }
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    queue.current = [];
    setWebPending(null);
    setError('');
    if (uid && onboardingState === 'complete')
      void AsyncStorage.getItem(key(uid))
        .then((raw) => {
          if (!live || !active(uid) || !raw) return;
          try {
            const parsed = JSON.parse(raw);
            queue.current = Array.isArray(parsed)
              ? parsed
                  .filter(
                    (item) =>
                      item?.job?.jobId &&
                      validateApplicationUrl(item.job.applyUrl) &&
                      Number.isFinite(item.openedAt),
                  )
                  .slice(0, 20)
              : [];
          } catch {
            queue.current = [];
          }
          if (queue.current.length) timer = setTimeout(() => prompt(uid, queue.current[0]), 350);
        })
        .catch(() => undefined);
    let previous: string = AppState.currentState;
    const listener = AppState.addEventListener('change', (next) => {
      if (shouldShowConfirmationOnAppState(previous, next, queue.current.length > 0) && active(uid))
        prompt(uid, queue.current[0]);
      previous = next;
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
      listener.remove();
    };
  }, [uid, onboardingState]);
  async function openApplication(job: Job, source: string): Promise<boolean> {
    const owner = uid;
    const url = validateApplicationUrl(job.applyUrl);
    if (!url || !active(owner)) return false;
    try {
      const confirmed = await isApplicationConfirmed(job);
      if (!active(owner)) return false;
      if (!(await Linking.canOpenURL(url)) || !active(owner)) return false;
      await recordApplyOpened(job, source);
      if (!active(owner)) return false;
      await Linking.openURL(url);
      if (!active(owner)) return false;
      if (!confirmed) {
        const item = {
          job: toApplicationJobSnapshot(job),
          applicationSource: source,
          openedAt: Date.now(),
        };
        await persist(owner, upsertPendingApplication(queue.current, item));
        if (Platform.OS === 'web') prompt(owner, item);
      }
      return true;
    } catch {
      return false;
    }
  }
  return (
    <ApplicationFlowContext.Provider value={{ openApplication }}>
      {children}
      <Modal transparent visible={!!webPending} onRequestClose={() => setWebPending(null)}>
        <View style={{ flex: 1, backgroundColor: '#000C', justifyContent: 'center', padding: 24 }}>
          <View style={ui.panel}>
            <Text style={ui.subtitle}>Você concluiu a candidatura no site?</Text>
            <Text style={ui.body}>
              Abrir o site não significa enviar. Só confirme depois de concluir o formulário.
            </Text>
            {!!error && <Text style={ui.error}>{error}</Text>}
            <Button
              label="Sim, me candidatei"
              disabled={busy}
              onPress={() => {
                if (webPending) void finish(uid, webPending, true);
              }}
            />
            <Button
              label="Ainda não"
              secondary
              disabled={busy}
              onPress={() => {
                if (webPending) void finish(uid, webPending, false);
              }}
            />
            <Button
              label="Lembrar depois"
              secondary
              disabled={busy}
              onPress={() => setWebPending(null)}
            />
          </View>
        </View>
      </Modal>
    </ApplicationFlowContext.Provider>
  );
}
