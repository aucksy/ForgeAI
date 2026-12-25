// node --test deploy/panel (CI: ci.yml "Panel Worker tests"). R-915 G2 A5: after "Remove test member" (supabase 0132) the
// panel asks this Worker to delete that person's online-payment rows. The Worker deletes ONLY ids the gym server says
// were removed at that owner's TEST gym (owner_test_removed_ids), and only that gym's rows. Fake ids and keys only.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handlePay, markPaid } from './pay.js';
import { sqliteD1 } from './sqliteD1.mjs';

const OWNER_KEY = 'owner-key-0123456789abcdef';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function gymServer(answer) {
  const calls = [];
  const f = async (url, init) => {
    const fn = String(url).split('/rpc/')[1];
    calls.push({ fn, body: JSON.parse(init.body) });
    if (fn === 'owner_test_removed_ids') return answer(JSON.parse(init.body));
    return json({ message: 'unexpected' }, 400);
  };
  return { f, calls };
}

async function seed(db) {
  const row = (id, gym, kind, member, app, ref) =>
    db
      .prepare(
        `INSERT INTO pay_requests (id, gym_id, kind, member_id, app_member, ref, amount_p, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 100, '2026-12-05T00:00:00Z')`,
      )
      .bind(id, gym, kind, member, app, ref)
      .run();
  await row('pr_fee_ravi', 'gym-t', 'fee', 'm-x', '', 'ms-x');
  await row('pr_shop_ravi', 'gym-t', 'shop', '', 'app-x', 'order-x');
  await row('pr_join_ravi', 'gym-t', 'join', '', '', 'enq-x2');
  await row('pr_fee_anita', 'gym-t', 'fee', 'm-y', '', 'ms-y');
  await row('pr_fee_real', 'gym-r', 'fee', 'm-x', '', 'ms-x');
  await db.prepare("INSERT INTO pay_events (provider, payment_id, request_id, at) VALUES ('razorpay', 'pay_1', 'pr_fee_ravi', 'now'), ('razorpay', 'pay_2', 'pr_fee_anita', 'now')").run();
  await db.prepare("INSERT INTO pay_said (request_id, at) VALUES ('pr_join_ravi', 'now')").run();
}

const post = (body) =>
  new Request('https://app.mettleup.fit/api/pay/remove-test-member', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

const ids = async (db) => (await db.prepare('SELECT id FROM pay_requests ORDER BY id').all()).results.map((r) => r.id);

test('removes only the removed person\'s rows at that test gym', async () => {
  const env = { WEB: sqliteD1() };
  await seed(env.WEB);
  const server = gymServer(() => json({ ok: true, gymId: 'gym-t', ids: ['m-x', 'ms-x', 'app-x', 'order-x', 'enq-x2'] }));
  const res = await handlePay(post({ key: OWNER_KEY }), env, new URL('https://app.mettleup.fit/api/pay/remove-test-member'), { fetch: server.f });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.removed, 3);
  assert.deepEqual(await ids(env.WEB), ['pr_fee_anita', 'pr_fee_real']);
  assert.equal((await env.WEB.prepare("SELECT COUNT(*) AS n FROM pay_events WHERE request_id = 'pr_fee_ravi'").first()).n, 0);
  assert.equal((await env.WEB.prepare("SELECT COUNT(*) AS n FROM pay_events WHERE request_id = 'pr_fee_anita'").first()).n, 1);
  assert.equal((await env.WEB.prepare('SELECT COUNT(*) AS n FROM pay_said').first()).n, 0);
  assert.deepEqual(server.calls[0], { fn: 'owner_test_removed_ids', body: { p_key: OWNER_KEY } });
});

test('a real gym, a desk key or a bad key deletes nothing', async () => {
  for (const [message, status, code] of [
    ['NOT_TEST_GYM', 400, 'NOT_TEST_GYM'],
    ['OWNER_ONLY', 400, 'OWNER_ONLY'],
    ['BAD_KEY', 400, 'BAD_KEY'],
  ]) {
    const env = { WEB: sqliteD1() };
    await seed(env.WEB);
    const server = gymServer(() => json({ message }, status));
    const res = await handlePay(post({ key: OWNER_KEY }), env, new URL('https://app.mettleup.fit/api/pay/remove-test-member'), { fetch: server.f });
    assert.equal((await res.json()).error, code);
    assert.equal((await ids(env.WEB)).length, 5);
  }
});

test('a short or missing key is refused before the gym server is asked', async () => {
  const env = { WEB: sqliteD1() };
  const server = gymServer(() => json({ ok: true, gymId: 'gym-t', ids: [] }));
  const res = await handlePay(post({}), env, new URL('https://app.mettleup.fit/api/pay/remove-test-member'), { fetch: server.f });
  assert.equal((await res.json()).error, 'BAD_KEY');
  assert.equal(server.calls.length, 0);
});

test('R-1254: a payment that is reported while its request goes leaves no row; a live request is paid as before', async () => {
  const db = sqliteD1();
  await seed(db);
  const read = (id) => db.prepare('SELECT * FROM pay_requests WHERE id = ?').bind(id).first();
  await db.prepare("UPDATE pay_requests SET provider = 'razorpay'").run();
  const gone = await read('pr_shop_ravi');
  await db.prepare("DELETE FROM pay_requests WHERE id = 'pr_shop_ravi'").run();
  assert.equal(await markPaid(db, { provider: 'razorpay', requestId: gone.id, paymentId: 'pay_gone', amountP: 100, row: gone }), 'duplicate');
  const events = async (p) => (await db.prepare('SELECT COUNT(*) AS n FROM pay_events WHERE payment_id = ?').bind(p).first()).n;
  assert.equal(await events('pay_gone'), 0);
  assert.equal(await markPaid(db, { provider: 'razorpay', requestId: 'pr_join_ravi', paymentId: 'pay_live', amountP: 100 }), 'paid');
  assert.equal(await events('pay_live'), 1);
});
