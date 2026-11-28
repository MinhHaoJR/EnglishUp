import type { Settings } from '../services/storage';

/** Version bump guarantees older pre-mandatory-onboarding records still run the required wizard once. */
export const CURRENT_ONBOARDING_VERSION = 2;

/**
 * Paths accessible before completing the mandatory onboarding & level assessment: the public
 * landing page, the assessment wizard itself, sign-in, and admin.
 */
const OPEN_BEFORE_TEST = ['/welcome', '/onboarding', '/placement', '/login', '/admin'];

/** True only after completing the current mandatory survey + assessment (scoped to the active account). */
export function hasCompletedMandatoryOnboarding(
  settings: Pick<Settings, 'placement' | 'onboarding' | 'accountEmail'>,
  email: string | null = null,
) {
  if (!settings.placement || settings.onboarding?.version !== CURRENT_ONBOARDING_VERSION) {
    return false;
  }
  if (email) {
    return settings.accountEmail?.trim().toLowerCase() === email.trim().toLowerCase();
  }
  return !settings.accountEmail;
}

/** True until the learner finishes the startup onboarding and level assessment (or syncs one). */
export function needsLevelTest(
  settings: Pick<Settings, 'placement' | 'onboarding' | 'accountEmail'>,
  email: string | null = null,
) {
  return !hasCompletedMandatoryOnboarding(settings, email);
}

/** First-time visitors start on the public landing page before entering the workspace. */
export function gateTarget(
  settings: Pick<Settings, 'placement' | 'onboarding' | 'accountEmail'>,
  pathname: string,
  email: string | null = null,
) {
  return needsLevelTest(settings, email) && !OPEN_BEFORE_TEST.includes(pathname)
    ? '/welcome'
    : null;
}
