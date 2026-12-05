import { type DeepLink, validJobId } from './deepLinks';
export const decideDeepLinkGate = (link: DeepLink, authenticated: boolean, onboarded: boolean) =>
  link.type === 'invalid'
    ? 'invalid'
    : !authenticated
      ? 'auth'
      : !onboarded
        ? 'onboarding'
        : 'resolve';
export function parsePendingJobLink(value: string | null, now = Date.now()) {
  try {
    const data = JSON.parse(value || '{}');
    return typeof data.jobId === 'string' &&
      validJobId(data.jobId) &&
      Number.isFinite(data.savedAt) &&
      data.savedAt <= now &&
      data.savedAt >= now - 86400000
      ? (data.jobId as string)
      : null;
  } catch {
    return null;
  }
}
