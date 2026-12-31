/**
 * "Save these exercises as a routine" on the finish screen (owner backlog, Planned, 21 Oct 2026):
 * a member with no routines yet who just finished an empty workout gets one quiet card to keep
 * those exercises for next time. A card on the summary, never a pop-up over it. It goes into
 * "My routines" (never the followed plan, RP-08), with each exercise's working-set count.
 *
 * F438 part B (design D4, D12, D13): the same save serves "Save as routine and finish" (the summary takes the held
 * save), the summary's "Will you do these exercises again?" card and the Workout tab's pending save. The routine is
 * made first, then filled; a fill error carries the new routine's id so "Try again" only fills it (never a second
 * routine). Each saved routine is remembered with its workout's day (routineFromWorkout.ts, "You did these
 * exercises on Monday.").
 */
import { dateWithYear } from '@/lib/date';
import { countOwnRoutines, isRoutineLimitError } from '@/plan/routineLimit';

import { createRoutine, syncRoutineToWorkout } from '../db/routineRepo';
import { sessionTitle, type SessionSummaryData } from './finishSummary';
import { markSavedFrom } from './routineFromWorkout';

export const SAVE_FIRST_ROUTINE = {
  ask: 'Will you do these exercises again?',
  button: 'Save as routine',
  askLine: 'Save these exercises as a routine to start them in one tap next time.',
  notNow: 'Not now',
  savedTitle: 'Saved as a routine',
  // R-1301: no folder name here: it is "Other routines" for a member who follows "My routines".
  savedLine: 'Next time, find it on the Workout tab.',
  rename: 'Rename',
  save: 'Save',
  failed: "Couldn't save the routine. Your workout is saved.",
  retry: 'Try again',
} as const;

/** The routine was made but its exercises could not be written: "Try again" fills `routineId` only. */
export class RoutineFillError extends Error {
  readonly routineId: string;
  constructor(routineId: string, cause?: unknown) {
    super(`The routine ${routineId} was made but its exercises could not be saved${cause instanceof Error ? `: ${cause.message}` : ''}`);
    this.name = 'RoutineFillError';
    this.routineId = routineId;
  }
}

/** Is this a fill error? (By name too, in case an error crossed a module copy.) PURE. */
export function isRoutineFillError(e: unknown): e is RoutineFillError {
  return e instanceof RoutineFillError || (e instanceof Error && e.name === 'RoutineFillError' && typeof (e as { routineId?: unknown }).routineId === 'string');
}

/**
 * The offer shows for a workout not started from a routine (its own saved link, review 21 Oct: the
 * name is empty for a routine deleted since; F438 D12: an empty start saves '' and counts as none), with
 * exercises, when the member has no routine of their own. PURE.
 */
export function offersFirstRoutine(data: Pick<SessionSummaryData, 'routineName' | 'exerciseCount' | 'session'>, routineCount: number): boolean {
  return !data.session?.routineId && data.routineName == null && data.exerciseCount > 0 && routineCount === 0;
}

/** The new routine's name and exercises from the finished workout (working sets: no warm-ups, no drop sets). PURE. */
export function firstRoutineInput(data: SessionSummaryData): { name: string; items: { exerciseId: string; workingSets: number }[] } {
  const s = data.session;
  const meta = data.setMeta ?? {};
  return {
    name: s.title?.trim() ? s.title.trim() : `${sessionTitle(s)} · ${dateWithYear(s.dateISO)}`,
    items: s.exercises.map((g) => ({
      exerciseId: g.exercise.id,
      workingSets: Math.max(1, g.sets.filter((x) => !x.isWarmup && meta[x.id]?.setType !== 'drop').length),
    })),
  };
}

/** The member's own routines (gym and demo plans do not count, F438 D12). */
export async function routineCount(): Promise<number> {
  return countOwnRoutines();
}

/**
 * Make the routine from the finished workout and remember its day. `name` (trimmed, non-empty) wins over the
 * workout's own name. With `fillId` only that routine is filled ("Try again" after a RoutineFillError).
 * Throws the store's RoutineLimitError as it is, and RoutineFillError when the fill fails.
 */
export async function saveFirstRoutine(data: SessionSummaryData, name?: string, fillId?: string): Promise<string> {
  const input = firstRoutineInput(data);
  const s = data.session;
  const id =
    fillId ??
    (await createRoutine({ name: name?.trim() ? name.trim() : input.name, dayType: s.dayType === 'rest' ? 'full' : s.dayType, folderId: null }));
  try {
    await syncRoutineToWorkout(id, input.items);
  } catch (e) {
    throw new RoutineFillError(id, e);
  }
  // The routine is saved; a missed "You did these exercises on ..." line is not worth failing it for.
  await markSavedFrom(id, s.dateISO).catch((e: unknown) => console.warn('[finish] could not remember the routine day', e));
  return id;
}

/**
 * What the summary's card shows when the save failed (3.2): the limit reached at the same moment shows the failed
 * line only (no "Try again", no pop-up); a fill error keeps the routine's id so "Try again" fills that routine;
 * any other error offers "Try again" that runs the whole save once more. PURE.
 */
export function routineSaveFailure(e: unknown): { line: string; retry: boolean; fillId: string | null } {
  if (isRoutineLimitError(e)) return { line: SAVE_FIRST_ROUTINE.failed, retry: false, fillId: null };
  if (isRoutineFillError(e)) return { line: SAVE_FIRST_ROUTINE.failed, retry: true, fillId: e.routineId };
  return { line: SAVE_FIRST_ROUTINE.failed, retry: true, fillId: null };
}
