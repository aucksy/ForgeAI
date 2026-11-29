/**
 * R-660 (29 Nov 2026), finding 1.3 / C1 (design rule C). Under "Any workout" the Target still follows the
 * newest workout (the owner's R-138, 27-28 Oct 2026: one card, one source). What changes is rule B: a light
 * day of 90 x 12, 11, 10 in a 5-8 range is above the range, so the heavy day aims 92.5 x 8, 8, 8 (inside the
 * range), not 92.5 x 10s. Planning the heavy day from the older heavy workout is NOT built (his decision).
 */
import { describe, expect, it } from 'vitest';

import { computeProgressionTarget, type ProgSession } from '@/tracker/engine/progression';
import { kgPlan, type KgSet } from '@/tracker/lib/kgTarget';
import type { Exercise } from '@/types/models';

const squat = { id: 'squat', name: 'Squat', aliases: [], muscleGroup: 'quads', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;
const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })) });
const LIGHT = sess('2026-11-26', 90, [12, 11, 10]);
const HEAVY = sess('2026-11-22', 120, [6, 5, 5]);
const target = { targetSets: 3, repRangeMin: 5, repRangeMax: 8 };

describe('R-660 C: the light day under "Any workout"', () => {
  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('after the light day: 92.5 x 8, 8, 8 (inside 5-8), never 10s', () => {
    const t = computeProgressionTarget({ exercise: squat, target, history: [LIGHT, HEAVY], todayISO: '2026-11-29' });
    expect(t.targetWeightKg).toBe(92.5);
    expect(t.setGoals).toEqual([8, 8, 8]);
    for (const g of t.setGoals) expect(g).toBeLessThanOrEqual(8);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('PREVIOUS and the box still follow the newest workout (R-138 stands)', () => {
    const t = computeProgressionTarget({ exercise: squat, target, history: [LIGHT, HEAVY], todayISO: '2026-11-29' });
    const last: KgSet[] = LIGHT.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps }));
    const p = kgPlan(t, last);
    expect(p?.last).toBe(90 * 33);
    expect(p?.total).toBe(92.5 * 24);
  });

  it('unchanged: "Same routine" with only the heavy day aims 120 x 7, 6, 6', () => {
    const t = computeProgressionTarget({ exercise: squat, target, history: [HEAVY], todayISO: '2026-11-29' });
    expect(t.targetWeightKg).toBe(120);
    expect(t.setGoals).toEqual([7, 6, 6]);
  });
});
