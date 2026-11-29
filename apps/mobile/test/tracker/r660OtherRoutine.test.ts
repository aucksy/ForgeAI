/**
 * R-660 (29 Nov 2026), finding 1.4 / C7 (design rule D). Under "Same routine", a lift never done in this
 * routine but done in another one is not "First time". For free weights the Target is planned from the other
 * routine's workout (the same weight is the same everywhere); a machine or cable plans the reps only and asks
 * for the weight ("Machines differ, so pick the weight."), since the owner keeps one routine folder per gym.
 * PREVIOUS and the box stay empty: they obey the scope setting.
 * Owner may reverse: same-routine fallback (design section 6). If he says no, delete this file's rule.
 *
 * `fromOtherRoutine(t, { equipment, routine })` is new in this card (progression.ts); read through the module
 * so the type check stays green while the test is red.
 */
import { describe, expect, it } from 'vitest';

import * as P from '@/tracker/engine/progression';
import { computeProgressionTarget, targetFill, type ProgSession, type ProgressionTarget } from '@/tracker/engine/progression';
import { kgPlan } from '@/tracker/lib/kgTarget';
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

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('a free weight keeps the other routine\'s plan, and says where it came from', () => {
    const t = fromOtherRoutine(other, { equipment: 'barbell', routine: 'Pull A' });
    expect(t.action).not.toBe('start');
    expect(t.targetWeightKg).toBe(other.targetWeightKg);
    expect(t.setGoals).toEqual(other.setGoals);
    expect(t.reason).toMatch(/^New in this routine\. Last time in Pull A:/);
    expect(t.otherRoutine).toBe(true);
    expect(t.pickWeight).toBeFalsy();
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('no routine name: "Last time in another workout"', () => {
    const t = fromOtherRoutine(other, { equipment: 'dumbbell', routine: null });
    expect(t.reason).toMatch(/^New in this routine\. Last time in another workout/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('a machine plans the reps only and asks for the weight', () => {
    const m = computeProgressionTarget({ exercise: ex({ id: 'legpress', name: 'Leg Press', equipment: 'machine' }), target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history: [sess('2026-11-25', 120, [10, 10, 9])], todayISO: '2026-11-29' });
    const t = fromOtherRoutine(m, { equipment: 'machine', routine: 'Gym 2' });
    expect(t.pickWeight).toBe(true);
    expect(t.reason).toMatch(/Machines differ, so pick the weight\./);
    expect(t.setGoals.length).toBeGreaterThan(0);
    expect(targetFill(t)?.weightKg ?? 0).toBe(0);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('no box on such a card (PREVIOUS stays empty under the scope)', () => {
    for (const equipment of ['barbell', 'cable'] as const) {
      const t = fromOtherRoutine(other, { equipment, routine: 'Pull A' });
      expect(P.beatMode(t)).toBeNull();
      expect(kgPlan(t, [])).toBeNull();
      expect(targetFill(t)?.beat).toBeUndefined();
    }
  });
});
