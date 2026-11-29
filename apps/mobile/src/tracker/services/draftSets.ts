/**
 * Draft → committable rows. PURE (no DB, no store) so both write paths share one
 * definition of "what actually gets logged": `finish()` for a new workout and
 * `saveEdits()` for a corrected one (Phase W4).
 *
 * Extracted verbatim from activeWorkoutStore.finish so an edit can never disagree
 * with the original save about which sets count, where a per-exercise note lands,
 * or whether a warm-up carries RPE.
 *
 * Phase 2: what "logged" means depends on the exercise's type (time, distance, reps
 * only…), and the TYPED weight becomes the stored one here — help on an assisted move is
 * typed as 20 and stored as −20 (see engine/logTypes).
 */
import { cleanMachine } from '@/tracker/engine/cardioMachine';
import { isLoggable, storedWeight, type LogType } from '@/tracker/engine/logTypes';
import { restsOfCard } from '@/tracker/engine/restTaken';
import { effectiveRestSec } from '@/tracker/services/restRules';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';
import type { RichSet } from '@/tracker/db/trackerSets';

/** The exercise's log type (drafts saved before Phase 2 have none: weight × reps). */
export function draftLogType(ex: Pick<DraftExercise, 'logType'>): LogType {
  return ex.logType ?? 'weight_reps';
}

/** A row worth writing for this exercise's type (weight × reps: a real rep count and a weight, 0 kg = bodyweight). */
export function isCommittable(s: DraftSet, logType: LogType = 'weight_reps'): boolean {
  return isLoggable(logType, s);
}

/**
 * Flatten the draft to the rows that will be written, in order. A per-exercise
 * note rides on that exercise's FIRST committed set (Phase 5c convention).
 *
 * Phase 2 (LW-03): `tickedOnly` writes only ticked rows — Finish leaves rows that hold
 * numbers but were never ticked out unless the member chooses "Save them". An edit of a
 * saved workout loads every row ticked, so it keeps the default.
 *
 * `stampLoadMode` (correcting a past workout — an edit or a past log): every row without its
 * own counting is saved with the card's (`ex.loadMode`). Counting changed while correcting is
 * that workout's only (HI-08) and is stamped on the rows shown then; a row added AFTER the
 * change (Add set, warm-ups) would otherwise be saved without one and read with the
 * exercise's own counting.
 */
export function draftToRichSets(
  exercises: readonly DraftExercise[],
  opts: {
    tickedOnly?: boolean;
    stampLoadMode?: boolean;
    /**
     * F73: the default rest (seconds). Given, the rest before each set is measured from the
     * ticks (engine/restTaken) against the card's rest. Absent: only a rest kept from a saved
     * set is written back.
     */
    restDefaultSec?: number;
  } = {},
): RichSet[] {
  const flat: RichSet[] = [];
  // LW-28: each card's number among the cards of the same exercise (heavy Bench 0, back-off 1),
  // saved with its sets so the two cards stay two after saving. #10: the number the card was
  // given when it was made — moving back-off above heavy keeps both numbers. A card from an
  // older draft (no number) takes its place among them, as before.
  const seen = new Map<string, number>();
  for (const ex of exercises) {
    const place = seen.get(ex.exerciseId) ?? 0;
    seen.set(ex.exerciseId, place + 1);
    const cardIndex = ex.card ?? place;
    const exNote = ex.note?.trim() ? ex.note.trim() : null;
    const lt = draftLogType(ex);
    const timed = lt === 'time' || lt === 'distance' || lt === 'time_distance';
    let firstOfExercise = true;
    const rests =
      opts.restDefaultSec != null
        ? restsOfCard(ex.sets, effectiveRestSec(ex, opts.restDefaultSec), { superset: ex.supersetGroup != null })
        : ex.sets.map(() => null);
    for (const [i, st] of ex.sets.entries()) {
      if (opts.tickedOnly && !st.done) continue;
      if (!isCommittable(st, lt)) {
        // Editing: a saved row that doesn't fit the type goes back exactly as it was.
        if (st.keep) {
          const kept: RichSet = {
            exerciseId: ex.exerciseId,
            weightKg: st.keep.weightKg,
            reps: st.keep.reps,
            isWarmup: st.isWarmup,
            rpe: st.isWarmup ? null : st.rpe ?? null,
            setType: st.isWarmup ? undefined : st.setType ?? 'normal',
            supersetGroup: ex.supersetGroup ?? null,
            note: firstOfExercise ? exNote : null,
          };
          if (st.keep.durationSec != null) kept.durationSec = st.keep.durationSec;
          if (st.keep.distanceM != null) kept.distanceM = st.keep.distanceM;
          if (st.loadMode != null) kept.loadMode = st.loadMode;
          else if (opts.stampLoadMode && ex.loadMode != null) kept.loadMode = ex.loadMode;
          if (cardIndex > 0) kept.cardIndex = cardIndex;
          const keptMachine = cleanMachine(st.machine);
          if (keptMachine) kept.machine = keptMachine;
          flat.push(kept);
          firstOfExercise = false;
        }
        continue;
      }
      const row: RichSet = {
        exerciseId: ex.exerciseId,
        weightKg: storedWeight(lt, st.weightKg),
        reps: timed ? 0 : (st.reps as number),
        isWarmup: st.isWarmup,
        rpe: st.isWarmup ? null : st.rpe ?? null,
        setType: st.isWarmup ? undefined : st.setType ?? 'normal',
        supersetGroup: ex.supersetGroup ?? null,
        note: firstOfExercise ? exNote : null,
      };
      // On the types that use them — and whenever a saved row carries one (a Hevy run with
      // time AND distance on a timed exercise keeps both) — so a plain weight × reps row
      // keeps its exact shape.
      if (lt === 'time' || lt === 'time_distance' || st.durationSec != null) row.durationSec = st.durationSec ?? null;
      if (lt === 'distance' || lt === 'time_distance' || st.distanceM != null) row.distanceM = st.distanceM ?? null;
      if (st.loadMode != null) row.loadMode = st.loadMode;
      else if (opts.stampLoadMode && ex.loadMode != null) row.loadMode = ex.loadMode;
      if (cardIndex > 0) row.cardIndex = cardIndex;
      // F64: a machine set's speed / incline / level — only when one was typed, so every other
      // row keeps its exact shape.
      const machine = cleanMachine(st.machine);
      if (machine) row.machine = machine;
      // F73: the rest before the set (measured now, else as it was saved).
      const rest = rests[i] ?? st.rest ?? null;
      if (rest) row.rest = rest;
      flat.push(row);
      firstOfExercise = false;
    }
  }
  return flat;
}

/**
 * 16 Oct 2026 audit (C1-4): editing a saved workout — the saved sets the member UNticked are left
 * out (each opens ticked, so unticking is how a set that never happened is taken back). Rows
 * added while editing are kept, ticked or not. PURE.
 */
export function withoutUntickedSaved<E extends { sets: readonly { saved?: true; done: boolean }[] }>(exercises: readonly E[]): E[] {
  return exercises.map((e) => (e.sets.some((s) => s.saved && !s.done) ? { ...e, sets: e.sets.filter((s) => !(s.saved && !s.done)) } : e));
}

/**
 * The rows a correction (an edit of a saved workout, or a past workout being logged) saves: every
 * typed row, ticked or not ("Type a set to save"), minus the saved sets the member unticked, each
 * with its card's counting. The ONE rule: Save (saveEdits) writes these rows and the workout
 * screen's running total counts them (R-688), so the line equals history after Save. PURE.
 */
export function correctionRows(exercises: readonly DraftExercise[]): RichSet[] {
  return draftToRichSets(withoutUntickedSaved(exercises), { stampLoadMode: true });
}

/**
 * A session must contain at least one WORKING set. A warm-up-only session is
 * invisible to history and to the PREVIOUS column (both exclude warm-ups), so it
 * would look like a workout that silently vanished.
 */
export function hasWorkingSet(rows: RichSet[]): boolean {
  return rows.some((r) => !r.isWarmup);
}
