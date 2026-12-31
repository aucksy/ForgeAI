/**
 * Watch logging (3 Nov 2026): the member logs a set on the watch (weight and reps with the crown,
 * optional effort). The phone sends the next set's boxes (`watch.entry`), and the watch's Done comes
 * back with the numbers chosen (`log`); the phone then ticks that row exactly as a tick on its own
 * screen, with those numbers (and the effort when "Track RPE" is on).
 */
import { describe, expect, it } from 'vitest';

import type { UnitSystem } from '@/lib/units';
import { summarise } from '@/tracker/engine/progression';
import { beatsKg } from '@/tracker/engine/records';
import { liveCardContent } from '@/tracker/services/liveCard';
import { livePlan, watchWithPlanRest } from '@/tracker/services/livePlan';
import { parsePendingDone, parseQueuedTicks } from '@/tracker/services/restCard';
import { decideQueuedTick, decideRestDone, hintSignature, parseWatchLog, rowKg, watchPatch, type RowFill, type WatchLog } from '@/tracker/services/restDone';
import { tickValues } from '@/tracker/services/setTick';
import type { DraftExercise, DraftSet, SetFill } from '@/tracker/store/activeWorkoutStore';

const START = 1_760_000_000_000;
const set = (key: string, o: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...o });
const ex = (key: string, name: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name, muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
const hints =
  (by: Record<string, SetFill | null> = {}): RowFill =>
  (_e, setKey) =>
    setKey in by ? by[setKey] : { weightKg: 62.5, reps: 8 };

describe('the next set\'s boxes for the watch', () => {
  it('weight, reps, unit and step; effort only with "Track RPE" on', () => {
    const w = { startedAt: START, exercises: [ex('a', 'Bench Press', [set('a1'), set('a2')])] };
    const off = liveCardContent(w, hints(), 'metric').watch?.entry;
    expect(off).toMatchObject({ wOn: true, rOn: true, w: 62.5, r: 8, unit: 'kg', warm: false, rpe: false });
    expect(off?.step).toBeGreaterThan(0);
    expect(liveCardContent(w, hints(), 'metric', { rpe: true }).watch?.entry?.rpe).toBe(true);
  });

  it('pounds: the weight in lb, one decimal', () => {
    const w = { startedAt: START, exercises: [ex('a', 'Bench Press', [set('a1')])] };
    const e = liveCardContent(w, hints({ a1: { weightKg: 60, reps: 8 } }), 'imperial').watch?.entry;
    expect(e?.unit).toBe('lb');
    expect(e?.w).toBe(132.3);
  });

  it('a warm-up never asks for effort', () => {
    const w = { startedAt: START, exercises: [ex('a', 'Bench Press', [set('w1', { isWarmup: true }), set('a1')])] };
    const e = liveCardContent(w, hints(), 'metric', { rpe: true }).watch?.entry;
    expect(e?.warm).toBe(true);
    expect(e?.rpe).toBe(false);
  });

  it('the rest after the set comes from the plan', () => {
    const w = { startedAt: START, exercises: [ex('a', 'Bench Press', [set('a1'), set('a2')])] };
    const plan = livePlan(w, hints(), 'metric', 90);
    expect(plan?.steps[0]?.watch?.entry?.rest).toBe(90);
    const card = liveCardContent(w, hints(), 'metric');
    expect(card.watch?.entry?.rest).toBe(0);
    expect(watchWithPlanRest(card.watch ?? null, 'a1', plan)?.entry?.rest).toBe(90);
    // Another row than the plan's first: left as it is.
    expect(watchWithPlanRest(card.watch ?? null, 'a2', plan)?.entry?.rest).toBe(0);
  });
});

describe('the numbers a watch Done carries', () => {
  it('reads only sane numbers', () => {
    expect(parseWatchLog('{"w":22.5,"r":16,"rpe":8,"unit":"kg"}')).toEqual({ w: 22.5, r: 16, rpe: 8, unit: 'kg' });
    expect(parseWatchLog({ r: 20, rpe: 12, unit: 'lb' })).toEqual({ w: null, r: 20, rpe: null, unit: 'lb' });
    expect(parseWatchLog({ rpe: 8 })).toBeNull();
    expect(parseWatchLog('not json')).toBeNull();
    expect(parseWatchLog(null)).toBeNull();
    expect(parseWatchLog({ w: -1, r: 5000 })).toBeNull();
  });

  it('pounds are stored as kg; boxes the row lacks are left alone', () => {
    expect(watchPatch({ w: 100, r: 5, rpe: null, unit: 'lb' }, 'weight_reps')).toEqual({ weightKg: 45.359, reps: 5 });
    expect(watchPatch({ w: 20, r: 12, rpe: null, unit: 'kg' }, 'reps')).toEqual({ reps: 12 });
  });

  it('the pending tap and the queued tick keep the log; a phone tap has none', () => {
    const base = { workout: START, exKey: 'a', setKey: 'a1', at: START + 5, endsAt: 0, values: '62.5|8' };
    expect(parsePendingDone({ ...base, log: '{"w":65,"r":8,"unit":"kg"}' })?.log).toEqual({ w: 65, r: 8, rpe: null, unit: 'kg' });
    expect(parsePendingDone(base)).not.toHaveProperty('log');
    const q = parseQueuedTicks(JSON.stringify([{ ...base, log: { w: 65, r: 8, unit: 'kg' } }]));
    expect(q[0]?.log).toEqual({ w: 65, r: 8, rpe: null, unit: 'kg' });
  });
});

describe('the phone ticks the watch\'s numbers', () => {
  const w = (sets: DraftSet[]) => ({
    active: true,
    startedAt: START,
    editingSessionId: null,
    pastLog: false,
    exercises: [ex('a', 'Bench Press', sets)],
  });
  const req = {
    workout: START,
    exKey: 'a',
    setKey: 'a1',
    endsAt: 0,
    at: START + 1_000,
    open: false,
    label: null,
    values: '62.5|8',
    log: { w: 65, r: 9, rpe: 8, unit: 'kg' as const },
  };

  it('saves the numbers chosen on the watch, even when the card\'s hint changed since', () => {
    const d = decideRestDone({ ...req, values: 'something else' }, w([set('a1'), set('a2')]), hints(), START + 1_000);
    expect(d).toMatchObject({ do: 'tick', exKey: 'a', setKey: 'a1', fill: { weightKg: 65, reps: 9 }, log: req.log });
  });

  it('a set already ticked on the phone is left alone', () => {
    const d = decideRestDone(req, w([set('a1', { done: true, doneAt: 5, weightKg: 60, reps: 8 })]), hints(), START + 1_000);
    expect(d).toEqual({ do: 'already' });
  });

  it('a plain Done (no log) still checks the card\'s hint', () => {
    const { log: _log, ...plain } = req;
    const d = decideRestDone({ ...plain, values: 'old' }, w([set('a1')]), hints(), START + 1_000);
    expect(d).toMatchObject({ do: 'open' });
  });

  it('review fix: reps only from the watch and no weight anywhere is never saved as 0 kg', () => {
    const repsOnly = { ...req, values: 'none', log: { w: null, r: 9, rpe: null, unit: 'kg' as const } };
    const d = decideRestDone(repsOnly, w([set('a1')]), hints({ a1: null }), START + 1_000);
    expect(d).toMatchObject({ do: 'open', missing: 'weight' });
    const q = decideQueuedTick(
      { workout: START, exKey: 'a', setKey: 'a1', values: null, at: START + 1_000, label: null, log: { w: null, r: 9, rpe: null, unit: 'kg' } },
      w([set('a1')]),
    );
    expect(q).toMatchObject({ do: 'open', missing: 'weight' });
    // A weight typed in the row still counts, as on the phone.
    const typed = decideRestDone(repsOnly, w([set('a1', { weightKg: 50 })]), hints({ a1: null }), START + 1_000);
    expect(typed).toMatchObject({ do: 'tick' });
  });

  it('a tick queued with the app closed carries the watch\'s numbers too', () => {
    const d = decideQueuedTick(
      { workout: START, exKey: 'a', setKey: 'a1', values: '62.5|8', at: START + 1_000, label: null, log: { w: 70, r: 6, rpe: null, unit: 'kg' } },
      w([set('a1')]),
    );
    expect(d).toMatchObject({ do: 'tick', fill: { weightKg: 70, reps: 6 } });
  });
});

/**
 * R-1179 (openspec watch-small-faults-2, Z1 to Z5): the box of the watch is a rounded copy of the row's kilos. A weight
 * that comes back as the box showed it was not changed, so the row's own kilos are saved, as with a tick on the phone.
 */
describe('R-1179: a weight that he did not change on the watch', () => {
  const AT = START + 1_000;
  const live = (e: DraftExercise) => ({ active: true, startedAt: START, editingSessionId: null, pastLog: false, exercises: [e] });
  const bench = (o: Partial<DraftSet> = {}, more: Partial<DraftExercise> = {}): DraftExercise => ex('a', 'Bench Press', [set('a1', o)], more);
  const kilos = (weightKg: number): SetFill => ({ weightKg, reps: 8 });
  /** The weight in the watch's box, from the app itself. */
  const box = (e: DraftExercise, hint: SetFill | null, units: UnitSystem = 'imperial'): number | null =>
    liveCardContent({ startedAt: START, exercises: [e] }, hints({ a1: hint }), units).watch?.entry?.w ?? null;
  const log = (w: number | null, unit: 'kg' | 'lb' = 'lb'): WatchLog => ({ w, r: 8, rpe: null, unit });
  /** The weight that Done on the watch saves: the app is open, or it reads the Done `wait` ms later. */
  const saved = (e: DraftExercise, hint: SetFill | null, l: WatchLog, values: string | null = hintSignature(hint), wait = 0) => {
    const d = decideRestDone({ workout: START, exKey: 'a', setKey: 'a1', endsAt: 0, at: AT, open: false, label: null, values, log: l }, live(e), hints({ a1: hint }), AT + wait);
    return d.do === 'tick' ? d.fill?.weightKg : d.do;
  };
  /** The same for a Done that the phone kept while the app was closed. */
  const savedFromQueue = (e: DraftExercise, hint: SetFill | null, l: WatchLog) => {
    const d = decideQueuedTick({ workout: START, exKey: 'a', setKey: 'a1', at: AT, label: null, values: hintSignature(hint), log: l }, live(e));
    return d.do === 'tick' ? d.fill?.weightKg : d.do;
  };

  it('Z1: 22.5 kg planned, 49.6 lb on the watch: 22.5 kg is saved, with the app open, closed or late', () => {
    expect(box(bench(), kilos(22.5))).toBe(49.6);
    const same = log(box(bench(), kilos(22.5)));
    expect(saved(bench(), kilos(22.5), same)).toBe(22.5);
    expect(savedFromQueue(bench(), kilos(22.5), same)).toBe(22.5);
    expect(saved(bench(), kilos(22.5), same, hintSignature(kilos(22.5)), 20 * 60_000)).toBe(22.5);
  });

  it('Z1: the same for 100 kg, for a number typed on the phone, and for a belt weight', () => {
    expect(box(bench(), kilos(100))).toBe(220.5);
    expect(saved(bench(), kilos(100), log(box(bench(), kilos(100))))).toBe(100);
    // Typed on the phone: the box shows the typed number, not the grey hint.
    const typed = bench({ weightKg: 22.5, reps: 8 });
    expect(box(typed, kilos(20))).toBe(49.6);
    expect(saved(typed, kilos(20), log(box(typed, kilos(20))))).toBe(22.5);
    const pullUp = bench({}, { name: 'Weighted Pull-up', logType: 'weighted' });
    expect(box(pullUp, kilos(10))).toBe(22);
    expect(saved(pullUp, kilos(10), log(box(pullUp, kilos(10))))).toBe(10);
  });

  it('Z1: in kilos too: 45.359 kg (100 lb, before he changed the unit) shows 45.36 and stays 45.359', () => {
    expect(box(bench(), kilos(45.359), 'metric')).toBe(45.36);
    expect(saved(bench(), kilos(45.359), log(box(bench(), kilos(45.359), 'metric'), 'kg'))).toBe(45.359);
  });

  it('Z5: a cold start: the box was made from the hint that the card carried, not from the hint of now', () => {
    expect(saved(bench(), kilos(20), log(box(bench(), kilos(22.5))), hintSignature(kilos(22.5)))).toBe(22.5);
  });

  it('Z2: another weight is saved as he saw it on the watch', () => {
    // He turned the crown: to 50 lb, and to 49.7 lb, the next number of the box.
    expect(saved(bench(), kilos(22.5), log(50))).toBe(22.68);
    expect(saved(bench(), kilos(22.5), log(49.7))).toBe(22.544);
    expect(savedFromQueue(bench(), kilos(22.5), log(50))).toBe(22.68);
    // By the time the set arrives the row on the phone says 25 kg: the watch said 49.6 lb, so that is saved.
    expect(saved(bench({ weightKg: 25, reps: 8 }), kilos(22.5), log(49.6))).toBe(22.498);
    expect(savedFromQueue(bench({ weightKg: 25, reps: 8 }), kilos(22.5), log(49.6))).toBe(22.498);
    // An empty box: the number of the watch.
    expect(saved(bench(), null, log(49.6), null)).toBe(22.498);
  });

  it('still works: kilos, an assisted exercise and reps only give what they gave', () => {
    expect(saved(bench(), kilos(22.5), log(22.5, 'kg'))).toBe(22.5);
    expect(saved(bench(), kilos(22.5), log(25, 'kg'))).toBe(25);
    const assisted = bench({}, { name: 'Assisted Pull-up', logType: 'assisted' });
    expect(saved(assisted, kilos(20), log(25, 'kg'))).toBe(25);
    expect(saved(assisted, kilos(20), log(45))).toBe(20.412);
    expect(watchPatch(log(49.6), 'reps', 22.5)).toEqual({ reps: 8 });
    expect(watchPatch(log(null), 'weight_reps', 22.5)).toEqual({ reps: 8 });
  });

  it('the kilos of a row: typed, else the grey hint, else none', () => {
    expect(rowKg(set('a1', { weightKg: 25 }), kilos(22.5), 'weight_reps')).toBe(25);
    expect(rowKg(set('a1'), kilos(22.5), 'weight_reps')).toBe(22.5);
    expect(rowKg(set('a1'), null, 'weight_reps')).toBeNull();
    expect(rowKg(set('a1'), kilos(22.5), 'reps')).toBeNull();
  });

  it('Z3: the same 32.5 kg dumbbell is no record', () => {
    expect(box(bench(), kilos(32.5))).toBe(71.7);
    const kg = saved(bench(), kilos(32.5), log(box(bench(), kilos(32.5))));
    expect(kg).toBe(32.5);
    expect(beatsKg(Number(kg), 32.5)).toBe(false);
  });

  it('Z4: a set from the phone and a set from the watch count as one weight for the next target', () => {
    const phone = tickValues('weight_reps', set('a1'), kilos(22.5));
    const fromPhone = phone.ok ? Number(phone.weightKg) : NaN;
    const fromWatch = Number(saved(bench(), kilos(22.5), log(box(bench(), kilos(22.5)))));
    const workout = (...weights: number[]) =>
      summarise({ dateISO: '2026-12-20', sets: weights.map((weightKg) => ({ weightKg, reps: 8, rpe: null, setType: 'normal' as const })) });
    const two = workout(fromPhone, fromWatch);
    expect(two?.mainSets.length).toBe(2);
    expect(two?.ramp).toBe(false);
    expect(workout(fromPhone, fromWatch, fromPhone, fromWatch)?.mainSets.length).toBe(4);
  });

  /**
   * R-1274 (openspec watch-small-faults-3, V14): the plan says no help or no added weight, so the watch shows an empty
   * weight box and sends no weight. The hint of now is still the 5 kg of the workout before.
   */
  describe('R-1274: a box that was empty on the watch', () => {
    const assisted = (o: Partial<DraftSet> = {}): DraftExercise => bench(o, { name: 'Assisted Pull-up', logType: 'assisted' });
    const weighted = bench({}, { name: 'Weighted Pull-up', logType: 'weighted' });
    const noWeight = log(null, 'kg');
    const none = hintSignature(kilos(0));
    const step = (e: DraftExercise, values: string | null) =>
      decideRestDone({ workout: START, exKey: 'a', setKey: 'a1', endsAt: 0, at: AT, open: false, label: null, values, log: noWeight }, live(e), hints({ a1: kilos(5) }), AT);

    it('an assisted exercise is saved with no help', () => {
      expect(box(assisted(), kilos(0), 'metric')).toBeNull();
      expect(saved(assisted(), kilos(5), noWeight, none)).toBe(0);
    });

    it('a weighted exercise is saved with no added weight', () => {
      expect(box(weighted, kilos(0), 'metric')).toBeNull();
      expect(saved(weighted, kilos(5), noWeight, none)).toBe(0);
    });

    it('a card with no hint at all is an empty box too', () => {
      expect(step(assisted(), 'none')).toMatchObject({ do: 'tick', fill: null });
    });

    it('an open row carries no hint (`values` null): its empty box of help stays empty too', () => {
      expect(step(assisted(), null)).toMatchObject({ do: 'tick', fill: null });
      expect(step(weighted, null)).toMatchObject({ do: 'tick', fill: null });
    });

    it('still works: a normal exercise on a card that said nothing about its numbers takes the hint of now', () => {
      expect(saved(bench(), kilos(5), noWeight, null)).toBe(5);
    });

    it('still works: a weight typed on the row of the phone wins', () => {
      const d = step(assisted({ weightKg: 7 }), none);
      expect(d.do).toBe('tick');
      expect(tickValues('assisted', set('a1', { weightKg: 7 }), d.do === 'tick' ? d.fill : null)).toMatchObject({ ok: true, weightKg: 7, reps: 8 });
    });

    it('still works: a normal exercise with no weight anywhere opens the row and never saves 0 kg', () => {
      expect(saved(bench(), null, noWeight, 'none')).toBe('open');
    });

    it('still works: the same Done 20 minutes later, and from the queue, is saved with no help', () => {
      expect(saved(assisted(), kilos(5), noWeight, none, 20 * 60_000)).toBe(0);
      expect(savedFromQueue(assisted(), kilos(0), noWeight)).toBe(0);
    });
  });
});
