/**
 * R-1055 (design note docs/designs/R-1055.md; build notes B6, B7, B8; decision D8): the member leaves the app from the
 * "not on the list" card (the gym's join page in the browser, or the front desk on WhatsApp / the dialer) and comes
 * back. One read moves her on: "Request sent" when her form arrived, straight in when the desk already added her, a
 * gentle line and "Try again" otherwise. Android Back / iPhone swipe always move her on, never hide the app. A
 * "left for the join page" mark (gym code, kind, time; never a number) survives a killed app for 24 hours. PURE.
 */
import { FRONT_DESK_WORDS, type NotOnListButtons } from './frontDesk';
import type { FailedRead, MembershipAnswer } from './membership';
import type { VerifyStep } from './verifyMembership';

export const LEFT_KEY = 'forgeai-gym-left';

/**
 * R-1055: what the not-on-list card says after she came back (null = nothing yet). 1b (design E8, E11): 'asked' = her
 * "Ask the desk to add me" request was sent; 'declined' = the desk closed it as not a member. join-one-journey F475:
 * 'noAnswer' = the gym's server was slow or failed; 'gone' = the gym removed this join.
 */
export type ComeBackNote = 'sent' | 'gaveUp' | 'deskWait' | 'verifyAgain' | 'asked' | 'declined' | FailedRead;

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
  // join-one-journey F475 (words final, 22 Dec 2026): 'offline' is said only when the call never reached a server.
  noAnswer: 'The gym did not answer. Wait a moment, then tap “Try again”.',
  // The same two for each place whose button says Refresh: the Gym tab card and "Request sent".
  cardOffline: 'You are offline. Tap “Refresh” when you are back online.',
  cardNoAnswer: 'The gym did not answer. Wait a moment, then tap “Refresh”.',
  // The gym removed the join: this phone's key is no longer known there.
  goneTitle: (gym: string) => `This phone is no longer joined to ${gym.trim() || 'your gym'}`,
  goneLine: "This phone's link to the gym has ended. Join again to connect to the gym.",
  joinAgain: 'Join again',
  // 1b (design E9 and "Words", final; it replaces the R-1055 line): the app promises itself, never a push (review P6).
  deskNotYet: 'The desk has not replied yet. You will see it here as soon as they do.',
  tryingAgain: 'Trying again…',
  // R-1103 #5 (owner, 19 Dec 2026): a SENT desk request is waiting, nothing failed. "Try again" there read as a failure
  // ("I went to the try again screen"), so the waiting views say Refresh; "Try again" stays for real failures (offline).
  refresh: 'Refresh',
  refreshing: 'Refreshing…',
  verifying: 'Verifying…',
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

/** After the join page: what the one membership read says (null = no answer to read). A declined request is never "sent". PURE. */
export function comeBackView(a: MembershipAnswer | FailedRead | null): 'sent' | 'found' | 'same' | FailedRead {
  if (a == null) return 'noAnswer';
  if (typeof a === 'string') return a;
  if (a.ok) return 'found';
  if (a.problem === 'NOT_ON_ROSTER' && a.joinWaiting && !a.joinDeclined) return 'sent';
  return 'same';
}

/** After the front desk: one relink read (no proof needed). Under 18 verifies the number again. PURE. */
export function deskComeBack(i: { linked: boolean | FailedRead; under18: boolean }): 'found' | 'deskWait' | 'verifyAgain' | FailedRead {
  if (typeof i.linked === 'string') return i.linked;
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
/** 'gone' = the "no longer joined" card; 'joining' = its "Join again" is at work (join-one-journey F475). */
export type BackStep = VerifyStep | 'sent' | 'taken' | 'gone' | 'joining';
/** 'form' (1b, design E10): back to the number step with the tried number in the box, never into the app. */
export type BackAction = 'later' | 'oldGym' | 'wait' | 'skip' | 'continue' | 'startAgain' | 'system' | 'form';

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
      // 1b (design E10, F426): the not-on-list card and its asked, waiting, not-yet and declined views go back to the
      // number step; "Skip for now" stays the card's own button.
      return 'form';
    case 'sent':
      return 'continue';
    case 'gone':
      return 'skip';
    case 'joining':
      return 'wait';
    default:
      return 'later';
  }
}

/** The step that Back sees: the not-on-list step has two cards with their own way on, 'sent' and 'gone' (F475). PURE. */
export function backStepOf(i: { step: VerifyStep; comeBack: ComeBackNote | null; joiningAgain: boolean }): BackStep {
  if (i.joiningAgain) return 'joining';
  return i.step === 'notOnList' && (i.comeBack === 'sent' || i.comeBack === 'gone') ? i.comeBack : i.step;
}

/**
 * join-one-journey F475: /verify-gym when the phone has no gym any more. 'stay' = she goes on by her own tap ("Join
 * again", "Skip for now"), or there is a gym; 'sayGone' = another reader let the gym go while her card was open, so the
 * card says it; 'gymTab' = nothing to verify. PURE.
 */
export function verifyPageMoves(i: { hasLink: boolean; joiningAgain: boolean; leaving: boolean; step: VerifyStep; hasJoined: boolean }): 'stay' | 'sayGone' | 'gymTab' {
  if (i.hasLink || i.joiningAgain || i.leaving) return 'stay';
  return i.step === 'notOnList' && i.hasJoined ? 'sayGone' : 'gymTab';
}

/** The gym that /verify-gym names: the phone's gym, or the card's own gym when the phone let it go. Null = draw nothing. PURE. */
export function verifyPageGym(i: { linkGym: string | null; joinedGym: string | null; step: VerifyStep }): string | null {
  return i.linkGym ?? (i.step === 'notOnList' ? i.joinedGym : null);
}

/** What the not-on-list card is asked to draw (VerifyMembership's NotOnListCard reads this). */
export interface NotOnListIn {
  gymName: string;
  buttons: NotOnListButtons;
  /** The desk's button kind from the not-on-list answer, any age (frontDesk.deskKind); null when none is known. */
  deskKnown: 'whatsApp' | 'call' | null;
  comeBack: ComeBackNote | null;
  /** join-one-journey F475: her "Ask the desk to add me" request was sent (adults), so a failed read keeps "Request sent". */
  asked?: boolean;
  /** 1b (E9): the read after "Try again" found the request still waiting. */
  notYet: boolean;
  /** 1b (E8): the words under the ask (no proof, gym closed, too many, failed). */
  askError: string | null;
  /** 1b (E8): GYM_CLOSED or TOO_MANY: no second ask; the desk's button when known. */
  askBlocked: boolean;
  proofAtMs: number | null;
  nowMs: number;
}

export interface NotOnListShow {
  /** 'sent' = the join form arrived; 'asked' = her desk request waits; 'declined' = E11; 'gone' = F475; 'card' = the card itself. */
  view: 'sent' | 'asked' | 'declined' | 'gone' | 'card';
  /** The lines under the title ('asked', 'declined', 'gone'); empty on the card. */
  lines: string[];
  /** The card's come-back line (testID verify-membership-come-back); null = none. */
  note: string | null;
  tryAgain: boolean;
  become: 'become' | 'verifyAgain' | null;
  /** "Ask the desk to add me": the main button, a ghost under "Become a member", or none. */
  ask: 'main' | 'ghost' | null;
  desk: { kind: 'whatsApp' | 'call'; main: boolean } | null;
  /** "Ask at the front desk." when there is no desk button and no ask. */
  askAtDesk: boolean;
}

/**
 * 1b (design E8-E11; tasks 2.4): which view, lines and buttons the not-on-list card shows. Adults ask the desk in the
 * app; under 18 keeps today's desk button and come-back ("verify again"). Never "Become a member" or a second ask
 * while a request waits (review P7). PURE.
 */
export function notOnListShow(i: NotOnListIn): NotOnListShow {
  const none = { note: null, tryAgain: false, become: null, ask: null, desk: null, askAtDesk: false } as const;
  if (i.comeBack === 'sent') return { ...none, view: 'sent', lines: [] };
  if (i.comeBack === 'gone') return { ...none, view: 'gone', lines: [COME_BACK_WORDS.goneLine] };
  // F475: a sent request never looks lost: the same view, with the reason of the failed read.
  if (i.asked && (i.comeBack === 'offline' || i.comeBack === 'noAnswer')) {
    return { ...none, view: 'asked', lines: [i.comeBack === 'offline' ? COME_BACK_WORDS.cardOffline : COME_BACK_WORDS.cardNoAnswer], tryAgain: true };
  }
  if (i.comeBack === 'asked' || i.comeBack === 'deskWait') {
    const lines = i.comeBack === 'deskWait' && i.notYet ? [COME_BACK_WORDS.deskNotYet] : FRONT_DESK_WORDS.askedLines(i.gymName);
    return { ...none, view: 'asked', lines, tryAgain: true };
  }
  const b = becomeButton({ buttons: i.buttons, proofAtMs: i.proofAtMs, nowMs: i.nowMs, sent: false });
  if (i.comeBack === 'declined') {
    return {
      ...none,
      view: 'declined',
      lines: [FRONT_DESK_WORDS.askDeclinedLine(i.gymName, b === 'become')],
      become: b,
      desk: i.deskKnown ? { kind: i.deskKnown, main: b == null } : null,
    };
  }
  const failed = i.comeBack === 'offline' ? COME_BACK_WORDS.offline : i.comeBack === 'noAnswer' ? COME_BACK_WORDS.noAnswer : null;
  const note = failed ?? i.askError ?? (i.comeBack === 'gaveUp' ? COME_BACK_WORDS.gaveUp : null);
  const become = i.comeBack === 'verifyAgain' ? 'verifyAgain' : b === 'become' && failed ? null : b;
  const ask = i.buttons.ask && !i.askBlocked && !failed && i.comeBack !== 'verifyAgain' ? (become == null ? 'main' : 'ghost') : null;
  // Under 18: today's desk button (main unless "Become a member" shows). Adults: only after GYM_CLOSED / TOO_MANY.
  const kind = i.buttons.desk ?? (i.askBlocked ? i.deskKnown : null);
  const desk = kind ? { kind, main: i.buttons.desk ? !i.buttons.become : become == null } : null;
  return { view: 'card', lines: [], note, tryAgain: failed != null, become, ask, desk, askAtDesk: !desk && !i.buttons.ask };
}
