/**
 * The printable receipt, as data — PURE.
 *
 * A receipt is the one thing this product produces that leaves the building. It
 * gets handed over, photographed, filed and occasionally shown to an accountant,
 * so what it says has to be exactly right and has to be reproducible: printing the
 * same receipt twice must give the same document.
 *
 * Everything on it is assembled here rather than in JSX, for the reason P1 already
 * paid for once — logic that lives in a component cannot be tested, and two real
 * money bugs shipped inside a form. The component below this does nothing but lay
 * these fields out.
 *
 * ONE THING IS DELIBERATELY DATED: the outstanding balance. A receipt reprinted
 * after the member has settled up would otherwise contradict the copy handed over
 * last month. It is therefore labelled with the day it was true (`balanceAsOn`)
 * rather than presented as a fact about the receipt.
 */

import type { Member, Membership, Payment, PaymentMethod } from '../types';
import type { GymRecord } from '../data/adapter';
import { addDays, formatDay, isValidDateISO, type DateISO } from './dates';
import { gstAppliesTo, gstRateForDate, placeOfSupply, splitInclusiveGst, GYM_SAC_CODE, type GstSplit } from './gst';
import { IMPORTED_PLAN_NAME } from './importTerms';
import { extensionLine, rewardTakenBackLine, unpaidForMembership, type ExtensionLine } from './membership';
import { formatINR, sumPaise, type Paise } from './money';
import { methodLabel } from './payments';
import { isPtMembership, ptTotal } from './pt';
import { financialYear } from './receipts';
import { formatPhone } from './members';
import { rupeesInWords } from './words';
import { dueOnOf, weekdayDay } from './feeDue';

export interface ReceiptDocInput {
  gym: GymRecord;
  payment: Payment;
  /** Null only when the member row has gone missing — the receipt still prints. */
  member: Member | null;
  /** The term this receipt is against, if any. */
  membership: Membership | null;
  /** Every payment belonging to this member, for the term balance. */
  memberPayments: readonly Payment[];
  /** The day the document is being produced. */
  today: DateISO;
}

/** F470: what the paper says about the plan this money is for, as sold, one fact at a time. */
export interface ReceiptPlan {
  kind: 'plan' | 'pt';
  /** Null when the plan has no name of its own (an import): the card's title says what it is. */
  name: string | null;
  /** The first and last day as sold, in words; free days are in `extensions`. */
  from: string;
  to: string;
  extensions: string[];
  /** The end with the free days in it; null when there are none. */
  endsNow: string | null;
  /** A PT pack's sessions and trainer; null on a gym plan. */
  sessions: number | null;
  trainer: string | null;
  cancelled: boolean;
  /** The price before any discount. */
  priceP: Paise;
  discountP: Paise;
  joiningFeeP: Paise;
  totalP: Paise;
  /** Money that counts on this plan from its other receipts, as of `balanceAsOn`. */
  otherPaidP: Paise;
  /** Two desks that sold offline can take too much (0041): how much was paid above the total. */
  overpaidP: Paise;
}

/** One small fact on the paper: a label and what it says. `wide`: it takes the whole line. */
export interface ReceiptFact {
  label: string;
  value: string;
  wide?: boolean;
}

export interface ReceiptDoc {
  heading: string;
  gymName: string;
  gymAddress: string | null;
  gymPhone: string | null;
  gstin: string | null;

  receiptNo: string;
  financialYear: string;
  paidOn: DateISO;
  paidOnLabel: string;

  memberName: string;
  memberPhone: string | null;

  /** What the money was for; null when it is not against a plan. */
  plan: ReceiptPlan | null;
  /** The payment's own note. */
  note: string | null;

  amountP: Paise;
  amountWords: string;
  method: string;
  /** The method inside "17 Oct 2026, by …"; null when it is only "other" (every imported payment): then the date stands alone. */
  methodWords: string | null;
  /** What the desk or the payment company wrote, named for the reader; null when it says nothing to them. */
  reference: ReceiptFact | null;
  /**
   * UAT U-A1 (17 Oct 2026): who took the money, as signed in (the server stamps it, 0019). The
   * staff-rights text promises the receipt says it. Null on an old receipt with no name: then the
   * receipt says nothing, never a made-up name.
   */
  collectedByName: string | null;

  /** Null when the gym is not GST-registered — no tax lines are invented. */
  gst: GstSplit | null;
  /**
   * R-55 (owner backlog "Full GST tax invoices"): a registered gym's receipt is a TAX INVOICE
   * (CGST Rules, rule 46): it also names the place of supply ("Rajasthan (08)", the gym's own state)
   * and says reverse charge does not apply, and the gym signs it. Null for an unregistered gym.
   */
  taxInvoice: { placeOfSupply: string | null; reverseCharge: 'No' } | null;
  sacCode: string | null;
  taxNote: string | null;

  voided: boolean;
  voidReason: string | null;

  /** Still owed on this term as of `balanceAsOn`; null when not against a term. */
  balanceP: Paise | null;
  balanceAsOn: DateISO;
  /**
   * R-893 G5 (approved board): "Pay the rest by Fri, 11 Dec 2026" when something is still due on the term and the
   * sale has a pay-by day; null otherwise. Dated like the balance: true as on `balanceAsOn`.
   */
  payByLine: string | null;
}

/** R-893 G5: "Pay the rest by Fri, 11 Dec 2026", only with money still due and a pay-by day on the sale. PURE. */
export function payByLineOf(membership: Membership | null, balanceP: Paise | null): string | null {
  if (!membership || balanceP === null || balanceP <= 0) return null;
  const day = dueOnOf(membership);
  return day ? `Pay the rest by ${weekdayDay(day)} ${day.slice(0, 4)}` : null;
}

export function buildReceiptDoc(input: ReceiptDocInput): ReceiptDoc {
  const { gym, payment, member, membership, memberPayments, today } = input;

  // The GSTIN the gym held WHEN THE MONEY WAS TAKEN, not the one it holds now.
  // `undefined` means the row predates the snapshot field, in which case the gym's
  // current GSTIN is the only thing there is to go on.
  const gstinAtSale = payment.gstinAtSale === undefined ? gym.gstin : payment.gstinAtSale;
  const registered = gstAppliesTo(gstinAtSale);
  // The rate that applied when the money was TAKEN, not today — a reprint of an
  // old receipt must not restate history at the current rate.
  const ratePct = gstRateForDate(payment.paidOn);
  const gst: GstSplit | null = registered ? splitInclusiveGst(payment.amountP, ratePct) : null;

  const balanceP = membership ? unpaidForMembership(membership, memberPayments) : null;

  return {
    heading: registered ? 'Tax invoice' : 'Payment receipt',
    gymName: gym.name,
    gymAddress: gym.address,
    // Formatted the same way as a member's, so the two numbers on one receipt do
    // not read as two different kinds of thing. A landline is passed through.
    gymPhone: gym.phone ? formatPhone(gym.phone) : null,
    gstin: registered ? (gstinAtSale ?? '').trim().toUpperCase() : null,

    receiptNo: payment.receiptNo,
    financialYear: financialYear(payment.paidOn),
    paidOn: payment.paidOn,
    paidOnLabel: formatDay(payment.paidOn),

    memberName: member?.fullName ?? 'Unknown member',
    memberPhone: member ? formatPhone(member.phone) : null,

    plan: membership ? receiptPlanOf(membership, payment, memberPayments) : null,
    note: payment.note?.trim() || null,

    amountP: payment.amountP,
    amountWords: rupeesInWords(payment.amountP),
    method: methodLabel(payment.method),
    methodWords: methodInSentence(payment.method),
    reference: referenceOnReceipt(payment.method, payment.reference),
    collectedByName: payment.collectedByName?.trim() || null,

    gst,
    taxInvoice: registered ? { placeOfSupply: placeOfSupply(gstinAtSale), reverseCharge: 'No' } : null,
    sacCode: registered ? GYM_SAC_CODE : null,
    // Says plainly that the tax is INSIDE the amount, so nobody reads the taxable
    // value as the price and the tax as something extra they still owe.
    taxNote: gst ? `Amount received includes GST at ${gst.ratePct}%.` : null,

    voided: payment.voided,
    voidReason: payment.voidReason,

    balanceP,
    balanceAsOn: today,
    payByLine: payByLineOf(membership, balanceP),
  };
}

/**
 * The discount the gym gave. None on an imported term: its list price is only the first price the sheet had for that plan
 * name, so a cheaper row looked like a discount nobody gave. PURE.
 */
export function discountOf(m: Pick<Membership, 'listPriceP' | 'priceP' | 'importId'>): Paise {
  return m.importId ? 0 : Math.max(0, m.listPriceP - m.priceP);
}

function receiptPlanOf(m: Membership, payment: Payment, memberPayments: readonly Payment[]): ReceiptPlan {
  const pt = isPtMembership(m);
  // The dates AS SOLD, then each free extension on a line of its own. Printing today's end date made an old receipt
  // claim days given free later (a gift, a reward) as paid for.
  const sold = termAsSold(m);
  const name = m.planName.trim();
  const discountP = discountOf(m);
  const totalP = m.priceP + m.joiningFeeP;
  const counted = memberPayments.filter((p) => !p.voided && p.membershipId === m.id);
  return {
    kind: pt ? 'pt' : 'plan',
    name: name && name !== IMPORTED_PLAN_NAME ? name : null,
    from: formatDay(sold.startsOn),
    to: formatDay(sold.endsOn),
    extensions: sold.extensions.map(extensionWords),
    endsNow: sold.extensions.length > 0 ? formatDay(m.endsOn) : null,
    sessions: pt ? ptTotal(m) : null,
    trainer: pt ? m.trainer?.trim() || null : null,
    cancelled: m.cancelled,
    priceP: m.priceP + discountP,
    discountP,
    joiningFeeP: m.joiningFeeP,
    totalP,
    otherPaidP: sumPaise(counted.filter((p) => p.id !== payment.id).map((p) => p.amountP)),
    overpaidP: Math.max(0, sumPaise(counted.map((p) => p.amountP)) - totalP),
  };
}

/** "by cash", "by UPI": the label as it reads inside a sentence. "Other" says nothing: null. An unknown method stays as it is. PURE. */
export function methodInSentence(method: PaymentMethod): string | null {
  if (method === 'other') return null;
  const words: Partial<Record<string, string>> = { cash: 'cash', upi: 'UPI', card: 'card', bank: 'bank transfer' };
  return words[method] ?? methodLabel(method);
}

/**
 * F470 (22 Dec 2026): the payment reference as the member reads it. A renewal paid in the app is saved with only the word
 * "UPI" (renewPay.ts), which the paper already says: nothing. The desk is asked for a card's last 4 digits, so 4 digits on a
 * card payment are "Card ending". Everything else is the "Payment reference". PURE.
 */
export function referenceOnReceipt(method: PaymentMethod, reference: string | null | undefined): ReceiptFact | null {
  const value = (reference ?? '').trim();
  if (!value || value.toUpperCase() === 'UPI') return null;
  return { label: method === 'card' && /^\d{4}$/.test(value) ? 'Card ending' : 'Payment reference', value };
}

/** The same words on the paper and in the WhatsApp receipt. member-words */
export const ASK_THE_DESK = 'Please ask the front desk about it.';
export function overpaidWords(overpaidP: Paise, pt: boolean): string {
  return `${formatINR(overpaidP)} was paid above the ${pt ? 'PT pack' : 'plan'} total`;
}

/** The gym's name and address on one line: an address typed on several lines keeps its breaks as commas. PURE. */
export function gymLine(doc: Pick<ReceiptDoc, 'gymName' | 'gymAddress'>): string {
  return [doc.gymName, ...(doc.gymAddress ?? '').split('\n')]
    .map((part) => part.trim().replace(/,+$/, ''))
    .filter(Boolean)
    .join(', ');
}

export interface ReceiptMoney {
  kind: 'due' | 'paid' | 'over';
  /** Paid on this plan so far, on every receipt, and what the plan costs. */
  paidP: Paise;
  totalP: Paise;
  dueP: Paise;
  title: string;
  lines: string[];
}

/**
 * F470: the payment card's lower half. How much of the plan is paid and what is still due and by when, or that it is paid
 * in full. A later copy says its day. Null on a cancelled receipt or plan, and with no plan: nothing is asked for. PURE.
 */
export function planMoney(doc: Pick<ReceiptDoc, 'plan' | 'voided' | 'balanceP' | 'balanceAsOn' | 'paidOn' | 'payByLine'>): ReceiptMoney | null {
  const p = doc.plan;
  if (!p || p.cancelled || doc.voided || doc.balanceP === null) return null;
  const laterDay = doc.balanceAsOn !== doc.paidOn ? formatDay(doc.balanceAsOn) : null;
  const money = { totalP: p.totalP, dueP: doc.balanceP, paidP: p.totalP - doc.balanceP + p.overpaidP };
  if (p.overpaidP > 0) {
    return { ...money, kind: 'over', title: `${overpaidWords(p.overpaidP, p.kind === 'pt')}${laterDay ? ` as on ${laterDay}` : ''}`, lines: [ASK_THE_DESK] };
  }
  if (doc.balanceP <= 0) return { ...money, kind: 'paid', title: `Paid in full${laterDay ? ` as on ${laterDay}` : ''}`, lines: [] };
  return {
    ...money,
    kind: 'due',
    title: `${formatINR(doc.balanceP)} due`,
    lines: [doc.payByLine ? doc.payByLine.replace('Pay the rest by', 'by') : 'at the front desk', ...(laterDay ? [`This is the amount still due on ${laterDay}.`] : [])],
  };
}

const totalWords = (p: ReceiptPlan) => (p.kind === 'pt' ? 'PT pack total' : 'Plan total');

/**
 * F470: the small facts under the two cards. The plan's total is one sum in one line, and only when it says something new:
 * with a discount or a joining fee, or when this receipt is not the whole total and the payment card does not name it. PURE.
 */
export function receiptFacts(doc: ReceiptDoc): ReceiptFact[] {
  const p = doc.plan;
  const facts: ReceiptFact[] = [];
  if (p) {
    const parts = [formatINR(p.priceP), p.discountP > 0 && `− ${formatINR(p.discountP)} discount`, p.joiningFeeP > 0 && `+ ${formatINR(p.joiningFeeP)} joining fee`].filter(Boolean);
    if (parts.length > 1) facts.push({ label: totalWords(p), value: `${parts.join(' ')} = ${formatINR(p.totalP)}`, wide: true });
    else if (p.totalP !== doc.amountP && planMoney(doc)?.kind !== 'due') facts.push({ label: totalWords(p), value: formatINR(p.totalP) });
    // The other receipts on this plan, so the amounts on the paper add up: ₹2,000 received, but "₹3,000 paid".
    if (!doc.voided && p.otherPaidP > 0) facts.push({ label: 'Paid on other receipts', value: formatINR(p.otherPaidP) });
    if (p.cancelled && !doc.voided && (doc.balanceP ?? 0) > 0) facts.push({ label: 'Not paid (plan cancelled)', value: formatINR(doc.balanceP ?? 0), wide: true });
  }
  if (doc.collectedByName) facts.push({ label: 'Received by', value: doc.collectedByName });
  // A long bank number does not break in the middle: it takes the whole line.
  if (doc.reference) facts.push({ ...doc.reference, ...(doc.reference.value.length > 18 ? { wide: true } : {}) });
  if (doc.memberPhone) facts.push({ label: 'Member’s mobile', value: doc.memberPhone });
  if (doc.note) facts.push({ label: 'Note', value: doc.note, wide: true });
  facts.push({ label: 'Amount in words', value: doc.amountWords, wide: true });
  return facts;
}

/** "Plan price ₹1,500, discount ₹300", or null with no discount: the WhatsApp receipt's words (F455). PURE. */
export function discountWords(m: Pick<Membership, 'listPriceP' | 'priceP' | 'ownPrice' | 'importId'>): string | null {
  const discountP = discountOf(m);
  if (discountP <= 0) return null;
  const label = m.ownPrice ? 'Price before discount' : 'Plan price';
  return `${label} ${formatINR(m.listPriceP)}, discount ${formatINR(discountP)}`;
}

export interface TermAsSold {
  startsOn: DateISO;
  /** The last day as sold, before any free days. */
  endsOn: DateISO;
  /** Free days added since, oldest first (Freeze / extra days, a gift, a reward). */
  extensions: ExtensionLine[];
}

/**
 * A term's dates as they were sold (Messages & offers step 1, 22 Oct 2026; R-offers-notices §1).
 * "Freeze / extra days" moves `endsOn` and writes "+3 days (Gift - extra days): 2026-11-30 ->
 * 2026-12-03" into the notes (data/local.ts `extendMembership`); the first such line's "from" is the
 * end as sold. Only a chain that adds up — each line starting where the one before ended, and the
 * last ending on today's `endsOn` — is believed; anything else (a hand-typed note, a change made
 * some other way) prints today's dates with no extension lines, exactly as before. PURE.
 */
export function termAsSold(m: Pick<Membership, 'startsOn' | 'endsOn' | 'notes'>): TermAsSold {
  const asIs: TermAsSold = { startsOn: m.startsOn, endsOn: m.endsOn, extensions: [] };
  // #49 step 2: "Reward taken back: X -> Y" (0025's owner_undo_reward) cancels the reward line just
  // before it (to X, from Y): both drop out, and the chain still adds up. Any other order is not
  // believed (today's dates, as before).
  const exts: ExtensionLine[] = [];
  for (const line of (m.notes ?? '').split('\n')) {
    const e = extensionLine(line);
    if (e) {
      exts.push(e);
      continue;
    }
    const back = rewardTakenBackLine(line);
    if (!back) continue;
    const last = exts[exts.length - 1];
    if (!last || last.to !== back.from || last.from !== back.to) return asIs;
    exts.pop();
  }
  if (exts.length === 0) return asIs;
  for (let i = 0; i < exts.length; i += 1) {
    const e = exts[i]!;
    if (!isValidDateISO(e.from) || !isValidDateISO(e.to) || e.days < 1 || addDays(e.from, e.days) !== e.to) return asIs;
    if (i > 0 && e.from !== exts[i - 1]!.to) return asIs;
  }
  if (exts[exts.length - 1]!.to !== m.endsOn || exts[0]!.from < m.startsOn) return asIs;
  return { startsOn: m.startsOn, endsOn: exts[0]!.from, extensions: exts };
}

/**
 * "Extended free by 3 days (gift) to 3 Dec 2026". Only the panel's own first words: gift, freeze, reward. Any other text
 * was typed at the desk ("dengue fever", which the AI Assistant saves as it is) and never stands on a receipt.
 */
export function extensionWords(e: ExtensionLine): string {
  const head = e.reason.split(' - ')[0]!.trim().toLowerCase();
  const why = head === 'gift' || head === 'freeze' || head === 'reward' ? ` (${head})` : '';
  return `Extended free by ${e.days === 1 ? '1 day' : `${e.days} days`}${why} to ${formatDay(e.to)}`;
}

/**
 * Where the receipt page's "Back" goes (admin audit C7-43, 16 Oct 2026). A receipt opened fresh (a
 * shared link, a new tab) has no page behind it in the panel: going back left the panel. PURE.
 */
export function receiptBackTo(historyLength: number): 'back' | '/money' {
  return historyLength > 1 ? 'back' : '/money';
}
