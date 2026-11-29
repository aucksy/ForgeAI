/**
 * R-680 (owner, 29 Nov 2026): "when they log in with the phone number, we ask them that we have detected your data, do
 * you want to restore? Or they can skip this and start over fresh." A sign-in on a phone that is still empty, while
 * the MettleUp account holds saved workouts, asks "Restore" or "Don't restore" before anything comes back.
 *
 * The rule (shouldAsk): the account's copy holds at least one workout, and this phone has no profile yet, no workouts
 * of its own, and is not showing the demo data. A phone that is already set up merges as before, with no question:
 * Start fresh there could remove the phone's own profile from the account.
 *
 * Kill-safe (design note R-680, "Kill-safety"): RESTORE_ASK is written before the sheet shows, and the copy does
 * nothing while it is set (copySync.restoreMarks). Killed before an answer: the question comes back at the next start
 * (resumeRestoreAsk), unless workouts were logged since; then today's merge runs. "Don't restore" needs a second tap
 * on the same sheet ("Delete and start fresh"); it then writes FRESH_PENDING, which the copy sends to the server
 * before anything else.
 */
import { create } from 'zustand';

import { getDb, getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import { FRESH_PENDING_KEY, getStoredAccount, MERGE_PENDING_KEY, RESTORE_ASK_KEY } from './accountMeta';
import type { ServerItem } from './copyPlan';
import { initCloudCopySchema } from './copyLocal';
import { packHash } from './pack';

const plural = (n: number): string => (n === 1 ? '1 workout' : `${n} workouts`);

/** The sheet's words (member-words pass, 29 Nov 2026). The 7 days are never left out of the delete. */
export const RESTORE_WORDS = {
  askTitle: 'We found your saved workouts',
  askBody: (n: number): string =>
    `${plural(n)} ${n === 1 ? 'is' : 'are'} saved in your MettleUp account. Restore ${n === 1 ? 'it' : 'them'} to this phone?`,
  restore: 'Restore',
  fresh: "Don't restore",
  confirmTitle: 'Delete your saved data?',
  confirmBody: (n: number): string =>
    `This removes your saved data, including ${plural(n)}, from your account right away, and from any other phone signed in to it. It is deleted permanently after 7 days. To get it back, write to contact@mettleup.fit within those 7 days.`,
  confirm: 'Delete and start fresh',
  back: 'Go back',
} as const;

export type RestoreChoice = 'restore' | 'fresh';
export interface RestoreAnswer {
  choice: RestoreChoice;
  /** The tap time (ms): Start fresh removes only what was saved at or before it. */
  at: number;
}

interface RestoreAskState {
  open: boolean;
  /** 'ask': Restore or Don't restore. 'confirm': the delete, said plainly, before anything happens. */
  step: 'ask' | 'confirm';
  n: number;
  /** "Don't restore": the confirm, on the same sheet. */
  toConfirm: () => void;
  /** "Go back" from the confirm. */
  back: () => void;
  answer: (choice: RestoreChoice) => void;
}

let waiting: { promise: Promise<RestoreAnswer>; resolve: (a: RestoreAnswer) => void } | null = null;

export const useRestoreAsk = create<RestoreAskState>()((set) => ({
  open: false,
  step: 'ask',
  n: 0,
  toConfirm: () => set({ step: 'confirm' }),
  back: () => set({ step: 'ask' }),
  answer: (choice) => {
    const w = waiting;
    waiting = null;
    set({ open: false, step: 'ask' });
    w?.resolve({ choice, at: Date.now() });
  },
}));

/** Show the question and wait for the answer. A second ask while one is open waits for the same answer. */
export function openRestoreAsk(n: number): Promise<RestoreAnswer> {
  if (waiting) return waiting.promise;
  let resolve: (a: RestoreAnswer) => void = () => undefined;
  const promise = new Promise<RestoreAnswer>((r) => {
    resolve = r;
  });
  waiting = { promise, resolve };
  useRestoreAsk.setState({ open: true, step: 'ask', n });
  return promise;
}

/**
 * The saved workouts in the account's copy, counted the way the bring-back counts them: a deleted marker is not a
 * workout, and the same workout saved twice (two phones) counts once. So "12 saved" is never followed by "9 back". PURE.
 */
export function savedWorkoutCount(items: readonly ServerItem[]): number {
  const seen = new Set<string>();
  for (const s of items) if (s.kind === 'w' && s.data != null) seen.add(packHash(s.data));
  return seen.size;
}

/** The phone checks behind the rule, apart so a test can swap one. */
export const restoreRules = {
  isDemo: async (): Promise<boolean> => (await import('@/onboarding/db/dataActions')).isDemoData(),
  ownWorkouts: async (): Promise<number> =>
    (await getDb().getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM workout_sessions'))?.n ?? 0,
  hasProfile: async (): Promise<boolean> => (await import('@/onboarding/db/dataActions')).hasMemberProfile(),
};

/** Ask only when the account holds saved workouts and this phone is still empty (see the file note). */
export async function shouldAsk(n: number): Promise<boolean> {
  if (n <= 0) return false;
  if (await restoreRules.isDemo()) return false;
  if ((await restoreRules.ownWorkouts()) > 0) return false;
  return !(await restoreRules.hasProfile());
}

/**
 * The answer, written in one step. Restore: the question is cleared (MERGE_PENDING stays, so the copy is brought back
 * before anything is sent). Start fresh: FRESH_PENDING = {user, at}; the question and MERGE_PENDING are cleared and the
 * phone's copy records are forgotten (nothing of the old copy is compared with or sent again).
 */
export async function recordRestoreAnswer(userId: string, a: RestoreAnswer): Promise<void> {
  await initCloudCopySchema();
  await enqueueWrite(() =>
    getDb().withExclusiveTransactionAsync(async (tx) => {
      const put = (key: string, value: string) =>
        tx.runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
      await put(RESTORE_ASK_KEY, '');
      if (a.choice === 'restore') return;
      await put(FRESH_PENDING_KEY, JSON.stringify({ user: userId, at: a.at }));
      await put(MERGE_PENDING_KEY, '');
      await tx.runAsync('DELETE FROM cloud_copy_queue');
      await tx.runAsync('DELETE FROM cloud_copy_state');
    }),
  );
  console.log(`[cloud copy] restore question answered: ${a.choice}`);
}

/**
 * At a sign-in, after the copy was read: ask when the rule holds, wait for the answer and write it. 'none' = not asked
 * (today's merge). The caller keeps the background copy paused meanwhile.
 */
export async function askRestoreIfNeeded(userId: string, pulled: readonly ServerItem[]): Promise<'none' | RestoreChoice> {
  const n = savedWorkoutCount(pulled);
  if (!(await shouldAsk(n))) return 'none';
  await setMeta(RESTORE_ASK_KEY, JSON.stringify({ user: userId, n }));
  const a = await openRestoreAsk(n);
  await recordRestoreAnswer(userId, a);
  return a.choice;
}

/**
 * At app start: the app was killed while the question was open. Asked again when the account is still stored and the
 * phone is still empty; otherwise the question is dropped and today's merge runs. Never throws.
 */
export async function resumeRestoreAsk(): Promise<void> {
  try {
    if (!(await getMeta(RESTORE_ASK_KEY))) return;
    const account = await getStoredAccount();
    if (!account) {
      console.warn('[cloud copy] a restore question with nobody signed in was dropped');
      await setMeta(RESTORE_ASK_KEY, '');
      return;
    }
    const { copyNow, restoreMarks } = await import('./copySync');
    const marks = await restoreMarks(account.userId);
    if (!marks.ask) return;
    if (!(await shouldAsk(marks.ask.n))) {
      // Workouts logged (or the app set up) since: no question; the server copy is merged in first, as today.
      await setMeta(MERGE_PENDING_KEY, '1');
      await setMeta(RESTORE_ASK_KEY, '');
      console.log('[cloud copy] the restore question was dropped: this phone is not empty any more');
      return;
    }
    const a = await openRestoreAsk(marks.ask.n);
    await recordRestoreAnswer(account.userId, a);
    if (a.choice === 'restore') {
      const { finishRestoreAfterRelaunch } = await import('@/store/accountStore');
      await finishRestoreAfterRelaunch();
    } else {
      void copyNow('start fresh chosen', { force: true });
    }
  } catch (e) {
    console.warn('[ForgeErr] restore: the question after a restart failed; the copy is brought back as before', e);
  }
}
