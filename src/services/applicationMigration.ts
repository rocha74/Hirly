import { Timestamp } from 'firebase/firestore';
import { normalizeJob } from '../utils/storedData';
import type { ApplicationStatus, StoredApplication } from '../types';
export function normalizeStoredApplication(documentId: string, input: unknown): StoredApplication {
  const value =
    input && typeof input === 'object' && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const jobId = typeof value.jobId === 'string' ? value.jobId : documentId;
  const job = normalizeJob(jobId, value.job || value);
  const status = ['applied', 'interviewing', 'rejected', 'offer', 'hired'].includes(
    String(value.status),
  )
    ? (value.status as ApplicationStatus)
    : 'applied';
  return {
    ...value,
    jobId,
    title: job.title,
    company: job.company,
    location: job.location,
    applyUrl: job.applyUrl,
    status,
    confirmedByUser: value.confirmedByUser === true,
    appliedAt: value.appliedAt || value.snapshotAt || Timestamp.fromMillis(0),
    job,
  } as StoredApplication;
}
