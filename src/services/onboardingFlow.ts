import type { UserProfile } from '../types';
type Input = Partial<UserProfile> & { hasCurrentConsent?: boolean };
const objectives = (profile: Input) => profile.opportunityTypes?.length || profile.opportunityType;
const areas = (profile: Input) =>
  profile.areaIds?.length || profile.areas?.length || profile.areaId || profile.area;
export const canCompleteRequiredOnboarding = (p: Input) =>
  !!(
    p.hasCurrentConsent &&
    objectives(p) &&
    areas(p) &&
    p.preferredModes?.length &&
    p.preferredCity?.trim() &&
    p.preferredState?.trim()
  );
export const getRequiredOnboardingRoute = (
  p: Input,
): 'Consent' | 'OpportunityType' | 'Area' | 'Preferences' | 'CVUpload' =>
  !p.hasCurrentConsent
    ? 'Consent'
    : !objectives(p)
      ? 'OpportunityType'
      : !areas(p)
        ? 'Area'
        : !p.preferredModes?.length || !p.preferredCity || !p.preferredState
          ? 'Preferences'
          : 'CVUpload';
export const buildConsentProfilePatch = (input: {
  locale: string;
  appVersion: string;
  termsVersion: string;
  privacyVersion: string;
  acceptedAt: unknown;
}) => ({
  termsAccepted: true,
  termsVersion: input.termsVersion,
  privacyVersion: input.privacyVersion,
  consentAcceptedAt: input.acceptedAt,
  consentLocale: input.locale,
  consentAppVersion: input.appVersion,
});
