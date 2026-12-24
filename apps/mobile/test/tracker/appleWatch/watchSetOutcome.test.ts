/**
 * R-1166 (openspec apple-watch-foundation, task 4.2): what a set from the Apple Watch does, and its answer. Each test
 * that proves a scenario of the spec carries that scenario's title.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'test' },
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

import type { SetAnswer, WatchSet } from '@/tracker/services/appleWatch/linkTypes';
import {
  watchSetOutcome,
  type LineRow,
  type LinkWorkoutState,
  type SavedSet,
  type WatchSetStep,
  type WorkoutLine,
} from '@/tracker/services/appleWatch/watchSetOutcome';
import { decideRestDone } from '@/tracker/services/restDone';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';

const START = 1_766_499_000_000;
const MIN = 60_000;
const NOW = START + 60 * MIN;

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
const set = (p: Partial<WatchSet> = {}): WatchSet => ({
  id: 'id-1',
  n: 1,
  workout: START,
  exKey: 'a',
  setKey: 'a1',
  label: 'Bench Press, set 1',
  values: '62.5|8||',
  w: 62.5,
  r: 8,
  rpe: null,
  unit: 'kg',
  at: NOW - 20_000,
  ...p,
});
const open = (exercises: DraftExercise[], o: { editingSessionId?: string | null; pastLog?: boolean; startedAt?: number } = {}): LinkWorkoutState => ({
  kind: 'open',
  workout: { active: true, startedAt: START, editingSessionId: null, pastLog: false, exercises, ...o },
});
const lineRow = (setKey: string, p: Partial<LineRow> = {}): LineRow => ({
  exKey: 'a',
  setKey,
  done: false,
  lt: 'weight_reps',
  exerciseId: 'id-a',
  weightKg: null,
  reps: null,
  durationSec: null,
  distanceM: null,
  ...p,
});
const savedSet = (weightKg: number, reps: number): SavedSet => ({ exerciseId: 'id-a', weightKg, reps, durationSec: null, distanceM: null });
const finished = (line: WorkoutLine | null, savedSets: SavedSet[]): LinkWorkoutState => ({ kind: 'finished', sessionId: 's-1', line, savedSets });
const run = (s: WatchSet, state: LinkWorkoutState, handled: SetAnswer | null = null, now = NOW): WatchSetStep => watchSetOutcome(s, state, handled, now);
/** The answer's kind, or what the step does when it has none. */
const kind = (step: WatchSetStep): string => (step.do === 'wait' ? 'wait' : step.answer.a);

describe('the workout is open', () => {
  it('late set, workout still open', () => {
    const at = NOW - 25 * MIN;
    const step = run(set({ at, rpe: 8.5 }), open([card('a', [row('a1'), row('a2')])]));
    expect(step).toEqual({
      do: 'tick',
      answer: { id: 'id-1', a: 'saved', label: 'Bench Press, set 1' },
      exKey: 'a',
      setKey: 'a1',
      fill: { weightKg: 62.5, reps: 8 },
      log: { w: 62.5, r: 8, rpe: 8.5, unit: 'kg', at },
      patch: {},
      rpe: null,
      at,
    });
  });

  it('a set 10 minutes and 1 second old is ticked, not ignored; 4 hours old too', () => {
    const w = { active: true, startedAt: START, editingSessionId: null, pastLog: false, exercises: [card('a', [row('a1')])] };
    for (const age of [10 * MIN + 1000, 4 * 60 * MIN]) {
      const now = START + 5 * 60 * MIN;
      const at = now - age;
      const step = run(set({ at }), { kind: 'open', workout: w }, null, now);
      expect(step).toMatchObject({ do: 'tick', at });
    }
    // The Android rule, which must never be used here, drops the older one without a word.
    const now = START + 5 * 60 * MIN;
    const req = { workout: START, exKey: 'a', setKey: 'a1', endsAt: 0, at: now - 4 * 60 * MIN, open: false, label: null, values: '62.5|8||' };
    expect(decideRestDone({ ...req, log: { w: 62.5, r: 8, rpe: null, unit: 'kg' } }, w, () => null, now)).toEqual({ do: 'ignore' });
  });

  it('row already ticked with the same numbers', () => {
    expect(kind(run(set(), open([card('a', [row('a1', { done: true, weightKg: 62.5, reps: 8 })])])))).toBe('already');
    // In pounds the watch has 0.1 lb: the same number on both screens is the same number.
    const lb = set({ unit: 'lb', w: 135.2, values: '61.34|8||' });
    expect(kind(run(lb, open([card('a', [row('a1', { done: true, weightKg: 61.34, reps: 8 })])])))).toBe('already');
  });

  it('row already ticked with other numbers', () => {
    const step = run(set(), open([card('a', [row('a1', { done: true, weightKg: 60, reps: 8 })])]));
    expect(step).toEqual({
      do: 'answer',
      answer: { id: 'id-1', a: 'differs', label: 'Bench Press, set 1', w: 60, r: 8, unit: 'kg' },
      sessionId: null,
      phone: { weightKg: 60, reps: 8, durationSec: null, distanceM: null },
    });
    expect(kind(run(set(), open([card('a', [row('a1', { done: true, weightKg: 62.5, reps: 7 })])])))).toBe('differs');
  });

  it('timed set with another time', () => {
    const plank = (s: DraftSet): LinkWorkoutState => open([card('a', [s], { name: 'Plank', logType: 'time' })]);
    const watch = set({ values: '0|0|60|', w: null, r: null });
    const step = run(watch, plank(row('a1', { done: true, durationSec: 45 })));
    expect(step).toMatchObject({ do: 'answer', answer: { a: 'differs' }, phone: { durationSec: 45 } });
    expect(kind(run(watch, plank(row('a1', { done: true, durationSec: 60 }))))).toBe('already');
  });

  it('a timed set is saved with its own seconds and effort, also over a time typed on the phone', () => {
    const step = run(set({ values: '0|0|60|', w: null, r: null, rpe: 9 }), open([card('a', [row('a1', { durationSec: 45 })], { logType: 'time' })]));
    expect(step).toMatchObject({ do: 'tick', log: null, patch: { durationSec: 60 }, rpe: 9, fill: { durationSec: 60 } });
  });

  it('a time typed on the phone never joins a set that has only metres', () => {
    const step = run(set({ values: '0|0||500', w: null, r: null }), open([card('a', [row('a1', { durationSec: 300 })], { logType: 'time_distance' })]));
    expect(step).toMatchObject({ do: 'tick', patch: { durationSec: null }, fill: { distanceM: 500 } });
  });

  it('metres within 1 are the same distance', () => {
    const run5k = (m: number): LinkWorkoutState => open([card('a', [row('a1', { done: true, distanceM: m })], { logType: 'distance' })]);
    const watch = set({ values: '0|0||5000', w: null, r: null });
    expect(kind(run(watch, run5k(5000.8)))).toBe('already');
    expect(kind(run(watch, run5k(5002)))).toBe('differs');
  });

  it('the row was removed on the phone', () => {
    expect(run(set(), open([card('a', [row('a2')])]))).toEqual({
      do: 'answer',
      answer: { id: 'id-1', a: 'kept', label: 'Bench Press, set 1' },
      sessionId: null,
      phone: null,
    });
    // The exercise was swapped: the same card with new rows.
    expect(kind(run(set(), open([card('b', [row('a1')])])))).toBe('kept');
  });

  it('a number is missing', () => {
    const blank = set({ values: null, w: null });
    expect(kind(run(blank, open([card('a', [row('a1')])])))).toBe('kept');
    // A weight typed on the phone is not the watch's weight.
    expect(kind(run(blank, open([card('a', [row('a1', { weightKg: 80 })])])))).toBe('kept');
    // An empty weight in the values is not 0 kg.
    expect(kind(run(set({ values: '|8||', w: null }), open([card('a', [row('a1')])])))).toBe('kept');
    expect(kind(run(set({ values: null, r: null }), open([card('a', [row('a1')])])))).toBe('kept');
    // A pull-up with no added weight needs none.
    expect(kind(run(blank, open([card('a', [row('a1')], { logType: 'weighted' })])))).toBe('saved');
  });

  it('a Done time in the future', () => {
    expect(run(set({ at: NOW + 5 * MIN }), open([card('a', [row('a1')])]))).toMatchObject({ do: 'tick', at: NOW });
    // Before the workout began: the start.
    expect(run(set({ at: START - 5 * MIN }), open([card('a', [row('a1')])]))).toMatchObject({ do: 'tick', at: START });
  });

  it('the phone is correcting an old workout', () => {
    expect(run(set(), open([card('a', [row('a1')])], { editingSessionId: 's-9' }))).toEqual({ do: 'wait' });
    expect(run(set(), open([card('a', [row('a1')])], { pastLog: true }))).toEqual({ do: 'wait' });
    expect(run(set(), open([card('a', [row('a1')])], { startedAt: START + 1 }))).toEqual({ do: 'wait' });
  });
});

describe('the workout is finished', () => {
  const line: WorkoutLine = {
    rows: [lineRow('a1', { done: true, weightKg: 62.5, reps: 8 }), lineRow('a2', { weightKg: 65, reps: 6 }), lineRow('a3')],
    nTicked: 1,
    nAll: 2,
  };

  const ticked = [savedSet(62.5, 8)];
  const both = [savedSet(62.5, 8), savedSet(65, 6)];

  it('ticked on the phone, finished, then the watch copy arrives', () => {
    expect(run(set(), finished(line, ticked))).toMatchObject({ do: 'answer', sessionId: 's-1', answer: { a: 'already' } });
    expect(run(set({ r: 9 }), finished(line, ticked))).toMatchObject({ answer: { a: 'differs', w: 62.5, r: 8, unit: 'kg' } });
    // "Save them" at Finish: the row was saved with its numbers.
    expect(kind(run(set({ setKey: 'a2', w: 65, r: 6 }), finished(line, both)))).toBe('already');
    expect(kind(run(set({ setKey: 'a2' }), finished(line, both)))).toBe('differs');
    // Not chosen: the row was left out. A row with no numbers is never saved.
    expect(kind(run(set({ setKey: 'a2', w: 65, r: 6 }), finished(line, ticked)))).toBe('kept');
    expect(kind(run(set({ setKey: 'a3' }), finished(line, both)))).toBe('kept');
  });

  it('left out at Finish, then another set was added by editing: the row still counts as left out', () => {
    expect(kind(run(set({ setKey: 'a2', w: 65, r: 6 }), finished(line, [savedSet(62.5, 8), savedSet(50, 12)])))).toBe('kept');
    // A ticked row with the same numbers is no proof for the one that was left out.
    const twins: WorkoutLine = { ...line, rows: [line.rows[0], lineRow('a2', { weightKg: 62.5, reps: 8 })] };
    expect(kind(run(set({ setKey: 'a2' }), finished(twins, ticked)))).toBe('kept');
    expect(kind(run(set({ setKey: 'a2' }), finished(twins, [...ticked, ...ticked])))).toBe('already');
    // Help on an assisted move is stored as a negative weight.
    const help: WorkoutLine = { ...line, rows: [lineRow('a1', { lt: 'assisted', weightKg: 20, reps: 8 })] };
    expect(kind(run(set({ w: 20 }), finished(help, [savedSet(-20, 8)])))).toBe('already');
  });

  it('late set, workout already finished', () => {
    expect(run(set({ setKey: 'a3' }), finished(line, ticked))).toEqual({
      do: 'answer',
      answer: { id: 'id-1', a: 'kept', label: 'Bench Press, set 1' },
      sessionId: 's-1',
      phone: null,
    });
    // A workout this phone has no note of (a restored backup).
    expect(kind(run(set(), finished(null, both)))).toBe('kept');
  });
});

describe('no workout, no answer, or no sense', () => {
  it('the workout was discarded', () => {
    expect(kind(run(set(), { kind: 'none' }))).toBe('noWorkout');
  });

  it('erase, then a late set of the old member', () => {
    expect(run(set(), { kind: 'none' })).toMatchObject({ do: 'answer', answer: { a: 'noWorkout' }, sessionId: null });
  });

  it('the saved workout cannot be read at start', () => {
    expect(run(set(), { kind: 'unknown' })).toEqual({ do: 'wait' });
  });

  it('a set that cannot be read', () => {
    const w = open([card('a', [row('a1')])]);
    for (const bad of [set({ setKey: '' }), set({ exKey: '' }), set({ workout: 0 }), set({ w: 5000 }), set({ r: 5000 }), set({ w: -1 })]) {
      expect(kind(run(bad, w))).toBe('unreadable');
    }
    // The same limits for the numbers the row showed.
    expect(kind(run(set({ w: null, values: '5000|8||' }), w))).toBe('unreadable');
    const hold = open([card('a', [row('a1')], { logType: 'time' })]);
    expect(kind(run(set({ w: null, r: null, values: '0|0|400000|' }), hold))).toBe('unreadable');
    // Good numbers of its own: odd ones behind them do not matter.
    expect(kind(run(set({ values: '5000|8||' }), w))).toBe('saved');
    // An odd effort is dropped, and the set is saved. 9.5 is a good one and stays 9.5.
    expect(run(set({ rpe: 55 }), w)).toMatchObject({ do: 'tick', log: { rpe: null } });
    expect(run(set({ rpe: 9.5 }), w)).toMatchObject({ do: 'tick', log: { rpe: 9.5 } });
  });

  it('the member unticks a watch set', () => {
    const first: SetAnswer = { id: 'id-1', a: 'saved', label: 'Bench Press, set 1' };
    expect(run(set(), open([card('a', [row('a1')])]), first)).toEqual({ do: 'repeat', answer: first });
  });
});
