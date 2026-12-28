// node --test deploy/hq/failedAlerts.test.mjs. R-1234: a job that failed on the gym server (F567, supabase 0191) and pop-ups
// that do not reach phones (F568) are told in HQ and by email. KV, the gym server, Google and the mail are stand-ins.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mock, test } from 'node:test';

import { faultLines, faultRows, needsLines, needsRose, needsTotal, pushDownLines } from '../../apps/hq/public/logic.js';
import { NEEDS_KEY, runNeedsMail } from './needsMail.js';
import { forgetAccessToken, handlePushKick, resetKick } from './push.js';
import { nextEntry, notePushRun, pushDown, PUSH_KEY } from './pushHealth.js';
import { ROOM_KEY, runRoom } from './room.js';
import { everyMinute } from './worker.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 24, 6, 7, 0); // 24 Dec 2026, 11:37 am India time
mock.timers.enable({ apis: ['Date'], now: T0 });
const iso = (ms) => new Date(ms).toISOString();
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const KEY = JSON.stringify({ client_email: 'push@test.iam.gserviceaccount.com', private_key: privateKey, project_id: 'mettleup-test' });

const quietly = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

function hq() {
  const w = { data: new Map(), writes: 0, mails: [], google: 200, fcm: 200, pages: [], sys: null, kvRefuses: false };
  const kv = async (fn) => {
    if (w.kvRefuses) throw new Error('KV refused');
    return fn();
  };
  w.env = {
    WEB: { prepare: () => ({ bind() { return this; }, first: async () => ({ n: 0 }), all: async () => ({ results: [] }) }) },
    BACKUP: {
      get: (k, type) => kv(() => (w.data.has(k) ? (type === 'json' ? JSON.parse(w.data.get(k)) : w.data.get(k)) : null)),
      put: (k, v) => kv(() => { if (k === PUSH_KEY) w.writes += 1; w.data.set(k, v); }),
      delete: (k) => kv(() => { w.data.delete(k); }),
    },
    ALARM_MAIL: { send: async (m) => { w.mails.push(m); } },
    SUPABASE_URL: 'https://db.test',
    SUPABASE_HQ_KEY: 'hq-key',
    FCM_SERVICE_ACCOUNT: KEY,
  };
  w.fetchImpl = async (input) => {
    const url = String(input);
    if (url.includes('oauth2')) return new Response(JSON.stringify(w.google === 200 ? { access_token: 't', expires_in: 3600 } : { error: 'invalid_grant' }), { status: w.google });
    if (url.includes('fcm.googleapis')) return new Response(w.fcm === 200 ? '{}' : '{"error":{"status":"PERMISSION_DENIED"}}', { status: w.fcm });
    if (url.endsWith('/hq_push_next')) return new Response(JSON.stringify(w.pages.shift() ?? null), { status: 200 });
    if (url.endsWith('/hq_push_direct_next')) return new Response('{"notes":[]}', { status: 200 });
    if (url.endsWith('/hq_system')) return new Response(JSON.stringify(w.sys), { status: 200 });
    if (url.endsWith('/hq_gyms')) return new Response('[]', { status: 200 });
    return new Response('0', { status: 200 });
  };
  w.page = () => w.pages.push({ kind: 'message', refId: '1', gymId: '2', gymName: 'Iron Den', title: 'Hi', tokens: ['phone-1'] });
  w.minute = (now) => { forgetAccessToken(); return quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => now })); };
  w.down = () => quietly(() => pushDown(w.env));
  w.mail = (now) => quietly(() => runNeedsMail(w.env, { fetchImpl: w.fetchImpl, now, wait: async () => {} }));
  w.failed = (last, more = {}) => w.data.set(ROOM_KEY, JSON.stringify({ at: iso(T0), faults: { day: 2, last: iso(last), week: [{ fn: '_alert', state: '23514', n: 2 }], ...more } }));
  return w;
}

// ------------------------------------------------------------------ F568: pop-ups

test('Google refuses our key: told when it is still so 10 minutes later; few writes; it works again: gone', async () => {
  const w = hq();
  w.google = 400;
  for (const m of [0, 1, 2, 3, 9]) await w.minute(T0 + m * MIN);
  assert.equal(await w.down(), null, 'not yet');
  await w.minute(T0 + 14 * MIN);
  assert.deepEqual(await w.down(), { since: T0, why: 'google' });
  assert.equal(w.writes, 3); // minute 0, 9 and 14
  w.google = 200;
  await w.minute(T0 + 16 * MIN);
  assert.equal(w.data.has(PUSH_KEY), false);
});

test('one bad minute at Google is no news', async () => {
  const w = hq();
  w.google = 500;
  await w.minute(T0 + MIN);
  w.google = 200;
  await w.minute(T0 + 2 * MIN);
  w.google = 500;
  await w.minute(T0 + 30 * MIN);
  assert.equal(await w.down(), null);
});

test('a Worker with an old pass from Google proves nothing, so it does not end the alarm', async () => {
  const w = hq();
  w.google = 400;
  for (const m of [1, 12]) await w.minute(T0 + m * MIN);
  await quietly(() => notePushRun(w.env, { jobs: 0, sent: 0, dead: 0, failed: 0, left: false }, T0 + 13 * MIN));
  assert.ok(await w.down());
});

test('the key is gone, or is no key', async () => {
  for (const key of [undefined, 'not a key']) {
    const w = hq();
    w.env.FCM_SERVICE_ACCOUNT = key;
    for (const m of [1, 12]) await w.minute(T0 + m * MIN);
    assert.deepEqual(await w.down(), { since: T0 + MIN, why: 'key' });
  }
});

test('Google takes the key but sends no pop-up: told after the second time; a quiet hour or a bad minute does not end it, a pop-up that leaves does', async () => {
  const w = hq();
  w.fcm = 403;
  w.page();
  await w.minute(T0 + MIN);
  assert.equal(await w.down(), null, 'one time can be chance');
  w.page();
  await w.minute(T0 + 31 * MIN);
  assert.deepEqual(await w.down(), { since: T0 + MIN, why: 'refused' });
  await w.minute(T0 + 40 * MIN);
  w.google = 500;
  await w.minute(T0 + 41 * MIN);
  w.google = 200;
  await w.minute(T0 + 42 * MIN);
  assert.deepEqual(await w.down(), { since: T0 + MIN, why: 'refused' });
  w.fcm = 200;
  w.page();
  await w.minute(T0 + 43 * MIN);
  assert.equal(await w.down(), null);
});

test('F444: a pop-up that left through Apple is no proof that Google takes our key', () => {
  const told = { since: 1, why: 'refused', times: 2, bad: 1 };
  assert.equal(nextEntry(told, { sent: 1, apple: 1 }, 2), told);
  assert.equal(nextEntry(told, { sent: 2, apple: 1 }, 2), null);
});

test('one refusal in the morning and one bad minute at noon are two chances, not an alarm since the morning', async () => {
  const w = hq();
  w.fcm = 403;
  w.page();
  await w.minute(T0 + MIN);
  w.google = 500;
  await w.minute(T0 + 5 * HOUR);
  assert.equal(await w.down(), null);
  assert.equal(JSON.parse(w.data.get(PUSH_KEY)).since, T0 + 5 * HOUR);
});

test('a message that goes at once (POST /push/run) counts too: it starts the alarm and it ends it', async () => {
  const w = hq();
  let at = T0;
  const kick = async () => {
    const waits = [];
    forgetAccessToken();
    resetKick();
    handlePushKick(new Request('https://hq.test/push/run', { method: 'POST' }), w.env, { waitUntil: (p) => waits.push(p) }, { fetchImpl: w.fetchImpl, now: () => at });
    await Promise.all(waits);
  };
  await quietly(async () => {
    w.fcm = 403;
    for (; at < T0 + 2 * MIN; at += MIN) {
      w.page();
      await kick();
    }
    assert.deepEqual(await w.down(), { since: T0, why: 'refused' });
    w.fcm = 200;
    w.page();
    await kick();
    assert.equal(await w.down(), null);
  });
});

test('a normal day writes nothing; a run that says nothing changes nothing; a KV that refuses stops no pop-up', async () => {
  const w = hq();
  for (const m of [1, 10, 11]) await w.minute(T0 + m * MIN);
  assert.equal(w.data.has(PUSH_KEY), false);
  await notePushRun(w.env, { skipped: 'google' }, T0);
  const before = w.data.get(PUSH_KEY);
  for (const run of [undefined, { skipped: 'busy' }, { skipped: 'error' }, { skipped: 'no-db' }]) await notePushRun(w.env, run, T0 + 15 * MIN);
  assert.equal(w.data.get(PUSH_KEY), before);
  w.kvRefuses = true;
  w.page();
  assert.equal((await w.minute(T0 + 12 * MIN)).sent, 1);
  assert.equal(await w.down(), null);
});

// ------------------------------------------------------------------ F567: failed jobs

test('the hourly look keeps what the gym server says about failed jobs; before 0191 there is no such part', async () => {
  const w = hq();
  const size = { dbBytes: 100e6, dbLimitBytes: 500e6 };
  w.sys = size;
  await quietly(() => runRoom(w.env, { fetchImpl: w.fetchImpl, now: T0 }));
  assert.equal('faults' in JSON.parse(w.data.get(ROOM_KEY)), false);
  w.sys = { ...size, faults: { day: 2, last: '2026-12-24T05:00:00+00:00', week: [{ fn: '_alert', state: '23514', n: 2 }, { fn: '<b>', state: '23514', n: 1 }] } };
  await quietly(() => runRoom(w.env, { fetchImpl: w.fetchImpl, now: T0 + 58 * MIN }));
  assert.deepEqual(JSON.parse(w.data.get(ROOM_KEY)).faults, { day: 2, last: '2026-12-24T05:00:00.000Z', week: [{ fn: '_alert', state: '23514', n: 2 }] });
});

test('failed jobs: one email, then at most one a day, and the words of HQ', async () => {
  const w = hq();
  w.failed(T0 - HOUR);
  await w.mail(T0);
  assert.equal(w.mails[0].subject, 'MettleUp HQ: a small job failed on the gym server');
  assert.match(w.mails[0].text, /- The gym server could not finish a small job, for example an alert to a gym or a member\. Last time: 24 Dec 2026, 10:37 \(2 times in 24 hours\)\. What people saved is safe, but that job was not done\. Tell Claude: failed jobs\./);
  await w.mail(T0 + 2 * HOUR);
  w.failed(T0 + 2 * HOUR);
  await w.mail(T0 + 3 * HOUR);
  assert.equal(w.mails.length, 1, 'the same day');
  await w.mail(T0 + 24 * HOUR);
  assert.equal(w.mails.length, 2, 'a new one since then: the next day');
  await w.mail(T0 + 49 * HOUR);
  assert.equal(w.mails.length, 2, 'no new one: no email');
  // It failed just before that second email, and HQ heard of it only after it: it is told the next day.
  w.failed(T0 + 23 * HOUR);
  await w.mail(T0 + 50 * HOUR);
  assert.equal(w.mails.length, 3);
});

test('pop-ups that do not leave: one email each time it starts, not one an hour', async () => {
  const w = hq();
  w.data.set(PUSH_KEY, JSON.stringify({ since: T0 - HOUR, why: 'google', times: 1, bad: T0 }));
  for (const h of [0, 1, 2, 3]) await w.mail(T0 + h * HOUR);
  assert.deepEqual(w.mails.map((m) => m.subject), ['MettleUp HQ: pop-ups do not reach members\u2019 phones']);
  w.data.set(PUSH_KEY, JSON.stringify({ since: T0 + 4 * HOUR, why: 'key', times: 1, bad: T0 + 5 * HOUR }));
  await w.mail(T0 + 5 * HOUR);
  assert.equal(w.mails.length, 2);
  assert.ok(JSON.parse(w.data.get(NEEDS_KEY)).pushAt === T0 + 4 * HOUR);
});

test('the lines in HQ: they ring once, go away by themselves, and strange answers show nothing', () => {
  const faults = { day: 1, last: iso(T0 - HOUR), week: [{ fn: '_push_note', state: '23514', n: 1 }] };
  assert.equal(needsLines({ faults }, T0).length, 1);
  assert.deepEqual(faultLines(faults, T0 + 48 * HOUR), []);
  assert.deepEqual(needsRose({}, { faults }).map((l) => l.key), ['faults']);
  assert.deepEqual(needsRose({ faults }, { faults }), []);
  assert.equal(needsTotal({ faults, pushDown: { since: T0, why: 'key' } }), 2, 'the number on the menu');
  assert.doesNotMatch(faultLines({ ...faults, day: 0 }, T0)[0].words, /24 hours/);
  assert.match(faultLines({ ...faults, day: 230 }, T0)[0].words, /\(230 times or more in 24 hours\)/);
  assert.deepEqual(faultRows({ faults }), [{ name: '_push_note (23514)', times: '1 time' }]);
  assert.match(pushDownLines({ since: T0, why: 'key' })[0].words, /^Pop-ups do not reach members\u2019 phones since 24 Dec 2026, 11:37: our key for Google is missing or broken\./);
  for (const odd of [null, {}, { since: T0, why: 'x' }, { since: 'x', why: 'key' }]) assert.deepEqual(pushDownLines(odd), []);
  for (const odd of [null, {}, { last: 'x' }]) assert.deepEqual(faultLines(odd, T0), []);
  for (const odd of [null, {}, { faults: {} }]) assert.deepEqual(faultRows(odd), []);
});
