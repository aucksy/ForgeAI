/**
 * 1b (R-1082, design E9, E11, E12, W9): the Gym tab's "My membership" card while her "Ask the desk to add me" request
 * waits. The card (MembershipCard.tsx) draws membershipView's title and line ("Your request is with the {gym} desk")
 * with "Try again" and "Use a different number"; these are its rules, tested without a screen. PURE.
 */
import { COME_BACK_WORDS } from './comeBack';
import type { DeskRead, MembershipAnswer } from './membership';

/** Her desk request waits: the card shows Try again and Use a different number (E12). PURE. */
export function deskAskWaiting(a: MembershipAnswer | null | undefined): boolean {
  return !!a && !a.ok && a.problem === 'NOT_ON_ROSTER' && !!a.deskAsk;
}

/** What one "Try again" (apiDeskRead) does on the card: read the card again, or a line in place of its line. */
export interface DeskTryStep {
  /** Read the membership again: 'in' shows her plan here (W9), 'declined' the declined card (E11). */
  reload: boolean;
  /** Shown in place of the card's line until the next read. */
  line: string | null;
}

/** E9 on the Gym tab: 'waiting' -> the not-yet line; 'offline' -> the offline line; anything else -> read again. PURE. */
export function deskTryAgainStep(read: DeskRead): DeskTryStep {
  if (read === 'waiting') return { reload: false, line: COME_BACK_WORDS.deskNotYet };
  if (read === 'offline') return { reload: false, line: COME_BACK_WORDS.offline };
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
