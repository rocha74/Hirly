import type { Job } from '../types';
import { validateApplicationUrl } from '../services/externalApplication';
export function timestampMillis(value: any): number | null {
  if (value == null) return null;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const n = Date.parse(value);
    return Number.isFinite(n) ? n : null;
  }
  return typeof value.seconds === 'number'
    ? value.seconds * 1000 + (value.nanoseconds || 0) / 1e6
    : null;
}
export function isJobDiscoverable(job: Job, now = Date.now()) {
  const verified = timestampMillis(job.lastVerifiedAt);
  return (
    job.isActive === true &&
    job.status === 'live' &&
    job.verificationStatus === 'verified' &&
    job.curationStatus === 'approved' &&
    verified != null &&
    verified <= now + 60000 &&
    verified >= now - 14 * 86400000 &&
    [job.expiresAt, job.applicationDeadline].every(
      (value) => timestampMillis(value) == null || timestampMillis(value)! > now,
    ) &&
    !!validateApplicationUrl(job.applyUrl)
  );
}
export function normalizedJobUrl(value: string | undefined) {
  try {
    const url = new URL(value || '');
    for (const key of [...url.searchParams.keys()])
      if (/^(utm_|gclid|fbclid)/i.test(key)) url.searchParams.delete(key);
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}
