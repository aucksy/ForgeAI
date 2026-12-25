/**
 * R-1166 (openspec apple-watch-foundation, design.md 2 and 3): the app's side of the link with the Apple Watch.
 *
 *   out  each change of the workout, the rest, the Targets, the settings or the plan goes to the watch as one message
 *        (`phoneState`); the native engine limits how often it is really sent
 *   in   each set of the watch is ticked in the workout it was logged for, one time, and only then answered
 *
 *   rest (R-1167) −15s, +15s and the orange line of the watch change the rest timer, after the sets of the same message
 *
 * NEVER LOST, NEVER TWICE. A tick in memory is no proof: a failed save leaves it on the screen only. So a set gets its
 * answer only after the saved workout was read back from the database and its row equals the row on the screen; the same
 * job then writes the set's id. Until then the set stays in the native inbox and on the watch, and is tried again.
 *
 * Started once by WorkoutPresenceHost. Android, an iPad, and an iPhone build without the link: nothing runs. While Apple
 * says that no watch app is installed, nothing is sent and no rows are noted; a set that waits is handled all the same.
 */
import { AppState } from 'react-native';

import { getMeta } from '@/db';
import { enqueueWrite, onWriteDone } from '@/db/writeQueue';
import { displayUnits } from '@/lib/units';
import { watchLockMove } from '@/plan/memberPlan';
import { memberAccessNow, useMemberPlan } from '@/plan/memberPlanStore';
import { WATCH_LOCKED } from '@/plan/planWords';
import { useSettings } from '@/store/settingsStore';
import { appliedBrand, appliedBrandPalette } from '@/theme/brandTokens';

import { isCorrecting, useActiveWorkout, type ActiveWorkoutState, type DraftExercise, type DraftSet } from '../../store/activeWorkoutStore';
import { useRestAlertPrefs } from '../../store/restAlertPrefsStore';
import { useRestTimer } from '../../store/restTimerStore';
import { useTargets } from '../../store/targetStore';
import { useTrackerPrefs } from '../../store/trackerPrefsStore';
import { watchAccent } from '../restCard';
import { WATCH_AT_MAX_MS } from '../restDone';
import { rowCarry, rowFill, tickFromWatch } from '../restDoneRun';
import { ongoingText, workoutJustSaved } from '../workoutPresence';
import { appleWatchLinkOn, appleWatchRestAsk, noAppleWatchApp, onAppleWatchSets, publishToAppleWatch, settleWatchSet, waitingWatchSets } from './appleWatchNative';
import type { LinkEnded, RestAsk, SetAnswer, WatchSet } from './linkTypes';
import { phoneState } from './phoneState';
import { isSameRest, restFromWatch } from './restFromWatch';
import { watchSetOutcome, type LinkWorkoutState, type SetNumbers, type WatchSetStep } from './watchSetOutcome';
import {
  deleteOld,
  DRAFT_KEY,
  dropNote,
  findHandled,
  initWatchLinkSchema,
  lineOf,
  noteWorkout,
  readWorkoutState,
  writeHandled,
  type SavedWorkout,
} from './watchSetsRepo';

export interface AppleWatchLinkDeps {
  /** What follows a tick (record alert, rest, superset hand-off): `tickFollowUp.afterTick`. */
  afterTick: (exKey: string, setKey: string, watchAt?: number, rest?: 'leave' | 'stop') => void;
  /** The rest of a ticked set runs again until `endsAt`: `tickFollowUp.restartRest`. */
  restartRest: (exKey: string, setKey: string, startedAt: number, endsAt: number) => void;
}

type TickStep = Extract<WatchSetStep, { do: 'tick' }>;

/** What one look at a set came to. `wait`: no answer; the set is tried again when something changes. */
type Outcome = 'answered' | 'wait';

/**
 * The sets this run of the app has ticked and not answered yet. Such a set is never judged again: when its save failed
 * and the member then unticked the row, the rule would tick it a second time. Kept when the link is started again.
 */
const ticked = new Map<string, SetAnswer>();
/** Sets whose tick did nothing although the rule said it would: not tried again in this run, so nothing goes round. */
const stuck = new Set<string>();
/** The rest buttons that have counted. The watch repeats its newest one, also after the link is started again. */
const usedAsks = new Set<string>();
/** The newest of them: each message tells it to the watch, which then forgets the button. */
let heardAsk: string | null = null;

/** Our own write jobs that `onWriteDone` has not told yet: they never start a new look at the sets. */
let ownDone = 0;
function ownWrite<T>(fn: () => Promise<T>): Promise<T> {
  return enqueueWrite(async () => {
    const r = await fn();
    ownDone += 1; // only on success: a failed job tells "failed", not "done"
    return r;
  });
}

const liveWorkout = (s: ActiveWorkoutState): boolean => s.active && s.startedAt != null && !isCorrecting(s);

/** The ticked sets of the open workout with their Done times; null = no workout is open. */
function tickedSets(s: ActiveWorkoutState): { exKey: string; setKey: string; at: number }[] | null {
  if (!liveWorkout(s)) return null;
  return s.exercises.flatMap((e) => e.sets.flatMap((x) => (x.done && x.doneAt != null ? [{ exKey: e.key, setKey: x.key, at: x.doneAt }] : [])));
}

/** Is this the workout that is open now, and not being finished? */
const isOpen = (s: ActiveWorkoutState, workout: number): boolean => liveWorkout(s) && s.startedAt === workout && !s.committing;

function rowIn(exercises: readonly DraftExercise[], set: WatchSet): DraftSet | null {
  return exercises.find((e) => e?.key === set.exKey)?.sets?.find((s) => s?.key === set.setKey) ?? null;
}

/** Does the saved row hold exactly what the row on the screen holds (also: is it gone in both)? */
function sameRow(a: DraftSet | null, b: DraftSet | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.done === b.done &&
    (a.doneAt ?? null) === (b.doneAt ?? null) &&
    (a.weightKg ?? null) === (b.weightKg ?? null) &&
    (a.reps ?? null) === (b.reps ?? null) &&
    (a.durationSec ?? null) === (b.durationSec ?? null) &&
    (a.distanceM ?? null) === (b.distanceM ?? null)
  );
}

/** The stores that are saved on the phone and read back at start (R-1161: never send a default for a saved choice). */
const SAVED_STORES = [useRestAlertPrefs, useTrackerPrefs, useSettings, useMemberPlan] as const;

/** After an error nothing else may wake a waiting set: look again after this long. */
export const RETRY_MS = 15_000;

let started = false;

/** Start the link. Returns the stop function. */
export function startAppleWatchLink(deps: AppleWatchLinkDeps): () => void {
  if (started || !appleWatchLinkOn()) return () => undefined;
  started = true;
  ownDone = 0;
  let stopped = false;

  // ---------------------------------------------------------------- out: the phone's state

  let ended: LinkEnded | null = null;
  let lastLock: 'locked' | 'open' | null = null;

  /** `always`: also when Apple says that there is no watch app. */
  const sendState = (always: boolean): void => {
    const w = useActiveWorkout.getState();
    // Before the saved workout and the saved choices are read back, "no workout" and the defaults are not known to be true.
    if (stopped || !w.hydrated || !SAVED_STORES.every((s) => s.persist.hasHydrated())) return;
    try {
      // A lock never lands in the middle of an open workout (R-721). Followed also while nothing is sent.
      const move = watchLockMove(!memberAccessNow().all, lastLock, w.active || !w.hydrated);
      if (move) lastLock = move === 'lock' ? 'locked' : 'open';
      if (!always && noAppleWatchApp()) return;
      const units = displayUnits();
      const prefs = useRestAlertPrefs.getState();
      const r = useRestTimer.getState();
      publishToAppleWatch(
        phoneState({
          settings: {
            ringThroughDnd: prefs.ringThroughDnd,
            openOnWatch: prefs.watchOpen,
            accent: watchAccent(appliedBrand(), appliedBrandPalette()) ?? '',
            askEffort: useTrackerPrefs.getState().advancedSets,
          },
          units,
          lock: lastLock === 'locked' ? WATCH_LOCKED : null,
          workout:
            liveWorkout(w) && w.startedAt != null
              ? { startedAt: w.startedAt, exercises: w.exercises, workoutName: w.workoutName, pausedAt: w.pausedAt }
              : null,
          text: ongoingText(w.exercises, null),
          ended,
          rest: { endsAt: r.endsAt, startedAt: r.startedAt, durationSec: r.durationSec, nextLabel: r.nextLabel },
          restHeard: heardAsk,
          defaultRestSec: r.defaultSec,
          fillFor: rowFill,
          carry: rowCarry,
        }),
      );
    } catch (e) {
      console.warn('[ForgeErr] the workout was not handed to the Apple Watch', e);
    }
  };
  /** A rest button is at work: its steps in the timer go out as one message, never "heard, and no rest" in between. */
  let settling = false;
  const publish = (): void => {
    if (!settling) sendState(false);
  };

  // ---------------------------------------------------------------- the note of the rows, for a set after Finish

  let notedRows: readonly DraftExercise[] | null = null;
  let notedText = '';
  /** The newest rows that still go into the database; one job takes the newest. `line` null: the note is deleted. */
  let toNote: { workout: number; line: ReturnType<typeof lineOf> | null } | null = null;

  const forgetNoted = (): void => {
    notedRows = null;
    notedText = '';
  };

  /** Inside each job first. After an erase or the demo the tables are empty again, so the rows must be noted again too. */
  const prepare = async (): Promise<void> => {
    if (await initWatchLinkSchema()) forgetNoted();
  };

  const note = (): void => {
    const w = useActiveWorkout.getState();
    // While Finish is saving, a change is not in the finished workout; when Finish fails, the next change brings it here.
    if (!liveWorkout(w) || w.startedAt == null || w.committing || w.exercises === notedRows) return;
    // No watch app: one time per workout the old note goes, because an old "ticked" would be a false proof after Finish.
    // `notedRows` stays empty, so the rows are noted as soon as there is a watch app.
    const none = noAppleWatchApp();
    notedRows = none ? null : w.exercises;
    const line = none ? null : lineOf(w.exercises);
    const text = JSON.stringify([w.startedAt, line]);
    if (text === notedText) return;
    notedText = text;
    const queued = toNote != null;
    toNote = { workout: w.startedAt, line };
    // The job stands in the queue now, so it runs before Finish's own job.
    if (queued) return;
    void ownWrite(async () => {
      const now = toNote;
      toNote = null;
      if (!now) return;
      await prepare();
      const { workout, line: rows } = now;
      if (!rows) return dropNote(workout);
      // Only a workout the database holds: during an erase the store still has the old one for a while. A new workout's
      // first save comes just after this job; its next change is noted.
      if ((await readWorkoutState(workout)).kind !== 'draft') return forgetNoted();
      await noteWorkout({ workout, line: rows, at: Date.now() });
    }).catch((e: unknown) => {
      // The next change of the workout tries again.
      forgetNoted();
      console.warn('[ForgeErr] the rows of the workout were not noted for late Apple Watch sets', e);
    });
  };

  // ---------------------------------------------------------------- in: the sets of the watch

  let busy = false;
  let again = false;
  /** A set waits because the saved workout did not hold its row yet, and what was saved then. */
  let unsaved = false;
  let savedThen: string | null = null;
  /** A set waits after an error (a failed read, write or answer): only then the clock looks again. */
  let failed = false;
  let retry: ReturnType<typeof setTimeout> | null = null;

  const stopRetry = (): void => {
    if (retry) clearTimeout(retry);
    retry = null;
  };
  const retryLater = (): void => {
    stopRetry();
    if (stopped) return;
    retry = setTimeout(() => {
      retry = null;
      handle();
    }, RETRY_MS);
  };

  /** May a set touch the workout now? Not while the app starts, saves a Finish, or corrects an old workout. */
  const ready = (): boolean => {
    const w = useActiveWorkout.getState();
    // The member's unit too: the line after a tick is written in it.
    return !stopped && useSettings.persist.hasHydrated() && w.hydrated && !w.committing && !isCorrecting(w);
  };

  /**
   * Where the set's workout stands. Open = open in the app AND the saved open workout of the database. With only one of
   * the two the set waits: open in the app only = its first save is still on its way, or the database was just emptied
   * (an erase, the demo) and a tick would bring the old workout back.
   */
  const stateOf = (workout: number, saved: SavedWorkout): LinkWorkoutState => {
    const w = useActiveWorkout.getState();
    if (isOpen(w, workout)) return saved.kind === 'draft' ? { kind: 'open', workout: w } : { kind: 'unknown' };
    // A saved open workout that is not open in the app: it could not be read back. Nobody may say that it is gone.
    return saved.kind === 'draft' ? { kind: 'unknown' } : saved;
  };

  /** Would the rule tick this waiting set as the workout is now? Never one that this run has ticked already. */
  const wouldTick = (o: WatchSet): boolean =>
    !ticked.has(o.id) && !stuck.has(o.id) && watchSetOutcome(o, { kind: 'open', workout: useActiveWorkout.getState() }, null, Date.now()).do === 'tick';

  /** The rest after a late set: a newer set or a newer rest is never touched. */
  const restAfter = (set: WatchSet, at: number, waiting: readonly WatchSet[]): 'leave' | 'stop' | undefined => {
    const r = useRestTimer.getState();
    const newerTick = useActiveWorkout.getState().exercises.some((e) => e.sets.some((s) => s.done && s.doneAt != null && s.doneAt > at));
    // Running, or over with its "over" count still on the screen.
    const newerRest = (r.endsAt != null || r.overFrom != null) && r.startedAt != null && r.startedAt > at;
    // Several sets together: only the newest that is still ticked may start a rest. One for this same row never is.
    const sameRowAs = (o: WatchSet): boolean => o.exKey === set.exKey && o.setKey === set.setKey;
    const newerWaits = waiting.some((o) => o.id !== set.id && o.workout === set.workout && o.at > set.at && !sameRowAs(o) && wouldTick(o));
    if (newerTick || newerRest || newerWaits) return 'leave';
    return Date.now() - at > WATCH_AT_MAX_MS ? 'stop' : undefined;
  };

  /** Tick the row with the set's own numbers, at its Done time. All in one go: nothing may come between rule and tick. */
  const tick = (set: WatchSet, step: TickStep, waiting: readonly WatchSet[]): boolean => {
    const { exKey, setKey, fill, log, patch, rpe, at } = step;
    const rest = restAfter(set, at, waiting);
    const over = useRestTimer.getState().overFrom;
    ticked.set(set.id, step.answer);
    try {
      const w = useActiveWorkout.getState();
      if (Object.keys(patch).length > 0) w.updateSet(exKey, setKey, patch, at);
      if (log) tickFromWatch(exKey, setKey, log, fill, at);
      else {
        if (rpe != null) w.setRpe(exKey, setKey, rpe);
        w.toggleDone(exKey, setKey, fill, at);
      }
    } catch (e) {
      console.warn('[ForgeErr] something failed while an Apple Watch set was ticked', e);
    }
    if (rowIn(useActiveWorkout.getState().exercises, set)?.done !== true) {
      ticked.delete(set.id);
      stuck.add(set.id);
      console.warn('[ForgeErr] an Apple Watch set was not ticked; it waits until the app starts again');
      return false;
    }
    try {
      deps.afterTick(exKey, setKey, at, rest);
      // The tick itself cleared the "over" count of a rest that is not this set's.
      if (rest === 'leave') {
        if (useRestTimer.getState().overFrom !== over) useRestTimer.setState({ overFrom: over });
        // It also linked the next rest to this set: one he starts by button now is his own. Never a rest that runs.
        const src = useRestTimer.getState().source;
        if (src?.exKey !== exKey || src.setKey !== setKey) useRestTimer.getState().cancelIfStartedBy(exKey, setKey);
      }
    } catch (e) {
      console.warn('[ForgeErr] the rest or record after an Apple Watch set failed; the set is ticked', e);
    }
    return true;
  };

  /**
   * The answer is in the database: the watch gets the newest rows first, then the answer. Always: the set shows that there
   * is a watch app. The label is the set's own, because the database may hold only the id (`writeHandled`).
   */
  const settle = async (set: WatchSet, answer: SetAnswer): Promise<Outcome> => {
    sendState(true);
    await settleWatchSet({ ...answer, label: answer.label || set.label });
    return 'answered';
  };

  const store = async (set: WatchSet, answer: SetAnswer, sessionId: string | null, phone: SetNumbers | null): Promise<SetAnswer> => {
    await writeHandled({ set, answer, sessionId, phone, handledAt: Date.now() });
    return (await findHandled(set.id)) ?? answer; // the first answer of an id stands
  };

  /**
   * The read-back, and the id in the same job. `mine`: the answer of a set this run has ticked; null: the row was ticked
   * on the phone (`already`, `differs`).
   */
  const confirm = async (set: WatchSet, mine: SetAnswer | null): Promise<Outcome> => {
    const r = await ownWrite(async (): Promise<SetAnswer | 'wait'> => {
      await prepare();
      const saved = await readWorkoutState(set.workout);
      if (saved.kind === 'unknown') failed = true;
      const raw = await getMeta(DRAFT_KEY);
      const w = useActiveWorkout.getState();
      const open = isOpen(w, set.workout);
      if (open) {
        const same = saved.kind === 'draft' && sameRow(rowIn(saved.exercises, set), rowIn(w.exercises, set));
        if (!same) {
          // Set here, inside the job: the save that brings the row may be the very next one in the queue.
          unsaved = true;
          savedThen = raw;
          return 'wait';
        }
        // Also when the member has unticked or removed the row since: the set was saved, the change is the member's.
        if (mine) return store(set, mine, null, null);
        const step = watchSetOutcome(set, { kind: 'open', workout: w }, null, Date.now());
        // The row changed since it was judged: judge again.
        if (step.do !== 'answer' || (step.answer.a !== 'already' && step.answer.a !== 'differs')) {
          again = true;
          return 'wait';
        }
        return store(set, step.answer, null, step.phone);
      }
      // The workout ended between the tick and this read.
      if (mine && saved.kind === 'finished') return store(set, mine, saved.sessionId, null);
      if (mine && saved.kind === 'none' && ready()) return store(set, { ...mine, a: 'noWorkout' }, null, null);
      if (!mine) again = true;
      return 'wait';
    });
    if (r === 'wait') return 'wait';
    ticked.delete(set.id);
    return settle(set, r);
  };

  const handleOne = async (set: WatchSet, waiting: readonly WatchSet[]): Promise<Outcome> => {
    const mine = ticked.get(set.id);
    if (mine) return confirm(set, mine);
    const read = await ownWrite(async () => {
      await prepare();
      const handled = await findHandled(set.id);
      if (handled) return { handled, saved: null };
      const saved = await readWorkoutState(set.workout);
      if (saved.kind === 'unknown') failed = true;
      if (saved.kind !== 'draft' && isOpen(useActiveWorkout.getState(), set.workout)) {
        // Open in the app, not in the database (`stateOf`): look again when the saved workout changes.
        savedThen = await getMeta(DRAFT_KEY);
        unsaved = true;
      }
      return { handled: null, saved };
    });
    if (read.handled) return settle(set, read.handled);
    // The app may have moved on during the read.
    if (!read.saved || !ready()) return 'wait';
    const state = stateOf(set.workout, read.saved);
    const step = watchSetOutcome(set, state, null, Date.now());
    switch (step.do) {
      case 'wait':
      case 'repeat':
        return 'wait';
      case 'tick':
        return tick(set, step, waiting) ? confirm(set, step.answer) : 'wait';
      case 'answer': {
        if (step.answer.a === 'already' || step.answer.a === 'differs') {
          if (state.kind === 'open') return confirm(set, null);
        }
        const answer = await ownWrite(async () => {
          await prepare();
          return store(set, step.answer, step.sessionId, step.phone);
        });
        return settle(set, answer);
      }
    }
  };

  /** A rest button names a rest that is not here yet: looked at again when a rest starts. */
  let askWaits = false;

  /** The newest rest button. `notTicked`: the sets that may still start their rest. */
  const followRestButton = (ask: RestAsk | null, notTicked: readonly WatchSet[]): void => {
    askWaits = false;
    if (!ask) return;
    const r = useRestTimer.getState();
    const sets = tickedSets(useActiveWorkout.getState());
    const doneTimes = sets ? sets.map((s) => s.at) : null;
    // While the set of that rest still waits, "no such rest" is not known to be true.
    const step = notTicked.some((s) => isSameRest(s.at, ask.startedAt)) ? 'wait' : restFromWatch(ask, r, usedAsks, doneTimes, Date.now());
    if (step === 'wait') {
      askWaits = true;
      return;
    }
    usedAsks.add(ask.id);
    // Before the timer changes: no message may show the new rest without it.
    heardAsk = ask.id;
    settling = true;
    try {
      if (step === 'nothing') {
        // Only the watch must hear that it was heard.
      } else if ('skip' in step) r.skip();
      else if ('addSec' in step) r.addSec(step.addSec);
      else {
        const off = (at: number): number => Math.abs(at - ask.startedAt);
        const own = (sets ?? []).filter((s) => isSameRest(s.at, ask.startedAt)).sort((a, b) => off(a.at) - off(b.at))[0];
        if (own) deps.restartRest(own.exKey, own.setKey, ask.startedAt, ask.endsAt);
        // He started this rest by hand on the phone.
        else r.start((ask.endsAt - ask.startedAt) / 1000, r.nextLabel, undefined, ask.startedAt);
      }
    } catch (e) {
      console.warn('[ForgeErr] something failed after a rest button of the Apple Watch', e);
    } finally {
      settling = false;
    }
    // Always: a button shows that there is a watch app. The native engine sends nothing when nothing changed.
    sendState(true);
  };

  const round = async (): Promise<void> => {
    unsaved = false;
    failed = false;
    // Read before the sets, so the set it came with is among them. A button that comes later starts another look.
    const ask = appleWatchRestAsk();
    let waiting: WatchSet[];
    try {
      waiting = waitingWatchSets();
    } catch (e) {
      // Not an empty inbox: a set may wait in it, so the clock looks again.
      failed = true;
      console.warn('[ForgeErr] the waiting Apple Watch sets were not read; they stay in the inbox and are tried again', e);
      return;
    }
    // A set that must wait keeps the later sets of its workout behind it: they are saved in the order they were logged.
    const held = new Set<number>();
    const answered = new Set<string>();
    for (const set of waiting) {
      if (!ready()) return;
      if (held.has(set.workout) || stuck.has(set.id)) continue;
      let outcome: Outcome;
      try {
        outcome = await handleOne(set, waiting);
      } catch (e) {
        outcome = 'wait';
        failed = true;
        console.warn('[ForgeErr] an Apple Watch set could not be handled; it waits and is tried again', e);
      }
      if (outcome === 'answered') answered.add(set.id);
      else held.add(set.workout);
    }
    if (ready()) followRestButton(ask, waiting.filter((s) => !answered.has(s.id) && !ticked.has(s.id) && !stuck.has(s.id)));
  };

  /** Look at the waiting sets: one look at a time; asked for during a look = one more after it. */
  const handle = (): void => {
    if (stopped) return;
    again = true;
    if (busy) return;
    busy = true;
    stopRetry();
    void (async () => {
      try {
        while (again && !stopped) {
          again = false;
          await round();
        }
      } finally {
        busy = false;
        if (failed) retryLater();
      }
    })();
  };

  /**
   * Someone saved something. Only of interest while a set waits for the save of its row, and only when the saved workout
   * really changed: the cloud copy also writes after each save, and the two would wake each other without end.
   */
  const onSaved = (): void => {
    if (ownDone > 0) {
      ownDone -= 1;
      return;
    }
    if (!unsaved) return;
    getMeta(DRAFT_KEY).then(
      (raw) => {
        if (unsaved && raw !== savedThen) handle();
      },
      (e: unknown) => {
        console.warn('[ForgeErr] the saved workout could not be read; the Apple Watch set waits', e);
        retryLater();
      },
    );
  };

  // ---------------------------------------------------------------- when

  /** Everything once: at start, at the front, with a new set, and when the watch app was installed or removed. */
  const look = (): void => {
    note();
    publish();
    handle();
  };

  const offs: (() => void)[] = [
    useActiveWorkout.subscribe((s, prev) => {
      if (liveWorkout(s)) ended = null;
      else if (liveWorkout(prev) && prev.startedAt != null) {
        ended = { id: prev.startedAt, how: workoutJustSaved(prev, s) ? 'saved' : 'discarded' };
      }
      // The same workout may come back after an erase or a restore: it is noted again then.
      if (!liveWorkout(s)) forgetNoted();
      look();
    }),
    useRestTimer.subscribe((s, prev) => {
      publish();
      if (askWaits && s.endsAt != null && s.startedAt !== prev.startedAt) handle();
    }),
    useTargets.subscribe(publish),
    useMemberPlan.subscribe(publish),
    useTrackerPrefs.subscribe(publish),
    useRestAlertPrefs.subscribe(publish),
    // After the app's own listener has passed the new unit on (lib/useUnits).
    useSettings.subscribe(() => void Promise.resolve().then(publish)),
    ...SAVED_STORES.map((s) => s.persist.onFinishHydration(() => void Promise.resolve().then(publish).then(handle))),
    onAppleWatchSets(look),
    onWriteDone(onSaved),
  ];
  const appState = AppState.addEventListener('change', (s) => {
    if (s === 'active') look();
  });

  void ownWrite(async () => {
    await prepare();
    await deleteOld(Date.now());
  }).catch((e: unknown) => console.warn('[ForgeErr] old Apple Watch notes were not cleared away; tried again at the next start', e));
  look();

  return () => {
    stopped = true;
    stopRetry();
    for (const off of offs) off();
    appState.remove();
    started = false;
  };
}
