import { describe, expect, it } from 'vitest';

import { kgLiveLine, kgPlan, kgProgress, kgSetLines, kgTickKey, kgToBeatLine, MAX_EXTRA_REPS, pctWords, type KgRow } from '@/tracker/lib/kgTarget';

const base = {
  action: 'increase' as const,
  targetWeightKg: 45,
  targetSets: 3,
  repGoal: 8,
  setGoals: [9, 8, 8],
  topSetOnly: false,
  logType: 'weight_reps' as const,
  bodyweightOnly: false,
};
const last3 = [
  { weightKg: 42.5, reps: 8 },
  { weightKg: 42.5, reps: 8 },
  { weightKg: 42.5, reps: 7 },
];
const total = (kg: number) => `${Math.round(kg).toLocaleString('en-US')} kg`;
const weight = (kg: number) => `${kg} kg`;
const row = (weightKg: number | null, reps: number | null, done: boolean, isWarmup = false): KgRow => ({ weightKg, reps, done, isWarmup });

describe('#9 kg to beat: the plan', () => {
  it('adds up each set at the Target weight and its own rep goal; % on previous', () => {
    const p = kgPlan(base, last3)!;
    expect(p.sets).toEqual([
      { weightKg: 45, reps: 9, asLast: false },
      { weightKg: 45, reps: 8, asLast: false },
      { weightKg: 45, reps: 8, asLast: false },
    ]);
    expect(p.total).toBe(45 * 25);
    expect(p.last).toBe(42.5 * 23);
    expect(p.pct).toBeCloseTo(1125 / 977.5 - 1, 6);
    expect(kgToBeatLine(p, total)).toBe('1,125 kg to beat · +15% on previous');
  });
  it('no per-set goals: every set at the rep goal', () => {
    expect(kgPlan({ ...base, setGoals: [] }, last3)!.sets.map((s) => s.reps)).toEqual([8, 8, 8]);
  });
  it('a lighter back-off last time is planned as it was', () => {
    const p = kgPlan(base, [{ weightKg: 42.5, reps: 8 }, { weightKg: 42.5, reps: 8 }, { weightKg: 30, reps: 12 }])!;
    expect(p.sets.at(-1)).toEqual({ weightKg: 30, reps: 12, asLast: true });
    expect(p.sets.slice(0, 2).every((s) => s.weightKg === 45)).toBe(true);
    expect(kgSetLines(p, weight)).toEqual(['Set 1 · 45 kg × 9', 'Set 2 · 45 kg × 8', 'Set 3 · 30 kg × 12 (as previous)']);
  });
  it('no kg to beat where the Target is something else', () => {
    expect(kgPlan({ ...base, action: 'start' }, [])).toBeNull();
    expect(kgPlan({ ...base, topSetOnly: true }, last3)).toBeNull();
    expect(kgPlan({ ...base, logType: 'time' }, last3)).toBeNull();
    expect(kgPlan({ ...base, logType: 'reps' }, last3)).toBeNull();
    expect(kgPlan({ ...base, bodyweightOnly: true }, last3)).toBeNull();
    expect(kgPlan({ ...base, easy: true }, last3)).toBeNull();
    expect(kgPlan({ ...base, free: true }, last3)).toBeNull();
    expect(kgPlan({ ...base, version: { kind: 'harder', id: null, name: 'X' } }, last3)).toBeNull();
    expect(kgPlan({ ...base, repGoal: null }, last3)).toBeNull();
    expect(kgPlan({ ...base, targetWeightKg: 0 }, last3)).toBeNull();
  });
  it('nothing usable last time: a total, no %', () => {
    const p = kgPlan(base, [{ weightKg: 0, reps: 10 }])!;
    expect(p.last).toBeNull();
    expect(p.pct).toBeNull();
    expect(kgToBeatLine(p, total)).toBe('1,125 kg to beat');
  });
  it('a heavy top set first last time stays first, where the rows hint it', () => {
    const p = kgPlan({ ...base, targetSets: 4, setGoals: [6, 5, 5] }, [{ weightKg: 60, reps: 3 }, { weightKg: 42.5, reps: 5 }, { weightKg: 42.5, reps: 5 }, { weightKg: 42.5, reps: 5 }])!;
    expect(p.sets).toEqual([
      { weightKg: 60, reps: 3, asLast: true },
      { weightKg: 45, reps: 6, asLast: false },
      { weightKg: 45, reps: 5, asLast: false },
      { weightKg: 45, reps: 5, asLast: false },
    ]);
  });
  it('R-576 (was R-138): another number of sets than last time is named; Previous is every set last time', () => {
    // 2 sets last time, 3 planned: all 3 (1,125) against last time's 2 (680). (R-138 compared set for set; the
    // owner's R-576 box compares every working set, the one number it shows as Previous.)
    const more = kgPlan(base, last3.slice(0, 2))!;
    expect([more.setDiff, more.total, more.last]).toEqual([1, 1125, 680]);
    expect(kgToBeatLine(more, total)).toBe('1,125 kg to beat · +1 set · +65% on previous');
    // 4 sets last time, 3 planned: 1,125 against all 4 (1,232.5): topped up, then said.
    const fewer = kgPlan(base, [...last3, { weightKg: 42.5, reps: 6 }])!;
    expect(fewer.setDiff).toBe(-1);
    expect(kgToBeatLine(fewer, total)).toMatch(/^[0-9,]+ kg to beat · 1 set fewer/);
    // The same number: as before.
    expect(kgPlan(base, last3)!.setDiff).toBeUndefined();
    expect(kgToBeatLine(kgPlan(base, last3)!, total)).toBe('1,125 kg to beat · +15% on previous');
  });
  it('R-576 (was R-138): his case - the target is the sets the rows show, all of them, against every set last time', () => {
    // 20 Oct: 40 x 12, 11, 9 (3 sets = 1,280); the plan 40 x 13, 10, 8, 8 (4 sets) = 1,560. The engine's Target
    // never aims a set under its own last reps (R-454, beatGoals); the box adds up exactly what the rows show.
    const t = { ...base, targetWeightKg: 40, targetSets: 4, setGoals: [13, 10, 8, 8], repGoal: 13 };
    const p = kgPlan(t, [{ weightKg: 40, reps: 12 }, { weightKg: 40, reps: 11 }, { weightKg: 40, reps: 9 }])!;
    expect(kgToBeatLine(p, total)).toBe('1,560 kg to beat · +1 set · +22% on previous');
  });
  it('the % words', () => {
    expect(pctWords(0.002)).toBe('same as previous');
    expect(pctWords(-0.05)).toBe('lighter than previous');
    expect(pctWords(0.004)).toBe('same as previous');
    expect(pctWords(0.006)).toBe('+1% on previous');
    expect(pctWords(null)).toBeNull();
  });
});

describe('#9 kg to beat: during the workout', () => {
  const p = kgPlan(base, last3)!; // 45 × 9, 8, 8 = 1,125
  it('ticked sets count, warm-ups never; open sets follow the plan', () => {
    const g = kgProgress(p, [row(20, 10, true, true), row(45, 9, true), row(null, null, false), row(null, null, false)]);
    expect(g.done).toBe(405);
    expect(g.left).toBe(720);
    expect(g.next).toEqual([{ weightKg: 45, reps: 8 }, { weightKg: 45, reps: 8 }]);
    expect(g.short).toBe(false);
    expect(kgLiveLine(p, g, total, weight)).toBe("Next set: 45 kg × 8 · Done: 405 of 1,125 kg"); // UAT A-10
  });
  it('release review: dumbbells ("each") keep the number before "of"', () => {
    const g = kgProgress(p, [row(45, 9, true), row(null, null, false), row(null, null, false)]);
    const each = (kg: number) => `${total(kg)} each`;
    expect(kgLiveLine(p, g, each, weight)).toBe("Next set: 45 kg × 8 · Done: 405 of 1,125 kg each");
  });
  // R-576 (owner, 15 Nov 2026): the catch-up reps after a short set (R-304) are in the ROW hints now
  // (activeWorkoutStore beatRows / fillForSet: r576TargetBox.test.ts), so the box counts the rows exactly as
  // they show and never plans reps a row does not show.
  it('a short set: the open rows count as they show; topped-up hints reach the target', () => {
    const plain = kgProgress(p, [row(45, 6, true), row(null, null, false), row(null, null, false)]);
    // 1,125 - 270 = 855 left; the plan's 45 x 8, 8 = 720 as shown: short.
    expect(plain.next).toEqual([{ weightKg: 45, reps: 8 }, { weightKg: 45, reps: 8 }]);
    expect(plain.short).toBe(true);
    // The rows topped up (+2 each, at most MAX_EXTRA_REPS): 45 x 10, 10 = 900 >= 855.
    const up = (reps: number): KgRow => ({ ...row(null, null, false), hintKg: 45, hintReps: reps });
    const g = kgProgress(p, [row(45, 6, true), up(8 + MAX_EXTRA_REPS), up(8 + MAX_EXTRA_REPS)]);
    expect(g.next.reduce((a, s) => a + s.weightKg * s.reps, 0)).toBeGreaterThanOrEqual(855);
    expect(g.short).toBe(false);
  });
  it('too far behind: says a little less is fine', () => {
    const g = kgProgress(p, [row(45, 2, true), row(45, 2, true), { ...row(null, null, false), hintKg: 45, hintReps: 8 + MAX_EXTRA_REPS }]);
    expect(g.next).toEqual([{ weightKg: 45, reps: 8 + MAX_EXTRA_REPS }]);
    expect(g.short).toBe(true);
    expect(kgLiveLine(p, g, total, weight)).toMatch(/\(a little less is fine\)$/);
  });
  it('beaten: says what was done next to the previous workout (owner, 12 Nov 2026)', () => {
    const g = kgProgress(p, [row(45, 10, true), row(45, 10, true), row(45, 9, true)]);
    expect(g.left).toBe(0);
    expect(kgLiveLine(p, g, total, weight)).toBe('Previous total beaten! +327\u00a0kg\nDone 1,305 kg · Previous 978 kg'); // last time 42.5 x 8, 8, 7 = 977.5; R-673 7b: 1,305 - 978 as shown
  });
  it('a weight typed on an open row is kept; drop sets done count too', () => {
    const g = kgProgress(p, [row(45, 9, true), row(47.5, null, false), row(null, null, false), row(30, 10, true)]);
    expect(g.next[0].weightKg).toBe(47.5);
    expect(g.done).toBe(405 + 300);
  });
  it('all ticked and still short: no plan, says how much', () => {
    const g = kgProgress(p, [row(45, 5, true), row(45, 5, true), row(45, 5, true)]);
    expect(g.next).toEqual([]);
    expect(kgLiveLine(p, g, total, weight)).toBe('Done: 675 of 1,125 kg · 450 kg less, fine for this workout');
  });
  it('starts from what each row hints, and stays within 2 reps of it', () => {
    // Set 1 done at 7: the rows hint 7, 7 (fillForSet caps at the row above) — never 8 + 2.
    const g = kgProgress(p, [
      { weightKg: 45, reps: 7, done: true, isWarmup: false },
      { weightKg: null, reps: null, done: false, isWarmup: false, hintKg: 45, hintReps: 7 },
      { weightKg: null, reps: null, done: false, isWarmup: false, hintKg: 45, hintReps: 7 },
    ]);
    expect(g.next.every((s) => s.reps <= 7 + MAX_EXTRA_REPS)).toBe(true);
    // A weight typed above carries down in the hint: the line says it too.
    const h = kgProgress(p, [
      { weightKg: 47.5, reps: 9, done: true, isWarmup: false },
      { weightKg: null, reps: null, done: false, isWarmup: false, hintKg: 47.5, hintReps: 8 },
    ]);
    expect(h.next[0].weightKg).toBe(47.5);
  });
  it('a drop row takes no plan place and is never planned', () => {
    const g = kgProgress(p, [
      { weightKg: 45, reps: 9, done: true, isWarmup: false },
      { weightKg: null, reps: null, done: false, isWarmup: false, setType: 'drop' },
      { weightKg: null, reps: null, done: false, isWarmup: false },
      { weightKg: null, reps: null, done: false, isWarmup: false },
    ]);
    expect(g.next).toEqual([{ weightKg: 45, reps: 8 }, { weightKg: 45, reps: 8 }]);
  });
  it('a row added mid-workout with a hint is planned from it', () => {
    const g = kgProgress(p, [row(45, 5, true), row(45, 5, true), row(45, 5, true), { weightKg: null, reps: null, done: false, isWarmup: false, hintKg: 45, hintReps: 5 }]);
    expect(g.next).toEqual([{ weightKg: 45, reps: 5 }]);
    expect(g.short).toBe(true);
  });
  it('typing into an open row never moves the line; a tick, an added or removed row does', () => {
    const base2 = [row(45, 9, true), row(null, null, false)];
    const k = kgTickKey(base2);
    expect(kgTickKey([row(45, 9, true), row(5, null, false)])).toBe(k);
    expect(kgTickKey([row(45, 9, true), row(52.5, 8, false)])).toBe(k);
    expect(kgTickKey([row(45, 9, true), row(45, 8, true)])).not.toBe(k);
    expect(kgTickKey([...base2, row(null, null, false)])).not.toBe(k);
    expect(kgTickKey([row(45, 9, true)])).not.toBe(k);
    expect(kgTickKey([row(45, 10, true), row(null, null, false)])).not.toBe(k);
  });
  it('member words never say volume, PR or session', () => {
    const words = [kgToBeatLine(p, total), ...kgSetLines(p, weight), kgLiveLine(p, kgProgress(p, []), total, weight)].join(' ');
    expect(words).not.toMatch(/\bvolume\b|\bPR\b|session/i);
  });
});
