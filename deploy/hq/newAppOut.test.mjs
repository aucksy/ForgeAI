// R-1408: GET /new-app/status. Run: node --test deploy/hq/newAppOut.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { newAppOut, newAppStatus } from './newAppOut.js';

const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'k' };
const says = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
function store() {
  const kept = new Map();
  return { match: async (k) => kept.get(k)?.clone(), put: async (k, r) => void kept.set(k, r) };
}

test('the new app is out from the day that the offer starts, and it stays out when the offer stops', () => {
  const row = (more) => ({ places: 200, taken: 0, on: false, changedAt: '2026-12-29T15:05:00.123456+00:00', ...more });
  const cases = [[row(), false], [row({ on: true }), true], [row({ taken: 1 }), true], [row({ on: true, taken: 200 }), true], [row({ on: 'true' }), false], [row({ taken: null }), false], [null, false],
    // Started and stopped before the first gift: the app is out all the same. No date, or a strange one, says nothing.
    [row({ changedAt: '2027-01-02T04:30:00.5+00:00' }), true], [row({ changedAt: null }), false], [row({ changedAt: 'x' }), false], [{}, false],
    // 0231: every gift is paused, so no place is in use, and the offer is off.
    [row({ pools: [{ phone: 'android', given: 3 }, { phone: 'iphone', given: 0 }] }), true], [row({ pools: [{ phone: 'android', given: 0 }, null] }), false]];
  for (const [seen, out] of cases) assert.equal(newAppOut(seen), out, JSON.stringify(seen));
});

test('the answer is one yes or no and no number; the server is asked once in 10 minutes, and once a day after a yes', async () => {
  const cache = store();
  let calls = 0;
  const fetchImpl = async (url) => { calls += 1; assert.equal(url, 'https://db.test/rest/v1/rpc/hq_plus_life'); return says({ places: 200, taken: 37, on: true })(); };
  for (let i = 0; i < 3; i += 1) {
    const res = await newAppStatus(ENV, { fetchImpl, cache });
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=86400');
    assert.equal(await res.text(), '{"out":true}');
  }
  assert.equal(calls, 1);
  const no = await newAppStatus(ENV, { fetchImpl: says({ places: 200, taken: 0, on: false, changedAt: '2026-12-29T15:05:00+00:00' }), cache: store() });
  assert.equal(no.headers.get('Cache-Control'), 'public, max-age=600');
  assert.equal(await no.text(), '{"out":false}');
});

test('a server that is down or has no 0228: "no", and the next look is a minute later', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const fetchImpl of [says({ code: 'PGRST202', message: 'no function' }, 404), async () => { throw new Error('down'); }]) {
    const res = await newAppStatus(ENV, { fetchImpl, cache: store() });
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=60');
    assert.deepEqual(await res.json(), { out: false });
  }
});

test('HQ answers it before the sign-in, beside /plus-life/status', () => {
  const worker = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  assert.match(worker, /url\.pathname === '\/new-app\/status' && request\.method === 'GET'\) return secure\(await newAppStatus\(env\)\);/);
});
