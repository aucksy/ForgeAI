/**
 * R-1011 (ledger ON-A; owner-approved member prototype ef9e5b51 v1796836800-d909, screen signFirst; design note
 * docs/designs/R-1011.md): the Android first screen signs in first. "Sign in to join <gym>" when a gym code waits and
 * the gym is found, else "Get stronger every week"; Continue with Google, a quiet "Continue with phone number" (D1),
 * the R-910 privacy line (D6) and a faint "Other ways to start" (D3). Offline: the prototype's "You're offline" card.
 * R-1057 + R-1058 (15 Dec 2026, design note docs/designs/R-1057.md section 11): the same first screen on BOTH phones;
 * iPhone: "Continue with Apple" first, then Google; Android: Google only. Sign-in is required: no phone button, no
 * "Other ways to start" (store builds) and no "Lost access" link here (D4, D20). PURE.
 */
import { GYM_FIRST_WORDS } from './gymFirst';
import { START_WORDS } from './welcomeStart';

export const SIGN_FIRST_WORDS = {
  titleGym: (gym: string) => `Sign in to join ${gym}`,
  // S12 (D30): the body-weight consent promise (privacy notice) names body weight here; signing in is the consent.
  lineGym: 'Your workouts and body weight are backed up to your account.',
  titlePlain: START_WORDS.title,
  linePlain: 'Log every set. Your workouts and body weight are backed up to your account.',
  finding: GYM_FIRST_WORDS.finding,
  google: START_WORDS.googleButton,
  apple: 'Continue with Apple',
  signingIn: 'Signing in…',
  under18Link: 'I am under 18',
  under18Body: 'You must be 18 or older to use MettleUp.',
  under18Close: 'Close',
  downTitle: 'We could not connect to MettleUp',
  downBody: 'We could not connect to MettleUp. You can start a workout now and sign in later. We will save this workout to your account when you sign in.',
  notNow: 'Not now',
  eraseLink: 'Erase the workouts on this phone and start fresh',
  // R-1132: the phone holds another person's data, but no workout.
  eraseLinkNoWorkouts: 'Erase this phone’s data and start fresh',
  // R-1146: the pop-up's own title, short enough for a phone's one title line (the link's words were cut there).
  eraseTitle: 'Erase this phone’s workouts?',
  eraseTitleNoWorkouts: 'Erase this phone’s data?',
  eraseGo: 'Erase and start fresh',
  cancel: 'Cancel',
  retry: 'Try again',
  continueAnyway: 'Continue without waiting',
  /** Also true for a new member: she may have no saved workouts (M3). */
  notBack: 'You are signed in. We could not check for saved workouts yet. Try again.',
  /** R-1299: Apple's button keeps Apple's own words, so on that page the line names it. */
  notBackApple: 'You are signed in. We could not check for saved workouts yet. Tap "Continue with Apple" to try again.',
  /** R-1299, under "Continue without waiting": the copy keeps "bring back first" and asks again by itself. */
  comeByThemselves: 'If you have saved workouts, they come in by themselves when your connection is better.',
  /** M2: "Try again" with no internet: that page has no offline card, so the line says it. */
  retryOffline: 'You are signed in, but there is no internet. Connect and try again.',
  /** F370: signed in, and the saved workouts take more than 15 seconds. True for a new account too. */
  slowCopy: 'Looking for your saved workouts. On a slow connection this can take a minute.',
  offlineTitle: 'You’re offline',
  offlineBody: 'Start a workout now. When your phone is back online, sign in, and this workout is saved to your account.',
  offlineGo: 'Start a workout',
  stillOffline: 'Still offline.',
  qaSaid: (answer: string) => `QA: made-up Google answer (${answer})`,
  failed: (way: 'google' | 'apple') => `Could not sign in with ${way === 'apple' ? 'Apple' : 'Google'}. Check your internet and try again.`,
  eraseFailed: 'We could not erase the workouts on this phone. Try again.',
  eraseFailedNoWorkouts: 'We could not erase the data on this phone. Try again.',
} as const;

/**
 * D-S1 / S7 (D20): the faint "Other ways to start" shows only in QA builds (the cloud-phone flows start from it) and on
 * the R-1054 restore screen. A store build (no QA stand-in) never shows it. PURE.
 */
export function otherWaysShown(i: { qaBuild: boolean; restore: boolean }): boolean {
  return i.restore || i.qaBuild;
}

/** S3: a sign-in that has not answered after this long shows the down card. */
export const DOWN_LIMIT_MS = 15000;
/** R-1081 (D1b): QA late-name mode hands the name over this long after the account counts as signed in. */
export const QA_LATE_NAME_MS = 1500;

/** The sign-in buttons, top to bottom (prototype c8; D17: Apple on iPhone only). PURE. */
export function signInWays(iphone: boolean): ('apple' | 'google')[] {
  return iphone ? ['apple', 'google'] : ['google'];
}

/** The line after the member closed a sign-in sheet: the other way on iPhone; Android has only Google. PURE. */
export function closedLine(way: 'google' | 'apple', iphone: boolean): string {
  if (way === 'apple') return 'Apple sign-in did not finish. Try again, or tap “Continue with Google”.';
  return iphone ? 'Google sign-in did not finish. Try again, or tap “Continue with Apple”.' : 'Google sign-in did not finish. Try again.';
}

/** S4: "Sign in as <masked account>" for a refused sign-in on a shared phone. PURE. */
export const signInAsLine = (other: string): string => `Sign in as ${other}`;

/** S4 / D19: the erase sheet, with the workouts never backed up counted (the sentence drops at 0). R-1132: its own words without workouts. PURE. */
export function eraseSheetBody(neverBackedUp: number, noWorkouts = false): string {
  if (noWorkouts) return 'Anything that is not backed up will be lost. Backed-up data stays in the other account.';
  const lost =
    neverBackedUp <= 0
      ? ''
      : neverBackedUp === 1
        ? '1 workout is not backed up, so you will lose it. '
        : `${neverBackedUp} workouts are not backed up, so you will lose them. `;
  return `${lost}Backed-up workouts stay in the other account.`;
}

/**
 * 'steps' (D20, step 8): a signed-in phone that is not set up goes straight to the setup steps (or the gym's join
 * screen, which the welcome draws before them). It never shows the old start view.
 */
export type FirstView = 'today' | 'steps' | 'signFirst' | 'offline' | 'wait';

export interface FirstScreenInput {
  /** This phone is an iPhone. R-1057: the first view no longer depends on it (kept for the callers' shape). */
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
  /**
   * D20: a test build (the QA stand-in 'googleSignIn' is in extra.qaStandIns). Only a test build keeps the old start
   * view, behind "Other ways to start" (D-S1). A store build never reaches it.
   */
  qaBuild: boolean;
}

/**
 * Which first view shows where today's welcome draws its gym-code join, "Finding your gym" or start view. PURE.
 * D20 / R-1058 (sign-in required): in a store build the old start view ('today') shows only in a build that cannot
 * sign in at all. Signed in -> 'steps'; workouts kept on the phone -> sign in first (they move to the account).
 * A test build keeps 'today' for "Other ways to start" and kept workouts (the cloud-phone flows start there).
 */
export function firstScreen(i: FirstScreenInput): FirstView {
  if (!i.canSignIn) return 'today';
  if (i.qaBuild && i.othersChosen) return 'today';
  if (i.signedIn) return 'steps';
  if (i.qaBuild && i.keptWorkouts > 0) return 'today';
  if (!i.accountReady) return 'wait';
  return i.offline ? 'offline' : 'signFirst';
}

/**
 * F370: does the account on this phone count as "signed in" for the first screen? The store names the account before the
 * server's copy has answered, so the setup steps started too early: "Welcome back" and "Try again" never showed. While
 * the sign-in screen still works (`running`), it stays. With a gym code nothing waits: the join page takes a late name.
 * PURE.
 */
export function accountCounts(i: { account: boolean; passed: boolean; running: boolean; gymCode: boolean }): boolean {
  return i.passed || (i.account && (i.gymCode || !i.running));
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
  | { kind: 'closed'; way?: 'google' | 'apple' }
  /** A sign-in was already running (useAccount said "cancelled" because it was busy). */
  | { kind: 'busy' }
  /** `refused`: this phone's workouts belong to another account; `other` is that account, masked (S4); `noWorkouts`: it holds no workout. */
  /** `signedIn`: the account is known, only its saved workouts did not come (never "sign in later"). */
  | { kind: 'error'; words: string; signedIn?: boolean; refused?: boolean; noWorkouts?: boolean; other?: string | null; otherWay?: 'google' | 'apple' | 'phone' | null }
  | { kind: 'signed-in'; setUp: boolean; copyFailed: boolean; note: string | null; welcomeBack?: WelcomeBack | null };

/** D21/D33: the restored member's welcome-back facts for builder J's join screen (back mode). */
export interface WelcomeBack {
  firstName: string;
  workouts: number;
  photoUrl: string | null;
  gymCode: string | null;
  /** The restored profile's gym name (D33; final-merge item 1): J's back mode matches her own gym by it. */
  gymName?: string | null;
}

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
  | { kind: 'app' }
  /** D33/D34: restored data with a gym name: the join screen in welcome-back mode (builder J). */
  | { kind: 'welcomeBack'; back: WelcomeBack }
  /** D15/D21: iPhone, no gym code (Apple loses it): builder G's find-my-gym verify screen. */
  | { kind: 'findGym'; iphoneCodeLost: true }
  /** S3: online, but the sign-in failed: the down card with "Start a workout" and "Try again". */
  | { kind: 'down'; line: string }
  /** S4: refused on a shared phone: "Sign in as <other>", then the erase. */
  | { kind: 'refused'; other: string | null; otherWay: 'google' | 'apple' | 'phone' | null; line: string; noWorkouts?: true };

/** What follows a Google answer on SignFirst (note 3d, 3e). PURE. */
export function afterSignIn(a: SignInAnswer, ctx: { gymCode: boolean; offlineNow: boolean; name: string | null; iphone?: boolean }): SignInStep {
  const iphone = ctx.iphone === true;
  switch (a.kind) {
    case 'closed':
      return { kind: 'stay', line: closedLine(a.way ?? 'google', iphone) };
    case 'busy':
      return { kind: 'stay', line: null };
    case 'error':
      if (a.signedIn && !a.refused) return { kind: 'retry', line: ctx.offlineNow ? SIGN_FIRST_WORDS.retryOffline : SIGN_FIRST_WORDS.notBack };
      if (ctx.offlineNow) return { kind: 'offline' };
      if (a.refused) return { kind: 'refused', other: a.other ?? null, otherWay: a.otherWay ?? null, line: a.words, ...(a.noWorkouts ? { noWorkouts: true as const } : {}) };
      return { kind: 'down', line: a.words };
    case 'signed-in':
      if (a.copyFailed) return { kind: 'retry', line: ctx.offlineNow ? SIGN_FIRST_WORDS.retryOffline : SIGN_FIRST_WORDS.notBack };
      if (a.welcomeBack) return { kind: 'welcomeBack', back: a.welcomeBack };
      if (!a.setUp) return { kind: 'app' };
      if (ctx.gymCode) return { kind: 'join' };
      if (iphone) return { kind: 'findGym', iphoneCodeLost: true };
      return { kind: 'setup', skipName: (ctx.name ?? '').trim().length > 0 };
  }
}
