export const sanitizeMonitoringDiagnostic = (_value: unknown) => 'Application error';
export function sanitizeMonitoringException(value: unknown) {
  const code =
    value &&
    typeof value === 'object' &&
    'code' in value &&
    typeof value.code === 'string' &&
    /^[a-z_-]+\/[a-z_-]+$/.test(value.code)
      ? value.code
      : null;
  return new Error(code ? `Application error (${code})` : 'Application error');
}
export function sanitizeMonitoringContext(value: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, val]) =>
        ['operation', 'stage', 'screen', 'feature', 'platform'].includes(key) &&
        typeof val === 'string' &&
        /^[a-zA-Z0-9_-]{1,64}$/.test(val),
    ),
  );
}
