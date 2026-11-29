/**
 * R-673 G6 (30 Nov 2026), the untested neighbours of "Every target met." (7h): the two days next to the one
 * the owner approved, worked through the real box rule (targetsMet.ts) and the real finish line (kgHero.ts).
 *   (a) a lighter day with ONE target missed: never "Every target met." ("Lighter than previous. Every workout
 *       counts.", as before R-673); the phone run part u673 flow d shows the same on screen;
 *   (b) an easy week, every set well under its target: never "Every target met."; the easy-week line stays,
 *       even when the day is short enough for "A shorter workout..." on a normal week.
 * (An easy week needs a followed plan; the phone run's demo has none, so (b) is proven here.)
 */
import { describe, expect, it, vi } from 'vitest';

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

import { computeProgressionTarget, rowTargetFill, type ProgSession, type ProgressionTarget } from '@/tracker/engine/progression';
import { kgHero } from '@/tracker/services/kgHero';
import { workoutTargetsMet } from '@/tracker/services/targetsMet';
import { fillForSet, type DraftExercise } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const bench = { id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;
const prev = [8, 8, 8].map((reps) => ({ weightKg: 100, reps }));
const history: ProgSession[] = [{ dateISO: '2026-11-25', sets: prev.map((s) => ({ ...s, rpe: null, setType: 'normal' as const })) }];
const t: ProgressionTarget = computeProgressionTarget({ exercise: bench, target: { targetSets: 3, repRangeMin: 5, repRangeMax: 8 }, history, todayISO: '2026-11-29' });
const targets = new Map([
  ['c1', t],
  ['c2', t],
]);
const fresh = (key: string): DraftExercise =>
  ({
    key,
    exerciseId: 'bench',
    name: 'Bench Press',
    muscleGroup: 'chest',
    equipment: 'barbell',
    previousSets: prev,
    prevTyped: true,
    sets: ['r1', 'r2', 'r3'].map((k) => ({ key: k, weightKg: null, reps: null, isWarmup: false, done: false })),
  }) as unknown as DraftExercise;
/** Tick every set at `kgShare` of its row's hinted weight and `repShare` of its hinted reps (1, 1 = as hinted). */
const logged = (key: string, kgShare = 1, repShare = 1): DraftExercise => {
  let ex = fresh(key);
  const fill = rowTargetFill(t);
  ex.sets.forEach((s) => {
    const f = fillForSet(ex, s.key, fill)!;
    const weightKg = Math.round(f.weightKg * kgShare * 2) / 2;
    const reps = Math.max(1, Math.round(f.reps * repShare));
    ex = { ...ex, sets: ex.sets.map((x) => (x.key === s.key ? { ...x, weightKg, reps, done: true } : x)) };
  });
  return ex;
};
const totals = (exs: readonly DraftExercise[]): { kg: number; reps: number } => ({
  kg: exs.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.done ? (s.weightKg ?? 0) * (s.reps ?? 0) : 0), 0), 0),
  reps: exs.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.done ? s.reps ?? 0 : 0), 0), 0),
});
const LIGHTER = 'Lighter than previous. Every workout counts.';
const EASY = 'Easy week: lighter on purpose.';

describe('R-673 G6 neighbour (a): a lighter day with one target missed', () => {
  it('one box met, one box a little short: not met, and the line stays "Lighter than previous. Every workout counts."', () => {
    const day = [logged('c1'), logged('c2', 1, 0.75)];
    const met = workoutTargetsMet(day, targets, false);
    expect(met).toBe(false);
    const last = { kg: totals(day).kg + 500, reps: totals(day).reps + 2, against: null };
    const h = kgHero(totals(day), last, 'metric', false, 0, met)!;
    expect(h.tone).toBe('down');
    expect(h.line).toBe(LIGHTER);
    expect(h.line).not.toContain('Every target met');
  });

  it('the same day with both boxes met says "Every target met." (the line flow b checks on the phone)', () => {
    const day = [logged('c1'), logged('c2')];
    const met = workoutTargetsMet(day, targets, false);
    expect(met).toBe(true);
    const last = { kg: totals(day).kg + 500, reps: totals(day).reps + 2, against: null };
    expect(kgHero(totals(day), last, 'metric', false, 0, met)!.line).toBe('Every target met.');
  });
});

describe('R-673 G6 neighbour (b): an easy week, every set well under target', () => {
  const easyDay = [logged('c1', 0.6, 0.5), logged('c2', 0.6, 0.5)];

  it('the boxes are not met, on an easy week or not', () => {
    expect(workoutTargetsMet(easyDay, targets, true)).toBe(false);
    expect(workoutTargetsMet(easyDay, targets, false)).toBe(false);
  });

  it('the finish line is the easy-week line, never "Every target met.", even on a day short enough to be "shorter"', () => {
    const today = totals(easyDay);
    const last = { kg: today.kg * 3, reps: today.reps * 2, against: null };
    const h = kgHero(today, last, 'metric', true, 0, workoutTargetsMet(easyDay, targets, true))!;
    expect(h.line).toBe(EASY);
    expect(h.line).not.toContain('Every target met');
    // The same short day on a normal week is "A shorter workout...": the easy week is what keeps its own line.
    expect(kgHero(today, last, 'metric', false, 0, false)!.line).toBe('A shorter workout than the previous one. Every workout counts.');
  });

  it('an easy week where every box happened to be met still says the easy-week line', () => {
    const day = [logged('c1'), logged('c2')];
    const today = totals(day);
    const last = { kg: today.kg + 500, reps: today.reps + 2, against: null };
    expect(workoutTargetsMet(day, targets, true)).toBe(false);
    expect(kgHero(today, last, 'metric', true, 0, workoutTargetsMet(day, targets, true))!.line).toBe(EASY);
    // Even if a caller passed true by mistake, the easy week wins.
    expect(kgHero(today, last, 'metric', true, 0, true)!.line).toBe(EASY);
  });
});
