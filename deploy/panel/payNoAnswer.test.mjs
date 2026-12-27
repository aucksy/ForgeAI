// node --test deploy/panel (CI: ci.yml "Panel Worker tests"). R-1360 (28 Dec 2026): the payment company gives no answer.
// The desk then hears "nobody knows" (`unsure`, `asked: false`), never "not paid". The company and the gym server are faked.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { handlePay } from './pay.js';
import { seal } from './payCrypto.js';
import { sqliteD1 } from './sqliteD1.mjs';

const KEY = 'staff-key-0123456789abcdef';
const P1 = 'pr_aaaaaaaaaaaaaaaaaaaa';
const P2 = 'pr_bbbbbbbbbbbbbbbbbbbb';
const T0 = Date.parse('2026-12-28T06:00:00Z');
mock.timers.enable({ apis: ['Date'], now: T0 });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Razorpay: `down` = no answer; `held` = the link whose money the bank holds; `paid[link]` = the amount that was paid on it. */
function net() {
  const co = { down: false, held: '', paid: {}, asked: [], cancelled: [] };
  const f = async (url) => {
    const u = String(url);
    if (u.endsWith('/rpc/staff_me')) return json({ gymId: 'gym-1', name: 'Shakti Gym', person: { role: 'staff' } });
    const link = /\/v1\/payment_links\/(plink_\d+)(\/cancel)?$/.exec(u);
    if (!link) return json({ error: 'no route' }, 599);
    (link[2] ? co.cancelled : co.asked).push(link[1]);
    if (co.down) return json({ error: { description: 'down' } }, 502);
    if (link[2]) return json({ id: link[1], status: 'cancelled' });
    if (co.held === link[1]) return json({ id: link[1], status: 'created', payments: [{ payment_id: 'pay_h', status: 'authorized', amount: 150000 }] });
    const p = co.paid[link[1]];
    return json(p ? { id: link[1], status: 'paid', amount_paid: p, payments: [{ payment_id: `pay_${link[1]}`, status: 'captured', amount: p, method: 'upi' }] } : { id: link[1], status: 'created', payments: [] });
  };
  return { f, co };
}

async function gym({ mode = 'live', off = '' } = {}) {
  const e = { WEB: sqliteD1({}), PAYMENTS_MASTER_KEY: Buffer.alloc(32, 7).toString('base64'), JOIN_PAY: 'live', PAY_LIVE: 'on' };
  const creds = await seal(e, { keyId: `rzp_${mode}_AbCdEf123456`, keySecret: 'SeCrEtVaLuE9876543210xyz' });
  await e.WEB.prepare(
    `INSERT INTO pay_connections (gym_id, provider, mode, via, creds, hint, account, hook, status, off_reason, connected_at, updated_at)
     VALUES ('gym-1', 'razorpay', ?, 'keys', ?, '3456', '', 'hook-0123456789abcdef', ?, ?, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
  ).bind(mode, creds, off ? 'off' : 'on', off).run();
  return e;
}

const put = (e, id, n, status = 'open', mode = 'live') =>
  e.WEB.prepare(
    `INSERT INTO pay_requests (id, gym_id, kind, member_id, app_member, ref, amount_p, label, note, upi, payee, created_at, status, provider, mode, link_id, link_url, expires_at)
     VALUES (?, 'gym-1', 'join', '', '', ?, 150000, 'Joining: Monthly', '', '', 'Shakti Gym', '2026-12-28T05:00:00Z', ?, 'razorpay', ?, ?, 'https://rzp.io/i/x', '2026-12-31T05:00:00Z')`,
  ).bind(id, `enq-${n}`, status, mode, `plink_${n}`).run();

async function call(e, n, path, body = {}, now = T0) {
  const req = new Request(`https://app.mettleup.fit/api/pay/${path}`, { method: 'POST', body: JSON.stringify({ key: KEY, ...body }) });
  const res = await handlePay(req, e, new URL(req.url), { fetch: n.f, now });
  return res.json();
}
const one = (r, id) => r.joins.find((j) => j.id === id);

test('no answer of the company: the row of an open and of a closed payment says unsure', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  await put(e, P2, 2, 'cancelled');
  n.co.down = true;
  const r = await call(e, n, 'joins');
  assert.equal(one(r, P1).unsure, true);
  assert.equal(one(r, P2).unsure, true);
  assert.equal(one(r, P1).status, 'open');
});

test('the desk is about to make this person a member: one second later the company is really asked again', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1, 'cancelled');
  n.co.down = true;
  await call(e, n, 'joins');
  assert.equal(one(await call(e, n, 'joins', { enquiry: 'enq-1' }, T0 + 1000), P1).unsure, true, 'a skipped question is not an answer');
  n.co.down = false;
  n.co.paid.plink_1 = 150000;
  const r = one(await call(e, n, 'joins', { enquiry: 'enq-1' }, T0 + 2000), P1);
  assert.equal(r.status, 'paid');
  assert.equal(r.unsure, undefined);
  assert.equal(n.co.asked.length, 3);
});

test('a tap asks about that person only, also behind more open payments than one look can ask', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1, 'cancelled');
  for (let i = 10; i < 25; i++) await put(e, `pr_cccccccccccccccccc${i}`, i);
  n.co.paid.plink_1 = 150000;
  // The tap is the first look: only this person is asked about, so a slow company cannot use up the 6 seconds with the others.
  const r = await call(e, n, 'joins', { enquiry: 'enq-1' });
  assert.equal(one(r, P1).status, 'paid');
  assert.deepEqual(n.co.asked, ['plink_1']);
});

test('still works: the company says "not paid" or "paid": no unsure, and the 5 seconds between two questions stay', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  await put(e, P2, 2);
  n.co.paid.plink_2 = 150000;
  const r = await call(e, n, 'joins');
  assert.equal(one(r, P1).unsure, undefined);
  assert.equal(one(r, P2).status, 'paid');
  const before = n.co.asked.length;
  await call(e, n, 'joins', {}, T0 + 1000);
  assert.equal(n.co.asked.length, before);
});

test('closing before "Make member": no answer gives asked false, the link is closed here, and "Check again" really asks', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  n.co.down = true;
  const r = await call(e, n, 'cancel', { id: P1 });
  assert.equal(r.asked, false);
  assert.equal(r.request.status, 'cancelled');
  assert.equal(one(await call(e, n, 'joins', { enquiry: 'enq-1' }, T0 + 1000), P1).unsure, true);
});

test('still works: closing with an answer says nothing about asked; a payment of one second ago comes back paid', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  await put(e, P2, 2);
  n.co.paid.plink_2 = 150000;
  const open = await call(e, n, 'cancel', { id: P1 });
  assert.equal(open.request.status, 'cancelled');
  assert.equal(open.asked, undefined);
  assert.deepEqual(n.co.cancelled, ['plink_1']);
  const paid = await call(e, n, 'cancel', { id: P2 });
  assert.equal(paid.request.status, 'paid');
  assert.equal(paid.asked, undefined);
});

test('a company that stopped the keys cannot be asked: unsure; a link in test mode is no real money: never unsure', async () => {
  const e = await gym({ off: 'bad_keys' });
  const n = net();
  await put(e, P1, 1);
  assert.equal(one(await call(e, n, 'joins'), P1).unsure, true);
  assert.equal((await call(e, n, 'cancel', { id: P1 })).asked, false);
  const t = await gym({ mode: 'test' });
  await put(t, P1, 1, 'open', 'test');
  n.co.down = true;
  assert.equal(one(await call(t, n, 'joins'), P1).unsure, undefined);
  assert.equal((await call(t, n, 'cancel', { id: P1 })).asked, undefined);
});

// ---- The third reading of 28 Dec 2026 (openspec/changes/paid-or-not-known/review.md C1, C6, C7, C8).
test('after "nobody knows" the next look asks again: silence is never read as an answer', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  n.co.down = true;
  assert.equal((await call(e, n, 'cancel', { id: P1 })).asked, false);
  // The page reads its list one second later, without a person.
  assert.equal(one(await call(e, n, 'joins', {}, T0 + 1000), P1).unsure, true);
  assert.equal(one(await call(e, n, 'joins', {}, T0 + 2000), P1).unsure, true);
  n.co.down = false;
  assert.equal(one(await call(e, n, 'joins', {}, T0 + 3000), P1).unsure, undefined);
});

test('the bank holds the money and Razorpay did not take it yet: nobody knows, and the link stays watched', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  n.co.held = 'plink_1';
  assert.equal(one(await call(e, n, 'joins'), P1).unsure, true);
  assert.equal((await call(e, n, 'cancel', { id: P1 }, T0 + 1000)).asked, false);
  n.co.held = '';
  n.co.paid.plink_1 = 150000;
  assert.equal(one(await call(e, n, 'joins', {}, T0 + 9000), P1).status, 'paid');
});

test('a link that the look did not reach, or that these keys cannot see: nobody knows', async () => {
  const e = await gym();
  const n = net();
  for (let i = 10; i < 25; i++) await put(e, `pr_cccccccccccccccccc${i}`, i);
  const r = await call(e, n, 'joins');
  assert.equal(r.joins.filter((j) => j.unsure).length, 5, '10 were asked, 5 were not');
  // The 5 are reached by the check of every 10 minutes: its answer counts for 15 minutes.
  await e.WEB.prepare("UPDATE pay_requests SET checked_at = '2026-12-28T05:50:00.000Z' WHERE checked_at = ''").run();
  assert.equal((await call(e, n, 'joins', {}, T0 + 1000)).joins.filter((j) => j.unsure).length, 0);

  const test2 = await gym({ mode: 'test' });
  await put(test2, P1, 1);
  await put(test2, P2, 2, 'open', 'test');
  const seen = await call(test2, net(), 'joins');
  assert.equal(one(seen, P1).unsure, true, 'a live link, and only test keys now');
  assert.equal(one(seen, P2).unsure, undefined);
});

test('a short fault of the database never makes "I have paid" vanish: the list is not given at all', async () => {
  const e = await gym();
  const n = net();
  await put(e, P1, 1);
  const real = e.WEB.prepare.bind(e.WEB);
  const broken = (words) => (sql) => {
    if (sql.includes('LEFT JOIN pay_said')) throw new Error(words);
    return real(sql);
  };
  e.WEB.prepare = broken('D1_ERROR: network connection lost');
  assert.equal((await call(e, n, 'joins')).joins, undefined);
  // still works: a database from before that table
  e.WEB.prepare = broken('D1_ERROR: no such table: pay_said');
  assert.equal(one(await call(e, n, 'joins', {}, T0 + 9000), P1).said, false);
});
