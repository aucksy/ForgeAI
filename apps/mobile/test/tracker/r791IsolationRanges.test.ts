/**
 * R-791 (OWNER-INBOX F254, his list 27 Nov 2026, O-11): "Rep suggestions for isolation exercises: high
 * ranges like 15 are often wrong." Every one-joint move got 10-15 under Build muscle, Lose fat, General and
 * the "Muscle" Rep range setting, so a curl needed three sets of 15 before the Target added weight.
 * Now one-joint moves split by their FIRST muscle: bigger muscles (chest, biceps, triceps, quads, hamstrings,
 * traps) take 8-12; shoulder raises, lats (straight-arm pulldown, pullovers: G3 coach, 9 Dec), upper and lower
 * back, forearms, abs, obliques, glutes, both hip machines and calves keep 10-15. Compounds, Strength and "Higher reps" do not change.
 * Design: docs/designs/R-791.md. The example table (G3) prints with R791_TABLE=1.
 */
import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/catalogData';
import { catalogEntryByName } from '@/tracker/catalog/exerciseCatalog';
import { COARSE_OF, finerFromCoarse, type Muscle } from '@/tracker/catalog/muscles';
import type { CatalogEntry } from '@/tracker/catalog/types';
import { computeProgressionTarget, targetLine, type ProgSession } from '@/tracker/engine/progression';
import {
  choiceRepRange,
  defaultRepRange,
  exerciseKind,
  rangeForRow,
  rangeInputOf,
  type RepRangeChoice,
} from '@/tracker/engine/repRanges';
import { REP_RANGE_CHOICES } from '@/tracker/services/targetChoices';
import type { Exercise, Goal } from '@/types/models';

const HIGH_REP: ReadonlySet<Muscle> = new Set<Muscle>([
  'front_delts', 'side_delts', 'rear_delts', 'lats', 'upper_back', 'lower_back', 'forearms',
  'abs', 'obliques', 'glutes', 'abductors', 'adductors', 'calves',
]);
const hasReps = (e: CatalogEntry) => e.type === 'weight_reps' || e.type === 'reps' || e.type === 'weighted' || e.type === 'assisted';
const ISOLATION = CATALOG.filter((e) => !e.compound && hasReps(e));
const COMPOUND = CATALOG.filter((e) => e.compound && hasReps(e));

/** An exercise row as the database holds it for a library entry (exerciseInfo: COARSE_OF[primary[0]]). */
const rowOf = (e: CatalogEntry): Exercise => ({
  id: e.key,
  name: e.name,
  aliases: [],
  muscleGroup: COARSE_OF[e.primary[0]],
  secondaryMuscles: [],
  equipment: e.equipment,
  isCompound: e.compound,
  incrementKg: e.incrementKg,
});
const lib = (name: string): Exercise => {
  const e = catalogEntryByName(name);
  if (!e) throw new Error(`not in the library: ${name}`);
  return rowOf(e);
};
const custom = (name: string, muscleGroup: Exercise['muscleGroup'], over: Partial<Exercise> = {}): Exercise => ({
  id: `custom:${name}`,
  name,
  aliases: [],
  muscleGroup,
  secondaryMuscles: [],
  equipment: 'cable',
  isCompound: false,
  incrementKg: 2.5,
  ...over,
});
const span = (r: { repRangeMin: number; repRangeMax: number } | null) => (r ? `${r.repRangeMin}-${r.repRangeMax}` : null);

describe('R-791: one-joint moves split by their first muscle', () => {
  it('the library has the moves the design counted (206 one-joint moves with reps)', () => {
    expect(ISOLATION.length).toBeGreaterThanOrEqual(200);
  });

  it('every library one-joint move lands in its first muscle\'s range, by the database row and by the library entry alike', () => {
    const wrong: string[] = [];
    for (const e of ISOLATION) {
      const want = HIGH_REP.has(e.primary[0]) ? '10-15' : '8-12';
      for (const goal of ['muscle', 'fat_loss', 'general'] as Goal[]) {
        const byRow = span(defaultRepRange(rowOf(e), goal, 'intermediate'));
        const byEntry = span(defaultRepRange(rangeInputOf(e), goal, 'intermediate'));
        if (byRow !== want || byEntry !== want) wrong.push(`${e.name} (${e.primary[0]}) ${goal}: ${byRow} / ${byEntry}, want ${want}`);
      }
      const muscle = span(choiceRepRange(rowOf(e), 'muscle'));
      if (muscle !== want) wrong.push(`${e.name} (${e.primary[0]}) Muscle setting: ${muscle}, want ${want}`);
    }
    expect(wrong).toEqual([]);
  });

  it('the name rule finds the same group as the library\'s own first muscle (guard for future library changes)', () => {
    const differ = ISOLATION.filter((e) => HIGH_REP.has(finerFromCoarse(e.name, COARSE_OF[e.primary[0]])) !== HIGH_REP.has(e.primary[0]));
    expect(differ.map((e) => `${e.name}: ${e.primary[0]}`)).toEqual([]);
  });

  it('the split moves roughly half the one-joint moves to 8-12', () => {
    const toLower = ISOLATION.filter((e) => !HIGH_REP.has(e.primary[0])).length;
    expect(toLower).toBeGreaterThan(85);
    expect(ISOLATION.length - toLower).toBeGreaterThan(80);
  });

  it('compound moves keep exactly the ranges they had, under every goal and setting', () => {
    const old = {
      muscle: { big: '6-10', mid: '8-12' },
      fat_loss: { big: '6-10', mid: '8-12' },
      general: { big: '8-12', mid: '8-12' },
      strength: { big: '3-6', mid: '6-10' },
    } as const;
    for (const e of COMPOUND) {
      const ex = rowOf(e);
      const kind = exerciseKind(ex) as 'big' | 'mid';
      for (const goal of Object.keys(old) as (keyof typeof old)[]) expect(span(defaultRepRange(ex, goal, 'intermediate'))).toBe(old[goal][kind]);
      expect(span(choiceRepRange(ex, 'strength'))).toBe(kind === 'big' ? '3-6' : '6-10');
      expect(span(choiceRepRange(ex, 'muscle'))).toBe(kind === 'big' ? '6-10' : '8-12');
      expect(span(choiceRepRange(ex, 'higher'))).toBe('12-20');
    }
  });

  it('Strength and Higher reps do not change for any one-joint move', () => {
    for (const e of ISOLATION) {
      const ex = rowOf(e);
      expect(span(defaultRepRange(ex, 'strength', 'intermediate'))).toBe('8-12');
      expect(span(defaultRepRange(ex, 'strength', 'beginner'))).toBe('8-12');
      expect(span(choiceRepRange(ex, 'strength'))).toBe('6-10');
      expect(span(choiceRepRange(ex, 'higher'))).toBe('12-20');
    }
  });

  it('a member\'s own exercise follows its muscle group and name', () => {
    expect(span(defaultRepRange(lib('Straight-Arm Pulldown'), 'muscle', 'intermediate'))).toBe('10-15');
    expect(span(defaultRepRange(lib('Dumbbell Pullover'), 'muscle', 'intermediate'))).toBe('8-12'); // first muscle: chest
    expect(span(defaultRepRange(custom('Cable Lateral', 'shoulders'), 'muscle', 'intermediate'))).toBe('10-15');
    expect(span(defaultRepRange(custom('Cable Curl', 'biceps'), 'muscle', 'intermediate'))).toBe('8-12');
    expect(span(defaultRepRange(custom('Inner thigh squeeze', 'quads'), 'muscle', 'intermediate'))).toBe('10-15');
    expect(span(defaultRepRange(custom('Band squeeze', 'quads'), 'muscle', 'intermediate'))).toBe('8-12');
    // A custom compound saved as one joint takes the one-joint range of its muscle (C2 in the note).
    expect(span(defaultRepRange(custom('Hack Squat', 'quads', { equipment: 'machine' }), 'muscle', 'intermediate'))).toBe('8-12');
  });

  it('the routine screen, the Target and the AI coach read one range for the same row, under every setting', () => {
    const saved = { repRangeMin: 10, repRangeMax: 15 };
    const curl = lib('Dumbbell Curl');
    const cases: [RepRangeChoice, string][] = [['goal', '10-15'], ['muscle', '8-12'], ['strength', '6-10'], ['higher', '12-20']];
    for (const [choice, want] of cases) expect(span(rangeForRow(saved, curl, choice))).toBe(want);
    // "Match my goal": a range already saved on a routine row never changes by itself.
    expect(span(rangeForRow({ repRangeMin: 12, repRangeMax: 15 }, curl, 'goal'))).toBe('12-15');
  });

  it('the "Muscle" setting\'s words name what the member will see, with no leftover "small isolation" promise', () => {
    const muscle = REP_RANGE_CHOICES.find((c) => c.value === 'muscle')!;
    expect(muscle.detail).toBe('6–10 reps on big lifts like squats, 8–12 on most, 10–15 on small moves like shoulder raises and calves');
    expect(muscle.detail).not.toMatch(/isolation/i);
  });
});

// ---------------------------------------------------------------- G3 example histories (real Target code)

const TODAY = '2026-12-09';
const sess = (dateISO: string, kg: number, reps: number[]): ProgSession => ({
  dateISO,
  sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
});
const OLD = { repRangeMin: 10, repRangeMax: 15 };

interface Row {
  id: string;
  ex: Exercise;
  history: ProgSession[];
  ladder?: number[];
  /** The new Target line, locked after the coach read the table. */
  want: string;
}
const curl = lib('Dumbbell Curl');
const ROWS: Row[] = [
  { id: 'E1', ex: lib('Lying Leg Curl'), history: [], want: '' },
  { id: 'E2', ex: custom('Cable Curl', 'biceps'), history: [], want: '' },
  // H1: the add-weight rule waits for EVERY set at the top (C1 / D3 in the note). The owner dropped the fading-sets
  // move up (R-952) on 12 Dec 2026 (decision D5, docs/EXERCISE-CARD-DECISIONS.md; R-1024), so 20 kg holds.
  { id: 'H1 (owner)', ex: curl, history: [sess('2026-12-05', 20, [18, 13, 11])], want: '20 kg · 18, 13, 12' },
  { id: 'H2', ex: curl, history: [sess('2026-12-05', 12, [12, 12, 12])], ladder: [10, 12, 14], want: '14 kg · aim for 8' },
  { id: 'H3', ex: curl, history: [sess('2026-12-05', 12, [15, 15, 15])], ladder: [10, 12, 14], want: '14 kg · aim for 10' },
  { id: 'H4', ex: lib('Triceps Pushdown'), history: [sess('2026-12-05', 40, [12, 11, 10])], want: '40 kg · 12, 12, 11' },
  { id: 'H5', ex: lib('Leg Extension'), history: [sess('2026-12-05', 50, [14, 13, 13])], want: '55 kg · 11, 10, 10' },
  { id: 'H6', ex: lib('Lying Leg Curl'), history: [sess('2026-12-05', 40, [10, 9, 8])], want: '40 kg · 11, 10, 9' },
  { id: 'H7', ex: lib('Pec Deck Fly'), history: [sess('2026-12-05', 50, [12, 12, 12])], want: '55 kg · aim for 9' },
  { id: 'H8', ex: lib('Lateral Raise'), history: [sess('2026-12-05', 8, [15, 15, 15])], ladder: [6, 8, 10], want: '10 kg · aim for 10' },
  { id: 'H9 (owner)', ex: lib('Lateral Raise'), history: [sess('2026-12-05', 8, [20, 18, 16])], ladder: [6, 8, 10], want: '10 kg · 13, 11, 10' },
  { id: 'H10', ex: lib('Lateral Raise'), history: [sess('2026-12-05', 8, [12, 11, 10])], want: '8 kg · 13, 12, 11' },
  { id: 'H11', ex: lib('Standing Calf Raise'), history: [sess('2026-12-05', 60, [15, 14, 12])], want: '60 kg · 15, 15, 13' },
  { id: 'H12', ex: custom('Hack Squat', 'quads', { equipment: 'machine', incrementKg: 5 }), history: [sess('2026-12-05', 80, [10, 10, 9])], want: '80 kg · 11, 11, 10' },
  { id: 'H13', ex: custom('Cable Curl', 'biceps'), history: [sess('2026-12-05', 25, [12, 12, 12])], want: '27.5 kg · aim for 9' },
  // The G3 coach's extra histories (9 Dec 2026)
  { id: 'X1', ex: lib('Concentration Curl'), history: [sess('2026-12-05', 4, [12, 12, 12])], ladder: [4, 6], want: '5 kg · aim for 8' },
  { id: 'X2', ex: lib('Lying Leg Curl'), history: [sess('2026-12-05', 40, [7, 6, 5])], want: '40 kg · 8, 7, 6' },
  { id: 'X3', ex: lib('Pec Deck Fly'), history: [sess('2026-12-05', 60, [10, 10, 10])], want: '60 kg · aim for 11' },
  { id: 'X4', ex: lib('Straight-Arm Pulldown'), history: [sess('2026-12-05', 30, [12, 12, 12])], want: '30 kg · aim for 13' },
];

const answer = (row: Row, range: { repRangeMin: number; repRangeMax: number }) => {
  const t = computeProgressionTarget({
    exercise: row.ex,
    target: { targetSets: 3, ...range },
    history: row.history,
    todayISO: TODAY,
    ...(row.ladder ? { ladder: row.ladder } : {}),
  });
  return { line: row.history.length ? targetLine(t) : 'first time', reason: t.reason };
};

describe('R-791 G3: example histories on the real Target code (Build muscle)', () => {
  it('prints the table (R791_TABLE=1) and every history gets an answer', () => {
    const lines: string[] = ['| # | Exercise | Last workout | Old range | Old Target | New range | New Target | New words |', '|---|---|---|---|---|---|---|---|'];
    for (const row of ROWS) {
      const now = defaultRepRange(row.ex, 'muscle', 'intermediate');
      const before = answer(row, OLD);
      const after = answer(row, now);
      const last = row.history[0] ? `${row.history[0].sets[0].weightKg} kg x ${row.history[0].sets.map((s) => s.reps).join(', ')}` : 'never done';
      lines.push(`| ${row.id} | ${row.ex.name} | ${last} | 10-15 | ${before.line} | ${span(now)} | ${after.line} | ${after.reason} |`);
      expect(after.reason.length).toBeGreaterThan(0);
    }
    if (process.env.R791_TABLE === '1') console.log(lines.join('\n'));
  });

  it('locked answers', () => {
    for (const row of ROWS.filter((r) => r.want)) expect(`${row.id}: ${answer(row, defaultRepRange(row.ex, 'muscle', 'intermediate')).line}`).toBe(`${row.id}: ${row.want}`);
  });

  it('a curl at 3 x 12 now moves up; at 3 x 12 under the old 10-15 it did not', () => {
    const row = ROWS.find((r) => r.id === 'H2')!;
    expect(answer(row, defaultRepRange(curl, 'muscle', 'intermediate')).reason).toMatch(/^All sets reached 12\./);
    expect(answer(row, OLD).reason).not.toMatch(/^All sets reached/);
  });

  it('lateral raises still need 3 x 15 before the bigger dumbbell', () => {
    const row = ROWS.find((r) => r.id === 'H10')!;
    expect(span(defaultRepRange(row.ex, 'muscle', 'intermediate'))).toBe('10-15');
    expect(answer(row, defaultRepRange(row.ex, 'muscle', 'intermediate')).line).toBe('8 kg · 13, 12, 11');
  });
});
