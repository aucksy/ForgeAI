/**
 * R-660 (fix batch A, "target numbers", 29 Nov 2026), findings 1.1, 1.2, C5, C6, C15, C17 (design
 * docs/designs/R-660.md, rules A, B, K, L). Written first: red until the build.
 *
 * A step up (a heavier weight) aims each set at the reps a lifter can do there: per set, the mean of the
 * Epley estimate (w0 x (30 + r) / w1 - 30) and equal kilos (w0 x r / w1), rounded down; then at most the
 * set's reps minus 1 and the range top; then at least half the set's reps (rounded up). No beat top-up.
 * G3 coach check (29 Nov 2026): after a step of 25 % or less, no goal under the range bottom (a coach aims the
 * bottom after a step: 17.5 x 10 after 15 x 12 in 10-12); a bigger step (a 5 kg machine stack) keeps the
 * formula and "Build back up to {bottom} at this weight". Going lighter, the goals use Epley alone (equal kilos
 * under-reads a lighter weight): 100 x 8 -> 90 x 12 in 12-20.
 * A range the lifts are far below steps back one Weight jumps step after ONE workout. A step back after a
 * stall uses the Weight jumps share (small 5 %) and says the real count. No ping-pong right after a step up.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import {
  computeProgressionTarget,
  withEffort,
  type ProgSession,
  type ProgSet,
  type ProgressionInput,
  type ProgressionTarget,
} from '@/tracker/engine/progression';
import type { Exercise } from '@/types/models';

const TODAY = '2026-11-29';
const ex = (over: Partial<Exercise> = {}): Exercise =>
  ({ id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5, ...over }) as Exercise;
type S = [number, number, ProgSet['setType']?];
const sess = (dateISO: string, sets: S[]): ProgSession => ({
  dateISO,
  sets: sets.map(([weightKg, reps, setType = 'normal']) => ({ weightKg, reps, rpe: null, setType })),
});
const three = (dateISO: string, kg: number, reps: [number, number, number]) => sess(dateISO, reps.map((r): S => [kg, r]));
const range = (min: number, max: number, sets = 3) => ({ targetSets: sets, repRangeMin: min, repRangeMax: max });
const run = (over: Partial<ProgressionInput> & Pick<ProgressionInput, 'history' | 'target'>): ProgressionTarget =>
  computeProgressionTarget({ exercise: ex(), todayISO: TODAY, ...over });
/** Every word the member reads about this Target. */
const words = (t: ProgressionTarget) => [t.reason, t.dropNote ?? ''].join(' ');

afterEach(() => setDisplayUnits('metric'));

// H10: Bench Press 100 x 8, 8, 8 in a 5-8 range (every set at the top: a step up).
const H10 = [three('2026-11-25', 100, [8, 8, 8])];

describe('R-660 A: a step up aims fewer reps at the heavier weight (1.1, C5, C6)', () => {
  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('standard: 105 x 6, 6, 6 (was 105 x 8, 8, 8 topped up past last time)', () => {
    const t = run({ history: H10, target: range(5, 8) });
    expect(t.change).toBe('up');
    expect(t.targetWeightKg).toBe(105);
    expect(t.setGoals).toEqual([6, 6, 6]);
    expect(t.extraReps).toBeUndefined();
    // 6 is inside 5-8: no "Build back up" line.
    expect(words(t)).not.toMatch(/Build back up/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('small jumps: 102.5 x 7, 7, 7; large jumps: 110 x 5, 5, 5', () => {
    const s = run({ history: H10, target: range(5, 8), jump: 'small' });
    expect([s.targetWeightKg, s.setGoals]).toEqual([102.5, [7, 7, 7]]);
    const l = run({ history: H10, target: range(5, 8), jump: 'large' });
    expect([l.targetWeightKg, l.setGoals]).toEqual([110, [5, 5, 5]]);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('never a heavier weight with the same reps or more, on any jump', () => {
    for (const jump of ['small', 'standard', 'large'] as const) {
      const t = run({ history: H10, target: range(5, 8), jump });
      expect(t.targetWeightKg).toBeGreaterThan(100);
      for (const g of t.setGoals) expect(g).toBeLessThan(8);
    }
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('H4 lateral raise 8 kg x 15, 15, 15 (12-15, dumbbells, +25 %): 10 kg x 12, 12, 12 (the range bottom)', () => {
    const t = run({ exercise: ex({ id: 'lat', name: 'Lateral Raise', equipment: 'dumbbell', isCompound: false }), history: [three('2026-11-25', 8, [15, 15, 15])], target: range(12, 15) });
    expect(t.targetWeightKg).toBe(10);
    expect(t.setGoals).toEqual([12, 12, 12]);
    expect(words(t)).not.toMatch(/Build back up/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('H2 Cable Y-Raise 15 x 12, 12, 12 (10-12): 17.5 x 10, 10, 10; a 5 kg stack (+33 %): 20 x 6, 6, 6 and "Build back up to 10"', () => {
    const cable = ex({ id: 'yraise', name: 'Cable Y-Raise', equipment: 'cable', isCompound: false });
    const h = [three('2026-11-25', 15, [12, 12, 12])];
    const t = run({ exercise: cable, history: h, target: range(10, 12) });
    expect([t.targetWeightKg, t.setGoals]).toEqual([17.5, [10, 10, 10]]);
    expect(words(t)).not.toMatch(/Build back up/);
    const five = run({ exercise: cable, history: h, target: range(10, 12), machineStep: 'kg5' });
    expect([five.targetWeightKg, five.setGoals]).toEqual([20, [6, 6, 6]]);
    expect(words(five)).toMatch(/Build back up to 10 at this weight/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('a light cable on a 5 kg stack, 5 x 15, 15, 15 (12-15): 10 kg is double, so 10 x 8, 8, 8 and "Build back up to 12"', () => {
    const cable = ex({ id: 'cablelat', name: 'Cable Lateral Raise', equipment: 'cable', isCompound: false });
    const t = run({ exercise: cable, history: [three('2026-11-25', 5, [15, 15, 15])], target: range(12, 15), machineStep: 'kg5' });
    expect([t.targetWeightKg, t.setGoals]).toEqual([10, [8, 8, 8]]);
    expect(words(t)).toMatch(/Build back up to 12 at this weight/);
  });

  it('after a step of 25 % or less, no goal under the range bottom, on any jump', () => {
    for (const jump of ['small', 'standard', 'large'] as const) {
      const t = run({ history: H10, target: range(5, 8), jump });
      for (const g of t.setGoals) expect(g).toBeGreaterThanOrEqual(5);
    }
  });

  it('a 1-rep set stays 1 (never 0)', () => {
    const t = run({ history: [sess('2026-11-25', [[100, 3], [100, 3], [100, 1]])], target: range(1, 3) });
    if (t.change === 'up') expect(Math.min(...t.setGoals)).toBeGreaterThanOrEqual(1);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('no effort line (RPE 7) on a step up', () => {
    const t = run({ history: H10, target: range(5, 8) });
    const e = withEffort(t, 3, 'Aim for RPE 7.');
    expect(e.effortRpe).toBeUndefined();
    expect(e.reason).not.toMatch(/RPE/);
  });

  it('unchanged: Leg Extension 50 x 14, 13, 13 (12-15) still aims 15, 14, 14', () => {
    const t = run({ exercise: ex({ id: 'legext', name: 'Leg Extension', equipment: 'machine', isCompound: false }), history: [three('2026-11-25', 50, [14, 13, 13])], target: range(12, 15) });
    expect([t.targetWeightKg, t.setGoals]).toEqual([50, [15, 14, 14]]);
  });
});

describe('R-660 B: the routine\'s rep range (1.2, C2)', () => {
  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('8s in a new 3-6 range: one step up, 105 x 6, 6, 6, "Your range is 3-6"', () => {
    const t = run({ history: H10, target: range(3, 6) });
    expect([t.targetWeightKg, t.setGoals]).toEqual([105, [6, 6, 6]]);
    expect(words(t)).toMatch(/Your range is 3-6/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('8s in a new 12-20 range: one step back after ONE workout, 90 x 12, 12, 12 (Epley: 90 kg is the 12-rep weight)', () => {
    const t = run({ history: H10, target: range(12, 20) });
    expect(t.change).toBe('down');
    expect([t.targetWeightKg, t.setGoals]).toEqual([90, [12, 12, 12]]);
    expect(words(t)).toMatch(/Your range is 12-20, so a lighter weight/);
    expect(words(t)).not.toMatch(/Build back up/);
    expect(words(t)).not.toMatch(/twice/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('small jumps in 12-20: 95 x 10, 10, 10 and "Build back up to 12" (the weight still moves by Weight jumps, R-350)', () => {
    const t = run({ history: H10, target: range(12, 20), jump: 'small' });
    expect([t.targetWeightKg, t.setGoals]).toEqual([95, [10, 10, 10]]);
    expect(words(t)).toMatch(/Build back up to 12 at this weight/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('no goal above the range top', () => {
    for (const [min, max] of [[3, 6], [5, 8], [12, 20]] as const) {
      const t = run({ history: H10, target: range(min, max) });
      for (const g of t.setGoals) expect(g).toBeLessThanOrEqual(max);
    }
  });
});

describe('R-660 K: the step back after a stall (C15, C17)', () => {
  // H13: 90 x 6, 6, 5 three workouts running in an 8-12 range.
  const H13 = [three('2026-11-26', 90, [6, 6, 5]), three('2026-11-22', 90, [6, 6, 5]), three('2026-11-18', 90, [6, 6, 5])];

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('standard: 80 kg, and the words say the real count, not "twice"', () => {
    const t = run({ history: H13, target: range(8, 12) });
    expect(t.change).toBe('down');
    expect(t.targetWeightKg).toBe(80);
    expect(words(t)).toMatch(/3 workouts/);
    expect(words(t)).not.toMatch(/twice/);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('small jumps: about 5 % lighter, 85 kg (was always 10 %)', () => {
    const t = run({ history: H13, target: range(8, 12), jump: 'small' });
    expect(t.targetWeightKg).toBe(85);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('in lb the words show the weight as PREVIOUS shows it: 198.4 lb', () => {
    setDisplayUnits('imperial');
    const t = run({ history: H13, target: range(8, 12) });
    expect(words(t)).toMatch(/198\.4 lb/);
  });
});

describe('R-660: no ping-pong right after a step up', () => {
  const lat = ex({ id: 'lat', name: 'Lateral Raise', equipment: 'dumbbell', isCompound: false });

  it('10 x 9, 10, 11 after 8 x 15, 15, 15 stays at 10', () => {
    const t = run({ exercise: lat, history: [three('2026-11-25', 10, [9, 10, 11]), three('2026-11-21', 8, [15, 15, 15])], target: range(12, 15) });
    expect(t.targetWeightKg).toBe(10);
    expect(t.change).not.toBe('down');
  });

  it('7.5 x 8, 8, 8 after 5 x 15, 15, 15 is not sent back (inside 3 workouts of the step up)', () => {
    const t = run({ exercise: lat, history: [three('2026-11-25', 7.5, [8, 8, 8]), three('2026-11-21', 5, [15, 15, 15])], target: range(12, 15) });
    expect(t.change).not.toBe('down');
    expect(t.targetWeightKg).toBe(7.5);
  });

  it('three workouts at 10 x 9, 9, 9 with no progress: the 4th steps back', () => {
    const t = run({
      exercise: lat,
      history: [three('2026-11-27', 10, [9, 9, 9]), three('2026-11-24', 10, [9, 9, 9]), three('2026-11-21', 10, [9, 9, 9]), three('2026-11-18', 8, [15, 15, 15])],
      target: range(12, 15),
    });
    expect(t.change).toBe('down');
  });
});
