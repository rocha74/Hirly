import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '../../types';
import type { ApplicationPackage, ExternalApplicationSession } from '../../features/apply/domain';
import {
  selectExternalApplicationAdapter,
  externalDestinationLabel,
} from '../../features/apply/external';
import {
  completeExternalApplicationSession,
  getExternalApplicationSessionErrorMessage,
  loadExternalApplicationSession,
  markExternalAnswerCopied,
  markExternalApplicationSessionOpened,
  openSessionResume,
  toggleExternalSessionTarget,
} from '../../services/externalApplicationSession';
import { loadApplicationPackage } from '../../services/applicationPackage';
import { assertSession, requireUser } from '../../services/session';
import { Button } from '../../components/common/Button';
import { ui } from '../../theme/styles';
export function ExternalApplicationAssistView({
  sessionId,
  onDone,
}: {
  sessionId: string;
  onDone(): void;
}) {
  const [session, setSession] = useState<ExternalApplicationSession | null>(null),
    [material, setMaterial] = useState<ApplicationPackage | null>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const load = useCallback(async () => {
    const uid = requireUser().uid;
    setLoading(true);
    setError('');
    try {
      const current = await loadExternalApplicationSession(sessionId);
      if (!current) throw new Error('SESSION_NOT_FOUND');
      const p = await loadApplicationPackage(current.packageId);
      assertSession(uid);
      if (mounted.current) {
        setSession(current);
        setMaterial(p);
      }
    } catch (e) {
      if (mounted.current)
        setError(
          getExternalApplicationSessionErrorMessage(
            e,
            'Não foi possível carregar os materiais. Tente novamente.',
          ),
        );
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [sessionId]);
  useEffect(() => {
    void load();
  }, [load]);
  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(
        getExternalApplicationSessionErrorMessage(
          e,
          'Não foi possível concluir. Confira sua conexão e tente novamente.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function finish(outcome: 'submitted' | 'remind_later' | 'failed') {
    await act(async () => {
      const uid = requireUser().uid;
      await completeExternalApplicationSession(sessionId, outcome, {
        failureReason: outcome === 'failed' ? 'abandoned' : undefined,
      });
      assertSession(uid);
      onDone();
    });
  }
  if (loading)
    return (
      <View style={ui.content}>
        <ActivityIndicator />
        <Text style={ui.body}>Carregando materiais da candidatura...</Text>
      </View>
    );
  if (!session)
    return (
      <View style={ui.content}>
        <Text style={ui.error}>{error}</Text>
        <Button label="Tentar novamente" onPress={() => void load()} />
        <Button label="Voltar" secondary onPress={onDone} />
      </View>
    );
  const plan = selectExternalApplicationAdapter(session.externalUrl).createPlan(session);
  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Text style={ui.title}>{session.jobSnapshot?.title || 'Sua candidatura'}</Text>
      <Text style={ui.body}>
        {session.jobSnapshot?.company} · {externalDestinationLabel(session.externalUrl)}
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={ui.error}>
          {error}
        </Text>
      )}
      <Text style={ui.body}>{plan.fallbackMessage}</Text>
      <Text style={ui.caption}>
        Copiar e abrir materiais não preenche nem envia o formulário externo.
      </Text>
      <Button
        label="Voltar ao site"
        disabled={busy}
        onPress={() =>
          void act(async () => {
            const uid = requireUser().uid;
            await markExternalApplicationSessionOpened(sessionId);
            assertSession(uid);
            await Linking.openURL(session.externalUrl);
          })
        }
      />
      {session.resumeId && (
        <Button
          label="Abrir currículo recomendado"
          secondary
          disabled={busy}
          onPress={() =>
            void act(async () => {
              await openSessionResume(session);
            })
          }
        />
      )}
      {plan.fields.map((field: any) => (
        <View key={field.id} style={ui.panel}>
          <Text style={ui.subtitle}>{field.label}</Text>
          <Text selectable style={ui.body}>
            {field.value}
          </Text>
          <Button
            secondary
            label={`Copiar ${field.label}`}
            disabled={busy}
            onPress={() =>
              void act(async () => {
                await Clipboard.setStringAsync(field.value);
              })
            }
          />
        </View>
      ))}
      {material?.answers.map((answer) => (
        <View key={answer.id} style={ui.panel}>
          <Text style={ui.subtitle}>{answer.question}</Text>
          <Text selectable style={ui.body}>
            {answer.answer}
          </Text>
          {answer.sensitive ? (
            <Text style={ui.caption}>Confira e preencha esta informação sensível manualmente.</Text>
          ) : (
            <Button
              label="Copiar resposta revisada"
              secondary
              disabled={busy}
              onPress={() =>
                void act(async () => {
                  await Clipboard.setStringAsync(answer.answer);
                  await markExternalAnswerCopied(sessionId, answer.id);
                })
              }
            />
          )}
        </View>
      ))}
      <Text style={ui.subtitle}>Conferência no site</Text>
      {(session.checklist || []).map((item: any) => (
        <Button
          key={item.id}
          secondary
          label={`${item.completed ? '✓ ' : ''}${item.label}`}
          disabled={busy}
          onPress={() =>
            void act(async () => {
              const next = await toggleExternalSessionTarget(
                sessionId,
                'checklist',
                item.id,
                !item.completed,
              );
              if (next) setSession(next);
            })
          }
        />
      ))}
      <Text style={ui.body}>
        Só confirme abaixo depois de enviar a candidatura no site da empresa.
      </Text>
      <Button
        label="Sim, concluí e enviei a candidatura"
        disabled={busy}
        onPress={() => void finish('submitted')}
      />
      <Button
        label="Continuar depois"
        secondary
        disabled={busy}
        onPress={() => void finish('remind_later')}
      />
      <Button
        label="Desistir desta candidatura"
        secondary
        disabled={busy}
        onPress={() => void finish('failed')}
      />
    </ScrollView>
  );
}
export function ExternalApplicationAssistScreen({
  route,
  navigation,
}: NativeStackScreenProps<MainStackParamList, 'ExternalApplicationAssist'>) {
  return (
    <SafeAreaView style={ui.page}>
      <ExternalApplicationAssistView
        sessionId={route.params.sessionId}
        onDone={() => navigation.navigate('Applications')}
      />
    </SafeAreaView>
  );
}
