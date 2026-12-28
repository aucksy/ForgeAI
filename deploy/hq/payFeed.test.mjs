// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). R-507: the desk's fee requests become member notes
// (payFeed.js). D1 is a real SQLite database built from the real migrations; the gym server is a stand-in.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { sqliteD1 } from '../panel/sqliteD1.mjs';
import { FEED_WINDOW_MS, feedCalls, feedFeeRequests, feedPaidDone, feedPaidOnline, feeItems, paidItems, resetPayFeed } from './payFeed.js';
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

function addPaid(db, { id, kind = 'fee', member = 'r-asha', app = '', provider = 'razorpay', label = 'Monthly plan', at = NOW - 60_000, mode = 'live',
  ref = '', paidP = 150000, recorded = '', fed = '' }) {
  db.sqlite
    .prepare(
      `INSERT INTO pay_requests (id, gym_id, kind, member_id, app_member, ref, amount_p, label, status, provider, paid_p, paid_at, created_at, mode, recorded_at, paid_fed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, GYM, kind, member, app, ref, 150000, label, provider, paidP, new Date(at).toISOString(), new Date(at - 600_000).toISOString(), mode, recorded, fed);
}

test('online payments of the last minutes become gym alerts; the desk taps and old ones do not; the amount goes only with a plan', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_ffffffff01', ref: 'ms-asha' });
  addPaid(db, { id: 'pr_ffffffff02', kind: 'shop', member: '', app: APP, label: 'Order 12', ref: 'order-12' });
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
      { id: 'pr_ffffffff01', gymId: GYM, kind: 'fee', rosterId: 'r-asha', appMember: '', label: 'Monthly plan',
        membershipId: 'ms-asha', paidP: 150000, paidAt: new Date(NOW - 60_000).toISOString() },
      { id: 'pr_ffffffff02', gymId: GYM, kind: 'shop', rosterId: '', appMember: APP, label: 'Order 12' },
    ],
  ]);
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

// R-1312 (gym server 0210): the fee alert and the fee reminder count money that was paid online and has no receipt yet.
const paidAt = new Date(NOW - 60_000).toISOString();
const ENV = (db) => ({ WEB: db, SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' });
const markOf = (db, id) => db.sqlite.prepare('SELECT paid_fed_at FROM pay_requests WHERE id = ?').get(id).paid_fed_at;

/** Runs fn with console.warn and console.error kept. -> the lines */
async function quietly(fn) {
  const lines = [];
  const { warn, error } = console;
  console.warn = (...a) => lines.push(a.join(' '));
  console.error = (...a) => lines.push(a.join(' '));
  try {
    await fn();
  } finally {
    Object.assign(console, { warn, error });
  }
  return lines;
}

test('R-1312: paidItems: a fee without a receipt has its plan, amount and time; every other item goes without them', () => {
  const row = { gym_id: GYM, kind: 'fee', member_id: 'r1', app_member: '', label: 'Monthly', ref: 'ms-1', paid_p: 150000, paid_at: paidAt, recorded_at: '' };
  const base = { gymId: GYM, kind: 'fee', rosterId: 'r1', appMember: '', label: 'Monthly' };
  const extra = { membershipId: 'ms-1', paidP: 150000, paidAt };
  const cases = [
    ['pr_iiiiiiii01', {}, extra],
    ['pr_iiiiiiii02', { kind: 'shop' }, { kind: 'shop' }],
    ['pr_iiiiiiii03', { recorded_at: paidAt }, {}],
    ['pr_iiiiiiii04', { ref: '' }, {}],
    ['pr_iiiiiiii05', { ref: 'x'.repeat(65) }, {}],
    ['pr_iiiiiiii06', { ref: 'x'.repeat(64) }, { ...extra, membershipId: 'x'.repeat(64) }],
    ['pr_iiiiiiii07', { paid_p: 0 }, {}],
    ['pr_iiiiiiii08', { paid_p: -5 }, {}],
    ['pr_iiiiiiii09', { paid_p: 1.5 }, {}],
    ['pr_iiiiiiii10', { paid_p: 'much' }, {}],
    ['pr_iiiiiiii11', { paid_p: null }, {}],
    ['pr_iiiiiiii12', { paid_at: 'yesterday' }, {}],
    ['pr_iiiiiiii13', { ref: 'ms-1\u0000' }, {}],
    ['pr_iiiiiiii14', { ref: 'ms 1' }, {}],
  ];
  assert.deepEqual(
    paidItems(cases.map(([id, over]) => ({ ...row, id, ...over }))),
    cases.map(([id, , want]) => ({ id, ...base, ...want })),
  );
});

test('R-1312: an id in rowsFailed keeps its empty mark and is handed again; the others are marked', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_jjjjjjjj01', ref: 'ms-1' });
  addPaid(db, { id: 'pr_jjjjjjjj02', ref: 'ms-2' });
  const bad = server(() => ({ ok: true, alerts: 2, rowsFailed: ['pr_jjjjjjjj02'] }), 'hq_paid_alerts');
  const lines = await quietly(() => feedPaidOnline(ENV(db), { fetchImpl: bad.fetchImpl, now: NOW }));
  assert.equal(markOf(db, 'pr_jjjjjjjj01'), new Date(NOW).toISOString());
  assert.equal(markOf(db, 'pr_jjjjjjjj02'), '');
  assert.equal(lines.length, 1);
  assert.match(lines[0], /not written.* 1$/, 'the number only');
  assert.ok(!lines[0].includes('pr_'));
  // The same copy of the Worker, one minute later: only that one goes again.
  const up = server(() => ({ ok: true, alerts: 1, rowsFailed: [] }), 'hq_paid_alerts');
  assert.deepEqual(await feedPaidOnline(ENV(db), { fetchImpl: up.fetchImpl, now: NOW + 60_000 }), { paid: 1, alerts: 1 });
  assert.deepEqual(up.calls.map((c) => c.map((x) => x.id)), [['pr_jjjjjjjj02']]);
  assert.equal(markOf(db, 'pr_jjjjjjjj02'), new Date(NOW + 60_000).toISOString());
});

test('R-1312: a payment of more than 3 days ago whose row fails is marked: it can not stand in front of a new one for days', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_pppppppp01', ref: 'ms-1', at: NOW - 3 * 86400000 - 60_000 });
  addPaid(db, { id: 'pr_pppppppp02', ref: 'ms-2', at: NOW - 3 * 86400000 + 60_000 });
  const bad = server((items) => ({ ok: true, alerts: 2, rowsFailed: items.map((x) => x.id) }), 'hq_paid_alerts');
  await quietly(() => feedPaidOnline(ENV(db), { fetchImpl: bad.fetchImpl, now: NOW }));
  assert.equal(markOf(db, 'pr_pppppppp01'), new Date(NOW).toISOString());
  assert.equal(markOf(db, 'pr_pppppppp02'), '');
});

test('R-1312: 150 payments, and HQ was off for 26 hours: all are handed in 2 runs, each one time', async () => {
  const db = sqliteD1();
  const ids = Array.from({ length: 150 }, (_, i) => `pr_kkkkkkkk${String(i).padStart(3, '0')}`);
  ids.forEach((id, i) => addPaid(db, { id, ref: `ms-${i}`, at: NOW - 26 * 3600000 + i * 1000 }));
  const { fetchImpl, calls } = server((items) => ({ ok: true, alerts: items.length }), 'hq_paid_alerts');
  assert.deepEqual(await feedPaidOnline(ENV(db), { fetchImpl, now: NOW }), { paid: 100, alerts: 100 });
  assert.deepEqual(await feedPaidOnline(ENV(db), { fetchImpl, now: NOW + 60_000 }), { paid: 50, alerts: 50 });
  assert.deepEqual(await feedPaidOnline(ENV(db), { fetchImpl, now: NOW + 120_000 }), { paid: 0, alerts: 0 });
  assert.deepEqual(calls.flat().map((x) => x.id), ids);
  assert.ok(calls.flat().every((x) => x.membershipId && x.paidP === 150000 && x.paidAt));
});

function doneServer(answer = (ids) => ({ ok: true, done: ids.length })) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    assert.equal(String(url), 'https://db.test/rest/v1/rpc/hq_paid_done');
    const { p_ids: ids } = JSON.parse(init.body);
    calls.push(ids);
    const a = answer(ids);
    return new Response(JSON.stringify(a.body ?? a), { status: a.status ?? 200 });
  };
  return { fetchImpl, calls };
}

test('R-1312: a receipt that is saved is said to the gym server once; nothing else is; a quiet minute calls nobody', async () => {
  const db = sqliteD1();
  const fed = paidAt;
  addPaid(db, { id: 'pr_llllllll01', recorded: paidAt, fed, at: NOW - 3600000 });
  addPaid(db, { id: 'pr_llllllll02', recorded: paidAt, fed, at: NOW - 7200000 });
  addPaid(db, { id: 'pr_llllllll03', fed });
  addPaid(db, { id: 'pr_llllllll04', recorded: paidAt });
  addPaid(db, { id: 'pr_llllllll05', recorded: paidAt, fed: 'skipped' });
  addPaid(db, { id: 'pr_llllllll06', recorded: paidAt, fed: 'before-0019' });
  addPaid(db, { id: 'pr_llllllll07', recorded: paidAt, fed: 'done' });
  addPaid(db, { id: 'pr_llllllll08', recorded: paidAt, fed, kind: 'shop' });
  addPaid(db, { id: 'pr_llllllll09', recorded: paidAt, fed, mode: 'test' });
  addPaid(db, { id: 'pr_llllllll10', recorded: paidAt, fed, at: NOW - 15 * 86400000 });
  const { fetchImpl, calls } = doneServer();
  assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl, now: NOW }), { done: 2 });
  assert.deepEqual(calls, [['pr_llllllll02', 'pr_llllllll01']], 'the oldest first');
  assert.equal(markOf(db, 'pr_llllllll01'), 'done');
  assert.equal(markOf(db, 'pr_llllllll03'), fed);
  assert.equal(markOf(db, 'pr_llllllll04'), '', 'its alert still has to go');
  resetPayFeed();
  assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl, now: NOW + 60_000 }), { done: 0 });
  assert.equal(calls.length, 1);
});

test('R-1312: the look for saved receipts reads by the mark and its time, not every paid fee there ever was', async () => {
  const db = sqliteD1();
  let sql = '';
  const watched = { prepare: (q) => ((sql = q), db.prepare(q)) };
  await feedPaidDone({ ...ENV(db), WEB: watched }, { fetchImpl: doneServer().fetchImpl, now: NOW });
  const plan = db.sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(paidAt, paidAt).map((r) => r.detail).join(' | ');
  assert.match(plan, /pay_requests_paid_feed \(status=\? AND paid_fed_at>\? AND paid_fed_at<\?\)/);
});

test('R-1312: the mark "done" comes only after a good answer; a server without 0210 is quiet and warns one time', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_mmmmmmmm01', recorded: paidAt, fed: paidAt });
  const notReady = doneServer(() => ({ status: 404, body: { code: 'PGRST202', message: 'no function' } }));
  const down = doneServer(() => ({ status: 503, body: { message: 'down' } }));
  const lines = await quietly(async () => {
    assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl: notReady.fetchImpl, now: NOW }), { skipped: 'not-ready' });
    assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl: notReady.fetchImpl, now: NOW }), { skipped: 'not-ready' });
  });
  assert.equal(lines.filter((l) => l.startsWith('[pay-feed]')).length, 1);
  await quietly(async () => assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl: down.fetchImpl, now: NOW }), { skipped: 'error' }));
  assert.equal(markOf(db, 'pr_mmmmmmmm01'), paidAt);
  assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl: doneServer().fetchImpl, now: NOW }), { done: 1 });
  assert.equal(markOf(db, 'pr_mmmmmmmm01'), 'done');
  assert.deepEqual(await feedPaidDone({ WEB: db }), { skipped: 'off' });
  const broken = { prepare: () => { throw new Error('no such table'); } };
  await quietly(async () => assert.deepEqual(await feedPaidDone({ ...ENV(db), WEB: broken }), { skipped: 'd1' }));
});

test('R-1312: 150 saved receipts go in 2 runs, and "done" counts as a call', async () => {
  const db = sqliteD1();
  for (let i = 0; i < 150; i += 1) addPaid(db, { id: `pr_nnnnnnnn${String(i).padStart(3, '0')}`, recorded: paidAt, fed: paidAt, at: NOW - 3600000 + i });
  const { fetchImpl, calls } = doneServer();
  assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl, now: NOW }), { done: 100 });
  assert.deepEqual(await feedPaidDone(ENV(db), { fetchImpl, now: NOW + 60_000 }), { done: 50 });
  assert.equal(new Set(calls.flat()).size, 150);
  assert.equal(feedCalls({ done: 3 }), 1);
  assert.equal(feedCalls({ done: 0 }), 0);
});

test('R-1312: the every-minute run hands the payment first, then says which receipts are saved', async () => {
  const db = sqliteD1();
  addPaid(db, { id: 'pr_oooooooo01', ref: 'ms-1', at: Date.now() - 60_000 });
  addPaid(db, { id: 'pr_oooooooo02', recorded: paidAt, fed: new Date().toISOString(), at: Date.now() - 120_000 });
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(String(url).split('/rpc/')[1]);
    return new Response(JSON.stringify({ ok: true, alerts: 1, done: 1 }), { status: 200 });
  };
  await everyMinute(ENV(db), { fetchImpl });
  assert.deepEqual(seen.filter((x) => /^hq_paid/.test(x)), ['hq_paid_alerts', 'hq_paid_done']);
});
