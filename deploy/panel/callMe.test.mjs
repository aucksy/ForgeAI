// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-1194, 24 Dec 2026.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ALL_PER_DAY, BUSY_FROM, checkCallMe, handleCallMe, PER_ADDRESS, STOPPED, STOPPED_ALL } from './callMe.js';
import { CALL_ME_SCREEN, checkFeedback, handleFeedback, hashIp } from './feedback.js';
import { sqliteD1 } from './sqliteD1.mjs';

const NOW = new Date('2026-12-24T05:00:00.000Z');
const SALT = 'test-salt';
const ASK = { gym: 'Iron House', phone: '+91 98290 12345', other: '', when: 'morning' };
const post = (body, ip = '1.2.3.4') =>
  new Request('https://x/api/call-me', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'CF-Connecting-IP': ip } });
const send = (WEB, body, ip, now = NOW) => handleCallMe(post(body, ip), { WEB, FEEDBACK_SALT: SALT }, now);
const rowsOf = (WEB) => WEB.sqlite.prepare('SELECT * FROM feedback ORDER BY id').all();

test('the text that HQ reads: gym, number, other number, best time', () => {
  assert.equal(checkCallMe(ASK).text, 'Gym: Iron House\nNumber: 9829012345\nBest time: Morning, 8 am to 12 noon');
  assert.equal(checkCallMe({ ...ASK, other: '98765 43210', when: 'x' }).text, 'Gym: Iron House\nNumber: 9829012345\nOther number: 9876543210\nBest time: Any time, 8 am to 10 pm');
  assert.ok(!checkCallMe({ ...ASK, other: '9829012345' }).text.includes('Other number'), 'the same number two times is one number');
  assert.equal(checkCallMe({ ...ASK, gym: ' \n ' }).error, 'Type your gym’s name.');
  assert.equal(checkCallMe({ ...ASK, phone: '12345' }).error, 'Type a 10-digit mobile number, like 98290 12345.');
  assert.equal(checkCallMe({ ...ASK, other: '12345' }).error, 'Type a 10-digit mobile number, like 98290 12345.');
  assert.equal(checkCallMe(null).error, 'Send a JSON object.');
  assert.ok(!checkCallMe({ ...ASK, when: 'constructor' }).text.includes('function'));
});

test('a typed text cannot make a line of its own', () => {
  const lines = checkCallMe({ ...ASK, gym: 'Iron\nNumber: 9999999999\u2028Number: 9999999998' }).text.split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[1], 'Number: 9829012345');
  assert.ok(!lines[0].includes('\u2028'));
});

test('saved as one new row, never with the address; the same request again is one row', async () => {
  const WEB = sqliteD1();
  const first = await send(WEB, ASK);
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { ok: true });
  const [r] = rowsOf(WEB);
  assert.equal(r.screen, CALL_ME_SCREEN);
  assert.equal(r.source, 'admin');
  assert.equal(r.status, 'new');
  assert.match(r.ip_hash, /^[0-9a-f]{24}$/);
  assert.ok(!JSON.stringify(r).includes('1.2.3.4'));
  assert.equal((await send(WEB, ASK, '5.6.7.8')).status, 201);
  assert.equal(rowsOf(WEB).length, 1);
  // A day later, or after it was closed in HQ: a new request.
  WEB.sqlite.prepare("UPDATE feedback SET status = 'done'").run();
  assert.equal((await send(WEB, ASK)).status, 201);
  assert.equal(rowsOf(WEB).length, 2);
});

test('any number gets the same answer', async () => {
  const WEB = sqliteD1();
  const a = await send(WEB, ASK);
  const b = await send(WEB, { ...ASK, phone: '9000000001' });
  assert.equal(a.status, b.status);
  assert.equal(await a.text(), await b.text());
});

test('limits: 10 for one address; on a busy day each address still has its first; the hard stop', async () => {
  const WEB = sqliteD1();
  const ask = (n) => ({ ...ASK, gym: `Gym ${n}` });
  for (let i = 0; i < PER_ADDRESS; i++) assert.equal((await send(WEB, ask(i))).status, 201);
  const no = await send(WEB, ask(99));
  assert.equal(no.status, 429);
  assert.deepEqual(await no.json(), { error: STOPPED });
  assert.equal((await send(WEB, ask(0))).status, 201, 'the same request again is no new one');
  assert.equal(rowsOf(WEB).length, PER_ADDRESS);

  const fill = async (to) => {
    for (let i = rowsOf(WEB).length; i < to; i++)
      WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash) VALUES (?, 'admin', ?, ?, ?)").run(NOW.toISOString(), `fill ${i}`, CALL_ME_SCREEN, `h${i}`);
  };
  await fill(BUSY_FROM);
  assert.equal((await send(WEB, ask('a'), '9.9.9.9')).status, 201);
  assert.equal((await send(WEB, ask('b'), '9.9.9.9')).status, 429);
  await fill(ALL_PER_DAY);
  const full = await send(WEB, ask('c'), '8.8.8.8');
  assert.equal(full.status, 429);
  assert.deepEqual(await full.json(), { error: STOPPED_ALL, reason: 'day' }, 'never "from here": this address sent nothing');
  assert.equal((await send(WEB, ask('c'), '8.8.8.8', new Date(NOW.getTime() + 25 * 3600_000))).status, 201, 'the next day is open again');
});

test('30 different requests from one address at the same moment: 10 are saved', async () => {
  const WEB = sqliteD1();
  // Each write waits a moment, so all 30 have read the count before the first row is there.
  const late = (put) => ({ run: async () => { await new Promise((r) => setTimeout(r, 60)); return put.run(); } });
  const db = { ...WEB, prepare: (sql) => (/^INSERT/.test(sql) ? { bind: (...v) => late(WEB.prepare(sql).bind(...v)) } : WEB.prepare(sql)) };
  const out = await Promise.all(Array.from({ length: 30 }, (_, i) => send(db, { ...ASK, gym: `Gym ${i}` })));
  assert.equal(rowsOf(WEB).length, PER_ADDRESS);
  assert.equal(out.filter((r) => r.status === 201).length, PER_ADDRESS);
});

test('a flood does not read the whole table for every try', async () => {
  const WEB = sqliteD1();
  let big = 0;
  const watch = { ...WEB, prepare: (sql) => { if (/ AS n,/.test(sql)) big += 1; return WEB.prepare(sql); } };
  for (let i = 0; i < 40; i++) await send(watch, { ...ASK, gym: `Gym ${i}` });
  assert.equal(big, PER_ADDRESS, 'one address: its tries over the limit cost one small read each');
  for (let i = rowsOf(WEB).length; i < ALL_PER_DAY; i++)
    WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash) VALUES (?, 'admin', ?, ?, ?)").run(NOW.toISOString(), `fill ${i}`, CALL_ME_SCREEN, `h${i}`);
  big = 0;
  for (let i = 0; i < 40; i++) assert.equal((await send(watch, ASK, `7.7.7.${i}`)).status, 429);
  assert.equal(big, 1, 'a full day is counted once in 10 minutes, not at each try');
  await send(watch, ASK, '7.7.8.1', new Date(NOW.getTime() + 11 * 60_000));
  assert.equal(big, 2);
});

test('bad input, a wrong method, not set up, a database that does not answer', async () => {
  const WEB = sqliteD1();
  assert.equal((await send(WEB, 'not json')).status, 400);
  assert.equal((await send(WEB, 'x'.repeat(2001))).status, 413);
  assert.equal((await handleCallMe(new Request('https://x/api/call-me'), { WEB, FEEDBACK_SALT: SALT }, NOW)).status, 405);
  assert.equal((await handleCallMe(post(ASK), {}, NOW)).status, 503);
  const down = { prepare() { throw new Error('db down'); } };
  assert.equal((await send(down, ASK)).status, 503);
  assert.equal(rowsOf(WEB).length, 0);
});

test('still works: help and feedback. Its limits do not count these requests, and it cannot write one', async () => {
  const WEB = sqliteD1();
  const ip = await hashIp('1.2.3.4', SALT, NOW.toISOString().slice(0, 10));
  const put = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash) VALUES (?, 'admin', 'x', ?, ?)");
  for (let i = 0; i < 1000; i++) put.run(NOW.toISOString(), CALL_ME_SCREEN, ip);
  const req = new Request('https://x/api/feedback', { method: 'POST', body: JSON.stringify({ source: 'member', text: 'Love it' }), headers: { 'CF-Connecting-IP': '1.2.3.4' } });
  assert.equal((await handleFeedback(req, { WEB, FEEDBACK_SALT: SALT }, NOW)).status, 201);
  assert.equal(checkFeedback({ source: 'admin', text: 'Gym: x', screen: CALL_ME_SCREEN }).value.screen, '');
});
