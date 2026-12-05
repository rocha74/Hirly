import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import { assertSession, requireUser } from '../../services/session';
import { validateApplicationUrl } from '../../services/externalApplication';
import { AREAS, OPPORTUNITIES, WORK_MODES } from '../../constants/taxonomy';
import { timestampMillis } from '../../utils/jobs';
import { Button } from '../../components/common/Button';
import { ui } from '../../theme/styles';
import type { Job } from '../../types';
const blank = {
  title: '',
  company: '',
  applyUrl: '',
  sourceUrl: '',
  source: '',
  city: '',
  state: '',
  country: 'Brasil',
  description: '',
  requiredSkills: '',
  benefits: '',
  salary: '',
  publishedAt: '',
  deadline: '',
  applyEmail: '',
  questions: '',
};
export function AdminJobs() {
  const [jobs, setJobs] = useState<Job[]>([]),
    [reports, setReports] = useState<Record<string, any>[]>([]),
    [editing, setEditing] = useState<string | null>(null),
    [form, setForm] = useState(blank),
    [workMode, setWorkMode] = useState(''),
    [contractType, setContractType] = useState(''),
    [area, setArea] = useState(''),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function act(task: () => Promise<void>) {
    if (busy) return;
    const uid = requireUser().uid;
    setBusy(true);
    setError('');
    try {
      await task();
      assertSession(uid);
    } catch {
      setError(
        'Não foi possível concluir. Confira os campos, a conexão e seu acesso de administrador.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function load() {
    const uid = requireUser().uid;
    const [snapshot, reportSnapshot] = await Promise.all([
      getDocs(query(collection(db!, 'jobs'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db!, 'reports'), orderBy('createdAt', 'desc'), limit(50))),
    ]);
    assertSession(uid);
    setJobs(snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as Job));
    setReports(reportSnapshot.docs.map((item) => ({ ...item.data(), id: item.id })));
  }
  useEffect(() => {
    void act(load);
  }, []);
  function edit(job?: Job) {
    setEditing(job?.id || 'new');
    setChecked(false);
    setArea(job?.areaId || '');
    setWorkMode(job?.workMode || job?.type || '');
    setContractType(job?.contractType || '');
    setForm({
      applyEmail: job?.emailApply?.to || '',
      questions: job?.emailApply?.questions?.join('\n') || '',
      title: job?.title || '',
      company: job?.company || '',
      applyUrl: job?.applyUrl || '',
      sourceUrl: job?.sourceUrl || '',
      source: job?.source || '',
      city: job?.city || '',
      state: job?.state || '',
      country: job?.country || 'Brasil',
      description: job?.description || '',
      requiredSkills: job?.requiredSkills?.join(', ') || '',
      benefits: job?.benefits?.join(', ') || '',
      salary: job?.salary || '',
      publishedAt: timestampMillis(job?.publishedAt)
        ? new Date(timestampMillis(job?.publishedAt)!).toISOString().slice(0, 10)
        : '',
      deadline: timestampMillis(job?.applicationDeadline)
        ? new Date(timestampMillis(job?.applicationDeadline)!).toISOString().slice(0, 10)
        : '',
    });
  }
  async function save(publish: boolean) {
    const to = form.applyEmail.trim();
    const questions = form.questions
      .split(/\r?\n/)
      .map((q) => q.trim())
      .filter(Boolean);
    if (
      (to && (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(to) || to.length > 254)) ||
      (!to && questions.length) ||
      questions.length > 6 ||
      new Set(questions).size !== questions.length ||
      questions.some((q) => q.length > 220)
    ) {
      setError(
        'Confira o e-mail oficial e use até seis perguntas distintas, de até 220 caracteres cada.',
      );
      return;
    }
    if (!form.title.trim() || !form.company.trim()) {
      setError('Informe título e empresa.');
      return;
    }
    const date = (value: string) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`));
    const complete =
      !!validateApplicationUrl(form.applyUrl) &&
      /^https?:\/\//.test(form.sourceUrl) &&
      form.city.trim() &&
      /^[A-Z]{2}$/.test(form.state) &&
      form.country.trim() &&
      form.source.trim() &&
      form.description.trim() &&
      form.requiredSkills.trim() &&
      workMode &&
      contractType &&
      area &&
      date(form.publishedAt) &&
      (!form.deadline ||
        (date(form.deadline) && Date.parse(`${form.deadline}T23:59:59-03:00`) > Date.now()));
    if (publish && (!complete || !checked)) {
      setError(
        'Para publicar, complete os campos, informe uma data válida e confirme a verificação manual da fonte e do link.',
      );
      return;
    }
    await act(async () => {
      const uid = requireUser().uid;
      const target = editing === 'new' ? doc(collection(db!, 'jobs')) : doc(db!, 'jobs', editing!);
      const value = {
        emailApply: to ? { verified: publish && checked, to, questions } : null,
        title: form.title.trim(),
        company: form.company.trim(),
        applyUrl: form.applyUrl.trim(),
        sourceUrl: form.sourceUrl.trim(),
        source: form.source.trim(),
        city: form.city.trim(),
        state: form.state,
        country: form.country.trim(),
        location: workMode === 'Remoto' ? 'Remoto' : `${form.city.trim()}, ${form.state}`,
        description: form.description.trim(),
        requiredSkills: form.requiredSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        benefits: form.benefits
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        salary: form.salary.trim(),
        salaryDisclosed: !!form.salary.trim() && /\d/.test(form.salary),
        workMode,
        type: workMode,
        contractType,
        areaId: area,
        area: AREAS.find((item) => item.id === area)?.label || '',
        status: publish ? 'live' : 'draft',
        isActive: publish,
        verificationStatus: publish ? 'verified' : 'needs_review',
        curationStatus: publish ? 'approved' : 'needs_review',
        publishedAt: date(form.publishedAt)
          ? Timestamp.fromDate(new Date(`${form.publishedAt}T12:00:00Z`))
          : null,
        applicationDeadline: date(form.deadline)
          ? Timestamp.fromDate(new Date(`${form.deadline}T23:59:59-03:00`))
          : null,
        lastVerifiedAt: publish ? serverTimestamp() : null,
        reviewedBy: publish ? uid : null,
        updatedAt: serverTimestamp(),
        ...(editing === 'new' ? { createdAt: serverTimestamp() } : {}),
      };
      await setDoc(target, value, { merge: true });
      assertSession(uid);
      setEditing(null);
      await load();
    });
  }
  if (editing)
    return (
      <View>
        <Button
          label="Voltar à administração"
          secondary
          disabled={busy}
          onPress={() => setEditing(null)}
        />
        <Text style={ui.title}>Curadoria da vaga</Text>
        <Text style={ui.body}>
          Publique somente informações confirmadas na fonte. A verificação perde validade após 14
          dias.
        </Text>
        {Object.entries({
          title: 'Título',
          company: 'Empresa',
          applyUrl: 'Link HTTPS de candidatura',
          sourceUrl: 'URL da fonte',
          source: 'Nome da fonte',
          applyEmail: 'E-mail indicado na fonte para receber currículos (opcional)',
          questions: 'Perguntas exigidas para o envio por e-mail (uma por linha)',
          city: 'Cidade',
          state: 'UF',
          country: 'País',
          description: 'Descrição',
          requiredSkills: 'Requisitos (vírgulas)',
          benefits: 'Benefícios (vírgulas)',
          salary: 'Remuneração publicada (opcional)',
          publishedAt: 'Data da publicação na fonte (AAAA-MM-DD)',
          deadline: 'Prazo final (AAAA-MM-DD, opcional)',
        }).map(([key, label]) => (
          <View key={key}>
            <Text style={ui.body}>{label}</Text>
            <TextInput
              accessibilityLabel={label}
              style={[ui.input, { minHeight: key === 'description' ? 140 : 46 }]}
              multiline={key === 'description' || key === 'questions'}
              value={form[key as keyof typeof form]}
              onChangeText={(value) => {
                setChecked(false);
                setForm({
                  ...form,
                  [key]: key === 'state' ? value.toUpperCase().slice(0, 2) : value,
                });
              }}
            />
          </View>
        ))}
        <Text style={ui.subtitle}>Modalidade</Text>
        {WORK_MODES.map((item) => (
          <Button
            key={item}
            label={item}
            secondary={workMode !== item}
            onPress={() => {
              setWorkMode(item);
              setChecked(false);
            }}
          />
        ))}
        <Text style={ui.subtitle}>Tipo</Text>
        {OPPORTUNITIES.map((item) => (
          <Button
            key={item.id}
            label={item.label}
            secondary={contractType !== item.label}
            onPress={() => {
              setContractType(item.label);
              setChecked(false);
            }}
          />
        ))}
        <Text style={ui.subtitle}>Área</Text>
        {AREAS.map((item) => (
          <Button
            key={item.id}
            label={item.label}
            secondary={area !== item.id}
            onPress={() => {
              setArea(item.id);
              setChecked(false);
            }}
          />
        ))}
        <Button
          label={`${checked ? '✓ ' : ''}Verifiquei a fonte, o link e a disponibilidade atual${form.applyEmail ? ', inclusive o destinatário e as exigências para candidatura por e-mail' : ''}`}
          secondary
          onPress={() => setChecked(!checked)}
        />
        {!!error && (
          <Text accessibilityRole="alert" style={ui.error}>
            {error}
          </Text>
        )}
        <Button label="Salvar como rascunho" disabled={busy} onPress={() => void save(false)} />
        <Button
          label="Publicar vaga verificada"
          disabled={busy || !checked}
          onPress={() => void save(true)}
        />
      </View>
    );
  return (
    <View>
      <Text style={ui.body}>
        Últimas 100 vagas e 50 denúncias. O acesso é controlado pelas regras de administrador do
        Firebase.
      </Text>
      {busy && <ActivityIndicator />}
      {!!error && <Text style={ui.error}>{error}</Text>}
      <Button label="Nova vaga" disabled={busy} onPress={() => edit()} />
      <Button
        label="Atualizar administração"
        secondary
        disabled={busy}
        onPress={() => void act(load)}
      />
      {jobs.map((job) => (
        <View key={job.id} style={ui.panel}>
          <Text style={ui.subtitle}>{job.title}</Text>
          <Text style={ui.body}>
            {job.company} · {job.status}
          </Text>
          <Button label="Revisar vaga" secondary onPress={() => edit(job)} />
          {job.isActive && (
            <Button
              label="Pausar publicação"
              secondary
              disabled={busy}
              onPress={() =>
                void act(async () => {
                  await setDoc(
                    doc(db!, 'jobs', job.id),
                    { status: 'paused', isActive: false, updatedAt: serverTimestamp() },
                    { merge: true },
                  );
                  await load();
                })
              }
            />
          )}
        </View>
      ))}
      <Text style={ui.title}>Denúncias recebidas</Text>
      {reports.map((report) => (
        <View key={report.id} style={ui.panel}>
          <Text style={ui.subtitle}>
            {report.jobId} · {report.reason}
          </Text>
          <Text style={ui.body}>{report.details || 'Sem detalhes adicionais'}</Text>
          <Text style={ui.caption}>{report.status || 'Aguardando revisão'}</Text>
          <Button
            label="Marcar denúncia revisada"
            secondary
            disabled={busy}
            onPress={() =>
              void act(async () => {
                await setDoc(
                  doc(db!, 'reports', report.id),
                  {
                    status: 'reviewed',
                    reviewedBy: auth?.currentUser?.uid,
                    reviewedAt: serverTimestamp(),
                  },
                  { merge: true },
                );
                await load();
              })
            }
          />
        </View>
      ))}
    </View>
  );
}
