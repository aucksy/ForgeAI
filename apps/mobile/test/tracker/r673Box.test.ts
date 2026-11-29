/**
 * R-673 (29 Nov 2026), approval item 7 from the R-660 picture review (design docs/designs/R-673.md).
 *   7b: "done" + "to go" always add up to the target as shown (338 + 877 = 1,215, never 878).
 *   7f: set 1 ticked at the old weight on a step-up day: the box follows the weight really used.
 *   7a: back after a long break, a heavier last set starts at the comeback weight too.
 * Item 6 (no drop-set sentence) is in r660Box.test.ts; 7g (tag back, two-line source) in auditC1LiveWorkout.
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

import { computeProgressionTarget, planPlaces, targetFill, type ProgSession } from '@/tracker/engine/progression';
import { kgLiveLine, kgPlan, kgProgress, lineGreen, liveBox, shownGap, stayedPlan, whyText, type KgPlan, type KgProgress, type KgSet } from '@/tracker/lib/kgTarget';
import { beatRows, fillForSet, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const group = (n: number): string => `${n}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const kgTotal = (kg: number) => `${group(Math.round(kg))} kg`;
const lbTotal = (kg: number) => `${group(Math.round(kg * 2.2046226218))} lb`;
const weight = (kg: number) => `${kg} kg`;
/** Box words keep a number and its unit together with a no-break space; compare with plain spaces. */
const sp = (s: string) => s.split(String.fromCharCode(160)).join(' ');
const num = (s: string): number => Number((/[\d,]+/.exec(s)?.[0] ?? 'NaN').split(',').join(''));

function plan(total: number, last: number | null = null): KgPlan {
  return { sets: [{ weightKg: 22.5, reps: 15, asLast: false }], total, last, pct: null };
}
function progress(done: number, total: number, open = 2): KgProgress {
  return { done, left: Math.max(0, total - done), next: [{ weightKg: 22.5, reps: 13 }], short: false, open };
}

describe('R-673 7b: done + to go add up to the target as shown', () => {
  it('the owner\'s picture: 337.5 kg done of 1,215 kg -> "338 kg done · 877 kg to go"', () => {
    const box = liveBox(plan(1215, 1420), progress(337.5, 1215), kgTotal);
    expect(sp(box.done)).toBe('338 kg done · 877 kg to go');
  });

  for (const [name, fmt] of [['kg', kgTotal], ['lb', lbTotal]] as const) {
    it(`${name}: for every done from 0 to the target in half kilos, done + to go = the target shown`, () => {
      const target = 1215;
      for (let done = 0; done < target; done += 0.5) {
        const box = sp(liveBox(plan(target), progress(done, target), fmt).done);
        const [d, go] = box.split(' · ');
        expect(num(d) + num(go)).toBe(num(fmt(target)));
      }
    });
  }

  it('past the target: done - over = the target shown', () => {
    const box = sp(liveBox(plan(1215), progress(1302.5, 1215), kgTotal).done);
    expect(box).toBe('1,303 kg done · +88 kg over target');
  });

  it('the finished "less" line: target - less = done shown', () => {
    const g: KgProgress = { done: 1000.5, left: 214.5, next: [], short: true, open: 0 };
    const line = sp(kgLiveLine(plan(1215), g, kgTotal, weight));
    expect(line).toBe('Done: 1,001 of 1,215 kg · 214 kg less, fine for this workout');
  });

  it('shownGap: the gap between two totals as shown, in the same unit', () => {
    expect(shownGap(kgTotal, 337.5, 1215)).toEqual({ d: -877, text: '877 kg' });
    expect(shownGap(kgTotal, 1215.4, 1215)).toEqual({ d: 0, text: '0 kg' });
    expect(shownGap((n) => `${Math.round(n)}`, 46, 43)).toEqual({ d: 3, text: '3' });
  });
});

// Lateral Raise, 29 Nov 2026 picture: previous 20 kg x 20, 17, 15, 19 in 10-15; planned 22.5 kg x 15, 13, 11, 15.
const lateralFill = { weightKg: 22.5, reps: 15, setReps: [15, 13, 11, 15], fromKg: 20, beat: 'kg' as const, nudge: { repMax: 15 } };
const lateralPrev = [20, 17, 15, 19].map((reps) => ({ weightKg: 20, reps }));
function lateral(first?: { kg: number; reps: number }): DraftExercise {
  const sets: DraftSet[] = ['r1', 'r2', 'r3', 'r4'].map((key, i) => ({
    key,
    weightKg: i === 0 && first ? first.kg : null,
    reps: i === 0 && first ? first.reps : null,
    isWarmup: false,
    done: i === 0 && first != null,
  }));
  return { key: 'c1', exerciseId: 'lat', name: 'Lateral Raise', muscleGroup: 'shoulders', equipment: 'dumbbell', previousSets: lateralPrev, prevTyped: true, sets } as unknown as DraftExercise;
}

describe('R-673 7f: set 1 at the old weight, the box follows the weight really used', () => {
  it('before any tick: the heavier plan, 1,215 kg', () => {
    const b = beatRows(lateral(), lateralFill);
    expect(b?.target).toBe(1215);
    expect(b?.notStepped).toBeUndefined();
  });

  it('set 1 ticked at 22.5 kg (the heavier weight): still the heavier plan', () => {
    const b = beatRows(lateral({ kg: 22.5, reps: 15 }), lateralFill);
    expect(b?.target).toBe(1215);
    expect(b?.notStepped).toBeUndefined();
  });

  it('set 1 ticked at 21 kg (heavier than 20, under the planned 22.5): still a step up, not the old-weight case', () => {
    expect(beatRows(lateral({ kg: 21, reps: 15 }), lateralFill)?.notStepped).toBeUndefined();
  });

  it('set 1 ticked at 20 kg (the old weight): the target is the previous sets at 20 kg, 1,420 kg', () => {
    const c = lateral({ kg: 20, reps: 20 });
    const b = beatRows(c, lateralFill);
    expect(b?.notStepped).toBe(true);
    expect(b?.target).toBe(1420);
    // The open rows aim for 20 kg too, and add up with set 1 to the target.
    const rows = ['r2', 'r3', 'r4'].map((k) => fillForSet(c, k, lateralFill));
    expect(rows.map((r) => r?.weightKg)).toEqual([20, 20, 20]);
    expect(400 + rows.reduce((a, r) => a + (r ? r.weightKg * r.reps : 0), 0)).toBeGreaterThanOrEqual(1420);
  });

  it('the plan drops its heavier-weight line and its planned-lower bar', () => {
    const bench = { id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;
    const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({ dateISO, sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })) });
    const t = computeProgressionTarget({ exercise: bench, target: { targetSets: 3, repRangeMin: 5, repRangeMax: 8 }, history: [sess('2026-11-25', 100, [8, 8, 8])], todayISO: '2026-11-29' });
    const last: KgSet[] = [{ weightKg: 100, reps: 8 }, { weightKg: 100, reps: 8 }, { weightKg: 100, reps: 8 }];
    const p = kgPlan(t, last)!;
    expect(p.lower).toBe('up');
    const stayed = stayedPlan({ ...p, total: 2400 }, true);
    expect(stayed.lower).toBeUndefined();
    expect((stayed.why ?? []).map((w) => whyText(w, weight)).join(' ')).not.toMatch(/Heavier weight/);
    // 100 x 8, 8, 8 again matches the previous total: green, "Previous total matched".
    const g = kgProgress(stayed, last.map((s) => ({ weightKg: s.weightKg, reps: s.reps, done: true, isWarmup: false })));
    expect(lineGreen(stayed, g)).toBe(true);
    expect(stayedPlan(p, false)).toBe(p);
  });
});

describe('R-673 7a: after a long break, a heavier last set gets the easier start too', () => {
  const hip = { id: 'hip', name: 'Hip Thrust', aliases: [], muscleGroup: 'glutes', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;
  const lastSets = [
    { weightKg: 20, reps: 10 },
    { weightKg: 20, reps: 10 },
    { weightKg: 25, reps: 10 },
  ];
  const history: ProgSession[] = [{ dateISO: '2026-09-20', sets: lastSets.map((s) => ({ ...s, rpe: null, setType: 'normal' as const })) }];
  const t = computeProgressionTarget({ exercise: hip, target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history, todayISO: '2026-11-29' });
  const c = {
    key: 'c1',
    exerciseId: 'hip',
    name: 'Hip Thrust',
    muscleGroup: 'glutes',
    equipment: 'barbell',
    previousSets: lastSets,
    prevTyped: true,
    sets: ['r1', 'r2', 'r3'].map((key) => ({ key, weightKg: null, reps: null, isWarmup: false, done: false })),
  } as unknown as DraftExercise;

  it('the target is a comeback (10 weeks off)', () => {
    expect(t.breakWeeks).toBe(10);
    expect(targetFill(t)?.comeback).toBe(true);
  });

  it('the 25 kg x 10 last set is hinted at the comeback weight and goal, never 25 kg x 10', () => {
    const fill = targetFill(t)!;
    const r3 = fillForSet(c, 'r3', fill);
    expect(r3?.weightKg).toBe(fill.weightKg);
    expect(r3?.weightKg).toBeLessThan(25);
    expect(r3?.reps).toBeLessThanOrEqual(10);
  });

  it('the plan\'s places agree: no set kept "as previous"', () => {
    expect(planPlaces(t, lastSets).some((p) => p.kind === 'asLast')).toBe(false);
  });

  it('regression: on a normal day the heavy last set is still hinted as it was', () => {
    const normal = computeProgressionTarget({ exercise: hip, target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, history: [{ ...history[0], dateISO: '2026-11-25' }], todayISO: '2026-11-29' });
    const fill = targetFill(normal)!;
    expect(fill.comeback).toBeUndefined();
    expect(fillForSet(c, 'r3', fill)).toMatchObject({ weightKg: 25, reps: 10 });
  });
});
