/**
 * R-1011 (ledger ON-A; owner-approved member prototype ef9e5b51 v1796836800-d909, screen signFirst; design note
 * docs/designs/R-1011.md): the Android first screen signs in first. "Sign in to join <gym>" when a gym code waits and
 * the gym is found, else "Get stronger every week"; Continue with Google, a quiet "Continue with phone number" (D1),
 * the R-910 privacy line (D6) and a faint "Other ways to start" (D3). Offline: the prototype's "You're offline" card.
 * The iPhone keeps today's first screen (R-715, App Review 4.8) until Sign in with Apple (ON-F). PURE.
 */
import { GYM_FIRST_WORDS } from './gymFirst';
import { SIGN_IN } from './phoneSignIn';
import { START_WORDS } from './welcomeStart';

export const SIGN_FIRST_WORDS = {
  titleGym: (gym: string) => `Sign in to join ${gym}`,
  // D8: the prototype says "everything comes back"; progress photos and meals stay on the phone (privacy notice).
  lineGym: 'Your workouts are saved to your account. On a new phone, sign in and your workouts come back.',
  titlePlain: START_WORDS.title,
  linePlain: 'Log every set. Your workouts are saved to your account, so a new phone gets them back.',
  finding: GYM_FIRST_WORDS.finding,
  google: START_WORDS.googleButton,
  signingIn: 'Signing in…',
  phone: SIGN_IN.button,
  otherWays: SIGN_IN.otherWays,
  accountLine: START_WORDS.accountLine,
  closed: 'Google sign-in was closed. Try again, or continue with your phone number.',
  retry: 'Try again',
  continueAnyway: 'Continue without waiting',
  notBack: 'You are signed in, but your workouts did not come back yet. Try again.',
  offlineTitle: 'You’re offline',
  offlineBody: 'Start a workout now. When your phone is back online, sign in, and this workout is saved to your account.',
  offlineGo: 'Start a workout',
  stillOffline: 'Still offline',
  qaSaid: (answer: string) => `QA: made-up Google answer (${answer})`,
} as const;

export type FirstView = 'today' | 'signFirst' | 'offline' | 'wait';

export interface FirstScreenInput {
  /** This phone is an iPhone (no Google sign-in there: R-715). */
  iphone: boolean;
  /** The build can sign in (useAccount.configured). */
  canSignIn: boolean;
  /** An account is signed in on this phone already. */
  signedIn: boolean;
  /** The member tapped "Other ways to start". */
  othersChosen: boolean;
  /** Workouts kept on the phone after "Remove demo data" (today's start view opens every way for them). */
  keptWorkouts: number;
  /** isOffline() of the latest NetInfo answer. */
  offline: boolean;
  /**
   * R-1054: the account store has read this phone (useAccount.ready). Until then "signed in" is not known, so
   * Android waits a moment ('wait') rather than flash "Sign in to join" at a member who is signed in already.
   */
  accountReady: boolean;
}

/** Which first view shows where today's welcome draws its gym-code join, "Finding your gym" or start view. PURE. */
export function firstScreen(i: FirstScreenInput): FirstView {
  if (i.iphone || !i.canSignIn) return 'today';
  if (i.signedIn || i.othersChosen || i.keptWorkouts > 0) return 'today';
  if (!i.accountReady) return 'wait';
  return i.offline ? 'offline' : 'signFirst';
}

/** NetInfo's answer, as much of it as this rule reads. */
export interface NetShape {
  isConnected: boolean | null;
  isInternetReachable?: boolean | null;
}

/** Offline only when NetInfo says so for sure; "unknown" counts as online (Google then answers). PURE. */
export function isOffline(s: NetShape | null | undefined): boolean {
  if (!s) return false;
  return s.isConnected === false || s.isInternetReachable === false;
}

/** The gym preview as SignFirst knows it. */
export type GymLook = { state: 'loading' } | { state: 'found'; gymName: string } | { state: 'none' } | { state: 'failed' } | null;

export interface SignFirstFace {
  /** The gym face (tile, name, "Gym code"), only for a found gym. */
  gym: { name: string; codeLine: string } | null;
  title: string;
  line: string;
  /** The small "Finding your gym…" line under the headline. */
  finding: boolean;
}

/** The words above the buttons. `finding` = Play's install referrer is still being read. PURE. */
export function signFirstFace(i: { code: string | null; finding: boolean; look: GymLook }): SignFirstFace {
  if (i.code && i.look?.state === 'found') {
    return {
      gym: { name: i.look.gymName, codeLine: GYM_FIRST_WORDS.codeLine(i.code) },
      title: SIGN_FIRST_WORDS.titleGym(i.look.gymName),
      line: SIGN_FIRST_WORDS.lineGym,
      finding: false,
    };
  }
  const loading = i.code != null && (i.look == null || i.look.state === 'loading');
  return { gym: null, title: SIGN_FIRST_WORDS.titlePlain, line: SIGN_FIRST_WORDS.linePlain, finding: i.finding || loading };
}

/** A Google answer, as SignFirst reads it from useAccount.signIn (or the QA stand-in). */
export type SignInAnswer =
  | { kind: 'closed' }
  /** A sign-in was already running (useAccount said "cancelled" because it was busy). */
  | { kind: 'busy' }
  | { kind: 'error'; words: string }
  | { kind: 'signed-in'; setUp: boolean; copyFailed: boolean; note: string | null };

export type SignInStep =
  | { kind: 'stay'; line: string | null }
  | { kind: 'offline' }
  /** Signed in, but the workouts did not come back: the line, "Try again" and "Continue without waiting". */
  | { kind: 'retry'; line: string }
  /** Today's join screen (GymFirstJoin) for the waiting gym code. */
  | { kind: 'join' }
  /** Today's setup steps; `skipName` when Google gave a name. */
  | { kind: 'setup'; skipName: boolean }
  /** The account had a profile: the app opens by itself. */
  | { kind: 'app' };

/** What follows a Google answer on SignFirst (note 3d, 3e). PURE. */
export function afterSignIn(a: SignInAnswer, ctx: { gymCode: boolean; offlineNow: boolean; name: string | null }): SignInStep {
  switch (a.kind) {
    case 'closed':
      return { kind: 'stay', line: SIGN_FIRST_WORDS.closed };
    case 'busy':
      return { kind: 'stay', line: null };
    case 'error':
      return ctx.offlineNow ? { kind: 'offline' } : { kind: 'stay', line: a.words };
    case 'signed-in':
      if (a.copyFailed) return { kind: 'retry', line: a.note ?? SIGN_FIRST_WORDS.notBack };
      if (!a.setUp) return { kind: 'app' };
      if (ctx.gymCode) return { kind: 'join' };
      return { kind: 'setup', skipName: (ctx.name ?? '').trim().length > 0 };
  }
}
