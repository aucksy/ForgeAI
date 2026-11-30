/**
 * R-750 (F249, O-06): the carry rule in `src/tracker/lib/carryOver.ts`, on every example swap of
 * docs/designs/R-750-examples.md (numbers-coach checked, G3 30 Nov 2026), plus the family guard over every pair the
 * swap sheet can list. A change to any number here must change the examples table too.
 */
import { describe, expect, it } from 'vitest';
import { KG_PER_LB } from '@/lib/units';
import { CATALOG } from '@/tracker/catalog/catalogData';
import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { LONG_BREAK_DAYS } from '@/tracker/engine/progression';
import type { LoadMode, LogType } from '@/tracker/engine/logTypes';
import { alternativesFor } from '@/tracker/plans/builder';
import { buildStartFrom, carriesToAny, CLOSE_GROUPS, closeGroupOf, START_MAX_AGE_DAYS, startWeightKg } from '@/tracker/lib/carryOver';
import type { PrevSet } from '@/tracker/store/activeWorkoutStore';
import type { UnitSystem } from '@/types/models';

const TODAY = '2026-11-30';
const FOUR_DAYS = '2026-11-26';
const LB = 'imperial' as UnitSystem;
const KG = 'metric' as UnitSystem;

type Line = 'none' | 'weight and reps' | 'reps only';
interface Row {
  n: number;
  from: string;
  to: string;
  sets: PrevSet[];
  line: Line;
  /** Expected hints: [kg, reps, drop?]; null weight = a reps move (no weight). */
  hints: [number | null, number, boolean?][];
  units?: UnitSystem;
  dateISO?: string;
  easyWeek?: boolean;
  fromLt?: LogType;
  toLt?: LogType;
  toMode?: LoadMode;
}

const S = (...a: [number, number][]): PrevSet[] => a.map(([weightKg, reps]) => ({ weightKg, reps }));
const lb = (x: number) => x * KG_PER_LB;

const ROWS: Row[] = [
  { n: 1, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([60, 8], [60, 8], [60, 7]), line: 'weight and reps', hints: [[40, 8], [40, 8], [40, 7]] },
  { n: 3, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([lb(135), 8], [lb(135), 8]), units: LB, line: 'weight and reps', hints: [[lb(90), 8], [lb(90), 8]] },
  { n: 4, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([20, 10], [20, 10]), line: 'weight and reps', hints: [[20, 10], [20, 10]] },
  { n: 5, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([15, 12]), line: 'weight and reps', hints: [[15, 12]] },
  {
    n: 6,
    from: 'barbell_bench_press',
    to: 'decline_barbell_bench_press',
    sets: [...S([100, 5], [100, 5]), { weightKg: 70, reps: 8, setType: 'drop' }],
    line: 'weight and reps',
    hints: [[70, 5], [70, 5], [47.5, 8, true]],
  },
  { n: 7, from: 'barbell_back_squat', to: 'front_squat', sets: S([100, 5], [100, 5], [100, 5]), line: 'weight and reps', hints: [[70, 5], [70, 5], [70, 5]] },
  { n: 8, from: 'front_squat', to: 'barbell_back_squat', sets: S([80, 5], [80, 5]), line: 'weight and reps', hints: [[55, 5], [55, 5]] },
  { n: 9, from: 'decline_barbell_bench_press', to: 'incline_barbell_press', sets: S([90, 6], [90, 6]), line: 'weight and reps', hints: [[62.5, 6], [62.5, 6]] },
  { n: 10, from: 'overhead_press', to: 'seated_barbell_shoulder_press', sets: S([50, 5], [50, 5]), line: 'weight and reps', hints: [[35, 5], [35, 5]] },
  { n: 11, from: 'barbell_row', to: 'pendlay_row', sets: S([70, 8], [70, 8]), line: 'weight and reps', hints: [[47.5, 8], [47.5, 8]] },
  { n: 12, from: 'dumbbell_bench_press', to: 'incline_dumbbell_press', sets: S([22.5, 10], [22.5, 9]), line: 'weight and reps', hints: [[15, 10], [15, 9]] },
  { n: 13, from: 'dumbbell_bench_press', to: 'incline_dumbbell_press', sets: S([lb(50), 10]), units: LB, line: 'weight and reps', hints: [[lb(35), 10]] },
  { n: 14, from: 'lateral_raise', to: 'seated_lateral_raise', sets: S([10, 12], [10, 12]), line: 'weight and reps', hints: [[5, 12], [5, 12]] },
  { n: 15, from: 'lateral_raise', to: 'seated_lateral_raise', sets: S([2.5, 15]), line: 'weight and reps', hints: [[2.5, 15]] },
  { n: 16, from: 'dumbbell_curl', to: 'hammer_curl', sets: S([12.5, 10], [12.5, 10]), line: 'weight and reps', hints: [[7.5, 10], [7.5, 10]] },
  { n: 17, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([60, 8], [60, 8]), dateISO: '2026-10-11', line: 'weight and reps', hints: [] },
  { n: 18, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([60, 8], [60, 8]), easyWeek: true, line: 'weight and reps', hints: [] },
  { n: 19, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([62.5, 8], [62.5, 8]), dateISO: TODAY, line: 'weight and reps', hints: [[42.5, 8], [42.5, 8]] },
  {
    n: 20,
    from: 'dumbbell_bench_press',
    to: 'incline_dumbbell_press',
    sets: [{ weightKg: 45, reps: 10, counting: 'one' }, { weightKg: 22.5, reps: 10 }],
    line: 'weight and reps',
    hints: [[15, 10], [15, 10]],
  },
  { n: 21, from: 'dumbbell_bench_press', to: 'incline_dumbbell_press', sets: S([22.5, 10]), toMode: 'one', line: 'reps only', hints: [] },
  { n: 22, from: 'pull_up', to: 'neutral_grip_pull_up', sets: S([0, 8], [0, 7], [0, 6]), line: 'reps only', hints: [[null, 8], [null, 7], [null, 6]] },
  { n: 23, from: 'chin_up', to: 'pull_up', sets: S([0, 10], [0, 9]), line: 'none', hints: [] },
  { n: 24, from: 'pull_up', to: 'neutral_grip_pull_up', sets: S([25, 8], [25, 7]), fromLt: 'assisted', toLt: 'assisted', line: 'weight and reps', hints: [] },
  { n: 25, from: 'rack_pull', to: 'sumo_deadlift', sets: S([140, 5], [140, 5]), line: 'reps only', hints: [] },
  { n: 26, from: 'romanian_deadlift', to: 'good_morning', sets: S([80, 8], [80, 8]), line: 'reps only', hints: [] },
  { n: 27, from: 'barbell_hip_thrust', to: 'sumo_deadlift', sets: S([120, 10]), line: 'reps only', hints: [] },
  { n: 28, from: 'barbell_bench_press', to: 'dumbbell_bench_press', sets: S([60, 8], [60, 8]), line: 'reps only', hints: [] },
  { n: 29, from: 'barbell_bench_press', to: 'machine_chest_press', sets: S([60, 8], [60, 8]), line: 'reps only', hints: [] },
  { n: 30, from: 'air_squat', to: 'pistol_squat', sets: S([0, 20], [0, 20]), line: 'none', hints: [] },
  { n: 31, from: 'barbell_bench_press', to: 'plank', sets: S([60, 8]), line: 'none', hints: [] },
  { n: 32, from: 'push_up', to: 'decline_push_up', sets: S([0, 20], [0, 18]), line: 'none', hints: [] },
  { n: 33, from: 'barbell_bench_press', to: 'incline_barbell_press', sets: S([lb(135), 8]), line: 'weight and reps', hints: [[42.5, 8]] },
  { n: 34, from: 'barbell_back_squat', to: 'pause_squat', sets: S([100, 1]), line: 'weight and reps', hints: [[70, 1]] },
  { n: 35, from: 'pull_up', to: 'neutral_grip_pull_up', sets: S([20, 6], [20, 5]), fromLt: 'weighted', toLt: 'weighted', line: 'weight and reps', hints: [] },
  { n: 36, from: 'dumbbell_curl', to: 'hammer_curl', sets: S([2.5, 15]), line: 'weight and reps', hints: [[2.5, 15]] },
];

function side(key: string, lt?: LogType, mode?: LoadMode) {
  const e = catalogEntry(key);
  if (!e) throw new Error(`no catalog entry ${key}`);
  return { group: closeGroupOf(key), equipment: e.equipment, logType: lt ?? e.type, loadMode: mode ?? e.loadMode ?? 'one', name: e.name };
}

function run(r: Row) {
  const from = side(r.from, r.fromLt);
  return buildStartFrom(
    { ...from, dateISO: r.dateISO ?? FOUR_DAYS, sets: r.sets },
    side(r.to, r.toLt, r.toMode),
    { units: r.units ?? KG, todayISO: TODAY, easyWeek: r.easyWeek },
  );
}

describe('R-750 examples table (docs/designs/R-750-examples.md)', () => {
  for (const r of ROWS) {
    it(`row ${r.n}: ${r.from} -> ${r.to}`, () => {
      const got = run(r);
      const line: Line = got == null ? 'none' : got.showKg ? 'weight and reps' : 'reps only';
      expect(line).toBe(r.line);
      const hints = got?.hints ?? [];
      expect(hints).toHaveLength(r.hints.length);
      hints.forEach((h, i) => {
        const [kg, reps, drop] = r.hints[i];
        if (kg == null) expect(h.weightKg).toBe(0);
        else expect(h.weightKg).toBeCloseTo(kg, 6);
        expect(h.reps).toBe(reps);
        expect(h.setType === 'drop').toBe(drop === true);
      });
    });
  }

  it('row 20: a set logged in another Counting is converted, never dropped (45 kg as a pair = 22.5 kg each)', () => {
    const got = run(ROWS.find((r) => r.n === 20)!);
    expect(got?.raw.map((p) => p.weightKg)).toEqual([22.5, 22.5]);
    expect(got?.raw.some((p) => p.counting != null)).toBe(false);
  });
});

describe('R-750 safe weight rule', () => {
  it('never above the old set, in kg and lb, for every equipment', () => {
    for (const units of [KG, LB]) {
      for (const eq of ['barbell', 'dumbbell', 'machine', 'cable', 'other']) {
        for (let w = 0.5; w <= 300; w += 0.5) {
          const got = startWeightKg(w, eq, units);
          expect(got).toBeGreaterThan(0);
          expect(got).toBeLessThanOrEqual(w + 1e-9);
        }
      }
    }
  });

  it('a barbell never goes below the empty bar (or the lighter bar the member used)', () => {
    for (let w = 1; w <= 300; w += 1) {
      expect(startWeightKg(w, 'barbell', KG)).toBeGreaterThanOrEqual(Math.min(20, w) - 1e-9);
      expect(startWeightKg(w, 'barbell', LB)).toBeGreaterThanOrEqual(Math.min(lb(45), w) - 1e-9);
    }
  });

  it('the kg cut-off is the app\'s own long break', () => {
    expect(START_MAX_AGE_DAYS).toBe(LONG_BREAK_DAYS);
  });
});

describe('R-750 family guard: every pair the swap sheet can list', () => {
  const ctx = { level: 'intermediate' as const, exclude: [] as string[], equipment: 'gym' as const, sore: [], avoid: [] };
  it('no hint outside one close group, same equipment, plain log type and Counting; none above the old set', () => {
    let pairs = 0;
    for (const from of CATALOG) {
      for (const alt of alternativesFor(from.key, ctx, 99)) {
        const to = catalogEntry(alt.key)!;
        pairs++;
        const got = buildStartFrom(
          { ...side(from.key), dateISO: FOUR_DAYS, sets: S([60, 8], [40, 10]) },
          side(to.key),
          { units: KG, todayISO: TODAY },
        );
        if (!got || got.hints.length === 0) continue;
        const g = closeGroupOf(from.key);
        expect(g, `${from.key} -> ${to.key}`).not.toBeNull();
        expect(closeGroupOf(to.key), `${from.key} -> ${to.key}`).toBe(g);
        expect(to.equipment).toBe(from.equipment);
        expect(to.type).toBe(from.type);
        expect(to.loadMode ?? 'one').toBe(from.loadMode ?? 'one');
        // Never the same reps to a harder version.
        expect(from.harder).not.toBe(to.key);
        got.hints.forEach((h, i) => expect(h.weightKg).toBeLessThanOrEqual([60, 40][i] + 1e-9));
      }
    }
    expect(pairs).toBeGreaterThan(100);
  });

  it('every close-group key is a real catalog exercise of the group\'s kind', () => {
    for (const g of CLOSE_GROUPS) {
      const kinds = new Set(g.keys.map((k) => catalogEntry(k)?.type));
      expect(kinds.has(undefined), g.id).toBe(false);
      expect([...kinds], g.id).toEqual([g.kind === 'weight' ? 'weight_reps' : 'reps']);
      expect(new Set(g.keys.map((k) => catalogEntry(k)?.equipment)).size, g.id).toBe(1);
    }
  });
});

describe('R-750 G5 review fixes', () => {
  it('B3: dumbbells counted as the pair total give each hand a real dumbbell', () => {
    // 40 kg total = 20 a hand -> 70% = 14 -> 12.5 a hand = 25 total (never 27.5 = 13.75 a hand).
    expect(startWeightKg(40, 'dumbbell', KG, 'one')).toBe(25);
    expect(startWeightKg(45, 'dumbbell', KG, 'one')).toBe(30);
    // Two dumbbells typed one at a time are unchanged.
    expect(startWeightKg(22.5, 'dumbbell', KG, 'both')).toBe(15);
    for (let w = 0.5; w <= 200; w += 0.5) {
      const got = startWeightKg(w, 'dumbbell', KG, 'one');
      expect(got).toBeGreaterThan(0);
      expect(got).toBeLessThanOrEqual(w + 1e-9);
    }
  });

  it('B1: the switch shows only when at least one choice would get something', () => {
    const opts = { units: KG, todayISO: TODAY };
    const bench = { ...side('barbell_bench_press'), dateISO: FOUR_DAYS, sets: S([60, 8]) };
    const push = { ...side('push_up'), dateISO: FOUR_DAYS, sets: S([0, 20]) };
    expect(carriesToAny(bench, ['incline_barbell_press'], opts)).toBe(true);
    expect(carriesToAny(bench, ['plank'], opts)).toBe(false);
    expect(carriesToAny(push, ['decline_push_up'], opts)).toBe(false);
    expect(carriesToAny(push, ['decline_push_up', 'wide_push_up'], opts)).toBe(true);
    expect(carriesToAny(bench, ['no_such_exercise'], opts)).toBe(false);
  });
});
