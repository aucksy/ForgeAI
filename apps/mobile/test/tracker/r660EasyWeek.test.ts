/**
 * R-660 (29 Nov 2026), findings 1.8, C9, C10, C11 (design rules H, J).
 *   H: an easy week's hint is each set's own last reps minus 3 (at least 1) at a weight never above last
 *      time; after the weight changed (a step back, a comeback) it is the normal goal at the new weight minus 3.
 *      Never more than a normal week asks. The deadlift 180 x 2 after 180 x 5 stays (pushback 4: "stop with 3
 *      or more reps left").
 *   J: a comeback after 6 weeks or more: a lighter weight, each set its last reps minus 2 inside the range,
 *      and no box at all.
 */
import { describe, expect, it } from 'vitest';

import { beatMode, computeProgressionTarget, targetFill, toEasyTarget, type ProgSession, type ProgressionTarget } from '@/tracker/engine/progression';
import { beatPlan } from '@/tracker/lib/kgTarget';
import type { Exercise } from '@/types/models';

const bar = (id: string, name: string): Exercise =>
  ({ id, name, aliases: [], muscleGroup: 'back', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 }) as Exercise;
const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })) });
const half = (n: number) => Math.max(1, Math.ceil(n / 2));
const easy = (t: ProgressionTarget) => toEasyTarget(t, 'Easy week: half the sets, stop with 3 or more reps left.', half);
/** Each set's easy hint, in working-set order. */
const easyReps = (t: ProgressionTarget, n: number): number[] => {
  const f = targetFill(easy(t));
  expect(f).not.toBeNull();
  return Array.from({ length: n }, (_, i) => f!.setReps?.[i] ?? f!.reps);
};

describe('R-660 J: the comeback after a long break (C11)', () => {
  // H7: 80 x 10, 9, 8 in a 6-10 range, then 56 days off.
  const H7 = [sess('2026-10-04', 80, [10, 9, 8])];
  const t = computeProgressionTarget({ exercise: bar('row', 'Barbell Row'), target: { targetSets: 3, repRangeMin: 6, repRangeMax: 10 }, history: H7, todayISO: '2026-11-29' });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('72.5 x 8, 7, 6: lighter, and each set its last reps minus 2', () => {
    expect(t.breakWeeks).toBe(8);
    expect(t.targetWeightKg).toBe(72.5);
    expect(t.setGoals).toEqual([8, 7, 6]);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('no box at all on a comeback', () => {
    expect(beatMode(t)).toBeNull();
    expect(targetFill(t)?.beat).toBeUndefined();
    expect(beatPlan(t, H7[0].sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps })))).toBeNull();
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('an easy week on the comeback: 72.5 x 5, 4, 3 (never more than the normal comeback week)', () => {
    expect(easy(t).targetWeightKg).toBe(72.5);
    expect(easyReps(t, 3)).toEqual([5, 4, 3]);
  });
});

describe('R-660 H: easy-week reps per set (1.8, C9, C10)', () => {
  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('Deadlift 180 x 5, 5, 4: easy 180 x 2, 2, 1 (each set its own; 180 x 2 stays, pushback 4)', () => {
    const t = computeProgressionTarget({ exercise: bar('dl', 'Deadlift'), target: { targetSets: 3, repRangeMin: 3, repRangeMax: 5 }, history: [sess('2026-11-25', 180, [5, 5, 4])], todayISO: '2026-11-29' });
    expect(easy(t).targetWeightKg).toBe(180);
    expect(easyReps(t, 3)).toEqual([2, 2, 1]);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('after a step back to 80 kg: easy 80 x 5 (the normal goal 8 at 80, minus 3), not 80 x 3 from the 90 kg sets', () => {
    const H13 = [sess('2026-11-26', 90, [6, 6, 5]), sess('2026-11-22', 90, [6, 6, 5]), sess('2026-11-18', 90, [6, 6, 5])];
    const t = computeProgressionTarget({ exercise: bar('bench', 'Bench Press'), target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history: H13, todayISO: '2026-11-29' });
    expect(t.targetWeightKg).toBe(80);
    expect(easy(t).targetWeightKg).toBe(80);
    expect(easyReps(t, 3)).toEqual([5, 5, 5]);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('never more reps than the normal week at that weight, never heavier than last time', () => {
    const histories: [number, number[], [number, number]][] = [
      [100, [8, 8, 8], [5, 8]],
      [60, [12, 10, 9], [8, 12]],
      [40, [3, 3, 2], [3, 6]],
    ];
    for (const [kg, reps, [min, max]] of histories) {
      const t = computeProgressionTarget({ exercise: bar('bench', 'Bench Press'), target: { targetSets: 3, repRangeMin: min, repRangeMax: max }, history: [sess('2026-11-25', kg, reps)], todayISO: '2026-11-29' });
      const e = easy(t);
      expect(e.targetWeightKg).toBeLessThanOrEqual(kg);
      const hints = easyReps(t, 3);
      hints.forEach((h, i) => {
        expect(h).toBeGreaterThanOrEqual(1);
        expect(h).toBeLessThanOrEqual(Math.max(1, reps[i] - 3));
      });
    }
  });
});

describe('R-660: the Asia/Kolkata day edge (a workout logged at 00:30 IST)', () => {
  // 00:30 IST on 18 Oct is 17 Oct 19:00 UTC; the history day is the member's own day, 18 Oct.
  const t = (dateISO: string) =>
    computeProgressionTarget({ exercise: bar('row', 'Barbell Row'), target: { targetSets: 3, repRangeMin: 6, repRangeMax: 10 }, history: [sess(dateISO, 80, [10, 9, 8])], todayISO: '2026-11-29' });

  it('exactly 42 days (6 weeks) is a comeback; 41 days is not', () => {
    expect(t('2026-10-18').breakWeeks).toBe(6);
    expect(t('2026-10-19').breakWeeks).toBeUndefined();
  });
});
