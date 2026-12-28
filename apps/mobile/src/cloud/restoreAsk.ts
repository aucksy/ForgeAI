/**
 * R-680 (owner, 29 Nov 2026): "when they log in with the phone number, we ask them that we have detected your data, do
 * you want to restore? Or they can skip this and start over fresh." A sign-in on a phone that is still empty, while
 * the MettleUp account holds saved workouts, asks before anything comes back. R-917 (scenario H): "Welcome back, <name>",
 * what comes back (the photo and the gym only when they really do), "Bring back my workouts" or "Not now".
 *
 * The rule (shouldAsk): the account's copy holds at least one workout, and this phone has no profile yet, no workouts
 * of its own, and is not showing the demo data. A phone that is already set up merges as before, with no question:
 * Start fresh there could remove the phone's own profile from the account.
 *
 * Kill-safe (design note R-680, "Kill-safety"): RESTORE_ASK is written before the sheet shows, and the copy does
 * nothing while it is set (copySync.restoreMarks). Killed before an answer: the question comes back at the next start
 * (resumeRestoreAsk), unless workouts were logged since; then today's merge runs. "Not now" needs a second tap
 * on the same sheet ("Delete and start fresh"); it then writes FRESH_PENDING, which the copy sends to the server
 * before anything else.
 */
import { create } from 'zustand';

import { getDb, getMeta, setMeta } from '@/db';
import { exclusiveWrite } from '@/db/exclusiveWrite';
import { enqueueWrite } from '@/db/writeQueue';

import { COPY_COUNTING_KEY, FRESH_PENDING_KEY, getStoredAccount, MERGE_PENDING_KEY, RESTORE_ASK_KEY, SETUP_WEIGHT_KEY } from './accountMeta';
import type { ServerItem } from './copyPlan';
import { initCloudCopySchema } from './copyLocal';
import { packHash, unpackProfile } from './pack';

const plural = (n: number): string => (n === 1 ? '1 workout' : `${n} workouts`);

/** What the question says comes back (R-917 scenario H). Only what really comes back is named. */
export interface RestoreFacts {
  /** The saved workouts in the account's copy. */
  n: number;
  /** The member's first name, or null (then "Welcome back" alone). */
  name: string | null;
  /** The profile photo really comes back on this phone (its backup copy is here, F325). */
  photo: boolean;
  /** The gym this phone is a member of, or null. */
  gym: string | null;
}

/** "a", "a and b", "a, b and c". PURE. */
function listOf(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The first word of a name, or ''. PURE. */
const firstWord = (name: string | null | undefined): string => (name ?? '').trim().split(/\s+/)[0] ?? '';

/**
 * The sheet's words. R-917 (owner approved the prototype's "Welcome back" screen, Sat 5 Dec 2026): the question says
 * whose account was found and what comes back; the profile photo and the gym are named only when they really come
 * back. The confirm (R-680, member-words pass 29 Nov 2026) is unchanged: the 7 days are never left out of the delete.
 */
export const RESTORE_WORDS = {
  askTitle: (name: string | null | undefined): string => {
    const first = firstWord(name);
    return first ? `Welcome back, ${first}` : 'Welcome back';
  },
  askBody: (f: Pick<RestoreFacts, 'n' | 'photo' | 'gym'>): string => {
    const parts = [`Your ${plural(f.n)}`];
    if (f.photo) parts.push('your profile photo');
    const gym = (f.gym ?? '').trim();
    if (gym) parts.push(`your membership at ${gym}`);
    const verb = parts.length === 1 && f.n === 1 ? 'comes' : 'come';
    return `We found your MettleUp account. ${listOf(parts)} ${verb} back to this phone.`;
  },
  restore: 'Bring back my workouts',
  fresh: 'Not now',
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
  /** R-917: the first name, the photo and the gym the question names (n is above). */
  name: string | null;
  photo: boolean;
  gym: string | null;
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
  name: null,
  photo: false,
  gym: null,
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
export function openRestoreAsk(n: number, more: Partial<Omit<RestoreFacts, 'n'>> = {}): Promise<RestoreAnswer> {
  if (waiting) return waiting.promise;
  let resolve: (a: RestoreAnswer) => void = () => undefined;
  const promise = new Promise<RestoreAnswer>((r) => {
    resolve = r;
  });
  waiting = { promise, resolve };
  useRestoreAsk.setState({ open: true, step: 'ask', n, name: more.name ?? null, photo: more.photo === true, gym: more.gym ?? null });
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
  /**
   * R-917 (F325): the profile photo comes back only when a photo is saved AND its backup copy is on this phone (the
   * start-up check relinks it from there). Anything unreadable = not named.
   */
  photoComesBack: async (): Promise<boolean> => {
    try {
      const { getProfileExtras } = await import('@/tracker/db/profileExtras');
      if (!(await getProfileExtras()).photoUri) return false;
      const FileSystem = await import('expo-file-system/legacy');
      const { PROFILE_BACKUP_FOLDER, PROFILE_BACKUP_NAME } = await import('@/tracker/services/photoBackup');
      const dir = FileSystem.documentDirectory;
      if (!dir) return false;
      const info = await FileSystem.getInfoAsync(`${dir}${PROFILE_BACKUP_FOLDER}${PROFILE_BACKUP_NAME}`);
      return info.exists && !info.isDirectory;
    } catch (e) {
      console.warn('[cloud copy] restore question: could not check the profile photo copy', e);
      return false;
    }
  },
  /** R-917: the gym this phone is a member of (its name), or null. */
  gymName: async (): Promise<string | null> => {
    try {
      const { useGymShop } = await import('@/shop/gymStore');
      return useGymShop.getState().link?.gymName?.trim() || null;
    } catch (e) {
      console.warn('[cloud copy] restore question: could not read the gym', e);
      return null;
    }
  },
};

/** The first name in the account's copy (its profile), or null. PURE. */
export function savedFirstName(items: readonly ServerItem[]): string | null {
  const u = items.find((s) => s.kind === 'u' && s.id === 'me' && s.data != null);
  return firstWord(u?.data ? unpackProfile(u.data)?.name : null) || null;
}

/** What the question names besides the count (R-917). Never throws. */
async function askFacts(name: string | null): Promise<Omit<RestoreFacts, 'n'>> {
  const [photo, gym] = await Promise.all([restoreRules.photoComesBack(), restoreRules.gymName()]);
  return { name, photo, gym };
}

/** Ask only when the account holds saved workouts and this phone is still empty (see the file note). */
export async function shouldAsk(n: number): Promise<boolean> {
  // R-942 (owner, 8 Dec 2026: "Once the phone number is connected or the email is connected, we just bring the data
  // back automatically"): never asked; the saved copy merges in by itself after every sign-in. The old rule (ask on an
  // empty phone: n > 0, no demo data, no own workouts, no profile) is kept in restoreRules for the history only.
  void n;
  return false;
}

/**
 * The answer, written in one step. Restore: the question is cleared (MERGE_PENDING stays, so the copy is brought back
 * before anything is sent). Start fresh: FRESH_PENDING = {user, at}; the question and MERGE_PENDING are cleared and the
 * phone's copy records are forgotten (nothing of the old copy is compared with or sent again).
 */
export async function recordRestoreAnswer(userId: string, a: RestoreAnswer): Promise<void> {
  await initCloudCopySchema();
  await enqueueWrite(() =>
    exclusiveWrite(async (tx) => {
      const put = (key: string, value: string) =>
        tx.runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
      await put(RESTORE_ASK_KEY, '');
      if (a.choice === 'restore') return;
      await put(FRESH_PENDING_KEY, JSON.stringify({ user: userId, at: a.at }));
      await put(MERGE_PENDING_KEY, '');
      await put(SETUP_WEIGHT_KEY, '');
      await tx.runAsync('DELETE FROM cloud_copy_queue');
      await tx.runAsync('DELETE FROM cloud_copy_state');
      await tx.runAsync('DELETE FROM meta WHERE key = ?', [COPY_COUNTING_KEY]);
    }),
  );
  console.log(`[cloud copy] restore question answered: ${a.choice}`);
}

/**
 * At a sign-in, after the copy was read: ask when the rule holds, wait for the answer and write it. 'none' = not asked
 * (today's merge). The caller keeps the background copy paused meanwhile.
 */
export async function askRestoreIfNeeded(
  userId: string,
  pulled: readonly ServerItem[],
  accountName: string | null = null,
): Promise<'none' | RestoreChoice> {
  const n = savedWorkoutCount(pulled);
  if (!(await shouldAsk(n))) return 'none';
  await setMeta(RESTORE_ASK_KEY, JSON.stringify({ user: userId, n }));
  const a = await openRestoreAsk(n, await askFacts(savedFirstName(pulled) ?? accountName));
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
    const a = await openRestoreAsk(marks.ask.n, await askFacts(firstWord(account.name) || null));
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
