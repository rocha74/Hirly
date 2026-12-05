export type AnalyticsPrimitive = string | number | boolean | null;
const allowed = new Set([
  'jobId',
  'areaId',
  'workMode',
  'rating',
  'hasCv',
  'durationMs',
  'resultCount',
  'reason',
  'source',
  'sourceScreen',
  'analyticsSchemaVersion',
  'answerCategory',
  'packageRevision',
  'reusedAnswerCount',
  'granted',
  'consentVersion',
  'status',
  'operation',
  'stage',
  'count',
  'errorCode',
  'estimatedMinutes',
  'recommendationRank',
  'matchScore',
  'matchBucket',
  'pendingCount',
  'isBulk',
  'cacheSource',
  'failureStage',
  'section',
  'cached',
]);
export function sanitizeAnalyticsProperties(input: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(input)
      .filter(
        ([key, value]) =>
          allowed.has(key) &&
          (typeof value === 'boolean' ||
            typeof value === 'string' ||
            (typeof value === 'number' && Number.isFinite(value))),
      )
      .map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, 120) : value]),
  );
}
