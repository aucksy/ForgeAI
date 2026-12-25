/**
 * Data migration (15 Oct 2026, owner: "they will be concerned about their data") — a sheet row's
 * plan becomes a REAL membership (and its money a real receipt), not a line in the notes. PURE.
 *
 * Every rival's export says it differently: a plan name, maybe a start and an end, maybe a price,
 * what was paid, what is due. This reads whatever the row has. Money comes only from the file, or
 * from the owner's answer on the review page (R-1065: `priceOnly`, `PriceOnlyAnswer`):
 *  - the end date is the sheet's own; without one, the start + the plan's length (from its name,
 *    "3 Months" / "Quarterly" / "Annual" / "45 days"); without either, no membership (the plan
 *    stays in the notes, as before);
 *  - the start is the sheet's own; else the end minus the plan's length; else the joining date
 *    (when it is not after the end);
 *  - the price is the plan's price column; else paid + due; else what was paid (never a made-up
 *    due); what was paid is the paid column, else price − due. A price with nothing at all about
 *    paying is not "paid nothing": it is `priceOnly`, and the owner says whether it was paid;
 *  - the plan's length (for a new plan of that name) is whole months when the start and end are
 *    whole months apart (as the panel itself makes them), else days.
 */
import type { DurationUnit, Paise } from '../types';
import { addDays, addMonths, diffDays, type DateISO } from './dates';
import { computeEndDate } from './membership';
import { parseRupeeInput } from './money';

/** The plan name an import writes when the file names none; no member message says it (F455). */
export const IMPORTED_PLAN_NAME = 'Imported plan';

/** R-1065: the owner's answer for the plans whose row gives a price and nothing about paying. */
export type PriceOnlyAnswer = 'paid' | 'owe';

/** The note on every plan and receipt an import makes. */
export const IMPORT_NOTE = 'Imported from Excel';
/** R-1065: the note on a receipt made by the owner's "Yes, they have paid". It covers the whole plan. */
export const MARKED_PAID_NOTE = 'Imported: marked paid at import';
/** R-1065: starts the second note line of a plan that ended too long ago to be counted as owed. */
export const NOT_CHASED_NOTE = 'Not chased: ended before the import';
/** The plan's "Not chased" note line, or null when the plan has none. PURE. */
export function notChasedLine(notes: string | null): string | null {
  return notes?.split('\n').find((l) => l.startsWith(NOT_CHASED_NOTE)) ?? null;
}
/** The price the file gave, as the "Not chased" line keeps it (paise; 0 when it cannot be read). PURE. */
export function notChasedPrice(line: string): Paise {
  return parseRupeeInput(line.slice(NOT_CHASED_NOTE.length).replace(/^, price /, '')) ?? 0;
}
/** Under "No, they still owe": a plan that ended more than this many days ago is history, not a due. */
export const OWED_AFTER_END_DAYS = 30;

/** R-1065: one plan's rows in a file, read together, so the order of the rows changes nothing. */
export interface PlanInFile {
  /** What is still due after every payment in the file. */
  dueP: Paise;
  /** The plan's price, when a row gives it. */
  totalP: Paise | null;
  /** The paid column is "paid so far", not one payment a row. */
  running: boolean;
}

export interface ImportTerm {
  planName: string;
  startsOn: DateISO;
  endsOn: DateISO;
  /** The term's whole price (paise). 0 = the sheet says nothing about money. */
  priceP: Paise;
  /** Already paid (paise); becomes one receipt dated `paidOn`. 0 = no receipt. */
  paidP: Paise;
  /** The receipt's date: the sheet's payment date, else the start (16 Oct 2026). */
  paidOn: DateISO;
  /** The sheet gave a payment date (a payments list can then repeat an amount on other days). */
  paidOnGiven?: boolean;
  /** The sheet gave a price or a balance, so a payments list can be capped at the price. */
  priceKnown?: boolean;
  /**
   * Admin audit C7-9 (16 Oct 2026): the row's balance and its plan price exactly as the sheet wrote
   * them (null = blank). With both, everything paid SO FAR is price − balance, whether the paid
   * column holds this payment or a running "paid so far".
   */
  dueP?: Paise | null;
  totalP?: Paise | null;
  /** R-1065: the row gives a price, and its paid, balance and yes / no cells are all truly empty. */
  priceOnly?: boolean;
  /** R-1065: the row says something about paying, even "0", "No" or a word nobody can read. */
  moneySaid?: boolean;
  /** The owner's answer for a `priceOnly` row. Without one the price stays due, never paid. */
  priceOnlyAnswer?: PriceOnlyAnswer;
  /** R-1065: what all rows of this plan say together, when one of them gives a balance (`balanceOfPlan`). */
  planInFile?: PlanInFile;
  /** The plan's length, for a NEW plan of this name. */
  length: { unit: DurationUnit; count: number };
}

/** A plan name's own length: "3 Months", "Quarterly", "1 yr", "45 days", "Monthly". PURE. */
export function lengthFromPlanName(name: string): { unit: DurationUnit; count: number } | null {
  const n = name.toLowerCase();
  const num = /(\d{1,3})\s*(?:-|\s)?\s*(months?|mnths?|mths?|mon|m\b|years?|yrs?|y\b|days?|d\b|weeks?|wks?)/.exec(n);
  if (num) {
    const c = Number(num[1]);
    const u = num[2];
    if (c > 0) {
      if (/^y/.test(u)) return { unit: 'month', count: c * 12 };
      if (/^d/.test(u)) return { unit: 'day', count: c };
      if (/^w/.test(u)) return { unit: 'day', count: c * 7 };
      return { unit: 'month', count: c };
    }
  }
  // Half a year before a year ("Half Yearly" contains "yearly").
  if (/\b(half[\s-]?year(ly)?|semi[\s-]?annual|6\s*monthly)\b/.test(n)) return { unit: 'month', count: 6 };
  if (/\b(annual|annually|yearly|year|saal|saalana)\b/.test(n)) return { unit: 'month', count: 12 };
  if (/\b(quarter(ly)?|teen mahine)\b/.test(n)) return { unit: 'month', count: 3 };
  if (/\b(monthly|month|mahina|mahine|maheena)\b/.test(n)) return { unit: 'month', count: 1 };
  if (/\b(weekly|week)\b/.test(n)) return { unit: 'day', count: 7 };
  return null;
}

/** The length between two days: whole months when they are (the panel's own way), else days. PURE. */
export function lengthBetween(startsOn: DateISO, endsOn: DateISO): { unit: DurationUnit; count: number } {
  for (let m = 1; m <= 36; m += 1) {
    if (computeEndDate(startsOn, 'month', m) === endsOn) return { unit: 'month', count: m };
  }
  return { unit: 'day', count: Math.max(1, diffDays(startsOn, endsOn) + 1) };
}

export interface TermInput {
  planName: string;
  startsOn: DateISO | null;
  endsOn: DateISO | null;
  joinedOn: DateISO | null;
  totalP: Paise | null;
  paidP: Paise | null;
  dueP: Paise | null;
  /** The row's payment date (a payments list), when the sheet has one. */
  paidOn?: DateISO | null;
  /** R-1065: true when the row's paid, balance and yes / no cells are all truly empty. */
  payingBlank?: boolean;
}

/** The membership a row describes, or null when it does not describe one. PURE. */
export function termFromRow(t: TermInput): ImportTerm | null {
  const named = t.planName.trim();
  const fromName = named ? lengthFromPlanName(named) : null;
  let endsOn = t.endsOn;
  let startsOn = t.startsOn;
  if (!endsOn && startsOn && fromName) endsOn = computeEndDate(startsOn, fromName.unit, fromName.count);
  if (!endsOn) return null;
  if (!startsOn && fromName) {
    startsOn = fromName.unit === 'month' ? addMonths(addDays(endsOn, 1), -fromName.count) : addDays(endsOn, -(fromName.count - 1));
  }
  if (!startsOn && t.joinedOn && t.joinedOn <= endsOn) startsOn = t.joinedOn;
  if (!startsOn || startsOn > endsOn) return null;

  const paid = t.paidP != null && t.paidP > 0 ? t.paidP : null;
  // A balance of 0 is a fact (fully paid), not a blank (review, 16 Oct 2026).
  const due = t.dueP != null && t.dueP >= 0 ? t.dueP : null;
  const total = t.totalP != null && t.totalP > 0 ? t.totalP : null;
  let priceP = total ?? (paid != null && due != null ? paid + due : paid ?? due ?? 0);
  // Admin audit C7-23 (16 Oct 2026): total 6,000, paid 4,000, balance 1,000 is a ₹1,000 discount.
  // The total won and made a ₹2,000 due; what was paid plus what is still due is the real price.
  if (total != null && paid != null && due != null && paid + due < total) priceP = paid + due;
  let paidP = paid ?? (total != null && due != null ? Math.max(0, total - due) : 0);
  if (paidP > priceP) priceP = paidP;
  priceP = Math.round(priceP);
  paidP = Math.round(paidP);

  const length = fromName ?? lengthBetween(startsOn, endsOn);
  return {
    planName: named || IMPORTED_PLAN_NAME,
    startsOn,
    endsOn,
    priceP,
    paidP,
    paidOn: t.paidOn ?? startsOn,
    paidOnGiven: !!t.paidOn,
    priceKnown: total != null || due != null,
    dueP: due,
    totalP: total,
    ...(t.payingBlank === true && total != null ? { priceOnly: true } : {}),
    ...(t.payingBlank === false ? { moneySaid: true } : {}),
    length,
  };
}

/**
 * Admin audit C7-4: two plan names that are one plan written twice — the same once case, spaces and
 * dots are ignored, or at most two letters apart ("Quartely" / "Quarterly"). "Gym 3 Months" and
 * "Personal Training 3 Months" are two plans.
 */
export function similarPlanName(a: string, b: string): boolean {
  const k = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
  const x = k(a);
  const y = k(b);
  if (x === y) return true;
  if (Math.abs(x.length - y.length) > 2 || Math.min(x.length, y.length) < 5) return false;
  // Edit distance, stopping early past 2.
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i += 1) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= y.length; j += 1) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]!);
    }
    if (best > 2) return false;
    prev = cur;
  }
  return prev[y.length]! <= 2;
}

/**
 * R-1065: what is still due on a plan, from all its rows in the file (in file order). Null when no row
 * gives a balance.
 *  - "Paid so far" column: paid + balance is the same on every row. Due = that sum less the most paid.
 *  - Else the smallest balance is the newest. Payments without a balance that come after it (by date,
 *    or by their place in the file) are taken off. A list written newest first is known by its price:
 *    price less all payments. A row with only a balance is what is left after all payments.
 * PURE.
 */
export function balanceOfPlan(rows: readonly ImportTerm[]): PlanInFile | null {
  const given = rows.filter((r) => r.dueP != null);
  if (given.length === 0) return null;
  const totals = rows.flatMap((r) => (r.totalP != null ? [r.totalP] : []));
  const totalP = totals.length > 0 ? Math.max(...totals) : null;
  const both = given.filter((r) => r.paidP > 0);
  const sumP = both.length > 0 ? both[0]!.paidP + both[0]!.dueP! : 0;
  if (both.length > 1 && both.every((r) => r.paidP + r.dueP! === sumP)) {
    return { dueP: Math.max(0, sumP - Math.max(...rows.map((r) => r.paidP))), totalP, running: true };
  }
  const least = Math.min(...given.map((r) => r.dueP!));
  const at = rows.map((r) => r.dueP).lastIndexOf(least);
  const last = rows[at]!;
  if (last.paidP <= 0 && last.totalP == null) return { dueP: least, totalP, running: false };
  let leftP = least;
  let below = 0;
  let above = 0;
  rows.forEach((r, i) => {
    if (r.dueP != null || r.paidP <= 0) return;
    if (r.paidOnGiven && last.paidOnGiven && r.paidOn !== last.paidOn) leftP -= r.paidOn > last.paidOn ? r.paidP : 0;
    else if (i > at) below += r.paidP;
    else above += r.paidP;
  });
  const byPrice = totalP == null ? null : totalP - rows.reduce((t, r) => t + r.paidP, 0);
  const newestFirst = byPrice === leftP - above && byPrice !== leftP - below;
  return { dueP: Math.max(0, leftP - (newestFirst ? above : below)), totalP, running: false };
}
