/**
 * Which ForgeAI member account this phone is signed in to (tracker #50/#43), kept in the `meta`
 * table. Kept apart from account.ts (Google's native sign-in) so the copy and its tests can ask
 * "is anyone signed in?" without loading it.
 *
 * In `meta` on purpose: "Erase all data" and "Load demo data" wipe `meta`, so the copy stops at the
 * same moment the workouts go, and an empty phone can never send deletes for them. A Drive restore
 * leaves `meta` alone (snapshot.ts), so the account stays signed in across it.
 */
import { getMeta, setMeta } from '@/db';

export const ACCOUNT_KEY = 'member_account';
/** When the copy last reached the server (ms), for Settings. */
export const LAST_COPY_KEY = 'cloud_copy_last_at';
/**
 * R-1132 D2 (R-947): how many things are too long for the account, as JSON {n, w}: n = all, w = the workouts in it.
 * '' = none. Each scan writes it anew; another account's sign-in clears it (copyLocal.clearCopyTables).
 */
export const COPY_TOO_LONG_KEY = 'cloud_copy_too_long';
/** The server said this phone is not signed in any more: '1' until the member signs in again. */
export const NEEDS_SIGN_IN_KEY = 'cloud_copy_needs_sign_in';
/** F490: who hears that the sign-in was lost or works again (the Workout page's card, Settings). */
const signInHeard = new Set<() => void>();
export function onSignInMark(fn: () => void): () => void {
  signInHeard.add(fn);
  return () => {
    signInHeard.delete(fn);
  };
}
/** The one place that writes NEEDS_SIGN_IN_KEY. The listeners read the stored mark themselves. */
export async function markSignIn(lost: boolean): Promise<void> {
  await setMeta(NEEDS_SIGN_IN_KEY, lost ? '1' : '');
  for (const fn of [...signInHeard]) {
    try {
      fn();
    } catch (e) {
      console.warn('[account] a listener of the sign-in mark failed', e);
    }
  }
}
/** The server's room for this member is full: '1' until a write goes through again. */
export const COPY_FULL_KEY = 'cloud_copy_full';
/**
 * The account whose copy this phone's copy records describe. Kept on sign-out, so signing in again
 * as the same person keeps them; another person's sign-in empties them first. Gone with an erase.
 */
export const LAST_USER_KEY = 'cloud_copy_owner';
/**
 * '1' = bring the server copy back before the next scan (set at sign-in, after a restore replaced the
 * data, when the scan's safety rule fired, or when the server held newer edits). Cleared only by a
 * bring-back that worked: until then nothing on the phone is sent as "new".
 */
export const MERGE_PENDING_KEY = 'cloud_copy_merge_pending';
/** R-1132 D3: the pack.ts SET_DETAIL_VERSION this phone last brought its copy back with. */
export const COPY_DETAIL_KEY = 'cloud_copy_detail';
/**
 * R-1330: how this member counts and logs library exercises, for the account copy (copyCounting.ts). It is always deleted
 * together with the copy records (cloud_copy_state), so a phone never takes a missing list for a deleted one.
 */
export const COPY_COUNTING_KEY = 'cloud_copy_counting';

/**
 * R-1132: another account signed in on a phone that holds only someone's set-up answers: the ONE set-up body weight, as
 * JSON {user, of, day, kg}. `user` = the account that signed in, `of` = the account whose set-up it was. The bring-back
 * takes that weight away when `user` has a profile online, and clears this. '' or missing = nothing to take away.
 */
export const SETUP_WEIGHT_KEY = 'cloud_copy_setup_weight';

export interface SetupWeight {
  user: string;
  of: string;
  day: string;
  kg: number;
}

/** SETUP_WEIGHT_KEY's value, or null when there is none or it is unreadable. PURE. */
export function parseSetupWeight(raw: string | null | undefined): SetupWeight | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<SetupWeight> | null;
    if (!v || typeof v.user !== 'string' || typeof v.of !== 'string' || typeof v.day !== 'string' || typeof v.kg !== 'number') return null;
    return { user: v.user, of: v.of, day: v.day, kg: v.kg };
  } catch {
    // quiet: unreadable = nothing is taken away
    return null;
  }
}

/** What is too long for the account: all of it (`n`) and the workouts in it (`w`). */
export interface TooLong {
  n: number;
  w: number;
}

/** COPY_TOO_LONG_KEY's value, or null when there is none or it is unreadable. PURE. */
export function parseTooLong(raw: string | null | undefined): TooLong | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { n?: unknown; w?: unknown } | null;
    if (!v || typeof v.n !== 'number' || typeof v.w !== 'number' || !(v.n > 0)) return null;
    return { n: v.n, w: v.w };
  } catch {
    // quiet: the next scan writes a good one
    return null;
  }
}

export interface StoredAccount {
  userId: string;
  email: string | null;
  name: string | null;
  /** When this phone signed in (ms). */
  since: number;
  /** F237: signed in with the phone number; its last 2 digits for Settings (the account's e-mail is made up). */
  phoneEnd?: string | null;
  /** R-1057: how this account signs in (Apple's start check, the "sign in again" card, S1). Old values: unset. */
  way?: 'google' | 'apple' | 'phone';
}

/**
 * R-1057 S4 (D19): the last account that signed in on this phone, masked (D7), so a refused sign-in can offer
 * "Sign in as <masked>". JSON {way, masked}. A wipe of `meta` clears it.
 */
export const LAST_ACCOUNT_LOOK_KEY = 'last_account_look';

/** {way, masked} from a `meta` value, or null. PURE. */
export function parseAccountLook(raw: string | null | undefined): { way: 'google' | 'apple' | 'phone'; masked: string } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { way?: unknown; masked?: unknown } | null;
    if (!v || (v.way !== 'google' && v.way !== 'apple' && v.way !== 'phone') || typeof v.masked !== 'string' || !v.masked) return null;
    return { way: v.way, masked: v.masked };
  } catch {
    // quiet: an unreadable look means the refusal goes straight to the erase
    return null;
  }
}

/**
 * F370: the app was closed after the sign-in, before the saved workouts came: that account's way, so the welcome opens
 * on "Try again" and not on the setup questions. null = nothing is owed, or a phone-number account (its own page). PURE.
 */
export function owedCopyWay(account: StoredAccount | null, pending: string | null | undefined): 'google' | 'apple' | null {
  if (!account || pending !== '1') return null;
  return account.way === 'google' || account.way === 'apple' ? account.way : null;
}

/** The account in a `meta` value, or null when there is none or it is unreadable. PURE. */
export function parseStoredAccount(raw: string | null | undefined): StoredAccount | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<StoredAccount> | null;
    if (!v || typeof v.userId !== 'string' || !v.userId) return null;
    return {
      userId: v.userId,
      email: typeof v.email === 'string' ? v.email : null,
      name: typeof v.name === 'string' ? v.name : null,
      since: typeof v.since === 'number' ? v.since : 0,
      ...(typeof v.phoneEnd === 'string' && /^[0-9]{2}$/.test(v.phoneEnd) ? { phoneEnd: v.phoneEnd } : {}),
      ...(v.way === 'google' || v.way === 'apple' || v.way === 'phone' ? { way: v.way } : {}),
    };
  } catch {
    // quiet: a damaged value reads as "not signed in"; signing in again writes a good one
    return null;
  }
}

/**
 * At a sign-in: what to do with the copy records already on this phone. `last` = whose they are
 * (null = unknown: never signed in, or erased). The same person: keep them (the newest edits keep
 * winning). Another account while this phone holds someone's own data (R-1132: not only workouts): refuse, so the
 * member is asked first. Otherwise: empty them first. PURE.
 */
export function ownerDecision(last: string | null, next: string, phoneHasOwnData: boolean): 'keep' | 'clear' | 'refuse' {
  if (last === next) return 'keep';
  if (last && phoneHasOwnData) return 'refuse';
  return 'clear';
}

export async function getStoredAccount(): Promise<StoredAccount | null> {
  return parseStoredAccount(await getMeta(ACCOUNT_KEY));
}

export async function setStoredAccount(a: StoredAccount | null): Promise<void> {
  await setMeta(ACCOUNT_KEY, a ? JSON.stringify(a) : '');
}

/**
 * R-680: the restore question is open for this account: {user, n}. Written before the sheet shows; while it is set the
 * copy does nothing (no scan, no send, no bring-back). Cleared by the answer. A wipe of `meta` clears it too.
 */
export const RESTORE_ASK_KEY = 'restore_ask';
/**
 * R-680: the member confirmed Start fresh at `at` (ms): {user, at}. The copy sends member_copy_start_fresh(at) before
 * anything else and clears it only when the server answers; until then nothing is sent.
 */
export const FRESH_PENDING_KEY = 'fresh_pending';

/** RESTORE_ASK / FRESH_PENDING: whose mark it is, the count shown, and the tap time. */
export interface RestoreMark {
  user: string;
  n: number;
  at: number;
}

/** A mark in a `meta` value, or null when there is none or it is unreadable. PURE. */
export function parseRestoreMark(raw: string | null | undefined): RestoreMark | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { user?: unknown; n?: unknown; at?: unknown } | null;
    if (!v || typeof v.user !== 'string' || !v.user) return null;
    const n = Number(v.n);
    const at = Number(v.at);
    return { user: v.user, n: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0, at: Number.isFinite(at) && at > 0 ? at : 0 };
  } catch {
    // quiet: an unreadable mark is dropped by the caller (logged there)
    return null;
  }
}
