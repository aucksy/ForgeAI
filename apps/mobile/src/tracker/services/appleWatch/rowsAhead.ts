/**
 * R-1166: every row still to do, for the Apple Watch: it moves to the next set with no phone near. PURE.
 *
 * The loop of `livePlan.ts` (the Android card's plan), with one difference: a timed or distance row with nothing to save
 * does not end the list. It stays in it as `open`, and the list goes on behind it. `livePlan.ts` keeps its own loop;
 * the rules for a set above (`fromAbove`, `carryFrom`) are the same code. phoneState.test.ts holds the two together.
 *
 * `values` differs too: it is what a tick saves, a number typed in the row included. The Android card carries only the
 * grey hint and reads the typed boxes again at the tap; a set that arrives hours later must bring its own numbers, and a
 * hold typed as 45 s with a hint of 60 s would otherwise come back as 60 s.
 * `typed` is only here: the Android card tells a typed number from its hint by `values`.
 */
import type { UnitSystem } from '@/lib/units';

import { hasReps } from '../../engine/logTypes';
import { setWordsForm } from '../../lib/previousSource';
import type { DraftExercise, DraftSet } from '../../store/activeWorkoutStore';
import { liveCardContent, type WatchLines, type WatchOpts } from '../liveCard';
import { carryFrom, fromAbove, type CarryRule, type PlanStep } from '../livePlan';
import { hintSignature, type RowFill } from '../restDone';
import { afterSetCompleted } from '../restRules';
import { tickValues } from '../setTick';
import type { LinkRow } from './linkTypes';

/** At most this many rows in one message (design.md P6; 20 when only 16 KB fits by one road). */
export const MAX_ROWS = 40;

export type AheadRow = PlanStep & { exKey: string; setKey: string; typed?: LinkRow['typed'] };

/** R-1273: the boxes of this row that hold a typed number; null in the row = the box shows the grey hint. PURE. */
function typedBoxes(s: DraftSet): LinkRow['typed'] {
  if (s.weightKg != null) return s.reps != null ? 'wr' : 'w';
  return s.reps != null ? 'r' : undefined;
}

/** The rows in the phone's order, without the "All sets done" row that ends the Android plan. */
export function rowsAhead(
  w: { startedAt: number | null; exercises: readonly DraftExercise[]; workoutName?: string | null },
  fillFor: RowFill,
  units: UnitSystem,
  defaultRestSec: number,
  opts: WatchOpts = {},
  /** R-1167: the app's rule for a next set after other numbers than planned; null = each row keeps its planned numbers. */
  carry: CarryRule | null = null,
): AheadRow[] {
  const rows: AheadRow[] = [];
  if (w.startedAt == null) return rows;
  let exercises: DraftExercise[] = [...w.exercises];
  // A simulated tick is the latest tick (the card follows the last tick).
  let clock = 0;
  for (const e of exercises) for (const s of e.sets) if (s.doneAt != null && s.doneAt > clock) clock = s.doneAt;
  // The open rows so far: their numbers come later, from the watch.
  const openKeys = new Set<string>();
  // The numbers of each row so far, as its boxes show them.
  const shown = new Map<string, { w: number | null; r: number | null }>();
  while (rows.length < MAX_ROWS) {
    const card = liveCardContent({ startedAt: w.startedAt, exercises, workoutName: w.workoutName }, fillFor, units, opts);
    const d = card.done;
    const ex = d ? exercises.find((e) => e.key === d.exKey) : undefined;
    const s = d ? ex?.sets.find((x) => x.key === d.setKey) : undefined;
    if (!d || !ex || !s) break;
    const lt = ex.logType ?? 'weight_reps';
    clock += 1;
    let ticked: DraftSet = { ...s, done: true, doneAt: clock };
    let from: PlanStep['from'];
    let values: string | null = null;
    if (d.open) {
      // Nobody knows its numbers here, so the ticked copy keeps its empty boxes.
      // As in `livePlan`: only a row with a reps box takes numbers. The watch cannot log an empty hold or run.
      const above = hasReps(lt) ? fromAbove(ex, s, openKeys) : null;
      from = above ? { setKey: above, ...setWordsForm(lt, units, ex.loadMode ?? 'one') } : null;
      openKeys.add(s.key);
    } else {
      const out = tickValues(lt, s, fillFor(ex, s.key));
      if (!out.ok) break;
      // Asked before this row is ticked in the copy.
      from = carry ? carryFrom(ex, s, shown, carry, units) : null;
      ticked = { ...ticked, weightKg: out.weightKg, reps: out.reps, durationSec: out.durationSec, distanceM: out.distanceM };
      values = hintSignature({ weightKg: out.weightKg ?? 0, reps: out.reps ?? 0, durationSec: out.durationSec, distanceM: out.distanceM });
    }
    exercises = exercises.map((e) => (e.key === ex.key ? { ...e, sets: e.sets.map((x) => (x.key === s.key ? ticked : x)) } : e));
    const rest = afterSetCompleted(exercises, ex.key, s.key, defaultRestSec).restSec ?? 0;
    const typed = typedBoxes(s);
    rows.push({
      exKey: d.exKey,
      setKey: d.setKey,
      open: d.open,
      values,
      label: card.label,
      title: card.title,
      text: card.text,
      image: null,
      watch: withRest(card.watch ?? null, rest),
      rest,
      ...(d.open || from ? { from } : {}),
      ...(typed ? { typed } : {}),
    });
    shown.set(s.key, { w: card.watch?.entry?.w ?? null, r: card.watch?.entry?.r ?? null });
  }
  return rows;
}

/** Copy of livePlan.ts: the watch lines with the rest after the row filled in. */
function withRest(watch: WatchLines | null, rest: number): WatchLines | null {
  if (!watch?.entry) return watch;
  return { ...watch, entry: { ...watch.entry, rest } };
}
