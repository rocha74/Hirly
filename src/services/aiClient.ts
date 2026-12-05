import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import { assertSession, requireUser } from './session';
export class AiClientError extends Error {
  constructor(public code = 'temporarily_unavailable') {
    super(code);
  }
}
export async function callAiFeature<T = Record<string, unknown>>(request: {
  feature: string;
  payload: Record<string, unknown>;
}): Promise<T> {
  const uid = requireUser().uid;
  try {
    if (!functions) throw new AiClientError();
    const result = await httpsCallable(
      functions,
      'callAiFeature',
    )({ ...request, schemaVersion: '1' });
    assertSession(uid);
    return (result.data as { data: T }).data;
  } catch (error) {
    const publicMessage = error instanceof Error ? error.message : '';
    if (publicMessage.includes('AI_EMAIL_VERIFICATION_REQUIRED'))
      throw new AiClientError('email_verification_required');
    if (publicMessage.includes('AI_FEATURE_DISABLED')) throw new AiClientError('feature_disabled');
    throw new AiClientError();
  }
}
