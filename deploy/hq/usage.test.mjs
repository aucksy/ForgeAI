// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). The weekly Cloudflare free-limit check (usage.js, R-519).
// Cloudflare and KV are stand-ins; nothing real is reached.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mock, test } from 'node:test';

import { DAY_CALLS, GRAPHQL_URL, KEY, dayLimitDue, dayLimitMail, dayLimitOn, judge, lastSevenDays, runDayLimit, runUsageWeekly, usageAlert, usageQuery, usageToday } from './usage.js';
import { RING_CALLS } from './alarmPhones.js';
import { everyMinute } from './worker.js';
import { needsLines, needsRose, needsTotal, usageLine } from '../../apps/hq/public/logic.js';

const MONDAY = new Date('2026-11-15T21:30:00Z'); // 03:00 on Monday 16 Nov, India
mock.timers.enable({ apis: ['Date'], now: MONDAY }); // the code under test sees the same time as the tests (TF-097)
const TUESDAY = new Date('2026-11-16T21:30:00Z');
const ACCOUNT = '1dc428a67de48b96bf13fb430da7a9e8';
const TOKEN = 'cf_test_token_never_shown';

function fakeKv() {
  const data = new Map();
  const opts = new Map();
  return {
    data,
    opts,
    async get(key, type) {
      if (!data.has(key)) return null;
      return type === 'json' ? JSON.parse(data.get(key)) : data.get(key);
    },
    async put(key, value, o) {
      data.set(key, value);
      opts.set(key, o);
    },
  };
}

/** Cloudflare's GraphQL answer: one alias per day, the given requests per day. */
function cloudflare(perDay, { status = 200, errors = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (errors) return new Response(JSON.stringify({ data: null, errors }), { status });
    const acct = {};
    perDay.forEach((n, i) => { acct[`d${i}`] = [{ sum: { requests: n } }]; });
    return new Response(JSON.stringify({ data: { viewer: { accounts: [acct] } }, errors: null }), { status });
  };
  return { calls, fetchImpl };
}

const env = (extra = {}) => ({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT, BACKUP: fakeKv(), ...extra });

/** Capture console output during fn. */
async function logs(fn) {
  const seen = [];
  const keep = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(keep)) console[k] = (...a) => seen.push([k, a.join(' ')]);
  try {
    return { out: await fn(), seen };
  } finally {
    Object.assign(console, keep);
  }
}

test('the 7 whole UTC days before the check, and one query with one alias a day', () => {
  const days = lastSevenDays(MONDAY);
  assert.deepEqual(days, ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']);
  const q = usageQuery(ACCOUNT, days);
  assert.match(q, /accountTag: "1dc428a67de48b96bf13fb430da7a9e8"/);
  assert.equal((q.match(/workersInvocationsAdaptive/g) || []).length, 7);
  assert.match(q, /d0: workersInvocationsAdaptive\(limit: 1, filter: \{ datetime_geq: "2026-11-08T00:00:00Z", datetime_leq: "2026-11-08T23:59:59Z" \}\) \{ sum \{ requests \} \}/);
  assert.deepEqual(judge([{ day: 'a', requests: 59_999 }, { day: 'b', requests: 10 }]), { busiest: { day: 'a', requests: 59_999 }, pct: 60, level: null });
});

test('under 60%: one call to Cloudflare, stored, no alert', async () => {
  const e = env();
  const cf = cloudflare([1000, 2000, 59_000, 300, 0, 10, 20]);
  const r = await runUsageWeekly(e, { fetchImpl: cf.fetchImpl, now: MONDAY });
  assert.equal(cf.calls.length, 1);
  assert.equal(cf.calls[0].url, GRAPHQL_URL);
  assert.equal(cf.calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(r, { week: '2026-11-16', level: null, pct: 59, requests: 59_000, day: '2026-11-10' });
  assert.equal(await usageAlert(e, MONDAY), null);
  assert.equal(e.BACKUP.opts.get(KEY).expirationTtl, 21 * 24 * 60 * 60);
});

test('60%: alerts once for the week, shows on Needs you, and a second run that Monday asks nobody', async () => {
  const e = env();
  const cf = cloudflare([1000, 64_000, 2000, 0, 0, 0, 0]);
  const r = await runUsageWeekly(e, { fetchImpl: cf.fetchImpl, now: MONDAY });
  assert.equal(r.level, 60);
  const alert = await usageAlert(e, MONDAY);
  assert.deepEqual(alert, { level: 60, pct: 64, requests: 64_000, day: '2026-11-09', limit: 100_000 });
  const again = await runUsageWeekly(e, { fetchImpl: cf.fetchImpl, now: new Date(MONDAY.getTime() + 60_000) });
  assert.deepEqual(again, { skipped: 'done-this-week' });
  assert.equal(cf.calls.length, 1);
  // The HQ page: one line, counted once in the red number, a sound only when it is new.
  const lines = needsLines({ leadsNew: 1, usageAlert: alert });
  assert.deepEqual(lines.map((l) => l.key), ['leads', 'usage']);
  assert.equal(lines[1].href, '#system');
  assert.match(lines[1].words, /^Cloudflare free limit: on 9 Nov our apps used 64,000 of the 1,00,000 requests allowed a day \(64%\)\./);
  assert.equal(needsTotal({ leadsNew: 1, usageAlert: alert }), 2);
  assert.deepEqual(needsRose({ leadsNew: 1 }, { leadsNew: 1, usageAlert: alert }).map((l) => l.key), ['usage']);
  assert.deepEqual(needsRose({ leadsNew: 1, usageAlert: alert }, { leadsNew: 1, usageAlert: alert }), []);
  // Older than 7 days: gone from Needs you.
  assert.equal(await usageAlert(e, new Date(MONDAY.getTime() + 8 * 24 * 60 * 60 * 1000)), null);
});

test('80% and over the limit', async () => {
  const e = env();
  const r = await runUsageWeekly(e, { fetchImpl: cloudflare([85_000, 0, 0, 0, 0, 0, 0]).fetchImpl, now: MONDAY });
  assert.equal(r.level, 80);
  assert.equal(r.pct, 85);
  const e2 = env();
  const over = await runUsageWeekly(e2, { fetchImpl: cloudflare([0, 0, 0, 0, 0, 0, 101_000]).fetchImpl, now: MONDAY });
  assert.equal(over.level, 80);
  assert.match(usageLine(await usageAlert(e2, MONDAY)).words, /\(101%\)\. Past the limit they stopped until 05:30 India time\./);
});

test('not Monday, or no token: nothing asked, one log line for the missing token', async () => {
  const cf = cloudflare([90_000, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(await runUsageWeekly(env(), { fetchImpl: cf.fetchImpl, now: TUESDAY }), { skipped: 'not-today' });
  const e = env({ CF_ANALYTICS_TOKEN: undefined });
  const { out, seen } = await logs(() => runUsageWeekly(e, { fetchImpl: cf.fetchImpl, now: MONDAY }));
  assert.deepEqual(out, { skipped: 'not-set-up' });
  assert.equal(seen.length, 1);
  assert.match(seen[0][1], /CF_ANALYTICS_TOKEN or CF_ACCOUNT_ID is not set/);
  assert.equal(cf.calls.length, 0);
  assert.equal(e.BACKUP.data.size, 0);
  assert.deepEqual(await usageAlert(e, MONDAY), { blind: true, since: null }); // R-1396: a missing key is said in HQ
});

test('Cloudflare errors: silent on HQ, logged, nothing stored, never throws', async () => {
  for (const cf of [
    cloudflare([], { status: 200, errors: [{ message: 'not authorized for that account' }] }),
    cloudflare([], { status: 403, errors: [{ message: 'Authentication error' }] }),
    { calls: [], fetchImpl: async () => { throw new Error('network down'); } },
    { calls: [], fetchImpl: async () => new Response('<html>oops</html>', { status: 502 }) },
    { calls: [], fetchImpl: async () => new Response(JSON.stringify({ data: { viewer: { accounts: [] } } }), { status: 200 }) },
  ]) {
    const e = env();
    const { out, seen } = await logs(() => runUsageWeekly(e, { fetchImpl: cf.fetchImpl, now: MONDAY }));
    assert.ok(out.error, JSON.stringify(out));
    assert.equal(seen.filter(([k]) => k === 'error').length, 1);
    assert.ok(!seen.some(([, m]) => m.includes(TOKEN)), 'the token is never logged');
    assert.equal(e.BACKUP.data.size, 0);
    assert.equal(await usageAlert(e, MONDAY), null);
  }
});

// ------------------------------------------------------------------ R-1396: today, while there is still time
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOON = Date.parse('2026-12-28T06:39:00Z'); // 12:09 on 28 Dec, India
/** Cloudflare with `perDay[UTC day]` requests, and the owner's email (its binding can fail). `phone`: one browser is saved for alerts. */
function today(requests, { mail = true, before = 1000 } = {}) {
  const state = { perDay: { '2026-12-27': before, '2026-12-28': requests }, mail, mails: [], asked: [], rung: 0, puts: 0, putFails: 0 };
  const e = env({ ALARM_MAIL: { send: async (m) => { if (!state.mail) throw new Error('mail is down'); state.mails.push(m); } } });
  const put = e.BACKUP.put;
  e.BACKUP.put = async (...x) => {
    state.puts += 1;
    if (state.putFails > 0) { state.putFails -= 1; throw new Error('KV is busy'); }
    return put(...x);
  };
  e.BACKUP.delete = async (k) => { e.BACKUP.data.delete(k); };
  e.BACKUP.list = async ({ prefix }) => {
    if (prefix.startsWith('alarm')) state.rung += 1;
    return { keys: [...e.BACKUP.data.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
  };
  const fetchImpl = async (url, init) => {
    state.asked.push(url);
    if (url !== GRAPHQL_URL) return new Response('{}', { status: 404 });
    if (state.refuse) return new Response(JSON.stringify({ data: null, errors: [{ message: 'Authentication error' }] }), { status: 403 });
    state.days = [...JSON.parse(init.body).query.matchAll(/datetime_geq: "([0-9-]{10})T00:00:00Z"/g)].map((m) => m[1]);
    const acct = Object.fromEntries(state.days.map((d, i) => [`d${i}`, state.perDay[d] ? [{ sum: { requests: state.perDay[d] } }] : []]));
    return new Response(JSON.stringify({ data: { viewer: { accounts: [acct] } }, errors: null }), { status: 200 });
  };
  return { e, state, look: async (now = NOON) => (await logs(() => runDayLimit(e, { fetchImpl, now, wait: async () => undefined }))).out, line: (now = NOON) => usageAlert(e, new Date(now)) };
}

test('R-1396 the look is at each minute that ends in 9, and only with the key', () => {
  const minutes = Array.from({ length: 60 }, (_, m) => m).filter((m) => dayLimitDue(Date.UTC(2026, 11, 28, 6, m)));
  assert.deepEqual(minutes, [9, 19, 29, 39, 49, 59]);
  assert.equal(dayLimitOn(env()), true);
  assert.equal(dayLimitOn(env({ CF_ANALYTICS_TOKEN: '' })), false);
  assert.equal(dayLimitOn(env({ BACKUP: undefined })), false);
});

test('R-1396 below 80%: no email, no line; one write an hour; the System page has the count', async () => {
  const t = today(79_999);
  assert.deepEqual(await t.look(), { level: null, pct: 80, told: false });
  assert.deepEqual(t.state.asked, [GRAPHQL_URL]);
  assert.deepEqual(t.state.days, ['2026-12-27', '2026-12-28'], 'the first look of a day asks for the day before too');
  assert.equal(await t.line(), null);
  assert.deepEqual(await usageToday(t.e, new Date(NOON)), { requests: 79_999, pct: 80, at: '2026-12-28T06:39:00.000Z', limit: 100_000 });
  await t.look(NOON + 10 * MIN);
  assert.deepEqual(t.state.days, ['2026-12-28']);
  assert.equal(t.state.puts, 1);
  await t.look(NOON + 60 * MIN);
  assert.equal(t.state.puts, 2);
  assert.equal(t.state.mails.length, 0);
});

test('R-1396 80%, 95% and past it: one email each at the exact number; HQ shows the newest count; the next day starts new', async () => {
  const t = today(80_000);
  assert.equal((await t.look()).told, true);
  assert.deepEqual(await t.line(), { level: 80, pct: 80, requests: 80_000, day: '2026-12-28', limit: 100_000 });
  t.state.perDay['2026-12-28'] = 94_999;
  assert.equal((await t.look(NOON + 10 * MIN)).told, false);
  assert.equal(t.state.mails.length, 1);
  assert.equal((await t.line()).requests, 94_999, 'not the number of the first email');
  assert.match(usageLine(await t.line()).words, /^Cloudflare free limit: on 28 Dec our apps used 94,999 .*Past the limit they stop until 05:30/);
  t.state.perDay['2026-12-28'] = 95_000;
  assert.equal((await t.look()).told, true);
  assert.equal((await t.look()).told, false);
  t.state.perDay['2026-12-28'] = 100_000;
  assert.equal((await t.look()).told, true);
  assert.deepEqual(t.state.mails.map((m) => m.subject.includes('over')), [false, false, true]);
  // After 05:30 in India: a new count. Yesterday was told already, its line is gone, and a new busy day is told again.
  const next = NOON + DAY;
  t.state.perDay['2026-12-29'] = 500;
  assert.deepEqual(await t.look(next - 10 * MIN), { level: null, pct: 1, told: false });
  assert.equal(await t.line(next), null);
  t.state.perDay['2026-12-29'] = 82_000;
  assert.deepEqual(await t.look(next), { level: 80, pct: 82, told: true });
  assert.equal(t.state.mails.length, 4);
});

test('R-1396 the day is the UTC day: between midnight and 5:30 am in India it is still the day before', async () => {
  const t = today(85_000);
  const night = Date.parse('2026-12-28T20:09:00Z'); // 1:39 am on 29 Dec, India
  assert.equal((await t.look(night)).told, true);
  assert.equal(t.state.days.at(-1), '2026-12-28');
  assert.equal((await t.line(night)).day, '2026-12-28');
  await t.look(Date.parse('2026-12-28T23:49:00Z'));
  assert.equal((await t.line(Date.parse('2026-12-28T23:59:00Z'))).level, 80);
  assert.equal(await t.line(Date.parse('2026-12-29T00:01:00Z')), null);
});

test('R-1396 the limit was passed fast and HQ stopped too: the first look of the next day tells it, one time', async () => {
  const t = today(78_000);
  await t.look(Date.parse('2026-12-28T16:09:00Z'));
  t.state.perDay['2026-12-28'] = 130_000;
  t.state.mail = false;
  const morning = Date.parse('2026-12-29T00:09:00Z');
  assert.deepEqual(await t.look(morning), { level: 100, pct: 130, told: false }); // Cloudflare has no row for the new day yet
  t.state.mail = true;
  t.state.perDay['2026-12-29'] = 900;
  assert.equal((await t.look(morning + 10 * MIN)).told, true);
  assert.equal(t.state.mails.length, 1);
  assert.match(t.state.mails[0].subject, /went over its free limit yesterday/);
  assert.match(t.state.mails[0].text, /used 1,30,000 of the 1,00,000 free requests/);
  assert.deepEqual(await t.look(morning + 20 * MIN), { level: null, pct: 1, told: false });
  assert.equal(t.state.mails.length, 1);
  assert.equal((await usageToday(t.e, new Date(morning + 20 * MIN))).requests, 900);
});

test('R-1396 night: at 80% the email alone, at 95% the alert too; by day both', async () => {
  const t = today(81_000);
  const late = Date.parse('2026-12-28T17:39:00Z'); // 11:09 pm, India
  await t.look(late);
  assert.deepEqual([t.state.mails.length, t.state.rung], [1, 0]);
  t.state.perDay['2026-12-28'] = 96_000;
  await t.look(late + 10 * MIN);
  assert.equal(t.state.mails.length, 2);
  assert.ok(t.state.rung > 0, 'the phones are asked for');
  const d = today(81_000);
  await d.look();
  assert.ok(d.state.rung > 0);
});

test('R-1396 the email did not go: HQ has the line, and the next look sends it, also when the store failed one time', async () => {
  const t = today(90_000, { mail: false });
  const keep = t.e.BACKUP.put;
  let n = 0;
  t.e.BACKUP.put = async (...x) => { n += 1; if (n === 2) throw new Error('KV is busy'); return keep(...x); };
  assert.equal((await t.look()).told, false);
  assert.equal((await t.line()).level, 80);
  t.state.mail = true;
  assert.equal((await t.look()).told, true);
  assert.equal(t.state.mails.length, 1);
});

test('R-1396 the store refuses: no email, else it would go out at each look', async () => {
  const t = today(90_000);
  t.state.putFails = 1;
  assert.deepEqual(await t.look(), { error: 'failed' });
  assert.equal(t.state.mails.length, 0);
});

test('R-1396 a refused key or an answer without a count: no email, and after 3 hours HQ says that it cannot see', async () => {
  for (const fault of [(t) => { t.state.refuse = true; }, (t) => { t.state.perDay = {}; }]) {
    const t = today(90_000);
    fault(t);
    const { out, seen } = await logs(() => t.look());
    assert.ok(out.error, JSON.stringify(out));
    assert.ok(!seen.some(([, m]) => m.includes(TOKEN)));
    assert.equal(t.state.mails.length, 0);
    assert.equal(await t.line(NOON + 2 * 60 * MIN), null);
    await t.look(NOON + 3 * 60 * MIN);
    const blind = await t.line(NOON + 3 * 60 * MIN + MIN);
    assert.deepEqual(blind, { blind: true, since: '2026-12-28T06:39:00.000Z' });
    assert.match(usageLine(blind).words, /^Cloudflare free limit: HQ cannot read today's count since 28 Dec.*Ask Claude to look at it now\.$/);
    assert.equal(needsTotal({ usageAlert: blind }), 1);
    assert.deepEqual(await usageToday(t.e, new Date(NOON + 4 * 60 * MIN)), blind);
  }
  const none = await usageAlert(env({ CF_ANALYTICS_TOKEN: '' }), new Date(NOON));
  assert.deepEqual(none, { blind: true, since: null });
  assert.match(usageLine(none).words, /because its key is missing\. You would not hear/);
});

test('R-1396 the words: near, over and the day after', () => {
  const near = dayLimitMail(81_234, { now: NOON });
  assert.equal(near.subject, 'MettleUp is near its free limit for today');
  assert.match(near.text, /^28 Dec 2026, 12:09 pm \(India time\): our website, the gym panel, HQ and the app have used 81,234 of the 1,00,000 free requests for one day/);
  assert.match(near.text, /The count starts again at 5:30 am\./);
  assert.match(near.text, /the Cloudflare account that has mettleup\.fit \(not the simpleapps108 one\)/);
  assert.equal(near.alert, 'Near the free limit for today: 81,234 of 1,00,000 requests.');
  const over = dayLimitMail(100_000, { now: NOON });
  assert.equal(over.subject, 'MettleUp is over its free limit for today');
  assert.match(over.text, /Until 5:30 am the website and HQ do not open/);
  assert.equal(dayLimitMail(120_000, { now: NOON, ended: true }).alert, 'Over the free limit yesterday: 1,20,000 of 1,00,000 requests.');
});

test('R-1396 the every-minute run: the pop-ups first, then the look, with room for its alarm; at the minutes that end in 9 only', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
  const order = [];
  const maxAt = [];
  // First a minute that also pays for the access token, then the look, then the minute after it.
  for (const now of [NOON - 60_000, NOON, NOON + 60_000]) {
    const t = today(85_000);
    t.e.BACKUP.data.set('room/last', JSON.stringify({ firstTryAt: '2026-12-28T06:05:00.000Z', at: '2026-12-28T06:05:00.000Z', storeLevel: 0, fileLevel: 0 }));
    Object.assign(t.e, { FCM_SERVICE_ACCOUNT: JSON.stringify(account), SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' });
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3599 }), { status: 200 });
      if (u === GRAPHQL_URL) {
        order.push('look');
        return new Response(JSON.stringify({ data: { viewer: { accounts: [{ d0: [{ sum: { requests: 1000 } }], d1: [{ sum: { requests: 85_000 } }] }] } } }), { status: 200 });
      }
      if (u.endsWith('/rpc/hq_push_next')) {
        order.push('pop-ups');
        maxAt.push(JSON.parse(init.body).p_max);
      }
      return new Response(u.endsWith('/rpc/hq_push_next') ? 'null' : JSON.stringify({ notes: [] }), { status: 200 });
    };
    await logs(() => everyMinute(t.e, { fetchImpl, now: () => now }));
    assert.equal(t.state.mails.length, now === NOON ? 1 : 0);
  }
  assert.deepEqual(order, ['pop-ups', 'pop-ups', 'look', 'pop-ups']);
  assert.equal(maxAt[2] - maxAt[1], DAY_CALLS + RING_CALLS - 3); // its call and the alarm; 3 calls are free in each run anyway
});
