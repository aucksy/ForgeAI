// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). Launch H7, 21 Oct 2026.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_TEXT, checkFeedback, handleFeedback, hashIp, limitNet } from './feedback.js';
import { sqliteD1 } from './sqliteD1.mjs';

/** A database that does not answer. */
const downD1 = () => ({
  prepare() {
    throw new Error('db down');
  },
});
const rowsOf = (WEB) => WEB.sqlite.prepare('SELECT * FROM feedback ORDER BY id').all();

const post = (body, ip = '1.2.3.4') =>
  new Request('https://x/api/feedback', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'CF-Connecting-IP': ip } });

test('checks the message: text, app, short fields, gym code, sender id', () => {
  assert.equal(checkFeedback({ source: 'member', text: '  ' }).error, 'Write something first.');
  assert.equal(checkFeedback({ source: 'phone', text: 'hi' }).error, 'Unknown app.');
  assert.ok(checkFeedback({ source: 'member', text: 'x'.repeat(MAX_TEXT + 1) }).error);
  const v = checkFeedback({ source: 'admin', text: ' Rest timer is slow ', gym: 'forge1', sender: 'abc', device: 'd'.repeat(500) }).value;
  assert.equal(v.text, 'Rest timer is slow');
  assert.equal(v.gym, 'FORGE1');
  assert.equal(v.sender, ''); // too short to be an install id
  assert.equal(v.device.length, 120);
  assert.equal(checkFeedback({ source: 'member', text: 'x', gym: 'DROP TABLE' }).value.gym, '');
});

test('saves a good message with a hashed address, never the address itself', async () => {
  const WEB = sqliteD1();
  const res = await handleFeedback(post({ source: 'member', text: 'Love it', app: '0.50.0', sender: 'install-12345678' }), { WEB, FEEDBACK_SALT: 'test-salt' });
  assert.equal(res.status, 201);
  assert.equal(rowsOf(WEB).length, 1);
  assert.equal(rowsOf(WEB)[0].text, 'Love it');
  assert.match(rowsOf(WEB)[0].ip_hash, /^[0-9a-f]{24}$/);
  assert.ok(!JSON.stringify(rowsOf(WEB)).includes('1.2.3.4'));
});

test('plain answers for bad input, a wrong method, no database, a database failure', async () => {
  const WEB = sqliteD1();
  assert.equal((await handleFeedback(post('not json'), { WEB, FEEDBACK_SALT: 'test-salt' })).status, 400);
  assert.equal((await handleFeedback(new Request('https://x/api/feedback'), { WEB, FEEDBACK_SALT: 'test-salt' })).status, 405);
  assert.equal((await handleFeedback(post({ source: 'member', text: 'x' }), {})).status, 503);
  assert.equal((await handleFeedback(post({ source: 'member', text: 'x' }), { WEB: downD1(), FEEDBACK_SALT: 'test-salt' })).status, 503);
  assert.equal((await handleFeedback(post('x'.repeat(MAX_TEXT * 4 + 1)), { WEB, FEEDBACK_SALT: 'test-salt' })).status, 413);
  assert.equal(rowsOf(WEB).length, 0);
});

// ------------------------------------------------------------------ F553 (R-1225): the limits on saving
const NOW = new Date('2026-12-23T10:00:00.000Z');
const SALT = 'test-salt';
const HERE = 'This message was not sent, because too many came from here today. Try again tomorrow, or email contact@mettleup.fit.';
const ALL = 'This message was not sent, because we got too many messages today. Try again tomorrow, or email contact@mettleup.fit.';
const DELETE = { source: 'admin', text: 'Delete our gym from MettleUp', screen: 'settings/delete-request' };

const countOf = (WEB, table = 'feedback') => WEB.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
/** `n` saved rows: from one address (`ip`), or each from its own when there is none. */
async function fill(WEB, n, { ip = '', status = 'new', at = NOW.toISOString(), screen = '' } = {}) {
  const hash = ip ? await hashIp(ip, SALT, NOW.toISOString().slice(0, 10)) : '';
  const add = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash, status) VALUES (?, 'member', 'x', ?, ?, ?)");
  for (let i = 0; i < n; i++) add.run(at, screen, hash || `other-${status}-${i}`, status);
}
async function send(WEB, body = {}, ip = '1.2.3.4') {
  const warned = [];
  const orig = console.warn;
  console.warn = (...a) => warned.push(a.map(String).join(' '));
  try {
    const res = await handleFeedback(post({ source: 'member', text: 'my secret words', ...body }, ip), { WEB, FEEDBACK_SALT: SALT }, NOW);
    return { status: res.status, body: await res.json(), warned };
  } finally {
    console.warn = orig;
  }
}

test('F553 a busy gym Wi-Fi: 21 people on one address, and 21 messages of one install, are all saved', async () => {
  const WEB = sqliteD1();
  for (let i = 0; i < 21; i++) assert.equal((await send(WEB, { sender: `install-person-${i}` })).status, 201);
  assert.equal(countOf(WEB), 21);
  for (let i = 0; i < 21; i++) assert.equal((await send(WEB, { sender: 'install-aaaaaaaa' })).status, 201);
  assert.equal(countOf(WEB), 42);
});

test('F553 one address sends too many: the 101st is stopped, nothing is written, another address can still send', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 99, { ip: '1.2.3.4' });
  assert.equal((await send(WEB)).status, 201);
  for (const once of [undefined, 'Ab3dEf6hIj9kLm2n-0a1b2c3d']) {
    const before = WEB.sqlite.prepare('SELECT total_changes() AS n').get().n;
    const r = await send(WEB, { once, sender: 'install-12345678' });
    assert.deepEqual([r.status, r.body], [429, { error: HERE }]);
    assert.equal(WEB.sqlite.prepare('SELECT total_changes() AS n').get().n, before, 'a refused try writes no row');
    assert.equal(r.warned.length, 1);
    assert.match(r.warned[0], /here/);
    assert.ok(!r.warned[0].includes('secret words') && !r.warned[0].includes('1.2.3.4'));
  }
  assert.equal((await send(WEB, {}, '5.6.7.8')).status, 201);
});

test('F553 messages older than 24 hours do not count', async () => {
  const WEB = sqliteD1();
  const old = new Date(NOW.getTime() - 25 * 3_600_000).toISOString();
  await fill(WEB, 100, { ip: '1.2.3.4', at: old });
  await fill(WEB, 1000, { at: old });
  assert.equal((await send(WEB)).status, 201);
});

test('F553 a busy day: from 800 on, each address can still send its first 3', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 3, { ip: '9.9.9.9' });
  await fill(WEB, 796);
  assert.equal((await send(WEB, {}, '9.9.9.9')).status, 201, 'at 799 nobody is stopped');
  for (let i = 0; i < 3; i++) assert.equal((await send(WEB)).status, 201);
  const r = await send(WEB);
  assert.deepEqual([r.status, r.body], [429, { error: ALL }]);
  assert.match(r.warned.join(), /all/);
  assert.equal((await send(WEB, {}, '5.6.7.8')).status, 201);
});

test('F553 the day is full: at 1,000 the next message is stopped with the plain words', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 999);
  assert.equal((await send(WEB)).status, 201);
  const r = await send(WEB, {}, '5.6.7.8');
  assert.deepEqual([r.status, r.body], [429, { error: ALL }]);
  assert.equal(countOf(WEB), 1000);
});

test('R-1196 still works: help and feedback: 250 emails saved in a day change no limit', async () => {
  const withMails = () => {
    const WEB = sqliteD1();
    const mail = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash, status, input) VALUES (?, 'email', 'x', 'mail/contact', ?, ?, 'person')");
    for (let i = 0; i < 250; i++) mail.run(NOW.toISOString(), `mail:${i}`, i % 2 ? 'mail' : 'done');
    return WEB;
  };
  const WEB = withMails();
  await fill(WEB, 3, { ip: '9.9.9.9' });
  await fill(WEB, 796);
  assert.equal((await send(WEB, {}, '9.9.9.9')).status, 201, 'at 799 messages nobody is stopped');
  assert.equal((await send(WEB, {}, '9.9.9.9')).status, 429, 'at 800 the busy limit starts, as before');
  const FULL = withMails();
  await fill(FULL, 999);
  assert.equal((await send(FULL)).status, 201, 'message 1,000');
  assert.equal((await send(FULL, {}, '5.6.7.8')).status, 429);
});

test('F553 delete our gym: saved when messages are stopped, with its own limit of 3 for each address', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 100, { ip: '1.2.3.4' });
  await fill(WEB, 900);
  assert.equal((await send(WEB)).status, 429);
  for (let i = 0; i < 3; i++) assert.equal((await send(WEB, { ...DELETE, once: `delete-request-${i}` })).status, 201);
  for (const once of [undefined, 'delete-request-9']) {
    const r = await send(WEB, { ...DELETE, once });
    assert.deepEqual([r.status, r.body], [429, { error: HERE }]);
    assert.match(r.warned.join(), /delete/);
  }
  assert.equal(countOf(WEB, 'once_keys'), 3);
  assert.equal((await send(WEB, DELETE, '5.6.7.8')).status, 201);
  // Only the owner's app sends one: the same screen name from the member app is an ordinary message.
  assert.equal((await send(WEB, { ...DELETE, source: 'member' }, '6.7.8.9')).status, 429);
});

test('F553 delete requests have a total for the day, and never use up the messages of others', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 1, { screen: DELETE.screen });
  WEB.sqlite.exec("UPDATE feedback SET source = 'admin'");
  const add = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash, status) VALUES (?, 'admin', 'x', ?, ?, 'new')");
  for (let i = 0; i < 198; i++) add.run(NOW.toISOString(), DELETE.screen, `net-${i}`);
  await fill(WEB, 796);
  assert.equal((await send(WEB, DELETE)).status, 201, 'the 200th');
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    const r = await send(WEB, DELETE, '5.6.7.8');
    assert.deepEqual([r.status, r.body], [429, { error: ALL }]);
  } finally {
    console.error = orig;
  }
  assert.match(errors.join(), /delete requests of the day are full/);
  // 799 messages + 200 delete requests: it is not a busy day, and nobody is stopped.
  await fill(WEB, 3, { ip: '9.9.9.9' });
  assert.equal((await send(WEB, {}, '9.9.9.9')).status, 201);
});

test('F553 a full day: 200 tries of one address write nothing and read the table once a minute', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 1000);
  const real = WEB.prepare;
  let big = 0;
  WEB.prepare = (sql) => {
    if (/MAX\(id\)/.test(sql)) big += 1;
    return real(sql);
  };
  const before = WEB.sqlite.prepare('SELECT total_changes() AS n').get().n;
  for (let i = 0; i < 200; i++) assert.equal((await send(WEB, { once: `try-number-${i}` })).status, 429);
  assert.equal(WEB.sqlite.prepare('SELECT total_changes() AS n').get().n, before);
  assert.equal(big, 1);
});

test('F553 still works: crash reports use up no message', async () => {
  const WEB = sqliteD1();
  await fill(WEB, 1000, { ip: '1.2.3.4', status: 'crash' });
  assert.equal((await send(WEB)).status, 201);
});

test('F553 still works: a retry at the limit gets its first answer; an unreadable once table is a stop', async () => {
  const WEB = sqliteD1();
  const mine = { once: 'Ab3dEf6hIj9kLm2n-0a1b2c3d', sender: 'install-12345678' };
  assert.equal((await send(WEB, mine)).status, 201);
  await fill(WEB, 99, { ip: '1.2.3.4' });
  const again = await send(WEB, mine);
  assert.deepEqual([again.status, again.body], [201, { ok: true, id: 1, again: true }]);
  assert.equal(countOf(WEB), 100);
  assert.equal((await send(WEB, { ...mine, sender: 'install-87654321' })).status, 429, 'the id of another install is not mine');
  WEB.sqlite.exec('DROP TABLE once_keys');
  assert.equal((await send(WEB, mine)).status, 429);
});

test('F553 no limit reads the whole table', async () => {
  const WEB = sqliteD1();
  const seen = [];
  const real = WEB.prepare;
  WEB.prepare = (sql) => {
    if (/^SELECT/.test(sql) && /feedback/.test(sql)) seen.push(sql);
    return real(sql);
  };
  await send(WEB, { once: 'Ab3dEf6hIj9kLm2n-0a1b2c3d' });
  await send(WEB, DELETE);
  assert.ok(seen.length >= 3);
  for (const sql of seen) {
    const plan = WEB.sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail);
    assert.ok(!plan.some((d) => /SCAN feedback/.test(d)), `${sql}\n${plan.join('\n')}`);
    assert.ok(plan.some((d) => /SEARCH feedback USING (INDEX feedback_ip \(ip_hash=\? AND at>\?\)|INTEGER PRIMARY KEY \(rowid>\?\))/.test(d)), plan.join('\n'));
  }
});

test('the address hash needs the secret and changes each day', async () => {
  const a = sqliteD1();
  const b = sqliteD1();
  await handleFeedback(post({ source: 'member', text: 'x' }), { WEB: a, FEEDBACK_SALT: 's1' }, new Date('2026-10-21T10:00:00Z'));
  await handleFeedback(post({ source: 'member', text: 'x' }), { WEB: a, FEEDBACK_SALT: 's1' }, new Date('2026-10-22T10:00:00Z'));
  await handleFeedback(post({ source: 'member', text: 'x' }), { WEB: b, FEEDBACK_SALT: 's2' }, new Date('2026-10-21T10:00:00Z'));
  assert.notEqual(rowsOf(a)[0].ip_hash, rowsOf(a)[1].ip_hash);
  assert.notEqual(rowsOf(a)[0].ip_hash, rowsOf(b)[0].ip_hash);
  assert.equal((await handleFeedback(post({ source: 'member', text: 'x' }), { WEB: a })).status, 503);
});

// R-149 (28 Oct 2026): the floating button says how a message was written; older apps say nothing.
test('keeps how it was written (voice or typed); anything else, or nothing, is blank', () => {
  assert.equal(checkFeedback({ source: 'member', text: 'x', input: 'voice' }).value.input, 'voice');
  assert.equal(checkFeedback({ source: 'member', text: 'x', input: 'typed' }).value.input, 'typed');
  assert.equal(checkFeedback({ source: 'member', text: 'x', input: 'rm -rf /' }).value.input, '');
  assert.equal(checkFeedback({ source: 'member', text: 'x' }).value.input, '');
  // `source` still names the app, never the way it was written.
  assert.equal(checkFeedback({ source: 'voice', text: 'x' }).error, 'Unknown app.');
});

test('real SQL (every migration): an old app, the admin app and the new floating button all save', async () => {
  const WEB = sqliteD1();
  const env = { WEB, FEEDBACK_SALT: 'test-salt' };
  // An app from before R-149: no `input`.
  assert.equal((await handleFeedback(post({ source: 'member', text: 'old app', app: '0.58.0', screen: 'settings/feedback' }), env)).status, 201);
  assert.equal((await handleFeedback(post({ source: 'admin', text: 'desk', screen: 'more' }), env)).status, 201);
  assert.equal(
    (await handleFeedback(post({ source: 'member', text: 'rest timer jumps', app: '0.60.0', screen: 'session/active', input: 'voice' }), env)).status,
    201,
  );
  const rows = WEB.sqlite.prepare('SELECT text, screen, input, status FROM feedback ORDER BY id').all();
  assert.deepEqual(
    rows.map((r) => [r.text, r.screen, r.input, r.status]),
    [
      ['old app', 'settings/feedback', '', 'new'],
      ['desk', 'more', '', 'new'],
      ['rest timer jumps', 'session/active', 'voice', 'new'],
    ],
  );
});

// R-286 security check: IPv6 limits count the /64, so one phone cannot dodge them with new addresses.
test('limitNet keeps IPv4 and cuts IPv6 to its /64', () => {
  assert.equal(limitNet('203.0.113.9'), '203.0.113.9');
  assert.equal(limitNet('2401:4900:1c2a:5e10:aaaa:bbbb:cccc:dddd'), '2401:4900:1c2a:5e10::/64');
  assert.equal(limitNet('2401:4900:1c2a:5e10::1'), '2401:4900:1c2a:5e10::/64');
  assert.equal(limitNet('2401:4900::1'), '2401:4900:0:0::/64');
  assert.equal(limitNet('2401:0db8:0001:0000:1::'), '2401:db8:1:0::/64');
  assert.equal(limitNet('unknown'), 'unknown');
});
