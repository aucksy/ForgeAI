// node --test deploy/hq/appPhone.test.mjs. R-1245: HQ also rings the owner's phone through the MettleUp app. The real doors
// (worker.js), the real sender (push.js) and the panel's real tables; Google, the email and the store are stand-ins.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, mock, test } from 'node:test';

import { browserPhone, listOf } from './alarmPhoneFixture.mjs';
import { RING_CALLS, tellOwner } from './alarmPhones.js';
import { ADDED_NOTE, APP_KEY, APP_SEEN_KEY, TEST_WORDS } from './appPhone.js';
import { forgetSignedOutAt, makeSession, SIGNED_OUT_KEY } from './auth.js';
import { forgetAccessToken } from './push.js';
import { handle } from './worker.js';

const ORIGIN = 'https://hq.test';
const T0 = Date.UTC(2026, 11, 24, 8);
const MIN = 60_000;
const MIGRATIONS = new URL('../panel/migrations/', import.meta.url);
const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const ACCOUNT = JSON.stringify({ project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: pem, token_uri: 'https://oauth2.googleapis.com/token' });
const VAPID = JSON.stringify(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }));
const DEAD = [404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }];
const ALARM = { subject: 'MettleUp is down: the gym panel', text: 'Long words.', alert: 'The gym panel has not answered since 24 Dec, 12:38 pm.' };

mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
beforeEach(() => {
  forgetSignedOutAt();
  forgetAccessToken();
});

/** An HQ with an empty message list. `google`: what Google answers for one message to the app. */
async function hq({ google = () => [200, { name: 'x' }], mail = async () => {} } = {}) {
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'));
  const run = (sql, args = []) => ({ all: async () => ({ results: db.prepare(sql).all(...args) }), first: async () => db.prepare(sql).get(...args) ?? null, run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) });
  const kv = new Map();
  const w = { db, kv, app: [], browsers: [], calls: 0, logged: [], mails: [], google, now: T0 };
  w.env = {
    AUTH_MODE: 'google', SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'k', HQ_ALLOWED_EMAIL: 'owner@example.com', HQ_SESSION_SECRET: 'x'.repeat(64), GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's',
    FCM_SERVICE_ACCOUNT: ACCOUNT, VAPID_PRIVATE_JWK: VAPID,
    ALARM_MAIL: { send: async (m) => { await mail(m); w.mails.push(m); } },
    WEB: { prepare: (sql) => ({ ...run(sql), bind: (...args) => run(sql, args) }) },
    BACKUP: { get: async (k, type) => { const v = kv.get(k) ?? null; return v && type === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k), list: listOf(() => [...kv.keys()]) },
  };
  w.fetchImpl = async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://db.test/')) {
      w.logged.push(JSON.parse(init.body));
      return new Response('null');
    }
    w.calls += 1;
    if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at', expires_in: 3599 }));
    if (u.startsWith('https://fcm.googleapis.com/v1/')) {
      const { message } = JSON.parse(init.body);
      w.app.push(message);
      const [status, body] = w.google(message);
      return new Response(JSON.stringify(body), { status });
    }
    w.browsers.push(u.split('/').pop());
    return new Response(null, { status: u.includes('dead') ? 410 : 201 });
  };
  const signIn = async () => { w.cookie = (await makeSession(w.env, 'owner@example.com', w.now / 1000, w.now / 1000)).split(';')[0]; };
  await signIn();
  w.signIn = signIn;
  w.ask = async (path, body) => {
    const r = await handle(new Request(ORIGIN + path, { method: body ? 'POST' : 'GET', headers: { Cookie: w.cookie, Origin: ORIGIN, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }), w.env, { now: new Date(w.now), fetchImpl: w.fetchImpl });
    return { status: r.status, ...(await r.json()) };
  };
  w.say = (words, { ago = MIN, to = 'phone-address', source = 'member', screen = '', status = 'new' } = {}) =>
    Number(db.prepare('INSERT INTO feedback (at, source, text, screen, status, push_to, covered) VALUES (?, ?, ?, ?, ?, ?, ?)').run(new Date(w.now - ago).toISOString(), source, words, screen, status, to, 'no').lastInsertRowid);
  w.row = (id) => ({ ...db.prepare('SELECT status, note, push_to FROM feedback WHERE id = ?').get(id) });
  w.addMine = async () => {
    const id = w.say('HQ');
    await w.ask('/api/app-phone', { what: 'test', id });
    await w.ask('/api/app-phone', { what: 'yes', id });
    w.app.length = 0;
    return id;
  };
  return w;
}
async function quiet(fn) {
  const keep = [console.log, console.warn, console.error];
  const lines = [];
  console.log = console.warn = console.error = (...a) => lines.push(a.join(' '));
  try {
    return { out: await fn(), lines };
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
}
const tell = (w, words = ALARM, more = {}) => quiet(() => tellOwner(w.env, words, { fetchImpl: w.fetchImpl, now: w.now, ...more }));

test('the phone is added: his message, the test, his yes; then an alarm reaches the app with short words and opens no page', async () => {
  const w = await hq();
  assert.equal((await w.ask('/api/app-phone')).state, 'none');
  const id = w.say('  Hello\nfrom my phone ');
  const { rows } = await w.ask('/api/app-phone', { what: 'list' });
  assert.deepEqual(rows, [{ id, at: new Date(T0 - MIN).toISOString(), words: 'Hello from my phone', canPush: true }]);
  assert.equal(w.logged.at(-1).p_action, 'view_feedback');
  assert.equal((await w.ask('/api/app-phone', { what: 'test', id })).sent, 'sent');
  assert.deepEqual([w.app[0].token, w.app[0].data.title, w.app[0].data.message], ['phone-address', 'MettleUp HQ', `${TEST_WORDS} Open HQ.`]);
  assert.equal(w.kv.has(APP_KEY), false, 'nothing is saved before his answer');
  assert.deepEqual(w.row(id), { status: 'new', note: '', push_to: 'phone-address' });

  assert.deepEqual(await w.ask('/api/app-phone', { what: 'yes', id }), { status: 200, state: 'on', lastAt: T0 });
  assert.deepEqual(w.row(id), { status: 'done', note: ADDED_NOTE, push_to: '' });
  assert.deepEqual([w.logged.at(-1).p_action, w.logged.at(-1).p_detail], ['alarm_phone_on', { id }]);
  assert.ok(!JSON.stringify([w.logged, rows]).includes('phone-address'), 'the address is in no log and not on the page');

  w.now += 5 * MIN;
  const { out, lines } = await tell(w);
  assert.equal(out, true);
  const m = w.app[1];
  assert.equal(m.data.message, `${ALARM.alert} Open HQ.`);
  assert.deepEqual(JSON.parse(m.data.body), { kind: 'gym-message', push: 'hq_alarm' });
  assert.deepEqual([m.data.channelId, m.android], ['gym-messages', { priority: 'HIGH', ttl: '86400s' }]);
  assert.deepEqual([w.mails[0].subject, w.mails[0].text], [ALARM.subject, ALARM.text], 'the email keeps its own words');
  assert.ok(lines.some((l) => l.includes('phone app: 1 of 1')) && !lines.some((l) => /rang/.test(l)));
  assert.deepEqual(await w.ask('/api/app-phone'), { status: 200, state: 'on', lastAt: w.now });
});

test('the list: only the member app, only 10 minutes, the newest 3, no ask for a call, nothing that is done', async () => {
  const w = await hq();
  w.say('old', { ago: 11 * MIN });
  w.say('from a gym owner', { source: 'admin' });
  w.say('call me', { screen: 'sign-in/call-me' });
  w.say('done', { status: 'done' });
  assert.deepEqual((await w.ask('/api/app-phone', { what: 'list' })).rows, []);
  for (const t of ['1', '2', '3', 'x'.repeat(200)]) w.say(t, { to: '' });
  const { rows } = await w.ask('/api/app-phone', { what: 'list' });
  assert.deepEqual(rows.map((r) => [r.words.length, r.canPush]), [[80, false], [1, false], [1, false]]);
});

test('no address, an old message, or a test that Google does not take: nothing is saved and the page can say why', async () => {
  const w = await hq({ google: () => [500, {}] });
  const none = w.say('HQ', { to: '' });
  assert.equal((await w.ask('/api/app-phone', { what: 'test', id: none })).sent, 'no-address');
  assert.equal((await w.ask('/api/app-phone', { what: 'yes', id: none })).error, 'GONE');
  assert.equal((await w.ask('/api/app-phone', { what: 'test', id: w.say('HQ', { ago: 61 * MIN }) })).sent, 'gone');
  const id = w.say('HQ');
  assert.equal((await quiet(() => w.ask('/api/app-phone', { what: 'test', id }))).out.sent, 'retry');
  w.google = () => DEAD;
  assert.equal((await quiet(() => w.ask('/api/app-phone', { what: 'test', id }))).out.sent, 'dead');
  assert.equal(w.kv.has(APP_KEY), false);
  for (const body of [{ what: 'yes' }, { what: 'test', id: 'x' }, { what: 'other', id }, {}]) assert.equal((await w.ask('/api/app-phone', body)).status, 400);
  assert.equal(w.row(id).push_to, 'phone-address', 'his message is still there for the next try');
});

test('a member writes at the same time: that message stays an open question with its address', async () => {
  const w = await hq();
  const theirs = w.say('My plan is wrong', { to: 'member-address' });
  await w.addMine();
  assert.deepEqual(w.row(theirs), { status: 'new', note: '', push_to: 'member-address' });
  await tell(w);
  assert.deepEqual(w.app.map((m) => m.token), ['phone-address']);
});

test('only the phone app takes the alarm: it does not come again in 10 minutes', async () => {
  const w = await hq({ mail: async () => { throw new Error('421'); } });
  assert.equal((await tell(w)).out, false, 'no phone: nobody was told');
  await w.addMine();
  assert.equal((await tell(w)).out, true);
  w.google = () => [503, {}];
  assert.equal((await tell(w)).out, false, 'Google is busy: the alarm comes again');
  assert.equal((await w.ask('/api/app-phone')).state, 'on', 'busy is not dead');
});

test('a quiet alarm rings no phone app', async () => {
  const w = await hq();
  await w.addMine();
  await tell(w, ALARM, { quiet: true });
  assert.deepEqual([w.mails.length, w.app.length], [1, 0]);
});

test('the app was deleted: the card can say so, and nothing is sent there again; a new message adds the phone again', async () => {
  const w = await hq();
  await w.addMine();
  w.google = () => DEAD;
  assert.equal((await tell(w)).out, true);
  assert.deepEqual(await w.ask('/api/app-phone'), { status: 200, state: 'dead' });
  await tell(w);
  assert.equal(w.app.length, 1);
  w.google = () => [200, {}];
  w.now += MIN;
  await w.addMine();
  assert.equal((await w.ask('/api/app-phone')).state, 'on');
  await tell(w);
  assert.equal(w.app.length, 1);
});

test('R-1249: a phone that is not added, or not taken off, gets a second Log line "Not saved"; a browser that joins gets one line', async () => {
  const w = await hq();
  const actions = () => w.logged.splice(0).map((l) => l.p_action);
  assert.equal((await w.ask('/api/app-phone', { what: 'yes', id: 999 })).status, 400);
  assert.deepEqual(actions(), ['alarm_phone_on', 'alarm_phone_on_not_saved']);
  const put = w.env.BACKUP.put;
  w.env.BACKUP.put = async () => { throw new Error('store down'); };
  assert.notEqual((await w.ask('/api/app-phone', { what: 'off' })).status, 200);
  assert.deepEqual(actions(), ['alarm_phone_off', 'alarm_phone_off_not_saved']);
  w.env.BACKUP.put = put;
  const mine = await browserPhone();
  assert.equal((await w.ask('/api/alarm-phone', mine)).isNew, true);
  assert.equal((await w.ask('/api/alarm-phone', mine)).isNew, false);
  assert.deepEqual(actions(), ['alarm_phone_on'], 'a known browser writes no new line');
  // The push service refuses the browser: two lines, with the reason, and the browser is not kept.
  await w.ask('/api/alarm-phone', await browserPhone('dead'));
  assert.deepEqual(w.logged.splice(0).map((l) => [l.p_action, l.p_reason]), [['alarm_phone_on', null], ['alarm_phone_on_not_saved', 'The push service did not take the phone']]);
  assert.ok(![...w.kv.values()].some((v) => String(v).includes('/dead')));
  // Saved, then an old phone cannot be taken out: the browser rings, so no line says "Not saved".
  const del = w.env.BACKUP.delete;
  w.env.BACKUP.delete = async () => { throw new Error('store down'); };
  assert.equal((await w.ask('/api/alarm-phone', { ...(await browserPhone('second')), was: mine.endpoint })).isNew, true);
  w.env.BACKUP.delete = del;
  assert.deepEqual(actions(), ['alarm_phone_on']);
});

test('"Take this phone off" and "Sign out of all devices": no alarm, also when an alarm of the same minute writes late', async () => {
  const w = await hq();
  await w.addMine();
  assert.equal((await w.ask('/api/app-phone', { what: 'off' })).state, 'none');
  assert.equal(w.logged.at(-1).p_action, 'alarm_phone_off');
  await tell(w);
  assert.deepEqual([w.app.length, (await w.ask('/api/app-phone')).state], [0, 'none']);

  await w.addMine();
  const old = w.kv.get(APP_KEY);
  w.google = () => { w.kv.set(APP_KEY, JSON.stringify({ off: true })); return [200, {}]; }; // he signs out while the alarm runs
  await tell(w);
  assert.equal((await w.ask('/api/app-phone')).state, 'none', 'what the alarm learned stands under its own key');
  assert.ok(w.kv.has(APP_SEEN_KEY));

  w.now += MIN;
  assert.equal((await w.ask('/api/sign-out-all', {})).status, 200);
  assert.ok(Number(w.kv.get(SIGNED_OUT_KEY)) > 0);
  w.kv.set(APP_KEY, old); // an old copy of the store
  w.app.length = 0;
  await tell(w);
  assert.equal(w.app.length, 0);
  w.now += MIN;
  await w.signIn();
  await w.addMine();
  await tell(w);
  assert.equal(w.app.length, 1);
});

test('what the alarm learned cannot be kept: the alarm still counts as told', async () => {
  const w = await hq({ mail: async () => { throw new Error('421'); } });
  await w.addMine();
  const put = w.env.BACKUP.put;
  w.env.BACKUP.put = async (k, v) => { if (k === APP_SEEN_KEY) throw new Error('KV'); return put(k, v); };
  assert.equal((await tell(w)).out, true);
});

test('"Send me a test": the app and the browsers, the one in his hand first, and no email; the answer names each way', async () => {
  const w = await hq();
  assert.deepEqual(await w.ask('/api/alarm-test', {}), { status: 200, browsers: { asked: 0, took: 0 }, app: { asked: 0, took: 0 }, here: false });
  await w.addMine();
  const all = await Promise.all(['a', 'b', 'c', 'mine'].map((n) => browserPhone(n)));
  for (const [i, p] of all.entries()) w.kv.set(`alarm/phone/${i}`, JSON.stringify({ ...p, signedAt: T0 / 1000, seen: T0 - i }));
  const { out } = await quiet(() => w.ask('/api/alarm-test', { endpoint: all[3].endpoint }));
  assert.deepEqual([out.browsers, out.app.took, out.here], [{ asked: 3, took: 3 }, 1, true]);
  assert.equal((await quiet(() => w.ask('/api/alarm-test', { endpoint: 'https://fcm.googleapis.com/fcm/send/other' }))).out.here, false);
  // 4 browsers, 3 at a time: "mine" is the one used longest ago, so it is there only because it is in his hand.
  assert.deepEqual([w.browsers.slice(0, 3).includes('mine'), w.browsers.slice(3).includes('mine'), w.browsers.length, w.app.length, w.mails.length], [true, false, 6, 2, 0]);
});

test('the worst alarm stays inside its calls: 3 dead browsers, 3 more, and the app with a new Google key', async () => {
  const w = await hq();
  await w.addMine();
  for (const [i, n] of ['dead1', 'dead2', 'dead3', 'a', 'b', 'c'].entries()) w.kv.set(`alarm/phone/${i}`, JSON.stringify({ ...(await browserPhone(n)), signedAt: T0 / 1000, seen: T0 - i }));
  forgetAccessToken();
  w.calls = 0;
  await tell(w);
  assert.equal(w.calls, RING_CALLS);
  assert.deepEqual(w.browsers.sort(), ['a', 'b', 'c', 'dead1', 'dead2', 'dead3']);
});
