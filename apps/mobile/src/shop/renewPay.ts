/**
 * R-950 (owner approved the design on 9 Dec 2026): "Renew my plan" with "Pay now". PURE: reading the panel Worker's
 * answers (deploy/panel/pay.js /api/pay/renew-*, renewPay.js there) and the choices the sheet and the plan card make.
 * The calls are in memberPayApi.ts; the words are in planRequest.ts; the sheet is PlanRequestPanel.tsx.
 *
 * The order is always: the request is SENT to the desk first, THEN paid. A payment that fails or never starts leaves
 * the request as it is ("Request sent. The desk will confirm."), and the desk sees it as not paid.
 */

import { validUpiId } from './memberPay';

export type RenewHow = 'link' | 'upi';

/** One renewal payment of this member (kind 'renew' on the server; `ref` = the plan request's id). */
export interface RenewPay {
  id: string;
  ref: string;
  how: RenewHow;
  amountP: number;
  label: string;
  payee: string;
  /** The gym's UPI ID while the payment is open (plain UPI). */
  upiId: string | null;
  /** The payment company's page while the payment is open. */
  url: string | null;
  providerName: string | null;
  testMode: boolean;
  status: 'open' | 'paid' | 'cancelled' | 'expired';
  failed: boolean;
  paidP: number;
  /** "I have paid" (plain UPI only): the desk checks it. */
  said: boolean;
}

/** What the sheet may offer, and the member's renewal payments. null = an older server or no internet: as before. */
export interface RenewInfo {
  online: boolean;
  how: RenewHow | null;
  pays: RenewPay[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const s = (v: unknown): string => (typeof v === 'string' ? v : '');

/** One payment, or null when it is not readable. PURE. */
export function renewPayFromJson(x: unknown): RenewPay | null {
  if (!isObj(x)) return null;
  const status = x.status;
  if (typeof x.id !== 'string' || !x.id || typeof x.ref !== 'string' || !x.ref) return null;
  if (!(status === 'open' || status === 'paid' || status === 'cancelled' || status === 'expired')) return null;
  const amountP = Number(x.amountP);
  if (!Number.isFinite(amountP) || amountP <= 0) return null;
  const url = typeof x.url === 'string' && /^https:\/\//.test(x.url) ? x.url : null;
  return {
    id: x.id,
    ref: x.ref,
    how: x.how === 'link' ? 'link' : 'upi',
    amountP,
    label: s(x.label),
    payee: s(x.payee),
    upiId: validUpiId(s(x.upiId)),
    url,
    providerName: s(x.providerName) || null,
    testMode: x.testMode === true,
    status,
    failed: x.failed === true,
    paidP: Number(x.paidP) || 0,
    said: x.said === true,
  };
}

/** /api/pay/renew-info's answer; null = hide everything online (the sheet is as before). PURE. */
export function renewInfoFromJson(json: unknown): RenewInfo | null {
  if (!isObj(json) || json.on !== true) return null;
  const how = json.how === 'link' || json.how === 'upi' ? json.how : null;
  const online = json.online === true && how !== null;
  const pays = (Array.isArray(json.pays) ? json.pays : []).map(renewPayFromJson).filter((p): p is RenewPay => p !== null);
  return { online, how: online ? how : null, pays };
}

/** /api/pay/renew's answer: the payment, or why there is none (then the request stays sent, not paid). PURE. */
export function renewStartFromJson(json: unknown): { pay: RenewPay } | { why: string } {
  if (!isObj(json)) return { why: 'OFFLINE' };
  const pay = renewPayFromJson(json.pay);
  if (pay) return { pay };
  return { why: typeof json.why === 'string' && json.why ? json.why : 'FAILED' };
}

/**
 * The payment that speaks for one request: a paid one first ("any paid attempt wins"), then one the member said they
 * paid by UPI, then the newest open one. A test-mode payment is never shown as money (it is never offered: R-555). PURE.
 */
export function renewPayFor(requestId: string, pays: readonly RenewPay[] | null | undefined): RenewPay | null {
  const mine = (pays ?? []).filter((p) => p.ref === requestId && !p.testMode);
  return mine.find((p) => p.status === 'paid') ?? mine.find((p) => p.status === 'open' && p.said) ?? mine.find((p) => p.status === 'open') ?? null;
}

/** One fresh payment over the list (newest first). PURE. */
export function withRenewPay(pays: readonly RenewPay[], p: RenewPay): RenewPay[] {
  return [p, ...pays.filter((x) => x.id !== p.id)];
}

/**
 * What a waiting renewal's card offers next, given its payment:
 *   none   paid, or said paid by UPI, or nothing online: no button;
 *   link   open the company's page again;
 *   upi    open the UPI app again, and "I have paid";
 *   start  nothing started yet (or it ran out): start paying now.
 * PURE.
 */
export type RenewPayNext = { kind: 'none' } | { kind: 'link'; url: string } | { kind: 'upi'; pay: RenewPay } | { kind: 'start' };

export function renewPayNext(pay: RenewPay | null, info: RenewInfo | null, priceP: number | null): RenewPayNext {
  if (pay && (pay.status === 'paid' || pay.said)) return { kind: 'none' };
  if (pay && pay.status === 'open' && pay.url) return { kind: 'link', url: pay.url };
  if (pay && pay.status === 'open' && pay.upiId) return { kind: 'upi', pay };
  if (info && info.online && priceP != null && priceP >= 100) return { kind: 'start' };
  return { kind: 'none' };
}
