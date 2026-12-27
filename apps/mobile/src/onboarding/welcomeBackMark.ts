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
import { create } from 'zustand';

import { getMeta, setMeta } from '@/db';
import type { OnboardingInput } from './form';
import type { WelcomeBack } from './signFirst';

export const WELCOME_BACK_KEY = 'welcome_back';

export interface WelcomeBackMark {
  back: WelcomeBack;
  profile: OnboardingInput;
}

/** D33: back mode only when the saved profile names a gym; a solo lifter goes straight in. PURE. */
export function welcomeBackFrom(
  profile: { name: string | null; gym_name: string | null } | null,
  workouts: number,
  gymCode: string | null,
): WelcomeBack | null {
  if (!profile || !(profile.gym_name ?? '').trim()) return null;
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

/**
 * R-1291: the question about the kept page is asked once in each run of the app. True = answered (also with "no answer"),
 * or the mark was written in this run: the page was not kept from an earlier one. A redraw in the gym's colours then
 * shows the page at once. An erase needs no reset: the next mark is written in this same run.
 */
let answered = false;
let running: Promise<boolean> | null = null;

/**
 * True from the question until its end, with the erase if there is one: the welcome shows only a spinner. Outside the
 * screen, as the restore gate's `settling`: the erase lets the gym go, its colours go, and the welcome is drawn afresh.
 */
export const useBackSettling = create<{ settling: boolean }>()(() => ({ settling: false }));

export function backMarkAnswered(): boolean {
  return answered;
}

/** For tests: the app starts again. */
export function newRunOfBackMark(): void {
  answered = false;
  running = null;
  useBackSettling.setState({ settling: false });
}

export async function saveWelcomeBack(mark: WelcomeBackMark): Promise<void> {
  answered = true;
  await setMeta(WELCOME_BACK_KEY, JSON.stringify(mark));
}

export async function readWelcomeBack(): Promise<WelcomeBackMark | null> {
  return parseWelcomeBackMark(await getMeta(WELCOME_BACK_KEY));
}

/**
 * R-1291 (fault 1): the app was closed on "Welcome back, {name}", and the gym of a test member started them again
 * meanwhile. Only that answer, with no workout after it, empties the phone and starts the page new; every other answer
 * (also none) changes nothing. The gym of a scanned QR stays. True = the page starts new. Never throws. Once in each run
 * of the app; a welcome that is drawn afresh meanwhile waits for the same end.
 */
export function settleBackMark(): Promise<boolean> {
  if (running) return running;
  if (answered) return Promise.resolve(false);
  useBackSettling.setState({ settling: true });
  running = lookAtBackMark().finally(() => {
    answered = true;
    running = null;
    useBackSettling.setState({ settling: false });
  });
  return running;
}

async function lookAtBackMark(): Promise<boolean> {
  try {
    const { getStoredAccount } = await import('@/cloud/accountMeta');
    const stored = await getStoredAccount();
    if (!stored) return false;
    const { readGone } = await import('./restoreGateRun');
    if ((await readGone(stored.userId)).step !== 'erase') return false;
    const { useAccount } = await import('@/store/accountStore');
    if (useAccount.getState().busy || (await getStoredAccount())?.userId !== stored.userId) return false;
    const [{ keepLinksOver }, { useOnboarding }] = await Promise.all([import('@/shop/pendingInvite'), import('./store/onboardingStore')]);
    await keepLinksOver(() => useOnboarding.getState().erase({ lastTry: true }));
    useOnboarding.setState((s) => ({ welcomeRound: s.welcomeRound + 1 }));
    return true;
    // unread-ok: a look or an erase that failed changes nothing: the kept page shows, and the next start asks again.
  } catch (e) {
    console.warn('[ForgeErr] welcome back: the account could not be looked up; the page stays', e);
    return false;
  }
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
      // R-1291: a test build can make this save fail once (qaGoogle.ts); everywhere else this is never true.
      if ((await import('@/cloud/qaGoogle')).takeQaSaveFail()) throw new Error('[QA] this save fails, the next one works');
      const { useOnboarding } = await import('./store/onboardingStore');
      const joined = (opts.gymName ?? '').trim();
      await useOnboarding.getState().complete(joined ? { ...mark.profile, gymName: joined } : mark.profile);
      // R-782: a member brought back from her copy is not new: no "connect your gym" screen.
      (await import('./connectGym')).takeWelcomeDone();
    }
    await setMeta(WELCOME_BACK_KEY, '');
    // R-1340: a test build may hold a made-up saved profile (qaGoogle.ts); everywhere else this is null.
    const made = (await import('@/cloud/qaGoogle')).keptQaItem();
    const again = made ? await bringBackCopy(Date.now, [made]) : await bringBackCopy();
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
