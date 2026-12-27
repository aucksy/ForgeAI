// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). R-507: the desk's fee requests become member notes
// (payFeed.js). D1 is a real SQLite database built from the real migrations; the gym server is a stand-in.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { sqliteD1 } from '../panel/sqliteD1.mjs';
import { FEED_WINDOW_MS, feedCalls, feedFeeRequests, feedPaidOnline, feeItems, paidItems, resetPayFeed } from './payFeed.js';
import { everyMinute } from './worker.js';

const GYM = '11111111-2222-3333-4444-555555555555';
const NOW = Date.parse('2026-11-14T06:00:00.000Z');

beforeEach(() => resetPayFeed());

function addRequest(db, { id, kind = 'fee', member = 'r-asha', status = 'open', label = 'Monthly plan', at = NOW - 60_000 }) {
  db.sqlite
    .prepare('INSERT INTO pay_requests (id, gym_id, kind, member_id, amount_p, label, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, GYM, kind, member, 150000, label, status, new Date(at).toISOString());
}

function server(answer = () => ({ ok: true, notes: 1 }), fn = 'hq_fee_request_notes') {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u === `https://db.test/rest/v1/rpc/${fn}`) {
      assert.equal(init.headers.apikey, 'hq-key');
      const body = JSON.parse(init.body);
      calls.push(body.p_items);
      const a = answer(body.p_items);
      return new Response(JSON.stringify(a.body ?? a), { status: a.status ?? 200 });
    }
    throw new Error(`unexpected call ${u}`);
  };
  return { fetchImpl, calls };
}

test('only open fee requests of the last minutes go, with the list id and the label, never the amount', async () => {
  const db = sqliteD1();
  addRequest(db, { id: 'pr_aaaaaaaa01' });
  addRequest(db, { id: 'pr_aaaaaaaa02', status: 'paid' });
  addRequest(db, { id: 'pr_aaaaaaaa03', kind: 'shop', member: '' });
  addRequest(db, { id: 'pr_aaaaaaaa04', at: NOW - 8 * 86400000 });
  const { fetchImpl, calls } = server();
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl, now: NOW }), { fees: 1, notes: 1 });
  assert.deepEqual(calls, [[{ id: 'pr_aaaaaaaa01', gymId: GYM, rosterId: 'r-asha', label: 'Monthly plan' }]]);
  assert.ok(!JSON.stringify(calls).includes('150000'));
});

// R-1368 (A-13): a desk that tries the payment company in test mode never sends a real "please pay" to a real phone.
test('R-1368: a request with only a TEST link never becomes a pop-up; with the gym\'s UPI ID, a live link or no link it does', async () => {
  const db = sqliteD1();
  const add = (id, { upi = '', provider = '', mode = '', at }) => {
    addRequest(db, { id, at });
    db.sqlite.prepare('UPDATE pay_requests SET upi = ?, provider = ?, mode = ? WHERE id = ?').run(upi, provider, mode, id);
  };
  add('pr_testlink01', { provider: 'razorpay', mode: 'test' });
  add('pr_testupi01', { provider: 'razorpay', mode: 'test', upi: 'gym@bank' });
  add('pr_livelink01', { provider: 'razorpay', mode: 'live' });
  add('pr_nolink0001', {});
  // Made 5 seconds ago, and its link is still being made: wait, for it may become a test link.
  add('pr_justmade01', { at: NOW - 5_000 });
  const { fetchImpl, calls } = server();
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  await feedFeeRequests(env, { fetchImpl, now: NOW });
  assert.deepEqual(calls.map((c) => c.map((x) => x.id).sort()), [['pr_livelink01', 'pr_nolink0001', 'pr_testupi01']]);
  assert.equal(db.sqlite.prepare("SELECT fee_fed_at AS m FROM pay_requests WHERE id = 'pr_testlink01'").get().m, '');
  assert.equal(db.sqlite.prepare("SELECT fee_fed_at AS m FROM pay_requests WHERE id = 'pr_justmade01'").get().m, '');
  // A minute later its link is there, and it is a live one: now it goes, and nothing else goes a second time.
  db.sqlite.prepare("UPDATE pay_requests SET provider = 'razorpay', mode = 'live' WHERE id = 'pr_justmade01'").run();
  await feedFeeRequests(env, { fetchImpl, now: NOW + 60_000 });
  assert.deepEqual(calls[1].map((x) => x.id), ['pr_justmade01']);
  // The gym saves its UPI ID and the desk asks again: the same request can now be paid, so it goes, once.
  db.sqlite.prepare("UPDATE pay_requests SET upi = 'gym@bank' WHERE id = 'pr_testlink01'").run();
  await feedFeeRequests(env, { fetchImpl, now: NOW + 120_000 });
  await feedFeeRequests(env, { fetchImpl, now: NOW + 180_000 });
  assert.deepEqual(calls.slice(2).map((c) => c.map((x) => x.id)), [['pr_testlink01']]);
});

test('a request handed once is not handed again by this copy; a new one is', async () => {
  const db = sqliteD1();
  addRequest(db, { id: 'pr_bbbbbbbb01' });
  const { fetchImpl, calls } = server();
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  await feedFeeRequests(env, { fetchImpl, now: NOW });
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl, now: NOW + 60_000 }), { fees: 0, notes: 0 });
  addRequest(db, { id: 'pr_bbbbbbbb02', at: NOW + 30_000 });
  await feedFeeRequests(env, { fetchImpl, now: NOW + 120_000 });
  assert.deepEqual(calls.map((c) => c.map((x) => x.id)), [['pr_bbbbbbbb01'], ['pr_bbbbbbbb02']]);
});

test('a failed hand is tried again by the next run; the server not ready yet is quiet', async () => {
  const db = sqliteD1();
  addRequest(db, { id: 'pr_cccccccc01' });
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  const down = server(() => ({ status: 503, body: { message: 'down' } }));
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl: down.fetchImpl, now: NOW }), { skipped: 'error' });
  const notReady = server(() => ({ status: 404, body: { code: 'PGRST202', message: 'no function' } }));
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl: notReady.fetchImpl, now: NOW }), { skipped: 'not-ready' });
  const up = server();
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl: up.fetchImpl, now: NOW + 60_000 }), { fees: 1, notes: 1 });
});

test('off without D1 or the server key; a broken D1 never throws', async () => {
  assert.deepEqual(await feedFeeRequests({ SUPABASE_URL: 'x', SUPABASE_HQ_KEY: 'y' }), { skipped: 'off' });
  assert.deepEqual(await feedFeeRequests({ WEB: sqliteD1() }), { skipped: 'off' });
  const broken = { prepare: () => { throw new Error('no such table'); } };
  assert.deepEqual(await feedFeeRequests({ WEB: broken, SUPABASE_URL: 'x', SUPABASE_HQ_KEY: 'y' }), { skipped: 'd1' });
});

test('feeItems drops rows that are not a request of a gym member', () => {
  assert.deepEqual(
    feeItems([
      { id: 'pr_dddddddd01', gym_id: GYM, member_id: 'r1', label: 'Monthly' },
      { id: 'x', gym_id: GYM, member_id: 'r1' },
      { id: 'pr_dddddddd02', gym_id: 'not-a-gym', member_id: 'r1' },
      { id: 'pr_dddddddd03', gym_id: GYM, member_id: '' },
      null,
    ]),
    [{ id: 'pr_dddddddd01', gymId: GYM, rosterId: 'r1', label: 'Monthly' }],
  );
});

test('the every-minute run feeds the fee requests, then still sends the phone pop-ups', async () => {
  const db = sqliteD1();
  addRequest(db, { id: 'pr_eeeeeeee01', at: Date.now() - 60_000 });
  const { fetchImpl, calls } = server();
  // No FCM key: the pop-up part stops at once, as it does live without the secret.
  const out = await everyMinute({ WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' }, { fetchImpl });
  assert.deepEqual(out, { skipped: 'no-secret' });
  assert.equal(calls.length, 1);
});

// R-506 (0075): what members paid online becomes a gym alert.
const APP = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

function addPaid(db, { id, kind = 'fee', member = 'r-asha', app = '', provider = 'razorpay', label = 'Monthly plan', at = NOW - 60_000, mode = 'live' }) {
  db.sqlite
    .prepare(
      `INSERT INTO pay_requests (id, gym_id, kind, member_id, app_member, amount_p, label, status, provider, paid_p, paid_at, created_at, mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, ?)`,
    )
    .run(id, GYM, kind, member, app, 150000, label, provider, 150000, new Date(at).toISOString(), new Date(at - 600_000).toISOString(), mode);
}

test('online payments of the last minutes become gym alerts; the desk taps and old ones do not; never the amount', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_ffffffff01' });
  addPaid(db, { id: 'pr_ffffffff02', kind: 'shop', member: '', app: APP, label: 'Order 12' });
  addPaid(db, { id: 'pr_ffffffff03', provider: '' });
  addPaid(db, { id: 'pr_ffffffff04', at: NOW - 8 * 86400000 });
  // R-945 G2: a test-card payment is no money; the desk must never hand over goods for it (pay.js isRealMoney).
  addPaid(db, { id: 'pr_ffffffff06', mode: 'test' });
  addRequest(db, { id: 'pr_ffffffff05' });
  const { fetchImpl, calls } = server(() => ({ ok: true, alerts: 2 }), 'hq_paid_alerts');
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  assert.deepEqual(await feedPaidOnline(env, { fetchImpl, now: NOW }), { paid: 2, alerts: 2 });
  assert.deepEqual(calls, [
    [
      { id: 'pr_ffffffff01', gymId: GYM, kind: 'fee', rosterId: 'r-asha', appMember: '', label: 'Monthly plan' },
      { id: 'pr_ffffffff02', gymId: GYM, kind: 'shop', rosterId: '', appMember: APP, label: 'Order 12' },
    ],
  ]);
  assert.ok(!JSON.stringify(calls).includes('150000'));
  // Handed once: the next minute calls nobody.
  assert.deepEqual(await feedPaidOnline(env, { fetchImpl, now: NOW + 60_000 }), { paid: 0, alerts: 0 });
  assert.equal(calls.length, 1);
});

test('online payments: a server without 0075 is quiet, a failure is tried again', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_gggggggg01' });
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  const notReady = server(() => ({ status: 404, body: { code: 'PGRST202', message: 'no function' } }), 'hq_paid_alerts');
  assert.deepEqual(await feedPaidOnline(env, { fetchImpl: notReady.fetchImpl, now: NOW }), { skipped: 'not-ready' });
  const up = server(() => ({ ok: true, alerts: 1 }), 'hq_paid_alerts');
  assert.deepEqual(await feedPaidOnline(env, { fetchImpl: up.fetchImpl, now: NOW + 60_000 }), { paid: 1, alerts: 1 });
  assert.deepEqual(await feedPaidOnline({ WEB: db }), { skipped: 'off' });
});

test('paidItems keeps only real requests; a bad app member id is dropped, not sent', () => {
  assert.deepEqual(
    paidItems([
      { id: 'pr_hhhhhhhh01', gym_id: GYM, kind: 'shop', member_id: '', app_member: 'not-a-uuid', label: 'Order 3' },
      { id: 'pr_hhhhhhhh02', gym_id: GYM, kind: 'gift', member_id: 'r1' },
      { id: 'bad', gym_id: GYM, kind: 'fee' },
      null,
    ]),
    [{ id: 'pr_hhhhhhhh01', gymId: GYM, kind: 'shop', rosterId: '', appMember: '', label: 'Order 3' }],
  );
});

test('the feeds take their server calls off the pop-ups budget', () => {
  assert.equal(feedCalls({ skipped: 'off' }), 0);
  assert.equal(feedCalls({ skipped: 'd1' }), 0);
  assert.equal(feedCalls({ fees: 0, notes: 0 }), 0);
  assert.equal(feedCalls({ fees: 3, notes: 2 }), 1);
  assert.equal(feedCalls({ paid: 1, alerts: 1 }), 1);
  assert.equal(feedCalls({ skipped: 'error' }), 1);
  assert.equal(feedCalls({ skipped: 'not-ready' }), 1);
});

test('R-945: after a 3-hour outage the waiting requests and payments still go, once; a day-old request is not sent', async () => {
  const db = sqliteD1();
  addRequest(db, { id: 'pr_hhhhhhhh01', at: NOW - 3 * 3600000 });
  addRequest(db, { id: 'pr_hhhhhhhh02', at: NOW - 2 * 86400000 });
  addRequest(db, { id: 'pr_hhhhhhhh03', member: 'x'.repeat(80) });
  addPaid(db, { id: 'pr_hhhhhhhh04', at: NOW - 3 * 3600000 });
  const env = { WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };
  const fees = server();
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl: fees.fetchImpl, now: NOW }), { fees: 1, notes: 1 });
  assert.deepEqual(fees.calls.map((c) => c.map((x) => x.id)), [['pr_hhhhhhhh01']], 'a 2-day-old note may already be settled at the desk');
  const paid = server(() => ({ ok: true, alerts: 1 }), 'hq_paid_alerts');
  assert.deepEqual(await feedPaidOnline(env, { fetchImpl: paid.fetchImpl, now: NOW }), { paid: 1, alerts: 1 });
  // Each one carries its own mark in D1: handed, late, or a row the feed cannot read. None blocks the queue.
  const marks = Object.fromEntries(db.sqlite.prepare("SELECT id, fee_fed_at, paid_fed_at FROM pay_requests WHERE id LIKE 'pr_hhhh%'").all()
    .map((r) => [r.id, [r.fee_fed_at !== '' ? r.fee_fed_at.slice(0, 4) : '', r.paid_fed_at !== '' ? r.paid_fed_at.slice(0, 4) : '']]));
  assert.deepEqual(marks, { pr_hhhhhhhh01: ['2026', ''], pr_hhhhhhhh02: ['late', ''], pr_hhhhhhhh03: ['skip', ''], pr_hhhhhhhh04: ['', '2026'] });
  // A new copy of the Worker (nothing in memory) hands nothing again.
  resetPayFeed();
  assert.deepEqual(await feedFeeRequests(env, { fetchImpl: fees.fetchImpl, now: NOW + 60_000 }), { fees: 0, notes: 0 });
  assert.deepEqual(await feedPaidOnline(env, { fetchImpl: paid.fetchImpl, now: NOW + 60_000 }), { paid: 0, alerts: 0 });
});
