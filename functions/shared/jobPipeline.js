'use strict';
const { createHash } = require('node:crypto');
const SCHEMA_VERSION = '2026-07-11';
const VERIFICATION_MAX_AGE_DAYS = 14;
const timestampMillis = (value) => {
  if (value == null) return null;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value.seconds === 'number')
    return value.seconds * 1000 + (value.nanoseconds || 0) / 1e6;
  return null;
};
const safeUrl = (value, httpsOnly = true) => {
  try {
    const url = new URL(value);
    if (
      (httpsOnly ? url.protocol !== 'https:' : !['https:', 'http:'].includes(url.protocol)) ||
      url.username ||
      url.password
    )
      return null;
    return url;
  } catch {
    return null;
  }
};
const normalizeUrl = (value) => {
  const url = safeUrl(value, false);
  if (!url) return '';
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|fbclid|gclid)/i.test(key)) url.searchParams.delete(key);
  url.hash = '';
  return url.toString().replace(/\/$/, '');
};
const stableJobId = (job) =>
  `job_${createHash('sha256')
    .update(
      normalizeUrl(job.sourceUrl || job.applyUrl) ||
        `${job.company || ''}|${job.title || ''}|${job.location || ''}`.toLowerCase(),
    )
    .digest('hex')
    .slice(0, 24)}`;
const isJobDiscoverable = (job, now = Date.now()) => {
  if (
    !job ||
    job.isActive !== true ||
    job.status !== 'live' ||
    job.verificationStatus !== 'verified' ||
    job.curationStatus !== 'approved'
  )
    return false;
  const verified = timestampMillis(job.lastVerifiedAt);
  if (
    verified == null ||
    verified > now + 60000 ||
    verified < now - VERIFICATION_MAX_AGE_DAYS * 86400000
  )
    return false;
  for (const key of ['expiresAt', 'applicationDeadline']) {
    const expiry = timestampMillis(job[key]);
    if (expiry != null && expiry <= now) return false;
  }
  return !!safeUrl(job.applyUrl);
};
const required = [
  'title',
  'company',
  'applyUrl',
  'location',
  'city',
  'state',
  'country',
  'workMode',
  'contractType',
  'description',
  'requiredSkills',
  'areaId',
  'source',
  'sourceUrl',
  'publishedAt',
  'lastVerifiedAt',
  'verificationStatus',
];
const auditJob = (job, options = {}) => {
  const now = typeof options === 'number' ? options : options.nowMs || options.now || Date.now();
  const issues = [];
  const fieldStates = {};
  const issue = (code, field, message, severity = 'error') =>
    issues.push({ code, field, message, severity });
  for (const key of required) {
    const value = job[key];
    const empty = value === '' || (Array.isArray(value) && !value.length);
    fieldStates[key] = value == null ? 'not_provided' : empty ? 'empty' : 'confirmed';
    if (value == null) issue('required_missing', key, `Campo obrigatório não informado: ${key}.`);
    else if (empty) issue('required_empty', key, `Campo obrigatório vazio: ${key}.`);
  }
  if (!safeUrl(job.applyUrl)) {
    fieldStates.applyUrl = 'invalid';
    issue(
      'invalid_apply_url',
      'applyUrl',
      'Link de candidatura inválido; use HTTPS sem credenciais.',
    );
  }
  if (job.sourceUrl && !safeUrl(job.sourceUrl, false))
    issue('invalid_source_url', 'sourceUrl', 'Fonte inválida.');
  const verified = timestampMillis(job.lastVerifiedAt);
  if (verified == null || verified < now - VERIFICATION_MAX_AGE_DAYS * 86400000)
    issue('stale_verification', 'lastVerifiedAt', 'Vaga sem verificação recente.');
  if (verified != null && verified > now + 60000)
    issue('invalid_verification_date', 'lastVerifiedAt', 'Data de verificação no futuro.');
  const normalizedText = `${job.title || ''} ${job.description || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/taxa.{0,25}(inscri|particip)|curso pago obrigat|pagamento antecipado/.test(normalizedText))
    issue(
      'paid_fee_risk',
      'description',
      'Possível cobrança para participar: exige revisão humana.',
      'critical',
    );
  if (timestampMillis(job.publishedAt) < now - 90 * 86400000)
    issue('old_job', 'publishedAt', 'Publicação antiga.', 'warning');
  for (const key of ['expiresAt', 'applicationDeadline'])
    if (timestampMillis(job[key]) != null && timestampMillis(job[key]) <= now)
      issue('expired', key, 'Prazo encerrado.');
  if (
    Array.isArray(job.benefits) &&
    job.benefits.some((value) => /https?:|inscriç|candidat/i.test(value))
  )
    issue(
      'benefit_contains_instruction',
      'benefits',
      'Benefícios contêm instruções de candidatura.',
      'warning',
    );
  return {
    issues,
    fieldStates,
    qualityScore: Math.max(
      0,
      100 -
        issues.reduce(
          (sum, item) =>
            sum + (item.severity === 'critical' ? 40 : item.severity === 'error' ? 12 : 4),
          0,
        ),
    ),
    curationStatus: issues.some((item) => ['error', 'critical'].includes(item.severity))
      ? 'needs_review'
      : 'approved',
    schemaVersion: SCHEMA_VERSION,
    stableId: stableJobId(job),
  };
};
const prepareImportedJob = (raw, previous = null) => {
  const job = {
    ...raw,
    workMode: raw.workMode || raw.type,
    schemaVersion: SCHEMA_VERSION,
    id: raw.id || stableJobId(raw),
    status: 'draft',
    isActive: false,
    verificationStatus: 'needs_review',
    curationStatus: 'needs_review',
  };
  delete job.reviewedAt;
  delete job.reviewedBy;
  const audit = auditJob(job);
  return Object.fromEntries(
    Object.entries({
      ...job,
      qualityScore: audit.qualityScore,
      fieldStates: audit.fieldStates,
      previousRevision: previous?.revision || null,
    }).filter(([, value]) => value !== undefined),
  );
};
const auditJobs = (entries, options = {}) => {
  const seen = new Set();
  return entries.map((entry) => {
    const job = entry.job || entry;
    const audit = auditJob(job, options);
    if (seen.has(audit.stableId))
      audit.issues.push({
        severity: 'warning',
        code: 'duplicate_job',
        field: 'applyUrl',
        message: 'Possível duplicata no mesmo lote.',
      });
    seen.add(audit.stableId);
    return { ...entry, job, ...audit };
  });
};
module.exports = {
  SCHEMA_VERSION,
  JOB_SCHEMA_VERSION: SCHEMA_VERSION,
  VERIFICATION_MAX_AGE_DAYS,
  timestampMillis,
  safeUrl,
  normalizeUrl,
  stableJobId,
  isJobDiscoverable,
  auditJob,
  auditJobs,
  prepareImportedJob,
};
