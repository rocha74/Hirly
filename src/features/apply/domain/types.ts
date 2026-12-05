import type { TimeValue } from '../../../types';
export const HIRLY_APPLY_SCHEMA_VERSION = '2026-07-31';
export interface SourcedContent {
  content: string;
  sources: { type: string; referenceId: string; label: string }[];
  confidence: 'low' | 'medium' | 'high';
  generated: boolean;
  sensitive: boolean;
  reviewStatus: string;
  updatedAt: TimeValue;
  needsReview?: boolean;
  justification?: string;
}
export interface ApplicationAnswer {
  id: string;
  packageId: string;
  question: string;
  answer: string;
  sources: SourcedContent['sources'];
  confidence: string;
  generated: boolean;
  reused: boolean;
  reviewed: boolean;
  approved: boolean;
  sensitive: boolean;
  updatedAt: TimeValue;
  [key: string]: any;
}
export interface ApplicationPackage {
  id: string;
  jobId: string;
  candidateId: string;
  status: string;
  matchScore: number;
  jobSummary: SourcedContent | null;
  matchedRequirements: any[];
  missingRequirements: any[];
  risks: any[];
  recommendedResumeId: string | null;
  adaptedResume: SourcedContent | null;
  pitch: SourcedContent | null;
  coverLetter: SourcedContent | null;
  answers: ApplicationAnswer[];
  pendingInformation: any[];
  warnings: any[];
  createdAt: TimeValue;
  updatedAt: TimeValue;
  generatorVersion: string;
  confidence: string;
  revision: number;
  approvedRevision: number | null;
  approvedAt: TimeValue | null;
  schemaVersion: string;
  [key: string]: any;
}
export interface CandidateJobPreferences {
  candidateId: string;
  targetRoles: string[];
  areaIds: string[];
  seniorities: string[];
  locationIds: string[];
  workModeIds: string[];
  minimumSalary: number | null;
  availability: string;
  contractTypeIds: string[];
  preferredCompanies: { name: string; domain?: string }[];
  blockedCompanies: { name: string; domain?: string }[];
  hardRequirements: {
    id: string;
    type: string;
    label: string;
    acceptedValues: string[];
    enabled: boolean;
  }[];
  minimumMatchScore: number;
  maximumDailyRecommendations: number;
  schemaVersion: string;
  createdAt: TimeValue;
  updatedAt: TimeValue;
}
export interface ApplicationQueueItem {
  id: string;
  jobId: string;
  packageId: string;
  candidateId: string;
  priority: string;
  priorityRank: number;
  status: string;
  estimatedCompletionMinutes: number;
  pendingCount: number;
  candidateDecision: string;
  rejectionReason: string | null;
  expiresAt: TimeValue | null;
  approvedAt: TimeValue | null;
  submittedAt: TimeValue | null;
  createdAt: TimeValue;
  updatedAt: TimeValue;
  schemaVersion: string;
  [key: string]: any;
}
export interface ExternalApplicationSession {
  id: string;
  candidateId: string;
  jobId: string;
  externalUrl: string;
  packageId: string;
  resumeId: string | null;
  startedAt: TimeValue;
  completedAt: TimeValue | null;
  status: string;
  copiedAnswers: any[];
  pendingFields: any[];
  userConfirmation: string;
  errors: any[];
  createdAt: TimeValue;
  updatedAt: TimeValue;
  schemaVersion: string;
  resumeStoragePath?: string | null;
  [key: string]: any;
}
export interface ApplicationQueueLoadState {
  items: ApplicationQueueItem[];
  loading: boolean;
  offline: boolean;
  error: string | null;
}
