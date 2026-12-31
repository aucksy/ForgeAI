/**
 * R-630 slice B (design note 3d): the calls behind shop/termsReask.ts. At every open (after the under-18 check): send a
 * tick the server has not confirmed, learn from the account whether another phone already ticked, open or keep the
 * sharing pause, and open the "terms changed" sheet when needed. Nothing here throws.
 */
import { getMeta, setMeta } from '@/db';
import { onIphone } from '@/lib/onIphone';
import { lifePageClosed } from '@/lib/openPopUps';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { useGymShop } from './gymStore';
import { iphoneGymAlertsOn } from './iphoneGymAlerts';
import { AGREED_KEY, agreementKept, agreementRecord, TERMS_AGREED_VERSION } from './joinTerms';
import { applyJoinSharing, type SharingChoice } from './joinSharing';
import { termsPageCount, termsPageOpening } from './termsFirst';
import { parsePendingTick, pendingTickRecord, reaskNeeded, setTermsPaused, setUnder18Hold, termsPaused, TICK_PENDING_KEY, tickPartsToSend } from './termsReask';
import type { GymLink } from './types';

async function gymLinkNow(): Promise<GymLink | null> {
  const s = useGymShop;
  if (!s.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 5000);
      const unsub = s.persist.onFinishHydration(() => {
        clearTimeout(timer);
        unsub();
        resolve();
      });
    });
  }
  return s.getState().link ?? null;
}

async function signedInNow(): Promise<boolean> {
  try {
    const { getStoredAccount } = await import('@/cloud/accountMeta');
    if ((await getStoredAccount()) == null) return false;
    const { hasLiveSignIn } = await import('@/cloud/account');
    return await hasLiveSignIn();
  } catch (e) {
    console.warn('[terms] could not read the sign-in', e);
    return false;
  }
}

/**
 * The pause just opened: the pop-up code is saved now (its other triggers are a gym change, the switch, and coming
 * back to the app). The trainer summary and machine use go at their next run, as before.
 * F153: a workout that waits for the Gym feed goes now too: the wake at the start of the app came before this check.
 */
function resumeSharing(): void {
  void import('./pushToken')
    .then((m) => m.syncPushToken())
    .catch((e: unknown) => console.warn('[terms] could not resume the pop-up code', e));
  void import('./feed/feedSync')
    .then((m) => m.feedSync.wake())
    .catch((e: unknown) => console.warn('[terms] could not wake the feed', e));
}

/** Send the parts of a kept tick the server has not confirmed (the gym member record, the account). Never throws. */
export async function sendPendingTick(): Promise<void> {
  try {
    const p = parsePendingTick(await getMeta(TICK_PENDING_KEY));
    if (!p) return;
    const link = await gymLinkNow();
    const signedIn = await signedInNow();
    const parts = tickPartsToSend(p, { memberId: link?.memberId ?? null, signedIn });
    const next = { ...p };
    if (parts.gym && link) {
      const { apiTermsTick } = await import('./gymApi');
      const r = await apiTermsTick(link.memberKey, p.v, p.how);
      if (r.ok) next.gymSent = link.memberId;
      else console.warn('[terms] the gym did not keep the tick yet', 'missing' in r ? 'no 0110 on the server' : r.error.kind);
    }
    if (parts.account) {
      const { apiAccountTermsTick } = await import('@/cloud/copyApi');
      const r = await apiAccountTermsTick(p.v, p.how);
      if (r.ok) next.accountSent = true;
      else console.warn('[terms] the account did not keep the tick yet', r.failure);
    }
    if (next.gymSent !== p.gymSent || next.accountSent !== p.accountSent) await setMeta(TICK_PENDING_KEY, pendingTickRecord(next));
  } catch (e) {
    console.warn('[terms] sending the tick failed', e);
  }
}

// ---------------------------------------------------------------- once per open (R-908)

/**
 * R-908 (owner, 5 Dec 2026, Android 0.81.0: "I agreed and I continued, and it showed me the same screen again"):
 * the check had no guard, so a second run pushed a second copy, and the sheet closed one copy at a time. Now the
 * check runs once per app open (a call while one runs gets the same run), the sheet is never pushed over itself,
 * and closing it closes every copy (closeTermsSheet). Each push and close writes a log line.
 */
let checkRun: Promise<void> | null = null;
let checkedThisOpen = false;
let sheetsShowing = 0;

/** The sheet tells us it is on screen (true on mount, false on unmount). */
export function termsSheetShown(on: boolean): void {
  sheetsShowing = Math.max(0, sheetsShowing + (on ? 1 : -1));
  termsPageCount(sheetsShowing);
}

/** The root layout's start-up sheets (under-18, then terms): true once per app open, for the caller to run them. */
let startupClaimed = false;
export function claimStartupSheets(): boolean {
  if (startupClaimed) return false;
  startupClaimed = true;
  return true;
}

/**
 * G2 (5 Dec 2026): a new person on this phone (erase or "Delete and start fresh" back to the welcome, or a sign-out)
 * is checked again: the once-per-open guards start over. Also a new app open in tests.
 */
export function resetStartupSheets(): void {
  startupClaimed = false;
  checkRun = null;
  checkedThisOpen = false;
}

/** Tests only: a new app open. */
export function resetTermsCheckForTests(): void {
  resetStartupSheets();
  sheetsShowing = 0;
}

/** How many copies of the sheet sit on top of the stack (route names, oldest first). PURE. */
export function topSheetCopies(routeNames: readonly string[], name = 'terms-changed'): number {
  let n = 0;
  for (let i = routeNames.length - 1; i >= 0 && routeNames[i] === name; i--) n++;
  return n;
}

/** The parts of the router the close needs (expo-router's `router` has them all). */
export interface SheetNav {
  canDismiss: () => boolean;
  dismiss: (count?: number) => void;
  replace: (href: '/') => void;
}

/**
 * Close the sheet's own copies (G2: never a screen the member opened, like a workout or a gym page), or go home
 * when the sheet is the only screen (opened alone by a link).
 */
export function closeTermsSheet(nav: SheetNav, copies: number, why: 'continue' | 'back'): void {
  console.warn('[terms] closing the terms sheet', why, copies);
  if (nav.canDismiss()) nav.dismiss(Math.max(1, copies));
  else nav.replace('/');
}

/** At every open, after the under-18 check. Opens the sheet when the member must tick again. Never throws. */
export function startTermsCheck(): Promise<void> {
  if (checkRun) return checkRun;
  if (checkedThisOpen) {
    console.warn('[terms] the start-up check already ran in this open');
    return Promise.resolve();
  }
  checkedThisOpen = true;
  checkRun = runTermsCheck().finally(() => {
    checkRun = null;
  });
  return checkRun;
}

/**
 * R-908 G5 (5 Dec 2026): the sheet says "we ask you again next time you open the app", but the check ran only at a
 * full restart, and Android keeps the app alive for days. Now the app coming back from the background checks again:
 * only after the start-up check of this open has finished, never while the sheet is showing (its own Terms link
 * leaves the app and comes back), never while a check runs, and never over an open workout (the caller says).
 * A return with a kept tick finds nothing to ask, so it can never loop. Never throws.
 */
export function recheckTermsOnReturn(): Promise<void> {
  if (!startupClaimed || !checkedThisOpen || checkRun) return checkRun ?? Promise.resolve();
  if (sheetsShowing > 0) return Promise.resolve();
  console.warn('[terms] back from the background: checking the terms again');
  checkRun = runTermsCheck().finally(() => {
    checkRun = null;
  });
  return checkRun;
}

async function runTermsCheck(): Promise<void> {
  try {
    const { profileUnder18 } = await import('@/cloud/copySync');
    const under18 = await profileUnder18();
    setUnder18Hold(under18);
    if (under18) return; // the under-18 sheet and delete come first; nothing is shared, then or after
    await sendPendingTick();
    const link = await gymLinkNow();
    const signedIn = await signedInNow();
    let kept = await getMeta(AGREED_KEY).catch((e: unknown) => {
      console.warn('[terms] could not read the kept tick', e);
      return null;
    });
    let accountVersion: string | null = null;
    if (signedIn && !agreementKept(kept)) {
      const { apiAccountTerms } = await import('@/cloud/copyApi');
      const r = await apiAccountTerms();
      if (r.ok) accountVersion = r.data;
      if (accountVersion === TERMS_AGREED_VERSION && link == null) {
        // Ticked on another phone of the same account, and this phone is in no gym: kept here too. In a gym the sheet
        // asks instead (G5 code review point 10), so nothing this phone's gym gets is lifted without the member's choice.
        kept = agreementRecord(Date.now());
        await setMeta(AGREED_KEY, kept);
        await setMeta(TICK_PENDING_KEY, pendingTickRecord({ v: TERMS_AGREED_VERSION, how: 'reask', gymSent: null, accountSent: true }));
        await sendPendingTick();
      }
    }
    const ask = reaskNeeded({ kept, inGym: link != null, signedIn, accountVersion });
    setTermsPaused(ask && link != null);
    if (!(ask && link != null)) resumeSharing();
    if (!ask) return;
    // R-1405: never over "MettleUp Plus is yours.": the server's answer can come while that page is open.
    await lifePageClosed();
    if (sheetsShowing > 0) {
      console.warn('[terms] the terms sheet is already showing; not opened again');
      return;
    }
    const { router } = await import('expo-router');
    console.warn('[terms] opening the terms sheet');
    termsPageOpening();
    router.push('/terms-changed');
  } catch (e) {
    // The pause stays on (the safe side); the next open asks again.
    console.warn('[terms] start-up check failed', e);
  }
}

/**
 * "Continue" on the sheet: the tick, the sharing choice (in a gym), and the server copy. Never throws.
 * R-908 G5: true once the phone keeps the tick; false when it could not be saved, so the sheet stays open with a
 * retry line (before, the error was swallowed and the sheet closed as if the member had agreed).
 */
export async function agreeFromReask(choice: SharingChoice | null): Promise<boolean> {
  try {
    // G5 code review: the member's choice first, so nothing they said no to goes out once the pause opens.
    if (choice) applyJoinSharing(choice, usePhonePrefs.getState());
    const { saveTermsAgreed } = await import('./useTermsAgreement');
    if (!(await saveTermsAgreed(true, 'reask'))) return false;
    resumeSharing();
    // G2 (5 Dec 2026): the sheet closes once the phone keeps the tick; the server copy goes in the background
    // (resent at every open until confirmed), never awaited on a weak signal.
    void sendPendingTick();
    return true;
  } catch (e) {
    console.warn('[terms] saving the tick from the sheet failed', e);
    return false;
  }
}

/**
 * F444 (review 24 Dec 2026): the sheet closed after "Continue" and "Get news from your gym" is on: the iPhone member is
 * asked now ("Allow notifications"), once; before, nothing asked her. Android keeps its own moments (F450). Never throws.
 */
export async function askAfterTerms(choice: SharingChoice | null): Promise<void> {
  if (!choice?.messages || !onIphone() || !iphoneGymAlertsOn() || termsPaused()) return;
  try {
    const { askGymMessages } = await import('./gymMessagesAsk');
    await askGymMessages('request');
  } catch (e) {
    console.warn('[terms] asking for notifications after the sheet', e);
  }
}
