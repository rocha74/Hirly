import { track } from '../../../utils/analytics';
import { APPLY_ANALYTICS_EVENTS } from './contract';
export function trackApplyEvent(
  event: (typeof APPLY_ANALYTICS_EVENTS)[number],
  properties: Record<string, unknown> = {},
) {
  if (APPLY_ANALYTICS_EVENTS.includes(event))
    track(event, { ...properties, analyticsSchemaVersion: 1 });
}
