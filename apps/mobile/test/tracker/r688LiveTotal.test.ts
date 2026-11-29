/**
 * R-688 (F225): the workout screen's running total — "1,470 kg lifted · 3 sets" under the clock,
 * the way Hevy shows volume and sets while you train. The line is hidden until the first working set
 * is ticked (G5 feel review, 29 Nov 2026): "0 kg lifted · 0 sets" is never on screen.
 *
 * Owner's find (18 Nov 2026): exercises added to an empty workout showed no total. The saved totals
 * already counted them; the live screen had no workout total at all, and the kg line beside a lift
 * appeared only when that lift had a previous workout (never for a new custom exercise).
 *
 * The numbers here are worked by hand. The rule is the finish screen's own: ticked working sets only,
 * warm-ups never count, drop and failure sets count, pull-ups and dips add body weight, "each"
 * dumbbells count both, time and distance sets count 0 kg (they still count as sets).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';
import { liveTotal, liveTotalA11y, liveTotalDateISO, liveTotalShown, liveTotalText, type LiveRule } from '@/tracker/services/liveTotal';

type S = { w?: number | null; r?: number | null; t?: number; d?: number; warm?: boolean; done?: boolean; saved?: boolean; type?: 'normal' | 'drop' | 'failure' };

function card(exerciseId: string, sets: S[], extra: Partial<DraftExercise> = {}): DraftExercise {
  return {
    key: `${exerciseId}-card`,
    exerciseId,
    name: exerciseId,
    muscleGroup: 'chest',
    equipment: 'barbell',
    previousSets: [],
    sets: sets.map((s, i) => ({
      key: `${exerciseId}-${i}`,
      weightKg: s.w === undefined ? null : s.w,
      reps: s.r === undefined ? null : s.r,
      ...(s.t != null ? { durationSec: s.t } : {}),
      ...(s.d != null ? { distanceM: s.d } : {}),
      isWarmup: s.warm === true,
      done: s.done ?? true,
      ...(s.saved ? { saved: true } : {}),
      ...(s.type ? { setType: s.type } : {}),
    })),
    // A real card carries its exercise's type (the store copies it when the card is added).
    ...(RULES.has(exerciseId) ? { logType: RULES.get(exerciseId)!.logType } : {}),
    ...extra,
  } as unknown as DraftExercise;
}

const RULES = new Map<string, LiveRule>([
  ['bench', { logType: 'weight_reps', loadMode: 'one', bwShare: 0 }],
  ['curl', { logType: 'weight_reps', loadMode: 'both', bwShare: 0 }],
  ['pullup', { logType: 'weighted', loadMode: 'one', bwShare: 1 }],
  ['dip-assist', { logType: 'assisted', loadMode: 'one', bwShare: 1 }],
  ['pushup', { logType: 'reps', loadMode: 'one', bwShare: 0 }],
  ['plank', { logType: 'time', loadMode: 'one', bwShare: 0 }],
  ['run', { logType: 'distance', loadMode: 'one', bwShare: 0 }],
  // A custom exercise is an ordinary row in the exercises table (createCustomExercise).
  ['custom-landmine', { logType: 'weight_reps', loadMode: 'one', bwShare: 0 }],
]);

const BW = 80;

beforeAll(() => setDisplayUnits('metric'));
afterAll(() => setDisplayUnits('metric'));

describe('R-688: the running total, worked by hand', () => {
  it('an empty workout totals 0, and the line is hidden until the first working set is ticked', () => {
    const t = liveTotal([], RULES, BW);
    expect(t).toEqual({ kg: 0, sets: 0, distanceM: 0 });
    expect(liveTotalShown(t)).toBe(false);
  });

  it('typed but not ticked counts nothing in a live workout (Finish leaves unticked rows out too); the line stays hidden', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10, done: false }])], RULES, BW);
    expect(t).toEqual({ kg: 0, sets: 0, distanceM: 0 });
    expect(liveTotalShown(t)).toBe(false);
  });

  it('one set: 60 kg x 10 = 600 kg', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10 }])], RULES, BW);
    expect(t.kg).toBe(600);
    expect(liveTotalText(t, 'metric')).toBe('600 kg lifted · 1 set');
  });

  it('many sets: 60x10 + 60x8 + 65x6 = 600 + 480 + 390 = 1,470 kg', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10 }, { w: 60, r: 8 }, { w: 65, r: 6 }])], RULES, BW);
    expect(t).toEqual({ kg: 1470, sets: 3, distanceM: 0 });
    expect(liveTotalText(t, 'metric')).toBe('1,470 kg lifted · 3 sets');
  });

  it('warm-ups never count (kg or sets): 40x10 warm-up + 60x10 = 600 kg, 1 set', () => {
    const t = liveTotal([card('bench', [{ w: 40, r: 10, warm: true }, { w: 60, r: 10 }])], RULES, BW);
    expect(t).toEqual({ kg: 600, sets: 1, distanceM: 0 });
  });

  it('drop and failure sets count as working sets: 60x10 + drop 40x8 + failure 30x12 = 600 + 320 + 360', () => {
    const t = liveTotal(
      [card('bench', [{ w: 60, r: 10 }, { w: 40, r: 8, type: 'drop' }, { w: 30, r: 12, type: 'failure' }])],
      RULES,
      BW,
    );
    expect(t).toEqual({ kg: 1280, sets: 3, distanceM: 0 });
  });

  it('a custom exercise counts like any other: 3 x (20 kg x 12) = 720 kg', () => {
    const t = liveTotal([card('custom-landmine', [{ w: 20, r: 12 }, { w: 20, r: 12 }, { w: 20, r: 12 }])], RULES, BW);
    expect(t).toEqual({ kg: 720, sets: 3, distanceM: 0 });
  });

  it('a custom exercise whose settings are not read yet still counts from its card (weight x reps)', () => {
    const t = liveTotal(
      [card('custom-new', [{ w: 20, r: 12 }], { logType: 'weight_reps', loadMode: 'one' })],
      RULES,
      BW,
    );
    expect(t).toEqual({ kg: 240, sets: 1, distanceM: 0 });
  });

  it('library and custom lifts together in one empty workout add up', () => {
    const t = liveTotal(
      [card('bench', [{ w: 60, r: 10 }]), card('custom-landmine', [{ w: 20, r: 12 }])],
      RULES,
      BW,
    );
    expect(t).toEqual({ kg: 840, sets: 2, distanceM: 0 });
    expect(liveTotalText(t, 'metric')).toBe('840 kg lifted · 2 sets');
  });

  it('pull-ups add body weight: 80 kg x 8 = 640; with +10 kg added, 90 x 8 = 720', () => {
    expect(liveTotal([card('pullup', [{ w: null, r: 8 }])], RULES, BW).kg).toBe(640);
    expect(liveTotal([card('pullup', [{ w: 10, r: 8 }])], RULES, BW).kg).toBe(720);
  });

  it('pull-ups with no body weight saved: 0 kg, the set still counts (as the finish screen)', () => {
    const t = liveTotal([card('pullup', [{ w: null, r: 8 }])], RULES, null);
    expect(t).toEqual({ kg: 0, sets: 1, distanceM: 0 });
    expect(liveTotalText(t, 'metric')).toBe('1 set');
  });

  it('assisted dips take the help off: (80 - 20) x 10 = 600 kg', () => {
    expect(liveTotal([card('dip-assist', [{ w: 20, r: 10 }])], RULES, BW).kg).toBe(600);
  });

  it('push-ups lift no counted weight (body weight share 0): 3 sets, no kg words', () => {
    const t = liveTotal([card('pushup', [{ r: 15 }, { r: 15 }, { r: 12 }])], RULES, BW);
    expect(t).toEqual({ kg: 0, sets: 3, distanceM: 0 });
    expect(liveTotalText(t, 'metric')).toBe('3 sets');
  });

  it('"each" dumbbells count both: 12 kg each x 10 = 240 kg', () => {
    expect(liveTotal([card('curl', [{ w: 12, r: 10 }], { loadMode: 'both' })], RULES, BW).kg).toBe(240);
  });

  it('time and distance sets count 0 kg but count as sets; a run says its distance', () => {
    const plank = liveTotal([card('plank', [{ t: 60 }])], RULES, BW);
    expect(plank).toEqual({ kg: 0, sets: 1, distanceM: 0 });
    expect(liveTotalText(plank, 'metric')).toBe('1 set');
    const run = liveTotal([card('run', [{ d: 5000 }])], RULES, BW);
    expect(run).toEqual({ kg: 0, sets: 1, distanceM: 5000 });
    expect(liveTotalText(run, 'metric')).toBe('5 km · 1 set');
  });

  it('lb members read pounds: 600 kg = 1,323 lb', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10 }])], RULES, BW);
    expect(liveTotalText(t, 'imperial')).toBe('1,323 lb lifted · 1 set');
  });

  it('the units given decide the distance too, so the line never mixes lb with km: 5 km = 3.1 mi', () => {
    // The app is set to kg here (beforeAll); the words follow the units handed in.
    const run = liveTotal([card('run', [{ d: 5000 }])], RULES, BW);
    expect(liveTotalText(run, 'imperial')).toBe('3.1 mi · 1 set');
    expect(liveTotalText(run, 'metric')).toBe('5 km · 1 set');
  });

  it('the screen reader hears it as one sentence', () => {
    expect(liveTotalA11y({ kg: 1470, sets: 3, distanceM: 0 }, 'metric')).toBe('This workout so far: 1,470 kg lifted, 3 sets');
  });
});

describe('R-688: which day the body weight is read for (Asia/Kolkata)', () => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'Asia/Kolkata';
  });
  afterAll(() => {
    // An unset TZ must go back to unset: assigning undefined stores the text "undefined".
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  it('a workout started at 23:30 IST on 30 Nov belongs to 30 Nov, even after midnight (as Finish saves it)', () => {
    const startedAt = Date.parse('2026-11-30T23:30:00+05:30');
    expect(liveTotalDateISO(startedAt, null)).toBe('2026-11-30');
  });

  it('a workout started at 00:30 IST on 1 Dec belongs to 1 Dec (19:00 UTC the day before)', () => {
    const startedAt = Date.parse('2026-12-01T00:30:00+05:30');
    expect(liveTotalDateISO(startedAt, null)).toBe('2026-12-01');
  });

  it('a past workout being corrected uses its own date', () => {
    expect(liveTotalDateISO(Date.parse('2026-11-30T23:30:00+05:30'), '2026-10-02')).toBe('2026-10-02');
  });

  it('G5: the line shows only once a working set is ticked, never "0 sets" beside a ticked warm-up', () => {
    const warmOnly = liveTotal([card('bench', [{ w: 40, r: 10, warm: true }])], RULES, null);
    expect(warmOnly.sets).toBe(0);
    expect(liveTotalShown(warmOnly)).toBe(false);
    expect(liveTotalShown({ kg: 0, sets: 0, distanceM: 0 })).toBe(false);
    expect(liveTotalShown({ kg: 600, sets: 1, distanceM: 0 })).toBe(true);
    expect(liveTotalShown({ kg: 0, sets: 1, distanceM: 0 })).toBe(true);
  });
});

describe('R-688 G5 fix: correcting a saved workout or logging a past one counts what Save keeps', () => {
  // Save of a correction keeps every typed row, ticked or not ("Type a set to save"), and leaves
  // out only a saved set the member unticked. The line must equal history after Save.
  it('a typed but unticked 60 kg x 10 is in the line (Save keeps it): 600 + 600 = 1,200 kg, 2 sets', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10, saved: true }, { w: 60, r: 10, done: false }])], RULES, BW, { correcting: true });
    expect(t).toEqual({ kg: 1200, sets: 2, distanceM: 0 });
    expect(liveTotalText(t, 'metric')).toBe('1,200 kg lifted · 2 sets');
  });

  it('a saved set the member unticked is left out, as Save leaves it out', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10, saved: true }, { w: 65, r: 6, saved: true, done: false }])], RULES, BW, { correcting: true });
    expect(t).toEqual({ kg: 600, sets: 1, distanceM: 0 });
  });

  it('a live workout still counts ticked sets only (Finish leaves unticked rows out)', () => {
    const t = liveTotal([card('bench', [{ w: 60, r: 10 }, { w: 60, r: 10, done: false }])], RULES, BW, { correcting: false });
    expect(t).toEqual({ kg: 600, sets: 1, distanceM: 0 });
  });
});
