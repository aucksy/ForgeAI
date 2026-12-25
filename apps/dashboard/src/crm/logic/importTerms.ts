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
  /** Every payment of this plan in the file. */
  paidP: Paise;
  /** What is still due after them. */
  dueP: Paise;
  /** The plan's price, when a row gives it. */
  totalP: Paise | null;
  /** This row's own payment (0 = a copied row, or no payment). */
  payP: Paise;
}

/** `readPlanRows`' answer: `pays` has the rows that are a payment. */
export type PlanRead = Omit<PlanInFile, 'payP'> & { pays: ReadonlyMap<ImportTerm, Paise> };

export interface ImportTerm {
  planName: string;
  startsOn: DateISO;
  endsOn: DateISO;
  /** The term's whole price (paise). 0 = the sheet says nothing about money. */
  priceP: Paise;
  /** Already paid (paise); becomes one receipt dated `paidOn`. 0 = no receipt. */
  paidP: Paise;
  /** R-1065: the paid cell gives no amount; `paidP` is the price less the balance. */
  paidWorkedOut?: boolean;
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
  /** R-1065: what all rows of this plan say together, when one of them gives a balance (`readPlanRows`). */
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
    ...(paid === null && paidP > 0 ? { paidWorkedOut: true } : {}),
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

/** A plan name that says personal training ("PT 1 Month", "Personal Training"). PURE. */
export function looksLikePt(name: string): boolean {
  return /\b(pt|personal\s*train(ing|er)|trainer)\b/i.test(name);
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
  // R-1065: "Monthly" and "PT Monthly" are two letters apart. "Personal" and "trainer" are longer than that.
  const pt = (s: string) => /(^|[^a-z.])(pt|p[\s./-]+t(?![a-z]))|(ly|[hrs\d]|annual)pt\b/i.test(s);
  if (pt(a) !== pt(b)) return false;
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

/** One way to read a plan's rows: in what order, and what the paid column holds. */
interface Reading {
  rows: readonly ImportTerm[];
  /** The paid column is "paid so far", not one payment a row. */
  running: boolean;
  /** Rows with only a balance are what is left after ALL payments, wherever they stand. */
  balanceLast: boolean;
  /** A price and a balance with the paid cell blank stand for a payment no other row has. */
  fill: boolean;
}

/** A row that gives a balance and nothing else. */
const onlyBalance = (r: ImportTerm) => r.dueP != null && r.totalP == null && r.paidP <= 0;
/** What the row itself says was paid (0 when `termFromRow` worked it out from the price and the balance). */
const writtenPaid = (r: ImportTerm) => (r.paidWorkedOut ? 0 : r.paidP);

/** Oldest first: by payment date, a row without one staying with the row before it. */
function byDate(rows: readonly ImportTerm[]): ImportTerm[] {
  let day = rows.find((r) => r.paidOnGiven)?.paidOn ?? '';
  return rows
    .map((r) => {
      if (r.paidOnGiven) day = r.paidOn;
      return { r, day };
    })
    .sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0))
    .map((x) => x.r);
}

/** What the plan costs and each row's payment under one reading, or null when its numbers do not add up. */
function tryReading({ rows, running, balanceLast, fill }: Reading): { pays: Map<ImportTerm, Paise>; paidP: Paise; priceP: Paise } | null {
  const inOrder = balanceLast ? [...rows.filter((r) => !onlyBalance(r)), ...rows.filter(onlyBalance)] : rows;
  const pays = new Map<ImportTerm, Paise>();
  let paidP = 0;
  let priceP: Paise | null = null;
  for (const r of inOrder) {
    const written = writtenPaid(r);
    let pay = 0;
    if (written > 0) pay = running ? written - paidP : written;
    else if (fill && r.paidWorkedOut) pay = Math.max(0, r.paidP - paidP);
    if (pay < 0) return null;
    if (pay > 0) pays.set(r, pay);
    paidP += pay;
    if (r.dueP == null) continue;
    if (priceP !== null && priceP !== paidP + r.dueP) return null;
    priceP = paidP + r.dueP;
  }
  return priceP === null || paidP > priceP ? null : { pays, paidP, priceP };
}

/** Every reading of these rows whose numbers add up, the likeliest first. */
function readingsOf(rows: readonly ImportTerm[]) {
  const fits: NonNullable<ReturnType<typeof tryReading>>[] = [];
  for (const fill of [false, true]) {
    for (const running of [false, true]) {
      for (const list of [byDate(rows), byDate([...rows].reverse())]) {
        for (const balanceLast of fill ? [false] : [true, false]) {
          const fit = tryReading({ rows: list, running, balanceLast, fill });
          if (fit) fits.push(fit);
        }
      }
    }
  }
  return fits;
}

/** The rows without the copies: a copy that has a balance takes the place of one without. */
function withoutCopies(all: readonly ImportTerm[], copy: (a: ImportTerm, b: ImportTerm) => boolean): ImportTerm[] {
  const rows: ImportTerm[] = [];
  for (const r of all) {
    const at = rows.findIndex((o) => writtenPaid(r) > 0 && writtenPaid(o) === writtenPaid(r) && copy(o, r));
    if (at < 0) rows.push(r);
    else if (rows[at]!.dueP == null && r.dueP != null) rows[at] = r;
  }
  return rows;
}

/** No reading adds up: the smallest balance is what is left, and the payments never pass the price. */
function smallestBalance(rows: readonly ImportTerm[], given: readonly ImportTerm[], capP: Paise): Pick<PlanRead, 'pays' | 'paidP' | 'dueP'> {
  const dueP = Math.min(...given.map((r) => r.dueP!));
  let roomP = Math.max(0, capP - dueP);
  const pays = new Map<ImportTerm, Paise>();
  let paidP = 0;
  for (const r of byDate(rows)) {
    const pay = Math.min(writtenPaid(r), roomP);
    if (pay <= 0) continue;
    pays.set(r, pay);
    paidP += pay;
    roomP -= pay;
  }
  return { pays, paidP, dueP };
}

/** Every payment row of the list is a payment, and the one balance beside them is the balance now. */
function balanceNow(rows: readonly ImportTerm[], dueP: Paise): Pick<PlanRead, 'pays' | 'paidP' | 'dueP'> {
  const pays = new Map(rows.filter((r) => writtenPaid(r) > 0).map((r) => [r, writtenPaid(r)] as const));
  return { pays, paidP: [...pays.values()].reduce((t, p) => t + p, 0), dueP };
}

/**
 * R-1065: what one plan's rows in a file say together, in file order. Null when no row gives a balance.
 *
 * Lists are written in different ways, so every way is tried (`readingsOf`) and one whose numbers all
 * add up is used: paid + still due must be the same at every balance.
 *  1. Without look-alike rows, a reading that gives the plan's own price.
 *  2. The same with the look-alikes kept, then with only exact copies left out. When a payment has no
 *     balance beside it this is a guess, so it never makes the due bigger than 3 or 4 would.
 *  3. Without look-alikes, a reading that gives another price (a discount, a joining fee).
 *  4. The smallest balance is the newest and is what is left.
 * PURE.
 */
export function readPlanRows(all: readonly ImportTerm[]): PlanRead | null {
  const given = all.filter((r) => r.dueP != null);
  if (given.length === 0) return null;
  const totals = all.flatMap((r) => (r.totalP != null ? [r.totalP] : []));
  const totalP = totals.length > 0 ? Math.max(...totals) : null;

  // A look-alike is the same amount on the same date, or with the same balance after it. Two
  // different balances are two payments.
  const sameDay = (a: ImportTerm, b: ImportTerm) => !!a.paidOnGiven && !!b.paidOnGiven && a.paidOn === b.paidOn;
  const rows = withoutCopies(all, (a, b) => (a.dueP == null || b.dueP == null ? sameDay(a, b) : a.dueP === b.dueP));
  const fits = readingsOf(rows);
  const say = (f: { pays: Map<ImportTerm, Paise>; paidP: Paise; priceP: Paise }): PlanRead => ({ pays: f.pays, paidP: f.paidP, dueP: f.priceP - f.paidP, totalP });
  const exact = fits.find((f) => f.priceP === totalP);
  if (exact) return say(exact);

  const capP = totalP === null ? Infinity : Math.max(totalP, ...given.map((r) => writtenPaid(r) + r.dueP!));
  // Payments above the price (a joining fee?) are doubted, but never when that makes the due bigger.
  const small: PlanRead = { ...smallestBalance(rows, given, capP), totalP };
  const likeliest = fits.length > 0 ? say(fits[0]!) : null;
  const reads = fits.map(say).filter((f) => f.dueP <= likeliest!.dueP);
  const known = reads.find((f) => totalP === null || f.paidP <= totalP) ?? (likeliest && small.dueP > likeliest.dueP ? likeliest : small);
  if (totalP === null) return known;

  const everyRow = all.every((r) => r.dueP != null || writtenPaid(r) <= 0);
  const oneBalance = given.every((r) => r.dueP === given[0]!.dueP);
  for (const list of [all, withoutCopies(all, (a, b) => a.paidOn === b.paidOn && a.dueP === b.dueP)]) {
    const found = readingsOf(list).find((f) => f.priceP === totalP);
    const tries = [...(found ? [say(found)] : []), ...(oneBalance ? [{ ...balanceNow(list, given[0]!.dueP!), totalP }] : [])];
    const right = tries.find((f) => f.paidP + f.dueP === totalP && (everyRow || f.dueP <= known.dueP));
    if (right) return right;
  }
  return known;
}
