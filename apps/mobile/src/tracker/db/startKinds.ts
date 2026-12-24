/**
 * F438 (part A, design D2, D12): the two reads behind the body-part card's size. Read-only, phone data only.
 */
import { getDb } from '@/db';

/** The routine each of the newest finished workouts started from ('' or null = none), newest first. */
export async function recentRoutineIds(limit = 3): Promise<(string | null)[]> {
  const rows = await getDb().getAllAsync<{ routine_id: string | null }>(
    'SELECT routine_id FROM workout_sessions ORDER BY date_iso DESC, started_at DESC LIMIT ?',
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
