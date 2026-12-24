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
const pending = (on: boolean): void => {
  db.raw.run("INSERT INTO meta(key, value) VALUES('cloud_copy_merge_pending', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [on ? '1' : '']);
};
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

describe('a phone with someone\u2019s own data asks before another account is used', () => {
  const run = (q: string): void => {
    db.raw.run(q);
  };
  /** Signs `first` in and out, then tries `user-2` (or the same account): 'in' or the refusal's words. */
  const next = async (userId = 'user-2'): Promise<string> => {
    const { adoptSignIn, signOutAccount } = await import('@/cloud/account');
    await signOutAccount();
    return adoptSignIn({ ...ACCOUNT, userId, since: 2 }, 'refused').then(() => 'in', (e: Error) => e.message);
  };
  const first = async (): Promise<unknown> => (await import('@/cloud/account')).adoptSignIn(ACCOUNT, 'refused');
  /** A phone on the welcome screen: the library, no profile, nothing of anyone's. */
  const bare = async (): Promise<void> => {
    await phone({ member: null });
    await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog({ force: true, demo: false });
    expect(count('exercises')).toBeGreaterThan(100);
    await first();
  };

  const OWN: [string, string][] = [
    ['body weight', "INSERT INTO body_weight(id, date_iso, weight_kg) VALUES('b', '2026-10-01', 70)"],
    ['a measurement', "INSERT INTO body_measurements(id, date_iso, kind, value) VALUES('m', '2026-10-01', 'waist', 80)"],
    ['an exercise of their own', "INSERT INTO exercises(id, name, muscle_group, equipment, is_compound) VALUES('own-1', 'My cable thing', 'back', 'cable', 0)"],
    ['a folder of their own', "INSERT INTO workout_plans(id, name, is_active) VALUES('f', 'Push pull', 0)"],
    ['a rest time', "INSERT INTO exercise_prefs(exercise_id, rest_sec) SELECT id, 100 FROM exercises LIMIT 1"],
  ];
  for (const [what, q] of OWN) {
    it(`${what}, no workout: the other account is refused, the same one is not`, async () => {
      await bare();
      run(q);
      expect(await next()).toBe('refused');
      expect(await next(ACCOUNT.userId)).toBe('in');
    });
  }

  it('a routine, no workout: refused', async () => {
    await bare();
    run("INSERT INTO workout_plans(id, name, is_active) VALUES('mine', 'My Routines', 1)");
    run("INSERT INTO plan_days(id, plan_id, day_type, day_order, name) VALUES('d', 'mine', 'push', 0, 'Push')");
    expect(await next()).toBe('refused');
  });

  it('the set-up writes the profile and one body weight, and nothing else of the member', async () => {
    // The one step of the welcome that writes the member's rows (onboardingStore.complete adds only marks and resets).
    await phone();
    const own = ['workout_sessions', 'workout_plans', 'plan_days', 'body_measurements', 'progress_photos', 'exercise_prefs'];
    expect(own.map(count)).toEqual(own.map(() => 0));
    expect([count('user_profile'), count('body_weight')]).toEqual([1, 1]);
  });

  for (const kg of [78, null]) {
    it(`only the set-up answers (${kg ? 'with' : 'without'} a body weight): the other account is let in`, async () => {
      await phone({ member: { ...MEMBER, bodyWeightKg: kg } });
      await first();
      expect(await next()).toBe('in');
    });
  }

  it('the set-up answers and one routine: refused, nothing is sent; after an erase the other account is welcome', async () => {
    await phone();
    await first();
    run("INSERT INTO workout_plans(id, name, is_active) VALUES('mine', 'My Routines', 1)");
    run("INSERT INTO plan_days(id, plan_id, day_type, day_order, name) VALUES('d', 'mine', 'push', 0, 'Push')");
    expect(await next()).toBe('refused');
    const server = new FakeServer();
    const sync = await import('@/cloud/copySync');
    sync.setCopyApi(server.api);
    await sync.copyNow('after', { force: true });
    expect(server.puts).toBe(0);
    await erase();
    expect(await next()).toBe('in');
  });

  it('the refusal names workouts when there are workouts, and data when there are none', async () => {
    const { ACCOUNT_WORDS } = await import('@/cloud/accountWords');
    await phone();
    h.userId = 'user-1';
    const { signInWithGoogle, signOutAccount } = await import('@/cloud/account');
    const said = async (): Promise<string> => signInWithGoogle().then(() => 'in', (e: Error) => e.message);
    expect(await said()).toBe('in');
    await signOutAccount();
    h.userId = 'user-2';
    run("INSERT INTO body_weight(id, date_iso, weight_kg) VALUES('b2', '2026-10-01', 77)");
    expect(await said()).toBe(ACCOUNT_WORDS.otherPerson.replace('workouts', 'data'));
    await workout(T, [[BENCH, 80, 5]]);
    expect(await said()).toBe(ACCOUNT_WORDS.otherPerson);
    h.userId = 'user-1';
  });

  it('the set-up answers and a second body weight: refused', async () => {
    await phone();
    await first();
    run("INSERT INTO body_weight(id, date_iso, weight_kg) VALUES('b2', '2026-10-01', 77)");
    expect(await next()).toBe('refused');
  });

  it('let in after the set-up: the other account keeps its own name and weights', async () => {
    await phone({ member: { ...MEMBER, name: 'Second Name', bodyWeightKg: 61 } });
    await workout(T, [[BENCH, 80, 5]]);
    const server = new FakeServer();
    const theirs = await signIn(server);
    await theirs.copyNow('first', { force: true });
    const before = JSON.stringify([server.live('u'), server.live('b'), server.live('w')]);
    vi.resetModules();
    await phone();
    await first();
    expect(await next()).toBe('in');
    const sync = await import('@/cloud/copySync');
    sync.setCopyApi(server.api);
    await sync.copyNow('in', { force: true });
    await sync.copyNow('again', { force: true });
    expect(JSON.stringify([server.live('u'), server.live('b'), server.live('w')])).toBe(before);
    expect(count('workout_sessions')).toBe(1);
  });

  /** The weights on this phone: [date, kg]. */
  const phoneWeights = (): [string, number][] => db.all<{ date_iso: string; weight_kg: number }>('SELECT date_iso, weight_kg FROM body_weight ORDER BY date_iso').map((r) => [r.date_iso, r.weight_kg]);
  /** An account whose copy holds a profile, one workout and one weight on an older day. */
  const accountWithOlderWeight = async (): Promise<FakeServer> => {
    await phone({ member: { ...MEMBER, name: 'Second Name', bodyWeightKg: null } });
    await workout(T, [[BENCH, 80, 5]]);
    run("INSERT INTO body_weight(id, date_iso, weight_kg) VALUES('b1', '2026-10-01', 61)");
    const server = new FakeServer();
    await (await signIn(server)).copyNow('first', { force: true });
    expect(server.live('b')).toHaveLength(1);
    vi.resetModules();
    return server;
  };
  const copyWith = async (server: FakeServer, times = 2): Promise<void> => {
    const sync = await import('@/cloud/copySync');
    sync.setCopyApi(server.api);
    for (let i = 0; i < times; i++) await sync.copyNow('in', { force: true });
  };

  it('let in after the set-up, its own weight is on an older day: the account is unchanged and the phone shows only its weight', async () => {
    const server = await accountWithOlderWeight();
    const before = JSON.stringify([...server.rows.values()]);
    await phone();
    await first();
    expect(await next()).toBe('in');
    await copyWith(server);
    expect(JSON.stringify([...server.rows.values()])).toBe(before);
    expect(phoneWeights()).toEqual([['2026-10-01', 61]]);
  });

  it('the read of the account fails: the set-up weight stays until a read works', async () => {
    const server = await accountWithOlderWeight();
    const before = JSON.stringify([...server.rows.values()]);
    await phone();
    await first();
    expect(await next()).toBe('in');
    server.getFail = 'offline';
    await copyWith(server);
    expect(phoneWeights().map((w) => w[1])).toEqual([78]);
    server.getFail = null;
    await copyWith(server);
    expect(phoneWeights()).toEqual([['2026-10-01', 61]]);
    expect(JSON.stringify([...server.rows.values()])).toBe(before);
  });

  it('a weight typed in after the sign-in, before the read, stays and is saved', async () => {
    const server = await accountWithOlderWeight();
    await phone();
    await first();
    expect(await next()).toBe('in');
    run('UPDATE body_weight SET weight_kg = 62');
    await copyWith(server);
    expect(phoneWeights().map((w) => w[1])).toEqual([61, 62]);
    expect(server.live('b')).toHaveLength(2);
  });

  it('an account with no profile online, the same account again, and a first sign-in keep the set-up weight and save it', async () => {
    // Another account, nothing saved online.
    await phone();
    await first();
    expect(await next()).toBe('in');
    const empty = new FakeServer();
    await copyWith(empty);
    expect([phoneWeights().map((w) => w[1]), empty.live('b').length, empty.live('u').length]).toEqual([[78], 1, 1]);
    // The same account again; its copy already has a profile and an older weight.
    let server = await accountWithOlderWeight();
    await phone();
    await first();
    expect(await next(ACCOUNT.userId)).toBe('in');
    await copyWith(server);
    expect([phoneWeights().map((w) => w[1]), server.live('b').length]).toEqual([[61, 78], 2]);
    vi.resetModules();
    // A phone that never had an account.
    server = await accountWithOlderWeight();
    await phone();
    await first();
    await copyWith(server);
    expect([phoneWeights().map((w) => w[1]), server.live('b').length]).toEqual([[61, 78], 2]);
  });

  it('another account signs in with no internet, then the first one again: the first one keeps its set-up weight', async () => {
    const server = await accountWithOlderWeight();
    await phone();
    await first();
    expect(await next()).toBe('in');
    expect(await next(ACCOUNT.userId)).toBe('in');
    await copyWith(server);
    expect([phoneWeights().map((w) => w[1]), server.live('b').length]).toEqual([[61, 78], 2]);
  });

  for (const key of ['activeWorkoutDraft', 'activeWorkoutDraftKept']) {
    it(`a workout in progress (${key}): refused with one exercise, let in with none or when it is over`, async () => {
      await phone();
      await first();
      const draft = (value: string): void => {
        db.raw.run('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
      };
      const { ACCOUNT_KEY, LAST_USER_KEY } = await import('@/cloud/accountMeta');
      const again = async (): Promise<string> => {
        db.raw.run('UPDATE meta SET value = ? WHERE key = ?', [ACCOUNT.userId, LAST_USER_KEY]);
        db.raw.run("UPDATE meta SET value = '' WHERE key = ?", [ACCOUNT_KEY]);
        return next();
      };
      draft(JSON.stringify({ startedAt: T, exercises: [{ exercise: { id: 'e' }, sets: [] }] }));
      expect(await again()).toBe('refused');
      expect(await next(ACCOUNT.userId)).toBe('in');
      // It cannot be read: it may be a workout, so the phone asks.
      draft('{"startedAt":');
      expect(await again()).toBe('refused');
      draft(JSON.stringify({ startedAt: T, exercises: [] }));
      expect(await again()).toBe('in');
      draft('');
      expect(await again()).toBe('in');
    });
  }

  it('what a new phone has by itself never refuses: the library and an empty "My Routines"', async () => {
    await bare();
    // The names routineRepo.ensureActivePlanId and folderRepo.myRoutinesFolderId give their empty folders.
    const { MY_ROUTINES, OTHER_ROUTINES } = await import('@/tracker/db/folderRepo');
    for (const [i, name] of ['My Routines', MY_ROUTINES, OTHER_ROUTINES].entries()) run(`INSERT INTO workout_plans(id, name, is_active) VALUES('f${i}', '${name}', 0)`);
    expect(await next()).toBe('in');
  });

  it('a phone that never had an account: the first sign-in is taken, with all that is on it', async () => {
    await phone();
    await workout(T, [[BENCH, 80, 5]]);
    expect(await first().then(() => 'in', (e: Error) => e.message)).toBe('in');
    expect([count('workout_sessions'), count('body_weight')]).toEqual([1, 1]);
  });

  it('the sample data never refuses; one workout of their own beside it does', async () => {
    await phone({ member: null });
    await (await import('@/onboarding/db/dataActions')).loadDemoData();
    await first();
    expect(count('workout_sessions')).toBeGreaterThan(10);
    expect(await next()).toBe('in');
    await workout(T, [[BENCH, 80, 5]]);
    expect(await next('user-3')).toBe('refused');
  });
});
