import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../hooks/useAuth';
import { useOptionalCvFlow } from '../../contexts/OptionalCvFlowContext';
import { CVPicker } from '../../components/common/CVPicker';
import { Button } from '../../components/common/Button';
import { OnboardingShell } from '../../components/onboarding/OnboardingShell';
import { parseCVFromUri, type ExtractedCV } from '../../services/cvParser';
import { recordCvAiConsent } from '../../services/consent';
import { describeAiError } from '../../services/aiAvailability';
import { ui } from '../../theme/styles';
import type { CVMetadata, OnboardingStackParamList } from '../../types';
export function CVUploadView({
  onDone,
}: {
  onDone(hasCv: boolean, extracted?: ExtractedCV): void;
}) {
  const { profile, user } = useAuth();
  const session = useRef(user?.uid);
  session.current = user?.uid;
  const [cv, setCv] = useState<CVMetadata | null>(profile?.cv || null),
    [local, setLocal] = useState<{ uri: string; sizeBytes: number } | null>(null),
    [uploading, setUploading] = useState(false),
    [analyzing, setAnalyzing] = useState(false),
    [consent, setConsent] = useState(false),
    [error, setError] = useState('');
  const busy = uploading || analyzing;
  async function next() {
    if (busy) return;
    if (!cv || !local || !consent) {
      onDone(!!cv);
      return;
    }
    const uid = user?.uid;
    if (!uid) {
      setError('Entre novamente para analisar seu currículo.');
      return;
    }
    const check = () => {
      if (session.current !== uid) throw new Error('AUTH_SESSION_CHANGED');
    };
    setAnalyzing(true);
    setError('');
    try {
      await recordCvAiConsent(true);
      check();
      const extracted = await parseCVFromUri(local.uri, local.sizeBytes);
      check();
      onDone(true, extracted);
    } catch (e) {
      if (session.current === uid) setError(describeAiError(e));
    } finally {
      setAnalyzing(false);
    }
  }
  return (
    <View>
      <Text style={ui.title}>Seu currículo é opcional</Text>
      <Text style={ui.body}>
        Envie um PDF de até 10 MB. Você pode continuar usando o Hirly sem um currículo.
      </Text>
      <CVPicker
        value={cv}
        onBusyChange={setUploading}
        onChange={(value) => {
          setCv(value);
          if (!value) {
            setLocal(null);
            setConsent(false);
          }
        }}
        onUploaded={(info) => setLocal({ uri: info.uri, sizeBytes: info.sizeBytes })}
      />
      {cv && local && (
        <View style={ui.panel}>
          <Text style={ui.body}>
            Análise opcional: a Anthropic receberá o PDF para extrair informações. Você revisará os
            campos antes de aplicá-los ao perfil.
          </Text>
          <Button
            label={
              consent
                ? '✓ Autorizei a análise opcional com IA'
                : 'Autorizar análise opcional com IA'
            }
            secondary
            disabled={busy}
            onPress={() => setConsent(!consent)}
          />
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={ui.error}>
          {error}
        </Text>
      )}
      <Button
        label={
          uploading
            ? 'Salvando currículo…'
            : analyzing
              ? 'Analisando currículo…'
              : cv
                ? 'Continuar com currículo'
                : 'Continuar sem currículo'
        }
        disabled={busy}
        onPress={() => void next()}
      />
      {error && (
        <Button label="Continuar sem análise de IA" secondary onPress={() => onDone(!!cv)} />
      )}
    </View>
  );
}
export function CVUploadScreen({
  navigation,
}: {
  navigation: NativeStackNavigationProp<OnboardingStackParamList, 'CVUpload'>;
}) {
  const optional = useOptionalCvFlow();
  return (
    <OnboardingShell>
      <CVUploadView
        onDone={(hasCv, extracted) => {
          if (optional) optional.complete(hasCv, extracted);
          else if (extracted) navigation.navigate('CVReview', { extracted });
          else navigation.navigate('MatchIntro', { hasCv });
        }}
      />
    </OnboardingShell>
  );
}
