/**
 * R-660 (29 Nov 2026), the example pack (No Gaps v3 gate G3). Every round-2 history (docs/system-map/
 * PILOT-P2-TABLE-ROUND2.md, histories 1-14) plus the edge kinds (empty, one session, many, custom move, reps
 * only, drop set, the Asia/Kolkata day edge), under every setting that changes a number: kg / lb, small /
 * standard / large jumps, easy week off / on. The table prints to the CI log (docs/designs/R-660-examples.md
 * explains the columns); three contract rules hold on every row:
 *   1. no goal above the range top (a body-weight move: the larger of its own cap and the top), except a set
 *      already above it, which keeps its own count;
 *   2. a heavier weight (more than 2 % up) means fewer reps on every set that had more than 1 (assisted moves
 *      are skipped: there the weight is help);
 *   3. an easy week is never heavier than last time (a rack weight within 2 % is the same weight, as rule E
 *      says: 90 kg read in lb is 200 lb, the rack has no 198.4 lb), and never asks more reps than the normal week;
 *   4. (G3 coach check) a step up of 25 % or less aims at least the range bottom on every set that reached it.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import { computeProgressionTarget, targetFill, toEasyTarget, type ProgSession, type ProgressionInput, type ProgressionTarget, type WeightJump } from '@/tracker/engine/progression';
import type { MachineStep } from '@/tracker/engine/weightLadder';
import type { Exercise } from '@/types/models';

type Kind = 'weight_reps' | 'reps' | 'assisted';
interface Row {
  id: string;
  name: string;
  ex: Exercise;
  kind: Kind;
  range: [number, number];
  history: ProgSession[];
  repCap?: number;
  machineStep?: MachineStep;
}

const ex = (id: string, name: string, equipment: string, incrementKg = 2.5, isCompound = true): Exercise =>
  ({ id, name, aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment, isCompound, incrementKg }) as unknown as Exercise;
const s = (dateISO: string, kg: number, reps: number[], drops: [number, number][] = []): ProgSession => ({
  dateISO,
  sets: [
    ...reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
    ...drops.map(([w, r]) => ({ weightKg: w, reps: r, rpe: null, setType: 'drop' as const })),
  ],
});

const BENCH = ex('bench', 'Barbell Bench Press', 'barbell');
const ROWS: Row[] = [
  { id: 'H1', name: 'first time ever (empty)', ex: BENCH, kind: 'weight_reps', range: [6, 10], history: [] },
  { id: 'H2', name: 'custom move, top of 10-12', ex: ex('my-y', 'My Cable Y-Raise', 'other', 2.5, false), kind: 'weight_reps', range: [10, 12], history: [s('2026-11-27', 15, [12, 12, 12])] },
  { id: 'H3', name: 'push-ups 30, 28, 26 in 20-30', ex: ex('pushup', 'Push-Up', 'bodyweight', 0), kind: 'reps', range: [20, 30], history: [s('2026-11-27', 0, [30, 28, 26])], repCap: 25 },
  { id: 'H4', name: 'lateral raise 8 x 15s in 12-15', ex: ex('lat', 'Lateral Raise', 'dumbbell', 2, false), kind: 'weight_reps', range: [12, 15], history: [s('2026-11-27', 8, [15, 15, 15])] },
  { id: 'H4b', name: 'curl 12 x 15, 14, 14', ex: ex('curl', 'Dumbbell Curl', 'dumbbell', 2, false), kind: 'weight_reps', range: [12, 15], history: [s('2026-11-27', 12, [15, 14, 14])] },
  { id: 'H4c', name: 'leg extension 50 x 14, 13, 13', ex: ex('legext', 'Leg Extension', 'machine', 5, false), kind: 'weight_reps', range: [12, 15], history: [s('2026-11-27', 50, [14, 13, 13])] },
  { id: 'H6', name: 'squat heavy day, light day newest', ex: ex('squat', 'Barbell Squat', 'barbell'), kind: 'weight_reps', range: [5, 8], history: [s('2026-11-26', 90, [12, 11, 10]), s('2026-11-22', 120, [6, 5, 5])] },
  { id: 'H7', name: 'bench after an 8-week break', ex: BENCH, kind: 'weight_reps', range: [6, 10], history: [s('2026-10-04', 80, [10, 9, 8])] },
  { id: 'H8', name: 'pushdown with 2 drops last time', ex: ex('pushdown', 'Triceps Pushdown', 'cable', 2.5, false), kind: 'weight_reps', range: [10, 12], history: [s('2026-11-27', 40, [12, 11, 10], [[25, 12], [15, 12]])] },
  { id: 'H9', name: 'deadlift 180 x 5, 5, 4 in 3-6', ex: ex('dl', 'Deadlift', 'barbell'), kind: 'weight_reps', range: [3, 6], history: [s('2026-11-27', 180, [5, 5, 4])] },
  { id: 'H10', name: 'bench 100 x 8, 8, 8 (top of 5-8)', ex: BENCH, kind: 'weight_reps', range: [5, 8], history: [s('2026-11-27', 100, [8, 8, 8])] },
  { id: 'H11', name: 'push-ups 18, 15, 13 twice', ex: ex('pushup', 'Push-Up', 'bodyweight', 0), kind: 'reps', range: [15, 25], history: [s('2026-11-27', 0, [18, 15, 13]), s('2026-11-24', 0, [18, 15, 13])], repCap: 25 },
  { id: 'H12', name: 'bench after an easy week', ex: BENCH, kind: 'weight_reps', range: [6, 10], history: [s('2026-11-27', 100, [9, 8, 8]), s('2026-11-20', 90, [6, 6]), s('2026-11-17', 90, [6, 6]), s('2026-11-13', 100, [9, 8, 8])] },
  { id: 'H13', name: 'bench 8-12, stuck at 90 x 6, 6, 5 x3', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s('2026-11-26', 90, [6, 6, 5]), s('2026-11-22', 90, [6, 6, 5]), s('2026-11-18', 90, [6, 6, 5])] },
  { id: 'H14', name: 'assisted pull-up, 30 kg help, 12s', ex: ex('apu', 'Assisted Pull-Up', 'machine', 5), kind: 'assisted', range: [8, 12], history: [s('2026-11-27', 30, [12, 12, 12])] },
  { id: 'E-one', name: 'one session mid-range', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s('2026-11-27', 60, [10, 10, 9])] },
  {
    id: 'E-many',
    name: 'six sessions climbing',
    ex: BENCH,
    kind: 'weight_reps',
    range: [8, 12],
    history: [s('2026-11-27', 70, [11, 10, 10]), s('2026-11-24', 70, [10, 10, 9]), s('2026-11-20', 67.5, [12, 12, 12]), s('2026-11-17', 67.5, [11, 11, 10]), s('2026-11-13', 65, [12, 12, 12]), s('2026-11-10', 65, [10, 10, 10])],
  },
  { id: 'E-ist', name: 'IST day edge: exactly 42 days ago', ex: BENCH, kind: 'weight_reps', range: [6, 10], history: [s('2026-10-18', 80, [10, 9, 8])] },
  // G3 coach check (29 Nov 2026): the three histories most likely to expose a wrong answer.
  { id: 'C-cable5', name: 'cable lateral 5 x 15s on a 5 kg stack', ex: ex('cablelat', 'Cable Lateral Raise', 'cable', 5, false), kind: 'weight_reps', range: [12, 15], history: [s('2026-11-27', 5, [15, 15, 15])], machineStep: 'kg5' },
  {
    id: 'C-backoff',
    name: 'top set 100 x 5, back-offs 90 x 8, 8',
    ex: BENCH,
    kind: 'weight_reps',
    range: [5, 8],
    history: [{ dateISO: '2026-11-27', sets: [{ weightKg: 100, reps: 5, rpe: null, setType: 'normal' }, { weightKg: 90, reps: 8, rpe: null, setType: 'normal' }, { weightKg: 90, reps: 8, rpe: null, setType: 'normal' }] }],
  },
  { id: 'C-failed', name: 'failed step up: 105 x 5, 4, 4 after 100 x 8s', ex: BENCH, kind: 'weight_reps', range: [5, 8], history: [s('2026-11-27', 105, [5, 4, 4]), s('2026-11-23', 100, [8, 8, 8])] },
];

const JUMPS: WeightJump[] = ['small', 'standard', 'large'];
const half = (n: number) => Math.max(1, Math.ceil(n / 2));
const lbOf = (kg: number) => Math.round((kg / 0.45359237) * 10) / 10;

function plan(r: Row, units: 'metric' | 'imperial', jump: WeightJump): ProgressionTarget {
  setDisplayUnits(units);
  const input: ProgressionInput = {
    exercise: r.ex,
    target: { targetSets: 3, repRangeMin: r.range[0], repRangeMax: r.range[1] },
    history: r.history,
    todayISO: '2026-11-29',
    jump,
    ...(r.kind !== 'weight_reps' ? { logType: r.kind } : {}),
    ...(r.repCap ? { repCap: r.repCap } : {}),
    ...(r.machineStep ? { machineStep: r.machineStep } : {}),
  };
  return computeProgressionTarget(input);
}

const working = (x: ProgSession) => x.sets.filter((z) => z.setType !== 'drop');

afterEach(() => setDisplayUnits('metric'));

describe('R-660 example pack: every history x every setting', () => {
  it('prints the table and holds the three contract rules', () => {
    const lines: string[] = ['| history | units | jump | easy | answer |', '|---|---|---|---|---|'];
    const broken: string[] = [];
    for (const r of ROWS) {
      const last = r.history[0] ? working(r.history[0]) : [];
      const lastReps = last.map((z) => z.reps);
      const lastKg = last.length ? Math.max(...last.map((z) => z.weightKg)) : null;
      const top = r.kind === 'reps' ? Math.max(r.repCap ?? 0, r.range[1]) : r.range[1];
      for (const units of ['metric', 'imperial'] as const) {
        for (const jump of JUMPS) {
          const t = plan(r, units, jump);
          const w = (kg: number) => (units === 'imperial' ? `${lbOf(kg)} lb` : `${kg} kg`);
          lines.push(`| ${r.id} ${r.name} | ${units === 'metric' ? 'kg' : 'lb'} | ${jump} | off | ${w(t.targetWeightKg)} x ${t.setGoals.join(', ') || '-'}${t.change ? ` (${t.change})` : ''} |`);
          const where = `${r.id} ${units} ${jump}`;
          // Rule 1.
          t.setGoals.forEach((g, i) => {
            if (g > Math.max(top, lastReps[i] ?? 0)) broken.push(`${where}: set ${i + 1} goal ${g} above ${top}`);
          });
          // Rule 2.
          if (r.kind === 'weight_reps' && lastKg != null && lastKg > 0 && t.targetWeightKg > lastKg * 1.02) {
            t.setGoals.forEach((g, i) => {
              const was = lastReps[i];
              if (was != null && was > 1 && g >= was) broken.push(`${where}: heavier (${w(t.targetWeightKg)} vs ${w(lastKg)}) but set ${i + 1} asks ${g} vs ${was}`);
              // Rule 4: a step of 25 % or less aims at least the range bottom (when that set reached it last time).
              if (t.targetWeightKg <= lastKg * 1.25 + 1e-6 && was != null && was > r.range[0] && g < r.range[0]) broken.push(`${where}: a ${Math.round((t.targetWeightKg / lastKg - 1) * 100)} % step, set ${i + 1} asks ${g} under ${r.range[0]}`);
            });
          }
          // Rule 3.
          const e = toEasyTarget(t, 'Easy week: half the sets, stop with 3 or more reps left.', half);
          const f = targetFill(e);
          const hints = f ? Array.from({ length: half(3) }, (_, i) => f.setReps?.[i] ?? f.reps) : [];
          lines.push(`| ${r.id} ${r.name} | ${units === 'metric' ? 'kg' : 'lb'} | ${jump} | on | ${f ? `${w(f.weightKg)} x ${hints.join(', ')}` : '-'} |`);
          if (r.kind === 'weight_reps' && lastKg != null && e.targetWeightKg > lastKg * 1.02 + 1e-6) broken.push(`${where}: easy ${w(e.targetWeightKg)} above last ${w(lastKg)}`);
          if (f && t.setGoals.length) {
            hints.forEach((h, i) => {
              const normal = t.setGoals[i] ?? t.setGoals[t.setGoals.length - 1];
              if (h > normal) broken.push(`${where}: easy set ${i + 1} asks ${h}, the normal week ${normal}`);
            });
          }
        }
      }
    }
    console.log(lines.join('\n'));
    expect(broken).toEqual([]);
  });
});
