/**
 * R-792 slice 1 (D-05: the same number worked out by separate rules). The workout-complete screen's big card,
 * its reason line and the comparison line under it read ONE verdict (tracker/lib/kgVerdict.ts).
 *
 * Example A (audit FN-B-truth-phone-tracker-components-1-b-01): 1,840 kg against 1,880 kg (2 % lighter) said
 * "Lighter than previous. Every workout counts." while every exercise row said "same" and no reason was given.
 * Now: "About the same as previous". A gain of any size (1 kg or more) still reads "+N kg more than previous" and
 * always tries to name its reason, even when every row is under 5 % and says "same".
 *
 * Slice 2 (owner, 5 Dec 2026 ~00:10 IST: "Take best decisions. I will review stuff in morning to approve for
 * release"): after a short workout nothing else compares it (no comparison line, list or reason), and an
 * every-target-met day has no reason line. The real-database half is in test/db/t76CountingFinishReal.test.ts.
 *
 * Tests first (8ea40d59b) were it.fails; the build turned them into plain tests.
 */
import { describe, expect, it } from 'vitest';

import * as Compare from '@/tracker/lib/workoutCompare';
import { deltaTag, exerciseDeltas, mainCause, SAME_SHARE, spokenTag, type CompareExercise } from '@/tracker/lib/workoutCompare';
import * as Verdict from '@/tracker/lib/kgVerdict';
import { kgHero, SHORT_SHARE, type HeroLast, type HeroTotals, type KgHero } from '@/tracker/services/kgHero';
import type { UnitSystem } from '@/lib/units';

const pending = it;

const loadVerdict = async (): Promise<typeof Verdict> => Verdict;
const verdictOf = (h: KgHero | null): unknown => h?.verdict;

const W = (kg: number, reps: number, sets?: number): HeroTotals => ({ kg, reps, ...(sets ? { sets } : {}) });
const L = (kg: number, reps: number, against: string | null = 'Push 1 on 15 Oct', sets?: number): HeroLast => ({ ...W(kg, reps, sets), against });

interface Row {
  name: string;
  today: HeroTotals;
  last: HeroLast | null;
  units?: UnitSystem;
  easyWeek?: boolean;
  targetsMet?: boolean;
  /** The one verdict. */
  verdict: 'first' | 'short' | 'up' | 'same' | 'about' | 'met' | 'down';
  /** The card's tone (unchanged type: up, same, down, first, met). */
  tone: 'first' | 'up' | 'same' | 'down' | 'met';
  line: string;
}

const LIGHTER = 'Lighter than previous. Every workout counts.';
const FEWER = 'Fewer reps than previous. Every workout counts.';
const ABOUT = 'About the same as previous';
const FIRST = 'Your number to beat next time.';
const SHORT = 'A shorter workout than the previous one. Every workout counts.';
const EASY = 'Easy week: lighter on purpose.';

/** The example table the numbers-coach reads (docs/designs/R-792.md section 9). Every number worked by hand. */
export const R792_EXAMPLES: Row[] = [
  { name: 'first workout ever', today: W(1200, 30), last: null, verdict: 'first', tone: 'first', line: FIRST },
  { name: 'Example A: 2 % lighter (1,840 vs 1,880 kg)', today: W(1840, 44), last: L(1880, 44), verdict: 'about', tone: 'same', line: ABOUT },
  { name: 'mirror: 2 % heavier (1,920 vs 1,880 kg)', today: W(1920, 44), last: L(1880, 44), verdict: 'up', tone: 'up', line: '+40 kg more than previous' },
  { name: '+1 kg (1,881 vs 1,880 kg)', today: W(1881, 44), last: L(1880, 44), verdict: 'up', tone: 'up', line: '+1 kg more than previous' },
  { name: '0.4 kg lighter (shown the same)', today: W(1879.6, 44), last: L(1880, 44), verdict: 'same', tone: 'same', line: 'Same as previous' },
  { name: '1 kg lighter (1,879 vs 1,880 kg, was "Lighter")', today: W(1879, 44), last: L(1880, 44), verdict: 'about', tone: 'same', line: ABOUT },
  { name: '4.9 % lighter (1,902 vs 2,000 kg)', today: W(1902, 40), last: L(2000, 40), verdict: 'about', tone: 'same', line: ABOUT },
  { name: 'exactly 5 % lighter (1,900 vs 2,000 kg)', today: W(1900, 40), last: L(2000, 40), verdict: 'down', tone: 'down', line: LIGHTER },
  { name: '30 % lighter (1,400 vs 2,000 kg)', today: W(1400, 40), last: L(2000, 40), verdict: 'down', tone: 'down', line: LIGHTER },
  { name: 'short: 2 sets, 10 reps, 400 kg vs 12 sets, 60 reps, 2,000 kg', today: W(400, 10, 2), last: L(2000, 60, 'Push 1 on 15 Oct', 12), verdict: 'short', tone: 'first', line: SHORT },
  { name: 'fewer reps but heavier kilos (2,100 kg, 20 reps vs 2,000 kg, 60 reps): not short', today: W(2100, 20), last: L(2000, 60), verdict: 'up', tone: 'up', line: '+100 kg more than previous' },
  { name: 'easy week, 2 % lighter', today: W(1960, 40), last: L(2000, 40), easyWeek: true, verdict: 'down', tone: 'down', line: EASY },
  { name: 'easy week, 50 % lighter (half the sets)', today: W(1000, 20, 8), last: L(2000, 40, 'Push 1 on 15 Oct', 16), easyWeek: true, verdict: 'down', tone: 'down', line: EASY },
  { name: 'first easy week of a new routine', today: W(1000, 20), last: null, easyWeek: true, verdict: 'first', tone: 'first', line: FIRST },
  { name: 'every target met, 2 % lighter', today: W(1960, 40), last: L(2000, 40), targetsMet: true, verdict: 'met', tone: 'met', line: 'Every target met.' },
  { name: 'every target met, 12 % lighter', today: W(1760, 40), last: L(2000, 40), targetsMet: true, verdict: 'met', tone: 'met', line: 'Every target met.' },
  { name: 'no-weight workout, 2 % fewer reps (98 vs 100)', today: W(0, 98), last: L(0, 100), verdict: 'about', tone: 'same', line: ABOUT },
  { name: 'no-weight workout, 10 % fewer reps (90 vs 100)', today: W(0, 90), last: L(0, 100), verdict: 'down', tone: 'down', line: FEWER },
  { name: 'no-weight workout, 2 more reps', today: W(0, 102), last: L(0, 100), verdict: 'up', tone: 'up', line: '+2 reps more than previous' },
  { name: 'lb member, 2 % lighter (4,057 vs 4,145 lb shown)', today: W(1840, 44), last: L(1880, 44), units: 'imperial', verdict: 'about', tone: 'same', line: ABOUT },
  { name: 'lb member, 2 % heavier (4,233 vs 4,145 lb shown)', today: W(1920, 44), last: L(1880, 44), units: 'imperial', verdict: 'up', tone: 'up', line: '+88 lb more than previous' },
  { name: 'lb member, 9 % lighter', today: W(1700, 40), last: L(1880, 40), units: 'imperial', verdict: 'down', tone: 'down', line: LIGHTER },
  { name: 'kilos against a no-weight workout (not comparable)', today: W(1200, 30), last: L(0, 40), verdict: 'first', tone: 'first', line: FIRST },
];

describe('R-792: one verdict for the big card (example table)', () => {
  for (const r of R792_EXAMPLES) {
    pending(r.name, () => {
      const h = kgHero(r.today, r.last, r.units ?? 'metric', !!r.easyWeek, 0, !!r.targetsMet)!;
      expect(verdictOf(h)).toBe(r.verdict);
      expect(h.tone).toBe(r.tone);
      expect(h.line).toBe(r.line);
    });
  }

  pending('Example A keeps its "Previous:" line, and no weak-day card can follow (tone same, no drop)', () => {
    const h = kgHero(W(1840, 44), L(1880, 44), 'metric')!;
    expect(verdictOf(h)).toBe('about');
    expect(h.lastLine).toBe('Previous: 1,880 kg in Push 1 on 15 Oct');
    expect(h.drop).toBeUndefined();
    expect(h.shareLine).toBeNull();
  });

  pending('six weeks, each 2 % lighter than the week before: "About the same" each week (the rows and the kg chart show the slide)', () => {
    let last = 2000;
    for (let week = 0; week < 6; week += 1) {
      const today = Math.round(last * 0.98);
      expect(verdictOf(kgHero(W(today, 40), L(last, 40), 'metric'))).toBe('about');
      last = today;
    }
  });

  pending('the verdict module holds the bands; the old names still import', async () => {
    const v = await loadVerdict();
    expect(v.SAME_SHARE).toBe(0.05);
    expect(v.SHORT_SHARE).toBe(0.6);
    expect(SAME_SHARE).toBe(v.SAME_SHARE);
    expect(SHORT_SHARE).toBe(v.SHORT_SHARE);
  });
});

describe('R-792: when the reason line ("Mostly ...") shows', () => {
  pending('up or down: always; same, about, first: never', async () => {
    const { reasonShows } = await loadVerdict();
    expect(reasonShows({ tone: 'up' })).toBe(true);
    expect(reasonShows({ tone: 'down' })).toBe(true);
    expect(reasonShows({ tone: 'about' })).toBe(false);
    expect(reasonShows({ tone: 'same' })).toBe(false);
    expect(reasonShows({ tone: 'first' })).toBe(false);
  });

  pending('slice 2: never under "Every target met." or after a short workout; a short workout compares nothing', async () => {
    const { reasonShows, comparesNothing } = await loadVerdict();
    expect(reasonShows({ tone: 'met' })).toBe(false);
    expect(reasonShows({ tone: 'short' })).toBe(false);
    expect(comparesNothing({ tone: 'short' })).toBe(true);
    for (const tone of ['first', 'up', 'same', 'about', 'met', 'down'] as const) expect(comparesNothing({ tone })).toBe(false);
  });

  const ex = (exerciseId: string, name: string, sets: [number, number][]): CompareExercise => ({
    exerciseId,
    name,
    volumeKg: sets.reduce((a, [w, r]) => a + w * r, 0),
    sets: sets.map(([weightKg, reps]) => ({ weightKg, reps })),
  });

  pending('2 % heavier with every row "same": the reason names the lift that moved most, and why', () => {
    const last = [ex('bench', 'Bench Press', [[60, 10], [60, 10], [60, 10]]), ex('inc', 'Incline Dumbbell Press', [[20, 10], [20, 10], [20, 10]])];
    const today = [ex('bench', 'Bench Press', [[60, 10], [60, 10], [60, 11]]), ex('inc', 'Incline Dumbbell Press', [[20, 10], [20, 10], [20, 11]])];
    const d = exerciseDeltas(today, last);
    expect(d.map((x) => x.kind)).toEqual(['same', 'same']);
    expect(mainCause(d, 1)).toBe('Mostly Bench Press: 1 more rep.');
  });

  pending('a custom exercise (made by the member) is named like any other', () => {
    const last = [ex('c-1', 'My Landmine Press', [[30, 10], [30, 10]])];
    const today = [ex('c-1', 'My Landmine Press', [[32.5, 10], [30, 10]])];
    const d = exerciseDeltas(today, last);
    expect(d[0].kind).toBe('same');
    expect(mainCause(d, 1)).toBe('Mostly My Landmine Press: 2.5 kg heavier.');
  });

  it('a row that moved 5 % or more keeps its own reason (unchanged)', () => {
    const last = [ex('bench', 'Bench Press', [[60, 10], [60, 10], [60, 10]])];
    const today = [ex('bench', 'Bench Press', [[60, 10], [60, 10]])];
    const d = exerciseDeltas(today, last);
    expect(d[0].kind).toBe('down');
    expect(mainCause(d, -1)).toBe('Mostly Bench Press: 1 set fewer.');
  });
});

/**
 * Slice 3 (6 Dec 2026, G5 feel review of phone run 47555731376): "Mostly Barbell Bench Press: 2.5 kg heavier." sat
 * over a Barbell Bench Press row that said "same". The row the reason line names now shows that move; every other
 * row keeps the 5 % rule. One pick (`explainTotal`) gives both the line and the rows.
 */
describe('R-792 slice 3: the row the reason line names shows its move, not "same"', () => {
  const ex = (exerciseId: string, name: string, sets: [number, number][], volumeKg?: number): CompareExercise => ({
    exerciseId,
    name,
    volumeKg: volumeKg ?? sets.reduce((a, [w, r]) => a + w * r, 0),
    sets: sets.map(([weightKg, reps]) => ({ weightKg, reps })),
  });
  const explain = (deltas: ReturnType<typeof exerciseDeltas>, dir: 1 | -1) =>
    (Compare as unknown as { explainTotal: (d: typeof deltas, dir: 1 | -1) => { cause: string | null; exercises: typeof deltas } }).explainTotal(deltas, dir);

  it('the phone case: 102.5 kg x 10 against 100 kg x 10 (2.5 %): the row says "2.5 kg heavier" and "+3%"', () => {
    const d = exerciseDeltas([ex('b', 'Barbell Bench Press', [[102.5, 10]])], [ex('b', 'Barbell Bench Press', [[100, 10]])]);
    const r = explain(d, 1);
    expect(r.cause).toBe('Mostly Barbell Bench Press: 2.5 kg heavier.');
    const row = r.exercises[0];
    expect(deltaTag(row)).not.toBe('same');
    expect(deltaTag(row)).toBe('+3%');
    expect(row.reason).toBe('2.5 kg heavier');
    expect(row.small).toBe(true);
    expect(spokenTag(row)).toBe('up 3 percent');
  });

  it('only the named row changes; the others keep "same" and no words', () => {
    const last = [ex('bench', 'Bench Press', [[60, 10], [60, 10], [60, 10]]), ex('inc', 'Incline Dumbbell Press', [[20, 10], [20, 10], [20, 10]])];
    const today = [ex('bench', 'Bench Press', [[60, 10], [60, 10], [60, 11]]), ex('inc', 'Incline Dumbbell Press', [[20, 10], [20, 10], [20, 11]])];
    const r = explain(exerciseDeltas(today, last), 1);
    expect(r.cause).toBe('Mostly Bench Press: 1 more rep.');
    expect(r.exercises.map(deltaTag)).toEqual(['+3%', 'same']);
    expect(r.exercises[0].reason).toBe('1 more rep');
    expect(r.exercises[1].reason).toBeNull();
  });

  it('the line is the same as mainCause gives (one pick, not two)', () => {
    const d = exerciseDeltas([ex('b', 'Barbell Bench Press', [[102.5, 10]])], [ex('b', 'Barbell Bench Press', [[100, 10]])]);
    expect(explain(d, 1).cause).toBe(mainCause(d, 1));
  });

  it('lb: the row and the line write the move the same way', () => {
    const fmt = (kg: number): string => `${Math.round((kg / 0.45359237) * 10) / 10} lb`;
    const d = exerciseDeltas([ex('b', 'Barbell Bench Press', [[102.5, 10]])], [ex('b', 'Barbell Bench Press', [[100, 10]])], fmt);
    const r = explain(d, 1);
    expect(r.cause).toBe('Mostly Barbell Bench Press: 5.5 lb heavier.');
    expect(r.exercises[0].reason).toBe('5.5 lb heavier');
  });

  it('a lighter day: the named small dip shows grey "−3%" with its move, never "same"', () => {
    const last = [ex('row', 'Barbell Row', [[60, 10], [60, 10], [60, 10]]), ex('curl', 'Curl', [[20, 10], [20, 10]])];
    const today = [ex('row', 'Barbell Row', [[60, 10], [60, 10], [60, 9]]), ex('curl', 'Curl', [[20, 10], [20, 10]])];
    const r = explain(exerciseDeltas(today, last), -1);
    expect(r.cause).toBe('Mostly Barbell Row: 1 fewer rep.');
    expect(r.exercises[0].kind).toBe('down');
    expect(deltaTag(r.exercises[0])).toBe('−3%');
    expect(r.exercises[1].kind).toBe('same');
  });

  it('a named small row never reads "+5%" (the band): 4.6 % shows "+4%"', () => {
    const d = exerciseDeltas([ex('b', 'Squat', [[104.6, 10]])], [ex('b', 'Squat', [[100, 10]])]);
    expect(deltaTag(explain(d, 1).exercises[0])).toBe('+4%');
  });

  it('a row that moved the other way by its own measure is never named, nor changed', () => {
    // Pull-up: kilos today only (5 kg added), reps fell 20 %: its row is measured in reps and says "−20%".
    const last = [ex('pu', 'Pull-up', [[0, 10], [0, 10]], 0), ex('bench', 'Bench Press', [[60, 10]])];
    const today = [ex('pu', 'Pull-up', [[5, 8], [5, 8]]), ex('bench', 'Bench Press', [[60, 10]])];
    const r = explain(exerciseDeltas(today, last), 1);
    expect(r.cause).toBeNull();
    expect(r.exercises[0].kind).toBe('down');
  });

  it('a "same" row with no move in words (kilos rose, sets, weight and reps did not) is never named, nor turned green', () => {
    const last = [ex('pu', 'Pull-up', [[0, 10]], 700)];
    const today = [ex('pu', 'Pull-up', [[0, 10]], 710)];
    const r = explain(exerciseDeltas(today, last), 1);
    expect(r.cause).toBeNull();
    expect(deltaTag(r.exercises[0])).toBe('same');
  });

  it('no reason shown (About the same, Every target met): rows are not touched', () => {
    const d = exerciseDeltas([ex('b', 'Barbell Bench Press', [[98, 10]])], [ex('b', 'Barbell Bench Press', [[100, 10]])]);
    expect(d.map(deltaTag)).toEqual(['same']);
  });
});
