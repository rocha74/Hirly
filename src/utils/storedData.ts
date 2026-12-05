import type { CVMetadata, Job, UserProfile } from '../types';
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (value: unknown, max = 500) => (typeof value === 'string' ? value.slice(0, max) : '');
const list = (value: unknown, max = 50) =>
  Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string')
        .slice(0, max)
        .map((item) => item.slice(0, 200))
    : [];
function document(value: unknown, uid: string, kind: 'cv' | 'attachments'): CVMetadata | null {
  const r = record(value);
  const path = text(r.storagePath);
  const prefix = `users/${uid}/${kind}/`;
  if (
    !(kind === 'cv' && path === `users/${uid}/cv.pdf`) &&
    !(path.startsWith(prefix) && /^[A-Za-z0-9-]+\.pdf$/.test(path.slice(prefix.length)))
  )
    return null;
  return Object.fromEntries(
    Object.entries({
      ...r,
      storagePath: path,
      fileName: text(r.fileName, 200) || 'documento.pdf',
      contentType: 'application/pdf',
      ...(typeof r.sizeBytes === 'number' && Number.isFinite(r.sizeBytes)
        ? { sizeBytes: r.sizeBytes }
        : { sizeBytes: undefined }),
    }).filter(([, value]) => value !== undefined),
  ) as unknown as CVMetadata;
}
export function normalizeUserProfile(uid: string, value: unknown): UserProfile {
  const r = record(value);
  const profile: Record<string, unknown> = {
    ...r,
    uid,
    name: text(r.name, 200),
    email: text(r.email, 300),
  };
  for (const key of [
    'skills',
    'interests',
    'areas',
    'areaIds',
    'preferredModes',
    'preferredModeIds',
    'opportunityTypes',
    'languages',
  ])
    profile[key] = list(r[key]);
  for (const key of [
    'course',
    'university',
    'area',
    'areaId',
    'opportunityType',
    'preferredCity',
    'preferredState',
    'preferredCountry',
    'preferredLocation',
    'preferredLocationId',
    'phone',
    'summary',
    'termsVersion',
    'privacyVersion',
    'cvAiConsentVersion',
    'cvAiConsentProvider',
  ])
    profile[key] = text(r[key]);
  for (const key of [
    'onboardingCompleted',
    'termsAccepted',
    'cvAiConsentGranted',
    'cvSkipped',
    'willingToRelocate',
  ])
    profile[key] = r[key] === true;
  for (const key of ['semester', 'graduationYear', 'preferredMinSalary', 'preferredMaxSalary']) {
    if (typeof r[key] !== 'number' || !Number.isFinite(r[key]) || (r[key] as number) < 0)
      delete profile[key];
  }
  profile.cv = document(r.cv, uid, 'cv');
  profile.supportingDocuments = (Array.isArray(r.supportingDocuments) ? r.supportingDocuments : [])
    .map((item) => {
      const data = document(item, uid, 'attachments');
      return data && typeof record(item).id === 'string'
        ? { ...data, id: text(record(item).id, 160) }
        : null;
    })
    .filter(Boolean)
    .slice(0, 5);
  profile.cvExtracted = record(r.cvExtracted);
  profile.experiences = (Array.isArray(r.experiences) ? r.experiences : [])
    .map(record)
    .filter((item) => typeof item.company === 'string' && typeof item.role === 'string')
    .slice(0, 10)
    .map((item) => ({
      company: text(item.company),
      role: text(item.role),
      period: text(item.period),
      description: text(item.description, 2000),
    }));
  profile.links = (Array.isArray(r.links) ? r.links : [])
    .map(record)
    .filter((item) => typeof item.url === 'string' && /^https?:\/\//.test(item.url))
    .slice(0, 5)
    .map((item) => ({
      type: ['linkedin', 'github', 'portfolio', 'other'].includes(String(item.type))
        ? item.type
        : 'other',
      url: text(item.url),
    }));
  return profile as unknown as UserProfile;
}
export function normalizeJob(id: string, value: unknown): Job {
  const r = record(value);
  const job: Record<string, unknown> = { ...r, id };
  for (const key of [
    'title',
    'company',
    'location',
    'applyUrl',
    'type',
    'workMode',
    'workModeId',
    'contractType',
    'contractTypeId',
    'area',
    'areaId',
    'salary',
    'source',
    'sourceUrl',
    'city',
    'state',
    'country',
    'status',
    'verificationStatus',
    'curationStatus',
  ])
    job[key] = text(r[key]);
  job.description = text(r.description, 20000);
  for (const key of ['requiredSkills', 'skills', 'differentials', 'benefits', 'tags', 'areaIds'])
    job[key] = list(r[key]);
  job.isActive = r.isActive === true;
  return job as unknown as Job;
}
