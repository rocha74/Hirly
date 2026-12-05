import type { Job, UserProfile } from '../../../types';
import type { CandidateJobPreferences } from '../../apply/domain';
import {
  canonicalOpportunityTypeId,
  canonicalWorkModeId,
  normalizeTaxonomyText,
} from '../../../constants/taxonomy';
import { computeMatchScore } from '../../../utils/matchScore';
import { isJobDiscoverable, normalizedJobUrl } from '../../../utils/jobs';
export function removeDuplicateRecommendationJobs(jobs: Job[]) {
  const result: Job[] = [],
    seen = new Set<string>();
  for (const job of [...jobs].sort(
    (a, b) => (b.qualityScore || 0) - (a.qualityScore || 0) || a.id.localeCompare(b.id),
  )) {
    const keys = [
      normalizedJobUrl(job.applyUrl),
      normalizedJobUrl(job.sourceUrl),
      normalizeTaxonomyText(`${job.title}|${job.company}|${job.location}|${job.contractType}`),
    ].filter(Boolean);
    if (keys.some((key) => seen.has(key))) continue;
    result.push(job);
    keys.forEach((key) => seen.add(key));
  }
  return { jobs: result, removed: jobs.length - result.length };
}
export interface RecommendationInput {
  candidateId: string;
  date: string;
  jobs: Job[];
  profile: UserProfile;
  preferences: CandidateJobPreferences;
  now?: number;
  rejectedJobIds?: Set<string>;
  appliedJobIds?: Set<string>;
  explanationProvider?: (job: Job, match: ReturnType<typeof computeMatchScore>) => Promise<string>;
}
export async function generateDailyRecommendations(input: RecommendationInput) {
  const { preferences: p, profile } = input;
  const now = input.now || Date.now();
  if (p.candidateId !== input.candidateId || profile.uid !== input.candidateId)
    throw new Error('INVALID_OWNER');
  const deduplicated = removeDuplicateRecommendationJobs(input.jobs);
  const counts: Record<string, number> = { duplicate: deduplicated.removed };
  const reject = (reason: string) => {
    counts[reason] = (counts[reason] || 0) + 1;
  };
  const evaluated = [];
  for (const job of deduplicated.jobs) {
    if (!isJobDiscoverable(job, now)) {
      reject('expired_or_unavailable');
      continue;
    }
    if (input.rejectedJobIds?.has(job.id)) {
      reject('already_rejected');
      continue;
    }
    if (input.appliedJobIds?.has(job.id)) {
      reject('already_applied');
      continue;
    }
    if (
      p.blockedCompanies.some(
        (c) =>
          normalizeTaxonomyText(c.name) === normalizeTaxonomyText(job.company) ||
          (c.domain && c.domain.toLowerCase() === job.companyDomain?.toLowerCase()),
      )
    ) {
      reject('blocked_company');
      continue;
    }
    const incompatible = p.hardRequirements.some((req) => {
      if (!req.enabled) return false;
      const value =
        req.type === 'work_mode'
          ? canonicalWorkModeId(job.workModeId || job.workMode || job.type)
          : req.type === 'contract_type'
            ? canonicalOpportunityTypeId(job.contractTypeId || job.contractType)
            : req.type === 'location'
              ? normalizeTaxonomyText(job.location)
              : null;
      // An unknown eliminatory requirement cannot be assumed satisfied.
      return (
        value == null ||
        !req.acceptedValues.some(
          (accepted) => normalizeTaxonomyText(accepted) === normalizeTaxonomyText(value),
        )
      );
    });
    if (incompatible) {
      reject('eliminatory_requirement');
      continue;
    }
    const match = computeMatchScore(job, profile);
    if (match.score < p.minimumMatchScore) {
      reject('below_minimum_score');
      continue;
    }
    evaluated.push({ job, match });
  }
  const recommendations = [];
  let aiFallbackCount = 0;
  for (const { job, match } of evaluated
    .sort((a, b) => b.match.score - a.match.score || a.job.id.localeCompare(b.job.id))
    .slice(0, p.maximumDailyRecommendations)) {
    let reason =
      match.reasons.join('. ') ||
      'Dados insuficientes. Confira os requisitos e complete suas preferências.';
    let explanationSource = 'deterministic';
    if (input.explanationProvider) {
      try {
        const text = await input.explanationProvider(job, match);
        if (!text?.trim()) throw new Error('EMPTY_EXPLANATION');
        reason = text.slice(0, 1000);
        explanationSource = 'ai';
      } catch {
        aiFallbackCount++;
        explanationSource = 'ai_fallback';
      }
    }
    recommendations.push({
      jobId: job.id,
      score: match.score,
      dataCompleteness: match.dataCompleteness,
      confidence: match.confidence,
      reason,
      explanationSource,
      rank: recommendations.length + 1,
    });
  }
  return {
    candidateId: input.candidateId,
    date: input.date,
    recommendations,
    diagnostics: {
      sourceJobCount: input.jobs.length,
      evaluatedJobCount: evaluated.length,
      selectedJobCount: recommendations.length,
      filteredCounts: counts,
      incompletePreferenceFields: [
        'targetRoles',
        'areaIds',
        'workModeIds',
        'locationIds',
        'contractTypeIds',
      ].filter((key) => !(p[key as keyof CandidateJobPreferences] as unknown[])?.length),
      aiFallbackCount,
    },
    generatorVersion: 'deterministic-triage-v1',
    schemaVersion: 'daily-recommendations-v1',
    generatedAtMs: now,
  };
}
