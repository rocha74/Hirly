import { privateCallable, privateCollection } from './privateData';
import { validateApplicationQueueItem, type ApplicationQueueItem } from '../features/apply/domain';
import { requireUser } from './session';
export async function loadApplicationQueue() {
  const uid = requireUser().uid;
  const result = await privateCollection('applicationQueue');
  const items = result.items.filter(
    (item) => validateApplicationQueueItem(item, uid).success,
  ) as ApplicationQueueItem[];
  return {
    ...result,
    items: items.sort((a, b) => b.priorityRank - a.priorityRank || a.jobId.localeCompare(b.jobId)),
  };
}
export const deferApplicationQueueItem = (jobId: string) =>
  privateCallable('deferApplicationQueueItem', {
    jobId,
    actionId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  });
export const bulkRemoveApplicationQueue = (jobIds: string[]) =>
  privateCallable('bulkRemoveApplicationQueue', {
    jobIds,
    actionId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  });
