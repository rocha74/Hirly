import type { UserProfile } from '../types';
export const computeProfileCompleteness = (p: Partial<UserProfile> | null | undefined) => {
  const profile = p || {};
  const checks: [string, boolean, number][] = [
    ['objetivo', !!(profile.opportunityType || profile.opportunityTypes?.length), 15],
    ['área', !!(profile.area || profile.areaId || profile.areas?.length), 15],
    [
      'preferências',
      !!(profile.preferredModes?.length && profile.preferredCity && profile.preferredState),
      20,
    ],
    ['currículo', !!profile.cv?.storagePath || profile.cvUploaded === true, 15],
    ['skills', !!profile.skills?.length, 15],
    ['educação', !!(profile.course && profile.university), 10],
    ['interesses', !!profile.interests?.length, 10],
  ];
  return {
    pct: checks.reduce((sum, [, done, weight]) => sum + (done ? weight : 0), 0),
    missing: checks.filter(([, done]) => !done).map(([label]) => label),
  };
};
