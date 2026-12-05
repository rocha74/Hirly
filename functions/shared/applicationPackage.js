'use strict';
const { createHash } = require('node:crypto');
const SCHEMA_VERSION = '2026-07-31';
const GENERATOR_VERSION = 'apply-generator-recovered-v1';
const canonical = (value) => {
  if (value == null || typeof value !== 'object') return value;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (Array.isArray(value)) return value.map(canonical);
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .filter((key) => value[key] !== undefined && typeof value[key] !== 'function')
      .map((key) => [key, canonical(value[key])]),
  );
};
const fingerprint = (value) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');
const jobContentFingerprint = (job) =>
  fingerprint(
    Object.fromEntries(
      [
        'id',
        'title',
        'company',
        'description',
        'requiredSkills',
        'differentials',
        'location',
        'city',
        'state',
        'workMode',
        'type',
        'salary',
        'salaryMin',
        'salaryMax',
        'contractType',
        'applyUrl',
        'applicationDeadline',
        'expiresAt',
      ].map((key) => [key, job[key]]),
    ),
  );
const inputFingerprint = (input) =>
  fingerprint({
    generator: GENERATOR_VERSION,
    job: input.job,
    profile: input.profile,
    facts: input.professionalFacts || [],
    answers: input.approvedAnswers || [],
  });
const source = (type, referenceId, label) => ({ type, referenceId, label });
const content = (value, sources, now, generated = true) => ({
  content: value,
  sources,
  confidence: 'high',
  generated,
  sensitive: false,
  reviewStatus: 'pending',
  needsReview: true,
  justification: 'Organizado somente com informações disponíveis.',
  updatedAt: now,
});
const collectCandidateFacts = ({ profile = {}, professionalFacts = [], approvedAnswers = [] }) => {
  const facts = [];
  for (const key of ['name', 'email', 'phone', 'course', 'university', 'skills']) {
    const value = profile[key];
    if (value != null && value !== '' && (!Array.isArray(value) || value.length))
      facts.push({
        id: `profile:${key}`,
        key,
        value,
        source: source('candidate_profile', key, 'Informação do perfil'),
        confidence: 'high',
      });
  }
  for (const fact of professionalFacts)
    if (fact.approved === true || fact.status === 'approved')
      facts.push({
        ...fact,
        source: source('approved_professional_fact', fact.id, 'Fato aprovado pelo candidato'),
      });
  for (const answer of approvedAnswers)
    if (answer.approved && answer.reviewed && !answer.generated && !answer.sensitive)
      facts.push({
        id: `answer:${answer.id}`,
        key: answer.category || 'answer',
        value: answer.answer,
        source: source('approved_answer', answer.id, 'Resposta escrita pelo candidato'),
      });
  return facts;
};
const normalizeSkill = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#. ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const generateApplicationPackage = async (input) => {
  const { job, profile = {}, candidateId, packageId = job.id, nowTimestamp = Date.now() } = input;
  const facts = collectCandidateFacts(input);
  const skills = (profile.skills || []).map(normalizeSkill);
  const requirements = (job.requiredSkills || []).map((label, index) => ({
    id: `required-${index}`,
    label,
    required: true,
    eliminatory: false,
    sources: [source('job_description', job.id, 'Requisito publicado')],
    confidence: 'high',
  }));
  const matched = requirements.filter((req) => skills.includes(normalizeSkill(req.label)));
  const missing = requirements.filter((req) => !matched.includes(req));
  const cvPath = profile.cv?.storagePath || null;
  const jobSource = source('job_description', job.id, 'Descrição da vaga');
  const profileSources = facts
    .filter((fact) => ['course', 'skills'].includes(fact.key))
    .map((fact) => fact.source);
  const pitch = profileSources.length
    ? content(
        `Tenho interesse na oportunidade de ${job.title}. ${profile.course ? `Minha formação é em ${profile.course}.` : ''}${profile.skills?.length ? ` Minhas competências declaradas incluem ${profile.skills.join(', ')}.` : ''}`,
        profileSources,
        nowTimestamp,
      )
    : null;
  const answers = (input.approvedAnswers || [])
    .filter(
      (answer) =>
        answer.approved && answer.reviewed && answer.generated === false && !answer.sensitive,
    )
    .map((answer) => ({
      ...answer,
      id: answer.id,
      packageId,
      sources: [source('approved_answer', answer.id, 'Resposta anterior escrita pelo candidato')],
      reused: true,
      reviewed: false,
      approved: false,
      updatedAt: nowTimestamp,
    }));
  return {
    id: packageId,
    jobId: job.id,
    candidateId,
    status: 'package_ready',
    generationState: 'ready_for_review',
    matchScore: input.matchScore || 0,
    jobSummary: content(
      `${job.title} — ${job.company}. ${job.description || ''}`.slice(0, 4000),
      [jobSource],
      nowTimestamp,
    ),
    requiredRequirements: requirements,
    desiredRequirements: (job.differentials || []).map((label, index) => ({
      id: `desired-${index}`,
      label,
      sources: [jobSource],
      confidence: 'high',
    })),
    matchedRequirements: matched,
    missingRequirements: missing,
    risks: [],
    recommendedResumeId: cvPath
      ? profile.cv.id ||
        cvPath
          .split('/')
          .pop()
          .replace(/\.pdf$/, '')
      : null,
    resumeStoragePath: cvPath,
    resumeSnapshot: cvPath
      ? { storagePath: cvPath, uploadedAt: profile.cv.uploadedAt || null }
      : null,
    adaptedResume: null,
    pitch,
    coverLetter: null,
    answers,
    pendingInformation: [],
    warnings: [],
    checklist: [
      {
        id: 'review_requirements',
        label: 'Conferir os requisitos no site oficial',
        completed: false,
        required: true,
        sources: [jobSource],
        confidence: 'high',
      },
    ],
    createdAt: input.createdAt || nowTimestamp,
    updatedAt: nowTimestamp,
    generatorVersion: GENERATOR_VERSION,
    confidence: 'high',
    revision: input.revision || 1,
    approvedRevision: null,
    approvedAt: null,
    schemaVersion: SCHEMA_VERSION,
    jobContentFingerprint: jobContentFingerprint(job),
    inputFingerprint: inputFingerprint(input),
  };
};
const regenerateApplicationPackageSection = async (existing, section, input) => {
  const generated = await generateApplicationPackage(input);
  const keys = {
    job_analysis: ['jobSummary', 'matchedRequirements', 'missingRequirements'],
    resume: ['recommendedResumeId', 'resumeStoragePath', 'resumeSnapshot'],
    resume_changes: ['adaptedResume'],
    pitch: ['pitch'],
    cover_letter: ['coverLetter'],
    answers: ['answers'],
    checklist: ['checklist'],
  }[section];
  if (!keys) throw new Error('INVALID_SECTION');
  return {
    ...existing,
    ...Object.fromEntries(keys.map((key) => [key, generated[key]])),
    status: 'package_ready',
    generationState: 'ready_for_review',
    revision: existing.revision + 1,
    approvedRevision: null,
    approvedAt: null,
    updatedAt: input.nowTimestamp,
  };
};
module.exports = {
  SCHEMA_VERSION,
  GENERATOR_VERSION,
  canonical,
  fingerprint,
  inputFingerprint,
  jobContentFingerprint,
  collectCandidateFacts,
  generateApplicationPackage,
  regenerateApplicationPackageSection,
};
