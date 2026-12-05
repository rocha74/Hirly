import type { ExternalApplicationSession } from '../domain';
import { validateApplicationUrl } from '../../../services/externalApplication';
export function externalDestinationLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'site da empresa';
  }
}
export class GenericFormAdapter {
  id = 'generic_form';
  createPlan(session: ExternalApplicationSession) {
    return {
      mode: 'manual_assist',
      canAutofill: false,
      fields: session.preparedFields || [],
      checklist: session.checklist || [],
      fallbackMessage:
        'Seus dados estão prontos para copiar. Confira e conclua a candidatura no site da empresa.',
    };
  }
}
export function selectExternalApplicationAdapter(url: string) {
  if (!validateApplicationUrl(url)) throw new Error('INVALID_EXTERNAL_URL');
  return new GenericFormAdapter();
}
