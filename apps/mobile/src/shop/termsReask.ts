/**
 * R-630 slice B (design note docs/designs/R-630.md 3d): the terms and privacy notice changed, so members whose kept
 * tick is older are asked once per open until they tick. Until then the phone shares nothing new with the gym (the
 * trainer summary, machine use and the pop-up code wait; switching one off still goes through). The tick is kept on
 * the server too (0110): on the gym member record and on the MettleUp account, resent until the server confirms.
 *
 * PURE apart from the pause flag. termsTickRun.ts does the calls; app/terms-changed.tsx is the sheet.
 * Words finalized by Claude (owner rule 27 Nov 2026: he does not read privacy words; member-words rules).
 */
import { agreementKept, TERMS_AGREED_VERSION } from './joinTerms';
import type { SharingChoice } from './joinSharing';

// ---------------------------------------------------------------- the pause

/**
 * Starts paused (the safe side): the check at every open (termsTickRun.startTermsCheck) opens it when the tick is
 * current or nothing leaves the phone. A tick (join, Google, the sheet) opens it at once.
 */
let paused = true;
/**
 * R-630 G5 code review (29 Nov 2026): a member whose age is under 18 shares NOTHING with the gym, not even the
 * leaderboard, and no tick lifts that (a join tick or the sheet only lifts `paused`). Starts on (the safe side);
 * startTermsCheck sets it from the saved age at every open, and the under-18 sheet's "Delete and continue" sets it.
 */
let under18Hold = true;
export const termsPaused = (): boolean => paused || under18Hold;
export function setTermsPaused(v: boolean): void {
  paused = v;
}
export const under18Held = (): boolean => under18Hold;
export function setUnder18Hold(v: boolean): void {
  under18Hold = v;
}

// ---------------------------------------------------------------- who is asked

export interface ReaskFacts {
  /** The phone's kept tick (`meta` terms_agreed), raw. */
  kept: string | null | undefined;
  inGym: boolean;
  signedIn: boolean;
  /** The newest version the signed-in account ticked on any phone (0110), null when none or unknown. */
  accountVersion: string | null;
}

/** Ask again? Only people whose data leaves the phone (a gym or an account), and never after the current tick. PURE. */
export function reaskNeeded(f: ReaskFacts): boolean {
  if (!f.inGym && !f.signedIn) return false;
  if (agreementKept(f.kept)) return false;
  // R-630 G5 code review point 10 (29 Nov 2026): a tick on another phone counts here only when this phone is in no gym.
  // In a gym, the sheet asks, so the member chooses what THIS phone shares (its switches may be the old defaults).
  if (f.signedIn && f.accountVersion === TERMS_AGREED_VERSION && !f.inGym) return false;
  return true;
}

/** The sheet's sharing box starts from the member's switches as they are now. PURE. */
export function sharingFromPrefs(p: { shareWithTrainers: boolean; shareMachineUse: boolean; gymMessagesOn: boolean }): SharingChoice {
  return { trainers: p.shareWithTrainers, machines: p.shareMachineUse, messages: p.gymMessagesOn };
}

// ---------------------------------------------------------------- the tick on the server

export const TICK_PENDING_KEY = 'terms_tick_pending';
export type TickHow = 'join' | 'reask' | 'google' | 'phone';

export interface PendingTick {
  v: string;
  how: TickHow;
  /** The gym member id whose record has it (null = not sent yet). */
  gymSent: string | null;
  accountSent: boolean;
}

export function pendingTickRecord(p: PendingTick): string {
  return JSON.stringify(p);
}

/** A pending tick from `meta`; null when none or unreadable. PURE. */
export function parsePendingTick(raw: string | null | undefined): PendingTick | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<PendingTick> | null;
    if (!o || typeof o.v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.v)) return null;
    const how = o.how === 'join' || o.how === 'reask' || o.how === 'google' || o.how === 'phone' ? o.how : null;
    if (!how) return null;
    return { v: o.v, how, gymSent: typeof o.gymSent === 'string' ? o.gymSent : null, accountSent: o.accountSent === true };
  } catch {
    // quiet: a damaged record is replaced by the next tick
    return null;
  }
}

/** Which parts still need sending, for the gym the phone is in now and the sign-in it has now. PURE. */
export function tickPartsToSend(p: PendingTick, now: { memberId: string | null; signedIn: boolean }): { gym: boolean; account: boolean } {
  return { gym: now.memberId != null && p.gymSent !== now.memberId, account: now.signedIn && !p.accountSent };
}

// ---------------------------------------------------------------- the words

export const REASK_WORDS = {
  title: 'Our terms and privacy notice changed',
  when: 'They changed on 4 Dec 2026. Here is what is new:',
  changed: [
    // R-893 (owner, 4 Dec 2026): the fee reminder; worded with member-words (Gemini style pass).
    'Your gym now sends the app the day you will pay the rest of a fee, never the amount, so the app can remind you.',
    'You now choose what the app shares with your gym.',
    'If you sign in with your phone number, the notice says which details we keep.',
    'The notice now lists every company that handles your data, and how long each thing is kept.',
  ],
  // Words checked by a fresh reader (29 Nov 2026): "the box" was unclear with two boxes on the sheet, and "Not now"
  // did not say what happens next.
  // G5 code review: the leaderboard numbers come with being in the gym and keep going, so the line names only the
  // three things that wait.
  // member-words fresh reader (29 Nov 2026): also say what waits, so the tick does not feel like a blank cheque.
  until: `Until you tick "I'm 18 or older, and I agree" below, your gym gets only your leaderboard numbers, not your workout summary or machine use. Check-ins and payments still work.`,
  agree: 'Agree and continue',
  later: 'Not now',
  laterNote: 'If you choose "Not now", you can keep using the app. We will ask again the next time you open it.',
  needTick: `Please tick "I'm 18 or older, and I agree" first.`,
} as const;
