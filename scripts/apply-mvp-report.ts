import { readFileSync } from 'node:fs';
import {
  APPLY_ANALYTICS_EVENTS,
  calculateApplyMvpMetrics,
  type ApplyAnalyticsEventRecord,
} from '../src/features/apply/analytics';
import type { AnalyticsPrimitive } from '../src/utils/analyticsPrivacy';

const allowedEvents = new Set<string>([
  ...APPLY_ANALYTICS_EVENTS,
  'application_status_changed',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseProperties = (value: unknown): Record<string, AnalyticsPrimitive | undefined> => {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, property]) => (
    property == null
    || typeof property === 'string'
    || typeof property === 'boolean'
    || (typeof property === 'number' && Number.isFinite(property))
  ))) as Record<string, AnalyticsPrimitive>;
};

const parseEvents = (value: unknown): ApplyAnalyticsEventRecord[] => {
  const candidates = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.events) ? value.events : null;
  if (!candidates) throw new Error('O arquivo deve conter um array de eventos ou { "events": [...] }.');
  return candidates.map((candidate, index) => {
    if (!isRecord(candidate)) throw new Error(`Evento ${index + 1} não é um objeto.`);
    const { event, timestampMs, userId, properties } = candidate;
    if (typeof event !== 'string' || !allowedEvents.has(event)) {
      throw new Error(`Evento ${index + 1} possui nome inválido.`);
    }
    if (typeof timestampMs !== 'number' || !Number.isFinite(timestampMs)) {
      throw new Error(`Evento ${index + 1} possui timestampMs inválido.`);
    }
    if (typeof userId !== 'string' || !userId.trim()) {
      throw new Error(`Evento ${index + 1} não possui userId pseudônimo.`);
    }
    return {
      event: event as ApplyAnalyticsEventRecord['event'],
      timestampMs,
      userId,
      properties: parseProperties(properties),
    };
  });
};

const inputPath = process.argv[2];
if (!inputPath) {
  throw new Error('Uso: npm run apply:metrics -- caminho/para/eventos.json');
}

const parsed: unknown = JSON.parse(readFileSync(inputPath, 'utf8'));
const metrics = calculateApplyMvpMetrics(parseEvents(parsed));
const answers = {
  tempoEconomizado: {
    minutosTotaisEstimados: metrics.timing.estimatedMinutesSavedTotal,
    minutosMediosEstimados: metrics.timing.estimatedMinutesSavedAverage,
    jornadasComMedicaoCompleta: metrics.timing.measuredJourneys,
  },
  candidaturasConcluidas: metrics.outcomes.completedApplications,
  abandonoPorEtapa: metrics.abandonment.stages,
  respostasMaisEditadasPorCategoria: metrics.quality.mostEditedAnswerCategories,
  vagasRecusadasPorMotivo: metrics.abandonment.rejectionReasons,
  retornoEmSeteDias: {
    percentual: metrics.outcomes.retentionAfterFirstApplication7dRate,
    usuariosElegiveis: metrics.outcomes.usersEligibleForRetention,
  },
};

process.stdout.write(`${JSON.stringify({ answers, metrics }, null, 2)}\n`);
