/**
 * Phase 6, point 4 — "Done" on the rest card (phone shade, lock screen, watch). The button itself
 * is native (modules/forge-rest); these tests cover the app's side: which row the card's Done
 * ticks, whether Done can tick it or must open the app ("Add reps first"), and the request kept
 * for the app (taken once; ignored when old or when it no longer fits the workout).
 * Each test fails on the code before this packet (the module did not exist).
 */
import Module from 'node:module';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pending: Record<string, unknown> | null = null;
const notes: string[][] = [];
let doneListener: ((c: { kind: string }) => void) | null = null;
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return {
    ...real,
    takePendingDone: () => {
      const p = real.parsePendingDone(pending);
      pending = null;
      return p;
    },
    postDoneNote: (title: string, text: string) => {
      notes.push([title, text]);
    },
    onRestCardChange: (cb: (c: { kind: string }) => void) => {
      doneListener = cb;
      return () => {
        doneListener = null;
      };
    },
    ringerMode: () => 'normal',
  };
});
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
/** R-1175: the save of the workout, so that a test can let it fail (a full storage). */
const db = vi.hoisted(() => ({ setMeta: vi.fn(async (_key: string, _value: string): Promise<void> => undefined) }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: db.setMeta,
}));
/** R-1175: a set that could not be ticked is recorded here. The real file reads expo-constants, which a unit test cannot load. */
const report = vi.hoisted(() => ({ caught: vi.fn() }));
vi.mock('@/lib/reportCaught', () => ({ reportCaught: report.caught }));
let appState = 'background';
/**
 * What the app does when it comes to the front ('active'). The newest listener wins: the workout store adds its own one
 * while it loads (so this must exist before the imports: hoisted), then `start()` adds the one of restDoneRun.ts.
 */
const front = vi.hoisted(() => ({ listener: null as ((s: string) => void) | null }));
const frontListener = (s: string): void => front.listener?.(s);
// react-native and the other native packages share one stub file, so this stands in for all of
// them (as in phase2RestTimer.test.ts): AppState as set here; anything else throws if called.
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: {
      get currentState() {
        return appState;
      },
      addEventListener: (_event: string, cb: (s: string) => void) => {
        front.listener = cb;
        return {
          remove: () => {
            front.listener = null;
          },
        };
      },
    },
    // An Android phone: only there does restCard.ts load its native part (the stand-in below).
    Platform: { OS: 'android' },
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
  return stub as Record<string, unknown>;
});

import { liveCardContent } from '@/tracker/services/liveCard';
import { parsePendingDone, peekPendingDone } from '@/tracker/services/restCard';
import { cardDoneTarget, decideRestDone, DONE_MAX_AGE_MS, hintSignature, noteParts, parseWatchLog, restTarget, WATCH_AT_MAX_MS, watchRestStart } from '@/tracker/services/restDone';
import { startRestDone } from '@/tracker/services/restDoneRun';
import { fillForSet, setBeforeActivity, useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';

/** A set in the phone's list, as OfflineTick.kt keeps it; `log` is JSON text. */
interface Kept {
  workout: number;
  exKey: string;
  setKey: string;
  at: number;
  label: string | null;
  values: string | null;
  log?: string;
  byApp?: boolean;
}
/** R-1175: the phone's list of waiting sets (OfflineTick.kt "ticks") as JSON text; null = none waits. */
let list: string | null = null;
const kept = (): Kept[] => JSON.parse(list ?? '[]') as Kept[];
const keepOnly = (rows: Kept[]): void => {
  list = rows.length > 0 ? JSON.stringify(rows) : null;
};
const sameSet = (a: Kept, b: Kept): boolean => a.workout === b.workout && a.exKey === b.exKey && a.setKey === b.setKey;
/**
 * The phone's functions for that list. `takeQueuedTicks` gives it and clears it, as the phone did before R-1175; the other
 * three are the new way (OfflinePlan.kt `kept`, `forget`). So the same tests run on the old and on the new code.
 */
const listParts = {
  takeQueuedTicks: (): string | null => {
    const all = list;
    list = null;
    return all;
  },
  peekQueuedTicks: (): string | null => list,
  keepQueuedTick: (tick: string): boolean => {
    const q = JSON.parse(tick) as Kept;
    keepOnly([...kept().filter((x) => !sameSet(x, q)), { ...q, byApp: true }]);
    return true;
  },
  forgetQueuedTicks: (ticks: string): boolean => {
    const given = JSON.parse(ticks) as Kept[];
    keepOnly(kept().filter((x) => !given.some((g) => sameSet(g, x) && g.at === x.at)));
    return true;
  },
};
const dropList = (): void => {
  for (const name of Object.keys(listParts) as (keyof typeof listParts)[]) delete native[name];
  list = null;
};

// The phone's native part, as far as the real `peekPendingDone` needs it: it shows the request that waits and keeps it.
// restCard.ts loads it with require() inside a function, which vi.mock does not reach (as in firstSetPath.test.ts).
// `listParts` (the sets that wait with the phone) are there only in the tests that need them.
const native: { peekPendingDone?: () => Record<string, unknown> | null } & Partial<typeof listParts> = { peekPendingDone: () => pending };
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: (n: string) => (n === 'ForgeRest' ? native : null) };
  }
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

function row(key: string, p: Partial<DraftSet> = {}): DraftSet {
  return { key, weightKg: null, reps: null, isWarmup: false, done: false, ...p };
}
function card(key: string, name: string, sets: DraftSet[], prev: { weightKg: number; reps: number }[] = []): DraftExercise {
  return { key, exerciseId: key, name, muscleGroup: 'chest', equipment: 'barbell', previousSets: prev, sets } as DraftExercise;
}
const noTarget = (ex: DraftExercise, setKey: string) => fillForSet(ex, setKey, null);

describe('which row the card\'s Done ticks', () => {
  it('the next unticked row in order after the last ticked one, named as the row is', () => {
    const bench = card('a', 'Bench Press', [
      row('w1', { isWarmup: true, done: true, weightKg: 40, reps: 10 }),
      row('s1', { done: true, weightKg: 80, reps: 8 }),
      row('s2'),
      row('s3'),
    ]);
    expect(restTarget([bench], 'a')).toEqual({ exKey: 'a', setKey: 's2', label: 'Bench Press, set 2' });
  });

  it('does not skip a warm-up that is next in order (a new exercise starts with its warm-up)', () => {
    const bench = card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 })]);
    const squat = card('b', 'Squat', [row('w1', { isWarmup: true, weightKg: 60, reps: 5 }), row('s1')]);
    expect(restTarget([bench, squat], 'a')).toEqual({ exKey: 'b', setKey: 'w1', label: 'Squat, warm-up 1' });
  });

  it('never goes back to a warm-up the member skipped; a skipped working set comes last', () => {
    const skippedWarm = card('a', 'Bench Press', [row('w1', { isWarmup: true }), row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2')]);
    expect(restTarget([skippedWarm], 'a')?.setKey).toBe('s2');
    const skippedSet = card('a', 'Bench Press', [row('s1'), row('s2', { done: true, weightKg: 80, reps: 8 })]);
    expect(restTarget([skippedSet], 'a')).toEqual({ exKey: 'a', setKey: 's1', label: 'Bench Press, set 1' });
  });

  it('an exercise with only leftover warm-ups is passed over; all done = no Done button', () => {
    const bench = card('a', 'Bench Press', [row('w1', { isWarmup: true }), row('s1', { done: true, weightKg: 80, reps: 8 })]);
    const row2 = card('b', 'Row', [row('s1')]);
    expect(restTarget([bench, row2], 'a')?.label).toBe('Row, set 1');
    const allDone = card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 })]);
    expect(restTarget([allDone], 'a')).toBeNull();
  });
});

describe('Done ticks, or opens the app when the row has nothing to save', () => {
  const now = 5_000_000;
  const workout = 1_000_000;
  const bench = card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2')]);
  const blank = card('a', 'Bench Press', [row('s1')]); // no set above, no last time, no Target
  const live = (exercises: DraftExercise[]) => ({
    active: true,
    startedAt: workout,
    editingSessionId: null,
    pastLog: false,
    exercises,
  });
  const req = (p: Partial<Parameters<typeof decideRestDone>[0]> = {}) => ({
    workout,
    exKey: 'a',
    setKey: 's2',
    endsAt: now - 1000,
    at: now - 2000,
    open: false,
    label: 'Bench Press, set 2',
    values: '80|8||', // the hint the card was posted with: the set above
    ...p,
  });

  it('the card says "tick" when the row shows a hint, "open" when it does not', () => {
    const t = restTarget([bench], 'a');
    expect(cardDoneTarget(live([bench]), t, noTarget)).toEqual({ workout, exKey: 'a', setKey: 's2', open: false, values: '80|8||' });
    expect(cardDoneTarget(live([blank]), restTarget([blank], 'a'), noTarget)).toEqual({
      workout,
      exKey: 'a',
      setKey: 's1',
      open: true,
      values: null,
    });
  });

  it('a matching request ticks the row with exactly its grey hint (the set above)', () => {
    expect(decideRestDone(req(), live([bench]), noTarget, now)).toEqual({
      do: 'tick',
      exKey: 'a',
      setKey: 's2',
      fill: { weightKg: 80, reps: 8 },
    });
  });

  it('the hint follows the row\'s own rule: the set above first, else the Target', () => {
    const withTarget = (ex: DraftExercise, k: string) => fillForSet(ex, k, { weightKg: 82.5, reps: 8 });
    const step = decideRestDone(req(), live([bench]), withTarget, now);
    expect(step).toMatchObject({ do: 'tick', fill: { weightKg: 80, reps: 8 } }); // typed above wins (rule 1)
    const first = card('a', 'Bench Press', [row('s1')], [{ weightKg: 75, reps: 8 }]);
    expect(decideRestDone(req({ setKey: 's1', values: '82.5|8||' }), live([first]), withTarget, now)).toMatchObject({
      do: 'tick',
      fill: { weightKg: 82.5, reps: 8 },
    });
  });

  it('review fix: a hint other than the card\'s (cold start, Targets not back yet) opens the set, never ticks', () => {
    // The card was posted with the Target (82.5 × 8); read back before the Targets, the row
    // would offer last session's 75 × 8. Done must not save those.
    const first = card('a', 'Bench Press', [row('s1')], [{ weightKg: 75, reps: 8 }]);
    const withTarget = (ex: DraftExercise, k: string) => fillForSet(ex, k, { weightKg: 82.5, reps: 8 });
    const posted = cardDoneTarget(live([first]), restTarget([first], 'a'), withTarget);
    expect(posted?.values).toBe(hintSignature({ weightKg: 82.5, reps: 8 }));
    const tap = req({ setKey: 's1', values: posted?.values ?? null });
    expect(decideRestDone(tap, live([first]), noTarget, now)).toEqual({ do: 'open', exKey: 'a', setKey: 's1', missing: null, text: null });
    expect(decideRestDone(tap, live([first]), withTarget, now)).toMatchObject({ do: 'tick', fill: { weightKg: 82.5, reps: 8 } });
    // A tap that carries no hint (kept by an older build) is never guessed either.
    expect(decideRestDone(req({ values: null }), live([bench]), noTarget, now).do).toBe('open');
  });

  it('numbers typed into the row still win: the hint is unchanged, so Done ticks what is typed', () => {
    const typed = card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2', { reps: 10 })]);
    expect(decideRestDone(req(), live([typed]), noTarget, now)).toMatchObject({ do: 'tick', setKey: 's2' });
  });

  it('nothing to save → open the app on that set and say "Add reps first"', () => {
    expect(decideRestDone(req({ setKey: 's1' }), live([blank]), noTarget, now)).toEqual({
      do: 'open',
      exKey: 'a',
      setKey: 's1',
      missing: 'reps',
      text: 'Add reps first',
    });
  });

  it('a request up to 10 minutes old still ticks', () => {
    expect(decideRestDone(req({ at: now - DONE_MAX_AGE_MS + 1000 }), live([bench]), noTarget, now).do).toBe('tick');
  });

  // R-764 (D-46 row 1): a Done tapped with the app closed and read over 10 minutes later used to vanish
  // with no word. With no numbers of its own it is never ticked late (the numbers may be wrong by now), but
  // the set is opened with a short note so the member knows it was not saved (K6 of watch-first-sets).
  it('R-764: a tap 10 minutes to 3 hours old on the same set says "late" instead of nothing', () => {
    const late = 20 * 60_000;
    const later = 4 * 3_600_000; // older than 3 hours: silent, as today
    const big = 1_000_000_000;
    const w = { ...live([bench]), startedAt: big - later - 60_000 };
    const r = (p: Partial<Parameters<typeof decideRestDone>[0]>) => req({ workout: w.startedAt, ...p });
    expect(decideRestDone(r({ at: big - late, values: null }), w, noTarget, big)).toEqual({ do: 'late', exKey: 'a', setKey: 's2' });
    // A Done that only asks to open the set has nothing to save either.
    expect(decideRestDone(r({ at: big - late, open: true }), w, noTarget, big)).toEqual({ do: 'late', exKey: 'a', setKey: 's2' });
    // The set was ticked meanwhile (in the app): quiet, as a second tap is.
    expect(decideRestDone(r({ at: big - late, setKey: 's1', values: null }), w, noTarget, big)).toEqual({ do: 'already' });
  });

  it('R-764: older than 3 hours, stamped in the future, or another workout stays silent', () => {
    const big = 1_000_000_000;
    const w = { ...live([bench]), startedAt: big - 5 * 3_600_000 };
    const r = (p: Partial<Parameters<typeof decideRestDone>[0]>) => req({ workout: w.startedAt, ...p });
    expect(decideRestDone(r({ at: big - 3 * 3_600_000 - 1 }), w, noTarget, big).do).toBe('ignore');
    expect(decideRestDone(r({ at: big + 5 * 60_000 }), w, noTarget, big).do).toBe('ignore');
    expect(['ignore', 'stale']).toContain(decideRestDone(r({ at: big - 20 * 60_000, workout: 42 }), w, noTarget, big).do);
  });

  // R-1164 (openspec watch-first-sets, list C). Before it, a watch set read more than 10 minutes late was lost without a word.
  const big = 1_000_000_000;
  const lateW = { ...live([bench]), startedAt: big - 4 * 3_600_000 - 60_000 };
  const L = { w: 82.5, r: 7, rpe: 8, unit: 'kg' as const };
  const lateReq = (p: Partial<Parameters<typeof decideRestDone>[0]>) => req({ workout: lateW.startedAt, at: big - 20 * 60_000, log: L, ...p });

  it('K1: a watch set 20 minutes late, or exactly 3 hours, is saved with the numbers of the watch', () => {
    const saved = { do: 'tick', exKey: 'a', setKey: 's2', fill: { weightKg: 82.5, reps: 7 }, log: L, late: true };
    expect(decideRestDone(lateReq({}), lateW, noTarget, big)).toEqual(saved);
    expect(decideRestDone(lateReq({ at: big - 3 * 3_600_000 }), lateW, noTarget, big)).toEqual(saved);
    // 10 minutes to the millisecond is not late yet; one more is.
    expect('late' in decideRestDone(lateReq({ at: big - DONE_MAX_AGE_MS }), lateW, noTarget, big)).toBe(false);
    expect(decideRestDone(lateReq({ at: big - DONE_MAX_AGE_MS - 1 }), lateW, noTarget, big)).toEqual(saved);
    const soon = decideRestDone(lateReq({ at: big - 5 * 60_000 }), lateW, noTarget, big);
    expect(soon).toMatchObject({ do: 'tick', setKey: 's2', log: L });
    expect('late' in soon).toBe(false);
  });

  it('K4: 3 hours and 1 ms is too old', () => {
    expect(decideRestDone(lateReq({ at: big - 3 * 3_600_000 - 1 }), lateW, noTarget, big)).toEqual({ do: 'ignore' });
  });

  it('K2: late, and another workout, an edit, a past log, or a removed set', () => {
    expect(decideRestDone(lateReq({ workout: 42 }), lateW, noTarget, big)).toEqual({ do: 'ignore' });
    expect(decideRestDone(lateReq({}), { ...lateW, editingSessionId: 'x' }, noTarget, big)).toEqual({ do: 'ignore' });
    expect(decideRestDone(lateReq({}), { ...lateW, pastLog: true }, noTarget, big)).toEqual({ do: 'ignore' });
    expect(decideRestDone(lateReq({ setKey: 'gone' }), lateW, noTarget, big)).toEqual({ do: 'ignore' });
  });

  it('K3: late, and ticked already', () => {
    expect(decideRestDone(lateReq({ setKey: 's1' }), lateW, noTarget, big)).toEqual({ do: 'already' });
  });

  it('K5: a missing weight comes from what the watch showed, never from the hint of now', () => {
    const noWeight = { w: null, r: 7, rpe: null, unit: 'kg' as const };
    // The set above says 80 kg now; the watch showed no weight.
    expect(decideRestDone(lateReq({ log: noWeight, values: null }), lateW, noTarget, big)).toMatchObject({ do: 'open', setKey: 's2', missing: 'weight' });
    // The watch showed 77.5 kg: that one is saved.
    expect(decideRestDone(lateReq({ log: noWeight, values: '77.5|8||' }), lateW, noTarget, big)).toMatchObject({ do: 'tick', fill: { weightKg: 77.5 }, late: true });
  });

  it('a stale card (workout ended or changed, set gone) saves nothing', () => {
    expect(decideRestDone(req(), { ...live([bench]), active: false }, noTarget, now)).toEqual({ do: 'stale' });
    expect(decideRestDone(req({ workout: 999 }), live([bench]), noTarget, now)).toEqual({ do: 'stale' });
    expect(decideRestDone(req({ setKey: 'gone' }), live([bench]), noTarget, now)).toEqual({ do: 'stale' });
    expect(decideRestDone(req(), { ...live([bench]), editingSessionId: 'x' }, noTarget, now)).toEqual({ do: 'stale' });
  });

  it('review fix: the same workout\'s row already ticked (a second tap) is quiet, not "stale"', () => {
    expect(decideRestDone(req({ setKey: 's1' }), live([bench]), noTarget, now)).toEqual({ do: 'already' });
    // Another workout's card for a ticked row is still stale.
    expect(decideRestDone(req({ setKey: 's1', workout: 999 }), live([bench]), noTarget, now)).toEqual({ do: 'stale' });
  });

  // The phone's side of the watch link (openspec watch-and-phone-agree): the phone owns the workout.
  it('L2, D3: a watch Done for a ticked set saves no numbers and no effort', () => {
    const log = { w: 60, r: 8, rpe: 9, unit: 'kg' as const, at: now - 4_000 };
    const step = decideRestDone(req({ setKey: 's1', at: now, log }), live([bench]), noTarget, now);
    // Exactly this: no fill and no log that a later step could save, and not a tick.
    expect(step).toEqual({ do: 'already' });
  });

  it('L1: a watch clock 15 minutes ahead does not lose the set', () => {
    const ahead = now + 15 * 60_000;
    const log = { w: 60, r: 8, rpe: 9, unit: 'kg' as const, at: ahead };
    // `at` of the request is the phone's own clock; only the time inside the log is the watch's.
    expect(decideRestDone(req({ at: now, log }), live([bench]), noTarget, now)).toMatchObject({ do: 'tick', exKey: 'a', setKey: 's2', log });
    // Its rest starts now, never in the future.
    expect(watchRestStart(ahead, now, 90)).toBe(now);
  });

  it('reads the native request, and refuses one without an identity', () => {
    expect(parsePendingDone({ workout: 1e6, exKey: 'a', setKey: 's2', endsAt: 3, at: 4, open: true, label: 'L', values: 'none' })).toEqual({
      workout: 1e6,
      exKey: 'a',
      setKey: 's2',
      endsAt: 3,
      at: 4,
      open: true,
      label: 'L',
      values: 'none',
    });
    expect(parsePendingDone({ workout: 1e6, exKey: 'a', setKey: 's2', at: 4 })?.values).toBeNull();
    expect(parsePendingDone({ workout: 1e6, exKey: 'a', at: 4 })).toBeNull();
    expect(parsePendingDone(null)).toBeNull();
  });
});

describe('the request kept for the app', () => {
  const ticks: string[][] = [];
  const opens: unknown[][] = [];
  let stop: () => void = () => undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000_000);
    ticks.length = 0;
    opens.length = 0;
    notes.length = 0;
    appState = 'background';
    pending = null;
    useActiveWorkout.setState({
      hydrated: false,
      active: true,
      startedAt: 1_000_000,
      editingSessionId: null,
      pastLog: false,
      pausedAt: null,
      pausedAuto: false,
      exercises: [card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2'), row('s3')])],
    });
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
  });
  const start = () => {
    stop = startRestDone({
      afterTick: (exKey, setKey) => ticks.push([exKey, setKey]),
      openSet: (...a) => opens.push(a),
    });
  };
  const sets = () => useActiveWorkout.getState().exercises[0].sets;

  it('waits for the saved workout, then ticks the set once (cold start)', () => {
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 4_990_000, at: 4_999_000, open: false, label: 'Bench Press, set 2', values: '80|8||' };
    start();
    expect(sets()[1].done).toBe(false); // not read back yet: the request stays in the phone
    expect(pending).not.toBeNull();
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[1]).toMatchObject({ done: true, weightKg: 80, reps: 8 });
    expect(ticks).toEqual([['a', 's2']]); // its rest starts as a normal tick would
    doneListener?.({ kind: 'done' }); // taken once: nothing left to tick
    expect(sets()[2].done).toBe(false);
  });

  it('JS awake, app in the background: an unsaveable set leaves a note instead of opening the app', () => {
    useActiveWorkout.setState({ hydrated: true, exercises: [card('a', 'Bench Press', [row('s1')])] });
    start();
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's1', endsAt: 4_990_000, at: 4_999_000, open: false, label: 'Bench Press, set 1' };
    doneListener?.({ kind: 'done' });
    expect(sets()[0].done).toBe(false);
    expect(opens).toEqual([]);
    // R-1179, Z10: the set first, then the exercise and what is missing.
    expect(notes).toEqual([['Set 1 is not saved yet', 'Bench Press. Open MettleUp. Add reps first.']]);
  });

  it('the "open" Done (it launched the app) opens the set with what is missing', () => {
    useActiveWorkout.setState({ hydrated: true, exercises: [card('a', 'Bench Press', [row('s1')])] });
    start();
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's1', endsAt: 4_990_000, at: 4_999_000, open: true, label: 'Bench Press, set 1' };
    doneListener?.({ kind: 'done' });
    expect(opens).toEqual([['a', 's1', 'reps']]);
    expect(notes).toEqual([]);
  });

  it('review fix: a second Done for a set already ticked says nothing and opens nothing', () => {
    useActiveWorkout.setState({ hydrated: true });
    start();
    const tap = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 4_990_000, at: 4_999_000, open: false, label: 'Bench Press, set 2', values: '80|8||' };
    pending = tap;
    doneListener?.({ kind: 'done' });
    expect(sets()[1].done).toBe(true);
    pending = { ...tap, at: 4_999_500 }; // the watch's lagging copy of the same card
    doneListener?.({ kind: 'done' });
    appState = 'active';
    pending = { ...tap, at: 4_999_600 };
    doneListener?.({ kind: 'done' });
    expect(notes).toEqual([]);
    expect(opens).toEqual([]);
    expect(sets()[2].done).toBe(false);
  });

  it('review fix: a cold-start Done read before the Targets are back opens the set instead of ticking', () => {
    useActiveWorkout.setState({ exercises: [card('a', 'Bench Press', [row('s1')], [{ weightKg: 75, reps: 8 }])] });
    // The card offered the Target (82.5 × 8); no Targets are loaded yet, so the row shows 75 × 8.
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's1', endsAt: 4_990_000, at: 4_999_000, open: false, label: 'Bench Press, set 1', values: '82.5|8||' };
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[0].done).toBe(false);
    expect(ticks).toEqual([]);
    // R-1179: nothing waits for the app here, so the words never say that opening it saves the set.
    expect(notes).toEqual([['Set 1 is not saved yet', 'Bench Press. Open MettleUp and tick it.']]);
  });

  it('R-1179, Z10: a note names the set first, then the exercise (the same labels as in RestWordsTest.kt)', () => {
    expect(noteParts('Bench Press, set 4')).toEqual({ set: 'Set 4', name: 'Bench Press' });
    expect(noteParts('Bench Press, drop set 1')).toEqual({ set: 'Drop set 1', name: 'Bench Press' });
    expect(noteParts('Squat, warm-up 1')).toEqual({ set: 'Warm-up 1', name: 'Squat' });
    expect(noteParts('Row, Cable, set 12')).toEqual({ set: 'Set 12', name: 'Row, Cable' });
    expect(noteParts(null)).toEqual({ set: 'Your set', name: '' });
    expect(noteParts('  ')).toEqual({ set: 'Your set', name: '' });
    expect(noteParts('Bench Press')).toEqual({ set: 'Your set', name: 'Bench Press' });
  });

  it('R-1179, Z1: 22.5 kg planned and 49.6 lb on the watch: the row keeps 22.5 kg', () => {
    useActiveWorkout.setState({
      hydrated: true,
      exercises: [card('a', 'Bench Press', [row('s1', { done: true, weightKg: 22.5, reps: 8 }), row('s2'), row('s3')])],
    });
    const box = liveCardContent(useActiveWorkout.getState(), noTarget, 'imperial').watch?.entry?.w;
    expect(box).toBe(49.6);
    start();
    pending = {
      workout: 1_000_000,
      exKey: 'a',
      setKey: 's2',
      endsAt: 0,
      at: 4_999_000,
      open: false,
      label: 'Bench Press, set 2',
      values: '22.5|8||',
      log: JSON.stringify({ w: box, r: 8, unit: 'lb' }),
    };
    doneListener?.({ kind: 'done' });
    expect(sets()[1]).toMatchObject({ done: true, weightKg: 22.5, reps: 8 });
    expect(notes).toEqual([]);
  });

  it('R-1274: a box of help that was empty on the watch stays empty, not the 5 kg of the workout before', () => {
    for (const values of ['0|8||', 'none']) {
      const pullUp = { ...card('a', 'Assisted Pull-up', [row('s1')], [{ weightKg: 5, reps: 8 }]), logType: 'assisted' as const };
      useActiveWorkout.setState({ hydrated: true, exercises: [pullUp] });
      start();
      pending = { workout: 1_000_000, exKey: 'a', setKey: 's1', endsAt: 0, at: 4_999_000, open: false, label: 'Assisted Pull-up, set 1', values, log: '{"w":null,"r":8,"rpe":null,"unit":"kg"}' };
      doneListener?.({ kind: 'done' });
      stop();
      expect(sets()[0]).toMatchObject({ done: true, weightKg: 0, reps: 8 });
    }
  });

  it('R-764: a late Done (20 min) with the app on screen opens that set with the "late" note; nothing is ticked', () => {
    appState = 'active';
    useActiveWorkout.setState({ hydrated: true });
    start();
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 3_700_000, at: 5_000_000 - 20 * 60_000, open: false, label: 'Bench Press, set 2' };
    doneListener?.({ kind: 'done' });
    expect(sets()[1].done).toBe(false);
    expect(ticks).toEqual([]);
    expect(opens).toEqual([['a', 's2', null, 'late']]);
  });

  it('R-764: a late Done read with the app in the background is held and shown when the app comes to the front', async () => {
    const run = (await import(/* @vite-ignore */ '@/tracker/services/restDoneRun')) as { LATE_DONE_TEXT?: string };
    expect(run.LATE_DONE_TEXT).toBe('The app opened more than 10 minutes after you tapped "Complete set", so this set was not saved. Tick it to save it.');
    useActiveWorkout.setState({ hydrated: true });
    start();
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 3_700_000, at: 5_000_000 - 20 * 60_000, open: false, label: 'Bench Press, set 2' };
    doneListener?.({ kind: 'done' });
    expect(opens).toEqual([]);
    expect(notes).toEqual([]);
    appState = 'active';
    doneListener?.({ kind: 'done' }); // the next look with the app in front
    expect(opens).toEqual([['a', 's2', null, 'late']]);
    expect(sets()[1].done).toBe(false);
  });

  // R-1164 (openspec watch-first-sets, list C). The clock is 5,000,000; this Done reached the phone 20 minutes earlier.
  const LATE_AT = 3_800_000;
  const lateSet = (p: Record<string, unknown> = {}): Record<string, unknown> => ({
    workout: 1_000_000,
    exKey: 'a',
    setKey: 's2',
    endsAt: 0,
    at: LATE_AT,
    open: false,
    label: 'Bench Press, set 2',
    log: '{"w":82.5,"r":7,"rpe":8,"unit":"kg"}',
    ...p,
  });
  const nothingShown = () => {
    expect(ticks).toEqual([]);
    expect(opens).toEqual([]);
    expect(notes).toEqual([]);
  };

  it('K1: a watch set read 20 minutes late is saved once, with its numbers, its effort and its own time; no rest starts', () => {
    appState = 'active';
    pending = lateSet();
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(pending).toBeNull(); // taken, so it cannot come back
    expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: LATE_AT });
    expect(sets()[2].done).toBe(false);
    nothingShown();
    const after = JSON.stringify(sets());
    doneListener?.({ kind: 'done' }); // a second read
    pending = lateSet({ log: '{"w":90,"r":3,"rpe":10,"unit":"kg"}' }); // and a second copy with other numbers
    doneListener?.({ kind: 'done' });
    expect(JSON.stringify(sets())).toBe(after);
    nothingShown();
  });

  // R-1170 (openspec watch-small-faults), scenario X1: the phone's real code saves the effort 9.5 of the watch as 9.5.
  const NINE_AND_A_HALF = '{"w":82.5,"r":7,"rpe":9.5,"unit":"kg"}';
  const savedWith95 = { done: true, weightKg: 82.5, reps: 7, rpe: 9.5 };
  it('X1: an effort of 9.5 from the watch is saved as 9.5 with the phone app open', () => {
    appState = 'active';
    useActiveWorkout.setState({ hydrated: true });
    start();
    pending = lateSet({ at: 4_999_000, log: NINE_AND_A_HALF });
    const req = parsePendingDone(pending)!;
    expect(decideRestDone(req, useActiveWorkout.getState(), noTarget, 5_000_000)).toMatchObject({ do: 'tick', setKey: 's2', log: { rpe: 9.5 } });
    doneListener?.({ kind: 'done' });
    expect(pending).toBeNull();
    expect(sets()[1]).toMatchObject(savedWith95);
    expect(sets()[2].done).toBe(false);
  });

  it('X1: an effort of 9.5 from the watch is saved as 9.5 from the queue, after the phone app was closed', async () => {
    keepOnly([{ workout: 1_000_000, exKey: 'a', setKey: 's2', values: '80|8||', label: 'Bench Press, set 2', at: 4_900_000, log: NINE_AND_A_HALF }]);
    Object.assign(native, listParts);
    try {
      start();
      expect(sets()[1].done).toBe(false); // the workout is not read back yet
      useActiveWorkout.setState({ hydrated: true });
      expect(sets()[1]).toMatchObject({ ...savedWith95, doneAt: 4_900_000 });
      expect(sets()[2].done).toBe(false);
      await vi.advanceTimersByTimeAsync(0); // R-1175: the phone lets a set go after the save, not before it
      expect(list).toBeNull();
    } finally {
      dropList();
    }
  });

  it('K2, K3: late, and another workout, an edit, a past log, a removed set, or ticked already: no set changes, nothing is shown', () => {
    appState = 'active';
    const cases: [Partial<ReturnType<typeof useActiveWorkout.getState>>, Record<string, unknown>][] = [
      [{ startedAt: 2_000_000 }, {}],
      [{ editingSessionId: 'x' }, {}],
      [{ pastLog: true }, {}],
      [{}, { setKey: 'gone' }],
      [{}, { setKey: 's1' }],
    ];
    const before = JSON.stringify(sets());
    for (const [state, request] of cases) {
      useActiveWorkout.setState({ hydrated: false, startedAt: 1_000_000, editingSessionId: null, pastLog: false, ...state });
      pending = lateSet(request);
      start();
      useActiveWorkout.setState({ hydrated: true });
      doneListener?.({ kind: 'done' });
      stop();
      expect(JSON.stringify(sets())).toBe(before);
      nothingShown();
    }
    expect(sets()[0]).toMatchObject({ done: true, weightKg: 80, reps: 8 });
    expect(sets()[0].rpe ?? null).toBeNull();
  });

  it('K5: a late watch set with no weight opens the set; the weight of the set above is not taken', () => {
    appState = 'active';
    pending = lateSet({ log: '{"w":null,"r":7,"rpe":null,"unit":"kg"}' });
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[1]).toMatchObject({ done: false, weightKg: null });
    expect(opens).toEqual([['a', 's2', 'weight']]);
    expect(ticks).toEqual([]);
    expect(notes).toEqual([]);
  });

  it("K7: a late watch set from before the app's own pause leaves that pause alone", () => {
    appState = 'active';
    useActiveWorkout.setState({ pausedAt: 3_900_000, pausedAuto: true });
    pending = lateSet();
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[1]).toMatchObject({ done: true, doneAt: LATE_AT });
    expect(useActiveWorkout.getState()).toMatchObject({ pausedAt: 3_900_000, pausedAuto: true });
    nothingShown();
  });

  it('K7: a late watch set from after the start of that pause ends it', () => {
    appState = 'active';
    useActiveWorkout.setState({ pausedAt: 3_900_000, pausedAuto: true });
    pending = lateSet({ at: 3_950_000 });
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[1]).toMatchObject({ done: true, doneAt: 3_950_000 });
    expect(useActiveWorkout.getState().pausedAt).toBeNull();
    nothingShown();
  });

  it('K8: a plank from the watch, 20 minutes late, is saved with the seconds that the watch showed', () => {
    appState = 'active';
    // The watch showed the Target (65 s). After a cold start the Targets are not back, so the row hints the previous 60 s.
    const plank: DraftExercise = { ...card('a', 'Plank', [row('s2')]), logType: 'time', previousSets: [{ weightKg: 0, reps: 0, durationSec: 60 }] };
    expect(hintSignature(noTarget(plank, 's2'))).toBe('0|0|60|');
    const request = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 0, at: LATE_AT, open: false, label: 'Plank, set 1', values: '0|0|65|' };
    pending = request;
    useActiveWorkout.setState({ exercises: [plank] });
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[0]).toMatchObject({ done: true, durationSec: 65, doneAt: LATE_AT });
    nothingShown();
    // The same with the Target back: the hint of now is 65.
    const target = (ex: DraftExercise, k: string) => fillForSet(ex, k, { weightKg: 0, reps: 0, durationSec: 65 });
    expect(hintSignature(target(plank, 's2'))).toBe('0|0|65|');
    const w = { active: true, startedAt: 1_000_000, editingSessionId: null, pastLog: false, exercises: [plank] };
    expect(decideRestDone(parsePendingDone(request)!, w, target, 5_000_000)).toMatchObject({ do: 'tick', fill: { durationSec: 65 }, late: true });
  });

  // R-1164 (openspec watch-first-sets, list D): a watch set that no workout can take yet stays with the phone.
  it('K9: the workout is not read back yet: the watch set waits with the phone and is saved once when the workout is there', () => {
    appState = 'active';
    useActiveWorkout.setState({ active: false });
    pending = lateSet();
    start();
    expect(pending).not.toBeNull();
    useActiveWorkout.setState({ hydrated: true }); // the read-back failed: no live workout
    expect(pending).not.toBeNull();
    nothingShown();
    useActiveWorkout.setState({ active: true });
    frontListener('active');
    expect(pending).toBeNull();
    expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: LATE_AT });
    const after = JSON.stringify(sets());
    frontListener('active');
    expect(JSON.stringify(sets())).toBe(after);
    nothingShown();
  });

  it('K9: it also waits while a past workout or an edit is open, and goes into neither', () => {
    appState = 'active';
    const before = JSON.stringify(sets());
    for (const other of [{ editingSessionId: 'x' }, { pastLog: true }]) {
      useActiveWorkout.setState({ hydrated: true, editingSessionId: null, pastLog: false, ...other });
      pending = lateSet();
      start();
      frontListener('active');
      stop();
      expect(pending).not.toBeNull();
      expect(JSON.stringify(sets())).toBe(before);
      nothingShown();
    }
  });

  it('K9: a waiting Done without watch numbers is taken at the read-back, as before', () => {
    useActiveWorkout.setState({ active: false });
    pending = lateSet({ log: undefined, at: 4_999_000 });
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(pending).toBeNull();
    expect(notes).toEqual([['Open MettleUp to log your set', 'That rest card was out of date, so nothing was saved.']]);
  });

  it('K10: finished on the phone while a watch Done is on its way: he reads it once, and the next workout is left alone', () => {
    useActiveWorkout.setState({ hydrated: true, active: false });
    start();
    pending = lateSet({ at: 4_999_000 });
    doneListener?.({ kind: 'done' });
    const outOfDate = [['Open MettleUp to log your set', 'That rest card was out of date, so nothing was saved.']];
    expect(notes).toEqual(outOfDate);
    expect(pending).toBeNull();
    // A second workout, with the same keys.
    useActiveWorkout.setState({ startedAt: 2_000_000, active: true, exercises: [card('a', 'Bench Press', [row('s1'), row('s2')])] });
    appState = 'active';
    frontListener('active');
    expect(opens).toEqual([]);
    expect(notes).toEqual(outOfDate);
    expect(sets().some((s) => s.done)).toBe(false);
  });

  it('K10: a watch set still waits when a second workout is open: the phone lets it go, nothing opens, nothing is saved', () => {
    appState = 'active';
    useActiveWorkout.setState({ active: false });
    pending = lateSet({ at: 4_999_000 });
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(pending).not.toBeNull();
    useActiveWorkout.setState({ startedAt: 2_000_000, active: true, exercises: [card('a', 'Bench Press', [row('s1'), row('s2')])] });
    frontListener('active');
    expect(pending).toBeNull();
    nothingShown();
    expect(sets().some((s) => s.done)).toBe(false);
  });

  // R-1170 (openspec watch-small-faults), X7: its note stood in place of the new workout's card until the app came to the front again.
  it('X7: a new workout starts while a watch set of an older one waits: the phone lets it go at once', () => {
    appState = 'active';
    useActiveWorkout.setState({ active: false });
    pending = lateSet({ at: 4_999_000 });
    start();
    useActiveWorkout.setState({ hydrated: true });
    expect(pending).not.toBeNull();
    useActiveWorkout.setState({ startedAt: 2_000_000, active: true, exercises: [card('a', 'Bench Press', [row('s1'), row('s2')])] });
    expect(pending).toBeNull();
    nothingShown();
    expect(sets().some((s) => s.done)).toBe(false);
  });

  it('X7, still works: an edit, a past workout, or a pause of its own workout lets no waiting watch set go', () => {
    appState = 'active';
    for (const other of [{ editingSessionId: 'x' }, { pastLog: true }]) {
      useActiveWorkout.setState({ hydrated: true, active: false, startedAt: 1_000_000, editingSessionId: null, pastLog: false });
      pending = lateSet({ at: 4_999_000 });
      start();
      useActiveWorkout.setState({ active: true, startedAt: 2_000_000, ...other });
      expect(pending).not.toBeNull();
      nothingShown();
      stop();
    }
    // Its own workout is open: a pause and going on are no new workout.
    useActiveWorkout.setState({ hydrated: true, active: true, startedAt: 1_000_000, editingSessionId: null, pastLog: false });
    pending = null;
    start();
    pending = lateSet({ at: 4_999_000 });
    useActiveWorkout.setState({ pausedAt: 4_999_500 });
    useActiveWorkout.setState({ pausedAt: null });
    expect(pending).not.toBeNull();
    expect(sets().map((s) => s.done)).toEqual([true, false, false]); // only s1, done from the start
  });

  it('a phone app whose native part cannot show the waiting Done: null, and the Done is taken as before', () => {
    pending = lateSet();
    expect(peekPendingDone()).toMatchObject({ setKey: 's2', at: LATE_AT, log: { w: 82.5, r: 7, rpe: 8, unit: 'kg' } });
    expect(pending).not.toBeNull(); // only looked at
    const peek = native.peekPendingDone;
    delete native.peekPendingDone;
    try {
      expect(peekPendingDone()).toBeNull();
      start();
      useActiveWorkout.setState({ hydrated: true });
      expect(pending).toBeNull();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, doneAt: LATE_AT });
    } finally {
      native.peekPendingDone = peek;
    }
  });

  it('a stale request in the app on screen just opens the app; nothing is ticked', () => {
    appState = 'active';
    useActiveWorkout.setState({ hydrated: true });
    start();
    pending = { workout: 42, exKey: 'a', setKey: 's2', endsAt: 4_990_000, at: 4_999_000, open: false, label: 'x' };
    doneListener?.({ kind: 'done' });
    expect(sets()[1].done).toBe(false);
    expect(opens).toEqual([[null, null, null]]);
  });

  // R-1175 (openspec watch-kept-sets): the app can end (a crash, an update, a swipe) in the moment in which it takes a set over.
  describe('R-1175: a set stays with the phone until it is saved', () => {
    beforeEach(async () => {
      await vi.advanceTimersByTimeAsync(0); // what the test before still had to save
      db.setMeta.mockReset();
      list = null;
      asked = [];
      report.caught.mockClear();
      Object.assign(native, listParts);
      native.forgetQueuedTicks = (ticks) => {
        asked.push(...(JSON.parse(ticks) as Asked[]));
        return listParts.forgetQueuedTicks(ticks);
      };
    });
    afterEach(async () => {
      stop();
      setBeforeActivity(null);
      await vi.advanceTimersByTimeAsync(0);
      dropList();
    });
    /** The sets that the app asked the phone to let go, in order; `done`: it is ticked in the app. */
    type Asked = Pick<Kept, 'workout' | 'exKey' | 'setKey' | 'at'> & { done: boolean };
    let asked: Asked[] = [];
    /** The queued save has run, and what follows it. */
    const saved = async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(0);
    };
    const openApp = (): void => {
      useActiveWorkout.setState({ hydrated: true });
      start();
    };
    /** A Done comes from the watch now, with the app open. */
    const done = (p: Record<string, unknown> = {}): void => {
      pending = lateSet({ at: 4_999_000, ...p });
      doneListener?.({ kind: 'done' });
    };
    const tapRow = (setKey: string): void => {
      useActiveWorkout.getState().toggleDone('a', setKey);
    };
    const waitingSet = (setKey: string, at: number, log: Record<string, unknown>): Kept => ({
      workout: 1_000_000,
      exKey: 'a',
      setKey,
      at,
      label: `Bench Press, set ${setKey.slice(1)}`,
      values: '80|8||',
      log: JSON.stringify(log),
    });
    /** The app ends before its save and starts again: the workout is as it was saved before. No `await`: no save runs in between. */
    const appEnds = (): void => {
      stop();
      useActiveWorkout.setState({ hydrated: false, exercises: [card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2'), row('s3')])] });
      start();
      expect(sets().map((s) => s.done)).toEqual([true, false, false]);
      useActiveWorkout.setState({ hydrated: true });
    };

    it('S1, S3: two sets wait, the app takes them over and ends before its save: the next start saves both, each once', () => {
      const two = [waitingSet('s2', 4_900_000, { w: 82.5, r: 7, rpe: 8, unit: 'kg' }), waitingSet('s3', 4_950_000, { w: 85, r: 6, rpe: 9, unit: 'kg' })];
      const bothTicked = (): void => {
        expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: 4_900_000 });
        expect(sets()[2]).toMatchObject({ done: true, weightKg: 85, reps: 6, rpe: 9, doneAt: 4_950_000 });
        nothingShown(); // the phone started their rests itself
      };
      keepOnly(two);
      start();
      useActiveWorkout.setState({ hydrated: true });
      bothTicked();
      expect(kept()).toEqual(two); // not saved yet
      appEnds();
      bothTicked();
      expect(kept()).toEqual(two);
    });

    it('S2: a Done with the app open, and the app ends before its save: the next start saves the set once, with no second rest', () => {
      useActiveWorkout.setState({ hydrated: true });
      start();
      pending = lateSet({ at: 4_999_000 });
      doneListener?.({ kind: 'done' });
      expect(pending).toBeNull();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8 });
      expect(ticks).toEqual([['a', 's2']]);
      expect(kept()).toEqual([
        { workout: 1_000_000, exKey: 'a', setKey: 's2', at: 4_999_000, label: 'Bench Press, set 2', values: '82.5|7||', log: '{"w":82.5,"r":7,"rpe":8,"unit":"kg"}', byApp: true },
      ]);
      appEnds();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: 4_999_000 });
      expect(sets()[2].done).toBe(false);
      expect(ticks).toEqual([['a', 's2']]);
      expect(opens).toEqual([]);
      expect(notes).toEqual([]);
    });

    it('S2: a Done that is read 20 minutes later, and the app ends before its save: the next start saves the set once, at its own time', () => {
      appState = 'active';
      pending = lateSet();
      start();
      useActiveWorkout.setState({ hydrated: true });
      expect(pending).toBeNull();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: LATE_AT });
      expect(kept().map((q) => [q.setKey, q.at])).toEqual([['s2', LATE_AT]]);
      appEnds();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: LATE_AT });
      expect(sets()[2].done).toBe(false);
      nothingShown();
    });

    it('S3: after the save the phone keeps nothing, and it hears that the sets are ticked', async () => {
      keepOnly([waitingSet('s2', 4_900_000, { w: 82.5, r: 7, unit: 'kg' })]);
      openApp();
      done({ setKey: 's3', label: 'Bench Press, set 3' });
      expect(kept().map((q) => q.setKey)).toEqual(['s2', 's3']); // a second Done before the save: both wait
      await saved();
      expect(list).toBeNull();
      expect(asked.map((a) => [a.setKey, a.done])).toEqual([['s2', true], ['s3', true]]);
      expect(sets().map((s) => s.done)).toEqual([true, true, true]);
    });

    it('S4: the save fails: the set stays with the phone, and the next look of the app after a good save lets it go', async () => {
      db.setMeta.mockRejectedValue(new Error('disk full'));
      openApp();
      done();
      await saved();
      expect(sets()[1].done).toBe(true);
      expect(kept()).toHaveLength(1);
      expect(asked).toEqual([]);
      db.setMeta.mockReset();
      frontListener('active');
      await saved();
      expect(list).toBeNull();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7 });
      expect(ticks).toEqual([['a', 's2']]);
      await vi.advanceTimersByTimeAsync(2_000); // the store's own second try
    });

    it('S4: the storage is full, so the phone did not keep the Done: it leaves the memory of the phone too, and an untick stays', async () => {
      native.keepQueuedTick = (tick) => {
        listParts.keepQueuedTick(tick);
        return false;
      };
      openApp();
      done();
      expect(sets()[1].done).toBe(true); // ticked as before
      expect(ticks).toEqual([['a', 's2']]);
      expect(list).toBeNull();
      tapRow('s2');
      frontListener('active');
      await saved();
      expect(sets()[1].done).toBe(false);
    });

    it('S5: unticked before the save: the phone forgets it at once, no later start ticks it, and a new Done counts', async () => {
      openApp();
      done();
      expect(kept()).toHaveLength(1);
      tapRow('s2');
      expect(list).toBeNull();
      expect(asked).toEqual([{ workout: 1_000_000, exKey: 'a', setKey: 's2', at: 4_999_000, done: false }]);
      appEnds();
      expect(sets().map((s) => s.done)).toEqual([true, false, false]);
      done({ at: 4_999_500 });
      expect(sets()[1].done).toBe(true);
      expect(ticks).toEqual([['a', 's2'], ['a', 's2']]);
      await saved();
      expect(list).toBeNull();
    });

    it.each<[string, () => void]>([
      ['deleted', () => useActiveWorkout.getState().removeSet('a', 's2')],
      ['finished', () => useActiveWorkout.setState({ active: false, startedAt: null, exercises: [] })],
    ])('S5: %s before the save: the phone forgets the set at once', (_name, act) => {
      openApp();
      done();
      expect(kept()).toHaveLength(1);
      act();
      expect(list).toBeNull();
      expect(asked.map((a) => a.done)).toEqual([false]);
    });

    it('S5: the workout is thrown away: nothing waits any more', async () => {
      openApp();
      done();
      await useActiveWorkout.getState().discard();
      expect(list).toBeNull();
    });

    it('S5: the phone cannot let an unticked set go: this app never ticks it again, and asks again at its next look', async () => {
      native.forgetQueuedTicks = () => false;
      openApp();
      done();
      await saved();
      tapRow('s2');
      frontListener('active');
      await saved();
      expect(kept()).toHaveLength(1);
      expect(sets()[1].done).toBe(false);
      native.forgetQueuedTicks = listParts.forgetQueuedTicks;
      frontListener('active');
      await saved();
      expect(list).toBeNull();
      expect(sets()[1].done).toBe(false);
    });

    it('S6: what the app does not save goes in the same run: another workout, no weight, no numbers', () => {
      keepOnly([
        { ...waitingSet('s2', 4_900_000, { w: 60, r: 8, unit: 'kg' }), workout: 900_000 },
        { ...waitingSet('s2', 4_910_000, { r: 7, unit: 'kg' }), values: 'none' },
        { workout: 1_000_000, exKey: 'a', setKey: 's3', at: 4_920_000, label: 'Bench Press, set 3', values: 'none' },
      ]);
      openApp();
      expect(list).toBeNull();
      expect(asked.map((a) => [a.at, a.done])).toEqual([[4_900_000, false], [4_910_000, false], [4_920_000, false]]);
      expect(sets().map((s) => s.done)).toEqual([true, false, false]);
      nothingShown();
    });

    it('a Done that the app does not tick never comes into the list: another hint, over 3 hours old, an older workout', () => {
      const keep = vi.fn(listParts.keepQueuedTick);
      native.keepQueuedTick = keep;
      vi.setSystemTime(20_000_000);
      openApp();
      done({ at: 19_999_000, log: undefined, values: '70|8||' });
      done({ at: 20_000_000 - 3 * 60 * 60_000 - 1 });
      done({ at: 19_999_000, workout: 900_000 });
      expect(pending).toBeNull();
      expect(sets()[1].done).toBe(false);
      expect(keep).not.toHaveBeenCalled();
      done({ at: 19_999_000 }); // the same way takes one that counts
      expect(keep).toHaveBeenCalledTimes(1);
    });

    it('a typed 85 over the hint 80: the list has the 85, and so has a start from before the typing', () => {
      openApp();
      useActiveWorkout.getState().updateSet('a', 's2', { weightKg: 85 });
      done({ log: undefined, values: '80|8||' });
      expect(kept().map((q) => q.values)).toEqual(['85|8||']);
      appEnds();
      expect(sets()[1]).toMatchObject({ done: true, weightKg: 85, reps: 8 });
    });

    it.each<[boolean, { weightKg: number; reps: number }, string[][], number]>([
      [true, { weightKg: 62.5, reps: 8 }, [['a', 's2']], 4_950_000],
      [false, { weightKg: 60, reps: 8 }, [], 4_900_000],
    ])("S7: Done again while the app opens; the entry is the app's own (byApp %s)", async (byApp, numbers, rests, at) => {
      keepOnly([{ ...waitingSet('s2', 4_900_000, { w: 60, r: 8, unit: 'kg' }), ...(byApp ? { byApp } : {}) }]);
      pending = lateSet({ at: 4_950_000, log: '{"w":62.5,"r":8,"unit":"kg"}' });
      start();
      useActiveWorkout.setState({ hydrated: true });
      expect(sets()[1]).toMatchObject({ done: true, ...numbers });
      expect(ticks).toEqual(rests); // the app's own Done had its rest in an app that ended: the new one starts it; the phone's own runs
      expect(kept().map((q) => q.at)).toEqual([at]);
      expect(pending).toBeNull();
      await saved();
      expect(list).toBeNull();
    });

    it('S7: Done again, but a set ticked in the same look changed the hint: he ticks and unticks it by hand, and no later look ticks it', async () => {
      keepOnly([
        { ...waitingSet('s3', 4_900_000, {}), log: undefined, byApp: true } as Kept,
        waitingSet('s2', 4_910_000, { w: 90, r: 8, unit: 'kg' }),
      ]);
      pending = lateSet({ setKey: 's3', at: 4_950_000, log: undefined, values: '80|8||' });
      start();
      useActiveWorkout.setState({ hydrated: true });
      expect(sets().map((s) => s.done)).toEqual([true, true, false]); // s2 went in with 90 kg, so the 80 of s3 is an old hint
      tapRow('s3');
      tapRow('s3');
      frontListener('active');
      await saved();
      expect(sets()[2].done).toBe(false);
      expect(list).toBeNull();
    });

    describe('S8: a set that cannot be ticked', () => {
      const BAD_AT = 4_900_000;
      const breakFirst = (): void =>
        setBeforeActivity((at) => {
          if (at === BAD_AT) throw new Error('bad set');
        });
      /** Three sets wait, and the first one goes wrong: the app starts, and the other two are saved. */
      const startWithABadSet = async (): Promise<void> => {
        useActiveWorkout.setState({
          exercises: [card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2'), row('s3'), row('s4')])],
        });
        const log = { w: 82.5, r: 7, unit: 'kg' };
        keepOnly([waitingSet('s2', BAD_AT, log), waitingSet('s3', 4_910_000, log), waitingSet('s4', 4_920_000, log)]);
        breakFirst();
        expect(openApp).not.toThrow();
        expect(sets().map((s) => s.done)).toEqual([true, false, true, true]);
        await saved();
        expect(kept().map((q) => q.setKey)).toEqual(['s2']);
        await vi.dynamicImportSettled();
        expect(report.caught).toHaveBeenCalledWith('watch set', expect.objectContaining({ message: 'bad set' }));
      };

      it('the next look ticks it, and after the save nothing waits', async () => {
        await startWithABadSet();
        frontListener('active');
        expect(sets()[1].done).toBe(false); // still wrong
        expect(kept().map((q) => q.setKey)).toEqual(['s2']);
        setBeforeActivity(null);
        frontListener('active');
        expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, doneAt: BAD_AT });
        await saved();
        expect(list).toBeNull();
        expect(ticks).toEqual([]);
      });

      it('they tick it by hand: it goes at the next look, after the save', async () => {
        await startWithABadSet();
        setBeforeActivity(null);
        tapRow('s2');
        expect(sets()[1].done).toBe(true);
        frontListener('active');
        await saved();
        expect(list).toBeNull();
      });

      it('they tick it by hand and untick it: no later start ticks it', async () => {
        await startWithABadSet();
        setBeforeActivity(null);
        tapRow('s2');
        tapRow('s2');
        expect(list).toBeNull();
        appEnds();
        expect(sets()[1].done).toBe(false);
      });

      it.each<[string, () => void]>([
        ['they delete it', () => useActiveWorkout.getState().removeSet('a', 's2')],
        ['another workout is open', () => useActiveWorkout.setState({ startedAt: 2_000_000 })],
      ])('%s: the next look lets it go', async (_name, act) => {
        await startWithABadSet();
        act();
        frontListener('active');
        expect(list).toBeNull();
      });

      it('a Done with the app open goes wrong: nothing stops, the set stays with the phone, and the next look ticks it with no rest', async () => {
        setBeforeActivity(() => {
          throw new Error('bad set');
        });
        openApp();
        expect(() => done()).not.toThrow();
        expect(pending).toBeNull();
        expect(sets()[1].done).toBe(false);
        await saved();
        expect(kept().map((q) => q.setKey)).toEqual(['s2']);
        setBeforeActivity(null);
        frontListener('active');
        expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 7, rpe: 8, doneAt: 4_999_000 });
        expect(ticks).toEqual([]);
        await saved();
        expect(list).toBeNull();
      });
    });
  });
});

// R-674 (owner, 29 Nov 2026, item 9d): one rest clock. The watch starts its rest at its own Done and sends that
// moment ("at"); the phone starts its rest from the same moment, so both show the same time left.
describe('R-674: the phone rest starts at the watch Done', () => {
  it('reads the watch Done time, and leaves it out when the watch sent none', () => {
    expect(parseWatchLog('{"w":22.5,"r":16,"rpe":8,"unit":"kg","at":1764400000000}')).toEqual({ w: 22.5, r: 16, rpe: 8, unit: 'kg', at: 1_764_400_000_000 });
    // An older watch app: no time, the same answer as before.
    expect(parseWatchLog('{"w":22.5,"r":16,"unit":"kg"}')).toEqual({ w: 22.5, r: 16, rpe: null, unit: 'kg' });
    // A time that is not a real one is dropped.
    expect(parseWatchLog({ w: 20, r: 5, at: 'soon' })).toEqual({ w: 20, r: 5, rpe: null, unit: 'kg' });
    expect(parseWatchLog({ w: 20, r: 5, at: -3 })).toEqual({ w: 20, r: 5, rpe: null, unit: 'kg' });
  });

  it('starts the rest from the watch Done when that time is believable', () => {
    const now = 10_000_000;
    // Sent 4 s after Done (the effort question held it): the rest started 4 s ago.
    expect(watchRestStart(now - 4_000, now, 120)).toBe(now - 4_000);
    // No time from the watch: now, as before.
    expect(watchRestStart(undefined, now, 120)).toBe(now);
    // A watch clock ahead of the phone: never a rest from the future.
    expect(watchRestStart(now + 3_000, now, 120)).toBe(now);
    // Older than 10 minutes: a clock that is wrong, so now.
    expect(watchRestStart(now - WATCH_AT_MAX_MS - 1, now, 900)).toBe(now);
    expect(WATCH_AT_MAX_MS).toBe(600_000);
  });

  it('starts no rest when that rest already ran out on the watch', () => {
    const now = 10_000_000;
    // Done 3 minutes ago, a 2 minute rest: the watch already said "Rest over".
    expect(watchRestStart(now - 180_000, now, 120)).toBeNull();
    // No rest after this set: the time is kept (nothing starts anyway).
    expect(watchRestStart(now - 4_000, now, null)).toBe(now - 4_000);
  });
});

describe('R-674: the watch Done time reaches the rest', () => {
  const got: unknown[][] = [];
  let stop: () => void = () => undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000_000);
    got.length = 0;
    notes.length = 0;
    appState = 'active';
    useActiveWorkout.setState({
      hydrated: true,
      active: true,
      startedAt: 1_000_000,
      editingSessionId: null,
      pastLog: false,
      exercises: [card('a', 'Bench Press', [row('s1', { done: true, weightKg: 80, reps: 8 }), row('s2'), row('s3')])],
    });
    stop = startRestDone({ afterTick: (...a: unknown[]) => got.push(a), openSet: () => undefined });
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it('passes the watch Done time on with the tick', () => {
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 0, at: 4_999_000, open: false, label: 'Bench Press, set 2', log: '{"w":82.5,"r":8,"unit":"kg","at":4996000}' };
    doneListener?.({ kind: 'done' });
    expect(got).toEqual([['a', 's2', 4_996_000]]);
  });

  it('a watch with no Done time ticks as before', () => {
    pending = { workout: 1_000_000, exKey: 'a', setKey: 's2', endsAt: 0, at: 4_999_000, open: false, label: 'Bench Press, set 2', log: '{"w":82.5,"r":8,"unit":"kg"}' };
    doneListener?.({ kind: 'done' });
    expect(got).toEqual([['a', 's2', undefined]]);
  });
});
