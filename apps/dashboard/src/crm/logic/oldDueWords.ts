/**
 * R-1203 (F384): the words for money that a member still owes on an old plan, for the request from the app and the renew
 * form. The money itself: membership.ts `oldDuesOf`.
 */
import { t } from '../lang/lang';
import { formatDay } from './dates';
import { oldDueTotalP, type OldDue } from './membership';
import { formatINR } from './money';

/** The old plan's name; with its first day when the new plan has the same name (else one plan seems paid and unpaid). */
function oldPlanName(due: OldDue, thisPlan: string | null): string {
  return due.planName === thisPlan ? t('{plan} (from {day})', { plan: due.planName, day: formatDay(due.startsOn) }) : due.planName; // member-words
}

/** The line in a renewal request, or null when nothing is owed. `thisPlan`: the plan they renew into. */
export function oldDueLine(dues: readonly OldDue[], thisPlan: string | null): string | null {
  if (dues.length === 0) return null;
  const amount = formatINR(oldDueTotalP(dues));
  return dues.length === 1
    ? t('They still owe {amount} on {plan}.', { amount, plan: oldPlanName(dues[0]!, thisPlan) }) // member-words
    : t('They still owe {amount} on {n} other plans.', { amount, n: dues.length }); // member-words
}

/** The row of the renew form for ONE old plan; null for none or more (the form then says "their other plans"). */
export function oldDueLabel(dues: readonly OldDue[], thisPlan: string | null): string | null {
  return dues.length === 1 ? t('Still due on {plan}', { plan: oldPlanName(dues[0]!, thisPlan) }) : null; // member-words
}
