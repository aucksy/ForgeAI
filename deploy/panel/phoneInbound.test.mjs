// node --test deploy/panel/phoneInbound.test.mjs. "Verify with WhatsApp" (8 Nov 2026): the person sends US
// "MettleUp code 123456". The code parser, number matching, expiry, wrong number, a changed message, replay, the
// limits, the signed webhook and the proof (same shape as phoneCode.js). D1 is real SQLite; Meta is a fake POST.
// Fake numbers only (+91 90000 0000x); the business number here is a made-up one.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as phoneCode from './phoneCode.js';
import { MAX_WRONG, PURPOSES, handlePhoneCode, hmacHex } from './phoneCode.js';
import { AGAIN_MS, INBOUND_PURPOSES, KEEP_MS, MESSAGE, REPLY, VERIFIED, WRONG_NUMBER, deleteOldInbound, deleteOldReviewUses, emptyGivenProofs, idKey, inboundMessages, inboundNumber, inboundText, openPhone, parseCode, reviewLimit, sealPhone, stateOf } from './phoneInbound.js';
import { sqliteD1 } from './sqliteD1.mjs';
import { handleWhatsAppHook } from './whatsappHook.js';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const APP_SECRET = 'meta-app-secret-fake';
const T0 = Date.UTC(2026, 10, 8, 6, 0, 0);
const OWNER = '9000000001';
const OTHER = '9000000002';
const BIZ = '+91 90000 99999';

function setup(extra = {}) {
  const WEB = sqliteD1();
  const env = { WEB, PHONE_CODE_SECRET: SECRET, WHATSAPP_APP_SECRET: APP_SECRET, WHATSAPP_INBOUND_NUMBER: BIZ, ...extra };
  return { env, WEB };
}

const silent = { log() {}, warn() {}, error() {} };
function quiet(fn) {
  return async () => {
    const saved = [console.log, console.warn, console.error];
    console.log = console.warn = console.error = () => {};
    try {
      await fn();
    } finally {
      [console.log, console.warn, console.error] = saved;
    }
  };
}

async function call(s, path, body, { now = T0, ip = '10.0.0.1' } = {}) {
  const req = new Request(`https://app.mettleup.fit${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'CF-Connecting-IP': ip },
  });
  const r = await handlePhoneCode(req, s.env, new URL(req.url), async () => ({ status: 500 }), { now });
  return { status: r.status, body: await r.json() };
}
const startFor = (s, phone, purpose = 'pin', opts) => call(s, '/api/phone-code/inbound/start', { phone, purpose, website: '' }, opts);
const statusOf = (s, id, opts) => call(s, `/api/phone-code/inbound/status?id=${id}`, undefined, opts);

const hookBody = (from, text) => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ field: 'messages', value: { messages: [{ from, id: 'wamid.1', type: 'text', text: { body: text } }] } }] }],
});

/** Meta's POST, signed (or not) with the app secret. Returns the log lines. */
async function metaSays(s, from, text, { now = T0, sign = true } = {}) {
  const raw = JSON.stringify(hookBody(from, text));
  const headers = sign ? { 'X-Hub-Signature-256': `sha256=${createHmac('sha256', APP_SECRET).update(raw).digest('hex')}` } : {};
  const req = new Request('https://app.mettleup.fit/api/whatsapp/hook', { method: 'POST', body: raw, headers });
  const out = [];
  const f = (...a) => out.push(a.join(' '));
  const r = await handleWhatsAppHook(req, s.env, new URL(req.url), { log: f, warn: f, error: f }, now);
  assert.equal(r.status, 200);
  return out;
}

test('the code parser: "MettleUp code 123456", any case, spaces, ":" or "-", nothing else', () => {
  assert.equal(parseCode('MettleUp code 482913'), '482913');
  assert.equal(parseCode('mettleup code 482913'), '482913');
  assert.equal(parseCode('  METTLE UP CODE: 482913 '), '482913');
  assert.equal(parseCode('Hi! MettleUp code - 482 913 thanks'), '482913');
  assert.equal(parseCode('MettleUp code 012345'), '012345');
  for (const bad of ['482913', 'MettleUp 482913', 'MettleUp code 48291', 'MettleUp code 4829134', 'MettleUp code abcdef', '', null, undefined, 42]) {
    assert.equal(parseCode(bad), null, String(bad));
  }
});

test('R-448: the message carries the next step, and the code is still found in it (English, Hinglish, old short)', quiet(async () => {
  assert.equal(inboundText('482913'), 'MettleUp code 482913 for a new PIN for your gym panel. Send this only if you asked for it. Then go back to the MettleUp page.');
  assert.equal(inboundText('482913', 'hinglish'), 'MettleUp code 482913 aapke gym panel ke naye PIN ke liye. Yeh tabhi bhejo jab aapne khud maanga ho. Phir MettleUp page par wapas jao.');
  assert.equal(inboundText('482913', 'xx'), inboundText('482913'));
  for (const text of [inboundText('482913'), inboundText('482913', 'hinglish'), 'MettleUp code 482913']) assert.equal(parseCode(text), '482913', text);
  // R-1185: each message names what its code does, asks for care, says where to go, and is still read right.
  const does = { pin: /new PIN/, signup: /set up a new gym/, member: /opens your gym membership and any saved workouts in the MettleUp app/, join: /join a gym/ };
  assert.deepEqual(Object.keys(MESSAGE), INBOUND_PURPOSES);
  for (const purpose of INBOUND_PURPOSES) {
    const { en, hinglish } = MESSAGE[purpose];
    assert.ok(!/\d/.test(en + hinglish), 'no digit after the code (it could be read as the code)');
    assert.match(en, does[purpose]);
    assert.match(en, /Send this only if you (asked for it|started it in the app yourself)\. Then go back to the MettleUp (page|app)\.$/);
    assert.match(hinglish, /Yeh tabhi bhejo jab aapne khud (maanga|app mein shuru kiya) ho\./);
    assert.equal(/\bapp\./.test(en), purpose === 'member', 'only the message from the app says "app"');
    for (const lang of ['en', 'hinglish']) assert.equal(parseCode(inboundText('482913', lang, purpose)), '482913');
    assert.match(VERIFIED[purpose], /^Your number is verified\. .*If you did not (ask for|start) /);
  }
  // R-1188: the words of the plan, and our address at the end.
  assert.equal(
    VERIFIED.pin,
    'Your number is verified. Go back to the MettleUp page to set your new PIN. If you did not ask for a new PIN, open app.mettleup.fit where you are signed in and tap "No, stop it". Or tap "Forgot your PIN?" there and set a new PIN yourself. If that does not work, write to us at contact@mettleup.fit.',
  );
  // Each other answer names a person who really reads it: us, not a gym that he may not know.
  for (const purpose of ['signup', 'member', 'join']) assert.match(VERIFIED[purpose], /write to us (now )?at contact@mettleup\.fit\.$/i);
  // Members in the app read this one too.
  assert.ok(!/\b(page|app)\b/i.test(REPLY.no_code));
  assert.match(REPLY.no_code, /Go back to MettleUp, tap "Open WhatsApp again"/);
  const s = setup();
  const hi = await call(s, '/api/phone-code/inbound/start', { phone: '90000 00002', purpose: 'pin', website: '', lang: 'hinglish' });
  assert.equal(hi.body.waText, `MettleUp code ${hi.body.code} ${MESSAGE.pin.hinglish}`);
  // The whole long message, sent as it was typed in, verifies; so does an old short one.
  const r = await startFor(s, '90000 00001', 'pin');
  await metaSays(s, '919000000001', r.body.waText, { now: T0 + 5000 });
  assert.equal((await statusOf(s, r.body.id, { now: T0 + 6000 })).body.state, 'verified');
  await metaSays(s, '919000000002', `MettleUp code ${hi.body.code}`, { now: T0 + 7000 });
  assert.equal((await statusOf(s, hi.body.id, { now: T0 + 8000 })).body.state, 'verified');
}));

test('the business number: digits with the country code, or off', () => {
  assert.equal(inboundNumber({ WHATSAPP_INBOUND_NUMBER: '+91 90000 99999' }), '919000099999');
  assert.equal(inboundNumber({ WHATSAPP_INBOUND_NUMBER: '9000099999' }), '919000099999');
  assert.equal(inboundNumber({ WHATSAPP_INBOUND_NUMBER: '' }), null);
  assert.equal(inboundNumber({}), null);
  assert.equal(inboundNumber({ WHATSAPP_INBOUND_NUMBER: '123' }), null);
});

test('status says inbound only with the number, both secrets and the 0013 table; else the old answer', quiet(async () => {
  assert.deepEqual((await call(setup(), '/api/phone-code/status')).body, { available: true, mode: 'inbound' });
  for (const missing of ['WHATSAPP_INBOUND_NUMBER', 'WHATSAPP_APP_SECRET', 'PHONE_CODE_SECRET']) {
    const s = setup({ [missing]: undefined });
    assert.deepEqual((await call(s, '/api/phone-code/status')).body, { available: false }, missing);
    assert.equal((await startFor(s, OWNER)).body.error, 'NOT_AVAILABLE', missing);
  }
  assert.deepEqual((await call(setup({ PHONE_CODES: 'off' }), '/api/phone-code/status')).body, { available: false });
  // No 0013 table yet: off, not an error.
  const s = setup();
  s.WEB.sqlite.exec('DROP TABLE phone_inbound');
  assert.deepEqual((await call(s, '/api/phone-code/status')).body, { available: false });
}));

test('start: an id, a 6-digit code, the wa.me number and text, 10 minutes; nothing private is stored', quiet(async () => {
  const s = setup();
  const r = await startFor(s, '+91 90000 00001');
  assert.equal(r.status, 200);
  assert.match(r.body.id, /^[0-9a-f-]{36}$/);
  assert.match(r.body.code, /^\d{6}$/);
  assert.equal(r.body.waNumber, '919000099999');
  // R-448: the message says what to do after Send (the code comes first; only it is read).
  assert.equal(r.body.waText, `MettleUp code ${r.body.code} ${MESSAGE.pin.en}`);
  assert.equal(r.body.expiresAt, T0 + 10 * 60_000);
  const dump = JSON.stringify(s.WEB.sqlite.prepare('SELECT * FROM phone_inbound').all()) + JSON.stringify(s.WEB.sqlite.prepare('SELECT * FROM phone_code_asks').all());
  assert.ok(!dump.includes(OWNER) && !dump.includes(r.body.code) && !dump.includes(r.body.id), 'no number, code or id in D1');
  assert.equal(s.WEB.sqlite.prepare('SELECT sent FROM phone_code_asks').get().sent, 0, 'a message to us is not a paid send');
  assert.deepEqual((await statusOf(s, r.body.id)).body, { ok: true, state: 'waiting', expiresAt: T0 + 10 * 60_000 });
  // Bad input
  assert.equal((await startFor(s, '12345')).body.error, 'BAD_PHONE');
  assert.equal((await call(s, '/api/phone-code/inbound/start', { phone: OWNER, purpose: 'x' })).status, 400);
  assert.equal((await statusOf(s, 'nope')).status, 400);
}));

test('verified: the right code from the typed number (91…, +91, spaces all match), then ONE proof, the same one for 2 minutes', quiet(async () => {
  const s = setup();
  const r = await startFor(s, '90000 00001', 'pin');
  const lines = await metaSays(s, '919000000001', `MettleUp code ${r.body.code}`, { now: T0 + 5000 });
  assert.ok(lines.some((l) => l.includes('[phone-inbound] verified purpose=pin from=..01')));
  assert.ok(lines.every((l) => !l.includes(OWNER) && !l.includes(r.body.code)), 'no number or code in the logs');
  // While verified and not yet fetched, only the encrypted number is kept.
  const row = s.WEB.sqlite.prepare('SELECT * FROM phone_inbound').get();
  assert.equal(row.state, 'verified');
  assert.ok(row.sender_box && !row.sender_box.includes(OWNER));

  const got = await statusOf(s, r.body.id, { now: T0 + 6000 });
  assert.equal(got.body.state, 'verified');
  // The same proof shape as phoneCode.js (supabase 0061 checks it): v1.<purpose>.<phone>.<exp>.<nonce>.<hmac>
  const parts = got.body.proof.split('.');
  assert.equal(parts.length, 6);
  assert.deepEqual(parts.slice(0, 3), ['v1', 'pin', OWNER]);
  assert.equal(Number(parts[3]), Math.floor((T0 + 6000) / 1000) + 15 * 60);
  assert.equal(parts[5], await hmacHex(SECRET, parts.slice(0, 5).join('.')));
  // R-1325: the first answer got lost on the way? The same id gets the SAME proof (same end time), never a second one.
  const box = () => s.WEB.sqlite.prepare('SELECT sender_box FROM phone_inbound').get().sender_box;
  assert.deepEqual((await statusOf(s, r.body.id, { now: T0 + 9000 })).body, got.body);
  assert.deepEqual((await statusOf(s, r.body.id, { now: T0 + 6000 + AGAIN_MS })).body, got.body, 'the last moment of the 2 minutes');
  assert.ok(box() && !box().includes(OWNER) && !box().includes(parts[5]), 'the kept proof is encrypted');
  // After 2 minutes: verified, no proof; the number and the proof are gone from D1.
  assert.deepEqual((await statusOf(s, r.body.id, { now: T0 + 6001 + AGAIN_MS })).body, { ok: true, state: 'verified' });
  assert.equal(box(), null);
}));

test('R-1325: two questions at the same moment get one and the same proof', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER, 'join');
  await metaSays(s, '919000000001', `MettleUp code ${r.body.code}`);
  const both = await Promise.all([statusOf(s, r.body.id, { now: T0 + 1000 }), statusOf(s, r.body.id, { now: T0 + 1001 })]);
  assert.ok(both[0].body.proof, 'a proof came');
  assert.equal(both[1].body.proof, both[0].body.proof, 'no second proof is made');
  assert.equal(both[1].body.expiresAt, both[0].body.expiresAt);
}));

test('R-1325 negative: the proof comes again only to the one who holds the id of that check, never to someone who knows the number', quiet(async () => {
  const s = setup();
  const mine = await startFor(s, OWNER, 'join');
  await metaSays(s, '919000000001', `MettleUp code ${mine.body.code}`);
  const got = await statusOf(s, mine.body.id, { now: T0 + 1000 });
  assert.ok(got.body.proof);
  // Inside the 2 minutes, a stranger on another network types the same number and starts a check of their own.
  const other = await startFor(s, OWNER, 'join', { now: T0 + 2000, ip: '10.0.0.9' });
  assert.equal(other.status, 200);
  assert.notEqual(other.body.id, mine.body.id);
  assert.deepEqual((await statusOf(s, other.body.id, { now: T0 + 3000, ip: '10.0.0.9' })).body, { ok: true, state: 'waiting', expiresAt: T0 + 2000 + 10 * 60_000 }, 'their own check waits; no proof');
  // An id that nobody was given, and the number itself in place of an id, bring nothing.
  assert.deepEqual((await statusOf(s, '0b7c6f0e-1111-4222-8333-944455556666', { now: T0 + 3000 })).body, { ok: true, state: 'expired' });
  assert.equal((await statusOf(s, OWNER, { now: T0 + 3000 })).status, 400);
  // The first phone still gets its own answer again.
  assert.equal((await statusOf(s, mine.body.id, { now: T0 + 4000 })).body.proof, got.body.proof);
}));

test('R-1325: the 10-minute job empties a given proof after 2 minutes, and nothing that still waits', quiet(async () => {
  const s = setup();
  const given = await startFor(s, OWNER, 'join');
  await metaSays(s, '919000000001', `MettleUp code ${given.body.code}`);
  await statusOf(s, given.body.id, { now: T0 + 1000 });
  const waiting = await startFor(s, OTHER, 'join', { ip: '10.0.0.2' });
  await metaSays(s, '919000000002', `MettleUp code ${waiting.body.code}`);
  const boxes = () => s.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM phone_inbound WHERE sender_box IS NOT NULL').get().n;
  assert.equal(await emptyGivenProofs(s.WEB, T0 + 1000 + AGAIN_MS), 0, 'still inside the 2 minutes');
  assert.equal(boxes(), 2);
  assert.equal(await emptyGivenProofs(s.WEB, T0 + 1001 + AGAIN_MS), 1);
  assert.equal(boxes(), 1, 'the verified number that was not fetched yet stays');
  assert.deepEqual((await statusOf(s, given.body.id, { now: T0 + 2000 + AGAIN_MS })).body, { ok: true, state: 'verified' });
  assert.ok((await statusOf(s, waiting.body.id, { now: T0 + 2000 + AGAIN_MS })).body.proof, 'the other person still gets the proof');
}));

/** R-1329: a verified number, its message in minute 0; `box` reads what the store holds, `min` is a minute after the message. */
const min = (n) => T0 + n * 60_000;
async function verifiedAt0(purpose = 'join', s = setup()) {
  const r = await startFor(s, OWNER, purpose);
  await metaSays(s, '919000000001', `MettleUp code ${r.body.code}`);
  const box = () => s.WEB.sqlite.prepare("SELECT sender_box FROM phone_inbound WHERE state = 'verified'").get().sender_box;
  assert.ok(box(), 'the number is locked in the store');
  return { s, id: r.body.id, box };
}
const NO_PROOF = { ok: true, state: 'verified' };

test('R-1329: a verified number that nobody comes back for is emptied 17 minutes after its message, not before', quiet(async () => {
  const { s, id, box } = await verifiedAt0();
  assert.equal(await emptyGivenProofs(s.WEB, min(17)), 0, 'a person who comes back late still gets the proof');
  assert.ok(box());
  assert.equal(await emptyGivenProofs(s.WEB, min(17) + 1), 1);
  assert.equal(box(), null, 'the number is gone');
  assert.deepEqual((await statusOf(s, id, { now: min(17) + 2 })).body, NO_PROOF, 'no proof any more');
}));

test('R-1329: back after 16 minutes, and the 10-minute job ran just before: the proof comes', quiet(async () => {
  const { s, id } = await verifiedAt0();
  await emptyGivenProofs(s.WEB, min(16));
  assert.ok((await statusOf(s, id, { now: min(16.5) })).body.proof);
}));

test('R-1329: back after 18 minutes, and the job did not run: no proof, and the number is gone', quiet(async () => {
  const { s, id, box } = await verifiedAt0();
  assert.deepEqual((await statusOf(s, id, { now: min(18) })).body, NO_PROOF);
  assert.equal(box(), null);
}));

test('R-1329: a new PIN has 10 minutes after the message (a shared desk computer)', quiet(async () => {
  const early = await verifiedAt0('pin');
  assert.ok((await statusOf(early.s, early.id, { now: min(9) })).body.proof);
  const late = await verifiedAt0('pin');
  assert.deepEqual((await statusOf(late.s, late.id, { now: min(11) })).body, NO_PROOF);
  assert.equal(late.box(), null);
}));

test('R-1329: the start of any person empties an old number; when that part fails, the start still works', quiet(async () => {
  const { s, box } = await verifiedAt0();
  assert.equal((await startFor(s, OTHER, 'join', { now: min(18), ip: '10.0.0.2' })).status, 200);
  assert.equal(box(), null);

  const bad = await verifiedAt0();
  const prepare = bad.s.WEB.prepare;
  let failed = 0;
  bad.s.WEB.prepare = (sql) => {
    if (!sql.startsWith('UPDATE phone_inbound SET sender_box = NULL')) return prepare(sql);
    failed += 1;
    throw new Error('D1 is away');
  };
  const r = await startFor(bad.s, OTHER, 'join', { now: min(18), ip: '10.0.0.2' });
  assert.equal(r.status, 200);
  assert.match(r.body.code, /^\d{6}$/);
  assert.equal(failed, 1, 'the part was tried');
  assert.ok(bad.box(), 'the old box waits for the next start or job');
}));

test('R-1329: two questions in one moment, at minute 17 and one second later: the proof that was made stays', quiet(async () => {
  // Both read the row before a proof is there. `first` says whose write comes first.
  for (const first of ['proof', 'empty']) {
    const { s, id, box } = await verifiedAt0();
    const prepare = s.WEB.prepare;
    let open;
    // A server that never sends the other write would hold the test for ever: after 1 second the gate opens itself.
    const gate = new Promise((ok) => {
      const hold = setTimeout(ok, 1000);
      open = () => {
        clearTimeout(hold);
        ok();
      };
    });
    const isProof = (sql) => sql.startsWith('UPDATE phone_inbound SET proof_at');
    const isEmpty = (sql) => sql.startsWith('UPDATE phone_inbound SET sender_box = NULL');
    // TF-521: no write before BOTH questions have read the row. Without this the late one could read and empty it before the
    // question in time had read it at all: that is not "one moment", and the test was red by chance.
    let reads = 0;
    let bothRead;
    const read = new Promise((ok) => {
      bothRead = ok;
    });
    s.WEB.prepare = (sql) => {
      if (sql === 'SELECT * FROM phone_inbound WHERE id_key = ?') {
        return {
          bind: (...a) => ({
            first: async () => {
              const row = await prepare(sql).bind(...a).first();
              reads += 1;
              if (reads === 2) bothRead();
              return row;
            },
          }),
        };
      }
      if (!isProof(sql) && !isEmpty(sql)) return prepare(sql);
      const goes = isProof(sql) === (first === 'proof');
      return {
        bind: (...a) => ({
          run: async () => {
            await read;
            if (!goes) await gate;
            const out = await prepare(sql).bind(...a).run();
            if (goes) open();
            return out;
          },
        }),
      };
    };
    const [inTime, late] = await Promise.all([statusOf(s, id, { now: min(17) }), statusOf(s, id, { now: min(17) + 1000 })]);
    s.WEB.prepare = prepare;
    assert.ok(inTime.body.proof, `${first}: the question in time gets its proof`);
    assert.deepEqual(late.body, first === 'proof' ? inTime.body : NO_PROOF, first);
    assert.ok(box(), `${first}: the proof stays in the store for its 2 minutes`);
    assert.deepEqual((await statusOf(s, id, { now: min(18) })).body, inTime.body, `${first}: a lost answer comes again`);
  }
}));

test('R-1329: the longest time in our store: 17 (come back) + 2 (the same proof) + 10 (the job) is not more than 30 minutes', quiet(async () => {
  const { s, id, box } = await verifiedAt0();
  assert.ok((await statusOf(s, id, { now: min(17) })).body.proof, 'the last moment to come back');
  assert.equal(await emptyGivenProofs(s.WEB, min(17 + 2)), 0);
  assert.equal(await emptyGivenProofs(s.WEB, min(17 + 2) + 1), 1, 'the first job later than minute 19 empties it');
  assert.equal(box(), null);
  const job = Number(/"\*\/(\d+) \* \* \* \*"/.exec(readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8'))?.[1]);
  assert.ok((KEEP_MS + AGAIN_MS) / 60_000 + job <= 30, `the privacy notice, section 4D: 30 minutes; the job runs every ${job}`);
}));

test('replay: the same message again verifies nothing new; a used code cannot be used for a new tap', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER, 'signup');
  await metaSays(s, '919000000001', `MettleUp code ${r.body.code}`);
  assert.equal((await statusOf(s, r.body.id)).body.state, 'verified');
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${r.body.code}`), T0 + 1000, silent))[0], 'none');
  assert.equal((await inboundMessages(s.env, hookBody('919000000002', `MettleUp code ${r.body.code}`), T0 + 1000, silent))[0], 'none');
  assert.equal(s.WEB.sqlite.prepare("SELECT COUNT(*) AS n FROM phone_inbound WHERE state = 'verified'").get().n, 1);
}));

test('wrong number: "wrong_number" and still waiting; the right number then works; 5 wrong = too many', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER);
  const text = `MettleUp code ${r.body.code}`;
  assert.equal((await inboundMessages(s.env, hookBody('919000000002', text), T0 + 1000, silent))[0], 'wrong_number');
  const st = await statusOf(s, r.body.id, { now: T0 + 2000 });
  assert.equal(st.body.state, 'wrong_number');
  assert.equal(st.body.proof, undefined);
  // A non-Indian sender is a wrong number too.
  assert.equal((await inboundMessages(s.env, hookBody('14155550100', text), T0 + 1000, silent))[0], 'wrong_number');
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', text), T0 + 3000, silent))[0], 'verified');
  assert.equal((await statusOf(s, r.body.id, { now: T0 + 4000 })).body.state, 'verified');

  const s2 = setup();
  const r2 = await startFor(s2, OWNER);
  for (let i = 0; i < MAX_WRONG; i++) await inboundMessages(s2.env, hookBody(`91900000001${i}`, `MettleUp code ${r2.body.code}`), T0 + 1000, silent);
  assert.deepEqual((await statusOf(s2, r2.body.id)).body, { ok: true, state: 'too_many' });
  assert.equal((await inboundMessages(s2.env, hookBody('919000000001', `MettleUp code ${r2.body.code}`), T0 + 2000, silent))[0], 'none', 'dead stays dead');
}));

test('a changed message from the typed number: still waiting, with hint "no_code"; other chats are left alone', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER);
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', 'hello, I want to join'), T0 + 1000, silent))[0], 'no_code');
  assert.deepEqual((await statusOf(s, r.body.id, { now: T0 + 2000 })).body, { ok: true, state: 'waiting', expiresAt: T0 + 600_000, hint: 'no_code' });
  // A changed digit is "no code" too, not a wrong number.
  const other = r.body.code === '111111' ? '222222' : '111111';
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${other}`), T0 + 1000, silent))[0], 'no_code');
  // Someone who is not verifying: nothing happens.
  assert.equal((await inboundMessages(s.env, hookBody('919000000005', 'hi'), T0 + 1000, silent))[0], 'none');
}));

test('expiry: after 10 minutes the status says expired and a late message verifies nothing', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER);
  const late = T0 + 10 * 60_000 + 1;
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${r.body.code}`), late, silent))[0], 'none');
  assert.deepEqual((await statusOf(s, r.body.id, { now: late })).body, { ok: true, state: 'expired' });
  assert.equal(stateOf(null, T0), 'expired');
  // An unknown id reads as expired (cleaned up, or a bot's id).
  assert.deepEqual((await statusOf(s, '00000000-0000-4000-8000-000000000000')).body, { ok: true, state: 'expired' });
}));

test('two starts for one number: each page keeps its own code, and only the page whose code came is verified', quiet(async () => {
  const s = setup();
  const a = await startFor(s, OWNER, 'pin', { ip: '10.0.0.1' });
  const b = await startFor(s, OWNER, 'pin', { now: T0 + 1000, ip: '10.0.0.2' });
  assert.equal(b.status, 200);
  assert.notEqual(a.body.code, b.body.code, 'two open codes are never the same');
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${a.body.code}`), T0 + 2000, silent))[0], 'verified');
  assert.ok((await statusOf(s, a.body.id, { now: T0 + 3000 })).body.proof);
  assert.equal((await statusOf(s, b.body.id, { now: T0 + 3000 })).body.state, 'waiting');
  // The same address, a second tap: the older code still works until its time is over.
  const c = await startFor(s, OWNER, 'pin', { now: T0 + 62_000, ip: '10.0.0.2' });
  assert.equal(c.status, 200);
  assert.equal((await statusOf(s, b.body.id, { now: T0 + 63_000 })).body.state, 'waiting');
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${b.body.code}`), T0 + 64_000, silent))[0], 'verified');
}));

test('limits: 1 a minute and 3 an hour for a number from one address; 10 an hour per address', quiet(async () => {
  const s = setup();
  assert.equal((await startFor(s, OWNER)).status, 200);
  const soon = await startFor(s, OWNER, 'pin', { now: T0 + 20_000 });
  assert.equal(soon.status, 429);
  assert.deepEqual(soon.body, { error: 'TOO_SOON', retryAfter: 40 });
  assert.equal((await startFor(s, OWNER, 'pin', { now: T0 + 61_000 })).status, 200);
  assert.equal((await startFor(s, OWNER, 'pin', { now: T0 + 122_000 })).status, 200);
  assert.deepEqual((await startFor(s, OWNER, 'pin', { now: T0 + 183_000 })).body, { error: 'TOO_MANY' });
  // 5 a day: two more in later hours, then no more until the day is over.
  const HOUR = 3_600_000;
  assert.equal((await startFor(s, OWNER, 'pin', { now: T0 + 2 * HOUR })).status, 200);
  assert.equal((await startFor(s, OWNER, 'pin', { now: T0 + 4 * HOUR })).status, 200);
  assert.deepEqual((await startFor(s, OWNER, 'pin', { now: T0 + 6 * HOUR })).body, { error: 'TOO_MANY' });
  assert.equal((await startFor(s, OWNER, 'pin', { now: T0 + 25 * HOUR })).status, 200);
  const s2 = setup();
  for (let i = 0; i < 10; i++) assert.equal((await startFor(s2, `90000000${String(i + 10)}`, 'signup', { now: T0 + i * 1000, ip: '10.9.9.9' })).status, 200);
  assert.deepEqual((await startFor(s2, '9000000099', 'signup', { now: T0 + 20_000, ip: '10.9.9.9' })).body, { error: 'TOO_MANY' });
  assert.equal((await startFor(s2, '9000000099', 'signup', { now: T0 + 20_000, ip: '10.1.1.1' })).status, 200);
}));

// R-1188 (23 Dec 2026): the tries of a number count together with the address they come from.
test('each address has its own tries', quiet(async () => {
  for (const purpose of INBOUND_PURPOSES) {
    const s = setup();
    for (let i = 0; i < 3; i++) assert.equal((await startFor(s, OWNER, purpose, { now: T0 + i * 61_000, ip: '10.0.0.1' })).status, 200, purpose);
    assert.equal((await startFor(s, OWNER, purpose, { now: T0 + 183_000, ip: '10.0.0.1' })).status, 429, purpose);
    const other = await startFor(s, OWNER, purpose, { now: T0 + 183_000, ip: '10.0.0.2' });
    assert.equal(other.status, 200, purpose);
    assert.match(other.body.code, /^\d{6}$/);
  }
}));

test('one IPv6 network counts as one address', quiet(async () => {
  const s = setup();
  assert.equal((await startFor(s, OWNER, 'pin', { ip: '2001:db8:1:2::1' })).status, 200);
  assert.deepEqual((await startFor(s, OWNER, 'pin', { now: T0 + 1000, ip: '2001:db8:1:2:aaaa:bbbb:cccc:dddd' })).body, { error: 'TOO_SOON', retryAfter: 59 });
  assert.equal((await startFor(s, OWNER, 'pin', { now: T0 + 1000, ip: '2001:db8:1:3::1' })).status, 200);
  // The limit of an address is for the network too: 10 an hour.
  const s2 = setup();
  for (let i = 0; i < 10; i++) assert.equal((await startFor(s2, `90000000${String(i + 10)}`, 'signup', { now: T0 + i * 1000, ip: `2001:db8:1:2::${i + 1}` })).status, 200);
  assert.deepEqual((await startFor(s2, '9000000099', 'signup', { now: T0 + 20_000, ip: '2001:db8:1:2::ffff' })).body, { error: 'TOO_MANY' });
}));

/** The same database, but each answer comes a moment later, as over a network: calls in one moment run side by side. */
function later(db) {
  const wait = () => new Promise((done) => setTimeout(done, 5));
  const slow = (st) => ({
    bind: (...args) => slow(st.bind(...args)),
    first: async () => (await wait(), st.first()),
    all: async () => (await wait(), st.all()),
    run: async () => (await wait(), st.run()),
  });
  return { sqlite: db.sqlite, prepare: (sql) => slow(db.prepare(sql)) };
}

test('many starts in one moment: exactly one is taken', quiet(async () => {
  const s = setup();
  s.env.WEB = later(s.WEB);
  const all = await Promise.all(Array.from({ length: 10 }, () => startFor(s, OWNER)));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  for (const r of all.filter((x) => x.status !== 200)) {
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'TOO_SOON');
    assert.ok(r.body.retryAfter >= 1 && r.body.retryAfter <= 60);
  }
  assert.equal(s.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM phone_code_asks').get().n, 1);
  assert.equal(s.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM phone_inbound').get().n, 1);
}));

test('callerNet: one form for one network (the forms of supabase 0178)', () => {
  const { callerNet } = phoneCode;
  assert.equal(callerNet('203.0.113.7'), '203.0.113.7');
  assert.equal(callerNet(' 203.0.113.7 '), '203.0.113.7');
  assert.equal(callerNet('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(callerNet('::FFFF:102:304'), '1.2.3.4');
  assert.equal(callerNet('0:0:0:0:0:ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(callerNet('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(callerNet('2001:0DB8:0000:0001:0002:0003:0004:0005'), '2001:db8:0:1::/64');
  assert.equal(callerNet('2001:db8:0:1::9'), '2001:db8:0:1::/64');
  assert.equal(callerNet('::1'), '0:0:0:0::/64');
  // Text that is no address stays as it is.
  for (const t of ['unknown', '', '1.2.3', '1.2.3.999', '2001:db8', '1:2:3:4:5:6:7:8:9', '::1::2', 'g::1']) assert.equal(callerNet(t), t);
});

// F465 (21 Dec 2026): a gym's Wi-Fi is one network address. Members verifying with WhatsApp ('member', the app) and
// the "Become a member" page ('join') share 200 starts an hour per address; owner PIN reset and gym sign-up keep 10.
const nthNumber = (i) => `9${String(100000000 + i).slice(-9)}`; // 9100000000, 9100000001, ...
async function startsFrom(s, purpose, n, ip = '10.7.7.7') {
  const out = [];
  for (let i = 0; i < n; i++) out.push(await startFor(s, nthNumber(i), purpose, { now: T0 + i * 1000, ip }));
  return out;
}

test('F465: the 11th member on gym Wi-Fi can verify with WhatsApp', quiet(async () => {
  const s = setup();
  const r = await startsFrom(s, 'member', 11);
  assert.deepEqual(r.map((x) => x.status), Array(11).fill(200));
}));

test('F465: member starts 1 to 200 on one network pass, the 201st is refused with BUSY_HERE', quiet(async () => {
  const s = setup();
  const r = await startsFrom(s, 'member', 201);
  assert.deepEqual(r.slice(0, 200).map((x) => x.status), Array(200).fill(200));
  assert.equal(r[200].status, 429);
  assert.deepEqual(r[200].body, { error: 'BUSY_HERE' });
  // Another network is not affected.
  assert.equal((await startFor(s, nthNumber(99), 'member', { now: T0 + 210_000, ip: '10.1.1.1' })).status, 200);
}));

test('F465: the app and the "Become a member" page (join) are counted together: 100 and 100 pass, the next join is refused with BUSY_HERE', quiet(async () => {
  const s = setup();
  const r = [];
  for (let i = 0; i < 201; i++) r.push(await startFor(s, nthNumber(i), i % 2 ? 'member' : 'join', { now: T0 + i * 1000, ip: '10.7.7.7' }));
  assert.deepEqual(r.slice(0, 200).map((x) => x.status), Array(200).fill(200));
  assert.equal(r[200].status, 429);
  assert.deepEqual(r[200].body, { error: 'BUSY_HERE' });
}));

test('F465 still works: on a busy network one number keeps 1 a minute and 3 an hour, with the words of the number', quiet(async () => {
  const s = setup();
  await startsFrom(s, 'member', 60);
  const at = (min) => ({ now: T0 + min * 60_000, ip: '10.7.7.7' });
  assert.equal((await startFor(s, nthNumber(900), 'join', at(2))).status, 200);
  assert.equal((await startFor(s, nthNumber(900), 'join', at(2.5))).body.error, 'TOO_SOON');
  assert.equal((await startFor(s, nthNumber(900), 'join', at(4))).status, 200);
  assert.equal((await startFor(s, nthNumber(900), 'join', at(6))).status, 200);
  assert.deepEqual((await startFor(s, nthNumber(900), 'join', at(8))).body, { error: 'TOO_MANY' });
}));

test('F465 still works: owner PIN reset and gym sign-up keep 10 an hour per address', quiet(async () => {
  for (const purpose of ['pin', 'signup']) {
    const s = setup();
    const r = await startsFrom(s, purpose, 11);
    assert.deepEqual(r.slice(0, 10).map((x) => x.status), Array(10).fill(200), purpose);
    assert.equal(r[10].status, 429, purpose);
    assert.deepEqual(r[10].body, { error: 'TOO_MANY' }, purpose);
  }
}));

test('F465: a busy gym Wi-Fi never stops the owner: members and owner are counted apart, both ways', quiet(async () => {
  for (const [busy, busyN, other] of [['member', 200, 'pin'], ['join', 200, 'signup'], ['pin', 10, 'member']]) {
    const s = setup();
    const r = await startsFrom(s, busy, busyN);
    assert.equal(r[busyN - 1].status, 200, busy);
    // Another person on the same address.
    assert.equal((await startFor(s, nthNumber(500), other, { now: T0 + 210_000, ip: '10.7.7.7' })).status, 200, `${other} after ${busyN} ${busy}`);
  }
}));

test('F465: a busy address is logged, without the number or the address', async () => {
  const s = setup();
  const saved = [console.log, console.warn, console.error];
  const warns = [];
  console.log = () => {};
  console.error = () => {};
  console.warn = (...a) => warns.push(a.join(' '));
  try {
    await startsFrom(s, 'member', 31);
  } finally {
    [console.log, console.warn, console.error] = saved;
  }
  const busy = warns.filter((w) => w.includes('busy address'));
  assert.equal(busy.length, 1, 'only the 31st start (30 earlier asks) logs');
  assert.match(busy[0], /30 member starts this hour/);
  assert.ok(!busy[0].includes(nthNumber(30)) && !busy[0].includes(nthNumber(30).slice(-4)), 'no number in the log');
  assert.ok(!busy[0].includes('10.7.7.7'), 'no address in the log');
});

test('the webhook: an UNSIGNED message never verifies; a bad signature is dropped; Meta always gets 200 once read', quiet(async () => {
  const s = setup({ WHATSAPP_APP_SECRET: undefined });
  // Without the app secret inbound is off entirely (start refuses); a forged unsigned POST changes nothing.
  assert.equal((await startFor(s, OWNER)).body.error, 'NOT_AVAILABLE');
  const s2 = setup();
  const r = await startFor(s2, OWNER);
  const raw = JSON.stringify(hookBody('919000000001', `MettleUp code ${r.body.code}`));
  const forged = new Request('https://x/api/whatsapp/hook', { method: 'POST', body: raw, headers: { 'X-Hub-Signature-256': 'sha256=00' } });
  assert.equal((await handleWhatsAppHook(forged, s2.env, new URL(forged.url), silent, T0)).status, 403);
  assert.equal((await statusOf(s2, r.body.id)).body.state, 'waiting');
  // D1 broken mid-way: still 200 to Meta.
  const broken = setup();
  const r3 = await startFor(broken, OWNER);
  broken.WEB.sqlite.exec('DROP TABLE phone_inbound');
  const lines = await metaSays(broken, '919000000001', `MettleUp code ${r3.body.code}`);
  assert.ok(lines.some((l) => l.includes('could not be checked')));
}));

test('the bot box: a normal-looking answer, nothing stored, its id reads as expired', quiet(async () => {
  const s = setup();
  const r = await call(s, '/api/phone-code/inbound/start', { phone: OWNER, purpose: 'pin', website: 'http://spam' });
  assert.equal(r.status, 200);
  assert.match(r.body.code, /^\d{6}$/);
  assert.equal(s.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM phone_inbound').get().n, 0);
  assert.equal((await statusOf(s, r.body.id)).body.state, 'expired');
}));

test('the sealed number opens only with the same secret and the same row', async () => {
  const box = await sealPhone(SECRET, 'row-a', OWNER);
  assert.equal(await openPhone(SECRET, 'row-a', box), OWNER);
  await assert.rejects(openPhone(SECRET, 'row-b', box));
  await assert.rejects(openPhone('other-secret', 'row-a', box));
});

test('clean-up: rows older than 2 days go', quiet(async () => {
  const s = setup();
  await startFor(s, OWNER);
  await startFor(s, OTHER, 'pin', { now: T0 + 3 * 86_400_000 });
  assert.equal(await deleteOldInbound(s.WEB, T0 + 3 * 86_400_000), 1);
}));

test('reply (owner 8 Nov 2026): a checked message gets "Done" back on WhatsApp; a changed one gets help; a wrong number gets one answer', quiet(async () => {
  const s = setup({ WHATSAPP_TOKEN: 'fake-token', WHATSAPP_PHONE_NUMBER_ID: '111' });
  const sent = [];
  const fake = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.r' }] }), { status: 200 });
  };
  const r = await startFor(s, OWNER);
  const text = `MettleUp code ${r.body.code}`;
  // Wrong number: one answer that says so (R-1373), tested below.
  assert.equal((await inboundMessages(s.env, hookBody('919000000002', text), T0 + 1000, silent, fake))[0], 'wrong_number');
  assert.equal(sent.length, 1);
  assert.equal(sent.pop().body.text.body, WRONG_NUMBER.pin);
  // A changed message from the waiting number: the help line.
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', 'hello'), T0 + 1500, silent, fake))[0], 'no_code');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.text.body, REPLY.no_code);
  // The right message: "Done", as plain text (free inside the 24-hour window), to the sender.
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', text), T0 + 2000, silent, fake))[0], 'verified');
  assert.equal(sent.length, 2);
  assert.equal(sent[1].url, 'https://graph.facebook.com/v27.0/111/messages');
  assert.deepEqual(sent[1].body, { messaging_product: 'whatsapp', recipient_type: 'individual', to: '919000000001', type: 'text', text: { preview_url: false, body: VERIFIED.pin } });
  assert.match(VERIFIED.pin, /Go back to the MettleUp page to set your new PIN/);
}));

test('R-1373 reply: a code from another number gets one true answer for each try, with no number in it', quiet(async () => {
  for (const purpose of INBOUND_PURPOSES) {
    const s = setup({ WHATSAPP_TOKEN: 'fake-token', WHATSAPP_PHONE_NUMBER_ID: '111' });
    const sent = [];
    const fake = async (url, init) => {
      sent.push(JSON.parse(init.body));
      return new Response('{}', { status: 200 });
    };
    const r = await startFor(s, OWNER, purpose);
    const text = `MettleUp code ${r.body.code}`;
    // Three messages at the same moment (she taps Send again and again): one answer, to the sender.
    const all = await Promise.all([0, 1, 2].map(() => inboundMessages(s.env, hookBody('919000000002', text), T0 + 1000, silent, fake)));
    assert.deepEqual(all.flat(), ['wrong_number', 'wrong_number', 'wrong_number']);
    assert.equal(sent.length, 1, purpose);
    assert.equal(sent[0].to, '919000000002');
    assert.equal(sent[0].text.body, WRONG_NUMBER[purpose]);
    assert.ok(!/\d/.test(WRONG_NUMBER[purpose]), 'no digit: never the typed number');
    // The right number still verifies with the same code.
    assert.equal((await inboundMessages(s.env, hookBody('919000000001', text), T0 + 2000, silent, fake))[0], 'verified');
    assert.equal(sent.length, 2);
  }
  // The gym knows only one of his numbers: the other one would open no gym. And a tricked person must not finish the trick.
  assert.match(WRONG_NUMBER.member, /If your gym has the number of this WhatsApp, start again in the app and type it\./);
  for (const text of Object.values(WRONG_NUMBER)) assert.match(text, /If you did not (start this yourself|ask for a new PIN), do not send the message again\.$/);
}));

test('F590: the newest message decides the hint: a changed message says "no_code", a wrong number after it does not', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER);
  await inboundMessages(s.env, hookBody('919000000001', 'hello'), T0 + 1000, silent);
  assert.equal((await statusOf(s, r.body.id, { now: T0 + 1500 })).body.hint, 'no_code');
  await inboundMessages(s.env, hookBody('919000000002', `MettleUp code ${r.body.code}`), T0 + 2000, silent);
  const st = (await statusOf(s, r.body.id, { now: T0 + 2500 })).body;
  assert.equal(st.state, 'wrong_number');
  assert.equal(st.hint, undefined);
  // And back: the typed number answers with changed words. The page must not say "another number" now.
  await inboundMessages(s.env, hookBody('919000000001', 'hello again'), T0 + 3000, silent);
  const last = (await statusOf(s, r.body.id, { now: T0 + 3500 })).body;
  assert.equal(last.state, 'waiting');
  assert.equal(last.hint, 'no_code');
}));

test('reply: Meta refusing it (131042) or no send key changes nothing; the page still turns green', quiet(async () => {
  const s = setup({ WHATSAPP_TOKEN: 'fake-token', WHATSAPP_PHONE_NUMBER_ID: '111' });
  const refuse = async () => new Response(JSON.stringify({ error: { code: 131042 } }), { status: 400 });
  const r = await startFor(s, OWNER);
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${r.body.code}`), T0 + 1000, silent, refuse))[0], 'verified');
  assert.ok((await statusOf(s, r.body.id, { now: T0 + 2000 })).body.proof);
  const s2 = setup();
  let calls = 0;
  const r2 = await startFor(s2, OWNER);
  assert.equal((await inboundMessages(s2.env, hookBody('919000000001', `MettleUp code ${r2.body.code}`), T0 + 1000, silent, async () => { calls++; return new Response('{}'); }))[0], 'verified');
  assert.equal(calls, 0);
}));

test('R-458: purpose "member" (the member app\'s "Find my gym by my number"): app words, a member proof, the app reply; never a paid send', quiet(async () => {
  const s = setup({ WHATSAPP_TOKEN: 'fake-token', WHATSAPP_PHONE_NUMBER_ID: '111' });
  const sent = [];
  const fake = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.r' }] }), { status: 200 });
  };
  const r = await startFor(s, OWNER, 'member');
  assert.equal(r.status, 200);
  assert.equal(r.body.waText, `MettleUp code ${r.body.code} ${MESSAGE.member.en}`);
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${r.body.code}`), T0 + 1000, silent, fake))[0], 'verified');
  assert.equal(sent[0].text.body, VERIFIED.member);
  assert.match(VERIFIED.member, /Go back to the MettleUp app to finish\./);
  const got = await statusOf(s, r.body.id, { now: T0 + 2000 });
  assert.deepEqual(got.body.proof.split('.').slice(0, 3), ['v1', 'member', OWNER]);
  // Codes WE send (paid, phoneCode.js) never take 'member': only 'pin' and 'signup'.
  assert.deepEqual(PURPOSES, ['pin', 'signup']);
  assert.deepEqual(INBOUND_PURPOSES, [...PURPOSES, 'member', 'join']);
}));
test('R-513: purpose "join" (the public "Become a member" page): page words, a join proof, the page reply', quiet(async () => {
  const s = setup({ WHATSAPP_TOKEN: 'fake-token', WHATSAPP_PHONE_NUMBER_ID: '111' });
  const sent = [];
  const fake = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.j' }] }), { status: 200 });
  };
  const r = await startFor(s, OWNER, 'join');
  assert.equal(r.status, 200);
  assert.equal(r.body.waText, `MettleUp code ${r.body.code} ${MESSAGE.join.en}`);
  assert.equal((await inboundMessages(s.env, hookBody('919000000001', `MettleUp code ${r.body.code}`), T0 + 1000, silent, fake))[0], 'verified');
  assert.equal(sent[0].text.body, VERIFIED.join);
  const got = await statusOf(s, r.body.id, { now: T0 + 2000 });
  // The proof the gym server's self_join_send (supabase 0077) checks: purpose "join", the typed number.
  assert.deepEqual(got.body.proof.split('.').slice(0, 3), ['v1', 'join', OWNER]);
}));

// F551 (R-1223): one row for all says "a message reached us"; the alarm reads it (whatsappStatus.js).
const heardRows = (s) => s.WEB.sqlite.prepare("SELECT * FROM phone_inbound WHERE state = 'heard'").all();

test('F551: every signed message writes the ONE "heard" row, with nothing about a person', quiet(async () => {
  const s = setup();
  await metaSays(s, '919000000001', 'hello');
  await metaSays(s, '919000000002', 'good morning', { now: T0 + 5000 });
  const rows = heardRows(s);
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0] }, { id_key: 'heard', phone_key: 'heard', purpose: 'heard', code_key: 'heard', created_at: T0 + 5000, expires_at: T0 + 5000, state: 'heard', wrong_msgs: 0, no_code: 0, sender_box: null, verified_at: T0 + 5000, proof_at: null });
  const unsigned = setup();
  await metaSays(unsigned, '919000000001', 'hello', { sign: false }).catch(() => {});
  assert.equal(heardRows(unsigned).length, 0, 'anybody can post an unsigned one');
}));

test('F551: verifying goes on when the "heard" row cannot be written, and the fault is logged', quiet(async () => {
  const s = setup();
  const r = await startFor(s, OWNER);
  const prepare = s.WEB.prepare;
  s.WEB.prepare = (sql) => {
    if (sql.includes("'heard'")) throw new Error('D1 write refused');
    return prepare(sql);
  };
  const out = await metaSays(s, '919000000001', `MettleUp code ${r.body.code}`, { now: T0 + 1000 });
  assert.ok(out.some((l) => l.includes('"heard"') && l.includes('D1 write refused')));
  assert.ok((await statusOf(s, r.body.id, { now: T0 + 2000 })).body.proof, 'verified as before');
  assert.equal(heardRows(s).length, 0);
}));

// ------------------------------------------------------------------ R-1283: the app-review number and its fixed code

const REVIEW = '9000099999'; // BIZ without its 91
const REVIEW_CODE = '135791'; // made up
const WRONG = '246802';
const NORMAL = '9876500101';
const MINUTE = 60_000;
const DAY_MS = 24 * 60 * MINUTE;
const PER_DAY = 10; // made up
const reviewSetup = (extra = {}) => setup({ REVIEW_PHONE_CODE: REVIEW_CODE, REVIEW_WRONG_PER_DAY: String(PER_DAY), ...extra });
const sendCode = (s, id, code, opts) => call(s, '/api/phone-code/inbound/review', { id, code }, opts);
const uses = (s, where = '1 = 1') => s.WEB.sqlite.prepare(`SELECT * FROM review_number_uses WHERE ${where} ORDER BY rowid`).all().map((r) => ({ ...r }));
const rowOf = async (s, id) => ({ ...s.WEB.sqlite.prepare('SELECT * FROM phone_inbound WHERE id_key = ?').get(await idKey(SECRET, id)) });
const reviewId = async (s, opts) => {
  const r = await startFor(s, REVIEW, 'member', opts);
  assert.equal(r.status, 200);
  assert.equal(r.body.review, true);
  return r.body.id;
};
/** From now on each statement that matches fails, as when D1 is down for it. */
const breakSql = (s, re) => {
  const real = s.WEB.prepare;
  s.WEB.prepare = (sql) => {
    if (re.test(sql)) throw new Error('D1 is down');
    return real(sql);
  };
};

test('R-1283: a review start says so, is marked for the alarm, and leaves one log row', quiet(async () => {
  const s = reviewSetup();
  const id = await reviewId(s);
  assert.match((await rowOf(s, id)).phone_key, /^robot-/);
  const log = uses(s);
  assert.equal(log.length, 1);
  assert.deepEqual({ at: log[0].at, what: log[0].what, ok: log[0].ok }, { at: T0, what: 'start', ok: 1 });
  assert.ok(log[0].ip_key);
}));

test('R-1283: six reviewers on one address in one minute all start, and the first one still verifies', quiet(async () => {
  const s = reviewSetup();
  const ids = [];
  for (let i = 0; i < 6; i++) ids.push(await reviewId(s, { now: T0 + i * 1000 }));
  assert.equal(new Set(ids).size, 6);
  assert.deepEqual(await sendCode(s, ids[0], REVIEW_CODE, { now: T0 + 10_000 }), { status: 200, body: { ok: true } });
  assert.equal((await statusOf(s, ids[5], { now: T0 + 11_000 })).body.state, 'waiting');
}));

test('R-1283 still works: 200 review starts an hour from one address, then BUSY_HERE', quiet(async () => {
  const s = reviewSetup();
  for (let i = 0; i < 200; i++) await reviewId(s, { now: T0 + i });
  assert.deepEqual(await startFor(s, REVIEW, 'member', { now: T0 + 300 }), { status: 429, body: { error: 'BUSY_HERE' } });
}));

test('R-1283 still works: a normal number has no review key and keeps 1 a minute', quiet(async () => {
  const s = reviewSetup();
  const r = await startFor(s, NORMAL, 'member');
  assert.equal(r.status, 200);
  assert.ok(!('review' in r.body));
  assert.equal((await startFor(s, NORMAL, 'member', { now: T0 + 1000 })).body.error, 'TOO_SOON');
  assert.deepEqual(uses(s), []);
}));

test('R-1283: a setting that is missing or cannot be read: it is a normal number and the review route is off', quiet(async () => {
  const codes = [undefined, '', '12345', '1234567', '12a456', ' 135791'].map((REVIEW_PHONE_CODE) => ({ REVIEW_PHONE_CODE }));
  const limits = [undefined, '', '0', '101', '1000', '-5', '1.5', '1e1', 'ten', '010', ' 10'].map((REVIEW_WRONG_PER_DAY) => ({ REVIEW_WRONG_PER_DAY }));
  for (const setting of [...codes, ...limits]) {
    const s = reviewSetup(setting);
    const r = await startFor(s, REVIEW, 'member');
    assert.equal(r.status, 200);
    assert.ok(!('review' in r.body), JSON.stringify(setting));
    assert.equal((await startFor(s, REVIEW, 'member', { now: T0 + 1000 })).body.error, 'TOO_SOON');
    assert.deepEqual(await sendCode(s, r.body.id, REVIEW_CODE), { status: 503, body: { error: 'OFF' } });
    assert.equal((await rowOf(s, r.body.id)).state, 'waiting');
    assert.deepEqual(uses(s), []);
  }
}));

test('R-1283: the review code never opens another purpose, another number or an unknown id', quiet(async () => {
  const s = reviewSetup();
  const others = [];
  for (const purpose of ['pin', 'signup', 'join']) {
    const r = await startFor(s, REVIEW, purpose);
    assert.equal(r.status, 200);
    assert.ok(!('review' in r.body), purpose);
    others.push(r.body.id);
  }
  // NORMAL is one of our test robots, so its row is marked 'robot-' too: the mark alone opens nothing.
  others.push((await startFor(s, NORMAL, 'member')).body.id, (await startFor(s, OTHER, 'member')).body.id);
  for (const id of others) {
    const before = await rowOf(s, id);
    assert.deepEqual(await sendCode(s, id, REVIEW_CODE), { status: 400, body: { error: 'NOT_REVIEW' } });
    assert.deepEqual(await rowOf(s, id), before);
  }
  assert.deepEqual(await sendCode(s, crypto.randomUUID(), REVIEW_CODE), { status: 400, body: { error: 'NOT_REVIEW' } });
  // The purpose is read by itself: a PIN reset stays closed also when its row has the mark of a review row.
  const { phone_key: marked } = await rowOf(s, await reviewId(s));
  for (const id of others.slice(0, 3)) {
    s.WEB.sqlite.prepare('UPDATE phone_inbound SET phone_key = ? WHERE id_key = ?').run(marked, await idKey(SECRET, id));
    assert.deepEqual(await sendCode(s, id, REVIEW_CODE), { status: 400, body: { error: 'NOT_REVIEW' } });
    assert.equal((await rowOf(s, id)).state, 'waiting');
  }
  assert.equal(uses(s, "what = 'code'").length, 0);
}));

test('R-1283: a call that is not a 6-digit code for an id is refused before anything is read', quiet(async () => {
  const s = reviewSetup();
  const id = await reviewId(s);
  for (const [i, c] of [['x', REVIEW_CODE], [undefined, REVIEW_CODE], [id, '12345'], [id, '1234567'], [id, '13579a'], [id, undefined]]) {
    assert.deepEqual(await sendCode(s, i, c), { status: 400, body: { error: 'BAD_REQUEST' } });
  }
  assert.equal((await call(s, '/api/phone-code/inbound/review')).status, 405);
  assert.equal(uses(s, "what = 'code'").length, 0);
}));

test('R-1283: the right code gives one member proof for the review number, and no "message arrived"', quiet(async () => {
  const s = reviewSetup();
  const id = await reviewId(s);
  assert.deepEqual(await sendCode(s, id, REVIEW_CODE, { now: T0 + 1000 }), { status: 200, body: { ok: true } });
  assert.equal((await rowOf(s, id)).verified_at, null);
  assert.deepEqual(uses(s, "what = 'code'").map((r) => r.ok), [1]);
  // The answer was lost: the same tap again is right, and is no second use.
  assert.deepEqual(await sendCode(s, id, REVIEW_CODE, { now: T0 + 2000 }), { status: 200, body: { ok: true } });
  assert.equal(uses(s, "what = 'code'").length, 1);
  const got = await statusOf(s, id, { now: T0 + 3000 });
  assert.equal(got.body.state, 'verified');
  assert.deepEqual(got.body.proof.split('.').slice(0, 3), ['v1', 'member', REVIEW]);
  // R-1325: the first answer can get lost, so the same proof comes once more for 2 minutes, and then no more.
  assert.equal((await statusOf(s, id, { now: T0 + 4000 })).body.proof, got.body.proof);
  assert.ok(!('proof' in (await statusOf(s, id, { now: T0 + 3001 + AGAIN_MS })).body));
}));

test('R-1283: a review try has no time of a message, so the 17 minutes of its number count from the end of the try', quiet(async () => {
  const s = reviewSetup();
  const late = await reviewId(s);
  await sendCode(s, late, REVIEW_CODE, { now: T0 + 1000 });
  const ends = Number((await rowOf(s, late)).expires_at);
  assert.equal(await emptyGivenProofs(s.WEB, ends + KEEP_MS), 0, 'the job must not take the number of a tester who comes back');
  assert.ok((await statusOf(s, late, { now: ends + KEEP_MS })).body.proof);
  const never = await reviewId(s, { now: T0 + 2000 });
  await sendCode(s, never, REVIEW_CODE, { now: T0 + 3000 });
  assert.equal(await emptyGivenProofs(s.WEB, Number((await rowOf(s, never)).expires_at) + KEEP_MS + 1), 1, 'a try that nobody asked about goes');
  assert.equal((await rowOf(s, never)).sender_box, null);
}));

test('R-1283: five wrong codes end the try, never as "a different number"; an ended or old try takes no code', quiet(async () => {
  const s = reviewSetup();
  const id = await reviewId(s);
  for (const left of [4, 3, 2, 1, 0]) {
    assert.deepEqual(await sendCode(s, id, WRONG), { status: 400, body: { error: 'WRONG_CODE', triesLeft: left } });
    assert.equal((await statusOf(s, id)).body.state, left ? 'waiting' : 'too_many');
  }
  assert.deepEqual(await sendCode(s, id, REVIEW_CODE), { status: 400, body: { error: 'NOT_REVIEW' } });
  const old = await reviewId(s, { now: T0 + 1000 });
  assert.deepEqual(await sendCode(s, old, REVIEW_CODE, { now: T0 + 11 * MINUTE }), { status: 400, body: { error: 'NOT_REVIEW' } });
  assert.equal(uses(s, "what = 'code'").length, 5);
}));

test('R-1283: at the limit of the setting it pauses, also for the right code; right codes never count', quiet(async () => {
  const s = reviewSetup();
  for (let i = 0; i < 3; i++) assert.equal((await sendCode(s, await reviewId(s), REVIEW_CODE)).status, 200);
  for (let row = 0; row < PER_DAY / 5; row++) {
    const ip = `10.0.7.${row}`;
    const id = await reviewId(s, { ip });
    for (let i = 0; i < 5; i++) assert.equal((await sendCode(s, id, WRONG, { ip })).body.error, 'WRONG_CODE');
  }
  const id = await reviewId(s, { ip: '10.0.8.1', now: T0 + MINUTE });
  assert.deepEqual(await sendCode(s, id, REVIEW_CODE, { ip: '10.0.8.1', now: T0 + MINUTE }), { status: 429, body: { error: 'LOCKED' } });
  assert.equal((await rowOf(s, id)).state, 'waiting');
  assert.equal(uses(s, "what = 'code' AND ok = 0").length, PER_DAY);
  const later = T0 + DAY_MS + MINUTE;
  assert.deepEqual(await sendCode(s, await reviewId(s, { now: later }), REVIEW_CODE, { now: later }), { status: 200, body: { ok: true } });
}));

test('R-1283: no log row, no code: a database fault refuses the right code too, and other numbers go on', quiet(async () => {
  const faults = [
    (s) => s.WEB.sqlite.exec('DROP TABLE review_number_uses'),
    (s) => breakSql(s, /review_number_uses/),
  ];
  for (const fault of faults) {
    const s = reviewSetup();
    const id = await reviewId(s);
    fault(s);
    assert.deepEqual(await sendCode(s, id, REVIEW_CODE), { status: 503, body: { error: 'TRY_AGAIN' } });
    assert.equal((await rowOf(s, id)).state, 'waiting');
    assert.ok(!('proof' in (await statusOf(s, id)).body));
    assert.deepEqual(await startFor(s, REVIEW, 'member', { ip: '10.0.0.9' }), { status: 503, body: { error: 'NOT_AVAILABLE' } });
    assert.equal((await startFor(s, NORMAL, 'member')).status, 200);
  }
}));

test('R-1283: a fault after the guess was counted keeps it counted, and gives no proof', quiet(async () => {
  for (const code of [REVIEW_CODE, WRONG]) {
    const s = reviewSetup();
    const id = await reviewId(s);
    breakSql(s, /^UPDATE phone_inbound/);
    assert.deepEqual(await sendCode(s, id, code), { status: 503, body: { error: 'TRY_AGAIN' } });
    assert.equal((await rowOf(s, id)).state, 'waiting');
    assert.deepEqual(uses(s, "what = 'code'").map((r) => r.ok), [0]);
  }
}));

test('R-1283: no log line and no row holds the code, the number or the address', async () => {
  const saved = [console.log, console.warn, console.error];
  const lines = [];
  console.log = console.warn = console.error = (...a) => lines.push(a.map(String).join(' '));
  const s = reviewSetup();
  try {
    const id = await reviewId(s, { ip: '10.0.9.9' });
    await sendCode(s, id, WRONG, { ip: '10.0.9.9' });
    await sendCode(s, id, REVIEW_CODE, { ip: '10.0.9.9' });
    await statusOf(s, id);
    s.WEB.sqlite.prepare("UPDATE review_number_uses SET ok = 0 WHERE what = 'code'").run();
    const add = s.WEB.sqlite.prepare("INSERT INTO review_number_uses (at, what, ok) VALUES (?, 'code', 0)");
    for (let i = 0; i < PER_DAY; i++) add.run(T0);
    assert.equal((await sendCode(s, await reviewId(s), WRONG)).body.error, 'LOCKED');
  } finally {
    [console.log, console.warn, console.error] = saved;
  }
  const said = lines.filter((l) => l.startsWith('[review-number]'));
  for (const want of ['start', 'code ok=0', 'code ok=1', 'LOCKED']) assert.ok(said.includes(`[review-number] ${want}`), want);
  const kept = JSON.stringify(uses(s));
  for (const secret of [WRONG, REVIEW_CODE, REVIEW, '10.0.9.9']) {
    assert.ok(!lines.join('\n').includes(secret), 'a log line holds it');
    assert.ok(!kept.includes(secret), 'a row holds it');
  }
  assert.deepEqual(Object.keys(uses(s)[0]), ['at', 'what', 'ok', 'ip_key']);
});

test('R-1283: the limit is a whole number from 1 to 100', () => {
  for (const n of [1, 9, 10, 99, 100]) assert.equal(reviewLimit({ REVIEW_WRONG_PER_DAY: String(n) }), n);
  for (const bad of [undefined, null, '', '0', '101', '05', '1 0']) assert.equal(reviewLimit({ REVIEW_WRONG_PER_DAY: bad }), null);
});

test('R-1283: the log is kept 1 year', quiet(async () => {
  const { WEB } = setup();
  const add = WEB.sqlite.prepare("INSERT INTO review_number_uses (at, what, ok) VALUES (?, 'start', 1)");
  add.run(T0 - 366 * DAY_MS);
  add.run(T0 - 364 * DAY_MS);
  assert.equal(await deleteOldReviewUses(WEB, T0), 1);
  assert.deepEqual(uses({ WEB }).map((r) => r.at), [T0 - 364 * DAY_MS]);
}));

test('R-1283: worker.js cleans the log each night', async () => {
  const { readFileSync } = await import('node:fs');
  const worker = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  assert.match(worker.slice(worker.indexOf('async scheduled(')), /deleteOldReviewUses\(env\.WEB\)\.then\(/);
});
