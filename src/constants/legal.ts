export const TERMS_VERSION = '2026-12-05';
export const PRIVACY_VERSION = '2026-12-05';
export const CV_AI_CONSENT_VERSION = '2026-08-03';
export const CV_AI_PROVIDER = 'Anthropic';
export const hasCurrentConsent = (
  profile?: { termsAccepted?: boolean; termsVersion?: string; privacyVersion?: string } | null,
) =>
  !!profile?.termsAccepted &&
  profile.termsVersion === TERMS_VERSION &&
  profile.privacyVersion === PRIVACY_VERSION;
