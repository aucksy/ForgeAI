/**
 * v0.37.1 (notification audit C1) — "Complete set" on the live workout card / "Done" on the rest
 * card when Android has closed ForgeAI (phone in a pocket, a watch tap). Before, the tap only
 * posted "Open ForgeAI to save Bench Press, set 3" beside the live card: no tick, no rest.
 *
 * Now the app hands the native card a PLAN of the sets ahead (`livePlan`): each row's words, what
 * a tick saves and the rest after it. With the app closed the phone starts the rest and moves the
 * card on from it (OfflineTick.kt, source-checked below: Kotlin builds only in cloud CI) and
 * queues the tick; the app saves the queue once, in order, with the numbers the card showed, and
 * never starts those rests again (`restDoneRun.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let queued: unknown = null;
type SetRow = Pick<QueuedTick, 'workout' | 'exKey' | 'setKey' | 'at'>;
const sameSet = (a: SetRow, b: SetRow): boolean => a.workout === b.workout && a.exKey === b.exKey && a.setKey === b.setKey;
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return {
    ...real,
    takePendingDone: () => null,
    takeQueuedTicks: () => {
      const q = real.parseQueuedTicks(queued);
      queued = null;
      return q;
    },
    // R-1175: the same list, only looked at; a set goes when the app has saved it.
    peekQueuedTicks: () => real.parseQueuedTicks(queued),
    keepQueuedTick: (q: QueuedTick) => {
      queued = JSON.stringify([...real.parseQueuedTicks(queued).filter((x) => !sameSet(x, q)), { ...q, byApp: true }]);
      return true;
    },
    forgetQueuedTicks: (gone: SetRow[]) => {
      const left = real.parseQueuedTicks(queued).filter((x) => !gone.some((g) => sameSet(g, x) && g.at === x.at));
      queued = left.length > 0 ? JSON.stringify(left) : null;
      return true;
    },
    postDoneNote: () => undefined,
    onRestCardChange: () => () => undefined,
    ringerMode: () => 'normal',
  };
});
const restStarts: number[] = [];
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async (endsAt: number) => {
    restStarts.push(endsAt);
  },
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
let appState = 'background';
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: {
      get currentState() {
        return appState;
      },
      addEventListener: () => ({ remove: () => undefined }),
    },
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

import { parseQueuedTicks } from '@/tracker/services/restCard';
import { decideQueuedTick, fillFromSignature, hintSignature, type QueuedTick, type RowFill } from '@/tracker/services/restDone';
import { startRestDone } from '@/tracker/services/restDoneRun';
import { livePlan, PLAN_MAX_ROWS } from '@/tracker/services/livePlan';
import { fillForSet, useActiveWorkout, type DraftExercise, type DraftSet, type SetFill } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, name: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name, muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
/** Every row hints 35 × 11 unless it has numbers typed or ticked above it (as fillForSet). */
const hints =
  (by: Record<string, SetFill | null> = {}): RowFill =>
  (ex, setKey) => {
    if (setKey in by) return by[setKey];
    const i = ex.sets.findIndex((s) => s.key === setKey);
    for (let k = i - 1; k >= 0; k -= 1) {
      const s = ex.sets[k];
      if (!s.isWarmup && s.weightKg != null && s.reps != null) return { weightKg: s.weightKg, reps: s.reps };
    }
    return { weightKg: 35, reps: 11 };
  };
/** The app's own rule for the grey hint, with no Target: nothing for a first-time set. */
const realFill: RowFill = (ex, setKey) => fillForSet(ex, setKey, null);
const START = 1_760_000_000_000;

describe('the plan the native card is handed (livePlan)', () => {
  it('names every row ahead in order, what a tick saves, the rest after it, and ends with "All sets done"', () => {
    const w = {
      startedAt: START,
      workoutName: 'Push 1',
      exercises: [card('a', 'Bench Press', [row('a1', { done: true, doneAt: 5, weightKg: 40, reps: 8 }), row('a2'), row('a3')], { restSec: 90 }), card('b', 'Row', [row('b1')])],
    };
    const p = livePlan(w, hints(), 'metric', 120, (k) => `img-${k}`);
    expect(p?.workout).toBe(START);
    expect(p?.steps.map((s) => [s.exKey, s.setKey, s.label, s.text, s.rest])).toEqual([
      ['a', 'a2', 'Bench Press, set 2', 'Set 2 of 3 · 40 kg × 8', 90],
      // set 3's hint follows set 2 as ticked (the number ticked above it)
      ['a', 'a3', 'Bench Press, set 3', 'Set 3 of 3 · 40 kg × 8', 90],
      ['b', 'b1', 'Row, set 1', 'Set 1 of 1 · 35 kg × 11', 120],
      [null, null, null, 'All sets done · Finish', 0],
    ]);
    expect(p?.steps[0]).toMatchObject({ title: 'Bench Press', image: 'img-a', open: false, values: hintSignature({ weightKg: 40, reps: 8 }) });
    expect(p?.steps[3].title).toBe('Push 1');
  });

  it('no rest mid-superset; the rest comes at the end of the round', () => {
    const w = {
      startedAt: START,
      exercises: [card('a', 'Bench Press', [row('a1'), row('a2')], { supersetGroup: 1 }), card('b', 'Row', [row('b1'), row('b2')], { supersetGroup: 1 })],
    };
    const p = livePlan(w, hints(), 'metric', 60);
    expect(p?.steps.map((s) => [s.setKey, s.rest])).toEqual([
      ['a1', 0],
      ['b1', 60],
      ['a2', 0],
      ['b2', 60],
      [null, 0],
    ]);
  });

  // R-1164 (openspec watch-first-sets): the watch logs a set with no numbers, also with the phone app closed, so the
  // plan goes on behind it. Before, it stopped at the first set that had nothing to save.
  it('goes on behind a set that the watch can fill', () => {
    const w = { startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('a2')])] };
    const p = livePlan(w, hints({ a1: { weightKg: 50, reps: 5 }, a2: null }), 'metric', 90);
    // a1 can be ticked from the shade; a2 has nothing to save by itself: no button, and the watch can fill it.
    expect(p?.steps.map((s) => [s.setKey, s.open, s.values, s.rest])).toEqual([
      ['a1', false, '50|5||', 90],
      ['a2', true, null, 90],
      [null, false, null, 0],
    ]);
    expect(p?.steps[1].from).toBeNull(); // the set above has its numbers already
    expect(p?.steps[2].text).toBe('All sets done · Finish');
    const bare = livePlan({ startedAt: START, exercises: [card('a', 'Pull-up', [row('p1')], { logType: 'reps' })] }, () => null, 'metric', 90);
    expect(bare?.steps).toHaveLength(2);
    expect(bare?.steps[0]).toMatchObject({ exKey: 'a', setKey: 'p1', open: true, values: null, rest: 90, from: null });
    expect(bare?.steps[0].watch?.entry?.rest).toBe(90); // the watch starts this rest itself when it is cut off
    expect(bare?.steps[1].exKey).toBeNull();
  });

  it('stops at a hold with no time (the app must be opened there), and at a distance with no numbers', () => {
    for (const logType of ['time', 'distance', 'time_distance'] as const) {
      const p = livePlan({ startedAt: START, exercises: [card('a', 'Plank', [row('h1'), row('h2')], { logType })] }, () => null, 'metric', 90);
      expect(p?.steps).toHaveLength(1);
      expect(p?.steps[0]).toMatchObject({ exKey: 'a', setKey: 'h1', open: true, values: null, rest: 0, from: null });
    }
  });

  it('three empty sets: three open steps, each one after the first takes the numbers of the set above', () => {
    const p = livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('a2'), row('a3')])] }, realFill, 'metric', 90);
    expect(p?.steps.map((s) => [s.setKey, s.open, s.from?.setKey ?? null])).toEqual([
      ['a1', true, null],
      ['a2', true, 'a1'],
      ['a3', true, 'a2'],
      [null, false, null],
    ]);
    // Nobody knows the numbers here: the boxes of the watch stay empty in the plan.
    for (const s of p?.steps.slice(0, 3) ?? []) expect(s.watch).toMatchObject({ goal: '', entry: { w: null, r: null } });
  });

  it('a warm-up gives its numbers to no working set', () => {
    const p = livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', [row('w1', { isWarmup: true }), row('a1'), row('a2')])] }, realFill, 'metric', 90);
    expect(p?.steps.map((s) => [s.setKey, s.open, s.from?.setKey ?? null])).toEqual([
      ['w1', true, null],
      ['a1', true, null],
      ['a2', true, 'a1'],
      [null, false, null],
    ]);
  });

  it('a drop set takes no numbers from above, gives none, and has no rest before it', () => {
    const p = livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('d1', { setType: 'drop' }), row('a2')])] }, realFill, 'metric', 90);
    expect(p?.steps.map((s) => [s.setKey, s.open, s.from?.setKey ?? null, s.rest])).toEqual([
      ['a1', true, null, 0],
      ['d1', true, null, 90],
      ['a2', true, 'a1', 90],
      [null, false, null, 0],
    ]);
  });

  it('R-1172: a second drop set takes the numbers of the first', () => {
    const fromOf = (sets: DraftSet[]) => livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', sets)] }, realFill, 'metric', 90)?.steps.map((s) => [s.setKey, s.from?.setKey ?? null]);
    expect(fromOf([row('a1'), row('d1', { setType: 'drop' }), row('d2', { setType: 'drop' })])).toEqual([
      ['a1', null],
      ['d1', null],
      ['d2', 'd1'],
      [null, null],
    ]);
    // Only a drop set right above it: after a normal set in between, the member sets the weight.
    expect(fromOf([row('d1', { setType: 'drop' }), row('a1'), row('d2', { setType: 'drop' })])?.[2]).toEqual(['d2', null]);
  });

  it('a set with a typed weight and no reps is open too, and keeps its own weight', () => {
    const p = livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', [row('a1'), row('a2', { weightKg: 50 }), row('a3')])] }, realFill, 'metric', 90);
    expect(p?.steps.map((s) => [s.setKey, s.open, s.from?.setKey ?? null])).toEqual([
      ['a1', true, null],
      ['a2', true, null],
      ['a3', true, 'a2'],
      [null, false, null],
    ]);
    expect(p?.steps[1].watch?.entry).toMatchObject({ w: 50, r: null });
  });

  it('a superset of two new exercises: in turns, a rest only at the end of each round, numbers from the same exercise', () => {
    const w = {
      startedAt: START,
      exercises: [card('a', 'Bench Press', [row('a1'), row('a2')], { supersetGroup: 1 }), card('b', 'Row', [row('b1'), row('b2')], { supersetGroup: 1 })],
    };
    const p = livePlan(w, realFill, 'metric', 60);
    expect(p?.steps.map((s) => [s.setKey, s.rest, s.from?.setKey ?? null])).toEqual([
      ['a1', 0, null],
      ['b1', 60, null],
      ['a2', 0, 'a1'],
      ['b2', 60, 'b1'],
      [null, 0, null],
    ]);
  });

  it('the words for the numbers follow the type, the unit and "each" of the exercise', () => {
    const two = [row('s1'), row('s2')];
    const formOf = (o: Partial<DraftExercise>, units: 'metric' | 'imperial') => livePlan({ startedAt: START, exercises: [card('a', 'Move', two, o)] }, realFill, units, 90)?.steps[1].from;
    expect(formOf({ loadMode: 'both' }, 'metric')).toEqual({ setKey: 's1', w: '{w} kg each × {r}', bare: null });
    expect(formOf({ logType: 'weighted' }, 'metric')).toEqual({ setKey: 's1', w: '+{w} kg × {r}', bare: '{reps}' });
    expect(formOf({ logType: 'assisted' }, 'imperial')).toEqual({ setKey: 's1', w: '{reps} with {w} lb assistance', bare: '{reps}' });
    expect(formOf({ logType: 'reps' }, 'imperial')).toEqual({ setKey: 's1', w: null, bare: '{reps}' });
  });

  it('never more than 40 rows, also when no set has numbers', () => {
    const many = Array.from({ length: PLAN_MAX_ROWS + 5 }, (_, i) => row(`a${i + 1}`));
    const p = livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', many)] }, realFill, 'metric', 90);
    expect(PLAN_MAX_ROWS).toBe(40);
    expect(p?.steps).toHaveLength(40);
    expect(p?.steps[39]).toMatchObject({ setKey: 'a40', open: true, from: { setKey: 'a39' } });
  });

  // N3 (watch-and-phone-agree): OfflineTick needs a step AFTER the tapped row, so the last set needs this second step.
  it('the last set of the workout is placed by the plan', () => {
    const p = livePlan({ startedAt: START, exercises: [card('a', 'Bench Press', [row('a1', { weightKg: 60, reps: 8 })])] }, hints(), 'metric', 90);
    expect(p?.steps).toHaveLength(2);
    expect(p?.steps[0]).toMatchObject({ exKey: 'a', setKey: 'a1', open: false });
    expect(p?.steps[1].exKey).toBeNull();
    expect(p?.steps[1].setKey).toBeNull();
  });

  it('no live workout, no plan', () => {
    expect(livePlan({ startedAt: null, exercises: [] }, hints(), 'metric', 90)).toBeNull();
  });
});

describe('a queued tick, as the app saves it', () => {
  const w = (sets: DraftSet[]) => ({ active: true, startedAt: START, editingSessionId: null, pastLog: false, exercises: [card('a', 'Bench Press', sets)] });
  const q = { workout: START, exKey: 'a', setKey: 'a2', values: '82.5|8||', at: START + 1, label: 'Bench Press, set 2' };

  it('the numbers the card showed, even when the row now hints others (cold start before the Targets)', () => {
    expect(fillFromSignature('82.5|8||')).toEqual({ weightKg: 82.5, reps: 8 });
    expect(fillFromSignature('0|0|60|')).toEqual({ weightKg: 0, reps: 0, durationSec: 60 });
    expect(fillFromSignature('none')).toBeNull();
    expect(decideQueuedTick(q, w([row('a1', { done: true }), row('a2')]))).toEqual({ do: 'tick', exKey: 'a', setKey: 'a2', fill: { weightKg: 82.5, reps: 8 } });
  });

  it('never twice; nothing for another workout or a removed set', () => {
    expect(decideQueuedTick(q, w([row('a1'), row('a2', { done: true })]))).toEqual({ do: 'already' });
    expect(decideQueuedTick({ ...q, workout: 42 }, w([row('a2')]))).toEqual({ do: 'stale' });
    expect(decideQueuedTick(q, w([row('a1')]))).toEqual({ do: 'stale' });
  });

  it('parses what the phone kept (bad entries dropped)', () => {
    expect(parseQueuedTicks(JSON.stringify([q, { exKey: 'x' }, null]))).toEqual([q]);
    expect(parseQueuedTicks('not json')).toEqual([]);
    expect(parseQueuedTicks(null)).toEqual([]);
  });
});

describe('the app takes the queue when it next reads the workout back', () => {
  const ticks: string[][] = [];
  let stop: () => void = () => undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START + 60_000);
    ticks.length = 0;
    restStarts.length = 0;
    appState = 'background';
    useRestTimer.setState({ endsAt: null, startedAt: null, source: null });
    useActiveWorkout.setState({
      hydrated: false,
      active: true,
      startedAt: START,
      editingSessionId: null,
      pastLog: false,
      exercises: [card('a', 'Bench Press', [row('a1'), row('a2'), row('a3')], { previousSets: [{ weightKg: 75, reps: 8 }] })],
    });
  });
  afterEach(async () => {
    stop();
    await vi.advanceTimersByTimeAsync(0); // its last save, before the next test fills the list
    vi.useRealTimers();
  });
  const sets = () => useActiveWorkout.getState().exercises[0].sets;

  it('saves each tick once, in order, with the numbers shown — and starts no rest (the phone did)', async () => {
    queued = JSON.stringify([
      { workout: START, exKey: 'a', setKey: 'a1', values: '82.5|8||', at: START + 1000, label: 'Bench Press, set 1' },
      { workout: START, exKey: 'a', setKey: 'a2', values: '82.5|8||', at: START + 200_000, label: 'Bench Press, set 2' },
      // a watch's lagging copy of the first tap: never a second tick
      { workout: START, exKey: 'a', setKey: 'a1', values: '82.5|8||', at: START + 1500, label: 'Bench Press, set 1' },
    ]);
    stop = startRestDone({ afterTick: (e, s) => ticks.push([e, s]), openSet: () => undefined });
    expect(sets()[0].done).toBe(false); // not read back yet: the queue stays with the phone
    useActiveWorkout.setState({ hydrated: true });
    expect(sets()[0]).toMatchObject({ done: true, weightKg: 82.5, reps: 8 });
    expect(sets()[1]).toMatchObject({ done: true, weightKg: 82.5, reps: 8 });
    expect(sets()[2].done).toBe(false);
    expect(ticks).toEqual([]); // no after-tick step: no second rest
    expect(restStarts).toEqual([]);
    expect(useRestTimer.getState().endsAt).toBeNull();
    await vi.advanceTimersByTimeAsync(0); // R-1175: the phone lets a set go after the save, not before it
    expect(queued).toBeNull(); // each one is saved once, and the late copy went with them
    // Review fix: a set keeps the moment it was tapped (the workout's length stays real); a time
    // from the future (a wrong phone clock) is the moment it was saved.
    expect(sets()[0].doneAt).toBe(START + 1000);
    expect(sets()[1].doneAt).toBe(START + 60_000);
  });

  it('review fix: a failed read-back (no live workout) leaves the queue with the phone — nothing is lost', () => {
    const kept = JSON.stringify([{ workout: START, exKey: 'a', setKey: 'a1', values: '82.5|8||', at: START + 1000, label: 'Bench Press, set 1' }]);
    queued = kept;
    useActiveWorkout.setState({ active: false });
    stop = startRestDone({ afterTick: (e, s) => ticks.push([e, s]), openSet: () => undefined });
    useActiveWorkout.setState({ hydrated: true });
    expect(queued).toBe(kept);
  });
});

describe('the native side (source checks; Kotlin builds only in cloud CI)', () => {
  const DIR = path.join(__dirname, '../../modules/forge-rest/android/src/main/java/com/forgeai/rest/');
  const receiver = fs.readFileSync(path.join(DIR, 'RestActionReceiver.kt'), 'utf8');
  const offline = fs.readFileSync(path.join(DIR, 'OfflineTick.kt'), 'utf8');
  const card = fs.readFileSync(path.join(DIR, 'WorkoutCard.kt'), 'utf8');
  const mod = fs.readFileSync(path.join(DIR, 'ForgeRestModule.kt'), 'utf8');
  /** One function of a Kotlin object, from its name to its last bracket. */
  const body = (src: string, name: string): string => src.match(new RegExp(`fun ${name}\\([\\s\\S]*?\\r?\\n {2}\\}`))?.[0] ?? '';

  it('review fixes: the last-set card says "All sets done" from its first post; a late duplicate tap after the app took the queue is ignored', () => {
    const rest = fs.readFileSync(path.join(DIR, 'RestCard.kt'), 'utf8');
    // C5-8: a re-post of the same rest keeps the flag it has.
    expect(rest).toMatch(/val r = Rest\(startedAt, endsAt, next, takeAllDone\(ctx\) \|\| same\)/);
    expect(rest).toMatch(/\.putBoolean\("allDone", r\.allDone\)/);
    expect(offline).toMatch(/if \(keyOf\(s\.workout, s\.exKey, s\.setKey\) in takenKeys\(p\)\) return Queued\.ALREADY/);
    // R-1175: the rows that the app ticked are remembered when it lets them go.
    expect(body(offline, 'forget')).toMatch(/if \(ticked\.isNotEmpty\(\)\) edit\.putString\("taken", /);
  });
  it('R-1175: a set stays in the list until the app says that it is saved', () => {
    expect(offline).not.toMatch(/fun take\(/);
    expect(offline).toMatch(/@Synchronized\s*\n\s*fun peek\(ctx: Context\): String\? = [^\n]*\.getString\("ticks", null\)\s*\n/); // it only looks
    for (const name of ['keep', 'forget']) {
      expect(offline, name).toMatch(new RegExp(`@Synchronized\\s*\\n\\s*fun ${name}\\(`));
      expect(body(offline, name), name).toMatch(/\.commit\(\)\s*\n {2}\}$/); // written at once, and its answer is the result
    }
    // The open app's own Done gives way to a second one before anything else is decided.
    expect(body(offline, 'enqueue')).toMatch(/val arr = OfflinePlan\.withoutApps\(waiting\(p\), s\)[\s\S]*OfflinePlan\.corrected\(arr[\s\S]*OfflinePlan\.alreadyWaiting\(arr/);
    expect(mod).not.toContain('takeQueuedTicks');
    expect(mod).toMatch(/Function\("peekQueuedTicks"\) \{[^}]*OfflineTick\.peek\(c\)/);
    expect(mod).toMatch(/Function\("keepQueuedTick"\) \{ tick: String ->[^}]*OfflineTick\.keep\(c, tick\)/);
    expect(mod).toMatch(/Function\("forgetQueuedTicks"\) \{ ticks: String ->[^}]*OfflineTick\.forget\(c, ticks\)/);
  });
  it('R-1175: a Done with the app open stands in the list before it is taken; an old one that is let go never does', () => {
    const run = fs.readFileSync(path.join(__dirname, '../../src/tracker/services/restDoneRun.ts'), 'utf8');
    const part = (name: string): string => run.match(new RegExp(`\\n {2}const ${name} = \\([\\s\\S]*?\\r?\\n {2}\\};`))?.[0] ?? '';
    const handle = part('handle');
    expect(handle.indexOf('keepFirst(first')).toBeGreaterThan(-1);
    expect(handle.indexOf('const req = takePendingDone()')).toBeGreaterThan(handle.indexOf('keepFirst(first'));
    expect(part('letOldGo')).toContain('takePendingDone()');
    expect(part('letOldGo')).not.toContain('keep');
  });
  it('with no JS running, a Done / Complete set goes to OfflineTick first; the note only when the plan cannot place it', () => {
    expect(receiver).toMatch(/if \(l == null\) \{[\s\S]*?if \(OfflineTick\.run\(ctx, intent\)\) return[\s\S]*?RestCard\.noteQueued/);
  });
  it('OfflineTick starts the rest (rest card alone) or, with no rest, brings the live card back on the next row; queues once', () => {
    expect(offline).toMatch(/WorkoutCard\.keep\(ctx,[\s\S]*?RestCard\.setDoneTarget\(ctx, target\)[\s\S]*?RestCard\.setAllDone\(ctx, allDone\)[\s\S]*?RestCard\.show\(ctx, restFrom, restFrom \+ s\.restSec \* 1000L/);
    // R-674: a watch Done starts the rest at its Done time, by the same rule as the open app (WearWire.restStart).
    expect(offline).toContain('WearWire.restStart(watchAt(s.log), now, s.restSec.toLong())');
    expect(offline).toMatch(/else \{[\s\S]{0,200}RestCard\.clear\(ctx, dismissOver = true\)/);
    expect(offline).toContain('Queued.ALREADY -> return true');
    expect(offline).toContain('.commit()');
  });
  it('the plan rides with every live-card post', () => {
    expect(card).toMatch(/fun show\([^)]*plan: String\? = null[^)]*\)[\s\S]*?keepPlan\(ctx, plan\)/);
    expect(card).toMatch(/fun hide\([^)]*plan: String\? = null[^)]*\)[\s\S]*?keepPlan\(ctx, plan\)/);
    expect(mod).toMatch(/Function\("showWorkoutCard"\) \{ title: String, text: String, image: String\?, done: String\?, plan: String\?, clock: String\? ->/);
    // R-55: the workout clock rides with every post, and an offline tick keeps the one already kept.
    expect(mod).toContain('WorkoutCard.show(c, title, text, image, done, plan, clock)');
    expect(mod).toContain('WorkoutCard.hide(c, title, text, image, done, plan, clock)');
    expect(card).toMatch(/if \(clockJson != null\) e\.putString\("clock", clockJson\)/);
  });
  // N3 (watch-and-phone-agree): so an item sent with the app closed has the saved counter, start time and switches too.
  it('the closed-app path reaches the watch only through WearSync, never with a put of its own', () => {
    expect(offline).toMatch(/WorkoutCard\.keep\(ctx,/);
    expect(card).toMatch(/internal fun keep\([\s\S]*?WearSync\.workout\(ctx, true,/);
    for (const src of [offline, card]) {
      expect(src).not.toMatch(/putDataItem|PutDataMapRequest|getDataClient|getMessageClient|com\.google\.android\.gms\.wearable/);
    }
    // One place writes the counter, the link id and the settings into what WearSync sends.
    const sync = fs.readFileSync(path.join(DIR, 'WearSync.kt'), 'utf8');
    expect(sync.match(/putDataItem\(/g)).toHaveLength(1);
    expect(sync).toMatch(/internal fun workout\([\s\S]*?values\.putAll\(settings\)\s*put\(ctx, PATH_WORKOUT, values\)/);
  });
  it('R-1172: a correction sets the button of the rest again', () => {
    const fixed = offline.match(/if \(queued == Queued\.FIXED\) \{[\s\S]*?return true/)?.[0] ?? '';
    expect(fixed).toContain('RestCard.setDoneTarget(ctx, target)');
    expect(fixed).toContain('WearSync.rest(ctx, r)');
  });
  it('R-1172 N12: the open app takes the button of the rest over at each post of its card, after the lock of the card', () => {
    for (const name of ['show', 'hide']) {
      const body = mod.match(new RegExp(`Function\\("${name}WorkoutCard"\\) \\{[\\s\\S]*?\\r?\\n {4}\\}`))?.[0] ?? '';
      const posted = body.indexOf(`WorkoutCard.${name}(c, title, text, image, done, plan, clock)`);
      expect(posted, name).toBeGreaterThan(-1);
      expect(body.indexOf('RestCard.followApp(c, done)'), name).toBeGreaterThan(posted);
    }
    const rest = fs.readFileSync(path.join(DIR, 'RestCard.kt'), 'utf8');
    const follow = rest.match(/fun followApp\([\s\S]*?\r?\n {2}\}/)?.[0] ?? '';
    expect(follow).toContain('?.let { WearSync.rest(ctx, it) }');
  });
  it('R-1172 N12, phone app closed: nothing on that way takes the numbers off the button', () => {
    for (const src of [offline, card, receiver]) expect(src).not.toContain('followApp');
  });
  it("R-1172: the rest's Done row is made in WearWire", () => {
    expect(fs.readFileSync(path.join(DIR, 'WearSync.kt'), 'utf8')).toContain('WearWire.restRow(');
  });
  // Two threads: the one with the older content must never get the higher number, or the watch keeps the older content.
  it('R-1172: a message is taken and sent in one step', () => {
    const flush = fs.readFileSync(path.join(DIR, 'WearSync.kt'), 'utf8').match(/private fun flush\([\s\S]*?\r?\n {2}\}/)?.[0] ?? '';
    expect(flush).toContain('outbox.sendDue');
    expect(flush).not.toContain('takeDue');
  });
  it('no block comment opens inside a KDoc (Kotlin block comments nest)', () => {
    for (const src of [offline, card, receiver, mod, fs.readFileSync(path.join(DIR, 'RestCard.kt'), 'utf8')]) {
      const docs = src.match(/\/\*\*[\s\S]*?\*\//g) ?? [];
      for (const d of docs) expect(d.slice(3)).not.toContain('/*');
    }
  });
});
