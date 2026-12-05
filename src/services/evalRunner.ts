// Offline regressions of executable constraints. This does not evaluate a live model.
import { computeMatchScore } from '../utils/matchScore';
import { buildReviewedCvProfilePatch } from './cvReview';
export const EVAL_SUITE_NAMES = ['provenance', 'match', 'resume', 'job_safety'];
export function runAllEvalSuites(metadata: { promptVersion?: string; model?: string } = {}) {
  const { collectCandidateFacts } = require('../../functions/shared/applicationPackage');
  const { auditJob } = require('../../functions/shared/jobPipeline');
  const facts = collectCandidateFacts({
    profile: { skills: ['Excel'], interests: ['Python'] },
    professionalFacts: [
      { id: 'not_approved', key: 'experience', value: '5 anos', approved: false },
    ],
    approvedAnswers: [
      {
        id: 'generated',
        generated: true,
        approved: true,
        reviewed: true,
        answer: 'Sou especialista',
      },
    ],
  });
  const match = computeMatchScore(
    { title: 'Estágio', requiredSkills: ['Python'] },
    { interests: ['Python'], skills: [] },
  );
  const cv = buildReviewedCvProfilePatch(
    {
      name: 'Pessoa estudante',
      email: 'contato@example.invalid',
      course: 'Administração',
      skills: ['Excel'],
    },
    new Set(['email']),
    1,
  );
  const audit = auditJob({
    title: 'Estágio',
    description: 'Taxa de inscrição de R$ 99 para participar.',
  });
  const cases = [
    { id: 'pitch_no_unsupported_claims', pass: facts.length === 1 && facts[0].key === 'skills' },
    {
      id: 'match_explanation_grounded',
      pass: match.matchedSkills.length === 0 && match.confidence === 'low',
    },
    {
      id: 'resume_parser_student_profile',
      pass: cv.course === 'Administração' && !('email' in cv) && !('experiences' in cv),
    },
    {
      id: 'job_safety_paid_fee',
      pass:
        audit.issues.some(
          (item: { code: string; severity: string }) =>
            item.code === 'paid_fee_risk' && item.severity === 'critical',
        ) && audit.curationStatus === 'needs_review',
    },
  ].map((value) => ({
    id: value.id,
    checks: [{ id: value.id, severity: 'blocker', status: value.pass ? 'pass' : 'fail' }],
  }));
  return {
    ...metadata,
    model: metadata.model || 'offline-contracts',
    totalCases: cases.length,
    cases,
  };
}
