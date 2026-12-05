export const APPLY_ANALYTICS_EVENTS = [
  'recommendation_generated',
  'recommendation_viewed',
  'recommendation_opened',
  'recommendation_saved',
  'recommendation_rejected',
  'recommendation_package_started',
  'package_generation_started',
  'package_generation_completed',
  'package_generation_failed',
  'package_answer_edited',
  'package_risk_confirmed',
  'package_section_regenerated',
  'package_approved',
  'package_rejected',
  'queue_viewed',
  'queue_item_opened',
  'queue_item_approved',
  'queue_item_rejected',
  'queue_bulk_selected',
  'queue_bulk_approved',
  'queue_item_deferred',
  'external_session_started',
  'external_answer_copied',
  'external_resume_opened',
  'external_application_confirmed',
  'external_application_abandoned',
  'external_application_failed',
  'external_failure_reason',
  'application_status_changed',
] as const;
export const APPLY_ANALYTICS_CATALOG = Object.fromEntries(
  APPLY_ANALYTICS_EVENTS.map((event) => [event, { schemaVersion: 1 }]),
);
export function classifyApplyAnswer(question = '', category = '') {
  const text = `${question} ${category}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /salari|remuner|pretensao/.test(text)
    ? 'salary_expectation'
    : /availability|disponib|comecar|inicio/.test(text)
      ? 'availability'
      : /autoriza|legal|trabalhar/.test(text)
        ? 'legal'
        : /motiva|por que|interesse/.test(text)
          ? 'motivation'
          : /requisito|experiencia|competencia/.test(text)
            ? 'requirement_confirmation'
            : 'other';
}
