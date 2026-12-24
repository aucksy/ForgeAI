/**
 * PR reconciliation after a session delete.
 *
 * Personal records are an EVENT log: `personal_records` gets a row only when a
 * lift FIRST beats the prior best (frozen `checkAndRecordPrs`), and the frozen
 * `deleteSession` drops the rows tied to the deleted session. That can leave the
 * PR list understating reality: a lower — but still record-worthy — set that was
 * logged AFTER a higher (now-deleted) PR never earned its own row, so once the
 * higher session is gone, `getAllPrs` (a MAX over surviving rows) reports a value
 * below the true best still present in `set_entries`.
 *
 * Fix, without touching the frozen repos: for each affected exercise, find the
 * session that holds the best SURVIVING working set (by weight, and by e1RM) and
 * re-run the frozen, idempotent `checkAndRecordPrs` on it. That session's top now
 * leads all history before it, so a correct PR row is (re)recorded — and because
 * `checkAndRecordPrs` upserts per (session, exercise, kind), a re-run is a no-op
 * when the list is already correct. Bounded: ≤2 sessions re-checked per exercise.
 */
import { getDb, getMeta, setMeta } from '@/db';
import { inOneStep } from '@/db/oneStep';
import { E1RM_SQL, checkAndRecordPrs } from '@/db/repos/prRepo';
import { deleteSession as deleteSessionRow } from '@/db/repos/workoutRepo';
import { enqueueWrite } from '@/db/writeQueue';
import { E1RM_MAX_REPS } from '@/lib/e1rm';
import { keepOutbox, readOutbox, settleOutbox } from '@/lib/outbox';
import { rebuildRecordLog } from '@/tracker/db/exerciseManage';
import { phoneAfterDelete } from '@/tracker/phone/phoneSync';

/** R-764 (D-46): the outbox kind for a records rebuild that failed. */
export const RECORDS_REBUILD_KIND = 'records-rebuild';
/** At most this many exercises wait in one kept rebuild (the newest win). */
const RECORDS_REBUILD_MAX = 2000;

function exerciseIdsOf(data: unknown): string[] {
  const ids = (data as { ids?: unknown } | null)?.ids;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
}
function mergeExerciseIds(old: unknown, add: unknown): { ids: string[] } {
  return { ids: [...new Set([...exerciseIdsOf(old), ...exerciseIdsOf(add)])].slice(-RECORDS_REBUILD_MAX) };
}

/** Stands for "each exercise with sets": the note before a restore, whose exercises are not known yet. */
export const EVERY_EXERCISE = '*';
/** Rebuilds that run now, by exercise: the end of one never takes the note of another away. */
const running = new Map<string, number>();
function begin(ids: readonly string[]): void {
  for (const id of ids) running.set(id, (running.get(id) ?? 0) + 1);
}
/** Ends a run; the ids that no other run holds. */
function end(ids: readonly string[]): string[] {
  const free: string[] = [];
  for (const id of ids) {
    const n = (running.get(id) ?? 1) - 1;
    if (n > 0) running.set(id, n);
    else {
      running.delete(id);
      free.push(id);
    }
  }
  return free;
}
/** Keep a records rebuild for later (the outbox tries it by itself). Never throws. */
export async function keepRecordsRebuild(ids: readonly string[]): Promise<void> {
  const list = [...new Set(ids)];
  if (list.length > 0) await keepOutbox(RECORDS_REBUILD_KIND, 'all', { ids: list }, { merge: mergeExerciseIds });
}
function settleRecords(done: readonly string[]): Promise<void> {
  const gone = new Set(done);
  return settleOutbox(RECORDS_REBUILD_KIND, 'all', (old) => {
    const ids = exerciseIdsOf(old).filter((id) => !gone.has(id));
    return ids.length > 0 ? { ids } : null;
  });
}
/** One step for each exercise. INSIDE a queued job, never inside a transaction. */
async function rebuildEach(ids: readonly string[]): Promise<void> {
  for (const id of ids) await inOneStep(() => reconcilePrsForExercises([id]));
}
/**
 * Ends a held note. No word, or true: the records are right (or nothing was saved), so the note goes. False: they are
 * not, so it stays for the outbox. A second call does nothing. Never throws.
 */
export type RecordsDone = (worked?: boolean) => Promise<void>;
/** The "every exercise" note stands for more than the holds that run now (an older rebuild did not work): it stays. */
let everyOwed = false;
/**
 * Before sets change: a note to rebuild every record waits until the answer is called (R-1132, C-67). A note that was
 * there before stays. Inside a queued job it is held before the outbox can send it. Never throws.
 */
export async function holdRecordsRebuild(): Promise<RecordsDone> {
  const first = !running.has(EVERY_EXERCISE);
  if (first) everyOwed = false;
  begin([EVERY_EXERCISE]);
  await keepOutbox(RECORDS_REBUILD_KIND, 'all', { ids: [EVERY_EXERCISE] }, {
    merge: (old, add) => {
      if (first && exerciseIdsOf(old).includes(EVERY_EXERCISE)) everyOwed = true;
      return mergeExerciseIds(old, add);
    },
  });
  let over = false;
  return async (worked = true) => {
    if (over) return;
    over = true;
    if (!worked) everyOwed = true;
    const free = end([EVERY_EXERCISE]);
    if (free.length > 0 && !everyOwed) await settleRecords(free);
  };
}
/**
 * Save sets with the note held from BEFORE the save (`save` = one transaction), so a close of the app right after it
 * leaves no record wrong. INSIDE a queued job. The save fails: nothing changed, the note goes, the error comes out.
 * It worked: call the answer when the records are worked out. `ids` = a plain new workout: only an exercise whose
 * records count from a day needs work after it, so without one there is no note, only one read.
 */
export async function withRecordsNote(save: () => Promise<void>, ids?: readonly string[]): Promise<RecordsDone> {
  const done = ids && !(await anyRecordStart(ids)) ? async () => undefined : await holdRecordsRebuild();
  try {
    await save();
  } catch (e) {
    await done();
    throw e;
  }
  return done;
}

/**
 * R-764 (D-46): rebuild the records of these exercises after a restore, an import, an edit, an erase of demo data or
 * a cloud copy. A note in the outbox stands BEFORE the first change and goes when all is done, so a close of the app
 * at any moment is made good later (R-1132, C-67). Tried at once, each exercise in its own step (inside the write
 * queue, `run`); when that fails the note stays and the records are rebuilt later, silently (no "new record" alert).
 * True = done now. Never throws.
 */
export async function rebuildRecordsSoon(ids: readonly string[], run: (job: () => Promise<void>) => Promise<void> = enqueueWrite): Promise<boolean> {
  const list = [...new Set(ids)];
  if (list.length === 0) return true;
  begin(list);
  await keepRecordsRebuild(list);
  let failed: { e: unknown } | null = null;
  try {
    await run(() => rebuildEach(list));
  } catch (e) {
    failed = { e };
  }
  const free = end(list);
  if (failed) {
    console.warn('[ForgeErr] records rebuild failed; kept to try again', failed.e);
    return false;
  }
  await settleRecords(free);
  return true;
}

/**
 * R-764: the outbox's sender for a kept records rebuild (lib/outboxSenders.ts). It keeps no new note: the outbox holds
 * the item until the send ends, and a note made during the send would be sent again and again.
 */
export async function sendRecordsRebuild(data: unknown): Promise<'sent' | 'drop'> {
  const ids = exerciseIdsOf(data);
  if (ids.length === 0) return 'drop';
  // A throw is a "try again" in the outbox.
  await enqueueWrite(async () => {
    const every = ids.includes(EVERY_EXERCISE)
      ? (await getDb().getAllAsync<{ exercise_id: string }>('SELECT DISTINCT exercise_id FROM set_entries WHERE is_warmup = 0')).map((r) => r.exercise_id)
      : [];
    await rebuildEach([...new Set([...ids.filter((id) => id !== EVERY_EXERCISE), ...every])]);
  });
  return 'sent';
}

/** A database from before v14 has no `records_from`: then no exercise counts from a day. Any other error is not "none". */
function noStartColumn(e: unknown): boolean {
  return /no such column/i.test(e instanceof Error ? e.message : String(e));
}

/** Of these exercises, the ones whose records count from a day (tracker schema v14). */
export async function exercisesWithRecordStart(exerciseIds: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const unique = [...new Set(exerciseIds)];
  for (let i = 0; i < unique.length; i += 400) {
    const chunk = unique.slice(i, i + 400);
    const rows = await getDb()
      .getAllAsync<{ exercise_id: string }>(
        `SELECT exercise_id FROM exercise_prefs WHERE records_from IS NOT NULL AND exercise_id IN (${chunk.map(() => '?').join(', ')})`,
        chunk,
      )
      .catch((e: unknown) => {
        if (noStartColumn(e)) return [] as { exercise_id: string }[];
        throw e;
      });
    for (const r of rows) out.add(r.exercise_id);
  }
  return out;
}

/** Does one of these exercises count its records from a day? Not readable = yes, the safe side. Never throws. */
async function anyRecordStart(ids: readonly string[]): Promise<boolean> {
  try {
    return (await exercisesWithRecordStart(ids)).size > 0;
  } catch (e) {
    console.warn('[ForgeErr] records that count from a day could not be read before a save; a note is kept', e);
    return true;
  }
}

/**
 * Re-record leading PRs for these exercises from their surviving working sets.
 *
 * v14 ("Start records fresh"): an exercise whose records count from a day has its record log
 * rebuilt from that day on instead — the frozen detector compares with ALL history, so a lighter
 * best at the new gym would otherwise never get its row (and an old row would linger).
 */
export async function reconcilePrsForExercises(exerciseIds: string[]): Promise<void> {
  const db = getDb();
  const sessionIds = new Set<string>();
  const seen = new Set<string>();
  const fresh = await exercisesWithRecordStart(exerciseIds);
  for (const exerciseId of exerciseIds) {
    if (seen.has(exerciseId)) continue;
    seen.add(exerciseId);
    if (fresh.has(exerciseId)) {
      await rebuildRecordLog(exerciseId);
      continue;
    }
    // Session holding the heaviest surviving working set. Tie-break on the
    // EARLIEST session (started_at ASC): checkAndRecordPrs only records on a
    // STRICT beat of prior history, so the earliest holder of the max value is
    // the one whose prior sits strictly below it — a later tied holder would
    // see an equal prior and record nothing, leaving the PR uncorrected.
    const byWeight = await db.getFirstAsync<{ session_id: string }>(
      `SELECT se.session_id AS session_id
       FROM set_entries se JOIN workout_sessions ws ON ws.id = se.session_id
       WHERE se.exercise_id = ? AND se.is_warmup = 0 AND COALESCE(ws.easy_week, 0) = 0
       ORDER BY se.weight_kg DESC, ws.started_at ASC LIMIT 1`,
      [exerciseId],
    );
    // …and the earliest holder of the best surviving e1RM (may be a different session).
    const byE1rm = await db.getFirstAsync<{ session_id: string }>(
      `SELECT se.session_id AS session_id
       FROM set_entries se JOIN workout_sessions ws ON ws.id = se.session_id
       WHERE se.exercise_id = ? AND se.is_warmup = 0 AND COALESCE(ws.easy_week, 0) = 0
       ORDER BY (${E1RM_SQL}) DESC, ws.started_at ASC LIMIT 1`,
      [exerciseId],
    );
    if (byWeight) sessionIds.add(byWeight.session_id);
    if (byE1rm) sessionIds.add(byE1rm.session_id);
  }
  for (const sessionId of sessionIds) {
    await checkAndRecordPrs(sessionId);
  }
}

export const SINGLE_FIX_KEY = 'pr_single_e1rm_fix';

/**
 * Once per install (Phase 3 review): an older version stored a single's 1-rep max with the
 * formula (100 kg × 1 as 103.3). Put those rows right, then re-record the leaders of each
 * exercise touched — a set that truly beat the single (95 × 2 = 101.3) was hidden by the
 * inflated number and never got its row. Run it inside the write queue.
 */
export async function fixSingleE1rmRecords(): Promise<void> {
  if ((await getMeta(SINGLE_FIX_KEY)) === '1') return;
  const db = getDb();
  const rows = await db.getAllAsync<{ exercise_id: string }>(
    "SELECT DISTINCT exercise_id FROM personal_records WHERE kind = 'e1rm' AND reps = 1 AND value > weight_kg",
  );
  // R-1132 (C-67): each exercise in its own step, the "done" mark only after the last one.
  for (const { exercise_id: id } of rows) {
    await inOneStep(async () => {
      await db.runAsync("UPDATE personal_records SET value = weight_kg WHERE kind = 'e1rm' AND reps = 1 AND value > weight_kg AND exercise_id = ?", [id]);
      await reconcilePrsForExercises([id]);
    });
  }
  await setMeta(SINGLE_FIX_KEY, '1');
}

export const LONG_SET_FIX_KEY = 'pr_long_set_e1rm_fix';

/**
 * Once per install — 13 Oct 2026 audit (B1): an older version stored a long set's 1-rep max with
 * every rep counted (70 kg × 25 as 128.3 kg, over 100 kg × 5's 116.7), so Home's strength numbers
 * and the coach named a lighter set as the member's best, and a truly heavier later set (105 × 5 =
 * 122.5) was hidden behind it and never got its row. Reps above 12 now count as 12 (`lib/e1rm`).
 * Each exercise with such a row has its record log rebuilt from its sets by today's rule. Run it
 * inside the write queue.
 */
export async function fixLongSetE1rmRecords(): Promise<void> {
  if ((await getMeta(LONG_SET_FIX_KEY)) === '1') return;
  const rows = await getDb().getAllAsync<{ exercise_id: string }>(
    `SELECT DISTINCT exercise_id FROM personal_records WHERE kind = 'e1rm' AND reps > ${E1RM_MAX_REPS}`,
  );
  for (const r of rows) await inOneStep(() => rebuildRecordLog(r.exercise_id));
  await setMeta(LONG_SET_FIX_KEY, '1');
}

export const LIGHTER_SET_FIX_KEY = 'pr_lighter_set_e1rm_fix';

/**
 * Once per install — 16 Oct 2026 (owner rule, wave-1 review item 2): an older version stored a
 * 1-rep-max record for a LIGHTER set (85 kg × 12 after 100 kg × 5), which then hid a truly
 * heavier record (110 × 2) from Home's strength numbers and the coach. Each exercise with such a
 * row has its record log rebuilt by today's rule (`e1rmRecordOf`). Run it inside the write queue.
 */
export async function fixLighterSetE1rmRecords(): Promise<void> {
  if ((await getMeta(LIGHTER_SET_FIX_KEY)) === '1') return;
  const rows = await getDb().getAllAsync<{ exercise_id: string }>(
    `SELECT DISTINCT a.exercise_id AS exercise_id
       FROM personal_records a JOIN workout_sessions sa ON sa.id = a.session_id
      WHERE a.kind = 'e1rm' AND EXISTS (
            SELECT 1 FROM personal_records b JOIN workout_sessions sb ON sb.id = b.session_id
             WHERE b.exercise_id = a.exercise_id AND b.kind = 'e1rm' AND sb.started_at < sa.started_at AND b.weight_kg > a.weight_kg)`,
  );
  // Wave-2 review: each lift in its own transaction (a crash mid-lift keeps its old rows), and the
  // "done" mark only after every lift — a failure tries again next launch.
  const db = getDb();
  for (const r of rows) await db.withTransactionAsync(() => rebuildRecordLog(r.exercise_id));
  await setMeta(LIGHTER_SET_FIX_KEY, '1');
}

/** The exercises could not be read: every record is worked out again later (the outbox), so none stays wrong. */
async function keepEveryRecord(e: unknown): Promise<void> {
  console.warn('[ForgeErr] records that count from a day could not be read; all records are kept to try again', e);
  if (running.has(EVERY_EXERCISE)) everyOwed = true;
  await keepRecordsRebuild([EVERY_EXERCISE]);
}

/**
 * After a workout is saved or edited (v14): the frozen detector that ran inside the save compares
 * with every workout ever, so an exercise whose records count from a day may be missing a row.
 * Rebuild those exercises' logs. Queued — never call it from inside an `enqueueWrite` job. Never throws.
 */
export async function reconcileRecordStartsForSession(sessionId: string): Promise<void> {
  let rows: { exercise_id: string }[];
  try {
    rows = await getDb().getAllAsync<{ exercise_id: string }>(
      `SELECT DISTINCT se.exercise_id AS exercise_id
         FROM set_entries se JOIN exercise_prefs p ON p.exercise_id = se.exercise_id
        WHERE se.session_id = ? AND se.is_warmup = 0 AND p.records_from IS NOT NULL`,
      [sessionId],
    );
  } catch (e) {
    if (!noStartColumn(e)) await keepEveryRecord(e);
    return;
  }
  await rebuildRecordsSoon(rows.map((r) => r.exercise_id));
}

/**
 * Audit Phase 9 review: every exercise whose records count from a day gets its record log rebuilt
 * (after an import, whose own record pass compares with every workout ever). Queued — never call
 * it from inside an `enqueueWrite` job. Nothing to do (the usual case) costs one read. Never throws.
 */
export async function reconcileAllRecordStarts(): Promise<void> {
  let rows: { exercise_id: string }[];
  try {
    rows = await getDb().getAllAsync<{ exercise_id: string }>('SELECT exercise_id FROM exercise_prefs WHERE records_from IS NOT NULL');
  } catch (e) {
    if (!noStartColumn(e)) await keepEveryRecord(e);
    return;
  }
  await rebuildRecordsSoon(rows.map((r) => r.exercise_id));
}

/** Delete a workout and put the records right in ONE step. When only the records fail: the delete alone, records later. */
export async function deleteInOneStep(sessionId: string, exerciseIds: readonly string[]): Promise<{ recordsCatchUp: boolean }> {
  try {
    await enqueueWrite(() =>
      inOneStep(async () => {
        await deleteSessionRow(sessionId);
        await reconcilePrsForExercises([...new Set(exerciseIds)]);
      }),
    );
    return { recordsCatchUp: false };
  } catch (e) {
    console.warn('[ForgeErr] delete: the records step failed; the workout is deleted without it', e);
  }
  // Kept BEFORE the delete: a close between the two costs one extra rebuild, never a wrong record. In the same queued
  // job, and held: neither a rebuild that ends now nor the outbox takes the note away before the delete.
  const ids = [...new Set(exerciseIds)];
  await enqueueWrite(async () => {
    begin(ids);
    try {
      await keepRecordsRebuild(ids);
      await inOneStep(() => deleteSessionRow(sessionId));
    } finally {
      end(ids);
    }
  });
  if (await noteWaits(ids)) return { recordsCatchUp: true };
  // The phone store did not write the note (a full phone), so no later start knows of it: tried again now.
  return { recordsCatchUp: !(await rebuildRecordsSoon(ids)) };
}
/** Is the rebuild of these exercises on the phone, for later? */
async function noteWaits(ids: readonly string[]): Promise<boolean> {
  const kept = new Set((await readOutbox()).filter((x) => x.kind === RECORDS_REBUILD_KIND).flatMap((x) => exerciseIdsOf(x.data)));
  return kept.has(EVERY_EXERCISE) || ids.every((id) => kept.has(id));
}

/** The coach's delete: the workout and the records of its exercises in one step (deleteInOneStep). */
export async function deleteSessionAndReconcile(sessionId: string): Promise<void> {
  const db = getDb();
  const rows = await db.getAllAsync<{ exercise_id: string }>(
    'SELECT DISTINCT exercise_id FROM set_entries WHERE session_id = ? AND is_warmup = 0',
    [sessionId],
  );
  const exerciseIds = rows.map((r) => r.exercise_id);
  await deleteInOneStep(sessionId, exerciseIds);
  // v0.27.0: out of Health Connect too, and the widgets redone.
  void phoneAfterDelete(sessionId);
}
