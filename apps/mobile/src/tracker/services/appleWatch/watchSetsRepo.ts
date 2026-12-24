/**
 * R-1166: what this phone knows about the sets of an Apple Watch (openspec apple-watch-foundation, design.md 3 and 4).
 *
 *   watch_sets      which sets were handled, and the answer each one got
 *   watch_workouts  the rows of a workout as the phone last had them, to match a set that comes after Finish
 *
 * ADDITIVE ONLY: the two tables are made here, the first time the link runs; a phone without the link never has them.
 * They stay on the phone (backupCoverage.ts). "Erase all data" and loading the demo delete the key
 * `watch_link_schema_version` with the other keys; when it is gone, both tables are emptied before their next use, so a
 * row of the old member never stays.
 *
 * NO function here queues itself, but `clearWatchSets`: the others run INSIDE a job of `enqueueWrite`, after
 * `initWatchLinkSchema()` in that same job.
 */
import { getDb, getDbIfOpen, getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import { isLoggable } from '../../engine/logTypes';
import type { DraftExercise } from '../../store/activeWorkoutStore';
import { draftToRichSets } from '../draftSets';
import type { FinalAnswer, SetAnswer, WatchSet } from './linkTypes';
import type { LineRow, SavedSet, SetNumbers, WorkoutLine } from './watchSetOutcome';

const WATCH_LINK_SCHEMA_KEY = 'watch_link_schema_version';
const WATCH_LINK_SCHEMA_VERSION = 1;
/** The store's own key for the open workout (activeWorkoutStore.ts); appleWatchLink.test.ts holds the two together. */
export const DRAFT_KEY = 'activeWorkoutDraft';
/** How long the rows nobody must act on are kept. */
export const KEEP_MS = 90 * 24 * 60 * 60_000;

/**
 * Make the two tables. The key is read EACH time: an erase or the demo may have deleted it since the last job.
 * True = the key was gone, so both tables are new and empty now.
 */
export async function initWatchLinkSchema(): Promise<boolean> {
  if ((await getMeta(WATCH_LINK_SCHEMA_KEY)) != null) return false;
  const db = getDb();
  await db.execAsync(
    `CREATE TABLE IF NOT EXISTS watch_sets (
       id TEXT PRIMARY KEY, workout INTEGER, ex_key TEXT, set_key TEXT, label TEXT, values_sig TEXT,
       w REAL, r INTEGER, rpe REAL, unit TEXT, at INTEGER,
       answer TEXT, detail TEXT, session_id TEXT, handled_at INTEGER
     )`,
  );
  await db.execAsync(
    `CREATE TABLE IF NOT EXISTS watch_workouts (
       workout INTEGER PRIMARY KEY, "rows" TEXT, n_ticked INTEGER, n_all INTEGER, updated_at INTEGER
     )`,
  );
  await db.runAsync('DELETE FROM watch_sets');
  await db.runAsync('DELETE FROM watch_workouts');
  await setMeta(WATCH_LINK_SCHEMA_KEY, String(WATCH_LINK_SCHEMA_VERSION));
  return true;
}

const ANSWERS: readonly FinalAnswer[] = ['saved', 'already', 'differs', 'kept', 'noWorkout', 'unreadable'];

function jsonObject(text: string | null): Record<string, unknown> {
  if (!text) return {};
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch (e) {
    console.warn('[ForgeErr] the numbers beside an Apple Watch answer could not be read; the answer itself stands', e);
    return {};
  }
}

/**
 * The answer this id got before; null = never handled. Its label is empty when only the id was kept (`writeHandled`).
 * Throws when the database cannot be read.
 */
export async function findHandled(id: string): Promise<SetAnswer | null> {
  const row = await getDb().getFirstAsync<{ answer: string; label: string | null; detail: string | null }>(
    'SELECT answer, label, detail FROM watch_sets WHERE id = ?',
    [id],
  );
  const a = ANSWERS.find((x) => x === row?.answer);
  if (!row || !a) return null;
  const d = jsonObject(row.detail);
  const out: SetAnswer = { id, a, label: row.label ?? '' };
  if (typeof d.w === 'number') out.w = d.w;
  if (typeof d.r === 'number') out.r = d.r;
  if (d.unit === 'kg' || d.unit === 'lb') out.unit = d.unit;
  return out;
}

export interface HandledRow {
  set: WatchSet;
  answer: SetAnswer;
  /** The finished workout of the set, when there is one. */
  sessionId: string | null;
  /** `differs`: the numbers the phone kept. */
  phone: SetNumbers | null;
  handledAt: number;
}

/**
 * Note that a set was handled. The first answer of an id stands. A set with no workout here, or one that cannot be read,
 * may be the old member's after an erase, and nobody has to act on it: only its id, the answer and the time are kept.
 */
export async function writeHandled(h: HandledRow): Promise<void> {
  const { set, answer } = h;
  if (answer.a === 'noWorkout' || answer.a === 'unreadable') {
    await getDb().runAsync('INSERT INTO watch_sets (id, answer, handled_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING', [
      set.id,
      answer.a,
      h.handledAt,
    ]);
    return;
  }
  const detail = { w: answer.w, r: answer.r, unit: answer.unit, ...(h.phone ? { phone: h.phone } : {}) };
  await getDb().runAsync(
    `INSERT INTO watch_sets
       (id, workout, ex_key, set_key, label, values_sig, w, r, rpe, unit, at, answer, detail, session_id, handled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO NOTHING`,
    [
      set.id,
      set.workout,
      set.exKey,
      set.setKey,
      set.label,
      set.values,
      set.w,
      set.r,
      set.rpe,
      set.unit,
      set.at,
      answer.a,
      JSON.stringify(detail),
      h.sessionId,
      h.handledAt,
    ],
  );
}

/** The rows of a workout as they are now, and how many sets Finish would save. PURE. */
export function lineOf(exercises: readonly DraftExercise[]): WorkoutLine {
  const rows: LineRow[] = [];
  for (const ex of exercises) {
    const lt = ex.logType ?? 'weight_reps';
    for (const s of ex.sets) {
      const numbers: SetNumbers = {
        weightKg: s.weightKg,
        reps: s.reps,
        durationSec: s.durationSec ?? null,
        distanceM: s.distanceM ?? null,
      };
      // A ticked row whose numbers were deleted since is not saved by Finish, so it does not count as saved here.
      rows.push({ exKey: ex.key, setKey: s.key, done: s.done && isLoggable(lt, numbers), lt, exerciseId: ex.exerciseId, ...numbers });
    }
  }
  return {
    rows,
    nTicked: draftToRichSets(exercises, { tickedOnly: true }).length,
    nAll: draftToRichSets(exercises, { tickedOnly: false }).length,
  };
}

export async function noteWorkout(state: { workout: number; line: WorkoutLine; at: number }): Promise<void> {
  const { workout, line, at } = state;
  await getDb().runAsync(
    `INSERT INTO watch_workouts (workout, "rows", n_ticked, n_all, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(workout) DO UPDATE SET
       "rows" = excluded."rows", n_ticked = excluded.n_ticked, n_all = excluded.n_all, updated_at = excluded.updated_at`,
    [workout, JSON.stringify(line.rows), line.nTicked, line.nAll, at],
  );
}

/** The rows are no longer kept up to date: no note is better than an old one. A set after Finish is then `kept`. */
export async function dropNote(workout: number): Promise<void> {
  await getDb().runAsync('DELETE FROM watch_workouts WHERE workout = ?', [workout]);
}

/** What the DATABASE says about a workout; the store may know more (appleWatchLink.ts). */
export type SavedWorkout =
  /** It is the saved open workout. */
  | { kind: 'draft'; exercises: DraftExercise[] }
  | { kind: 'finished'; sessionId: string; line: WorkoutLine | null; savedSets: SavedSet[] }
  /** Both places were read, and it is in neither. */
  | { kind: 'none' }
  /** Something could not be read: nobody may say that the workout is gone. */
  | { kind: 'unknown' };

/** The saved open workout first, then the finished ones. Never throws: a failed read is `unknown`. */
export async function readWorkoutState(workout: number): Promise<SavedWorkout> {
  try {
    const raw = await getMeta(DRAFT_KEY);
    if (raw) {
      // Not JSON: the workout in it may be this one. The throw below makes it `unknown`.
      const snap = JSON.parse(raw) as { startedAt?: unknown; exercises?: unknown; editingSessionId?: unknown } | null;
      // An edit left open by an old version is no workout in progress (the store drops it too).
      if (snap && snap.startedAt === workout && !snap.editingSessionId) {
        if (!Array.isArray(snap.exercises)) return { kind: 'unknown' };
        return { kind: 'draft', exercises: snap.exercises as DraftExercise[] };
      }
    }
    const db = getDb();
    const session = await db.getFirstAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE started_at = ?', [workout]);
    if (!session) return { kind: 'none' };
    const savedSets = await db.getAllAsync<SavedSet>(
      `SELECT exercise_id AS exerciseId, weight_kg AS weightKg, reps, duration_sec AS durationSec, distance_m AS distanceM
         FROM set_entries WHERE session_id = ?`,
      [session.id],
    );
    const noted = await db.getFirstAsync<{ rows: string | null; n_ticked: number; n_all: number }>(
      'SELECT "rows" AS "rows", n_ticked, n_all FROM watch_workouts WHERE workout = ?',
      [workout],
    );
    const rows: unknown = noted?.rows ? JSON.parse(noted.rows) : null;
    const line = noted && Array.isArray(rows) ? { rows: rows as LineRow[], nTicked: noted.n_ticked, nAll: noted.n_all } : null;
    return { kind: 'finished', sessionId: session.id, line, savedSets };
  } catch (e) {
    console.warn('[ForgeErr] a workout could not be read for an Apple Watch set; the set waits', e);
    return { kind: 'unknown' };
  }
}

/** After 90 days: the sets nobody must act on, and the workouts that no kept or differing set still points at. */
export async function deleteOld(now: number): Promise<void> {
  const before = now - KEEP_MS;
  await getDb().runAsync("DELETE FROM watch_sets WHERE answer IN ('saved', 'already', 'noWorkout', 'unreadable') AND handled_at < ?", [before]);
  await getDb().runAsync(
    `DELETE FROM watch_workouts WHERE updated_at < ?
       AND workout NOT IN (SELECT workout FROM watch_sets WHERE answer IN ('kept', 'differs') AND workout IS NOT NULL)`,
    [before],
  );
}

/**
 * "Erase all data": both tables are empty. A phone that never had them (Android, an iPhone without the link) is left as
 * it is: nothing is made only to be emptied. Queues itself.
 */
export async function clearWatchSets(): Promise<void> {
  if (!getDbIfOpen()) return;
  await enqueueWrite(async () => {
    const db = getDb();
    const there = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('watch_sets', 'watch_workouts')",
    );
    if (there.some((t) => t.name === 'watch_sets')) await db.runAsync('DELETE FROM watch_sets');
    if (there.some((t) => t.name === 'watch_workouts')) await db.runAsync('DELETE FROM watch_workouts');
  });
}
