// node --test deploy/hq/plusLife.test.mjs  (CI: ci.yml "HQ Worker tests"). R-1405: HQ reads the places of MettleUp Plus for
// life, and starts or stops the offer. The gym server is a stand-in; the real functions are in supabase/migrations/0228.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { forgetSignedOutAt, makeSession } from './auth.js';
import { handle } from './worker.js';

const ORIGIN = 'https://hq.test';
const OWNER = 'owner@example.com';
const T0 = 1_800_000_000;
const STATE = { places: 200, taken: 37, on: false, changedAt: null };
const ENV = {
  AUTH_MODE: 'google', SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'k', HQ_ALLOWED_EMAIL: OWNER, HQ_SESSION_SECRET: 'x'.repeat(64),
  GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's', ASSETS: { fetch: async () => new Response('page') },
};

const real = [console.warn, console.error, console.log];
beforeEach(() => {
  forgetSignedOutAt();
  console.warn = console.error = console.log = () => {};
});
afterEach(() => { [console.warn, console.error, console.log] = real; });

const answer = (status, body) => new Response(JSON.stringify(body), { status });
const MISSING = () => answer(404, { code: 'PGRST202', message: 'Could not find the function' });

/** The gym server: `asked` = [function, arguments] of each call. */
function server(over = {}) {
  const s = { asked: [], on: STATE.on };
  const fns = {
    hq_system: () => answer(200, { dbBytes: 5, dbLimitBytes: 10 }),
    hq_plus_life: () => answer(200, { ...STATE, on: s.on }),
    hq_plus_life_set: (a) => {
      s.on = a.p_on;
      return answer(200, { ...STATE, on: s.on });
    },
    ...over,
  };
  s.fetchImpl = async (url, init) => {
    const fn = /\/rpc\/([a-z_]+)$/.exec(String(url))?.[1];
    if (!fn) return answer(200, []); // GitHub's list of releases
    const args = JSON.parse(init.body);
    s.asked.push([fn, args]);
    return fns[fn](args);
  };
  return s;
}
const cookie = async () => (await makeSession(ENV, OWNER, T0, T0)).split(';')[0];
const ask = async (s, method, path, { body, signedIn = true, origin = ORIGIN } = {}) => handle(new Request(ORIGIN + path, {
  method,
  headers: { ...(signedIn ? { Cookie: await cookie() } : {}), ...(method === 'POST' ? { Origin: origin, 'Content-Type': 'application/json' } : {}) },
  ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
}), ENV, { now: new Date((T0 + 60) * 1000), fetchImpl: s.fetchImpl });
const set = (s, body, more) => ask(s, 'POST', '/api/plus-life', { body, ...more });

test('start and stop: the gym server gets the switch and who tapped, and the answer is the new state', async () => {
  const s = server();
  for (const on of [true, false]) {
    const r = await set(s, { on });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { plusLife: { ...STATE, on } });
    assert.deepEqual(s.asked.at(-1), ['hq_plus_life_set', { p_actor: OWNER, p_on: on }]);
  }
});

test('a wrong body changes nothing', async () => {
  const s = server();
  for (const body of [{}, { on: null }, { on: 'true' }, { on: 1 }, [], { most: 0 }, { most: 100_001 }, { most: 50.5 }, { most: '500' }, { most: null }, { on: true, most: 500 }]) {
    const r = await set(s, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.deepEqual(await r.json(), { error: 'BAD_REQUEST' });
  }
  assert.deepEqual(s.asked, []);
});

test('not signed in, or from another website: refused, and the gym server is not asked', async () => {
  const s = server();
  assert.equal((await set(s, { on: true }, { signedIn: false })).status, 401);
  assert.equal((await set(s, { on: true }, { origin: 'https://evil.test' })).status, 403);
  assert.deepEqual(s.asked, []);
});

test('the function is not on the gym server yet, or the server is down: an error, never "saved"', async () => {
  const missing = await set(server({ hq_plus_life_set: MISSING }), { on: true });
  assert.equal(missing.status, 400);
  assert.deepEqual(await missing.json(), { error: 'NOT_READY' });
  const down = await set(server({ hq_plus_life_set: () => { throw new Error('down'); } }), { on: true });
  assert.equal(down.status, 503);
});

test('System has the places, asked with no argument; the answer holds nothing about a person', async () => {
  const s = server();
  const r = await (await ask(s, 'GET', '/api/system')).json();
  assert.deepEqual(r.plusLife, STATE);
  assert.deepEqual(s.asked.find(([fn]) => fn === 'hq_plus_life'), ['hq_plus_life', {}]);
});

test('still works: the storage card, when the places cannot be read', async () => {
  for (const hq_plus_life of [MISSING, () => { throw new Error('down'); }, () => answer(500, {})]) {
    const res = await ask(server({ hq_plus_life }), 'GET', '/api/system');
    assert.equal(res.status, 200);
    const r = await res.json();
    assert.equal(r.plusLife, null);
    assert.deepEqual(r.system, { dbBytes: 5, dbLimitBytes: 10 });
  }
});

test('R-1409 the limit: the gym server gets the number and who tapped; its "no" goes back as it is', async () => {
  const s = server({ hq_plus_life_most: (a) => answer(200, { ...STATE, most: a.p_most }) });
  const r = await set(s, { most: 600 });
  assert.deepEqual([r.status, await r.json()], [200, { plusLife: { ...STATE, most: 600 } }]);
  assert.deepEqual(s.asked, [['hq_plus_life_most', { p_actor: OWNER, p_most: 600 }]]);
  const below = await set(server({ hq_plus_life_most: () => answer(400, { code: 'P0001', message: 'BELOW_GIVEN' }) }), { most: 5 });
  assert.deepEqual([below.status, await below.json()], [400, { error: 'BELOW_GIVEN' }]);
  const old = await set(server({ hq_plus_life_most: MISSING }), { most: 600 });
  assert.deepEqual(await old.json(), { error: 'NOT_READY' });
  assert.equal((await set(server(), { most: 600 }, { signedIn: false })).status, 401);
});
