import React, { useState, useRef, useEffect } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { getDownloadURL, ref } from 'firebase/storage';
import { storage } from '../../services/firebase';
import { assertSession } from '../../services/session';
import { Button } from '../common/Button';
import { ui } from '../../theme/styles';
import type { Job, UserProfile } from '../../types';
import {
  emailReview,
  initialAnswers,
  receiptLabels,
  type AnswerMemory,
  type EmailReceipt,
  type EmailReview,
} from '../../features/apply/oneTap';
import { callAiFeature } from '../../services/aiClient';
import { isJobDiscoverable } from '../../utils/jobs';
export interface ActionProps {
  job: Job;
  profile: UserProfile;
  email: string;
  verified: boolean;
  demo: boolean;
  ready: boolean;
  memory: AnswerMemory;
  receipt?: EmailReceipt;
  manual: boolean;
  submit: (
    jobId: string,
    review: EmailReview,
    answers: string[],
    remember: boolean[],
  ) => Promise<EmailReceipt>;
  external: () => void;
  changeCv: () => void;
  showProfile: () => void;
  history: () => void;
}
export function OneTapAction({
  job,
  profile,
  email,
  verified,
  demo,
  ready,
  memory,
  receipt,
  manual,
  submit,
  external,
  changeCv,
  showProfile,
  history,
}: ActionProps) {
  const review = emailReview(job, profile, email, demo);
  const [edits, setEdits] = useState<Record<string, string>>({}),
    [save, setSave] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState(false),
    [pendingQuestions, setPendingQuestions] = useState<string[] | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<EmailReceipt | null>(null),
    [consult, setConsult] = useState(false);
  const lock = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const record =
    submitted && receipt?.state === 'retryable' && submitted.attemptId !== receipt.attemptId
      ? submitted
      : receipt || submitted;
  if (record && record.state !== 'retryable')
    return (
      <Button
        label={receiptLabels[record.state] + ' · Ver histórico'}
        secondary
        onPress={history}
      />
    );
  if (manual)
    return <Button label="Candidatura registrada · Ver histórico" secondary onPress={history} />;
  if (!demo && !isJobDiscoverable(job))
    return <Button label="Vaga indisponível" disabled onPress={() => {}} />;
  const externalButton = (
    <Button
      secondary={!!review}
      label={demo ? 'Simular conclusão no site' : 'Continuar no site da empresa'}
      onPress={external}
    />
  );
  async function openCv() {
    if (!storage || !profile.cv) return;
    try {
      const url = await getDownloadURL(ref(storage, profile.cv.storagePath));
      assertSession(profile.uid);
      await Linking.openURL(url);
    } catch {
      if (mounted.current) setError('Não foi possível abrir o PDF. Confira a conexão e o Perfil.');
    }
  }
  if (!review)
    return (
      <View>
        {externalButton}
        <Button
          secondary
          label={expanded ? 'Ocultar materiais' : 'Materiais para preencher no site'}
          onPress={() => setExpanded(!expanded)}
        />
        {expanded && (
          <View style={ui.panel}>
            {!demo && profile.cv && (
              <Button
                secondary
                label={'Abrir ' + profile.cv.fileName}
                onPress={() => void openCv()}
              />
            )}
            {[
              { question: 'Nome', answer: profile.name },
              { question: 'E-mail', answer: demo ? 'candidata@example.invalid' : email },
              ...memory,
            ]
              .filter((a) => !!a.answer)
              .map((a) => (
                <Button
                  key={a.question}
                  secondary
                  label={'Copiar · ' + a.question}
                  onPress={() => {
                    void Clipboard.setStringAsync(a.answer).catch(() =>
                      setError('Não foi possível copiar.'),
                    );
                  }}
                />
              ))}
            {!!error && <Text style={ui.error}>{error}</Text>}
          </View>
        )}
      </View>
    );
  const packet = review,
    questions = review.questions;
  const previousAnswers = initialAnswers(questions, memory, profile);
  const answers = previousAnswers.map((a, i) => edits[questions[i]] ?? a);
  const remember = questions.map(
    (q) =>
      q !== 'Apresente-se para esta vaga.' &&
      (save[q] ?? memory.some((item) => item.question === q)),
  );
  const missing = answers.filter((a) => !a.trim()).length;
  const canSend = !!review.generation && verified && !!review.name.trim();
  async function send() {
    if (lock.current || !ready || !canSend) return;
    if (missing) {
      setPendingQuestions(questions.filter((_q, i) => !answers[i].trim()));
      setExpanded(true);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await submit(
        job.id,
        packet,
        answers.map((a) => a.trim()),
        remember,
      );
      if (mounted.current) {
        setSubmitted(result);
        setConsult(false);
      }
    } catch (e) {
      if (!mounted.current) return;
      const known = ['functions/failed-precondition', 'functions/resource-exhausted'].includes(
        String((e as { code?: string })?.code),
      );
      setError(
        known && e instanceof Error
          ? e.message
          : 'Não foi possível confirmar o envio. Consulte o histórico antes de tentar novamente.',
      );
      setConsult(!known);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function suggest(q: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const facts = {
        course: (profile.course || '').slice(0, 180),
        skills: (profile.skills || []).slice(0, 20).map((s) => s.slice(0, 100)),
      };
      const draft = demo
        ? {
            text:
              'Tenho interesse na vaga de ' +
              job.title +
              '.' +
              (facts.course ? ' Curso ' + facts.course + '.' : ''),
          }
        : await callAiFeature<{ text: string }>({
            feature: 'application_intro',
            payload: { title: job.title.slice(0, 180), ...facts },
          });
      if (mounted.current) setEdits((prev) => ({ ...prev, [q]: draft.text }));
    } catch {
      if (mounted.current) setError('Sugestão indisponível. Você pode escrever sua apresentação.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <View style={ui.panel}>
      <Text style={ui.body}>
        {demo ? 'Simulação' : 'Candidatura por e-mail'} · {review.to}
      </Text>
      <Text style={ui.caption}>
        {review.fileName || 'Currículo pendente'} · {review.email}
      </Text>
      {!!review.name && <Text style={ui.body}>Em nome de {review.name}</Text>}
      {!expanded &&
        questions.map((q, i) =>
          answers[i] ? (
            <Text key={q} style={ui.body}>
              {q} {answers[i]}
            </Text>
          ) : null,
        )}
      {!!record?.reason && <Text style={ui.error}>{record.reason}</Text>}
      {(!verified || !review.name.trim()) && (
        <Button secondary label="Conferir conta no Perfil" onPress={showProfile} />
      )}
      {!review.generation && <Button label="Adicionar currículo PDF" onPress={changeCv} />}
      {expanded && (
        <>
          <Text style={ui.body}>
            Ao enviar, a Hirly compartilha seu nome, e-mail, o PDF indicado e as respostas abaixo
            com {review.company}. A empresa pode responder diretamente a você.
          </Text>
          {!demo && review.path && (
            <Button secondary label="Abrir PDF selecionado" onPress={() => void openCv()} />
          )}
          {!demo && <Button secondary label="Trocar currículo" onPress={changeCv} />}
          {!!pendingQuestions && questions.some((q) => !pendingQuestions.includes(q)) && (
            <Button
              secondary
              label="Editar respostas já preenchidas"
              onPress={() => setPendingQuestions(null)}
            />
          )}
          {questions.map(
            (q, i) =>
              (!pendingQuestions || pendingQuestions.includes(q)) && (
                <View key={q}>
                  <Text style={ui.body}>{q}</Text>
                  <TextInput
                    accessibilityLabel={q}
                    value={answers[i]}
                    style={ui.input}
                    multiline
                    maxLength={1600}
                    editable={!busy}
                    onChangeText={(value) => setEdits((prev) => ({ ...prev, [q]: value }))}
                  />
                  {q === 'Apresente-se para esta vaga.' && (
                    <Button
                      secondary
                      label={
                        demo
                          ? 'Gerar exemplo de apresentação'
                          : 'Sugerir apresentação com IA usando curso e competências'
                      }
                      disabled={busy}
                      onPress={() => void suggest(q)}
                    />
                  )}
                  {q !== 'Apresente-se para esta vaga.' && (
                    <Button
                      secondary
                      disabled={busy}
                      label={(remember[i] ? '✓ ' : '') + 'Reutilizar para esta mesma pergunta'}
                      onPress={() => setSave((prev) => ({ ...prev, [q]: !remember[i] }))}
                    />
                  )}
                </View>
              ),
          )}
        </>
      )}
      {canSend && !consult && (
        <Button
          disabled={busy || !ready || (expanded && !!missing)}
          label={
            busy
              ? 'Aguarde…'
              : !ready
                ? 'Carregando histórico…'
                : missing
                  ? 'Responder ' + missing + (missing === 1 ? ' pergunta' : ' perguntas')
                  : demo
                    ? 'Simular envio em um toque'
                    : 'Enviar candidatura'
          }
          onPress={() => void send()}
        />
      )}
      <Button
        secondary
        disabled={busy}
        label={expanded ? 'Ocultar detalhes' : 'Conferir dados e currículo'}
        onPress={() => {
          setPendingQuestions(null);
          setExpanded(!expanded);
        }}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={ui.error}>
          {error}
        </Text>
      )}
      {consult && <Button label="Consultar tentativas em Candidaturas" onPress={history} />}
      {(expanded || !canSend || !!error || !ready) && externalButton}
    </View>
  );
}
