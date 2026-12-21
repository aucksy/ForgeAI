/**
 * D33/D34 (night build 15 Dec 2026): the holding point of welcome-back mode. A member signs in on a new or reset phone
 * and her saved data has a gym (the profile's gym name is not empty): the app does NOT open by itself. The welcome
 * shows the join screen in welcome-back mode (builder J draws it). A join, "Verify later" or Back calls
 * finishWelcomeBack(), which sets the app up from the saved profile and brings the copy back in full.
 *
 * The mark lives in `meta` (an erase wipes it), so an app killed in back mode reopens on the same back-mode join screen,
 * never on the sign-in screen and never half set up. While it is set, MERGE_PENDING stays '1': nothing on this phone is
 * sent before the saved profile is applied in full.
 */
import { getMeta, setMeta } from '@/db';
import type { OnboardingInput } from './form';
import type { WelcomeBack } from './signFirst';

export const WELCOME_BACK_KEY = 'welcome_back';

export interface WelcomeBackMark {
  back: WelcomeBack;
  profile: OnboardingInput;
}

/**
 * Back mode for EVERY member signed in with a saved profile (D33 changed by the owner's report, 21 Dec 2026: "When I
 * launched the app for the first time, either by scanning the QR code or without scanning it, I sign in and then there
 * is a bug which skips the WhatsApp verification screen and jumps me to the workout screen."). With no gym name she
 * gets back mode with no gym code (scenario H): WhatsApp verify, the app finds her gym by her number; none found = the
 * Gym tab door; "Verify later" = straight in. Was: back mode only when the saved profile named a gym. PURE.
 */
export function welcomeBackFrom(
  profile: { name: string | null; gym_name: string | null } | null,
  workouts: number,
  gymCode: string | null,
): WelcomeBack | null {
  if (!profile) return null;
  const first = (profile.name ?? '').trim().split(/\s+/)[0] ?? '';
  return {
    firstName: first,
    workouts: Math.max(0, Math.floor(workouts)),
    photoUrl: null,
    gymCode: gymCode && gymCode.trim() ? gymCode.trim() : null,
    // Final-merge item 1: without it her own gym never matches, and one found gym always opens "verified".
    gymName: (profile.gym_name ?? '').trim() || null,
  };
}

/** The mark in a `meta` value, or null when there is none or it is unreadable. PURE. */
export function parseWelcomeBackMark(raw: string | null | undefined): WelcomeBackMark | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<WelcomeBackMark> | null;
    const b = v?.back;
    if (!b || typeof b.firstName !== 'string' || typeof b.workouts !== 'number' || !v?.profile || typeof v.profile !== 'object') return null;
    return {
      back: {
        firstName: b.firstName,
        workouts: b.workouts,
        photoUrl: typeof b.photoUrl === 'string' ? b.photoUrl : null,
        gymCode: typeof b.gymCode === 'string' ? b.gymCode : null,
        gymName: typeof b.gymName === 'string' && b.gymName.trim() ? b.gymName.trim() : null,
      },
      profile: v.profile as OnboardingInput,
    };
  } catch {
    // quiet: an unreadable mark reads as none; the signed-in member then sets the app up from her saved copy
    return null;
  }
}

export async function saveWelcomeBack(mark: WelcomeBackMark): Promise<void> {
  await setMeta(WELCOME_BACK_KEY, JSON.stringify(mark));
}

export async function readWelcomeBack(): Promise<WelcomeBackMark | null> {
  return parseWelcomeBackMark(await getMeta(WELCOME_BACK_KEY));
}

/**
 * Leave welcome-back mode (a join, "Verify later" or Back): the app is set up from the saved profile, the copy is
 * brought back in full (the profile was skipped while none was on the phone), then the copy may send again.
 * Final-merge item 4: EVERY way out of back mode comes here (phoneSignInApi.finishStraightIn checks for the mark
 * first), so the restored profile is never replaced by the straight-in defaults. `gymName`: the gym she just joined
 * (empty = none joined: her saved gym name stays). True when the app is set up (a profile is on the phone) and the
 * mark is gone; false when there was no mark (the caller goes its own way) or the set-up failed.
 */
export async function finishWelcomeBack(opts: { gymName?: string } = {}): Promise<boolean> {
  const mark = await readWelcomeBack();
  if (!mark) return false;
  const { setCopyPaused, bringBackCopy } = await import('@/cloud/copySync');
  const { MERGE_PENDING_KEY } = await import('@/cloud/accountMeta');
  setCopyPaused(true);
  try {
    const { hasMemberProfile } = await import('./db/dataActions');
    if (!(await hasMemberProfile())) {
      const { useOnboarding } = await import('./store/onboardingStore');
      const joined = (opts.gymName ?? '').trim();
      await useOnboarding.getState().complete(joined ? { ...mark.profile, gymName: joined } : mark.profile);
      // R-782: a member brought back from her copy is not new: no "connect your gym" screen.
      (await import('./connectGym')).takeWelcomeDone();
    }
    await setMeta(WELCOME_BACK_KEY, '');
    const again = await bringBackCopy();
    await setMeta(MERGE_PENDING_KEY, again.ok ? '' : '1');
    return true;
  } catch (e) {
    console.warn('[welcomeBack] finishing back mode failed; the bring-back is tried again before the next copy', e);
    const { hasMemberProfile } = await import('./db/dataActions');
    return hasMemberProfile().catch(() => false);
  } finally {
    setCopyPaused(false);
  }
}
