/**
 * R-1132 (data-holds-full-phone, C-67): deletes, record rebuilds and small steps are all or nothing, on the REAL test
 * database. A write is broken with a spy that throws, or that never answers ("the app closes there"): then the open
 * step is dropped, as SQLite does at the next start, and fresh modules run on the same database and the same outbox.
 * The letters are the cases of openspec/changes/data-holds-full-phone/tasks.md 1.3. Made-up data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import type { QueueOp, ServerItem } from '@/cloud/copyPlan';
import type { OnboardingInput } from '@/onboarding/form';
import { fakePicture, MemIo } from '../backup/memIo';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  /** closed: the app is gone, nothing answers. full: the phone store refuses a write. saved: what the last saved workout was handed over with. */
  const now = { closed: false, full: false, writes: [] as string[], saved: null as null | [string, ((worked?: boolean) => Promise<void>) | undefined] };
  const answer = async (): Promise<void> => {
    if (now.closed) await new Promise<void>(() => undefined);
  };
  const native = {
    default: {
      getItem: async (k: string) => {
        await answer();
        return mem.get(k) ?? null;
      },
      setItem: async (k: string, v: string) => {
        await answer();
        now.writes.push(k);
        if (now.full) throw new Error('database or disk is full');
        mem.set(k, v);
      },
      removeItem: async (k: string) => {
        await answer();
        mem.delete(k);
      },
      getAllKeys: async () => [...mem.keys()],
      multiRemove: async (keys: string[]) => keys.forEach((k) => mem.delete(k)),
    },
    documentDirectory: 'file:///docs/',
    cacheDirectory: 'file:///cache/',
    getInfoAsync: async () => ({ exists: false, size: 0 }),
    deleteAsync: async () => undefined,
    readDirectoryAsync: async () => [] as string[],
    Platform: { OS: 'android', Version: 34, select: (o: Record<string, unknown>) => o.android ?? o.default },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  };
  return { mem, native, now };
});
// vitest aliases these packages to ONE stub file: whichever mock runs last stands for all, so both are the same.
vi.mock('react-native', () => h.native);
vi.mock('@react-native-async-storage/async-storage', () => h.native);
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0', extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k' } } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));
vi.mock('@/cloud/forgetSession', () => ({ forgetSession: async (alsoHere?: () => Promise<void>) => alsoHere?.() }));
vi.mock('@/cloud/client', () => ({ getSupabase: () => ({ auth: {} }), hasSupabase: () => false }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/tracker/phone/phoneSync', () => ({
  phoneAfterDelete: async () => undefined,
  phoneAfterWorkout: async (id: string, done?: (worked?: boolean) => Promise<void>) => void (h.now.saved = [id, done]),
}));

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const BENCH = 'Barbell Bench Press';
const SQUAT = 'Barbell Squat';
const FULL = 'database or disk is full';

let db: RealDb;
/** What happens to a statement: throws, never answers, or null = it runs. */
let hit: ((sql: string, params: unknown[]) => 'throw' | 'close' | null) | null = null;
let atClose: () => void = () => undefined;
/** Work of the test that stands between two statements of the app. */
let between: ((sql: string) => Promise<void> | null) | null = null;
/** The app closes right after the next COMMIT. */
let closeAtCommit = false;

/** Around the database of the running test: reads and writes ask `hit` first. */
function watch(): void {
  const ask = async (sql: string, p: unknown[]): Promise<void> => {
    if (h.now.closed) await new Promise<void>(() => undefined);
    await between?.(sql);
    const w = hit?.(sql, p.flat()) ?? null;
    if (w === 'throw') throw new Error(FULL);
    if (w === 'close') {
      atClose();
      await new Promise<void>(() => undefined);
    }
  };
  const run = db.runAsync.bind(db);
  const first = db.getFirstAsync.bind(db);
  const all = db.getAllAsync.bind(db);
  const exec = db.raw.exec.bind(db.raw);
  vi.spyOn(db.raw, 'exec').mockImplementation((sql: string) => {
    const r = exec(sql);
    if (sql === 'COMMIT' && closeAtCommit) {
      closeAtCommit = false;
      h.now.closed = true;
      atClose();
    }
    return r;
  });
  vi.spyOn(db, 'runAsync').mockImplementation(async (sql: string, ...p: unknown[]) => {
    await ask(sql, p);
    return run(sql, ...p);
  });
  vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...p: unknown[]) => {
    await ask(sql, p);
    return first(sql, ...p);
  });
  vi.spyOn(db, 'getAllAsync').mockImplementation(async (sql: string, ...p: unknown[]) => {
    await ask(sql, p);
    return all(sql, ...p);
  });
}

async function phone(member = true): Promise<void> {
  vi.restoreAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  hit = null;
  between = null;
  closeAtCommit = false;
  Object.assign(h.now, { closed: false, full: false, writes: [], saved: null });
  h.mem.clear();
  db = await bootRealApp();
  if (member) await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  watch();
}
// One fixed day: the dates below never grow old against the real clock.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-24T06:30:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => phone());

const throwAt = (re: RegExp, times = Infinity): void => {
  let n = 0;
  hit = (sql) => (re.test(sql) && ++n <= times ? 'throw' : null);
};
/** Runs `job` until a statement that matches; the promise is left alone there. */
async function closeAt(re: RegExp, job: () => Promise<unknown>): Promise<void> {
  const closed = new Promise<'closed'>((r) => {
    atClose = () => r('closed');
  });
  hit = (sql) => (re.test(sql) ? 'close' : null);
  expect(await Promise.race([closed, job().then(() => 'ended', (e: unknown) => `failed: ${String(e)}`)])).toBe('closed');
}
/** Runs `job` until its data is in the database; nothing after that runs. */
async function closeAfterSave(job: () => Promise<unknown>): Promise<void> {
  const closed = new Promise<'closed'>((r) => {
    atClose = () => r('closed');
  });
  closeAtCommit = true;
  expect(await Promise.race([closed, job().then(() => 'ended', (e: unknown) => `failed: ${String(e)}`)])).toBe('closed');
  await new Promise((r) => setTimeout(r, 30)); // the job comes to its next read or write, and waits there for ever
}
/** The app opens again on the same phone: an open step is gone, the outbox and the database are as they were. */
async function openAgain(opts: { startup?: boolean } = {}): Promise<void> {
  hit = null;
  h.now.closed = false;
  try {
    db.raw.exec('ROLLBACK');
  } catch {
    // no step was open
  }
  await bootRealApp({ db, ...opts });
}
/** What the start of the app does with the waiting work, one minute later (`minutes`: later than that). */
async function drain(minutes = 1): Promise<{ sent: number; left: number }> {
  (await import('@/lib/outboxSenders')).registerOutboxSenders();
  const r = await (await import('@/lib/outbox')).drainOutbox({ force: true, now: Date.now() + minutes * 61_000 });
  return { sent: r.sent, left: r.left };
}
const waiting = async (): Promise<string[]> => {
  const items = await (await import('@/lib/outbox')).readOutbox();
  return items.filter((x) => x.kind === 'records-rebuild').flatMap((x) => (x.data as { ids: string[] }).ids);
};

const idOf = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;
/** The weights of the record log, lightest first. */
const records = (name: string, kind: 'weight' | 'e1rm' = 'weight'): number[] =>
  db
    .all<{ v: number }>(`SELECT ${kind === 'weight' ? 'weight_kg' : 'value'} AS v FROM personal_records WHERE exercise_id = ? AND kind = ? ORDER BY v`, [idOf(name), kind])
    .map((r) => r.v);
const start = (day: string): number => new Date(`${day}T18:00:00`).getTime() + 7;

/** A workout saved as the app saves it (its records are found on the way). */
async function workout(day: string, sets: [string, number, number][]): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const s = await createSession({ dateISO: day, dayType: 'push', source: 'manual', startedAt: start(day), endedAt: start(day) + 3_600_000 });
  await addSetsWithMeta(s.id, sets.map(([name, weightKg, reps]) => ({ exerciseId: idOf(name), weightKg, reps, isWarmup: false })));
  return s.id;
}
const del = async (id: string) => (await import('@/tracker/services/workoutDelete')).deleteWorkout(id);

/** 100 kg, then 90 kg: without the first one the second one is the record. */
async function twoWorkouts(): Promise<{ w1: string; w2: string }> {
  const w1 = await workout('2026-09-01', [[BENCH, 100, 5], [BENCH, 95, 5]]);
  const w2 = await workout('2026-09-05', [[BENCH, 90, 5]]);
  expect(records(BENCH)).toEqual([100]);
  return { w1, w2 };
}
const RECORD = /INSERT INTO personal_records/;
/** The first read that only a records rebuild makes. */
const REBUILD = /SELECT se\.session_id AS session_id/;

describe('a workout delete', () => {
  it('(a) the delete itself fails: the workout, its sets and its records are all there', async () => {
    const { w1 } = await twoWorkouts();
    throwAt(/^DELETE FROM workout_sessions/);
    expect(await del(w1)).toEqual({ deleted: false });
    expect([db.count('workout_sessions'), db.count('set_entries'), records(BENCH)]).toEqual([2, 3, [100]]);
  });

  it('(a) the exercises of the workout cannot be read: nothing is deleted', async () => {
    const { w1 } = await twoWorkouts();
    throwAt(/SELECT DISTINCT exercise_id FROM set_entries WHERE session_id/);
    expect(await del(w1)).toEqual({ deleted: false });
    expect([db.count('workout_sessions'), records(BENCH)]).toEqual([2, [100]]);
  });

  it('(b) only the records fail: the workout is gone, and the records come later by themselves', async () => {
    const { w1 } = await twoWorkouts();
    throwAt(RECORD, 1);
    expect(await del(w1)).toEqual({ deleted: true, recordsCatchUp: true });
    expect([db.count('workout_sessions'), records(BENCH), await waiting()]).toEqual([1, [], [idOf(BENCH)]]);
    expect(await drain()).toEqual({ sent: 1, left: 0 });
    expect(records(BENCH)).toEqual([90]);
  });

  it('(c) the same for the coach’s delete, and it does not throw', async () => {
    const { w1 } = await twoWorkouts();
    throwAt(RECORD, 1);
    const { deleteSessionAndReconcile } = await import('@/tracker/services/prRebuild');
    expect(await deleteSessionAndReconcile(w1).then(() => 'ended', () => 'threw')).toBe('ended');
    expect(db.count('workout_sessions')).toBe(1);
    await drain();
    expect(records(BENCH)).toEqual([90]);
  });

  it('(k) one step: BEGIN before the first delete, COMMIT after the last record; a close in it changes nothing', async () => {
    const { w1 } = await twoWorkouts();
    const seen: string[] = [];
    const note = (sql: string): void => {
      const m = /^\s*(BEGIN|COMMIT|ROLLBACK|DELETE FROM personal_records|DELETE FROM workout_sessions|INSERT INTO personal_records)/.exec(sql);
      if (m) seen.push(m[1]);
    };
    const exec = db.raw.exec.bind(db.raw);
    const run = db.raw.run.bind(db.raw);
    vi.spyOn(db.raw, 'exec').mockImplementation((sql: string) => {
      note(sql);
      return exec(sql);
    });
    vi.spyOn(db.raw, 'run').mockImplementation((sql: string, p?: Parameters<typeof run>[1]) => {
      note(sql);
      return run(sql, p);
    });
    expect(await del(w1)).toEqual({ deleted: true, recordsCatchUp: false });
    const last = seen.lastIndexOf('INSERT INTO personal_records');
    expect(seen.slice(0, last + 2)).toEqual([
      'BEGIN',
      'DELETE FROM personal_records',
      'DELETE FROM workout_sessions',
      'INSERT INTO personal_records',
      'INSERT INTO personal_records',
      'COMMIT',
    ]);
    expect(records(BENCH)).toEqual([90]);
  });

  it('(k) the app closes after the delete and before the records: at the next start all of it is there', async () => {
    const { w1 } = await twoWorkouts();
    await closeAt(REBUILD, () => del(w1));
    await openAgain();
    expect([db.count('workout_sessions'), db.count('set_entries'), records(BENCH)]).toEqual([2, 3, [100]]);
  });
});

describe('the one-time record repairs', () => {
  const mark = (key: string): string | undefined => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value;

  it('(d) singles: a stop at the second exercise keeps its old records; the second run ends it', async () => {
    await workout('2026-09-01', [[BENCH, 100, 1], [SQUAT, 100, 1]]);
    db.raw.run("UPDATE personal_records SET value = 103.3 WHERE kind = 'e1rm'");
    const pr = await import('@/tracker/services/prRebuild');
    db.raw.run('DELETE FROM meta WHERE key = ?', [pr.SINGLE_FIX_KEY]);
    const seen: unknown[] = [];
    hit = (sql, p) => {
      if (!REBUILD.test(sql)) return null;
      if (!seen.includes(p[0])) seen.push(p[0]);
      return seen.length > 1 ? 'throw' : null;
    };
    await expect(pr.fixSingleE1rmRecords()).rejects.toThrow(/full/);
    const [one, two] = seen[0] === idOf(BENCH) ? [BENCH, SQUAT] : [SQUAT, BENCH];
    expect([records(one, 'e1rm'), records(two, 'e1rm'), mark(pr.SINGLE_FIX_KEY)]).toEqual([[100], [103.3], undefined]);
    hit = null;
    await pr.fixSingleE1rmRecords();
    expect([records(one, 'e1rm'), records(two, 'e1rm'), mark(pr.SINGLE_FIX_KEY)]).toEqual([[100], [100], '1']);
  });

  it('(d) long sets: the same', async () => {
    await workout('2026-09-01', [[BENCH, 100, 5], [SQUAT, 100, 5]]);
    const w2 = await workout('2026-09-05', [[BENCH, 70, 25], [SQUAT, 70, 25]]);
    for (const name of [BENCH, SQUAT]) {
      db.raw.run(
        "INSERT INTO personal_records (id, exercise_id, kind, value, weight_kg, reps, date_iso, session_id) VALUES (?, ?, 'e1rm', 128.3, 70, 25, '2026-09-05', ?)",
        [`old-${name}`, idOf(name), w2],
      );
    }
    const pr = await import('@/tracker/services/prRebuild');
    db.raw.run('DELETE FROM meta WHERE key = ?', [pr.LONG_SET_FIX_KEY]);
    const seen: unknown[] = [];
    hit = (sql, p) => {
      if (!RECORD.test(sql)) return null;
      if (!seen.includes(p[1])) seen.push(p[1]);
      return seen.length > 1 ? 'throw' : null;
    };
    await expect(pr.fixLongSetE1rmRecords()).rejects.toThrow(/full/);
    const [one, two] = seen[0] === idOf(BENCH) ? [BENCH, SQUAT] : [SQUAT, BENCH];
    expect([records(one, 'e1rm'), records(two, 'e1rm'), mark(pr.LONG_SET_FIX_KEY)]).toEqual([[116.7], [116.7, 128.3], undefined]);
    hit = null;
    await pr.fixLongSetE1rmRecords();
    expect([records(one, 'e1rm'), records(two, 'e1rm'), mark(pr.LONG_SET_FIX_KEY)]).toEqual([[116.7], [116.7], '1']);
  });
});

/** The account copy of a phone with one workout, read by a second phone. */
async function bringBackOnNewPhone() {
  const rows = new Map<string, ServerItem>();
  const api: CopyApi = {
    put: async (ops: readonly QueueOp[]) => {
      for (const o of ops) rows.set(`${o.kind}:${o.id}`, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
      return { ok: true, data: { saved: ops.length, older: 0, olderIds: [] } };
    },
    get: async (afterKind: string, afterId: string, limit: number) => {
      const key = (r: { kind: string; id: string }): string => `${r.kind} ${r.id}`;
      const items = [...rows.values()].sort((a, b) => (key(a) < key(b) ? -1 : 1)).filter((r) => key(r) > `${afterKind} ${afterId}`).slice(0, limit);
      const last = items[items.length - 1];
      return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
    },
  };
  const signIn = async () => {
    await (await import('@/cloud/accountMeta')).setStoredAccount({ userId: '11111111-2222-3333-4444-555555555555', email: null, name: null, since: 1 });
    const sync = await import('@/cloud/copySync');
    sync.setCopyApi(api);
    return sync;
  };
  await workout('2026-09-01', [[BENCH, 100, 5], [SQUAT, 120, 5]]);
  const a = await signIn();
  await a.scanCopy();
  expect((await a.drainCopy()).left).toBe(0);
  await phone();
  return signIn();
}

describe('the app closes before the records are worked out', () => {
  it('(e) an edited workout: the other workout gets its record after the next start', async () => {
    const { w1 } = await twoWorkouts();
    const { saveSessionEdits } = await import('@/tracker/db/sessionEdit');
    await closeAt(REBUILD, () =>
      saveSessionEdits(w1, {
        dateISO: '2026-09-01',
        dayType: 'push',
        notes: null,
        startedAt: start('2026-09-01'),
        endedAt: start('2026-09-01') + 3_600_000,
        sets: [{ exerciseId: idOf(BENCH), weightKg: 80, reps: 5, isWarmup: false }],
      }),
    );
    await openAgain();
    await drain();
    expect(records(BENCH)).toEqual([80, 90]);
  });

  /** BENCH counts from a day; "Log a past workout" is open with 85 x 5 between two later-counted workouts. */
  async function pastWorkoutOpen() {
    const { addDays, todayISO } = await import('@/lib/date');
    const day = addDays(todayISO(), -9);
    await workout(addDays(day, -30), [[BENCH, 100, 5]]);
    await workout(addDays(day, -3), [[BENCH, 80, 5]]);
    await workout(addDays(day, 3), [[BENCH, 82, 5]]);
    await (await import('@/tracker/db/recordStart')).setRecordsFrom(idOf(BENCH), addDays(day, -10));
    expect(records(BENCH)).toEqual([80, 82]);
    const { useActiveWorkout: store } = await import('@/tracker/store/activeWorkoutStore');
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    expect(store.getState().startPastWorkout({ dateISO: day, hour: 7, minute: 15, minutes: 45 })).toBeNull();
    await store.getState().addExercise((await getExerciseById(idOf(BENCH)))!);
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 85, reps: 5 });
    return store;
  }

  it('(e) a past workout of an exercise that counts from a day: its record and the later ones are right', async () => {
    const store = await pastWorkoutOpen();
    await closeAt(/^DELETE FROM personal_records WHERE exercise_id/, () => store.getState().saveEdits());
    await openAgain();
    expect(db.count('workout_sessions')).toBe(4);
    await drain();
    expect(records(BENCH)).toEqual([80, 85]);
  });

  it('(e) the same when the app closes right after the save of the past workout', async () => {
    const store = await pastWorkoutOpen();
    await closeAfterSave(() => store.getState().saveEdits());
    await openAgain();
    expect(db.count('workout_sessions')).toBe(4);
    await drain();
    expect([records(BENCH), await waiting()]).toEqual([[80, 85], []]);
  });

  it('(e) a past workout with no close leaves nothing waiting; one that cannot be saved too', async () => {
    const store = await pastWorkoutOpen();
    throwAt(/^INSERT INTO workout_sessions|INTO workout_sessions/);
    await expect(store.getState().saveEdits()).rejects.toThrow(/full/);
    expect([db.count('workout_sessions'), await waiting()]).toEqual([3, []]);
    hit = null;
    await store.getState().saveEdits();
    expect([db.count('workout_sessions'), records(BENCH), await waiting()]).toEqual([4, [80, 85], []]);
  });

  /** A live workout of BENCH with one ticked set of 85 x 5; with `from` BENCH counts from 10 days ago (100 before, 80 after). */
  async function liveWorkoutReady(from: boolean) {
    const { addDays, todayISO } = await import('@/lib/date');
    await workout(addDays(todayISO(), -30), [[BENCH, 100, 5]]);
    await workout(addDays(todayISO(), -5), [[BENCH, 80, 5]]);
    if (from) await (await import('@/tracker/db/recordStart')).setRecordsFrom(idOf(BENCH), addDays(todayISO(), -10));
    expect(records(BENCH)).toEqual([from ? 80 : 100]);
    const { useActiveWorkout: store } = await import('@/tracker/store/activeWorkoutStore');
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    store.getState().startEmpty();
    await store.getState().addExercise((await getExerciseById(idOf(BENCH)))!);
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 85, reps: 5 });
    store.getState().toggleDone(card.key, card.sets[0].key);
    return store;
  }

  it('(e) a finished workout of an exercise that counts from a day: right after a close too', async () => {
    const store = await liveWorkoutReady(true);
    await closeAfterSave(() => store.getState().finish(null));
    await openAgain();
    expect(db.count('workout_sessions')).toBe(3);
    await drain();
    expect([records(BENCH), await waiting()]).toEqual([[80, 85], []]);
  });

  it('(e) a finished workout with no close: Finish does not wait for the records, and then nothing waits', async () => {
    const store = await liveWorkoutReady(true);
    await store.getState().finish(null);
    expect([records(BENCH), await waiting()]).toEqual([[80], ['*']]);
    const [id, done] = h.now.saved!;
    const real = await vi.importActual<typeof import('@/tracker/phone/phoneSync')>('@/tracker/phone/phoneSync');
    void real.phoneAfterWorkout(id, done);
    await vi.waitFor(async () => expect([records(BENCH), await waiting()]).toEqual([[80, 85], []]));
  });

  it('(e) a finished workout with no such exercise writes no note at all', async () => {
    const store = await liveWorkoutReady(false);
    h.now.writes.length = 0;
    await store.getState().finish(null);
    expect([db.count('workout_sessions'), h.now.writes.filter((k) => k === 'mettleup-outbox-v1'), await waiting()]).toEqual([3, [], []]);
  });

  /** Workout 1 becomes 80 kg. */
  const edit = async (id: string) =>
    (await import('@/tracker/db/sessionEdit')).saveSessionEdits(id, {
      dateISO: '2026-09-01',
      dayType: 'push',
      notes: null,
      startedAt: start('2026-09-01'),
      endedAt: start('2026-09-01') + 3_600_000,
      sets: [{ exerciseId: idOf(BENCH), weightKg: 80, reps: 5, isWarmup: false }],
    });

  it('(e) an edited workout: the same when the app closes right after the save', async () => {
    const { w1 } = await twoWorkouts();
    await closeAfterSave(() => edit(w1));
    await openAgain();
    await drain();
    expect([records(BENCH), await waiting()]).toEqual([[80, 90], []]);
  });

  it('(e) an edit that cannot be saved leaves no note of its own, and an older note stays', async () => {
    const { w1 } = await twoWorkouts();
    throwAt(/^DELETE FROM set_entries/);
    await expect(edit(w1)).rejects.toThrow(/full/);
    expect(await waiting()).toEqual([]);
    await (await import('@/tracker/services/prRebuild')).keepRecordsRebuild(['*']);
    await expect(edit(w1)).rejects.toThrow(/full/);
    expect(await waiting()).toEqual(['*']);
    hit = null;
    expect(await edit(w1)).toEqual({ reconciled: true });
    expect([records(BENCH), await waiting()]).toEqual([[80, 90], ['*']]);
  });

  it('(e) a phone store that does not write never stops an edit', async () => {
    const { w1 } = await twoWorkouts();
    h.now.full = true;
    expect(await edit(w1)).toEqual({ reconciled: true });
    expect(records(BENCH)).toEqual([80, 90]);
    h.now.full = false;
    expect(await edit(w1)).toEqual({ reconciled: true });
    expect(await waiting()).toEqual([]);
  });

  it('(e) the undo of an import: a workout saved since the copy keeps its record', async () => {
    await workout('2026-09-01', [[BENCH, 100, 5]]);
    const safety = await import('@/onboarding/db/importSafety');
    const copy = await safety.takeSafetyCopy();
    await workout('2026-09-05', [[BENCH, 110, 5]]);
    await closeAfterSave(() => safety.restoreSafetyCopy(copy));
    await openAgain();
    expect([db.count('workout_sessions'), records(BENCH)]).toEqual([2, [100]]);
    await drain();
    expect([records(BENCH), await waiting()]).toEqual([[100, 110], []]);
    const again = await import('@/onboarding/db/importSafety');
    expect(await again.restoreSafetyCopy(copy)).toEqual({ keptNewer: 1 });
    expect([records(BENCH), await waiting()]).toEqual([[100, 110], []]);
  });

  /** The first workout is the sample's, the second is the member's own. */
  async function sampleData(): Promise<void> {
    const { w1 } = await twoWorkouts();
    db.raw.run("UPDATE workout_sessions SET source = 'seed' WHERE id = ?", [w1]);
    db.raw.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('demo_data', '1'), ('demo_until', '2026-09-02')");
  }
  for (const [name, job] of [
    ['the sample data is removed', async () => (await import('@/onboarding/db/dataActions')).removeDemoData()],
    ['the sample data makes room for an import', async () => (await import('@/onboarding/db/dataActions')).prepareImportOverDemo('Test')],
  ] as [string, () => Promise<unknown>][]) {
    it(`(e) ${name}: the member's own workout gets its record`, async () => {
      await sampleData();
      await closeAfterSave(job);
      await openAgain();
      expect([db.count('workout_sessions'), records(BENCH)]).toEqual([1, []]);
      await drain();
      expect([records(BENCH), await waiting()]).toEqual([[90], []]);
      await phone();
      await sampleData();
      await job();
      expect([records(BENCH), await waiting()]).toEqual([[90], []]);
    });

    it(`(e) ${name}, but the workouts cannot be read then: a note stays`, async () => {
      await sampleData();
      throwAt(/^SELECT DISTINCT exercise_id FROM set_entries WHERE is_warmup = 0/);
      await job();
      expect(await waiting()).toEqual(['*']);
      hit = null;
      await drain();
      expect([records(BENCH), await waiting()]).toEqual([[90], []]);
    });
  }

  it('(e) an import with an exercise that counts from a day', async () => {
    const ready = async () => {
      await workout('2026-08-01', [[BENCH, 100, 5]]);
      await workout('2026-09-05', [[BENCH, 80, 5]]);
      await (await import('@/tracker/db/recordStart')).setRecordsFrom(idOf(BENCH), '2026-09-01');
      const { parseHevyBase64, runImport } = await import('@/tracker/services/hevyImport');
      const csv = [
        'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe',
        `"Push","10 Sep 2026, 18:00","10 Sep 2026, 19:00","","${BENCH}",,"",0,"normal",85,5,,,`,
      ].join('\n');
      const parsed = parseHevyBase64(Buffer.from(csv, 'utf8').toString('base64'));
      // The one-time clock repair of the import has its own step; it is done before this test closes the app.
      await (await import('@/tracker/services/importClockRepair')).repairImportedClockTimes();
      return () => runImport(parsed, { mode: 'merge' });
    };
    await closeAfterSave(await ready());
    await openAgain();
    expect([db.count('workout_sessions'), records(BENCH)]).toEqual([3, [80]]);
    await drain();
    expect([records(BENCH), await waiting()]).toEqual([[80, 85], []]);
    await phone();
    const run = await ready();
    throwAt(/INTO set_entries/);
    await expect(run()).rejects.toThrow(/full/);
    expect(await waiting()).toEqual([]);
    hit = null;
    expect((await run()).imported).toBe(1);
    expect([records(BENCH), await waiting()]).toEqual([[80, 85], []]);
  });

  const settings = { read: async () => ({}), apply: async () => ({ healthConnectWasOn: false }) };
  /** A backup of a phone with 2 exercises and 2 progress photos, opened on another phone. */
  async function restoreOnNewPhone() {
    await workout('2026-09-01', [[BENCH, 100, 5], [SQUAT, 120, 5]]);
    const io = new MemIo();
    for (const n of [1, 2]) {
      db.raw.run(`INSERT INTO progress_photos (id, date_iso, uri, created_at) VALUES ('pp-${n}', '2026-09-0${n}', 'file:///docs/progress-photos/pp-${n}.jpg', ${n})`);
      io.put(`file:///docs/progress-photos/pp-${n}.jpg`, fakePicture(n, 2000));
    }
    const saved = await (await import('@/backup/backupSave')).saveBackupZip(io, { app: 'MettleUp', appVersion: '1.0.0', units: 'metric', settings: {} });
    if (saved.kind !== 'saved') throw new Error(saved.kind);
    await phone();
    const ioB = new MemIo();
    ioB.put('file:///cache/in.zip', io.files.get(saved.uri)!);
    const o = await (await import('@/backup/backupOpen')).openBackup(ioB, 'file:///cache/in.zip');
    if (!o.ok) throw new Error(o.why);
    const r = await import('@/backup/backupRestore');
    return { restore: () => r.restoreBackup(ioB, o.backup, 'replace', { settings }), undo: (t: Parameters<typeof r.undoRestore>[1]) => r.undoRestore(ioB, t, settings) };
  }

  it('(f) a restore: every exercise gets its records after the next start', async () => {
    const { restore } = await restoreOnNewPhone();
    await closeAt(REBUILD, restore);
    await openAgain();
    expect([db.count('workout_sessions'), records(BENCH), records(SQUAT)]).toEqual([1, [], []]);
    await drain();
    expect([records(BENCH), records(SQUAT), await waiting()]).toEqual([[100], [120], []]);
  });

  it('(f) a restore with no close: the records are there and nothing waits', async () => {
    const { restore } = await restoreOnNewPhone();
    expect((await restore()).kind).toBe('restored');
    expect([records(BENCH), records(SQUAT), await waiting()]).toEqual([[100], [120], []]);
  });

  it('(f) a restore that cannot be written leaves no note, and the next one that works leaves none too', async () => {
    const { restore } = await restoreOnNewPhone();
    throwAt(/INTO workout_sessions/);
    await expect(restore()).rejects.toThrow(/full/);
    expect([db.count('workout_sessions'), await waiting()]).toEqual([0, []]);
    hit = null;
    expect((await restore()).kind).toBe('restored');
    expect([records(BENCH), records(SQUAT), await waiting()]).toEqual([[100], [120], []]);
  });

  it('(f) a restore that is in, but its exercises cannot be read: the note stays until the records are right', async () => {
    const { restore } = await restoreOnNewPhone();
    throwAt(/^SELECT DISTINCT exercise_id FROM set_entries$/);
    // R-1153 (review of 25 Dec 2026): the data is in, so it is a restore, never "Nothing was changed".
    expect((await restore()).kind).toBe('restored');
    expect([db.count('workout_sessions'), await waiting()]).toEqual([1, ['*']]);
    hit = null;
    await drain();
    expect([records(BENCH), records(SQUAT), await waiting()]).toEqual([[100], [120], []]);
    expect((await restore()).kind).toBe('restored');
    expect(await waiting()).toEqual([]);
  });

  it('the undo of a restore stops half way: all restored photos are still listed', async () => {
    const { restore, undo } = await restoreOnNewPhone();
    const r = await restore();
    if (r.kind !== 'restored') throw new Error(r.kind);
    expect(db.count('progress_photos')).toBe(2);
    let n = 0;
    hit = (sql) => (/^DELETE FROM progress_photos WHERE id/.test(sql) && ++n === 2 ? 'throw' : null);
    await expect(undo(r.undo)).rejects.toThrow(/full/);
    expect(db.count('progress_photos')).toBe(2);
  });

  it('(f) a bring-back from the account: the same, with and without a close', async () => {
    const sync = await bringBackOnNewPhone();
    await closeAt(REBUILD, () => sync.bringBackCopy());
    await openAgain();
    expect([db.count('workout_sessions'), records(BENCH), records(SQUAT)]).toEqual([1, [], []]);
    await drain();
    expect([records(BENCH), records(SQUAT)]).toEqual([[100], [120]]);

    await phone();
    const again = await bringBackOnNewPhone();
    expect((await again.bringBackCopy()).ok).toBe(true);
    expect([records(BENCH), records(SQUAT), await waiting()]).toEqual([[100], [120], []]);
  });
});

describe('a bring-back from the account that does not end', () => {
  it('(f) not written: no note stays; the marks after it fail: the note stays; then all is right and nothing waits', async () => {
    const sync = await bringBackOnNewPhone();
    throwAt(/INTO workout_sessions/);
    await expect(sync.bringBackCopy()).rejects.toThrow(/full/);
    expect([db.count('workout_sessions'), await waiting()]).toEqual([0, []]);
    hit = (sql, p) => (/INTO meta/.test(sql) && p.includes('cloud_copy_detail') ? 'throw' : null);
    await expect(sync.bringBackCopy()).rejects.toThrow(/full/);
    expect([db.count('workout_sessions'), records(BENCH), await waiting()]).toEqual([1, [], ['*']]);
    hit = null;
    await drain();
    expect([records(BENCH), records(SQUAT)]).toEqual([[100], [120]]);
    expect((await sync.bringBackCopy()).ok).toBe(true);
    expect(await waiting()).toEqual([]);
  });
});

describe('the note of a rebuild', () => {
  it('a rebuild that fails 12 times is still kept, and the records are right when it works', async () => {
    await twoWorkouts();
    db.raw.run('DELETE FROM personal_records');
    throwAt(REBUILD);
    const { rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
    expect(await rebuildRecordsSoon([idOf(BENCH)])).toBe(false);
    for (let i = 1; i <= 12; i++) await drain(i);
    expect(await waiting()).toEqual([idOf(BENCH)]);
    hit = null;
    await drain(13);
    expect([records(BENCH), await waiting()]).toEqual([[100], []]);
  });

  it('a rebuild that ends beside a delete does not take the note of the delete away', async () => {
    const { w1 } = await twoWorkouts();
    const { rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
    let open: () => void = () => undefined;
    const gate = new Promise<void>((r) => (open = r));
    const beside = rebuildRecordsSoon([idOf(BENCH)], async (job) => {
      await job();
      await gate;
    });
    await vi.waitFor(async () => expect(await waiting()).toEqual([idOf(BENCH)]));
    throwAt(RECORD, 1);
    let n = 0;
    between = (sql) => {
      if (!/^DELETE FROM workout_sessions/.test(sql) || ++n !== 2) return null;
      open();
      return beside.then(() => undefined);
    };
    expect(await del(w1)).toEqual({ deleted: true, recordsCatchUp: true });
    expect([n, records(BENCH), await waiting()]).toEqual([2, [], [idOf(BENCH)]]);
    await drain();
    expect([records(BENCH), await waiting()]).toEqual([[90], []]);
  });

  it('the phone store does not write: the records of a delete are tried again at once', async () => {
    const { w1 } = await twoWorkouts();
    h.now.full = true;
    throwAt(RECORD, 1);
    expect(await del(w1)).toEqual({ deleted: true, recordsCatchUp: false });
    expect([db.count('workout_sessions'), records(BENCH)]).toEqual([1, [90]]);
  });

  it('(g) two rebuilds of one exercise at one time, the later one fails: its note stays', async () => {
    await twoWorkouts();
    const { rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
    let n = 0;
    hit = (sql) => (REBUILD.test(sql) && ++n > 2 ? 'throw' : null);
    await Promise.all([rebuildRecordsSoon([idOf(BENCH)]), rebuildRecordsSoon([idOf(BENCH)])]);
    expect(n).toBe(3);
    expect(await waiting()).toEqual([idOf(BENCH)]);
  });

  it('(h) a waiting rebuild is gone after one send and never comes back by itself', async () => {
    await twoWorkouts();
    db.raw.run('DELETE FROM personal_records');
    const { keepOutbox } = await import('@/lib/outbox');
    await keepOutbox('records-rebuild', 'all', { ids: ['*'] });
    expect(await drain()).toEqual({ sent: 1, left: 0 });
    expect([records(BENCH), await waiting()]).toEqual([[100], []]);
    expect(await drain()).toEqual({ sent: 0, left: 0 });
  });
});

describe('small steps', () => {
  /** The second write that matches throws. */
  const throwAtSecond = (re: RegExp): void => {
    let n = 0;
    hit = (sql) => (re.test(sql) && ++n === 2 ? 'throw' : null);
  };

  it('(i) a routine copy and a routine from a workout: all exercises, or no routine', async () => {
    const r = await import('@/tracker/db/routineRepo');
    const day = await r.createRoutine({ name: 'Push', dayType: 'push' });
    await r.addExerciseToRoutine(day, idOf(BENCH), { targetSets: 3, repRangeMin: 5, repRangeMax: 8 });
    await r.addExerciseToRoutine(day, idOf(SQUAT), { targetSets: 3, repRangeMin: 5, repRangeMax: 8 });
    const now = (): number[] => [db.count('plan_days'), db.count('plan_exercises')];
    const before = now();
    const items = [BENCH, SQUAT].map((name) => ({ exerciseId: idOf(name), workingSets: 3, rows: 3 }));
    const jobs = [() => r.duplicateRoutine(day), () => r.duplicateRoutineTo(day, null), () => r.createRoutineFromWorkout({ name: 'Mine', dayType: 'push', items })];
    for (const job of jobs) {
      throwAtSecond(/INSERT INTO plan_exercises/);
      await expect(job()).rejects.toThrow(/full/);
      expect(now()).toEqual(before);
    }
    hit = null;
    for (const job of jobs) await job();
    expect(now()).toEqual([before[0] + 3, before[1] + 6]);
  });

  it('(i) a new exercise from a link: with its type, or not there', async () => {
    const { exerciseIdsCreating } = await import('@/tracker/services/hevyImport');
    const before = db.count('exercises');
    const items = [{ title: 'Zebra Stance Hold', timed: true }];
    throwAt(/^UPDATE exercises SET log_type/);
    await expect(exerciseIdsCreating(items)).rejects.toThrow(/full/);
    expect(db.count('exercises')).toBe(before);
    hit = null;
    expect((await exerciseIdsCreating(items)).created).toBe(1);
    expect(db.all('SELECT log_type FROM exercises WHERE name = ?', ['Zebra Stance Hold'])).toEqual([{ log_type: 'time' }]);
  });

  it('(i) two new exercises from a link: both, or none', async () => {
    const { exerciseIdsCreating } = await import('@/tracker/services/hevyImport');
    const before = db.count('exercises');
    const items = ['Zebra Stance Hold', 'Yonder Stance Hold'].map((title) => ({ title, timed: true }));
    throwAtSecond(/^UPDATE exercises SET log_type/);
    await expect(exerciseIdsCreating(items)).rejects.toThrow(/full/);
    expect(db.count('exercises')).toBe(before);
    hit = null;
    const made = await exerciseIdsCreating(items);
    expect([made.created, made.ids.size, db.count('exercises')]).toEqual([2, 2, before + 2]);
    const guessed = db.all<{ value: string }>("SELECT value FROM meta WHERE value LIKE ?", [`%${made.ids.get(items[0].title)}%`]);
    expect(guessed).toHaveLength(1);
    expect(guessed[0].value).toContain(made.ids.get(items[1].title)!);
    expect((await exerciseIdsCreating(items)).created).toBe(0);
  });

  it('(i) the fill of an empty exercise list stops half way: 0 exercises, and the next start fills it', async () => {
    const all = db.count('exercises');
    db.raw.run('DELETE FROM plan_exercises');
    db.raw.run('DELETE FROM exercises');
    throwAtSecond(/INTO exercises/);
    await (await import('@/onboarding/store/onboardingStore')).useOnboarding.getState().start();
    expect(db.count('exercises')).toBe(0);
    await openAgain({ startup: false }); // the app's own start fills it
    await (await import('@/onboarding/store/onboardingStore')).useOnboarding.getState().start();
    expect(db.count('exercises')).toBe(all);
  });

  it('(j) the copy records are forgotten together or not at all', async () => {
    db.raw.run("INSERT INTO cloud_copy_queue (kind, item_id, data, edited_at) VALUES ('w', 'w-1', '{}', 1)");
    const { clearCopyTables } = await import('@/cloud/copyLocal');
    throwAt(/^DELETE FROM cloud_copy_state/);
    await expect(clearCopyTables()).rejects.toThrow(/full/);
    expect(db.count('cloud_copy_queue')).toBe(1);
    hit = null;
    await clearCopyTables();
    expect(db.count('cloud_copy_queue')).toBe(0);
  });

  it('(l) the first error comes out, also when the ROLLBACK throws too', async () => {
    const { inOneStep } = await import('@/db/oneStep');
    const exec = db.raw.exec.bind(db.raw);
    vi.spyOn(db.raw, 'exec').mockImplementation((sql: string) => {
      const r = exec(sql);
      if (sql === 'ROLLBACK') throw new Error('cannot rollback - no transaction is active');
      return r;
    });
    await expect(inOneStep(async () => Promise.reject(new Error(FULL)))).rejects.toThrow(/^database or disk is full$/);
    expect(await inOneStep(async () => 7)).toBe(7);
  });

  it('(m) no save waits for ever: a rebuild, an edit of a saved workout, then a save', async () => {
    const { w1 } = await twoWorkouts();
    const inTime = <T>(p: Promise<T>): Promise<T | 'waits'> => {
      let t: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<'waits'>((r) => {
        t = setTimeout(() => r('waits'), 5000);
      });
      return Promise.race([p, late]).finally(() => clearTimeout(t));
    };
    const { rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
    const { saveSessionEdits } = await import('@/tracker/db/sessionEdit');
    const { enqueueWrite } = await import('@/db/writeQueue');
    const { setMeta } = await import('@/db');
    const s = start('2026-09-01');
    expect(await inTime(rebuildRecordsSoon([idOf(BENCH)]))).not.toBe('waits');
    const sets = [{ exerciseId: idOf(BENCH), weightKg: 80, reps: 5, isWarmup: false }];
    expect(await inTime(saveSessionEdits(w1, { dateISO: '2026-09-01', dayType: 'push', notes: null, startedAt: s, endedAt: s + 1000, sets }))).toEqual({ reconciled: true });
    expect(await inTime(enqueueWrite(() => setMeta('test_save', '1')).then(() => 'saved'))).toBe('saved');
    expect(records(BENCH)).toEqual([80, 90]);
  });
});
