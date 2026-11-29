/**
 * R-673 (7h, owner 29 Nov 2026): did the member reach every target box of this workout? Worked out on
 * the live workout at Finish (the box's own rule, `lineGreen`, on the same plan and rows the card uses)
 * and handed to the finish screen by the saved workout's id, so a lighter day that met every target says
 * "Every target met." instead of "Lighter than previous. Every workout counts.". PURE except the hand-over.
 */
import { rowTargetFill, type ProgressionTarget } from '../engine/progression';
import { beatPlan, kgProgress, lineGreen, stayedPlan } from '../lib/kgTarget';
import { beatRows, fillForSet, type DraftExercise } from '../store/activeWorkoutStore';

/** The card's box went green (true), not (false), or the card has no box (null). PURE. */
export function exerciseTargetMet(ex: DraftExercise, target: ProgressionTarget | null | undefined): boolean | null {
  if (!target) return null;
  const planned = beatPlan(target, ex.previousSets.filter((p) => p.setType !== 'drop'));
  if (!planned) return null;
  const fill = rowTargetFill(target);
  const br = beatRows(ex, fill);
  const plan = br ? stayedPlan({ ...planned, total: br.target }, br.notStepped === true) : planned;
  const g = kgProgress(
    plan,
    ex.sets.map((s) => {
      const f = fillForSet(ex, s.key, fill);
      return { weightKg: s.weightKg, reps: s.reps, done: s.done, isWarmup: s.isWarmup, setType: s.setType, hintKg: f?.weightKg, hintReps: f?.reps };
    }),
  );
  return lineGreen(plan, g);
}

/**
 * True only when at least one card had a box and EVERY card with a box went green (a card with a box
 * and no set ticked is not met). An easy week never counts (its line says lighter on purpose). PURE.
 */
export function workoutTargetsMet(
  exercises: readonly DraftExercise[],
  targets: ReadonlyMap<string, ProgressionTarget>,
  easyWeek = false,
): boolean {
  if (easyWeek) return false;
  let boxes = 0;
  for (const ex of exercises) {
    const met = exerciseTargetMet(ex, targets.get(ex.key));
    if (met == null) continue;
    if (!met) return false;
    boxes += 1;
  }
  return boxes > 0;
}

// Handed from Finish to the summary by the saved workout's id (like routineOffer's hold / take).
const held = new Map<string, boolean>();

export function holdTargetsMet(sessionId: string, met: boolean): void {
  if (met) held.set(sessionId, true);
  else held.delete(sessionId);
}

/** Read again on a re-render; false for any workout not finished in this run of the app. */
export function readTargetsMet(sessionId: string): boolean {
  return held.get(sessionId) === true;
}
