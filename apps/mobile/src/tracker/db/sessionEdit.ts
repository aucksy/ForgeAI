/**
 * Save corrections to an already-logged workout — Phase W4.
 *
 * A session's sets are REPLACED wholesale (the draft the user just edited is the
 * truth) rather than diffed: set ids are internal, `addSets` renumbers per
 * (session, exercise) anyway, and a diff would have to reproduce that numbering by
 * hand. Replacing reuses the frozen write path exactly as a fresh save does.
 *
 * PERSONAL RECORDS are the subtle part. `personal_records` is an EVENT log: a row
 * exists only where a lift first beat everything before it. So an edit has to undo
 * and redo that judgement in both directions:
 *   1. drop this session's PR rows — otherwise correcting 100 kg down to 90 kg
 *      leaves a row still claiming 100;
 *   2. re-run the frozen `checkAndRecordPrs` (via addSets) against history strictly
 *      before the session's — which is why the session row is updated FIRST, so a
 *      changed date is already in effect when the comparison runs;
 *   3. reconcile every exercise the edit touched (added OR removed), because a
 *      lowered set can promote a later, smaller lift that never earned its own row
 *      — the same hole `deleteSessionAndReconcile` fixes after a delete.
 *
 * No frozen file is edited: `addSetsWithMeta` → frozen `addSets` keeps set
 * numbering and PR detection, and `rebuildRecordsSoon` works the other workouts' records out.
 */
import { getDb } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';
import { rememberOriginalStart } from '@/tracker/db/importKeys';
import { addSetsWithMeta } from '@/tracker/db/trackerSets';
import type { RichSet } from '@/tracker/db/trackerSets';
import { rebuildRecordsSoon, withRecordsNote } from '@/tracker/services/prRebuild';
import type { DayType } from '@/types/models';

export interface SessionEdits {
  dateISO: string;
  dayType: DayType;
  notes: string | null;
  /** Epoch ms. Moved with the date so the session sorts on the day it now claims. */
  startedAt: number;
  endedAt: number | null;
  /** The complete new set list, in display order. */
  sets: RichSet[];
}

export class SessionGoneError extends Error {
  constructor() {
    super('That workout no longer exists.');
    this.name = 'SessionGoneError';
  }
}

/** Exercise ids affected by the edit: everything it removed plus everything it now has. */
async function affectedExerciseIds(sessionId: string, next: RichSet[]): Promise<string[]> {
  const before = await getDb().getAllAsync<{ exercise_id: string }>(
    'SELECT DISTINCT exercise_id FROM set_entries WHERE session_id = ? AND is_warmup = 0',
    [sessionId],
  );
  const ids = new Set(before.map((r) => r.exercise_id));
  for (const s of next) if (!s.isWarmup) ids.add(s.exerciseId);
  return [...ids];
}

export interface SaveResult {
  /**
   * False when the edit COMMITTED but the record reconciliation that follows it
   * failed. The workout is saved either way; only the PR list may lag, so the
   * caller must not report this as "nothing was saved".
   */
  reconciled: boolean;
}

/**
 * Apply the edit. Throws `SessionGoneError` if the session was deleted meanwhile
 * (e.g. from another screen while a draft sat open), rather than resurrecting it.
 * Runs as one job in the app-wide write queue (DS-04).
 */
export function saveSessionEdits(sessionId: string, edits: SessionEdits): Promise<SaveResult> {
  return enqueueWrite(() => saveSessionEditsUnqueued(sessionId, edits));
}

/**
 * The same save, for a caller ALREADY running inside an `enqueueWrite` job (never call it
 * outside one). `inTransaction` runs last inside the edit's own transaction — the live
 * workout store clears its draft there, so the edit and the draft-clear commit together.
 */
export async function saveSessionEditsUnqueued(
  sessionId: string,
  edits: SessionEdits,
  opts: { inTransaction?: () => Promise<void> } = {},
): Promise<SaveResult> {
  const db = getDb();
  const exists = await db.getFirstAsync<{ id: string; started_at: number; date_iso: string }>(
    'SELECT id, started_at, date_iso FROM workout_sessions WHERE id = ?',
    [sessionId],
  );
  if (!exists) throw new SessionGoneError();

  const affected = await affectedExerciseIds(sessionId, edits.sets);

  // ONE transaction on the SHARED connection (non-exclusive, like hevyImport and
  // finish()) so the frozen repos join it: a failure rolls the whole edit back
  // rather than leaving a session stripped of its sets. The records note stands before it (R-1132).
  const recordsDone = await withRecordsNote(() => db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE workout_sessions
         SET date_iso = ?, day_type = ?, notes = ?, started_at = ?, ended_at = ?
       WHERE id = ?`,
      [edits.dateISO, edits.dayType, edits.notes, edits.startedAt, edits.endedAt, sessionId],
    );
    // HI-03: a moved workout keeps its import key — its FIRST start is remembered, so a
    // re-import of the same file still knows it (and never brings it back as a duplicate).
    const oldStart = Number(exists.started_at);
    if (Number.isFinite(oldStart) && oldStart !== edits.startedAt && typeof exists.date_iso === 'string') {
      await rememberOriginalStart(sessionId, { startedAt: oldStart, dateISO: exists.date_iso });
    }
    await db.runAsync('DELETE FROM personal_records WHERE session_id = ?', [sessionId]);
    await db.runAsync('DELETE FROM set_entries WHERE session_id = ?', [sessionId]);
    // Frozen path: auto set_number per (session, exercise) + PR detection, then the
    // additive rpe/set_type/note/superset columns.
    await addSetsWithMeta(sessionId, edits.sets);
    // Phase 4: an easy-week workout stays out of the frozen PR log after an edit too.
    await db.runAsync(
      'DELETE FROM personal_records WHERE session_id = ? AND EXISTS (SELECT 1 FROM workout_sessions WHERE id = ? AND easy_week = 1)',
      [sessionId, sessionId],
    );
    if (opts.inTransaction) await opts.inTransaction();
  }));

  // Outside the transaction: the records of OTHER sessions are worked out again. It never
  // throws, because the edit itself has already committed and the caller would otherwise tell
  // the member their workout wasn't saved; a failure or a close of the app is made good later
  // (a note waits in the outbox). `(job) => job()`: this runs in a queued job already, and a
  // second queue here would wait for ever.
  const reconciled = await rebuildRecordsSoon(affected, (job) => job());
  await recordsDone();
  return { reconciled };
}
