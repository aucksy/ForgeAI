/**
 * R-702 H1 (the owner's trust yes, 30 Nov 2026, item 18a): New exercise says the free limit BEFORE the member types,
 * not only after Save. Shown at the top of the form when the limit switch is on, the member has no all-features
 * access and already has 7 or more own exercises; the pop-up on Save is unchanged.
 * The count is the same query as src/cloud/limitsFlag.ts (frozen, it does not export it); a test fails if the two
 * ever differ. Never throws: on any doubt the line is not shown (the limit itself still asks on Save).
 */
import { FREE_OWN_EXERCISES } from '@forgeai/theme';

import { reachedLimit } from '@/cloud/limitsFlag';
import { getDb } from '@/db';
import { OWN_EXERCISES_LIMIT_LINE, ownExercisesHeading } from '@/plan/planWords';

/** Must match ownExercisesMade() in src/cloud/limitsFlag.ts word for word (test/library/r702-limit-note.test.ts). */
export const OWN_EXERCISES_SQL = 'SELECT COUNT(*) AS n FROM exercises WHERE catalog_key IS NULL AND muscles IS NOT NULL';

/** The line itself, from the real count: the limit pop-up's heading and its limit, word for word (R-708). */
export function ownLimitWords(have: number): string {
  return `${ownExercisesHeading(have)}. ${OWN_EXERCISES_LIMIT_LINE}`;
}

/** The member's own exercises now (the limit's own count), or null on any error. */
export async function ownExercisesNow(): Promise<number | null> {
  try {
    const r = await getDb().getFirstAsync<{ n: number }>(OWN_EXERCISES_SQL);
    return typeof r?.n === 'number' ? r.n : null;
  } catch (e) {
    console.warn('[plan] own exercises not counted; the pop-up says the limit', e);
    return null;
  }
}

/** The line to show now, or null (limit not reached, switch off, all features, or any error). */
export async function ownLimitNoteNow(): Promise<string | null> {
  try {
    if (!(await reachedLimit('customExercises'))) return null;
    const r = await getDb().getFirstAsync<{ n: number }>(OWN_EXERCISES_SQL);
    return ownLimitWords(r?.n ?? FREE_OWN_EXERCISES);
  } catch (e) {
    console.warn('[plan] own exercises note not read; not shown', e);
    return null;
  }
}
