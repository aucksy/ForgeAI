// R-950 slice 3 (10 Dec 2026): "Renew my plan" in the member app gains "Pay now". Owner approved the design on 9 Dec
// 2026 ("now you can get to building it"). The PURE half; the endpoints are in pay.js (/api/pay/renew-*).
//
// ONE payment path: F79's (pay.js). A renewal payment is an ordinary pay_requests row, kind 'renew', ref = the plan
// request's id (supabase 0044 gym_plan_requests), made through the gym's OWN payment company (makeLink) or, with none,
// its plain UPI ID. "Paid" is learnt the same three ways as every payment (the app asking, the 10-minute check, the
// webhook) through markPaid. The amount is the plan's own price on the gym server (0149: member_plan_requests answers
// each plan's priceP), never a number from the app, and never a joining fee.
//
// The order is always: the request is SENT first (member_ask_plan_change, as today), THEN paid. A payment that fails,
// is left half way or never starts leaves the request as "not paid" for the desk. The member may still take the
// request back: the payment row stays here (never deleted), so the desk sees money that came in for a request that is
// gone (the admin app's "Requests from the app" card lists it), and an open link is closed first (renew-cancel).
//
// Offered only when ALL hold (else the sheet is exactly as before: "Pay at the desk"):
//   the Worker's JOIN_PAY switch is "live" (R-555: online money from members outside the desk is held by the owner);
//   D1 0011 and 0016 applied; the owner's "Take payments in the member app" is on (paySwitches.js);
//   the gym has a payment company connected in LIVE mode (R-555: a member is never offered a test-mode payment) or a
//   UPI ID.

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const MAX_AMOUNT_P = 10_00_000_00;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A plan request id (0044: a uuid), or ''. PURE. */
export function requestIdOf(v) {
  const s = str(v).trim().toLowerCase();
  return UUID.test(s) ? s : '';
}

/**
 * What the renew sheet offers. `open` = JOIN_PAY live; `ready` = D1 0016; `app` = the owner's member-app switch;
 * `conn` = a LIVE company connection (the caller passes none while payments are in test mode); `upi` = the gym's UPI ID.
 * -> {online: true, how: 'link' | 'upi'} | {online: false, why}. PURE.
 */
export function renewOffer({ open, ready, app, conn, upi }) {
  if (!open) return { online: false, why: 'OFF' };
  if (!ready) return { online: false, why: 'NOT_READY' };
  if (!app) return { online: false, why: 'SWITCHED_OFF' };
  if (conn) return { online: true, how: 'link' };
  if (upi) return { online: true, how: 'upi' };
  return { online: false, why: 'NO_ACCOUNT' };
}

/**
 * The charge for one of the member's renewal requests, from member_plan_requests' answer (0044 + 0149):
 * the request must be theirs, a renewal and still waiting; the amount is that plan's price (paise), no joining fee.
 * -> {amountP, label} | {why: 'NOT_FOUND' | 'NOT_PENDING' | 'NO_PRICE'}. PURE.
 */
export function renewCharge(answer, requestId) {
  const a = Array.isArray(answer) ? answer[0] : answer;
  const id = requestIdOf(requestId);
  if (!isObj(a) || a.ok !== true || !id) return { why: 'NOT_FOUND' };
  const r = (Array.isArray(a.requests) ? a.requests : []).find((x) => isObj(x) && str(x.id).toLowerCase() === id);
  if (!r || r.kind !== 'renew') return { why: 'NOT_FOUND' };
  if (r.status !== 'pending') return { why: 'NOT_PENDING' };
  const plan = (Array.isArray(a.plans) ? a.plans : []).find((p) => isObj(p) && str(p.id) === str(r.planId));
  const amountP = plan ? Number(plan.priceP) : NaN;
  if (!Number.isSafeInteger(amountP) || amountP < 100 || amountP > MAX_AMOUNT_P) return { why: 'NO_PRICE' };
  return { amountP, label: (str(plan.name) || str(r.planName) || 'Plan renewal').slice(0, 80) };
}

/** What the member's app may see of its own renewal payment: never a payment id or another person. PURE. */
export function renewView(row, said = '', providerName = null) {
  const open = row.status === 'open';
  return {
    id: row.id,
    ref: row.ref,
    how: row.provider ? 'link' : 'upi',
    amountP: Number(row.amount_p),
    label: row.label,
    payee: row.payee,
    upiId: open && row.upi ? row.upi : null,
    url: open && row.link_url ? row.link_url : null,
    providerName,
    testMode: row.provider ? row.mode !== 'live' : false,
    status: row.status,
    failed: Boolean(row.failed_at) && open,
    paidP: Number(row.paid_p) || 0,
    said: Boolean(said) && !row.provider,
  };
}
