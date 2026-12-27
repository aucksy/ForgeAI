/**
 * Collections and dues — PURE.
 *
 * This is the gym's cash book. Two questions, both of which an owner currently
 * answers with a paper register: "how much came in, by which method, over this
 * period" and "who owes me, and since when".
 *
 * THE AGE IS THE POINT. A dues list without ages is a list the owner reads once.
 * ₹2,000 owed since last week is a reminder; ₹2,000 owed since March is money that
 * is probably gone. They are the same number and they need different phone calls,
 * so every due carries how long it has been outstanding and lands in a bucket.
 *
 * VOIDED MONEY NEVER COUNTS. A voided receipt is subtracted from nothing and added
 * to nothing — it is reported separately, with its own count, so the total the
 * report shows can always be reconciled against the ledger rows underneath it.
 *
 * IMPORTED MONEY IS HISTORY (R-1065). A receipt an import made is in no total here, cancelled or not; it
 * stays in the list and the export, marked "Imported".
 */

import type { Member, Membership, Payment, PaymentMethod } from '../types';
import { addDays, diffDays, endOfMonth, formatDay, startOfMonth, toISO, partsOf, type DateISO } from './dates';
import { bookedP, isChased, owedSince, unpaidForMembership } from './membership';
import { numberHit, phoneForExport } from './members';
import { paiseToRupees, sumPaise, type Paise } from './money';
import { methodLabel, PAYMENT_METHODS, takenHere } from './payments';

// ---------------------------------------------------------------- ranges

/** A closed range of calendar days — BOTH ends included. */
export interface DateRange {
  from: DateISO;
  to: DateISO;
}

/**
 * Put a range the right way round. A date field the owner types backwards should
 * report the period they clearly meant, not silently total ₹0 and let them believe
 * the gym took no money that week.
 */
export function normalizeRange(range: DateRange): DateRange {
  return range.from <= range.to ? range : { from: range.to, to: range.from };
}

/** Inclusive on both ends: a report for "1–31 Jan" contains the 31st. */
export function inRange(day: DateISO, range: DateRange): boolean {
  const r = normalizeRange(range);
  return day >= r.from && day <= r.to;
}

export type RangePresetId = 'today' | 'last7' | 'thisMonth' | 'lastMonth' | 'thisFy';

export const RANGE_PRESETS: readonly { id: RangePresetId; readonly label: string }[] = [
  { id: 'today', get label() { return 'Today'; } },
  { id: 'last7', get label() { return 'Last 7 days'; } },
  { id: 'thisMonth', get label() { return 'This month'; } },
  { id: 'lastMonth', get label() { return 'Last month'; } },
  { id: 'thisFy', get label() { return 'This financial year'; } },
] as const;

/**
 * The financial year containing `day`: 1 April to 31 March, the year Indian books
 * are actually kept in. A calendar-year total is a number no accountant asked for.
 */
export function financialYearRange(day: DateISO): DateRange {
  const { year, month } = partsOf(day);
  const startYear = month >= 4 ? year : year - 1;
  return { from: toISO(startYear, 4, 1), to: toISO(startYear + 1, 3, 31) };
}

export function presetRange(id: RangePresetId, today: DateISO): DateRange {
  switch (id) {
    case 'today':
      return { from: today, to: today };
    case 'last7':
      // Seven days INCLUDING today, so "last 7 days" is 7 days and not 8.
      return { from: addDays(today, -6), to: today };
    case 'thisMonth':
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case 'lastMonth': {
      const lastDayOfPrev = addDays(startOfMonth(today), -1);
      return { from: startOfMonth(lastDayOfPrev), to: lastDayOfPrev };
    }
    case 'thisFy':
      return financialYearRange(today);
  }
}

/** The period Money's Collections shows: one of the presets, or the owner's own days. */
export type PeriodPick = { preset: RangePresetId } | { preset: 'custom'; range: DateRange };

/**
 * R-687 G5 (30 Nov 2026): the period that holds one day, for a payment card ("Neha paid online") opening Money. Money
 * starts on "This month", so a payment from last month was not on the page the card opened. The smallest preset
 * that holds the day; an older day gets that day alone; a day after today (a clock that is ahead) gets Today. PURE.
 */
export function periodHolding(day: DateISO, today: DateISO): PeriodPick {
  if (day >= today) return { preset: 'today' };
  for (const p of RANGE_PRESETS) {
    if (inRange(day, presetRange(p.id, today))) return { preset: p.id };
  }
  return { preset: 'custom', range: { from: day, to: day } };
}

// ---------------------------------------------------------------- collections

export interface MethodTotal {
  method: PaymentMethod;
  countN: number;
  amountP: Paise;
}

export interface DayTotal {
  day: DateISO;
  countN: number;
  amountP: Paise;
}

export interface CollectionSummary {
  range: DateRange;
  /** Money actually received — voided and imported receipts excluded. */
  netP: Paise;
  /** Receipts that count. */
  receiptsN: number;
  /** Face value of voided receipts in the period, reported but never netted off. */
  voidedP: Paise;
  voidedN: number;
  /**
   * Every known method in a FIXED order, zero rows included, plus any unrecognised
   * method found in the data. Columns that appear and disappear between periods
   * cannot be compared, and a method silently dropped is money that vanishes from
   * a report while still sitting in the ledger.
   */
  byMethod: MethodTotal[];
  /** Ascending by day; only days that saw money. */
  byDay: DayTotal[];
  /** Mean receipt value, 0 when nothing was collected. */
  averageP: Paise;
  /** The single largest receipt in the period. */
  largestP: Paise;
}

/** Every non-voided payment whose `paidOn` falls inside the range. */
export function paymentsInRange(
  payments: readonly Payment[],
  range: DateRange,
): Payment[] {
  return payments.filter((p) => inRange(p.paidOn, range));
}

export function collectionSummary(
  payments: readonly Payment[],
  range: DateRange,
): CollectionSummary {
  const normalized = normalizeRange(range);
  const rows = paymentsInRange(payments, normalized);

  const live = rows.filter(takenHere);
  const voided = rows.filter((p) => p.voided && !p.importId);

  const methodTotals = new Map<PaymentMethod, MethodTotal>();
  for (const method of PAYMENT_METHODS) {
    methodTotals.set(method, { method, countN: 0, amountP: 0 });
  }

  const dayTotals = new Map<DateISO, DayTotal>();
  let largestP = 0;

  for (const p of live) {
    // An unknown method still gets a row rather than being dropped on the floor.
    const bucket = methodTotals.get(p.method) ?? { method: p.method, countN: 0, amountP: 0 };
    bucket.countN += 1;
    bucket.amountP += Math.round(p.amountP);
    methodTotals.set(p.method, bucket);

    const day = dayTotals.get(p.paidOn) ?? { day: p.paidOn, countN: 0, amountP: 0 };
    day.countN += 1;
    day.amountP += Math.round(p.amountP);
    dayTotals.set(p.paidOn, day);

    if (p.amountP > largestP) largestP = Math.round(p.amountP);
  }

  const netP = sumPaise(live.map((p) => p.amountP));

  return {
    range: normalized,
    netP,
    receiptsN: live.length,
    voidedP: sumPaise(voided.map((p) => p.amountP)),
    voidedN: voided.length,
    byMethod: [...methodTotals.values()],
    byDay: [...dayTotals.values()].sort((a, b) => a.day.localeCompare(b.day)),
    averageP: live.length === 0 ? 0 : Math.round(netP / live.length),
    largestP,
  };
}

// ---------------------------------------------------------------- ledger rows

/** A payment joined to the people and term it belongs to, for the ledger table. */
export interface LedgerRow {
  payment: Payment;
  /** Null only if the member row is missing — shown as "Unknown", never hidden. */
  member: Member | null;
  membership: Membership | null;
}

export interface LedgerFilter {
  range: DateRange;
  method: PaymentMethod | 'all';
  query: string;
  /** Voided receipts are hidden by default but must stay reachable. */
  includeVoided: boolean;
  /** Admin audit C7-12: only receipts this person took (their staff id); 'all' or absent = everyone. */
  takenBy?: string | 'all';
}

/** C7-12: everyone who took money in these rows, by first appearance, for the "Taken by" filter. */
export function ledgerTakers(rows: readonly LedgerRow[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  const ordered = [...rows].sort((a, b) => a.payment.createdAt - b.payment.createdAt);
  for (const r of ordered) {
    const id = r.payment.collectedBy;
    if (id && !seen.has(id)) seen.set(id, r.payment.collectedByName || 'Someone');
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

/**
 * Join payments to members and terms. Newest first — a ledger is read from the
 * most recent receipt backwards, which is also the order the desk needs when
 * someone asks "did you take my money this morning".
 */
export function buildLedger(
  payments: readonly Payment[],
  members: readonly Member[],
  memberships: readonly Membership[],
): LedgerRow[] {
  const memberById = new Map(members.map((m) => [m.id, m]));
  const membershipById = new Map(memberships.map((m) => [m.id, m]));

  return [...payments]
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.createdAt - a.createdAt)
    .map((payment) => ({
      payment,
      member: memberById.get(payment.memberId) ?? null,
      membership: payment.membershipId ? (membershipById.get(payment.membershipId) ?? null) : null,
    }));
}

/** Does a ledger row match what the owner typed? Receipt no, name, phone, reference. */
export function ledgerMatchesQuery(row: LedgerRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  if (row.payment.receiptNo.toLowerCase().includes(q)) return true;
  if (row.payment.reference && row.payment.reference.toLowerCase().includes(q)) return true;
  if (row.member && row.member.fullName.toLowerCase().includes(q)) return true;
  if (row.payment.collectedByName && row.payment.collectedByName.toLowerCase().includes(q)) return true;

  if (row.member && numberHit(row.member.phone, q)) return true;

  return false;
}

/**
 * The receipts export (Money → Collections → Export). UAT F-09 (17 Oct 2026): with "show cancelled"
 * ticked, the Amount column used to carry cancelled receipts too, so the accountant's column total
 * came to more than Collected, by exactly the cancelled money. Now Amount is the money that counts
 * (0 for a cancelled receipt) and the cancelled money has its own column: Amount always adds up to
 * Collected, and nothing is hidden. R-1065: imported money has its own column for the same reason; a
 * cancelled imported receipt is in no column, and its status says so. PURE.
 */
export const RECEIPT_EXPORT_HEADERS = [
  'Receipt no', 'Date', 'Member', 'Mobile', 'Membership', 'Method', 'Reference',
  'Amount (INR)', 'Cancelled amount (INR)', 'Imported amount (INR)', 'Status', 'Taken by',
] as const;

export function receiptExportRow(r: LedgerRow): (string | number)[] {
  const { payment } = r;
  const imported = !!payment.importId;
  const cancelled = `cancelled: ${payment.voidReason ?? 'no reason given'}`;
  return [
    payment.receiptNo,
    payment.paidOn,
    r.member?.fullName ?? 'Unknown member',
    r.member ? phoneForExport(r.member.phone) : '',
    r.membership?.planName ?? '',
    methodLabel(payment.method),
    payment.reference ?? '',
    // Numbers, not formatted strings: the accountant has to be able to sum these columns
    // without stripping ₹ and commas out of them first.
    takenHere(payment) ? paiseToRupees(payment.amountP) : 0,
    payment.voided && !imported ? paiseToRupees(payment.amountP) : 0,
    imported && !payment.voided ? paiseToRupees(payment.amountP) : 0,
    imported ? (payment.voided ? `Imported, ${cancelled}` : 'Imported') : payment.voided ? `C${cancelled.slice(1)}` : 'Received',
    payment.collectedByName ?? '',
  ];
}

export function filterLedger(rows: readonly LedgerRow[], filter: LedgerFilter): LedgerRow[] {
  return rows.filter((row) => {
    if (!inRange(row.payment.paidOn, filter.range)) return false;
    if (!filter.includeVoided && row.payment.voided) return false;
    if (filter.method !== 'all' && row.payment.method !== filter.method) return false;
    if (filter.takenBy && filter.takenBy !== 'all' && row.payment.collectedBy !== filter.takenBy) return false;
    return ledgerMatchesQuery(row, filter.query);
  });
}

// ---------------------------------------------------------------- dues

export type AgingBucket = 'upcoming' | 'd0_30' | 'd31_60' | 'd60plus';

export const AGING_LABEL: Record<AgingBucket, string> = {
  // R-1186: the owner's words (R-852 Q2), the same on every page.
  upcoming: 'Booked, not started',
  d0_30: 'Up to 30 days',
  d31_60: '31–60 days',
  d60plus: 'Over 60 days',
};

/** Most urgent first — the order the report and the call list are built in. */
export const AGING_ORDER: readonly AgingBucket[] = ['d60plus', 'd31_60', 'd0_30', 'upcoming'] as const;

/**
 * Which bucket an age falls in. A term that has not started yet is NOT overdue —
 * money taken in advance is a sale, not a debt, and putting it in the 0–30 bucket
 * would have the owner chasing members who are not late.
 */
export function bucketFor(ageDays: number): AgingBucket {
  if (ageDays < 0) return 'upcoming';
  if (ageDays <= 30) return 'd0_30';
  if (ageDays <= 60) return 'd31_60';
  return 'd60plus';
}

/** One unpaid term. */
export interface DueRow {
  member: Member;
  membership: Membership;
  unpaidP: Paise;
  /** Days since the money is due (`owedSince`): the term's start, or its pay-by day when that came first. */
  ageDays: number;
  bucket: AgingBucket;
}

/**
 * Every unpaid term in the gym, oldest debt first.
 *
 * Runs over EVERY member including archived ones. Archiving somebody does not
 * cancel what they owe, and a dues total that quietly drops when the owner tidies
 * up the roster is a way to lose real money. Cancelled terms are excluded — the
 * gym has stopped chasing those by definition (`isChased`).
 */
export function duesLedger(
  members: readonly Member[],
  memberships: readonly Membership[],
  payments: readonly Payment[],
  today: DateISO,
): DueRow[] {
  const paymentsByMember = new Map<string, Payment[]>();
  for (const p of payments) {
    const list = paymentsByMember.get(p.memberId);
    if (list) list.push(p);
    else paymentsByMember.set(p.memberId, [p]);
  }

  const memberById = new Map(members.map((m) => [m.id, m]));
  const rows: DueRow[] = [];

  for (const membership of memberships) {
    if (!isChased(membership)) continue;
    const member = memberById.get(membership.memberId);
    if (!member) continue;

    const unpaidP = unpaidForMembership(membership, paymentsByMember.get(membership.memberId) ?? []);
    if (unpaidP <= 0) continue;

    const ageDays = diffDays(owedSince(membership, today), today);
    rows.push({ member, membership, unpaidP, ageDays, bucket: bucketFor(ageDays) });
  }

  return rows.sort(
    (a, b) => b.ageDays - a.ageDays || b.unpaidP - a.unpaidP || a.member.fullName.localeCompare(b.member.fullName),
  );
}

export interface AgingTotal {
  bucket: AgingBucket;
  countN: number;
  amountP: Paise;
}

/** Totals per bucket in urgency order. Empty buckets are kept so the row set is stable. */
export function agingTotals(rows: readonly DueRow[]): AgingTotal[] {
  return AGING_ORDER.map((bucket) => {
    const inBucket = rows.filter((r) => r.bucket === bucket);
    return {
      bucket,
      countN: inBucket.length,
      amountP: sumPaise(inBucket.map((r) => r.unpaidP)),
    };
  });
}

/** One row per member who owes anything, oldest debt first. */
export interface MemberDueRow {
  member: Member;
  totalP: Paise;
  /** R-1186: the part of `totalP` that is due now, and the part for plans that have not started. */
  dueNowP: Paise;
  bookedP: Paise;
  /** Age of their OLDEST unpaid term — what decides how hard this call is. */
  oldestAgeDays: number;
  bucket: AgingBucket;
  terms: DueRow[];
}

/** Due now: every group except "Booked, not started". */
function isDueRow(r: DueRow): boolean {
  return r.bucket !== 'upcoming';
}

/**
 * R-1207: the end of the assistant's own payment request, which names one plan ("for Gold from 1 Oct 2026").
 * English always: it stands in the request, not on a button. The panel reads it back to find that plan. PURE.
 */
export function owedFor(m: Pick<Membership, 'planName' | 'startsOn'>): string {
  return `for ${m.planName} from ${formatDay(m.startsOn)}`;
}

export function duesByMember(rows: readonly DueRow[]): MemberDueRow[] {
  const byMember = new Map<string, MemberDueRow>();

  for (const row of rows) {
    const existing = byMember.get(row.member.id);
    if (existing) {
      existing.totalP += row.unpaidP;
      existing.terms.push(row);
      if (row.ageDays > existing.oldestAgeDays) {
        existing.oldestAgeDays = row.ageDays;
        existing.bucket = row.bucket;
      }
    } else {
      byMember.set(row.member.id, {
        member: row.member,
        totalP: row.unpaidP,
        dueNowP: 0,
        bookedP: 0,
        oldestAgeDays: row.ageDays,
        bucket: row.bucket,
        terms: [row],
      });
    }
  }

  for (const p of byMember.values()) {
    p.dueNowP = sumPaise(p.terms.filter(isDueRow).map((r) => r.unpaidP));
    p.bookedP = bookedP({ outstandingP: p.totalP, dueNowP: p.dueNowP });
  }

  return [...byMember.values()].sort(
    (a, b) =>
      b.oldestAgeDays - a.oldestAgeDays ||
      b.totalP - a.totalP ||
      a.member.fullName.localeCompare(b.member.fullName),
  );
}

/** One line of the Dues page: a member with what is due now, or with what is booked. */
export interface DuesLine {
  member: Member;
  /** Every unpaid plan this line speaks of. */
  terms: DueRow[];
  /** The plans whose pay-by day the line shows. */
  payTerms: DueRow[];
  amountP: Paise;
  /** On a due line: their money for plans that have not started, said under the amount. */
  alsoBookedP: Paise;
  /** The amount is for plans that have not started: not due yet. */
  booked: boolean;
  ageDays: number;
  bucket: AgingBucket;
}

/**
 * R-1186: the lines of the Dues page for one filter. "Booked, not started" lists every member with booked money, also
 * one who owes on a started plan, each with the booked amount. Any other filter shows what is due now, with the
 * booked money beside it; a member with booked money only is a booked line. PURE.
 */
export function duesLines(people: readonly MemberDueRow[], pick: AgingBucket | 'all'): DuesLine[] {
  const bookedLine = (p: MemberDueRow): DuesLine => {
    const terms = p.terms.filter((t) => !isDueRow(t));
    return {
      member: p.member,
      terms,
      payTerms: terms,
      amountP: p.bookedP,
      alsoBookedP: 0,
      booked: true,
      ageDays: Math.max(...terms.map((t) => t.ageDays)),
      bucket: 'upcoming',
    };
  };
  if (pick === 'upcoming') return people.filter((p) => p.bookedP > 0).map(bookedLine);
  return people
    .filter((p) => pick === 'all' || p.bucket === pick)
    .map((p) =>
      p.dueNowP > 0
        ? {
            member: p.member,
            terms: p.terms,
            payTerms: p.terms.filter(isDueRow),
            amountP: p.dueNowP,
            alsoBookedP: p.bookedP,
            booked: false,
            ageDays: p.oldestAgeDays,
            bucket: p.bucket,
          }
        : bookedLine(p),
    );
}

/**
 * R-692 (F267, O-22): the members who are LATE to pay, one row per person. A plan that has not started yet is a
 * sale, not a debt, so it does not count; an archived member who still owes does (archiving does not cancel a
 * debt). The one home of this rule: the Money badge, the Dues tab, the branch card's 'owing' and the 'owing' list
 * across branches all ask it, so they count the same people (R-692 G5 family fix, 30 Nov 2026). The Dues tab's list
 * itself, on its 'All' view, also shows plans that have not started yet, behind their own filter. PURE.
 */
export function lateMembers(
  members: readonly Member[],
  memberships: readonly Membership[],
  payments: readonly Payment[],
  today: DateISO,
): MemberDueRow[] {
  return duesByMember(duesLedger(members, memberships, payments, today).filter(isDueRow));
}

/**
 * R-692 (F267, O-22): how many members are LATE to pay, counted in people. The Money badge (menu and bottom bar)
 * and the Dues tab on Money both show this one number. PURE.
 */
export function lateMemberCount(
  members: readonly Member[],
  memberships: readonly Membership[],
  payments: readonly Payment[],
  today: DateISO,
): number {
  return lateMembers(members, memberships, payments, today).length;
}
