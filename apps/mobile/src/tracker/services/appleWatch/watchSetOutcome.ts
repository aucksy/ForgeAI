/**
 * R-1166: what one set from the Apple Watch does to the workouts on this phone, and the answer the watch gets (the table
 * of design.md section 3, openspec apple-watch-foundation). PURE; `appleWatchLink.ts` carries it out.
 *
 * - There is no age limit. It uses `decideQueuedTick`, never `decideRestDone`, which drops an old tap.
 * - The set is saved with its OWN numbers. A number typed on the phone never fills in for one the set does not have,
 *   and never replaces one it has.
 * - The first tick wins: a ticked row keeps the phone's numbers.
 */
import { kgToShown } from '@/lib/units';

import { hasReps, hasWeight, isLoggable, storedWeight, type LogType } from '../../engine/logTypes';
import type { DraftExercise, SetFill } from '../../store/activeWorkoutStore';
import { decideQueuedTick, fillFromSignature, parseWatchLog, watchPatch, type WatchLog } from '../restDone';
import type { FinalAnswer, SetAnswer, WatchSet } from './linkTypes';

/** The numbers of one row, weight as typed; null = none. */
export interface SetNumbers {
  weightKg: number | null;
  reps: number | null;
  durationSec: number | null;
  distanceM: number | null;
}

/** One row of a workout as the phone last knew it (table `watch_workouts`). */
export interface LineRow extends SetNumbers {
  exKey: string;
  setKey: string;
  done: boolean;
  lt: LogType;
  /** The exercise in the database: a finished workout's sets are found by it. */
  exerciseId: string;
}

/** One set of a finished workout as the database holds it (help on an assisted move is negative there). */
export interface SavedSet extends SetNumbers {
  exerciseId: string;
}

export interface WorkoutLine {
  rows: LineRow[];
  /** How many sets Finish saves without "Save them", and with it. For the record: no rule counts on them. */
  nTicked: number;
  nAll: number;
}

/** The store's workout, as far as the rules read it. */
export interface OpenWorkout {
  active: boolean;
  startedAt: number | null;
  editingSessionId: string | null;
  pastLog: boolean;
  exercises: readonly DraftExercise[];
}

/** Where the workout of a set stands on this phone. */
export type LinkWorkoutState =
  | { kind: 'open'; workout: OpenWorkout }
  /** `line` null: this phone has no note of its rows (a restored backup). */
  | { kind: 'finished'; sessionId: string; line: WorkoutLine | null; savedSets: readonly SavedSet[] }
  /** The database was read, and the workout is neither open nor finished. */
  | { kind: 'none' }
  /** The database could not be read, or the app is not ready: never an answer. */
  | { kind: 'unknown' };

export type WatchSetStep =
  /** No answer yet: the set stays in the inbox. */
  | { do: 'wait' }
  /** This id was handled before: the first answer again. */
  | { do: 'repeat'; answer: SetAnswer }
  | {
      do: 'tick';
      answer: SetAnswer;
      exKey: string;
      setKey: string;
      fill: SetFill | null;
      /** Weight, reps and effort: `tickFromWatch`. Null (a hold, a run): `toggleDone`, after `patch` and `rpe`. */
      log: WatchLog | null;
      /**
       * Boxes typed on the phone with another number than the set's: set them first; null = empty the box (a time or
       * distance the set does not have). Empty = none.
       */
      patch: Partial<Record<keyof SetNumbers, number | null>>;
      /** The effort when there is no `log` to carry it. */
      rpe: number | null;
      at: number;
    }
  /** Nothing changes in a workout. `phone`: the numbers the phone keeps, with `differs`. */
  | { do: 'answer'; answer: SetAnswer; sessionId: string | null; phone: SetNumbers | null };

const inRange = (v: number | null, max: number): boolean => v == null || (Number.isFinite(v) && v >= 0 && v <= max);

/** The limits of `parseWatchLog`. An odd effort only drops the effort: the set itself is good. */
function readable(set: WatchSet): boolean {
  return set.id !== '' && set.exKey !== '' && set.setKey !== '' && set.workout > 0 && inRange(set.w, 2000) && inRange(set.r, 1000);
}

/** 99:59:59, the longest time the phone's own box takes, and 1,000 km. */
const MAX_SEC = 359_999;
const MAX_METRES = 1_000_000;

/** The same limits for the numbers that came through `values`. */
const believable = (n: SetNumbers): boolean =>
  inRange(n.weightKg, 2000) && inRange(n.reps, 1000) && inRange(n.durationSec, MAX_SEC) && inRange(n.distanceM, MAX_METRES);

/** The Done time to save: never after now, never before the workout's start. */
export function doneTime(set: Pick<WatchSet, 'at' | 'workout'>, now: number): number {
  return Math.min(now, Math.max(set.at, set.workout));
}

/** `values`, or null when it has no weight for a row with a weight box: reading it would make up 0 kg. */
function usableValues(set: WatchSet, lt: LogType): string | null {
  return set.values != null && hasWeight(lt) && set.values.startsWith('|') ? null : set.values;
}

/** Everything the set brings for a row of this type: its own weight and reps, else what the watch showed. */
function numbersOf(set: WatchSet, log: WatchLog | null, lt: LogType): SetNumbers {
  const shown = fillFromSignature(usableValues(set, lt));
  const own = log ? watchPatch(log, lt) : {};
  const reps = hasReps(lt) ? (own.reps ?? (shown && shown.reps > 0 ? shown.reps : null)) : null;
  // An empty weight on a weighted or assisted move is body weight (`tickValues`).
  const weightKg = hasWeight(lt) ? (own.weightKg ?? shown?.weightKg ?? (lt !== 'weight_reps' && reps != null ? 0 : null)) : null;
  return {
    weightKg,
    reps,
    durationSec: lt === 'time' || lt === 'time_distance' ? (shown?.durationSec ?? null) : null,
    distanceM: lt === 'distance' || lt === 'time_distance' ? (shown?.distanceM ?? null) : null,
  };
}

const lbShown = (kg: number): number => Math.round(kgToShown(kg, 'imperial') * 10) / 10;

/** Equal to 0.01 kg; in pounds also when both show the same number (the watch has it to 0.1 lb). */
function sameWeight(a: number, b: number, unit: 'kg' | 'lb'): boolean {
  return Math.abs(a - b) <= 0.01 + 1e-9 || (unit === 'lb' && lbShown(a) === lbShown(b));
}

/** Do the numbers the set brings equal the row's? A number the set does not have says nothing. */
function sameNumbers(mine: SetNumbers, row: SetNumbers, lt: LogType, unit: 'kg' | 'lb'): boolean {
  const rowKg = row.weightKg ?? (lt === 'weight_reps' ? null : 0);
  if (mine.weightKg != null && (rowKg == null || !sameWeight(mine.weightKg, rowKg, unit))) return false;
  if (mine.reps != null && mine.reps !== row.reps) return false;
  if (mine.durationSec != null && (row.durationSec == null || Math.round(mine.durationSec) !== Math.round(row.durationSec))) return false;
  return mine.distanceM == null || (row.distanceM != null && Math.abs(mine.distanceM - row.distanceM) <= 1);
}

const answerOf = (set: WatchSet, a: FinalAnswer): SetAnswer => ({ id: set.id, a, label: set.label });

const plain = (set: WatchSet, a: FinalAnswer, sessionId: string | null = null): WatchSetStep => ({
  do: 'answer',
  answer: answerOf(set, a),
  sessionId,
  phone: null,
});

/** The row is in the workout already: `already`, or `differs` with the phone's numbers. */
function savedBefore(set: WatchSet, log: WatchLog | null, row: SetNumbers, lt: LogType, sessionId: string | null): WatchSetStep {
  const mine = numbersOf(set, log, lt);
  if (!believable(mine)) return plain(set, 'unreadable');
  if (sameNumbers(mine, row, lt, set.unit)) return plain(set, 'already', sessionId);
  const answer: SetAnswer = { ...answerOf(set, 'differs'), unit: set.unit };
  if (hasWeight(lt) && row.weightKg != null) answer.w = set.unit === 'lb' ? lbShown(row.weightKg) : Math.round(row.weightKg * 100) / 100;
  if (hasReps(lt) && row.reps != null) answer.r = row.reps;
  return { do: 'answer', answer, sessionId, phone: row };
}

/** Is this saved set the row, as Finish writes it (`draftToRichSets`)? */
function isSavedRow(row: LineRow, s: SavedSet): boolean {
  const reps = hasReps(row.lt) ? (row.reps ?? 0) : 0;
  return (
    s.exerciseId === row.exerciseId &&
    Math.abs((s.weightKg ?? 0) - storedWeight(row.lt, row.weightKg)) <= 0.01 + 1e-9 &&
    (s.reps ?? 0) === reps &&
    Math.abs((s.durationSec ?? 0) - (row.durationSec ?? 0)) < 1 &&
    Math.abs((s.distanceM ?? 0) - (row.distanceM ?? 0)) <= 1
  );
}

/**
 * Was a row that is not ticked in the note saved with "Save them"? Only when the finished workout holds its numbers, and
 * as many times as the note does: a ticked row with the same numbers is no proof for this one.
 */
function savedUnticked(row: LineRow, line: WorkoutLine, saved: readonly SavedSet[]): boolean {
  if (!isLoggable(row.lt, row)) return false;
  const inWorkout = saved.filter((s) => isSavedRow(row, s)).length;
  const twin: SavedSet = { ...row, weightKg: storedWeight(row.lt, row.weightKg), reps: hasReps(row.lt) ? row.reps : 0 };
  const inNote = line.rows.filter((r) => isLoggable(r.lt, r) && isSavedRow(r, twin)).length;
  return inWorkout > 0 && inWorkout >= inNote;
}

function openOutcome(set: WatchSet, log: WatchLog | null, w: OpenWorkout, now: number): WatchSetStep {
  // Correcting an old workout: this one waits until that ends.
  if (!w.active || w.editingSessionId != null || w.pastLog || w.startedAt !== set.workout) return { do: 'wait' };
  const ex = w.exercises.find((e) => e.key === set.exKey);
  const row = ex?.sets.find((s) => s.key === set.setKey);
  // Removed, or its exercise swapped.
  if (!ex || !row) return plain(set, 'kept');
  const lt = ex.logType ?? 'weight_reps';
  const mine = numbersOf(set, log, lt);
  if (!believable(mine)) return plain(set, 'unreadable');
  // Decided on a copy whose boxes hold only the set's own numbers.
  const exercises = w.exercises.map((e) => (e === ex ? { ...e, sets: e.sets.map((s) => (s === row ? { ...s, ...mine } : s)) } : e));
  const at = doneTime(set, now);
  const step = decideQueuedTick(
    { workout: set.workout, exKey: set.exKey, setKey: set.setKey, values: usableValues(set, lt), at, label: set.label, log },
    { ...w, exercises },
  );
  if (step.do === 'already') {
    const phone: SetNumbers = { weightKg: row.weightKg, reps: row.reps, durationSec: row.durationSec ?? null, distanceM: row.distanceM ?? null };
    return savedBefore(set, log, phone, lt, null);
  }
  // `open`: the row needs a number the set does not have.
  if (step.do !== 'tick') return plain(set, 'kept');
  const patch: Partial<Record<keyof SetNumbers, number | null>> = {};
  const timed = !hasReps(lt);
  for (const k of ['weightKg', 'reps', 'durationSec', 'distanceM'] as const) {
    const value = mine[k];
    if (row[k] == null || row[k] === value) continue;
    // A time or distance typed on the phone never joins a set that has none.
    if (value != null || (timed && (k === 'durationSec' || k === 'distanceM'))) patch[k] = value;
  }
  const rpe = log == null && set.rpe != null && set.rpe >= 1 && set.rpe <= 10 && !row.isWarmup ? set.rpe : null;
  return { do: 'tick', answer: answerOf(set, 'saved'), exKey: ex.key, setKey: row.key, fill: step.fill, log, patch, rpe, at };
}

/** What one set does, and its answer. `handled` = the answer this id got before. */
export function watchSetOutcome(set: WatchSet, state: LinkWorkoutState, handled: SetAnswer | null, now: number): WatchSetStep {
  if (handled) return { do: 'repeat', answer: handled };
  if (!readable(set)) return plain(set, 'unreadable');
  const log = parseWatchLog({ w: set.w, r: set.r, rpe: set.rpe, unit: set.unit, at: doneTime(set, now) });
  switch (state.kind) {
    case 'unknown':
      return { do: 'wait' };
    case 'none':
      return plain(set, 'noWorkout');
    case 'open':
      return openOutcome(set, log, state.workout, now);
    case 'finished': {
      const { line, savedSets, sessionId } = state;
      const row = line?.rows.find((r) => r.exKey === set.exKey && r.setKey === set.setKey);
      // The note first; a row not ticked in it was saved only when the workout holds it ("Save them" at Finish).
      if (line && row && (row.done || savedUnticked(row, line, savedSets))) return savedBefore(set, log, row, row.lt, sessionId);
      return plain(set, 'kept', sessionId);
    }
  }
}
