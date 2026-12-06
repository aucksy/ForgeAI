/**
 * R-792 (release phone run 47600289002, part u344 flow b section C, 6 Dec 2026): a same-day repeat, bench 20 x 10
 * after 20 x 10 earlier that day, said a green "Every target met." with "Previous: 400 kg" (the day before) and hid
 * the sleep row. Main chat rule (6 Dec): a box counts toward the headline only when its target was a real step
 * (above Previous, or a planned-lower day) and it was reached; a plain "Previous total matched" never counts. The
 * box and the finish card compare with the SAME previous workout (coachNote: earlier the same day counts).
 *
 * The G3 examples table (docs/uat/r792-headline-examples.md) is printed by the last test from the real engine,
 * box rule and card words: "[R792-TABLE]" lines in the CI log.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { computeProgressionTarget, rowTargetFill, toEasyTarget, type ProgSession, type ProgressionTarget } from '@/tracker/engine/progression';
import { EASY_REASON, easySets } from '@/tracker/plans/easyWeek';
import type { KgPlan, KgProgress } from '@/tracker/lib/kgTarget';
import { kgHero } from '@/tracker/services/kgHero';
import { headlineMet, workoutTargetsMet } from '@/tracker/services/targetsMet';
import { fillForSet, type DraftExercise } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const plan = (total: number, last: number | null, lower?: 'up' | 'down'): KgPlan => ({ sets: [], total, last, pct: null, ...(lower ? { lower } : {}) });
const prog = (done: number, total: number, open = 0): KgProgress => ({ done, left: Math.max(0, total - done), next: [], short: false, open });

describe('headlineMet: only a real step, reached, counts', () => {
  it('a plain "Previous total matched" (target = Previous, done = Previous) never counts', () => {
    expect(headlineMet(plan(200, 200), prog(200, 200))).toBe(false);
  });
  it('a target above Previous, reached, counts', () => {
    expect(headlineMet(plan(220, 200), prog(220, 220))).toBe(true);
  });
  it('a target above Previous, not reached but matching Previous (the green line), does not count', () => {
    expect(headlineMet(plan(220, 200), prog(200, 220))).toBe(false);
  });
  it('a planned-lower day (heavier weight, fewer reps) reached counts', () => {
    expect(headlineMet(plan(1215, 1420, 'up'), prog(1215, 1215))).toBe(true);
  });
  it('a planned-lower day not reached does not count', () => {
    expect(headlineMet(plan(1215, 1420, 'up'), prog(1100, 1215))).toBe(false);
  });
  it('a first-ever exercise (no Previous) does not count either way', () => {
    expect(headlineMet(plan(200, null), prog(200, 200))).toBeNull();
  });
  it('an open set never counts', () => {
    expect(headlineMet(plan(220, 200), prog(220, 220, 1))).toBe(false);
  });
});

describe('the finish card compares with the same workout as the box', () => {
  const src = readFileSync(join(__dirname, '../../src/tracker/services/coachNote.ts'), 'utf8');
  it('the no-routine lookup orders by start time, so an earlier workout the same day is Previous', () => {
    expect(src).toMatch(/lastSameTypeBefore\(data, me\.started_at\)/);
    expect(src).toMatch(/started_at < \?\s*\n\s*ORDER BY started_at DESC LIMIT 1/);
  });
});

// ------------------------------------------------------------------ G3 examples table (real engine + rules)

const bench = { id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;

interface Example {
  name: string;
  setting: { targetSets: number; repRangeMin: number; repRangeMax: number };
  /** The box's Previous (the last workout with this exercise; for the card the same workout after the fix). */
  prev: { weightKg: number; reps: number }[] | null;
  /** Ticked as: share of the row's hinted kg and reps (1, 1 = as suggested). */
  kgShare: number;
  repShare: number;
  easy?: boolean;
  /** Logged exactly these sets (overrides the shares). */
  done?: { weightKg: number; reps: number }[];
}

const EXAMPLES: Example[] = [
  { name: 'same-day repeat at the same numbers (20 x 10 after 20 x 10)', setting: { targetSets: 1, repRangeMin: 8, repRangeMax: 12 }, prev: [{ weightKg: 20, reps: 10 }], kgShare: 1, repShare: 10 / 11 },
  { name: 'half last time\'s weight', setting: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, prev: [40, 40, 40].map((w) => ({ weightKg: w, reps: 10 })), kgShare: 0.5, repShare: 1 },
  { name: 'beat: every set as suggested (+1 rep)', setting: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, prev: [60, 60, 60].map((w) => ({ weightKg: w, reps: 9 })), kgShare: 1, repShare: 1 },
  { name: 'match: same numbers as last time', setting: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, prev: [60, 60, 60].map((w) => ({ weightKg: w, reps: 9 })), kgShare: 1, repShare: 1, done: [60, 60, 60].map((w) => ({ weightKg: w, reps: 9 })) },
  { name: 'first-ever workout of the exercise', setting: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, prev: null, kgShare: 1, repShare: 1 },
  { name: 'top of the range: heavier weight, fewer reps, as suggested', setting: { targetSets: 3, repRangeMin: 5, repRangeMax: 8 }, prev: [100, 100, 100].map((w) => ({ weightKg: w, reps: 8 })), kgShare: 1, repShare: 1 },
  { name: 'deload / easy week, sets as suggested', setting: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 }, prev: [60, 60, 60].map((w) => ({ weightKg: w, reps: 10 })), kgShare: 1, repShare: 1, easy: true },
  { name: 'strength setting 3-5 reps, +1 rep as suggested', setting: { targetSets: 5, repRangeMin: 3, repRangeMax: 5 }, prev: [120, 120, 120, 120, 120].map((w) => ({ weightKg: w, reps: 3 })), kgShare: 1, repShare: 1 },
  { name: 'endurance setting 12-15 reps, one set short', setting: { targetSets: 3, repRangeMin: 12, repRangeMax: 15 }, prev: [30, 30, 30].map((w) => ({ weightKg: w, reps: 12 })), kgShare: 1, repShare: 0.9 },
];

function run(e: Example): { target: ProgressionTarget; ex: DraftExercise } {
  const history: ProgSession[] = e.prev ? [{ dateISO: '2026-12-06', sets: e.prev.map((s) => ({ ...s, rpe: null, setType: 'normal' as const })) }] : [];
  const normal = computeProgressionTarget({ exercise: bench, target: e.setting, history, todayISO: '2026-12-07' });
  // The app's easy week goes through toEasyTarget (coachTargets), as on the phone (numbers-coach G3, 6 Dec 2026).
  const target = e.easy ? toEasyTarget(normal, EASY_REASON, easySets) : normal;
  const keys = Array.from({ length: e.done?.length ?? target.targetSets ?? e.setting.targetSets }, (_, i) => `r${i + 1}`);
  let ex = {
    key: 'c1', exerciseId: 'bench', name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell',
    previousSets: e.prev ?? [], prevTyped: true,
    sets: keys.map((k) => ({ key: k, weightKg: null, reps: null, isWarmup: false, done: false })),
  } as unknown as DraftExercise;
  const fill = rowTargetFill(target);
  for (const k of keys) {
    const f = fillForSet(ex, k, fill) ?? { weightKg: e.prev?.[0]?.weightKg ?? 20, reps: e.setting.repRangeMin };
    const i = keys.indexOf(k);
    const weightKg = e.done ? e.done[i].weightKg : Math.round(f.weightKg * e.kgShare * 2) / 2;
    const reps = e.done ? e.done[i].reps : Math.max(1, Math.round(f.reps * e.repShare));
    ex = { ...ex, sets: ex.sets.map((x) => (x.key === k ? { ...x, weightKg, reps, done: true } : x)) };
  }
  return { target, ex };
}

/** What the box shows: no target on a first time; the easy week's own hints. */
function boxWords(t: ProgressionTarget): string {
  if (t.action === 'start' || t.free) return 'first time: no target, pick a weight';
  const goals = t.easy ? (t.easyReps ?? []) : (t.setGoals ?? [t.repGoal]);
  return `${t.targetWeightKg} kg, ${t.easy ? `easy week, ${t.targetSets} sets, about` : 'goals'} ${goals.join('/')}`;
}

describe('G3 examples table', () => {
  it('prints input, setting, headline and "compared with" for every example', () => {
    const rows: string[] = ['| Example | Setting | Previous | Done | Box target | Headline | Compared with |', '|---|---|---|---|---|---|---|'];
    for (const e of EXAMPLES) {
      const { target, ex } = run(e);
      const met = workoutTargetsMet([ex], new Map([['c1', target]]), e.easy === true);
      const kg = ex.sets.reduce((a, s) => a + (s.weightKg ?? 0) * (s.reps ?? 0), 0);
      const reps = ex.sets.reduce((a, s) => a + (s.reps ?? 0), 0);
      const lastKg = e.prev ? e.prev.reduce((a, s) => a + s.weightKg * s.reps, 0) : 0;
      const last = e.prev ? { kg: lastKg, reps: e.prev.reduce((a, s) => a + s.reps, 0), sets: e.prev.length, against: 'the box\'s Previous' } : null;
      const h = kgHero({ kg, reps, sets: ex.sets.length }, last, 'metric', e.easy === true, 0, met);
      const fmt = (s: readonly { weightKg: number | null; reps: number | null }[]): string => s.map((x) => `${x.weightKg} x ${x.reps}`).join(', ');
      rows.push(
        `| ${e.name} | ${e.setting.targetSets} sets ${e.setting.repRangeMin}-${e.setting.repRangeMax}${e.easy ? ', easy week' : ''} | ${e.prev ? fmt(e.prev) : 'none'} | ${fmt(ex.sets)} | ${boxWords(target)} | ${h?.line ?? '(no card)'} | ${h?.lastLine ?? '(nothing)'} |`,
      );
      // The examples the rule decides by name.
      if (e.name.startsWith('same-day repeat') || e.name.startsWith('half') || e.name.startsWith('match')) expect(h?.line).not.toBe('Every target met.');
      // numbers-coach G3 (6 Dec 2026): each wrong answer is a test.
      if (e.name.startsWith('match')) expect(h?.line).toBe('Same as previous');
      if (e.name.startsWith('first-ever')) expect(boxWords(target)).not.toMatch(/0 kg/);
      if (e.easy) {
        expect(target.targetSets).toBeLessThan(e.setting.targetSets);
        expect(target.targetWeightKg).toBeLessThanOrEqual(e.prev![0].weightKg);
        expect((target.easyReps ?? []).every((r, j) => r < e.prev![j].reps)).toBe(true);
        expect(h?.line ?? '').not.toMatch(/more than previous/);
      }
    }
    for (const r of rows) console.log(`[R792-TABLE] ${r}`);
    expect(rows.length).toBe(EXAMPLES.length + 2);
  });
});
