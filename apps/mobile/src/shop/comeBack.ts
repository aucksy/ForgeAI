/**
 * R-1055 (design note docs/designs/R-1055.md; build notes B6, B7, B8; decision D8): the member leaves the app from the
 * "not on the list" card (the gym's join page in the browser, or the front desk on WhatsApp / the dialer) and comes
 * back. One read moves her on: "Request sent" when her form arrived, straight in when the desk already added her, a
 * gentle line and "Try again" otherwise. Android Back / iPhone swipe always move her on, never hide the app. A
 * "left for the join page" mark (gym code, kind, time; never a number) survives a killed app for 24 hours. PURE.
 */
import type { NotOnListButtons } from './frontDesk';
import type { MembershipAnswer } from './membership';
import type { VerifyStep } from './verifyMembership';

export const LEFT_KEY = 'forgeai-gym-left';

export interface LeftMark {
  code: string;
  kind: 'join' | 'desk';
  at: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** A WhatsApp proof lives 20 minutes on the server; after 15 the join page may refuse it, so she verifies again. */
export const PROOF_FRESH_MS = 15 * 60 * 1000;

export const COME_BACK_WORDS = {
  sentTitle: (gym: string) => `Request sent to ${gym.trim() || 'your gym'}`,
  // J12: the app cannot prove an online payment, so the neutral pair always.
  sentLines: ['The front desk confirms your membership soon.', 'Not paid yet? You can pay at the gym desk on your first visit.'],
  continue: 'Continue',
  gaveUp: 'If you sent the form, the front desk will confirm it soon. If you did not, tap Become a member to finish.',
  verifyAgain: 'Verify your number again',
  relaunch: (gym: string) => `Verify your number again to finish joining ${gym.trim() || 'your gym'}.`,
  deskLine: 'When the desk adds your number, tap Try again.',
  tryAgain: 'Try again',
  offline: 'You are offline. Tap “Try again” when you are back online.',
  deskNotYet: 'The desk has not added your number yet. Try again after the desk replies.',
} as const;

export function makeLeftMark(code: string, kind: 'join' | 'desk', nowMs: number): LeftMark {
  return { code: code.trim().toUpperCase(), kind, at: nowMs };
}

export function parseLeftMark(raw: string | null, code: string, nowMs: number): LeftMark | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<LeftMark> | null;
    if (!o || typeof o.code !== 'string' || typeof o.at !== 'number' || (o.kind !== 'join' && o.kind !== 'desk')) return null;
    if (o.code !== code.trim().toUpperCase()) return null;
    if (!(nowMs - o.at >= 0 && nowMs - o.at < DAY_MS)) return null;
    return { code: o.code, kind: o.kind, at: o.at };
  } catch {
    // quiet: a damaged mark is the same as none (the card shows as before)
    return null;
  }
}

/** Only background -> active is a come-back; the notification shade (inactive -> active) is not. PURE. */
export function isComeBack(prev: string, next: string): boolean {
  return prev === 'background' && next === 'active';
}

/** After the join page: what the one membership read says. A declined request is never "sent". PURE. */
export function comeBackView(a: MembershipAnswer | 'offline' | null): 'sent' | 'found' | 'same' | 'offline' {
  if (a == null || a === 'offline') return 'offline';
  if (a.ok) return 'found';
  if (a.problem === 'NOT_ON_ROSTER' && a.joinWaiting && !a.joinDeclined) return 'sent';
  return 'same';
}

/** After the front desk: one relink read (no proof needed). Under 18 verifies the number again. PURE. */
export function deskComeBack(i: { linked: boolean | 'offline'; under18: boolean }): 'found' | 'deskWait' | 'offline' | 'verifyAgain' {
  if (i.linked === 'offline') return 'offline';
  if (i.linked) return 'found';
  return i.under18 ? 'verifyAgain' : 'deskWait';
}

/** "Become a member", or "Verify your number again" when the proof is too old, or nothing. PURE. */
export function becomeButton(i: { buttons: NotOnListButtons; proofAtMs: number | null; nowMs: number; sent: boolean }): 'become' | 'verifyAgain' | null {
  if (i.sent || !i.buttons.become) return null;
  if (i.proofAtMs == null || i.nowMs - i.proofAtMs > PROOF_FRESH_MS) return 'verifyAgain';
  return 'become';
}

export type BackWhere = 'joinW' | 'back' | 'joinSwitch' | 'verifyForm' | 'signFirst';
export type BackStep = VerifyStep | 'sent' | 'taken';
export type BackAction = 'later' | 'oldGym' | 'wait' | 'skip' | 'continue' | 'startAgain' | 'system';

/** Android Back and iPhone swipe-back (D8): always the card's own way on. PURE. */
export function backPressAction(i: { where: BackWhere; step: BackStep }): BackAction {
  if (i.where === 'signFirst') return 'system';
  if (i.where === 'joinSwitch') return 'oldGym';
  if (i.where === 'verifyForm') return 'later';
  switch (i.step) {
    case 'waiting':
      return 'startAgain';
    case 'saving':
    case 'checking':
    case 'found':
      return 'wait';
    case 'notOnList':
      return 'skip';
    case 'sent':
      return 'continue';
    default:
      return 'later';
  }
}
