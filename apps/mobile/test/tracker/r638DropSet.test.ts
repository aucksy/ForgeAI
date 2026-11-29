/**
 * R-638 (owner, 28 Nov 2026; built on his yes of 29 Nov 2026 19:08 IST, approval item 4b): "Add drop set" in the
 * exercise card's ••• menu, right under "Add warm-up sets". One tap adds one "D" row after the last set. No rest timer
 * runs before a drop set ("If there's a drop set after a set, then there should not be no rest timer there"); where the
 * rest would show, the card says "Drop set next · no rest". Design: docs/designs/R-638.md (sections 3, 5 and 9).
 *
 * Tests first: BUILT = false lands these as it.fails (shared main CI stays green); the build flips it to true.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const restStarts: number[] = [];
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async (endsAt: number) => {
    restStarts.push(endsAt);
  },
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
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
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

import * as rulesMod from '@/tracker/services/restRules';
import { afterSetCompleted } from '@/tracker/services/restRules';
import { afterTick } from '@/tracker/services/tickFollowUp';
import { liveCardContent } from '@/tracker/services/liveCard';
import { livePlan } from '@/tracker/services/livePlan';
import { NO_PAUSE } from '@/tracker/services/workoutPause';
import * as storeMod from '@/tracker/store/activeWorkoutStore';
import { beatRows, fillForSet, useActiveWorkout, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';

const BUILT = true;
const check = BUILT ? it : it.fails;

// The new pieces, reached without naming them in types until they exist.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rules = rulesMod as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const store = storeMod as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (): any => useActiveWorkout.getState();

const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
const MIN = 60_000;

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const warm = (key: string, p: Partial<DraftSet> = {}): DraftSet => row(key, { isWarmup: true, ...p });
const drop = (key: string, p: Partial<DraftSet> = {}): DraftSet => row(key, { setType: 'drop', ...p });
const card = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
const kinds = (sets: readonly DraftSet[]) => sets.map((s) => (s.isWarmup ? 'W' : s.setType === 'drop' ? 'D' : s.setType === 'failure' ? 'F' : 'N'));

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
    lastDeleted: null,
    ...NO_PAUSE,
    ...patch,
  } as never);
}

beforeEach(() => {
  restStarts.length = 0;
  useRestTimer.setState({ endsAt: null, startedAt: null, source: null, defaultSec: 90 });
});
afterEach(() => {
  useRestTimer.getState().skip();
});

// ------------------------------------------------------------------ the menu row
describe('R-638: "Add drop set" in the exercise menu', () => {
  check('the row sits right under "Add warm-up sets", only when a drop set can be added, and closes the menu', () => {
    const src = read('src/tracker/components/ExerciseLogCard.tsx');
    const warmAt = src.indexOf('label="Add warm-up sets"');
    const dropAt = src.indexOf('label="Add drop set"');
    expect(warmAt).toBeGreaterThan(0);
    expect(dropAt).toBeGreaterThan(warmAt);
    // Nothing else between the two rows (the next row after warm-ups is the drop row).
    // R-637 round 2: the card menu's rows are MenuRow.
    expect(src.slice(warmAt, dropAt).match(/<MenuRow/g) ?? []).toHaveLength(1);
    const block = src.slice(dropAt - 400, dropAt + 500);
    expect(block).toMatch(/canAddDropSet\(/);
    expect(block).toMatch(/setSheet\(null\)/);
    expect(block).toMatch(/addDropSet\(/);
  });

  check('canAddDropSet: weight × reps with a normal or failure set; never warm-ups only, other kinds or compact', () => {
    const can = store.canAddDropSet as (ex: DraftExercise, compact?: boolean) => boolean;
    expect(can(card('a', [row('s1')]))).toBe(true);
    expect(can(card('a', [row('s1')], { logType: 'weight_reps' }))).toBe(true);
    expect(can(card('a', [warm('w1'), row('f1', { setType: 'failure' })]))).toBe(true);
    expect(can(card('a', [warm('w1'), warm('w2')]))).toBe(false);
    expect(can(card('a', []))).toBe(false);
    expect(can(card('a', [drop('d1')]))).toBe(false);
    for (const logType of ['reps', 'weighted', 'assisted', 'time', 'distance'] as const) {
      expect(can(card('a', [row('s1')], { logType: logType as never }))).toBe(false);
    }
    expect(can(card('a', [row('s1')]), true)).toBe(false);
  });
});

// ------------------------------------------------------------------ where the row goes
describe('R-638: addDropSet puts one empty "D" row after the last set', () => {
  check('after the last normal set', () => {
    live({ exercises: [card('a', [warm('w1'), row('s1'), row('s2'), row('s3')])] });
    act().addDropSet('a');
    const sets = useActiveWorkout.getState().exercises[0].sets;
    expect(kinds(sets)).toEqual(['W', 'N', 'N', 'N', 'D']);
    expect(sets[4]).toMatchObject({ weightKg: null, reps: null, isWarmup: false, done: false, setType: 'drop' });
    expect(new Set(sets.map((s) => s.key)).size).toBe(5);
  });

  check('after drops already there (two taps = two drops), never between a set and its own drops', () => {
    live({ exercises: [card('a', [row('s1'), row('s2'), drop('d1')])] });
    act().addDropSet('a');
    act().addDropSet('a');
    expect(kinds(useActiveWorkout.getState().exercises[0].sets)).toEqual(['N', 'N', 'D', 'D', 'D']);
  });

  check('a trailing warm-up row (a Hevy import) stays after the new drop', () => {
    live({ exercises: [card('a', [row('s1'), row('s2'), warm('w9')])] });
    act().addDropSet('a');
    expect(kinds(useActiveWorkout.getState().exercises[0].sets)).toEqual(['N', 'N', 'D', 'W']);
  });

  check('after a failure set too, and done rows stay as they are', () => {
    live({ exercises: [card('a', [row('s1', { weightKg: 60, reps: 8, done: true }), row('f1', { setType: 'failure', weightKg: 60, reps: 6, done: true })])] });
    act().addDropSet('a');
    const sets = useActiveWorkout.getState().exercises[0].sets;
    expect(kinds(sets)).toEqual(['N', 'F', 'D']);
    expect(sets.slice(0, 2).every((s) => s.done)).toBe(true);
  });

  check('other exercises and superset partners are untouched', () => {
    live({ exercises: [card('a', [row('a1')], { supersetGroup: 1 }), card('b', [row('b1')], { supersetGroup: 1 }), card('c', [row('c1')])] });
    const before = useActiveWorkout.getState().exercises;
    act().addDropSet('a');
    const after = useActiveWorkout.getState().exercises;
    expect(kinds(after[0].sets)).toEqual(['N', 'D']);
    expect(after[1]).toEqual(before[1]);
    expect(after[2]).toEqual(before[2]);
    expect(after.map((e) => e.supersetGroup ?? null)).toEqual([1, 1, null]);
  });

  check("clears that exercise's swipe undo (no \"same position\" puzzle)", () => {
    live({ exercises: [card('a', [row('s1'), row('s2'), row('s3')])] });
    useActiveWorkout.getState().deleteSetWithUndo('a', 's2');
    expect(useActiveWorkout.getState().lastDeleted).not.toBeNull();
    act().addDropSet('a');
    expect(useActiveWorkout.getState().lastDeleted).toBeNull();
  });

  check('no main set (warm-ups only) or another kind of exercise: nothing is added', () => {
    live({ exercises: [card('a', [warm('w1')]), card('b', [row('b1')], { logType: 'reps' as never })] });
    act().addDropSet('a');
    act().addDropSet('b');
    const ex = useActiveWorkout.getState().exercises;
    expect(kinds(ex[0].sets)).toEqual(['W']);
    expect(kinds(ex[1].sets)).toEqual(['N']);
  });

  check('the new row hints last time\'s drop at the same drop place, else nothing (today\'s rule)', () => {
    live({
      exercises: [
        card('a', [row('s1', { weightKg: 100, reps: 5, done: true })], { previousSets: [{ weightKg: 95, reps: 5 }, { weightKg: 70, reps: 8, setType: 'drop' }] }),
        card('b', [row('b1', { weightKg: 100, reps: 5, done: true })]),
      ],
    });
    act().addDropSet('a');
    act().addDropSet('b');
    const [a, b] = useActiveWorkout.getState().exercises;
    expect(fillForSet(a, a.sets[1].key)).toEqual({ weightKg: 70, reps: 8 });
    expect(fillForSet(b, b.sets[1].key)).toBeNull();
  });
});

// ------------------------------------------------------------------ no rest before a drop
describe('R-638: no rest timer before a drop set (owner, 28 Nov 2026)', () => {
  check('a set with an unticked drop right after it: no rest', () => {
    const a = card('a', [row('s1', { done: true }), drop('d1')], { restSec: 120 });
    expect(afterSetCompleted([a], 'a', 's1', 90)).toEqual({ restSec: null, nextExKey: null });
  });

  check('a drop with a 2nd drop after it: no rest; the last drop rests as usual', () => {
    const a = card('a', [row('s1', { done: true }), drop('d1', { done: true }), drop('d2')]);
    expect(afterSetCompleted([a], 'a', 'd1', 90).restSec).toBeNull();
    a.sets[2].done = true;
    expect(afterSetCompleted([a], 'a', 'd2', 90).restSec).toBe(90);
  });

  it('a set whose drop is already ticked rests as usual (ticked out of order)', () => {
    const a = card('a', [row('s1', { done: true }), drop('d1', { done: true }), row('s2')]);
    expect(afterSetCompleted([a], 'a', 's1', 90).restSec).toBe(90);
  });

  it('warm-up, normal and failure sets with no drop next keep the same rest as before', () => {
    const a = card('a', [warm('w1', { done: true }), row('s1', { done: true }), row('f1', { setType: 'failure', done: true }), row('s2')], { restSec: 75 });
    expect(afterSetCompleted([a], 'a', 'w1', 90).restSec).toBe(75);
    expect(afterSetCompleted([a], 'a', 's1', 90).restSec).toBe(75);
    expect(afterSetCompleted([a], 'a', 'f1', 90).restSec).toBe(75);
  });

  check('a drop made the two-step way (Add set, then Drop set) and one from last time count the same', () => {
    // Two-step: a plain row turned into a drop with setSetType.
    live({ exercises: [card('a', [row('s1', { weightKg: 60, reps: 8 }), row('s2')], { restSec: 90 })] });
    useActiveWorkout.getState().setSetType('a', 's2', 'drop');
    useActiveWorkout.getState().toggleDone('a', 's1');
    afterTick('a', 's1');
    expect({ endsAt: useRestTimer.getState().endsAt, scheduled: restStarts.length }).toEqual({ endsAt: null, scheduled: 0 });
    // Last time's drop row (TG-08) is an ordinary unticked drop row: same rule.
    const b = card('b', [row('b1', { done: true }), drop('bd')], { previousSets: [{ weightKg: 60, reps: 8 }, { weightKg: 40, reps: 12, setType: 'drop' }] });
    expect(afterSetCompleted([b], 'b', 'b1', 90).restSec).toBeNull();
  });

  check('the tick starts no rest bar and schedules no "Rest is over" bell', () => {
    live({ exercises: [card('a', [row('s1', { weightKg: 60, reps: 8, done: true, doneAt: Date.now() }), drop('d1')], { restSec: 90 })] });
    afterTick('a', 's1');
    expect({ endsAt: useRestTimer.getState().endsAt, scheduled: restStarts.length }).toEqual({ endsAt: null, scheduled: 0 });
  });

  check('after "Add drop set" on a set already ticked, ticking the drop starts the normal rest', () => {
    live({ exercises: [card('a', [row('s1', { weightKg: 60, reps: 8, done: true, doneAt: Date.now() })], { restSec: 90 })] });
    act().addDropSet('a');
    const d = useActiveWorkout.getState().exercises[0].sets[1];
    useActiveWorkout.getState().updateSet('a', d.key, { weightKg: 40, reps: 10 });
    useActiveWorkout.getState().toggleDone('a', d.key);
    afterTick('a', d.key);
    expect(useRestTimer.getState().endsAt).not.toBeNull();
    expect(restStarts).toHaveLength(1);
  });

  it('a rest already running when the drop is added keeps running (the rule is decided at tick time)', () => {
    live({ exercises: [card('a', [row('s1', { weightKg: 60, reps: 8, done: true, doneAt: Date.now() }), row('s2')], { restSec: 90 })] });
    afterTick('a', 's1');
    const endsAt = useRestTimer.getState().endsAt;
    expect(endsAt).not.toBeNull();
    store.useActiveWorkout.getState().addDropSet?.('a');
    expect(useRestTimer.getState().endsAt).toBe(endsAt);
  });
});

// ------------------------------------------------------------------ superset (approval item 8c)
// Item 8c: in a superset, ticking A's set with A's own drop set next stays on A for the drop (no rest, no
// move to B). After the drop the round goes on as today: on to B with no rest, or the round's rest at its end.
describe('R-638 (8c): a superset stays on the exercise for its own drop set', () => {
  it("A's set with A's drop next: stay on A, no rest", () => {
    const a = card('a', [row('a1', { done: true }), drop('ad'), row('a2')], { supersetGroup: 1 });
    const b = card('b', [row('b1'), row('b2')], { supersetGroup: 1 });
    expect(afterSetCompleted([a, b], 'a', 'a1', 90)).toEqual({ restSec: null, nextExKey: null });
  });

  it("A's drop ticked: on to B as today, no rest yet", () => {
    const a = card('a', [row('a1', { done: true }), drop('ad', { done: true }), row('a2')], { supersetGroup: 1 });
    const b = card('b', [row('b1'), row('b2')], { supersetGroup: 1 });
    expect(afterSetCompleted([a, b], 'a', 'ad', 90)).toEqual({ restSec: null, nextExKey: 'b' });
  });

  it("the last exercise of the round with its own drop next: stay on it, no rest; its drop ends the round", () => {
    const a = card('a', [row('a1', { done: true }), row('a2')], { supersetGroup: 1 });
    const b = card('b', [row('b1', { done: true }), drop('bd'), row('b2')], { supersetGroup: 1 });
    expect(afterSetCompleted([a, b], 'b', 'b1', 90)).toEqual({ restSec: null, nextExKey: null });
    const bDone = card('b', [row('b1', { done: true }), drop('bd', { done: true }), row('b2')], { supersetGroup: 1 });
    expect(afterSetCompleted([a, bDone], 'b', 'bd', 90)).toEqual({ restSec: 90, nextExKey: 'a' });
  });

  check('"Drop set next · no rest" shows in a superset too', () => {
    const line = rules.dropNextLine as (exercises: readonly DraftExercise[], exKey: string, setKey: string, correcting: boolean) => string | null;
    const a = card('a', [row('a1', { done: true }), drop('ad')], { supersetGroup: 1 });
    const b = card('b', [row('b1', { done: true }), drop('bd')], { supersetGroup: 1 });
    expect(line([a, b], 'a', 'a1', false)).toBe('Drop set next · no rest');
    expect(line([a, b], 'b', 'b1', false)).toBe('Drop set next · no rest');
  });

  it('the live card (notification and watch) names A\'s drop next, not the partner', () => {
    const a = card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: 1 }), drop('ad', { weightKg: 40, reps: 10 }), row('a2')], { supersetGroup: 1 });
    const b = card('b', [row('b1', { weightKg: 20, reps: 10 })], { supersetGroup: 1, name: 'Cable Fly' });
    const c = liveCardContent({ startedAt: 1, exercises: [a, b] }, (ex, k) => fillForSet(ex, k), 'metric');
    expect(c.done?.setKey).toBe('ad');
  });
});

// ------------------------------------------------------------------ the drop set's name (approval item 8a)
// Item 8a (owner yes, 29 Nov 2026 20:16 IST): on the watch and in the phone's workout notification a drop set
// reads "Set 4 of 4 · drop" (exact words), so the member knows the next set is the drop. Tests first:
// Tests first: BUILT_8A = false landed these as it.fails; the 8a build flipped it to true.
const BUILT_8A = true;
const check8a = BUILT_8A ? it : it.fails;

describe('R-638 (8a): a drop set reads "Set 4 of 4 · drop" on the watch and in the notification', () => {
  check8a('the drop row of 3 sets + D is "Set 4 of 4 · drop"; the other rows are unchanged', async () => {
    const { setPosition } = await import('@/tracker/services/liveCard');
    const a = card('a', [warm('w1'), row('s1'), row('s2'), row('s3'), drop('d1')]);
    expect(setPosition(a, 'd1')).toBe('Set 4 of 4 · drop');
    expect(setPosition(a, 's3')).toBe('Set 3 of 4');
    expect(setPosition(a, 'w1')).toBe('Warm-up 1 of 1');
  });

  check8a('the notification line and the watch both name the drop set next', () => {
    const a = card('a', [row('s1', { weightKg: 60, reps: 8, done: true, doneAt: 1 }), drop('d1', { weightKg: 40, reps: 10 })], { name: 'Hip Thrust Machine' });
    const c = liveCardContent({ startedAt: 1, exercises: [a] }, (ex, k) => fillForSet(ex, k), 'metric');
    expect(c.done?.setKey).toBe('d1');
    expect(c.text.startsWith('Set 2 of 2 · drop · ')).toBe(true);
    expect(c.watch?.set).toBe('Set 2 of 2 · drop');
  });

  check8a('the app-closed plan names the drop set the same way (notification and watch while the app is closed)', () => {
    const a = card('a', [row('s1', { weightKg: 60, reps: 8 }), drop('d1', { weightKg: 40, reps: 10 })], { restSec: 120 });
    const p = livePlan({ startedAt: 1, exercises: [a] }, (ex, k) => fillForSet(ex, k), 'metric', 90);
    const sets = (p?.steps ?? []).map((s) => s.watch?.set ?? null);
    expect(sets).toContain('Set 1 of 2');
    expect(sets).toContain('Set 2 of 2 · drop');
  });

  it('the watch still reads the set number and count from "Set 4 of 4 · drop" (its parser finds "Set N of M")', () => {
    const kt = read('android/wear/src/main/java/com/forgeai/wear/WatchLayout.kt');
    expect(kt).toContain('Regex("Set +([0-9]+) +of +([0-9]+)")');
    expect(/Set +([0-9]+) +of +([0-9]+)/.exec('Set 4 of 4 · drop')?.slice(1)).toEqual(['4', '4']);
  });
});

// ------------------------------------------------------------------ app closed (notification / watch ticks)
describe('R-638: the app-closed plan (notification and watch ticks) has no rest before a drop', () => {
  check('the planned rest after the set before a drop is 0; after the drop it is the normal rest', () => {
    const a = card('a', [row('s1', { weightKg: 60, reps: 8 }), drop('d1', { weightKg: 40, reps: 10 }), row('s2', { weightKg: 60, reps: 8 })], { restSec: 120 });
    const p = livePlan({ startedAt: 1, exercises: [a] }, (ex, k) => fillForSet(ex, k), 'metric', 90);
    const rests = (p?.steps ?? []).filter((s) => s.setKey).map((s) => [s.setKey, s.rest]);
    expect(rests).toEqual([
      ['s1', 0],
      ['d1', 120],
      ['s2', 120],
    ]);
    // The watch is told the same rest (it starts its own only when cut off from the phone).
    expect(p?.steps[0].watch?.entry?.rest ?? 0).toBe(0);
  });
});

// ------------------------------------------------------------------ the explaining line
describe('R-638: "Drop set next · no rest" explains the missing rest', () => {
  check('the exact words', () => {
    expect(rules.DROP_NEXT_LINE).toBe('Drop set next · no rest');
  });

  check('shown under a ticked set whose next row is an unticked drop; gone once the drop is ticked or removed', () => {
    const line = (sets: DraftSet[], setKey: string, correcting: boolean): string | null => rules.dropNextLine([card('a', sets)], 'a', setKey, correcting);
    const sets = [row('s1', { done: true }), drop('d1'), drop('d2')];
    expect(line(sets, 's1', false)).toBe('Drop set next · no rest');
    // Not yet ticked: nothing to explain.
    expect(line([row('s1'), drop('d1')], 's1', false)).toBeNull();
    // Drop ticked → the next drop explains itself from the drop row; s1's line goes.
    const ticked = [row('s1', { done: true }), drop('d1', { done: true }), drop('d2')];
    expect(line(ticked, 's1', false)).toBeNull();
    expect(line(ticked, 'd1', false)).toBe('Drop set next · no rest');
    // Drop removed → no line.
    expect(line([row('s1', { done: true }), row('s2')], 's1', false)).toBeNull();
    // Correcting a past workout has no rest timer at all → no line.
    expect(line(sets, 's1', true)).toBeNull();
    // The last drop rests → no line.
    expect(line([row('s1', { done: true }), drop('d1', { done: true })], 'd1', false)).toBeNull();
  });

  check('every set that skips its rest for a drop shows the line (a missing rest is always explained)', () => {
    const line = (sets: DraftSet[], setKey: string, correcting: boolean): string | null => rules.dropNextLine([card('a', sets)], 'a', setKey, correcting);
    const shapes: DraftSet[][] = [
      [row('s1', { done: true }), drop('d1')],
      [warm('w1', { done: true }), row('s1', { done: true }), drop('d1'), row('s2')],
      [row('s1', { done: true }), drop('d1', { done: true }), drop('d2'), drop('d3')],
      [row('f1', { setType: 'failure', done: true }), drop('d1')],
    ];
    for (const sets of shapes) {
      const ex = card('a', sets);
      for (const s of sets.filter((x) => x.done)) {
        const noRest = afterSetCompleted([ex], 'a', s.key, 90).restSec == null;
        expect({ set: s.key, line: line(sets, s.key, false) != null }).toEqual({ set: s.key, line: noRest });
      }
    }
  });

  check('the card draws the line under the set row', () => {
    const src = read('src/tracker/components/ExerciseLogCard.tsx');
    expect(src).toMatch(/dropNextLine\(/);
  });
});

// ------------------------------------------------------------------ unchanged: kg Target box
describe('R-638: the target box after "Add drop set" (R-660 drop line not triggered)', () => {
  it('an added drop replaces no set: same target, no "is now a drop set" line', () => {
    const target = { weightKg: 60, beat: 'kg', setReps: [8, 8, 8] } as never;
    const prev = [{ weightKg: 60, reps: 8 }, { weightKg: 60, reps: 8 }, { weightKg: 60, reps: 8 }];
    const before = card('a', [row('s1'), row('s2'), row('s3')], { previousSets: prev });
    const after = card('a', [row('s1'), row('s2'), row('s3'), drop('d1')], { previousSets: prev });
    const b0 = beatRows(before, target);
    const b1 = beatRows(after, target);
    expect(b1?.target).toBe(b0?.target);
    expect(b1?.dropped).toBeUndefined();
  });
});
