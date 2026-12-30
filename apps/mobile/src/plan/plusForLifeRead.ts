/**
 * R-1405: the phone's own workouts for the count of 4 (plusForLife.ts), and which account is signed in. Reads only.
 */
import { addDaysISO } from '@forgeai/theme';

import { getStoredAccount } from '@/cloud/accountMeta';
import { getDb } from '@/db';
import { demoSessionIds } from '@/onboarding/db/dataActions';

import { QA_LIFE_BY } from './memberPlan';
import { lifeCounted, type LifeRow } from './plusForLife';
import { qaLifeSet } from './plusForLifeQa';

/** The workouts that count for Plus for life, oldest first; the demo's never do. */
export async function readLifeRows(since: string, lifeFrom: number | null): Promise<LifeRow[]> {
  const rows = await getDb().getAllAsync<{ id: string; source: string; date_iso: string; started_at: number; ended_at: number | null; sets: number }>(
    `SELECT s.id, s.source, s.date_iso, s.started_at, s.ended_at,
            (SELECT COUNT(*) FROM set_entries e WHERE e.session_id = s.id AND e.is_warmup = 0) AS sets
       FROM workout_sessions s
      WHERE s.source = 'manual' AND s.ended_at IS NOT NULL AND s.date_iso >= ?`,
    // One day of room, as in countsForLife: `since` is a day in India.
    [addDaysISO(since, -1)],
  );
  const demo = await demoSessionIds();
  return lifeCounted(
    rows
      .filter((r) => !demo.has(r.id))
      .map((r) => ({ id: r.id, source: r.source, dateISO: r.date_iso, startedAt: r.started_at, endedAt: r.ended_at, workingSets: r.sets })),
    since,
    lifeFrom,
  );
}

/** The account that is signed in on this phone; null = nobody. */
export async function lifeAccountHere(): Promise<string | null> {
  if (qaLifeSet()) return QA_LIFE_BY;
  return (await getStoredAccount())?.userId ?? null;
}
