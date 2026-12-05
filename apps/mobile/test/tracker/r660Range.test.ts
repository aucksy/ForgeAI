/**
 * R-660 (29 Nov 2026), finding 1.7 / C13 (design rule G). A body-weight move's cap is the larger of the move's
 * own cap (push-ups 25) and the range top, with no extra 2 on top. Push-ups in a 20-30 range: the card shows
 * "20-30" and no goal goes above 30 (a set already above keeps its own count, never +1). On the default 8-12
 * range, push-ups still progress past 12, up to 25.
 */
import { describe, expect, it } from 'vitest';

import { computeProgressionTarget, type ProgSession } from '@/tracker/engine/progression';
import type { Exercise } from '@/types/models';

const pushUps = { id: 'pushup', name: 'Push-ups', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'bodyweight', isCompound: true, incrementKg: 0 } as unknown as Exercise;
const sess = (dateISO: string, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: 0, reps: r, rpe: null, setType: 'normal' as const })) });
const go = (reps: number[], min: number, max: number) =>
  computeProgressionTarget({ exercise: pushUps, target: { targetSets: reps.length, repRangeMin: min, repRangeMax: max }, history: [sess('2026-11-25', reps)], todayISO: '2026-11-29', repCap: 25 });

describe('R-660 G: the body-weight cap and the range top', () => {
  it('H3 push-ups 30, 28, 26 in 20-30: goals 30, 29, 27 and the range reads 20-30 (was 31 and 20-32)', () => {
    const t = go([30, 28, 26], 20, 30);
    expect(t.setGoals).toEqual([30, 29, 27]);
    expect(t.targetRepsMax).toBe(30);
    for (const g of t.setGoals) expect(g).toBeLessThanOrEqual(30);
  });

  it('a set already above the top keeps its own count, never +1', () => {
    const t = go([32, 28, 26], 20, 30);
    expect(t.setGoals[0]).toBe(32);
    for (const g of t.setGoals.slice(1)) expect(g).toBeLessThanOrEqual(30);
  });

  it('push-ups on the default 8-12 still progress past 12, up to 25, then one more rep each (R-698)', () => {
    const t = go([15, 14, 13], 8, 12);
    expect(Math.max(...t.setGoals)).toBeGreaterThan(12);
    for (const g of t.setGoals) expect(g).toBeLessThanOrEqual(25);
    // R-698 (owner H1 a, 5 Dec 2026): at the cap (25) each set still asks one more rep, never a flat repeat.
    const top = go([25, 25, 25], 8, 12);
    expect(top.setGoals).toEqual([26, 26, 26]);
  });
});
