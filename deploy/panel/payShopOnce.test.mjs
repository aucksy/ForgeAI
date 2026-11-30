// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-702 H2 (R702-Q3, 30 Nov 2026): a member who taps
// "Pay" on a shop order twice at once gets ONE payment request and ONE company link, the same one both times.
// No real payment company is called: the gym server and Razorpay are faked here (mocked HTTP), D1 is real SQLite.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { handlePay } from './pay.js';
import { sqliteD1 } from './sqliteD1.mjs';

const MASTER = Buffer.alloc(32, 7).toString('base64');
const OWNER_KEY = 'owner-key-0123456789abcdef';
const MEMBER_KEY = 'member-key-0123456789abcdef';
const RZP_ID = 'rzp_test_AbCdEf123456';
const RZP_SECRET = 'SeCrEtVaLuE9876543210xyz';
const M17 = '0017_one_open_shop_request.sql';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const tick = () => new Promise((r) => setImmediate(r));

/** The gym server and Razorpay, faked. Razorpay takes a few turns to make a link, as a real call does. */
function net() {
  const links = [];
  const f = async (url, init = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    if (u.endsWith('/rpc/staff_me')) return json({ gymId: 'gym-1', name: 'Iron Temple', person: { role: 'owner' } });
    if (u.endsWith('/rpc/member_pay_me')) return json({ gymId: 'gym-1', memberId: 'app-1', rosterId: 'm-1', name: 'Asha' });
    if (u.endsWith('/rpc/member_orders')) return json([{ order_id: 'o-1', order_no: 12, total_p: 249900, status: 'ordered' }]);
    if (/api\.razorpay\.com\/v1\/payment_links\?count=1$/.test(u)) return json({ items: [] });
    if (method === 'POST' && /api\.razorpay\.com\/v1\/payment_links$/.test(u)) {
      for (let i = 0; i < 5; i++) await tick();
      const n = links.push(JSON.parse(init.body));
      return json({ id: `plink_${n}`, short_url: `https://rzp.io/i/link${n}`, status: 'created' });
    }
    return json({ error: 'no route ' + u }, 599);
  };
  return { f, links };
}

async function call(e, path, body, n) {
  const req = new Request(`https://app.mettleup.fit${path}`, { method: 'POST', body: JSON.stringify(body) });
  const res = await handlePay(req, e, new URL(req.url), { fetch: n.f, sleep: () => new Promise((r) => setTimeout(r, 2)) });
  return { status: res.status, body: await res.json() };
}

async function connected(skip = []) {
  const e = { WEB: sqliteD1({ skip }), PAYMENTS_MASTER_KEY: MASTER };
  const n = net();
  await call(e, '/api/pay/desk', { key: OWNER_KEY, upiId: 'gym@okhdfc', payee: 'Iron Temple' }, n);
  const c = await call(e, '/api/pay/connect', { key: OWNER_KEY, provider: 'razorpay', fields: { keyId: RZP_ID, keySecret: RZP_SECRET } }, n);
  assert.equal(c.status, 200);
  return { e, n };
}

const shopRows = (e) => e.WEB.sqlite.prepare("SELECT id, status, link_url FROM pay_requests WHERE kind = 'shop' ORDER BY created_at").all();
const pay = (e, n) => call(e, '/api/pay/shop', { memberKey: MEMBER_KEY, orderId: 'o-1' }, n);

test('two Pay taps at once on one order: one request, one company link, both taps get the same link', async () => {
  const { e, n } = await connected();
  const [a, b] = await Promise.all([pay(e, n), pay(e, n)]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(n.links.length, 1, 'the company was asked for one link');
  assert.equal(shopRows(e).length, 1, 'one payment request for the order');
  assert.equal(a.body.request.id, b.body.request.id);
  assert.equal(a.body.request.url, 'https://rzp.io/i/link1');
  assert.equal(b.body.request.url, 'https://rzp.io/i/link1');
});

test('three taps at once, then a fourth later: still one request and one link', async () => {
  const { e, n } = await connected();
  const all = await Promise.all([pay(e, n), pay(e, n), pay(e, n)]);
  const later = await pay(e, n);
  assert.equal(n.links.length, 1);
  assert.equal(shopRows(e).length, 1);
  for (const r of [...all, later]) assert.equal(r.body.request.url, 'https://rzp.io/i/link1');
});

test('the link failed the first time: the hold ends, the next tap makes the link', async () => {
  const { e, n } = await connected();
  const real = n.f;
  let refuse = true;
  n.f = async (url, init = {}) => {
    if (refuse && (init.method || 'GET') === 'POST' && /payment_links$/.test(String(url))) return json({ error: { description: 'down' } }, 500);
    return real(url, init);
  };
  const first = await pay(e, n);
  assert.equal(first.status, 200);
  assert.equal(first.body.request.url, null, 'no link yet: the UPI QR still shows');
  refuse = false;
  const again = await pay(e, n);
  assert.equal(again.body.request.id, first.body.request.id);
  assert.equal(again.body.request.url, 'https://rzp.io/i/link1');
  assert.equal(n.links.length, 1);
});

test('the database refuses a second open request for one order; a closed one does not block a new one', async () => {
  const { e } = await connected();
  const db = e.WEB.sqlite;
  const add = (id, status) =>
    db.prepare("INSERT INTO pay_requests (id, gym_id, kind, ref, amount_p, status, created_at) VALUES (?, 'gym-1', 'shop', 'o-9', 1000, ?, ?)").run(id, status, new Date().toISOString());
  add('pr_a', 'cancelled');
  add('pr_b', 'open');
  assert.throws(() => add('pr_c', 'open'), /UNIQUE/);
  add('pr_d', 'paid');
  // Fees are not touched: the desk's own rules keep one per due and amount (createRequest).
  db.prepare("INSERT INTO pay_requests (id, gym_id, kind, ref, amount_p, status, created_at) VALUES ('pr_f1', 'gym-1', 'fee', 'ms-1', 1000, 'open', '')").run();
  db.prepare("INSERT INTO pay_requests (id, gym_id, kind, ref, amount_p, status, created_at) VALUES ('pr_f2', 'gym-1', 'fee', 'ms-1', 2000, 'open', '')").run();
});

test('the migration closes extra open requests for one order and keeps the newest; run twice it changes nothing more', async () => {
  const e = { WEB: sqliteD1({ skip: [M17] }), PAYMENTS_MASTER_KEY: MASTER };
  const db = e.WEB.sqlite;
  const add = (id, ref, status, at) =>
    db.prepare("INSERT INTO pay_requests (id, gym_id, kind, ref, amount_p, status, created_at) VALUES (?, 'gym-1', 'shop', ?, 1000, ?, ?)").run(id, ref, status, at);
  add('pr_1', 'o-1', 'open', '2026-11-30T08:00:00.000Z');
  add('pr_2', 'o-1', 'open', '2026-11-30T08:00:01.000Z');
  add('pr_3', 'o-1', 'open', '2026-11-30T08:00:01.000Z');
  add('pr_4', 'o-2', 'open', '2026-11-30T08:00:00.000Z');
  add('pr_5', 'o-2', 'paid', '2026-11-30T07:00:00.000Z');
  const sql = readFileSync(new URL(`./migrations/${M17}`, import.meta.url), 'utf8');
  db.exec(sql);
  db.exec(sql);
  const st = Object.fromEntries(db.prepare('SELECT id, status FROM pay_requests').all().map((r) => [r.id, r.status]));
  assert.deepEqual(st, { pr_1: 'cancelled', pr_2: 'cancelled', pr_3: 'open', pr_4: 'open', pr_5: 'paid' });
});

test('before the migration is applied live: one tap still makes its request and link, as today', async () => {
  const { e, n } = await connected([M17]);
  const r = await pay(e, n);
  assert.equal(r.status, 200);
  assert.equal(r.body.request.url, 'https://rzp.io/i/link1');
  assert.equal((await pay(e, n)).body.request.id, r.body.request.id, 'a later tap: the same request');
  assert.equal(n.links.length, 1);
});
