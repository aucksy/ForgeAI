// node --test deploy/panel/jobWatch.test.mjs  (CI). R-1416: the payment check and the used-up AI money are written down for HQ. Real SQLite, our migrations.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { trialCapUsd } from './assist.js';
import { MONTHLY_CAP_INR, answerFor } from './help.js';
import { clearLimit, noteLimit, notePayCheck } from './jobWatch.js';
import { scheduledPay } from './pay.js';
import { seal } from './payCrypto.js';
import { sqliteD1 } from './sqliteD1.mjs';
import worker from './worker.js';

const row = (db, month) => db.sqlite.prepare('SELECT calls, failed, tokens_in, tokens_out FROM assist_usage WHERE month = ?').get(month);
const quietly = async (fn) => {
  const keep = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, keep);
  }
};

test('the row of the payment check: the last good end, the first bad one, and the bad ones in a row', async () => {
  const db = sqliteD1();
  const seen = [];
  for (const [ok, at] of [[false, 10], [false, 20], [true, 30], [true, 40], [false, 50], [false, 60], [true, 70]]) {
    await notePayCheck(db, ok, at);
    seen.push(Object.values(row(db, 'job:pay')));
  }
  assert.deepEqual(seen, [[1, 1, 10, 0], [2, 2, 10, 0], [3, 0, 10, 30], [4, 0, 10, 40], [5, 1, 50, 40], [6, 2, 50, 40], [7, 0, 50, 70]]);
});

test('the real 10-minute run writes it: good, then a broken table, then good again', async (t) => {
  const run = async (env) => {
    const jobs = [];
    await quietly(async () => {
      await worker.scheduled({ cron: '*/10 * * * *' }, env, { waitUntil: (p) => jobs.push(p) });
      await Promise.all(jobs);
    });
  };
  const CLOCK = Date.UTC(2026, 11, 30, 4);
  t.mock.timers.enable({ apis: ['Date'], now: CLOCK });
  const WEB = sqliteD1();
  const env = { WEB, PAYMENTS_MASTER_KEY: Buffer.alloc(32, 7).toString('base64') };
  await run(env);
  assert.equal(row(WEB, 'job:pay').failed, 0);
  const good = row(WEB, 'job:pay').tokens_out;
  assert.equal(good, CLOCK, 'the time of the last good look');
  WEB.sqlite.exec('ALTER TABLE pay_requests RENAME COLUMN checked_at TO was_checked_at');
  await run(env);
  assert.equal(row(WEB, 'job:pay').failed, 1, 'a failed check is written, not only logged');
  assert.equal(row(WEB, 'job:pay').tokens_out, good, 'and the last good end stays');
  WEB.sqlite.exec('ALTER TABLE pay_requests RENAME COLUMN was_checked_at TO checked_at');
  await run(env);
  assert.deepEqual([row(WEB, 'job:pay').calls, row(WEB, 'job:pay').failed], [3, 0]);
});

test('a look that asked nobody is no good look: the key is lost, the key is another one, or no company can be reached; a refusal is fine', async () => {
  const WEB = sqliteD1();
  const env = { WEB, PAYMENTS_MASTER_KEY: Buffer.alloc(32, 7).toString('base64') };
  let now = Date.UTC(2026, 11, 30, 5);
  const look = async (e, f) => {
    const seen = {};
    now += 60 * 60_000; // every link is due again
    await quietly(() => scheduledPay(e, { f, now, seen }));
    return Boolean(seen.notDone);
  };
  const says = (status, body = {}) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const never = async () => assert.fail('nobody is asked');
  assert.equal(await look({ WEB }, never), false, 'payments were never set up here');
  const at = new Date(now).toISOString();
  await WEB.prepare("INSERT INTO pay_connections (gym_id, provider, mode, via, creds, hint, account, hook, status, off_reason, connected_at, updated_at) VALUES ('g1', 'razorpay', 'test', 'keys', ?, '****', '', 'hook-0123456789abcdef', 'on', '', ?, ?)")
    .bind(await seal(env, { keyId: 'rzp_test_1', keySecret: 's' }), at, at).run();
  assert.equal(await look({ WEB }, never), true, 'a company is connected, and the key that opens its keys is gone');
  assert.equal(await look(env, never), false, 'no open link: nothing to ask');
  await WEB.prepare("INSERT INTO pay_requests (id, gym_id, kind, member_id, ref, amount_p, provider, mode, link_id, link_url, status, created_at) VALUES ('r1', 'g1', 'fee', 'm1', 'ms1', 100, 'razorpay', 'test', 'plink_1', 'https://x', 'open', ?)").bind(at).run();
  assert.equal(await look({ WEB, PAYMENTS_MASTER_KEY: Buffer.alloc(32, 8).toString('base64') }, never), true, 'another key');
  assert.equal(await look(env, async () => { throw new TypeError('no net'); }), true);
  assert.equal(await look(env, says(503)), true);
  assert.equal(await look(env, says(404)), false, 'the company answers: it does not know this link');
  assert.equal(await look(env, says(200, { id: 'plink_1', status: 'created', amount: 100, amount_paid: 0 })), false);
});

test('Help: the month is used up, so nobody gets an AI answer, and that is written down with its first time', async () => {
  const WEB = sqliteD1();
  const env = { WEB, CLAUDE_HELP_KEY: 'k' };
  const now = new Date('2026-12-30T04:00:00Z');
  WEB.sqlite.prepare('INSERT INTO help_usage (month, calls, tokens_in, tokens_out) VALUES (?, 1, 0, ?)').run('2026-12', 1e9);
  assert.ok(MONTHLY_CAP_INR > 0);
  const ask = async (at) => {
    const jobs = [];
    const out = await quietly(() => answerFor(env, { text: 'x', source: 'member' }, at, { fetchImpl: () => assert.fail('no call to the AI'), later: (j) => jobs.push(j) }));
    await Promise.all(jobs);
    return out;
  };
  assert.equal(await ask(now), null);
  assert.equal(await ask(new Date(now.getTime() + 5000)), null);
  assert.deepEqual(Object.values(row(WEB, 'limit:help:2026-12')), [2, 0, now.getTime(), now.getTime() + 5000]);
  // The limit is raised: the next question passes, and the row goes.
  WEB.sqlite.exec('DELETE FROM help_usage');
  const jobs = [];
  await quietly(() => answerFor(env, { text: 'x', source: 'member' }, now, { fetchImpl: async () => new Response('{}', { status: 500 }), later: (j) => jobs.push(j) }));
  await Promise.all(jobs);
  assert.equal(row(WEB, 'limit:help:2026-12'), undefined);
});

test('nothing throws: no database, a broken one; and these rows are never counted as AI use', async () => {
  await quietly(async () => {
    await notePayCheck(undefined, true);
    await noteLimit(undefined, 'help', '2026-12');
    const gone = { prepare: () => { throw new Error('down'); } };
    await notePayCheck(gone, false);
    await noteLimit(gone, 'trial', '2026-12');
    await clearLimit(gone, 'trial', '2026-12');
    await clearLimit(undefined, 'trial', '2026-12');
  });
  const db = sqliteD1();
  await noteLimit(db, 'trial', '2026-12', Date.UTC(2026, 11, 30));
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM assist_usage WHERE month IN ('2026-12', '2026-12:trial')").get().n, 0);
  assert.ok(trialCapUsd({}) > 0);
});

test('the Razorpay look: without keys our own push or a hand start ends red; a pull request or a fork says so and passes', () => {
  const file = fileURLToPath(new URL('./razorpayTestMode.check.mjs', import.meta.url));
  const end = (event, repo) => spawnSync(process.execPath, [file], { env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GITHUB_EVENT_NAME: event, GITHUB_REPOSITORY: repo }, encoding: 'utf8' }).status;
  assert.deepEqual([end('push', 'aucksy/ForgeAI'), end('workflow_dispatch', 'aucksy/ForgeAI'), end('pull_request', 'aucksy/ForgeAI'), end('push', 'someone/ForgeAI'), end('', '')], [1, 1, 0, 0, 0]);
});
