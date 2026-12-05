import type { Job } from '../types';
export const validateApplicationUrl = (value: string): string | null => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
};
export interface ApplicationLinkDependencies {
  canOpenURL(url: string): Promise<boolean>;
  openURL(url: string): Promise<unknown>;
  recordApplyOpened(job: Job, source: string): Promise<unknown>;
  isApplicationConfirmed(job: Job): Promise<boolean>;
  track(event: string, properties?: Record<string, unknown>): void;
  onInternalError(stage: string, error: unknown): void;
}
export async function openExternalApplication(
  job: Job,
  source: string,
  deps: ApplicationLinkDependencies,
) {
  const url = validateApplicationUrl(job.applyUrl);
  if (!url) return { ok: false, url: job.applyUrl, reason: 'invalid_url' };
  try {
    if (!(await deps.canOpenURL(url))) return { ok: false, url, reason: 'unsupported_url' };
    await deps.recordApplyOpened(job, source);
    await deps.openURL(url);
    deps.track('apply_link_opened', { jobId: job.id, source });
    return { ok: true, url, needsConfirmation: !(await deps.isApplicationConfirmed(job)) };
  } catch (error) {
    deps.onInternalError('open_application', error);
    return { ok: false, url, reason: 'open_failed' };
  }
}
