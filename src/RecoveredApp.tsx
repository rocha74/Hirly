import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { CVUploadView } from './screens/onboarding/CVUploadScreen';
import { ForgotPasswordScreen } from './screens/auth/ForgotPasswordScreen';
import { useIncomingJobLink } from './hooks/useIncomingJobLink';
import {
  hasCurrentConsent,
  TERMS_VERSION as TERMS,
  PRIVACY_VERSION as PRIVACY,
} from './constants/legal';
import { OneTapAction } from './components/job/OneTapAction';
import { useOneTap, DEMO_APPLY_KEY } from './hooks/useOneTap';
import { receiptLabels } from './features/apply/oneTap';
import { useAuth } from './hooks/useAuth';
import { auth, db, functions, firebaseConfigured as configured } from './services/firebase';
import { deleteCV } from './services/cv';
import { buildReviewedCvProfilePatch } from './services/cvReview';
import { Button } from './components/common/Button';
import { LegalText } from './components/common/LegalText';
import { AIResult } from './components/common/AIResult';
import { FeedScreen } from './screens/main/FeedScreen';
import { MainDock } from './components/system/MainDock';
import { Logo } from './components/common/Logo';
import { isJobDiscoverable } from './utils/jobs';
import { AdminJobs } from './screens/main/AdminJobs';
import { ProfileDocuments } from './components/common/ProfileDocuments';
import { FeedbackPanel } from './components/common/FeedbackPanel';
import { createMissingProfile } from './services/profileRecovery';
import { normalizeStoredApplication } from './services/applicationMigration';
import { normalizeJob, normalizeUserProfile } from './utils/storedData';
import { ApplicationFlowContext } from './contexts/ApplicationFlowContext';
import { ApplyWorkspace } from './screens/main/ApplyWorkspace';
import { AREAS, OPPORTUNITIES, WORK_MODES } from './constants/taxonomy';
import { computeMatchScore } from './utils/matchScore';
import { COLORS as c } from './theme/tokens';
import type { Job, StoredApplication, UserProfile } from './types';

const demoJobs: Job[] = [
  {
    id: 'demo-finance',
    emailApply: { verified: true, to: 'financas@example.invalid', questions: [] },
    title: 'Estágio em Finanças',
    company: 'Empresa demonstração A',
    location: 'São Paulo, SP',
    city: 'São Paulo',
    state: 'SP',
    workMode: 'Híbrido',
    type: 'Híbrido',
    contractType: 'Estágio',
    area: 'Finanças & Contabilidade',
    salary: 'R$ 1.800',
    salaryDisclosed: true,
    requiredSkills: ['Excel'],
    description:
      'Exemplo fictício: apoiar análises financeiras com acompanhamento da equipe. Nenhuma candidatura será enviada.',
    applyUrl: '',
  },
  {
    id: 'demo-data',
    emailApply: {
      verified: true,
      to: 'dados@example.invalid',
      questions: ['Você tem disponibilidade das 9h às 15h?'],
    },
    title: 'Estágio em Dados e BI',
    company: 'Empresa demonstração B',
    location: 'Remoto',
    type: 'Remoto',
    contractType: 'Estágio',
    area: 'Dados & Analytics',
    salary: 'R$ 2.000',
    salaryDisclosed: true,
    requiredSkills: ['SQL', 'Excel'],
    description:
      'Exemplo fictício: organizar dados e apoiar relatórios. Esta vaga serve apenas para explorar o aplicativo.',
    applyUrl: '',
  },
  {
    id: 'demo-operations',
    title: 'Estágio em Operações',
    company: 'Empresa demonstração D',
    location: 'São Paulo, SP',
    type: 'Presencial',
    applyUrl: '',
    description: 'Exemplo fictício com a mesma pergunta sobre disponibilidade.',
    emailApply: {
      verified: true,
      to: 'operacoes@example.invalid',
      questions: ['Você tem disponibilidade das 9h às 15h?'],
    },
  },
  {
    id: 'demo-project',
    title: 'Estágio em Projetos',
    company: 'Empresa demonstração C',
    location: 'São Paulo, SP',
    type: 'Presencial',
    contractType: 'Estágio',
    area: 'Operações, Estratégia & Projetos',
    salary: 'Não informado',
    salaryDisclosed: false,
    requiredSkills: ['Comunicação'],
    description: 'Exemplo fictício: acompanhar cronogramas e projetos da equipe.',
    applyUrl: '',
  },
  {
    id: 'demo-intro',
    title: 'Estágio em Comunicação',
    company: 'Empresa demonstração E',
    location: 'Remoto',
    type: 'Remoto',
    applyUrl: '',
    description: 'Exemplo fictício de uma vaga que solicita uma breve apresentação.',
    emailApply: {
      verified: true,
      to: 'comunicacao@example.invalid',
      questions: ['Apresente-se para esta vaga.'],
    },
  },
];
const newProfile = (uid: string, name: string, email: string): UserProfile => ({
  uid,
  name,
  email,
  skills: [],
  interests: [],
  areas: [],
  preferredModes: [],
  onboardingCompleted: false,
});
const message = (error: unknown) => {
  const code =
    typeof error === 'object' && error ? String((error as { code?: unknown }).code || '') : '';
  if (/invalid-credential|wrong-password|user-not-found/.test(code))
    return 'E-mail ou senha incorretos.';
  if (/email-already/.test(code)) return 'Este e-mail já possui uma conta.';
  if (/weak-password/.test(code)) return 'Use uma senha de pelo menos seis caracteres.';
  if (error instanceof Error && error.message.includes('AI_EMAIL_VERIFICATION_REQUIRED'))
    return 'Confirme seu e-mail pelo link recebido e atualize a confirmação na tela Perfil antes de usar a IA.';
  if (error instanceof Error && error.message.includes('AI_FEATURE_DISABLED'))
    return 'A análise por IA está indisponível no momento. Você pode continuar sem ela.';
  if (/permission-denied/.test(code))
    return 'Acesso não autorizado. Confira a sessão e as regras implantadas.';
  if (error instanceof Error && /RECENT_LOGIN_REQUIRED/.test(error.message))
    return 'Para excluir sua conta, saia, entre novamente e repita a solicitação em até cinco minutos.';
  if (/resource-exhausted/.test(code)) return 'Limite de uso atingido. Tente mais tarde.';
  return 'Não foi possível concluir. Confira sua conexão e tente novamente.';
};
function Field({
  label,
  value,
  onChange,
  secure = false,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
  secure?: boolean;
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={s.input}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        autoCapitalize={/mail/i.test(label) ? 'none' : 'sentences'}
      />
    </View>
  );
}

export function RecoveredApp() {
  const applicationFlow = useContext(ApplicationFlowContext);
  const {
    user,
    profile: remoteProfile,
    loading: authLoading,
    profileLoading,
    profileMissing,
    profileError,
    refreshProfile,
  } = useAuth();
  const [demo, setDemo] = useState(false);
  const oneTap = useOneTap(user?.uid || '', demo);
  const [, refreshVerification] = useState(0);
  const boot = authLoading || (!demo && !!user && profileLoading);
  const [profile, setProfile] = useState<UserProfile | null>(null),
    [likes, setLikes] = useState<string[]>([]),
    [applications, setApplications] = useState<StoredApplication[]>([]);
  const [savedJobs, setSavedJobs] = useState<Job[]>([]);
  const [tab, setTab] = useState('Descobrir'),
    [detail, setDetail] = useState<Job | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState(''),
    [signup, setSignup] = useState(false),
    [accepted, setAccepted] = useState(false);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [tool, setTool] = useState(''),
    [result, setResult] = useState(''),
    [review, setReview] = useState<Record<string, unknown> | null>(null),
    [legal, setLegal] = useState('');
  const [pending, setPending] = useState<Job | null>(null),
    [confirmVisible, setConfirmVisible] = useState(false),
    [admin, setAdmin] = useState(false);
  const [applyWorkspace, setApplyWorkspace] = useState<string | null>(null),
    [skillsText, setSkillsText] = useState(''),
    [reportReason, setReportReason] = useState('other'),
    [reportText, setReportText] = useState('');
  const incoming = useIncomingJobLink(setDetail, setError);
  const pendingOwner = useRef('');
  const session = useRef('');
  session.current = demo ? 'demo-candidate' : user?.uid || '';
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const actionLock = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (actionLock.current) return;
    const owner = session.current;
    actionLock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      if (!owner || session.current === owner) setError(message(e));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };
  const guard = (uid: string) => {
    if (session.current !== uid) throw new Error('AUTH_SESSION_CHANGED');
  };
  const saveProfile = async (patch: Partial<UserProfile>) => {
    const uid = session.current;
    if (!uid || !profileRef.current) throw new Error('LOGIN_REQUIRED');
    if (!demo && db)
      await setDoc(
        doc(db, 'users', uid),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true },
      );
    guard(uid);
    setProfile((previous) => (previous ? { ...previous, ...patch } : previous));
  };
  useEffect(() => {
    if (!demo) setProfile(remoteProfile);
  }, [remoteProfile, demo]);
  useEffect(() => {
    const uid = user?.uid;
    let active = true;
    setLikes([]);
    setSavedJobs([]);
    setApplications([]);
    setAdmin(false);
    setPending(null);
    setConfirmVisible(false);
    setReview(null);
    setTool('');
    setResult('');
    setDetail(null);
    setApplyWorkspace(null);
    setPassword('');
    setRecoveringPassword(false);
    setAccepted(false);
    pendingOwner.current = '';
    if (!uid || !db) return;
    const stops = [
      onSnapshot(
        collection(db, 'users', uid, 'likes'),
        (snapshot) => {
          if (active) {
            setLikes(snapshot.docs.map((value) => value.id));
            setSavedJobs(
              snapshot.docs.map((value) =>
                normalizeJob(value.id, {
                  ...(value.data().job || {}),
                  id: value.id,
                  status: 'unavailable',
                  isActive: false,
                }),
              ),
            );
          }
        },
        (e) => {
          if (active) setError(message(e));
        },
      ),
      onSnapshot(
        collection(db, 'users', uid, 'applications'),
        (snapshot) => {
          if (active)
            setApplications(
              snapshot.docs.map((value) => normalizeStoredApplication(value.id, value.data())),
            );
        },
        (e) => {
          if (active) setError(message(e));
        },
      ),
    ];
    void getDoc(doc(db, 'admins', uid))
      .then((snapshot) => {
        if (active) setAdmin(snapshot.exists());
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
      stops.forEach((stop) => stop());
    };
  }, [user?.uid]);
  useEffect(() => {
    if (demo) {
      setSavedJobs(demoJobs.filter((job) => likes.includes(job.id)));
      return;
    }
    if (!db || !user) return;
    let active = true;
    const uid = user.uid;
    void Promise.all(
      likes.map(async (id) => {
        try {
          const snapshot = await getDoc(doc(db!, 'jobs', id));
          return snapshot.exists() ? normalizeJob(id, snapshot.data()) : null;
        } catch {
          return null;
        }
      }),
    ).then((values) => {
      if (active && auth?.currentUser?.uid === uid)
        setSavedJobs((previous) =>
          likes
            .map(
              (id) => values.find((job) => job?.id === id) || previous.find((job) => job.id === id),
            )
            .filter((job): job is Job => !!job),
        );
    });
    return () => {
      active = false;
    };
  }, [likes, demo, user?.uid]);
  useEffect(() => {
    if (!demo || !profile) return;
    void AsyncStorage.setItem('hirly:demo:v1', JSON.stringify({ profile, likes, applications }));
  }, [demo, profile, likes, applications]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && pending) setConfirmVisible(true);
    });
    return () => subscription.remove();
  }, [pending]);
  const enterDemo = async () => {
    let data: { profile?: UserProfile; likes?: string[]; applications?: StoredApplication[] } = {};
    try {
      data = JSON.parse((await AsyncStorage.getItem('hirly:demo:v1')) || '{}');
    } catch {
      /* Invalid local demo state is replaced explicitly. */
    }
    setDemo(true);
    session.current = 'demo-candidate';
    setProfile(
      data.profile
        ? normalizeUserProfile('demo-candidate', data.profile)
        : newProfile('demo-candidate', 'Pessoa candidata', ''),
    );
    setLikes(
      Array.isArray(data.likes) ? data.likes.filter((value) => typeof value === 'string') : [],
    );
    setApplications(
      Array.isArray(data.applications)
        ? data.applications.map((value) => normalizeStoredApplication(value.jobId, value))
        : [],
    );
  };
  const login = () =>
    run(async () => {
      if (!auth || !db) throw new Error('FIREBASE_REQUIRED');
      if (signup) {
        if (!accepted || !name.trim()) {
          setError('Informe seu nome e aceite os termos para criar uma conta.');
          return;
        }
        const created = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const value = newProfile(created.user.uid, name.trim(), email.trim());
        await setDoc(doc(db, 'users', created.user.uid), {
          ...value,
          termsAccepted: true,
          termsVersion: TERMS,
          privacyVersion: PRIVACY,
          createdAt: serverTimestamp(),
        });
        setProfile(value);
        await sendEmailVerification(created.user);
      } else await signInWithEmailAndPassword(auth, email.trim(), password);
    });
  const toggleLike = (job: Job) =>
    run(async () => {
      const uid = session.current;
      const saved = likes.includes(job.id);
      if (!demo && db) {
        const target = doc(db, 'users', uid, 'likes', job.id);
        if (saved) await deleteDoc(target);
        else
          await setDoc(target, {
            jobId: job.id,
            createdAt: serverTimestamp(),
            job: {
              title: job.title,
              company: job.company,
              location: job.location,
              applyUrl: job.applyUrl,
            },
          });
      }
      guard(uid);
      setLikes((previous) =>
        saved ? previous.filter((id) => id !== job.id) : [...previous, job.id],
      );
    });
  const openApplication = (job: Job) =>
    run(async () => {
      if (demo) {
        pendingOwner.current = session.current;
        setPending(job);
        setConfirmVisible(true);
        return;
      }
      if (!isJobDiscoverable(job)) {
        setError('Esta vaga não possui verificação atual. Atualize o feed antes de continuar.');
        return;
      }
      setDetail(null);
      if (!applicationFlow || !(await applicationFlow.openApplication(job, 'job_detail')))
        setError('Não foi possível abrir esta candidatura. Confira sua conexão e o link da vaga.');
    });
  const confirm = (completed: boolean) =>
    run(async () => {
      const uid = session.current;
      if (!pending || !uid || pendingOwner.current !== uid) return;
      if (completed) {
        const value: StoredApplication = {
          jobId: pending.id,
          title: pending.title,
          company: pending.company,
          location: pending.location,
          applyUrl: pending.applyUrl,
          status: 'applied',
          confirmedByUser: true,
          applicationSource: 'candidate',
          appliedAt: Date.now(),
        };
        if (!demo && db) await setDoc(doc(db, 'users', uid, 'applications', pending.id), value);
        guard(uid);
        setApplications((previous) => [
          ...previous.filter((item) => item.jobId !== value.jobId),
          value,
        ]);
      }
      if (!demo) await AsyncStorage.removeItem(`hirly:pending:${uid}`);
      guard(uid);
      setPending(null);
      setConfirmVisible(false);
    });
  const analyze = (feature: string) =>
    run(async () => {
      if (demo || !functions || !profile) {
        setError(
          'A demonstração não envia dados nem faz chamadas de IA. Configure o Firebase para usar este recurso.',
        );
        return;
      }
      const uid = session.current;
      const safeProfile = {
        course: profile.course || '',
        university: profile.university || '',
        area: profile.area || '',
        areas: profile.areas || [],
        opportunityType: profile.opportunityType || '',
        preferredCity: profile.preferredCity || '',
        preferredModes: profile.preferredModes || [],
        skills: profile.skills || [],
        interests: profile.interests || [],
        cvUploaded: !!profile.cv,
      };
      const job = detail
        ? {
            id: detail.id,
            title: detail.title,
            company: detail.company,
            type: detail.type || '',
            contractType: detail.contractType || '',
            location: detail.location,
            area: detail.area || '',
            description: detail.description || '',
            skills: detail.skills || [],
            requiredSkills: detail.requiredSkills || [],
            differentials: detail.differentials || [],
            benefits: detail.benefits || [],
          }
        : null;
      const payload =
        feature === 'cv_coach'
          ? { profile: safeProfile, regenerate: false }
          : feature === 'job_summary'
            ? { job, regenerate: false }
            : { job, profile: safeProfile, regenerate: false };
      const response = await httpsCallable(
        functions,
        'callAiFeature',
      )({ feature, payload, schemaVersion: '1' });
      guard(uid);
      setResult(JSON.stringify((response.data as { data: unknown }).data, null, 2));
      setTool(feature);
    });
  useEffect(() => {
    if (tab === 'Perfil') setSkillsText(profileRef.current?.skills?.join(', ') || '');
  }, [tab]);
  const toggle = (values: string[] | undefined, value: string) =>
    values?.includes(value) ? values.filter((item) => item !== value) : [...(values || []), value];
  const renderJob = (job: Job) => {
    const match = computeMatchScore(job, profile || {});
    return (
      <View key={job.id} style={s.card}>
        <Text style={s.company}>{job.company}</Text>
        <Text style={s.jobTitle}>{job.title}</Text>
        <Text style={s.ink}>
          {job.location} · {job.type || job.workMode}
        </Text>
        <Text style={s.salary}>{job.salary || 'Remuneração não informada'}</Text>
        <Text style={s.ink}>
          {match.confidence === 'low'
            ? 'Complete seu perfil para avaliar a compatibilidade'
            : `Compatibilidade ${match.score}% · dados avaliados ${match.dataCompleteness}%`}
        </Text>
        <Text style={[s.ink, { marginVertical: 14 }]} numberOfLines={3}>
          {job.description}
        </Text>
        {renderApply(job)}
        <Button secondary label="Ver detalhes" onPress={() => setDetail(job)} />
        <Button
          secondary
          label={likes.includes(job.id) ? 'Remover das salvas' : 'Salvar vaga'}
          onPress={() => toggleLike(job)}
          disabled={busy}
        />
      </View>
    );
  };
  const renderApply = (job: Job) =>
    profile && (
      <OneTapAction
        key={session.current + job.id}
        job={job}
        profile={profile}
        email={user?.email || ''}
        verified={demo || user?.emailVerified === true}
        demo={demo}
        ready={oneTap.ready}
        memory={oneTap.memory}
        receipt={oneTap.receipts.find((r) => r.jobId === job.id)}
        submit={oneTap.submit}
        manual={applications.some((a) => a.jobId === job.id && a.confirmedByUser)}
        history={() => {
          setDetail(null);
          setTab('Candidaturas');
          oneTap.reload();
        }}
        showProfile={() => {
          setDetail(null);
          setTab('Perfil');
        }}
        changeCv={() => setTool('cv_upload')}
        external={() => void openApplication(job)}
      />
    );
  const overlay = error
    ? 'notice'
    : legal
      ? 'legal'
      : review
        ? 'review'
        : tool
          ? 'tool'
          : confirmVisible
            ? 'confirm'
            : applyWorkspace !== null
              ? 'apply'
              : detail
                ? 'detail'
                : '';
  const closeOverlay = () => {
    if (error) setError('');
    else if (legal) setLegal('');
    else if (review) setReview(null);
    else if (tool) setTool('');
    else if (confirmVisible) setConfirmVisible(false);
    else if (applyWorkspace !== null) setApplyWorkspace(null);
    else setDetail(null);
  };
  if (boot)
    return (
      <SafeAreaView style={s.page}>
        <ActivityIndicator color={c.signal} accessibilityLabel="Carregando sessão" />
      </SafeAreaView>
    );
  const passwordResetAuth = auth;
  return (
    <SafeAreaView style={s.page}>
      <View style={s.header}>
        <Logo />
        <Text style={s.caption}>
          {demo ? 'DEMONSTRAÇÃO · DADOS FICTÍCIOS' : 'Sua próxima oportunidade'}
        </Text>
      </View>

      {!!incoming.pendingId && (
        <View style={s.panel}>
          <Text style={s.body}>
            Uma vaga compartilhada aguarda a conclusão do seu acesso e perfil.
          </Text>
          <Button
            secondary
            label="Tentar abrir vaga compartilhada"
            disabled={!user || !profile?.onboardingCompleted}
            onPress={incoming.retry}
          />
        </View>
      )}
      {busy && <ActivityIndicator color={c.signal} accessibilityLabel="Processando" />}
      {!user && !demo && recoveringPassword && passwordResetAuth ? (
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <ForgotPasswordScreen
            email={email}
            onEmailChange={setEmail}
            onRequestReset={(address) => sendPasswordResetEmail(passwordResetAuth, address)}
            onBack={() => setRecoveringPassword(false)}
          />
        </ScrollView>
      ) : !user && !demo ? (
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.title}>Seu próximo passo começa aqui.</Text>
          <Text style={s.body}>
            Estágio, trainee e primeiro emprego. Encontre oportunidades e acompanhe suas
            candidaturas.
          </Text>
          {configured ? (
            <>
              <Field label="E-mail" value={email} onChange={setEmail} />
              <Field label="Senha" secure value={password} onChange={setPassword} />
              {signup && (
                <>
                  <Field label="Nome" value={name} onChange={setName} />
                  <Button
                    secondary
                    label={accepted ? '✓ Termos aceitos' : 'Aceitar Termos e Privacidade'}
                    onPress={() => setAccepted(!accepted)}
                  />
                  <Button
                    secondary
                    label="Ler Termos e Privacidade"
                    onPress={() => setLegal('Documentos legais')}
                  />
                </>
              )}
              <Button label={signup ? 'Criar conta' : 'Entrar'} onPress={login} disabled={busy} />
              <Button
                secondary
                label={signup ? 'Já tenho conta' : 'Criar uma conta'}
                onPress={() => setSignup(!signup)}
              />
              {!signup && (
                <Button
                  secondary
                  disabled={busy}
                  label="Esqueci minha senha"
                  onPress={() => {
                    setPassword('');
                    setRecoveringPassword(true);
                  }}
                />
              )}
            </>
          ) : (
            <Text style={s.body}>
              A conexão real ainda precisa da configuração Firebase no arquivo .env. Você pode
              explorar os fluxos com dados fictícios.
            </Text>
          )}
          <Button secondary label="Explorar demonstração" onPress={() => run(enterDemo)} />
        </ScrollView>
      ) : !profile || profileError ? (
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.body}>
            {profileError ||
              (profileMissing
                ? 'Seu acesso existe, mas o cadastro não foi concluído. Preencha os dados abaixo para continuar.'
                : 'Não foi possível carregar seu perfil.')}
          </Text>
          {profileMissing && !profileError && (
            <>
              <Field label="Nome para concluir o cadastro" value={name} onChange={setName} />
              <Button
                secondary
                label="Ler Termos e Privacidade"
                onPress={() => setLegal('Documentos legais')}
              />
              <Button
                secondary
                label={accepted ? '✓ Termos aceitos' : 'Aceitar Termos e Privacidade'}
                onPress={() => setAccepted(!accepted)}
              />
              <Button
                label="Concluir meu cadastro"
                disabled={busy || !accepted || name.trim().length < 2}
                onPress={() =>
                  run(async () => {
                    await createMissingProfile(name, accepted);
                    await refreshProfile();
                  })
                }
              />
            </>
          )}
          <Button
            label="Tentar carregar perfil novamente"
            disabled={busy}
            secondary
            onPress={() => run(refreshProfile)}
          />
          <Button
            label="Sair e tentar novamente"
            onPress={() => {
              if (auth) void signOut(auth);
            }}
          />
        </ScrollView>
      ) : !demo && !hasCurrentConsent(profile) ? (
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.title}>Revise os Termos e a Privacidade</Text>
          <Text style={s.body}>
            Confira a versão atual antes de continuar. A autorização para analisar um currículo com
            IA é solicitada separadamente.
          </Text>
          <Button
            label="Ler os documentos completos"
            secondary
            onPress={() => setLegal('Documentos legais')}
          />
          <Button
            label="Li e aceito os Termos e a Privacidade"
            disabled={busy}
            onPress={() =>
              run(async () => {
                const uid = session.current;
                await setDoc(
                  doc(db!, 'users', uid),
                  {
                    termsAccepted: true,
                    termsVersion: TERMS,
                    privacyVersion: PRIVACY,
                    consentAcceptedAt: serverTimestamp(),
                  },
                  { merge: true },
                );
                guard(uid);
                await refreshProfile();
              })
            }
          />
          <Button
            label="Sair"
            secondary
            onPress={() => {
              if (auth) void signOut(auth);
            }}
          />
        </ScrollView>
      ) : !profile.onboardingCompleted ? (
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.title}>O que você procura?</Text>
          <Text style={s.body}>O currículo é opcional. Comece pelas preferências.</Text>
          <Field
            label="Nome"
            value={profile.name}
            onChange={(value) => setProfile({ ...profile, name: value })}
          />
          {OPPORTUNITIES.map((item) => (
            <Button
              key={item.id}
              secondary
              label={`${profile.opportunityType === item.id ? '✓ ' : ''}${item.label}`}
              onPress={() => setProfile({ ...profile, opportunityType: item.id })}
            />
          ))}
          <Text style={s.label}>Área principal</Text>
          {AREAS.map((item) => (
            <Button
              key={item.id}
              secondary
              label={`${profile.areaId === item.id ? '✓ ' : ''}${item.label}`}
              onPress={() => setProfile({ ...profile, areaId: item.id, area: item.label })}
            />
          ))}
          <Text style={s.label}>Modalidades</Text>
          {WORK_MODES.map((mode) => (
            <Button
              key={mode}
              secondary
              label={`${profile.preferredModes?.includes(mode) ? '✓ ' : ''}${mode}`}
              onPress={() =>
                setProfile({ ...profile, preferredModes: toggle(profile.preferredModes, mode) })
              }
            />
          ))}
          <Field
            label="Cidade"
            value={profile.preferredCity || ''}
            onChange={(value) => setProfile({ ...profile, preferredCity: value })}
          />
          <Field
            label="Estado (UF)"
            value={profile.preferredState || ''}
            onChange={(value) =>
              setProfile({ ...profile, preferredState: value.toUpperCase().slice(0, 2) })
            }
          />
          <Button
            label="Concluir e descobrir vagas"
            disabled={
              busy ||
              !profile.opportunityType ||
              !profile.area ||
              !profile.preferredModes?.length ||
              !profile.preferredCity ||
              profile.preferredState?.length !== 2
            }
            onPress={() => run(() => saveProfile({ ...profile, onboardingCompleted: true }))}
          />
        </ScrollView>
      ) : (
        <>
          <ScrollView contentContainerStyle={s.content}>
            <Text style={s.title}>{tab}</Text>
            {tab === 'Descobrir' && (
              <FeedScreen
                demoJobs={demo ? demoJobs : undefined}
                profileOverride={demo ? profile : undefined}
                demoLikes={likes}
                onOpenJob={setDetail}
                renderApply={renderApply}
                onSaveJob={toggleLike}
                onProfile={() => setTab('Perfil')}
                active={!overlay}
              />
            )}
            {tab === 'Salvas' && (
              <>
                {savedJobs.map(renderJob)}
                {!savedJobs.length && <Text style={s.body}>Você ainda não salvou vagas.</Text>}
              </>
            )}
            {tab === 'Candidaturas' && (
              <>
                <Text style={s.body}>
                  Acompanhe os envios pela Hirly e as candidaturas que você confirmou no site da
                  empresa.
                </Text>
                <Button
                  label="Abrir materiais de candidatura"
                  disabled={busy}
                  onPress={() => {
                    if (demo)
                      setError(
                        'Os materiais assistidos exigem uma conta conectada. As candidaturas abaixo são apenas simulações.',
                      );
                    else setApplyWorkspace('');
                  }}
                />
                {!!oneTap.historyError && <Text style={s.body}>{oneTap.historyError}</Text>}
                <Button secondary label="Atualizar histórico de envios" onPress={oneTap.reload} />
                {oneTap.receipts
                  .slice()
                  .sort((a, b) => b.createdAtMs - a.createdAtMs)
                  .map((r) => (
                    <View style={s.panel} key={r.jobId}>
                      <Text style={s.subtitle}>{r.title}</Text>
                      <Text style={s.body}>
                        {r.company} · {receiptLabels[r.state]}
                      </Text>
                      <Text style={s.caption}>
                        {new Date(r.createdAtMs).toLocaleString('pt-BR')}
                      </Text>
                      {!!r.reason && <Text style={s.body}>{r.reason}</Text>}
                    </View>
                  ))}
                {!applications.length && !oneTap.receipts.length && (
                  <Text style={s.body}>Suas candidaturas confirmadas aparecerão aqui.</Text>
                )}
                {applications.map((item) => (
                  <View key={item.jobId} style={s.panel}>
                    <Text style={s.subtitle}>{item.title}</Text>
                    <Text style={s.body}>{item.company}</Text>
                    <Text style={s.caption}>Conclusão no site informada por você</Text>
                    {(['applied', 'interviewing', 'rejected', 'offer', 'hired'] as const).map(
                      (status) => (
                        <Button
                          key={status}
                          secondary={item.status !== status}
                          label={
                            {
                              applied: 'Candidatura enviada',
                              interviewing: 'Entrevista',
                              rejected: 'Não selecionado',
                              offer: 'Proposta',
                              hired: 'Contratado',
                            }[status]
                          }
                          onPress={() =>
                            run(async () => {
                              const uid = session.current;
                              if (!demo && db)
                                await setDoc(
                                  doc(db, 'users', uid, 'applications', item.jobId),
                                  { status, statusUpdatedAt: serverTimestamp() },
                                  { merge: true },
                                );
                              guard(uid);
                              setApplications((previous) =>
                                previous.map((value) =>
                                  value.jobId === item.jobId ? { ...value, status } : value,
                                ),
                              );
                            })
                          }
                        />
                      ),
                    )}
                  </View>
                ))}
              </>
            )}
            {tab === 'Perfil' && (
              <>
                {!demo && user && !user.emailVerified && (
                  <View style={s.panel}>
                    <Text style={s.body}>
                      Confirme seu e-mail para enviar candidaturas pela Hirly e usar recursos de IA.
                    </Text>
                    <Button
                      label="Reenviar e-mail de confirmação"
                      secondary
                      disabled={busy}
                      onPress={() =>
                        run(async () => {
                          await sendEmailVerification(user);
                          setError('Confira sua caixa de entrada e a pasta de spam.');
                        })
                      }
                    />
                    <Button
                      label="Já confirmei meu e-mail"
                      secondary
                      disabled={busy}
                      onPress={() =>
                        run(async () => {
                          await reload(user);
                          await user.getIdToken(true);
                          refreshVerification((value) => value + 1);
                          if (!user.emailVerified)
                            setError(
                              'A confirmação ainda não apareceu. Abra o link recebido e tente novamente.',
                            );
                        })
                      }
                    />
                  </View>
                )}
                <Field
                  label="Nome"
                  value={profile.name}
                  onChange={(value) => setProfile({ ...profile, name: value })}
                />
                <Field
                  label="Curso"
                  value={profile.course || ''}
                  onChange={(value) => setProfile({ ...profile, course: value })}
                />
                <Field
                  label="Instituição"
                  value={profile.university || ''}
                  onChange={(value) => setProfile({ ...profile, university: value })}
                />
                <Field
                  label="Competências (separe por vírgula)"
                  value={skillsText}
                  onChange={setSkillsText}
                />
                <Field
                  label="Telefone de contato (opcional)"
                  value={profile.phone || ''}
                  onChange={(value) => setProfile({ ...profile, phone: value })}
                />
                <Button
                  label="Salvar perfil"
                  onPress={() =>
                    run(() =>
                      saveProfile({
                        ...profile,
                        skills: skillsText
                          .split(',')
                          .map((value) => value.trim())
                          .filter(Boolean)
                          .slice(0, 30),
                      }),
                    )
                  }
                />
                <Button
                  secondary
                  label="Alterar preferências"
                  onPress={() => run(() => saveProfile({ onboardingCompleted: false }))}
                />
                <Text style={s.body}>{profile.cv?.fileName || 'Nenhum currículo enviado'}</Text>
                <Button
                  secondary
                  label="Enviar currículo PDF"
                  disabled={busy}
                  onPress={() => {
                    if (demo)
                      setError(
                        'O envio de PDF exige uma conta conectada. A demonstração não envia arquivos.',
                      );
                    else setTool('cv_upload');
                  }}
                />
                {profile.cv && (
                  <Button
                    secondary
                    label="Remover currículo"
                    disabled={busy}
                    onPress={() => setTool('delete_cv')}
                  />
                )}
                <ProfileDocuments documents={profile.supportingDocuments || []} demo={demo} />
                <FeedbackPanel demo={demo} />
                <Button
                  secondary
                  label="Orientações sobre o perfil com IA"
                  onPress={() => analyze('cv_coach')}
                />
                <Button
                  secondary
                  label="Termos e Privacidade"
                  onPress={() => setLegal('Documentos legais')}
                />
                {admin && (
                  <Button
                    secondary
                    label="Administração de vagas"
                    onPress={() => setTab('Administração')}
                  />
                )}
                <Button
                  secondary
                  label="Sair"
                  onPress={() =>
                    run(async () => {
                      if (demo) {
                        session.current = '';
                        setDemo(false);
                        setProfile(null);
                        setSavedJobs([]);
                        setApplications([]);
                        setLikes([]);
                        setPending(null);
                      } else if (auth) await signOut(auth);
                    })
                  }
                />
                <Button secondary label="Excluir conta" onPress={() => setTool('delete_account')} />
              </>
            )}
            {tab === 'Administração' && admin && <AdminJobs />}
          </ScrollView>
          <MainDock selected={tab} onSelect={setTab} />
        </>
      )}
      <Modal
        visible={!!overlay}
        transparent={['notice', 'tool', 'confirm'].includes(overlay)}
        animationType="fade"
        onRequestClose={closeOverlay}
      >
        {overlay === 'detail' && (
          <>
            <SafeAreaView style={s.page}>
              <ScrollView contentContainerStyle={s.content}>
                {detail && (
                  <>
                    <Button secondary label="Voltar" onPress={() => setDetail(null)} />
                    <Text style={s.title}>{detail.title}</Text>
                    <Text style={s.body}>
                      {detail.company} · {detail.location}
                    </Text>
                    <Text style={s.body}>{detail.description}</Text>
                    <Text style={s.subtitle}>Requisitos</Text>
                    {detail.requiredSkills?.map((value) => (
                      <Text key={value} style={s.body}>
                        • {value}
                      </Text>
                    ))}
                    <Text style={s.body}>
                      {computeMatchScore(detail, profile || {}).reasons.join('\n') ||
                        'Dados insuficientes para avaliar a compatibilidade.'}
                    </Text>
                    <Text style={s.caption}>
                      Compatibilidade é uma orientação, não probabilidade de contratação.
                    </Text>
                    {renderApply(detail)}
                    <Button
                      secondary
                      label="Salvar / remover vaga"
                      onPress={() => toggleLike(detail)}
                    />
                    <Button
                      secondary
                      label="Compartilhar vaga"
                      onPress={() => {
                        if (demo) setError('Esta vaga é fictícia e não possui link público.');
                        else
                          void Share.share({
                            message: `${detail.title} — ${detail.company}\n${detail.applyUrl}`,
                          });
                      }}
                    />
                    <Button
                      secondary
                      label="Preparar materiais de candidatura"
                      disabled={busy}
                      onPress={() => {
                        if (demo)
                          setError('A preparação usa seu perfil real e exige uma conta conectada.');
                        else {
                          setApplyWorkspace(detail.id);
                          setDetail(null);
                        }
                      }}
                    />
                    <Button
                      secondary
                      label="Resumo da vaga com IA"
                      onPress={() => analyze('job_summary')}
                    />
                    <Button
                      secondary
                      label="Analisar compatibilidade com IA"
                      onPress={() => analyze('match_explanation')}
                    />
                    <Button
                      secondary
                      label="Denunciar vaga"
                      onPress={() => {
                        setReportReason('other');
                        setReportText('');
                        setTool('report');
                      }}
                    />
                  </>
                )}
              </ScrollView>
            </SafeAreaView>
          </>
        )}
        {overlay === 'confirm' && (
          <>
            <View style={s.overlay}>
              <View style={s.panel}>
                <Text style={s.subtitle}>
                  {demo
                    ? 'Simulação: candidatura concluída?'
                    : 'Você concluiu a candidatura no site?'}
                </Text>
                <Text style={s.body}>
                  Abrir o site não significa enviar. O registro depende da sua confirmação.
                </Text>
                <Button label="Sim, me candidatei" onPress={() => confirm(true)} />
                <Button secondary label="Ainda não" onPress={() => confirm(false)} />
                <Button secondary label="Lembrar depois" onPress={() => setConfirmVisible(false)} />
              </View>
            </View>
          </>
        )}
        {overlay === 'tool' && (
          <>
            <View style={s.overlay}>
              <ScrollView style={s.panel} contentContainerStyle={{ paddingBottom: 20 }}>
                <Text style={s.subtitle}>
                  {tool === 'cv_upload'
                    ? 'Seu currículo'
                    : tool === 'delete_account'
                      ? 'Excluir sua conta?'
                      : tool === 'report'
                        ? 'Denunciar vaga'
                        : tool === 'delete_cv'
                          ? 'Remover currículo?'
                          : 'Orientação de IA'}
                </Text>
                {tool === 'cv_upload' ? (
                  <CVUploadView
                    onDone={(_hasCv, extracted) => {
                      setTool('');
                      if (extracted) setReview(extracted as Record<string, unknown>);
                    }}
                  />
                ) : tool === 'report' ? (
                  <>
                    <Text style={s.body}>
                      Escolha o motivo. A denúncia será revisada pela equipe.
                    </Text>
                    {Object.entries({
                      fake: 'Possível fraude',
                      broken_link: 'Link não funciona',
                      closed: 'Vaga encerrada',
                      discrimination: 'Discriminação',
                      salary_lie: 'Remuneração incorreta',
                      duplicate: 'Duplicada',
                      other: 'Outro',
                    }).map(([key, label]) => (
                      <Button
                        key={key}
                        secondary={reportReason !== key}
                        label={label}
                        onPress={() => setReportReason(key)}
                      />
                    ))}
                    <Field
                      label="Detalhes (opcional)"
                      value={reportText}
                      onChange={(value) => setReportText(value.slice(0, 600))}
                    />
                    <Button
                      label="Enviar denúncia"
                      disabled={busy}
                      onPress={() =>
                        run(async () => {
                          if (demo || !functions) {
                            setError('Denúncia simulada. Nenhum dado enviado.');
                            setTool('');
                            return;
                          }
                          if (!detail) return;
                          await httpsCallable(
                            functions,
                            'reportJob',
                          )({ jobId: detail.id, reason: reportReason, details: reportText });
                          setTool('');
                          setError('Denúncia registrada para revisão.');
                        })
                      }
                    />
                  </>
                ) : tool === 'delete_cv' ? (
                  <>
                    <Text style={s.body}>
                      O PDF será removido da sua conta. Você poderá enviar outro depois.
                    </Text>
                    <Button
                      label="Confirmar remoção do currículo"
                      disabled={busy}
                      onPress={() =>
                        run(async () => {
                          await deleteCV();
                          await refreshProfile();
                          setTool('');
                        })
                      }
                    />
                  </>
                ) : tool === 'delete_account' ? (
                  <>
                    <Text style={s.body}>
                      A solicitação bloqueia sua conta e inicia limpeza recuperável. A conclusão
                      pode ocorrer em segundo plano. Esta ação não recolhe dados já enviados a
                      empresas.
                    </Text>
                    <Button
                      label="Confirmar solicitação de exclusão"
                      onPress={() =>
                        run(async () => {
                          if (demo) {
                            await AsyncStorage.multiRemove(['hirly:demo:v1', DEMO_APPLY_KEY]);
                            setDemo(false);
                            setProfile(null);
                          } else if (functions && auth) {
                            const response = await httpsCallable(functions, 'deleteMyAccount')({});
                            const data = response.data as { deleted?: boolean };
                            await signOut(auth);
                            setError(
                              data.deleted
                                ? 'Conta excluída.'
                                : 'Solicitação recebida. Sua conta foi bloqueada e a limpeza continua.',
                            );
                          }
                          setTool('');
                        })
                      }
                    />
                  </>
                ) : (
                  <AIResult value={result} />
                )}
                <Button secondary label="Fechar" onPress={() => setTool('')} />
              </ScrollView>
            </View>
          </>
        )}
        {overlay === 'review' && (
          <>
            <SafeAreaView style={s.page}>
              <ScrollView contentContainerStyle={s.content}>
                <Text style={s.title}>Revise os dados extraídos</Text>
                <Text style={s.body}>
                  Remova campos que você não deseja aplicar. O e-mail do login será preservado.
                </Text>
                {review &&
                  Object.entries(review).map(([key, value]) => (
                    <View style={s.panel} key={key}>
                      <Text style={s.label}>{key}</Text>
                      <Text style={s.body}>
                        {typeof value === 'string' ? value : JSON.stringify(value)}
                      </Text>
                      <Button
                        secondary
                        label={`Remover ${key}`}
                        onPress={() =>
                          setReview((previous) => {
                            const copy = { ...previous };
                            delete copy[key];
                            return copy;
                          })
                        }
                      />
                    </View>
                  ))}
                <Button
                  label="Aplicar campos revisados"
                  onPress={() =>
                    run(async () => {
                      const patch = buildReviewedCvProfilePatch(review || {}, new Set());
                      await saveProfile(patch);
                      setReview(null);
                    })
                  }
                />
                <Button secondary label="Descartar extração" onPress={() => setReview(null)} />
              </ScrollView>
            </SafeAreaView>
          </>
        )}
        {overlay === 'apply' && (
          <>
            <SafeAreaView style={s.page}>
              {applyWorkspace !== null && (
                <ApplyWorkspace
                  initialJobId={applyWorkspace || undefined}
                  onClose={() => setApplyWorkspace(null)}
                />
              )}
            </SafeAreaView>
          </>
        )}
        {overlay === 'legal' && (
          <>
            <SafeAreaView style={s.page}>
              <ScrollView contentContainerStyle={s.content}>
                <Text style={s.title}>Termos e Privacidade</Text>
                <LegalText />
                <Button label="Voltar" onPress={() => setLegal('')} />
              </ScrollView>
            </SafeAreaView>
          </>
        )}
        {overlay === 'notice' && (
          <View style={s.overlay}>
            <View style={s.panel}>
              <Text accessibilityRole="alert" style={s.body}>
                {error}
              </Text>
              <Button label="Fechar aviso" onPress={() => setError('')} />
            </View>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  header: { paddingHorizontal: 24, paddingVertical: 18, borderBottomWidth: 1, borderColor: c.line },
  logo: { fontSize: 34, fontWeight: '900', color: c.text },
  caption: { color: c.muted, fontSize: 12, marginVertical: 8, lineHeight: 18 },
  content: { padding: 24, width: '100%', maxWidth: 680, alignSelf: 'center', paddingBottom: 40 },
  title: { fontSize: 29, fontWeight: '800', color: c.text, marginBottom: 18 },
  subtitle: { fontSize: 21, fontWeight: '700', color: c.text, marginBottom: 10 },
  text: { color: c.text },
  body: { color: c.muted, lineHeight: 23, fontSize: 15, marginBottom: 16 },
  label: { color: c.text, fontSize: 14, marginBottom: 6 },
  input: {
    color: c.text,
    backgroundColor: c.surf,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 8,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  button: {
    backgroundColor: c.signal,
    padding: 14,
    borderRadius: 8,
    marginVertical: 5,
    minHeight: 46,
    justifyContent: 'center',
  },
  secondary: { backgroundColor: c.elevated, borderWidth: 1, borderColor: c.line },
  buttonText: { color: 'white', fontWeight: '600', textAlign: 'center' },
  card: { backgroundColor: c.paper, padding: 22, borderRadius: 8, marginBottom: 20 },
  company: { color: '#4C5470', marginBottom: 12, fontSize: 14 },
  jobTitle: { fontSize: 25, fontWeight: '800', color: c.paperInk, marginBottom: 12 },
  ink: { color: '#424A60', lineHeight: 21 },
  salary: { color: '#374AB4', fontSize: 20, fontWeight: '700', marginVertical: 12 },
  panel: {
    backgroundColor: c.surf,
    borderRadius: 8,
    padding: 20,
    marginVertical: 8,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  error: { backgroundColor: '#4C2433', margin: 12, padding: 12, borderRadius: 8 },
  dock: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: c.line,
    backgroundColor: c.surf,
    paddingVertical: 18,
  },
  dockItem: { flex: 1, alignItems: 'center', minHeight: 30, justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: '#000C', justifyContent: 'center', padding: 22 },
});
