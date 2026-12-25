/**
 * Phase 6, point 4 — the app's side of "Done" on the rest card (rules: `restDone.ts`).
 *
 * A Done tap lands in the native piece (`modules/forge-rest`), which keeps it ("pending done")
 * and tells the app if its JS is running. The app takes it ONCE — at once, or when the saved
 * workout is read back on the next start, or when the app comes back to the front — and:
 *  - ticks the row through the store's normal tick (`toggleDone` with the row's own grey hint,
 *    saved through the queued draft), then starts that set's rest as a tick on screen would
 *    (`afterTick`): the card re-posts with the next set;
 *  - or opens the app on the set ("Add reps first") when the row has nothing to save, or when
 *    its grey hint is no longer the one the card's Done was for (review fix: a tap read on a
 *    cold start before the Targets are back never saves last session's numbers);
 *  - or stays quiet when that row is already ticked (a second tap: the set IS saved);
 *  - or, for a card that no longer fits the workout, saves nothing and at most opens the app.
 * With the app in the background it cannot open itself (Android blocks that), so it leaves a
 * quiet note that opens ForgeAI when tapped. Review fix: once the tap is handled and its save
 * has left the write queue, the native piece is told (`settleDone`), which ends the broadcast
 * it kept open so Android could not freeze the app before the tick.
 *
 * v0.37.1 (C1): a tap made while Android had closed ForgeAI is handled on the phone (OfflineTick.kt:
 * the rest starts there, the cards move on); its tick waits as a queue the app saves first thing
 * when it next reads the workout back (`decideQueuedTick`). The "Open ForgeAI to …" note below is
 * now only for taps the phone could not place; the native side keeps the live card away while it
 * shows (one notification at a time, C3).
 *
 * R-1164: a set from the watch that the phone could not place stays with the phone until a live workout
 * is here (`peekPendingDone`), and is saved up to 3 hours after Done with its own numbers and its own time.
 *
 * R-1175: a set stays in the phone's list until the workout with its tick is saved.
 */
import { AppState } from 'react-native';

import { onWriteFailed, writeQueueIdle } from '@/db/writeQueue';

import { MAX_EXTRA_REPS, rowTargetFill, type TargetFill } from '../engine/progression';
import { fillForSet, flushDraft, useActiveWorkout, type ActiveWorkoutState, type DraftExercise, type SetFill } from '../store/activeWorkoutStore';
import { useTargets } from '../store/targetStore';
import type { CarryRule } from './livePlan';
import { forgetQueuedTicks, keepQueuedTick, onRestCardChange, peekPendingDone, peekQueuedTicks, postDoneNote, settleDone, takePendingDone } from './restCard';
import {
  cardDoneTarget,
  decideQueuedTick,
  decideRestDone,
  hintSignature,
  LATE_MAX_AGE_MS,
  noteParts,
  restTarget,
  rowKg,
  watchPatch,
  type CardDone,
  type DoneRequest,
  type QueuedTick,
  type WatchLog,
} from './restDone';
import { missingText, tickValues, type TickMissing } from './setTick';

/**
 * R-1175: a set that could not be ticked is recorded. The crash reporter loads only then (it reads expo-constants, which
 * the unit tests of this file do not load), and a report can never break a set.
 */
function reportSet(error: unknown): void {
  void import('@/lib/reportCaught').then((m) => m.reportCaught('watch set', error)).catch((e: unknown) => console.warn('[watch] the report of a set could not load', e));
}

/** The card's Target as its rows use it; null = none, or not here yet. */
function rowTarget(ex: DraftExercise): TargetFill | null {
  const t = useTargets.getState().targets.get(ex.key);
  return t ? rowTargetFill(t) : null;
}

/** The grey hint the row shows on screen: `fillForSet` with the card's Target (as the card does). */
export function rowFill(ex: DraftExercise, setKey: string): SetFill | null {
  return fillForSet(ex, setKey, rowTarget(ex));
}

/** R-1172: the app's own rule for the plan's `carry`: the hint without the extra reps, and how many a row may get. */
export const rowCarry: CarryRule = {
  fill: (ex, setKey) => {
    const t = rowTarget(ex);
    return fillForSet(ex, setKey, t ? { ...t, beat: undefined } : null);
  },
  extra: (ex) => (rowTarget(ex)?.beat ? MAX_EXTRA_REPS : 0),
  target: (ex) => {
    const kg = rowTarget(ex)?.weightKg ?? 0;
    return kg > 0 ? kg : null;
  },
};

/**
 * For a tick's rest: what the card names next and what its Done ticks. Null label = nothing
 * left (the caller then uses its own label, if any).
 */
export function nextForCard(fromExKey: string): { label: string | null; done: CardDone | null } {
  const w = useActiveWorkout.getState();
  const t = restTarget(w.exercises, fromExKey);
  return { label: t?.label ?? null, done: cardDoneTarget(w, t, rowFill) };
}

/**
 * Watch logging (3 Nov 2026): a set logged on the watch, saved exactly as typing those numbers into
 * the row and ticking it on the phone (and the effort picked there, as the RPE box would). Returns
 * what is missing, or null when it ticked.
 */
export function tickFromWatch(exKey: string, setKey: string, log: WatchLog, fill: SetFill | null, at?: number): TickMissing | null {
  const w = useActiveWorkout.getState();
  const ex = w.exercises.find((e) => e.key === exKey);
  const s = ex?.sets.find((x) => x.key === setKey);
  if (!ex || !s) return null;
  const lt = ex.logType ?? 'weight_reps';
  // R-1179: `fill` already holds the row's own kilos when the weight was not changed on the watch.
  const patch = watchPatch(log, lt, rowKg(s, fill, lt));
  // R-731 (G2 review): the numbers keep the set's own moment (a set saved later), so the
  // forgotten-workout check never mistakes the wait for the app as idle time.
  if (patch.weightKg != null || patch.reps != null) w.updateSet(exKey, setKey, patch, at);
  // Before the tick, so the tick's own save carries it (warm-ups keep none, as on the phone).
  if (log.rpe != null && !s.isWarmup) w.setRpe(exKey, setKey, log.rpe);
  return useActiveWorkout.getState().toggleDone(exKey, setKey, fill, at);
}

export interface RestDoneDeps {
  /**
   * The screen's after-tick step (record alert, the rest, superset hand-off). R-674: `watchAt` = when he pressed
   * Done on the watch (the rest starts then); undefined for the phone's own card and an older watch app.
   */
  afterTick: (exKey: string, setKey: string, watchAt?: number) => void;
  /**
   * Bring the workout screen up, on this set, saying what is missing (all null: just open it). R-764: `note`
   * 'late' = the tap was read too late to tick; the row shows LATE_DONE_TEXT.
   */
  openSet: (exKey: string | null, setKey: string | null, missing: TickMissing | null, note?: 'late') => void;
}

/** R-764 (D-46): the row note for a Done tap read too late to tick (member words, R-98). */
// R-910: the rest card's button is "Complete set" (was "Done").
export const LATE_DONE_TEXT = 'The app opened more than 10 minutes after you tapped "Complete set", so this set was not saved. Tick it to save it.';

/** Start listening for Done taps. Returns the stop function. */
export function startRestDone(deps: RestDoneDeps): () => void {
  /**
   * R-764: a late tap read with the app in the background (it cannot open itself, and a note in the shade
   * would only repeat the card the member already acted on) waits here, in memory, and is shown the next
   * time the app is in front, if that set is still unticked in the same workout and under 3 hours old.
   * Lost if Android ends the app first (accepted in docs/designs/R-764.md).
   */
  let heldLate: { workout: number; exKey: string; setKey: string; at: number } | null = null;
  const showHeldLate = (): void => {
    if (!heldLate || AppState.currentState !== 'active') return;
    const h = heldLate;
    heldLate = null;
    const w = useActiveWorkout.getState();
    if (!w.active || w.editingSessionId || w.pastLog || w.startedAt !== h.workout) return;
    const s = w.exercises.find((e) => e.key === h.exKey)?.sets.find((x) => x.key === h.setKey);
    if (!s || s.done || Date.now() - h.at > LATE_MAX_AGE_MS) return;
    deps.openSet(h.exKey, h.setKey, null, 'late');
  };

  /** R-1175: the sets that the phone still keeps and that are ticked in the app, one for each row, until they are saved. */
  const handed = new Map<string, QueuedTick>();
  /** The ones whose tick went wrong (an error): they stay with the phone, and the next look of the app tries again. */
  const failed = new Map<string, QueuedTick>();
  const rowOf = (q: QueuedTick | DoneRequest): string => `${q.workout}|${q.exKey}|${q.setKey}`;
  const tickedNow = (q: QueuedTick): boolean => {
    const w = useActiveWorkout.getState();
    return w.startedAt === q.workout && w.exercises.find((e) => e.key === q.exKey)?.sets.find((s) => s.key === q.setKey)?.done === true;
  };
  const letGo = (list: QueuedTick[]): void => {
    if (list.length === 0) return;
    const gone = forgetQueuedTicks(list.map((q) => ({ workout: q.workout, exKey: q.exKey, setKey: q.setKey, at: q.at, done: tickedNow(q) })));
    // Not gone: it stays in `handed`, so this app never ticks it again, and the next save or change asks again.
    if (gone) for (const q of list) if (handed.get(rowOf(q)) === q) handed.delete(rowOf(q));
  };
  /** After a try to tick [q]: ticked = it waits for the save; the try went `wrong` = the phone keeps it for the next look; else it goes now. */
  const noted = (q: QueuedTick, wrong: boolean): void => {
    const row = rowOf(q);
    failed.delete(row);
    if (tickedNow(q)) handed.set(row, q);
    else if (wrong) failed.set(row, q);
    else letGo([q]);
  };
  /** At each change of the workout. Unticked, deleted, or its workout is closed: the phone forgets the set now, before that change is saved. */
  const followRows = (): void => {
    // The app could not tick it and they ticked it by hand: from now on it goes the way of the others.
    for (const [row, q] of failed) {
      if (!tickedNow(q)) continue;
      failed.delete(row);
      handed.set(row, q);
    }
    if (handed.size > 0) letGo([...handed.values()].filter((q) => !tickedNow(q)));
  };
  /** After the save: the phone lets the saved sets go, and its broadcast ends (`settleDone`). */
  const settle = (): void => {
    const batch = [...handed.values()];
    let bad = false;
    const off = onWriteFailed(() => {
      bad = true;
    });
    // What an earlier failed save left is written now, so "the queue is idle" means "it is saved".
    if (batch.length > 0) void flushDraft();
    void writeQueueIdle().then(() => {
      off();
      settleDone();
      if (!bad) letGo(batch.filter((q) => handed.get(rowOf(q)) === q));
    });
  };
  /** This Done will be ticked: it stands in the phone's list before `takePendingDone` deletes it. Null = it will not, or it was not kept. */
  const keepFirst = (req: DoneRequest, w: ActiveWorkoutState, now: number): QueuedTick | null => {
    const step = decideRestDone(req, w, rowFill, now);
    if (step.do !== 'tick') return null;
    const ex = w.exercises.find((e) => e.key === req.exKey);
    const s = ex?.sets.find((x) => x.key === req.setKey);
    if (!ex || !s) return null;
    const lt = ex.logType ?? 'weight_reps';
    // The numbers that this tick saves: a typed box counts, not only the grey hint.
    const out = tickValues(lt, { ...s, ...(step.log ? watchPatch(step.log, lt, rowKg(s, step.fill, lt)) : {}) }, step.fill);
    if (!out.ok) return null;
    const q: QueuedTick = {
      workout: req.workout,
      exKey: req.exKey,
      setKey: req.setKey,
      at: req.at,
      label: req.label,
      values: hintSignature({ weightKg: out.weightKg ?? 0, reps: out.reps ?? 0, durationSec: out.durationSec, distanceM: out.distanceM }),
      ...(req.log ? { log: req.log } : {}),
    };
    if (keepQueuedTick(q)) return q;
    // The storage is full. The phone's memory can have the set all the same, and an untick would not reach it there.
    letGo([q]);
    return null;
  };

  /**
   * v0.37.1 (C1): the ticks the phone made with the app closed (it started their rests itself),
   * saved now, in order, each once, with the numbers the card showed. No rest is started here
   * (the phone's rest runs on; the timer adopts it, workoutPresence's catch-up).
   */
  const applyQueued = (): void => {
    // Review fix: the phone keeps its ticks until a live workout is here to take them — a failed
    // read-back (hydrated, not active) must never throw away sets logged from a watch.
    const live = useActiveWorkout.getState();
    if (!live.active || live.editingSessionId || live.pastLog) return;
    const again = peekPendingDone();
    for (const q of peekQueuedTicks()) {
      const here = handed.get(rowOf(q));
      if (here) {
        // The same set a second time (a watch's late copy of the card): the first one counts.
        if (here.at !== q.at) letGo([q]);
        continue;
      }
      const w = useActiveWorkout.getState();
      let wrong = true;
      try {
        // Done again after "Not saved", while the app was opening: `handle` puts the new Done in its place and starts its rest.
        if (q.byApp && again && again.at > q.at && rowOf(again) === rowOf(q) && decideRestDone(again, w, rowFill, Date.now()).do === 'tick') {
          // A set ticked after this one can change the hint, and then `handle` ticks nothing: `followRows` still knows the row.
          failed.set(rowOf(q), q);
          continue;
        }
        const step = decideQueuedTick(q, w);
        if (step.do === 'tick') {
          // Its own moment (review fix): the workout's length and end time stay real.
          const missing = step.log ? tickFromWatch(step.exKey, step.setKey, step.log, step.fill, q.at) : w.toggleDone(step.exKey, step.setKey, step.fill, q.at);
          if (missing && AppState.currentState === 'active') deps.openSet(step.exKey, step.setKey, missing);
        } else if (step.do === 'open' && AppState.currentState === 'active') {
          deps.openSet(step.exKey, step.setKey, step.missing);
        }
        wrong = false;
      } catch (e) {
        // One set that cannot be ticked never stops the other sets or the start of the app.
        reportSet(e);
      }
      // After the tick, not before it: the tick itself changes the store, and `followRows` would see the set not ticked yet.
      noted(q, wrong);
    }
  };

  /** `live`: the phone just told the app about a Done; false = the app looks by itself (start, read-back, to the front). */
  const run = (live: boolean): void => {
    const w = useActiveWorkout.getState();
    // Before the saved workout is read back nothing can match: leave the tap with the phone.
    if (!w.hydrated) return;
    try {
      applyQueued();
      handle(useActiveWorkout.getState(), live);
      showHeldLate();
    } catch (e) {
      // R-1175: a set that goes wrong never stops the start of the app.
      reportSet(e);
    } finally {
      // The tick's draft save is queued: tell the phone once it has been written (or failed).
      settle();
    }
  };

  const handle = (w: ActiveWorkoutState, live: boolean): void => {
    const now = Date.now();
    const first = peekPendingDone();
    // K9: a set from the watch waits with the phone until a live workout is here, as the queued ones do (applyQueued). Never for a
    // Done that comes now (`live`): when the workout was just finished, he must read that nothing was saved (K10).
    const waits = live ? null : first;
    if (waits?.log) {
      if (!w.active || w.editingSessionId != null || w.pastLog) return;
      // Its workout is over and another one is open: the phone lets it go, and nothing opens.
      if (w.startedAt !== waits.workout) {
        takePendingDone();
        return;
      }
    }
    // R-1175: into the phone's list first, so the set is nowhere lost when the app ends now.
    const kept = first ? keepFirst(first, w, now) : null;
    const req = takePendingDone();
    if (!req) return;
    let wrong = true;
    try {
      act(req, w, now);
      wrong = false;
    } finally {
      if (kept) noted(kept, wrong);
    }
  };

  /** What a Done does that the app took: tick it and start its rest, or open the set, or say why not. */
  const act = (req: DoneRequest, w: ActiveWorkoutState, now: number): void => {
    const step = decideRestDone(req, w, rowFill, now);
    // An "open" Done launched the app itself; otherwise only an app on screen may change screens.
    const front = req.open || AppState.currentState === 'active';
    const openOrNote = (exKey: string, setKey: string, missing: TickMissing | null): void => {
      if (front) {
        deps.openSet(exKey, setKey, missing);
        return;
      }
      // R-1179: the set stands in the title, so a long exercise name never cuts it. This Done is used up (the phone
      // does not keep it), so opening the app saves nothing: the words ask for the tick.
      const { set, name } = noteParts(req.label);
      postDoneNote(`${set} is not saved yet`, `${name ? `${name}. ` : ''}${missing ? `Open MettleUp. ${missingText(missing)}.` : 'Open MettleUp and tick it.'}`);
    };
    switch (step.do) {
      case 'ignore':
      case 'already':
        return;
      case 'late':
        if (front) deps.openSet(step.exKey, step.setKey, null, 'late');
        else heldLate = { workout: req.workout, exKey: step.exKey, setKey: step.setKey, at: req.at };
        return;
      case 'stale':
        if (front) deps.openSet(null, null, null);
        else postDoneNote('Open MettleUp to log your set', 'That rest card was out of date, so nothing was saved.');
        return;
      case 'open':
        openOrNote(step.exKey, step.setKey, step.missing);
        return;
      case 'tick': {
        // R-1164: a late watch set keeps its own moment (when Done reached the phone), as a queued tick does.
        const at = step.late ? req.at : undefined;
        const missing = step.log ? tickFromWatch(step.exKey, step.setKey, step.log, step.fill, at) : w.toggleDone(step.exKey, step.setKey, step.fill, at);
        if (missing) {
          openOrNote(step.exKey, step.setKey, missing);
          return;
        }
        if (step.late) return; // its rest is over: no rest, no record pop-up, as for a queued tick
        deps.afterTick(step.exKey, step.setKey, step.log?.at);
        return;
      }
    }
  };

  /** R-1170: a new workout is open: a Done that waits for an older one is let go, so its note no longer hides this workout's card. */
  const letOldGo = (startedAt: number): void => {
    const waits = peekPendingDone();
    if (waits && waits.workout !== startedAt) takePendingDone();
  };

  const offCard = onRestCardChange((c) => {
    if (c.kind === 'done') run(true);
  });
  const appState = AppState.addEventListener('change', (s) => {
    if (s === 'active') run(false);
  });
  const offStore = useActiveWorkout.subscribe((s, prev) => {
    followRows();
    if (!s.hydrated) return;
    if (!prev.hydrated) run(false);
    else if (s.active && !s.editingSessionId && !s.pastLog && s.startedAt != null && s.startedAt !== prev.startedAt) letOldGo(s.startedAt);
  });
  run(false);
  return () => {
    offCard();
    appState.remove();
    offStore();
  };
}
