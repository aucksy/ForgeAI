/**
 * R-1287 (task 1.3): a workout that is opened again never saves a wrong number. The real store and the real
 * restDoneRun; only the phone's database, the reading of the Targets and the phone's card are made up.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  /** Answers the running reads of the Targets: card key → kg × reps; null = the read fails. */
  asks: [] as { cards: { key: string }[]; answer: (t: Map<string, unknown>) => void; fail: () => void }[],
  queued: [] as Record<string, unknown>[],
  done: null as Record<string, unknown> | null,
  opened: [] as unknown[],
}));
vi.mock('@/db', () => ({
  getDb: () => ({ withTransactionAsync: async (f: () => Promise<void>) => f(), getAllAsync: async () => [], getFirstAsync: async () => null, runAsync: async () => undefined }),
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
}));
vi.mock('@/tracker/services/coachTargets', () => ({
  getTargetsForCards: (_day: string, cards: { key: string }[]) =>
    new Promise((resolve, reject) => h.asks.push({ cards, answer: resolve as never, fail: () => reject(new Error('no')) })),
  getTargetsForLooseCards: async () => new Map(),
}));
vi.mock('@/plan/memberPlanStore', () => ({
  canUseNow: () => true,
  useMemberPlan: Object.assign(() => null, { subscribe: () => () => undefined, getState: () => ({}) }),
}));
vi.mock('@/tracker/services/restCard', () => ({
  peekPendingDone: () => h.done,
  takePendingDone: () => {
    const d = h.done;
    h.done = null;
    return d;
  },
  peekQueuedTicks: () => h.queued,
  forgetQueuedTicks: (gone: unknown[]) => void (h.queued = h.queued.filter((q) => !gone.includes(q))),
  keepQueuedTick: (q: Record<string, unknown>) => {
    h.queued = [...h.queued, q];
    return true;
  },
  onRestCardChange: () => () => undefined,
  postDoneNote: () => undefined,
  settleDone: () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android' },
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

import { LOG_TYPES, type LogType } from '@/tracker/engine/logTypes';
import { checkIdlePause } from '@/tracker/services/idlePause';
import { hintSignature } from '@/tracker/services/restDone';
import { startRestDone } from '@/tracker/services/restDoneRun';
import { untypedBox } from '@/tracker/services/setTick';
import {
  fillForSet,
  NUMBERS_FAIL_MS,
  RESUME_TAP_WAIT_MS,
  useActiveWorkout,
  waitsForNumbers,
  withReadPrevious,
  type DraftExercise,
  type DraftSet,
} from '@/tracker/store/activeWorkoutStore';
import { useTargets } from '@/tracker/store/targetStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';

useTrackerPrefs.persist?.setOptions?.({ storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });

const START = 1_765_999_000_000;
const PREV = { weightKg: 60, reps: 8, durationSec: 45, distanceM: 400 };
const row = (key: string, over: Partial<DraftSet> = {}): DraftSet =>
  ({ key, weightKg: null, reps: null, done: false, isWarmup: false, setType: 'normal', rpe: null, ...over }) as DraftSet;
const card = (key: string, sets: DraftSet[], logType: LogType = 'weight_reps', over: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `x-${key}`, name: `Move ${key}`, logType, sets, previousSets: sets.map(() => ({ ...PREV })), ...over }) as unknown as DraftExercise;
const goal = (key: string, weightKg: number, reps: number) => [key, { exerciseId: `x-${key}`, weightKg, reps, repsLow: reps, repsHigh: reps, setReps: [reps, reps, reps], reason: '' }] as const;

const st = () => useActiveWorkout.getState();
const setOf = (ex: string, key: string) => st().exercises.find((e) => e.key === ex)?.sets.find((s) => s.key === key);
const fillOf = (ex: string, key: string) => {
  const e = st().exercises.find((x) => x.key === ex) as DraftExercise;
  return fillForSet(e, key, null);
};
const fresh = st();
let clock: FakeClock;
let stopDone: () => void = () => undefined;

async function resume(exercises: DraftExercise[]): Promise<void> {
  h.meta.set('activeWorkoutDraft', JSON.stringify({ startedAt: START, dayType: 'full', planDayId: 'day-1', routineId: 'day-1', workoutName: 'Pull 1', exercises }));
  const done = st().hydrate();
  await clock.settle();
  st().hurryRestore();
  await clock.advance(RESUME_TAP_WAIT_MS);
  await done;
}

beforeEach(() => {
  clock = fakeClock();
  h.meta.clear();
  Object.assign(h, { asks: [], queued: [], done: null, opened: [] });
  useTargets.setState({ sig: null, plus: null, targets: new Map() });
  useTrackerPrefs.setState({ suggestNext: true });
  useActiveWorkout.setState({ ...fresh, active: false, hydrated: false, openingDraft: null, numbersFor: null, exercises: [], startedAt: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  stopDone = startRestDone({ openSet: (...a: unknown[]) => void h.opened.push(a), afterTick: () => undefined } as unknown as Parameters<typeof startRestDone>[0]);
});
afterEach(async () => {
  await clock.advance(NUMBERS_FAIL_MS + 1000);
  stopDone();
  clock.stop();
  vi.restoreAllMocks();
});

describe('while the numbers are read', () => {
  const FIRST: Record<LogType, string> = { weight_reps: 'weight', weighted: 'weight', assisted: 'weight', reps: 'reps', time: 'time', distance: 'distance', time_distance: 'time' };

  it('no kind of set shows a number, and a tick on an empty box saves nothing', async () => {
    await resume(LOG_TYPES.map((t) => card(t, [row(`${t}1`)], t)));
    expect(waitsForNumbers(st())).toBe(true);
    for (const t of LOG_TYPES) {
      expect(fillOf(t, `${t}1`)).toBe(null);
      expect(st().toggleDone(t, `${t}1`, fillOf(t, `${t}1`))).toBe(FIRST[t]);
      expect(st().toggleDone(t, `${t}1`)).toBe(FIRST[t]);
      expect(setOf(t, `${t}1`)).toMatchObject({ done: false, weightKg: null, reps: null });
    }
  });

  it('a weighted or assisted move with only its reps typed stays open: never saved with 0 kg', async () => {
    await resume([card('w', [row('w1', { reps: 8 })], 'weighted'), card('s', [row('s1', { reps: 8 })], 'assisted')]);
    expect(st().toggleDone('w', 'w1', null)).toBe('weight');
    expect(st().toggleDone('s', 's1', null)).toBe('weight');
    expect([setOf('w', 'w1')?.done, setOf('s', 's1')?.done]).toEqual([false, false]);
  });

  it('typed numbers are saved exactly, and a tick can be taken back', async () => {
    await resume([card('a', [row('a1', { weightKg: 62.5, reps: 7 }), row('a2')])]);
    expect(st().toggleDone('a', 'a1', null)).toBe(null);
    expect(setOf('a', 'a1')).toMatchObject({ done: true, weightKg: 62.5, reps: 7 });
    st().toggleDone('a', 'a1', null);
    expect(setOf('a', 'a1')).toMatchObject({ done: false, weightKg: 62.5, reps: 7 });
  });

  it('the idle hour is not counted yet, when the phone holds sets of the closed app', async () => {
    await resume([card('a', [row('a1')])]);
    checkIdlePause(START + 3 * 3600_000);
    expect(st().pausedAt).toBe(null);
    h.queued = [{ workout: START, exKey: 'a', setKey: 'a1', values: '', at: START + 2 * 3600_000, label: null }];
    checkIdlePause(START + 3 * 3600_000, true);
    expect(st().pausedAt).toBe(null);
  });

  it('typed at once after two idle hours: the hours are paused first, not counted as training', async () => {
    await resume([card('a', [row('a1')])]);
    checkIdlePause(START + 2 * 3600_000, true);
    expect(st().pausedAt).not.toBe(null);
    expect(st().pausedAuto).toBe(true);
  });
});

describe('the end of the wait', () => {
  it('the numbers arrive: open boxes get them, sets she touched stay', async () => {
    await resume([card('a', [row('a1', { weightKg: 70, reps: 5 }), row('a2')])]);
    st().toggleDone('a', 'a1', null);
    h.asks.at(-1)?.answer(new Map([goal('a', 65, 9)]));
    await clock.settle();
    expect(st()).toMatchObject({ hydrated: true, numbersFor: null });
    expect(useTargets.getState().targets.get('a')).toMatchObject({ weightKg: 65 });
    expect(setOf('a', 'a1')).toMatchObject({ done: true, weightKg: 70, reps: 5 });
    expect(setOf('a', 'a2')).toMatchObject({ done: false, weightKg: null, reps: null });
    expect(fillOf('a', 'a2')).not.toBe(null);
  });

  it('a card added in the wait gets its own Target before the wait ends', async () => {
    await resume([card('a', [row('a1')])]);
    useActiveWorkout.setState((s) => ({ exercises: [...s.exercises, card('b', [row('b1')])] }));
    h.asks[0].answer(new Map([goal('a', 65, 9)]));
    await clock.settle();
    expect(waitsForNumbers(st())).toBe(true);
    expect(h.asks.at(-1)?.cards.map((c) => c.key)).toEqual(['a', 'b']);
    h.asks.at(-1)?.answer(new Map([goal('a', 65, 9), goal('b', 30, 12)]));
    await clock.settle();
    expect(waitsForNumbers(st())).toBe(false);
    expect([...useTargets.getState().targets.keys()]).toEqual(['a', 'b']);
  });

  it('a failed read ends it with the previous numbers', async () => {
    await resume([card('a', [row('a1')])]);
    h.asks[0].fail();
    await clock.settle();
    expect(st().hydrated).toBe(true);
    expect(fillOf('a', 'a1')).toMatchObject({ weightKg: 60, reps: 8 });
  });

  it('10 s without an answer end it, and a later answer changes nothing', async () => {
    await resume([card('a', [row('a1')])]);
    await clock.advance(NUMBERS_FAIL_MS - RESUME_TAP_WAIT_MS - 1);
    expect(waitsForNumbers(st())).toBe(true);
    await clock.advance(1);
    expect(st()).toMatchObject({ hydrated: true, numbersFor: null });
    const kept = useTargets.getState();
    h.asks[0].answer(new Map([goal('a', 65, 9)]));
    await clock.advance(5000);
    expect(useTargets.getState()).toBe(kept);
    expect(kept.targets.size).toBe(0);
    expect(fillOf('a', 'a1')).toMatchObject({ weightKg: 60, reps: 8 });
  });

  it('suggestions off: no Targets are waited for', async () => {
    useTrackerPrefs.setState({ suggestNext: false });
    await resume([card('a', [row('a1')])]);
    expect(h.asks).toEqual([]);
    expect(st()).toMatchObject({ hydrated: true, numbersFor: null });
    expect(fillOf('a', 'a1')).toMatchObject({ weightKg: 60, reps: 8 });
  });

  it('a Discard in the wait leaves nothing for the next workout', async () => {
    await resume([card('a', [row('a1')])]);
    await st().discard();
    st().startEmpty();
    h.asks[0].answer(new Map([goal('a', 65, 9)]));
    await clock.advance(NUMBERS_FAIL_MS);
    expect(st()).toMatchObject({ active: true, hydrated: true, numbersFor: null, exercises: [] });
  });
});

it('ticks of the closed app and a Done of the watch in the wait are ticked once, after it, with their own numbers', async () => {
  const ex = [card('a', [row('a1'), row('a2'), row('a3')])];
  const shown = hintSignature({ weightKg: 60, reps: 8 } as Parameters<typeof hintSignature>[0]);
  const tap = (setKey: string, at: number) => ({ workout: START, exKey: 'a', setKey, values: shown, at, label: null });
  h.queued = [tap('a1', START + 60_000), tap('a2', START + 200_000)];
  await resume(ex);
  h.done = { ...tap('a3', Date.now()), endsAt: Date.now(), open: false };
  expect(st().exercises[0].sets.map((s) => s.done)).toEqual([false, false, false]);
  await clock.advance(1000);
  h.asks[0].answer(new Map([goal('a', 65, 9)]));
  await clock.settle();
  const sets = st().exercises[0].sets;
  expect(sets.map((s) => [s.done, s.weightKg, s.reps])).toEqual([[true, 60, 8], [true, 60, 8], [true, 60, 8]]);
  expect(sets[0].doneAt).toBe(START + 60_000);
  expect(h.opened).toEqual([]);
});

describe('Finish in the wait', () => {
  /** What Finish saves: the cards at the moment the save starts. */
  const finished = (): { sets: () => boolean[] | null } => {
    let sets: boolean[] | null = null;
    useActiveWorkout.subscribe((s, prev) => {
      if (s.committing && !prev.committing) sets = s.exercises[0].sets.map((x) => x.done);
    });
    return { sets: () => sets };
  };
  const tap = (setKey: string, at: number) => ({ workout: START, exKey: 'a', setKey, values: hintSignature({ weightKg: 60, reps: 8 } as Parameters<typeof hintSignature>[0]), at, label: null });

  it('saves the sets that were ticked while the app was closed', async () => {
    h.queued = [tap('a2', START + 60_000), tap('a3', START + 200_000)];
    await resume([card('a', [row('a1', { done: true, weightKg: 60, reps: 8 }), row('a2'), row('a3')])]);
    const save = finished();
    void st().finish(null).catch(() => null);
    await clock.settle();
    expect(save.sets()).toBe(null);
    h.asks.at(-1)?.answer(new Map([goal('a', 65, 9)]));
    await clock.settle();
    expect(save.sets()).toEqual([true, true, true]);
  });

  it('never waits longer than the numbers do', async () => {
    h.queued = [tap('a2', START + 60_000)];
    await resume([card('a', [row('a1', { done: true, weightKg: 60, reps: 8 }), row('a2')])]);
    const save = finished();
    void st().finish(null).catch(() => null);
    await clock.advance(NUMBERS_FAIL_MS);
    expect(save.sets()).toEqual([true, true]);
  });

  it('discarded in the wait: nothing is saved', async () => {
    await resume([card('a', [row('a1', { done: true, weightKg: 60, reps: 8 })])]);
    const save = finished();
    const end = st().finish(null);
    await st().discard();
    await clock.settle();
    expect(await end).toBe(null);
    expect(save.sets()).toBe(null);
  });
});

describe('the pure parts', () => {
  it('untypedBox names the first empty box of the kind of set', () => {
    const typed = { weightKg: 0, reps: 8, durationSec: 30, distanceM: 100 };
    for (const t of LOG_TYPES) expect(untypedBox(t, row('x', typed))).toBe(null);
    expect(untypedBox('time_distance', row('x', { durationSec: 30 }))).toBe('distance');
    expect(untypedBox('weight_reps', row('x', { weightKg: 60 }))).toBe('reps');
  });

  it('withReadPrevious changes only cards that were read again, without a tick, and still the same', () => {
    const saved = ['a', 'b', 'c', 'd'].map((k) => card(k, [row(`${k}1`)]));
    const read = saved.map((e, i) => (i === 3 ? e : { ...e, previousSets: [{ weightKg: 80, reps: 5 }], prevElsewhere: true as const })) as DraftExercise[];
    const live = [saved[0], { ...saved[1], sets: [row('b1', { done: true, weightKg: 60, reps: 8 })] }, { ...saved[2], exerciseId: 'other' }, saved[3]];
    const next = withReadPrevious(live, saved, read);
    expect(next[0]).toMatchObject({ key: 'a', previousSets: [{ weightKg: 80 }], prevElsewhere: true });
    expect(next.slice(1)).toEqual(live.slice(1));
  });
});

it('the screens and the phone card follow the wait (read as text: no test draws them)', () => {
  const src = (f: string) => readFileSync(resolve(__dirname, '../../src', f), 'utf8').replace(/\r\n/g, '\n');
  expect(src('tracker/services/workoutPresence.ts')).toContain('if (waitsForNumbers(w)) return;');
  expect(src('tracker/services/workoutPresence.ts')).toContain('if ((s.hydrated || waitsForNumbers(s)) && !wasHydrated) {');
  expect(src('app/session/active.tsx')).toContain('if (!numbersWait) void loadTargets(targetQRef.current);');
  expect(src('tracker/components/EntryBar.tsx')).toContain('|| numbersWait) return null;');
  expect(src('tracker/components/ExerciseLogCard.tsx')).toContain('{boxComes ? <Skeleton width="100%" height={70}');
});
