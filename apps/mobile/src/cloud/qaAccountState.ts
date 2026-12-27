/**
 * R-1291: a made-up answer to "does the stored account still exist?", QA builds only (the 'backupStopped' stand-in that
 * qa-device.yml and ios.yml write into app.json). mettleup://qa-backup?state=reset|gone|here writes it, for the stand-in
 * account only; the server is never asked about that one. It lives in the database, so it is there after a new start and
 * goes with an erase. A store or release build has no stand-in: always null.
 */
import Constants from 'expo-constants';

import { getMeta, setMeta } from '@/db';

import type { AccountState } from './copyApi';

/** The stand-in account's id: only the qa-backup link writes or clears it. */
export const QA_USER = 'qa-lost-sign-in';
const KEY = 'qa_account_state';

export function hasBackupStandIn(): boolean {
  const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
  return Array.isArray(list) && list.includes('backupStopped');
}

/** Keep the answer; a reset counts from now. Any other word takes it away. */
export async function keepQaAccountState(state: string, now: number = Date.now()): Promise<void> {
  await setMeta(KEY, state === 'reset' ? `reset:${now}` : state === 'gone' || state === 'here' ? state : '');
}

export async function qaAccountState(userId: string): Promise<AccountState | null> {
  if (userId !== QA_USER || !hasBackupStandIn()) return null;
  const v = (await getMeta(KEY)) ?? '';
  if (v === 'gone' || v === 'here') return { state: v };
  const at = Number(v.startsWith('reset:') ? v.slice(6) : NaN);
  return Number.isFinite(at) ? { state: 'reset', at } : null;
}
