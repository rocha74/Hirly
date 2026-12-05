import {
  HIRLY_APPLY_SCHEMA_VERSION,
  type ApplicationAnswer,
  type ApplicationPackage,
  type ApplicationQueueItem,
  type CandidateJobPreferences,
  type ExternalApplicationSession,
} from './types';
import { validateApplicationUrl } from '../../../services/externalApplication';
export interface ValidationIssue {
  code: string;
  path: string;
}
type Result<T> = { success: true; data: T } | { success: false; issues: ValidationIssue[] };
const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(v);
const timestamp = (v: any) =>
  (typeof v === 'number' && Number.isFinite(v)) ||
  (v && typeof v.toMillis === 'function' && Number.isFinite(v.toMillis()));
const result = <T>(data: T, issues: ValidationIssue[]): Result<T> =>
  issues.length ? { success: false, issues } : { success: true, data };
function base(input: any, owner?: string): ValidationIssue[] {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return [{ code: 'invalid_type', path: '' }];
  const issues: ValidationIssue[] = [];
  if (input.schemaVersion !== HIRLY_APPLY_SCHEMA_VERSION)
    issues.push({ code: 'invalid_schema', path: 'schemaVersion' });
  if (!id(input.candidateId) || (owner && input.candidateId !== owner))
    issues.push({ code: 'invariant', path: 'candidateId' });
  for (const key of ['createdAt', 'updatedAt'])
    if (!timestamp(input[key])) issues.push({ code: 'invalid_timestamp', path: key });
  return issues;
}
export function validateCandidateJobPreferences(
  value: any,
  owner?: string,
): Result<CandidateJobPreferences> {
  const issues = base(value, owner);
  if (!value) return result(value, issues);
  const allowed = [
    'candidateId',
    'targetRoles',
    'areaIds',
    'seniorities',
    'locationIds',
    'workModeIds',
    'minimumSalary',
    'availability',
    'contractTypeIds',
    'preferredCompanies',
    'blockedCompanies',
    'hardRequirements',
    'minimumMatchScore',
    'maximumDailyRecommendations',
    'schemaVersion',
    'createdAt',
    'updatedAt',
  ];
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) issues.push({ code: 'unknown_field', path: key });
  for (const [key, limit] of Object.entries({
    targetRoles: 20,
    areaIds: 12,
    seniorities: 6,
    locationIds: 20,
    workModeIds: 3,
    contractTypeIds: 6,
    preferredCompanies: 50,
    blockedCompanies: 50,
    hardRequirements: 30,
  }))
    if (!Array.isArray(value[key]) || value[key].length > limit)
      issues.push({ code: 'out_of_range', path: key });
  for (const [key, max, min] of [
    ['minimumMatchScore', 100, 0],
    ['maximumDailyRecommendations', 20, 1],
  ] as const)
    if (!Number.isInteger(value[key]) || value[key] > max || value[key] < min)
      issues.push({ code: 'out_of_range', path: key });
  if (
    value.minimumSalary !== null &&
    (!Number.isFinite(value.minimumSalary) ||
      value.minimumSalary < 0 ||
      value.minimumSalary > 10000000)
  )
    issues.push({ code: 'out_of_range', path: 'minimumSalary' });
  const enums: Record<string, string[]> = {
    workModeIds: ['remote', 'hybrid', 'onsite'],
    contractTypeIds: [
      'internship',
      'trainee',
      'employment',
      'contractor',
      'apprentice',
      'freelance',
    ],
    seniorities: ['apprentice', 'intern', 'trainee', 'entry_level', 'junior'],
    areaIds: [
      'technology_engineering',
      'data_analytics',
      'design_creative',
      'marketing_advertising',
      'business_sales',
      'finance_accounting',
      'legal_compliance',
      'people_hr',
      'health_medicine',
      'education',
      'other',
    ],
  };
  for (const [key, accepted] of Object.entries(enums))
    if (
      Array.isArray(value[key]) &&
      value[key].some((item: unknown) => typeof item !== 'string' || !accepted.includes(item))
    )
      issues.push({ code: 'invalid_enum', path: key });
  if (
    ![
      'immediate',
      'within_15_days',
      'within_30_days',
      'after_30_days',
      'negotiable',
      'unknown',
    ].includes(value.availability)
  )
    issues.push({ code: 'invalid_enum', path: 'availability' });
  if (
    (value.preferredCompanies || []).some((a: any) =>
      (value.blockedCompanies || []).some(
        (b: any) =>
          (a.domain && a.domain.toLowerCase() === b.domain?.toLowerCase()) ||
          a.name?.toLowerCase() === b.name?.toLowerCase(),
      ),
    )
  )
    issues.push({ code: 'invariant', path: 'blockedCompanies' });
  const normalized = { ...value };
  for (const key of [
    'targetRoles',
    'areaIds',
    'seniorities',
    'locationIds',
    'workModeIds',
    'contractTypeIds',
  ])
    if (Array.isArray(normalized[key])) normalized[key] = [...new Set(normalized[key])];
  return result(normalized, issues);
}
export function validateApplicationAnswer(value: any): Result<ApplicationAnswer> {
  const issues: ValidationIssue[] = [];
  if (
    !value ||
    !id(value.id) ||
    !id(value.packageId) ||
    typeof value.question !== 'string' ||
    typeof value.answer !== 'string' ||
    !value.question.trim() ||
    !value.answer.trim() ||
    value.answer.length > 20000
  )
    issues.push({ code: 'invalid_content', path: 'answer' });
  if (
    !Array.isArray(value?.sources) ||
    !value.sources.length ||
    value.sources.some((s: any) => !s.type || !s.referenceId || !s.label)
  )
    issues.push({ code: 'missing_provenance', path: 'answer.sources' });
  if (
    (value?.approved && !value.reviewed) ||
    (value?.sensitive && value.generated && value.approved)
  )
    issues.push({ code: 'invariant', path: 'answer.approved' });
  return result(value, issues);
}
export function validateApplicationPackage(value: any, owner?: string): Result<ApplicationPackage> {
  const issues = base(value, owner);
  if (!value) return result(value, issues);
  for (const key of ['id', 'jobId'])
    if (!id(value[key])) issues.push({ code: 'invalid_id', path: key });
  if (
    ![
      'package_generating',
      'package_ready',
      'package_needs_information',
      'package_approved',
      'rejected',
      'submitted',
      'failed',
      'expired',
      'external_pending',
      'external_in_progress',
    ].includes(value.status)
  )
    issues.push({ code: 'invalid_enum', path: 'status' });
  if (
    !Number.isInteger(value.revision) ||
    value.revision < 1 ||
    !Number.isFinite(value.matchScore) ||
    value.matchScore < 0 ||
    value.matchScore > 100
  )
    issues.push({ code: 'out_of_range', path: 'revision' });
  for (const key of [
    'answers',
    'pendingInformation',
    'warnings',
    'risks',
    'missingRequirements',
    'matchedRequirements',
  ])
    if (!Array.isArray(value[key])) issues.push({ code: 'invalid_type', path: key });
  for (const answer of value.answers || []) {
    const validation = validateApplicationAnswer(answer);
    if (!validation.success) issues.push(...validation.issues);
  }
  for (const key of ['jobSummary', 'pitch', 'coverLetter', 'adaptedResume']) {
    const c = value[key];
    if (c && (typeof c.content !== 'string' || !Array.isArray(c.sources) || !c.sources.length))
      issues.push({ code: 'missing_provenance', path: key });
  }
  if (
    value.resumeStoragePath &&
    !String(value.resumeStoragePath).startsWith(`users/${value.candidateId}/cv/`)
  )
    issues.push({ code: 'invariant', path: 'resumeStoragePath' });
  if (value.status === 'package_approved') {
    const content = [value.jobSummary, value.pitch, value.coverLetter, value.adaptedResume].filter(
      Boolean,
    );
    if (
      value.approvedRevision !== value.revision ||
      !timestamp(value.approvedAt) ||
      (value.pendingInformation || []).some((item: any) => item.blocking) ||
      (value.warnings || []).some((item: any) => item.blocking) ||
      (value.risks || []).some((item: any) => item.requiresConfirmation && !item.confirmed) ||
      (value.missingRequirements || []).some((item: any) => item.eliminatory) ||
      content.some((c) => c.reviewStatus !== 'approved') ||
      (value.answers || []).some((a: any) => !a.reviewed || !a.approved)
    )
      issues.push({ code: 'invariant', path: 'approvedRevision' });
  }
  return result(value, issues);
}
export const applicationQueuePriorityRank = (priority: string) =>
  ({ low: 1, medium: 2, high: 3, urgent: 4 })[priority] || 1;
export function validateApplicationQueueItem(
  value: any,
  owner?: string,
): Result<ApplicationQueueItem> {
  const issues = base(value, owner);
  if (!value) return result(value, issues);
  if (!id(value.id) || !id(value.jobId) || !id(value.packageId))
    issues.push({ code: 'invalid_id', path: 'id' });
  if (value.priorityRank !== applicationQueuePriorityRank(value.priority))
    issues.push({ code: 'invariant', path: 'priorityRank' });
  if (value.status === 'submitted' && !timestamp(value.submittedAt))
    issues.push({ code: 'invariant', path: 'submittedAt' });
  return result(value, issues);
}
export function validateExternalApplicationSession(
  value: any,
  owner?: string,
): Result<ExternalApplicationSession> {
  const issues = base(value, owner);
  if (!value) return result(value, issues);
  if (!id(value.id) || !id(value.jobId) || !id(value.packageId))
    issues.push({ code: 'invalid_id', path: 'id' });
  if (!validateApplicationUrl(value.externalUrl))
    issues.push({ code: 'invalid_url', path: 'externalUrl' });
  if (
    value.resumeStoragePath &&
    !String(value.resumeStoragePath).startsWith(`users/${value.candidateId}/cv/`) &&
    value.resumeStoragePath !== `users/${value.candidateId}/cv.pdf`
  )
    issues.push({ code: 'invariant', path: 'resumeStoragePath' });
  if (
    value.status === 'completed' &&
    (value.userConfirmation !== 'submitted' || !timestamp(value.completedAt))
  )
    issues.push({ code: 'invariant', path: 'userConfirmation' });
  return result(value, issues);
}
