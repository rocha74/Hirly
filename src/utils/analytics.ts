import { sanitizeAnalyticsProperties } from './analyticsPrivacy';
let sink: ((name: string, properties: Record<string, unknown>) => void) | null = null;
export const configureAnalytics = (next: typeof sink) => {
  sink = next;
};
export const track = (name: string, properties: Record<string, unknown> = {}) => {
  if (/^[a-z_]{1,80}$/.test(name)) sink?.(name, sanitizeAnalyticsProperties(properties));
};
export const identify = (_uid: string) => {
  /* No identity is exported by the recovered app. */
};
export const reset = () => {
  /* The configured sink must not retain user identity. */
};
export const setUserProperties = (_properties: Record<string, unknown>) => {
  /* Intentionally no personal properties. */
};
