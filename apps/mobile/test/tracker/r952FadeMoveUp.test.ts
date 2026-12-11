/**
 * R-952 + R-955 (11 Dec 2026, one family: when a lift moves up to the next weight, and what the box says then).
 *
 * R-952: sets that FADE earn the next weight too. The routine's working sets add up to at least the range top a set,
 * and none is more than FADE_GAP (2) reps under the top (nor under the range bottom). The owner's Dumbbell Curl
 * 20 kg x 18, 13, 11 in 8-12 held 20 kg; it now moves up. 12, 12, 11 still adds a rep first.
 * R-955: the box's note names what earned the move and the new weight ("You reached 12 reps on every set, so you move
 * up to 12.5 kg. Fewer reps at this weight lower the target total."), never only "The weight is heavier, so the
 * target total is lower."
 *
 * G3 examples (No Gaps v3): the table prints every fade history under every "Weight jumps" choice and kg / lb, for
 * the numbers coach (docs/designs/R-952-examples.md). The contract rules below hold on every row.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import { computeProgressionTarget, FADE_GAP, type ProgSession, type ProgressionInput, type ProgressionTarget, type WeightJump } from '@/tracker/engine/progression';
import { kgPlan, kgToBeatLine, whyText } from '@/tracker/lib/kgTarget';
import type { Exercise } from '@/types/models';

type Kind = 'weight_reps' | 'reps' | 'assisted';
interface Row {
  id: string;
  name: string;
  ex: Exercise;
  kind: Kind;
  range: [number, number];
  sets?: number;
  history: ProgSession[];
  repCap?: number;
  /** What a coach expects: 'up' = the next weight (or less help / the harder version's top), 'hold' = same weight. */
  expect: 'up' | 'hold';
}

const ex = (id: string, name: string, equipment: string, incrementKg = 2.5, isCompound = true): Exercise =>
  ({ id, name, aliases: [], muscleGroup: 'biceps', secondaryMuscles: [], equipment, isCompound, incrementKg }) as unknown as Exercise;
const s = (dateISO: string, kg: number, reps: number[]): ProgSession => ({
  dateISO,
  sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
});
const CURL = ex('curl', 'Dumbbell Curl', 'dumbbell', 2, false);
const BENCH = ex('bench', 'Barbell Bench Press', 'barbell');
const D = '2026-12-08';

const ROWS: Row[] = [
  { id: 'F1', name: "owner's curl 20 x 18, 13, 11 (8-12)", ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [18, 13, 11])], expect: 'up' },
  { id: 'F2', name: 'curl 12 x 12, 12, 12 (8-12, every set at the top)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [12, 12, 12])], expect: 'up' },
  { id: 'F3', name: 'curl 12 x 12, 12, 11 (one rep short)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [12, 12, 11])], expect: 'hold' },
  { id: 'F4', name: 'bench 60 x 15, 12, 10 (8-12)', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 60, [15, 12, 10])], expect: 'up' },
  { id: 'F5', name: 'bench 60 x 20, 10, 8 (big fade, 4 under)', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 60, [20, 10, 8])], expect: 'hold' },
  { id: 'F6', name: 'bench 60 x 16, 12, 9 (3 under)', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 60, [16, 12, 9])], expect: 'hold' },
  { id: 'F7', name: 'bench 100 x 10, 8, 7 (5-8)', ex: BENCH, kind: 'weight_reps', range: [5, 8], history: [s(D, 100, [10, 8, 7])], expect: 'up' },
  { id: 'F8', name: 'squat 4 sets 100 x 10, 9, 8, 7 (6-8)', ex: ex('squat', 'Barbell Squat', 'barbell'), kind: 'weight_reps', range: [6, 8], sets: 4, history: [s(D, 100, [10, 9, 8, 7])], expect: 'up' },
  { id: 'F9', name: 'lateral raise 8 x 18, 14, 12 (10-15, 44 of 45)', ex: ex('lat', 'Lateral Raise', 'dumbbell', 2, false), kind: 'weight_reps', range: [10, 15], history: [s(D, 8, [18, 14, 12])], expect: 'hold' },
  { id: 'F10', name: 'curl 2 sets 20 x 13, 11 (8-12)', ex: CURL, kind: 'weight_reps', range: [8, 12], sets: 2, history: [s(D, 20, [13, 11])], expect: 'up' },
  { id: 'F11', name: 'curl 20 x 18, 13, 11 + a 4th set of 6 (routine has 3)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [18, 13, 11, 6])], expect: 'up' },
  // G3 coach: 15, 12, 10 in 10-12 moved up to 12, 10, 9 (set 3 under the range): a short range needs its lowest set a
  // third of the range above the bottom (11 here), so it holds.
  { id: 'F12', name: 'pushdown 40 x 15, 12, 10 (10-12, cable)', ex: ex('pushdown', 'Triceps Pushdown', 'cable', 2.5, false), kind: 'weight_reps', range: [10, 12], history: [s(D, 40, [15, 12, 10])], expect: 'hold' },
  { id: 'F13', name: 'curl 20 x 13, 13, 9 (sum 35 of 36)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [13, 13, 9])], expect: 'hold' },
  { id: 'F14', name: 'curl 20 x 12, 14, 10 (set 2 best)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [12, 14, 10])], expect: 'up' },
  { id: 'F15', name: 'push-ups 30, 22, 19 (15-20, cap 20)', ex: ex('pushup', 'Push-Up', 'bodyweight', 0), kind: 'reps', range: [15, 20], repCap: 20, history: [s(D, 0, [30, 22, 19])], expect: 'up' },
  { id: 'F16', name: 'assisted pull-up 30 kg help x 14, 12, 10 (8-12)', ex: ex('apu', 'Assisted Pull-Up', 'machine', 5), kind: 'assisted', range: [8, 12], history: [s(D, -30, [14, 12, 10])], expect: 'up' },
  { id: 'F17', name: 'deadlift 140 x 7, 5, 4 (3-6, 16 of 18)', ex: ex('dl', 'Deadlift', 'barbell'), kind: 'weight_reps', range: [3, 6], history: [s(D, 140, [7, 5, 4])], expect: 'hold' },
  { id: 'F18', name: 'deadlift 140 x 8, 6, 5 (3-6, 19 of 18)', ex: ex('dl', 'Deadlift', 'barbell'), kind: 'weight_reps', range: [3, 6], history: [s(D, 140, [8, 6, 5])], expect: 'up' },
  // G2 / G3 review rows.
  { id: 'F19', name: 'press 60 x 7, 5, 3 (3-5, lowest at the bottom)', ex: BENCH, kind: 'weight_reps', range: [3, 5], history: [s(D, 60, [7, 5, 3])], expect: 'hold' },
  { id: 'F20', name: 'curl 20 x 15, 14, 7 (set 3 under the range)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [15, 14, 7])], expect: 'hold' },
  { id: 'F21', name: 'curl 12 x 12, 12, 12 + a 4th set of 9 (routine has 3)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [12, 12, 12, 9])], expect: 'up' },
  { id: 'F22', name: 'lateral raise 4 x 15, 15, 15 (10-15, a light dumbbell)', ex: ex('lat', 'Lateral Raise', 'dumbbell', 2, false), kind: 'weight_reps', range: [10, 15], history: [s(D, 4, [15, 15, 15])], expect: 'up' },
  { id: 'F23', name: 'curl failed move up: 22.5 x 9, 7, 6 after 20 x 18, 13, 11', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 22.5, [9, 7, 6]), s('2026-12-04', 20, [18, 13, 11])], expect: 'hold' },
];

const JUMPS: WeightJump[] = ['small', 'standard', 'large'];
const lbOf = (kg: number) => Math.round((kg / 0.45359237) * 10) / 10;

function plan(r: Row, units: 'metric' | 'imperial', jump: WeightJump): ProgressionTarget {
  setDisplayUnits(units);
  const input: ProgressionInput = {
    exercise: r.ex,
    target: { targetSets: r.sets ?? 3, repRangeMin: r.range[0], repRangeMax: r.range[1] },
    history: r.history,
    todayISO: '2026-12-11',
    jump,
    ...(r.kind !== 'weight_reps' ? { logType: r.kind } : {}),
    ...(r.repCap ? { repCap: r.repCap } : {}),
  };
  return computeProgressionTarget(input);
}
/** Rule 2 fired (R2; body weight: B2cap). A pound rack's own rounding (8 kg read as 20 lb, R-660 E) is no move up. */
const moved = (r: Row, t: ProgressionTarget): boolean => (r.kind === 'reps' ? t.rule === 'B2cap' : t.rule === 'R2');
const kgW = (kg: number) => `${kg} kg`;
const lastSets = (r: Row) => r.history[0].sets.map((x) => ({ weightKg: x.weightKg, reps: x.reps }));

afterEach(() => setDisplayUnits('metric'));

describe('R-952: sets that fade earn the next weight', () => {
  it('prints the example table and every row moves up or holds as a coach expects', () => {
    const lines: string[] = ['| history | units | jump | answer | rule | box note | reason (coach chat) |', '|---|---|---|---|---|---|---|'];
    const wrong: string[] = [];
    for (const r of ROWS) {
      for (const units of ['metric', 'imperial'] as const) {
        for (const jump of JUMPS) {
          const t = plan(r, units, jump);
          const w = (kg: number) => (units === 'imperial' ? `${lbOf(kg)} lb` : `${kg} kg`);
          const p = r.kind === 'weight_reps' ? kgPlan(t, lastSets(r)) : null;
          const note = (p?.why ?? []).map((y) => whyText(y, w)).join(' / ');
          lines.push(
            `| ${r.id} ${r.name} | ${units === 'metric' ? 'kg' : 'lb'} | ${jump} | ${r.kind === 'reps' ? '' : `${w(t.targetWeightKg)} x `}${t.setGoals.join(', ') || '-'}${t.change ? ` (${t.change})` : ''} | ${t.rule} | ${note || '-'} | ${t.reason} |`,
          );
          if (moved(r, t) !== (r.expect === 'up')) wrong.push(`${r.id} ${units} ${jump}: ${t.rule} ${t.change}, coach expects ${r.expect}`);
          // No goal above the top unless that same set was already above it (R-454 / R-660 rule 1).
          if (r.kind === 'weight_reps' && t.change === 'up') t.setGoals.forEach((g, i) => g > r.range[1] && wrong.push(`${r.id}: set ${i + 1} goal ${g} above ${r.range[1]}`));
        }
      }
    }
    console.log(lines.join('\n'));
    expect(wrong).toEqual([]);
  });

  it("the owner's curl 20 x 18, 13, 11 moves up a weight (22.5 kg on the usual dumbbell rack), with fewer reps a set", () => {
    const t = plan(ROWS[0], 'metric', 'standard');
    expect(t.rule).toBe('R2');
    expect(t.change).toBe('up');
    expect(t.targetWeightKg).toBeGreaterThan(20);
    t.setGoals.forEach((g, i) => expect(g).toBeLessThan([18, 13, 11][i]));
    expect(t.earned).toEqual({ top: 12, past: [1, 2] });
    expect(t.reason.startsWith('You went past 12 on sets 1 and 2.') || t.reason.startsWith('Sets 1 and 2 went past 12.')).toBe(true);
  });

  it('every set at the top still says "All sets reached" in the coach chat and carries no faded sets', () => {
    const t = plan(ROWS[1], 'metric', 'standard');
    expect(t.reason.startsWith('All sets reached 12.')).toBe(true);
    expect(t.earned).toEqual({ top: 12, past: [] });
  });

  it('one rep short (12, 12, 11) and a big fade (20, 10, 8) keep the weight; no "earned" on a hold', () => {
    for (const r of [ROWS[2], ROWS[4], ROWS[5], ROWS[8], ROWS[12]]) {
      const t = plan(r, 'metric', 'standard');
      expect(t.rule, r.id).not.toBe('R2');
      expect(t.earned, r.id).toBeUndefined();
    }
  });

  it(`a set more than ${FADE_GAP} reps under the top never moves up, whatever the sum`, () => {
    const t = plan({ ...ROWS[0], history: [s(D, 20, [30, 30, 9])] }, 'metric', 'standard');
    expect(t.rule).not.toBe('R2');
    expect(t.targetWeightKg).toBe(20);
  });

  it('push-ups fading from past the cap get the harder-version note naming the sets that went past it', () => {
    const t = plan(ROWS[14], 'metric', 'standard');
    expect(t.rule).toBe('B2cap');
    expect(t.reason.startsWith('Sets 1 and 2 went past the top.')).toBe(true);
  });

  it('a short range: 7, 5, 3 in 3-5 and 15, 12, 10 in 10-12 hold (lowest set too near the bottom)', () => {
    for (const id of ['F12', 'F19', 'F20']) {
      const t = plan(ROWS.find((x) => x.id === id)!, 'metric', 'standard');
      expect(t.rule, id).not.toBe('R2');
    }
  });
});

describe('R-952 code review: odd workouts', () => {
  const bb = ex('rv', 'Barbell Row', 'barbell');
  const mixed = (sets: [number, number][]): ProgSession => ({
    dateISO: '2026-12-09',
    sets: sets.map(([kg, r]) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
  });
  const run = (sessions: ProgSession[], sets = 3) =>
    plan({ id: 'rv', name: 'rv', ex: bb, kind: 'weight_reps', range: [8, 12], sets, history: sessions, expect: 'up' }, 'metric', 'standard');

  it('a typo or one freak set (180, 10, 10) cannot carry the others: the weight holds', () => {
    expect(run([s('2026-12-09', 20, [180, 10, 10])]).change).not.toBe('up');
  });

  it('a heavy top set first: the fading sets still move up, and the box numbers them as shown (sets 2 and 3)', () => {
    const t = run([mixed([[100, 5], [80, 15], [80, 13], [80, 11]])], 4);
    expect(t.rule).toBe('R2');
    expect(t.earned).toEqual({ top: 12, past: [2, 3] });
  });

  it('a back-off that fell short: never "every set", the box names the sets that reached the top', () => {
    const t = run([mixed([[80, 12], [80, 12], [80, 12], [60, 9]])], 4);
    expect(t.rule).toBe('R2');
    expect(t.earned).toEqual({ top: 12, past: [], reached: [1, 2, 3] });
    expect(t.reason.startsWith('Sets 1, 2 and 3 reached 12.')).toBe(true);
  });
});

describe('R-955: the box says what earned the heavier weight', () => {
  it('every set at the top: names the reps and the new weight, then why the total is lower', () => {
    const r = ROWS[1];
    const t = plan(r, 'metric', 'standard');
    const p = kgPlan(t, lastSets(r))!;
    expect(p.lower).toBe('up');
    const words = (p.why ?? []).map((y) => whyText(y, kgW));
    expect(words).toContain(`You reached 12 reps on every set, so you move up to ${t.targetWeightKg} kg. Fewer reps at this weight lower the target total.`);
    expect(words.join(' ')).not.toContain('The weight is heavier, so the target total is lower.');
  });

  it("the owner's fading curl names the sets that went past the top", () => {
    const r = ROWS[0];
    const t = plan(r, 'metric', 'standard');
    const p = kgPlan(t, lastSets(r))!;
    const words = (p.why ?? []).map((y) => whyText(y, kgW));
    expect(words).toContain(`You went past 12 reps on sets 1 and 2, so you move up to ${t.targetWeightKg} kg. Fewer reps at this weight lower the target total.`);
  });

  it('an extra set past the routine\'s count that fell short: the box names the sets that reached the top, never "every set"', () => {
    const r = ROWS.find((x) => x.id === 'F21')!;
    const t = plan(r, 'metric', 'standard');
    const p = kgPlan(t, lastSets(r))!;
    const words = (p.why ?? []).map((y) => whyText(y, kgW)).join(' ');
    expect(words).toContain('You reached 12 reps on sets 1, 2 and 3, so you move up to');
    expect(words).not.toContain('every set');
  });

  it('in pounds the new weight is in pounds', () => {
    const r = ROWS[1];
    const t = plan(r, 'imperial', 'standard');
    const p = kgPlan(t, lastSets(r))!;
    const lb = (kg: number) => `${lbOf(kg)} lb`;
    const words = (p.why ?? []).map((y) => whyText(y, lb)).join(' ');
    expect(words).toMatch(/^You reached 12 reps on every set, so you move up to [0-9.]+ lb\./);
  });

  it('a heavier weight that was not earned by rule 2 keeps the plain words', () => {
    expect(whyText({ kind: 'heavier', lower: true }, kgW)).toBe('The weight is heavier, so the target total is lower.');
    expect(whyText({ kind: 'heavier' }, kgW)).toBe('The weight is heavier, so some sets aim for fewer reps.');
  });

  it('an earned move up whose total is not lower says some sets aim for fewer reps', () => {
    expect(whyText({ kind: 'heavier', earned: { top: 12, past: [1], weightKg: 22.5 } }, kgW)).toBe(
      'You went past 12 reps on set 1, so you move up to 22.5 kg. Some sets aim for fewer reps at this heavier weight.',
    );
  });

  it('See exercises still reads "target · heavier weight" on a move-up day', () => {
    const r = ROWS[1];
    const p = kgPlan(plan(r, 'metric', 'standard'), lastSets(r))!;
    expect(kgToBeatLine(p, (n) => `${n} kg`)).toMatch(/ target · heavier weight$/);
  });
});
