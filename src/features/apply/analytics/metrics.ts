export interface ApplyAnalyticsEventRecord {
  event: string;
  userId: string;
  timestampMs: number;
  properties: Record<string, any>;
}
const median = (values: number[]) => {
  const a = [...values].sort((x, y) => x - y);
  return !a.length
    ? 0
    : a.length % 2
      ? a[Math.floor(a.length / 2)]
      : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
const rate = (n: number, d: number) => (d ? Math.round((n / d) * 10000) / 100 : 0);
const histogram = (events: ApplyAnalyticsEventRecord[], field: string) => {
  const counts = new Map<string, number>();
  for (const e of events) {
    const key = e.properties[field];
    if (typeof key === 'string' && /^[a-z_]{1,80}$/.test(key))
      counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
};
export function calculateApplyMvpMetrics(input: ApplyAnalyticsEventRecord[], now = Date.now()) {
  const records = input
    .filter((e) => e.userId && Number.isFinite(e.timestampMs) && e.timestampMs <= now)
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const of = (event: string) => records.filter((e) => e.event === event),
    pair = (e: ApplyAnalyticsEventRecord) => `${e.userId}\u0000${e.properties.jobId || ''}`;
  const unique = (event: string) => new Map(of(event).map((e) => [pair(e), e]));
  const generated = unique('recommendation_generated'),
    opened = unique('recommendation_opened'),
    started = unique('package_generation_started'),
    completed = unique('package_generation_completed'),
    approved = unique('package_approved'),
    sessions = unique('external_session_started'),
    confirmed = unique('external_application_confirmed');
  const intersect = (a: Map<string, unknown>, b: Map<string, unknown>) =>
    [...a.keys()].filter((key) => b.has(key)).length;
  const elapsed: number[] = [],
    reviews: number[] = [],
    savings: number[] = [];
  for (const [key, application] of confirmed) {
    const recommendation = generated.get(key),
      completion = completed.get(key),
      approval = approved.get(key);
    if (recommendation)
      elapsed.push((application.timestampMs - recommendation.timestampMs) / 60000);
    const reviewMs =
      approval?.properties.durationMs ??
      (approval && completion ? approval.timestampMs - completion.timestampMs : undefined);
    if (Number.isFinite(reviewMs) && reviewMs >= 0 && reviewMs <= 7200000)
      reviews.push(reviewMs / 60000);
    const durations = [
      completion?.properties.durationMs,
      reviewMs,
      application.properties.durationMs,
    ];
    if (
      recommendation &&
      Number.isFinite(recommendation.properties.estimatedMinutes) &&
      durations.every((value) => Number.isFinite(value) && value >= 0 && value <= 7200000)
    )
      savings.push(
        recommendation.properties.estimatedMinutes -
          durations.reduce((sum, value) => sum + value, 0) / 60000,
      );
  }
  const firstApplications = new Map<string, number>();
  for (const e of confirmed.values())
    if (!firstApplications.has(e.userId) || firstApplications.get(e.userId)! > e.timestampMs)
      firstApplications.set(e.userId, e.timestampMs);
  const eligible = [...firstApplications].filter(([, first]) => now - first >= 7 * 86400000);
  const retained = eligible.filter(([uid, first]) =>
    records.some(
      (e) =>
        e.userId === uid &&
        e.timestampMs >= first + 86400000 &&
        e.timestampMs <= first + 7 * 86400000,
    ),
  ).length;
  const edits = of('package_answer_edited'),
    editedPackages = new Set(edits.map(pair));
  const failures =
    of('package_generation_failed').length + of('external_application_failed').length;
  const interviews = new Set(
    of('application_status_changed')
      .filter(
        (e) =>
          e.properties.status === 'interviewing' &&
          confirmed.has(pair(e)) &&
          e.timestampMs > confirmed.get(pair(e))!.timestampMs,
      )
      .map(pair),
  ).size;
  return {
    funnel: {
      recommendations: generated.size,
      openedRecommendations: intersect(generated, opened),
      recommendationOpenRate: rate(intersect(generated, opened), generated.size),
      packagesStarted: started.size,
      recommendationToPackageRate: rate(intersect(generated, started), generated.size),
      packagesCompleted: completed.size,
      packagesApproved: approved.size,
      packageApprovalRate: rate(intersect(completed, approved), completed.size),
      externalSessionsStarted: sessions.size,
      externalApplicationsConfirmed: confirmed.size,
      externalCompletionRate: rate(intersect(sessions, confirmed), sessions.size),
    },
    timing: {
      medianRecommendationToApplicationMinutes: median(elapsed),
      medianReviewMinutes: median(reviews),
      estimatedMinutesSavedTotal: savings.reduce((sum, n) => sum + n, 0),
      estimatedMinutesSavedAverage: savings.length
        ? savings.reduce((sum, n) => sum + n, 0) / savings.length
        : 0,
      measuredJourneys: savings.length,
    },
    quality: {
      totalAnswerEdits: edits.length,
      averageEditsPerEditedPackage: editedPackages.size ? edits.length / editedPackages.size : 0,
      reusedAnswers: of('package_generation_completed').reduce(
        (sum, e) => sum + (Number(e.properties.reusedAnswerCount) || 0),
        0,
      ),
      errorRate: rate(failures, started.size + sessions.size),
      mostEditedAnswerCategories: histogram(edits, 'answerCategory'),
    },
    outcomes: {
      completedApplications: confirmed.size,
      usersWithCompletedApplication: firstApplications.size,
      completedApplicationsPerUser: firstApplications.size
        ? confirmed.size / firstApplications.size
        : 0,
      interviewsReported: interviews,
      retentionAfterFirstApplication7dRate: rate(retained, eligible.length),
      usersEligibleForRetention: eligible.length,
    },
    abandonment: {
      explicitExternalAbandonments: of('external_application_abandoned').length,
      stages: [
        { key: 'external_not_confirmed', count: sessions.size - intersect(sessions, confirmed) },
        { key: 'package_not_approved', count: completed.size - intersect(completed, approved) },
      ],
      rejectionReasons: histogram(
        [...of('recommendation_rejected'), ...of('package_rejected'), ...of('queue_item_rejected')],
        'reason',
      ),
      externalFailureReasons: histogram(of('external_failure_reason'), 'reason'),
    },
  };
}
