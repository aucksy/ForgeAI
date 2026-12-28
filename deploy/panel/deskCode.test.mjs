// node --test deploy/panel/deskCode.test.mjs. R-1403: the front desk verifies a member's number with the code on her phone, while
// WhatsApp is down. D1 is real SQLite; the gym server, Meta and Cloudflare's cache are stand-ins (the real gym server:
// supabase/tests/0227_desk_code.sql). Fake numbers only.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';

import { DOOR_OPEN_MS, deskDoor } from './deskDoor.js';
import { deskNonce, handleDeskCode } from './deskCode.js';
import { handleInbound, inboundMessages } from './phoneInbound.js';
import { sqliteD1 } from './sqliteD1.mjs';
import { switchesAnswer } from './switches.js';
import { whatsappNow } from './whatsappStatus.js';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const T0 = Date.UTC(2027, 0, 2, 6, 0, 0);
mock.timers.enable({ apis: ['Date'], now: T0 });
const MIN = 60_000;
const PRIYA = '9000000001';
const GYM_A = '11111111-1111-4111-8111-111111111111';
const GYM_B = '22222222-2222-4222-8222-222222222222';
const mac = (text) => createHmac('sha256', SECRET).update(text).digest('hex');
const person = (i) => `90000001${String(i).padStart(2, '0')}`;

/** The gym server, as far as the route needs it: it takes a question only with the right signature. */
function gymServer() {
  const g = { asked: [], sessions: { 'key-a': GYM_A, 'key-a2': GYM_A, 'key-b': GYM_B }, paused: [], list: { [GYM_A]: { [PRIYA]: [{ id: 'p1', name: 'Priya Nair' }] }, [GYM_B]: {} }, say: null, rows: new Map(), down: false, now: T0, after: null };
  g.rpc = async (fn, a) => {
    g.asked.push(fn);
    if (g.down) throw new TypeError('fetch failed');
    const text = fn === 'desk_code_who' ? `desk.who.${a.p_at}.${a.p_key}` : `desk.yes.${a.p_at}.${a.p_nonce}.${a.p_phone}.${a.p_person ?? ''}.${a.p_key}`;
    if (a.p_sig !== mac(text) || Math.abs(g.now / 1000 - a.p_at) > 300) return { status: 400, data: { message: 'BAD_SIG' } };
    const gym = g.sessions[a.p_key];
    if (!gym) return { status: 200, data: { error: 'SIGN_IN' } };
    if (g.paused.includes(gym)) return { status: 200, data: { error: 'PAUSED' } };
    if (fn === 'desk_code_who') return { status: 200, data: { ok: true, gymId: gym } };
    assert.equal(fn, 'desk_confirm_number');
    if (g.say) return { status: 200, data: g.say };
    const kept = g.rows.get(a.p_nonce);
    let answer = kept ? { ok: true, name: kept.name } : null;
    if (!answer) {
      const people = g.list[gym][a.p_phone] ?? [];
      const one = a.p_person ? people.find((p) => p.id === a.p_person) : people.length === 1 ? people[0] : null;
      if (people.length === 0) return { status: 200, data: { error: 'NOT_ON_LIST' } };
      if (!one) return { status: 200, data: { error: 'WHO', people } };
      g.rows.set(a.p_nonce, { gym, phone: a.p_phone, name: one.name, person: one.id });
      answer = { ok: true, name: one.name };
    }
    if (g.after) await g.after();
    return { status: 200, data: answer };
  };
  return g;
}

function fakeCache(clock) {
  const kept = new Map();
  return {
    async match(req) {
      const hit = kept.get(req.url);
      return hit && clock.now < hit.until ? new Response(hit.body) : undefined;
    },
    async put(req, res) {
      const age = Number(/max-age=(\d+)/.exec(res.headers.get('Cache-Control') || '')?.[1] ?? 0);
      kept.set(req.url, { body: await res.text(), until: clock.now + age * 1000 });
    },
  };
}

function setup(extra = {}) {
  const WEB = sqliteD1();
  const env = { WEB, PHONE_CODES: 'on', PHONE_CODE_SECRET: SECRET, WHATSAPP_APP_SECRET: 'fake', WHATSAPP_INBOUND_NUMBER: '919000099999', WHATSAPP_TOKEN: 'fake', WHATSAPP_PHONE_NUMBER_ID: '111', DESK_CODE: 'on', ...extra };
  const clock = { now: T0 };
  const s = { env, WEB, clock, gym: gymServer(), cache: fakeCache(clock), meta: { status: 200, body: { status: 'CONNECTED' } }, metaAsked: 0, logs: [] };
  s.fetcher = async () => {
    s.metaAsked += 1;
    return new Response(JSON.stringify(s.meta.body), { status: s.meta.status });
  };
  s.opts = () => ({ now: s.clock.now, fetcher: s.fetcher, cache: s.cache });
  return s;
}

/** Runs with the console kept: every line goes to s.logs. */
async function kept(s, fn) {
  const saved = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = (...a) => s.logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = saved;
  }
}

const inbound = (s, path, body, now = s.clock.now, net = '10.0.0.1') => {
  s.clock.now = now;
  const url = new URL(`https://app.mettleup.fit/api/phone-code/inbound/${path}`);
  const req = new Request(url, body ? { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': net } } : {});
  return kept(s, async () => (await handleInbound(req, s.env, url.pathname, url, s.opts())).json());
};
const begin = (s, phone = PRIYA, more = {}, now, net) => inbound(s, 'start', { phone, purpose: 'member', website: '', ...more }, now, net);
const status = (s, id, now) => inbound(s, `status?id=${id}`, undefined, now);

async function desk(s, body, { now = s.clock.now, method = 'POST' } = {}) {
  s.clock.now = s.gym.now = now;
  const req = new Request('https://app.mettleup.fit/api/desk-code', { method, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const r = await kept(s, () => handleDeskCode(req, s.env, s.gym.rpc, s.opts()));
  return { status: r.status, ...(await r.json()) };
}
const yes = (code, more = {}) => ({ key: 'key-a', phone: PRIYA, code, ...more });
const tries = (s) => s.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM desk_tries').get().n;
const other = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');
const door = (s, now = s.clock.now) => {
  s.clock.now = now;
  return kept(s, () => deskDoor(s.env, s.opts()));
};

// ------------------------------------------------------------------ the three settings
test('off: no word in the switches, none for the app about the desk, and the route answers OFF without asking anybody', async () => {
  for (const DESK_CODE of ['off', undefined, 'live']) {
    const s = setup({ DESK_CODE });
    const t = await begin(s);
    assert.deepEqual(Object.keys(t).sort(), ['code', 'expiresAt', 'id', 'ok', 'waNumber', 'waText']);
    assert.deepEqual(Object.keys(await status(s, t.id)).sort(), ['expiresAt', 'ok', 'state']);
    s.metaAsked = 0;
    s.cache = fakeCache(s.clock);
    assert.equal((await desk(s, yes(t.code))).error, 'OFF');
    assert.deepEqual([s.gym.asked.length, s.metaAsked, tries(s)], [0, 0, 0]);
    assert.equal('deskCode' in (await switchesAnswer(s.env, await door(s)).json()), false);
  }
});

test('off, and WhatsApp is really down: the app hears that, and nothing about the desk', async () => {
  const s = setup({ DESK_CODE: 'off' });
  s.meta.body = { status: 'DISCONNECTED' };
  const t = await begin(s);
  assert.equal(t.down, 'number');
  assert.equal('desk' in t, false);
  const st = await status(s, t.id);
  assert.deepEqual([st.state, st.down, 'desk' in st], ['waiting', 'number', false]);
  assert.equal((await desk(s, yes(t.code))).error, 'OFF');
  assert.equal('deskCode' in (await switchesAnswer(s.env, await door(s)).json()), false);
  s.meta.body = { status: 'CONNECTED' };
  assert.equal('down' in (await status(s, t.id, T0 + 6 * MIN)), false);
});

test('the Become a member page hears that WhatsApp is down, and nothing about the desk code; a new PIN hears nothing', async () => {
  for (const DESK_CODE of ['off', 'auto', 'on']) {
    const s = setup({ DESK_CODE });
    const well = await begin(s, PRIYA, { purpose: 'join' });
    assert.deepEqual(['down' in well, 'desk' in well], [false, false]);
    s.meta.body = { status: 'DISCONNECTED' };
    const at = T0 + 6 * MIN;
    const st = await status(s, well.id, at);
    assert.deepEqual([st.state, st.down, 'desk' in st], ['waiting', 'number', false]);
    const t = await begin(s, person(1), { purpose: 'join' }, at);
    assert.deepEqual([t.down, 'desk' in t], ['number', false]);
    const pin = await begin(s, person(2), { purpose: 'pin' }, at);
    assert.deepEqual(['down' in pin, 'down' in (await status(s, pin.id))], [false, false]);
    s.meta.body = { status: 'CONNECTED' };
    assert.equal('down' in (await status(s, t.id, at + 6 * MIN)), false);
  }
});

test('as built the setting is off', () => {
  assert.match(readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8'), /"DESK_CODE": "off"/);
});

test('on: the word is in the switches, and the app may name the desk', async () => {
  const s = setup();
  assert.equal((await switchesAnswer(s.env, await door(s)).json()).deskCode, true);
  const t = await begin(s);
  assert.equal(t.desk, true);
  assert.equal('down' in t, false);
  assert.equal((await status(s, t.id)).desk, true);
});

test('auto: open when Meta says that the number is not connected, and 30 minutes after it', async () => {
  const s = setup({ DESK_CODE: 'auto' });
  assert.deepEqual(await door(s), { open: false, down: null });
  s.meta.body = { status: 'DISCONNECTED' };
  assert.deepEqual(await door(s, T0 + 6 * MIN), { open: true, down: 'number' });
  const t = await begin(s);
  assert.deepEqual([t.down, t.desk], ['number', true]);
  s.meta.body = { status: 'CONNECTED' };
  assert.deepEqual(await door(s, T0 + 12 * MIN), { open: true, down: null });
  assert.deepEqual(await door(s, T0 + 6 * MIN + DOOR_OPEN_MS - 1000), { open: true, down: null });
  assert.deepEqual(await door(s, T0 + 7 * MIN + DOOR_OPEN_MS), { open: false, down: null });
  assert.equal((await desk(s, yes('123456'))).error, 'OFF');
});

test('auto: open when 5 people waited 10 minutes; it stays open after a desk\'s yes', async () => {
  const s = setup({ DESK_CODE: 'auto' });
  for (let i = 1; i <= 4; i++) await begin(s, person(i), {}, T0 + i, `10.0.0.${i}`);
  assert.equal((await door(s, T0 + 11 * MIN)).open, false);
  await begin(s, person(5), {}, T0 + 12 * MIN);
  const at = T0 + 23 * MIN;
  assert.deepEqual(await door(s, at), { open: true, down: 'silent' });
  const t = await begin(s, PRIYA, {}, at);
  assert.equal((await desk(s, yes(t.code))).name, 'Priya Nair');
  assert.deepEqual(await door(s, at + 60 * MIN), { open: true, down: 'silent' });
});

test('auto: silence on 1 or 2 networks is a fault of those networks, so it opens nothing and no phone reads that WhatsApp is down', async () => {
  const s = setup({ DESK_CODE: 'auto' });
  for (let i = 1; i <= 6; i++) await begin(s, person(i), {}, T0 + i, `10.0.0.${1 + (i % 2)}`);
  assert.deepEqual(await door(s, T0 + 12 * MIN), { open: false, down: null });
  const t = await begin(s, person(7), {}, T0 + 12 * MIN + 1);
  assert.equal('down' in t, false);
  // The owner of MettleUp still hears of it: the watch itself did not change.
  assert.equal((await kept(s, () => whatsappNow(s.env, s.opts()))).down, 'silent');
  // A third network, and 10 minutes later the door opens.
  await begin(s, person(8), {}, T0 + 13 * MIN, '10.0.0.3');
  assert.deepEqual(await door(s, T0 + 24 * MIN), { open: true, down: 'silent' });
});

test('auto: open when Meta refuses our key and one person waited; not with nobody waiting', async () => {
  const s = setup({ DESK_CODE: 'auto' });
  s.meta = { status: 401, body: {} };
  assert.equal((await door(s)).open, false);
  await begin(s);
  assert.equal((await door(s, T0 + 5 * MIN)).open, false);
  assert.deepEqual(await door(s, T0 + 12 * MIN), { open: true, down: 'silent' });
});

test('auto: a missing setting of ours keeps it closed; a short fault of the database changes nothing', async () => {
  const s = setup({ DESK_CODE: 'auto', WHATSAPP_APP_SECRET: '' });
  s.meta.body = { status: 'DISCONNECTED' };
  assert.equal((await door(s)).open, false);
  const open = setup({ DESK_CODE: 'auto' });
  open.meta.body = { status: 'DISCONNECTED' };
  assert.equal((await door(open)).open, true);
  open.meta.body = { status: 'CONNECTED' };
  const prepare = open.WEB.prepare;
  open.WEB.prepare = () => { throw new Error('D1_ERROR'); };
  assert.equal((await door(open, T0 + 6 * MIN)).open, true);
  open.WEB.prepare = prepare;
  const closed = setup({ DESK_CODE: 'auto' });
  closed.WEB.prepare = () => { throw new Error('D1_ERROR'); };
  assert.equal((await door(closed)).open, false);
});

test('auto: the time is written at most once a minute', async () => {
  const s = setup({ DESK_CODE: 'auto' });
  s.meta.body = { status: 'DISCONNECTED' };
  const at = () => s.WEB.sqlite.prepare('SELECT down_at FROM desk_door').get().down_at;
  await door(s);
  await door(s, T0 + 30_000);
  assert.equal(at(), T0);
  await door(s, T0 + 61_000);
  assert.equal(at(), T0 + 61_000);
});

// ------------------------------------------------------------------ the desk's yes
test('number and code belong together: verified, and the app gets the answer that 0.87.0 reads', async () => {
  const s = setup();
  const t = await begin(s);
  const a = await desk(s, yes(` ${t.code.slice(0, 3)} ${t.code.slice(3)} `, { phone: '+91 90000 00001' }), { now: T0 + MIN });
  assert.deepEqual(a, { status: 200, ok: true, name: 'Priya Nair' });
  const st = await status(s, t.id, T0 + MIN + 3000);
  // findGym.ts checkStatusFrom of tag v0.87.0: a known state, and a proof of more than 10 signs.
  assert.deepEqual(Object.keys(st).sort(), ['expiresAt', 'ok', 'proof', 'state']);
  assert.equal(st.state, 'verified');
  const [v, purpose, phone, exp, nonce, sig] = st.proof.split('.');
  assert.deepEqual([v, purpose, phone], ['v1', 'desk', PRIYA]);
  assert.ok(Number(exp) * 1000 > T0 + 15 * MIN && Number(exp) * 1000 <= T0 + 17 * MIN);
  assert.equal(sig, mac(`v1.desk.${phone}.${exp}.${nonce}`));
  // The gym server keeps its row under the same nonce, so the claim finds it (supabase/tests/0227_desk_code.sql part 5).
  assert.deepEqual([...s.gym.rows.keys()], [nonce]);
  assert.equal((await status(s, t.id, T0 + MIN + 6000)).proof, st.proof);
  assert.equal(tries(s), 0);
  // The row itself says which kind of yes it holds.
  assert.deepEqual({ ...s.WEB.sqlite.prepare("SELECT purpose, state FROM phone_inbound WHERE desk_gym IS NOT NULL").get() }, { purpose: 'desk', state: 'verified' });
});

test('a wrong code does not verify, and the live code still works', async () => {
  const s = setup();
  const t = await begin(s);
  assert.deepEqual(await desk(s, yes(other(t.code))), { status: 200, error: 'NO_MATCH' });
  assert.deepEqual(await desk(s, yes(t.code, { phone: '9000000002' })), { status: 200, error: 'NO_MATCH' });
  assert.equal(s.gym.rows.size, 0);
  assert.equal((await status(s, t.id)).state, 'waiting');
  assert.equal(tries(s), 2);
  assert.equal((await desk(s, yes(t.code))).ok, true);
  assert.equal(tries(s), 2);
});

test('an ended code, and a code of another kind of page, do not verify', async () => {
  const s = setup();
  const t = await begin(s);
  assert.equal((await desk(s, yes(t.code), { now: T0 + 10 * MIN + 1 })).error, 'NO_MATCH');
  for (const purpose of ['pin', 'signup', 'join']) {
    const x = await begin(s, person(20), { purpose }, s.clock.now + 2 * MIN);
    assert.equal((await desk(s, yes(x.code, { phone: person(20) }))).error, 'NO_MATCH', purpose);
  }
});

test('nobody signed in, an old key, a paused gym: said before the code is looked at', async () => {
  const s = setup();
  const t = await begin(s);
  assert.deepEqual(await desk(s, yes(t.code, { key: 'nobody' })), { status: 401, error: 'SIGN_IN' });
  assert.deepEqual(await desk(s, yes(other(t.code), { key: 'nobody' })), { status: 401, error: 'SIGN_IN' });
  s.gym.paused = [GYM_A];
  assert.equal((await desk(s, yes(t.code))).error, 'PAUSED');
  assert.equal((await desk(s, yes(other(t.code)))).error, 'PAUSED');
  assert.equal(tries(s), 0);
  assert.equal(s.gym.asked.includes('desk_confirm_number'), false);
});

test('10 wrong codes in one hour: that gym waits, another gym does not', async () => {
  const s = setup();
  const t = await begin(s);
  s.gym.list[GYM_B][PRIYA] = [{ id: 'b1', name: 'Priya B' }];
  for (let i = 0; i < 10; i++) assert.equal((await desk(s, yes(other(t.code)))).error, 'NO_MATCH');
  assert.equal((await desk(s, yes(t.code))).error, 'TOO_MANY');
  assert.equal((await desk(s, yes(t.code, { key: 'key-b' }))).name, 'Priya B');
  const later = await begin(s, PRIYA, {}, T0 + 61 * MIN);
  assert.equal((await desk(s, yes(later.code))).ok, true);
  // Older than one day: gone with the next wrong one.
  await desk(s, yes(other(later.code)), { now: T0 + 26 * 60 * MIN });
  assert.equal(tries(s), 1);
});

test('many codes in the same moment: not more than 10 are looked at', async () => {
  const s = setup();
  const t = await begin(s);
  const all = await Promise.all(Array.from({ length: 15 }, () => handleDeskCode(new Request('https://x.y/api/desk-code', { method: 'POST', body: JSON.stringify(yes(other(t.code))) }), s.env, s.gym.rpc, { ...s.opts(), log: { log() {}, warn() {}, error() {} } })));
  const words = await Promise.all(all.map(async (r) => (await r.json()).error));
  assert.deepEqual([words.filter((w) => w === 'NO_MATCH').length, words.filter((w) => w === 'TOO_MANY').length], [10, 5]);
});

test('every word of the gym server reaches the card; an unknown one says try again', async () => {
  const s = setup();
  const t = await begin(s);
  for (const say of [{ error: 'NOT_ON_LIST' }, { error: 'OLD', id: 'p9', name: 'Omkar' }, { error: 'IN_USE' }, { error: 'LATER' }, { error: 'WHO', people: [{ id: 'm', name: 'Sunita' }, { id: 's', name: 'Kabir' }] }]) {
    s.gym.say = say;
    assert.deepEqual(await desk(s, yes(t.code)), { status: 200, ...say });
  }
  s.gym.say = { surprise: true };
  assert.deepEqual(await desk(s, yes(t.code)), { status: 503, error: 'FAILED' });
  s.gym.say = null;
  s.gym.down = true;
  assert.deepEqual(await desk(s, yes(t.code)), { status: 503, error: 'FAILED' });
  assert.equal((await status(s, t.id)).state, 'waiting');
  assert.equal(tries(s), 0);
});

test('two people on one number: the question, then the person that the desk tapped', async () => {
  const s = setup();
  s.gym.list[GYM_A][PRIYA] = [{ id: 'mum', name: 'Sunita Rao' }, { id: 'son', name: 'Kabir Rao' }];
  const t = await begin(s);
  assert.equal((await desk(s, yes(t.code))).error, 'WHO');
  assert.equal((await status(s, t.id)).state, 'waiting');
  assert.equal((await desk(s, yes(t.code, { person: 'son' }))).name, 'Kabir Rao');
  assert.equal([...s.gym.rows.values()][0].person, 'son');
});

test('a lost answer, a double tap, two desks: one yes, and all say it', async () => {
  const s = setup();
  const t = await begin(s);
  const both = await Promise.all(['key-a', 'key-a2'].map((key) => desk(s, yes(t.code, { key }))));
  assert.deepEqual(both.map((a) => a.name), ['Priya Nair', 'Priya Nair']);
  assert.equal((await desk(s, yes(t.code), { now: T0 + MIN })).name, 'Priya Nair');
  assert.equal(s.gym.rows.size, 1);
  assert.equal((await desk(s, yes(t.code), { now: T0 + 2 * MIN + 1 })).error, 'NO_MATCH');
  // Another gym does not get this yes.
  const u = await begin(s, PRIYA, {}, T0 + 5 * MIN);
  assert.equal((await desk(s, yes(u.code))).ok, true);
  assert.equal((await desk(s, yes(u.code, { key: 'key-b' }))).error, 'NO_MATCH');
});

test('it stopped half-way: the next tap finishes it with the same yes', async () => {
  const s = setup();
  const t = await begin(s);
  const prepare = s.WEB.prepare;
  s.WEB.prepare = (sql) => {
    if (sql.startsWith("UPDATE phone_inbound SET state = 'verified'")) throw new Error('D1_ERROR');
    return prepare(sql);
  };
  assert.deepEqual(await desk(s, yes(t.code)), { status: 503, error: 'FAILED' });
  s.WEB.prepare = prepare;
  assert.equal((await status(s, t.id)).state, 'waiting');
  assert.equal((await desk(s, yes(t.code))).ok, true);
  assert.equal(s.gym.rows.size, 1);
  assert.equal((await status(s, t.id)).state, 'verified');
});

test('her WhatsApp message comes in the same moment: she is verified with WhatsApp, and the desk hears yes', async () => {
  const s = setup();
  const t = await begin(s);
  const silent = { log() {}, warn() {}, error() {} };
  s.gym.after = () => inboundMessages(s.env, { entry: [{ changes: [{ value: { messages: [{ from: `91${PRIYA}`, type: 'text', text: { body: `MettleUp code ${t.code}` } }] } }] }] }, s.clock.now, silent, async () => new Response('{}'));
  assert.equal((await desk(s, yes(t.code))).ok, true);
  assert.equal((await status(s, t.id)).proof.split('.')[1], 'member');
});

test('the page of the app: a code that is not from the join page is said at once', async () => {
  const s = setup();
  for (const [i, page] of ['signin', 'backup', 'find'].entries()) {
    const t = await begin(s, person(30 + i), { page });
    assert.equal('desk' in t, false, page);
    assert.equal((await desk(s, yes(t.code, { phone: person(30 + i) }))).error, 'WRONG_PAGE', page);
  }
  const t = await begin(s, PRIYA, { page: 'join' });
  assert.equal(t.desk, true);
  assert.equal((await desk(s, yes(t.code))).ok, true);
  assert.equal(tries(s), 0);
  const odd = await begin(s, person(40), { page: 'x'.repeat(50) });
  assert.equal((await desk(s, yes(odd.code, { phone: person(40) }))).error, 'NOT_ON_LIST');
});

test('a bad question is refused, and no line of the log holds a number, a code, a key or a name', async () => {
  const s = setup();
  const t = await begin(s);
  assert.equal((await desk(s, null, { method: 'GET' })).status, 405);
  for (const b of ['{', '[]', { key: 'key-a', phone: '12', code: t.code }, yes('12345'), { phone: PRIYA, code: t.code }, yes(t.code, { person: 'x'.repeat(65) })]) assert.deepEqual(await desk(s, b), { status: 400, error: 'BAD_REQUEST' });
  assert.equal((await desk(s, yes(t.code, { more: 'x'.repeat(1200) }))).status, 413);
  await desk(s, yes(other(t.code)));
  await desk(s, yes(t.code));
  assert.ok(s.logs.length > 0);
  for (const word of [PRIYA, t.code, other(t.code), 'key-a', 'Priya']) assert.equal(s.logs.some((l) => l.includes(word)), false, word);
});

test('the nonce comes from the row: 32 signs, always the same', async () => {
  assert.match(await deskNonce(SECRET, 'row'), /^[0-9a-f]{32}$/);
  assert.equal(await deskNonce(SECRET, 'row'), await deskNonce(SECRET, 'row'));
  assert.notEqual(await deskNonce(SECRET, 'row'), await deskNonce(SECRET, 'row2'));
});
