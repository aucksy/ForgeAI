/**
 * R-1132 (saved-data-safe 2.2): three more slow jobs belong to the phone and the sign-in they began with: the import of a
 * workout file, the read of weigh-ins from the phone's health app, and the bring-back right after a sign-in. After an
 * erase they write nothing; when nothing happened, all of it arrives. On a REAL database; made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type QueueOp, type ServerItem } from '@/cloud/copyPlan';
import type { CopyApi } from '@/cloud/copySync';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({
  userId: 'user-1',
  /** Awaited while the health app reads. */
  weighing: null as null | (() => Promise<void>),
  /** Awaited once, right after the records are worked out again (the end of a bring-back). */
  rebuilt: null as null | (() => Promise<void>),
}));

// AsyncStorage, the legacy file system and react-native share one stub module (vitest.config.ts): all shapes here
// (the welcome's reset reads Platform and AppState, as in restoreChoice.test.ts).
vi.mock('@react-native-async-storage/async-storage', () => ({
  Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined, getAllKeys: async () => [], multiRemove: async () => undefined },
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: () => undefined,
    hasPlayServices: async () => true,
    signIn: async () => ({ type: 'success', data: { idToken: 'test-id-token', user: { email: 'member@example.com', name: 'Copy Owner' } } }),
    signOut: async () => undefined,
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
// R-1132: the sign-out itself has its own test (test/cloud/signOutEndsHere.test.ts).
vi.mock('@/cloud/forgetSession', () => ({ forgetSession: async (alsoHere?: () => Promise<void>) => alsoHere?.() }));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      signInWithIdToken: async () => ({ data: { user: { id: h.userId, email: 'member@example.com' } }, error: null }),
    },
  }),
  hasSupabase: () => false,
}));
vi.mock('@/tracker/phone/native', () => ({
  phoneNative: () => ({
    healthStatus: () => 'available',
    healthReadWeights: async () => {
      await h.weighing?.();
      return [{ id: 'hc-1', timeMs: Date.now() - 3600_000, offsetSec: null, kg: 71.5 }];
    },
  }),
}));
vi.mock('@/tracker/services/prRebuild', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/prRebuild');
  return {
    ...real,
    rebuildRecordsSoon: async (...a: Parameters<typeof real.rebuildRecordsSoon>) => {
      const done = await real.rebuildRecordsSoon(...a);
      const f = h.rebuilt;
      h.rebuilt = null;
      await f?.();
      return done;
    },
  };
});

const MEMBER: OnboardingInput = {
  name: 'Copy Owner',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const DAY = 86_400_000;
/** 90 days before this run, so no date here grows old. */
const T = Math.floor(Date.now() / DAY) * DAY - 90 * DAY + 6 * 3600_000;

let db: RealDb;
const count = (table: string): number => db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;
const data = async () => import('@/onboarding/db/dataActions');
const erase = async (): Promise<void> => void (await (await data()).eraseAllData());
async function phone(setUp: boolean): Promise<void> {
  vi.resetModules();
  db = await bootRealApp();
  if (setUp) await (await data()).completeOnboarding(MEMBER);
}
const workout = (id: string, day: number): void => {
  const at = T + day * 86_400_000;
  db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('${id}', '${new Date(at).toISOString().slice(0, 10)}', ${at}, ${at + 3600_000}, 'push', 'manual')`);
  db.raw.run(`INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) SELECT 's-${id}', '${id}', id, 1, 90, 5, 0 FROM exercises WHERE name = 'Barbell Bench Press'`);
};
const soon = (): Promise<void> => new Promise((r) => setTimeout(r, 20));
/** Holds the write queue: what is asked for meanwhile waits behind it, in order. */
async function queueHeld(): Promise<() => void> {
  const { enqueueWrite } = await import('@/db/writeQueue');
  let open = (): void => undefined;
  const held = new Promise<void>((r) => { open = r; });
  void enqueueWrite(() => held);
  return open;
}
/** The job waits at `wait` (`reached`) until `open()`. */
function gate(): { wait: () => Promise<void>; open: () => void; reached: Promise<void> } {
  let open = (): void => undefined;
  let here = (): void => undefined;
  const opened = new Promise<void>((r) => { open = r; });
  const reached = new Promise<void>((r) => { here = r; });
  return { wait: () => { here(); return opened; }, open, reached };
}

beforeEach(() => {
  h.userId = 'user-1';
  h.weighing = null;
  h.rebuilt = null;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('the import of a workout file', () => {
  /** A day in the words of the file ("1 Oct 2026"): `n` days after T. */
  const day = (n: number): string => {
    const d = new Date(T + n * DAY);
    return `${d.getUTCDate()} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  };
  const CSV = [
    'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe',
    `Push,"${day(0)}, 06:00","${day(0)}, 07:00",,Bench Press (Barbell),,,0,normal,80,5,,,`,
    `Push,"${day(1)}, 06:00","${day(1)}, 07:00",,Bench Press (Barbell),,,0,normal,82.5,5,,,`,
  ].join('\n');

  for (const erased of [false, true]) {
    it(erased ? 'erased while it waits for its turn: nothing is imported' : 'no erase: both workouts arrive', async () => {
      await phone(true);
      const { parseHevyBase64, runImport } = await import('@/tracker/services/hevyImport');
      const parsed = parseHevyBase64(btoa(CSV));
      expect(parsed.workouts).toHaveLength(2);
      const open = await queueHeld();
      const erasing = erased ? erase() : Promise.resolve();
      await soon();
      const job = runImport(parsed, { mode: 'merge' }).then(() => 'done', () => 'stopped');
      await soon();
      open();
      await erasing;
      expect([await job, count('workout_sessions'), count('set_entries')]).toEqual(erased ? ['stopped', 0, 0] : ['done', 2, 2]);
    });
  }
});

describe('weigh-ins from the health app', () => {
  for (const erased of [false, true]) {
    it(erased ? 'erased while they are read: none is added, no mark is kept' : 'no erase: the weigh-in arrives', async () => {
      await phone(true);
      const { usePhonePrefs } = await import('@/tracker/phone/phonePrefs');
      const { readHealthWeights } = await import('@/tracker/phone/healthRead');
      usePhonePrefs.getState().setHealthRead({ healthWeightOn: true, healthRevoked: false });
      const g = gate();
      h.weighing = g.wait;
      const job = readHealthWeights({ force: true });
      await g.reached;
      if (erased) await erase();
      g.open();
      expect((await job).kind).toBe(erased ? 'error' : 'added');
      expect(count('body_weight')).toBe(erased ? 0 : 1);
      expect(Object.keys(usePhonePrefs.getState().healthWeightDays ?? {})).toHaveLength(erased ? 0 : 1);
    });
  }
});

describe('the bring-back right after a sign-in', () => {
  const rows = new Map<string, ServerItem>();
  let reading: null | (() => Promise<void>) = null;
  const api: CopyApi = {
    put: async (ops: readonly QueueOp[]) => {
      for (const o of ops) rows.set(`${o.kind}:${o.id}`, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
      return { ok: true, data: { saved: ops.length, older: 0, olderIds: [] } };
    },
    get: async (afterKind: string, afterId: string, limit: number) => {
      const after = `${afterKind}\u0000${afterId}`;
      const items = [...rows.values()].sort((a, b) => (`${a.kind}\u0000${a.id}` < `${b.kind}\u0000${b.id}` ? -1 : 1)).filter((r) => `${r.kind}\u0000${r.id}` > after).slice(0, limit);
      const last = items[items.length - 1];
      await reading?.();
      return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
    },
  };
  /** The account holds a profile and two workouts; this is another phone, still on the welcome screen. */
  async function newPhone(): Promise<typeof import('@/store/accountStore')> {
    reading = null;
    rows.clear();
    await phone(true);
    workout('w-1', 0);
    workout('w-2', 1);
    const { setStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount({ userId: 'user-1', email: null, name: null, since: 1 });
    const first = await import('@/cloud/copySync');
    first.setCopyApi(api);
    await first.copyNow('first', { force: true });
    first.stopWatchingCloudCopy();
    expect([...rows.values()].filter((r) => r.kind === 'w')).toHaveLength(2);
    await phone(false);
    (await import('@/cloud/copySync')).setCopyApi(api);
    return import('@/store/accountStore');
  }
  const quiet = async (): Promise<void> => (await import('@/cloud/copySync')).stopWatchingCloudCopy();
  const here = (): number[] => [count('user_profile'), count('workout_sessions'), count('set_entries')];

  it('nothing happens: the profile and both workouts arrive', async () => {
    const { useAccount } = await newPhone();
    expect((await useAccount.getState().signIn({ fromWelcome: true })).kind).toBe('signed-in');
    expect(here()).toEqual([1, 2, 2]);
    await quiet();
  });

  const signedOut = async (): Promise<void> => (await import('@/cloud/accountMeta')).setStoredAccount(null);
  const other = async (): Promise<void> => (await import('@/cloud/accountMeta')).setStoredAccount({ userId: 'user-2', email: null, name: null, since: 2 });
  for (const [what, end] of [['the phone is erased', erase], ['the member signs out', signedOut], ['another account signs in', other]] as const) {
    it(`${what} while the account is read: nothing is written`, async () => {
      const { useAccount } = await newPhone();
      const g = gate();
      reading = g.wait;
      const job = useAccount.getState().signIn({ fromWelcome: true });
      await g.reached;
      await end();
      reading = null;
      g.open();
      expect((await job).kind).toBe('cancelled');
      expect(here()).toEqual([0, 0, 0]);
      await quiet();
    });
  }

  it('the phone is erased after the workouts came in, before the profile: no profile is made', async () => {
    const { useAccount } = await newPhone();
    h.rebuilt = erase;
    expect((await useAccount.getState().signIn({ fromWelcome: true })).kind).toBe('cancelled');
    expect(here()).toEqual([0, 0, 0]);
    await quiet();
  });

  for (const erased of [false, true]) {
    it(`read in full, it waits for its turn, ${erased ? 'behind an erase: nothing is written' : 'no erase: both workouts arrive'}`, async () => {
      await newPhone();
      await phone(true);
      const { setStoredAccount } = await import('@/cloud/accountMeta');
      await setStoredAccount({ userId: 'user-1', email: null, name: null, since: 2 });
      const { bringBackCopy, copySitting } = await import('@/cloud/copySync');
      await (await import('@/cloud/copyLocal')).initCloudCopySchema();
      const sitting = await copySitting();
      const open = await queueHeld();
      const erasing = erased ? erase() : Promise.resolve();
      await soon();
      const job = bringBackCopy(Date.now, [...rows.values()], { sitting });
      await soon();
      open();
      await erasing;
      expect((await job).ok).toBe(!erased);
      expect([count('workout_sessions'), count('cloud_copy_state') > 0]).toEqual([erased ? 0 : 2, !erased]);
      await quiet();
    });
  }

  for (const erased of [false, true]) {
    it(`the restore after a restart, ${erased ? 'erased after the workouts came in: no profile is made' : 'no erase: all arrives'}`, async () => {
      const { finishRestoreAfterRelaunch } = await newPhone();
      const { setStoredAccount } = await import('@/cloud/accountMeta');
      await setStoredAccount({ userId: 'user-1', email: null, name: null, since: 2 });
      if (erased) h.rebuilt = erase;
      await finishRestoreAfterRelaunch();
      expect(here()).toEqual(erased ? [0, 0, 0] : [1, 2, 2]);
      await quiet();
    });
  }
});
