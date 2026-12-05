#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const requireFromFunctions = createRequire(path.join(__dirname, '../functions/package.json'));
const admin = requireFromFunctions('firebase-admin');
const {
  JOB_PARSER_VERSION,
  JOB_SCHEMA_VERSION,
  canPublishJob,
  normalizeUrl,
} = require('../functions/shared/jobPipeline');

const EXPECTED_PROJECT = 'job-swipe-o678qx';
const DATASET_VERSION = 'match-pilot-v2';
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const useApplicationDefault = args.includes('--application-default');
const valueFor = (name) => args.find((argument) => argument.startsWith(`${name}=`))?.slice(name.length + 1);
const expectedCurrent = Number(valueFor('--expected-current'));
const confirmedProject = valueFor('--confirm-project');

const fail = (message) => {
  throw new Error(message);
};

const resolveAdminCredential = () => {
  const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credentialPath) {
    const resolvedCredentialPath = path.resolve(credentialPath);
    if (!fs.existsSync(resolvedCredentialPath)) fail('Arquivo de credencial não encontrado.');
    const serviceAccount = JSON.parse(fs.readFileSync(resolvedCredentialPath, 'utf8'));
    if (serviceAccount.type !== 'service_account' || serviceAccount.project_id !== EXPECTED_PROJECT) {
      fail(`Credencial não pertence ao projeto esperado ${EXPECTED_PROJECT}.`);
    }
    return admin.credential.cert(serviceAccount);
  }

  if (!useApplicationDefault) {
    fail('Defina GOOGLE_APPLICATION_CREDENTIALS ou use --application-default após executar gcloud auth application-default login.');
  }
  return admin.credential.applicationDefault();
};

if (apply) {
  if (confirmedProject !== EXPECTED_PROJECT) {
    fail(`Para aplicar, confirme --confirm-project=${EXPECTED_PROJECT}.`);
  }
}

if (admin.apps.length === 0) {
  admin.initializeApp({
    credential: resolveAdminCredential(),
    projectId: EXPECTED_PROJECT,
  });
}

const db = admin.firestore();
const { Timestamp } = admin.firestore;

const areaSettings = {
  finance: {
    area: 'Finanças, Controladoria & Riscos',
    areaId: 'finance_accounting',
    gradientColors: ['#6F7DFF', '#9F6BFF'],
    companyIndustry: 'Serviços financeiros',
    targetCourses: ['Administração', 'Ciências Contábeis', 'Economia', 'Engenharia de Produção'],
  },
  operations: {
    area: 'Operações, Estratégia & Projetos',
    areaId: 'business_sales',
    gradientColors: ['#4FC3F7', '#6F7DFF'],
    companyIndustry: 'Tecnologia e serviços empresariais',
    targetCourses: ['Administração', 'Economia', 'Engenharia de Produção', 'Relações Internacionais'],
  },
  data: {
    area: 'Dados & Business Intelligence',
    areaId: 'data_analytics',
    gradientColors: ['#5AC8FA', '#7C83FF'],
    companyIndustry: 'Tecnologia e análise de dados',
    targetCourses: ['Ciência da Computação', 'Sistemas de Informação', 'Estatística', 'Engenharias', 'Economia'],
  },
};

const definitions = [
  {
    id: 'match_test_01', group: 'finance', title: 'Estágio em Planejamento Financeiro',
    company: 'Empresa Teste Aurora', subarea: 'Planejamento financeiro', type: 'Híbrido', salaryMin: 2200, salaryMax: 2500,
    requiredSkills: ['Excel', 'Raciocínio analítico', 'Contabilidade básica'],
    skills: ['Orçamento', 'Fluxo de caixa'], differentials: ['Power BI', 'Inglês intermediário'],
  },
  {
    id: 'match_test_02', group: 'finance', title: 'Estágio em Controladoria',
    company: 'Empresa Teste Prisma', subarea: 'Controladoria', type: 'Presencial', salaryMin: 2000, salaryMax: 2300,
    requiredSkills: ['Excel avançado', 'Contabilidade básica', 'Atenção a detalhes'],
    skills: ['Fechamento gerencial', 'Conciliação'], differentials: ['Power BI', 'ERP'],
  },
  {
    id: 'match_test_03', group: 'finance', title: 'Estágio em Risco de Crédito',
    company: 'Empresa Teste Atlas', subarea: 'Riscos', type: 'Híbrido', salaryMin: 2300, salaryMax: 2700,
    requiredSkills: ['Excel', 'Estatística', 'Raciocínio analítico'],
    skills: ['Risco de crédito', 'Análise financeira'], differentials: ['SQL', 'Python'],
  },
  {
    id: 'match_test_04', group: 'finance', title: 'Estágio em Tesouraria',
    company: 'Empresa Teste Horizonte', subarea: 'Tesouraria', type: 'Presencial', salaryMin: 1900, salaryMax: 2200,
    requiredSkills: ['Excel', 'Matemática financeira', 'Organização'],
    skills: ['Fluxo de caixa', 'Conciliação bancária'], differentials: ['Inglês intermediário', 'ERP'],
  },
  {
    id: 'match_test_05', group: 'finance', title: 'Estágio em Controles Internos',
    company: 'Empresa Teste Vértice', subarea: 'Controles e riscos', type: 'Remoto', salaryMin: 2100, salaryMax: 2400,
    requiredSkills: ['Excel', 'Comunicação escrita', 'Atenção a detalhes'],
    skills: ['Controles internos', 'Mapeamento de riscos'], differentials: ['Power BI', 'Compliance'],
  },
  {
    id: 'match_test_06', group: 'operations', title: 'Estágio em Estratégia e Novos Negócios',
    company: 'Empresa Teste Lume', subarea: 'Estratégia', type: 'Híbrido', salaryMin: 2200, salaryMax: 2600,
    requiredSkills: ['Excel', 'Pesquisa de mercado', 'Comunicação'],
    skills: ['Análise estratégica', 'Modelagem de negócios'], differentials: ['PowerPoint', 'Inglês intermediário'],
  },
  {
    id: 'match_test_07', group: 'operations', title: 'Estágio em Gestão de Projetos',
    company: 'Empresa Teste Nexo', subarea: 'Projetos', type: 'Híbrido', salaryMin: 2000, salaryMax: 2400,
    requiredSkills: ['Organização', 'Excel', 'Comunicação'],
    skills: ['Gestão de projetos', 'Indicadores'], differentials: ['Scrum', 'Power BI'],
  },
  {
    id: 'match_test_08', group: 'operations', title: 'Estágio em Operações e Processos',
    company: 'Empresa Teste Órbita', subarea: 'Operações', type: 'Presencial', salaryMin: 1900, salaryMax: 2200,
    requiredSkills: ['Excel', 'Mapeamento de processos', 'Raciocínio analítico'],
    skills: ['Melhoria contínua', 'Indicadores operacionais'], differentials: ['Lean', 'Power BI'],
  },
  {
    id: 'match_test_09', group: 'operations', title: 'Estágio em Planejamento de Demanda',
    company: 'Empresa Teste Ponte', subarea: 'Planejamento', type: 'Presencial', salaryMin: 2100, salaryMax: 2500,
    requiredSkills: ['Excel avançado', 'Estatística', 'Organização'],
    skills: ['Previsão de demanda', 'Planejamento operacional'], differentials: ['SQL', 'Power BI'],
  },
  {
    id: 'match_test_10', group: 'operations', title: 'Estágio em PMO e Transformação',
    company: 'Empresa Teste Farol', subarea: 'PMO', type: 'Remoto', salaryMin: 2200, salaryMax: 2500,
    requiredSkills: ['PowerPoint', 'Excel', 'Comunicação escrita'],
    skills: ['Gestão de portfólio', 'Acompanhamento de projetos'], differentials: ['Scrum', 'Inglês intermediário'],
  },
  {
    id: 'match_test_11', group: 'data', title: 'Estágio em Business Intelligence',
    company: 'Empresa Teste Pulso', subarea: 'Business Intelligence', type: 'Híbrido', salaryMin: 2300, salaryMax: 2700,
    requiredSkills: ['Power BI', 'SQL', 'Excel'],
    skills: ['Dashboards', 'Indicadores'], differentials: ['Python', 'Modelagem de dados'],
  },
  {
    id: 'match_test_12', group: 'data', title: 'Estágio em Analytics de Negócios',
    company: 'Empresa Teste Cobalto', subarea: 'Analytics', type: 'Híbrido', salaryMin: 2200, salaryMax: 2600,
    requiredSkills: ['SQL', 'Estatística', 'Raciocínio analítico'],
    skills: ['Análise de dados', 'Métricas de negócio'], differentials: ['Python', 'Power BI'],
  },
  {
    id: 'match_test_13', group: 'data', title: 'Estágio em Dados para Finanças',
    company: 'Empresa Teste Mosaico', subarea: 'Dados financeiros', type: 'Presencial', salaryMin: 2100, salaryMax: 2500,
    requiredSkills: ['Excel avançado', 'SQL', 'Contabilidade básica'],
    skills: ['Automação de relatórios', 'Análise financeira'], differentials: ['Python', 'Power BI'],
  },
  {
    id: 'match_test_14', group: 'data', title: 'Estágio em Inteligência de Mercado',
    company: 'Empresa Teste Sinal', subarea: 'Inteligência de mercado', type: 'Presencial', salaryMin: 2000, salaryMax: 2400,
    requiredSkills: ['Excel', 'Pesquisa de mercado', 'Comunicação'],
    skills: ['Análise competitiva', 'Visualização de dados'], differentials: ['Power BI', 'Inglês intermediário'],
  },
  {
    id: 'match_test_15', group: 'data', title: 'Estágio em Automação de Relatórios',
    company: 'Empresa Teste Fluxo', subarea: 'Automação e BI', type: 'Remoto', salaryMin: 2300, salaryMax: 2700,
    requiredSkills: ['Power BI', 'Excel', 'Raciocínio lógico'],
    skills: ['Automação', 'Dashboards'], differentials: ['SQL', 'Python'],
  },
];

const workModeId = (type) => ({ Remoto: 'remote', Híbrido: 'hybrid', Presencial: 'onsite' })[type];
const brl = (value) => `R$ ${value.toLocaleString('pt-BR')}`;

const buildJobs = () => {
  const now = Date.now();
  return definitions.map((definition, index) => {
    const area = areaSettings[definition.group];
    const suffix = definition.id.replace('match_test_', '');
    const jobId = `match_test_v2_${suffix}`;
    const publishedAt = Timestamp.fromMillis(now - (index + 1) * 86_400_000);
    const timestamp = Timestamp.fromMillis(now);
    const deadline = Timestamp.fromMillis(now + (45 + index) * 86_400_000);
    const expiresAt = Timestamp.fromMillis(now + (60 + index) * 86_400_000);
    const sourceUrl = `https://example.com/?hirly_job=${jobId}&dataset=${DATASET_VERSION}`;
    const responsibilities = [...definition.skills, definition.subarea].join(', ');
    const job = {
      title: definition.title,
      company: definition.company,
      externalId: jobId,
      applyUrl: sourceUrl,
      sourceUrl,
      sourceUrlNormalized: normalizeUrl(sourceUrl),
      companyDomain: 'example.com',
      location: definition.type === 'Remoto' ? 'Remoto — São Paulo, SP' : 'São Paulo, SP',
      city: 'São Paulo',
      state: 'SP',
      country: 'BR',
      type: definition.type,
      workMode: definition.type,
      workModeId: workModeId(definition.type),
      contractType: 'Estágio',
      contractTypeId: 'internship',
      hoursPerWeek: 30,
      contractDuration: '12 meses, com possibilidade de renovação',
      salary: `${brl(definition.salaryMin)} – ${brl(definition.salaryMax)}`,
      salaryMin: definition.salaryMin,
      salaryMax: definition.salaryMax,
      salaryCurrency: 'BRL',
      salaryPeriod: 'mensal',
      salaryDisclosed: true,
      compensationText: `Bolsa mensal entre ${brl(definition.salaryMin)} e ${brl(definition.salaryMax)}, conforme etapa acadêmica.`,
      description: `Vaga sintética e claramente identificada para testar a jornada Hirly em ${definition.subarea}. A pessoa estagiária apoiará atividades de ${responsibilities}, organizará informações, acompanhará indicadores e apresentará aprendizados ao time. A rotina inclui integração estruturada, acompanhamento semanal, objetivos claros de desenvolvimento e feedback mensal. Não é exigida experiência profissional anterior; projetos acadêmicos e pessoais podem ser usados como evidência.`,
      skills: definition.skills,
      requiredSkills: definition.requiredSkills,
      mustHaveSkills: definition.requiredSkills,
      differentials: definition.differentials,
      niceToHaveSkills: definition.differentials,
      englishLevel: definition.differentials.some((item) => item.includes('Inglês')) ? 'Intermediário' : 'Não exige',
      experienceYears: 0,
      benefits: ['Bolsa-auxílio', 'Vale-refeição', 'Vale-transporte ou auxílio home office', 'Seguro de vida', 'Programa de desenvolvimento', 'Day off no aniversário'],
      benefitsHighlights: ['Bolsa-auxílio', 'Desenvolvimento acompanhado'],
      area: area.area,
      areaId: area.areaId,
      subarea: definition.subarea,
      tags: ['piloto', 'teste de match', definition.group],
      educationLevel: 'Cursando Superior',
      targetCourses: area.targetCourses,
      targetSemester: 'Do 2º ao penúltimo semestre',
      companySize: '201-1k',
      companyIndustry: area.companyIndustry,
      companyDescription: `${definition.company} é uma empresa fictícia criada exclusivamente para validar o beta da Hirly sem representar uma oportunidade real.`,
      companyWebsite: 'https://example.com/',
      applicantsCount: 0,
      viewsCount: 0,
      publishedAt,
      applicationDeadline: deadline,
      expectedStartDate: Timestamp.fromMillis(now + 75 * 86_400_000),
      lastVerifiedAt: timestamp,
      expiresAt,
      gradientColors: area.gradientColors,
      source: 'manual',
      schemaVersion: JOB_SCHEMA_VERSION,
      parserVersion: JOB_PARSER_VERSION,
      reviewedAt: timestamp,
      reviewedBy: 'system:synthetic-match-test',
      verificationStatus: 'verified',
      reportsCount: 0,
      moderationStatus: 'clear',
      status: 'live',
      isActive: true,
      featured: index < 3,
      aiTags: [definition.group, definition.subarea, 'estágio'],
      aiSeniority: 'estagiario',
      aiRedFlags: [],
      aiQualityScore: 100,
      aiTaggedAt: now,
      isTestData: true,
      testDatasetVersion: DATASET_VERSION,
      createdAt: Timestamp.fromMillis(now - index * 60_000),
      updatedAt: timestamp,
    };
    const publication = canPublishJob(job, { now });
    if (!publication.allowed) {
      const details = publication.audit.issues.map((item) => `${item.field}:${item.code}`).join(', ');
      fail(`${definition.id} não passou na validação de publicação: ${details}`);
    }
    return {
      id: jobId,
      data: {
        ...job,
        fieldStates: publication.audit.fieldStates,
        qualityScore: publication.audit.qualityScore,
        curationScore: publication.audit.qualityScore,
        curationStatus: publication.audit.curationStatus,
        curationReasons: ['Catálogo sintético validado para o piloto'],
        curationWarnings: publication.audit.issues.map((item) => item.message),
      },
    };
  });
};

const countDescendants = async (documentReference) => {
  let count = 0;
  const collections = await documentReference.listCollections();
  const names = [];
  for (const collectionReference of collections) {
    names.push(collectionReference.id);
    const snapshot = await collectionReference.get();
    count += snapshot.size;
    for (const child of snapshot.docs) count += await countDescendants(child.ref);
  }
  return { count, names };
};

const inventory = async () => {
  const references = await db.collection('jobs').listDocuments();
  const rows = [];
  for (const reference of references.sort((left, right) => left.id.localeCompare(right.id))) {
    const snapshot = await reference.get();
    const descendants = await countDescendants(reference);
    rows.push({
      id: reference.id,
      exists: snapshot.exists,
      status: snapshot.exists ? snapshot.get('status') ?? null : null,
      isActive: snapshot.exists ? snapshot.get('isActive') === true : false,
      isTestData: snapshot.exists ? snapshot.get('isTestData') === true : false,
      testDatasetVersion: snapshot.exists ? snapshot.get('testDatasetVersion') ?? null : null,
      descendantDocuments: descendants.count,
      subcollections: descendants.names,
    });
  }
  return rows;
};

const main = async () => {
  const current = await inventory();
  console.log(JSON.stringify({ project: EXPECTED_PROJECT, currentCount: current.length, current }, null, 2));
  if (!apply) {
    console.log('Inventário concluído. Nenhuma escrita foi feita.');
    console.log('Para inserir ou atualizar apenas as 15 vagas sintéticas, use --apply --confirm-project=job-swipe-o678qx com GOOGLE_APPLICATION_CREDENTIALS ou --application-default.');
    return;
  }
  if (Number.isInteger(expectedCurrent) && expectedCurrent >= 0 && current.length !== expectedCurrent) {
    fail(`Contagem mudou: esperada ${expectedCurrent}, encontrada ${current.length}. Nada foi alterado.`);
  }
  if (current.length > 500) fail('Mais de 500 documentos de vaga; revisão manual obrigatória.');

  const jobs = buildJobs();
  const desiredIds = new Set(jobs.map((job) => job.id));
  if (desiredIds.size !== 15) fail('O conjunto novo precisa conter exatamente 15 IDs únicos.');

  const conflicts = current.filter((row) => desiredIds.has(row.id) && !row.isTestData);
  if (conflicts.length > 0) {
    fail(`IDs de teste já pertencem a vagas não sintéticas: ${conflicts.map((row) => row.id).join(', ')}.`);
  }

  const writeBatch = db.batch();
  const previousTestJobs = current.filter((row) => row.isTestData && !desiredIds.has(row.id));
  for (const row of previousTestJobs) {
    writeBatch.update(db.collection('jobs').doc(row.id), {
      status: 'archived',
      isActive: false,
      updatedAt: Timestamp.now(),
    });
  }
  for (const job of jobs) writeBatch.set(db.collection('jobs').doc(job.id), job.data);
  await writeBatch.commit();

  const inserted = await Promise.all(Array.from(desiredIds).map((id) => db.collection('jobs').doc(id).get()));
  const invalid = inserted.filter((snapshot) => !snapshot.exists
    || snapshot.get('isTestData') !== true
    || snapshot.get('status') !== 'live'
    || snapshot.get('isActive') !== true
    || snapshot.get('verificationStatus') !== 'verified'
    || snapshot.get('curationStatus') !== 'approved');
  if (invalid.length > 0) {
    fail(`Validação final falhou para: ${invalid.map((snapshot) => snapshot.id).join(', ')}.`);
  }

  const final = await inventory();
  const activeTestJobs = final.filter((row) => row.isTestData && row.status === 'live' && row.isActive);
  if (activeTestJobs.length !== 15) {
    fail(`Esperadas 15 vagas sintéticas ativas; encontradas ${activeTestJobs.length}.`);
  }

  console.log(JSON.stringify({
    project: EXPECTED_PROJECT,
    written: jobs.length,
    archivedPreviousTestJobs: previousTestJobs.length,
    finalCount: final.length,
    liveTestCount: activeTestJobs.length,
    dataset: DATASET_VERSION,
    mode: 'replace_active_test_catalog',
  }, null, 2));
};

main().catch((error) => {
  console.error(`Reset falhou: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
  process.exitCode = 1;
});
