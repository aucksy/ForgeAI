// node --test deploy/hq/signOutAll.test.mjs  (CI: ci.yml "HQ Worker tests"). R-1231 F561: "Sign out of all devices" ends
// every HQ sign-in that is older than the tap. Google, the gym server and the store are stand-ins.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { browserPhone, listOf, withPhone } from './alarmPhoneFixture.mjs';
import { forgetSignedOutAt, makeSession, seal, SESSION_COOKIE, SESSION_SECONDS, SIGNED_OUT_KEY } from './auth.js';
import { handle } from './worker.js';

const ORIGIN = 'https://hq.test';
const OWNER = 'owner@example.com';
const T0 = 1_800_000_000;

const kv = (over = {}) => {
  const kept = {};
  const gets = [];
  return { kept, gets, get: async (k) => { gets.push(k); return kept[k] ?? null; }, put: async (k, v) => { kept[k] = v; }, delete: async (k) => { delete kept[k]; }, list: listOf(() => Object.keys(kept)), ...over };
};
const env = (BACKUP, extra = {}) => ({
  AUTH_MODE: 'google', SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'k', HQ_ALLOWED_EMAIL: OWNER, HQ_SESSION_SECRET: 'x'.repeat(64),
  GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's', ASSETS: { fetch: async () => new Response('page') }, ...(BACKUP ? { BACKUP } : {}), ...extra,
});

const said = [];
const real = [console.warn, console.error, console.log];
beforeEach(() => {
  forgetSignedOutAt();
  said.length = 0;
  console.warn = console.error = console.log = (...a) => said.push(a.join(' '));
});
afterEach(() => { [console.warn, console.error, console.log] = real; });

/** A signed-in device: its cookie as the browser sends it back. */
const device = async (e, at) => (await makeSession(e, OWNER, at, at)).split(';')[0];
const ask = (e, cookie, at, { path = '/api/me', method = 'GET', origin = ORIGIN, body = '{}', db = async () => new Response('null') } = {}) =>
  handle(new Request(ORIGIN + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(method === 'POST' ? { Origin: origin, 'Content-Type': 'application/json' } : {}) }, ...(method === 'POST' ? { body } : {}) }), e, { now: new Date(at * 1000), fetchImpl: db });
const tap = (e, cookie, at, more) => ask(e, cookie, at, { path: '/api/sign-out-all', method: 'POST', ...more });

test('a lost phone: after the tap on the computer both are out, and a new sign-in in the same minute works', async () => {
  const e = env(kv());
  const phone = await device(e, T0);
  const computer = await device(e, T0 + 60);
  assert.equal((await ask(e, phone, T0 + 100)).status, 200);
  const logged = [];
  const r = await tap(e, computer, T0 + 100, { db: async (url, init) => { logged.push(JSON.parse(init.body)); return new Response('null'); } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('Set-Cookie'), new RegExp(`^${SESSION_COOKIE}=; .*Max-Age=0`));
  assert.equal(logged[0].p_action, 'sign_out_all');
  forgetSignedOutAt(); // another copy of the Worker: only the store knows
  for (const c of [phone, computer]) assert.equal((await ask(e, c, T0 + 101)).status, 401);
  assert.equal((await ask(e, phone, T0 + 101, { path: '/' })).headers.get('Location'), '/auth/login?back=%2F');
  const again = await device(e, T0 + 105);
  assert.equal((await ask(e, again, T0 + 105)).status, 200);
  assert.equal((await ask(e, again, T0 + 105 + SESSION_SECONDS - 1)).status, 200);
});

test('the store still gives the old value: the copy of the Worker that took the tap knows better', async () => {
  const store = kv();
  const e = env(store);
  const phone = await device(e, T0);
  await tap(e, await device(e, T0), T0 + 100);
  store.kept[SIGNED_OUT_KEY] = String(T0 - 500);
  assert.equal((await ask(e, phone, T0 + 101)).status, 401);
});

test('a cookie from before this change (no second inside) ends too, and works while nobody tapped', async () => {
  const e = env(kv());
  const old = `${SESSION_COOKIE}=${await seal({ email: OWNER, auth: T0, exp: T0 + SESSION_SECONDS }, e.HQ_SESSION_SECRET)}`;
  assert.equal((await ask(e, old, T0 + 100)).status, 200);
  await tap(e, old, T0 + 100);
  assert.equal((await ask(e, old, T0 + 101)).status, 401);
});

test('still works: HQ sign-in, 30 days: nobody ever tapped, no store, or a strange value', async () => {
  const strange = kv();
  strange.kept[SIGNED_OUT_KEY] = 'x';
  for (const e of [env(kv()), env(null), env(strange)]) {
    const c = await device(e, T0);
    assert.equal((await ask(e, c, T0 + SESSION_SECONDS - 1)).status, 200);
    assert.equal((await ask(e, c, T0 + SESSION_SECONDS + 1)).status, 401);
  }
});

test('it could not be saved: "not signed out", and nothing changes', async () => {
  for (const e of [env(kv({ put: async () => { throw new Error('KV is down'); } })), env(null)]) {
    const c = await device(e, T0);
    const r = await tap(e, c, T0 + 100);
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { error: 'SIGN_OUT_FAILED' });
    assert.equal(r.headers.get('Set-Cookie'), null);
    assert.equal((await ask(e, c, T0 + 101)).status, 200);
  }
});

test('the store cannot be read: HQ stays open, the last known tap still counts, and the log says it', async () => {
  const store = kv();
  const e = env(store);
  const before = await device(e, T0);
  await tap(e, before, T0 + 100);
  store.get = async () => { throw new Error('KV is down'); };
  assert.equal((await ask(e, before, T0 + 101)).status, 401);
  assert.equal((await ask(e, await device(e, T0 + 110), T0 + 111)).status, 200);
  assert.ok(said.some((s) => s.includes('could not be read')));
});

test('the gym server does not answer: the devices are out all the same', async () => {
  const e = env(kv());
  const c = await device(e, T0);
  assert.equal((await tap(e, c, T0 + 100, { db: async () => { throw new Error('down'); } })).status, 200);
  assert.equal((await ask(e, c, T0 + 101)).status, 401);
});

test('a stranger and another website cannot do it, and a stranger costs no read of the store', async () => {
  const store = kv();
  const e = env(store);
  assert.equal((await tap(e, null, T0)).status, 401);
  assert.equal((await tap(e, `${SESSION_COOKIE}=abc.def`, T0)).status, 401);
  assert.deepEqual(store.gets, []);
  assert.equal((await tap(e, await device(e, T0), T0 + 1, { origin: 'https://evil.test' })).status, 403);
  assert.deepEqual(store.kept, {});
});

test('the signed-out page says what happened', async () => {
  const words = async (path) => (await ask(env(kv()), null, T0, { path })).text();
  assert.match(await words('/signed-out?all=1'), /This device is signed out of HQ\. Your other devices are out in a minute or two\./);
  assert.match(await words('/signed-out'), /You are signed out of MettleUp HQ\./);
});

test('R-1238: a device joins the alarms only with a sign-in and a real browser address, and the tap forgets it', async () => {
  const store = kv();
  const e = env({ ...store, get: async (k, type) => { const v = store.kept[k] ?? null; return v && type === 'json' ? JSON.parse(v) : v; } });
  const w = { env: e, data: new Map(), fetchImpl: async () => new Response('null') };
  const rings = await withPhone(w); // the key and a push company; its own device is not in this store
  e.BACKUP.list = store.list;
  const cookie = await device(e, T0);
  const join = (c, body) => ask(e, c, T0 + 10, { path: '/api/alarm-phone', method: 'POST', body: JSON.stringify(body), db: w.fetchImpl });
  const phones = () => Object.keys(store.kept).filter((k) => k.startsWith('alarm/phone/'));
  const mine = await browserPhone();
  assert.equal((await join(null, mine)).status, 401);
  assert.equal((await join(cookie, { ...mine, endpoint: 'https://evil.example/x' })).status, 400);
  assert.deepEqual([phones().length, rings.length], [0, 0]);
  assert.deepEqual(await (await join(cookie, mine)).json(), { ok: true, isNew: true, took: true, lastAt: (T0 + 10) * 1000 });
  assert.deepEqual(await (await join(cookie, mine)).json(), { ok: true, isNew: false, took: true, lastAt: (T0 + 10) * 1000 });
  assert.deepEqual([phones().length, rings.length], [1, 1]);
  assert.equal(JSON.parse(store.kept[phones()[0]]).signedAt, T0);
  assert.equal((await tap(e, cookie, T0 + 100)).status, 200);
  assert.equal(phones().length, 0);
});
