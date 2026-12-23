/**
 * R-1166 (openspec apple-watch-foundation, tasks 4.5, 4.6 and 4.8): the app's side of the Apple Watch link with a made-up
 * native part, the real store and real SQLite. A test that proves a scenario of the spec carries that scenario's title.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { PhoneState, SetAnswer, WatchSet } from '@/tracker/services/appleWatch/linkTypes';
import type { ActiveWorkoutState, DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';
import { MemIo } from '../../backup/memIo';
import { bootRealApp, type RealDb } from '../../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

// react-native, AsyncStorage and the file system share one stub module (vitest.config.ts): one stand-in for all of them.
const h = vi.hoisted(() => {
  const items = new Map<string, string>();
  const platform = { OS: 'ios' };
  const appListeners = new Set<(s: string) => void>();
  const scheduled: number[] = [];
  const fixed: Record<string, unknown> = {
    Platform: platform,
    AppState: {
      currentState: 'active',
      addEventListener: (_e: string, cb: (s: string) => void) => {
        appListeners.add(cb);
        return { remove: () => void appListeners.delete(cb) };
      },
    },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    documentDirectory: 'file:///docs/',
    cacheDirectory: 'file:///cache/',
    getInfoAsync: async () => ({ exists: false, size: 0 }),
    deleteAsync: async () => undefined,
    readDirectoryAsync: async () => [],
    getItem: async (k: string) => items.get(k) ?? null,
    setItem: async (k: string, v: string) => void items.set(k, v),
    removeItem: async (k: string) => void items.delete(k),
    getAllKeys: async () => [...items.keys()],
    multiRemove: async (keys: readonly string[]) => keys.forEach((k) => items.delete(k)),
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return { items, platform, appListeners, scheduled, stub: stub as Record<string, unknown> };
});
vi.mock('react-native', () => h.stub);
vi.mock('@react-native-async-storage/async-storage', () => h.stub);
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.57.0', extra: {} } } }));
vi.mock('@/tracker/services/workoutAlerts', async (orig) => ({
  ...(await orig<typeof import('@/tracker/services/workoutAlerts')>()),
  scheduleRestEnd: async (endsAt: number) => void h.scheduled.push(endsAt),
  cancelRestEnd: async () => undefined,
  cancelIphoneRestAlert: async () => undefined,
}));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));

const MIN = 60_000;
const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

/** The native part: its inbox lives on when the app ends. */
class FakeNative {
  inbox: WatchSet[] = [];
  published: PhoneState[] = [];
  answers: SetAnswer[] = [];
  /** At each answer: did the newest published rows still hold the set's row? */
  rowStillShown: boolean[] = [];
  private heard: (() => void) | null = null;

  linkOn = (): boolean => true;
  publish = (json: string): void => void this.published.push(JSON.parse(json) as PhoneState);
  // One watch: in the order they were logged, as Inbox.swift gives them.
  waitingSets = (): string => JSON.stringify([...this.inbox].sort((a, b) => a.n - b.n));
  settle = (json: string): void => {
    const a = JSON.parse(json) as SetAnswer;
    const set = this.inbox.find((s) => s.id === a.id);
    const rows = this.last()?.workout?.rows ?? [];
    this.rowStillShown.push(rows.some((r) => r.exKey === set?.exKey && r.setKey === set.setKey));
    this.answers.push(a);
    this.inbox = this.inbox.filter((s) => s.id !== a.id);
  };
  clearAll = (): void => {
    this.inbox = [];
  };
  addListener = (_event: string, cb: () => void): { remove: () => void } => {
    this.heard = cb;
    return { remove: () => void (this.heard = null) };
  };
  last = (): PhoneState | undefined => this.published[this.published.length - 1];
  tell = (): void => this.heard?.();
  send = (...sets: WatchSet[]): void => {
    this.inbox.push(...sets);
    this.tell();
  };
}

let db: RealDb;
let native: FakeNative;
let START = 0;
let bench = '';
let useWorkout: typeof import('@/tracker/store/activeWorkoutStore').useActiveWorkout;
let useTimer: typeof import('@/tracker/store/restTimerStore').useRestTimer;
let stop: () => void = () => undefined;

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({
    key: 'a',
    exerciseId: bench,
    name: 'Bench Press',
    muscleGroup: 'chest',
    equipment: 'barbell',
    previousSets: [],
    restSec: 90,
    logType: 'weight_reps',
    sets,
    ...o,
  }) as DraftExercise;
const watchSet = (setKey: string, p: Partial<WatchSet> = {}): WatchSet => ({
  id: `id-${setKey}`,
  n: 1,
  workout: START,
  exKey: 'a',
  setKey,
  label: `Bench Press, ${setKey}`,
  values: null,
  w: 62.5,
  r: 8,
  rpe: null,
  unit: 'kg',
  at: Date.now() - 20_000,
  ...p,
});

/** The real clock, also while a test holds the app's timers. */
const realTimeout = globalThis.setTimeout;

/** Let every waiting job, answer and listener run. */
async function idle(): Promise<void> {
  const { writeQueueIdle } = await import('@/db/writeQueue');
  for (let i = 0; i < 25; i += 1) {
    await writeQueueIdle();
    await new Promise<void>((r) => void realTimeout(() => r(), 0));
  }
}

/** The app starts: on a new phone, or again on this one. */
async function boot(existing?: RealDb): Promise<void> {
  db = await bootRealApp(existing ? { db: existing } : {});
  ({ useActiveWorkout: useWorkout } = await import('@/tracker/store/activeWorkoutStore'));
  ({ useRestTimer: useTimer } = await import('@/tracker/store/restTimerStore'));
  (await import('@/tracker/services/appleWatch/appleWatchNative')).setAppleWatchNativeForTest(native);
}

async function onboard(): Promise<void> {
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
}

/** As WorkoutPresenceHost does it, with the real step after a tick. */
async function startLink(): Promise<void> {
  const { startAppleWatchLink } = await import('@/tracker/services/appleWatch/appleWatchLink');
  const { afterTick } = await import('@/tracker/services/tickFollowUp');
  stop = startAppleWatchLink({ afterTick });
  await idle();
}

/** The app is ended and started again, with its saved workout read back. */
async function restart(): Promise<void> {
  stop();
  await idle();
  // An app that was ended writes no more: its write queue stands still for ever, so its own retry of a failed save
  // (after 2 seconds) never reaches the database of the new run.
  const { enqueueWrite } = await import('@/db/writeQueue');
  void enqueueWrite(() => new Promise<void>(() => undefined));
  vi.restoreAllMocks();
  await boot(db);
  await useWorkout.getState().hydrate();
  await startLink();
}

/** An open workout, on the screen and saved. */
async function openWorkout(exercises: DraftExercise[], p: Partial<ActiveWorkoutState> = {}): Promise<void> {
  useWorkout.setState({ active: true, hydrated: true, committing: false, startedAt: START, exercises, ...p });
  useWorkout.getState().setExerciseNote('a', '');
  await saveNow();
}

async function saveNow(): Promise<void> {
  const { flushDraft } = await import('@/tracker/store/activeWorkoutStore');
  await flushDraft();
  await idle();
}

/** The phone cannot save the open workout until the returned function is called. */
function breakSaves(match = 'activeWorkoutDraft'): () => void {
  const real = db.runAsync.bind(db);
  const spy = vi.spyOn(db, 'runAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
    if (sql.includes(match) || JSON.stringify(params).includes(match)) throw new Error('database or disk is full (code 13)');
    return real(sql, ...params);
  });
  return () => spy.mockRestore();
}

const rowNow = (setKey: string): DraftSet | undefined => useWorkout.getState().exercises[0]?.sets.find((s) => s.key === setKey);
const savedRow = (setKey: string): DraftSet | undefined => {
  const raw = db.all<{ value: string }>("SELECT value FROM meta WHERE key = 'activeWorkoutDraft'")[0]?.value;
  const draft = raw ? (JSON.parse(raw) as { exercises: DraftExercise[] }) : null;
  return draft?.exercises[0].sets.find((s) => s.key === setKey);
};
const kinds = (): string[] => native.answers.map((a) => a.a);

beforeEach(async () => {
  h.items.clear();
  h.appListeners.clear();
  h.scheduled.length = 0;
  h.platform.OS = 'ios';
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  // Under an hour: the forgotten-workout pause stays out of these tests.
  START = Date.now() - 50 * MIN;
  native = new FakeNative();
  await boot();
  await onboard();
});
afterEach(() => {
  stop();
  stop = () => undefined;
  useTimer.getState().skip();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('what the watch hears', () => {
  it('nothing before the saved workout is read back; then the settings and the rows', async () => {
    await startLink();
    expect(native.published).toEqual([]);
    await openWorkout([card([row('a1'), row('a2')])]);
    const state = native.last();
    expect(state?.workout?.id).toBe(START);
    expect(state?.workout?.rows.map((r) => r.setKey)).toEqual(['a1', 'a2']);
    expect(state?.settings).toEqual({ ringThroughDnd: false, openOnWatch: true, accent: '', unit: 'kg', askEffort: expect.any(Boolean) });
  });

  it('a setting changes with no rest running', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const { useRestAlertPrefs } = await import('@/tracker/store/restAlertPrefsStore');
    useRestAlertPrefs.getState().setRingThroughDnd(true);
    expect(native.last()?.settings.ringThroughDnd).toBe(true);
    expect(native.last()?.rest).toBeUndefined();
  });

  it('Finish says "saved", a workout thrown away says "discarded"', async () => {
    await openWorkout([card([row('a1', { weightKg: 60, reps: 8, done: true, doneAt: START + MIN })])]);
    await startLink();
    await useWorkout.getState().finish(null);
    expect(native.last()).toMatchObject({ ended: { id: START, how: 'saved' } });
    expect(native.last()?.workout).toBeUndefined();
    START += 1000;
    await openWorkout([card([row('a1')])]);
    await useWorkout.getState().discard();
    expect(native.last()?.ended).toEqual({ id: START, how: 'discarded' });
  });

  it('Android starts nothing', async () => {
    h.platform.OS = 'android';
    await openWorkout([card([row('a1')])]);
    await startLink();
    native.send(watchSet('a1'));
    await idle();
    expect(native.published).toEqual([]);
    expect(native.answers).toEqual([]);
    expect(rowNow('a1')?.done).toBe(false);
    expect(db.tables().filter((t) => t.startsWith('watch_'))).toEqual([]);
  });
});

describe('a set is ticked one time, and answered only after the save', () => {
  it('late set, workout still open', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const at = Date.now() - 25 * MIN;
    native.send(watchSet('a1', { at, rpe: 8 }));
    await idle();
    expect(rowNow('a1')).toMatchObject({ done: true, doneAt: at, weightKg: 62.5, reps: 8, rpe: 8 });
    expect(savedRow('a1')).toMatchObject({ done: true, doneAt: at, weightKg: 62.5, reps: 8 });
    expect(kinds()).toEqual(['saved']);
    expect(useTimer.getState().endsAt).toBeNull();
    // The rows without this set go to the watch before the answer.
    expect(native.rowStillShown).toEqual([false]);
  });

  it('the app dies between the tick and the answer', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    breakSaves('INSERT INTO watch_sets');
    native.send(watchSet('a1'));
    await idle();
    expect(savedRow('a1')?.done).toBe(true);
    expect(native.answers).toEqual([]);
    await restart();
    expect(kinds()).toEqual(['already']);
    expect(rowNow('a1')).toMatchObject({ done: true, weightKg: 62.5, reps: 8 });
    expect(db.count('watch_sets')).toBe(1);
  });

  it('the save fails', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    breakSaves();
    const set = watchSet('a1');
    native.send(set);
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(savedRow('a1')?.done).toBe(false);
    native.tell();
    await idle();
    expect(native.answers).toEqual([]);
    expect(native.inbox).toHaveLength(1);
    await restart();
    expect(rowNow('a1')).toMatchObject({ done: true, doneAt: set.at, weightKg: 62.5, reps: 8 });
    expect(savedRow('a1')?.done).toBe(true);
    expect(rowNow('a2')?.done).toBe(false);
    expect(kinds()).toEqual(['saved']);
  });

  it('the save works later: the answer goes out by itself', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const repair = breakSaves();
    native.send(watchSet('a1'));
    await idle();
    expect(native.answers).toEqual([]);
    repair();
    await saveNow();
    expect(kinds()).toEqual(['saved']);
  });

  it('unticked on the phone while the save fails: never ticked a second time', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const repair = breakSaves();
    native.send(watchSet('a1'));
    await idle();
    useWorkout.getState().toggleDone('a', 'a1');
    native.tell();
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(native.answers).toEqual([]);
    repair();
    await saveNow();
    expect(rowNow('a1')?.done).toBe(false);
    expect(kinds()).toEqual(['saved']);
  });

  it('an older tick in the saved workout is no proof for the newer one', async () => {
    const old = START + 5 * MIN;
    await openWorkout([card([row('a1', { weightKg: 60, reps: 8, done: true, doneAt: old })])]);
    await startLink();
    const repair = breakSaves();
    useWorkout.getState().toggleDone('a', 'a1');
    native.send(watchSet('a1'));
    await idle();
    // Ticked with the watch's numbers on the screen; the database still holds 60 kg × 8.
    expect(rowNow('a1')).toMatchObject({ done: true, weightKg: 62.5 });
    expect(savedRow('a1')).toMatchObject({ done: true, weightKg: 60 });
    expect(native.answers).toEqual([]);
    repair();
    await saveNow();
    expect(savedRow('a1')).toMatchObject({ done: true, weightKg: 62.5 });
    expect(kinds()).toEqual(['saved']);
  });

  it('a set that waits for its save and the cloud copy never wake each other without end', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const { enqueueWrite, onWriteDone } = await import('@/db/writeQueue');
    let jobs = 0;
    let own = 0;
    // As cloud/copySync.ts: after someone else's save, one job of its own.
    const off = onWriteDone(() => {
      if (own > 0) {
        own -= 1;
        return;
      }
      if (jobs >= 60) return;
      jobs += 1;
      void enqueueWrite(async () => void (own += 1));
    });
    breakSaves();
    native.send(watchSet('a1'));
    await idle();
    await idle();
    off();
    expect(native.answers).toEqual([]);
    expect(jobs).toBeLessThan(15);
  });

  it('the member unticks a watch set', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const set = watchSet('a1');
    native.send(set);
    await idle();
    useWorkout.getState().toggleDone('a', 'a1');
    await idle();
    native.send(set);
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(kinds()).toEqual(['saved', 'saved']);
  });

  it('timed set: its own seconds, over a number typed on the phone', async () => {
    await openWorkout([card([row('a1', { durationSec: 45 })], { logType: 'time' })]);
    await startLink();
    native.send(watchSet('a1', { w: null, r: null, values: '0|0|60|', rpe: 7 }));
    await idle();
    expect(rowNow('a1')).toMatchObject({ done: true, durationSec: 60, rpe: 7 });
    expect(kinds()).toEqual(['saved']);
  });

  it('row already ticked with other numbers', async () => {
    await openWorkout([card([row('a1', { weightKg: 60, reps: 8, done: true, doneAt: START + MIN })])]);
    await startLink();
    native.send(watchSet('a1'));
    await idle();
    expect(rowNow('a1')).toMatchObject({ weightKg: 60, doneAt: START + MIN });
    expect(native.answers).toMatchObject([{ a: 'differs', w: 60, r: 8, unit: 'kg' }]);
  });
});

describe('a set that must wait', () => {
  it('the saved workout cannot be read at start', async () => {
    await openWorkout([card([row('a1')])]);
    stop();
    await boot(db);
    const real = db.getFirstAsync.bind(db);
    const spy = vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (JSON.stringify(params).includes('activeWorkoutDraft')) throw new Error('disk I/O error');
      return real(sql, ...params) as never;
    });
    await useWorkout.getState().hydrate();
    native.inbox = [watchSet('a1')];
    await startLink();
    expect(useWorkout.getState().active).toBe(false);
    expect(native.answers).toEqual([]);
    // Readable again, but the app did not bring the workout back in this run: still no answer.
    spy.mockRestore();
    native.tell();
    await idle();
    expect(native.answers).toEqual([]);
    await restart();
    expect(rowNow('a1')?.done).toBe(true);
    expect(kinds()).toEqual(['saved']);
  });

  it('the phone is correcting an old workout', async () => {
    const edited = [card([row('a1', { weightKg: 50, reps: 5 })])];
    await startLink();
    useWorkout.setState({ active: true, hydrated: true, startedAt: START, editingSessionId: 'old', exercises: edited });
    native.send(watchSet('a1'));
    await idle();
    expect(native.answers).toEqual([]);
    expect(useWorkout.getState().exercises).toBe(edited);
    // The edit ends: the set is handled.
    useWorkout.setState({ active: false, startedAt: null, editingSessionId: null, exercises: [] });
    await idle();
    expect(kinds()).toEqual(['noWorkout']);
  });

  it('Finish is still saving: the set waits, and is handled when that ends', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    useWorkout.setState({ committing: true });
    native.send(watchSet('a1'));
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(native.answers).toEqual([]);
    useWorkout.setState({ committing: false });
    await idle();
    expect(kinds()).toEqual(['saved']);
  });
});

describe('what wakes a set that waits', () => {
  it('the app comes to the front', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    // It came while nobody told the app.
    native.inbox = [watchSet('a1')];
    await idle();
    expect(native.answers).toEqual([]);
    for (const cb of [...h.appListeners]) cb('active');
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(kinds()).toEqual(['saved']);
  });

  it('15 seconds after a failed read, and not before', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const real = db.getFirstAsync.bind(db);
    const spy = vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM watch_sets')) throw new Error('disk I/O error');
      return real(sql, ...params) as never;
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    native.send(watchSet('a1'));
    await idle();
    spy.mockRestore();
    vi.advanceTimersByTime(14_999);
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(native.answers).toEqual([]);
    vi.advanceTimersByTime(1);
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(kinds()).toEqual(['saved']);
  });

  it('an answer that could not be handed over goes out with the next set', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const settle = native.settle;
    native.settle = () => {
      throw new Error('disk full');
    };
    native.send(watchSet('a1', { n: 1 }));
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(native.answers).toEqual([]);
    native.settle = settle;
    native.send(watchSet('a2', { n: 2, at: Date.now() - 5000 }));
    await idle();
    expect(native.answers.map((a) => [a.id, a.a])).toEqual([
      ['id-a1', 'saved'],
      ['id-a2', 'saved'],
    ]);
    expect(db.count('watch_sets')).toBe(2);
  });
});

describe('the rest', () => {
  it('a rest he started by button after Done stays his, running and over', async () => {
    await openWorkout([card([row('a1'), row('a2'), row('a3')])]);
    await startLink();
    const at = Date.now() - 20_000;
    useTimer.getState().start(120);
    const own = useTimer.getState().endsAt;
    native.send(watchSet('a1', { at }));
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(useTimer.getState().endsAt).toBe(own);
    expect(h.scheduled).toEqual([own]);
    // The late tick is not linked to the next rest he starts: unticking that set would stop it.
    useTimer.getState().start(60);
    expect(useTimer.getState().source).toBeNull();
    // The same with a rest that is over: its count goes on.
    useTimer.getState().skip();
    h.scheduled.length = 0;
    const over = Date.now() - 1000;
    useTimer.setState({ endsAt: null, source: null, startedAt: at + 10_000, overFrom: over });
    native.send(watchSet('a2', { at: at + 1000 }));
    await idle();
    expect(rowNow('a2')?.done).toBe(true);
    expect(useTimer.getState()).toMatchObject({ endsAt: null, overFrom: over });
    expect(h.scheduled).toEqual([]);
  });

  it('set within 10 minutes starts the rest from Done', async () => {
    await openWorkout([card([row('a1'), row('a2'), row('a3')])]);
    await startLink();
    const at = Date.now() - 20_000;
    native.send(watchSet('a1', { at }));
    await idle();
    expect(useTimer.getState().endsAt).toBe(at + 90_000);
    useTimer.getState().skip();
    h.scheduled.length = 0;
    // Another set, 100 seconds after its Done: its 90 seconds are over. It is the newest one ticked.
    useWorkout.setState({ exercises: [card([row('a1'), row('a2'), row('a3')])] });
    native.send(watchSet('a2', { at: Date.now() - 100_000 }));
    await idle();
    expect(rowNow('a2')?.done).toBe(true);
    expect(useTimer.getState().endsAt).toBeNull();
    expect(h.scheduled).toEqual([]);
  });

  it('several late sets together', async () => {
    await openWorkout([card([row('a1'), row('a2'), row('a3'), row('a4')])]);
    await startLink();
    const now = Date.now();
    native.send(
      watchSet('a3', { n: 3, at: now - 10_000 }),
      watchSet('a1', { n: 1, at: now - 60_000 }),
      watchSet('a2', { n: 2, at: now - 35_000 }),
    );
    await idle();
    expect(native.answers.map((a) => a.id)).toEqual(['id-a1', 'id-a2', 'id-a3']);
    expect(['a1', 'a2', 'a3'].map((k) => rowNow(k)?.doneAt)).toEqual([now - 60_000, now - 35_000, now - 10_000]);
    expect(h.scheduled).toEqual([now - 10_000 + 90_000]);
  });

  it('a late set leaves the running rest alone', async () => {
    const now = Date.now();
    await openWorkout([card([row('a1'), row('a2'), row('a3', { weightKg: 60, reps: 8, done: true, doneAt: now - 30_000 }), row('a4')])]);
    await startLink();
    const rest = { endsAt: now + 60_000, startedAt: now - 30_000, durationSec: 90, source: { exKey: 'a', setKey: 'a3' } };
    useTimer.setState(rest);
    native.send(watchSet('a2', { at: now - 5 * MIN }));
    await idle();
    expect(rowNow('a2')?.done).toBe(true);
    expect(useTimer.getState()).toMatchObject(rest);
    expect(h.scheduled).toEqual([]);
    // Also the count of a rest that is over.
    useTimer.setState({ endsAt: null, source: null, overFrom: now - 5000 });
    native.send(watchSet('a1', { at: now - 8 * MIN }));
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(useTimer.getState().overFrom).toBe(now - 5000);
  });
});

describe('the set belongs to its own workout', () => {
  it('ticked on the phone, finished, then the watch copy arrives; a row left out is kept', async () => {
    await openWorkout([card([row('a1', { weightKg: 62.5, reps: 8, done: true, doneAt: START + MIN }), row('a2')])]);
    await startLink();
    const id = await useWorkout.getState().finish(null);
    await idle();
    native.send(watchSet('a1', { n: 1 }), watchSet('a2', { n: 2 }));
    await idle();
    expect(kinds()).toEqual(['already', 'kept']);
    expect(db.count('set_entries', `session_id = '${id}'`)).toBe(1);
  });

  it('the last number typed before "Save them" is known after Finish', async () => {
    await openWorkout([card([row('a1', { weightKg: 60, reps: 5, done: true, doneAt: START + MIN }), row('a2')])]);
    await startLink();
    useWorkout.getState().updateSet('a', 'a2', { weightKg: 62.5, reps: 8 });
    await useWorkout.getState().finish(null, { keepUnticked: true });
    await idle();
    native.send(watchSet('a2'));
    await idle();
    expect(kinds()).toEqual(['already']);
  });

  it('left out at Finish, then one set added by editing: "kept", never "already"', async () => {
    await openWorkout([card([row('a1', { weightKg: 60, reps: 5, done: true, doneAt: START + MIN }), row('a2', { weightKg: 62.5, reps: 8 })])]);
    await startLink();
    const id = await useWorkout.getState().finish(null);
    const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
    await addSetsWithMeta(id!, [{ exerciseId: bench, weightKg: 50, reps: 12, isWarmup: false }]);
    expect(db.count('set_entries', `session_id = '${id}'`)).toBe(2);
    native.send(watchSet('a2'));
    await idle();
    expect(kinds()).toEqual(['kept']);
    expect(db.count('set_entries', `session_id = '${id}'`)).toBe(2);
  });

  it('thrown away between the tick and the answer: "noWorkout"', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const repair = breakSaves();
    native.send(watchSet('a1'));
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(native.answers).toEqual([]);
    repair();
    await useWorkout.getState().discard();
    await idle();
    expect(kinds()).toEqual(['noWorkout']);
    expect(useWorkout.getState().active).toBe(false);
    expect(savedRow('a1')).toBeUndefined();
    expect(db.count('workout_sessions')).toBe(0);
  });

  it('a new workout whose first save is on its way: the set waits for that save', async () => {
    await startLink();
    useWorkout.setState({ active: true, hydrated: true, committing: false, startedAt: START, exercises: [card([row('a1')])] });
    native.send(watchSet('a1'));
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(native.answers).toEqual([]);
    useWorkout.getState().setExerciseNote('a', '');
    await saveNow();
    expect(rowNow('a1')?.done).toBe(true);
    expect(kinds()).toEqual(['saved']);
  });

  it('the database is emptied while the app still holds the workout: nothing comes back', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const { eraseAllData } = await import('@/onboarding/db/dataActions');
    await eraseAllData();
    expect(useWorkout.getState().active).toBe(true);
    native.send(watchSet('a1'));
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(native.answers).toEqual([]);
    expect(savedRow('a1')).toBeUndefined();
    expect([db.count('watch_sets'), db.count('watch_workouts')]).toEqual([0, 0]);
    // As the erase ends: the workout leaves the app too.
    await useWorkout.getState().discard();
    await idle();
    expect(kinds()).toEqual(['noWorkout']);
    expect(savedRow('a1')).toBeUndefined();
  });

  it('Finish between the tick and the answer: "saved", one time', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const ticked = new Promise<void>((resolve) => {
      const off = useWorkout.subscribe((s) => {
        if (s.exercises[0]?.sets[0].done !== true) return;
        off();
        resolve();
      });
    });
    native.send(watchSet('a1'));
    await ticked;
    const id = await useWorkout.getState().finish(null);
    await idle();
    expect(kinds()).toEqual(['saved']);
    expect(db.count('set_entries', `session_id = '${id}'`)).toBe(1);
  });

  it('signed out while sets wait; still works: sign out', async () => {
    // The link knows no account: another workout on this phone never gets the set.
    const other = START;
    await openWorkout([card([row('a1')])]);
    await startLink();
    native.send(watchSet('a1', { workout: other - 30 * MIN }));
    await idle();
    expect(kinds()).toEqual(['noWorkout']);
    expect(rowNow('a1')?.done).toBe(false);
    native.send(watchSet('a1', { id: 'id-2' }));
    await idle();
    expect(kinds()).toEqual(['noWorkout', 'saved']);
    expect(rowNow('a1')?.done).toBe(true);
  });

  it('erase, then a late set of the old member', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    native.send(watchSet('a1'));
    await idle();
    const { eraseAllData } = await import('@/onboarding/db/dataActions');
    await eraseAllData();
    await useWorkout.getState().discard();
    await idle();
    expect(db.count('watch_sets')).toBe(0);
    native.answers = [];
    // The same set, and one the phone never saw.
    native.send(watchSet('a1'), watchSet('a2', { n: 2 }));
    await idle();
    expect(kinds()).toEqual(['noWorkout', 'noWorkout']);
    expect(db.count('workout_sessions')).toBe(0);
    expect(useWorkout.getState().active).toBe(false);
  });
});

describe('a backup restored on a new phone, then the watch sends an old set again', () => {
  it('finished workout: "kept", and the workout keeps its number of sets', async () => {
    await openWorkout([card([row('a1', { weightKg: 62.5, reps: 8, done: true, doneAt: START + MIN })])]);
    await useWorkout.getState().finish(null);
    await idle();
    const { deviceSettingsIo } = await import('@/backup/backupSettings');
    const { saveBackupZip } = await import('@/backup/backupSave');
    const io = new MemIo();
    const saved = await saveBackupZip(io, { app: 'MettleUp', appVersion: '0.57.0', units: 'metric', settings: await deviceSettingsIo.read(), now: new Date() });
    if (saved.kind !== 'saved') throw new Error(`not saved: ${saved.kind}`);
    const zip = io.files.get(saved.uri)!;

    h.items.clear();
    await boot();
    const ioB = new MemIo();
    ioB.put('file:///cache/picked.zip', zip);
    const { openBackup } = await import('@/backup/backupOpen');
    const { restoreBackup } = await import('@/backup/backupRestore');
    const settingsB = (await import('@/backup/backupSettings')).deviceSettingsIo;
    const opened = await openBackup(ioB, 'file:///cache/picked.zip');
    if (!opened.ok) throw new Error(opened.why);
    expect((await restoreBackup(ioB, opened.backup, 'replace', { settings: settingsB })).kind).toBe('restored');
    expect([db.count('workout_sessions'), db.count('set_entries')]).toEqual([1, 1]);

    await useWorkout.getState().hydrate();
    await startLink();
    expect([db.count('watch_sets'), db.count('watch_workouts')]).toEqual([0, 0]);
    native.send(watchSet('a1'));
    await idle();
    expect(kinds()).toEqual(['kept']);
    expect([db.count('workout_sessions'), db.count('set_entries')]).toEqual([1, 1]);
  });

  it('open workout with the row ticked: "already"', async () => {
    await openWorkout([card([row('a1', { weightKg: 62.5, reps: 8, done: true, doneAt: START + MIN }), row('a2')])]);
    const draft = db.all<{ value: string }>("SELECT value FROM meta WHERE key = 'activeWorkoutDraft'")[0].value;
    await boot();
    await onboard();
    db.raw.run("INSERT INTO meta(key, value) VALUES('activeWorkoutDraft', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [draft]);
    await useWorkout.getState().hydrate();
    await startLink();
    native.send(watchSet('a1'));
    await idle();
    expect(kinds()).toEqual(['already']);
    expect(useWorkout.getState().exercises[0].sets.map((s) => s.done)).toEqual([true, false]);
  });
});

describe('two files that must agree', () => {
  it("the draft key of the link equals the store's", async () => {
    const { DRAFT_KEY } = await import('@/tracker/services/appleWatch/watchSetsRepo');
    const src = readFileSync(join(__dirname, '..', '..', '..', 'src/tracker/store/activeWorkoutStore.ts'), 'utf8');
    expect(/const DRAFT_KEY = '([^']+)'/.exec(src)?.[1]).toBe(DRAFT_KEY);
  });

  it('WorkoutPresenceHost starts the link after the cards and stops it', () => {
    const host = readFileSync(join(__dirname, '..', '..', '..', 'src/tracker/components/WorkoutPresenceHost.tsx'), 'utf8');
    expect(host).toMatch(/stop = startWorkoutPresence\(\);[\s\S]{0,200}const stopAppleWatch = startAppleWatchLink\(\{ afterTick \}\);/);
    expect(host).toContain('stopAppleWatch();');
  });
});
