/**
 * R-1287: what the Workout tab reads for its first picture, as ONE round (`useFirstView` runs it), so the page is drawn
 * in one update. No new query: these are the reads the tab and its routines made one by one before.
 */
import { MERGE_PENDING_KEY } from '@/cloud/accountMeta';
import { getMeta } from '@/db';
import type { Reads } from '@/lib/firstView';
import { reportCaught } from '@/lib/reportCaught';
import { readWithRetry } from '@/lib/retryRead';
import { readNoticeRestDay } from '@/lib/workoutNotices';

import type { Folder } from '../db/folderRepo';
import { hasGymPlanRoutines, recentRoutineIds, startedRoutineIds } from '../db/startKinds';
import { useActiveWorkout } from '../store/activeWorkoutStore';
import { getSessionSummary } from './finishSummary';
import { getPlanNow, readPlanGoal, type PlanNow } from './planState';
import { dropStartedFrom, pruneSavedFrom, readSavedFrom } from './routineFromWorkout';
import { ROUTINE_SAVE_KEY, takePendingRoutineSave } from './routineOffer';
import { isRoutineFillError, saveFirstRoutine } from './saveFirstRoutine';
import { getTodayPlan, type TodayInfo } from './todayService';
import { getWorkoutCounts } from './upNextService';
import { getWorkoutFolders } from './workoutFolders';

export interface WorkoutFirst {
  /** The phone knows whether a workout is open (the answer itself stands in the store). */
  draft: true;
  up: TodayInfo;
  /** F438 (D2, D13): how the member starts: the routines of the previous 3 workouts, a gym trainer's plan. */
  kinds: { routineIds: (string | null)[]; gymPlan: boolean };
  plan: PlanNow | null;
  /** R-1143: the days a week that the followed plan states. */
  goal: number | null;
  /** `pending`: old workouts of the account are still on their way to this phone, so `total` is not final. */
  counts: { total: number; daysThisWeek: number; pending: boolean };
  folders: Folder[];
  /** F438 part B: routine id -> the day of the workout it was saved from, until it is started once. */
  savedFrom: Record<string, string>;
  /** The day a notice was closed last. */
  restDay: string | null;
}

/** A read that fails for a moment (at app start) is tried again; one that gives up is reported by its name. */
function tried<T>(where: string, read: () => Promise<T>): () => Promise<T> {
  return async () => {
    try {
      return await readWithRetry(read);
    } catch (e) {
      reportCaught(where, e);
      throw e;
    }
  };
}

function draftKnown(): Promise<true> {
  const known = (s: ReturnType<typeof useActiveWorkout.getState>): boolean => s.hydrated || s.active || s.openingDraft != null;
  if (known(useActiveWorkout.getState())) return Promise.resolve(true);
  return new Promise((resolve) => {
    const off = useActiveWorkout.subscribe((s) => {
      if (!known(s)) return;
      off();
      resolve(true);
    });
  });
}

async function savedFromDays(): Promise<Record<string, string>> {
  const map = await readSavedFrom();
  const ids = Object.keys(map);
  const started = ids.length > 0 ? await startedRoutineIds(ids) : [];
  if (started.length > 0) {
    // Not awaited: the page never waits for the write queue.
    dropStartedFrom(started).catch((e: unknown) => console.warn('[routines] could not drop the started routines', e));
  }
  return pruneSavedFrom(map, started);
}

/** The mark first: workouts that land between the two reads are then in the count. */
async function countsNow(day: string): Promise<WorkoutFirst['counts']> {
  const pending = await getMeta(MERGE_PENDING_KEY).then(
    (v) => v === '1',
    (e: unknown) => {
      console.warn('[ForgeErr] workout tab: the "still coming" mark could not be read', e);
      return true;
    },
  );
  return { ...(await getWorkoutCounts(day)), pending };
}

/**
 * `tipAsk` is called when the read of Up next begins, and what it gives when that read ends (null: it failed). So the
 * muscle tip is worked out as soon as Up next is known, before the page is drawn (`useUpNextGuests`).
 */
export function workoutReads(day: string, tipAsk?: () => (up: TodayInfo | null) => void): Reads<WorkoutFirst> {
  const upNext = tried('workout/up-next-read', () => getTodayPlan(day));
  return {
    draft: draftKnown,
    up: async () => {
      const tell = tipAsk?.();
      try {
        const up = await upNext();
        tell?.(up);
        return up;
      } catch (e) {
        tell?.(null);
        throw e;
      }
    },
    kinds: tried('workout/start-kinds-read', async () => {
      const [routineIds, gymPlan] = await Promise.all([recentRoutineIds(3), hasGymPlanRoutines()]);
      return { routineIds, gymPlan };
    }),
    plan: tried('workout/plan-read', () => getPlanNow()),
    goal: tried('workout/plan-goal-read', readPlanGoal),
    counts: tried('workout/week-count-read', () => countsNow(day)),
    folders: tried('workout/folders-read', getWorkoutFolders),
    savedFrom: savedFromDays,
    restDay: readNoticeRestDay,
  };
}

/**
 * "Save as routine and finish" whose summary never opened (the app was closed): makes that routine now, once, with no
 * card. True = a routine was made. The plain look comes first: a job in the write queue at each open would take the
 * folders' stamp away (`dataStamp`), and they would be read twice.
 */
export async function makePendingRoutine(): Promise<boolean> {
  try {
    if (!(await getMeta(ROUTINE_SAVE_KEY))) return false;
    const held = await takePendingRoutineSave();
    const data = held ? await getSessionSummary(held.sessionId) : null;
    if (!held || !data) return false;
    await saveFirstRoutine(data, held.name);
    return true;
  } catch (e) {
    console.warn('[routines] pending save', e);
    // The routine is there, only its exercises are not: the tab must show it.
    return isRoutineFillError(e);
  }
}
