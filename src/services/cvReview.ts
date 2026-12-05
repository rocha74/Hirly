import type { ExtractedCV } from './cvParser';
import type { UserProfile } from '../types';
export function buildReviewedCvProfilePatch(
  extracted: ExtractedCV,
  excluded: Set<string>,
  appliedAt = Date.now(),
): Partial<UserProfile> {
  const patch: Partial<UserProfile> = {};
  for (const key of [
    'name',
    'course',
    'university',
    'area',
    'skills',
    'summary',
    'experiences',
    'links',
    'languages',
    'semester',
    'graduationYear',
  ] as const)
    if (!excluded.has(key) && extracted[key] !== undefined)
      Object.assign(patch, { [key]: extracted[key] });
  if (!excluded.has('location')) {
    if (extracted.city) patch.preferredCity = extracted.city;
    if (extracted.state) patch.preferredState = extracted.state;
  }
  patch.cvExtracted = {
    appliedAt,
    ...(!excluded.has('email') && extracted.email ? { email: extracted.email } : {}),
    ...(!excluded.has('phone') && extracted.phone ? { phone: extracted.phone } : {}),
  };
  return patch;
}
