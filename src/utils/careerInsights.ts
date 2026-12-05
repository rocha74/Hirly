import type { Job, UserProfile } from '../types';
import { computeMatchScore } from './matchScore';
import { parseSalaryRange } from './salary';
import { canonicalAreaId } from '../constants/taxonomy';
export const localDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function createSalaryInsight(profile: UserProfile, jobs: Job[], cachedAt = Date.now()) {
  const values = jobs
    .filter(
      (job) =>
        job.salaryDisclosed !== false &&
        (!canonicalAreaId(profile.areaId || profile.area) ||
          canonicalAreaId(job.areaId || job.area) ===
            canonicalAreaId(profile.areaId || profile.area)),
    )
    .map((job) =>
      job.salaryMin && job.salaryMax
        ? { min: job.salaryMin, max: job.salaryMax }
        : parseSalaryRange(job.salary),
    )
    .filter((value): value is { min: number; max: number } => !!value);
  if (!values.length)
    return {
      sampleSize: 0,
      marketMin: 0,
      marketMedian: 0,
      marketMax: 0,
      suggestedMin: 0,
      suggestedMax: 0,
      cachedAt,
    };
  const averages = values.map((value) => (value.min + value.max) / 2).sort((a, b) => a - b);
  const middle = Math.floor(averages.length / 2);
  const marketMedian =
    averages.length % 2 ? averages[middle] : (averages[middle - 1] + averages[middle]) / 2;
  const marketMin = Math.min(...values.map((value) => value.min)),
    marketMax = Math.max(...values.map((value) => value.max));
  const suggestedMin = profile.preferredMinSalary || marketMin;
  return {
    sampleSize: values.length,
    marketMin,
    marketMedian,
    marketMax,
    suggestedMin,
    suggestedMax: Math.max(suggestedMin, marketMax),
    cachedAt,
  };
}
export const createDailyPicks = (
  profile: UserProfile,
  jobs: Job[],
  date = localDateKey(),
  cachedAt = Date.now(),
) => ({
  date,
  cachedAt,
  picks: jobs
    .filter((job) => job.isActive && job.status === 'live')
    .map((job) => ({ jobId: job.id, ...computeMatchScore(job, profile) }))
    .sort((a, b) => b.score - a.score || a.jobId.localeCompare(b.jobId))
    .slice(0, 5),
});
export function createCompetitivenessAnalysis(
  job: Job,
  profile: UserProfile,
  cachedAt = Date.now(),
) {
  const match = computeMatchScore(job, profile);
  return {
    ...match,
    verdict:
      match.confidence === 'low'
        ? 'borderline'
        : match.score >= 70
          ? 'strong'
          : match.score >= 40
            ? 'borderline'
            : 'weak',
    headline: `Compatibilidade com os dados declarados: ${match.score}%`,
    cachedAt,
  };
}
