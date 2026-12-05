export type TimeValue =
  | number
  | string
  | Date
  | { toMillis(): number; seconds?: number; nanoseconds?: number };
export type WorkMode = 'Remoto' | 'Híbrido' | 'Presencial';
export type OpportunityType = 'Internship' | 'Trainee' | 'FirstJob';
export interface CVMetadata {
  id?: string;
  storagePath: string;
  fileName?: string;
  sizeBytes?: number;
  contentType?: string;
  uploadedAt?: TimeValue;
  url?: string;
  storageGeneration?: string;
}
export interface Experience {
  company: string;
  role: string;
  period?: string;
  description?: string;
}
export interface ProfessionalLink {
  type: 'linkedin' | 'github' | 'portfolio' | 'other';
  url: string;
}
export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  opportunityType?: string;
  opportunityTypes?: string[];
  area?: string;
  areas?: string[];
  areaId?: string;
  areaIds?: string[];
  interests?: string[];
  skills?: string[];
  course?: string;
  university?: string;
  semester?: number;
  graduationYear?: number;
  educationLevel?: string;
  preferredModes?: string[];
  preferredModeIds?: string[];
  preferredCity?: string;
  preferredState?: string;
  preferredCountry?: string;
  preferredLocation?: string;
  preferredLocationId?: string;
  willingToRelocate?: boolean;
  preferredMinSalary?: number;
  preferredMaxSalary?: number;
  matchPriorities?: Record<string, string>;
  cv?: CVMetadata | null;
  supportingDocuments?: (CVMetadata & { id: string; kind?: string })[];
  cvUploaded?: boolean;
  cvSkipped?: boolean;
  cvExtracted?: Record<string, unknown>;
  cvCanonical?: Record<string, unknown>;
  cvEvidence?: Record<string, unknown>;
  experiences?: Experience[];
  links?: ProfessionalLink[];
  summary?: string;
  languages?: string[];
  onboardingCompleted?: boolean;
  hasCurrentConsent?: boolean;
  termsAccepted?: boolean;
  termsVersion?: string;
  privacyVersion?: string;
  consentAcceptedAt?: TimeValue;
  cvAiConsentGranted?: boolean;
  cvAiConsentVersion?: string;
  cvAiConsentProvider?: string;
  createdAt?: TimeValue;
  updatedAt?: TimeValue;
}
export interface Job {
  emailApply?: { verified: boolean; to: string; questions: string[] } | null;
  id: string;
  title: string;
  company: string;
  location: string;
  applyUrl: string;
  description?: string;
  sourceUrl?: string;
  source?: string;
  city?: string;
  state?: string;
  country?: string;
  type?: string;
  workMode?: string;
  workModeId?: string;
  contractType?: string;
  contractTypeId?: string;
  seniority?: string;
  area?: string;
  areaId?: string;
  areaIds?: string[];
  subarea?: string | null;
  salary?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryDisclosed?: boolean;
  skills?: string[];
  requiredSkills?: string[];
  differentials?: string[];
  benefits?: string[];
  benefitsHighlights?: string[];
  tags?: string[];
  companyDomain?: string | null;
  companyLogoUrl?: string | null;
  gradientColors?: string[];
  isActive?: boolean;
  status?: string;
  verificationStatus?: string;
  curationStatus?: string;
  qualityScore?: number;
  createdAt?: TimeValue;
  publishedAt?: TimeValue;
  lastVerifiedAt?: TimeValue;
  expiresAt?: TimeValue | null;
  applicationDeadline?: TimeValue | null;
  riskFlags?: (string | { code: string; severity?: string })[];
  affirmativeFor?: string[];
  schemaVersion?: string;
}
export type ApplicationStatus = 'applied' | 'interviewing' | 'rejected' | 'offer' | 'hired';
export interface StoredApplication {
  jobId: string;
  title: string;
  company: string;
  location: string;
  applyUrl: string;
  companyLogoUrl?: string | null;
  status: ApplicationStatus;
  appliedAt?: TimeValue;
  statusUpdatedAt?: TimeValue;
  confirmedByUser: boolean;
  applicationSource?: string;
  note?: string;
  job?: Job;
}
export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
  Legal: { document: 'terms' | 'privacy' };
};
export type OnboardingStackParamList = {
  Consent: undefined;
  OpportunityType: undefined;
  Area: undefined;
  Preferences: undefined;
  CVUpload: undefined;
  CVReview: { extracted?: unknown };
  MatchIntro: { hasCv: boolean } | undefined;
  Education: undefined;
};
export type MainStackParamList = {
  Feed: undefined;
  JobDetail: { jobId: string; job?: Job };
  LikedJobs: undefined;
  Applications: undefined;
  Profile: undefined;
  ImproveProfile: undefined;
  CVUpload: undefined;
  CVReview: { extracted?: unknown };
  AITools: { job?: Job } | undefined;
  AdminJobs: undefined;
  AdminJobAdd: { job?: Job } | undefined;
  Recommendations: undefined;
  ApplicationQueue: undefined;
  ApplicationPackageReview: { jobId: string };
  ExternalApplicationAssist: { sessionId: string; jobId?: string };
  ApplyPreferences: undefined;
  Legal: { document: 'terms' | 'privacy' };
  DeepLinkStatus: { jobId?: string };
};
