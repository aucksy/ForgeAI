/**
 * Data migration (15 Oct 2026, owner: "they will be concerned about their data") — a sheet row's
 * plan becomes a REAL membership (and its money a real receipt), not a line in the notes. PURE.
 *
 * Every rival's export says it differently: a plan name, maybe a start and an end, maybe a price,
 * what was paid, what is due. This reads whatever the row has and never invents money:
 *  - the end date is the sheet's own; without one, the start + the plan's length (from its name,
 *    "3 Months" / "Quarterly" / "Annual" / "45 days"); without either, no membership (the plan
 *    stays in the notes, as before);
 *  - the start is the sheet's own; else the end minus the plan's length; else the joining date
 *    (when it is not after the end);
 *  - the price is the plan's price column; else paid + due; else what was paid (never a made-up
 *    due); what was paid is the paid column, else price − due;
 *  - the plan's length (for a new plan of that name) is whole months when the start and end are
 *    whole months apart (as the panel itself makes them), else days.
 */
import type { DurationUnit, Paise } from '../types';
import { addDays, addMonths, diffDays, type DateISO } from './dates';
import { computeEndDate } from './membership';

/** The plan name an import writes when the file names none; no member message says it (F455). */
export const IMPORTED_PLAN_NAME = 'Imported plan';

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
  /** The plan's length, for a NEW plan of this name. */
  length: { unit: DurationUnit; count: number };
}

/** The word rules: what a plan name says in words, with no number in front ("Quarterly", "Annual"). PURE. */
function lengthFromWords(n: string): { unit: DurationUnit; count: number } | null {
  // Half a year before a year ("Half Yearly" contains "yearly").
  if (/\b(half[\s-]?year(ly)?|semi[\s-]?annual|6\s*monthly)\b/.test(n)) return { unit: 'month', count: 6 };
  if (/\b(annual|annually|yearly|year|saal|saalana)\b/.test(n)) return { unit: 'month', count: 12 };
  if (/\b(quarter(ly)?|teen mahine)\b/.test(n)) return { unit: 'month', count: 3 };
  if (/\b(monthly|month|mahina|mahine|maheena)\b/.test(n)) return { unit: 'month', count: 1 };
  if (/\b(weekly|week)\b/.test(n)) return { unit: 'day', count: 7 };
  return null;
}

/**
 * A plan name's own length: "3 Months", "Quarterly", "1 yr", "45 days", "Monthly". PURE.
 *
 * desk-day-fixes (R-842, 24 Dec 2026): "Gold 1500 Monthly" made a plan of 500 months, and "3 days a week monthly" a
 * plan of 3 days. A price, a time of day, "24x7", a plan's own number and a habit ("3 days a week") are taken out
 * first; a number counts only when it stands on its own in front of a length word. No lookbehind (old iPhones).
 */
export function lengthFromPlanName(name: string): { unit: DurationUnit; count: number } | null {
  const low = name.toLowerCase();
  // "Morning 6-7", "6pm-7pm" is a time of day. "Gym 3-6 Monthly" has no time word: the last number is the length, as before.
  const timed = /\b(morning|afternoon|noon|evening|night|batch|slot|shift|timings?|subah|shaam)\b|\d\s*(?:am|pm)\b/.test(low);
  const n = low
    // "1500Monthly" is two words, and "1/2 year" is half a year.
    .replace(/(\d)(?=(?:monthly|quarterly|half|yearly|annual|weekly))/g, '$1 ')
    .replace(/\b1\s*\/\s*2\s*-?\s*year/g, 'half year')
    // "Gold,3 Months" and "Gold 1500,3 Months" are words; "1,500", "1,00,000" and "1.5" stay one number.
    .replace(/(^|\D)[.,]|,(?!\d{3}(?!\d)|\d{2},)/g, '$1 ')
    // Opening hours: 24x7, 24/7.
    .replace(/\b24\s*[x×/*]\s*7\b/g, ' ')
    // A plan's own number: "Plan 2 - 6 Monthly" is 6 months. "Package 12-Month" stays 12.
    .replace(/\b(plan|pack|package|offer|scheme|option)\s*\d{1,2}(?:\s*:\s*|\s+-\s+)(?=\d)/g, '$1 ')
    // "12+3 Months" is 15 months. "1+1 Monthly" is two people who pay each month.
    .replace(
      /(^|[^\d.,])(\d{1,2})\s*\+\s*(\d{1,2})(?=\s*-?\s*(?:months?|mnths?|mths?|m\b|mahina|mahine|maheena|saal|years?|yrs?|days?|weeks?|wks?)(?!ly))/g,
      (_all: string, before: string, a: string, b: string) => `${before}${Number(a) + Number(b)}`,
    )
    // A time of day: "6-7", "6pm-7pm". "3 - 6 Monthly" (plan 3, 6 months) is left alone.
    .replace(
      /\b(?!\d{1,2}(?:\s+[-–]\s*|\s*[-–]\s+)\d{1,2}\s*(?:monthly|yearly)\b)\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*(?:-|–|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?!\d)(?!\s*(?:months?|mnths?|mths?|m|mahina|mahine|maheena|saal|years?|yrs?|days?|weeks?|wks?)\b)/g,
      (all: string) => (timed ? ' ' : all),
    )
    // A habit: "3 days a week", "5 days/week", "3x week", "5 days weekly". "2 weeks" stays a length.
    .replace(/(^|[^\d.,])[1-7]\s*-?\s*(?:(?:days?|din|d|times?|x)\s*(?:a|per|in a|every|each|\/)?|(?:a|per|\/|x))\s*(?:weekly|week|wk|hafta|hafte)\b/g, '$1 ')
    // "15 Days/Month": the word "month" stays.
    .replace(/(^|[^\d.,])\d{1,2}\s*-?\s*(?:days?|din|d|times?|x)\s*(?:a|per|in a|every|each|\/)\s*(?:month|mahina|mahine|maheena)\b/g, '$1 month ');
  // "1.5 Months": no length that the panel can keep. The dates of the sheet decide.
  if (/(^|[^\d.,])\d{1,2}\.\d\s*-?\s*(?:months?|mahina|mahine|maheena|saal|years?|yrs?)\b/.test(n)) return null;
  const word = lengthFromWords(n);

  const found: { unit: DurationUnit; count: number; days: boolean; typed: number }[] = [];
  const re =
    /(^|[^\d.,₹])(\d{1,3})\s*-?\s*(months?|mnths?|mths?|mahina\b|mahine\b|maheena\b|mon|m\b|years?|yrs?|y\b|saal\b|days?|d\b|weeks?|wks?)(ly\b)?/g;
  for (const m of n.matchAll(re)) {
    const c = Number(m[2]);
    const u = m[3]!;
    // Nobody sells 0 or 500 months: a number like that is a price.
    if (c === 0 || (c > 12 && m[4])) continue;
    if (/^(y|saal)/.test(u)) {
      if (c <= 10) found.push({ unit: 'month', count: c * 12, days: false, typed: c });
    } else if (u.startsWith('d')) {
      if (c <= 1100) found.push({ unit: 'day', count: c, days: true, typed: c });
    } else if (u.startsWith('w')) {
      if (c <= 160) found.push({ unit: 'day', count: c * 7, days: false, typed: c });
    } else if (c <= 60) found.push({ unit: 'month', count: c, days: false, typed: c });
  }
  // "Monthly 3 Days", "5 Days 3 Months": 1 to 7 days beside a length in months is how often they come. A trial is not.
  const inMonths = word?.unit === 'month' || found.some((f) => f.unit === 'month');
  const trial = /\b(trial|pass|demo)\b/.test(n);
  const first = found.find((f) => trial || !(f.days && f.typed <= 7 && inMonths));
  return first ? { unit: first.unit, count: first.count } : word;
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
    length,
  };
}
