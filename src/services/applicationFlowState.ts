export interface PendingApplicationConfirmation {
  job: { jobId: string; title: string; company: string; location: string; applyUrl: string };
  applicationSource: string;
  openedAt: number;
}
export const shouldShowConfirmationOnAppState = (
  previous: string,
  next: string,
  pending: boolean,
) => pending && previous !== 'active' && next === 'active';
export const upsertPendingApplication = (
  items: PendingApplicationConfirmation[],
  item: PendingApplicationConfirmation,
) => [...items.filter((value) => value.job.jobId !== item.job.jobId), item];
export const removePendingApplication = (items: PendingApplicationConfirmation[], jobId: string) =>
  items.filter((value) => value.job.jobId !== jobId);
export async function resolveApplicationConfirmation(
  action: 'confirmed' | 'not_completed' | 'remind_later',
  item: PendingApplicationConfirmation,
  deps: {
    confirm(item: PendingApplicationConfirmation): Promise<unknown>;
    remove(item: PendingApplicationConfirmation): Promise<unknown>;
    trackNotCompleted(item: PendingApplicationConfirmation): void;
  },
) {
  if (action === 'remind_later') return;
  if (action === 'confirmed') await deps.confirm(item);
  else deps.trackNotCompleted(item);
  await deps.remove(item);
}
