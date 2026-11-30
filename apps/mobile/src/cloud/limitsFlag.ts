/**
 * The free part of MettleUp Plus where it counts (F56, R-461): more than 7 exercises of your own, and charts
 * older than 3 months. Asks src/plan/memberPlanStore.ts (who gets what; the rules are packages/theme
 * memberPlan.ts). While MEMBER_PLAN_GATE_ON is false nothing is ever refused. The routine limit on Basic (R-721)
 * lives in src/plan/routineLimit.ts, not here; the own-exercise count (R-729: exercises a gym's routines use never
 * count) lives in src/plan/exerciseLimit.ts. Never throws: on any doubt nothing is refused.
 */
import { chartMonthsAllowed, ownExerciseLimitReached } from '@forgeai/theme';

import { ownExerciseCount } from '@/plan/exerciseLimit';
import { memberAccessNow } from '@/plan/memberPlanStore';

export type CountedLimit = 'customExercises';

/** True when one more exercise of the member's own would go over the free part. Never throws (false). */
export async function reachedLimit(_kind: CountedLimit): Promise<boolean> {
  try {
    const a = memberAccessNow();
    if (a.all) return false;
    return ownExerciseLimitReached(a, await ownExerciseCount());
  } catch (e) {
    console.warn('[plan] own exercises check failed; nothing is limited', e);
    return false;
  }
}

/** May a chart show `months` back (null = all time)? Never throws (true). */
export async function chartAllowed(months: number | null): Promise<boolean> {
  try {
    return chartMonthsAllowed(memberAccessNow(), months);
  } catch (e) {
    console.warn('[plan] chart check failed; nothing is limited', e);
    return true;
  }
}
