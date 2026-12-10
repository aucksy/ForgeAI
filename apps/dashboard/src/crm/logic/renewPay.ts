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

import type { RenewPay } from '../pay/payApi';
import { isRealMoney } from './joinPay';
import { formatINR } from './money';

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

/** What Approve means for this renewal, under the request (replaces "The member pays at the desk..."). PURE. */
export function renewApproveNote(s: RenewPayState): string | null {
  if (s.kind === 'paid' && isRealMoney(s.pay)) return 'Approve sets up the plan. This payment then becomes its receipt by itself.'; // member-words
  if (s.kind === 'said') return 'Check your bank or UPI app first. After Approve, save the payment on their member page.'; // member-words
  return null;
}

/**
 * R-950 (G6 UAT, 10 Dec 2026): what the line under an APPROVED renewal says in place of "Collect the fee at the desk",
 * or null (keep it: nothing paid, or test-mode money). Paid online: the receipts sweep saves it, nothing to collect.
 * Said paid by UPI (before or after Approve): nobody confirmed it, so the desk checks the bank and saves it. PURE.
 */
export function renewDoneNote(s: RenewPayState): string | null {
  if (s.kind === 'paid' && isRealMoney(s.pay)) return 'Paid online, so there is nothing to collect.'; // member-words
  if (s.kind === 'said') return 'Check your bank or UPI app, then save the payment on their member page.'; // member-words
  return null;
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
    ? `${name} paid ${amount} online to renew ${p.label || 'a plan'}, but the request was taken back or declined. Give the money back, or sell the plan on their member page and save this payment.` // member-words
    : `${name} says they paid ${amount} by UPI to renew ${p.label || 'a plan'}, but the request was taken back or declined. Check your bank, then give it back or save it on their member page.`; // member-words
}
