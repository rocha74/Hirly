export interface ApplicationPlan {
  jobId: string;
  summary: string;
  readinessScore: number;
  steps: {
    id: string;
    type: string;
    title: string;
    reason: string;
    estimatedMinutes: number;
    priority: string;
    status: string;
    cta: string;
  }[];
}
