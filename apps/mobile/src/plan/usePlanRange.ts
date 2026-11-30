/**
 * R-769 (C-81): the ONE plan check for a chart's range control. Before this, each chart wired two checks by hand
 * (one for the range it opens on, one for a tap), and a chart that forgot the first opened past the free part.
 *
 * - `range`: the range to draw. On Basic a remembered or opening range past 3 months is drawn as `freeFallback`
 *   (the remembered pick itself is kept and comes back with Plus). Uses the plan answer of this redraw.
 * - `pick`: for the range control. Reads the plan at the moment of the tap, so a plan that changed while the screen
 *   was open is honoured; a range the plan does not include asks the member about Plus and changes nothing.
 *
 * On iPhone the plan answers everything open, so nothing is refused there. Screens must not call chartAllowed,
 * rangeForPlan or chartMonthsAllowed themselves (test/plan/c81PlanRange.test.ts guards it).
 */
import { useRouter } from 'expo-router';

import { rangeAllowed, rangeForPlan } from '@/cloud/limits';
import { explainLimit } from '@/cloud/limitsPrompt';
import { memberAccessNow, useMemberAccess } from '@/plan/memberPlanStore';

export function usePlanRange<R extends string>(
  picked: R,
  freeFallback: R,
  onAllowed: (r: R) => void,
): { range: R; pick: (r: R) => void } {
  const access = useMemberAccess();
  const router = useRouter();
  return {
    range: rangeForPlan(picked, freeFallback, access),
    pick: (r: R): void => {
      if (rangeAllowed(r, memberAccessNow())) onAllowed(r);
      else void explainLimit('charts', () => router.push('/plus'));
    },
  };
}

/**
 * R-769 (G2 A1): a screen that reads its chart bars for one range must read again when the drawn range changes
 * without a tap (the plan answer changed while it was open). Nothing read yet: the first load reads. PURE.
 */
export function rangeNeedsRead<R>(lastRead: R | null, drawn: R): boolean {
  return lastRead !== null && lastRead !== drawn;
}
