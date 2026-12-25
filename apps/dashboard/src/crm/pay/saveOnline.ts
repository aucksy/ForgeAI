/**
 * R-950 B1 family (code review, 10 Dec 2026): money that came in online but could not become a receipt by itself
 * ("Paid online, receipt not made" on Today), and money for a renewal the member took back or the desk declined
 * ("Requests from the app"), are saved with ONE tap, with the payment's own once-only id (`pay-<payment id>`, the same
 * id the receipts sweep and Approve use). The store's once-only rule (C7-1) hands the first receipt back to a double
 * tap, a retry after a lost reply, or a second desk (its push is refused as stale, re-pulled, and the receipt found),
 * so the money is never saved twice. Before this, both told the desk to save it by hand on the member page, where every
 * sheet has a new id.
 *
 * PURE, except settleOnline (the server calls, passed in).
 */

import type { RecordPaymentInput } from '../data/adapter';
import { isRealMoney } from '../logic/joinPay';
import { unpaidForMembership } from '../logic/membership';
import type { DateISO, Membership, Payment } from '../types';
import type { claimReceipt, markRecorded, PayRequest } from './payApi';
import { onlineReference, receiptMethod } from './payWords';
import { upiToFor } from '../logic/oneForm';

/** The receipt already made with this payment's own id (not voided), or null. PURE. */
export function savedReceipt<P extends Pick<Payment, 'requestId' | 'voided' | 'receiptNo'>>(r: Pick<PayRequest, 'id'>, payments: readonly P[]): P | null {
  return payments.find((p) => !p.voided && p.requestId === `pay-${r.id}`) ?? null;
}

/** The money this payment brought (a company confirmed it) or says it brought (a plain UPI payment), in paise. */
export function moneyOf(r: Pick<PayRequest, 'status' | 'paidP' | 'amountP'>): number {
  return r.status === 'paid' ? r.paidP || r.amountP : r.amountP;
}

/** One plan of the member it can be saved to: what is saved (never more than is due) and what is extra. */
export interface SaveOption {
  membershipId: string;
  planName: string;
  startsOn: DateISO;
  unpaidP: number;
  saveP: number;
  extraP: number;
}

/**
 * Where this money can be saved: the member's plans with something due, the plan it was paid for first (a fee payment
 * names it), then newest first. None when the member is not
 * known (a join request nobody made a member), nothing is due (sell them a plan first), or it is test-mode money. PURE.
 */
export function saveOptions(
  r: Pick<PayRequest, 'status' | 'paidP' | 'amountP' | 'testMode' | 'ref'>,
  memberId: string | null,
  memberships: readonly Pick<Membership, 'id' | 'memberId' | 'planName' | 'startsOn' | 'priceP' | 'joiningFeeP' | 'cancelled'>[],
  payments: readonly Pick<Payment, 'membershipId' | 'amountP' | 'voided'>[],
): SaveOption[] {
  if (!memberId || !isRealMoney(r)) return [];
  const money = moneyOf(r);
  return memberships
    .filter((m) => m.memberId === memberId && !m.cancelled)
    .map((m) => ({ m, unpaidP: unpaidForMembership(m as Membership, payments as readonly Payment[]) }))
    .filter((x) => x.unpaidP > 0)
    .sort((a, b) => Number(b.m.id === r.ref) - Number(a.m.id === r.ref) || b.m.startsOn.localeCompare(a.m.startsOn))
    .map(({ m, unpaidP }) => {
      const saveP = Math.min(money, unpaidP);
      return { membershipId: m.id, planName: m.planName, startsOn: m.startsOn, unpaidP, saveP, extraP: money - saveP };
    });
}

/**
 * The receipt one tap makes: the payment's own once-only id and the company's payment id. R-978 (owner, 10 Dec 2026,
 * decision 2): a plain UPI payment's reference is "UPI" (it is printed on the member's receipt); the UPI ID it went to
 * is kept in `upiTo`, for the desk only. A payment company's money gets no upiTo. PURE.
 */
export function onlineReceipt(
  r: PayRequest,
  opt: { membershipId: string; saveP: number },
  memberId: string,
  today: DateISO,
  taker: { id: string | null; name: string | null },
): RecordPaymentInput {
  const method = receiptMethod(r);
  const reference = onlineReference(r) || (method === 'upi' ? 'UPI' : '');
  const upiTo = upiToFor({ method, provider: r.provider ?? null, payUpiId: r.upiId ?? null });
  return {
    memberId,
    membershipId: opt.membershipId,
    amountP: opt.saveP,
    method,
    paidOn: today,
    reference: reference.slice(0, 60) || null,
    ...(upiTo ? { upiTo } : {}),
    note: r.status === 'paid' ? 'Paid online' : 'Paid by UPI, checked at the desk',
    collectedBy: taker.id,
    collectedByName: taker.name,
    requestId: `pay-${r.id}`,
  };
}

export interface SettleApi {
  claim: typeof claimReceipt;
  recorded: typeof markRecorded;
}

/**
 * Tell the server the receipt is made, so no desk lists it again. Paid through a company: claim it first (a 5-minute
 * lease; another desk holding it is finishing the same job, so leave it). A plain UPI payment checked at the desk:
 * recorded as paid by UPI, with the amount saved.
 */
export async function settleOnline(key: string, r: PayRequest, receiptNo: string, api: SettleApi, amountP?: number): Promise<void> {
  if (r.status === 'paid') {
    const { token } = await api.claim(key, r.id);
    if (token) await api.recorded(key, r.id, { token, receiptNo });
    return;
  }
  await api.recorded(key, r.id, { receiptNo, method: 'upi', amountP: amountP ?? r.amountP });
}
