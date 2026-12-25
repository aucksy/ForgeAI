/**
 * R-1164 (openspec watch-first-sets): the way of a set with no numbers on the phone, step by step:
 * phone app -> phone, native part -> watch -> back. The steps stand in `fixtures/first-set-path.json`
 * (design.md section 6); this file makes the steps of the phone app with the real code and compares
 * them, always as parsed JSON. The native part and the watch do the same with the same file
 * (FirstSetPathTest.kt in both).
 */
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What the app handed to the native card: the arguments of showWorkoutCard. */
interface Posted {
  title: string;
  text: string;
  image: string | null;
  done: string | null;
  plan: string | null;
}
const posted: Posted[] = [];

vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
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
// As in restDone.test.ts, but on an Android phone: only there does restCard.ts load its native part.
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

import type { UnitSystem } from '@/lib/units';
import type { LoadMode, LogType } from '@/tracker/engine/logTypes';
import { setInWords, setWordsForm } from '@/tracker/lib/previousSource';
import { liveCardContent, watchEntry, type WatchLines } from '@/tracker/services/liveCard';
import { livePlan, watchWithPlanRest, type LivePlan } from '@/tracker/services/livePlan';
import { parsePendingDone, parseQueuedTicks, peekQueuedTicks, showLiveWorkoutCard } from '@/tracker/services/restCard';
import { watchPatch } from '@/tracker/services/restDone';
import { rowFill, startRestDone } from '@/tracker/services/restDoneRun';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';

// restCard.ts loads its native part with require() inside a function, which vi.mock does not reach
// (as in test/plan/r899-apple-buy.test.ts). Answer that require with a stand-in, for this file only.
// It keeps the one Done that waits and the queue of the closed app, and gives each away once, as the phone does.
let waiting: PathTap | null = null;
let queue: PathQueued[] | null = null;
let heard: ((e: { kind: string }) => void) | null = null;
const native = {
  showWorkoutCard: (title: string, text: string, image: string | null, done: string | null, plan: string | null): boolean => {
    posted.push({ title, text, image, done, plan });
    return true;
  },
  addListener: (_event: string, cb: (e: { kind: string }) => void): { remove: () => void } => {
    heard = cb;
    return {
      remove: () => {
        heard = null;
      },
    };
  },
  peekPendingDone: (): PathTap | null => waiting,
  takePendingDone: (): PathTap | null => {
    const tap = waiting;
    waiting = null;
    return tap;
  },
  takeQueuedTicks: (): string | null => {
    const json = queue && JSON.stringify(queue);
    queue = null;
    return json;
  },
  // R-1175: the same list, only looked at; a set goes when the app has saved it (OfflinePlan.kt `kept`, `forget`).
  peekQueuedTicks: (): string | null => queue && JSON.stringify(queue),
  keepQueuedTick: (tick: string): boolean => {
    const q = JSON.parse(tick) as PathQueued;
    queue = [...(queue ?? []).filter((x) => !sameSet(x, q)), { ...q, byApp: true } as PathQueued];
    return true;
  },
  forgetQueuedTicks: (ticks: string): boolean => {
    const given = JSON.parse(ticks) as PathQueued[];
    const left = (queue ?? []).filter((x) => !given.some((g) => sameSet(g, x) && g.at === x.at));
    queue = left.length > 0 ? left : null;
    return true;
  },
};
const sameSet = (a: PathQueued, b: PathQueued): boolean => a.workout === b.workout && a.exKey === b.exKey && a.setKey === b.setKey;
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: (n: string) => (n === 'ForgeRest' ? native : null) };
  }
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

interface PathInput {
  startedAt: number;
  units: UnitSystem;
  trackRpe: boolean;
  defaultRestSec: number;
  exercises: DraftExercise[];
}
interface PathCard {
  title: string;
  text: string;
  image: string | null;
  /** The row as JSON text, as the native part gets it. */
  done: string;
}
/** The workout item as the watch gets it (WearWire.workoutItem). `eOn` false = no boxes, and then no other `e` key. */
interface PathItem {
  title: string;
  text: string;
  /** The row as JSON text; "" = the watch has nothing to log. */
  done: string;
  set: string;
  last: string;
  goal: string;
  eOn: boolean;
  eWOn?: boolean;
  eROn?: boolean;
  eW?: string;
  eR?: number;
  eUnit?: 'kg' | 'lb';
  eStep?: string;
  eWarm?: boolean;
  eRpe?: boolean;
  eRest?: number;
  eWNeed?: boolean;
}
interface PathRow {
  workout: number;
  exKey: string;
  setKey: string;
  open: boolean;
  values: string | null;
  label: string;
}
/** A Done from the watch. A set with no boxes (a hold) has no `log`. */
interface PathMessage extends PathRow {
  log?: { w?: number; r?: number; rpe?: number; unit: 'kg' | 'lb'; at: number };
}
/** The Done that the phone keeps for the open app (takePendingDone); `log` is JSON text. */
interface PathTap extends PathRow {
  endsAt: number;
  at: number;
  log?: string;
}
/** One set that the phone took while the app was closed (takeQueuedTicks). */
type PathQueued = Omit<PathTap, 'endsAt' | 'open'>;
interface PathState {
  about: string;
  input: PathInput;
  card: PathCard;
  plan?: LivePlan;
  item: PathItem;
  message: PathMessage;
  saved: { exKey: string; setKey: string; weightKg: number | null; reps: number | null; durationSec?: number; rpe: number | null; doneAt: number };
  next?: PathItem;
}
type StateName = 'warmUp' | 'repsOnly' | 'addedWeight' | 'pounds' | 'knownThenNew' | 'repsTyped' | 'otherRoutineMachine' | 'timedHold';
interface PathFile {
  input: PathInput;
  phoneCard: PathCard;
  plan: LivePlan;
  item1: PathItem;
  message1: PathMessage;
  tap1: PathTap;
  queue1: PathQueued[];
  item2: PathItem;
  message2: PathMessage;
  item3: PathItem;
  message3: PathMessage;
  item4: PathItem;
  message4: PathMessage;
  item5: PathItem;
  queueAll: PathQueued[];
  states: Record<StateName, PathState>;
  words:{ type: LogType; mode: LoadMode; form: { w: string | null; bare: string | null }; w: number | null; r: number; unit: 'kg' | 'lb'; out: string }[];
}
const PATH = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/first-set-path.json'), 'utf8')) as PathFile;

/** The row as the live card carries it, with the lines for the watch. */
type PostedRow = PathRow & { watch?: WatchLines };
interface PostedCard {
  title: string;
  text: string;
  image: string | null;
  done: PostedRow | null;
}

/** Post the live card as workoutPresence.ts does; what the native part got, with its JSON read. */
function postCard(input: PathInput): { card: PostedCard; plan: unknown } {
  const w = { startedAt: input.startedAt, exercises: input.exercises };
  const opts = { rpe: input.trackRpe };
  const card = liveCardContent(w, rowFill, input.units, opts);
  const plan = livePlan(w, rowFill, input.units, input.defaultRestSec, () => null, opts);
  const watch = watchWithPlanRest(card.watch ?? null, card.done?.setKey ?? null, plan);
  posted.length = 0;
  expect(showLiveWorkoutCard(card.title, card.text, null, card.done, card.label, plan ? JSON.stringify(plan) : null, null, watch)).toBe(true);
  expect(posted).toHaveLength(1);
  const p = posted[0];
  return { card: { title: p.title, text: p.text, image: p.image, done: JSON.parse(p.done ?? 'null') as PostedRow | null }, plan: JSON.parse(p.plan ?? 'null') };
}

/** Compare every step before the test fails, and print the real JSON of each one that differs. */
function expectSteps(steps: { name: string; got: unknown; want: unknown }[]): void {
  const differ = steps.filter((s) => !isDeepStrictEqual(s.got, s.want));
  for (const s of differ) console.log(`first-set-path.json, step "${s.name}": the real JSON is\n${JSON.stringify(s.got)}\nand the file says\n${JSON.stringify(s.want)}`);
  expect(differ.map((s) => s.name)).toEqual([]);
}

/** The words and the boxes of a card, in the form of the item. The row itself is compared apart (`rowOf`). */
function shownByCard(card: PostedCard): Record<string, unknown> {
  const e = card.done?.watch?.entry;
  return {
    title: card.done ? card.title : '', // the phone sends no title when no set is left
    text: card.text,
    set: card.done?.watch?.set ?? '',
    last: card.done?.watch?.last ?? '',
    goal: card.done?.watch?.goal ?? '',
    boxes: e ? { ...e } : null,
  };
}
function shownByItem(i: PathItem): Record<string, unknown> {
  const boxes = { wOn: i.eWOn, rOn: i.eROn, w: i.eW ? Number(i.eW) : null, r: i.eR === -1 ? null : i.eR, unit: i.eUnit, step: Number(i.eStep), warm: i.eWarm, rpe: i.eRpe, rest: i.eRest, wNeed: i.eWNeed };
  return { title: i.title, text: i.text, set: i.set, last: i.last, goal: i.goal, boxes: i.eOn ? boxes : null };
}
/** The row of a card without the lines for the watch: the `done` of the item. */
function rowOf(card: PostedCard): unknown {
  if (!card.done) return null;
  const { watch: _watch, ...rest } = card.done;
  return rest;
}

/** What the phone keeps of a Done, app open: `at` is the moment of Done; a Done with numbers never opens the app. */
function tapOf(m: PathMessage, at: number): PathTap {
  const { log, ...line } = m;
  return { ...line, open: log ? false : line.open, endsAt: 0, at, ...(log ? { log: JSON.stringify(log) } : {}) };
}
/** The same for the closed app. */
function queuedOf(m: PathMessage, at: number): PathQueued {
  const { endsAt: _endsAt, open: _open, ...entry } = tapOf(m, at);
  return entry;
}
/** `log` read, so that two of them are compared as JSON. */
function withLogRead(x: { log?: string }): unknown {
  return { ...x, log: x.log == null ? null : (JSON.parse(x.log) as unknown) };
}

const HOUR = 60 * 60_000;
const ticks: unknown[][] = [];
const opens: unknown[][] = [];
let stop: () => void = () => undefined;

/** The workout of `input` in the real store, and the app that listens for Done. */
function openApp(input: PathInput): void {
  stop(); // R-1175: the app from before is gone first, or it would see its sets unticked here and tell the phone
  useActiveWorkout.setState({
    hydrated: true,
    active: true,
    startedAt: input.startedAt,
    editingSessionId: null,
    pastLog: false,
    pausedAt: null,
    pausedAuto: false,
    exercises: JSON.parse(JSON.stringify(input.exercises)) as DraftExercise[],
  });
  startApp();
}
function startApp(): void {
  stop();
  stop = startRestDone({ afterTick: (...a) => ticks.push(a), openSet: (...a) => opens.push(a) });
}
/** A Done reaches the phone while the app is open. */
function hear(tap: PathTap): void {
  vi.setSystemTime(tap.at);
  waiting = tap;
  heard?.({ kind: 'done' });
  expect(waiting).toBeNull();
}
const exercisesNow = (): DraftExercise[] => useActiveWorkout.getState().exercises;
const setNow = (setKey: string): DraftSet => {
  const s = exercisesNow().flatMap((e) => e.sets).find((x) => x.key === setKey);
  if (!s) throw new Error(`no set ${setKey}`);
  return s;
};
const doneKeys = (): string[] => exercisesNow().flatMap((e) => e.sets).filter((s) => s.done).map((s) => s.key);
/** The numbers, the effort and the time that the app kept for one set. */
const inStore = (setKey: string): unknown => {
  const s = setNow(setKey);
  return { done: s.done, weightKg: s.weightKg, reps: s.reps, rpe: s.rpe ?? null, doneAt: s.doneAt };
};
/** What the watch sent, as the app must keep it (kg, a set with no weight box keeps 0). */
const sent = (m: PathMessage): unknown => ({ done: true, weightKg: m.log?.w ?? 0, reps: m.log?.r, rpe: m.log?.rpe ?? null, doneAt: m.log?.at });
const cardNow = (input: PathInput): PostedCard => postCard({ ...input, exercises: exercisesNow() }).card;

beforeEach(() => {
  vi.useFakeTimers();
  posted.length = 0;
  ticks.length = 0;
  opens.length = 0;
  waiting = null;
  queue = null;
});
/** The app's save of the workout runs to its end. R-1175: the phone lets a set go after it, not before it. */
const saved = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};
afterEach(async () => {
  stop();
  stop = () => undefined;
  await saved();
  vi.useRealTimers();
});

describe('R-1164: the way of a first-time set, phone app', () => {
  it('phoneCard and plan: the card tells the watch the rest, and the plan goes on to the end', () => {
    const { card, plan } = postCard(PATH.input);
    expectSteps([
      { name: 'phoneCard', got: card, want: { ...PATH.phoneCard, done: JSON.parse(PATH.phoneCard.done) as unknown } },
      { name: 'plan', got: plan, want: PATH.plan },
    ]);
  });

  // The phone's native part fills the form with the numbers from the watch (OfflinePlan.words, the same lines).
  it('words: the form filled with the numbers says what the app says for that set', () => {
    expect(PATH.words.length).toBeGreaterThan(0);
    expectSteps(
      PATH.words.flatMap((x) => {
        const name = `words ${x.type} ${x.mode} ${x.w ?? 'no weight'} x ${x.r} ${x.unit}`;
        const units: UnitSystem = x.unit === 'lb' ? 'imperial' : 'metric';
        const form = setWordsForm(x.type, units, x.mode);
        const text = (x.w ?? 0) > 0 || form.bare == null ? form.w : form.bare;
        const filled = text
          ?.replace('{w}', String(x.w))
          .replace('{reps}', `${x.r} ${x.r === 1 ? 'rep' : 'reps'}`)
          .replace('{r}', String(x.r));
        // The weight as the app keeps it: in kg, by the rule for a set from the watch.
        const kept = watchPatch({ w: x.w, r: x.r, rpe: null, unit: x.unit }, x.type);
        return [
          { name: `${name}: form`, got: form, want: x.form },
          { name: `${name}: filled`, got: filled, want: x.out },
          { name: `${name}: setInWords`, got: setInWords({ weightKg: kept.weightKg ?? 0, reps: x.r }, x.type, units, x.mode), want: x.out },
        ];
      }),
    );
  });
});

const MESSAGES = [PATH.message1, PATH.message2, PATH.message3, PATH.message4];
const atOf = (m: PathMessage): number => m.log?.at ?? 0;

describe('R-1164: the path file agrees with itself, so that each side reads what the other one wrote', () => {
  it('item1 is the row of the phone card; tap1, queue1 and queueAll are the messages of the watch', () => {
    const { card } = postCard(PATH.input);
    expectSteps([
      { name: 'item1: the words and the boxes', got: shownByItem(PATH.item1), want: shownByCard(card) },
      { name: 'item1: the row', got: JSON.parse(PATH.item1.done), want: rowOf(card) },
      { name: 'tap1', got: withLogRead(PATH.tap1), want: withLogRead(tapOf(PATH.message1, atOf(PATH.message1))) },
      { name: 'queue1', got: PATH.queue1.map(withLogRead), want: [withLogRead(queuedOf(PATH.message1, atOf(PATH.message1)))] },
      { name: 'queueAll', got: PATH.queueAll.map(withLogRead), want: MESSAGES.map((m) => withLogRead(queuedOf(m, atOf(m)))) },
    ]);
  });
});

describe('R-1164: the phone app is open', () => {
  it('F1, tap1: set 1 has 60 kg, 8 reps and effort 8, the rest starts at the time of Done, and set 2 shows 60 and 8, not ticked', () => {
    openApp(PATH.input);
    expect(parsePendingDone(PATH.tap1)).toEqual({ ...PATH.tap1, log: PATH.message1.log });
    hear(PATH.tap1);
    expect(inStore('b1')).toEqual({ done: true, weightKg: 60, reps: 8, rpe: 8, doneAt: 1764400120000 });
    expect(ticks).toEqual([['bench', 'b1', 1764400120000]]);
    expect(opens).toEqual([]);
    expect(doneKeys()).toEqual(['b1']);
    expect(rowFill(exercisesNow()[0], 'b2')).toMatchObject({ weightKg: 60, reps: 8 });
    expect(setNow('b2')).toMatchObject({ weightKg: null, reps: null, done: false }); // only a hint
    const card = cardNow(PATH.input);
    expect(card.done).toMatchObject({ setKey: 'b2', open: false, values: '60|8||' });
    expectSteps([{ name: 'item2, app open', got: shownByCard(card), want: shownByItem(PATH.item2) }]);
  });

  it('F17: a second Done for set 1 with 62.5 kg changes nothing, and set 2 still shows 60 and 8', () => {
    openApp(PATH.input);
    hear(PATH.tap1);
    const before = JSON.stringify(exercisesNow());
    const at = PATH.tap1.at + 60_000;
    hear({ ...PATH.tap1, at, log: JSON.stringify({ w: 62.5, r: 8, rpe: 9, unit: 'kg', at }) });
    expect(JSON.stringify(exercisesNow())).toBe(before);
    expect(ticks).toHaveLength(1); // no second rest
    expect(opens).toEqual([]);
    const bench = exercisesNow()[0];
    expect(watchEntry(bench, setNow('b2'), rowFill(bench, 'b2'), 'metric', { rpe: true })).toMatchObject({ w: 60, r: 8 });
    expectSteps([{ name: 'item2 after the second Done', got: shownByCard(cardNow(PATH.input)), want: shownByItem(PATH.item2) }]);
  });

  it('message1 to message4: each set is saved once, and the watch gets the words and the boxes of item2 to item5', () => {
    openApp(PATH.input);
    const items = [PATH.item2, PATH.item3, PATH.item4];
    const steps: { name: string; got: unknown; want: unknown }[] = [];
    MESSAGES.forEach((m, i) => {
      hear(tapOf(m, atOf(m)));
      steps.push({ name: `message${i + 1}, saved`, got: inStore(m.setKey), want: sent(m) });
      steps.push({ name: `message${i + 1}, no other set is ticked`, got: doneKeys(), want: MESSAGES.slice(0, i + 1).map((x) => x.setKey) });
      const card = cardNow(PATH.input);
      if (i < items.length) steps.push({ name: `item${i + 2}, app open`, got: shownByCard(card), want: shownByItem(items[i]) });
      else steps.push({ name: 'item5, app open', got: { row: rowOf(card), text: card.text }, want: { row: null, text: PATH.item5.text } });
    });
    expectSteps(steps);
    expect(ticks).toEqual(MESSAGES.map((m) => [m.exKey, m.setKey, atOf(m)]));
    expect(opens).toEqual([]);
  });
});

describe('R-1164: the phone app was closed', () => {
  it('queue1: set 1 is saved with its numbers and its own time, and sets 2 and 3 stay open', async () => {
    vi.setSystemTime(PATH.queue1[0].at + HOUR);
    queue = PATH.queue1;
    openApp(PATH.input);
    await saved();
    expect(queue).toBeNull();
    expect(inStore('b1')).toEqual(sent(PATH.message1));
    expect(doneKeys()).toEqual(['b1']);
    expect(ticks).toEqual([]);
    expect(opens).toEqual([]);
    expectSteps([{ name: 'item2 when the app is open again', got: shownByCard(cardNow(PATH.input)), want: shownByItem(PATH.item2) }]);
  });

  it('F10: two sets, and he opens the app an hour later: set 3 is open, and no rest starts', () => {
    const two = PATH.queueAll.slice(0, 2);
    vi.setSystemTime(two[1].at + HOUR);
    queue = two;
    openApp(PATH.input);
    expect(inStore('b1')).toEqual({ done: true, weightKg: 60, reps: 8, rpe: 8, doneAt: 1764400120000 });
    expect(inStore('b2')).toEqual({ done: true, weightKg: 62.5, reps: 8, rpe: 8, doneAt: 1764400260000 });
    expect(setNow('b3')).toMatchObject({ done: false, weightKg: null, reps: null });
    expect(doneKeys()).toEqual(['b1', 'b2']);
    expect(ticks).toEqual([]);
  });

  // ClosedAppDoneTest.kt (F15) proves the phone's part: a plan that names the set again lets a new Done for it count.
  it('F15: he unticks set 1 on the phone and closes the app; the plan names it again, and his new Done is saved with the new numbers', async () => {
    vi.setSystemTime(PATH.queue1[0].at + 60_000);
    queue = PATH.queue1;
    openApp(PATH.input);
    await saved();
    expect(queue).toBeNull();
    expect(inStore('b1')).toEqual(sent(PATH.message1));

    useActiveWorkout.getState().toggleDone('bench', 'b1');
    await saved();
    expect(doneKeys()).toEqual([]);
    const { card, plan } = postCard({ ...PATH.input, exercises: exercisesNow() });
    expect(card.done?.setKey).toBe('b1');
    expect((plan as LivePlan).steps[0].setKey).toBe('b1');

    const at = PATH.queue1[0].at + 5 * 60_000;
    const left = exercisesNow();
    vi.setSystemTime(at + HOUR);
    queue = [queuedOf({ ...PATH.message1, log: { w: 65, r: 5, rpe: 9, unit: 'kg', at } }, at)];
    openApp({ ...PATH.input, exercises: left });
    await saved();
    expect(queue).toBeNull();
    expect(inStore('b1')).toEqual({ done: true, weightKg: 65, reps: 5, rpe: 9, doneAt: at });
    expect(doneKeys()).toEqual(['b1']);
    expect(ticks).toEqual([]);
    expect(opens).toEqual([]);
  });

  it('queueAll: four sets, each with its own numbers and its own time, in order; a second read changes nothing', async () => {
    vi.setSystemTime(PATH.queueAll[3].at + HOUR);
    expect(parseQueuedTicks(JSON.stringify(PATH.queueAll))).toEqual(PATH.queueAll.map((q, i) => ({ ...q, log: { w: null, ...MESSAGES[i].log } })));
    queue = PATH.queueAll;
    openApp(PATH.input);
    expectSteps(MESSAGES.map((m) => ({ name: `queueAll, ${m.setKey}`, got: inStore(m.setKey), want: sent(m) })));
    // As plain numbers too, so that a wrong value in the path file cannot hide behind itself.
    expect(['b1', 'b2', 'b3', 'p1'].map((k) => [setNow(k).weightKg, setNow(k).reps, setNow(k).doneAt])).toEqual([
      [60, 8, 1764400120000],
      [62.5, 8, 1764400260000],
      [62.5, 6, 1764400400000],
      [0, 12, 1764400540000],
    ]);
    expect(ticks).toEqual([]); // the phone started these rests itself
    expect(opens).toEqual([]);
    const after = JSON.stringify(exercisesNow());
    await saved();
    expect(queue).toBeNull();
    startApp(); // the app looks again: the phone let its sets go
    expect(JSON.stringify(exercisesNow())).toBe(after);
    queue = PATH.queueAll; // and the same queue once more
    startApp();
    await saved();
    expect(queue).toBeNull();
    expect(JSON.stringify(exercisesNow())).toBe(after);
    expect(ticks).toEqual([]);
    expect(opens).toEqual([]);
  });

  it('R-1175: a Done with no effort reaches the phone with no empty effort field, and comes back as the same set, marked as the one of the app', async () => {
    const at = PATH.message1.log?.at ?? 0;
    openApp(PATH.input);
    hear(tapOf({ ...PATH.message1, log: { w: 60, r: 8, unit: 'kg', at } }, at));
    expect(queue).toHaveLength(1);
    expect(JSON.parse(queue?.[0].log ?? 'null')).toEqual({ w: 60, r: 8, unit: 'kg', at }); // the phone would read an empty field as a number
    const { exKey, setKey, label } = PATH.message1;
    expect(peekQueuedTicks()).toEqual([
      { workout: PATH.input.startedAt, exKey, setKey, at, label, values: '60|8||', log: { w: 60, r: 8, rpe: null, unit: 'kg', at }, byApp: true },
    ]);
    await saved();
    expect(peekQueuedTicks()).toEqual([]);
  });
});

describe('R-1164: the other user states, from the phone card to the saved set', () => {
  const NAMES: StateName[] = ['warmUp', 'repsOnly', 'addedWeight', 'pounds', 'knownThenNew', 'repsTyped', 'otherRoutineMachine', 'timedHold'];

  it('no state of the path file is left out', () => {
    expect(Object.keys(PATH.states).sort()).toEqual([...NAMES].sort());
  });

  /** Card, plan, item, the set saved with the app open and with the app closed, and the next item. */
  function walk(name: StateName): void {
    const s = PATH.states[name];
    const { card, plan } = postCard(s.input);
    const steps: { name: string; got: unknown; want: unknown }[] = [
      { name: `${name}.card`, got: card, want: { ...s.card, done: JSON.parse(s.card.done) as unknown } },
      { name: `${name}.item: the words and the boxes`, got: shownByItem(s.item), want: shownByCard(card) },
      { name: `${name}.item: the row`, got: JSON.parse(s.item.done), want: rowOf(card) },
    ];
    if (s.plan) steps.push({ name: `${name}.plan`, got: plan, want: s.plan });
    const { exKey, setKey, doneAt } = s.saved;
    for (const app of ['open', 'closed']) {
      ticks.length = 0;
      if (app === 'open') {
        openApp(s.input);
        hear(tapOf(s.message, doneAt));
      } else {
        vi.setSystemTime(doneAt + HOUR);
        queue = [queuedOf(s.message, doneAt)];
        openApp(s.input);
      }
      const row = setNow(setKey);
      const got: Record<string, unknown> = { exKey, setKey, weightKg: row.weightKg, reps: row.reps, rpe: row.rpe ?? null, doneAt: row.doneAt };
      if (s.saved.durationSec != null) got.durationSec = row.durationSec;
      steps.push({ name: `${name}.saved, app ${app}`, got, want: s.saved });
      steps.push({ name: `${name}, app ${app}: only this set is ticked`, got: doneKeys(), want: [setKey] });
      // The rest starts at the time of Done; the closed app starts none. A message with no `log` carries no time of its own.
      steps.push({ name: `${name}, app ${app}: the rest`, got: ticks.map((t) => [t[0], t[1], t[2] ?? null]), want: app === 'open' ? [[exKey, setKey, s.message.log?.at ?? null]] : [] });
      if (s.next) {
        const next = cardNow(s.input);
        steps.push({ name: `${name}.next, app ${app}`, got: shownByCard(next), want: shownByItem(s.next) });
        steps.push({ name: `${name}.next, app ${app}: the row`, got: rowOf(next), want: JSON.parse(s.next.done) });
      }
    }
    expectSteps(steps);
    expect(opens).toEqual([]);
  }

  it('F4: a warm-up 20 x 10 has no effort question, and the first working set stays empty', () => walk('warmUp'));
  it('F5: only a reps box', () => walk('repsOnly'));
  it('F5: added weight with an empty weight is saved, and no weight is made up', () => walk('addedWeight'));

  it('F5: an assisted set with an empty weight is saved in the same way', () => {
    const s = PATH.states.addedWeight;
    openApp({ ...s.input, exercises: s.input.exercises.map((e) => ({ ...e, logType: 'assisted' as const })) });
    expect(cardNow(s.input).done?.watch?.entry).toMatchObject({ wOn: true, rOn: true, w: null, r: null, wNeed: false });
    hear(tapOf(s.message, s.saved.doneAt));
    expect(inStore('u1')).toEqual({ done: true, weightKg: 0, reps: 8, rpe: 8, doneAt: s.saved.doneAt });
    expect(opens).toEqual([]);
  });

  it('F6: 135 lb x 5 is stored as 61.235 kg and shown as 135 lb', () => {
    walk('pounds');
    const bench = exercisesNow()[0];
    expect(watchEntry(bench, setNow('b1'), null, 'imperial')).toMatchObject({ w: 135, r: 5, unit: 'lb' });
    expect(setInWords({ weightKg: 61.235, reps: 5 }, 'weight_reps', 'imperial', 'one')).toBe('135 lb × 5');
    expect(cardNow(PATH.states.pounds.input).text).toBe('Set 2 of 2 · 135 lb × 5');
  });

  it('F3: a member with 500 workouts: the known exercise shows its numbers, and the new one behind it starts empty', () => walk('knownThenNew'));
  it('8 reps typed on the phone and no weight: saved when he sets the weight on the watch', () => walk('repsTyped'));

  it('8 reps typed on the phone, and a Done without a weight: nothing is ticked, the app opens the set and asks for the weight', () => {
    const s = PATH.states.repsTyped;
    const at = s.saved.doneAt;
    const noWeight: PathMessage = { ...s.message, log: { r: 8, rpe: 8, unit: 'kg', at } };
    openApp(s.input);
    hear(tapOf(noWeight, at));
    expect(opens).toEqual([['bench', 'b1', 'weight']]);
    vi.setSystemTime(at + HOUR);
    queue = [queuedOf(noWeight, at)];
    openApp(s.input);
    expect(opens).toEqual([['bench', 'b1', 'weight'], ['bench', 'b1', 'weight']]);
    expect(doneKeys()).toEqual([]);
    expect(setNow('b1').weightKg).toBeNull();
    expect(ticks).toEqual([]);
  });

  it('a machine from another routine that has no weight for this member: both boxes empty, then saved', () => walk('otherRoutineMachine'));
  it('F7: a hold of 60 s with its own time is logged as today', () => walk('timedHold'));
});
