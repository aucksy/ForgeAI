/**
 * R-1154 part 1 (F376, owner D3): on a day the weight changes, the box names the new weight ("New weight 105 kg · Target
 * 3,150 kg"), never "Previous 3,600 kg · Target 3,150 kg", which read as going backwards. Words only: the numbers of the
 * whole R-660 example pack are the ones recorded before this part (fixtures/r1154PackAnswers.json). The row numbers are
 * the rows of openspec/changes/simpler-exercise-card/examples.md.
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import { computeProgressionTarget, type ProgressionInput, type ProgressionTarget } from '@/tracker/engine/progression';
import {
  beatPlan, glueParts, kgLiveLine, kgProgress, kgToBeatLine, liveBox, liveBoxLine, repsToBeatLine, spokenBox, stayedPlan, weightDayLine, whyText,
  type KgPlan, type KgRow,
} from '@/tracker/lib/kgTarget';
import { goalParts, goalText, todayGoalFrom, type GoalTarget, type TodayGoal } from '@/tracker/lib/todayGoal';
import type { Exercise } from '@/types/models';

import { packAnswers } from './r660PackRows';

type H = [kg: number, reps: number[]];
const LB = 0.45359237;
const plain = (s: string): string => s.split(String.fromCharCode(160)).join(' ');
const src = (p: string): string => fs.readFileSync(path.join(__dirname, '../../src', p), 'utf8');

interface Opt {
  jump?: 'small' | 'standard';
  lb?: boolean;
}
/** The Target, the plan and the live box of one exercise with 3 sets planned; the newest workout comes first. */
function card(equipment: string, range: [number, number], history: H[], o: Opt = {}) {
  setDisplayUnits(o.lb ? 'imperial' : 'metric');
  const input: ProgressionInput = {
    exercise: { id: 'x', name: 'Bench', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment, isCompound: true, incrementKg: 2.5 } as unknown as Exercise,
    target: { targetSets: 3, repRangeMin: range[0], repRangeMax: range[1] },
    history: history.map(([kg, reps], i) => ({
      dateISO: `2026-12-${20 - i * 3}`,
      sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
    })),
    todayISO: '2026-12-22',
    logType: 'weight_reps',
    jump: o.jump ?? 'standard',
  };
  const t: ProgressionTarget = computeProgressionTarget(input);
  const p = beatPlan(t, history[0][1].map((reps) => ({ weightKg: history[0][0], reps })));
  if (!p) throw new Error('no box');
  const shown = (kg: number): number => (o.lb ? kg / LB : kg);
  const total = (kg: number): string => `${Math.round(shown(kg)).toLocaleString('en-US')} ${o.lb ? 'lb' : 'kg'}`;
  const weight = (kg: number): string => `${Math.round(shown(kg) * 10) / 10} ${o.lb ? 'lb' : 'kg'}${equipment === 'dumbbell' ? ' each' : ''}`;
  const rows: KgRow[] = p.sets.map(() => ({ weightKg: null, reps: null, done: false, isWarmup: false }));
  const box = liveBox(p, kgProgress(p, rows), total, weight);
  return { t, p, box, total, weight, head: plain(box.head), done: plain(box.done), tips: (p.why ?? []).map((w) => plain(whyText(w, weight))) };
}

const NORMAL = 'It is normal to do fewer reps at a heavier weight.';
const UP = `You reached 12 reps on every set, so the weight goes up. ${NORMAL}`;

afterEach(() => setDisplayUnits('metric'));

describe('R-1154 part 1: the head names the new weight', () => {
  it('row 1: a normal day is unchanged word for word', () => {
    const c = card('barbell', [8, 12], [[60, [10, 9, 8]]]);
    expect([c.head, c.done, c.box.titleOn, c.tips]).toEqual(['Previous 1,620 kg · Target 1,800 kg', '0 kg done · 1,800 kg to go', 'head', []]);
    expect(plain(spokenBox(`${c.box.head}. ${c.box.done}`, true, c.box.titleOn))).toBe('Total of all sets: Previous 1,620 kg · target 1,800 kg. 0 kg done · 1,800 kg to go');
  });
  it('row 16 (the owner\'s report): 100 kg x 12, 12, 12', () => {
    const c = card('barbell', [8, 12], [[100, [12, 12, 12]]]);
    expect([c.head, c.done, c.box.titleOn, c.tips]).toEqual(['New weight 105 kg · Target 3,150 kg', '0 kg done · 3,150 kg to go', 'done', [UP]]);
    expect(plain(spokenBox(`${c.box.head}. ${c.box.done}`, true, c.box.titleOn))).toBe('New weight 105 kg · target 3,150 kg. Total of all sets: 0 kg done · 3,150 kg to go');
  });
  it('row 17: the same with Weight step Small', () => {
    const c = card('barbell', [8, 12], [[100, [12, 12, 12]]], { jump: 'small' });
    expect([c.head, c.tips]).toEqual(['New weight 102.5 kg · Target 3,383 kg', [UP]]);
  });
  it('row 19: dumbbells say "each", and the head breaks only at the "·"', () => {
    const c = card('dumbbell', [8, 12], [[20, [12, 12, 12]]]);
    expect([c.head, c.tips]).toEqual(['New weight 22.5 kg each · Target 608 kg', [UP]]);
    expect(liveBoxLine(c.box.head).words.split(' ')).toHaveLength(2);
  });
  it('row 20: set 1 ticked at the old weight gives the normal head and no weight tip', () => {
    const c = card('dumbbell', [8, 12], [[20, [12, 12, 12]]]);
    const p: KgPlan = stayedPlan({ ...c.p, total: 720 }, true);
    expect([p.weightDay, p.lower, p.why]).toEqual([undefined, undefined, undefined]);
    const g = kgProgress(p, [{ weightKg: 20, reps: 12, done: true, isWarmup: false }, ...[1, 2].map(() => ({ weightKg: 20, reps: 12, done: false, isWarmup: false }))]);
    const box = liveBox(p, g, c.total, c.weight);
    expect([plain(box.head), box.titleOn]).toEqual(['Previous 720 kg · Target 720 kg', 'head']);
  });
  it('row 21: two workouts under the range; the head is the same when the Target still beats Previous', () => {
    const c = card('barbell', [8, 12], [[40, [7, 6, 6]], [40, [7, 7, 6]]]);
    expect([c.head, c.box.titleOn, c.tips[0]]).toEqual(['Lighter weight 35 kg · Target 840 kg', 'done', 'You did under 8 reps in 2 workouts in a row, so the weight goes down.']);
    expect(c.p.lower).toBeUndefined();
  });
  it('row 22: one workout far under the range', () => {
    const c = card('barbell', [12, 20], [[50, [8, 8, 8]]]);
    expect([c.head, c.tips[0]]).toEqual(['Lighter weight 45 kg · Target 1,620 kg', 'Your range is 12-20 reps, so the weight goes down.']);
  });
  it('rows 58 and 60: in pounds', () => {
    const a = card('barbell', [8, 12], [[100 * LB, [12, 12, 12]]], { lb: true });
    expect([a.head, a.tips]).toEqual(['New weight 105 lb · Target 3,150 lb', [UP]]);
    const b = card('dumbbell', [8, 12], [[8, [10, 10, 10]]], { lb: true });
    expect([b.head, b.tips[0]]).toEqual(['New weight 20 lb each · Target 480 lb', `The weight is heavier. ${NORMAL}`]);
  });
  it('some sets reached the top: the tip names them', () => {
    expect(whyText({ kind: 'heavier', lower: true, earned: { top: 12, past: [], reached: [1, 2, 3], weightKg: 105 } }, String)).toBe(
      `You reached 12 reps on sets 1, 2 and 3, so the weight goes up. ${NORMAL}`,
    );
  });
  it('no head has "Previous" on a weight-change day, whatever was ticked', () => {
    for (const c of [card('barbell', [8, 12], [[100, [12, 12, 12]]]), card('barbell', [8, 12], [[40, [7, 6, 6]], [40, [7, 7, 6]]])]) {
      for (const n of [0, 1, 2]) {
        const rows = c.p.sets.map((s, i) => ({ weightKg: s.weightKg, reps: s.reps, done: i < n, isWarmup: false }));
        expect(liveBox(c.p, kgProgress(c.p, rows), c.total, c.weight).head).not.toContain('Previous');
      }
    }
  });
  it('every set done on a weight-up day still says "Target reached!"', () => {
    const c = card('barbell', [8, 12], [[100, [12, 12, 12]]]);
    const g = kgProgress(c.p, c.p.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps, done: true, isWarmup: false })));
    expect(kgLiveLine(c.p, g, c.total, c.weight)).toMatch(/^Target reached!/);
  });
  it('no number moved: the whole R-660 pack gives the answers recorded before this part', () => {
    const before = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/r1154PackAnswers.json'), 'utf8')) as Record<string, string>;
    expect(Object.keys(before).length).toBeGreaterThan(100);
    expect(packAnswers()).toEqual(before);
  });
});

describe('R-1154 part 1: See exercises (W6, W9)', () => {
  it('the weight has its own line; the line under the heading is only a total', () => {
    const c = card('barbell', [8, 12], [[100, [12, 12, 12]]]);
    expect([weightDayLine(c.p, c.weight), kgToBeatLine(c.p, c.total)]).toEqual(['New weight 105 kg', '3,150 kg target']);
    const down = card('barbell', [8, 12], [[40, [7, 6, 6]], [40, [7, 7, 6]]]);
    expect([weightDayLine(down.p, down.weight), kgToBeatLine(down.p, down.total)]).toEqual(['Lighter weight 35 kg', '840 kg target']);
  });
  it('one word, "target", on every day', () => {
    const c = card('barbell', [8, 12], [[60, [10, 9, 8]]]);
    expect([weightDayLine(c.p, c.weight), kgToBeatLine(c.p, c.total)]).toEqual([null, '1,800 kg target · +11% on previous']);
    const reps: KgPlan = { reps: true, sets: [16, 15, 14].map((r) => ({ weightKg: 1, reps: r, asLast: false })), total: 45, last: 42, pct: 3 / 42 };
    expect(repsToBeatLine(reps)).toBe('45 reps target · +3 on previous');
    expect(repsToBeatLine(reps, true)).toBe('45 reps target per side · +3 on previous');
  });
  it('the row draws the weight above the heading, and says it before "Total of all sets"', () => {
    const row = src('tracker/components/ExerciseKgRow.tsx');
    const at = row.indexOf('{newWeight}</Text>');
    expect(at).toBeGreaterThan(0);
    expect(row.indexOf('<TotalHead', at)).toBeGreaterThan(at);
    expect(row).toContain("${newWeight ? `${newWeight}. ` : ''}${BOX_TITLE}: ${toBeat}");
  });
});

describe('R-1154 part 1: words that belong together (W8)', () => {
  it('glueParts breaks a line only at the "·"', () => {
    const glued = glueParts('0 kg done · 2,835 kg to go');
    expect(plain(glued)).toBe('0 kg done · 2,835 kg to go');
    expect(glued.split(' ')).toEqual([['0', 'kg', 'done', '·'].join(String.fromCharCode(160)), ['2,835', 'kg', 'to', 'go'].join(String.fromCharCode(160))]);
  });
  it('the card draws the done line with it, and speaks it without', () => {
    const c = src('tracker/components/ExerciseLogCard.tsx');
    expect(c).toContain('{glueParts(kgLine.box.done)}');
    expect(c).toContain('`${box.head}${GREEN_LINE_BREAK}${box.done}`');
  });
});

describe('R-1154 part 1: Profile "Next" (W7)', () => {
  const up = (id: string): GoalTarget => {
    const c = card('barbell', [8, 12], [[100, [12, 12, 12]]]);
    return { ...c.t, exerciseId: id, lastSets: [12, 12, 12].map((reps) => ({ weightKg: 100, reps })) };
  };
  const kgOf = (_id: string, sets: readonly { weightKg: number; reps: number }[]): number => sets.reduce((a, s) => a + s.weightKg * s.reps, 0);
  const goal = (list: GoalTarget[]): TodayGoal => todayGoalFrom('Push A', list, kgOf, null, '2026-12-22');
  const say = (g: TodayGoal): [string, string | null] => {
    const x = goalText(g, 'volume', 'metric');
    return [x.line, x.trend];
  };
  it('a goal under the previous total because a weight goes up says so, with no arrow down', () => {
    expect(goalParts([up('a')])[0].weightDay).toBe('up');
    expect(goal([up('a')]).volumeKg).toBe(3150);
    expect(say(goal([up('a')]))).toEqual(['The weight goes up on 1 exercise, so you do fewer reps.', null]);
    expect(say(goal([up('a'), up('b')]))).toEqual(['The weight goes up on 2 exercises, so you do fewer reps.', null]);
  });
  const g: TodayGoal = { routineName: 'Push A', volumeKg: 900, sets: 3, uncounted: 0, easy: false, last: { volumeKg: 1000, sets: 3, durationSec: 0, dateISO: '2026-12-20' } };
  it('a weight that goes down says so; an up comes first', () => {
    expect(say({ ...g, downs: 1 })).toEqual(['The weight goes down on 1 exercise.', null]);
    expect(say({ ...g, ups: 1, downs: 2 })[0]).toBe('The weight goes up on 1 exercise, so you do fewer reps.');
  });
  it('every other case is as before', () => {
    expect(say(g)).toEqual(['100 kg less than previous (1,000 kg).', 'down']);
    expect(say({ ...g, ups: 1, easy: true })).toEqual(['100 kg less than previous (1,000 kg).', 'down']);
    expect(say({ ...g, ups: 1, volumeKg: 1100 })).toEqual(['100 kg more than previous (1,000 kg).', 'up']);
    expect(say({ ...g, ups: 1, volumeKg: 1000 })).toEqual(['Same as previous (1,000 kg).', 'same']);
  });
});
