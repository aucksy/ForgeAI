/**
 * Pause / renew requests from the member app (F150) - the PURE half for the admin panel.
 *
 * A member asks in the app to pause (freeze) their plan for some days, or to renew on a plan they
 * pick (supabase/migrations/0044_plan_requests.sql). The desk sees each request with the member's
 * name and approves it in one tap. Approving runs the desk's OWN tools (F81), never a second path:
 *   - pause: extendMembership on the member's gym plan that ends last, by the number of days asked
 *     for, with a note carrying the request's mark ("app #<first 8 of its id>");
 *   - renew: sellMembership with the sell sheet's own defaults (start after the cover the member
 *     already has, the plan's price, the joining fee rule) and nothing collected: the member pays at
 *     the desk, so the sale shows as a due. Its requestId is the request's id, so a second tap
 *     (or a retry after a lost answer) finds the same sale instead of selling twice.
 * Only then is the server told (owner_decide_plan_request), and it checks that record is there.
 *
 * R-1182 (openspec request-done-by-hand): the desk may have done the request by hand already. A plan that was sold on
 * the member's page has another id than the request, so newerPlanFor (a renewal) and handPauseFor (a pause) find it,
 * and the desk is asked before a second sale or a second pause. The server has the same rule (0182).
 */

import type { SellMembershipInput } from '../data/adapter';
import type { DateISO, Member, Membership, Payment, Plan } from '../types';
import { addDays, dateISOFromEpoch, diffDays, formatDay, isValidDateISO } from './dates';
import { DEFAULT_PAYMENT_METHOD } from './payments';
import { isPtMembership, isPtPlan, ptLeft } from './pt';
import { saleDefaults, validateSale } from './selling';

export type PlanRequestKind = 'freeze' | 'renew';
export type PlanRequestStatus = 'pending' | 'approved' | 'declined';

export interface PlanRequestRow {
  id: string;
  kind: PlanRequestKind;
  /** A pause's first and last day (both counted). */
  from: DateISO | null;
  to: DateISO | null;
  planId: string | null;
  planName: string | null;
  status: PlanRequestStatus;
  createdAt: number;
  decidedAt: number | null;
  /** The member on the gym's list (crm member id), checked by the server. */
  rosterId: string;
  memberName: string;
  decidedBy: string | null;
  membershipId: string | null;
  startsOn: DateISO | null;
  endsOn: DateISO | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const day = (v: unknown): DateISO | null => (typeof v === 'string' && ISO.test(v) ? v : null);
const ms = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One row of owner_plan_requests; null when it is not one. PURE. */
export function planRequestRowFrom(v: unknown): PlanRequestRow | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const rosterId = str(v.rosterId);
  const kind = v.kind === 'freeze' || v.kind === 'renew' ? v.kind : null;
  const status = v.status === 'pending' || v.status === 'approved' || v.status === 'declined' ? v.status : null;
  if (!id || !rosterId || !kind || !status) return null;
  const from = day(v.from);
  const to = day(v.to);
  if (kind === 'freeze' && (!from || !to)) return null;
  if (kind === 'renew' && !str(v.planId)) return null;
  return {
    id,
    kind,
    from: kind === 'freeze' ? from : null,
    to: kind === 'freeze' ? to : null,
    planId: str(v.planId) || null,
    planName: str(v.planName) || null,
    status,
    createdAt: ms(v.createdAt) ?? 0,
    decidedAt: ms(v.decidedAt),
    rosterId,
    memberName: str(v.memberName) || 'A member',
    decidedBy: str(v.decidedBy) || null,
    membershipId: str(v.membershipId) || null,
    startsOn: day(v.startsOn),
    endsOn: day(v.endsOn),
  };
}

/** owner_plan_requests' answer: the rows it can read, in the server's order. PURE. */
export function planRequestRowsFrom(raw: unknown): PlanRequestRow[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanRequestRow[] = [];
  for (const v of raw) {
    const r = planRequestRowFrom(v);
    if (r) out.push(r);
  }
  return out;
}

/** The mark a pause's note carries, so the server (and a retry) can find it: "app #1a2b3c4d". PURE. */
export function requestMark(id: string): string {
  return `app #${id.slice(0, 8)}`;
}

/** The reason written in the plan's history by the freeze tool. PURE. */
export function freezeReason(id: string): string {
  return `Freeze - asked in the app (${requestMark(id)})`;
}

/** The request's mark in a reason that freezeReason wrote ("app #1a2b3c4d"); null for a reason of the desk. PURE. */
export function markInReason(reason: string): string | null {
  return /\((app #[^\s)]{8})\)$/.exec(reason.trim())?.[1] ?? null;
}

/** The days a pause covers (first and last both count). PURE. */
export function pauseDays(from: DateISO, to: DateISO): number {
  return diffDays(from, to) + 1;
}

/** "Pause 3 Nov 2026 - 9 Nov 2026 (7 days)" / "Renew: Gold 3 months". PURE. */
export function requestWhat(r: Pick<PlanRequestRow, 'kind' | 'from' | 'to' | 'planName'>): string {
  if (r.kind === 'freeze' && r.from && r.to) {
    const n = pauseDays(r.from, r.to);
    return `Pause ${formatDay(r.from)} - ${formatDay(r.to)} (${n === 1 ? '1 day' : `${n} days`})`; // member-words
  }
  return `Renew: ${r.planName ?? 'a plan'}`; // member-words
}

/** R-1369 (D-10): a pause whose last day is over still waits. Approve can be right (they stayed away), so this is a line only. PURE. */
export function pauseIsOver(r: Pick<PlanRequestRow, 'kind' | 'status' | 'to'>, today: DateISO): boolean {
  return r.kind === 'freeze' && r.status === 'pending' && !!r.to && r.to < today;
}
export const PAUSE_OVER_WORDS = 'These dates are over. Approve only if they really stayed away: it adds the days to their plan.'; // member-words
export const PAUSE_OVER_DESK = 'These dates are over.';

/** What the request is, in two words: the first words of its line on Today. PURE. */
export function requestKindWords(kind: PlanRequestKind): string {
  return kind === 'freeze' ? 'Pause request' : 'Renewal request'; // member-words
}

/** Who asks, inside a sentence: "a member" when the gym's list has no name (planRequestRowFrom writes "A member"). PURE. */
export function requestName(r: Pick<PlanRequestRow, 'memberName'>): string {
  return r.memberName === 'A member' ? 'a member' : r.memberName;
}

/** F402: "Pause request from Ravi Kumar" / "Renewal request from a member". PURE. */
export function requestTitle(r: Pick<PlanRequestRow, 'kind' | 'memberName'>): string {
  return `${requestKindWords(r.kind)} from ${requestName(r)}`; // member-words
}

/** The gym plan a pause goes on: the member's non-cancelled gym plan that ends last (F81's rule). PURE. */
export function planToPause(memberships: readonly Membership[], memberId: string): Membership | null {
  let best: Membership | null = null;
  for (const m of memberships) {
    if (m.memberId !== memberId || m.cancelled || isPtMembership(m)) continue;
    if (!best || m.endsOn > best.endsOn) best = m;
  }
  return best;
}

/** `pause` (R-1201): the days asked for; the plan keeps them, so "who stopped coming" knows when the freeze runs. */
export type FreezePlan =
  | { ok: true; membershipId: string; days: number; reason: string; alreadyDone: boolean; pause: { from: DateISO; to: DateISO } }
  | { ok: false; problem: string };

/**
 * R-1201 (D3): why Approve adds no days: no gym plan runs on the first day of the pause. `sold`: a later gym plan is
 * sold already, or a plan with sessions ("Annual + PT") covers that day, so the desk gives the days by hand and sells
 * nothing. PURE.
 */
export function pauseNoPlan(from: DateISO, sold: boolean): string {
  const start = `No gym plan runs on ${formatDay(from)}, when this pause starts.`; // member-words
  return sold
    ? `${start} Give the days with “Freeze / extra days” on their page, or decline it.` // member-words
    : `${start} Decline it, or sell a plan first.`; // member-words
}

/**
 * What "Approve" does for a pause. alreadyDone: an earlier tap already added the days. R-1201 (D3): a pause that starts
 * on a day with no gym plan gets no days; one that starts inside a plan gets them all, also after that plan ended. PURE.
 */
export function planFreeze(r: PlanRequestRow, memberships: readonly Membership[]): FreezePlan {
  if (r.kind !== 'freeze' || !r.from || !r.to) return { ok: false, problem: PLAN_REQUEST_DESK_WORDS.notAPause };
  const mark = requestMark(r.id);
  const done = memberships.find((m) => m.memberId === r.rosterId && !m.cancelled && (m.notes ?? '').includes(mark));
  const days = pauseDays(r.from, r.to);
  const pause = { from: r.from, to: r.to };
  if (done) return { ok: true, membershipId: done.id, days, reason: freezeReason(r.id), alreadyDone: true, pause };
  const from = r.from;
  // A plan with sessions left has its own "Freeze / extra days" on the member's page (MemberDetail.tsx canExtendRow).
  const withPt = memberships.some((m) => m.memberId === r.rosterId && !m.cancelled && isPtMembership(m) && ptLeft(m) > 0 && m.startsOn <= from && from <= m.endsOn);
  const target = planToPause(memberships, r.rosterId);
  if (!target) return { ok: false, problem: withPt ? pauseNoPlan(from, true) : PLAN_REQUEST_DESK_WORDS.nothingToPause };
  const gymPlans = memberships.filter((m) => m.memberId === r.rosterId && !m.cancelled && !isPtMembership(m));
  if (!gymPlans.some((m) => m.startsOn <= from && from <= m.endsOn)) {
    return { ok: false, problem: pauseNoPlan(from, withPt || gymPlans.some((m) => m.startsOn > from)) };
  }
  if (days < 1 || days > 365) return { ok: false, problem: PLAN_REQUEST_DESK_WORDS.badDays };
  return { ok: true, membershipId: target.id, days, reason: freezeReason(r.id), alreadyDone: false, pause };
}

/**
 * F402: what is saved already from this request itself: the days of a pause (its mark on the plan) or the new plan (it
 * carries the request's id). A desk can save it, lose the internet, and find the request gone at the next try. PURE.
 */
export function savedFromRequest(r: Pick<PlanRequestRow, 'id' | 'kind' | 'rosterId'>, memberships: readonly Membership[]): 'days' | 'plan' | null {
  const own = memberships.filter((m) => m.memberId === r.rosterId && !m.cancelled);
  if (r.kind === 'freeze') return own.some((m) => (m.notes ?? '').includes(requestMark(r.id))) ? 'days' : null;
  return own.some((m) => m.requestId === r.id) ? 'plan' : null;
}

const HOUR_MS = 3_600_000;

/**
 * R-1182 (design D0): does this plan answer a renewal request asked at `r.createdAt`? The same rule as the server's
 * _plan_answers_request (0182): the member's gym plan, not cancelled, not imported, that starts at most 7 days before
 * the India day of the request and ends today or later. And it was sold after the request: `createdAt` is the desk's own
 * clock, so up to 1 hour before still counts. A value that is missing or cannot be read: no. PURE.
 */
export function answersRequest(m: Membership, r: Pick<PlanRequestRow, 'rosterId' | 'createdAt'>, today: DateISO): boolean {
  if (m.memberId !== r.rosterId || m.cancelled || m.importId || isPtMembership(m)) return false;
  if (!Number.isFinite(r.createdAt) || r.createdAt <= 0) return false;
  if (!Number.isFinite(m.createdAt) || m.createdAt < r.createdAt - HOUR_MS) return false;
  const asked = dateISOFromEpoch(r.createdAt);
  if (!asked || !isValidDateISO(m.startsOn) || !isValidDateISO(m.endsOn)) return false;
  return m.startsOn >= addDays(asked, -7) && m.endsOn >= today;
}

type AskedRenewal = Pick<PlanRequestRow, 'id' | 'rosterId' | 'createdAt'> & { kind?: PlanRequestKind };

/**
 * R-1182 (D4): the plan the desk sold by hand for this renewal request (the one that ends last), or null. The WIDE rule:
 * it only decides if the desk is asked, so a day pass counts too. PURE.
 */
export function newerPlanFor(r: AskedRenewal, memberships: readonly Membership[], today: DateISO): Membership | null {
  if (r.kind === 'freeze') return null;
  let best: Membership | null = null;
  for (const m of memberships) {
    if (m.requestId === r.id || !answersRequest(m, r, today)) continue;
    if (!best || m.endsOn > best.endsOn) best = m;
  }
  return best;
}

/** A plan that was not asked for closes a request by itself only when it runs this long (first and last day count). */
const CLOSES_FROM_DAYS = 15;

/**
 * R-1182 (D0): the plan that closes this renewal request with no question, or null. The NARROW rule, the same as the
 * server's _plan_closes_request (0182): it answers the request, and it is the plan that was asked for or runs 15 days or
 * more. So a day pass sold while she decides never closes a request for 3 months. PURE.
 */
export function planClosing(r: AskedRenewal & Pick<PlanRequestRow, 'planId'>, memberships: readonly Membership[], today: DateISO): Membership | null {
  return newerPlanFor(
    r,
    memberships.filter((m) => m.planId === r.planId || (isValidDateISO(m.startsOn) && isValidDateISO(m.endsOn) && diffDays(m.startsOn, m.endsOn) + 1 >= CLOSES_FROM_DAYS)),
    today,
  );
}

/** The line extra days leave in a plan's notes (data/local.ts extendMembership; the server's reward, 0025). */
const EXTRA_DAYS_LINE = /^\+(\d+) days \(/;
const APP_MARK = 'app #';
/** Extra days that are a present, never a pause: the server's reward (0025, no stamp) and "Bring a friend" (referrals.ts). */
const OFFER_LINE = /^\+\d+ days \(Reward - Workout offer\)/;
const FRIEND_LINE = /^\+\d+ days \(Reward - Bring a friend/;

/**
 * R-1182 (D5): the extra days the desk gave by hand after this pause request, or null: the member's gym plan that is
 * not cancelled and still runs on the first day of the pause, that got days last. A plan with no stamp (days given
 * before R-1182, or by the server) is read from the last line of its notes and the time of its last change. Days that
 * an Approve added carry the mark "app #..." and never count, and neither do rewards. A stamped day may lie up to an hour
 * before the request: the desk's clock may be slow (as answersRequest does for a renewal). PURE.
 */
export function handPauseFor(r: Pick<PlanRequestRow, 'kind' | 'from' | 'rosterId' | 'createdAt'>, memberships: readonly Membership[]): { plan: Membership; days: number } | null {
  if (r.kind !== 'freeze' || !r.from) return null;
  let best: { plan: Membership; days: number; at: number } | null = null;
  for (const m of memberships) {
    if (m.memberId !== r.rosterId || m.cancelled || isPtMembership(m) || m.endsOn < r.from) continue;
    const lines = (m.notes ?? '').split('\n').map((x) => x.trim());
    const stamped = typeof m.extraDaysAt === 'number';
    const last = stamped ? lines.filter((x) => EXTRA_DAYS_LINE.test(x) && !OFFER_LINE.test(x)).pop() : lines[lines.length - 1];
    const written = Number(EXTRA_DAYS_LINE.exec(last ?? '')?.[1] ?? 0);
    const days = stamped ? (m.extraDays ?? written) : written;
    const at = m.extraDaysAt ?? m.updatedAt;
    const reward = OFFER_LINE.test(last ?? '') || FRIEND_LINE.test(last ?? '');
    if (!(days > 0) || reward || !(at > r.createdAt - (stamped ? HOUR_MS : 0)) || (last ?? '').includes(APP_MARK)) continue;
    if (!best || at > best.at) best = { plan: m, days, at };
  }
  return best ? { plan: best.plan, days: best.days } : null;
}

/** R-1182 (D4, D5): what the desk did by hand already. `days`: the extra days of a pause; null for a renewal. */
export interface DoneByHand {
  plan: Membership;
  days: number | null;
}

/**
 * R-1182 (D4, D5): what to ask about before Approve or Decline goes on, or null: go on as before. A sale or extra days
 * that an earlier Approve of this same request saved (its answer was lost) are never asked about. PURE.
 */
export function doneByHand(r: PlanRequestRow, memberships: readonly Membership[], today: DateISO): DoneByHand | null {
  if (r.kind === 'renew') {
    if (memberships.some((m) => m.requestId === r.id && !m.cancelled)) return null;
    const plan = newerPlanFor(r, memberships, today);
    return plan ? { plan, days: null } : null;
  }
  const own = planFreeze(r, memberships);
  return own.ok && own.alreadyDone ? null : handPauseFor(r, memberships);
}

/**
 * R-1182 (D5): what the front desk, who may not give free days, can do with a pending pause: 'open' = Approve and
 * Decline (the days of this request are there already), 'given' = nothing (the owner gave days by hand), 'owner' =
 * Decline only. PURE.
 */
export function staffPause(r: PlanRequestRow, memberships: readonly Membership[]): 'open' | 'given' | 'owner' {
  const own = planFreeze(r, memberships);
  if (own.ok && own.alreadyDone) return 'open';
  return handPauseFor(r, memberships) ? 'given' : 'owner';
}

export type RenewPlan =
  | { ok: true; alreadyDone: true; membershipId: string }
  | { ok: true; alreadyDone: false; input: SellMembershipInput; startsOn: DateISO; endsOn: DateISO }
  | { ok: false; problem: string };

/**
 * What "Approve" does for a renewal: the sell sheet's own defaults and checks, nothing collected
 * (the member pays at the desk). alreadyDone: this request's sale is already in the books. PURE.
 */
export function planRenewal(
  r: PlanRequestRow,
  data: { members: readonly Member[]; memberships: readonly Membership[]; plans: readonly Plan[]; payments: readonly Payment[] },
  today: DateISO,
  role: 'owner' | 'staff',
  taker: { id: string | null; name: string | null },
): RenewPlan {
  if (r.kind !== 'renew' || !r.planId) return { ok: false, problem: PLAN_REQUEST_DESK_WORDS.notARenewal };
  const done = data.memberships.find((m) => m.requestId === r.id);
  if (done) return { ok: true, alreadyDone: true, membershipId: done.id };
  if (!data.members.some((m) => m.id === r.rosterId)) return { ok: false, problem: PLAN_REQUEST_DESK_WORDS.noMember };
  const plan = data.plans.find((p) => p.id === r.planId);
  if (!plan || !plan.active || isPtPlan(plan)) return { ok: false, problem: PLAN_REQUEST_DESK_WORDS.planGone };
  const mine = data.memberships.filter((m) => m.memberId === r.rosterId);
  const d = saleDefaults(mine, plan, today, data.payments);
  const problem = validateSale(
    {
      planId: plan.id,
      startsOn: d.startsOn,
      endsOn: d.endsOn,
      priceP: d.priceP,
      joiningFeeP: d.joiningFeeP,
      collectNowP: 0,
      pt: false,
      listPriceP: plan.priceP,
      listJoiningFeeP: d.joiningFeeP,
      paidOn: today,
    },
    mine,
    today,
    role,
  );
  if (problem) return { ok: false, problem: problem.message };
  return {
    ok: true,
    alreadyDone: false,
    startsOn: d.startsOn,
    endsOn: d.endsOn,
    input: {
      memberId: r.rosterId,
      planId: plan.id,
      startsOn: d.startsOn,
      priceP: d.priceP,
      joiningFeeP: d.joiningFeeP,
      notes: `Asked in the app (${requestMark(r.id)})`,
      collectNowP: 0,
      method: DEFAULT_PAYMENT_METHOD,
      reference: null,
      paidOn: today,
      soldBy: taker.id,
      soldByName: taker.name,
      requestId: r.id,
      // R-1182: the store looks once more, inside the save, for a plan sold by hand (AlreadyRenewedError).
      forRequest: { id: r.id, createdAt: r.createdAt },
    },
  };
}

/** Pending first (oldest first), then answered (newest first). PURE. */
export function sortRequests(rows: readonly PlanRequestRow[]): PlanRequestRow[] {
  const pending = rows.filter((r) => r.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
  const decided = rows.filter((r) => r.status !== 'pending').sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0));
  return [...pending, ...decided];
}

/** "Approved by Ravi" / "Declined by Owner". PURE. */
export function decidedLine(r: PlanRequestRow, money?: string | null): string {
  const who = r.decidedBy ? ` by ${r.decidedBy}` : '';
  if (r.status === 'approved') {
    if (r.kind === 'freeze' && r.endsOn) return `Paused${who}. Plan now ends ${formatDay(r.endsOn)}.`; // member-words
    // R-950 (G6 UAT, 10 Dec 2026): a renewal paid online, or said paid by UPI, must never also say "Collect the fee at
    // the desk" (the desk would ask the member to pay twice). `money` = renewPay.ts renewDoneNote, or the desk line.
    if (r.kind === 'renew' && r.startsOn && r.endsOn) return `Renewed${who}: ${formatDay(r.startsOn)} - ${formatDay(r.endsOn)}. ${money || 'Collect the fee at the desk.'}`; // member-words
    return `Approved${who}.`; // member-words
  }
  if (r.status === 'declined') return `Declined${who}.`; // member-words
  return '';
}

export const PLAN_REQUEST_DESK_WORDS = {
  title: 'Requests from the app', // member-words
  approve: 'Approve', // member-words
  decline: 'Decline', // member-words
  working: 'Saving…', // member-words
  done: 'Done', // member-words (R-950: money for a renewal taken back is sorted)
  savePayment: 'Save payment', // member-words (R-950 B1: a renewal said paid by UPI, checked in the bank, saved once)
  none: 'No requests right now.', // member-words
  renewNote: 'The member pays at the desk. Approving adds the fee to what they owe.', // member-words
  notAPause: 'This is not a pause request.', // member-words
  notARenewal: 'This is not a renewal request.', // member-words
  nothingToPause: 'This member has no gym plan to pause. Decline it, or sell a plan first.', // member-words
  badDays: 'A pause can be 1 to 365 days.', // member-words
  noMember: 'This member is not on your list any more. Decline it.', // member-words
  planGone: 'That plan is no longer on sale. Decline it, or sell another plan from the member’s page.', // member-words
  failed: 'Could not save. Check the internet and try again.', // member-words
} as const;

/**
 * R-1182: the question before a second sale or a second pause (design, table "Words"). The two questions, the button
 * with the number of days are the functions below. English only, like the card.
 */
export const PLAN_REQUEST_ASK_WORDS = {
  yes: 'Yes, close the request', // member-words
  sellAgain: 'No, sell one more plan', // member-words
  declineAnyway: 'No, decline it', // member-words
  pauseStaff: 'Only the owner can approve a pause.', // member-words
  pauseStaffGiven: 'The owner gave extra days for this. Only the owner can close it.', // member-words
  /** The request was answered at another desk while this list was old. */
  answered: 'Someone already answered this request. The list is up to date now.', // member-words
  /** "Yes, close the request" and the server says that this plan is no answer to it (NOT_DONE). */
  notClosed: 'The request is still open. If the newer plan is the answer, do not press "Approve": it sells one more plan.', // member-words
} as const;

/** "Asha already has a newer plan: Gold 3 months, until 22 Mar 2027. Did this answer the request?" PURE. */
export function renewAskWords(name: string, plan: Pick<Membership, 'planName' | 'endsOn'>): string {
  return `${name} already has a newer plan: ${plan.planName}, until ${formatDay(plan.endsOn)}. Did this answer the request?`; // member-words
}

/** "Asha's plan already got 7 extra days after this request. Was that this pause?" PURE. */
export function pauseAskWords(name: string, days: number): string {
  return `${name}'s plan already got ${days === 1 ? '1 extra day' : `${days} extra days`} after this request. Was that this pause?`; // member-words
}

/** The "No" button of that question at Approve: "No, add 7 more days" (the days the request asks for). PURE. */
export function addDaysAgainButton(days: number): string {
  return days === 1 ? 'No, add 1 more day' : `No, add ${days} more days`; // member-words
}

/** R-1182 (D10): the note after a sale made with no internet met another plan for the same days. PURE. */
export function twoPlansNote(name: string, other: Pick<Membership, 'planName' | 'endsOn'>): string {
  return `${name} got two plans for the same days: one from this device without internet, and ${other.planName}, until ${formatDay(other.endsOn)}. Open their page and cancel one if it is a mistake.`; // member-words
}

/** What an error says: an Error, the gym server's { message }, or a text. */
const errorText = (err: unknown): string => (isObj(err) ? str(err.message) : typeof err === 'string' ? err : '');

/** F402: the server has no such request any more: the member took it back (an answered one stays in its list). PURE. */
export function requestIsGone(err: unknown): boolean {
  return /\bGONE\b/.test(errorText(err));
}

/** Plain words for the server's refusal of a decision. PURE. */
export function decideErrorWords(err: unknown): string {
  const text = errorText(err);
  if (/\bALREADY_DECIDED\b/.test(text)) return PLAN_REQUEST_ASK_WORDS.answered;
  if (requestIsGone(err)) return 'This request is no longer there. The member may have taken it back.'; // member-words
  if (/\bNOT_DONE\b/.test(text)) return 'Not saved yet. Check the internet and press Approve again.'; // member-words
  if (/\bSUSPENDED\b/.test(text)) return 'Your gym account is on hold, so requests can’t be answered now.'; // member-words
  if (/\bBAD_KEY\b/.test(text)) return 'You have been signed out. Sign in again.'; // member-words
  return PLAN_REQUEST_DESK_WORDS.failed;
}

/**
 * Words for a failed Approve: the server's codes in plain words; the desk tool's own refusal (already
 * plain words, e.g. "This member has a later plan...") as it is; anything else (no internet) the
 * general line. PURE.
 */
export function approveErrorWords(err: unknown): string {
  const known = decideErrorWords(err);
  if (known !== PLAN_REQUEST_DESK_WORDS.failed) return known;
  const text = err instanceof Error ? err.message.trim() : '';
  if (/\s/.test(text) && /[.!]$/.test(text) && !/fetch|network|timed out|failed to/i.test(text)) return text;
  return PLAN_REQUEST_DESK_WORDS.failed;
}

/**
 * R-1182: words for a failed "Yes, close the request". NOT_DONE for a renewal: the server does not take this plan as the
 * answer (it has no 0182 yet, or it saved the plan before the request), so "press Approve again" would be wrong. PURE.
 */
export function closeErrorWords(kind: PlanRequestKind, err: unknown): string {
  return kind === 'renew' && /\bNOT_DONE\b/.test(errorText(err)) ? PLAN_REQUEST_ASK_WORDS.notClosed : approveErrorWords(err);
}
