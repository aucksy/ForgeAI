/**
 * What the sell/renew screen should default to — PURE, so it can be tested.
 *
 * This file exists because a review found two bugs that lived only in the form's
 * JSX and were therefore invisible to every test:
 *
 *  1. The start date defaulted from the term running TODAY rather than from the
 *     end of coverage, so selling a second renewal to someone who had already
 *     renewed started inside the term they had just bought — a year sold twice.
 *  2. The joining fee is for a member's FIRST plan only (owner, 2 Dec 2026, R-827 Q5 b; R-894): a member who
 *     already had a real membership is not charged it again, even when that first plan carried no fee. A plan
 *     cancelled with nothing paid, a day pass or short trial, and a PT pack on its own are not a first membership.
 *
 * Anything the form decides now lives here.
 */

import type { DateISO, Member, Membership, Paise, Payment, Plan } from '../types';
import { addDays, diffDays, formatDay } from './dates';
import { coverageEndsOn, endDateForPlan, nextTermStart } from './membership';
import { formatINR } from './money';
import { EARLIEST_DATE } from '../data/adapter';
import { MIN_TERM_DAYS } from './businessGrowth';
import { gymPlansOnly, isPtMembership, isPtPlan } from './pt';
import { t } from '../lang/lang';
import { DESK_BACKDATE_DAYS, priceProblem, receiptDateProblem } from './receiptRules';

export interface SaleDefaults {
  /** First day of the new term. */
  startsOn: DateISO;
  /** Last day of the new term, given the plan. */
  endsOn: DateISO;
  /** Agreed price, defaulting to the plan's list price. */
  priceP: Paise;
  /** Joining fee to charge — the plan's fee only on the member's first plan (firstPlanDone). */
  joiningFeeP: Paise;
  /** True when this is a renewal continuing existing cover. */
  isRenewal: boolean;
}

/**
 * Has this member ever actually been charged a joining fee?
 *
 * Asks the ledger, not the member's status: a zero-fee plan sold here did not charge it.
 *  - Admin audit C7-2 (16 Oct 2026): a plan brought in from the old register (`importId`) means
 *    they joined before the panel existed, and paid then. Its fee field is 0 only because the sheet
 *    never says it; charging again at the first renewal made a false ₹500 due on every member.
 *  - C7-27: a CANCELLED term's fee counts only when money was received against that term. A wrong
 *    plan cancelled the same minute, with nothing paid, took no fee — the right plan must carry it.
 */
export function hasPaidJoiningFee(memberships: readonly Membership[], payments: readonly Payment[] = []): boolean {
  return memberships.some((m) => {
    if (m.importId && !isPtMembership(m)) return true;
    if (m.joiningFeeP <= 0) return false;
    if (!m.cancelled) return true;
    return payments.some((p) => p.membershipId === m.id && !p.voided && p.amountP > 0);
  });
}

/**
 * Has this member already had a first membership, so a joining fee is not charged again? (R-894)
 *
 * Owner, 2 Dec 2026 (R-827 Q5 b): "joining fee only on a member's first plan, as the published words say" (help:
 * "Charged once, on a member's first plan"; gym page: "+ joining fee for new members"). Seen 4 Dec 2026: a member who
 * already had a plan was asked for Rs 500 at renewal because her first plan carried no fee.
 *  - a fee really charged, or a plan from the old register, counts (hasPaidJoiningFee: C7-2, C7-27);
 *  - any gym plan of MIN_TERM_DAYS or more counts, fee or not, unless it was cancelled with nothing paid (C7-27:
 *    a wrong plan cancelled the same minute is not their first plan; the right plan carries the fee);
 *  - a day pass or a 3-day trial (shorter than MIN_TERM_DAYS, "visits, not memberships") and a PT pack on its own do
 *    not count, so the first real membership after them still carries the fee, as before (owner not asked yet).
 */
export function firstPlanDone(memberships: readonly Membership[], payments: readonly Payment[] = []): boolean {
  if (hasPaidJoiningFee(memberships, payments)) return true;
  return gymPlansOnly(memberships).some((m) => {
    if (diffDays(m.startsOn, m.endsOn) + 1 < MIN_TERM_DAYS) return false;
    if (!m.cancelled) return true;
    return payments.some((p) => p.membershipId === m.id && !p.voided && p.amountP > 0);
  });
}

/** Everything the sell form should start with for this member and plan. */
export function saleDefaults(
  memberships: readonly Membership[],
  plan: Plan,
  today: DateISO,
  payments: readonly Payment[] = [],
): SaleDefaults {
  const joiningFeeP = firstPlanDone(memberships, payments) ? 0 : plan.joiningFeeP;
  // A PT pack is an add-on (logic/pt.ts): it starts today, on top of whatever gym plan is running.
  if (isPtPlan(plan)) {
    return {
      startsOn: today,
      endsOn: endDateForPlan(today, plan),
      priceP: plan.priceP,
      joiningFeeP,
      isRenewal: memberships.some((m) => isPtMembership(m) && !m.cancelled),
    };
  }
  // A gym plan follows the gym plans' cover only — a PT pack running does not push it later.
  const coversUntil = coverageEndsOn(gymPlansOnly(memberships), today);
  // Admin audit C7-10: a plan paid AHEAD (starting after today) covers no day yet, so the chain
  // above misses it and the new plan started today, on top of the weeks already paid for. The new
  // plan starts after the last gym plan that has not ended.
  const lastEnd = lastGymPlanEnd(memberships, today);
  const after = coversUntil && (!lastEnd || coversUntil > lastEnd) ? coversUntil : lastEnd;
  const startsOn = nextTermStart(after, today);

  return {
    startsOn,
    endsOn: endDateForPlan(startsOn, plan),
    priceP: plan.priceP,
    joiningFeeP,
    isRenewal: after !== null,
  };
}

/** The last day of any gym plan (not cancelled) that ends today or later, upcoming ones included. */
function lastGymPlanEnd(memberships: readonly Membership[], today: DateISO): DateISO | null {
  let end: DateISO | null = null;
  for (const m of gymPlansOnly(memberships)) {
    if (m.cancelled || m.endsOn < today) continue;
    if (end === null || m.endsOn > end) end = m.endsOn;
  }
  return end;
}

/**
 * Admin audit C7-30 (16 Oct 2026): a price or joining fee typed ABOVE the plan's (₹15000 for ₹1500)
 * made a large false due without a word. The sheet asks once before saving. Null when nothing to ask.
 */
export function saleWarning(s: {
  priceP: Paise | null; joiningFeeP: Paise | null; listPriceP: Paise | null; listJoiningFeeP: Paise | null;
  startsOn?: DateISO; today?: DateISO;
  /** The start the sheet suggested (the day after the current plan ends); a renewal starting then never asks. */
  usualStart?: DateISO;
}): string | null {
  // Review of 0.63.0: every reason goes in ONE message. The sheet saves on a second tap of the same
  // message, so returning only the first reason let a far start date through unseen.
  const why: string[] = [];
  if (s.priceP !== null && s.listPriceP !== null && s.priceP > s.listPriceP) {
    why.push(`The price ${formatINR(s.priceP)} is more than the plan price, ${formatINR(s.listPriceP)}.`);
  }
  if (s.joiningFeeP !== null && s.listJoiningFeeP !== null && s.joiningFeeP > s.listJoiningFeeP) {
    why.push(`The joining fee ${formatINR(s.joiningFeeP)} is more than the plan’s joining fee, ${formatINR(s.listJoiningFeeP)}.`);
  }
  // UAT A-16 / B-18 (30 Oct 2026): a plan sold to start months away hid a paid member as "Upcoming".
  // A renewal starts the day after the current plan ends, often 30+ days away: count from that day.
  const from = s.usualStart && s.today && s.usualStart > s.today ? s.usualStart : s.today;
  if (s.startsOn && s.today && from && diffDays(from, s.startsOn) > FAR_START_DAYS) {
    why.push(`This plan starts on ${formatDay(s.startsOn)}, ${diffDays(s.today, s.startsOn)} days from today.`);
  }
  return why.length ? `${why.join(' ')} Tap again to save it anyway.` : null;
}

/** A sale that starts more than this many days ahead is asked about once. */
export const FAR_START_DAYS = 30;

/** A front-desk (Staff) sale may start at most this many days before today (the server's rule too). */
export const STAFF_BACKDATE_DAYS = DESK_BACKDATE_DAYS;

/**
 * R-893 (owner, 4 Dec 2026, replaces admin audit C7-13's 10% desk limit): "we are not limiting the amount of
 * discount ... whatever they give, it's accurately recorded." Anyone may give a discount from Rs 0 up to the plan
 * price; a reason is required (the sheet), and the sale keeps who sold it (soldBy/soldByName, server-stamped) and why
 * (discountReason). The server lifts its own limit in supabase/migrations/0126_fee_due_day.sql.
 */
/** The reason chips on the sell sheet ("Other" opens a text box). The reason is for the gym only, never a receipt. */
export const DISCOUNT_REASONS = ['Festival offer', 'Friend or family', 'Paid upfront'] as const;
/** R-893 G5: the one reason that only fits a sale paid in full now (never offered while money is still due). */
export const PAID_UPFRONT = 'Paid upfront';
/** F314: the reason saved with the family discount. Not a chip: it comes only from the link (logic/familyDiscount.ts). */
export const FAMILY_REASON = 'Family discount';
/** The most a typed reason may be (0126's check too). */
export const DISCOUNT_REASON_MAX = 60;
/** The furthest a pay-by day may be from the sale's day (0126's check too). */
export const DUE_MAX_DAYS = 60;

export type SaleProblem =
  | { field: 'startsOn'; message: string }
  | { field: 'priceP'; message: string }
  | { field: 'joiningFeeP'; message: string }
  | { field: 'collectNowP'; message: string }
  | { field: 'paidOn'; message: string }
  | { field: 'plan'; message: string }
  | { field: 'discountReason'; message: string }
  | { field: 'dueOn'; message: string };

export interface SaleInput {
  planId: string | null;
  startsOn: DateISO;
  priceP: Paise | null;
  joiningFeeP: Paise | null;
  collectNowP: Paise | null;
  /** Selling a PT plan (an add-on): no overlap rule. */
  pt?: boolean;
  /** The new plan's last day (C7-10): with it, any gym plan on the same days is caught, upcoming too. */
  endsOn?: DateISO | null;
  /** C7-29: the day the money taken now was received (default today). */
  paidOn?: DateISO;
  /** The plan's listed price (the discount is list - price) and the joining fee due (the desk's joining-fee rule). */
  listPriceP?: Paise | null;
  listJoiningFeeP?: Paise | null;
  /**
   * R-893: why a discount was given, and the day the rest is paid. Checked only when the caller passes them (the sell
   * sheet does; imports, approvals and the assistant do not, and the server never requires them).
   */
  discountReason?: string | null;
  dueOn?: DateISO | null;
}

/**
 * The Discount box in paise (R-978 parity row 17, the live maths moved here so it is tested): rupees as typed
 * (`typed` in paise), or a percent of the price (`typed` = paise of "percent x 100", the rupee box's parse), rounded
 * DOWN to whole rupees. PURE.
 */
export function discountPaise(baseP: Paise, typed: Paise, percent: boolean): Paise {
  return percent ? Math.floor((baseP * (typed / 100)) / 100 / 100) * 100 : typed;
}

/**
 * R-1207 (D38): more off than the plan costs. `typed` is what discountPaise gets (paise, or percent x 100). A discount
 * as big as the price, and 100%, are right: the plan is free. PURE.
 */
export function discountTooHigh(baseP: Paise, typed: Paise, percent: boolean): boolean {
  return percent ? typed > 10_000 : typed > baseP;
}

/** One rule, one text: while the desk types (useSale) and before the save (validateSale). */
export const discountTooHighWords = (priceP: Paise): string =>
  t('The discount cannot be more than the plan price of {price}.', { price: formatINR(priceP) });
export const overPaidWords = (): string => t('Amount received is more than the total.');

/**
 * The front desk may not lower the joining fee of someone with no plan here yet, exactly as the server (0019); a
 * renewal may skip it. The words for the Joining fee box, or null.
 */
export function joiningFeeProblem(
  role: 'owner' | 'staff',
  hasPlans: boolean,
  joiningFeeP: Paise,
  listJoiningFeeP: Paise | null | undefined,
): string | null {
  if (role !== 'staff' || hasPlans || listJoiningFeeP == null || joiningFeeP >= listJoiningFeeP) return null;
  return t('The joining fee for a new member is {fee}. Only the owner can remove it.', { fee: formatINR(listJoiningFeeP) });
}

/**
 * Validate a sale before it is written. Returns the first problem, or null.
 *
 * `overlapsExisting` is the one that matters: a term that starts on or before the
 * end of existing cover would be sold on top of time the member already owns.
 */

export function validateSale(
  input: SaleInput,
  memberships: readonly Membership[],
  today: DateISO,
  role: 'owner' | 'staff' = 'owner',
): SaleProblem | null {
  if (!input.planId) return { field: 'plan', message: 'Pick a plan first.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) {
    return { field: 'startsOn', message: 'The start date looks wrong. Pick it again.' };
  }
  // The server refuses a front-desk sale that starts further back (0018_staff_and_owner_rules.sql):
  // a start a month or more back hands out past time for free, so it is the owner's call.
  if (role === 'staff' && input.startsOn < addDays(today, -STAFF_BACKDATE_DAYS)) {
    return {
      field: 'startsOn',
      message: `The front desk can start a plan at most ${STAFF_BACKDATE_DAYS} days back. Ask the owner for an older start date.`,
    };
  }
  if (input.priceP === null) return { field: 'priceP', message: 'The price looks wrong. Type it again.' };
  if (input.joiningFeeP === null) {
    return { field: 'joiningFeeP', message: 'The joining fee looks wrong. Type it again.' };
  }
  if (input.collectNowP === null) {
    return { field: 'collectNowP', message: 'The amount received looks wrong. Type it again.' };
  }

  // R-893: no desk discount limit (owner, 4 Dec 2026); a discount is never more than the plan price.
  if (input.listPriceP != null && input.priceP < 0) {
    return { field: 'priceP', message: discountTooHighWords(input.listPriceP) };
  }
  if (input.discountReason !== undefined && input.listPriceP != null && input.priceP < input.listPriceP && !(input.discountReason ?? '').trim()) {
    return { field: 'discountReason', message: 'Pick a reason for the discount.' };
  }
  const feeWords = joiningFeeProblem(role, memberships.length > 0, input.joiningFeeP, input.listJoiningFeeP);
  if (feeWords) return { field: 'joiningFeeP', message: feeWords };

  const total = input.priceP + input.joiningFeeP;
  // C7-29: the money taken at a sale has its own date ("Kis din mile"), like the Collect sheet.
  if (input.collectNowP > 0 && input.paidOn !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn) || input.paidOn < EARLIEST_DATE) {
      return { field: 'paidOn', message: 'Pick the date you got this money.' };
    }
    // UAT F-02: never ahead; the front desk at most 31 days back (the server's rule too, 0021).
    const dateProblem = receiptDateProblem(input.paidOn, today, role);
    if (dateProblem) return { field: 'paidOn', message: dateProblem };
  }
  // UAT F-07: prices are whole paise (the rupee box already gives that; this guards every caller).
  const priceWords = priceProblem(input.priceP, 'price') ?? priceProblem(input.joiningFeeP, 'joining fee');
  if (priceWords) return { field: priceProblem(input.priceP, 'price') ? 'priceP' : 'joiningFeeP', message: priceWords };
  if (input.collectNowP > total) {
    return { field: 'collectNowP', message: overPaidWords() };
  }
  // R-893: something still due needs the day the member will pay the rest: today or later, within 60 days.
  const stillDue = total - input.collectNowP;
  if (stillDue > 0 && (input.discountReason ?? '').trim() === PAID_UPFRONT) {
    return { field: 'discountReason', message: `"${PAID_UPFRONT}" is only for a sale paid in full now. Pick another reason.` };
  }
  if (input.dueOn !== undefined && stillDue > 0) {
    if (!input.dueOn || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueOn)) {
      return { field: 'dueOn', message: `Pick the day the member will pay the remaining ${formatINR(stillDue)}.` };
    }
    if (input.dueOn < today) {
      return { field: 'dueOn', message: 'The "Pay the rest by" day cannot be in the past. Pick today or a later day.' };
    }
    if (input.dueOn > addDays(today, DUE_MAX_DAYS)) {
      return { field: 'dueOn', message: `Pick a day within ${DUE_MAX_DAYS} days.` };
    }
  }

  // A PT pack may run alongside a gym plan; a gym plan may not overlap another gym plan.
  // C7-10: any gym plan on the new plan's days, a plan paid ahead (not started yet) too.
  if (!input.pt && input.endsOn) {
    const newEnd = input.endsOn;
    const clash = gymPlansOnly(memberships).find((m) => !m.cancelled && m.startsOn <= newEnd && m.endsOn >= input.startsOn);
    if (clash) {
      return {
        field: 'startsOn',
        message: `They already have a plan from ${formatDay(clash.startsOn)} to ${formatDay(clash.endsOn)}. Start the new plan after that.`,
      };
    }
  }
  const coversUntil = input.pt ? null : coverageEndsOn(gymPlansOnly(memberships), today);
  if (coversUntil && input.startsOn <= coversUntil) {
    return {
      field: 'startsOn',
      message: `Their plan already runs till ${formatDay(coversUntil)}. Start the new plan after that.`,
    };
  }

  return null;
}

/** What a sale did with the member's place on the Members list. */
export type BackOnList = 'not-needed' | 'back' | 'still-archived';

/**
 * desk-day-fixes (24 Dec 2026): an archived member who buys a plan comes back to the Members list. Called after the sale
 * is saved, so it never throws: the money is saved already, and the page says that he must be restored by hand.
 */
export async function bringBackAfterSale(
  member: Pick<Member, 'id' | 'archived'>,
  restore: (id: string, archived: boolean) => Promise<unknown>,
): Promise<BackOnList> {
  if (!member.archived) return 'not-needed';
  try {
    await restore(member.id, false);
    return 'back';
  } catch (e) {
    console.warn('[ForgeErr] sale: member stays archived', e);
    return 'still-archived';
  }
}

/**
 * Is this member archived with a plan that was sold AFTER he was archived? Archiving writes `updatedAt` and a sale does
 * not touch it. Somebody archived on purpose while a plan runs (a duplicate) gives false. Known limit: a later change of
 * his details hides it; a wrong "restore him" is worse. PURE.
 */
export function boughtAfterArchive(
  member: Pick<Member, 'id' | 'archived' | 'updatedAt'>,
  memberships: readonly Membership[],
  today: DateISO,
): boolean {
  if (!member.archived) return false;
  return memberships.some((m) => m.memberId === member.id && !m.cancelled && m.endsOn >= today && m.createdAt > member.updatedAt);
}
