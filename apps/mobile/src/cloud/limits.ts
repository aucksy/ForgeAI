/**
 * Chart ranges in months, for the free part of MettleUp Plus. PURE.
 *
 * History: tracker #43 (24 Oct 2026) had a server switch here (0032 app_limits, 'free_limits') limiting routines,
 * own exercises and charts for members in no gym. F56 MettleUp Plus (R-461, 12 Nov 2026) replaced it, and R-721
 * (30 Nov 2026) brought back a routine limit in the app: Basic keeps up to 4 routines of the member's own (see
 * src/plan/routineLimit.ts). Every rule is in packages/theme/src/memberPlan.ts (one switch in the app,
 * MEMBER_PLAN_GATE_ON). The server switch is no longer read.
 */
import { chartMonthsAllowed, type MemberAccess } from '@forgeai/theme';

/** The months a chart range shows (null = all time): exercise charts '3m'/'1y'/'all', Profile 'weeks'/'year'/'all', Statistics '30d'/'3m'/'1y'/'all'. PURE. */
export function monthsOfRange(range: string): number | null {
  switch (range) {
    case '30d':
      return 1;
    case '3m':
    case 'weeks': // the Profile's "Last 3 months" (R-500; drawn in weeks, the id kept)
      return 3;
    case '1y':
    case 'year':
      return 12;
    default:
      return null;
  }
}

/**
 * R-633 (A6): the range a chart opens on. A free member whose remembered (or opening) range reaches past the free
 * part sees `freeFallback` instead, so no chart ever draws months the plan does not include; with every feature
 * open the range is kept. The remembered choice itself is not changed (it comes back with Plus). PURE.
 */
export function rangeForPlan<R extends string>(range: R, freeFallback: R, a: MemberAccess): R {
  return rangeAllowed(range, a) ? range : freeFallback;
}

/**
 * R-769 (C-81): the one answer to "may this plan draw this chart range?", used for the range a chart is drawn on
 * (rangeForPlan) and for a tapped range (plan/usePlanRange). PURE.
 */
export function rangeAllowed(range: string, a: MemberAccess): boolean {
  return chartMonthsAllowed(a, monthsOfRange(range));
}
