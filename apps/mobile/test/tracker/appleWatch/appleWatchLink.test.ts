/**
 * R-1166 (openspec apple-watch-foundation, tasks 4.5, 4.6 and 4.8): the app's side of the Apple Watch link with a made-up
 * native part, the real store and real SQLite. A test that proves a scenario of the spec carries that scenario's title.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { PhoneState, RestAsk, SetAnswer, WatchSet } from '@/tracker/services/appleWatch/linkTypes';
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
// For a real sign-out: no Google and no server in this build.
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: () => undefined, signOut: async () => undefined },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => {
    throw new Error('no server in this test');
  },
  hasSupabase: () => false,
}));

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
  heard: (() => void) | null = null;
  /** The newest rest button; it stays, as in the native engine. */
  button: RestAsk | null = null;
  /** How often the app asked for it. */
  buttonReads = 0;
  /** What Apple says about the watch app. */
  info: Record<string, boolean> = { active: true, paired: true, installed: true, reachable: false };

  linkOn = (): boolean => true;
  watchInfo = (): Record<string, boolean> => ({ ...this.info });
  publish = (json: string): void => void this.published.push(JSON.parse(json) as PhoneState);
  // As the test put them in: Inbox.swift gives the order, and a wrong order in the app must show.
  waitingSets = (): string => JSON.stringify(this.inbox);
  settle = (json: string): void => {
    const a = JSON.parse(json) as SetAnswer;
    const set = this.inbox.find((s) => s.id === a.id);
    const rows = this.last()?.workout?.rows ?? [];
    this.rowStillShown.push(rows.some((r) => r.exKey === set?.exKey && r.setKey === set.setKey));
    this.answers.push(a);
    this.inbox = this.inbox.filter((s) => s.id !== a.id);
  };
  restAsk = (): string | null => {
    this.buttonReads += 1;
    return this.button ? JSON.stringify(this.button) : null;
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
  const { afterTick, restartRest } = await import('@/tracker/services/tickFollowUp');
  stop = startAppleWatchLink({ afterTick, restartRest });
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

  it('a row with numbers tells the watch what changes it (R-1167)', async () => {
    const previousSets = [
      { weightKg: 60, reps: 8 },
      { weightKg: 60, reps: 8 },
    ];
    await openWorkout([card([row('a1'), row('a2')], { previousSets, prevTyped: true })]);
    await startLink();
    const rows = native.last()?.workout?.rows ?? [];
    expect(rows.map((r) => [r.setKey, r.w, r.open])).toEqual([
      ['a1', 60, false],
      ['a2', 60, false],
    ]);
    expect(rows[0].from).toBeUndefined();
    expect(rows[1].from).toMatchObject({ setKey: 'a1', carry: { w: 60, r: 8 } });
  });

  it('a setting changes with no rest running', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const { useRestAlertPrefs } = await import('@/tracker/store/restAlertPrefsStore');
    useRestAlertPrefs.getState().setRingThroughDnd(true);
    expect(native.last()?.settings.ringThroughDnd).toBe(true);
    expect(native.last()?.rest).toBeUndefined();
  });

  it("the gym's colour goes to the watch, and none after he left the gym", async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    // After the boot: the same copies of these files as the link has.
    const { appliedBrand, appliedBrandPalette, applyBrandToTokens } = await import('@/theme/brandTokens');
    const { watchAccent } = await import('@/tracker/services/restCard');
    const { useRestAlertPrefs } = await import('@/tracker/store/restAlertPrefsStore');
    applyBrandToTokens({ accent: '#1DB954', bg: null, logoUrl: null, heading: 'normal', updatedAt: null });
    useRestAlertPrefs.getState().setRingThroughDnd(true);
    const accent = native.last()?.settings.accent;
    expect(accent).toBe(watchAccent(appliedBrand(), appliedBrandPalette()));
    expect(accent).toMatch(/^#[0-9A-F]{6}$/);
    applyBrandToTokens(null);
    useRestAlertPrefs.getState().setRingThroughDnd(false);
    expect(native.last()?.settings.accent).toBe('');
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

  it('an iPhone with the link off starts nothing: no table, no listener, no timer', async () => {
    native.linkOn = () => false;
    await openWorkout([card([row('a1')])]);
    await import('@/tracker/services/tickFollowUp');
    await import('@/tracker/services/appleWatch/appleWatchLink');
    const listeners = h.appListeners.size;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await startLink();
    native.inbox = [watchSet('a1')];
    const now = Date.now();
    native.button = { id: 'b', startedAt: now, endsAt: now + 105_000, at: now };
    useTimer.setState({ endsAt: now + 90_000, startedAt: now, durationSec: 90 });
    await idle();
    expect(native.buttonReads).toBe(0);
    expect(useTimer.getState().endsAt).toBe(now + 90_000);
    expect(native.heard).toBeNull();
    expect(h.appListeners.size).toBe(listeners);
    expect(vi.getTimerCount()).toBe(0);
    useWorkout.getState().updateSet('a', 'a1', { reps: 5 });
    await idle();
    expect(native.published).toEqual([]);
    expect(native.answers).toEqual([]);
    expect(db.tables().filter((t) => t.startsWith('watch_'))).toEqual([]);
  });
});

describe('no watch app on this iPhone', () => {
  const noted = (): string[] =>
    db.all<{ rows: string }>('SELECT "rows" AS "rows" FROM watch_workouts').flatMap((r) => (JSON.parse(r.rows) as { setKey: string }[]).map((x) => x.setKey));

  it.each(['Apple says that it is installed', 'the app comes to the front'])('nothing is sent or noted; %s in the middle of a workout: the link starts by itself', async (how) => {
    native.info.installed = false;
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    useWorkout.getState().updateSet('a', 'a1', { reps: 5 });
    await saveNow();
    expect(native.published).toEqual([]);
    expect(noted()).toEqual([]);
    native.info.installed = true;
    if (how.startsWith('Apple')) native.tell();
    else for (const cb of [...h.appListeners]) cb('active');
    await idle();
    expect(native.last()?.workout?.id).toBe(START);
    expect(noted()).toEqual(['a1', 'a2']);
  });

  it('Apple has not answered yet: the link works', async () => {
    native.info = { active: false };
    await openWorkout([card([row('a1')])]);
    await startLink();
    expect(native.last()?.workout?.id).toBe(START);
    expect(noted()).toEqual(['a1']);
  });

  it('a set that waits is handled all the same, and the newest rows go out before its answer', async () => {
    native.info.installed = false;
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    native.send(watchSet('a1'));
    await idle();
    expect(savedRow('a1')).toMatchObject({ done: true, weightKg: 62.5, reps: 8 });
    expect(kinds()).toEqual(['saved']);
    expect(native.last()?.workout?.rows.map((r) => r.setKey)).toEqual(['a2']);
    expect(native.rowStillShown).toEqual([false]);
  });

  it('an old note of the rows is no proof after Finish: "kept", never "already"', async () => {
    await openWorkout([
      card([row('a1', { weightKg: 62.5, reps: 8, done: true, doneAt: START + MIN }), row('a2', { weightKg: 60, reps: 5, done: true, doneAt: START + 2 * MIN })]),
    ]);
    await startLink();
    expect(noted()).toEqual(['a1', 'a2']);
    native.info.installed = false;
    useWorkout.getState().toggleDone('a', 'a1');
    await idle();
    const id = await useWorkout.getState().finish(null);
    await idle();
    expect(db.count('set_entries', `session_id = '${id}'`)).toBe(1);
    native.send(watchSet('a1'));
    await idle();
    expect(kinds()).toEqual(['kept']);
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

  it('the unit setting is not read back yet: the set waits until it is', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const { useSettings } = await import('@/store/settingsStore');
    const spy = vi.spyOn(useSettings.persist, 'hasHydrated').mockReturnValue(false);
    native.send(watchSet('a1'));
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    expect(native.answers).toEqual([]);
    spy.mockRestore();
    await useSettings.persist.rehydrate();
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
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

  it('15 seconds after the inbox itself could not be read, and not before', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const read = native.waitingSets;
    native.waitingSets = () => {
      throw new Error('the file could not be read');
    };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    native.send(watchSet('a1'));
    await idle();
    native.waitingSets = read;
    vi.advanceTimersByTime(14_999);
    await idle();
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
      watchSet('a1', { n: 1, at: now - 60_000 }),
      watchSet('a2', { n: 2, at: now - 35_000 }),
      watchSet('a3', { n: 3, at: now - 10_000 }),
    );
    await idle();
    expect(native.answers.map((a) => a.id)).toEqual(['id-a1', 'id-a2', 'id-a3']);
    expect(['a1', 'a2', 'a3'].map((k) => rowNow(k)?.doneAt)).toEqual([now - 60_000, now - 35_000, now - 10_000]);
    expect(h.scheduled).toEqual([now - 10_000 + 90_000]);
  });

  it('sets of two watches: handled in the order of the native inbox', async () => {
    await openWorkout([card([row('a1'), row('a2'), row('a3'), row('a4')])]);
    await startLink();
    const now = Date.now();
    // Watch by watch: each counts its own `n`.
    native.send(
      watchSet('a1', { n: 7, at: now - 60_000 }),
      watchSet('a2', { n: 8, at: now - 35_000 }),
      watchSet('a3', { n: 1, at: now - 50_000 }),
    );
    await idle();
    expect(native.answers.map((a) => a.id)).toEqual(['id-a1', 'id-a2', 'id-a3']);
  });

  it('a newer set that is not ticked does not hold back the rest', async () => {
    await openWorkout([card([row('a1'), row('a2'), row('a3')])]);
    await startLink();
    const at = Date.now() - 20_000;
    // Its row was removed on the phone.
    native.send(watchSet('a1', { n: 1, at }), watchSet('gone', { n: 2, at: at + 5000 }));
    await idle();
    expect(kinds()).toEqual(['saved', 'kept']);
    expect(useTimer.getState().endsAt).toBe(at + 90_000);
    useTimer.getState().skip();
    native.answers = [];
    // A second copy of the same row, with other numbers.
    native.send(watchSet('a2', { n: 3, at: at + 6000 }), watchSet('a2', { id: 'id-copy', n: 4, r: 9, at: at + 10_000 }));
    await idle();
    expect(kinds()).toEqual(['saved', 'differs']);
    expect(useTimer.getState().endsAt).toBe(at + 6000 + 90_000);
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

describe('the rest buttons of the watch (R-1167)', () => {
  it('a rest button that arrives with its set: +15s in ONE message, one time', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const at = Date.now() - 20_000;
    native.button = { id: 'plus', startedAt: at + 300, endsAt: at + 105_000, at: at + 5000 };
    native.send(watchSet('a1', { at }));
    await idle();
    expect(rowNow('a1')?.done).toBe(true);
    expect(kinds()).toEqual(['saved']);
    expect(useTimer.getState().endsAt).toBe(at + 105_000);
    expect(native.last()?.rest).toMatchObject({ startedAt: at, endsAt: at + 105_000 });
    // The rest alert moves with it.
    expect(h.scheduled).toEqual([at + 90_000, at + 105_000]);
    // He takes 15 seconds off on the phone; the watch repeats its old button.
    useTimer.getState().addSec(-15);
    native.tell();
    await idle();
    expect(useTimer.getState().endsAt).toBe(at + 90_000);
  });

  it('a set and its orange line in ONE message: the set is ticked and no rest runs', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const at = Date.now() - 20_000;
    native.button = { id: 'end', startedAt: at, endsAt: at + 10_000, at: at + 10_000 };
    native.send(watchSet('a1', { at }));
    await idle();
    expect(savedRow('a1')?.done).toBe(true);
    expect(kinds()).toEqual(['saved']);
    // Its rest did start, and was ended.
    expect(h.scheduled).toEqual([at + 90_000]);
    expect(useTimer.getState().endsAt).toBeNull();
    expect(native.last()?.rest).toBeUndefined();
  });

  it('the set must wait for its workout: its orange line waits with it', async () => {
    await startLink();
    useWorkout.setState({ active: true, hydrated: true, committing: false, startedAt: START, exercises: [card([row('a1'), row('a2')])] });
    const at = Date.now() - 20_000;
    native.button = { id: 'end', startedAt: at, endsAt: at + 10_000, at: at + 10_000 };
    native.send(watchSet('a1', { at }));
    await idle();
    expect(rowNow('a1')?.done).toBe(false);
    useWorkout.getState().setExerciseNote('a', '');
    await saveNow();
    expect(rowNow('a1')?.done).toBe(true);
    expect(h.scheduled).toEqual([at + 90_000]);
    expect(useTimer.getState().endsAt).toBeNull();
  });

  it('a button with no rest yet counts as soon as that rest starts, with no new message', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    const at = Date.now() - 5000;
    native.button = { id: 'plus', startedAt: at, endsAt: at + 75_000, at: at + 4000 };
    native.tell();
    await idle();
    expect(useTimer.getState().endsAt).toBeNull();
    expect(native.last()?.restHeard).toBeUndefined();
    useTimer.getState().start(60, null, null, at);
    await idle();
    expect(useTimer.getState().endsAt).toBe(at + 75_000);
    expect(h.scheduled).toEqual([at + 60_000, at + 75_000]);
    expect(native.last()?.restHeard).toBe('plus');
  });

  it('the phone says which button it heard, also when nothing changed, and never "heard" with the old rest', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const at = Date.now() - 20_000;
    native.send(watchSet('a1', { at }));
    await idle();
    expect(native.last()).toMatchObject({ rest: { startedAt: at, endsAt: at + 90_000 } });
    expect(native.last()?.restHeard).toBeUndefined();
    native.published = [];
    native.button = { id: 'plus', startedAt: at, endsAt: at + 105_000, at: at + 19_000 };
    native.tell();
    await idle();
    const heard = native.published.filter((s) => s.restHeard === 'plus');
    expect(heard.length).toBeGreaterThan(0);
    expect(heard.map((s) => s.rest?.endsAt)).toEqual(heard.map(() => at + 105_000));
    // A button for a rest that is long over changes nothing here; the watch must still hear that it was heard.
    native.button = { id: 'old', startedAt: at - 200_000, endsAt: at - 100_000, at: at - 150_000 };
    native.tell();
    await idle();
    expect(native.last()).toMatchObject({ restHeard: 'old', rest: { endsAt: at + 105_000 } });
    // He ends the rest on the phone: the watch hears which one is over.
    useTimer.getState().skip();
    expect(native.last()?.rest).toBeUndefined();
    expect(native.last()?.restOver).toBe(at);
  });

  it('+15s when the first end is already over on the phone: with its set in ONE message', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    // Done with 90 seconds, +15s after 80, and the phone is back after 95.
    const at = Date.now() - 95_000;
    native.button = { id: 'plus', startedAt: at, endsAt: at + 105_000, at: at + 80_000 };
    native.send(watchSet('a1', { at }));
    await idle();
    expect(kinds()).toEqual(['saved']);
    expect(h.scheduled).toEqual([at + 105_000]);
    expect(native.last()).toMatchObject({ restHeard: 'plus', rest: { startedAt: at, endsAt: at + 105_000, next: 'Bench Press, set 2' } });
    // The rest belongs to that set: unticking it ends the rest.
    expect(useTimer.getState().source).toEqual({ exKey: 'a', setKey: 'a1' });
  });

  it("+15s when the first end is already over on the phone: 1 second after the phone's rest ran out", async () => {
    const at = Date.now() - 91_000;
    await openWorkout([card([row('a1', { weightKg: 60, reps: 8, done: true, doneAt: at }), row('a2')])]);
    await startLink();
    useTimer.setState({ endsAt: null, startedAt: at, durationSec: 90, source: null, overFrom: at + 90_000 });
    expect(native.last()?.restOver).toBe(at);
    native.published = [];
    native.button = { id: 'plus', startedAt: at, endsAt: at + 105_000, at: at + 89_500 };
    native.tell();
    await idle();
    expect(useTimer.getState()).toMatchObject({ startedAt: at, endsAt: at + 105_000, overFrom: null });
    expect(h.scheduled).toEqual([at + 105_000]);
    // Never "heard, and that rest is over": the watch would open the boxes for a moment.
    expect(native.published.filter((s) => s.restHeard === 'plus' && !s.rest)).toEqual([]);
    expect(native.last()).toMatchObject({ restHeard: 'plus', rest: { endsAt: at + 105_000 } });
    // The watch repeats it, and he had ended the rest on the phone.
    useTimer.getState().skip();
    native.tell();
    await idle();
    expect(useTimer.getState().endsAt).toBeNull();
  });

  it('a rest that he started by hand and that ran out: +15s starts it again with its own label', async () => {
    await openWorkout([card([row('a1'), row('a2')])]);
    await startLink();
    const at = Date.now() - 61_000;
    useTimer.setState({ endsAt: null, startedAt: at, durationSec: 60, source: null, nextLabel: 'Squat', overFrom: at + 60_000 });
    native.button = { id: 'plus', startedAt: at, endsAt: at + 75_000, at: at + 59_000 };
    native.tell();
    await idle();
    expect(useTimer.getState()).toMatchObject({ startedAt: at, endsAt: at + 75_000, nextLabel: 'Squat', source: null });
  });

  it('the iPhone app starts again during a rest: it knows of no rest, and +15s starts the rest of that set again', async () => {
    const at = Date.now() - 30_000;
    await openWorkout([card([row('a1', { weightKg: 60, reps: 8, done: true, doneAt: at }), row('a2')])]);
    await startLink();
    await restart();
    const state = native.last();
    expect(state?.workout?.id).toBe(START);
    expect([state?.rest, state?.restOver]).toEqual([undefined, undefined]);
    h.scheduled.length = 0;
    native.button = { id: 'again', startedAt: at, endsAt: at + 105_000, at: at + 29_000 };
    native.tell();
    await idle();
    expect(h.scheduled).toEqual([at + 105_000]);
    expect(native.last()).toMatchObject({ restHeard: 'again', rest: { startedAt: at, endsAt: at + 105_000 } });
  });

  it('the same set on both sides: the button with the start of the watch waits, the one with the start of the phone counts', async () => {
    const at = Date.now() - 20_000;
    await openWorkout([card([row('a1', { weightKg: 62.5, reps: 8, done: true, doneAt: at }), row('a2')])]);
    await startLink();
    useTimer.getState().start(90, null, null, at);
    native.button = { id: 'own', startedAt: at + 5000, endsAt: at + 110_000, at: at + 15_000 };
    native.send(watchSet('a1', { at: at + 5000 }));
    await idle();
    expect(kinds()).toEqual(['already']);
    expect(native.last()).toMatchObject({ rest: { startedAt: at, endsAt: at + 90_000 } });
    expect(native.last()?.restHeard).toBeUndefined();
    native.button = { id: 'theirs', startedAt: at, endsAt: at + 110_000, at: at + 15_000 };
    native.tell();
    await idle();
    expect(native.last()).toMatchObject({ restHeard: 'theirs', rest: { startedAt: at, endsAt: at + 110_000 } });
  });

  it('a button after Finish starts no rest', async () => {
    const at = Date.now() - 30_000;
    await openWorkout([card([row('a1', { weightKg: 60, reps: 8, done: true, doneAt: at })])]);
    await startLink();
    useTimer.getState().start(90, null, null, at);
    await useWorkout.getState().finish(null);
    useTimer.getState().skip();
    h.scheduled.length = 0;
    native.button = { id: 'plus', startedAt: at, endsAt: at + 105_000, at: at + 29_000 };
    native.tell();
    await idle();
    expect(useTimer.getState().endsAt).toBeNull();
    expect(h.scheduled).toEqual([]);
  });

  it('a button that cannot be read does not stop the sets', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    native.restAsk = () => {
      throw new Error('not unlocked yet');
    };
    native.send(watchSet('a1'));
    await idle();
    expect(kinds()).toEqual(['saved']);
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
    const { getStoredAccount, setStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount({ userId: 'user-1', email: 'member@example.com', name: 'Test Member', since: START, way: 'google' });
    await openWorkout([card([row('a1')])]);
    await startLink();
    expect(await getStoredAccount()).not.toBeNull();
    await (await import('@/cloud/account')).signOutAccount();
    await idle();
    expect(await getStoredAccount()).toBeNull();
    expect(useWorkout.getState()).toMatchObject({ active: true, startedAt: START });
    expect(savedRow('a1')).toBeDefined();
    // The link knows no account: another workout on this phone never gets the set.
    native.send(watchSet('a1', { workout: START - 30 * MIN }));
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
    // Of the old member's sets only the id, the answer and the time stay; the watch still hears which set it was.
    const left = db.all<Record<string, unknown>>('SELECT * FROM watch_sets ORDER BY id');
    expect(left.map((r) => Object.keys(r).filter((k) => r[k] != null).sort())).toEqual([
      ['answer', 'handled_at', 'id'],
      ['answer', 'handled_at', 'id'],
    ]);
    native.send(watchSet('a1'));
    await idle();
    expect(native.answers.map((a) => a.label)).toEqual(['Bench Press, a1', 'Bench Press, a2', 'Bench Press, a1']);
  });

  it('the notes were wiped while the workout stays open: old rows go, its own rows are noted again', async () => {
    await openWorkout([card([row('a1')])]);
    await startLink();
    expect(db.count('watch_workouts')).toBe(1);
    // A workout of another member. It must go with the wipe, also when the open workout is noted again at once.
    db.raw.run('INSERT INTO watch_workouts (workout, "rows", n_ticked, n_all, updated_at) VALUES (?, ?, 0, 0, ?)', [START - 90 * MIN, '[]', START]);
    expect(db.count('watch_workouts', `workout <> ${START}`)).toBe(1);
    db.raw.run("DELETE FROM meta WHERE key = 'watch_link_schema_version'");
    // Any set makes the link look at its tables, and find them out of date.
    native.send(watchSet('a1', { workout: START - 30 * MIN }));
    await idle();
    expect(kinds()).toEqual(['noWorkout']);
    expect(db.count('watch_workouts', `workout <> ${START}`)).toBe(0);
    // A change that leaves every number as it was: at the latest now the open workout is noted again.
    useWorkout.getState().setExerciseNote('a', 'slow');
    await idle();
    expect(db.count('watch_workouts', `workout = ${START}`)).toBe(1);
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

  it('the Swift side: the link is off on an iPad, and the app hears when the watch app comes or goes', () => {
    const ios = join(__dirname, '..', '..', '..', 'modules/forge-rest/ios');
    const session = readFileSync(join(ios, 'PhoneSession.swift'), 'utf8');
    // The build's key first: without it Apple's part is not even asked.
    expect(session).toMatch(/static let linkOn: Bool =\s+Bundle\.main\.object\(forInfoDictionaryKey: "MettleUpWatchLink"\) as\? Bool == true && WCSession\.isSupported\(\)/);
    expect(session).toMatch(/func sessionWatchStateDidChange\(_ session: WCSession\) \{[^}]*\}\s+tellApp\(\)\s+\}/);
    // An erase then ends at once.
    const door = readFileSync(join(ios, 'ForgeAppleWatchModule.swift'), 'utf8');
    expect(door).toMatch(/Function\("clearAll"\) \{ \(\) throws -> Void in\s+guard PhoneSession\.linkOn else \{ return \}/);
  });

  it('WorkoutPresenceHost starts the link after the cards and stops it', () => {
    const host = readFileSync(join(__dirname, '..', '..', '..', 'src/tracker/components/WorkoutPresenceHost.tsx'), 'utf8');
    expect(host).toMatch(/stop = startWorkoutPresence\(\);[\s\S]{0,200}const stopAppleWatch = startAppleWatchLink\(\{ afterTick, restartRest \}\);/);
    expect(host).toContain('stopAppleWatch();');
  });
});
