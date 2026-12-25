/**
 * R-1154 (lab pictures only): the new words of the exercise card, on the numbers of openspec/changes/
 * simpler-exercise-card/examples.md (rows 16, 17, 19 to 22, 38, 39, 72, 73) and of the phone fixture qa-r1154.csv.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => 'normal', dismissRestOver: () => undefined, postDoneNote: () => undefined };
});
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: { OS: 'test' },
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import { computeProgressionTarget, offTarget, rowTargetFill, targetLine, type ProgressionTarget } from '@/tracker/engine/progression';
import { beatPlan, kgLiveLine, kgProgress, kgToBeatLine, liveBox, liveBoxLine, previousPlan, spokenBox, stayedPlan, weightDayLine, whyText } from '@/tracker/lib/kgTarget';
import { splitTips, tipKey } from '@/tracker/lib/tipClose';
import { fillForSet, type DraftExercise } from '@/tracker/store/activeWorkoutStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import type { Exercise } from '@/types/models';

type H = [kg: number, reps: number[]];
const total = (kg: number): string => `${Math.round(kg).toLocaleString('en-US')} kg`;
const plain = (s: string): string => s.replace(/\u00a0/g, ' ');

/** The Target, the plan and the live box; history newest first. */
function card(name: string, equipment: string, range: [number, number], history: H[], jump: 'small' | 'standard' = 'standard') {
  const t = computeProgressionTarget({
    exercise: { id: name, name, aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment, isCompound: true, incrementKg: 2.5 } as unknown as Exercise,
    target: { targetSets: 3, repRangeMin: range[0], repRangeMax: range[1] },
    history: history.map(([kg, reps], i) => ({
      dateISO: `2026-12-${20 - i * 3}`,
      sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
    })),
    todayISO: '2026-12-22',
    experience: 'intermediate',
    logType: 'weight_reps',
    jump,
  } as unknown as Parameters<typeof computeProgressionTarget>[0]) as ProgressionTarget;
  const p = beatPlan(t, history[0][1].map((reps) => ({ weightKg: history[0][0], reps })))!;
  const weight = (kg: number): string => `${kg} kg${equipment === 'dumbbell' ? ' each' : ''}`;
  const box = liveBox(p, kgProgress(p, p.sets.map(() => ({ weightKg: null, reps: null, done: false, isWarmup: false }))), total, weight);
  return { t, p, box, head: plain(box.head), done: plain(box.done), tips: (p.why ?? []).map((w) => whyText(w, weight)) };
}
const UP = (top: number): string => `You reached ${top} reps on every set, so the weight goes up. It is normal to do fewer reps at a heavier weight.`;

describe('R-1154 part 1: the head on a weight-change day', () => {
  it('P1: a normal day is as before', () => {
    const c = card('Lateral Raise', 'dumbbell', [12, 20], [[10, [15, 14, 14]], [10, [14, 13, 13]]]);
    expect([c.head, c.box.titleOn, c.tips]).toEqual(['Previous 430 kg · Target 460 kg', 'head', []]);
  });
  it('P2: bench 50 x 20, 20, 20', () => {
    const c = card('Barbell Bench Press', 'barbell', [12, 20], [[50, [20, 20, 20]], [50, [18, 18, 18]]]);
    expect([c.head, c.done, c.box.titleOn, c.tips]).toEqual(['New weight 52.5 kg · Target 2,835 kg', '0 kg done · 2,835 kg to go', 'done', [UP(20)]]);
    expect(plain(spokenBox(`${c.box.head}. ${c.box.done}`, true, 'done'))).toBe('New weight 52.5 kg · target 2,835 kg. Total of all sets: 0 kg done · 2,835 kg to go');
  });
  it('P3: curl 20 kg x 20, 20, 20; the head wraps only at the "·"', () => {
    const c = card('Dumbbell Curl', 'dumbbell', [12, 20], [[20, [20, 20, 20]], [20, [18, 18, 18]]]);
    expect([c.head, c.tips]).toEqual(['New weight 22.5 kg each · Target 1,080 kg', [UP(20)]]);
    expect(liveBoxLine(c.box.head).words.split(' ')).toHaveLength(2);
  });
  it('P4 and P7: squat 60 x 11, 11, 11 twice', () => {
    const c = card('Barbell Squat', 'barbell', [12, 20], [[60, [11, 11, 11]], [60, [11, 11, 11]]]);
    expect([c.head, c.tips]).toEqual([
      'Lighter weight 55 kg · Target 2,035 kg',
      ['You did under 12 reps in 2 workouts in a row, so the weight goes down.', 'Set 1 gets an extra rep so the total beats previous.'],
    ]);
    const shut = splitTips(c.p.why!, [tipKey(c.p.why![0], c.t)], c.t);
    expect([shut.closed.map((w) => w.kind), shut.open.map((w) => w.kind)]).toEqual([['stepBack'], ['extra']]);
  });
  it('P5 and P6: pull-ups 5, 4, 3 four times: one long tip with its own key', () => {
    const t = computeProgressionTarget({
      exercise: { id: 'pu', name: 'Pull Up', aliases: [], muscleGroup: 'back', secondaryMuscles: [], equipment: 'bodyweight', isCompound: true, incrementKg: 0 } as unknown as Exercise,
      target: { targetSets: 3, repRangeMin: 12, repRangeMax: 20 },
      history: [20, 17, 14, 11].map((d) => ({ dateISO: `2026-12-${d}`, sets: [5, 4, 3].map((r) => ({ weightKg: 0, reps: r, rpe: null, setType: 'normal' as const })) })),
      todayISO: '2026-12-22',
      experience: 'intermediate',
      logType: 'reps',
      easier: { id: 'apu', name: 'Assisted Pull-Up' },
    } as unknown as Parameters<typeof computeProgressionTarget>[0]) as ProgressionTarget;
    const p = beatPlan(t, [5, 4, 3].map((reps) => ({ weightKg: 0, reps })))!;
    expect(plain(liveBox(p, kgProgress(p, [{ weightKg: null, reps: null, done: false, isWarmup: false }]), total).head)).toBe('Previous 12 reps · Target 15 reps');
    expect(p.why!.map((w) => [tipKey(w, t), whyText(w, String)])).toEqual([
      ['said:B1easy:apu', 'Under 12 reps for 4 workouts. Assisted Pull-Up builds you up to it — then come back.'],
    ]);
  });
  it('rows 16, 17 and 19: up', () => {
    expect(card('Bench', 'barbell', [8, 12], [[100, [12, 12, 12]]]).head).toBe('New weight 105 kg · Target 3,150 kg');
    expect(card('Bench', 'barbell', [8, 12], [[100, [12, 12, 12]]], 'small').head).toBe('New weight 102.5 kg · Target 3,383 kg');
    expect(card('Curl', 'dumbbell', [8, 12], [[20, [12, 12, 12]]]).head).toBe('New weight 22.5 kg each · Target 608 kg');
  });
  it('rows 21 and 22: down', () => {
    const a = card('Row', 'barbell', [8, 12], [[40, [7, 6, 6]], [40, [7, 7, 6]]]);
    expect([a.head, a.tips[0]]).toEqual(['Lighter weight 35 kg · Target 840 kg', 'You did under 8 reps in 2 workouts in a row, so the weight goes down.']);
    const b = card('Row', 'barbell', [12, 20], [[50, [8, 8, 8]]]);
    expect([b.head, b.tips[0]]).toEqual(['Lighter weight 45 kg · Target 1,620 kg', 'Your range is 12-20 reps, so the weight goes down.']);
  });
  it('row 20 and P12: the old weight ticked gives the normal head; See exercises keeps the weight off the total line', () => {
    const { p } = card('Bench', 'barbell', [8, 12], [[100, [12, 12, 12]]]);
    expect(stayedPlan(p, true).weightDay).toBeUndefined();
    expect([weightDayLine(p, (kg) => `${kg} kg`), kgToBeatLine(p, total)]).toEqual(['New weight 105 kg', '3,150 kg target']);
  });
});

describe('R-1154 part 3: suggestions off', () => {
  afterEach(() => useTrackerPrefs.setState({ suggestNext: true }));
  const row = [13, 13, 12].map((reps) => ({ weightKg: 40, reps }));
  const at = (kg: number, done: (number | null)[]) => done.map((r) => ({ weightKg: r == null ? null : kg, reps: r, done: r != null, isWarmup: false }));
  const say = (prev: { weightKg: number; reps: number }[], kg: number, done: (number | null)[]): string[] => {
    const p = previousPlan(prev, done.length, 'weight_reps')!;
    const g = kgProgress(p, at(kg, done));
    const b = liveBox(p, g, total);
    return done.includes(null) ? [plain(b.head), plain(b.done)] : [plain(kgLiveLine(p, g, total, total))];
  };
  it('P10 and P11: row 40 x 13, 13, 12', () => {
    expect(say(row, 40, [null, null, null])).toEqual(['Previous 1,520 kg', '0 kg done · 1,520 kg to match']);
    expect(say(row, 40, [13, null, null])).toEqual(['Previous 1,520 kg', '520 kg done · 1,000 kg to match']);
    expect(say(row, 40, [13, 13, 12])).toEqual(['Previous total matched\nDone 1,520 kg · Previous 1,520 kg']);
  });
  it('rows 38, 39, 72 and 73', () => {
    const prev = [10, 9, 8].map((reps) => ({ weightKg: 60, reps }));
    expect(say(prev, 60, [11, null, null])[1]).toBe('660 kg done · 960 kg to match');
    expect(say(prev, 60, [8, null, null])[1]).toBe('480 kg done · 1,140 kg to match');
    expect(say(prev, 60, [11, 10, 9])).toEqual(['Previous total beaten! +180 kg\nDone 1,800 kg · Previous 1,620 kg']);
    expect(say(prev, 60, [10, 8, 7])).toEqual(['Done 1,500 kg · Previous 1,620 kg']);
  });
  it('P14: raise 10 x 15, 14, 14 with 2 sets', () => {
    expect(say([15, 14, 14].map((reps) => ({ weightKg: 10, reps })), 10, [null, null])).toEqual(['Previous 290 kg for 2 sets', '0 kg done · 290 kg to match']);
  });
  it('no box for a hold, help, added weight or a first time', () => {
    expect([previousPlan(row, 3, 'time'), previousPlan(row, 3, 'assisted'), previousPlan(row, 3, 'reps'), previousPlan([], 3, 'weight_reps')]).toEqual([null, null, null, null]);
  });
  it('P10: set 1 done with 11 or 8 leaves sets 2 and 3 at their own 9 and 8', () => {
    const ex = (first: number): DraftExercise =>
      ({
        key: 'c', exerciseId: 'bench', name: 'Bench', logType: 'weight_reps', loadMode: 'one',
        previousSets: [10, 9, 8].map((reps, i) => ({ setNumber: i + 1, weightKg: 60, reps, setType: 'normal' })),
        sets: [first, null, null].map((r, i) => ({ key: `s${i + 1}`, weightKg: r == null ? null : 60, reps: r, rpe: null, done: r != null, isWarmup: false, setType: 'normal' })),
      }) as unknown as DraftExercise;
    useTrackerPrefs.setState({ suggestNext: false });
    for (const first of [11, 8]) expect(['s2', 's3'].map((k) => fillForSet(ex(first), k, null)?.reps)).toEqual([9, 8]);
    useTrackerPrefs.setState({ suggestNext: true });
    expect(fillForSet(ex(11), 's2', null)?.reps).toBe(10);
  });
  it('P13: the line before a workout', () => {
    const { t } = card('Bench', 'barbell', [8, 12], [[100, [12, 12, 12]]]);
    expect([targetLine(offTarget(t)), offTarget(t).action, rowTargetFill(offTarget(t))]).toEqual(['3 sets · 8–12 reps', 'hold', null]);
  });
});
