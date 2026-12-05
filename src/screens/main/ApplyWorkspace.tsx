import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import type { ApplicationPackage, ApplicationQueueItem } from '../../features/apply/domain';
import {
  approveApplicationPackage,
  loadApplicationPackage,
  prepareApplicationPackage,
  rejectApplicationPackage,
  updateApplicationPackageContent,
} from '../../services/applicationPackage';
import { deferApplicationQueueItem, loadApplicationQueue } from '../../services/applicationQueue';
import {
  getExternalApplicationSessionErrorMessage,
  startExternalApplicationSession,
} from '../../services/externalApplicationSession';
import { assertSession, requireUser } from '../../services/session';
import { ExternalApplicationAssistView } from './ExternalApplicationAssistScreen';
import { Button } from '../../components/common/Button';
import { ui } from '../../theme/styles';

export function ApplyWorkspace({
  initialJobId,
  onClose,
}: {
  initialJobId?: string;
  onClose(): void;
}) {
  const [items, setItems] = useState<ApplicationQueueItem[]>([]),
    [material, setMaterial] = useState<ApplicationPackage | null>(null),
    [sessionId, setSessionId] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [offline, setOffline] = useState(false),
    [editing, setEditing] = useState(''),
    [draft, setDraft] = useState(''),
    [reviewed, setReviewed] = useState(false);
  const alive = useRef(true),
    locked = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const act = useCallback(async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    const uid = requireUser().uid;
    try {
      await action();
      assertSession(uid);
    } catch (e) {
      if (alive.current)
        setError(
          getExternalApplicationSessionErrorMessage(
            e,
            'Não foi possível concluir. Confira sua conexão, recarregue e tente novamente.',
          ),
        );
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }, []);
  const loadQueue = async () => {
    const value = await loadApplicationQueue();
    if (alive.current) {
      setItems(value.items);
      setOffline(value.source === 'cache');
    }
  };
  useEffect(() => {
    void act(async () => {
      if (initialJobId) {
        const value = await prepareApplicationPackage(initialJobId);
        if (alive.current) setMaterial(value);
      } else await loadQueue();
    });
  }, [initialJobId, act]);
  const show = (value: ApplicationPackage | null) => {
    if (alive.current) {
      setMaterial(value);
      setReviewed(false);
      setEditing('');
    }
  };
  if (sessionId) return <ExternalApplicationAssistView sessionId={sessionId} onDone={onClose} />;
  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Button
        label="Voltar"
        secondary
        disabled={busy}
        onPress={() =>
          material && !initialJobId
            ? void act(async () => {
                setMaterial(null);
                await loadQueue();
              })
            : onClose()
        }
      />
      <Text style={ui.title}>
        {material ? 'Revise sua candidatura' : 'Materiais de candidatura'}
      </Text>
      <Text style={ui.body}>
        Organize os materiais, revise e conclua no site da empresa. Aprovar materiais não envia uma
        candidatura.
      </Text>
      {busy && <ActivityIndicator accessibilityLabel="Carregando materiais" />}
      {!!error && (
        <Text style={ui.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {offline && (
        <Text style={ui.caption}>
          Mostrando a última fila disponível no aparelho. Atualize antes de aprovar.
        </Text>
      )}
      {!material ? (
        <>
          <Button
            label="Atualizar fila"
            secondary
            disabled={busy}
            onPress={() => void act(loadQueue)}
          />
          {!items.length && !busy && (
            <Text style={ui.body}>
              Nenhum material preparado. Abra uma vaga e escolha preparar candidatura.
            </Text>
          )}
          {items.map((item) => (
            <View key={item.id} style={ui.panel}>
              <Text style={ui.subtitle}>{item.jobSnapshot?.title || 'Candidatura'}</Text>
              <Text style={ui.body}>
                {item.jobSnapshot?.company} · {item.status}
              </Text>
              <Button
                label="Revisar materiais"
                disabled={busy}
                onPress={() => void act(async () => show(await loadApplicationPackage(item.jobId)))}
              />
              <Button
                label="Deixar para depois"
                secondary
                disabled={busy}
                onPress={() =>
                  void act(async () => {
                    await deferApplicationQueueItem(item.jobId);
                    await loadQueue();
                  })
                }
              />
            </View>
          ))}
        </>
      ) : (
        <>
          <Text style={ui.caption}>
            Revisão {material.revision} ·{' '}
            {material.status === 'package_approved'
              ? 'Materiais aprovados'
              : 'Aguardando sua revisão'}
          </Text>
          {(['jobSummary', 'pitch', 'coverLetter', 'adaptedResume'] as const).map((key) => {
            const content = material[key];
            if (!content) return null;
            return (
              <View key={key} style={ui.panel}>
                <Text style={ui.subtitle}>
                  {
                    {
                      jobSummary: 'Resumo da vaga',
                      pitch: 'Apresentação',
                      coverLetter: 'Carta',
                      adaptedResume: 'Sugestões para o currículo',
                    }[key]
                  }
                </Text>
                <Text selectable style={ui.body}>
                  {content.content}
                </Text>
                <Text style={ui.caption}>
                  {content.sources.map((source) => source.label).join(' · ')}
                </Text>
                <Button
                  label="Editar texto"
                  secondary
                  disabled={busy}
                  onPress={() => {
                    setEditing(
                      {
                        jobSummary: 'job_summary',
                        pitch: 'pitch',
                        coverLetter: 'cover_letter',
                        adaptedResume: 'resume_changes',
                      }[key],
                    );
                    setDraft(content.content);
                  }}
                />
              </View>
            );
          })}
          <Text style={ui.subtitle}>Requisitos sem evidência no perfil</Text>
          {!material.missingRequirements.length && (
            <Text style={ui.body}>
              Nenhuma lacuna identificada nos requisitos estruturados. Confira a descrição completa.
            </Text>
          )}
          {material.missingRequirements.map((item: any) => (
            <Text key={item.id || item.label} style={ui.body}>
              • {item.label}
            </Text>
          ))}
          {material.answers.map((answer) => (
            <View key={answer.id} style={ui.panel}>
              <Text style={ui.subtitle}>{answer.question}</Text>
              <Text selectable style={ui.body}>
                {answer.answer}
              </Text>
              <Button
                label="Editar resposta"
                secondary
                disabled={busy}
                onPress={() => {
                  setEditing(`answer:${answer.id}`);
                  setDraft(answer.answer);
                }}
              />
            </View>
          ))}
          {material.pendingInformation.map((item: any) => (
            <Text key={item.id} style={ui.error}>
              {item.label}
            </Text>
          ))}
          {material.warnings.map((item: any) => (
            <Text key={item.code} style={ui.caption}>
              {item.label || item.message || item.code}
            </Text>
          ))}
          {!!editing && (
            <View style={ui.panel}>
              <Text style={ui.subtitle}>Edite com suas próprias informações</Text>
              <TextInput
                multiline
                accessibilityLabel="Texto revisado"
                style={ui.input}
                value={draft}
                onChangeText={setDraft}
              />
              <Button
                label="Salvar texto revisado"
                disabled={busy || !draft.trim()}
                onPress={() =>
                  void act(async () => {
                    const [target, answerId] = editing.split(':');
                    show(
                      await updateApplicationPackageContent(
                        material.jobId,
                        target,
                        draft,
                        material.revision,
                        answerId,
                      ),
                    );
                  })
                }
              />
              <Button label="Cancelar edição" secondary onPress={() => setEditing('')} />
            </View>
          )}
          <Button
            label={
              reviewed
                ? '✓ Conferi os textos e informações desta revisão'
                : 'Conferi os textos e informações desta revisão'
            }
            secondary
            disabled={busy}
            onPress={() => setReviewed(!reviewed)}
          />
          <Button
            label="Aprovar materiais revisados"
            disabled={busy || !reviewed || !!editing}
            onPress={() =>
              void act(async () =>
                show(await approveApplicationPackage(material.jobId, material.revision)),
              )
            }
          />
          {material.status === 'package_approved' && (
            <Button
              label="Continuar para o site com os materiais"
              disabled={busy}
              onPress={() =>
                void act(async () => {
                  const session = await startExternalApplicationSession(material.jobId);
                  if (session && alive.current) setSessionId(session.id);
                })
              }
            />
          )}
          <Button
            label="Recusar esta candidatura"
            secondary
            disabled={busy}
            onPress={() =>
              void act(async () => {
                await rejectApplicationPackage(material.jobId);
                onClose();
              })
            }
          />
        </>
      )}
    </ScrollView>
  );
}
