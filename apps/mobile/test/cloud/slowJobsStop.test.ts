/**
 * R-1132 (saved-data-safe 2.2): a slow job belongs to the phone and the sign-in it began with. When the phone is erased,
 * or the sign-in changes, it writes nothing and sends nothing more, and the phone copies as always from then on.
 * On a REAL database, with cloudCopy.test.ts's stand-in server. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import { type QueueOp, type SendFailure, type ServerItem } from '@/cloud/copyPlan';
import type { ItemKind } from '@/cloud/pack';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
// A build WITH the member account (so the account's own rules run), but no real server: the Supabase
// client and Google are stand-ins that sign in as `h.userId`.
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
const h = vi.hoisted(() => ({ userId: 'user-1' }));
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
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      signInWithIdToken: async () => ({ data: { user: { id: h.userId, email: 'member@example.com' } }, error: null }),
      signOut: async () => ({ error: null }),
    },
  }),
  hasSupabase: () => false,
}));

const MEMBER: OnboardingInput = {
  name: 'Copy Owner',
  phoneE164: '+919876500000',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

/** A stand-in for 0032: newest edit wins, deletes kept as empty rows, pages in (kind, id) order. */
class FakeServer {
  rows = new Map<string, ServerItem>();
  fail: SendFailure | null = null;
  getFail: SendFailure | null = null;
  refuseId: string | null = null;
  puts = 0;
  api: CopyApi = {
    put: async (ops: readonly QueueOp[]) => {
      this.puts++;
      if (this.fail) return { ok: false, failure: this.fail };
      if (this.refuseId && ops.some((o) => o.id === this.refuseId)) return { ok: false, failure: 'refused' };
      let saved = 0;
      const olderIds: { kind: ItemKind; id: string }[] = [];
      for (const o of ops) {
        const k = `${o.kind}:${o.id}`;
        const was = this.rows.get(k);
        if (!was || was.editedAt <= o.editedAt) {
          this.rows.set(k, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
          saved++;
        } else olderIds.push({ kind: o.kind, id: o.id });
      }
      return { ok: true, data: { saved, older: olderIds.length, olderIds } };
    },
    get: async (afterKind: string, afterId: string, limit: number) => {
      if (this.getFail) return { ok: false, failure: this.getFail };
      const all = [...this.rows.values()].sort((a, b) => (a.kind + '\u0000' + a.id < b.kind + '\u0000' + b.id ? -1 : 1));
      const after = afterKind + '\u0000' + afterId;
      const items = all.filter((r) => r.kind + '\u0000' + r.id > after).slice(0, limit);
      const last = items[items.length - 1];
      return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
    },
  };
  live(kind: string): ServerItem[] {
    return [...this.rows.values()].filter((r) => r.kind === kind && r.data != null);
  }
}

const ACCOUNT = { userId: '11111111-2222-3333-4444-555555555555', email: 'member@example.com', name: 'Copy Owner', since: 1 };

let db: RealDb;

async function phone(opts: { db?: RealDb; member?: OnboardingInput | null } = {}): Promise<RealDb> {
  db = await bootRealApp(opts.db ? { db: opts.db } : {});
  if (!opts.db && opts.member !== null) await (await import('@/onboarding/db/dataActions')).completeOnboarding(opts.member ?? MEMBER);
  return db;
}

async function signIn(server: FakeServer): Promise<typeof import('@/cloud/copySync')> {
  const { setStoredAccount } = await import('@/cloud/accountMeta');
  await setStoredAccount(ACCOUNT);
  const sync = await import('@/cloud/copySync');
  sync.setCopyApi(server.api);
  return sync;
}

const exerciseId = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;

async function workout(startedAt: number, sets: [string, number, number][], id?: string): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const day = new Date(startedAt).toISOString().slice(0, 10);
  const s = await createSession({ dateISO: day, dayType: 'push', source: 'manual', startedAt, endedAt: startedAt + 3600_000 });
  await addSetsWithMeta(s.id, sets.map(([name, kg, reps]) => ({ exerciseId: exerciseId(name), weightKg: kg, reps, isWarmup: false })));
  if (id) {
    db.raw.run('PRAGMA foreign_keys = OFF');
    db.raw.run('UPDATE workout_sessions SET id = ? WHERE id = ?', [id, s.id]);
    db.raw.run('UPDATE set_entries SET session_id = ? WHERE session_id = ?', [id, s.id]);
    db.raw.run('PRAGMA foreign_keys = ON');
    return id;
  }
  return s.id;
}

const workouts = (): { id: string; started_at: number; notes: string | null; sets: number }[] =>
  db.all('SELECT w.id, w.started_at, w.notes, (SELECT COUNT(*) FROM set_entries s WHERE s.session_id = w.id) AS sets FROM workout_sessions w ORDER BY w.started_at');
const T = Date.UTC(2026, 9, 1, 6);
const DAY = 86_400_000;

beforeEach(() => {
  vi.resetModules();
});

const BENCH = 'Barbell Bench Press';
const count = (table: string): number => db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;
const pending = (on: boolean): void =>
  db.raw.run("INSERT INTO meta(key, value) VALUES('cloud_copy_merge_pending', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [on ? '1' : '']);
const erase = async (): Promise<unknown> => (await import('@/onboarding/db/dataActions')).eraseAllData();
const setUp = async (): Promise<void> => (await import('@/onboarding/db/dataActions')).completeOnboarding({ ...MEMBER, bodyWeightKg: null });

/** A signed-in phone with 3 copied workouts. */
async function copied(): Promise<{ server: FakeServer; sync: typeof import('@/cloud/copySync') }> {
  await phone();
  for (let i = 0; i < 3; i++) await workout(T + i * DAY, [[BENCH, 80 + i, 5]]);
  const server = new FakeServer();
  const sync = await signIn(server);
  await sync.copyNow('first', { force: true });
  expect(server.live('w')).toHaveLength(3);
  return { server, sync };
}

/** The next read of the copy waits until `open()`. `asked` = the read has begun. */
function slowRead(server: FakeServer): { open: () => void; asked: Promise<void> } {
  let open = (): void => undefined;
  let begun = (): void => undefined;
  const gate = new Promise<void>((r) => { open = r; });
  const asked = new Promise<void>((r) => { begun = r; });
  const get = server.api.get;
  server.api = {
    ...server.api,
    get: async (kind: string, id: string, limit: number) => {
      begun();
      const answer = await get(kind, id, limit);
      await gate;
      return answer;
    },
  };
  return { open, asked };
}

describe('a copy that is still reading stops when the phone is erased', () => {
  it('erased during the read: the phone stays empty and no sign-in warning is left', async () => {
    const { server, sync } = await copied();
    pending(true);
    const slow = slowRead(server);
    sync.setCopyApi(server.api);
    const running = sync.copyNow('reading', { force: true });
    await slow.asked;
    await erase();
    slow.open();
    await running;
    expect([count('workout_sessions'), count('set_entries'), count('body_weight'), count('cloud_copy_state')]).toEqual([0, 0, 0, 0]);
    expect((await sync.copyStatus()).needsSignIn).toBe(false);
  });

  for (const same of [true, false]) {
    it(`erased, then ${same ? 'the same member' : 'another member'} signs in while it still reads: only the new copy counts`, async () => {
      const { server, sync } = await copied();
      pending(true);
      const slow = slowRead(server);
      sync.setCopyApi(server.api);
      const running = sync.copyNow('reading', { force: true });
      await slow.asked;
      await erase();
      await setUp();
      const { adoptSignIn } = await import('@/cloud/account');
      // The same `since` on purpose: the erase alone must end the old read.
      await adoptSignIn(same ? ACCOUNT : { ...ACCOUNT, userId: 'user-2' }, 'other');
      const next = same ? server : new FakeServer();
      const putsBefore = next.puts;
      slow.open();
      await running;
      expect(count('workout_sessions')).toBe(0);
      expect(next.puts).toBe(putsBefore);
      // From here the phone copies as always.
      sync.setCopyApi(next.api);
      await workout(T + 9 * DAY, [[BENCH, 60, 5]]);
      await sync.copyNow('own copy', { force: true });
      await sync.copyNow('own copy again', { force: true });
      expect(count('workout_sessions')).toBe(same ? 4 : 1);
      expect(next.live('w')).toHaveLength(same ? 4 : 1);
      sync.stopWatchingCloudCopy();
    });
  }

  it('signed out during the read: nothing is written; signed in again it all comes', async () => {
    const { server, sync } = await copied();
    const w = server.live('w')[0];
    server.rows.set('w:later', { ...w, id: 'later', data: w.data!.replace('80', '77'), editedAt: w.editedAt + 1 });
    pending(true);
    const slow = slowRead(server);
    sync.setCopyApi(server.api);
    const running = sync.copyNow('reading', { force: true });
    await slow.asked;
    const { setStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount(null);
    slow.open();
    await running;
    expect(count('workout_sessions')).toBe(3);
    await setStoredAccount({ ...ACCOUNT, since: 2 });
    await sync.copyNow('signed in again', { force: true });
    expect(count('workout_sessions')).toBe(4);
  });

  it('erased while it sends: what was read before the erase is not sent after it', async () => {
    const { server, sync } = await copied();
    for (let i = 4; i < 8; i++) await workout(T + i * DAY, [[BENCH, 50 + i, 5]]);
    const put = server.api.put;
    let calls = 0;
    server.api = {
      ...server.api,
      put: async (ops: readonly QueueOp[]) => {
        calls++;
        if (ops.length > 1) return { ok: false, failure: 'refused' }; // then one by one
        const r = await put(ops);
        await erase();
        const { setStoredAccount } = await import('@/cloud/accountMeta');
        await setStoredAccount({ ...ACCOUNT, userId: 'user-2', since: 2 });
        return r;
      },
    };
    sync.setCopyApi(server.api);
    await sync.scanCopy();
    await sync.drainCopy();
    expect(calls).toBe(2);
    expect((await sync.copyStatus()).lastAt).toBeNull();
  });

  it('a backup restored while a scan waits for its turn: the scan sends nothing as new', async () => {
    const { sync } = await copied();
    const { enqueueWrite } = await import('@/db/writeQueue');
    const { forgetCopiedState } = await import('@/cloud/copyLocal');
    const { getDb } = await import('@/db');
    const restore = enqueueWrite(() => forgetCopiedState(getDb()));
    const scan = sync.scanCopy();
    await restore;
    expect(await scan).toBeNull();
    expect(count('cloud_copy_queue')).toBe(0);
  });

  it('another member cannot sign in while this phone holds the first one\u2019s workouts: nothing waiting goes to them', async () => {
    const { sync } = await copied();
    await workout(T + 5 * DAY, [[BENCH, 66, 5]]);
    await sync.scanCopy();
    const { adoptSignIn, signOutAccount } = await import('@/cloud/account');
    await adoptSignIn(ACCOUNT, 'refused');
    await signOutAccount();
    const second = new FakeServer();
    sync.setCopyApi(second.api);
    let words = '';
    await adoptSignIn({ ...ACCOUNT, userId: 'user-2', since: 2 }, 'refused').catch((e: Error) => { words = e.message; });
    await sync.copyNow('after', { force: true });
    expect([words, second.puts]).toEqual(['refused', 0]);
  });
});

describe('other slow jobs stop when the phone is erased', () => {
  it('the copy kept for an import\u2019s undo is not put back', async () => {
    await phone();
    await workout(T, [[BENCH, 80, 5]]);
    const { takeSafetyCopy, restoreSafetyCopy } = await import('@/onboarding/db/importSafety');
    const copy = await takeSafetyCopy();
    await erase();
    const stopped = await restoreSafetyCopy(copy).then(() => false, () => true);
    expect([stopped, count('workout_sessions')]).toEqual([true, 0]);
  });

  it('a workout in progress is not saved after the erase; the next one is', async () => {
    await phone();
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    const add = async (): Promise<void> => {
      useActiveWorkout.getState().startEmpty();
      const { getExerciseById } = await import('@/db/repos/exerciseRepo');
      await useActiveWorkout.getState().addExercise((await getExerciseById(exerciseId(BENCH)))!);
      const ex = useActiveWorkout.getState().exercises[0];
      useActiveWorkout.setState({ exercises: [{ ...ex, sets: ex.sets.map((s) => ({ ...s, weightKg: 50, reps: 5, done: true })) }] });
    };
    await add();
    await erase();
    await useActiveWorkout.getState().finish().catch(() => null);
    expect(count('workout_sessions')).toBe(0);
    await useActiveWorkout.getState().discard();
    await setUp();
    await add();
    await useActiveWorkout.getState().finish();
    expect(count('workout_sessions')).toBe(1);
  });
});
