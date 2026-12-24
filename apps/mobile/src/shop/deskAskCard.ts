/**
 * 1b (R-1082, design E9, E11, E12, W9): the Gym tab's "My membership" card while her "Ask the desk to add me" request
 * waits. The card (MembershipCard.tsx) draws membershipView's title and line ("Your request is with the {gym} desk")
 * with "Try again" and "Use a different number"; these are its rules, tested without a screen. PURE.
 */
import { COME_BACK_WORDS } from './comeBack';
import { FRONT_DESK_WORDS, type AskDeskAnswer } from './frontDesk';
import type { DeskRead, MembershipAnswer } from './membership';

/** Her desk request waits: the card shows Try again and Use a different number (E12). PURE. */
export function deskAskWaiting(a: MembershipAnswer | null | undefined): boolean {
  return !!a && !a.ok && a.problem === 'NOT_ON_ROSTER' && !!a.deskAsk;
}

/**
 * join-one-journey B5 (S15): the plain "Your number is not on the list" card offers "Ask the desk to add me": adults
 * only (the server keeps no number for under 18), and never while a request waits or after one was declined. PURE.
 */
export function deskAskOffered(a: MembershipAnswer | null | undefined, adult: boolean): boolean {
  return adult && !!a && !a.ok && a.problem === 'NOT_ON_ROSTER' && !a.joinWaiting && !a.joinDeclined && !a.deskAsk && !a.deskAskDeclined;
}

/** What the answer to "Ask the desk to add me" does on the Gym tab card. */
export interface DeskAskStep {
  /** The card to show at once (her request waits, or was declined), also kept for no signal; null = this card stays. */
  answer: MembershipAnswer | null;
  /** Read the membership again (the server's own words, or her plan). */
  reload: boolean;
  /** The words on this card; null = none. */
  line: string | null;
  /** Another ask cannot help now: the ask goes, the verify button stays. */
  blocked: boolean;
  /** join-one-journey F475: the gym removed this join: the card lets the gym go (gymActions.gymLetGo). */
  gone?: true;
}

/** The same answers and words as the verify screen (gymFirstApi.askDesk): every one shows what happened. PURE. */
export function deskAskStep(r: AskDeskAnswer, gymName: string, nowMs: number): DeskAskStep {
  const card = (extra: Pick<Extract<MembershipAnswer, { ok: false }>, 'joinWaiting' | 'deskAsk' | 'deskAskDeclined'>): DeskAskStep => ({
    answer: { ok: false, problem: 'NOT_ON_ROSTER', gymName, ...extra },
    reload: true,
    line: null,
    blocked: false,
  });
  if (r.ok) {
    if (r.linked) return { answer: null, reload: true, line: null, blocked: false };
    return r.joinWaiting ? card({ joinWaiting: { planName: '', startsOn: null } }) : card({ deskAsk: r.photo === undefined ? { at: nowMs } : { at: nowMs, photo: r.photo } });
  }
  if (r.problem === 'DECLINED') return card({ deskAskDeclined: true });
  const says = (line: string, blocked: boolean): DeskAskStep => ({ answer: null, reload: false, line, blocked });
  if (r.problem === 'GONE') return { answer: null, reload: false, line: null, blocked: false, gone: true };
  if (r.problem === 'NO_PROOF') return says(FRONT_DESK_WORDS.askNoProof, true);
  if (r.problem === 'GYM_CLOSED') return says(FRONT_DESK_WORDS.askGymClosed(gymName), true);
  if (r.problem === 'TOO_MANY') return says(FRONT_DESK_WORDS.askTooMany, true);
  return says(FRONT_DESK_WORDS.askFailed, false);
}

/** What one "Try again" (apiDeskRead) does on the card: read the card again, or a line in place of its line. */
export interface DeskTryStep {
  /** Read the membership again: 'in' shows her plan here (W9), 'declined' the declined card (E11). */
  reload: boolean;
  /** Shown in place of the card's line until the next read. */
  line: string | null;
  /** join-one-journey F475: the gym removed this join: the card lets the gym go, and the tab shows its join screen. */
  gone?: true;
}

/**
 * E9 on the Gym tab: 'waiting' -> the not-yet line; no answer -> its true reason (F475); 'gone' -> let the gym go;
 * anything else -> read again. PURE.
 */
export function deskTryAgainStep(read: DeskRead): DeskTryStep {
  if (read === 'waiting') return { reload: false, line: COME_BACK_WORDS.deskNotYet };
  if (read === 'offline') return { reload: false, line: COME_BACK_WORDS.cardOffline };
  if (read === 'noAnswer') return { reload: false, line: COME_BACK_WORDS.cardNoAnswer };
  if (read === 'gone') return { reload: false, line: null, gone: true };
  // 'in' (the plan, no Workout tab card: W9), 'declined' (E11), 'notSent' (closed or expired: the server's answer).
  return { reload: true, line: null };
}

/** The small line under the Gym tab's "Become a member" (E11 build, member words 18 Dec 2026): it opens the verify screen. */
export const DESK_DECLINED_WORDS = { verifyFirst: 'First, verify your number with WhatsApp.' } as const;

/** What the Gym tab's closed-request card (E11) adds under its lines. The desk button is membershipView's `desk`. */
export interface DeskDeclinedButtons {
  /** "Become a member" (opens /verify-gym?from=gym) with the verifyFirst line: only when the gym takes members online. */
  become: boolean;
  /** "Join a different gym" (opens the join card under the card): always, so the card is never a dead end. */
  otherGym: boolean;
}

/**
 * E11 on the Gym tab (build 18 Dec 2026): the desk closed her request. `joinOpen` came with that answer (kept on the
 * phone with it); missing = the gym takes no members online. Any other answer: nothing. PURE.
 */
export function deskDeclinedButtons(a: MembershipAnswer | null | undefined): DeskDeclinedButtons {
  if (!a || a.ok || a.problem !== 'NOT_ON_ROSTER' || !a.deskAskDeclined) return { become: false, otherGym: false };
  return { become: a.joinOpen === true, otherGym: true };
}

/** The card's lines: a Try again answer replaces the waiting line; any other card keeps its own lines. PURE. */
export function deskAskLines(a: MembershipAnswer, viewLines: string[], tryLine: string | null): string[] {
  return deskAskWaiting(a) && tryLine ? [tryLine] : viewLines;
}
