/**
 * R-528 (14 Nov 2026): a person who joined online and paid on the join page. The money went straight to the gym's own
 * payment company (or its UPI ID) through F79 (deploy/panel/joinPay.js); the server lists those payments by the
 * request's enquiry id (/api/pay/joins). Today's "Joined online" then says, for each request:
 *   paid     the payment company confirmed it              -> "Approve": member + plan + receipt in one tap
 *   said     a plain UPI payment the person says they made -> "Check your bank before approving", then "Approve"
 *   failed   they tried and it did not go through          -> "Not paid", "Make member" as before (they pay at the desk)
 *   started  they opened the payment and did not finish    -> "Not paid", the same
 *   desk     they chose to pay at the desk (or no online pay) -> as before
 * No member is ever made without the desk's tap, so a payment that fails or is refunded never leaves a member behind.
 *
 * F210 hook (R-524, the trial is NOT built): a small trial fee paid online is a payment like this one; at Approve it
 * is taken off the plan by `collectNowP` being what was really paid (the rest stays due on the plan).
 *
 * PURE (no screen code, no storage).
 */

import type { SellMembershipInput } from '../data/adapter';
import type { JoinPay } from '../pay/payApi';
import type { DateISO, EnquirySelfJoin, Membership, PaymentMethod, Plan } from '../types';
import { dateISOFromEpoch } from './dates';
import { answersRequest } from './planRequests';
import { sellPlanFor, sellStartFor } from './selfJoin';
import { upiToFor } from './oneForm';

export type JoinPayState =
  | { kind: 'paid'; pay: JoinPay }
  | { kind: 'said'; pay: JoinPay }
  | { kind: 'failed'; pay: JoinPay }
  | { kind: 'started'; pay: JoinPay }
  | { kind: 'desk' };

/** Where this request's payment stands. A payment that was closed by the server (no way to pay) reads as desk. PURE. */
export function joinPayFor(enquiryId: string, pays: readonly JoinPay[] | null | undefined): JoinPayState {
  const mine = (pays ?? []).filter((p) => p.kind === 'join' && p.ref === enquiryId);
  const paid = mine.find((p) => p.status === 'paid');
  if (paid) return { kind: 'paid', pay: paid };
  const said = mine.find((p) => p.status === 'open' && p.said && !p.provider);
  if (said) return { kind: 'said', pay: said };
  const open = mine.find((p) => p.status === 'open');
  if (open) return open.failed ? { kind: 'failed', pay: open } : { kind: 'started', pay: open };
  const ranOut = mine.find((p) => p.status === 'expired');
  if (ranOut) return { kind: 'started', pay: ranOut };
  return { kind: 'desk' };
}

/**
 * Payment sweep (R-542): is this payment real money the gym may count? A test-mode payment is not: the payment company's
 * test page lets ANYONE "pay" with a test card or a "Success" button, so it never becomes a receipt, anywhere (Approve,
 * the desk's payment link, the receipts sweep). PURE.
 */
export function isRealMoney(p: { testMode: boolean }): boolean {
  return p.testMode !== true;
}

/**
 * What Approve must ask first, or null to go ahead: a plain UPI payment nobody confirmed ("I have paid"), or a payment
 * that is not the amount the plan costs. Amounts in paise. PURE.
 * `planP` (R-1360): the price of the request as it is now. They can send it again with another plan after they paid, and
 * approveSale saves that plan's price.
 */
export function approveQuestion(s: JoinPayState, planP?: number): { kind: 'bank' | 'amount' | 'more'; paidP: number; askedP: number } | null {
  if (s.kind === 'said') return { kind: 'bank', paidP: s.pay.amountP, askedP: s.pay.amountP };
  const askedP = planP ?? (s.kind === 'desk' ? 0 : s.pay.amountP);
  const paidP = s.kind === 'desk' ? 0 : s.pay.paidP || s.pay.amountP;
  if (s.kind === 'paid' && isRealMoney(s.pay) && paidP !== askedP) {
    // R-1360: more than the plan (a payment company can add its fee): approveSale saves the plan's price, so nothing "stays due".
    return { kind: paidP > askedP ? 'more' : 'amount', paidP, askedP };
  }
  return null;
}

/**
 * Payment sweep (R-542): a join payment the server says is paid with no receipt yet, as the receipts sweep sees it:
 *   waiting  its request is still on Today's "Joined online": Approve makes the receipt (nothing to do here)
 *   saved    a receipt for this payment already exists (an Approve that stopped before telling the server): tell it
 *   stuck    nobody approved it (the request was closed, removed or made a member another way, or a second payment
 *            landed on the same request): the desk must see it, or the gym holds money with no receipt.
 * PURE.
 */
export type JoinLeftover = { kind: 'waiting' } | { kind: 'saved'; receiptNo: string } | { kind: 'stuck'; why: 'TEST_MODE' | 'JOIN_NOT_APPROVED' };

export function joinLeftover(
  p: Pick<JoinPay, 'id' | 'ref' | 'testMode'>,
  waitingIds: ReadonlySet<string>,
  payments: readonly { requestId?: string | null; receiptNo: string }[],
): JoinLeftover {
  const saved = payments.find((x) => x.requestId === `pay-${p.id}`);
  if (saved) return { kind: 'saved', receiptNo: saved.receiptNo };
  if (waitingIds.has(p.ref)) return { kind: 'waiting' };
  return { kind: 'stuck', why: isRealMoney(p) ? 'JOIN_NOT_APPROVED' : 'TEST_MODE' };
}

/**
 * Review round 2 (R-542): the join payments still open for this request. "Make member" closes each first (the server
 * asks the company, keeps a payment just made, and cancels the link there), so nobody pays online after paying at the
 * desk. PURE.
 */
export function openJoinPays(enquiryId: string, pays: readonly JoinPay[] | null | undefined): JoinPay[] {
  return (pays ?? []).filter((p) => p.kind === 'join' && p.ref === enquiryId && p.status === 'open');
}

/**
 * R-1360: does the panel know if people paid online when they joined? 'sure': nobody can (join payments are held, or the
 * gym takes none), so "to pay at the desk" is true without a question. 'unknown': the last reading failed; a person who
 * paid must then never read as "not paid". PURE.
 */
export type JoinMoneyKnown = 'sure' | 'known' | 'checking' | 'unknown';
export function joinMoneyKnown(o: { held: boolean; off: boolean; read: boolean; lastFailed: boolean }): JoinMoneyKnown {
  if (o.held || o.off) return 'sure';
  if (o.lastFailed) return 'unknown';
  return o.read ? 'known' : 'checking';
}

/** The same for one request: the payment company can stay silent about this one (`unsure`). PURE. */
export function rowKnown(known: JoinMoneyKnown, pays: readonly JoinPay[], enquiryId: string): 'known' | 'checking' | 'unknown' {
  // Also while join payments are held: this person has an online payment from before.
  if ((known === 'sure' || known === 'known') && pays.some((p) => p.kind === 'join' && p.ref === enquiryId && p.unsure)) return 'unknown';
  return known === 'sure' ? 'known' : known;
}

/**
 * R-1360: what must happen before the desk makes this person a member, from a list that was read just now:
 *   paid    real money came in: "Approve", or the question in Enquiries
 *   says    a plain UPI payment that they say they made: look in the bank first
 *   close   a payment is still open: close it first (openJoinPays)
 *   test    paid in test mode only: no real money
 *   unsure  the payment company did not answer: nobody knows
 *   go      nothing was paid
 * PURE.
 */
export type JoinMoneyNext = 'paid' | 'says' | 'close' | 'test' | 'unsure' | 'go';
export function nextStep(pays: readonly JoinPay[], enquiryId: string): JoinMoneyNext {
  const mine = pays.filter((p) => p.kind === 'join' && p.ref === enquiryId);
  if (mine.some((p) => p.status === 'paid' && isRealMoney(p))) return 'paid';
  if (mine.some((p) => p.status === 'open' && p.said && !p.provider)) return 'says';
  if (mine.some((p) => p.status === 'open')) return 'close';
  if (mine.some((p) => p.unsure)) return 'unsure';
  return mine.some((p) => p.status === 'paid') ? 'test' : 'go';
}

/** After closing them: did one turn out paid a moment ago? Then it is Approve, never Make member. PURE. */
export function paidWhileClosing(closed: readonly ({ status?: string } | null | undefined)[]): boolean {
  return closed.some((r) => r?.status === 'paid');
}

/** Can the desk approve in one tap (the money is in, or the person says it is)? PURE. */
export function canApprove(s: JoinPayState): s is { kind: 'paid' | 'said'; pay: JoinPay } {
  return s.kind === 'paid' || s.kind === 'said';
}

/** The receipt's date: the day it was paid (India time), never later than today. PURE. */
export function joinPaidDay(paidAt: string | null, today: DateISO): DateISO {
  const ms = paidAt ? Date.parse(paidAt) : NaN;
  const day = Number.isFinite(ms) ? dateISOFromEpoch(ms) : '';
  return day && day <= today ? day : today;
}

/**
 * The sale Approve makes: the plan and start day they picked, the prices the gym server read when they sent it, and
 * what was really paid collected now, with the company's payment id as the reference. null = the gym no longer
 * sells that plan (the desk uses "Make member" and picks one). PURE.
 */
export function approveSale(o: {
  memberId: string;
  join: EnquirySelfJoin;
  pay: JoinPay;
  plans: readonly Plan[];
  today: DateISO;
  taker: { id: string | null; name: string | null };
}): SellMembershipInput | null {
  const planId = sellPlanFor(o.join, o.plans);
  if (!planId) return null;
  const due = o.join.priceP + o.join.joiningFeeP;
  const paid = o.pay.paidP || o.pay.amountP;
  const method: PaymentMethod = o.pay.method ?? 'upi';
  const reference = [o.pay.providerName, o.pay.paymentId].filter(Boolean).join(' ').slice(0, 60);
  // Payment sweep (R-542): a TEST-mode payment is never money. Anyone can "pay" a test link with a test card, so
  // Approve makes the member and the plan with nothing collected (the whole fee stays due, to pay at the desk).
  const real = isRealMoney(o.pay);
  // R-978 (decision 2): money through a payment company never gets a UPI ID; a plain UPI payment they say they made
  // keeps the UPI ID its payment request carried (desk only, never printed).
  const upiTo = real ? upiToFor({ method, provider: o.pay.provider ?? null, payUpiId: o.pay.upiId ?? null }) : null;
  return {
    memberId: o.memberId,
    planId,
    startsOn: sellStartFor(o.join, o.today) ?? o.today,
    priceP: o.join.priceP,
    joiningFeeP: o.join.joiningFeeP,
    notes: real ? 'Joined online, paid online' : 'Joined online, paid in test mode (no real money, nothing collected)',
    collectNowP: real ? Math.min(paid, due) : 0,
    method,
    reference: reference || null,
    paidOn: joinPaidDay(o.pay.paidAt, o.today),
    soldBy: o.taker.id,
    soldByName: o.taker.name,
    // The same payment can never make two receipts (the store's C7-1 rule), however many times Approve is tapped.
    requestId: `pay-${o.pay.id}`,
    ...(upiTo ? { upiTo } : {}),
  };
}

/** R-1182 (D8): when the person joined: the payment's text date, else (none, or not a date) the enquiry's time. PURE. */
export function joinSince(payCreatedAt: string | null | undefined, enquiryCreatedAt: number): number {
  const at = payCreatedAt ? Date.parse(payCreatedAt) : NaN;
  return Number.isFinite(at) ? at : enquiryCreatedAt;
}

/**
 * R-1182 (D8): the plan the desk sold this person by hand after they joined online (`since`, joinSince), so that Approve
 * and "Make member" ask before one more plan is sold. The same rule as a renewal request (answersRequest); of several,
 * the one that ends last. `ownRequestId` = the requestId of approveSale: the sale of this very Approve is no hand
 * sale. PURE.
 */
export function soldSinceJoin(memberId: string, since: number, memberships: readonly Membership[], today: DateISO, ownRequestId: string | null = null): Membership | null {
  let best: Membership | null = null;
  for (const m of memberships) {
    if (ownRequestId && m.requestId === ownRequestId) continue;
    if (!answersRequest(m, { rosterId: memberId, createdAt: since }, today)) continue;
    if (!best || m.endsOn > best.endsOn) best = m;
  }
  return best;
}

/** That question. The screen fills it with t(): {name}, {plan} = planName, {day} = formatDay(endsOn). */
export const SOLD_SINCE_JOIN_ASK =
  '{name} already has a plan that was sold at the desk: {plan}, until {day}. If you approve, they get one more plan. Do you want one more plan?'; // member-words

/**
 * R-950 piece D (owner's yes on the prototype, 9 Dec 2026): the Enquiries row of a "Joined online" request says how
 * it is paid, as Today's card knows it (joinPayFor): paid online (real money), a plain UPI payment the person says
 * they made (nobody confirmed it: check the bank), or nothing in yet (they pay at the desk; an online try that failed,
 * was left half way, or was made in test mode brings no money either). Approved words, gender-neutral ("they").
 * `{total}`: the money ("₹2,000"); paid online shows what was really paid. PURE.
 */
export const ENQUIRY_PAY_WORDS = {
  desk: 'Pays at the desk {total}',
  paid: 'Paid online {total}',
  said: 'Says they paid {total} by UPI (check the bank)',
  // R-1360: also on Today's card, in place of "Not paid yet", while nobody knows.
  checking: '{total} · Checking if they paid online…',
  unknown: '{total} · We could not check if they paid online',
} as const;

/** R-1360: the question before "Make member" when the money is not clear (ui/JoinMoneySheet.tsx); the screen fills it with t(). */
export const JOIN_MONEY_WORDS = {
  askTitle: 'Did {name} pay online?', // member-words
  ask: 'We could not check. Ask them to show the payment on their phone. If they paid online, do not take the money again.', // member-words
  askAgain: 'We still could not check. Try again in a minute, or look at the payment on their phone.', // member-words
  paidTitle: '{name} already paid online', // member-words
  paid: '{name} paid online. Approve the request on Today, so that the money gets its receipt.', // member-words
  says: '{name} says they paid by UPI. Look in your bank first. If the money is there, do not take it again.', // member-words
  saysToday: '{name} says they paid by UPI. Look in your bank, then tap Approve.', // member-words
  openToday: 'Open Today', // member-words
} as const;

export function enquiryPayLine(join: Pick<EnquirySelfJoin, 'paid' | 'totalP'>, s: JoinPayState, known: 'known' | 'checking' | 'unknown' = 'known'): { kind: keyof typeof ENQUIRY_PAY_WORDS; amountP: number } {
  if (join.paid) return { kind: 'paid', amountP: join.totalP };
  if (s.kind === 'paid' && isRealMoney(s.pay)) return { kind: 'paid', amountP: s.pay.paidP || s.pay.amountP };
  if (s.kind === 'said') return { kind: 'said', amountP: join.totalP };
  return { kind: known === 'known' ? 'desk' : known, amountP: join.totalP };
}
