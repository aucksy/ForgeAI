// node --test deploy/hq/panelWatch.test.mjs  (CI). R-1416: "Needs you" says when the payment look, the billing night or the AI's money stopped,
// and what the AI costs. The panel's own writers fill the table, so both sides are proved together. Real SQLite, the panel's migrations.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { needsLines, needsRose, needsTotal, rupees } from '../../apps/hq/public/logic.js';
import { clearLimit, noteLimit, notePayCheck } from '../panel/jobWatch.js';
import { sqliteD1 } from '../panel/sqliteD1.mjs';
import { runBillingDaily } from './billing.js';
import { DbError } from './db.js';
import { AI_MONTH_TELL_INR, aiMonthAlert, billingAlert, noteBilling, panelWatch } from './panelWatch.js';

const NOW = new Date('2026-12-30T06:00:00Z');
mock.timers.enable({ apis: ['Date'], now: NOW }); // the code under test sees the same time
const MIN = 60_000;
const ago = (min) => NOW.getTime() - min * MIN;
const kv = () => {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => void m.set(k, v) };
};
const quietly = async (fn) => {
  const keep = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, keep);
  }
};
const words = (d) => needsLines(d).map((l) => l.words);

test('the payment look: no line while it works or before the first one; a line after an hour without a good end, failed or not started', async () => {
  const WEB = sqliteD1();
  const see = async () => (await panelWatch({ WEB }, NOW)).payCheck;
  assert.equal(await see(), undefined);
  await notePayCheck(WEB, true, ago(59));
  assert.equal(await see(), undefined);
  await notePayCheck(WEB, false, ago(5));
  assert.equal(await see(), undefined, 'one bad one is made good by the next');
  await notePayCheck(WEB, true, ago(200));
  assert.deepEqual(await see(), { since: new Date(ago(200)).toISOString() });
  const never = sqliteD1();
  await notePayCheck(never, false, ago(61));
  assert.deepEqual((await panelWatch({ WEB: never }, NOW)).payCheck, { since: new Date(ago(61)).toISOString() });
  assert.deepEqual(words({ payCheck: { since: new Date(ago(61)).toISOString() } }), [
    'The 10-minute look at online payments has not worked since 30 Dec 2026, 10:29. A member can have paid, and the gym does not see it yet. Tell Claude: payment look, stopped.',
  ]);
});

test('the AI money: only this month counts (India time), Help and the trial gyms apart', async () => {
  const WEB = sqliteD1();
  await noteLimit(WEB, 'help', '2026-11', ago(50_000));
  assert.deepEqual(await panelWatch({ WEB }, NOW), {});
  await noteLimit(WEB, 'trial', '2026-12', ago(90));
  await noteLimit(WEB, 'help', '2026-12', ago(30));
  const { aiLimit } = await panelWatch({ WEB }, NOW);
  assert.deepEqual(aiLimit, { parts: ['help', 'trial'], since: new Date(ago(90)).toISOString() });
  assert.deepEqual(words({ aiLimit }), [
    'The AI money for this month is used up since 30 Dec 2026, 10:00. In Help, people get no AI answer until the new month starts. The AI Assistant rests for all trial gyms until the new month starts. To raise the limit, tell Claude: AI limit, help, trial.',
  ]);
  assert.equal((await panelWatch({ WEB }, new Date('2026-12-31T19:00:00Z'))).aiLimit, undefined, '1 January in India: a new month');
  await clearLimit(WEB, 'help', '2026-12');
  assert.deepEqual((await panelWatch({ WEB }, NOW)).aiLimit.parts, ['trial'], 'the limit was raised: the first question that passes takes the line away');
});

test('the billing night: the real job writes it; a line after a bad night, gone after a good one, and one when it is silent', async () => {
  const BACKUP = kv();
  const env = { BACKUP };
  const night = (day, call) => quietly(() => runBillingDaily(env, { call, now: new Date(`2026-12-${day}T21:35:00Z`) }));
  const at = (day) => billingAlert(env, new Date(`2026-12-${day}T06:00:00Z`));
  assert.equal(await at(28), null, 'before the first night with this code');
  const bad = async () => { throw new DbError('DOWN', 500); };
  assert.deepEqual(await night(26, async () => ({ moved: 2 })), { skipped: 'not set up', moved: 2 });
  assert.equal(await at(27), null);
  assert.deepEqual(await night(27, bad), { skipped: 'not set up', moved: 0 }, 'the answer of the job is as before');
  assert.deepEqual(await at(28), { failed: ['plans'], nights: 1, since: '2026-12-27T21:35:00.000Z' });
  await night(28, bad);
  assert.deepEqual(words({ billing: await at(29) }), [
    'The nightly billing job did not finish for 2 nights in a row (since 28 Dec 2026, 03:05). Not done: planned plan changes of gyms. It tries again each night. If this line is still here tomorrow, tell Claude: nightly billing, plans.',
  ]);
  await night(29, async () => { throw new DbError('NOT_READY', 400); });
  assert.equal(await at(30), null, 'a server before 0178 is no fault');
  await noteBilling(env, 'links', ['links'], new Date('2026-12-29T22:15:00Z'));
  assert.deepEqual((await at(30)).failed, ['links']);
  BACKUP.m.delete('billing/links');
  assert.deepEqual(await billingAlert(env, new Date('2027-01-02T06:00:00Z')), { silentSince: '2026-12-29T21:35:00.000Z' });
  assert.match(words({ billing: { silentSince: '2026-12-29T21:35:00.000Z' } })[0], /^The nightly billing job has not run since 30 Dec 2026, 03:05\. A gym can stay on an old plan\./);
});

test('the AI cost: a line only above the mark, and the mark can be changed', async () => {
  const WEB = sqliteD1();
  const BACKUP = { get: async (k) => (k === 'english/month/2026-12' ? { calls: 2, tokensIn: 0, tokensOut: 0, rupees: AI_MONTH_TELL_INR } : null), put: async () => {} };
  assert.equal(await aiMonthAlert({ WEB, BACKUP }, NOW), null, 'exactly the mark is not above it');
  WEB.sqlite.prepare('INSERT INTO help_usage (month, calls, tokens_in, tokens_out) VALUES (?, 1, 0, 1000000)').run('2026-12');
  const a = await aiMonthAlert({ WEB, BACKUP }, NOW);
  assert.ok(a.rupees > AI_MONTH_TELL_INR && a.limit === AI_MONTH_TELL_INR);
  assert.equal(await aiMonthAlert({ WEB, BACKUP, AI_MONTH_TELL_INR: '100000' }, NOW), null);
  assert.deepEqual(words({ aiMonth: { rupees: 2140, limit: 2000 } }), [
    'The AI has cost about \u20b92,140 this month. That is more than \u20b92,000, the amount where HQ tells you. Nothing stopped. System shows the cost of each part.',
  ]);
});

test('no line for an older server, a missing table or strange words; each line counts once and rings once', async () => {
  const down = { prepare: () => { throw new Error('down'); } };
  await quietly(async () => {
    assert.deepEqual(await panelWatch({ WEB: down }, NOW), {});
    assert.equal(await billingAlert({ BACKUP: { get: async () => { throw new Error('down'); } } }, NOW), null);
    assert.equal(await aiMonthAlert({ WEB: down }, NOW), null);
  });
  for (const odd of [{}, { payCheck: {} }, { aiLimit: { parts: ['x'], since: NOW.toISOString() } }, { billing: { failed: ['plans'], nights: 0, since: NOW.toISOString() } }, { aiMonth: { rupees: 'x' } }]) assert.deepEqual(needsLines(odd), []);
  const since = NOW.toISOString();
  const all = { payCheck: { since }, billing: { failed: ['plans'], nights: 1, since }, aiLimit: { parts: ['help'], since }, aiMonth: { rupees: 2500, limit: 2000 } };
  assert.equal(needsTotal(all), 4);
  assert.deepEqual(needsRose({ leadsNew: 0 }, all).map((l) => l.key), ['pay-look', 'billing-night', 'ai-limit', 'ai-month']);
  assert.deepEqual(needsRose(all, { ...all, aiMonth: { rupees: 2600, limit: 2000 } }), []);
});

test('A-32: HQ shows the paise when there are some, so a small gap is never "0"', () => {
  assert.deepEqual([50, 149950, 150000, -5, 0, null, 'x'].map(rupees), ['\u20b90.50', '\u20b91,499.50', '\u20b91,500', '-\u20b90.05', '\u20b90', '\u20b90', '\u20b90']);
});
