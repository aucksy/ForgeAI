/**
 * Membership term maths — PURE. This is the heart of the renewals product.
 *
 * THE INCLUSIVE-END RULE, stated once: `endsOn` is the LAST day a member may
 * train. A 1-month term starting 26 Jul ends 25 Aug, and the renewal starts
 * 26 Aug. That gives back-to-back terms with no gap a member can be turned away
 * on, and no overlap the gym gets paid twice for.
 *
 * Month arithmetic clamps (`addMonths`), so a term starting 31 Jan ends 27 Feb
 * rather than spilling into March. Renewing from there starts 28 Feb and the
 * anniversary settles on the 28th — predictable, and never drifts forward.
 */

import { countOf } from './plural';
import type {
  Freeze,
  Member,
  Membership,
  MembershipState,
  MembershipView,
  MemberState,
  MemberView,
  Payment,
  Plan,
  Visit,
} from '../types';
import { addDays, addMonths, dateISOFromEpoch, diffDays, formatDay, isValidDateISO, type DateISO } from './dates';
import { sumPaise, type Paise } from './money';
import { isPassMember } from './passMembers';
import { gymTerms, isPtMembership } from './pt';

/** A term inside this many days of its end is surfaced as "expiring". */
export const EXPIRING_WINDOW_DAYS = 7;

/**
 * Last valid day for a term of `count` units starting `startsOn`.
 * Day passes count the start day itself, so a 7-day pass from 26 Jul ends 1 Aug.
 */
export function computeEndDate(
  startsOn: DateISO,
  durationUnit: Plan['durationUnit'],
  durationCount: number,
): DateISO {
  const count = Math.max(1, Math.trunc(durationCount));
  return durationUnit === 'month'
    ? addDays(addMonths(startsOn, count), -1)
    : addDays(startsOn, count - 1);
}

/** Convenience wrapper for the common "end date for this plan" call. */
export function endDateForPlan(startsOn: DateISO, plan: Plan): DateISO {
  return computeEndDate(startsOn, plan.durationUnit, plan.durationCount);
}

/** Days from `today` until the last valid day. 0 on the final day, negative once past. */
export function daysRemaining(membership: Membership, today: DateISO): number {
  return diffDays(today, membership.endsOn);
}

/**
 * Where this term stands today. `expiring` is a slice of `active`, not a separate
 * phase — it exists so the renewals list has something to sort on.
 */
export function membershipState(
  membership: Membership,
  today: DateISO,
  windowDays: number = EXPIRING_WINDOW_DAYS,
): MembershipState {
  if (membership.cancelled) return 'cancelled';
  if (membership.startsOn > today) return 'upcoming';
  if (membership.endsOn < today) return 'expired';
  return daysRemaining(membership, today) <= windowDays ? 'expiring' : 'active';
}

/** Attach the derived facts every screen needs to a raw membership row. */
export function toMembershipView(
  membership: Membership,
  today: DateISO,
  windowDays: number = EXPIRING_WINDOW_DAYS,
): MembershipView {
  return {
    ...membership,
    state: membershipState(membership, today, windowDays),
    daysRemaining: daysRemaining(membership, today),
    totalDueP: membership.priceP + membership.joiningFeeP,
  };
}

/**
 * The one term that decides a member's status today.
 *
 * Live terms win (latest-ending, so an early renewal shows the term the member is
 * actually inside); otherwise a future term; otherwise the most recently ended one,
 * which is what the renewals list needs to chase. Cancelled terms never decide
 * status but stay in history.
 */
export function currentMembership(
  memberships: readonly Membership[],
  today: DateISO,
): Membership | null {
  const live = memberships.filter((m) => !m.cancelled);
  if (live.length === 0) return null;

  const active = live.filter((m) => m.startsOn <= today && m.endsOn >= today);
  if (active.length > 0) {
    return active.reduce((best, m) => (m.endsOn > best.endsOn ? m : best));
  }

  const upcoming = live.filter((m) => m.startsOn > today);
  if (upcoming.length > 0) {
    return upcoming.reduce((best, m) => (m.startsOn < best.startsOn ? m : best));
  }

  return live.reduce((best, m) => (m.endsOn > best.endsOn ? m : best));
}

/**
 * The last day this member is covered, following the CHAIN of terms forward from
 * today, or null if nothing covers today.
 *
 * Why a chain and not just the live term: a member who renews early has two rows —
 * the one running now and the one starting the day it ends. Reading only the live
 * term says they expire this week, which puts someone who has already paid onto the
 * owner's "about to quit" call list. That is the most annoying thing a CRM can do
 * to a paying customer, so coverage walks every back-to-back term (allowing no gap
 * bigger than the natural one-day handover) and reports where the run truly ends.
 */
export function coverageEndsOn(
  memberships: readonly Membership[],
  today: DateISO,
): DateISO | null {
  const live = memberships.filter((m) => !m.cancelled);
  const covering = live.filter((m) => m.startsOn <= today && m.endsOn >= today);
  if (covering.length === 0) return null;

  let end = covering.reduce((max, m) => (m.endsOn > max ? m.endsOn : max), covering[0].endsOn);

  // Extend repeatedly: a chain can be three or more terms deep.
  for (let guard = 0; guard < live.length; guard += 1) {
    const next = live.find((m) => m.startsOn <= addDays(end, 1) && m.endsOn > end);
    if (!next) break;
    end = next.endsOn;
  }
  return end;
}

/**
 * R-593: the first day of the run of back-to-back terms covering today (the mirror of coverageEndsOn), or null if
 * nothing covers today. "Not seen for 10+ days" asks it: a member whose plan started today has not had 10 days.
 */
export function coverageStartsOn(memberships: readonly Membership[], today: DateISO): DateISO | null {
  const live = memberships.filter((m) => !m.cancelled);
  const covering = live.filter((m) => m.startsOn <= today && m.endsOn >= today);
  if (covering.length === 0) return null;
  let start = covering.reduce((min, m) => (m.startsOn < min ? m.startsOn : min), covering[0].startsOn);
  for (let guard = 0; guard < live.length; guard += 1) {
    const prev = live.find((m) => m.endsOn >= addDays(start, -1) && m.startsOn < start);
    if (!prev) break;
    start = prev.startsOn;
  }
  return start;
}

/**
 * When the next term should begin: the day after COVERAGE ends, otherwise today.
 *
 * Takes the coverage end (`coverageEndsOn`), never a single membership. Reading
 * only the term running today meant that selling a second renewal to someone who
 * had already renewed defaulted to a start date INSIDE the renewal they had just
 * bought — a year sold twice, with their real expiry unchanged. A member who
 * lapsed months ago starts today; backdating would sell them time they never got.
 */
export function nextTermStart(coversUntil: DateISO | null, today: DateISO): DateISO {
  return coversUntil && coversUntil >= today ? addDays(coversUntil, 1) : today;
}

/**
 * Money still unpaid on one term, whether or not it is being chased.
 *
 * A CANCELLED term can still return a positive number here — that is deliberate,
 * because the money genuinely was not collected and the member's history should
 * say so. What it must NOT do is feed the dues total, which is what
 * `outstandingForMember` is for. Callers showing a per-term figure must label a
 * cancelled term as not-chased rather than as owing (see `isChased`).
 */
export function unpaidForMembership(
  membership: Membership,
  payments: readonly Payment[],
): Paise {
  const due = membership.priceP + membership.joiningFeeP;
  const paid = sumPaise(
    payments.filter((p) => !p.voided && p.membershipId === membership.id).map((p) => p.amountP),
  );
  return Math.max(0, due - paid);
}

/** True when this term's unpaid balance counts toward what the gym chases. */
export function isChased(membership: Membership): boolean {
  return !membership.cancelled;
}

/**
 * Everything a member still owes, across every term they have ever bought.
 * Cancelled terms are excluded — a gym that cancels a membership is not still
 * chasing it, and leaving them in makes the dues list permanently wrong.
 */
export function outstandingForMember(
  memberships: readonly Membership[],
  payments: readonly Payment[],
): Paise {
  return sumPaise(memberships.filter(isChased).map((m) => unpaidForMembership(m, payments)));
}

/**
 * R-1186 (owner, R-852 Q2, 2 Dec 2026; R-893): the day the money of a plan counts as due. Its first day; but a plan that
 * has not started and whose pay-by day has come is due from that day. A started plan stays due from its start. PURE.
 */
export function owedSince(m: Pick<Membership, 'startsOn' | 'dueOn'>, today: DateISO): DateISO {
  if (m.startsOn > today && isValidDateISO(m.dueOn) && m.dueOn <= today) return m.dueOn;
  return m.startsOn;
}

/** R-1186: the plan has not started and its pay-by day has not come, so its money is "Booked, not started". PURE. */
export function isBooked(m: Pick<Membership, 'startsOn' | 'dueOn'>, today: DateISO): boolean {
  return owedSince(m, today) > today;
}

/** R-1186: what a member owes TODAY, over every plan that is chased and not booked (PT packs too). PURE. */
export function dueNowForMember(memberships: readonly Membership[], payments: readonly Payment[], today: DateISO): Paise {
  return outstandingForMember(
    memberships.filter((m) => !isBooked(m, today)),
    payments,
  );
}

/** R-1203: one plan that a member still owes money on. */
export interface OldDue {
  planName: string;
  startsOn: DateISO;
  unpaidP: Paise;
}

/**
 * R-1203 (F384): what one member owes TODAY, plan by plan, oldest first: `dueNowForMember` with the names. `exceptId` is
 * the plan that is being renewed into, so it never counts as an old one. Every way to renew reads this. PURE.
 */
export function oldDuesOf(
  memberships: readonly Membership[],
  payments: readonly Payment[],
  today: DateISO,
  exceptId: string | null = null,
): OldDue[] {
  return memberships
    .filter((m) => m.id !== exceptId && isChased(m) && !isBooked(m, today))
    .map((m) => ({ planName: m.planName, startsOn: m.startsOn, unpaidP: unpaidForMembership(m, payments) }))
    .filter((d) => d.unpaidP > 0)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

/** R-1203: the sum of `oldDuesOf`. PURE. */
export function oldDueTotalP(dues: readonly OldDue[]): Paise {
  return sumPaise(dues.map((d) => d.unpaidP));
}

/** R-1186: the money for plans that have not started. The only place that takes one sum from the other. PURE. */
export function bookedP(v: Pick<MemberView, 'outstandingP' | 'dueNowP'>): Paise {
  return Math.max(0, v.outstandingP - v.dueNowP);
}

/** R-1186: `bookedP` for a place that has no member view (Renew). PURE. */
export function bookedForMember(memberships: readonly Membership[], payments: readonly Payment[], today: DateISO): Paise {
  return bookedP({
    outstandingP: outstandingForMember(memberships, payments),
    dueNowP: dueNowForMember(memberships, payments, today),
  });
}

/**
 * R-1186: what a receipt may ask for: the rest of ITS plan, started or not (0 for a cancelled plan, or one that is not
 * in the list), and what is due now on the member's other plans. Never the booked money of another plan. PURE.
 */
export function receiptDueP(
  membershipId: string | null,
  memberships: readonly Membership[],
  payments: readonly Payment[],
  today: DateISO,
): Paise {
  return sumPaise([
    outstandingForMember(
      memberships.filter((m) => m.id === membershipId),
      payments,
    ),
    dueNowForMember(
      memberships.filter((m) => m.id !== membershipId),
      payments,
      today,
    ),
  ]);
}

/**
 * R-1186 (owner, R-852 Q3, 2 Dec 2026: a renewal after a gap counts as renewed): the first day of the next plan after
 * the running cover ends, for any length of gap; null when there is none or nothing covers today. Give it `gymTerms`:
 * a PT pack never renews a gym plan. PURE.
 */
export function nextBookedStart(terms: readonly Membership[], coversUntil: DateISO | null): DateISO | null {
  if (coversUntil === null) return null;
  let next: DateISO | null = null;
  for (const m of terms) {
    if (m.cancelled || m.startsOn <= coversUntil) continue;
    if (next === null || m.startsOn < next) next = m.startsOn;
  }
  return next;
}

/**
 * R-1390 (R-852 Q5): the last day of the plans that are booked, when nothing covers today; null when a plan runs now or
 * none is booked. Give it `gymTerms`. PURE.
 */
export function lastBookedDay(terms: readonly Membership[], coversUntil: DateISO | null, today: DateISO): DateISO | null {
  if (coversUntil !== null) return null;
  let last: DateISO | null = null;
  for (const m of terms) {
    if (m.cancelled || m.startsOn <= today) continue;
    if (last === null || m.endsOn > last) last = m.endsOn;
  }
  return last;
}

/**
 * R-1390: the day after which this member has no plan: the end of the plans that run, or of the booked ones when nothing
 * runs today. Null for an ended plan and no plan. PURE.
 */
export function lastPlanDay(v: Pick<MemberView, 'coversUntil' | 'bookedUntil'>): DateISO | null {
  return v.coversUntil ?? v.bookedUntil ?? null;
}

/**
 * The one rule of "ends in N days" (R-1186, R-1390): the days until their last plan day, 0 = today. Null when it has ended,
 * when a next plan is booked after the running one, and for a pass member (their `daysRemaining` is null). PURE.
 */
export function endsInDays(v: Pick<MemberView, 'coversUntil' | 'bookedUntil' | 'daysRemaining' | 'renewsOn'>, today: DateISO): number | null {
  if (v.renewsOn !== null) return null;
  const left = v.coversUntil !== null ? v.daysRemaining : v.bookedUntil ? diffDays(today, v.bookedUntil) : null;
  return left !== null && left >= 0 ? left : null;
}

/** Most recent visit day, or null when the member has never checked in. */
export function lastVisitOn(visits: readonly Visit[]): DateISO | null {
  let latest: DateISO | null = null;
  for (const v of visits) {
    if (latest === null || v.visitedOn > latest) latest = v.visitedOn;
  }
  return latest;
}

/**
 * Join a member to their derived state. One builder for every surface, so the
 * roster, the renewals pipeline and the at-risk list can never disagree about
 * whether someone is expired.
 */
export function buildMemberView(
  member: Member,
  allMemberships: readonly Membership[],
  payments: readonly Payment[],
  visits: readonly Visit[],
  today: DateISO,
  windowDays: number = EXPIRING_WINDOW_DAYS,
): MemberView {
  // PT packs are add-ons (logic/pt.ts): they never decide gym status while a gym plan exists.
  const memberships = gymTerms(allMemberships);
  const currentRow = currentMembership(memberships, today);
  const current = currentRow ? toMembershipView(currentRow, today, windowDays) : null;
  const visitedOn = lastVisitOn(visits);

  // Status follows the whole chain of terms, not just the one running today, so an
  // early renewal immediately takes the member off the chase list.
  const coversUntil = coverageEndsOn(memberships, today);
  // R-1186: a later plan that is already booked is a renewal too, also after a gap. The last day stays true.
  const renewsOn = isPassMember(member) ? null : nextBookedStart(memberships, coversUntil);

  let state: MemberState;
  let daysRemaining: number | null;

  if (coversUntil) {
    daysRemaining = diffDays(today, coversUntil);
    state = daysRemaining <= windowDays && renewsOn === null ? 'expiring' : 'active';
  } else if (current) {
    state = current.state;
    daysRemaining = current.daysRemaining;
  } else if (memberships.length > 0) {
    // Every term they ever had was cancelled. Previously this reported "No
    // membership", which is indistinguishable from a walk-in who never bought
    // anything — and hid the fact that a sale had been reversed.
    state = 'cancelled';
    daysRemaining = null;
  } else {
    state = 'never';
    daysRemaining = null;
  }
  // F123: a pass member (FITPASS, cultpass...) pays the pass company, not the gym: never "expired",
  // "expiring" or "no membership", so never on the renewal list. Their dates and dues stay as they are.
  // No days left either, so no "ending in N days" tile or message ever counts them.
  if (isPassMember(member)) {
    state = 'pass';
    daysRemaining = null;
  }

  return {
    member,
    current,
    state,
    coversUntil,
    daysRemaining,
    // Money: every term, PT packs included — a PT pack sold on credit is still owed.
    outstandingP: outstandingForMember(allMemberships, payments),
    dueNowP: dueNowForMember(allMemberships, payments, today),
    renewsOn,
    bookedUntil: isPassMember(member) ? null : lastBookedDay(memberships, coversUntil, today),
    lastVisitOn: visitedOn,
    daysSinceVisit: visitedOn ? diffDays(visitedOn, today) : null,
  };
}

// ---------------------------------------------------------------- presentation

/** One "Freeze / extra days" entry in a plan's notes (data/local.ts `extendMembership`). */
export interface ExtensionLine {
  days: number;
  /** As stored: "Gift - extra days", "Freeze - medical", "Reward - Workout offer Nov". */
  reason: string;
  from: DateISO;
  to: DateISO;
}

/** "+3 days (Gift - extra days): 2026-11-30 -> 2026-12-03" read back, or null for any other line. PURE. */
export function extensionLine(line: string): ExtensionLine | null {
  const ext = /^\+(\d+) days \((.*)\): (\d{4}-\d{2}-\d{2}) -> (\d{4}-\d{2}-\d{2})$/.exec(line.trim());
  if (!ext) return null;
  return { days: Number(ext[1]), reason: ext[2]!, from: ext[3]!, to: ext[4]! };
}

/** R-1201: extra days that are a present, not a freeze. Every other reason is a freeze, also free words ("was ill"). PURE. */
export function isGiftReason(reason: string): boolean {
  return /^(Gift|Reward)\b/i.test(reason.trim());
}

/** Extra days the SERVER gave (0025, 0047): it writes the line and leaves `extraDaysAt` as it was. */
export const SERVER_REWARD = /^Reward - (Workout offer|Gym challenge)/;

/**
 * R-1201 (D1): the freezes of a plan: the saved rows, and after them the one that stands only in `extraDaysAt` (given
 * before the rows were saved, or by an old open tab): it begins on the India day it was given. PURE.
 */
export function freezesOf(m: Pick<Membership, 'freezes' | 'extraDaysAt' | 'extraDays' | 'notes'>): Freeze[] {
  const rows = [...(m.freezes ?? [])];
  const at = m.extraDaysAt;
  if (typeof at !== 'number' || rows.some((f) => f.at >= at)) return rows;
  let given: ExtensionLine | null = null;
  for (const line of (m.notes ?? '').split('\n')) {
    const ext = extensionLine(line);
    if (ext && !SERVER_REWARD.test(ext.reason)) given = ext;
  }
  const from = dateISOFromEpoch(at);
  if (!given || isGiftReason(given.reason) || !from) return rows;
  return [...rows, { at, from, to: addDays(from, m.extraDays ?? given.days), app: false }];
}

/** R-1201: how many freezes a plan keeps. */
export const FREEZES_KEPT = 10;

/** R-1201: the rows to save: oldest first, the newest FREEZES_KEPT. PURE. */
export function keptFreezes(rows: readonly Freeze[]): Freeze[] {
  return [...rows].sort((a, b) => a.at - b.at).slice(-FREEZES_KEPT);
}

/**
 * "Reward taken back: 2026-12-03 -> 2026-11-30" (the owner undid a workout-offer reward, 0025's
 * owner_undo_reward) read back, or null for any other line. PURE.
 */
export function rewardTakenBackLine(line: string): { from: DateISO; to: DateISO } | null {
  const m = /^Reward taken back: (\d{4}-\d{2}-\d{2}) -> (\d{4}-\d{2}-\d{2})$/.exec(line.trim());
  return m ? { from: m[1]!, to: m[2]! } : null;
}

/**
 * R-250: the last day after the start moves to [newStart]. A plan still as sold (its plan's own end
 * date) ends where that plan ends from the new start, so an Annual stays "to the day before the
 * anniversary" across a leap year. A plan with extra days or an edited plan keeps its day count. PURE.
 */
export function movedEndDate(m: Pick<Membership, 'startsOn' | 'endsOn'>, newStart: DateISO, plan: Plan | null): DateISO {
  if (plan && endDateForPlan(m.startsOn, plan) === m.endsOn) return endDateForPlan(newStart, plan);
  return addDays(newStart, diffDays(m.startsOn, m.endsOn));
}

/** R-250: the earliest new start, in days before today (a late entry; the same reach as a back-dated sale). */
export const MOVE_START_BACK_DAYS = 31;

/**
 * R-250: why a plan's start cannot move to [newStart], or null when it can. Only a plan that has not
 * started yet (moving a running plan would change days already used: Freeze / extra days does that),
 * never a cancelled one, and a gym plan never onto the days of the member's other gym plan (PT packs
 * run beside gym plans, logic/pt.ts). PURE.
 */
export function moveStartProblem(
  m: Pick<Membership, 'id' | 'memberId' | 'startsOn' | 'endsOn' | 'cancelled' | 'ptSessions' | 'planName'>,
  newStart: DateISO,
  today: DateISO,
  all: readonly Pick<Membership, 'id' | 'memberId' | 'startsOn' | 'endsOn' | 'cancelled' | 'ptSessions' | 'planName'>[],
  plan: Plan | null = null,
): string | null {
  if (m.cancelled) return 'This plan is cancelled. Undo the cancel first.';
  if (m.startsOn <= today) return 'This plan has already started. Use "Freeze / extra days" to move its last day.';
  if (newStart === m.startsOn) return 'Pick a different start date.';
  if (newStart < addDays(today, -MOVE_START_BACK_DAYS)) return `The start can't be more than ${MOVE_START_BACK_DAYS} days ago.`;
  if (isPtMembership(m)) return null;
  const newEnd = movedEndDate(m, newStart, plan);
  const clash = all.find(
    (o) => o.memberId === m.memberId && o.id !== m.id && !o.cancelled && !isPtMembership(o) && o.startsOn <= newEnd && o.endsOn >= newStart,
  );
  if (clash) {
    return `These dates overlap their ${clash.planName} plan (${formatDay(clash.startsOn)} → ${formatDay(clash.endsOn)}). Pick a start after it ends.`;
  }
  return null;
}

/**
 * One line of a plan's history, as the page shows it (admin audit C7-31 / C7-32, 16 Oct 2026).
 * The lines are stored with raw dates ("+7 days (Freeze - medical): 2026-06-04 -> 2026-06-11");
 * here they get the page's dates. A line typed by a person is shown as written. PURE.
 */
export function historyLine(line: string): string {
  const ext = extensionLine(line);
  const moved = /^Start moved: (\d{4}-\d{2}-\d{2}) -> (\d{4}-\d{2}-\d{2})$/.exec(line.trim());
  if (moved) return `Start date changed: ${formatDay(moved[1])} → ${formatDay(moved[2])}`;
  // #49 step 2: a workout-offer reward (given by the desk's tap or by itself, 0025) is free days, not
  // a sale: "Extended free by 3 days (reward): 30 Nov → 3 Dec".
  if (ext && /^reward\b/i.test(ext.reason.trim()))
    return `Extended free by ${ext.days === 1 ? '1 day' : `${ext.days} days`} (reward): ${formatDay(ext.from)} → ${formatDay(ext.to)}`;
  if (ext) return `+${countOf(ext.days, 'day')} (${ext.reason}): ${formatDay(ext.from)} → ${formatDay(ext.to)}`;
  const back = rewardTakenBackLine(line);
  if (back) return `Reward taken back: ${formatDay(back.from)} → ${formatDay(back.to)}`;
  const cancelled = /^Cancelled: (.*)$/.exec(line.trim());
  if (cancelled) return `Cancelled: ${cancelled[1]}`;
  if (line.trim() === 'Cancellation reversed.') return 'Cancel undone.';
  if (line.trim() === 'Imported from Excel') return 'Imported from Excel';
  return line;
}

/**
 * The member page's "Days left" tile (admin audit C7-33, 16 Oct 2026). A plan that has not started
 * showed "Days left 34" (the days to its END) beside "No live membership"; it now says how soon it
 * starts. PURE.
 */
export function daysLeftTile(
  view: Pick<MemberView, 'coversUntil' | 'daysRemaining' | 'current'>,
  today: DateISO,
): { label: string; value: string; sub: string } {
  const cur = view.current;
  if (!view.coversUntil && cur && cur.state === 'upcoming') {
    const n = diffDays(today, cur.startsOn);
    return {
      label: 'Starts in',
      value: String(n),
      sub:
        n === 1
          ? `Starts tomorrow, ${formatDay(cur.startsOn)}`
          : `Starts in ${n} days, on ${formatDay(cur.startsOn)}`,
    };
  }
  const d = view.daysRemaining;
  return {
    label: 'Days left',
    value: d === null ? '—' : d < 0 ? 'Expired' : String(d),
    sub: view.coversUntil
      ? d === 0
        ? 'Last day is today'
        : `Valid till ${formatDay(view.coversUntil)}`
      : 'No plan running',
  };
}

/** Short label for a status pill. */
export const STATE_LABEL: Record<MemberState, string> = {
  get active() { return 'Active'; },
  get expiring() { return 'Expiring'; },
  get expired() { return 'Expired'; },
  get upcoming() { return 'Upcoming'; },
  get cancelled() { return 'Cancelled'; },
  get never() { return 'No membership'; },
  get pass() { return 'Pass member'; },
};

/** Tone for a status pill — `critical` is reserved for "costs the gym money today". */
export function stateTone(state: MemberState): 'good' | 'warn' | 'critical' | 'muted' {
  switch (state) {
    case 'active':
      return 'good';
    case 'expiring':
      return 'warn';
    case 'expired':
      return 'critical';
    case 'upcoming':
    case 'pass':
      return 'good';
    default:
      return 'muted';
  }
}

/**
 * Sort order for the roster.
 *
 * `expiring` outranks `expired` deliberately: a member who has not left yet is the
 * cheaper save and the window closes today, whereas winning someone back is a
 * harder, slower conversation. Preventing the lapse beats chasing it.
 */
const STATE_RANK: Record<MemberState, number> = {
  expiring: 0,
  expired: 1,
  never: 2,
  active: 3,
  upcoming: 4,
  cancelled: 5,
  pass: 6,
};

/**
 * Rank members by how much they need the owner today.
 *
 * Direction flips by state, which is the part that is easy to get wrong: for a term
 * still running, soonest-expiry first (0 days left before 6); for one already
 * lapsed, MOST RECENTLY lapsed first (-2 days before -700). Sorting both the same
 * way buries this week's renewals under members who left two years ago — a list
 * nobody can act on. Ties break by name so the order is stable between renders.
 */
export function compareByAttention(a: MemberView, b: MemberView): number {
  const rank = STATE_RANK[a.state] - STATE_RANK[b.state];
  if (rank !== 0) return rank;

  const aDays = a.daysRemaining ?? 0;
  const bDays = b.daysRemaining ?? 0;
  if (aDays !== bDays) {
    return a.state === 'expired' ? bDays - aDays : aDays - bDays;
  }
  return a.member.fullName.localeCompare(b.member.fullName);
}

/**
 * How long a lapsed member stays on the daily call list.
 *
 * Beyond this they are a win-back campaign, not today's job — and a chase list that
 * never forgets anyone is a list the owner stops opening. They remain findable in
 * the roster under the "Expired" filter forever.
 */
export const WINBACK_WINDOW_DAYS = 45;

/** True when this member is worth a conversation today: expiring, or recently lapsed. */
export function needsAttentionToday(
  view: MemberView,
  windowDays: number = WINBACK_WINDOW_DAYS,
): boolean {
  if (view.state === 'expiring') return true;
  if (view.state === 'expired') return (view.daysRemaining ?? -Infinity) >= -windowDays;
  return false;
}
