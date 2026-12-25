/**
 * R-1166 (openspec apple-watch-foundation, task 4.4): the message from the iPhone to the Apple Watch. It is held to
 * contract-v1.json, the file the Swift tests read, so the two sides cannot drift apart.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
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

import { parseWaitingSets, type LinkRow, type PhoneState } from '@/tracker/services/appleWatch/linkTypes';
import { phoneState, type PhoneStateInput } from '@/tracker/services/appleWatch/phoneState';
import { MAX_ROWS, rowsAhead } from '@/tracker/services/appleWatch/rowsAhead';
import { livePlan, type CarryRule } from '@/tracker/services/livePlan';
import type { RowFill } from '@/tracker/services/restDone';
import { fillForSet, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';

const FIXTURE = path.join(__dirname, '../../../modules/forge-rest/ios/Link/Tests/WatchLinkTests/Fixtures/contract-v1.json');
const contract = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as { phone: PhoneState; phoneLocked: PhoneState; watch: { sets: unknown[] } };

const START = 1_766_499_000_000;
const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, name: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name, muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
/** The app's own grey hint, with no Target. */
const realFill: RowFill = (ex, setKey) => fillForSet(ex, setKey, null);
const hint: RowFill = () => ({ weightKg: 62.5, reps: 12 });
/** A simple rule for a next set: the weight of the set above, and 7 or 8 reps. */
const rule: CarryRule = {
  fill: (ex, setKey) => {
    const above = ex.sets[ex.sets.findIndex((s) => s.key === setKey) - 1];
    return { weightKg: above.weightKg ?? 0, reps: Math.max(7, Math.min(8, above.reps ?? 8)) };
  },
  extra: () => 2,
  target: () => 62.5,
};

const input = (p: Partial<PhoneStateInput> = {}): PhoneStateInput => ({
  settings: { ringThroughDnd: false, openOnWatch: true, accent: '', askEffort: true },
  units: 'metric',
  lock: null,
  workout: null,
  text: '',
  ended: null,
  rest: { endsAt: null, startedAt: null, durationSec: 90, nextLabel: null },
  defaultRestSec: 90,
  fillFor: realFill,
  carry: null,
  ...p,
});
const keys = (o: object): string[] => Object.keys(o).sort();
const rowsOf = (s: PhoneState): LinkRow[] => s.workout?.rows ?? [];

describe('the contract with the Swift side', () => {
  it('a full message has exactly the fields of contract-v1.json', () => {
    const s = phoneState(
      input({
        workout: {
          startedAt: START,
          workoutName: 'Push day',
          pausedAt: START + 1,
          exercises: [
            card('ex-1', 'Bench Press', [row('set-3', { weightKg: 62.5, reps: 8 }), row('set-5')], {
              previousSets: [
                { weightKg: 60, reps: 8 },
                { weightKg: 60, reps: 8 },
              ],
              prevTyped: true,
            }),
            card('ex-2', 'Pull Up', [row('set-4')], { logType: 'reps' }),
          ],
        },
        carry: rule,
        text: '2 of 6 sets done',
        rest: { endsAt: START + 90_000, startedAt: START, durationSec: 90, nextLabel: 'Bench Press' },
      }),
    );
    const want = contract.phone;
    // The file holds every field in one message; `rest` and `restOver`, or rows and `empty`, never come together.
    const over = phoneState(
      input({
        workout: { startedAt: START, exercises: [] },
        rest: { endsAt: null, startedAt: START, durationSec: 90, nextLabel: null },
        restHeard: 'ask-1',
      }),
    );
    expect(keys({ ...s, ...over })).toEqual(keys(want));
    expect(keys(s.settings)).toEqual(keys(want.settings));
    expect(keys({ ...s.workout, ...over.workout })).toEqual(keys(want.workout ?? {}));
    expect(keys(s.rest ?? {})).toEqual(keys(want.rest ?? {}));
    // A row with numbers, one that follows the set above it, and an empty one: no `values`, `w` or `r` at all.
    expect(rowsOf(s).map(keys)).toEqual(rowsOf(want).map(keys));
    expect(s.workout).toMatchObject({ id: START, title: 'Push day', text: '2 of 6 sets done', paused: true });
    expect(rowsOf(s)[0]).toMatchObject({ exKey: 'ex-1', setKey: 'set-3', label: 'Bench Press, set 1', values: '62.5|8||', w: 62.5, r: 8, wNeed: true, rest: 90 });
    expect(rowsOf(s)[1].from).toStrictEqual(rowsOf(want)[1].from);
    expect(rowsOf(s)[2]).toMatchObject({ exKey: 'ex-2', open: true, wOn: false, rOn: true, wNeed: false });
    expect(s.rest).toEqual({ startedAt: START, endsAt: START + 90_000, next: 'Bench Press' });
  });

  it('a set of the watch is read with all its fields, and an empty field as null', () => {
    expect(parseWaitingSets(JSON.stringify(contract.watch.sets))).toEqual([
      { id: 'id-3', n: 3, workout: START, exKey: 'ex-1', setKey: 'set-3', label: 'Bench Press, set 3', values: '62.5|8||', w: 62.5, r: 8, rpe: 8.5, unit: 'kg', at: 1_766_500_000_190 },
      { id: 'id-4', n: 4, workout: START, exKey: 'ex-2', setKey: 'set-4', label: 'Pull Up, set 1', values: null, w: null, r: null, rpe: null, unit: 'lb', at: 1_766_500_000_195 },
    ]);
  });

  it('a broken text gives no sets and does not throw', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(parseWaitingSets('{')).toEqual([]);
    expect(parseWaitingSets(null)).toEqual([]);
    expect(parseWaitingSets([null, { n: 1 }, { id: 'x' }]).map((s) => s.id)).toEqual(['x']);
    warn.mockRestore();
  });
});

describe('settings, lock and end', () => {
  it('a setting changes with no rest running', () => {
    const on = { ringThroughDnd: true, openOnWatch: true, accent: '#FF5A1F', askEffort: false };
    expect(phoneState(input({ settings: on, units: 'imperial' })).settings).toEqual({ ...on, unit: 'lb' });
    // The end of a rest never clears it.
    const resting = { endsAt: START + 1, startedAt: START, durationSec: 90, nextLabel: null };
    const workout = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1')])] };
    expect(phoneState(input({ settings: on, workout, rest: resting })).settings.ringThroughDnd).toBe(true);
    expect(phoneState(input({ settings: on, workout })).settings.ringThroughDnd).toBe(true);
  });

  it('member without MettleUp Plus', () => {
    const lock = { title: 'MettleUp Plus', text: 'Your watch needs MettleUp Plus.' };
    const s = phoneState(
      input({
        lock,
        workout: { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1')])] },
        rest: { endsAt: START + 1, startedAt: START, durationSec: 90, nextLabel: null },
      }),
    );
    expect(s.lock).toEqual(lock);
    expect(rowsOf(s)).toEqual([]);
    expect(s.rest).toBeUndefined();
    const closed = phoneState(input({ lock, ended: { id: START, how: 'saved' } }));
    expect(keys(closed)).toEqual(keys(contract.phoneLocked));
  });

  it('what the phone heard and which rest is over: only with an open workout and no lock', () => {
    const workout = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1')])] };
    const running = { endsAt: START + 90_000, startedAt: START, durationSec: 90, nextLabel: null };
    const over = { ...running, endsAt: null };
    const said = (p: Partial<PhoneStateInput>): unknown[] => {
      const s = phoneState(input({ restHeard: 'x', ...p }));
      return [s.restHeard, s.restOver, s.rest?.endsAt];
    };
    expect(said({ workout, rest: running })).toEqual(['x', undefined, START + 90_000]);
    expect(said({ workout, rest: over })).toEqual(['x', START, undefined]);
    // After a new start of the app the timer knows nothing: "no rest", and no word about which one is over.
    const fresh = phoneState(input({ workout }));
    expect('restOver' in fresh || 'restHeard' in fresh || 'rest' in fresh).toBe(false);
    expect(said({ rest: over })).toEqual([undefined, undefined, undefined]);
    expect(said({ workout, rest: over, lock: { title: 'MettleUp Plus', text: '' } })).toEqual([undefined, undefined, undefined]);
  });

  it('"no exercise yet" is its own field, never a workout whose warm-ups are done', () => {
    expect(phoneState(input({ workout: { startedAt: START, exercises: [] } })).workout?.empty).toBe(true);
    const warm = card('a', 'Bench Press', [row('w1', { isWarmup: true, done: true, weightKg: 20, reps: 10 })]);
    const done = phoneState(input({ workout: { startedAt: START, exercises: [warm] } })).workout ?? {};
    expect(done).toMatchObject({ rows: [] });
    expect('empty' in done).toBe(false);
  });

  it('the end of the last workout goes when a new one is open', () => {
    const ended = { id: START - 1, how: 'discarded' } as const;
    expect(phoneState(input({ ended })).ended).toEqual(ended);
    expect(phoneState(input({ ended, workout: { startedAt: START, exercises: [] } })).ended).toBeUndefined();
  });
});

describe('the rows ahead', () => {
  it('new member with no earlier numbers: no history, three exercises of three sets: nine rows', () => {
    const exercises = ['a', 'b', 'c'].map((k) => card(k, `Lift ${k}`, [row(`${k}1`), row(`${k}2`), row(`${k}3`)]));
    const rows = rowsOf(phoneState(input({ workout: { startedAt: START, exercises } })));
    expect(rows.map((r) => r.setKey)).toEqual(['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3']);
    for (const r of rows) {
      expect(r.open).toBe(true);
      expect(r).not.toHaveProperty('w');
      expect(r).not.toHaveProperty('r');
      expect(r).not.toHaveProperty('values');
    }
  });

  it('a hold and a run with no numbers stay in the list, and it goes on behind them', () => {
    const exercises = [
      card('p', 'Plank', [row('p1'), row('p2')], { logType: 'time' }),
      card('d', 'Run', [row('d1')], { logType: 'distance' }),
      card('b', 'Bench Press', [row('b1')]),
    ];
    const rows = rowsAhead({ startedAt: START, exercises }, realFill, 'metric', 90);
    expect(rows.map((r) => [r.setKey, r.open, r.values, r.rest])).toEqual([
      ['p1', true, null, 90],
      ['p2', true, null, 90],
      ['d1', true, null, 90],
      ['b1', true, null, 90],
    ]);
  });

  it('a workout with numbers in every row: the same rows as `livePlan`', () => {
    const w = {
      startedAt: START,
      workoutName: 'Push 1',
      exercises: [
        card('a', 'Bench Press', [row('w1', { isWarmup: true }), row('a1', { done: true, doneAt: 5, weightKg: 40, reps: 8 }), row('a2'), row('a3', { setType: 'drop' })], { supersetGroup: 1 }),
        card('b', 'Row', [row('b1'), row('b2')], { supersetGroup: 1, restSec: 60 }),
        card('c', 'Squat', [row('c0', { isWarmup: true }), row('c1')]),
      ],
    };
    const plan = livePlan(w, hint, 'metric', 90, undefined, { rpe: true });
    const same = (plan?.steps ?? []).filter((s) => s.exKey != null);
    expect(same.length).toBeGreaterThan(4);
    expect(rowsAhead(w, hint, 'metric', 90, { rpe: true })).toEqual(same);
    // With the rule for a next set: the same `from`, and it is there (R-1167).
    const previousSets = [60, 60, 60].map((weightKg) => ({ weightKg, reps: 8 }));
    const known = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('a2'), row('a3')], { previousSets, prevTyped: true })] };
    const ruled = rowsAhead(known, realFill, 'metric', 90, {}, rule);
    expect(ruled.map((r) => r.from?.carry != null)).toEqual([false, true, true]);
    expect(ruled).toEqual((livePlan(known, realFill, 'metric', 90, undefined, {}, rule)?.steps ?? []).filter((s) => s.exKey != null));
    // Empty rows with a reps box: the same too, with the row above that their numbers come from.
    const drop = { setType: 'drop' } as const;
    const bare = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('a2'), row('a3'), row('d1', drop), row('d2', drop)])] };
    expect(rowsAhead(bare, realFill, 'metric', 90)).toEqual((livePlan(bare, realFill, 'metric', 90)?.steps ?? []).filter((s) => s.exKey != null));
  });

  it('an empty set takes the numbers of the set above: the row names that set and the words (R-1167)', () => {
    const from = (sets: DraftSet[], o: Partial<DraftExercise> = {}, units: 'metric' | 'imperial' = 'metric'): unknown[] =>
      rowsOf(phoneState(input({ units, workout: { startedAt: START, exercises: [card('a', 'Lift', sets, o)] } }))).map((r) => r.from);
    // The first set, a warm-up and a drop set take nothing, and nothing is taken from them.
    expect(from([row('w', { isWarmup: true }), row('a1'), row('d', { setType: 'drop' }), row('a2'), row('a3')])).toEqual([
      undefined,
      undefined,
      undefined,
      { setKey: 'a1', w: '{w} kg × {r}' },
      { setKey: 'a2', w: '{w} kg × {r}' },
    ]);
    // Only a drop set right above it gives a drop set its numbers, as on Android.
    expect(from([row('a1'), row('d1', { setType: 'drop' }), row('d2', { setType: 'drop' })])).toEqual([undefined, undefined, { setKey: 'd1', w: '{w} kg × {r}' }]);
    const two = [row('a1'), row('a2')];
    expect(from(two, { loadMode: 'both' })[1]).toEqual({ setKey: 'a1', w: '{w} kg each × {r}' });
    expect(from(two, {}, 'imperial')[1]).toEqual({ setKey: 'a1', w: '{w} lb × {r}' });
    expect(from(two, { logType: 'weighted' })[1]).toEqual({ setKey: 'a1', w: '+{w} kg × {r}', bare: '{reps}' });
    expect(from(two, { logType: 'assisted' })[1]).toEqual({ setKey: 'a1', w: '{reps} with {w} kg assistance', bare: '{reps}' });
    // No weight: `w` is left out, never null.
    expect(from(two, { logType: 'reps' })[1]).toStrictEqual({ setKey: 'a1', bare: '{reps}' });
    // The watch cannot log an empty hold, so the next one has nothing to take.
    expect(from(two, { logType: 'time' })).toEqual([undefined, undefined]);
  });

  it('still works: the rows of a member with earlier numbers keep them, and only say what can change them', () => {
    const previousSets = [60, 60].map((weightKg) => ({ weightKg, reps: 8 }));
    const workout = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('a2')], { previousSets, prevTyped: true })] };
    const before = rowsOf(phoneState(input({ workout })));
    expect(before.map((r) => [r.open, r.w, 'from' in r])).toEqual([
      [false, 60, false],
      [false, 60, false],
    ]);
    const now = rowsOf(phoneState(input({ workout, carry: rule })));
    expect(now.map((r) => r.from?.setKey)).toEqual([undefined, 'a1']);
    expect(now.map((r) => ({ ...r, from: undefined }))).toEqual(before);
  });

  it('a number typed in the row goes to the watch, never the grey hint behind it', () => {
    const exercises = [card('p', 'Plank', [row('p1', { durationSec: 45 })], { logType: 'time' }), card('b', 'Bench Press', [row('b1', { weightKg: 70 })])];
    const fill: RowFill = (ex) => (ex.key === 'p' ? { weightKg: 0, reps: 0, durationSec: 60 } : { weightKg: 60, reps: 8 });
    expect(rowsAhead({ startedAt: START, exercises }, fill, 'metric', 90).map((r) => r.values)).toEqual(['0|0|45|', '70|8||']);
  });

  it('a number typed on the phone says so, a grey hint never does (R-1273)', () => {
    const sets = [row('a1'), row('a2', { weightKg: 70 }), row('a3', { reps: 6 }), row('a4', { weightKg: 70, reps: 6 }), row('a5')];
    const workout = { startedAt: START, exercises: [card('a', 'Bench Press', sets)] };
    const rows = rowsOf(phoneState(input({ workout, fillFor: hint, carry: rule })));
    expect(rows.map((r) => r.typed)).toEqual([undefined, 'w', 'r', 'wr', undefined]);
    expect(rows.map((r) => 'typed' in r)).toEqual([false, true, true, true, false]);
    // A row with a typed number follows no other set.
    expect(rows.map((r) => r.from?.setKey)).toEqual([undefined, undefined, undefined, undefined, 'a4']);
    // The phone's own numbers change: still nobody typed them.
    const other = rowsOf(phoneState(input({ workout, fillFor: () => ({ weightKg: 50, reps: 9 }), carry: rule })));
    expect(other.map((r) => r.typed)).toEqual(rows.map((r) => r.typed));
    // An empty row with only its weight typed.
    const half = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1', { weightKg: 60 })])] };
    expect(rowsOf(phoneState(input({ workout: half })))[0]).toMatchObject({ open: true, w: 60, typed: 'w' });
  });

  it('no effort question after a warm-up, and none when "Track RPE" is off', () => {
    const workout = { startedAt: START, exercises: [card('a', 'Bench Press', [row('w1', { isWarmup: true }), row('a1')])] };
    const ask = (askEffort: boolean): [boolean, boolean][] =>
      rowsOf(phoneState(input({ workout, settings: { ringThroughDnd: false, openOnWatch: true, accent: '', askEffort } }))).map((r) => [r.warm, r.askEffort]);
    expect(ask(true)).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(ask(false)).toEqual([
      [true, false],
      [false, false],
    ]);
  });

  it('40 rows with long names stay under 30,000 bytes', () => {
    const long = 'Single Arm Half Kneeling Cable Overhead Triceps Extension Rope';
    const uuid = (n: number): string => `3f2504e0-4f89-41d3-9a0c-${String(n).padStart(12, '0')}`;
    const exercises = [0, 1, 2, 3].map((e) =>
      card(uuid(e), long, Array.from({ length: 15 }, (_, i) => row(uuid(1000 + e * 100 + i))), { previousSets: Array.from({ length: 15 }, () => ({ weightKg: 62.5, reps: 12 })), prevTyped: true, loadMode: 'both' }),
    );
    const s = phoneState(input({ workout: { startedAt: START, exercises }, fillFor: hint, carry: rule }));
    expect(rowsOf(s)).toHaveLength(MAX_ROWS);
    // All but the first set of each exercise say how they follow the set above (R-1167).
    expect(rowsOf(s).filter((r) => r.from?.carry?.own != null)).toHaveLength(37);
    expect(MAX_ROWS).toBe(40);
    expect(Buffer.byteLength(JSON.stringify(s), 'utf8')).toBeLessThan(30_000);
  });
});
