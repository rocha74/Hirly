import { sanitizeMonitoringContext, sanitizeMonitoringException } from './monitoringPrivacy';
type DiagnosticSink = (error: Error, context: Record<string, unknown>) => void;
let sink: DiagnosticSink | null = null;
// Production telemetry is opt-in. Never serialize provider errors or resume contents.
export const setMonitoringSink = (value: DiagnosticSink | null) => {
  sink = value;
};
export const captureException = (error: unknown, context: Record<string, unknown> = {}) => {
  sink?.(sanitizeMonitoringException(error), sanitizeMonitoringContext(context));
};
