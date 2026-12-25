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
import { targetFill, toEasyTarget } from '@/tracker/engine/progression';

import { JUMPS, plan, ROWS, working } from './r660PackRows';

const half = (n: number) => Math.max(1, Math.ceil(n / 2));
const lbOf = (kg: number) => Math.round((kg / 0.45359237) * 10) / 10;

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
