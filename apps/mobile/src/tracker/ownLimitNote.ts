/**
 * R-702 H1 (the owner's trust yes, 30 Nov 2026, item 18a): New exercise says the free limit BEFORE the member types,
 * not only after Save. Shown at the top of the form when the limit switch is on, the member has no all-features
 * access and already has 7 or more own exercises; the pop-up on Save is unchanged.
 * R-729 (30 Nov 2026): the count is the limit's own (src/plan/exerciseLimit.ts, also read by src/cloud/limitsFlag.ts),
 * so exercises a gym's routines use are left out here too. Never throws: on any doubt the line is not shown (the
 * limit itself still asks on Save).
 */
import { FREE_OWN_EXERCISES } from '@forgeai/theme';

import { reachedLimit } from '@/cloud/limitsFlag';
import { ownExerciseCount } from '@/plan/exerciseLimit';
import { OWN_EXERCISES_LIMIT_LINE, ownExercisesHeading } from '@/plan/planWords';

/** The line itself, from the real count: the limit pop-up's heading and its limit, word for word (R-708). */
export function ownLimitWords(have: number): string {
  return `${ownExercisesHeading(have)}. ${OWN_EXERCISES_LIMIT_LINE}`;
}

/** The member's own exercises now (the limit's own count), or null on any error. */
export async function ownExercisesNow(): Promise<number | null> {
  try {
    return await ownExerciseCount();
  } catch (e) {
    console.warn('[plan] own exercises not counted; the pop-up says the limit', e);
    return null;
  }
}

/** The line to show now, or null (limit not reached, switch off, all features, or any error). */
export async function ownLimitNoteNow(): Promise<string | null> {
  try {
    if (!(await reachedLimit('customExercises'))) return null;
    return ownLimitWords(await ownExerciseCount().catch(() => FREE_OWN_EXERCISES));
  } catch (e) {
    console.warn('[plan] own exercises note not read; not shown', e);
    return null;
  }
}
