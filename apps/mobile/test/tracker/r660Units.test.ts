/**
 * R-660 (29 Nov 2026), findings 1.5, 1.6, C4, C8 (design rules E, F, L). kg and lb give the same plan from the
 * same history; only the rounding to the rack differs.
 *   E: in lb the step from 17.6 lb (an 8 kg dumbbell) is 20 lb, not 25 lb; an easy week is 15 lb, never 20.
 *   F: hints from PREVIOUS sit on the Target's own lb ladder AT OR BELOW the real weight (220 lb, 15 lb).
 *   L: weights within 2 % are the same weight; the curl 12 kg = 26.5 lb x 15, 14, 14 gives 25 lb x 15s, never 16.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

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

import { setDisplayUnits } from '@/lib/units';
import { computeProgressionTarget, targetBadge, targetFill, toEasyTarget, type ProgSession } from '@/tracker/engine/progression';
import { kgToUnit } from '@/tracker/engine/weightLadder';
import { fillForSet, type DraftExercise, type DraftSet, type PrevSet } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const ex = (over: Partial<Exercise>): Exercise =>
  ({ id: 'lat', name: 'Lateral Raise', aliases: [], muscleGroup: 'shoulders', secondaryMuscles: [], equipment: 'dumbbell', isCompound: false, incrementKg: 2, ...over }) as Exercise;
const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })) });
const lb = (kg: number) => Math.round(kgToUnit(kg, 'imperial') * 10) / 10;
const half = (n: number) => Math.max(1, Math.ceil(n / 2));

/** A card with last time's sets and open rows. */
function card(equipment: Exercise['equipment'], previous: PrevSet[]): DraftExercise {
  const rows: DraftSet[] = previous.map((_, i) => ({ key: `r${i + 1}`, weightKg: null, reps: null, isWarmup: false, done: false }));
  return { key: 'c1', exerciseId: 'x', name: 'X', muscleGroup: 'chest', equipment, previousSets: previous, sets: rows } as unknown as DraftExercise;
}

afterEach(() => setDisplayUnits('metric'));

describe('R-660 E: the lb step and the lb easy week (1.5, C4)', () => {
  const H4 = [sess('2026-11-25', 8, [15, 15, 15])];
  const go = () => computeProgressionTarget({ exercise: ex({}), target: { targetSets: 3, repRangeMin: 12, repRangeMax: 15 }, history: H4, todayISO: '2026-11-29' });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('17.6 lb -> 20 lb (was 25 lb, +42 %), with the Up badge and goals 12, 12, 12 (the range bottom)', () => {
    setDisplayUnits('imperial');
    const t = go();
    expect(lb(t.targetWeightKg)).toBe(20);
    expect(t.change).toBe('up');
    expect(targetBadge(t)).toBe('Up');
    expect(t.setGoals).toEqual([12, 12, 12]);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('easy week in lb: 15 lb, the rack weight under 17.6 lb (was 20 lb, heavier than last time)', () => {
    setDisplayUnits('imperial');
    const e = toEasyTarget(go(), 'Easy week.', half);
    expect(lb(e.targetWeightKg)).toBe(15);
    expect(e.targetWeightKg).toBeLessThanOrEqual(8);
    expect(targetFill(e)?.weightKg ?? 99).toBeLessThanOrEqual(8);
  });

  it('kg keeps 8 -> 10 kg', () => {
    expect(go().targetWeightKg).toBe(10);
  });
});

describe('R-660 F: lb hints sit on the rack at or below (1.6)', () => {
  // R-660 G4 part 2 (box words, lb hints and warm-up rows): expected to fail until that part lands, then plain it() again.
  it.fails('a 100 kg bar set hints 220 lb, never 220.5', () => {
    setDisplayUnits('imperial');
    const f = fillForSet(card('barbell', [{ weightKg: 100, reps: 8 }]), 'r1', null);
    expect(lb(f!.weightKg)).toBe(220);
  });

  // R-660 G4 part 2 (box words, lb hints and warm-up rows): expected to fail until that part lands, then plain it() again.
  it.fails('60 kg hints 130 lb; an 8 kg dumbbell hints 15 lb (never 132.3 or 17.6)', () => {
    setDisplayUnits('imperial');
    expect(lb(fillForSet(card('barbell', [{ weightKg: 60, reps: 8 }]), 'r1', null)!.weightKg)).toBe(130);
    expect(lb(fillForSet(card('dumbbell', [{ weightKg: 8, reps: 15 }]), 'r1', null)!.weightKg)).toBe(15);
  });

  it('a weight already on the lb rack (logged in lb) is kept: 45 lb stays 45 lb', () => {
    setDisplayUnits('imperial');
    const kg45 = 45 * 0.45359237;
    expect(lb(fillForSet(card('dumbbell', [{ weightKg: kg45, reps: 10 }]), 'r1', null)!.weightKg)).toBe(45);
  });

  it('kg is not touched: 100 kg hints 100 kg', () => {
    expect(fillForSet(card('barbell', [{ weightKg: 100, reps: 8 }]), 'r1', null)!.weightKg).toBe(100);
  });
});

describe('R-660 L: the same plan in kg and lb (C8)', () => {
  const curl = ex({ id: 'curl', name: 'Dumbbell Curl' });
  const H = [sess('2026-11-25', 12, [15, 14, 14])];
  const go = () => computeProgressionTarget({ exercise: curl, target: { targetSets: 3, repRangeMin: 12, repRangeMax: 15 }, history: H, todayISO: '2026-11-29' });

  it('kg: 12 kg x 15, 15, 15', () => {
    const t = go();
    expect([t.targetWeightKg, t.setGoals]).toEqual([12, [15, 15, 15]]);
  });

  // R-660 G4 part 1 (engine numbers): expected to fail until that part lands, then plain it() again.
  it.fails('lb: 25 lb x 15, 15, 15 (never 16, never "Add 1 rep" past the top), and the why names the rack weight', () => {
    setDisplayUnits('imperial');
    const t = go();
    expect(lb(t.targetWeightKg)).toBe(25);
    expect(t.setGoals).toEqual([15, 15, 15]);
    expect(t.reason).toMatch(/25 lb is the nearest dumbbell to your 26\.5 lb\./);
    expect(t.reason).not.toMatch(/Add 1 rep/);
  });

  it('weights within 2 % are the same weight: a ticked 220 lb hint after 100 kg is not a step down or up', () => {
    const ticked = 220 * 0.45359237; // 99.79 kg
    const t = computeProgressionTarget({
      exercise: ex({ id: 'bench', name: 'Bench Press', equipment: 'barbell', isCompound: true, incrementKg: 2.5 }),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [sess('2026-11-25', ticked, [9, 9, 9]), sess('2026-11-21', 100, [9, 9, 9])],
      todayISO: '2026-11-29',
    });
    expect(t.change).toBeNull();
    expect(Math.abs(t.targetWeightKg - ticked) / ticked).toBeLessThanOrEqual(0.02);
    for (const g of t.setGoals) expect(g).toBeGreaterThanOrEqual(9);
  });
});
