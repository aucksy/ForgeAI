/**
 * F438 (part A, design D2, D12): the two reads behind the body-part card's size. Read-only, phone data only.
 */
import { getDb } from '@/db';

/**
 * The routine each of the newest finished workouts started from ('' or null = none), newest first.
 * F649: with no routine left on the phone nobody starts from one, so each is null then (a deleted plan leaves its ids on
 * the finished workouts; without this the member got the slim row and no plan card).
 */
export async function recentRoutineIds(limit = 3): Promise<(string | null)[]> {
  const rows = await getDb().getAllAsync<{ routine_id: string | null }>(
    'SELECT CASE WHEN EXISTS (SELECT 1 FROM plan_days) THEN routine_id END AS routine_id FROM workout_sessions ORDER BY date_iso DESC, started_at DESC LIMIT ?',
    [limit],
  );
  return rows.map((r) => r.routine_id ?? null);
}

/** True when any routine sits in a folder a gym sent (a trainer's plan, `fromGym` in its settings). */
export async function hasGymPlanRoutines(): Promise<boolean> {
  const row = await getDb().getFirstAsync<{ n: number }>(
    `SELECT 1 AS n FROM workout_plans wp JOIN plan_days pd ON pd.plan_id = wp.id
      WHERE wp.settings LIKE '%"fromGym"%' LIMIT 1`,
  );
  return row != null;
}

/** False right after "Erase all data", until the first screens made a Profile: a read of it then fails with no fault. */
export async function profileIsThere(): Promise<boolean> {
  return (await getDb().getFirstAsync<{ n: number }>('SELECT 1 AS n FROM user_profile LIMIT 1')) != null;
}

/** F438 part B (task 4.1): which of these routines were started and finished at least once. Read-only. */
export async function startedRoutineIds(ids: readonly string[]): Promise<string[]> {
  const unique = [...new Set(ids.filter((id) => id))];
  const out: string[] = [];
  for (let i = 0; i < unique.length; i += 400) {
    const chunk = unique.slice(i, i + 400);
    const rows = await getDb().getAllAsync<{ routine_id: string }>(
      `SELECT DISTINCT routine_id FROM workout_sessions WHERE routine_id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
    for (const r of rows) out.push(r.routine_id);
  }
  return out;
}
