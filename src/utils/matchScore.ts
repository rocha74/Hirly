import {
  canonicalAreaId,
  canonicalCompetencyId,
  canonicalOpportunityTypeId,
  canonicalWorkModeId,
  normalizeTaxonomyText as n,
} from '../constants/taxonomy';
import type { Job, UserProfile } from '../types';
import { parseSalaryRange } from './salary';
export type MatchableJob = Partial<Job>;
export type MatchableProfile = Partial<UserProfile>;
export interface MatchResult {
  score: number;
  confidence: 'low' | 'medium' | 'high';
  dataCompleteness: number;
  reasons: string[];
  missingData: string[];
  matchedSkills: string[];
  missingRequiredSkills: string[];
  breakdown: { dimension: string; weight: number; matched: number }[];
}
export const matchDataCoverageLabel = (value: number) =>
  `Dados: ${Math.max(0, Math.min(100, Number.isFinite(value) ? Math.round(value) : 0))}%`;
export const computeMatchScore = (job: MatchableJob, p: MatchableProfile): MatchResult => {
  const reasons: string[] = [];
  const missingData: string[] = [];
  const breakdown: MatchResult['breakdown'] = [];
  const add = (
    dimension: string,
    weight: number,
    available: boolean,
    ratio: number,
    reason: string,
    missing: string,
  ) => {
    if (!available) {
      missingData.push(missing);
      return;
    }
    breakdown.push({ dimension, weight, matched: ratio * weight });
    if (ratio > 0 && reason) reasons.push(reason);
  };
  const profileAreas = [p.areaId, p.area, ...(p.areaIds || []), ...(p.areas || [])]
    .map(canonicalAreaId)
    .filter(Boolean);
  const jobAreas = [job.areaId, job.area, ...(job.areaIds || [])]
    .map(canonicalAreaId)
    .filter(Boolean);
  add(
    'area',
    25,
    !!profileAreas.length && !!jobAreas.length,
    jobAreas.some((id) => profileAreas.includes(id)) ? 1 : 0,
    'Área profissional compatível',
    !profileAreas.length ? 'Área do perfil' : 'Área da vaga',
  );
  const required = job.requiredSkills?.length ? job.requiredSkills : job.skills || [];
  const skills = (p.skills || []).map(canonicalCompetencyId);
  const matchedSkills = required.filter((skill) => skills.includes(canonicalCompetencyId(skill)));
  const missingRequiredSkills = required.filter((skill) => !matchedSkills.includes(skill));
  add(
    'skills',
    25,
    !!required.length && !!skills.length,
    matchedSkills.length / Math.max(1, required.length),
    'Competências declaradas compatíveis',
    !skills.length ? 'Competências do perfil' : 'Requisitos da vaga',
  );
  const mode = canonicalWorkModeId(job.workModeId || job.workMode || job.type);
  const preferred = (p.preferredModes || p.preferredModeIds || []).map(canonicalWorkModeId);
  add(
    'work_mode',
    20,
    !!mode && !!preferred.length,
    preferred.includes(mode) ? 1 : 0,
    'Modalidade de trabalho compatível',
    'Modalidade do perfil ou da vaga',
  );
  const objectives = [...(p.opportunityTypes || []), p.opportunityType]
    .map(canonicalOpportunityTypeId)
    .filter(Boolean);
  const objective = canonicalOpportunityTypeId(job.contractTypeId || job.contractType);
  add(
    'opportunity',
    15,
    !!objective && !!objectives.length,
    objectives.includes(objective) ? 1 : 0,
    'Vaga alinhada aos seus objetivos',
    'Objetivo do perfil ou contrato da vaga',
  );
  const location = n(job.location);
  const city = n(job.city || job.location?.split(',')[0]);
  const state = n(job.state || job.location?.split(',')[1]);
  const pCity = n(p.preferredCity || p.preferredLocation);
  const pState = n(p.preferredState);
  const remote = mode === 'remote' || location === 'remoto';
  add(
    'location',
    15,
    !!pCity && !!(city || remote),
    remote
      ? 1
      : city === pCity
        ? 1
        : state && state === pState
          ? 0.5
          : p.willingToRelocate
            ? 0.5
            : 0,
    remote ? 'Vaga remota disponível' : 'Cidade ou região compatível',
    'Localização do perfil ou da vaga',
  );
  const weight = breakdown.reduce((sum, item) => sum + item.weight, 0);
  let score = weight ? (breakdown.reduce((sum, item) => sum + item.matched, 0) / weight) * 100 : 0;
  const salary =
    job.salaryDisclosed !== false &&
    (job.salaryMin
      ? { min: job.salaryMin, max: job.salaryMax || job.salaryMin }
      : parseSalaryRange(job.salary));
  if (!salary) missingData.push('Faixa salarial da vaga');
  else if (p.preferredMinSalary && salary.max < p.preferredMinSalary && weight) score -= 5;
  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    confidence: weight >= 75 ? 'high' : weight >= 45 ? 'medium' : 'low',
    dataCompleteness: weight,
    reasons,
    missingData,
    matchedSkills,
    missingRequiredSkills,
    breakdown,
  };
};
