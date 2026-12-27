/**
 * R-1054 part B (owner, 14 Dec 2026: "A"; design note docs/designs/R-1054.md part B): a phone restored from Android's
 * backup signs in first.
 *
 * Android's backup (plugins/backup-rules, cloud-backup and device-transfer) brings back the workout database (the
 * profile, the gym, `member_account`) but never the SecureStore file, where the sign-in lives (R-942). So a reinstalled
 * phone starts with a profile and a stored account but no sign-in, and start-up went straight to Home (the terms sheet,
 * then the R-942 card "Your workouts are not being backed up").
 *
 * The "install mark" (`install_mark` in SecureStore) is never in a backup: it is written on every normal start, after a
 * sign-in on the restore screen and after "Use without an account". A start with a stored account, no mark and no
 * sign-in is a restore: SignFirst ("Welcome back") shows before Home. A member whose sign-in was lost on THIS install
 * has the mark, so they keep the R-942 card. The iPhone never asks (no Google sign-in there until ON-F, R-715). PURE.
 */
import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import type { StoredAccount } from '@/cloud/accountMeta';
import type { SignInState } from '@/cloud/signInState';
import { SIGN_IN } from './phoneSignIn';

/** The SecureStore key of the install mark (letters and "_" only: SecureStore's rule). Never in a backup. */
export const RESTORE_MARK_KEY = 'install_mark';
/** The whole check never holds the start for longer than this; past it the app opens as today. */
export const RESTORE_CHECK_LIMIT_MS = 5000;

export type RestoreView = 'signFirst' | 'open';
/** 'checking' while the gate is being asked at start. */
export type RestoreGateState = 'checking' | RestoreView;

export interface RestoreFacts {
  /** Android (the iPhone has no SignFirst until Sign in with Apple, ON-F). */
  android: boolean;
  /** The build can sign in (a real Google client id, or the QA stand-in). */
  canSignIn: boolean;
  /** The install mark: 'unreadable' when SecureStore failed (fail safe: today's behaviour). */
  mark: 'here' | 'missing' | 'unreadable';
  /** A `member_account` is stored in the (maybe restored) database. */
  storedAccount: boolean;
  /** The profile is under 18: the sign-in refuses them, so SignFirst would trap them (G2 A7). */
  under18: boolean;
  /** The sign-in library's answer: live, none, or unknown (a stored sign-in that could not renew offline). */
  signIn: SignInState;
}

/** First match wins (note B4.2). PURE. */
export function restoreGate(f: RestoreFacts): RestoreView {
  if (!f.android || !f.canSignIn) return 'open';
  if (f.mark !== 'missing') return 'open';
  if (!f.storedAccount) return 'open';
  if (f.under18) return 'open';
  if (f.signIn !== 'none') return 'open';
  return 'signFirst';
}

/** What the start-up check may touch. Each read is the phone only (no network for a restored phone). */
export interface RestoreDeps {
  android: boolean;
  canSignIn: boolean;
  readMark: () => Promise<boolean>;
  writeMark: () => Promise<void>;
  storedAccount: () => Promise<StoredAccount | null>;
  under18: () => Promise<boolean>;
  signInState: () => Promise<SignInState>;
  /** Default RESTORE_CHECK_LIMIT_MS. */
  limitMs?: number;
}

export interface RestoreAnswer {
  view: RestoreView;
  /** The stored account when the view is 'signFirst' (its phoneEnd picks the Google line). */
  account: StoredAccount | null;
}

/**
 * The start-up check. Reads in the cheapest order: the mark first, so a normal start never reads the sign-in. On
 * "open" the mark is written (a normal phone gets it on its first start of this version), except when the mark
 * could not be read or the check ran out of time (the next start asks again). Never throws; past the limit: open.
 */
export async function decideRestoreGate(d: RestoreDeps): Promise<RestoreAnswer> {
  const open: RestoreAnswer = { view: 'open', account: null };
  if (!d.android || !d.canSignIn) return open;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const limit = new Promise<RestoreAnswer>((resolve) => {
    timer = setTimeout(() => {
      console.warn('[restore] the start-up check took too long; the app opens as usual');
      resolve(open);
    }, d.limitMs ?? RESTORE_CHECK_LIMIT_MS);
  });
  let timedOut = false;
  const check = (async (): Promise<RestoreAnswer> => {
    let mark: RestoreFacts['mark'];
    try {
      mark = (await d.readMark()) ? 'here' : 'missing';
    } catch (e) {
      console.warn('[restore] could not read the install mark; the app opens as usual', e);
      return open;
    }
    const markOpen = async (): Promise<RestoreAnswer> => {
      if (mark === 'missing' && !timedOut) await d.writeMark().catch((e: unknown) => console.warn('[restore] could not write the install mark', e));
      return open;
    };
    if (mark === 'here') return open;
    const account = await d.storedAccount();
    if (!account) return markOpen();
    if (await d.under18()) return markOpen();
    const signIn = await d.signInState();
    const view = restoreGate({ android: true, canSignIn: true, mark, storedAccount: true, under18: false, signIn });
    if (view === 'open') return markOpen();
    return { view, account };
  })().catch((e: unknown) => {
    console.warn('[restore] the start-up check failed; the app opens as usual', e);
    return open;
  });
  const answer = await Promise.race([check, limit.then((a) => ((timedOut = true), a))]);
  if (timer) clearTimeout(timer);
  return answer;
}

/**
 * The root layout's status while the gate is asked or shows SignFirst: 'restore' holds back everything that opens a
 * screen or sheet on 'ready' (one screen at a time, ledger G10). PURE.
 */
export function gatedStatus<S extends string>(status: S, gate: RestoreGateState): S | 'restore' {
  return status === 'ready' && gate !== 'open' ? 'restore' : status;
}

/**
 * Is the gate asked now? Once per run: the first time start-up reaches 'ready' (also after the error screen's
 * "Try again"), never after the welcome showed in this run (finishing setup must not blank the screen). PURE.
 */
export function gateDue(i: { status: string; asked: boolean; welcomeSeen: boolean }): boolean {
  return i.status === 'ready' && !i.asked && !i.welcomeSeen;
}

/** What the server said about the stored account: 'none' = no answer (offline, slow, an error, an old server). */
export type GoneAnswer = 'here' | 'gone' | 'reset' | 'none';

/**
 * R-1291 (F474): "Welcome back" is only for an account that exists. Only a reset by the owner of a test gym, on a phone
 * with nothing newer, may erase; gone = this phone forgets the account and keeps everything. `newerWorkouts` null, or
 * `workoutOpen` null = it could not be read: never an erase. PURE.
 */
export function goneStep(i: { state: GoneAnswer; newerWorkouts: number | null; workoutOpen: boolean | null }): 'erase' | 'forget' | 'stay' {
  if (i.state === 'gone') return 'forget';
  if (i.state !== 'reset') return 'stay';
  return i.newerWorkouts === 0 && i.workoutOpen === false ? 'erase' : 'forget';
}

/** The restore face (note B4.5, G2 B8): existing words only. "Sign in to join <gym>" is wrong for a member already in it. */
export const RESTORE_FACE = {
  title: SIGN_IN.welcomeBackTitle,
  line: ACCOUNT_WORDS.signInAgainBody,
} as const;

/**
 * G2 A1: a phone-number account can never be opened with Google (ownerDecision refuses it, with words about
 * "another person's workouts"). The Google tap shows this line instead (member-words + Gemini, note B11). null for a
 * Google account. PURE.
 */
export function restoreGoogleNote(account: Pick<StoredAccount, 'phoneEnd'> | null): string | null {
  const end = account?.phoneEnd;
  if (!end) return null;
  return `You saved your workouts with your phone number ending in ${end}, not a Google account. Tap "${SIGN_IN.button}" to verify with WhatsApp and get your account back.`;
}
