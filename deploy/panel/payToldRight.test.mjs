// node --test deploy/panel (CI: ci.yml "Panel Worker tests"). R-1381 (27 Dec 2026): online money is told right.
// Two taps in one moment make one payment and one company link; a changed UPI ID reaches every open payment; shop orders
// never push a fee off the list of payments that wait for a receipt. No real company or gym server: both are faked.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { attachJoinPay } from './joinPay.js';
import { handlePay } from './pay.js';
import { seal } from './payCrypto.js';
import { sqliteD1 } from './sqliteD1.mjs';

const OWNER_KEY = 'owner-key-0123456789abcdef';
const STAFF_KEY = 'staff-key-0123456789abcdef';
const MEMBER_KEY = 'member-key-0123456789abcdef';
const RID = '1a2b3c4d-0000-4000-8000-000000000001';
const EID = '1a2b3c4d-0000-4000-8000-0000000000aa';
const T0 = Date.parse('2026-12-27T06:00:00Z');
mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const turn = () => new Promise((r) => setImmediate(r));

/** The gym server and Razorpay. Razorpay takes a few turns to make a link, as a real call does. */
function net() {
  const links = [];
  /** What Razorpay says about a link: 'paid' or nothing (open). `cancelled`: the links it was told to cancel. */
  const co = { paid: {}, cancelled: [], whileMaking: null, refuse: 0 };
  const order = { order_id: 'o-1', order_no: 7, status: 'ordered', total_p: 90000 };
  const f = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/rpc/staff_me')) return json({ gymId: 'gym-1', name: 'Shakti Gym', person: { role: JSON.parse(init.body).p_key === OWNER_KEY ? 'owner' : 'staff' } });
    if (u.endsWith('/rpc/member_pay_me')) return json({ gymId: 'gym-1', memberId: 'app-1', rosterId: 'm-1', name: 'Asha' });
    if (u.endsWith('/rpc/member_orders')) return json([order]);
    if (u.endsWith('/rpc/member_plan_requests')) {
      return json({ ok: true, day: '2026-12-27', plans: [{ id: 'pl-gold', name: 'Gold', durationUnit: 'month', durationCount: 3, priceP: 300000 }], requests: [{ id: RID, kind: 'renew', planId: 'pl-gold', planName: 'Gold', status: 'pending' }] });
    }
    if (init.method === 'POST' && /\/v1\/payment_links$/.test(u)) {
      for (let i = 0; i < 5; i++) await turn();
      if (co.whileMaking) await co.whileMaking();
      if (co.refuse > 0) {
        co.refuse -= 1;
        return json({ error: { description: 'down' } }, 500);
      }
      const n = links.push(JSON.parse(init.body));
      return json({ id: `plink_${n}`, short_url: `https://rzp.io/i/link${n}`, status: 'created' });
    }
    const link = /\/v1\/payment_links\/(plink_\d+)(\/cancel)?$/.exec(u);
    if (link && link[2]) {
      co.cancelled.push(link[1]);
      return json({ id: link[1], status: 'cancelled' });
    }
    if (link) {
      const p = co.paid[link[1]];
      return json(p ? { id: link[1], status: 'paid', amount_paid: p, payments: [{ payment_id: `pay_${link[1]}`, status: 'captured', amount: p, method: 'upi' }] } : { id: link[1], status: 'created', payments: [] });
    }
    return json({ error: 'no route' }, 599);
  };
  return { f, links, co, order };
}

async function gym({ company = true } = {}) {
  const e = { WEB: sqliteD1({}), PAYMENTS_MASTER_KEY: Buffer.alloc(32, 7).toString('base64'), FEEDBACK_SALT: 'salt', PHONE_CODE_SECRET: 's'.repeat(32), JOIN_PAY: 'live', PAY_LIVE: 'on' };
  await e.WEB.prepare("INSERT INTO pay_gyms (gym_id, upi, payee, updated_at) VALUES ('gym-1', 'old@okhdfc', 'Shakti Gym', '2026-12-01T00:00:00Z')").run();
  if (company) {
    const creds = await seal(e, { keyId: 'rzp_live_AbCdEf123456', keySecret: 'SeCrEtVaLuE9876543210xyz' });
    await e.WEB.prepare(
      `INSERT INTO pay_connections (gym_id, provider, mode, via, creds, hint, account, hook, status, off_reason, connected_at, updated_at)
       VALUES ('gym-1', 'razorpay', 'live', 'keys', ?, '3456', '', 'hook-0123456789abcdef', 'on', '', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
    ).bind(creds).run();
  }
  return e;
}

const sleep = () => new Promise((r) => setTimeout(r, 2));
async function call(e, n, path, body) {
  const req = new Request(`https://app.mettleup.fit${path}`, { method: 'POST', body: JSON.stringify(body) });
  const res = await handlePay(req, e, new URL(req.url), { fetch: n.f, sleep, now: T0 });
  return res.json();
}
const rows = (e, kind) => e.WEB.sqlite.prepare('SELECT * FROM pay_requests WHERE kind = ? ORDER BY created_at, id').all(kind);
const FEE = { key: OWNER_KEY, kind: 'fee', memberId: 'm-1', ref: 'ms-1', amountP: 150000, label: 'Monthly', note: 'R-1', upiId: 'old@okhdfc', payee: 'Shakti Gym' };

/** A row put in by hand, as an earlier payment. */
const put = (e, r) =>
  e.WEB.prepare(
    `INSERT INTO pay_requests (id, gym_id, kind, member_id, app_member, ref, amount_p, label, note, upi, payee, created_at, status, paid_p, paid_at, recorded_at, provider, mode)
     VALUES (?, ?, ?, 'm-1', ?, ?, ?, 'x', 'x', ?, 'Shakti Gym', ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(r.id, r.gym || 'gym-1', r.kind, r.kind === 'shop' ? 'app-1' : '', r.ref || r.id, r.p || 50000, r.upi || '', '2026-12-20T00:00:00Z', r.status, r.status === 'paid' ? r.p || 50000 : 0, r.paidAt || '', r.recordedAt || '', r.provider || '', r.mode || '')
    .run();

test('the desk taps "Collect online" two times at once: one payment, one link, and both taps show it', async () => {
  const e = await gym();
  const n = net();
  const [a, b] = await Promise.all([call(e, n, '/api/pay/request', FEE), call(e, n, '/api/pay/request', FEE)]);
  assert.equal(n.links.length, 1);
  assert.equal(rows(e, 'fee').length, 1);
  assert.deepEqual([a.request.url, b.request.url], ['https://rzp.io/i/link1', 'https://rzp.io/i/link1']);
});

test('a member taps "Pay now" for a renewal two times at once: one payment, one link', async () => {
  const e = await gym();
  const n = net();
  const tap = () => call(e, n, '/api/pay/renew', { memberKey: MEMBER_KEY, requestId: RID });
  const [a, b] = await Promise.all([tap(), tap()]);
  assert.equal(n.links.length, 1);
  assert.equal(rows(e, 'renew').length, 1);
  assert.deepEqual([a.pay.url, b.pay.url], ['https://rzp.io/i/link1', 'https://rzp.io/i/link1']);
});

test('a join request sent two times at once: one payment, one link', async () => {
  const e = await gym();
  const n = net();
  const rpc = async () => ({ status: 200, data: { ok: true, gymId: 'gym-1' } });
  const kept = { code: 'QA0002', enquiryId: EID, totalP: 200000, planName: 'Monthly', gymName: 'Shakti Gym', name: 'Ravi', proof: `v1.join.9829012345.${Math.floor(T0 / 1000) + 900}.abc.sig` };
  const send = () => attachJoinPay(e, rpc, kept, { f: n.f, now: new Date(T0), sleep });
  const [a, b] = await Promise.all([send(), send()]);
  assert.equal(rows(e, 'join').length, 1, JSON.stringify([a, b]));
  assert.equal(n.links.length, 1);
  assert.deepEqual([a.pay.url, b.pay.url], ['https://rzp.io/i/link1', 'https://rzp.io/i/link1']);
});

test('the owner changes the UPI ID: every open payment of this gym shows the new one; paid ones and other gyms stay', async () => {
  const e = await gym({ company: false });
  const n = net();
  for (const r of [
    { id: 'a', kind: 'fee', status: 'open', upi: 'old@okhdfc' },
    { id: 'b', kind: 'shop', status: 'open', upi: 'old@okhdfc' },
    { id: 'c', kind: 'renew', status: 'open', upi: 'old@okhdfc' },
    { id: 'd', kind: 'fee', status: 'paid', upi: 'old@okhdfc', paidAt: '2026-12-26T00:00:00Z' },
    { id: 'e', kind: 'fee', status: 'open', upi: 'old@okhdfc', gym: 'gym-2' },
  ]) await put(e, r);
  const upis = () => e.WEB.sqlite.prepare('SELECT id, upi FROM pay_requests ORDER BY id').all().map((r) => `${r.id}:${r.upi}`).join(' ');
  // A staff key never changes it.
  await call(e, n, '/api/pay/desk', { key: STAFF_KEY, upiId: 'mine@okhdfc', payee: 'Me' });
  assert.equal(upis(), 'a:old@okhdfc b:old@okhdfc c:old@okhdfc d:old@okhdfc e:old@okhdfc');
  await call(e, n, '/api/pay/desk', { key: OWNER_KEY, upiId: 'new@okhdfc', payee: 'Shakti Gym' });
  assert.equal(upis(), 'a:new@okhdfc b:new@okhdfc c:new@okhdfc d:old@okhdfc e:old@okhdfc');
  // Taken away: no open payment shows an ID any more.
  await call(e, n, '/api/pay/desk', { key: OWNER_KEY, upiId: '', payee: 'Shakti Gym' });
  assert.equal(upis(), 'a: b: c: d:old@okhdfc e:old@okhdfc');
});

test('the same UPI ID again leaves the saved one as it is', async () => {
  const e = await gym({ company: false });
  const n = net();
  const at = () => e.WEB.sqlite.prepare("SELECT updated_at FROM pay_gyms WHERE gym_id = 'gym-1'").get().updated_at;
  const before = at();
  await call(e, n, '/api/pay/desk', { key: OWNER_KEY, upiId: 'old@okhdfc', payee: 'Shakti Gym' });
  assert.equal(at(), before);
});

test('60 paid shop orders never push a paid fee off the list that makes receipts', async () => {
  const e = await gym();
  const n = net();
  for (let i = 0; i < 60; i++) await put(e, { id: `s${i}`, kind: 'shop', ref: `o-${i}`, status: 'paid', paidAt: '2026-12-20T00:00:00Z', provider: 'razorpay', mode: 'live' });
  await put(e, { id: 'fee-1', kind: 'fee', status: 'paid', paidAt: '2026-12-26T00:00:00Z', provider: 'razorpay', mode: 'live' });
  const r = await call(e, n, '/api/pay/paid', { key: OWNER_KEY });
  assert.deepEqual(r.paid.map((x) => x.id), ['fee-1']);
  assert.equal(r.shopPaid.length, 60);
});

test('a paid shop order says who took the money and if it was given back; 45 days, never a test payment', async () => {
  const e = await gym();
  const n = net();
  const day = (d) => new Date(T0 - d * 86400000).toISOString();
  await put(e, { id: 'p1', kind: 'shop', ref: 'o-1', status: 'paid', paidAt: day(40), provider: 'razorpay', mode: 'live' });
  await put(e, { id: 'p2', kind: 'shop', ref: 'o-2', status: 'paid', paidAt: day(2), provider: 'razorpay', mode: 'live', recordedAt: day(1) });
  await put(e, { id: 'p3', kind: 'shop', ref: 'o-3', status: 'paid', paidAt: day(50), provider: 'razorpay', mode: 'live' });
  await put(e, { id: 'p4', kind: 'shop', ref: 'o-4', status: 'paid', paidAt: day(1), provider: 'razorpay', mode: 'test' });
  const r = await call(e, n, '/api/pay/paid', { key: STAFF_KEY });
  assert.deepEqual(r.shopPaid, [
    { orderId: 'o-2', paidP: 50000, id: 'p2', by: 'Razorpay', settled: true, paidAt: day(2) },
    { orderId: 'o-1', paidP: 50000, id: 'p1', by: 'Razorpay', settled: false, paidAt: day(40) },
  ]);
});

// ---- the 12 points of the fresh reader (27 Dec 2026), each with the way it went wrong

const SHOP = { key: STAFF_KEY, kind: 'shop', ref: 'o-1', amountP: 90000, totalP: 90000, label: 'Order 7', note: 'Order 7' };
const paidShop = (e, over = {}) => put(e, { id: 'paid-1', kind: 'shop', ref: 'o-1', p: 90000, status: 'paid', paidAt: new Date(T0 - 20 * 60000).toISOString(), provider: 'razorpay', mode: 'live', ...over });

test('1. an order paid 20 minutes ago that the desk does not know: hand over and cancel are told, and no second link is made', async () => {
  const e = await gym();
  const n = net();
  await paidShop(e);
  const s = await call(e, n, '/api/pay/settle', { key: STAFF_KEY, kind: 'shop', ref: 'o-1' });
  assert.equal(s.paidOnline, null, 'an older panel reads this one, and it must be able to go on');
  assert.deepEqual(s.shopPaid.map((x) => [x.id, x.paidP, x.settled]), [['paid-1', 90000, false]]);
  const r = await call(e, n, '/api/pay/request', SHOP);
  assert.deepEqual([r.request.id, r.request.status, r.shopPaid.length, n.links.length], ['paid-1', 'paid', 1, 0]);
  // Another order, and a fee, are as before.
  assert.equal((await call(e, n, '/api/pay/request', { ...SHOP, ref: 'o-2' })).request.status, 'open');
  assert.equal((await call(e, n, '/api/pay/settle', { key: STAFF_KEY, kind: 'fee', ref: 'ms-1' })).shopPaid, undefined);
});

test('1. a payment that came in on the open link itself is in the list too; a test payment and money given back are not', async () => {
  const e = await gym();
  const n = net();
  await paidShop(e, { id: 'test-1', mode: 'test' });
  await paidShop(e, { id: 'back-1', recordedAt: '2026-12-26T00:00:00Z' });
  await call(e, n, '/api/pay/request', SHOP);
  n.co.paid.plink_1 = 90000;
  const s = await call(e, n, '/api/pay/settle', { key: STAFF_KEY, kind: 'shop', ref: 'o-1' });
  assert.equal(s.shopPaid.length, 1);
  assert.equal(s.shopPaid[0].id, s.paidOnline.id);
});

test('2. the desk closes the order while its link is made: the request stays closed and the new link is cancelled at the company', async () => {
  const e = await gym();
  const n = net();
  n.co.whileMaking = async () => {
    n.co.whileMaking = null;
    await call(e, n, '/api/pay/settle', { key: STAFF_KEY, kind: 'shop', ref: 'o-1' });
  };
  const r = await call(e, n, '/api/pay/shop', { memberKey: MEMBER_KEY, orderId: 'o-1' });
  assert.deepEqual([r.request.status, r.request.url], ['cancelled', null]);
  assert.deepEqual(rows(e, 'shop').map((x) => [x.status, x.link_id]), [['cancelled', '']]);
  assert.deepEqual(n.co.cancelled, ['plink_1']);
});

test('3 and 10. "Money given back" is one call, safe to try again, and only the owner can do it', async () => {
  const e = await gym();
  const n = net();
  await paidShop(e);
  const back = (key) => call(e, n, '/api/pay/given-back', { key, id: 'paid-1' });
  assert.equal((await back(STAFF_KEY)).error, 'OWNER_ONLY');
  // The long way round (claim, then recorded) is closed for a shop payment.
  const c = await call(e, n, '/api/pay/claim', { key: STAFF_KEY, id: 'paid-1' });
  assert.equal((await call(e, n, '/api/pay/recorded', { key: STAFF_KEY, id: 'paid-1', token: c.token, receiptNo: '' })).error, 'OWNER_ONLY');
  assert.equal(rows(e, 'shop')[0].recorded_at, '');
  // Nor for one that nobody paid yet: a payment that comes in after it would be hidden.
  for (const status of ['open', 'expired', 'cancelled']) {
    await put(e, { id: `un-${status}`, kind: 'shop', ref: 'o-8', status });
    assert.equal((await call(e, n, '/api/pay/recorded', { key: STAFF_KEY, id: `un-${status}`, method: 'cash', receiptNo: '' })).error, 'OWNER_ONLY', status);
    assert.equal(rows(e, 'shop').find((x) => x.id === `un-${status}`).status, status);
  }
  assert.equal((await back(OWNER_KEY)).request.recorded, true);
  const at = rows(e, 'shop')[0].recorded_at;
  assert.equal((await back(OWNER_KEY)).request.recorded, true, 'the first answer was lost: the same again');
  assert.equal(rows(e, 'shop')[0].recorded_at, at);
  // A fee, an open request and another gym's payment: no.
  await put(e, { id: 'fee-1', kind: 'fee', status: 'paid', paidAt: '2026-12-26T00:00:00Z', provider: 'razorpay', mode: 'live' });
  await put(e, { id: 'open-1', kind: 'shop', ref: 'o-9', status: 'open' });
  await put(e, { id: 'other-1', kind: 'shop', gym: 'gym-2', status: 'paid', paidAt: '2026-12-26T00:00:00Z' });
  for (const id of ['fee-1', 'open-1', 'other-1']) assert.equal((await call(e, n, '/api/pay/given-back', { key: OWNER_KEY, id })).error, 'NOT_FOUND', id);
  // The member's app never reads it as "Your receipt is saved."
  const mine = await call(e, n, '/api/pay/mine', { memberKey: MEMBER_KEY });
  assert.deepEqual(mine.requests.filter((x) => x.kind === 'shop' && x.status === 'paid').map((x) => x.recorded), [false]);
});

test('4. the member cancelled the order in the app: its open link is closed when the desk reads the list', async () => {
  const e = await gym();
  const n = net();
  await call(e, n, '/api/pay/shop', { memberKey: MEMBER_KEY, orderId: 'o-1' });
  await call(e, n, '/api/pay/paid', { key: STAFF_KEY, orders: ['o-1'], cancelled: ['o-5'] });
  assert.equal(rows(e, 'shop')[0].status, 'open', 'an order that is not cancelled keeps its link');
  await call(e, n, '/api/pay/paid', { key: STAFF_KEY, orders: [], cancelled: ['o-1'] });
  assert.equal(rows(e, 'shop')[0].status, 'cancelled');
  assert.deepEqual(n.co.cancelled, ['plink_1']);
});

test('4. the desk closes an order whose link ran out: it stays closed, for this order only', async () => {
  const e = await gym();
  const n = net();
  await put(e, { id: 'ran-1', kind: 'shop', ref: 'o-1', status: 'expired', provider: 'phonepe', mode: 'live' });
  await put(e, { id: 'ran-2', kind: 'shop', ref: 'o-2', status: 'expired', provider: 'phonepe', mode: 'live' });
  await put(e, { id: 'ran-3', kind: 'shop', ref: 'o-1', gym: 'gym-2', status: 'expired', provider: 'phonepe', mode: 'live' });
  await call(e, n, '/api/pay/settle', { key: STAFF_KEY, kind: 'shop', ref: 'o-1' });
  assert.deepEqual(rows(e, 'shop').map((x) => [x.id, x.status]), [['ran-1', 'cancelled'], ['ran-2', 'expired'], ['ran-3', 'expired']]);
});

test('4. paid in that moment: the payment is kept and the list says it', async () => {
  const e = await gym();
  const n = net();
  await call(e, n, '/api/pay/shop', { memberKey: MEMBER_KEY, orderId: 'o-1' });
  n.co.paid.plink_1 = 90000;
  const r = await call(e, n, '/api/pay/paid', { key: STAFF_KEY, cancelled: ['o-1'] });
  assert.deepEqual(r.shopPaid.map((x) => [x.orderId, x.paidP, x.settled]), [['o-1', 90000, false]]);
});

test('5. a part is paid: the app and the desk ask for the rest only, and for nothing when it is all paid', async () => {
  const e = await gym();
  const n = net();
  await paidShop(e, { p: 30000 });
  const tap = () => call(e, n, '/api/pay/shop', { memberKey: MEMBER_KEY, orderId: 'o-1' });
  const a = await tap();
  assert.deepEqual([a.request.status, a.request.amountP, n.links[0].amount], ['open', 60000, 60000]);
  assert.equal((await tap()).request.id, a.request.id, 'the same one again');
  // The desk knows the part: the rest is one request with the same link. It does not know it: told, and no new link.
  assert.equal((await call(e, n, '/api/pay/request', { ...SHOP, amountP: 60000 })).request.id, a.request.id);
  const stale = await call(e, n, '/api/pay/request', SHOP);
  assert.deepEqual([stale.request.id, stale.shopPaid.length, n.links.length], ['paid-1', 1, 1]);
  // The old desk panel sends no total: also told.
  assert.equal((await call(e, n, '/api/pay/request', { ...SHOP, totalP: undefined })).request.id, 'paid-1');
  const b = await tap();
  n.co.paid[`plink_${n.links.length}`] = 60000;
  await call(e, n, '/api/pay/settle', { key: STAFF_KEY, kind: 'shop', ref: 'o-1' });
  const c = await tap();
  assert.deepEqual([c.request.id, c.request.status], [b.request.id, 'paid']);
  assert.equal(rows(e, 'shop').filter((x) => x.status === 'open').length, 0);
});

test('5. a test payment never pays for a real order; money that went back does not either', async () => {
  const e = await gym();
  const n = net();
  await paidShop(e, { id: 'test-1', mode: 'test' });
  await paidShop(e, { id: 'back-1', recordedAt: '2026-12-26T00:00:00Z' });
  const r = await call(e, n, '/api/pay/shop', { memberKey: MEMBER_KEY, orderId: 'o-1' });
  assert.deepEqual([r.request.status, r.request.amountP], ['open', 90000]);
});

test('7. the owner changes the UPI ID in the very moment a member asks: the new request has the new ID; an old one left over is put right', async () => {
  const e = await gym({ company: false });
  const n = net();
  // The server read the old ID; the owner's change lands before the request is written.
  const db = e.WEB;
  const real = db.prepare.bind(db);
  let changed = false;
  db.prepare = (sql) => {
    if (!changed && /^\s*INSERT (OR IGNORE )?INTO pay_requests/.test(sql)) {
      changed = true;
      db.sqlite.prepare("UPDATE pay_gyms SET upi = 'new@okhdfc' WHERE gym_id = 'gym-1'").run();
    }
    return real(sql);
  };
  const r = await call(e, n, '/api/pay/request', { ...FEE, key: STAFF_KEY, upiId: undefined });
  assert.equal(r.request.upiId, 'new@okhdfc');
  await put(e, { id: 'left', kind: 'renew', status: 'open', upi: 'old@okhdfc' });
  await call(e, n, '/api/pay/desk', { key: OWNER_KEY, upiId: 'new@okhdfc', payee: 'Shakti Gym' });
  assert.equal(rows(e, 'renew')[0].upi, 'new@okhdfc');
});

test('9. a payment 200 days old is still said while its order is on the desk’s list', async () => {
  const e = await gym();
  const n = net();
  const old = new Date(T0 - 200 * 86400000).toISOString();
  await paidShop(e, { paidAt: old });
  assert.deepEqual((await call(e, n, '/api/pay/paid', { key: OWNER_KEY })).shopPaid, []);
  assert.deepEqual((await call(e, n, '/api/pay/paid', { key: OWNER_KEY, cancelled: ['o-1'] })).shopPaid.map((x) => x.id), ['paid-1']);
  assert.deepEqual((await call(e, n, '/api/pay/paid', { key: OWNER_KEY, orders: ['o-1'] })).shopPaid.map((x) => x.id), ['paid-1']);
  // Not a list, or not words: nothing breaks.
  assert.deepEqual((await call(e, n, '/api/pay/paid', { key: OWNER_KEY, orders: 'o-1', cancelled: [7, null, {}] })).shopPaid, []);
});

test('12. the link failed: the next tap tries again at once', async () => {
  const e = await gym();
  const n = net();
  n.co.refuse = 1;
  const a = await call(e, n, '/api/pay/request', FEE);
  assert.ok(a.linkError);
  const b = await call(e, n, '/api/pay/request', FEE);
  assert.deepEqual([b.request.id, b.request.url], [a.request.id, 'https://rzp.io/i/link1']);
});

test('12. a tap that waits for another tap’s link stays under the limit of database questions', async () => {
  const e = await gym();
  const n = net();
  // Four open ones at other amounts, and one at this amount whose link another tap makes (and never finishes).
  for (let i = 1; i <= 4; i++) await put(e, { id: `o${i}`, kind: 'fee', ref: 'ms-1', p: 100000 + i, status: 'open', provider: 'razorpay', mode: 'live' });
  await e.WEB.prepare("UPDATE pay_requests SET link_id = 'plink_' || id, link_url = 'https://rzp.io/i/x'").run();
  await put(e, { id: 'same', kind: 'fee', ref: 'ms-1', p: 150000, status: 'open' });
  await e.WEB.prepare("INSERT INTO pay_link_holds (request_id, until) VALUES ('same', '2026-12-27T06:00:20Z')").run();
  e.WEB.countFrom();
  const r = await call(e, n, '/api/pay/request', { ...FEE, key: STAFF_KEY });
  assert.deepEqual([r.request.id, r.request.url], ['same', null]);
  assert.ok(e.WEB.queries <= 40, `${e.WEB.queries} questions`);
});
