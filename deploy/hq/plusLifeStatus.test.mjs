// R-1408: GET /plus-life/status. Run: node --test deploy/hq/plusLifeStatus.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { plusLifeOpen, plusLifeStatus } from './plusLifeStatus.js';

const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'k' };
const says = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
function store() {
  const kept = new Map();
  return { kept, match: async (k) => kept.get(k)?.clone(), put: async (k, r) => void kept.set(k, r) };
}

test('R-1408 open only while the offer runs and 10 or more places are left', () => {
  const row = (more) => ({ places: 200, taken: 0, on: true, changedAt: 'x', ...more });
  assert.deepEqual([row(), row({ taken: 190 }), row({ taken: 191 }), row({ taken: 200 }), row({ on: false }), row({ on: 'true' }), row({ taken: null }), null].map((seen) => plusLifeOpen(seen).open), [true, true, false, false, false, false, false, false]);
});

test('R-1408 the answer is two yes or no and no number; the server is asked once in 10 minutes', async () => {
  const cache = store();
  let calls = 0;
  const fetchImpl = async (url) => { calls += 1; assert.equal(url, 'https://db.test/rest/v1/rpc/hq_plus_life'); return says({ places: 200, taken: 37, on: true })(); };
  for (let i = 0; i < 3; i += 1) {
    const res = await plusLifeStatus(ENV, { fetchImpl, cache });
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=600');
    assert.equal(await res.text(), '{"open":true,"iphone":false}');
  }
  assert.equal(calls, 1);
});

test('R-1408 a server that is down or has no 0228 yet: "no", and the next look is a minute later', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const fetchImpl of [says({ code: 'PGRST202', message: 'no function' }, 404), async () => { throw new Error('down'); }]) {
    const res = await plusLifeStatus(ENV, { fetchImpl, cache: store() });
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=60');
    assert.deepEqual(await res.json(), { open: false, iphone: false });
  }
});

test('R-1409 each phone type has its own yes: 10 free places of its own pool, while the offer runs', () => {
  const seen = (android, iphone, on = true) => ({ places: 400, taken: 0, on, pools: [{ phone: 'android', free: android }, { phone: 'iphone', free: iphone }] });
  const cases = [[seen(10, 200), true, true], [seen(9, 200), false, true], [seen(163, 9), true, false], [seen(0, 0), false, false], [seen(200, 200, false), false, false],
    [{ places: 400, taken: 0, on: true, pools: [] }, false, false], [seen('200', null), false, false]];
  for (const [answer, open, iphone] of cases) assert.deepEqual(plusLifeOpen(answer), { open, iphone }, JSON.stringify(answer));
});
