// node --test deploy/panel/onceBusy.test.mjs. R-946: when the gym server says the first try of this same once-only id
// is still running (supabase 0139 STILL_SAVING), Join online answers 409 STILL_SAVING and the page shows the
// owner-approved line (9 Dec 2026), never its general "Could not send" error. ("Ask the gym": onceForms.test.mjs.)
// Fake numbers only (90000 14xxx).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { stillSaving } from './once.js';
import { handleSelfJoin } from './selfJoin.js';
import { sqliteD1 } from './sqliteD1.mjs';

const WORDS = 'Still saving. Wait a moment, then check before sending again.';
const ID = 'act1400007-0a1b2c3d';
const BUSY = { status: 400, data: { code: 'P0001', message: 'STILL_SAVING' } };
const repo = (f) => new URL(`../../${f}`, import.meta.url);
const read = (f) => readFileSync(repo(f), 'utf8').replace(/\r\n/g, '\n');
const join = {
  code: 'qa0002', name: 'Ravi Kumar', proof: `v1.join.9000014001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`,
  gender: 'male', plan: 'plan-monthly', start: '2026-11-20', adult: true, health: true, lang: 'en', website: '', once: ID,
};
const post = (b) => new Request('https://x/api/self-join', { method: 'POST', body: JSON.stringify(b), headers: { 'CF-Connecting-IP': '1.1.1.1' } });
const quiet = (fn) => async () => {
  const [w, e] = [console.warn, console.error];
  console.warn = console.error = () => {};
  try { await fn(); } finally { [console.warn, console.error] = [w, e]; }
};

test('stillSaving reads only the gym server\'s STILL_SAVING refusal', () => {
  assert.equal(stillSaving(BUSY), true);
  assert.equal(stillSaving({ status: 400, data: { message: 'x', details: 'STILL_SAVING' } }), true);
  for (const r of [null, { status: 200, data: { message: 'STILL_SAVING' } }, { status: 400, data: { message: 'NOT_STILL_SAVINGS' } }, { status: 500, data: { message: 'boom' } }]) {
    assert.equal(stillSaving(r), false, JSON.stringify(r));
  }
});

test('Join online: a busy once id answers 409 STILL_SAVING, not the general TRY_AGAIN', quiet(async () => {
  const rpc = async () => BUSY;
  const r = await handleSelfJoin(post(join), { WEB: sqliteD1(), FEEDBACK_SALT: 'salt' }, rpc);
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { error: 'STILL_SAVING' });
  // Any other refusal is still the general error.
  const other = await handleSelfJoin(post(join), { WEB: sqliteD1(), FEEDBACK_SALT: 'salt' }, async () => ({ status: 500, data: { message: 'boom' } }));
  assert.equal(other.status, 503);
}));

test('the Join and gym pages show the approved words for STILL_SAVING', () => {
  const j = read('apps/dashboard/public/join-online.html');
  assert.ok(j.includes(`STILL_SAVING: '${WORDS}'`), 'join page words');
  assert.match(j, /e === 'NOT_CONFIRMED' \|\| e === 'STILL_SAVING' \? e : 'TRY_AGAIN'/); // R-1374: a silent server too
  const g = read('apps/dashboard/public/gym-page/page.js');
  assert.ok(g.includes(`STILL_SAVING: '${WORDS}'`), 'gym page words (sayFail reads WORDS[error])');
});
