/**
 * F438 part B (design D11, task 2.2): the Finish tap works out the save choice and the routine's name BEFORE the
 * sheet opens, from one set of reads raced against 300 ms. A slow or failed read opens the sheet as today
 * ("Finish workout", today's name). The sheet gets both as fixed props, so nothing changes under the thumb.
 *
 * Own routines = routines outside the gym's folders and the demo's plan (the same split as countOwnRoutines).
 */
import { PLAN_NAME } from '@/db/seed/plan';
import { countOwnRoutines } from '@/plan/routineLimit';
import { getTrackerExercisesByIds } from '@/tracker/db/exerciseInfo';
import { listFolders } from '@/tracker/db/folderRepo';
import { routineNameFor, routineSaveChoice } from '@/tracker/lib/routineSaveChoice';

import { defaultWorkoutName, timeOfDayName } from './finishCheck';

/** How long the Finish tap waits for the reads before it opens the sheet as today. */
export const SAVE_CHOICE_LIMIT_MS = 300;

export interface FinishDraft {
  routineId: string | null | undefined;
  planDayId: string | null | undefined;
  editing: boolean;
  /** The draft's own name (a Repeat or a named quick workout), else null. */
  workoutName: string | null | undefined;
  startedAt: number;
  exercises: readonly { exerciseId: string; sets: readonly { done: boolean }[] }[];
}

export interface FinishSaveChoice {
  saveChoice: boolean;
  /** The routine name for the Name box when `saveChoice`; null = today's name. */
  defaultName: string | null;
}

const NONE: FinishSaveChoice = { saveChoice: false, defaultName: null };

async function readChoice(d: FinishDraft): Promise<FinishSaveChoice> {
  const doneIds = [...new Set(d.exercises.filter((e) => e.sets.some((s) => s.done)).map((e) => e.exerciseId))];
  if (doneIds.length === 0) return NONE;
  const [folders, ownCount, byId] = await Promise.all([listFolders(), countOwnRoutines(), getTrackerExercisesByIds(doneIds)]);
  const all = folders.flatMap((f) => f.routines);
  const own = folders
    .filter((f) => !f.settings.fromGym && !(f.name === PLAN_NAME && f.source == null))
    .flatMap((f) => f.routines);
  const routineExists = !!d.routineId && all.some((r) => r.id === d.routineId);
  const saveChoice = routineSaveChoice({
    routineId: d.routineId,
    routineExists,
    planDayId: d.planDayId,
    editing: d.editing,
    doneExerciseIds: doneIds,
    ownRoutineExerciseSets: own.map((r) => r.exercises.map((x) => x.exerciseId)),
    ownCount,
  });
  if (!saveChoice) return NONE;
  const exercises = doneIds.map((id) => byId.get(id)).filter((e): e is NonNullable<typeof e> => e != null);
  // A Repeat of an "Evening workout" has no name of its own (LW-10: a time-of-day name is worked out again).
  const fallback = timeOfDayName(d.startedAt);
  const named = defaultWorkoutName(d.workoutName, d.startedAt);
  const ownName = d.workoutName?.trim() && named !== fallback ? named : null;
  return {
    saveChoice: true,
    defaultName: routineNameFor(exercises, own.map((r) => r.name), fallback, ownName),
  };
}

/** The save choice and the name, or none when the reads take longer than `limitMs` or fail (logged). */
export async function finishSaveChoice(d: FinishDraft, limitMs = SAVE_CHOICE_LIMIT_MS): Promise<FinishSaveChoice> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), limitMs);
  });
  try {
    const r = await Promise.race([readChoice(d), late]);
    if (r === 'late') {
      console.warn('[finish] save choice: the reads took longer than', limitMs, 'ms; the sheet opens as today');
      return NONE;
    }
    return r;
  } catch (e) {
    console.warn('[finish] save choice', e);
    return NONE;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * F438 part B (tasks 3.4, 4.2): the routine name for exercises already done (the summary's "Will you do these
 * exercises again?" card and the Workout tab's "Monday’s workout" card): body parts from the exercises' muscles,
 * own routine names taken, a workout name of its own kept (a time-of-day name is not one), else the time-of-day name.
 */
export async function routineNameForDone(exerciseIds: readonly string[], workoutName: string | null | undefined, startedAt: number): Promise<string> {
  const ids = [...new Set(exerciseIds)];
  const [folders, byId] = await Promise.all([listFolders(), getTrackerExercisesByIds(ids)]);
  const own = folders
    .filter((f) => !f.settings.fromGym && !(f.name === PLAN_NAME && f.source == null))
    .flatMap((f) => f.routines);
  const exercises = ids.map((id) => byId.get(id)).filter((e): e is NonNullable<typeof e> => e != null);
  const fallback = timeOfDayName(startedAt);
  const named = defaultWorkoutName(workoutName, startedAt);
  const ownName = workoutName?.trim() && named !== fallback ? named : null;
  return routineNameFor(exercises, own.map((r) => r.name), fallback, ownName);
}
