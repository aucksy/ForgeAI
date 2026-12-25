/**
 * R-1154 part 3 (owner D4): the switch "Suggest my next weight and reps". Off = only the previous numbers: in the rows, the
 * previous total and its bar in the box, no Target, tip or badge anywhere. On (the default) = nothing changes: the whole
 * R-660 example pack gives the answers recorded before R-1154. The row numbers are those of
 * openspec/changes/simpler-exercise-card/examples.md.
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

const plan = vi.hoisted(() => ({ plus: true, asked: 0 }));
vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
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
    // The pretend storage of the phone: every native package is this one stub in the cloud run (vitest.config.ts).
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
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

// The Target store alone is under test here: one card, one Target, and the member's plan in our hand.
vi.mock('@/plan/memberPlanStore', async (orig) => {
  const real = (await orig()) as typeof import('@/plan/memberPlanStore');
  return { ...real, canUseNow: () => plan.plus };
});
vi.mock('@/tracker/services/coachTargets', () => ({
  getTargetsForCards: async (_day: string, cards: { key: string; exerciseId: string }[]) => {
    plan.asked += 1;
    return new Map(cards.map((c) => [c.key, { exerciseId: c.exerciseId, targetWeightKg: 62.5 }]));
  },
  getTargetsForLooseCards: async () => new Map(),
}));

import { SETTINGS_KEYS } from '@/backup/backupFormat';
import { parseWorkoutPlan, planRowView } from '@/components/chat/payload';
import { computeProgressionTarget, freeTarget, offTarget, rowTargetFill, targetBadge, targetLine, toEasyTarget, type ProgressionTarget } from '@/tracker/engine/progression';
import {
  beatPlan, kgLiveLine, kgProgress, lineGreen, liveBox, liveBoxShows, previousBoxFor, previousBoxOnCard, previousOnCard, previousPlan, repLiveLine, spokenBox, startPageLine, targetWhy,
} from '@/tracker/lib/kgTarget';
import { goalParts, goalText, todayGoalFrom, type GoalTarget } from '@/tracker/lib/todayGoal';
import { beatLine } from '@/tracker/phone/widgets';
import { fillForSet, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import { loadTargets, preloadTargets, suggestionsOn, targetQuery, targetSignature, useTargets } from '@/tracker/store/targetStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import type { Exercise } from '@/types/models';

import { packAnswers } from './r660PackRows';

const plain = (s: string): string => s.split(String.fromCharCode(160)).join(' ');
const src = (p: string): string => fs.readFileSync(path.join(__dirname, '../../src', p), 'utf8');
const kg = (n: number): string => `${Math.round(n).toLocaleString('en-US')} kg`;
const each = (w: number): string => `${w} kg`;
type Prev = { weightKg: number; reps: number; setType?: string };
const prev = (w: number, reps: number[]): Prev[] => reps.map((r) => ({ weightKg: w, reps: r }));
const BENCH = prev(60, [10, 9, 8]);

/** What the box says: its two lines while a set is open, else the finished lines. `done`: the reps of each set, null = open. */
function says(before: Prev[], done: (number | null)[], o: { kg?: number; logType?: string } = {}): string[] {
  const p = previousPlan(before, done.length, o.logType ?? 'weight_reps');
  if (!p) return ['no box'];
  const w = o.kg ?? before[0].weightKg;
  const g = kgProgress(p, done.map((r) => ({ weightKg: r == null ? null : w, reps: r, done: r != null, isWarmup: false })));
  if (liveBoxShows(g)) {
    const b = liveBox(p, g, kg, each);
    expect(b.titleOn).toBe('head');
    return [plain(b.head), plain(b.done)];
  }
  return plain(p.reps ? repLiveLine(p, g) : kgLiveLine(p, g, kg, each)).split(String.fromCharCode(10));
}

function target(range: [number, number], history: [number, number[]][], logType: 'weight_reps' | 'time' = 'weight_reps'): ProgressionTarget {
  return computeProgressionTarget({
    exercise: { id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise,
    target: { targetSets: 3, repRangeMin: range[0], repRangeMax: range[1] },
    history: history.map(([w, reps], i) => ({
      dateISO: `2026-12-${20 - i * 3}`,
      sets: reps.map((r) => (logType === 'time' ? { weightKg: 0, reps: 0, durationSec: r, rpe: null, setType: 'normal' as const } : { weightKg: w, reps: r, rpe: null, setType: 'normal' as const })),
    })),
    todayISO: '2026-12-22',
    logType,
    jump: 'standard',
  });
}
const UP = (): ProgressionTarget => target([8, 12], [[100, [12, 12, 12]]]);

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
function draft(sets: DraftSet[], over: Partial<DraftExercise> = {}): DraftExercise {
  return {
    key: 'c', exerciseId: 'bench', name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', logType: 'weight_reps', loadMode: 'one',
    previousSets: BENCH, previousWarmups: [], prevTyped: true, sets, ...over,
  } as unknown as DraftExercise;
}
const off = (): void => useTrackerPrefs.getState().setSuggestNext(false);

afterEach(() => {
  plan.plus = true;
  useTrackerPrefs.setState({ suggestNext: true });
});

describe('the setting (S1)', () => {
  const merge = (blob: unknown): boolean => {
    const m = useTrackerPrefs.persist.getOptions().merge;
    if (!m) throw new Error('no merge');
    return m(blob, useTrackerPrefs.getState()).suggestNext;
  };
  it('is on by default, and an old saved blob without it, or with a broken value, reads on', () => {
    expect(useTrackerPrefs.getState().suggestNext).toBe(true);
    expect([merge({ repRange: 'goal' }), merge({ suggestNext: 'no' }), merge({ suggestNext: null }), merge({ suggestNext: false })]).toEqual([true, true, true, false]);
  });
  it('travels in the backup', () => {
    expect(SETTINGS_KEYS['forgeai-tracker-prefs']).toContain('suggestNext');
  });
  it('the setter turns it off and on', () => {
    off();
    expect(useTrackerPrefs.getState().suggestNext).toBe(false);
    useTrackerPrefs.getState().setSuggestNext(true);
    expect(useTrackerPrefs.getState().suggestNext).toBe(true);
  });
});

describe('the Targets follow the switch (S2)', () => {
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
  const query = () => targetQuery('day1', [{ key: 'c', exerciseId: 'bench' }], { easy: false, effort: false, units: 'metric', gym: null });
  it('needs Plus and the switch', () => {
    expect(suggestionsOn()).toBe(true);
    off();
    expect(suggestionsOn()).toBe(false);
    useTrackerPrefs.setState({ suggestNext: true });
    plan.plus = false;
    expect(suggestionsOn()).toBe(false);
  });
  it('off gives no Target at once in an open workout, on brings them back', async () => {
    await loadTargets(query());
    expect(useTargets.getState().targets.size).toBe(1);
    const asked = plan.asked;
    off();
    expect([useTargets.getState().targets.size, useTargets.getState().plus]).toEqual([0, false]);
    expect(plan.asked).toBe(asked);
    useTrackerPrefs.getState().setSuggestNext(true);
    await settle();
    expect(useTargets.getState().targets.size).toBe(1);
  });
  it('on and off again before the Targets are read: none stays, also when that reading ends later', async () => {
    off();
    await loadTargets(query());
    const asked = plan.asked;
    useTrackerPrefs.getState().setSuggestNext(true);
    off();
    await settle();
    expect(plan.asked).toBe(asked + 1);
    expect([useTargets.getState().targets.size, useTargets.getState().plus]).toEqual([0, false]);
    useTrackerPrefs.getState().setSuggestNext(true);
    await settle();
    expect(useTargets.getState().targets.size).toBe(1);
  });
  it('Plus that ends or starts with the switch off changes neither the switch nor the empty Targets', async () => {
    off();
    plan.plus = false;
    await loadTargets(query());
    plan.plus = true;
    await loadTargets(query());
    expect([useTargets.getState().targets.size, useTrackerPrefs.getState().suggestNext]).toEqual([0, false]);
  });
  it('the signature changes with it, and a routine that is being started gets none', async () => {
    expect(targetSignature(query(), true)).not.toBe(targetSignature(query(), false));
    const opts = { easy: false, effort: false };
    expect((await preloadTargets('day1', ['bench'], opts)).size).toBe(1);
    off();
    expect((await preloadTargets('day1', ['bench'], opts)).size).toBe(0);
  });
});

describe('the rows show the previous numbers and nothing else (S3)', () => {
  const reps = (ex: DraftExercise, keys: string[]): (number | undefined)[] => keys.map((k) => fillForSet(ex, k, null)?.reps);
  const first = (n: number): DraftExercise => draft([row('s1', { weightKg: 60, reps: n, done: true }), row('s2'), row('s3')]);
  it('row 38: 60 kg with 10, 9 and 8', () => {
    off();
    expect(['s1', 's2', 's3'].map((k) => fillForSet(draft([row('s1'), row('s2'), row('s3')]), k, null))).toEqual(BENCH);
  });
  it('rows 72 and 73: set 1 done with 11 or with 8 reps leaves sets 2 and 3 at 9 and 8, and the done set stays', () => {
    off();
    for (const n of [11, 8]) {
      const ex = first(n);
      expect(reps(ex, ['s2', 's3'])).toEqual([9, 8]);
      expect(ex.sets[0]).toMatchObject({ weightKg: 60, reps: n, done: true });
    }
  });
  describe('another weight on a set above, when the previous sets had one weight', () => {
    const fills = (ex: DraftExercise, keys = ['s2', 's3']): unknown[] => keys.map((k) => fillForSet(ex, k, null));
    const at = (w: number | null, over: Partial<DraftExercise> = {}, s1: Partial<DraftSet> = { reps: 10, done: true }): DraftExercise =>
      draft([row('s1', { weightKg: w, ...s1 }), row('s2'), row('s3')], over);
    const pyramid = [{ weightKg: 60, reps: 10 }, { weightKg: 70, reps: 8 }, { weightKg: 80, reps: 6 }];
    it('set 1 done at 65 kg: sets 2 and 3 take 65 kg and keep their own reps; lighter too', () => {
      off();
      expect(fills(at(65))).toEqual([{ weightKg: 65, reps: 9 }, { weightKg: 65, reps: 8 }]);
      expect(fills(at(55))).toEqual([{ weightKg: 55, reps: 9 }, { weightKg: 55, reps: 8 }]);
    });
    it('typed and not ticked yet counts too; an open row that only shows its numbers does not', () => {
      off();
      expect(fills(at(65, {}, {}))).toEqual([{ weightKg: 65, reps: 9 }, { weightKg: 65, reps: 8 }]);
      expect(fills(at(null, {}, {}))).toEqual([{ weightKg: 60, reps: 9 }, { weightKg: 60, reps: 8 }]);
    });
    it('the nearest set with a weight leads: back to 60 kg on set 2 brings set 3 back', () => {
      off();
      const ex = draft([row('s1', { weightKg: 65, reps: 10, done: true }), row('s2', { weightKg: 60, reps: 9, done: true }), row('s3')]);
      expect(fills(ex, ['s3'])).toEqual([{ weightKg: 60, reps: 8 }]);
    });
    it('a pyramid stays on its own previous numbers, also a set with the weight of set 1 behind a heavier one', () => {
      off();
      expect(fills(at(65, { previousSets: pyramid } as Partial<DraftExercise>))).toEqual(pyramid.slice(1));
      const back = [pyramid[0], pyramid[1], { weightKg: 60, reps: 12 }];
      expect(fills(at(65, { previousSets: back } as Partial<DraftExercise>))).toEqual(back.slice(1));
    });
    it('added weight follows as well; a move with no kilos and one with help do not', () => {
      off();
      const ten = prev(10, [8, 7, 6]);
      expect(fills(at(12.5, { logType: 'weighted', previousSets: ten } as Partial<DraftExercise>))).toEqual([{ weightKg: 12.5, reps: 7 }, { weightKg: 12.5, reps: 6 }]);
      expect(fills(at(15, { logType: 'assisted', previousSets: ten } as Partial<DraftExercise>))).toEqual(ten.slice(1));
      expect(fills(at(5, { logType: 'reps', previousSets: prev(0, [8, 7, 6]) } as Partial<DraftExercise>))).toEqual(prev(0, [7, 6]));
    });
    it('never from a warm-up or a drop set, and a drop set keeps its own rule', () => {
      off();
      const ex = draft([row('w', { isWarmup: true, weightKg: 40, reps: 10, done: true }), row('s1', { weightKg: 60, reps: 10, done: true }), row('d', { setType: 'drop', weightKg: 45, reps: 8, done: true }), row('s2')] as DraftSet[]);
      expect(fills(ex, ['s2'])).toEqual([{ weightKg: 60, reps: 9 }]);
    });
    it('a card swapped in with the old move\'s numbers follows it too', () => {
      off();
      expect(fills(at(65, { previousSets: [], startFrom: { hints: BENCH, logType: 'weight_reps', loadMode: 'one' } } as unknown as Partial<DraftExercise>))).toEqual([{ weightKg: 65, reps: 9 }, { weightKg: 65, reps: 8 }]);
    });
  });
  it('the same for a hold', () => {
    off();
    const held = [60, 50, 40].map((durationSec) => ({ weightKg: 0, reps: 0, durationSec }));
    const ex = draft([row('s1', { durationSec: 75, done: true }), row('s2'), row('s3')], { logType: 'time', previousSets: held } as Partial<DraftExercise>);
    expect(['s2', 's3'].map((k) => fillForSet(ex, k, null)?.durationSec)).toEqual([50, 40]);
  });
  it('a set with no previous set copies the row above; a warm-up keeps its own', () => {
    off();
    const four = draft([row('s1', { weightKg: 60, reps: 11, done: true }), row('s2', { weightKg: 60, reps: 10, done: true }), row('s3', { weightKg: 60, reps: 9, done: true }), row('s4')]);
    expect(fillForSet(four, 's4', null)).toEqual({ weightKg: 60, reps: 9 });
    const warm = draft([row('w', { isWarmup: true }), row('s1')], { previousWarmups: [{ weightKg: 20, reps: 15 }] } as Partial<DraftExercise>);
    expect(fillForSet(warm, 'w', null)).toEqual({ weightKg: 20, reps: 15 });
  });
  it("a trainer's own number for a set stays", () => {
    off();
    const ex = draft([row('s1', { plan: { weightKg: 60, reps: 10 } }), row('s2', { plan: { weightKg: 60, reps: 10 } }), row('s3', { plan: { weightKg: 45, reps: 15 } })] as DraftSet[]);
    expect(fillForSet(ex, 's3', null)).toEqual({ weightKg: 45, reps: 15 });
  });
  it('a machine of another routine still asks for its weight', () => {
    off();
    expect(fillForSet(draft([row('s1')], { equipment: 'machine', prevElsewhere: true } as Partial<DraftExercise>), 's1', null)).toBeNull();
  });
  it('a Target that is still there for a moment adds nothing', () => {
    const t = rowTargetFill(target([8, 12], [[60, [10, 9, 8]]]));
    expect(fillForSet(first(8), 's2', t)?.reps).not.toBe(9);
    off();
    expect(fillForSet(first(8), 's2', t)).toEqual({ weightKg: 60, reps: 9 });
  });
  it('with the switch on, a row after a tick follows the day, as before (R-439)', () => {
    expect(reps(first(11), ['s2'])).toEqual([10]);
  });
  it('the watch and the notification card are sent again when it changes', () => {
    expect(src('tracker/services/workoutPresence.ts')).toContain('p.suggestNext !== prev.suggestNext) update()');
  });
});

describe('the box with only previous numbers (S4, T13, T14, T17, T18)', () => {
  it('row 38: nothing done yet', () => {
    expect(says(BENCH, [null, null, null])).toEqual(['Previous 1,620 kg', '0 kg done · 1,620 kg to match']);
  });
  it('rows 72 and 73, and 600 kg done', () => {
    expect(says(BENCH, [11, null, null])[1]).toBe('660 kg done · 960 kg to match');
    expect(says(BENCH, [8, null, null])[1]).toBe('480 kg done · 1,140 kg to match');
    expect(says(BENCH, [10, null, null])[1]).toBe('600 kg done · 1,020 kg to match');
  });
  it('past the previous total with a set still open', () => {
    expect(says(BENCH, [15, 14, null])[1]).toBe('1,740 kg done · +120 kg on previous');
  });
  it('row 39: every set done: beaten, matched, or less', () => {
    expect(says(BENCH, [11, 10, 9])).toEqual(['Previous total beaten! +180 kg', 'Done 1,800 kg · Previous 1,620 kg']);
    expect(says(BENCH, [10, 9, 8])).toEqual(['Previous total matched', 'Done 1,620 kg · Previous 1,620 kg']);
    expect(says(BENCH, [10, 8, 7])).toEqual(['Done 1,500 kg · Previous 1,620 kg']);
  });
  it('row 10: fewer sets than in the previous workout', () => {
    const three = prev(40, [10, 10, 10]);
    expect(says(three, [null, null])).toEqual(['Previous 800 kg for 2 sets', '0 kg done · 800 kg to match']);
    expect(says(three, [11, 11])).toEqual(['Previous beaten for 2 sets! +80 kg', 'Done 880 kg · Previous 800 kg for 2 sets']);
    expect(says(three, [10, 10])).toEqual(['Previous matched for 2 sets', 'Done 800 kg · Previous 800 kg for 2 sets']);
    expect(says(three, [9, 9])).toEqual(['Done 720 kg · Previous 800 kg for 2 sets']);
    expect(says(three, [null])[0]).toBe('Previous 400 kg for 1 set');
  });
  it('more sets than in the previous workout: the whole previous total', () => {
    expect(says(BENCH, [null, null, null, null])[0]).toBe('Previous 1,620 kg');
    expect(says(BENCH, [10, 9, 8, 8])[0]).toBe('Previous total beaten! +480 kg');
  });
  it('in reps for a move with no kilos', () => {
    const pull = prev(0, [20, 18, 17]);
    expect(says(pull, [null, null, null], { logType: 'reps' })).toEqual(['Previous 55 reps', '0 reps done · 55 to match']);
    expect(says(pull, [21, 20, null], { logType: 'reps' })[1]).toBe('41 reps done · 14 to match');
    expect(says(pull, [21, 20, 17], { logType: 'reps' })).toEqual(['Previous reps beaten! +3', 'Done 58 reps · Previous 55 reps']);
    expect(says(pull, [20, 15, 15], { logType: 'reps' })).toEqual(['Done 50 reps · Previous 55 reps']);
    expect(says(prev(0, [20, 20, 20]), [21, 21], { logType: 'reps' })).toEqual(['Previous beaten for 2 sets! +2', 'Done 42 reps · Previous 40 reps for 2 sets']);
  });
  it('drops of the previous workout are left out', () => {
    const withDrop: Prev[] = [{ weightKg: 60, reps: 10 }, { weightKg: 40, reps: 12, setType: 'drop' }, { weightKg: 60, reps: 9 }];
    expect(previousOnCard(withDrop, 2).map((s) => s.reps)).toEqual([10, 9]);
    expect(says(withDrop, [null, null])[0]).toBe('Previous 1,140 kg');
  });
  it('a screen reader hears no "Target"', () => {
    expect(spokenBox('Previous 1,620 kg. 0 kg done · 1,620 kg to match', true, 'head')).toBe('Total of all sets: Previous 1,620 kg. 0 kg done · 1,620 kg to match');
  });
  it('no box for a hold, distance, help, added weight, a first time and no set', () => {
    for (const logType of ['time', 'distance', 'time_distance', 'assisted', 'weighted']) expect([logType, previousPlan(BENCH, 3, logType)]).toEqual([logType, null]);
    expect([previousPlan([], 3, 'weight_reps'), previousPlan(BENCH, 0, 'weight_reps')]).toEqual([null, null]);
  });
  it('green only when every set is done', () => {
    const p = previousPlan(BENCH, 3, 'weight_reps')!;
    const g = (n: (number | null)[]) => kgProgress(p, n.map((r) => ({ weightKg: 60, reps: r, done: r != null, isWarmup: false })));
    expect([lineGreen(p, g([20, 10, null])), lineGreen(p, g([10, 9, 8])), lineGreen(p, g([10, 9, 7]))]).toEqual([false, true, false]);
  });
  it('with the switch on, Previous is still the whole previous workout, also with fewer sets', () => {
    const t = { ...target([8, 12], [[40, [10, 10, 10]]]), targetSets: 2, setGoals: [11, 11] };
    const p = beatPlan(t, prev(40, [10, 10, 10]))!;
    expect([p.last, p.previousOnly, p.lastFor]).toEqual([1200, undefined, undefined]);
  });
});

describe('when the card shows that box (S5)', () => {
  it('only with Plus and the switch off (his answer to question 1 is one line here)', () => {
    expect([previousBoxFor(true, false), previousBoxFor(true, true), previousBoxFor(false, false), previousBoxFor(false, true)]).toEqual([true, false, false, false]);
  });
  it("no box for a machine or a cable whose previous sets are another routine's: its rows ask for the weight", () => {
    const box = (prevElsewhere: boolean | undefined, equipment: string): boolean => previousBoxOnCard(true, false, { prevElsewhere, equipment });
    expect([box(true, 'machine'), box(true, 'cable'), box(true, 'dumbbell'), box(undefined, 'machine')]).toEqual([false, false, true, true]);
    expect([previousBoxOnCard(false, false, { equipment: 'barbell' }), previousBoxOnCard(true, true, { equipment: 'barbell' })]).toEqual([false, false]);
  });
  it('the card asks for it only in a live workout with no Target and no easy week, and follows the switch', () => {
    const card = src('tracker/components/ExerciseLogCard.tsx');
    expect(card).toContain('const previousOnly = !target && !editing && !easyWeek && previousBoxOnCard(!plusLocked, suggestNext, exercise);');
    expect(card).toContain('[exercise, fillTarget, earlier, easyWeek, suggestNext, numbersWait]');
    expect(card).toContain('|| (previousOnly && kgLine) ?');
    // The label opens with the plan only when there is one.
    expect(card).toContain("target && line ? `Target ${line}.` : ''");
  });
});

describe('before the workout (S6, S12, T15, T26)', () => {
  it('sets and range, no weight, no step up, no badge, nothing to fill the rows with', () => {
    const t = offTarget(UP());
    expect([targetLine(t), t.action, targetBadge(t), t.reason, rowTargetFill(t), beatPlan(t, prev(100, [12, 12, 12])), targetWhy(t)]).toEqual(['3 sets · 8–12 reps', 'hold', null, '', null, null, []]);
    expect(targetLine(offTarget({ ...UP(), targetSets: 1, targetRepsMin: 5, targetRepsMax: 5 }))).toBe('1 set · 5 reps');
  });
  it('a hold says its sets, a first time its sets and range', () => {
    expect(targetLine(offTarget(target([8, 12], [[0, [60, 50, 40]]], 'time')))).toBe('3 sets');
    const first = offTarget(target([8, 12], []));
    expect([targetLine(first), first.action]).toEqual(['3 sets · 8–12 reps', 'start']);
  });
  it('an easy week keeps half the sets', () => {
    expect(targetLine(offTarget(toEasyTarget(target([8, 12], [[60, [10, 9, 8, 8]]]), 'easy', () => 2)))).toBe('2 sets · 8–12 reps');
  });
  it('distance work and timed cardio never had a Target: as before', () => {
    const free = freeTarget({ exercise: { id: 'run', name: 'Run', muscleGroup: 'cardio' } as unknown as Exercise, target: { targetSets: 1, repRangeMin: 1, repRangeMax: 1 }, logType: 'time_distance' });
    expect(offTarget(free)).toEqual(free);
    expect(targetLine(offTarget(free))).toBe('Time and distance');
  });
  it('every exercise stays in the list, on both ways to it', () => {
    const code = src('tracker/services/coachTargets.ts');
    expect(code).toContain('shown.map(offTarget)');
    expect(code).toContain('offTarget(t)] as const');
  });
  it('the page says what it shows', () => {
    expect(startPageLine('6 exercises', true)).toBe('6 exercises. Your previous numbers show when you start.');
    expect(startPageLine('6 exercises', false)).toBe('6 exercises, pre-filled with your previous numbers.');
    const page = src('app/today.tsx');
    expect(page).toContain('previousBoxFor(hasPlus, suggestNext)');
    expect(page).toContain('. ${rowsLine}`');
    expect(page).toContain(': rowsLine}');
    expect(page).not.toContain('pre-filled');
  });
});

describe('Profile "Next" (S7)', () => {
  const goalOf = (t: ProgressionTarget): GoalTarget => ({ ...t, lastSets: prev(100, [12, 12, 12]) }) as GoalTarget;
  const kgOf = (_id: string, sets: readonly { weightKg: number; reps: number }[]): number => sets.reduce((a, s) => a + s.weightKg * s.reps, 0);
  it('is the previous total, with the line of an equal goal', () => {
    const g = todayGoalFrom('Push', [goalOf(offTarget(UP()))], kgOf, null, '2026-12-22');
    const text = goalText(g, 'volume', 'metric');
    expect([g.volumeKg, g.uncounted, plain(text.big), plain(text.line), text.trend, text.note]).toEqual([3600, 0, '3,600 kg', 'Same as previous (3,600 kg).', 'same', null]);
  });
  it('is the same number after the body weight changed: both sides are read on the previous day', () => {
    const days: string[] = [];
    todayGoalFrom('Pull', [goalOf(offTarget(UP()))], (id, sets, day) => { days.push(day); return kgOf(id, sets); }, null, '2026-12-22');
    expect(days).toEqual(['2026-12-20', '2026-12-20']);
  });
  it('a first time is still named as not counted', () => {
    const [p] = goalParts([{ ...offTarget(target([8, 12], [])), lastSets: [] } as GoalTarget]);
    expect([p.counted, p.free, p.planned.length]).toEqual([false, false, 3]);
  });
  it('an easy week counts the sets it has, and says that it is lower', () => {
    const easy = toEasyTarget(target([8, 12], [[100, [12, 12, 12]]]), 'easy', () => 2);
    const g = todayGoalFrom('Push', [goalOf(offTarget(easy))], kgOf, null, '2026-12-22');
    expect([g.volumeKg, goalText(g, 'volume', 'metric').note]).toEqual([2400, 'This is an easy week, so the goal is lower.']);
  });
  it('with the switch on, the goal is the Target, as before', () => {
    expect(todayGoalFrom('Push', [goalOf(UP())], kgOf, null, '2026-12-22').volumeKg).toBe(3150);
  });
});

describe('the AI coach and its card (S8)', () => {
  it('the saved card keeps `off`: sets and range only, no badge, no reason', () => {
    const saved = JSON.parse(JSON.stringify({ dayName: 'Push', headline: 'Push', targets: [offTarget(UP())] })) as unknown;
    const t = parseWorkoutPlan(saved)!.targets[0];
    const v = planRowView(t);
    expect([t.off, targetLine(v.line), targetBadge(t), v.showReason, t.action]).toEqual([true, '3 sets · 8–12 reps', null, false, 'hold']);
    expect(parseWorkoutPlan({ targets: [UP()] })!.targets[0].off).toBeUndefined();
  });
  it('the card never writes "Target:" before it, nor "overload targets" over a plan without one', () => {
    const card = src('components/chat/cards/WorkoutPlanCard.tsx');
    expect(card).toContain('t.off ? targetLine(line) :');
    expect(card).toContain("plan.targets.some((t) => !t.off) ? ' · overload targets' : ''");
  });
  it('the tool and the offline coach say it', () => {
    const tools = src('ai/tools.ts');
    expect(tools).toContain('`suggestions are off in Settings: ${targetLine(t)}`');
    expect(tools).toContain("action: t.off ? 'none' : t.action");
    expect(src('ai/localCoach.ts')).toContain('.filter((t) => !t.free || t.off)');
  });
});

describe('the phone widget (S11, T25)', () => {
  it('names the previous numbers alone', () => {
    const t = target([8, 12], [[60, [10, 9, 8]]]);
    expect(beatLine(offTarget(t), each)).toBe('Bench Press: previous 60 kg × 10');
    expect(beatLine({ ...offTarget(t), each: true }, each)).toBe('Bench Press: previous 60 kg each × 10');
    expect(beatLine(t, each)).toBe('Bench Press: previous 60 kg × 10 · next 60 × 11');
  });
  it('still says nothing for body weight, a hold and a first time', () => {
    const t = offTarget(target([8, 12], [[60, [10, 9, 8]]]));
    expect([beatLine({ ...t, bodyweightOnly: true }, each), beatLine({ ...t, logType: 'time' }, each), beatLine({ ...t, last: null }, each)]).toEqual([null, null, null]);
  });
});

describe('Settings (S9, T10 to T12)', () => {
  const page = src('tracker/components/WorkoutPrefsCard.tsx');
  const card = page.slice(page.indexOf('export function NextWeightCard'));
  it('has the switch first, with its words', () => {
    expect(card).toContain('title="Suggest my next weight and reps"');
    expect(card).toContain("'Each exercise shows the weight and the reps to aim for.'");
    expect(card).toContain("'Each exercise shows only your previous numbers and your previous total. Weight step works again when you turn this on.'");
    expect(card.indexOf('workout-prefs-suggest-next')).toBeLessThan(card.indexOf('workout-prefs-card-weight-step-change'));
  });
  it('D28: both rows stay: no condition stands around them', () => {
    const rows = card.slice(card.indexOf('testID="workout-prefs-suggest-next"'), card.indexOf('</Card>'));
    expect(rows).toContain('workout-prefs-card-weight-step-change');
    expect(rows).toContain('workout-prefs-card-reps-to-aim-for-change');
    expect(rows).not.toContain('suggestNext');
    expect(rows.includes('&&') || rows.includes(' ? ')).toBe(false);
  });
  it('without Plus a tap explains and saves nothing; with Plus the widgets are drawn again', () => {
    expect(card).toContain("if (plusLocked) void explainLocked('weightSuggestions', () => router.push('/plus'));");
    expect(card).toContain('setSuggestNext(on);');
    expect(card.slice(card.indexOf('setSuggestNext(on);')).slice(0, 80)).toContain('void refreshWidgets();');
  });
});

describe('with the switch on, nothing changes', () => {
  it('the whole R-660 example pack gives the answers recorded before R-1154', () => {
    const before = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/r1154PackAnswers.json'), 'utf8')) as unknown;
    expect(packAnswers()).toEqual(before);
  });
});
