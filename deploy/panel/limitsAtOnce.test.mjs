// node --test deploy/panel/limitsAtOnce.test.mjs. Each daily limit holds when many calls come at the same moment, and it
// counts one IPv6 network as one address. The real handlers and the real SQL (sqliteD1.mjs); the gym server, WhatsApp and
// Claude are fakes. Made-up people, gyms and numbers only.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { mock, test } from 'node:test';

import { CRASH_ALL_PER_DAY, CRASH_PER_DAY, handleCrash } from './crash.js';
import { ALL_PER_DAY, BUSY_FROM, DELETE_PER_ADDRESS, DELETE_PER_DAY, PER_ADDRESS, STOP_ALL, STOP_HERE, handleFeedback } from './feedback.js';
import { PER_DAY as FRIEND_PER_DAY, handleFriend } from './friend.js';
import { ASK_PER_DAY, REPORT_PER_DAY, handleAsk, handleReport } from './gymPageServe.js';
import { ALL_PER_DAY as LEADS_ALL_PER_DAY, PER_DAY as LEADS_PER_DAY, handleLead } from './leads.js';
import { CHAT_PER_DAY, CONTACT_PER_DAY, handleChat, handleChatContact } from './pageChat.js';
import { LIMITS, MAX_WRONG, handlePhoneCode } from './phoneCode.js';
import { inboundMessages } from './phoneInbound.js';
import { PER_DAY as JOIN_PER_DAY, handleSelfJoin } from './selfJoin.js';
import { limitNet } from './oneStep.js';
import { sqliteD1 } from './sqliteD1.mjs';

const NOW = new Date('2026-12-23T10:00:00.000Z');
// The code under test reads the clock too (gymPageServe.js): it stands at the time that the test passes.
mock.timers.enable({ apis: ['Date'], now: NOW });
const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const SLUG = 'example-fitness-sector-12';
const VISITOR = 'Vr4nd0m-visitor_id-0001';
const ctx = { waitUntil() {} };
const ONE = () => '1.1.1.1';
const OWN = (i) => `10.0.1.${i}`;
/** Address i of ONE IPv6 network, and an address of IPv6 network i. */
const SAME_NET = (i) => `2001:db8:1:2::${(i + 1).toString(16)}`;
const OWN_NET = (i) => `2001:db8:1:${(i + 1).toString(16)}::1`;

const post = (path, body, ip) => new Request(`https://x${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': ip } });
const letters = (i) => String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26)); // a crash's shape ignores digits
const mobile = (i) => `9000000${String(100 + i).padStart(3, '0')}`;
const rows = (WEB, table, where = '1 = 1') => WEB.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;

function quiet(fn) {
  return async () => {
    const { log, warn, error } = console;
    const lines = [];
    console.log = console.warn = console.error = (...a) => lines.push(a.map(String).join(' '));
    try {
      await fn(lines);
    } finally {
      Object.assign(console, { log, warn, error });
    }
  };
}

/**
 * `n` calls at the same moment: the first statement of each call (or the one that `held` matches) runs, and then waits
 * until all `n` calls stand there. So every call has read the table before any of them goes on to write.
 */
async function atOnce(WEB, n, call, held = /./) {
  const real = WEB.prepare;
  const waiting = [];
  let seen = 0;
  const hold = async (value) => {
    await new Promise((go) => { waiting.push(go); });
    return value;
  };
  const wrap = (st) => ({
    bind: (...a) => wrap(st.bind(...a)),
    ...Object.fromEntries(['first', 'all', 'run'].map((k) => [k, async () => {
      const mine = seen < n;
      seen += 1;
      let value;
      try {
        value = await st[k]();
      } catch (e) {
        if (mine) seen -= 1; // a statement that fails read nothing: the call waits at its next one
        throw e;
      }
      return mine ? hold(value) : value;
    }])),
  });
  WEB.prepare = (sql) => (held.test(sql) && seen < n ? wrap(real(sql)) : real(sql));
  try {
    const all = Promise.all(Array.from({ length: n }, (_, i) => call(i)));
    const until = performance.now() + 10_000;
    while (waiting.length < n) {
      assert.ok(performance.now() < until, `only ${waiting.length} of ${n} calls came to the database`);
      await new Promise((r) => { setImmediate(r); });
    }
    for (const go of waiting) go();
    return await all;
  } finally {
    WEB.prepare = real;
  }
}

const count = (out, status) => out.filter((r) => r.status === status).length;
const read = async (r) => ({ status: r.status, body: await r.json() });

// ------------------------------------------------------------------ the limited addresses of the server

/** A fake gym server that says yes to everything, and the number of forms that reached it. */
function gym(fn, data = { ok: true }) {
  const got = { n: 0 };
  const rpc = async (name) => {
    if (name === fn) got.n += 1;
    if (name === 'gym_page_public') return { status: 200, data: { slug: SLUG, gymName: 'Example Fitness', aiHelper: true, plans: [], photos: [], highlights: [] } };
    return { status: 200, data };
  };
  return { got, rpc };
}

/** One address of the server. `go(i, ip)` = a good call of person i; `reached()` = how many went on. */
const DOORS = {
  friend: () => {
    const WEB = sqliteD1();
    const { got, rpc } = gym('friend_invite_send');
    const form = { code: 'ABCD2345', name: 'Ravi Kumar', phone: '9829012345', time: 'any', website: '' };
    return { WEB, limit: FRIEND_PER_DAY, ok: 201, reached: () => got.n, go: async (i, ip) => read(await handleFriend(post('/api/friend', form, ip), { WEB, FEEDBACK_SALT: 'salt' }, rpc, NOW)) };
  },
  join: () => {
    const WEB = sqliteD1();
    const { got, rpc } = gym('self_join_send', { ok: true, gymName: 'Shakti Gym', planName: 'Monthly', startsOn: '2026-12-24', totalP: 200000, linked: false });
    const proof = `v1.join.9000077001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
    const form = { code: 'QA0002', name: 'Ravi Kumar', proof, plan: 'plan-monthly', start: '2026-12-24', adult: true, health: true, website: '' };
    return { WEB, limit: JOIN_PER_DAY, ok: 201, reached: () => got.n, go: async (i, ip) => read(await handleSelfJoin(post('/api/self-join', form, ip), { WEB, FEEDBACK_SALT: 'salt' }, rpc, NOW)) };
  },
  ask: () => {
    const WEB = sqliteD1();
    const { got, rpc } = gym('gym_page_ask_send');
    const form = { slug: SLUG, name: 'Ravi', phone: '9000014001', question: 'Ladies batch?', consent: true };
    return { WEB, limit: ASK_PER_DAY, ok: 201, reached: () => got.n, go: async (i, ip) => read(await handleAsk(post('/api/gym-page/ask', form, ip), { WEB, FEEDBACK_SALT: 'salt' }, rpc, NOW)) };
  },
  report: () => {
    const WEB = sqliteD1();
    const { got, rpc } = gym('gym_page_report_send');
    const form = { slug: SLUG, reason: 'wrong', details: 'Old timings' };
    return { WEB, limit: REPORT_PER_DAY, ok: 201, reached: () => got.n, go: async (i, ip) => read(await handleReport(post('/api/gym-page/report', form, ip), { WEB, FEEDBACK_SALT: 'salt' }, rpc, NOW)) };
  },
  chat: () => {
    const WEB = sqliteD1();
    const { got, rpc } = gym('page_chat_ask', { ok: true, msg: 'm0123456789ab', recent: [], take: 'ok', questionId: '11111111-2222-4333-8444-555555555555' });
    const ai = { n: 0 };
    const fetchImpl = async (url) => {
      if (!String(url).startsWith('https://api.anthropic.com')) return Response.json({ ok: true });
      ai.n += 1;
      return Response.json({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use',
        content: [{ type: 'tool_use', id: 'toolu_1', name: 'reply', input: { known: true, answer: 'Yes, there is parking.', interest: false } }], usage: { input_tokens: 950, output_tokens: 60 } });
    };
    const env = { WEB, FEEDBACK_SALT: 'salt', PHONE_CODE_SECRET: SECRET, CLAUDE_ASSIST_KEY: 'sk-ant-assist-test-key-1234567890' };
    const form = { slug: SLUG, visitor: VISITOR, question: 'Is there parking?' };
    return { WEB, limit: CHAT_PER_DAY, ok: 200, reached: () => got.n, ai: () => ai.n, go: async (i, ip) => read(await handleChat(post('/api/gym-page/chat', form, ip), env, ctx, rpc, { now: NOW, cache: null, fetchImpl })) };
  },
  contact: () => {
    const WEB = sqliteD1();
    const { got, rpc } = gym('page_chat_contact');
    const env = { WEB, FEEDBACK_SALT: 'salt', PHONE_CODE_SECRET: SECRET };
    const form = { slug: SLUG, visitor: VISITOR, name: 'Pooja Meena', phone: '9000000002', consent: true, wants: 'call' };
    return { WEB, limit: CONTACT_PER_DAY, ok: 201, reached: () => got.n, go: async (i, ip) => read(await handleChatContact(post('/api/gym-page/chat-contact', form, ip), env, ctx, rpc, { now: NOW, cache: null })) };
  },
  lead: (d1 = {}) => {
    const WEB = sqliteD1(d1);
    return { WEB, limit: LEADS_PER_DAY, ok: 201, reached: () => rows(WEB, 'leads'), go: async (i, ip) => read(await handleLead(post('/api/lead', { phone: '9829012345', gym: 'Shakti Gym' }, ip), { WEB, FEEDBACK_SALT: 'salt' }, NOW)) };
  },
  crash: () => {
    const WEB = sqliteD1();
    const go = async (i, ip, message = `x is undefined ${letters(i)}`) => read(await handleCrash(post('/api/crash', { source: 'member', message }, ip), { WEB, FEEDBACK_SALT: 'salt' }, NOW));
    return { WEB, limit: CRASH_PER_DAY, ok: 201, reached: () => rows(WEB, 'feedback', "status = 'crash' AND ip_hash <> 'other'"), go };
  },
  start: (purpose = 'pin') => {
    const WEB = sqliteD1();
    const env = { WEB, PHONE_CODE_SECRET: SECRET, WHATSAPP_APP_SECRET: 'meta-app-secret-fake', WHATSAPP_INBOUND_NUMBER: '+91 90000 99999' };
    const path = '/api/phone-code/inbound/start';
    const go = async (i, ip, phone = mobile(i)) => read(await handlePhoneCode(post(path, { phone, purpose, website: '' }, ip), env, new URL(`https://x${path}`), async () => ({ status: 500 }), { now: NOW.getTime() }));
    return { WEB, env, limit: purpose === 'member' ? LIMITS.perIpHourMembers : LIMITS.perIpHour, ok: 200, reached: () => rows(WEB, 'phone_inbound'), go };
  },
  code: (extra = {}) => {
    const WEB = sqliteD1();
    const env = { WEB, WHATSAPP_TOKEN: 'fake-token-never-real', WHATSAPP_PHONE_NUMBER_ID: '1410811765454726', PHONE_CODE_SECRET: SECRET, ...extra };
    const path = '/api/phone-code/send';
    const meta = { n: 0, ok: true };
    const fetcher = async () => {
      meta.n += 1;
      if (meta.reply) return meta.reply();
      return meta.ok ? Response.json({ messages: [{ id: 'wamid.1' }] }) : Response.json({ error: { code: 133010, message: 'Account not registered' } }, { status: 400 });
    };
    const go = async (i, ip) => read(await handlePhoneCode(post(path, { phone: mobile(i), purpose: 'signup', website: '' }, ip), env, new URL(`https://x${path}`), async () => ({ status: 200, data: true }), { fetcher, now: NOW.getTime() }));
    return { WEB, meta, limit: LIMITS.perIpHour, ok: 200, reached: () => meta.n, go };
  },
};

/** 40 more calls than the limit (at least 40) come from one address at the same moment: the limit's number go on. */
async function holds(door, n = door.limit + 40, words = { error: 'LIMIT' }) {
  const out = await atOnce(door.WEB, n, (i) => door.go(i, ONE(i)));
  assert.equal(door.reached(), door.limit, 'how many went on');
  assert.equal(count(out, door.ok), door.limit);
  const no = out.filter((r) => r.status !== door.ok);
  assert.equal(no.length, n - door.limit);
  for (const r of no) assert.deepEqual(r, { status: 429, body: words });
}

// ------------------------------------------------------------------ calls at the same moment

test('40 "Bring a friend" forms at once: 5 go on, 35 are "too many", 5 rows are kept', quiet(async () => {
  const door = DOORS.friend();
  await holds(door, 40, { error: 'TOO_MANY' });
  assert.equal(rows(door.WEB, 'friend_asks'), 5);
}));

test('140 "Become a member" forms at once: 100 go on, 40 are "too many"', quiet(async () => {
  await holds(DOORS.join(), 140, { error: 'TOO_MANY' });
}));

for (const name of ['ask', 'report', 'chat', 'contact']) {
  test(`the gym page's ${name} at once: only the limit's number go on`, quiet(async () => {
    const door = DOORS[name]();
    await holds(door);
    if (door.ai) assert.ok(door.ai() <= door.limit, 'the AI is asked at most that many times');
  }));
}

const LEAD_WORDS = { error: 'You have sent too many demo requests today. Please try again tomorrow.' };
test('40 demo requests at once: the address limit is saved, the others read the same words as today', quiet(async () => {
  await holds(DOORS.lead(), 40, LEAD_WORDS);
}));

test('40 demo requests at once on a database without the source column', quiet(async () => {
  const door = DOORS.lead({ skip: ['0007_lead_source.sql'] });
  await holds(door, 40, LEAD_WORDS);
}));

test('demo requests, one place left in the day: 10 addresses at once, one is saved', quiet(async () => {
  const door = DOORS.lead();
  const add = door.WEB.sqlite.prepare("INSERT INTO leads (at, phone, gym, city, ip_hash) VALUES (?, '9829012345', '', '', ?)");
  for (let i = 0; i < LEADS_ALL_PER_DAY - 1; i++) add.run(NOW.toISOString(), `other-${i}`);
  const out = await atOnce(door.WEB, 10, (i) => door.go(i, OWN(i)));
  assert.equal(count(out, 201), 1);
  assert.equal(count(out, 429), 9);
  assert.equal(rows(door.WEB, 'leads'), LEADS_ALL_PER_DAY);
}));

function fillCrashes(WEB, n) {
  const add = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, ip_hash, status) VALUES (?, 'member', 'x', 'other', 'crash')");
  for (let i = 0; i < n; i++) add.run(NOW.toISOString());
}

test('the same crash 40 times at once: one row, each other call is "seen"', quiet(async () => {
  const door = DOORS.crash();
  const out = await atOnce(door.WEB, 40, (i) => door.go(i, ONE(), 'x is undefined'));
  assert.equal(door.reached(), 1);
  assert.equal(count(out, 201), 1);
  assert.equal(out.filter((r) => r.status === 200 && r.body.seen === true).length, 39);
}));

test('40 more different crashes than the limit at once: stopped at the limit', quiet(async () => {
  await holds(DOORS.crash(), CRASH_PER_DAY + 40, { error: 'Too many reports today.' });
}));

test('crash reports, one place left in the day: 10 addresses at once, one is saved', quiet(async () => {
  const door = DOORS.crash();
  fillCrashes(door.WEB, CRASH_ALL_PER_DAY - 1);
  const out = await atOnce(door.WEB, 10, (i) => door.go(i, OWN(i)));
  assert.equal(door.reached(), 1);
  assert.equal(count(out, 429), 9);
}));

const DELETE = { source: 'admin', text: 'Delete our gym from MettleUp', screen: 'settings/delete-request' };
const say = async (WEB, ip, body = {}) => read(await handleFeedback(post('/api/feedback', { source: 'member', text: 'Rest timer jumps', ...body }, ip), { WEB, FEEDBACK_SALT: 'salt' }, NOW));
function fill(WEB, n, { source = 'member', screen = '' } = {}) {
  const add = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, screen, ip_hash) VALUES (?, ?, 'x', ?, ?)");
  for (let i = 0; i < n; i++) add.run(NOW.toISOString(), source, screen, `other-${i}`);
}

test('140 messages from one address at once: 100 are saved, 40 read "too many came from here today"', quiet(async () => {
  const WEB = sqliteD1();
  const out = await atOnce(WEB, 140, () => say(WEB, ONE()));
  assert.equal(rows(WEB, 'feedback'), PER_ADDRESS);
  assert.equal(count(out, 201), PER_ADDRESS);
  for (const r of out.filter((x) => x.status !== 201)) assert.deepEqual(r, { status: 429, body: { error: STOP_HERE } });
}));

test('a busy day: at 999 messages 10 addresses send at once, one is saved; "Delete our gym" is still saved', quiet(async () => {
  const WEB = sqliteD1();
  fill(WEB, ALL_PER_DAY - 1);
  const out = await atOnce(WEB, 10, (i) => say(WEB, OWN(i)));
  assert.equal(rows(WEB, 'feedback'), ALL_PER_DAY);
  assert.equal(count(out, 201), 1);
  for (const r of out.filter((x) => x.status !== 201)) assert.deepEqual(r, { status: 429, body: { error: STOP_ALL } });
  assert.equal((await say(WEB, OWN(50), DELETE)).status, 201);
}));

test('the day gets busy in the middle of 40 messages from one address: from 800 on only its first 3 count', quiet(async () => {
  const WEB = sqliteD1();
  fill(WEB, BUSY_FROM - 10);
  const out = await atOnce(WEB, 40, () => say(WEB, ONE()));
  assert.equal(count(out, 201), 10);
  assert.equal(rows(WEB, 'feedback'), BUSY_FROM);
  assert.equal((await say(WEB, OWN(1))).status, 201, 'another address still sends');
}));

test('"Delete our gym" at once: 3 from one address, and one when the day has one place left', quiet(async () => {
  const WEB = sqliteD1();
  const mine = await atOnce(WEB, 40, () => say(WEB, ONE(), DELETE));
  assert.equal(count(mine, 201), DELETE_PER_ADDRESS);
  for (const r of mine.filter((x) => x.status !== 201)) assert.deepEqual(r, { status: 429, body: { error: STOP_HERE } });
  const day = sqliteD1();
  fill(day, DELETE_PER_DAY - 1, DELETE);
  const all = await atOnce(day, 10, (i) => say(day, OWN(i), DELETE));
  assert.equal(count(all, 201), 1);
  assert.equal(count(all, 429), 9);
}));

/** The same database as another running copy of the server sees it: what one copy keeps in memory, no other copy knows. */
const copyOf = (WEB) => ({ prepare: (sql) => WEB.prepare(sql), batch: (list) => WEB.batch(list) });

test('10 copies of the server, 10 addresses, 600 messages at the start: the day still ends at its limit', quiet(async () => {
  const WEB = sqliteD1();
  fill(WEB, 600);
  const copies = Array.from({ length: 10 }, () => copyOf(WEB));
  for (let k = 0; k < 100; k++) for (let i = 0; i < 10; i++) await say(copies[i], OWN(i));
  assert.ok(rows(WEB, 'feedback') <= ALL_PER_DAY, `${rows(WEB, 'feedback')} messages saved`);
  assert.equal(rows(WEB, 'feedback'), BUSY_FROM, 'from 800 on, these 10 addresses have had their first 3');
}));

test('crash reports, 400 addresses at once when 1,650 are saved: the day still ends at its limit', quiet(async () => {
  const door = DOORS.crash();
  fillCrashes(door.WEB, 1650);
  await atOnce(door.WEB, 400, (i) => door.go(i, `10.0.${Math.floor(i / 200)}.${i % 200}`, 'x is undefined'));
  assert.equal(rows(door.WEB, 'feedback'), CRASH_ALL_PER_DAY);
}));

test('a delete request that loses the last place of the day reads the words of the day, and the log is loud', quiet(async (lines) => {
  const WEB = sqliteD1();
  fill(WEB, DELETE_PER_DAY - 1, DELETE);
  const copy = copyOf(WEB);
  assert.equal((await say(copy, OWN(1))).status, 201, 'this copy now remembers 199 delete requests');
  assert.equal((await say(WEB, OWN(2), DELETE)).status, 201, 'the 200th');
  lines.length = 0;
  assert.deepEqual(await say(copy, OWN(3), DELETE), { status: 429, body: { error: STOP_ALL } });
  assert.match(lines.join('\n'), /delete requests of the day are full/);
}));

// R-1188: the tries count for the number and the network together, so a stranger elsewhere never uses up a person's tries.
test('40 WhatsApp checks for one number from one address at once: one gets a code, one row is kept, the others wait', quiet(async () => {
  const door = DOORS.start();
  const out = await atOnce(door.WEB, 40, (i) => door.go(i, ONE(), '9000000001'));
  assert.equal(count(out, 200), 1);
  assert.equal(rows(door.WEB, 'phone_inbound'), 1);
  assert.equal(rows(door.WEB, 'phone_code_asks'), 1);
  for (const r of out.filter((x) => x.status !== 200)) assert.deepEqual(r, { status: 429, body: { error: 'TOO_SOON', retryAfter: 60 } });
}));

test('many WhatsApp checks from one address at once: 200 members get a code, 10 owners', quiet(async () => {
  await holds(DOORS.start('member'), 230, { error: 'BUSY_HERE' });
  await holds(DOORS.start('pin'), 80, { error: 'TOO_MANY' });
}));

test('5 messages with one code from other numbers at once: all 5 are counted, and the code is dead', quiet(async () => {
  const door = DOORS.start();
  const { body } = await door.go(0, ONE(), '9000000001');
  const hook = (i) => ({ entry: [{ changes: [{ field: 'messages', value: { messages: [{ from: `9190000002${String(i).padStart(2, '0')}`, id: 'wamid.1', type: 'text', text: { body: `MettleUp code ${body.code}` } }] } }] }] });
  const out = await atOnce(door.WEB, MAX_WRONG, (i) => inboundMessages(door.env, hook(i), NOW.getTime()), /^SELECT id_key, phone_key/);
  assert.deepEqual(out.flat(), Array(MAX_WRONG).fill('wrong_number'));
  assert.deepEqual({ ...door.WEB.sqlite.prepare("SELECT wrong_msgs, state FROM phone_inbound WHERE state <> 'heard'").get() }, { wrong_msgs: MAX_WRONG, state: 'dead' });
}));

test('the paid codes, one place left in the day: 10 numbers at once, one message is sent; a failed send frees its place', quiet(async (lines) => {
  const door = DOORS.code({ PHONE_CODE_DAILY_CAP: '1' });
  const out = await atOnce(door.WEB, 10, (i) => door.go(i, OWN(i)));
  assert.equal(door.meta.n, 1);
  assert.equal(count(out, 200), 1);
  for (const r of out.filter((x) => x.status !== 200)) assert.deepEqual(r, { status: 503, body: { error: 'NOT_AVAILABLE' } });
  assert.equal(rows(door.WEB, 'phone_code_asks', 'sent = 1'), 1);
  assert.equal(rows(door.WEB, 'phone_codes', 'dead = 0'), 1, 'a code that nobody was sent is dead');
  assert.match(lines.join('\n'), /DAILY CAP REACHED/);

  const next = DOORS.code({ PHONE_CODE_DAILY_CAP: '1' });
  next.meta.ok = false;
  assert.deepEqual(await next.go(0, OWN(0)), { status: 502, body: { error: 'SEND_FAILED' } });
  next.meta.ok = true;
  assert.equal((await next.go(1, OWN(1))).status, 200);
}));

test('a failed paid send: refused by WhatsApp (4xx) frees its place; no answer or a fault there (5xx) keeps it', quiet(async () => {
  const fault = (status) => async () => Response.json({ error: { code: 1, message: 'no' } }, { status });
  const noAnswer = async () => { throw new Error('timeout'); };
  for (const [name, reply, after] of [['400', fault(400), 0], ['408', fault(408), 1], ['499', fault(499), 0], ['500', fault(500), 1], ['503', fault(503), 1], ['no answer', noAnswer, 1]]) {
    const door = DOORS.code({ PHONE_CODE_DAILY_CAP: '1' });
    door.meta.reply = reply;
    assert.deepEqual(await door.go(0, OWN(0)), { status: 502, body: { error: 'SEND_FAILED' } }, name);
    assert.equal(rows(door.WEB, 'phone_code_asks', 'sent = 1'), after, name);
  }
}));

test('the table of the address limit is missing: the form still goes on, and the log says what to apply', quiet(async (lines) => {
  for (const name of ['friend', 'join', 'ask', 'report', 'chat', 'contact']) {
    const door = DOORS[name]();
    door.WEB.sqlite.exec('DROP TABLE friend_asks');
    lines.length = 0;
    assert.equal((await door.go(0, ONE())).status, door.ok, name);
    assert.equal(door.reached(), 1, name);
    assert.match(lines.join('\n'), /apply D1 migration 0010/, name);
  }
}));

// ------------------------------------------------------------------ one IPv6 network is one address

for (const name of Object.keys(DOORS)) {
  test(`${name}: 40 IPv6 addresses of one network are one address, 10 networks are 10`, quiet(async () => {
    const one = DOORS[name]();
    const n = Math.max(40, one.limit + 40);
    for (let i = 0; i < n; i++) await one.go(i, SAME_NET(i));
    assert.equal(one.reached(), one.limit);
    const many = DOORS[name]();
    for (let i = 0; i < 10; i++) assert.equal((await many.go(i, OWN_NET(i))).status, many.ok);
    assert.equal(many.reached(), 10);
  }));
}

test('members who verify with WhatsApp: one IPv6 network is one address too', quiet(async () => {
  const door = DOORS.start('member');
  for (let i = 0; i < 230; i++) await door.go(i, SAME_NET(i));
  assert.equal(door.reached(), LIMITS.perIpHourMembers);
}));

test('an IPv4 address in IPv6 dress is that IPv4 address', () => {
  for (const ip of ['::ffff:1.2.3.4', '::FFFF:1.2.3.4', '::ffff:0102:0304', '::ffff:102:304', '0:0:0:0:0:ffff:1.2.3.4']) assert.equal(limitNet(ip), '1.2.3.4', ip);
  assert.notEqual(limitNet('::ffff:1.2.3.5'), limitNet('::ffff:1.2.3.4'));
  assert.equal(limitNet('2001:db8:1:2::ffff:102:304'), '2001:db8:1:2::/64');
  assert.equal(limitNet('unknown'), 'unknown');
});

// ------------------------------------------------------------------ how the statements are written

test('the step that writes a message or a crash report finds its address by the index, never by a full read', quiet(async () => {
  const inserts = async (door, go) => {
    const seen = [];
    const real = door.WEB.prepare;
    door.WEB.prepare = (sql) => {
      if (/^INSERT INTO feedback/.test(sql)) seen.push(sql);
      return real(sql);
    };
    await go();
    assert.equal(seen.length, 1);
    return door.WEB.sqlite.prepare(`EXPLAIN QUERY PLAN ${seen[0]}`).all().map((r) => r.detail);
  };
  const crash = DOORS.crash();
  const message = { WEB: sqliteD1() };
  for (const plan of [await inserts(crash, () => crash.go(0, ONE())), await inserts(message, () => say(message.WEB, ONE()))]) {
    const reads = plan.filter((d) => /\bfeedback\b/.test(d));
    assert.ok(reads.length > 0, 'the limit stands in the step that writes');
    assert.ok(reads.some((d) => /^SEARCH feedback USING (COVERING )?INDEX feedback_ip \(ip_hash=\? AND at>\?\)/.test(d)), reads.join('\n'));
    for (const d of reads) assert.match(d, /^SEARCH feedback/);
  }
}));

test('a quiet day is never counted row by row; a full one is', quiet(async () => {
  // Each row that a count of the whole day reads calls seen().
  const bigReads = async (WEB, go) => {
    let n = 0;
    WEB.sqlite.function('seen', () => { n += 1; return 1; });
    const real = WEB.prepare;
    WEB.prepare = (sql) => real(/^INSERT INTO feedback/.test(sql) ? sql.replace(/SELECT COUNT\(\*\) AS n FROM feedback/g, 'SELECT SUM(seen()) AS n FROM feedback') : sql);
    assert.equal((await go()).status, 201);
    WEB.prepare = real;
    return n;
  };
  const day = NOW.toISOString();
  const old = new Date(NOW.getTime() - 25 * 3_600_000).toISOString();
  for (const [name, near] of [['message', 700], ['crash', 1700]]) {
    const door = DOORS.crash();
    const go = name === 'crash' ? () => door.go(0, ONE()) : () => say(door.WEB, ONE());
    fillCrashes(door.WEB, 3000);
    door.WEB.sqlite.prepare('UPDATE feedback SET at = ?').run(old);
    if (name === 'crash') fillCrashes(door.WEB, near - 10);
    else fill(door.WEB, near - 10);
    assert.equal(await bigReads(door.WEB, go), 0, `${name}: a quiet day`);
    door.WEB.sqlite.prepare('UPDATE feedback SET at = ? WHERE id > 2900').run(day);
    assert.ok(await bigReads(door.WEB, name === 'crash' ? () => door.go(1, OWN(1)) : () => say(door.WEB, OWN(1))) >= near - 10, `${name}: near full`);
  }
}));

test('every server file that writes a row of a counted table counts in the same statement', () => {
  const here = new URL('./', import.meta.url);
  const wrong = [];
  let found = 0;
  for (const f of readdirSync(here).filter((n) => n.endsWith('.js'))) {
    const text = readFileSync(new URL(f, here), 'utf8');
    for (const m of text.matchAll(/INSERT (?:OR \w+ )?INTO (friend_asks|leads|feedback|phone_code_asks)\b[\s\S]*?\.bind\(/g)) {
      found += 1;
      if (/\bVALUES\b/.test(m[0]) || !m[0].includes('COUNT(')) wrong.push(`${f}: ${m[1]}`);
    }
  }
  assert.ok(found >= 6, `only ${found} statements found: does this test still read them?`);
  assert.deepEqual(wrong, []);
});

test('R-1283: many wrong review codes at once: never more are compared than the setting allows', quiet(async () => {
  for (const [before, compared] of [[0, 12], [11, 1]]) {
    const WEB = sqliteD1();
    const env = { WEB, PHONE_CODE_SECRET: SECRET, WHATSAPP_APP_SECRET: 'fake', WHATSAPP_INBOUND_NUMBER: '919000099999', REVIEW_PHONE_CODE: '135791', REVIEW_WRONG_PER_DAY: '12' };
    const ask = async (path, body, ip) => {
      const req = post(path, body, ip);
      const r = await handlePhoneCode(req, env, new URL(req.url), async () => ({ status: 500 }), { now: NOW.getTime() });
      return { status: r.status, ...(await r.json()) };
    };
    const ids = [];
    for (let i = 0; i < 7; i++) ids.push((await ask('/api/phone-code/inbound/start', { phone: '9000099999', purpose: 'member' }, ONE())).id);
    const add = WEB.sqlite.prepare("INSERT INTO review_number_uses (at, what, ok) VALUES (?, 'code', 0)");
    for (let i = 0; i < before; i++) add.run(NOW.getTime() - 1000);
    const all = await atOnce(WEB, 30, (i) => ask('/api/phone-code/inbound/review', { id: ids[i % 7], code: '246802' }, OWN(i)));
    assert.equal(all.filter((r) => r.status === 400 && r.error === 'WRONG_CODE').length, compared);
    assert.equal(all.filter((r) => r.status === 429 && r.error === 'LOCKED').length, 30 - compared);
    assert.equal(rows(WEB, 'review_number_uses', "what = 'code'"), 12);
  }
}));
