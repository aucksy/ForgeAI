/**
 * R-731 (C-64, 30 Nov 2026): the forgotten-workout pause (Forgotten Finish) must not depend on the
 * app being open, nor on a hold timer that was only opened. An hour with no set ticked or typed
 * pauses the workout, back-dated to the last set plus its rest, wherever the next action comes
 * from: the workout screen, the shade card or the watch (a queued tap at its own moment), typing.
 * The shade card (Android) is told when to pause itself (`idleClock`), from the same rule.
 * Design: docs/designs/R-731.md section 12.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'android' as string }));
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => 'normal', dismissRestOver: () => undefined, postDoneNote: () => undefined };
});
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: platform,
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

import * as finishCheck from '@/tracker/services/finishCheck';
import * as holdTimer from '@/tracker/services/holdTimerState';
import * as idlePause from '@/tracker/services/idlePause';
import * as liveClockMod from '@/tracker/services/liveClock';
import { NO_PAUSE, activeMs, pauseAt, resumeAt } from '@/tracker/services/workoutPause';
import { useActiveWorkout, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { tickFromWatch } from '@/tracker/services/restDoneRun';

// New exports this card adds, read loosely so the file typechecks before they exist.
type IdleTimes = { idleAt: number; pauseAt: number } | null;
type IdleArgs = Parameters<typeof finishCheck.idlePauseAt>[0];
const idleClock = (p: IdleArgs): IdleTimes => (finishCheck as unknown as { idleClock: (p: IdleArgs) => IdleTimes }).idleClock(p);
const idleClockNow = (now: number): IdleTimes => (idlePause as unknown as { idleClockNow: (n: number) => IdleTimes }).idleClockNow(now);
const watchIdleHydration = (): (() => void) => (idlePause as unknown as { watchIdleHydration: () => () => void }).watchIdleHydration();
const liveClock4 = (liveClockMod as unknown as { liveClock: (...a: unknown[]) => unknown }).liveClock;
const holdOpenAt = (now: number): boolean => (holdTimer.holdTimerOpen as unknown as (n?: number) => boolean)(now);
const updateSetAt = (exKey: string, setKey: string, patch: Partial<DraftSet>, at?: number): void =>
  (useActiveWorkout.getState().updateSet as unknown as (e: string, k: string, p: Partial<DraftSet>, a?: number) => void)(exKey, setKey, patch, at);

const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
const MIN = 60_000;

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;

function live(patch: Record<string, unknown>): void {
  useActiveWorkout.setState({
    active: true,
    hydrated: true,
    committing: false,
    startedAt: Date.now() - 30 * MIN,
    editingSessionId: null,
    pastLog: false,
    easyWeek: false,
    exercises: [],
    ...NO_PAUSE,
    ...patch,
  } as never);
}

beforeEach(() => {
  useRestTimer.setState({ endsAt: null, startedAt: null, source: null, defaultSec: 90 });
  holdTimer.noteHoldTimer(false);
});
afterEach(() => {
  useRestTimer.getState().skip();
  holdTimer.noteHoldTimer(false);
  vi.useRealTimers();
});

describe('idleClock: when the shade card should pause itself (pure, the same rule as idlePauseAt)', () => {
  const T0 = new Date(2026, 10, 30, 18, 0, 0, 0).getTime();

  it('running: an hour of trained time after the last set (+1 ms), paused back to the set plus its rest', () => {
    const p = { startedAt: T0, lastActionAt: T0 + 10 * MIN, restSec: 90, now: T0 + 20 * MIN, pause: NO_PAUSE };
    expect(idleClock(p)).toEqual({ idleAt: T0 + 70 * MIN + 1, pauseAt: T0 + 11.5 * MIN });
    // The same answer whatever moment it is asked (the card is not re-posted every second).
    expect(idleClock({ ...p, now: T0 + 55 * MIN })).toEqual(idleClock(p));
    // At idleAt the app's own rule pauses at the same moment.
    expect(finishCheck.idlePauseAt({ ...p, now: T0 + 70 * MIN + 1 })).toBe(T0 + 11.5 * MIN);
    expect(finishCheck.idlePauseAt({ ...p, now: T0 + 70 * MIN })).toBeNull();
  });

  it('a manual pause after the set moves the idle time by its length (trained time, not wall time)', () => {
    // Set at 0:10, paused 0:12-0:40 (28 min), now 0:50: idle at 0:10 + 60 + 28 min.
    const pause = resumeAt(pauseAt(NO_PAUSE, T0 + 12 * MIN), T0 + 40 * MIN);
    const got = idleClock({ startedAt: T0, lastActionAt: T0 + 10 * MIN, restSec: 90, now: T0 + 50 * MIN, pause });
    // That pause ended after the set's rest: the app's rule then never auto-pauses (Finish asks).
    expect(got).toBeNull();
    // A pause inside the rest (0:10:30-0:11:00) still counts as a break and moves the idle time.
    const short = resumeAt(pauseAt(NO_PAUSE, T0 + 10.5 * MIN), T0 + 11 * MIN);
    expect(idleClock({ startedAt: T0, lastActionAt: T0 + 10 * MIN, restSec: 90, now: T0 + 50 * MIN, pause: short })).toEqual({
      idleAt: T0 + 70.5 * MIN + 1,
      pauseAt: T0 + 11.5 * MIN,
    });
  });

  it('already paused: nothing to arm', () => {
    expect(idleClock({ startedAt: T0, lastActionAt: T0, restSec: 0, now: T0 + 5 * MIN, pause: pauseAt(NO_PAUSE, T0 + 2 * MIN) })).toBeNull();
  });

  it('the card clock carries the idle times while running, never while paused', () => {
    const idle = { idleAt: T0 + 70 * MIN + 1, pauseAt: T0 + 11.5 * MIN };
    // G2 review: the pause words ride with it, so the phone side never keeps its own copy.
    // R-919: the title and the self-pause sentence ("{time}" filled in by the card), not "Paused · ".
    const { PAUSED_TITLE, IDLE_TEXT, MEMBER_TEXT } = liveClockMod as unknown as Record<string, string>;
    expect(liveClock4(T0, NO_PAUSE, T0 + 20 * MIN, idle)).toEqual({
      base: T0,
      idleAt: idle.idleAt,
      pauseAt: idle.pauseAt,
      title: PAUSED_TITLE,
      text: IDLE_TEXT,
    });
    expect(liveClock4(T0, NO_PAUSE, T0 + 20 * MIN, null)).toEqual({ base: T0 });
    const paused = pauseAt(NO_PAUSE, T0 + 12 * MIN);
    expect(liveClock4(T0, paused, T0 + 20 * MIN, idle)).toEqual({ paused: 12 * MIN, title: PAUSED_TITLE, text: MEMBER_TEXT, idleText: IDLE_TEXT });
  });

  it('the phone card pauses after the same hour as the app (WorkoutCard.kt IDLE_MS)', () => {
    const kt = read('modules/forge-rest/android/src/main/java/com/forgeai/rest/WorkoutCard.kt');
    const m = /const val IDLE_MS = (\d+)L \* (\d+)_?(\d*)L/.exec(kt);
    expect(m).not.toBeNull();
    expect(Number(m![1]) * Number(`${m![2]}${m![3]}`)).toBe(finishCheck.IDLE_MS);
  });
});

describe.each(['android', 'ios'])('a tick or typing after an idle hour is paused first, with "Count it" (%s)', (os) => {
  beforeEach(() => {
    platform.OS = os;
  });

  it('a set ticked two hours after the last one (shade, watch or screen): the idle stretch is left out and offered back', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2', { weightKg: 60, reps: 8 })], { restSec: 90 })] });
    useActiveWorkout.getState().toggleDone('a', 'a2', undefined, now - MIN);
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.pauses).toEqual([{ from: last + 90_000, to: now - MIN }]);
    expect(s.autoSpan).toEqual({ from: last + 90_000, to: now - MIN });
    expect(activeMs(start, s, now - MIN)).toBe(11.5 * MIN);
  });

  it('typing a number two hours after the last set: the same', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    useActiveWorkout.getState().updateSet('a', 'a2', { weightKg: 62.5 });
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.autoSpan?.from).toBe(last + 90_000);
    expect(s.pauses).toHaveLength(1);
  });

  it('a watch set saved later, logged 80 min after the last set: paused at ITS moment, not when the app opened', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    const at = start + 80 * MIN;
    expect(tickFromWatch('a', 'a2', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, at)).toBeNull();
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.pauses).toEqual([{ from: last + 90_000, to: at }]);
    expect(s.autoSpan).toEqual({ from: last + 90_000, to: at });
  });

  it('G2 review: a watch set logged 30 min after the last one and saved two hours later pauses nothing', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2'), row('a3')], { restSec: 90 })] });
    expect(tickFromWatch('a', 'a2', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, last + 30 * MIN)).toBeNull();
    const s = useActiveWorkout.getState();
    expect({ pausedAt: s.pausedAt, pauses: s.pauses, autoSpan: s.autoSpan }).toEqual({ pausedAt: null, pauses: [], autoSpan: null });
  });

  it('two watch sets saved together, 80 min apart: the gap between THEM is paused (the numbers keep their own moment)', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const at1 = start + 10 * MIN;
    const at2 = at1 + 80 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1'), row('a2'), row('a3')], { restSec: 90 })] });
    tickFromWatch('a', 'a1', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, at1);
    tickFromWatch('a', 'a2', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, at2);
    expect(useActiveWorkout.getState().pauses).toEqual([{ from: at1 + 90_000, to: at2 }]);
  });

  it('a watch set done before HER pause and received later leaves her pause alone', () => {
    const now = Date.now();
    const start = now - 60 * MIN;
    const done = start + 35 * MIN;
    const paused = start + 40 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1'), row('a2')], { restSec: 90 })], pausedAt: paused, pausedAuto: false });
    expect(tickFromWatch('a', 'a1', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, done)).toBeNull();
    const s = useActiveWorkout.getState();
    expect(s.exercises[0].sets[0]).toMatchObject({ done: true, doneAt: done });
    expect({ pausedAt: s.pausedAt, pausedTotalMs: s.pausedTotalMs, pauses: s.pauses }).toEqual({ pausedAt: paused, pausedTotalMs: 0, pauses: [] });
    // The break stays out of the workout time: 40 minutes, also now.
    expect(activeMs(start, { pausedAt: s.pausedAt, pausedTotalMs: s.pausedTotalMs, pauses: s.pauses }, now)).toBe(40 * MIN);
  });

  it('a watch set done AFTER her pause began ends that pause at the set, as before', () => {
    const now = Date.now();
    const start = now - 60 * MIN;
    const paused = start + 40 * MIN;
    const done = start + 45 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1'), row('a2')], { restSec: 90 })], pausedAt: paused, pausedAuto: false });
    expect(tickFromWatch('a', 'a1', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, done)).toBeNull();
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.pauses).toEqual([{ from: paused, to: done }]);
  });

  it('typing a queued set at its own moment: the pause ends then, not now', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    updateSetAt('a', 'a2', { weightKg: 62.5 }, start + 80 * MIN);
    const s = useActiveWorkout.getState();
    expect(s.pauses).toEqual([{ from: last + 90_000, to: start + 80 * MIN }]);
    expect(s.exercises[0].sets.find((x) => x.key === 'a2')?.editedAt).toBe(start + 80 * MIN);
  });

  it('copying a set down after an idle hour: the same pause and "Count it"', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({
      startedAt: start,
      exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2', { weightKg: 60, reps: 8 }), row('a3')], { restSec: 90 })],
    });
    useActiveWorkout.getState().copySetDown('a', 'a2', null);
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.autoSpan?.from).toBe(last + 90_000);
  });

  it('a timed set finished after an idle hour: paused, and its own seconds counted (resumed at its start)', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    useActiveWorkout.getState().completeTimedSet('a', 'a2', 60);
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.autoSpan).toEqual({ from: last + 90_000, to: now - 60_000 });
  });

  it('a shade tap kept at 10:30 and saved at 11:15 (last set 10:00): never idle, nothing paused', () => {
    const now = Date.now();
    const start = now - 80 * MIN;
    const last = start + 5 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2', { weightKg: 60, reps: 8 })], { restSec: 90 })] });
    useActiveWorkout.getState().toggleDone('a', 'a2', undefined, last + 30 * MIN);
    const s = useActiveWorkout.getState();
    expect({ pausedAt: s.pausedAt, pauses: s.pauses, autoSpan: s.autoSpan }).toEqual({ pausedAt: null, pauses: [], autoSpan: null });
  });

  it('a set ticked 20 minutes after the last one: no pause (the normal workout)', () => {
    const now = Date.now();
    const start = now - 40 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: now - 20 * MIN }), row('a2', { weightKg: 60, reps: 8 })], { restSec: 90 })] });
    useActiveWorkout.getState().toggleDone('a', 'a2', undefined);
    expect(useActiveWorkout.getState().pauses).toEqual([]);
  });

  it('logging a past workout or editing a saved one: never paused', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    for (const patch of [{ pastLog: true }, { editingSessionId: 's1' }]) {
      live({ ...patch, startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: start + MIN }), row('a2', { weightKg: 60, reps: 8 })], { restSec: 90 })] });
      useActiveWorkout.getState().toggleDone('a', 'a2', undefined);
      expect(useActiveWorkout.getState().pauses).toEqual([]);
    }
  });
});

describe('the hold timer blocks the pause only once its clock has started', () => {
  it('the sheet marks the timer in use from its started clock, not from being open', () => {
    const src = read('src/tracker/components/HoldTimerSheet.tsx');
    expect(src).not.toMatch(/noteHoldTimer\(visible\)/);
    expect(src).toMatch(/noteHoldTimer\(visible && \(?started/);
  });

  it('a started hold timer moves the card idle time to an hour after it started (never off for good)', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    live({ startedAt: now - 30 * MIN, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: now - 20 * MIN })], { restSec: 90 })] });
    expect(idleClockNow(now)).toEqual({ idleAt: now + 40 * MIN + 1, pauseAt: now - 20 * MIN + 90_000 });
    holdTimer.noteHoldTimer(true);
    expect(idleClockNow(now)).toEqual({ idleAt: now + 60 * MIN + 1, pauseAt: now - 20 * MIN + 90_000 });
  });

  it('G2 review: a hold timer left running blocks the pause for an hour at most', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    holdTimer.noteHoldTimer(true);
    expect(holdOpenAt(now + 30 * MIN)).toBe(true);
    expect(holdOpenAt(now + 60 * MIN + 1)).toBe(false);
  });

  it('G2 review: starting the hold timer after an idle hour pauses first, then ends that pause (R-919 B3); the set counts', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    holdTimer.noteHoldTimer(true);
    // R-919 (B3): the idle hour is paused back-dated, and starting the timer ends it now ("Count it").
    expect(useActiveWorkout.getState().pausedAt).toBeNull();
    expect(useActiveWorkout.getState().pausedAuto).toBe(false);
    expect(useActiveWorkout.getState().autoSpan).toEqual({ from: last + 90_000, to: now });
    vi.setSystemTime(now + 60_000);
    useActiveWorkout.getState().completeTimedSet('a', 'a2', 60);
    expect(useActiveWorkout.getState().autoSpan).toEqual({ from: last + 90_000, to: now });
  });

  it('the card hears when the hold timer starts or stops (it re-posts without the idle time)', () => {
    const heard: boolean[] = [];
    const off = (holdTimer as unknown as { onHoldTimer: (fn: (open: boolean) => void) => () => void }).onHoldTimer((o) => heard.push(o));
    holdTimer.noteHoldTimer(true);
    holdTimer.noteHoldTimer(true);
    holdTimer.noteHoldTimer(false);
    off();
    holdTimer.noteHoldTimer(true);
    expect(heard).toEqual([true, false]);
  });
});

describe('cold start: checked once the saved workout is read back', () => {
  it('hydrated false -> true with a workout idle for two hours: paused 3 s later, back-dated', () => {
    vi.useFakeTimers();
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    live({ hydrated: false, active: false, startedAt: null, exercises: [] });
    const stop = watchIdleHydration();
    live({ hydrated: true, startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: start + 10 * MIN })], { restSec: 90 })] });
    vi.advanceTimersByTime(3500);
    stop();
    expect(useActiveWorkout.getState().pausedAt).toBe(start + 11.5 * MIN);
    expect(useActiveWorkout.getState().pausedAuto).toBe(true);
  });
});
