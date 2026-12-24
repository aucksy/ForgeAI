/**
 * R-729 (F293, 30 Nov 2026): Basic's 7 exercises of the member's own, in one place (docs/designs/R-729.md).
 *
 * The count: exercises the member made with their own muscles (never a library row, R-702), except those a routine
 * of a gym folder uses (R-721 `isGymFolder`: its settings carry "fromGym", also after the gym removed it). A routine
 * the member put into a gym folder (R-721 OWN_IN_GYM_KEY) does not free its exercises. F597: one with the name of a
 * library exercise does not count either: a library update can bring a name that the member had made before. "The gym's" is worked out
 * here, never stored, so it holds after a restore or after the member left the gym.
 *
 * The New exercise form (limitsFlag.reachedLimit), its line at the top (ownLimitNote) and a routine file the member
 * opens (plansService) all read this count. A gym's plan and workout of the day never ask: their exercises are used
 * by a gym routine, so they never count. Nothing is ever deleted; only adding waits. Reads use getFirstAsync only.
 */
import { FREE_OWN_EXERCISES, type MemberAccess } from '@forgeai/theme';

import { getDb } from '@/db';
import { CATALOG, normName } from '@/tracker/catalog/exerciseCatalog';

import { memberAccessNow } from './memberPlanStore';
import { OWN_IN_GYM_KEY, readOwnInGym } from './routineLimit';

/** The routine ids the member put into a gym folder (none when unreadable). */
async function ownInGym(): Promise<string[]> {
  try {
    const row = await getDb().getFirstAsync<{ value?: string }>('SELECT value FROM meta WHERE key = ?', [OWN_IN_GYM_KEY]);
    return readOwnInGym(typeof row?.value === 'string' ? row.value : null);
  } catch {
    return [];
  }
}

/** The member's own exercises that count toward Basic's 7 (see the header). Throws on a failed read. */
export async function ownExerciseCount(): Promise<number> {
  const mine = await ownInGym();
  const keep = mine.length > 0 ? ` AND pd.id NOT IN (${mine.map(() => '?').join(', ')})` : '';
  const library = CATALOG.map((e) => normName(e.name));
  const r = await getDb().getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM exercises e WHERE e.catalog_key IS NULL AND e.muscles IS NOT NULL
       AND LOWER(TRIM(e.name)) NOT IN (${library.map(() => '?').join(', ')})
       AND NOT EXISTS (SELECT 1 FROM plan_exercises pe JOIN plan_days pd ON pd.id = pe.plan_day_id
         JOIN workout_plans wp ON wp.id = pd.plan_id
         WHERE pe.exercise_id = e.id AND wp.settings LIKE '%"fromGym"%'${keep})`,
    [...library, ...mine],
  );
  return typeof r?.n === 'number' ? r.n : 0;
}

/** How many more fit on Basic with `have` now (0 when at or over). PURE. */
export function exerciseRoom(have: number): number {
  return Math.max(0, FREE_OWN_EXERCISES - Math.floor(have));
}

/** Would adding `adding` new exercises of the member's own go past Basic's 7? PURE. */
export function ownExercisesWouldGoOver(a: MemberAccess, have: number, adding: number): boolean {
  return !a.all && adding > 0 && have + adding > FREE_OWN_EXERCISES;
}

/** What a routine file's question needs: the count now and the room left. */
export interface ExerciseQuestion {
  have: number;
  adding: number;
  room: number;
  /** The new exercises, in file order. */
  names: string[];
}

/**
 * Before a routine file the member opens makes its `names` (new exercises, in file order): null = make them all
 * (Plus, the iPhone, under the limit, or any doubt: never refuse on a doubt), else the question to ask.
 */
export async function exerciseQuestionFor(names: readonly string[]): Promise<ExerciseQuestion | null> {
  if (names.length === 0) return null;
  let a: MemberAccess;
  try {
    a = memberAccessNow();
  } catch {
    return null;
  }
  if (a.all) return null;
  let have: number;
  try {
    have = await ownExerciseCount();
  } catch (e) {
    console.warn('[plan] own exercises not counted; nothing is limited', e);
    return null;
  }
  if (!ownExercisesWouldGoOver(a, have, names.length)) return null;
  return { have, adding: names.length, room: exerciseRoom(have), names: [...names] };
}
