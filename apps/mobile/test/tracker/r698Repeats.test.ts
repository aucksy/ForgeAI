/**
 * R-698 (F227, owner 18 Nov 2026 and 3 Dec 2026: "its crazy that have to keep fixing 698 so so many times"; his
 * answers 5 Dec 2026 ~23:15 IST: H1 = a, H2 = a, H3 = a). The next set's suggestion always beats last time, or says
 * why it holds. Each test is one REPEAT row of docs/designs/R-698-examples.md: the rows used to hint last time's
 * numbers again (a body-weight move at or past its top, a hold at its top, an easier-version or no-help tip, a
 * pyramid's top row). Every number checked here is the table's "After this card".
 *
 * Written first (G3) as expected-to-fail on main (it.fails, e1a087920); the build (G4) turned them into plain it.
 */

import { describe, expect, it, vi } from 'vitest';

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

import { parseWorkoutPlan } from '@/components/chat/payload';
import type { LogType } from '@/tracker/engine/logTypes';
import { computeProgressionTarget, targetFill, targetLine, toEasyTarget, type ProgSession, type VersionLink } from '@/tracker/engine/progression';
import { beatPlan } from '@/tracker/lib/kgTarget';
import { setInWords } from '@/tracker/lib/previousSource';
import { liveCardContent } from '@/tracker/services/liveCard';
import { plannedSets } from '@/tracker/lib/todayGoal';
import { fillForSet, toPrevSet, type DraftExercise, type DraftSet, type PrevSet } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const TODAY = '2026-10-06';
const LAST = '2026-10-03';

const move = (name: string, equipment: Exercise['equipment'] = 'bodyweight', muscleGroup: Exercise['muscleGroup'] = 'quads'): Exercise => ({
  id: 'e1',
  name,
  aliases: [],
  muscleGroup,
  secondaryMuscles: [],
  equipment,
  isCompound: true,
  incrementKg: 2.5,
});
const repsDay = (dateISO: string, reps: number[], kg = 0): ProgSession => ({
  dateISO,
  sets: reps.map((r) => ({ weightKg: kg, reps: r, rpe: null, setType: 'normal' as const })),
});
const wrDay = (dateISO: string, sets: [number, number][]): ProgSession => ({
  dateISO,
  sets: sets.map(([weightKg, reps]) => ({ weightKg, reps, rpe: null, setType: 'normal' as const })),
});
const holdDay = (dateISO: string, secs: number[]): ProgSession => ({
  dateISO,
  sets: secs.map((s) => ({ weightKg: 0, reps: 0, rpe: null, setType: 'normal' as const, durationSec: s })),
});

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (logType: LogType, equipment: Exercise['equipment'], sets: DraftSet[], previousSets: PrevSet[]): DraftExercise =>
  ({ key: 'c', exerciseId: 'e1', name: 'Move', muscleGroup: 'quads', equipment, logType, previousSets, prevTyped: true, sets }) as unknown as DraftExercise;
const prevReps = (reps: number, logType: LogType = 'reps', weightKg = 0): PrevSet =>
  toPrevSet({ weightKg, reps, durationSec: null, distanceM: null, loadMode: null }, logType);
const prevHold = (sec: number): PrevSet => toPrevSet({ weightKg: 0, reps: 0, durationSec: sec, distanceM: null, loadMode: null }, 'time');
const keys = (n: number) => Array.from({ length: n }, (_, i) => `s${i + 1}`);

/** The reps each row hints, through the store's real `fillForSet`. */
function rowReps(t: ReturnType<typeof computeProgressionTarget>, logType: LogType, equipment: Exercise['equipment'], last: number[], n = last.length): (number | null)[] {
  const ks = keys(n);
  const c = card(logType, equipment, ks.map((k) => row(k)), last.map((r) => prevReps(r, logType)));
  const fill = targetFill(t);
  return ks.map((k) => fillForSet(c, k, fill)?.reps ?? null);
}

const pistol: VersionLink = { id: 'p', name: 'Pistol Squat' };
const squat = (reps: number[], sets: number, harder: VersionLink | null = pistol, logType: LogType = 'reps') =>
  computeProgressionTarget({
    exercise: move('Air Squat'),
    target: { targetSets: sets, repRangeMin: 8, repRangeMax: 12 },
    history: [repsDay(LAST, reps)],
    todayISO: TODAY,
    logType,
    repCap: 20,
    harder,
  });

describe('R-698 S1: a body-weight move at or past its top still adds one rep a set (H1 = a)', () => {
  it('3a: Air Squat 60, 40 (top 20, Pistol Squat linked) -> rows 61, 41, the tip beside the numbers', () => {
    const t = squat([60, 40], 2);
    expect(t.rule).toBe('B2cap');
    expect(t.setGoals).toEqual([61, 41]);
    expect(rowReps(t, 'reps', 'bodyweight', [60, 40])).toEqual([61, 41]);
    expect(targetLine(t)).toBe('Bodyweight · 61, 41 · or try a harder version');
    expect(t.version?.name).toBe('Pistol Squat');
  });
  it('3b: the routine plans 3 sets -> 61, 41, 41 (a row past last time copies the goal above)', () => {
    const t = squat([60, 40], 3);
    expect(t.setGoals).toEqual([61, 41, 41]);
    expect(rowReps(t, 'reps', 'bodyweight', [60, 40], 3)).toEqual([61, 41, 41]);
  });
  it('3d: no harder move linked -> 61, 41 (the goal was last time itself)', () => {
    const t = squat([60, 40], 2, null);
    expect(t.setGoals).toEqual([61, 41]);
    expect(rowReps(t, 'reps', 'bodyweight', [60, 40])).toEqual([61, 41]);
    expect(targetLine(t)).toBe('Bodyweight · 61, 41');
  });
  it('3e: Push-ups 25, 25, 25 at the top 25, harder linked -> 26 each', () => {
    const t = computeProgressionTarget({
      exercise: move('Push-up', 'bodyweight', 'chest'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [25, 25, 25])],
      todayISO: TODAY,
      logType: 'reps',
      repCap: 25,
      harder: { id: 'd', name: 'Decline Push-up' },
    });
    expect(t.setGoals).toEqual([26, 26, 26]);
    expect(rowReps(t, 'reps', 'bodyweight', [25, 25, 25])).toEqual([26, 26, 26]);
    expect(targetLine(t)).toBe('Bodyweight · aim for 26 · or try a harder version');
  });
  it('3f: Push-ups 30, 28, 26 past the top 25 -> 31, 29, 27; never 26 on a set that did 30 (N2)', () => {
    const t = computeProgressionTarget({
      exercise: move('Push-up', 'bodyweight', 'chest'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [30, 28, 26])],
      todayISO: TODAY,
      logType: 'reps',
      repCap: 25,
      harder: { id: 'd', name: 'Decline Push-up' },
    });
    expect(t.setGoals).toEqual([31, 29, 27]);
    expect(rowReps(t, 'reps', 'bodyweight', [30, 28, 26])).toEqual([31, 29, 27]);
  });
  it('3h: Pull-ups 16, 15, 15 (top 15), Weighted Pull-up linked -> 17, 16, 16', () => {
    const t = computeProgressionTarget({
      exercise: move('Pull-up', 'bodyweight', 'back'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [16, 15, 15])],
      todayISO: TODAY,
      logType: 'reps',
      repCap: 15,
      harder: { id: 'w', name: 'Weighted Pull-up' },
    });
    expect(rowReps(t, 'reps', 'bodyweight', [16, 15, 15])).toEqual([17, 16, 16]);
  });
  it('2b: a custom body-weight move 25, 22, 20 past the guessed top 20 -> 26, 23, 21', () => {
    const t = computeProgressionTarget({
      exercise: move('Glute Bridge Hold Thing'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [25, 22, 20])],
      todayISO: TODAY,
      logType: 'reps',
    });
    expect(rowReps(t, 'reps', 'bodyweight', [25, 22, 20])).toEqual([26, 23, 21]);
  });
  it('3c: logged as weight x reps at 0 kg -> 0 kg x 61, 41', () => {
    const t = squat([60, 40], 2, pistol, 'weight_reps');
    const ks = keys(2);
    const c = card('weight_reps', 'bodyweight', ks.map((k) => row(k)), [prevReps(60, 'weight_reps'), prevReps(40, 'weight_reps')]);
    expect(ks.map((k) => fillForSet(c, k, targetFill(t))?.reps)).toEqual([61, 41]);
  });
  it('3i (guard): only some sets at the top keep today\'s rule -> 15, 14, 12', () => {
    const t = computeProgressionTarget({
      exercise: move('Pull-up', 'bodyweight', 'back'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [15, 13, 11])],
      todayISO: TODAY,
      logType: 'reps',
      repCap: 15,
      harder: { id: 'w', name: 'Weighted Pull-up' },
    });
    expect(t.rule).toBe('B1');
    expect(rowReps(t, 'reps', 'bodyweight', [15, 13, 11])).toEqual([15, 14, 12]);
  });
  it('the box counts the new goal (61 + 41 = 102 reps to beat) and its reason says one more rep (N10)', () => {
    const t = squat([60, 40], 2);
    const plan = beatPlan(t, [
      { weightKg: 0, reps: 60 },
      { weightKg: 0, reps: 40 },
    ]);
    expect(plan?.total).toBe(102);
    expect(t.reason).toBe('You did 60 and 40 reps, past the top for Air Squat. Aim for one more rep on each set, or try Pistol Squat.');
    expect(t.reason).not.toContain('plenty');
    expect(plan?.why).toContainEqual({ kind: 'said', text: t.reason });
  });
  it('the Profile "Next" counts a version tip with numbers (S8, N17)', () => {
    expect(plannedSets(squat([60, 40], 2)).kgKnown).toBe(true);
  });
  it('an easy week never aims above last time (N4, guard)', () => {
    const e = toEasyTarget(squat([60, 40], 2), 'Easy week.', (n) => n);
    expect(e.setGoals).toEqual([]);
    expect(Math.max(...(e.easyReps ?? [0]))).toBeLessThanOrEqual(60);
  });
});

describe('R-698 S2: a hold at its top gets 5 s more on each set, each from its own last hold (H1 = a)', () => {
  const plank = (secs: number[], harder: VersionLink | null = { id: 's', name: 'Side Plank' }) =>
    computeProgressionTarget({
      exercise: move('Plank', 'bodyweight', 'core'),
      target: { targetSets: secs.length, repRangeMin: 8, repRangeMax: 12 },
      history: [holdDay(LAST, secs)],
      todayISO: TODAY,
      logType: 'time',
      holdCapSec: 60,
      harder,
    });
  const holdRows = (t: ReturnType<typeof plank>, last: number[], sets: DraftSet[]) => {
    const c = card('time', 'bodyweight', sets, last.map(prevHold));
    return sets.map((s) => fillForSet(c, s.key, targetFill(t))?.durationSec ?? null);
  };
  it('3k: 60, 60, 60 s -> 65 s on each; line "Hold 1 min 5 s · or try a harder version"', () => {
    const t = plank([60, 60, 60]);
    expect(holdRows(t, [60, 60, 60], keys(3).map((k) => row(k)))).toEqual([65, 65, 65]);
    expect(targetLine(t)).toBe('Hold 1 min 5 s · or try a harder version');
  });
  it('3k-v: 60, 75, 70 s -> 65, 80, 75 s; never one 60 s under sets 2 and 3 (N2)', () => {
    const t = plank([60, 75, 70]);
    expect(holdRows(t, [60, 75, 70], keys(3).map((k) => row(k)))).toEqual([65, 80, 75]);
    expect(targetLine(t)).toBe('Hold 65, 80, 75 s · or try a harder version');
  });
  it('3k-nh: no harder move linked -> 65 s each; the reason no longer says "Hold it there" (N10)', () => {
    const t = plank([60, 60, 60], null);
    expect(holdRows(t, [60, 60, 60], keys(3).map((k) => row(k)))).toEqual([65, 65, 65]);
    expect(targetLine(t)).toBe('Hold 1 min 5 s');
    expect(t.reason).toBe('You held 60, 60 and 60 seconds, at the top for Plank. Aim for 5 seconds more on each set, or make it harder.');
  });
  it('3k-t: after a tick, capped by the hold above, never under its own last hold (65 -> 65; 60 -> 60; 45 -> 60)', () => {
    const t = plank([60, 60, 60]);
    const after = (sec: number) => holdRows(t, [60, 60, 60], [row('s1', { done: true, durationSec: sec }), row('s2'), row('s3')])[1];
    expect(after(65)).toBe(65);
    expect(after(60)).toBe(60);
    expect(after(45)).toBe(60);
  });
  it('an easy week keeps last time\'s hold, never the +5 s (N4, guard)', () => {
    expect(toEasyTarget(plank([60, 60, 60]), 'Easy week.', (n) => n).holdSec).toBe(60);
  });
});

describe('R-698 G5 fix: the coach note in the box never repeats a number the box and set row already show', () => {
  // Feel review (6 Dec 2026, runs 47575677566 / 47575692555): "25" and "26" were said three times each, and at the
  // largest text the four-line note pushed the set row under the bottom bar. The note now says only what the numbers
  // cannot: the top is reached, add a rep (or 5 seconds), or the harder move. Words through member-words + Gemini.
  const digits = /\d/;
  const pushUp = (harder: VersionLink | null) =>
    computeProgressionTarget({
      exercise: move('Push-up', 'bodyweight', 'chest'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [25, 25, 25])],
      todayISO: TODAY,
      logType: 'reps',
      repCap: 25,
      harder,
    });
  const plank = (secs: number[], harder: VersionLink | null) =>
    computeProgressionTarget({
      exercise: move('Plank', 'bodyweight', 'core'),
      target: { targetSets: secs.length, repRangeMin: 8, repRangeMax: 12 },
      history: [holdDay(LAST, secs)],
      todayISO: TODAY,
      logType: 'time',
      holdCapSec: 60,
      harder,
    });
  it.fails('reps at the top, harder move linked: "You hit the top. Add a rep, or try Decline Push-Up."', () => {
    const t = pushUp({ id: 'd', name: 'Decline Push-Up' });
    expect(t.setGoals).toEqual([26, 26, 26]);
    expect(t.reason).toBe('You hit the top. Add a rep, or try Decline Push-Up.');
    expect(t.reason).not.toMatch(digits);
  });
  it.fails('reps past the top: "You went past the top. Add a rep, or try Pistol Squat."', () => {
    expect(squat([60, 40], 2).reason).toBe('You went past the top. Add a rep, or try Pistol Squat.');
  });
  it.fails('reps at the top, nothing harder linked: "You hit the top. Add a rep, or make it harder."', () => {
    const t = pushUp(null);
    expect(t.reason).toBe('You hit the top. Add a rep, or make it harder.');
    expect(t.reason).not.toMatch(digits);
  });
  it.fails('hold at the top, harder move linked: "You hit the top. Add 5 seconds, or try Side Plank." (never the 60 or 65)', () => {
    const t = plank([60, 60, 60], { id: 's', name: 'Side Plank' });
    expect(t.reason).toBe('You hit the top. Add 5 seconds, or try Side Plank.');
    expect(t.reason).not.toMatch(/60|65|min/);
  });
  it.fails('hold past the top, nothing harder linked: "You went past the top. Add 5 seconds, or make it harder."', () => {
    expect(plank([60, 75, 70], null).reason).toBe('You went past the top. Add 5 seconds, or make it harder.');
  });
  it('the line the flows read is unchanged: "Bodyweight · aim for 26 · or try a harder version" (guard)', () => {
    expect(targetLine(pushUp({ id: 'd', name: 'Decline Push-Up' }))).toBe('Bodyweight · aim for 26 · or try a harder version');
  });
});

describe('R-698 G6 item kinds: the watch reads the new goal the phone hints, on body-weight and hold rows', () => {
  // The watch's "Complete set" goal comes from the phone's own row fill (liveCardContent -> fillForSet), so the new
  // +1 rep and +5 s goals reach it with no watch change. Each kind: the goal is the phone's hint, never last time.
  const live = (c: DraftExercise, fill: ReturnType<typeof targetFill>) =>
    liveCardContent({ startedAt: 1_760_000_000_000, exercises: [c] }, (e, key) => fillForSet(e, key, fill), 'metric').watch;
  it('body-weight reps: Push-ups 25, 25, 25 at the top -> the watch goal is 26 reps, as the phone row', () => {
    const t = computeProgressionTarget({
      exercise: move('Push-up', 'bodyweight', 'chest'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [repsDay(LAST, [25, 25, 25])],
      todayISO: TODAY,
      logType: 'reps',
      repCap: 25,
      harder: { id: 'd', name: 'Decline Push-up' },
    });
    const fill = targetFill(t);
    const prev = [25, 25, 25].map((r) => prevReps(r));
    const c = card('reps', 'bodyweight', keys(3).map((k) => row(k)), prev);
    expect(fillForSet(c, 's1', fill)?.reps).toBe(26);
    const watch = live(c, fill);
    expect(watch?.goal).toBe(setInWords({ ...prev[0], reps: 26 }, 'reps', 'metric'));
    expect(watch?.goal).not.toBe(watch?.last);
  });
  it('hold: Plank 60, 60, 60 s at the top -> the watch goal is 65 s, as the phone row', () => {
    const t = computeProgressionTarget({
      exercise: move('Plank', 'bodyweight', 'core'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [holdDay(LAST, [60, 60, 60])],
      todayISO: TODAY,
      logType: 'time',
      holdCapSec: 60,
      harder: { id: 's', name: 'Side Plank' },
    });
    const fill = targetFill(t);
    const prev = [60, 60, 60].map(prevHold);
    const c = card('time', 'bodyweight', keys(3).map((k) => row(k)), prev);
    expect(fillForSet(c, 's1', fill)?.durationSec).toBe(65);
    const watch = live(c, fill);
    expect(watch?.goal).toBe(setInWords({ ...prev[0], durationSec: 65 }, 'time', 'metric'));
    expect(watch?.goal).not.toBe(watch?.last);
  });
});

describe('R-698 S3, S4: the easier-version and no-help tips keep their numbers', () => {
  it('3l: Pull-ups 5, 4, 3 four workouts running, easier linked -> rows 6, 5, 4', () => {
    const low = (d: string) => repsDay(d, [5, 4, 3]);
    const t = computeProgressionTarget({
      exercise: move('Pull-up', 'bodyweight', 'back'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [low('2026-10-03'), low('2026-09-30'), low('2026-09-27'), low('2026-09-24')],
      todayISO: TODAY,
      logType: 'reps',
      easier: { id: 'a', name: 'Assisted Pull-up' },
    });
    expect(t.rule).toBe('B1easy');
    expect(rowReps(t, 'reps', 'bodyweight', [5, 4, 3])).toEqual([6, 5, 4]);
    expect(targetLine(t)).toBe('Bodyweight · 6, 5, 4 · or try an easier version');
  });
  const assisted = (sets: [number, number][], harder: VersionLink | null = { id: 'p', name: 'Pull-up' }) =>
    computeProgressionTarget({
      exercise: move('Assisted Pull-up', 'machine', 'back'),
      target: { targetSets: 3, repRangeMin: 8, repRangeMax: 12 },
      history: [wrDay(LAST, sets)],
      todayISO: TODAY,
      logType: 'assisted',
      harder,
    });
  it('3m: 2.5 kg of help x 12, 12, 12, Pull-up linked -> no help x 8: Target, line and rows agree', () => {
    const t = assisted([[-2.5, 12], [-2.5, 12], [-2.5, 12]]);
    expect(t.targetWeightKg).toBe(0);
    expect(targetLine(t)).toBe('No help · aim for 8');
    expect(targetFill(t)).toMatchObject({ weightKg: 0, reps: 8 });
  });
  it('A1: already at no help, 12, 12, 12 -> 13, 13, 13; never back to 8 (N2)', () => {
    const t = assisted([[0, 12], [0, 12], [0, 12]]);
    expect(t.targetWeightKg).toBe(0);
    expect(t.setGoals).toEqual([13, 13, 13]);
    expect(targetLine(t)).toBe('No help · aim for 13');
    expect(t.reason).toBe('You did 12, 12 and 12 reps with no help. Aim for one more rep on each set, or try Pull-up.');
  });
});

describe('R-698 S5: a pyramid\'s top row gets the goal the line names (H3 = a)', () => {
  const bench = move('Bench Press', 'barbell', 'chest');
  const pyramid = (sets: [number, number][]) =>
    computeProgressionTarget({ exercise: bench, target: { targetSets: sets.length, repRangeMin: 6, repRangeMax: 10 }, history: [wrDay(LAST, sets)], todayISO: TODAY });
  const rowsOf = (sets: [number, number][], rows: DraftSet[]) => {
    const t = pyramid(sets);
    const c = card('weight_reps', 'barbell', rows, sets.map(([w, r]) => prevReps(r, 'weight_reps', w)));
    return { t, hints: rows.map((r) => { const f = fillForSet(c, r.key, targetFill(t)); return f ? [f.weightKg, f.reps] : null; }) };
  };
  it('1c: 60 x 10, 70 x 8, 80 x 6 -> 60 x 10, 70 x 8, 80 x 7 (the line says "80 kg, aim for 7")', () => {
    const { t, hints } = rowsOf([[60, 10], [70, 8], [80, 6]], keys(3).map((k) => row(k)));
    expect(t.topSetOnly).toBe(true);
    expect(targetLine(t)).toBe('80 kg · aim for 7');
    expect(hints).toEqual([[60, 10], [70, 8], [80, 7]]);
  });
  it('1c after ticking the lighter rows as shown: the top row still hints 80 x 7', () => {
    const { hints } = rowsOf(
      [[60, 10], [70, 8], [80, 6]],
      [row('s1', { done: true, weightKg: 60, reps: 10 }), row('s2', { done: true, weightKg: 70, reps: 8 }), row('s3')],
    );
    expect(hints[2]).toEqual([80, 7]);
  });
  it('P2: a 5-step pyramid 60-65-70-75-80: 75 is a lighter row (never 80 x 7), the top row 80 x 7, also after ticks (N12)', () => {
    const last: [number, number][] = [[60, 10], [65, 9], [70, 8], [75, 7], [80, 6]];
    expect(rowsOf(last, keys(5).map((k) => row(k))).hints).toEqual([[60, 10], [65, 9], [70, 8], [75, 7], [80, 7]]);
    const ticked = last.slice(0, 4).map(([w, r], i) => row(`s${i + 1}`, { done: true, weightKg: w, reps: r }));
    expect(rowsOf(last, [...ticked, row('s5')]).hints[4]).toEqual([80, 7]);
  });
  it('P4: a reverse pyramid 80, 70, 60: the top row is the first -> 80 x 7, 70 x 8, 60 x 10', () => {
    expect(rowsOf([[80, 6], [70, 8], [60, 10]], keys(3).map((k) => row(k))).hints).toEqual([[80, 7], [70, 8], [60, 10]]);
  });
  it('P3: a weight TYPED in row 1 that differs from its plan carries down: rows 2 and 3 hint 80 x 7', () => {
    const { hints } = rowsOf([[60, 10], [70, 8], [80, 6]], [row('s1', { weightKg: 80 }), row('s2'), row('s3')]);
    expect(hints.slice(1)).toEqual([[80, 7], [80, 7]]);
  });
});

describe('R-698 N18: saved coach chat cards keep their words', () => {
  const base = { exerciseName: 'Air Squat', last: null, targetWeightKg: 0, targetRepsMin: 8, targetRepsMax: 12, targetSets: 2, reason: '', action: 'hold' as const };
  it('a card saved before this change (no tipNumbers) names no number beside the tip (guard)', () => {
    expect(targetLine({ ...base, repGoal: 40, bodyweightOnly: true, logType: 'reps', version: { kind: 'harder' } })).toBe('Bodyweight · try a harder version');
  });
  it('a new card keeps its numbers (tipNumbers survives the saved message)', () => {
    const plan = parseWorkoutPlan({
      targets: [{ ...base, repGoal: 61, setGoals: [61, 41], change: null, bodyweightOnly: true, logType: 'reps', version: { kind: 'harder' }, tipNumbers: true }],
    });
    expect(plan && targetLine(plan.targets[0])).toBe('Bodyweight · 61, 41 · or try a harder version');
  });
});
