/**
 * History read for the progression engine (`tracker/engine/progression.ts`).
 *
 * Same session bounding as `getBoundedExerciseHistory` (working sets only, newest
 * sessions first, the limit applied in SQL), plus the tracker columns the engine
 * needs: `set_type` (drop sets are ignored), `rpe` (effort credit) and, since Phase 2,
 * `duration_sec` (timed holds). Older rows that predate those columns read as
 * 'normal' / no RPE / no time.
 */
import { getDb } from '@/db';
import { isLoadMode, type LoadMode } from '@/tracker/engine/logTypes';
import type { ProgSession, ProgSet, ProgSetType } from '@/tracker/engine/progression';
import { isLongRest } from '@/tracker/engine/restTaken';

import { CARD_LOOKBACK, historyScopeSql, type HistoryScope } from './historyScope';

interface Row {
  session_id: string;
  date_iso: string;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  set_type: string | null;
  duration_sec?: number | null;
  /** TG-03: the counting the set was logged with (NULL = the exercise's current one). */
  load_mode?: string | null;
  /** F73 (schema v16): the rest taken before the set and the rest planned (NULL = not measured). */
  rest_sec?: number | null;
  rest_plan_sec?: number | null;
}

const TYPES: readonly ProgSetType[] = ['normal', 'warmup', 'drop', 'failure'];

export async function getProgressionHistory(
  exerciseId: string,
  limit: number,
  /**
   * TG-05 (schema v10): only the sets of this card of the lift (heavy Bench = 0, back-off = 1),
   * so each card gets its own Target. Older sets count as the first card. Absent = every set.
   *
   * Review fix (#11): a later card (1, 2…) with no history of its own — every set saved before
   * cards were numbered reads as card 0 — falls back to the lift's first-card history, so the
   * first back-off card after the update gets a real Target, not "first time". F350 review (A1):
   * also when its own last sets are further back than PREVIOUS looks (`CARD_LOOKBACK`).
   */
  opts: { card?: number } = {},
): Promise<ProgSession[]> {
  if (limit <= 0) return [];
  if (opts.card != null && opts.card > 0) return (await getProgressionHistoryMany([{ exerciseId, card: opts.card }], limit))[0];
  return readHistory(exerciseId, limit, opts.card);
}

async function readHistory(exerciseId: string, limit: number, cardIndex: number | undefined): Promise<ProgSession[]> {
  const opts = { card: cardIndex };
  const card = opts.card != null ? 'AND COALESCE(se.card_index, 0) = ?' : '';
  const card2 = opts.card != null ? 'AND COALESCE(s2.card_index, 0) = ?' : '';
  const args: (string | number)[] =
    opts.card != null ? [exerciseId, opts.card, exerciseId, opts.card, limit] : [exerciseId, exerciseId, limit];
  // Phase 4: easy-week workouts never move the Target (half the sets, the same weight, reps
  // left in the tank) — next week picks up from the last normal week.
  const rows = await getDb().getAllAsync<Row>(
    `SELECT se.session_id, ws.date_iso AS date_iso, se.weight_kg, se.reps, se.rpe, se.set_type, se.duration_sec, se.load_mode,
            se.rest_sec, se.rest_plan_sec
       FROM set_entries se
       JOIN workout_sessions ws ON ws.id = se.session_id
      WHERE se.exercise_id = ? ${card} AND se.is_warmup = 0 AND COALESCE(ws.easy_week, 0) = 0
        AND se.session_id IN (
          SELECT s2.session_id
            FROM set_entries s2
            JOIN workout_sessions w2 ON w2.id = s2.session_id
           WHERE s2.exercise_id = ? ${card2} AND s2.is_warmup = 0 AND COALESCE(w2.easy_week, 0) = 0
           GROUP BY s2.session_id
           ORDER BY MAX(w2.started_at) DESC, MAX(w2.date_iso) DESC
           LIMIT ?
        )
      ORDER BY ws.started_at DESC, ws.date_iso DESC, se.set_number ASC`,
    args,
  );
  return groupRows(rows);
}

/** Pure grouping (exported for tests): rows in session order → sessions with typed sets. */
export function groupRows(rows: Row[]): ProgSession[] {
  const out: ProgSession[] = [];
  const bySession = new Map<string, ProgSession>();
  for (const r of rows) {
    let s = bySession.get(r.session_id);
    if (!s) {
      s = { dateISO: r.date_iso, sets: [] };
      bySession.set(r.session_id, s);
      out.push(s);
    }
    const t = (r.set_type ?? 'normal') as ProgSetType;
    const set: ProgSet = {
      weightKg: r.weight_kg,
      reps: r.reps,
      rpe: r.rpe == null ? null : Number(r.rpe),
      setType: TYPES.includes(t) ? t : 'normal',
    };
    if (r.duration_sec != null) set.durationSec = Number(r.duration_sec);
    if (isLoadMode(r.load_mode)) set.loadMode = r.load_mode;
    // F73: done after a much longer rest than planned (its reps never raise the Target).
    if (isLongRest(r.rest_sec, r.rest_plan_sec)) set.longRest = true;
    s.sets.push(set);
  }
  return out;
}

/** One weight the member has logged on an exercise, with the counting it was logged in. */
export interface LadderWeight {
  weightKg: number;
  loadMode: LoadMode | null;
}

/**
 * TG-01: every distinct weight the member has logged on this exercise — ALL history, working
 * sets (no warm-ups), with reps — for "your own weight ladder". Easy weeks count: those are
 * weights he really loads. One row per weight and counting, so it stays small on 5 years.
 */
export async function getWeightLadder(exerciseId: string): Promise<LadderWeight[]> {
  const rows = await getDb().getAllAsync<{ weight_kg: number; load_mode: string | null }>(
    `SELECT DISTINCT weight_kg, load_mode
       FROM set_entries
      WHERE exercise_id = ? AND is_warmup = 0 AND COALESCE(set_type, 'normal') <> 'warmup'
        AND reps > 0 AND weight_kg > 0`,
    [exerciseId],
  );
  return rows.map((r) => ({ weightKg: Number(r.weight_kg), loadMode: isLoadMode(r.load_mode) ? r.load_mode : null }));
}

// ------------------------------------------------------------------ audit Phase 8: batched reads

/** One Target's history to read: an exercise, and optionally one card of it (as `getProgressionHistory`). */
export interface ProgressionRequest {
  exerciseId: string;
  card?: number;
}

const CHUNK = 400;

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
}

interface BatchRow extends Row {
  ex: string;
  card: number | null;
  /** The workout's place among ALL the exercise's workouts (1 = the newest), whichever card was done in it. */
  place: number;
}

/**
 * The newest `limit` normal (not easy-week) workouts of each exercise — of each of its cards when
 * `byCard` — with their working sets, in ONE statement per 400 exercises. Same rows and order as
 * `readHistory` per exercise (and card); window functions rank each lift's workouts.
 */
async function readHistoryBatch(
  exerciseIds: readonly string[],
  limit: number,
  byCard: boolean,
  scope: HistoryScope | null,
): Promise<Map<string, BatchRow[]>> {
  const out = new Map<string, BatchRow[]>();
  // "Previous values": only this routine's / folder's workouts are ranked (null = every one).
  const inScope = historyScopeSql('w2', scope);
  const cardOf = (alias: string): string => (byCard ? `COALESCE(${alias}.card_index, 0)` : 'NULL');
  for (const chunk of chunks([...new Set(exerciseIds)])) {
    // Each lift's workouts are found from the covering index alone (`g`), THEN dated and ranked —
    // measured on five years: as fast as the per-lift reads together, in one statement.
    const rows = await getDb().getAllAsync<BatchRow>(
      `WITH g AS (
         SELECT s2.exercise_id AS ex, ${cardOf('s2')} AS card, s2.session_id AS sid
           FROM set_entries s2
          WHERE s2.exercise_id IN (${chunk.map(() => '?').join(', ')}) AND s2.is_warmup = 0
          GROUP BY s2.exercise_id, ${byCard ? 'COALESCE(s2.card_index, 0), ' : ''}s2.session_id
       ),
       ranked AS (
         SELECT g.ex, g.card, g.sid,
                ROW_NUMBER() OVER (PARTITION BY g.ex, g.card ORDER BY w2.started_at DESC, w2.date_iso DESC) AS rn,
                DENSE_RANK() OVER (PARTITION BY g.ex ORDER BY w2.started_at DESC, w2.date_iso DESC, g.sid) AS place
           FROM g JOIN workout_sessions w2 ON w2.id = g.sid
          WHERE COALESCE(w2.easy_week, 0) = 0 ${inScope.sql}
       )
       SELECT r.ex AS ex, r.card AS card, r.place AS place, se.session_id, ws.date_iso AS date_iso, se.weight_kg, se.reps, se.rpe,
              se.set_type, se.duration_sec, se.load_mode, se.rest_sec, se.rest_plan_sec
         FROM ranked r
         JOIN set_entries se ON se.session_id = r.sid AND se.exercise_id = r.ex AND se.is_warmup = 0
              ${byCard ? 'AND COALESCE(se.card_index, 0) = r.card' : ''}
         JOIN workout_sessions ws ON ws.id = se.session_id
        WHERE r.rn <= ?
        ORDER BY r.ex, r.card, ws.started_at DESC, ws.date_iso DESC, se.set_number ASC`,
      [...chunk, ...inScope.params, limit],
    );
    for (const r of rows) {
      const key = byCard ? `${r.ex}|${Number(r.card ?? 0)}` : r.ex;
      let list = out.get(key);
      if (!list) {
        list = [];
        out.set(key, list);
      }
      list.push(r);
    }
  }
  return out;
}

/**
 * Audit Phase 8: `getProgressionHistory` for many Targets at once (the Workout tab's stalled
 * lifts, Home's and a routine's Targets) — two statements at most instead of one or two per
 * lift. The same sessions, sets and order, the same card fall-back (#11, `CARD_LOOKBACK`). Result i belongs to
 * request i. `scope` ("Previous values"): only that routine's / folder's workouts; absent = every one.
 */
export async function getProgressionHistoryMany(
  requests: readonly ProgressionRequest[],
  limit: number,
  opts: { scope?: HistoryScope | null } = {},
): Promise<ProgSession[][]> {
  if (limit <= 0 || requests.length === 0) return requests.map(() => []);
  const whole = requests.filter((r) => r.card == null).map((r) => r.exerciseId);
  const carded = requests.filter((r) => r.card != null).map((r) => r.exerciseId);
  const [byExercise, byCard] = await Promise.all([
    whole.length > 0 ? readHistoryBatch(whole, limit, false, opts.scope ?? null) : Promise.resolve(new Map<string, BatchRow[]>()),
    carded.length > 0 ? readHistoryBatch(carded, limit, true, opts.scope ?? null) : Promise.resolve(new Map<string, BatchRow[]>()),
  ]);
  return requests.map((r) => {
    if (r.card == null) return groupRows(byExercise.get(r.exerciseId) ?? []);
    const own = byCard.get(`${r.exerciseId}|${r.card}`) ?? [];
    // F350 review (A1): the card's own last sets count only where PREVIOUS finds them too (`lastSetsOfCard`).
    if (r.card <= 0 || (own.length > 0 && Number(own[0].place) <= CARD_LOOKBACK)) return groupRows(own);
    return groupRows(byCard.get(`${r.exerciseId}|0`) ?? []);
  });
}

/** Audit Phase 8: `getWeightLadder` for many exercises in one statement (per 400). */
export async function getWeightLadders(exerciseIds: readonly string[]): Promise<Map<string, LadderWeight[]>> {
  const out = new Map<string, LadderWeight[]>();
  const unique = [...new Set(exerciseIds)];
  for (const id of unique) out.set(id, []);
  for (const chunk of chunks(unique)) {
    const rows = await getDb().getAllAsync<{ exercise_id: string; weight_kg: number; load_mode: string | null }>(
      `SELECT DISTINCT exercise_id, weight_kg, load_mode
         FROM set_entries
        WHERE exercise_id IN (${chunk.map(() => '?').join(', ')}) AND is_warmup = 0
          AND COALESCE(set_type, 'normal') <> 'warmup' AND reps > 0 AND weight_kg > 0`,
      chunk,
    );
    for (const r of rows) {
      out.get(r.exercise_id)?.push({ weightKg: Number(r.weight_kg), loadMode: isLoadMode(r.load_mode) ? r.load_mode : null });
    }
  }
  return out;
}
