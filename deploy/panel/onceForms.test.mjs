// node --test deploy/panel. R-946 slice 1c: the website forms pass the page's once-only id to the gym server, so a
// resend after a lost answer is recognised there (supabase 0140): Join online and "Ask the gym". A gym server without
// 0140 ("no such function" for the extra argument) gets the same call once more without the id, as before.
// Fake numbers only (90000 14xxx).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handleAsk } from './gymPageServe.js';
import { onceOf, rpcOnce } from './once.js';
import { handleSelfJoin } from './selfJoin.js';
import { sqliteD1 } from './sqliteD1.mjs';

const ID = 'act1400007-0a1b2c3d';
const env = () => ({ WEB: sqliteD1(), FEEDBACK_SALT: 'salt', GYM_PAGES: 'live' });
const post = (path, b) =>
  new Request(`https://x${path}`, { method: 'POST', body: JSON.stringify(b), headers: { 'CF-Connecting-IP': '1.1.1.1' } });
const join = {
  code: 'qa0002', name: 'Ravi Kumar', proof: `v1.join.9000014001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`,
  gender: 'male', plan: 'plan-monthly', start: '2026-11-20', adult: true, health: true, lang: 'en', website: '',
};
const ask = { slug: 'example-fitness', name: 'Ravi', phone: '9000014001', question: 'Ladies batch?', consent: true };
const JOINED = { status: 200, data: { ok: true, gymName: 'Shakti Gym', planName: 'Monthly', startsOn: '2026-11-20', totalP: 200000, linked: false, enquiryId: 'e-1' } };

/** A fake gym server. `old`: it has no 0140 yet, so a call with p_once is "no such function". */
function fakeRpc(reply, { old = false } = {}) {
  const calls = [];
  const rpc = async (fn, args) => {
    calls.push({ fn, args });
    if (old && 'p_once' in args) return { status: 404, data: { code: 'PGRST202', message: 'Could not find the function' } };
    return reply;
  };
  return { calls, rpc };
}
const quiet = (fn) => async () => {
  const [w, e] = [console.warn, console.error];
  console.warn = console.error = () => {};
  try { await fn(); } finally { [console.warn, console.error] = [w, e]; }
};

test('onceOf takes a well-formed id from the form and nothing else', () => {
  assert.equal(onceOf({ once: ` ${ID} ` }), ID);
  for (const bad of [undefined, null, '', 'bad id!', 'short', 'x'.repeat(81), 12345678]) assert.equal(onceOf({ once: bad }), null, String(bad));
  assert.equal(onceOf(null), null);
});

test('rpcOnce: with an id it is sent as p_once; an old server gets one more call without it; no id = the old call', async () => {
  const a = fakeRpc({ status: 200, data: { ok: true } });
  await rpcOnce(a.rpc, 'f', { p_x: 1 }, ID);
  assert.deepEqual(a.calls, [{ fn: 'f', args: { p_x: 1, p_once: ID } }]);
  const b = fakeRpc({ status: 200, data: { ok: true } }, { old: true });
  const r = await rpcOnce(b.rpc, 'f', { p_x: 1 }, ID);
  assert.equal(r.status, 200);
  assert.deepEqual(b.calls.map((c) => c.args), [{ p_x: 1, p_once: ID }, { p_x: 1 }]);
  const c = fakeRpc({ status: 200, data: { ok: true } });
  await rpcOnce(c.rpc, 'f', { p_x: 1 }, null);
  assert.deepEqual(c.calls, [{ fn: 'f', args: { p_x: 1 } }]);
});

test('Join online passes the page id to self_join_send; the answer is the first one', quiet(async () => {
  const { calls, rpc } = fakeRpc(JOINED);
  const r = await handleSelfJoin(post('/api/self-join', { ...join, once: ID }), env(), rpc);
  assert.equal(r.status, 201);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fn, 'self_join_send');
  assert.equal(calls[0].args.p_once, ID);
  assert.equal(calls[0].args.p_website, null);
  // An old gym server: the join still goes through, once, without the id.
  const old = fakeRpc(JOINED, { old: true });
  const r2 = await handleSelfJoin(post('/api/self-join', { ...join, once: ID }), env(), old.rpc);
  assert.equal(r2.status, 201);
  assert.equal(old.calls.length, 2);
  assert.equal('p_once' in old.calls[1].args, false);
  // An old page (no id) calls exactly as before.
  const plain = fakeRpc(JOINED);
  await handleSelfJoin(post('/api/self-join', join), env(), plain.rpc);
  assert.equal('p_once' in plain.calls[0].args, false);
}));

test('"Ask the gym" passes the page id to gym_page_ask_send', quiet(async () => {
  const { calls, rpc } = fakeRpc({ status: 200, data: { ok: true } });
  const r = await handleAsk(post('/api/gym-page/ask', { ...ask, once: ID }), env(), rpc);
  assert.equal(r.status, 201);
  assert.deepEqual(calls[0], { fn: 'gym_page_ask_send', args: { p_slug: 'example-fitness', p_name: 'Ravi', p_phone: '9000014001', p_question: 'Ladies batch?', p_consent: true, p_once: ID } });
  const old = fakeRpc({ status: 200, data: { ok: true } }, { old: true });
  assert.equal((await handleAsk(post('/api/gym-page/ask', { ...ask, once: ID }), env(), old.rpc)).status, 201);
  assert.equal(old.calls.length, 2);
}));

test('"Ask the gym": a busy once id answers 409 STILL_SAVING, not the general TRY_AGAIN (R-946)', quiet(async () => {
  const { rpc } = fakeRpc({ status: 400, data: { code: 'P0001', message: 'STILL_SAVING' } });
  const r = await handleAsk(post('/api/gym-page/ask', { ...ask, once: ID }), env(), rpc);
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { error: 'STILL_SAVING' });
}));
