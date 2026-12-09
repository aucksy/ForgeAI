// node --test deploy/panel (CI: ci.yml "Panel Worker tests"). R-950 (10 Dec 2026): "Renew my plan" with "Pay now".
// No real payment company or gym server is called: both are faked here. Fake numbers and keys only.
// R-555: offered only with the Worker's JOIN_PAY "live"; a company link only once payments are live (PAY_LIVE "on").
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handlePay } from './pay.js';
import { seal } from './payCrypto.js';
import { renewCharge, renewOffer, renewView, requestIdOf } from './renewPay.js';
import { sqliteD1 } from './sqliteD1.mjs';

const MASTER = Buffer.alloc(32, 7).toString('base64');
const OWNER_KEY = 'owner-key-0123456789abcdef';
const MEMBER_KEY = 'member-key-0123456789abcdef';
const OTHER_KEY = 'member-key-other-0123456789';
const RID = '1a2b3c4d-0000-4000-8000-000000000001';
const RID2 = '1a2b3c4d-0000-4000-8000-000000000002';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function quiet(fn) {
  return async () => {
    const { warn, error, log } = console;
    console.warn = () => {};
    console.error = () => {};
    console.log = () => {};
    try {
      await fn();
    } finally {
      Object.assign(console, { warn, error, log });
    }
  };
}

function env(extra = {}, d1 = {}) {
  return { WEB: sqliteD1(d1), PAYMENTS_MASTER_KEY: MASTER, FEEDBACK_SALT: 'salt', JOIN_PAY: 'live', PAY_LIVE: 'on', ...extra };
}

/** The gym server's answer to member_plan_requests (0044 + 0149: each plan's priceP). */
function plans(status = 'pending', priceP = 300000) {
  return {
    ok: true,
    day: '2026-12-10',
    plans: [{ id: 'pl-gold', name: 'Gold 3 months', durationUnit: 'month', durationCount: 3, priceP }],
    requests: [
      { id: RID, kind: 'renew', planId: 'pl-gold', planName: 'Gold 3 months', status },
      { id: RID2, kind: 'freeze', from: '2026-12-12', to: '2026-12-14', status: 'pending' },
    ],
  };
}

function net(state = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || 'GET', body: init.body });
    if (u.endsWith('/rpc/staff_me')) {
      const { p_key } = JSON.parse(init.body);
      if (p_key === OWNER_KEY) return json({ gymId: 'gym-1', name: 'Shakti Gym', person: { role: 'owner' } });
      return json({ message: 'BAD_KEY' }, 400);
    }
    if (u.endsWith('/rpc/member_pay_me')) {
      const { p_key } = JSON.parse(init.body);
      if (p_key === OTHER_KEY) return json({ gymId: 'gym-1', memberId: 'app-2', rosterId: 'm-2', name: 'Ravi' });
      return json({ gymId: 'gym-1', memberId: 'app-1', rosterId: 'm-1', name: 'Asha' });
    }
    if (u.endsWith('/rpc/member_plan_requests')) return json(state.plans || plans());
    if (/api\.razorpay\.com\/v1\/payment_links$/.test(u) && init.method === 'POST') {
      if (state.refuse) return json({ error: { description: 'no' } }, 400);
      state.made = JSON.parse(init.body);
      return json({ id: 'plink_1', short_url: 'https://rzp.io/i/renew', status: 'created' });
    }
    if (/api\.razorpay\.com\/v1\/payment_links\/plink_1\/cancel$/.test(u)) {
      state.cancelled = true;
      return json({ id: 'plink_1', status: 'cancelled' });
    }
    if (/api\.razorpay\.com\/v1\/payment_links\/plink_1$/.test(u)) return json(state.link || { id: 'plink_1', status: 'created', payments: [] });
    return json({ error: 'no route ' + u }, 599);
  };
  return { f, calls };
}

async function connectRazorpay(e, mode = 'live') {
  const creds = await seal(e, { keyId: `rzp_${mode}_AbCdEf123456`, keySecret: 'SeCrEtVaLuE9876543210xyz' });
  await e.WEB.prepare(
    `INSERT INTO pay_connections (gym_id, provider, mode, via, creds, hint, account, hook, status, off_reason, connected_at, updated_at)
     VALUES ('gym-1', 'razorpay', ?, 'keys', ?, '3456', '', 'hook-0123456789abcdef', 'on', '', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
  )
    .bind(mode, creds)
    .run();
}

async function setUpi(e, upi = 'shaktigym@okhdfc') {
  await e.WEB.prepare("INSERT INTO pay_gyms (gym_id, upi, payee, updated_at) VALUES ('gym-1', ?, 'Shakti Gym', '2026-12-01T00:00:00Z')").bind(upi).run();
}

let clock = Date.parse('2026-12-10T06:00:00Z');
async function call(e, n, path, body) {
  clock += 10_000; // past the 5-second "asked a moment ago" rule
  const r = new Request(`https://app.mettleup.fit${path}`, { method: 'POST', body: JSON.stringify(body) });
  const res = await handlePay(r, e, new URL(r.url), { fetch: n.f, now: clock });
  return { status: res.status, body: await res.json() };
}

// ------------------------------------------------------------------ the pure parts

test('the offer: off unless JOIN_PAY, 0016 and the app switch; a live company link first, else the UPI ID', () => {
  const conn = { provider: 'razorpay', mode: 'live' };
  assert.deepEqual(renewOffer({ open: false, ready: true, app: true, conn, upi: 'a@b' }), { online: false, why: 'OFF' });
  assert.deepEqual(renewOffer({ open: true, ready: false, app: true, conn, upi: 'a@b' }), { online: false, why: 'NOT_READY' });
  assert.deepEqual(renewOffer({ open: true, ready: true, app: false, conn, upi: 'a@b' }), { online: false, why: 'SWITCHED_OFF' });
  assert.deepEqual(renewOffer({ open: true, ready: true, app: true, conn, upi: 'a@b' }), { online: true, how: 'link' });
  assert.deepEqual(renewOffer({ open: true, ready: true, app: true, conn: null, upi: 'a@b' }), { online: true, how: 'upi' });
  assert.deepEqual(renewOffer({ open: true, ready: true, app: true, conn: null, upi: '' }), { online: false, why: 'NO_ACCOUNT' });
});

test('the charge is the plan price on the gym server, for a waiting renewal of this member only', () => {
  assert.deepEqual(renewCharge(plans(), RID), { amountP: 300000, label: 'Gold 3 months' });
  assert.deepEqual(renewCharge([plans()], RID.toUpperCase()), { amountP: 300000, label: 'Gold 3 months' });
  assert.deepEqual(renewCharge(plans('approved'), RID), { why: 'NOT_PENDING' });
  assert.deepEqual(renewCharge(plans(), RID2), { why: 'NOT_FOUND' }, 'a pause is never paid for');
  assert.deepEqual(renewCharge(plans(), '1a2b3c4d-0000-4000-8000-00000000000f'), { why: 'NOT_FOUND' });
  assert.deepEqual(renewCharge(plans('pending', null), RID), { why: 'NO_PRICE' }, 'an older gym server (no 0149): no price, no payment');
  assert.deepEqual(renewCharge(plans('pending', 50), RID), { why: 'NO_PRICE' });
  assert.deepEqual(renewCharge({ error: 'NOT_ON_ROSTER' }, RID), { why: 'NOT_FOUND' });
  assert.equal(requestIdOf('not-a-uuid'), '');
  const v = renewView({ id: 'pr_1', ref: RID, provider: '', amount_p: 300000, label: 'Gold', payee: 'Shakti Gym', upi: 'a@b', link_url: '', mode: '', status: 'paid', failed_at: '', paid_p: 300000 }, '2026-12-10');
  assert.equal(v.upiId, null, 'a closed payment shows no way to pay again');
  assert.equal(v.said, true);
  assert.equal(v.how, 'upi');
});

// ------------------------------------------------------------------ the endpoints

test('renew-info: nothing online with JOIN_PAY off, with only a TEST company, or with the app switch off', quiet(async () => {
  const n = net();
  const off = env({ JOIN_PAY: '' });
  await setUpi(off);
  assert.deepEqual((await call(off, n, '/api/pay/renew-info', { memberKey: MEMBER_KEY })).body, { on: true, online: false, how: null, pays: [] });

  const testOnly = env({ PAY_LIVE: '' });
  await connectRazorpay(testOnly, 'test');
  assert.equal((await call(testOnly, n, '/api/pay/renew-info', { memberKey: MEMBER_KEY })).body.online, false, 'R-555: never a test-mode payment');
  assert.equal((await call(testOnly, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID })).body.why, 'NO_ACCOUNT');
  await setUpi(testOnly);
  assert.deepEqual((await call(testOnly, n, '/api/pay/renew-info', { memberKey: MEMBER_KEY })).body.how, 'upi', 'test mode: the UPI ID only');

  const e = env();
  await connectRazorpay(e);
  assert.equal((await call(e, n, '/api/pay/renew-info', { memberKey: MEMBER_KEY })).body.how, 'link');
  assert.equal((await call(e, n, '/api/pay/switches', { key: OWNER_KEY, app: false })).status, 200);
  assert.equal((await call(e, n, '/api/pay/renew-info', { memberKey: MEMBER_KEY })).body.online, false);
  assert.equal((await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID })).body.why, 'SWITCHED_OFF');
}));

test('a company link for the plan price; sent twice = one payment; paid shows to the member and the desk', quiet(async () => {
  const e = env();
  await connectRazorpay(e);
  const state = {};
  const n = net(state);
  const a = await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID, amountP: 100 });
  assert.equal(a.body.pay.how, 'link');
  assert.equal(a.body.pay.url, 'https://rzp.io/i/renew');
  assert.equal(a.body.pay.amountP, 300000, 'the gym server price, never one from the app, no joining fee');
  assert.equal(state.made.amount, 300000);
  assert.equal(a.body.pay.testMode, false);
  const b = await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID });
  assert.equal(b.body.pay.id, a.body.pay.id, 'the same request: the same payment and link');
  const rows = (await e.WEB.prepare("SELECT * FROM pay_requests WHERE kind = 'renew'").all()).results;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ref, RID);
  assert.equal(rows[0].member_id, 'm-1');
  assert.equal(rows[0].app_member, 'app-1');

  // Another member cannot see or say anything about it.
  assert.equal((await call(e, n, '/api/pay/renew-check', { memberKey: OTHER_KEY, id: a.body.pay.id })).status, 404);
  assert.deepEqual((await call(e, n, '/api/pay/renew-info', { memberKey: OTHER_KEY })).body.pays, []);

  state.link = { id: 'plink_1', status: 'paid', payments: [{ payment_id: 'pay_RENEW1', status: 'captured', amount: 300000, method: 'upi' }] };
  const info = await call(e, n, '/api/pay/renew-info', { memberKey: MEMBER_KEY });
  assert.equal(info.body.pays[0].status, 'paid', 'asked on return from the payment page');
  assert.equal(info.body.pays[0].paidP, 300000);
  assert.equal(info.body.pays[0].url, null);
  const again = await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID });
  assert.equal(again.body.pay.status, 'paid', 'paid: never a second payment');
  const desk = await call(e, n, '/api/pay/renews', { key: OWNER_KEY });
  assert.equal(desk.body.renews.length, 1);
  assert.equal(desk.body.renews[0].kind, 'renew');
  assert.equal(desk.body.renews[0].ref, RID);
  assert.equal(desk.body.renews[0].status, 'paid');
  assert.equal((await call(e, n, '/api/pay/renews', { key: 'nope-not-a-desk-key-123' })).status, 401);

  // Taking back a PAID request: the payment stays for the desk (never closed, never deleted).
  const back = await call(e, n, '/api/pay/renew-cancel', { memberKey: MEMBER_KEY, requestId: RID });
  assert.equal(back.body.pays[0].status, 'paid');
  assert.equal((await call(e, n, '/api/pay/renews', { key: OWNER_KEY })).body.renews[0].status, 'paid');
}));

test('a request that is no longer waiting, or a plan with no price, is not paid online', quiet(async () => {
  const e = env();
  await setUpi(e);
  const state = { plans: plans('approved') };
  const n = net(state);
  assert.deepEqual((await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID })).body, { why: 'NOT_PENDING' });
  state.plans = plans('pending', null);
  assert.deepEqual((await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID })).body, { why: 'NO_PRICE' });
  assert.deepEqual((await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: 'x' })).body, { why: 'NOT_FOUND' });
  assert.equal((await e.WEB.prepare("SELECT COUNT(*) AS n FROM pay_requests").first()).n, 0);
}));

test('UPI only: the UPI ID to pay, "I have paid" is kept, the desk is told to check it', quiet(async () => {
  const e = env();
  await setUpi(e);
  const n = net();
  const a = await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID });
  assert.equal(a.body.pay.how, 'upi');
  assert.equal(a.body.pay.upiId, 'shaktigym@okhdfc');
  assert.equal(a.body.pay.said, false);
  assert.equal((await call(e, n, '/api/pay/renew-said', { memberKey: OTHER_KEY, id: a.body.pay.id })).status, 404);
  const s = await call(e, n, '/api/pay/renew-said', { memberKey: MEMBER_KEY, id: a.body.pay.id });
  assert.equal(s.body.pay.said, true);
  assert.equal(s.body.pay.status, 'open', 'only the desk confirms a plain UPI payment');
  const desk = await call(e, n, '/api/pay/renews', { key: OWNER_KEY });
  assert.equal(desk.body.renews[0].said, true);
  // Taken back after saying paid: kept for the desk to check.
  await call(e, n, '/api/pay/renew-cancel', { memberKey: MEMBER_KEY, requestId: RID });
  assert.equal((await call(e, n, '/api/pay/renews', { key: OWNER_KEY })).body.renews[0].status, 'open');
}));

test('taking back an unpaid request closes its link at the company too', quiet(async () => {
  const e = env();
  await connectRazorpay(e);
  const state = {};
  const n = net(state);
  await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID });
  const back = await call(e, n, '/api/pay/renew-cancel', { memberKey: MEMBER_KEY, requestId: RID });
  assert.equal(back.body.pays[0].status, 'cancelled');
  assert.equal(state.cancelled, true);
}));

test('a link the company refuses, with no UPI ID: nothing to pay with, the request stays not paid', quiet(async () => {
  const e = env();
  await connectRazorpay(e);
  const n = net({ refuse: true });
  assert.deepEqual((await call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID })).body, { why: 'LINK_FAILED' });
  assert.equal((await e.WEB.prepare("SELECT status FROM pay_requests WHERE kind = 'renew'").first()).status, 'cancelled');
}));
