// node --test deploy/panel/whatsappStatus.test.mjs. F551 (R-1223): GET /api/whatsapp/status, what HQ's alarm and the
// outage watch read. D1 is real SQLite; Meta and Cloudflare's cache are stand-ins. Fake numbers only.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mock, test } from 'node:test';

import { phoneKey } from './phoneCode.js';
import { deleteOldInbound, handleInbound } from './phoneInbound.js';
import { ROBOT_PHONES } from './robotPhones.mjs';
import { sqliteD1 } from './sqliteD1.mjs';
import { handleWhatsAppHook } from './whatsappHook.js';
import { COUNT_FROM, SILENT_PEOPLE, handleWhatsAppStatus } from './whatsappStatus.js';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const APP_SECRET = 'meta-app-secret-fake';
const TOKEN = 'fake-whatsapp-token';
const T0 = Date.UTC(2027, 0, 2, 6, 0, 0); // after COUNT_FROM
mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const person = (i) => `90000000${String(i).padStart(2, '0')}`;
const URL_ = 'https://app.mettleup.fit/api/whatsapp/status';

/** Meta's answer to "how is the number?", and how often it was asked. */
function meta(status = 200, body = { status: 'CONNECTED', id: '111' }) {
  const m = { asked: 0, urls: [], status, body, dead: false };
  m.fetcher = async (url, init) => {
    m.asked += 1;
    m.urls.push(String(url));
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
    if (m.dead) throw new TypeError('fetch failed');
    return new Response(JSON.stringify(m.body), { status: m.status });
  };
  return m;
}

/** Cloudflare's cache for one place; a copy older than its max-age is gone. */
function fakeCache(clock) {
  const kept = new Map();
  return {
    async match(req) {
      const hit = kept.get(req.url);
      return hit && clock.now < hit.until ? new Response(hit.body) : undefined;
    },
    async put(req, res) {
      const age = Number(/max-age=(\d+)/.exec(res.headers.get('Cache-Control') || '')?.[1] ?? 0);
      kept.set(req.url, { body: await res.text(), until: clock.now + age * 1000 });
    },
  };
}

function setup(extra = {}) {
  const WEB = sqliteD1();
  const env = { WEB, PHONE_CODES: 'on', PHONE_CODE_SECRET: SECRET, WHATSAPP_APP_SECRET: APP_SECRET, WHATSAPP_INBOUND_NUMBER: '+91 90000 99999', WHATSAPP_TOKEN: TOKEN, WHATSAPP_PHONE_NUMBER_ID: '111', ...extra };
  const clock = { now: T0 };
  const logs = [];
  const f = (...a) => logs.push(a.join(' '));
  return { env, WEB, clock, meta: meta(), cache: fakeCache(clock), logs, log: { log: f, warn: f, error: f } };
}

async function read(s, now = s.clock.now, method = 'GET') {
  s.clock.now = now;
  const r = await handleWhatsAppStatus(new Request(URL_, { method }), s.env, { now, fetcher: s.meta.fetcher, cache: s.cache, log: s.log });
  return { status: r.status, cache: r.headers.get('Cache-Control'), body: await r.json() };
}

const quietly = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

/** A real start, as the app does it, each person from an own address. */
let addresses = 0;
async function start(s, phone, now) {
  const ip = `10.0.${Math.floor(addresses / 250)}.${addresses++ % 250}`;
  const req = new Request('https://app.mettleup.fit/api/phone-code/inbound/start', {
    method: 'POST', body: JSON.stringify({ phone, purpose: 'member' }), headers: { 'CF-Connecting-IP': ip },
  });
  const r = await quietly(() => handleInbound(req, s.env, '/api/phone-code/inbound/start', new URL(req.url), { now }));
  assert.equal(r.status, 200);
  return r.json();
}

/** Meta's signed webhook post with these messages. */
async function hook(s, value, now) {
  const raw = JSON.stringify({ entry: [{ changes: [{ field: 'messages', value }] }] });
  const headers = { 'X-Hub-Signature-256': `sha256=${createHmac('sha256', APP_SECRET).update(raw).digest('hex')}` };
  const req = new Request('https://app.mettleup.fit/api/whatsapp/hook', { method: 'POST', body: raw, headers });
  // The hook's own reply to the person must never reach the real Meta from a test.
  const env = { ...s.env, WHATSAPP_TOKEN: '' };
  assert.equal((await handleWhatsAppHook(req, env, new URL(req.url), s.log, now)).status, 200);
}
const textFrom = (from, body) => ({ messages: [{ from, id: 'wamid.1', type: 'text', text: { body } }] });

test('all is well: not down, sure, no cache on the way out, and nothing about a person', async () => {
  const s = setup();
  const r = await start(s, person(1), T0 - 5 * MIN);
  await hook(s, textFrom(`91${person(1)}`, `MettleUp code ${r.code}`), T0 - 4 * MIN);
  const a = await read(s, T0);
  assert.deepEqual(a, { status: 200, cache: 'no-store', body: { on: true, down: null, replies: null, sure: true, keyOk: true, heardAt: T0 - 4 * MIN } });
  assert.equal(s.meta.urls[0], 'https://graph.facebook.com/v27.0/111?fields=status');
});

test('GET only', async () => {
  assert.equal((await read(setup(), T0, 'POST')).status, 405);
});

test('switched off on purpose: only "on: false", and nobody is asked', async () => {
  const s = setup({ PHONE_CODES: 'off', WHATSAPP_APP_SECRET: '' });
  assert.deepEqual((await read(s)).body, { on: false });
  assert.equal(s.meta.asked, 0);
});

test('a lost setting: setup', async () => {
  for (const lost of ['PHONE_CODE_SECRET', 'WHATSAPP_APP_SECRET', 'WHATSAPP_INBOUND_NUMBER', 'WEB']) {
    const { body } = await read(setup({ [lost]: undefined }));
    assert.equal(body.on, true, lost);
    assert.equal(body.down, 'setup', lost);
  }
});

test('the database does not answer: database, never "all is well"', async () => {
  const s = setup();
  s.WEB.sqlite.exec('DROP TABLE phone_inbound');
  assert.equal((await read(s)).body.down, 'database');
});

test('silent: 5 people after the last message, each 10 minutes ago or more; 4 people or 9 minutes are not enough', async () => {
  assert.equal(SILENT_PEOPLE, 5);
  const s = setup();
  await hook(s, textFrom('919000000099', 'hello'), T0);
  for (let i = 1; i <= 4; i++) await start(s, person(i), T0 + i * MIN);
  assert.equal((await read(s, T0 + 60 * MIN)).body.down, null, '4 people');
  await start(s, person(5), T0 + 60 * MIN);
  assert.equal((await read(s, T0 + 69 * MIN)).body.down, null, 'the fifth is 9 minutes ago');
  const a = (await read(s, T0 + 70 * MIN)).body;
  assert.equal(a.down, 'silent');
  assert.equal(a.heardAt, T0);
  // A message of any kind ends it.
  await hook(s, { messages: [{ from: '919000000099', id: 'wamid.2', type: 'image' }] }, T0 + 71 * MIN);
  assert.deepEqual((await read(s, T0 + 80 * MIN)).body, { on: true, down: null, replies: null, sure: true, keyOk: true, heardAt: T0 + 71 * MIN });
});

test('one person who tries many times is one person; 2 people who never send are no alarm', async () => {
  const s = setup();
  await hook(s, textFrom('919000000099', 'hello'), T0);
  for (let i = 0; i < 3; i++) await start(s, person(1), T0 + (1 + i * 90) * MIN);
  await start(s, person(2), T0 + 2 * MIN);
  assert.equal((await read(s, T0 + 5 * 60 * MIN)).body.down, null);
});

test('messages come, but from a wrong number, without the code, too late or as a picture: no alarm', async () => {
  const image = (from) => ({ messages: [{ from, id: 'wamid.3', type: 'image' }] });
  const cases = {
    'another number': (r) => textFrom('919000000098', `MettleUp code ${r.code}`),
    'no code': () => textFrom(`91${person(5)}`, 'hello'),
    'a picture': () => image(`91${person(5)}`),
    'too late': (r) => textFrom(`91${person(5)}`, `MettleUp code ${r.code}`),
  };
  for (const [name, value] of Object.entries(cases)) {
    const s = setup();
    let last;
    for (let i = 1; i <= 5; i++) last = await start(s, person(i), T0 + i * MIN);
    const at = T0 + (name === 'too late' ? 30 : 6) * MIN;
    await hook(s, value(last), at);
    const a = (await read(s, T0 + 60 * MIN)).body;
    assert.equal(a.down, null, name);
    assert.equal(a.heardAt, at, name);
  }
});

test('news about a message that WE sent is not a message to us', async () => {
  const s = setup();
  await hook(s, { statuses: [{ id: 'wamid.X', status: 'delivered', recipient_id: '919000000001' }] }, T0);
  assert.equal((await read(s)).body.heardAt, null);
});

test('before the first "heard" row, the newest verified person is the last message', async () => {
  const s = setup();
  await start(s, person(1), T0);
  s.WEB.sqlite.exec(`UPDATE phone_inbound SET state = 'verified', verified_at = ${T0 + MIN}`);
  for (let i = 2; i <= 6; i++) await start(s, person(i), T0 + 2 * MIN);
  const a = (await read(s, T0 + 20 * MIN)).body;
  assert.equal(a.heardAt, T0 + MIN);
  assert.equal(a.down, 'silent');
});

test('the robots of our phone tests never make an alarm, and never hide one', async () => {
  const s = setup();
  for (let i = 0; i < 100; i++) await start(s, ROBOT_PHONES[i], T0 + i * 1000);
  assert.deepEqual((await read(s, T0 + 60 * MIN)).body, { on: true, down: null, replies: null, sure: false, keyOk: true, heardAt: null });
  for (let i = 1; i <= 5; i++) await start(s, person(i), T0 + 61 * MIN);
  assert.equal((await read(s, T0 + 80 * MIN)).body.down, 'silent');
  assert.equal(new Set(ROBOT_PHONES).size, 100);
  assert.deepEqual([ROBOT_PHONES[0], ROBOT_PHONES[99]], ['9876500100', '9876500199']);
  // Marked when the row is written, so the status address makes no keyed hash (10 ms of CPU on the free plan).
  const keys = s.WEB.sqlite.prepare('SELECT phone_key FROM phone_inbound ORDER BY created_at').all().map((r) => r.phone_key);
  assert.equal(keys.filter((k) => k.startsWith('robot-')).length, 100);
  assert.equal(keys[0], `robot-${await phoneKey(SECRET, ROBOT_PHONES[0])}`);
  assert.ok(keys.includes(await phoneKey(SECRET, person(5))), 'a real person keeps the plain key');
});

test('a real person who owns a number of the reserved list still verifies, and the message counts as heard', async () => {
  const s = setup();
  const r = await start(s, ROBOT_PHONES[7], T0);
  await hook(s, textFrom(`91${ROBOT_PHONES[7]}`, `MettleUp code ${r.code}`), T0 + MIN);
  assert.equal(s.WEB.sqlite.prepare("SELECT state FROM phone_inbound WHERE phone_key LIKE 'robot-%'").get().state, 'verified');
  assert.equal((await read(s, T0 + 2 * MIN)).body.heardAt, T0 + MIN);
  // A message without the code: the waiting row of this person is found too.
  const t = setup();
  await start(t, ROBOT_PHONES[8], T0);
  await hook(t, textFrom(`91${ROBOT_PHONES[8]}`, 'hello'), T0 + MIN);
  assert.equal(t.WEB.sqlite.prepare("SELECT no_code FROM phone_inbound WHERE phone_key LIKE 'robot-%'").get().no_code, 1);
});

test('tries before COUNT_FROM (robots with random numbers) are never counted', async () => {
  assert.equal(new Date(COUNT_FROM).toISOString(), '2026-12-28T00:30:00.000Z');
  const s = setup();
  for (let i = 1; i <= 8; i++) await start(s, person(i), COUNT_FROM - i * MIN);
  for (let i = 11; i <= 14; i++) await start(s, person(i), COUNT_FROM + (i - 11) * MIN);
  assert.equal((await read(s, COUNT_FROM + 60 * MIN)).body.down, null, '8 old ones and 4 new ones');
  await start(s, person(15), COUNT_FROM + 61 * MIN);
  assert.equal((await read(s, COUNT_FROM + 80 * MIN)).body.down, 'silent', '5 new ones');
});

test('no message and no try in the rows that are left: not down, but not sure', async () => {
  const s = setup();
  await hook(s, textFrom('919000000099', 'hello'), T0);
  assert.equal((await read(s, T0 + 60 * MIN)).body.sure, true);
  await deleteOldInbound(s.WEB, T0 + 3 * DAY);
  assert.deepEqual((await read(s, T0 + 3 * DAY)).body, { on: true, down: null, replies: null, sure: false, keyOk: true, heardAt: null });
});

test('Meta says that the number is not connected: number; every other word is only logged', async () => {
  for (const word of ['DISCONNECTED', 'BANNED', 'DELETED']) {
    const s = setup();
    s.meta.body = { status: word };
    assert.equal((await read(s)).body.down, 'number', word);
  }
  for (const word of ['FLAGGED', 'RATE_LIMITED', 'SOMETHING_NEW']) {
    const s = setup();
    s.meta.body = { status: word };
    assert.equal((await read(s)).body.down, null, word);
    assert.ok(s.logs.some((l) => l.includes(word)), word);
  }
});

test('the order: silent comes before Meta’s word', async () => {
  const s = setup();
  s.meta.body = { status: 'BANNED' };
  for (let i = 1; i <= 5; i++) await start(s, person(i), T0);
  assert.equal((await read(s, T0 + 10 * MIN)).body.down, 'silent');
});

test('the key ended (401, or error code 190) or is not there: only the replies stopped', async () => {
  for (const [status, body] of [[401, {}], [400, { error: { code: 190, message: 'expired' } }]]) {
    const s = setup();
    Object.assign(s.meta, { status, body });
    const a = (await read(s)).body;
    assert.deepEqual([a.down, a.replies, a.keyOk], [null, 'token', false]);
  }
  const s = setup({ WHATSAPP_TOKEN: '' });
  const a = (await read(s)).body;
  assert.deepEqual([a.down, a.replies, s.meta.asked], [null, 'token', 0]);
});

test('Meta does not answer or may not say: not sure, one log line with the code, never the token', async () => {
  const s = setup();
  await hook(s, textFrom('919000000099', 'hello'), T0);
  Object.assign(s.meta, { status: 403, body: { error: { code: 200, message: `no permission for ${TOKEN}` } } });
  s.logs.length = 0;
  assert.deepEqual((await read(s)).body, { on: true, down: null, replies: null, sure: false, keyOk: true, heardAt: T0 }, 'not sure of the number, but the key was taken');
  assert.equal(s.logs.length, 1);
  assert.match(s.logs[0], /403.*200/);
  const dead = setup();
  dead.meta.dead = true;
  const none = (await read(dead)).body;
  assert.deepEqual([none.sure, none.keyOk], [false, false], 'no answer says nothing about the key');
  const ill = setup();
  Object.assign(ill.meta, { status: 503, body: {} });
  assert.equal((await read(ill)).body.keyOk, false, 'a server error at Meta says nothing about the key');
  for (const line of [...s.logs, ...dead.logs]) assert.ok(!line.includes(TOKEN));
});

test('a stranger who opens it many times: Meta is asked once in 5 minutes, also when it does not answer', async () => {
  for (const dead of [false, true]) {
    const s = setup();
    s.meta.dead = dead;
    for (let i = 0; i < 20; i++) await read(s, T0 + i * 10_000);
    assert.equal(s.meta.asked, 1);
    await read(s, T0 + 5 * MIN);
    assert.equal(s.meta.asked, 2);
  }
});

test('what the rows say is kept 60 seconds, so a stranger cannot make the database work', async () => {
  const s = setup();
  assert.equal((await read(s)).body.heardAt, null);
  await hook(s, textFrom('919000000099', 'hello'), T0 + 1000);
  let reads = 0;
  const { prepare } = s.WEB;
  s.WEB.prepare = (...a) => { reads += 1; return prepare.apply(s.WEB, a); };
  for (let i = 1; i < 30; i++) assert.equal((await read(s, T0 + i * 2000)).body.heardAt, null);
  assert.equal(reads, 0);
  assert.equal((await read(s, T0 + 60_000)).body.heardAt, T0 + 1000);
});

test('"the database could not be read" is not kept: the next question reads it again', async () => {
  const s = setup();
  s.WEB.sqlite.exec('ALTER TABLE phone_inbound RENAME TO away');
  assert.equal((await read(s)).body.down, 'database');
  s.WEB.sqlite.exec('ALTER TABLE away RENAME TO phone_inbound');
  assert.equal((await read(s, T0 + 1000)).body.down, null);
});

test('Meta gets 2.5 seconds: HQ waits 6 for the whole answer', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('./whatsappStatus.js', import.meta.url), 'utf8'), /const META_MS = 2500;/);
});

test('a cache that fails changes nothing', async () => {
  const s = setup();
  s.cache = { match: async () => { throw new Error('cache down'); }, put: async () => { throw new Error('cache down'); } };
  const a = await read(s);
  assert.equal(a.status, 200);
  assert.equal(a.body.down, null);
});

test('worker.js serves it beside the webhook', async () => {
  const { readFileSync } = await import('node:fs');
  const worker = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  assert.match(worker, /if \(url\.pathname === '\/api\/whatsapp\/status'\) return handleWhatsAppStatus\(request, env\);/);
});

test('R-1283: a try of the app-review number is no waiting person, and its code is no message that arrived', async () => {
  const review = '9000099999';
  for (const [last, down] of [[review, null], [person(40), 'silent']]) {
    const s = setup({ REVIEW_PHONE_CODE: '135791', REVIEW_WRONG_PER_DAY: '10' });
    for (let i = 1; i < SILENT_PEOPLE; i++) await start(s, person(i), T0 - 30 * MIN);
    const r = await start(s, last, T0 - 20 * MIN);
    assert.equal(r.review, last === review ? true : undefined);
    assert.equal((await read(s, T0)).body.down, down);
  }
  const s = setup({ REVIEW_PHONE_CODE: '135791', REVIEW_WRONG_PER_DAY: '10' });
  const real = await start(s, person(1), T0 - 40 * MIN);
  await hook(s, textFrom(`91${person(1)}`, `MettleUp code ${real.code}`), T0 - 39 * MIN);
  const r = await start(s, review, T0 - 5 * MIN);
  const req = new Request('https://app.mettleup.fit/api/phone-code/inbound/review', { method: 'POST', body: JSON.stringify({ id: r.id, code: '135791' }) });
  const done = await quietly(() => handleInbound(req, s.env, '/api/phone-code/inbound/review', new URL(req.url), { now: T0 - 4 * MIN }));
  assert.deepEqual(await done.json(), { ok: true });
  assert.equal((await read(s, T0)).body.heardAt, T0 - 39 * MIN);
});
