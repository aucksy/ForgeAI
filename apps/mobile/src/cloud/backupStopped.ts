/**
 * R-942 (owner, 9 Dec 2026: "Yes, build it", on the Claude Design board
 * https://claude.ai/artifact/2m9Rd7TTM1BBzsrk97MEBq): the Home card that says the backup has stopped.
 * It shows when the account sign-in on this phone was lost (NEEDS_SIGN_IN_KEY = '1', the 5 Dec bug),
 * until the member signs in again. "Not now" hides it for 3 days, then it comes back: the backup is too
 * important to hide for good. "Sign in again" opens Settings -> Backup and restore, the one sign-in.
 */
import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import { NEEDS_SIGN_IN_KEY } from './accountMeta';

export const BACKUP_STOPPED_HIDE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
export const BACKUP_STOPPED_HIDE_KEY = 'backup_stopped_hidden_until';

/** The board's words, as he approved them. */
export const BACKUP_STOPPED_WORDS = {
  title: 'Your workouts are not being backed up',
  body: 'MettleUp lost your sign-in. Sign in again to keep saving your workouts to your account. They are safe on this phone.',
  signIn: 'Sign in again',
  notNow: 'Not now',
} as const;

/** Shows when the sign-in was lost and "Not now" is not still running. PURE. */
export function backupStoppedDue(f: { needsSignIn: boolean; hiddenUntil: number | null; now: number }): boolean {
  if (!f.needsSignIn) return false;
  return f.hiddenUntil == null || f.now >= f.hiddenUntil;
}

/** A stored "hidden until" back to a number; anything broken = not hidden. PURE. */
export function parseBackupStoppedHidden(raw: string | null | undefined): number | null {
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Reads both facts. Never throws: a failed read is logged and shows no card (Settings still says it). */
export async function readBackupStopped(now = Date.now()): Promise<boolean> {
  try {
    const [flag, hidden] = await Promise.all([getMeta(NEEDS_SIGN_IN_KEY), getMeta(BACKUP_STOPPED_HIDE_KEY)]);
    return backupStoppedDue({ needsSignIn: flag === '1', hiddenUntil: parseBackupStoppedHidden(hidden), now });
  } catch (e) {
    console.warn('[backup] could not read whether the backup has stopped', e);
    return false;
  }
}

/** "Not now": hidden for 3 days. */
export async function hideBackupStopped(now = Date.now()): Promise<void> {
  await enqueueWrite(() => setMeta(BACKUP_STOPPED_HIDE_KEY, String(now + BACKUP_STOPPED_HIDE_DAYS * DAY_MS)));
}
