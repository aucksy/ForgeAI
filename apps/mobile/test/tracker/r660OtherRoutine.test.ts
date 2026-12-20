/**
 * R-660 (29 Nov 2026), finding 1.4 / C7 (design rule D). Under "Same routine", a lift never done in this
 * routine but done in another one is not "First time". For free weights the Target is planned from the other
 * routine's workout (the same weight is the same everywhere); a machine or cable plans the reps only and asks
 * for the weight ("Machines differ, so pick the weight."), since the owner keeps one routine folder per gym.
 * PREVIOUS and the box stay empty: they obey the scope setting. (R-727, 30 Nov 2026: PREVIOUS now reads the other
 * routine too; its weight is still never hinted under "Pick a weight".)
 * Owner may reverse: same-routine fallback (design section 6). If he says no, delete this file's rule.
 *
 * `fromOtherRoutine(t, { equipment, routine })` is new in this card (progression.ts); read through the module
 * so the type check stays green while the test is red.
 */
import { describe, expect, it } from 'vitest';

import * as P from '@/tracker/engine/progression';
import { computeProgressionTarget, targetFill, type ProgSession, type ProgressionTarget } from '@/tracker/engine/progression';
import { kgPlan } from '@/tracker/lib/kgTarget';
import { tickValues } from '@/tracker/services/setTick';
import { fillForSet, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

type Other = (t: ProgressionTarget, o: { equipment: Exercise['equipment']; routine: string | null }) => ProgressionTarget & { otherRoutine?: boolean; pickWeight?: boolean };
const fromOtherRoutine = (t: ProgressionTarget, o: Parameters<Other>[1]) => {
  const fn = (P as unknown as Record<string, unknown>).fromOtherRoutine;
  expect(typeof fn).toBe('function');
  return (fn as Other)(t, o);
};

const ex = (over: Partial<Exercise>): Exercise =>
  ({ id: 'dl', name: 'Deadlift', aliases: [], muscleGroup: 'back', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5, ...over }) as Exercise;
const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })) });
const range = { targetSets: 3, repRangeMin: 3, repRangeMax: 5 };

describe('R-660 D: first time in this routine, done in another', () => {
  // H9-like: Deadlift 180 x 5, 5, 4 in "Pull A".
  const other = computeProgressionTarget({ exercise: ex({}), target: range, history: [sess('2026-11-25', 180, [5, 5, 4])], todayISO: '2026-11-29' });

  it('a free weight keeps the other routine\'s plan, and says where it came from', () => {
    const t = fromOtherRoutine(other, { equipment: 'barbell', routine: 'Pull A' });
    expect(t.action).not.toBe('start');
    expect(t.targetWeightKg).toBe(other.targetWeightKg);
    expect(t.setGoals).toEqual(other.setGoals);
    expect(t.reason).toMatch(/^New in this routine\. Done before in Pull A:/);
    expect(t.reason).not.toMatch(/\bLast\b/);
    expect(t.otherRoutine).toBe(true);
    expect(t.pickWeight).toBeFalsy();
  });

  it('no routine name: "Done before in another workout" (R-1111: never "Last")', () => {
    const t = fromOtherRoutine(other, { equipment: 'dumbbell', routine: null });
    expect(t.reason).toMatch(/^New in this routine\. Done before in another workout:/);
  });

  it('a machine plans the reps only and asks for the weight', () => {
    const m = computeProgressionTarget({ exercise: ex({ id: 'legpress', name: 'Leg Press', equipment: 'machine' }), target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history: [sess('2026-11-25', 120, [10, 10, 9])], todayISO: '2026-11-29' });
    const t = fromOtherRoutine(m, { equipment: 'machine', routine: 'Gym 2' });
    expect(t.pickWeight).toBe(true);
    expect(t.reason).toMatch(/^New in this routine\. Done before in Gym 2\. Machines differ, so pick the weight\./);
    expect(t.setGoals.length).toBeGreaterThan(0);
    expect(targetFill(t)?.weightKg ?? 0).toBe(0);
  });

  it('no box on such a card (PREVIOUS stays empty under the scope)', () => {
    for (const equipment of ['barbell', 'cable'] as const) {
      const t = fromOtherRoutine(other, { equipment, routine: 'Pull A' });
      expect(P.beatMode(t)).toBeNull();
      expect(kgPlan(t, [])).toBeNull();
      expect(targetFill(t)?.beat).toBeUndefined();
    }
  });
});

describe('R-660 D review fix: a machine from another routine never hints or saves 0 kg', () => {
  const m = computeProgressionTarget({ exercise: ex({ id: 'legpress', name: 'Leg Press', equipment: 'machine' }), target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history: [sess('2026-11-25', 120, [10, 10, 9])], todayISO: '2026-11-29' });
  const t = fromOtherRoutine(m, { equipment: 'machine', routine: 'Gym 2' });
  const row = (key: string, patch: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...patch });
  const card = (sets: DraftSet[], previousSets: { weightKg: number; reps: number }[] = []): DraftExercise =>
    ({ key: 'c1', exerciseId: 'legpress', name: 'Leg Press', muscleGroup: 'legs', equipment: 'machine', previousSets, sets }) as unknown as DraftExercise;

  it("the fill says the weight is the member's to pick", () => {
    expect(P.rowTargetFill(t)?.pickWeight).toBe(true);
  });

  it('the target line asks for a weight, never "0 kg"', () => {
    const line = P.targetLine(t);
    expect(line).toMatch(/^Pick a weight · /);
    expect(line).not.toMatch(/kg/);
  });

  it('a blank weight with no PREVIOUS: no 0 kg hint, and a tick never saves 0 kg', () => {
    // No weight to hint means no grey row hint at all (the rule for any weight x reps row without
    // one); the rep aims stay on the target line ("Pick a weight · 10, 10, 9").
    const c = card([row('a'), row('b')]);
    const fill = fillForSet(c, 'a', P.rowTargetFill(t));
    expect(fill).toBeNull();
    expect(tickValues('weight_reps', c.sets[0], fill).ok).toBe(false);
    // Reps typed, weight still blank: "Add the weight first".
    expect(tickValues('weight_reps', { ...c.sets[0], reps: 10 }, fill)).toEqual({ ok: false, missing: 'weight' });
  });

  it('a weight typed in the row above still carries down (regression)', () => {
    const c = card([row('a', { weightKg: 90, reps: 10, done: true }), row('b')]);
    expect(fillForSet(c, 'b', P.rowTargetFill(t))?.weightKg).toBe(90);
  });

  // R-727 (F285): PREVIOUS now comes from the other routine too, so under "Pick a weight" its weight must not
  // hint either (the card would contradict its own Target line).
  it("R-727: under \"Pick a weight\" the row's PREVIOUS weight (another routine's machine) is not hinted", () => {
    const c = card([row('a')], [{ weightKg: 100, reps: 10 }]);
    // No weight to hint = no grey row hint at all (as with no PREVIOUS above); the rep aims stay on the Target line.
    const fill = fillForSet(c, 'a', P.rowTargetFill(t));
    expect(fill).toBeNull();
    expect(tickValues('weight_reps', c.sets[0], fill).ok).toBe(false);
  });
});
