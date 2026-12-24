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
 */
import { AppState } from 'react-native';

import { writeQueueIdle } from '@/db/writeQueue';

import { MAX_EXTRA_REPS, rowTargetFill, type TargetFill } from '../engine/progression';
import { fillForSet, useActiveWorkout, type ActiveWorkoutState, type DraftExercise, type SetFill } from '../store/activeWorkoutStore';
import { useTargets } from '../store/targetStore';
import type { CarryRule } from './livePlan';
import { onRestCardChange, peekPendingDone, postDoneNote, settleDone, takePendingDone, takeQueuedTicks } from './restCard';
import { cardDoneTarget, decideQueuedTick, decideRestDone, LATE_MAX_AGE_MS, restTarget, watchPatch, type CardDone, type WatchLog } from './restDone';
import { missingText, type TickMissing } from './setTick';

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
  const patch = watchPatch(log, ex.logType ?? 'weight_reps');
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
    const queued = takeQueuedTicks();
    for (const q of queued) {
      const w = useActiveWorkout.getState();
      const step = decideQueuedTick(q, w);
      if (step.do === 'tick') {
        // Its own moment (review fix): the workout's length and end time stay real.
        const missing = step.log ? tickFromWatch(step.exKey, step.setKey, step.log, step.fill, q.at) : w.toggleDone(step.exKey, step.setKey, step.fill, q.at);
        if (missing && AppState.currentState === 'active') deps.openSet(step.exKey, step.setKey, missing);
      } else if (step.do === 'open' && AppState.currentState === 'active') {
        deps.openSet(step.exKey, step.setKey, step.missing);
      }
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
    } finally {
      // The tick's draft save is queued: tell the phone once it has been written (or failed).
      void writeQueueIdle().then(settleDone, settleDone);
    }
  };

  const handle = (w: ActiveWorkoutState, live: boolean): void => {
    // K9: a set from the watch waits with the phone until a live workout is here, as the queued ones do (applyQueued). Never for a
    // Done that comes now (`live`): when the workout was just finished, he must read that nothing was saved (K10).
    const waits = live ? null : peekPendingDone();
    if (waits?.log) {
      if (!w.active || w.editingSessionId != null || w.pastLog) return;
      // Its workout is over and another one is open: the phone lets it go, and nothing opens.
      if (w.startedAt !== waits.workout) {
        takePendingDone();
        return;
      }
    }
    const req = takePendingDone();
    if (!req) return;
    const step = decideRestDone(req, w, rowFill, Date.now());
    // An "open" Done launched the app itself; otherwise only an app on screen may change screens.
    const front = req.open || AppState.currentState === 'active';
    const name = req.label ?? 'your set';
    const openOrNote = (exKey: string, setKey: string, missing: TickMissing | null): void => {
      if (front) deps.openSet(exKey, setKey, missing);
      else postDoneNote(`Open MettleUp to log ${name}`, missing ? `${missingText(missing)} — nothing was saved.` : 'Nothing was saved yet.');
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
