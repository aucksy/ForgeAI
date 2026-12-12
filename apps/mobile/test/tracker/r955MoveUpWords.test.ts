/**
 * R-955 (11 Dec 2026): when a lift moves up a weight, the box says what earned it ("You reached 12 reps on every set,
 * so you move up to 12.5 kg. Fewer reps at this weight lower the target total."), never only "The weight is heavier,
 * so the target total is lower."
 *
 * R-1024 (12 Dec 2026, owner decision D5, docs/EXERCISE-CARD-DECISIONS.md: "No 'fading sets move up' rule (R-952)"):
 * every working set at the top of the range is the only way up. Sets that fade from past the top (the owner's curl
 * 20 kg x 18, 13, 11 in 8-12) keep the weight and add a rep where the set is under the top. The guards below hold on
 * every "Weight jumps" choice, in kg and lb.
 *
 * G3 examples (No Gaps v3): the table prints every history (R-952's fade rows F1-F23 and slice 0's plan rows P1-P13,
 * docs/plans/R-1020-simpler-exercise-card.md) under every "Weight jumps" choice and kg / lb, for the numbers coach.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import { computeProgressionTarget, type ProgSession, type ProgressionInput, type ProgressionTarget, type WeightJump } from '@/tracker/engine/progression';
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
  { id: 'F1', name: "owner's curl 20 x 18, 13, 11 (8-12)", ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [18, 13, 11])], expect: 'hold' },
  { id: 'F2', name: 'curl 12 x 12, 12, 12 (8-12, every set at the top)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [12, 12, 12])], expect: 'up' },
  { id: 'F3', name: 'curl 12 x 12, 12, 11 (one rep short)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [12, 12, 11])], expect: 'hold' },
  { id: 'F4', name: 'bench 60 x 15, 12, 10 (8-12)', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 60, [15, 12, 10])], expect: 'hold' },
  { id: 'F5', name: 'bench 60 x 20, 10, 8 (big fade, 4 under)', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 60, [20, 10, 8])], expect: 'hold' },
  { id: 'F6', name: 'bench 60 x 16, 12, 9 (3 under)', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 60, [16, 12, 9])], expect: 'hold' },
  { id: 'F7', name: 'bench 100 x 10, 8, 7 (5-8)', ex: BENCH, kind: 'weight_reps', range: [5, 8], history: [s(D, 100, [10, 8, 7])], expect: 'hold' },
  { id: 'F8', name: 'squat 4 sets 100 x 10, 9, 8, 7 (6-8)', ex: ex('squat', 'Barbell Squat', 'barbell'), kind: 'weight_reps', range: [6, 8], sets: 4, history: [s(D, 100, [10, 9, 8, 7])], expect: 'hold' },
  { id: 'F9', name: 'lateral raise 8 x 18, 14, 12 (10-15, 44 of 45)', ex: ex('lat', 'Lateral Raise', 'dumbbell', 2, false), kind: 'weight_reps', range: [10, 15], history: [s(D, 8, [18, 14, 12])], expect: 'hold' },
  { id: 'F10', name: 'curl 2 sets 20 x 13, 11 (8-12)', ex: CURL, kind: 'weight_reps', range: [8, 12], sets: 2, history: [s(D, 20, [13, 11])], expect: 'hold' },
  { id: 'F11', name: 'curl 20 x 18, 13, 11 + a 4th set of 6 (routine has 3)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [18, 13, 11, 6])], expect: 'hold' },
  // G3 coach: 15, 12, 10 in 10-12 moved up to 12, 10, 9 (set 3 under the range): a short range needs its lowest set a
  // third of the range above the bottom (11 here), so it holds.
  { id: 'F12', name: 'pushdown 40 x 15, 12, 10 (10-12, cable)', ex: ex('pushdown', 'Triceps Pushdown', 'cable', 2.5, false), kind: 'weight_reps', range: [10, 12], history: [s(D, 40, [15, 12, 10])], expect: 'hold' },
  { id: 'F13', name: 'curl 20 x 13, 13, 9 (sum 35 of 36)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [13, 13, 9])], expect: 'hold' },
  { id: 'F14', name: 'curl 20 x 12, 14, 10 (set 2 best)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [12, 14, 10])], expect: 'hold' },
  { id: 'F15', name: 'push-ups 30, 22, 19 (15-20, cap 20)', ex: ex('pushup', 'Push-Up', 'bodyweight', 0), kind: 'reps', range: [15, 20], repCap: 20, history: [s(D, 0, [30, 22, 19])], expect: 'hold' },
  { id: 'F16', name: 'assisted pull-up 30 kg help x 14, 12, 10 (8-12)', ex: ex('apu', 'Assisted Pull-Up', 'machine', 5), kind: 'assisted', range: [8, 12], history: [s(D, -30, [14, 12, 10])], expect: 'hold' },
  { id: 'F17', name: 'deadlift 140 x 7, 5, 4 (3-6, 16 of 18)', ex: ex('dl', 'Deadlift', 'barbell'), kind: 'weight_reps', range: [3, 6], history: [s(D, 140, [7, 5, 4])], expect: 'hold' },
  { id: 'F18', name: 'deadlift 140 x 8, 6, 5 (3-6, 19 of 18)', ex: ex('dl', 'Deadlift', 'barbell'), kind: 'weight_reps', range: [3, 6], history: [s(D, 140, [8, 6, 5])], expect: 'hold' },
  // G2 / G3 review rows.
  { id: 'F19', name: 'press 60 x 7, 5, 3 (3-5, lowest at the bottom)', ex: BENCH, kind: 'weight_reps', range: [3, 5], history: [s(D, 60, [7, 5, 3])], expect: 'hold' },
  { id: 'F20', name: 'curl 20 x 15, 14, 7 (set 3 under the range)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [15, 14, 7])], expect: 'hold' },
  { id: 'F21', name: 'curl 12 x 12, 12, 12 + a 4th set of 9 (routine has 3)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [12, 12, 12, 9])], expect: 'up' },
  { id: 'F22', name: 'lateral raise 4 x 15, 15, 15 (10-15, a light dumbbell)', ex: ex('lat', 'Lateral Raise', 'dumbbell', 2, false), kind: 'weight_reps', range: [10, 15], history: [s(D, 4, [15, 15, 15])], expect: 'up' },
  { id: 'F23', name: 'curl failed move up: 22.5 x 9, 7, 6 after 20 x 18, 13, 11', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 22.5, [9, 7, 6]), s('2026-12-04', 20, [18, 13, 11])], expect: 'hold' },
  // R-1024 G3: slice 0's plan table (docs/plans/R-1020-simpler-exercise-card.md, rows 1-13; range 8-12 unless noted).
  { id: 'P1', name: "owner's curl 20 x 18, 13, 11", ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [18, 13, 11])], expect: 'hold' },
  { id: 'P2', name: 'curl 20 x 12, 12, 12', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [12, 12, 12])], expect: 'up' },
  { id: 'P3', name: 'curl 20 x 12, 12, 11', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [12, 12, 11])], expect: 'hold' },
  { id: 'P4', name: 'curl 20 x 20, 10, 8', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [20, 10, 8])], expect: 'hold' },
  { id: 'P5', name: 'pushdown 40 x 15, 12, 10 (10-12)', ex: ex('pushdown', 'Triceps Pushdown', 'cable', 2.5, false), kind: 'weight_reps', range: [10, 12], history: [s(D, 40, [15, 12, 10])], expect: 'hold' },
  { id: 'P6', name: 'barbell curl 30 x 14, 12, 10', ex: ex('bbcurl', 'Barbell Curl', 'barbell', 2.5, false), kind: 'weight_reps', range: [8, 12], history: [s(D, 30, [14, 12, 10])], expect: 'hold' },
  { id: 'P7', name: 'bench 100 x 7, 5, 3 (3-5)', ex: BENCH, kind: 'weight_reps', range: [3, 5], history: [s(D, 100, [7, 5, 3])], expect: 'hold' },
  { id: 'P8', name: 'air squat 30, 22, 19 (15-20, cap 20)', ex: ex('airsq', 'Air Squat', 'bodyweight', 0), kind: 'reps', range: [15, 20], repCap: 20, history: [s(D, 0, [30, 22, 19])], expect: 'hold' },
  { id: 'P9', name: 'assisted pull-up 20 kg help x 13, 12, 10', ex: ex('apu', 'Assisted Pull-Up', 'machine', 5), kind: 'assisted', range: [8, 12], history: [s(D, -20, [13, 12, 10])], expect: 'hold' },
  { id: 'P10', name: 'curl 12 x 14, 12, 10, 8 (routine has 3 sets)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 12, [14, 12, 10, 8])], expect: 'hold' },
  { id: 'P11', name: 'curl 45 lb x 15, 12, 10', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 45 * 0.45359237, [15, 12, 10])], expect: 'hold' },
  { id: 'P12', name: 'bench 100 x 12, 12, 12', ex: BENCH, kind: 'weight_reps', range: [8, 12], history: [s(D, 100, [12, 12, 12])], expect: 'up' },
  { id: 'P13', name: 'curl 20 x 12, 12, 12 (see the small jump column)', ex: CURL, kind: 'weight_reps', range: [8, 12], history: [s(D, 20, [12, 12, 12])], expect: 'up' },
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
const byId = (id: string): Row => ROWS.find((x) => x.id === id)!;
const lastSets = (r: Row) => r.history[0].sets.map((x) => ({ weightKg: x.weightKg, reps: x.reps }));

afterEach(() => setDisplayUnits('metric'));

describe('R-1024: only every set at the top moves up a weight (the fading-sets rule is gone)', () => {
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
          // Nothing says a set "went past" the top unless every set did (the released past-the-cap words).
          if (/went past/.test(t.reason) && !r.history[0].sets.every((x) => x.reps > r.range[1])) wrong.push(`${r.id} ${units} ${jump}: "went past" in "${t.reason}"`);
          if (/went past/.test(note)) wrong.push(`${r.id} ${units} ${jump}: "went past" in the box note`);
        }
      }
    }
    console.log(lines.join('\n'));
    expect(wrong).toEqual([]);
  });

  it("the owner's curl 20 x 18, 13, 11 never moves up by rule 2, in kg and lb; in kg it holds 20 kg: set 1 keeps 18, set 3 adds a rep", () => {
    for (const units of ['metric', 'imperial'] as const) {
      for (const jump of JUMPS) {
        const t = plan(ROWS[0], units, jump);
        // In lb a 20 kg history reads 44.1 lb and the pound rack's nearest dumbbell is 45 lb (R-660 E, released): a
        // rack rounding, not rule 2, so only the rule is checked there.
        expect(t.rule, `${units} ${jump}`).not.toBe('R2');
        expect(t.earned, `${units} ${jump}`).toBeUndefined();
        expect(/went past/.test(t.reason), `${units} ${jump}: ${t.reason}`).toBe(false);
        if (units === 'metric') {
          expect(t.change, jump).not.toBe('up');
          expect(t.targetWeightKg, jump).toBe(20);
          expect(t.setGoals[0], jump).toBe(18);
          expect(t.setGoals[2], jump).toBe(12);
        }
      }
    }
  });

  it("the owner's curl box has no move-up note: no \"went past\", no \"heavier\"", () => {
    const r = ROWS[0];
    const p = kgPlan(plan(r, 'metric', 'standard'), lastSets(r))!;
    const words = (p.why ?? []).map((y) => whyText(y, kgW)).join(' ');
    expect(words).not.toContain('went past');
    expect(words).not.toContain('move up');
    expect(p.lower).not.toBe('up');
  });

  it('30 x 14, 12, 10 holds 30 kg (plan row 6), in kg and lb', () => {
    for (const units of ['metric', 'imperial'] as const) {
      for (const jump of JUMPS) {
        const t = plan(byId('P6'), units, jump);
        expect(t.rule, `${units} ${jump}`).not.toBe('R2');
        if (units === 'metric') expect(t.targetWeightKg, jump).toBe(30);
      }
    }
  });

  it('an assisted pull-up 20 kg help x 13, 12, 10 keeps the same help (plan row 9)', () => {
    for (const jump of JUMPS) {
      const t = plan(byId('P9'), 'metric', jump);
      expect(t.rule, jump).not.toBe('R2');
      expect(t.targetWeightKg, jump).toBe(-20);
    }
  });

  it('an air squat 30, 22, 19 at a cap of 20 is not past the top: no "went past the top" words (plan row 8)', () => {
    const t = plan(byId('P8'), 'metric', 'standard');
    expect(t.rule).not.toBe('B2cap');
    expect(/went past/.test(t.reason)).toBe(false);
  });

  it('every set past the cap still says "You went past the top." (the released rule, R-698)', () => {
    const t = plan({ ...byId('P8'), history: [s(D, 0, [30, 25, 22])] }, 'metric', 'standard');
    expect(t.rule).toBe('B2cap');
    expect(t.reason.startsWith('You went past the top.')).toBe(true);
  });

  it('every set at the top still moves up and says "All sets reached" in the coach chat', () => {
    const t = plan(ROWS[1], 'metric', 'standard');
    expect(t.rule).toBe('R2');
    expect(t.reason.startsWith('All sets reached 12.')).toBe(true);
    expect(t.earned).toEqual({ top: 12, past: [] });
  });

  it('one rep short (12, 12, 11) and a big fade (20, 10, 8) keep the weight; no "earned" on a hold', () => {
    for (const r of ROWS.filter((x) => x.expect === 'hold' && x.kind === 'weight_reps')) {
      const t = plan(r, 'metric', 'standard');
      expect(t.rule, r.id).not.toBe('R2');
      expect(t.earned, r.id).toBeUndefined();
    }
  });
});

describe('R-955 / R-1024 code review: odd workouts', () => {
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

  it('a heavy top set first, then fading sets (15, 13, 11): the weight holds', () => {
    expect(run([mixed([[100, 5], [80, 15], [80, 13], [80, 11]])], 4).rule).not.toBe('R2');
  });

  it('a heavy top set first, then every set at the top: the box numbers the sets as shown (sets 2, 3 and 4)', () => {
    const t = run([mixed([[100, 5], [80, 12], [80, 12], [80, 12]])], 4);
    expect(t.rule).toBe('R2');
    expect(t.earned).toEqual({ top: 12, past: [], reached: [2, 3, 4] });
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

  it('bench 100 x 12, 12, 12 (plan row 12) says the same every-set words with its new weight', () => {
    const r = byId('P12');
    const t = plan(r, 'metric', 'standard');
    const words = (kgPlan(t, lastSets(r))!.why ?? []).map((y) => whyText(y, kgW)).join(' ');
    expect(words).toContain(`You reached 12 reps on every set, so you move up to ${t.targetWeightKg} kg.`);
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
    expect(whyText({ kind: 'heavier', earned: { top: 12, past: [], weightKg: 22.5 } }, kgW)).toBe(
      'You reached 12 reps on every set, so you move up to 22.5 kg. Some sets aim for fewer reps at this heavier weight.',
    );
  });

  it('See exercises still reads "target · heavier weight" on a move-up day', () => {
    const r = ROWS[1];
    const p = kgPlan(plan(r, 'metric', 'standard'), lastSets(r))!;
    expect(kgToBeatLine(p, (n) => `${n} kg`)).toMatch(/ target · heavier weight$/);
  });
});
