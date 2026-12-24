/**
 * R-950 (owner approved the design on 9 Dec 2026): a member asked to renew in the app and paid online, through the gym's
 * own payment company or its UPI ID (deploy/panel/pay.js /api/pay/renew; the server lists them by the plan request's
 * id: /api/pay/renews). "Requests from the app" shows, under each renewal, where its money stands, the same way Today's
 * "Joined online" shows join payments (joinPay.ts):
 *   paid     the payment company confirmed it              -> "Paid ₹4,500 online"; Approve sets up the plan, and the
 *                                                              receipts sweep (PaidOnline.tsx) makes this payment its receipt
 *   said     a plain UPI payment the member says they made -> "Said paid by UPI ₹4,500, check it"
 *   failed   they tried and it did not go through          -> "Not paid", they pay at the desk
 *   started  they opened the payment and did not finish    -> "Not paid", the same
 *   none     they chose to pay at the desk (or no online pay)-> as before
 * A member may take a request back after paying: the money stays on the server and shows here as "taken back"
 * (takenBackPays), so the gym never holds money nobody sees.
 *
 * PURE (no screen code, no storage).
 */

import type { RecordPaymentInput } from '../data/adapter';
import type { RenewPay } from '../pay/payApi';
import type { DateISO, Membership, Payment } from '../types';
import { isRealMoney } from './joinPay';
import { oldDuesOf, unpaidForMembership, type OldDue } from './membership';
import { upiToFor } from './oneForm';
import { formatINR } from './money';
import { planClosing, type PlanRequestRow } from './planRequests';

export type RenewPayState =
  | { kind: 'paid'; pay: RenewPay }
  | { kind: 'said'; pay: RenewPay }
  | { kind: 'failed'; pay: RenewPay }
  | { kind: 'started'; pay: RenewPay }
  | { kind: 'none' };

/** Where this renewal request's payment stands ("any paid attempt wins"). PURE. */
export function renewPayFor(requestId: string, pays: readonly RenewPay[] | null | undefined): RenewPayState {
  const mine = (pays ?? []).filter((p) => p.kind === 'renew' && p.ref === requestId);
  const paid = mine.find((p) => p.status === 'paid');
  if (paid) return { kind: 'paid', pay: paid };
  const said = mine.find((p) => p.status === 'open' && p.said && !p.provider);
  if (said) return { kind: 'said', pay: said };
  const open = mine.find((p) => p.status === 'open');
  if (open) return open.failed ? { kind: 'failed', pay: open } : { kind: 'started', pay: open };
  const ranOut = mine.find((p) => p.status === 'expired');
  if (ranOut) return { kind: 'started', pay: ranOut };
  return { kind: 'none' };
}

/** The money line under a renewal request, or null (nothing online). PURE. */
export function renewPayLine(s: RenewPayState): { text: string; tone: 'good' | 'warn' } | null {
  if (s.kind === 'none') return null;
  if (s.kind === 'paid') {
    const paid = formatINR(s.pay.paidP || s.pay.amountP);
    if (!isRealMoney(s.pay)) return { text: `${paid} paid in test mode · No real money came in · Collect it at the desk`, tone: 'warn' }; // member-words
    return { text: `Paid ${paid} online`, tone: 'good' }; // member-words (approved prototype)
  }
  if (s.kind === 'said') return { text: `Said paid by UPI ${formatINR(s.pay.amountP)}, check it`, tone: 'warn' }; // member-words (approved prototype)
  if (s.kind === 'failed') return { text: `${formatINR(s.pay.amountP)} · The online payment did not go through · Not paid`, tone: 'warn' }; // member-words
  return { text: `${formatINR(s.pay.amountP)} · Started paying online, did not finish · Not paid`, tone: 'warn' }; // member-words
}

/** The money this renewal's payment brought (or, said paid by UPI, says it brought), in paise. PURE. */
function payAmountP(s: { kind: 'paid' | 'said'; pay: RenewPay }): number {
  return s.kind === 'paid' ? s.pay.paidP || s.pay.amountP : s.pay.amountP;
}

/** Where the "Paid online, receipt not made" card on Today sorts a payment that is more than the plan costs now. */
const SORT_IT = 'Sort it under "Paid online, receipt not made".'; // member-words

/**
 * What Approve means for this renewal, under the request (replaces "The member pays at the desk..."). R-950 B4 (code
 * review, 10 Dec 2026): `dueP` = what the plan Approve would sell costs now (price + joining fee; null = not known).
 * The member paid the price of the moment they paid; if it changed since, or Approve adds a joining fee, say so. PURE.
 */
export function renewApproveNote(s: RenewPayState, dueP: number | null = null): string | null {
  if (s.kind === 'paid' && isRealMoney(s.pay)) {
    const paid = payAmountP(s);
    if (dueP != null && dueP < paid) return `They paid ${formatINR(paid)}, but the plan now costs ${formatINR(dueP)}. After Approve, ${SORT_IT.charAt(0).toLowerCase()}${SORT_IT.slice(1)}`; // member-words
    const base = 'Approve sets up the plan. This payment then becomes its receipt by itself.'; // member-words
    if (dueP != null && dueP > paid) return `${base} The plan now costs ${formatINR(dueP)}, so ${formatINR(dueP - paid)} is still due after it.`; // member-words
    return base;
  }
  if (s.kind === 'said') return 'Check your bank or UPI app first. After Approve, tap Save payment here.'; // member-words
  return null;
}

/**
 * R-950 B1 + B4 (code review, 10 Dec 2026): the plan Approve sold for a renewal, as this device knows it: what is still
 * unpaid on it now, and whether this payment is already saved (the server says so, or a receipt with the payment's
 * own once-only id is there). null = the plan is not on this device yet. PURE.
 */
export interface SoldPlan {
  unpaidP: number;
  /** R-1182: the whole price of the plan (price + joining fee). */
  totalP: number;
  receiptSaved: boolean;
}
export function soldPlanOf(
  pay: RenewPay | null,
  membershipId: string | null,
  memberships: readonly Pick<Membership, 'id' | 'priceP' | 'joiningFeeP'>[],
  payments: readonly Pick<Payment, 'membershipId' | 'amountP' | 'voided' | 'requestId'>[],
): SoldPlan | null {
  const m = membershipId ? memberships.find((x) => x.id === membershipId) : undefined;
  if (!m) return null;
  const unpaidP = unpaidForMembership(m as Membership, payments as readonly Payment[]);
  const receiptSaved = pay != null && (pay.recorded || payments.some((p) => !p.voided && p.requestId === `pay-${pay.id}`));
  return { unpaidP, totalP: m.priceP + m.joiningFeeP, receiptSaved };
}

/**
 * R-1203 (F384): what the member of this renewal request owes now on other plans; none for a pause or a declined request.
 * The new plan is left out by the request's own answer, or, before the server has answered, by the request id on it, or as
 * the plan that the desk sold by hand for this request (planClosing). PURE.
 */
export function renewOldDues(
  r: Pick<PlanRequestRow, 'id' | 'kind' | 'status' | 'rosterId' | 'membershipId' | 'planId' | 'createdAt'>,
  memberships: readonly Membership[],
  payments: readonly Payment[],
  today: DateISO,
): OldDue[] {
  if (r.kind !== 'renew' || r.status === 'declined') return [];
  const mine = memberships.filter((m) => m.memberId === r.rosterId);
  const answer = r.membershipId ?? mine.find((m) => m.requestId === r.id)?.id ?? planClosing(r, mine, today)?.id ?? null;
  return oldDuesOf(mine, payments, today, answer);
}

/** What is left to collect on the sold plan once this payment is its receipt (negative = they paid more). PURE. */
function leftAfterP(s: { kind: 'paid' | 'said'; pay: RenewPay }, sold: SoldPlan): number {
  return sold.unpaidP - (sold.receiptSaved ? 0 : payAmountP(s));
}

/**
 * R-950 (G6 UAT, 10 Dec 2026): what the line under an APPROVED renewal says in place of "Collect the fee at the desk",
 * or null (keep it: nothing paid, or test-mode money).
 *   paid online   the receipts sweep saves it. B4: "nothing to collect" only when it covers what the plan costs now;
 *                 else what is still due, or that they paid more (the sweep lists that one on "Paid online, receipt
 *                 not made").
 *   said by UPI   nobody confirmed it: the desk checks the bank, then taps Save payment (renewDoneAction). B1: once it
 *                 is saved by hand (nothing unpaid), never asked again.
 * `sold` = soldPlanOf (null: the plan is not on this device yet; the plain lines).
 * R-1203 (F384): `oldDueP` = what they owe now on their OTHER plans (renewOldDues). While there is any, no line says
 * "nothing to collect": it speaks of this plan only, and the card's line below it names the old money. PURE.
 */
export function renewDoneNote(s: RenewPayState, sold: SoldPlan | null = null, oldDueP = 0): string | null {
  const owesMore = oldDueP > 0;
  if (s.kind === 'paid' && isRealMoney(s.pay)) {
    const left = sold ? leftAfterP(s, sold) : 0;
    const paid = formatINR(payAmountP(s));
    if (left > 0) return `Paid ${paid} online. ${formatINR(left)} is still due: collect it at the desk.`; // member-words
    if (left < 0) return `Paid ${paid} online, ${formatINR(-left)} more than this plan costs now. ${SORT_IT}`; // member-words
    if (owesMore) return sold ? 'Paid online. This plan is paid in full.' : 'Paid online.'; // member-words
    return 'Paid online, so there is nothing to collect.'; // member-words
  }
  if (s.kind === 'said') {
    // Saved with Save payment, but the server was not told yet (a lost answer): Done tells it.
    if (sold && sold.receiptSaved) {
      return sold.unpaidP > 0
        ? `This payment is saved. ${formatINR(sold.unpaidP)} is still due: collect it at the desk.` // member-words
        : owesMore
          ? 'This payment is saved. This plan is paid in full.' // member-words
          : 'This payment is saved, so there is nothing to collect.'; // member-words
    }
    // Nothing unpaid on the plan: saved by hand, or paid another way (then this UPI money is extra).
    if (sold && sold.unpaidP === 0) {
      return owesMore
        ? 'This plan is already paid in full. If this UPI payment is extra, do not give it back yet: look at what they still owe below.' // member-words
        : 'This plan is already paid in full, so there is nothing to collect. If this UPI payment is extra, give it back.'; // member-words
    }
    const left = sold ? leftAfterP(s, sold) : 0;
    if (left < 0 && sold) {
      return owesMore
        ? `Check your bank or UPI app. They paid ${formatINR(payAmountP(s))}, ${formatINR(-left)} more than this plan costs now: save ${formatINR(sold.unpaidP)} on their member page. Do not give the ${formatINR(-left)} back yet: look at what they still owe below.` // member-words
        : `Check your bank or UPI app. They paid ${formatINR(payAmountP(s))}, ${formatINR(-left)} more than this plan costs now: save ${formatINR(sold.unpaidP)} on their member page and give the extra back.`; // member-words
    }
    const base = 'Check your bank or UPI app. If the money is there, tap Save payment.'; // member-words
    return left > 0 ? `${base} ${formatINR(left)} more is still due after it.` : base; // member-words
  }
  // B1 family (10 Dec 2026): no money online for this request, but the plan is already paid (money taken back saved to
  // it, or paid at the desk): never "Collect the fee at the desk".
  if (sold && sold.unpaidP === 0) return owesMore ? 'This plan is fully paid.' : 'This plan is fully paid, so there is nothing to collect.'; // member-words
  // R-1182: a plan sold by hand is often paid in part at the desk. Nothing paid yet: "Collect the fee at the desk", as before.
  if (sold && sold.unpaidP < sold.totalP) return `${formatINR(sold.unpaidP)} is still due: collect it at the desk.`; // member-words
  return null;
}

/**
 * R-950 B1: the one button under an approved renewal said paid by UPI. 'save' = save it in one tap (saidReceipt: the
 * payment's own once-only id, so a retry or a second desk finds the same receipt); 'done' = it is already saved (by
 * Save payment whose answer was lost, or by hand), so only tell the server it is sorted; null = no button (paid online:
 * the sweep saves it; the plan is not on this device yet; or they paid more than the plan costs, sorted by hand). PURE.
 */
export function renewDoneAction(s: RenewPayState, sold: SoldPlan | null): 'save' | 'done' | null {
  if (s.kind !== 'said' || !sold) return null;
  if (sold.receiptSaved || sold.unpaidP === 0) return 'done';
  return payAmountP(s) <= sold.unpaidP ? 'save' : null;
}

/**
 * R-950 B1: the receipt Save payment makes. Its requestId is the payment's own id ("pay-<id>", as the receipts sweep and
 * the join page's Approve use), so the store's once-only rule (C7-1) hands back the first receipt to a retry or to a
 * second desk, instead of saving the money twice. PURE.
 */
export function saidReceipt(o: {
  pay: RenewPay;
  memberId: string;
  membershipId: string;
  today: DateISO;
  taker: { id: string | null; name: string | null };
}): RecordPaymentInput {
  return {
    memberId: o.memberId,
    membershipId: o.membershipId,
    amountP: o.pay.amountP,
    method: 'upi',
    paidOn: o.today,
    // R-978 (owner, 10 Dec 2026, decision 4): which UPI ID got the money is for the desk only. The reference is
    // printed on the member's receipt, so the ID goes in upiTo (never printed) instead.
    reference: 'UPI',
    upiTo: upiToFor({ method: 'upi', payUpiId: o.pay.upiId }),
    note: 'Renewed in the app, paid by UPI, checked at the desk',
    collectedBy: o.taker.id,
    collectedByName: o.taker.name,
    requestId: `pay-${o.pay.id}`,
  };
}

/**
 * Money that came in for a renewal request that is no longer waiting or set up: the member took it back, or the desk
 * declined it. `known` = the requests the card lists (pending or answered). A paid one or one said paid by UPI must be
 * seen: give it back, or sell the plan and save the payment. PURE.
 */
export function takenBackPays(pays: readonly RenewPay[] | null | undefined, known: readonly { id: string; status: string }[]): RenewPay[] {
  const live = new Set(known.filter((r) => r.status === 'pending' || r.status === 'approved').map((r) => r.id));
  const seen = new Set<string>();
  const out: RenewPay[] = [];
  for (const p of pays ?? []) {
    if (p.kind !== 'renew' || live.has(p.ref) || seen.has(p.ref)) continue;
    const s = renewPayFor(p.ref, pays);
    if (s.kind !== 'paid' && s.kind !== 'said') continue;
    if (s.kind === 'paid' && (!isRealMoney(s.pay) || s.pay.recorded)) continue;
    seen.add(p.ref);
    out.push(s.pay);
  }
  return out;
}

/** The line for one such payment. PURE. */
export function takenBackLine(p: RenewPay, name: string): string {
  const amount = formatINR(p.status === 'paid' ? p.paidP || p.amountP : p.amountP);
  return p.status === 'paid'
    ? `${name} paid ${amount} online to renew ${p.label || 'a plan'}, but the request was taken back or declined. Give the money back and tap Done, or sell the plan on their member page, then tap Save here.` // member-words
    : `${name} says they paid ${amount} by UPI to renew ${p.label || 'a plan'}, but the request was taken back or declined. Check your bank, then give it back and tap Done, or sell the plan on their member page, then tap Save here.`; // member-words
}
