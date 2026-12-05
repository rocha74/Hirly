import { Timestamp } from 'firebase/firestore';
import type { UserProfile, TimeValue } from '../../../types';
import type { PendingApplicationConfirmation } from '../../../services/applicationFlowState';
import {
  canonicalAreaId,
  canonicalWorkModeId,
  canonicalOpportunityTypeId,
} from '../../../constants/taxonomy';
import {
  HIRLY_APPLY_SCHEMA_VERSION,
  type ApplicationPackage,
  type ApplicationAnswer,
  type ApplicationQueueItem,
  type ApplicationQueueLoadState,
  type CandidateJobPreferences,
  type ExternalApplicationSession,
} from './types';
export * from './types';
export * from './validation';
export const toStoredApplicationPackage = (value: ApplicationPackage) => {
  const { answers, ...metadata } = value;
  return { package: { ...metadata, answerIds: answers.map((a) => a.id) }, answers };
};
export const hydrateStoredApplicationPackage = (
  value: any,
  answers: ApplicationAnswer[],
): ApplicationPackage => {
  const { answerIds, ...metadata } = value;
  return {
    ...metadata,
    answers: Array.isArray(answerIds)
      ? answerIds.map((id: string) => answers.find((a) => a.id === id)).filter(Boolean)
      : answers,
  };
};
const unique = (values: (string | null | undefined)[]) => [
  ...new Set(values.filter((value): value is string => !!value)),
];
export const mapUserProfileToCandidateJobPreferences = (
  p: UserProfile,
  now: TimeValue = Timestamp.now(),
): CandidateJobPreferences => ({
  candidateId: p.uid,
  targetRoles: Array.isArray(p.cvExtracted?.desiredRoles)
    ? (p.cvExtracted.desiredRoles as string[])
    : [],
  areaIds: unique([
    p.areaId,
    ...(p.areaIds || []),
    canonicalAreaId(p.area),
    ...(p.areas || []).map(canonicalAreaId),
  ]),
  seniorities: [],
  locationIds: unique([
    p.preferredLocationId,
    p.preferredCity ? `${p.preferredCity}, ${p.preferredState || ''}`.trim() : null,
  ]),
  workModeIds: unique([
    ...(p.preferredModeIds || []),
    ...(p.preferredModes || []).map(canonicalWorkModeId),
  ]),
  minimumSalary: p.preferredMinSalary || null,
  availability: 'unknown',
  contractTypeIds: unique(
    [p.opportunityType, ...(p.opportunityTypes || [])]
      .map(canonicalOpportunityTypeId)
      .map((value) => (value === 'first_job' ? 'employment' : value)),
  ),
  preferredCompanies: [],
  blockedCompanies: [],
  hardRequirements: [],
  minimumMatchScore: 55,
  maximumDailyRecommendations: 5,
  schemaVersion: HIRLY_APPLY_SCHEMA_VERSION,
  createdAt: now,
  updatedAt: now,
});
export function mapLegacyApplicationPlanToPackage(
  plan: any,
  options: {
    packageId: string;
    candidateId: string;
    jobId: string;
    matchScore: number;
    now: TimeValue;
  },
): ApplicationPackage {
  return {
    id: options.packageId,
    jobId: options.jobId,
    candidateId: options.candidateId,
    status: 'package_needs_information',
    matchScore: options.matchScore,
    jobSummary: null,
    matchedRequirements: [],
    missingRequirements: [],
    risks: [],
    recommendedResumeId: null,
    adaptedResume: null,
    pitch: null,
    coverLetter: null,
    answers: [],
    pendingInformation: [
      { id: 'legacy_review', label: 'Revisar dados e preparar um novo pacote', blocking: true },
    ],
    warnings: [
      { code: 'legacy_application_plan', label: 'Plano antigo não comprova revisão nem envio' },
    ],
    createdAt: options.now,
    updatedAt: options.now,
    generatorVersion: 'legacy-migration',
    confidence: 'low',
    revision: 1,
    approvedRevision: null,
    approvedAt: null,
    schemaVersion: HIRLY_APPLY_SCHEMA_VERSION,
  };
}
export function mapPendingConfirmationToExternalSession(
  pending: PendingApplicationConfirmation,
  options: { sessionId: string; candidateId: string; packageId: string; now: TimeValue },
): ExternalApplicationSession {
  return {
    id: options.sessionId,
    candidateId: options.candidateId,
    jobId: pending.job.jobId,
    externalUrl: pending.job.applyUrl,
    packageId: options.packageId,
    resumeId: null,
    startedAt: Timestamp.fromMillis(pending.openedAt),
    completedAt: null,
    status: 'awaiting_confirmation',
    copiedAnswers: [],
    pendingFields: [],
    userConfirmation: 'pending',
    errors: [],
    createdAt: options.now,
    updatedAt: options.now,
    schemaVersion: HIRLY_APPLY_SCHEMA_VERSION,
  };
}
export const queueLoadFailed = (
  state: ApplicationQueueLoadState,
  error: string,
): ApplicationQueueLoadState => ({ ...state, loading: false, offline: true, error });
export const queueLoadSucceeded = (
  _state: ApplicationQueueLoadState,
  items: ApplicationQueueItem[],
  offline: boolean,
): ApplicationQueueLoadState => ({ items, loading: false, offline, error: null });
export const optimisticallyDeferQueueItem = (
  items: ApplicationQueueItem[],
  jobId: string,
  now: TimeValue,
) => items.map((i) => (i.jobId === jobId ? { ...i, status: 'deferred', updatedAt: now } : i));
export const restoreQueueItem = (items: ApplicationQueueItem[], previous: ApplicationQueueItem) => [
  ...items.filter((i) => i.jobId !== previous.jobId),
  previous,
];
