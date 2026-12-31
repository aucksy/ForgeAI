/**
 * Delete one saved workout and report what really happened (Phase 1 — HI-12).
 *
 * Before: one promise covered the delete AND the follow-ups (record reconcile, Health Connect,
 * widgets), so a reconcile error AFTER the delete committed showed "Delete failed" over a
 * workout that was gone. Now:
 *   - only the delete itself can fail the action — and even then, if the workout is in fact
 *     gone (the error came after the commit), it counts as deleted;
 *   - the delete and the records of its exercises are ONE step (R-1132, C-67): both happen or neither;
 *     then Health Connect and the widgets are told;
 *   - when only the records fail, the workout is deleted without them: "deleted, records catch up" (they wait
 *     in the outbox and are worked out again by themselves), never "failed";
 *   - when the exercises of the workout cannot be read, nothing is deleted.
 */
import { getDb } from '@/db';
import { phoneAfterDelete } from '@/tracker/phone/phoneSync';

import { deleteInOneStep } from './prRebuild';
import { removeWorkoutPhotos } from './workoutPhotos';

export interface DeleteDeps {
  exerciseIds: (sessionId: string) => Promise<string[]>;
  /** The delete and the records in one step; `recordsCatchUp`: deleted, but the records come later. */
  deleteSession: (sessionId: string, exerciseIds: string[]) => Promise<{ recordsCatchUp: boolean }>;
  stillThere: (sessionId: string) => Promise<boolean>;
  afterDelete: (sessionId: string) => Promise<void>;
  /** 15 Oct 2026: the workout's photos, rows and files (never throws; the start-up sweep retries). */
  removePhotos?: (sessionId: string) => Promise<void>;
}

export type DeleteOutcome = { deleted: true; recordsCatchUp: boolean } | { deleted: false };

const realDeps: DeleteDeps = {
  exerciseIds: async (sessionId) =>
    (
      await getDb().getAllAsync<{ exercise_id: string }>(
        'SELECT DISTINCT exercise_id FROM set_entries WHERE session_id = ? AND is_warmup = 0',
        [sessionId],
      )
    ).map((r) => r.exercise_id),
  // Queued inside (DS-04): never part of an import's open transaction.
  deleteSession: deleteInOneStep,
  stillThere: async (sessionId) =>
    (await getDb().getFirstAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE id = ?', [sessionId])) != null,
  afterDelete: phoneAfterDelete,
  removePhotos: removeWorkoutPhotos,
};

export async function deleteWorkout(sessionId: string, deps: DeleteDeps = realDeps): Promise<DeleteOutcome> {
  let exerciseIds: string[];
  try {
    exerciseIds = await deps.exerciseIds(sessionId);
  } catch (e) {
    console.warn('[ForgeErr] delete: the exercises of the workout could not be read; nothing is deleted', e);
    return { deleted: false };
  }
  let recordsCatchUp = true;
  try {
    recordsCatchUp = (await deps.deleteSession(sessionId, exerciseIds)).recordsCatchUp;
  } catch {
    // Did the delete land anyway? Only a workout still there is a failed delete.
    const there = await deps.stillThere(sessionId).catch(() => true);
    if (there) return { deleted: false };
  }
  void deps.afterDelete(sessionId).catch(() => undefined);
  if (deps.removePhotos) await deps.removePhotos(sessionId).catch((e: unknown) => console.warn('[ForgeErr] workout photo', e));
  return { deleted: true, recordsCatchUp };
}
