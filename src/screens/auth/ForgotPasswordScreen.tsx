import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { Button } from '../../components/common/Button';
import { ui } from '../../theme/styles';

type Props = {
  email: string;
  onEmailChange(email: string): void;
  onRequestReset(email: string): Promise<void>;
  onBack(): void;
};

export function ForgotPasswordScreen({ email, onEmailChange, onRequestReset, onBack }: Props) {
  const [sending, setSending] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  async function requestLink() {
    if (inFlight.current || submittedEmail) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Informe um e-mail válido.');
      return;
    }
    inFlight.current = true;
    setSending(true);
    setError('');
    try {
      await onRequestReset(address);
      setSubmittedEmail(address);
    } catch (cause) {
      const code = (cause as { code?: string } | null)?.code;
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
        setSubmittedEmail(address);
      } else {
        const errors: Record<string, string> = {
          'auth/invalid-email': 'Informe um e-mail válido.',
          'auth/network-request-failed': 'Confira sua conexão e tente novamente.',
          'auth/too-many-requests':
            'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.',
        };
        setError((code && errors[code]) || 'Não foi possível solicitar o link. Tente novamente.');
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return (
    <>
      <Text accessibilityRole="header" style={ui.title}>
        {submittedEmail ? 'Confira seu e-mail' : 'Redefinir senha'}
      </Text>
      {submittedEmail ? (
        <>
          <Text accessibilityLiveRegion="polite" style={ui.body}>
            Se houver uma conta vinculada a {submittedEmail}, você receberá um link para criar uma
            nova senha. Confira a caixa de entrada e a pasta de spam.
          </Text>
          <Button label="Voltar para entrar" onPress={onBack} />
          <Button secondary label="Usar outro e-mail" onPress={() => setSubmittedEmail('')} />
        </>
      ) : (
        <>
          <Text style={ui.body}>Informe o e-mail que você usa para entrar na Hirly.</Text>
          <Text style={ui.body}>E-mail</Text>
          <TextInput
            accessibilityLabel="E-mail para redefinição"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            editable={!sending}
            keyboardType="email-address"
            onChangeText={(value) => {
              onEmailChange(value);
              setError('');
            }}
            onSubmitEditing={() => void requestLink()}
            returnKeyType="send"
            style={[ui.input, styles.email]}
            value={email}
          />
          {!!error && (
            <Text accessibilityRole="alert" style={ui.error}>
              {error}
            </Text>
          )}
          <Button
            disabled={sending}
            label={sending ? 'Solicitando link…' : 'Enviar link de redefinição'}
            onPress={() => void requestLink()}
          />
          <Button secondary disabled={sending} label="Voltar para entrar" onPress={onBack} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({ email: { minHeight: 48 } });
