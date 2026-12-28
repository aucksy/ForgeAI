// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). F444: gym pop-ups reach iPhones through Apple (apns.js).
// Apple is a stand-in: nothing leaves this machine. The key is a P-256 key made here, never a real one.
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { test, beforeEach, mock } from 'node:test';

import { APNS_TEAM, APNS_TOPIC, apnsToken, forgetApnsToken, isApnsAddress, sendApns, toApns } from './apns.js';
import { fcmHelpReplyMessage, fcmMessage, fcmNoteMessage } from './push.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const P8 = privateKey.export({ type: 'pkcs8', format: 'pem' });
const ENV = { APNS_KEY_P8: P8, APNS_KEY_ID: 'ABCDE12345' };
const IPHONE = 'a'.repeat(64);
/** A fixed clock for every call (the fixed-dates guard: never the real clock next to a fixed date). */
const NOW = Date.UTC(2026, 11, 21, 10, 0, 0);
// The code's own default clock (Date.now) is frozen at NOW too, so no call reads the real clock.
mock.timers.enable({ apis: ['Date'], now: NOW });
const ANDROID = 'fcm-token:APA91b' + 'x'.repeat(140);
const PAGE = { jobId: 'j1', kind: 'message', refId: '11111111-1111-1111-1111-111111111111', gymId: 'g1', gymName: 'Iron Den', title: 'Closed on Sunday', body: 'Diwali' };

beforeEach(() => forgetApnsToken());

function b64urlDecode(s) {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/** A stand-in for Apple: answers in turn from `answers` ({status, reason}); records each call. */
function fakeApple(answers = [{ status: 200 }]) {
  const calls = [];
  let i = 0;
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init, payload: JSON.parse(init.body) });
    const a = answers[Math.min(i, answers.length - 1)];
    i += 1;
    const body = a.reason ? JSON.stringify({ reason: a.reason }) : '';
    return new Response(body, { status: a.status, headers: { 'apns-id': 'X' } });
  };
  return { fetchImpl, calls };
}

test('an Apple address is 64 to 200 hex characters, whole bytes; a Google address is not', () => {
  assert.equal(isApnsAddress(IPHONE), true);
  assert.equal(isApnsAddress('0123456789ABCDEF'.repeat(4)), true);
  assert.equal(isApnsAddress(ANDROID), false);
  assert.equal(isApnsAddress('a'.repeat(63)), false);
  assert.equal(isApnsAddress('a'.repeat(65)), false);
  assert.equal(isApnsAddress('0f'.repeat(80)), true);
  assert.equal(isApnsAddress('0f'.repeat(100)), true);
  assert.equal(isApnsAddress('0f'.repeat(101)), false);
  assert.equal(isApnsAddress(null), false);
});

test("Apple's token is ES256 with kid and team, iat on a 40-minute step, and verifies with the public key", async () => {
  const now = Date.UTC(2026, 11, 21, 10, 7, 13);
  const jwt = await apnsToken(ENV, now);
  const [h, c, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(b64urlDecode(h)), { alg: 'ES256', kid: 'ABCDE12345' });
  const claims = JSON.parse(b64urlDecode(c));
  assert.equal(claims.iss, APNS_TEAM);
  assert.equal(claims.iat, Math.floor(now / 1000 / 2400) * 2400);
  const sig = b64urlDecode(s);
  assert.equal(sig.length, 64, 'JWT needs the raw r||s form');
  const ok = createVerify('SHA256').update(`${h}.${c}`).verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, sig);
  assert.equal(ok, true);
});

test("Apple's token is kept in its 40-minute step and made again in the next one", async () => {
  const t0 = Date.UTC(2026, 11, 21, 10, 0, 0);
  const a = await apnsToken(ENV, t0 + 1000);
  assert.equal(await apnsToken(ENV, t0 + 30 * 60 * 1000), a);
  const b = await apnsToken(ENV, t0 + 41 * 60 * 1000);
  assert.notEqual(b, a);
});

test('six phones that ask at the same time share one token', async () => {
  const all = await Promise.all(Array.from({ length: 6 }, () => apnsToken(ENV, NOW)));
  assert.equal(new Set(all).size, 1);
  const { fetchImpl, calls } = fakeApple([{ status: 200 }]);
  const run = {};
  await Promise.all(Array.from({ length: 6 }, () => sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run })));
  assert.deepEqual([...new Set(calls.map((c) => c.init.headers.authorization))], [`bearer ${all[0]}`]);
});

test('a new token after a refusal carries the time now, and is the one kept', async () => {
  const now = Date.UTC(2026, 11, 21, 10, 7, 13);
  const old = await apnsToken(ENV, now);
  const next = await apnsToken(ENV, now, { fresh: true });
  assert.equal(JSON.parse(b64urlDecode(next.split('.')[1])).iat, Math.floor(now / 1000));
  assert.notEqual(next, old);
  assert.equal(await apnsToken(ENV, now), next);
});

test('no key or no key id: no token', async () => {
  assert.equal(await apnsToken({ APNS_KEY_ID: 'ABCDE12345' }, NOW), null);
  assert.equal(await apnsToken({ APNS_KEY_P8: P8 }, NOW), null);
  assert.equal(await apnsToken({ APNS_KEY_P8: 'not a key', APNS_KEY_ID: 'ABCDE12345' }, NOW), null);
});

test('toApns keeps the title, the line, the tag (cut to 64 bytes) and the body dictionary', () => {
  const now = Date.UTC(2026, 11, 21, 10, 0, 0);
  const m = fcmMessage({ ...PAGE, refId: 'r'.repeat(80) }, IPHONE);
  const { payload, headers } = toApns(m, now);
  assert.equal(payload.aps.alert.title, 'Iron Den');
  assert.equal(payload.aps.alert.body, 'Closed on Sunday');
  assert.equal(payload.aps.sound, 'default');
  assert.equal(payload.aps['thread-id'], 'g1');
  assert.equal(payload.aps.badge, undefined, 'no app badge');
  assert.equal(payload.body.route, '/shop/inbox');
  assert.equal(payload.body.kind, 'gym-message');
  assert.equal(payload.body.push, 'message');
  assert.equal(payload.body.noticeId, 'r'.repeat(80));
  assert.equal(payload.body.gymId, 'g1');
  assert.equal(headers['apns-topic'], APNS_TOPIC);
  assert.equal(headers['apns-push-type'], 'alert');
  assert.equal(headers['apns-priority'], '10');
  assert.equal(headers['apns-expiration'], String(now / 1000 + 21600));
  assert.ok(new TextEncoder().encode(headers['apns-collapse-id']).length <= 64);
  assert.ok(m.message.data.tag.startsWith(headers['apns-collapse-id']));
});

test('toApns: a member note keeps its own page and kind; a help reply has no gym and lives a day', () => {
  const now = Date.UTC(2026, 11, 21, 10, 0, 0);
  const note = toApns(fcmNoteMessage({ noteId: 'n1', gymId: 'g1', gymName: 'Iron Den', kind: 'gym_reply', route: '/shop/talk', line: 'Iron Den replied: see you' }, IPHONE), now);
  assert.equal(note.payload.body.route, '/shop/talk');
  assert.equal(note.payload.body.push, 'gym_reply');
  assert.equal(note.payload.body.noteId, 'n1');
  const help = toApns(fcmHelpReplyMessage(7, IPHONE), now);
  assert.equal(help.payload.aps.alert.title, 'MettleUp');
  assert.equal(help.payload.aps['thread-id'], 'mettleup');
  assert.equal(help.payload.body.route, '/settings/feedback');
  assert.equal(help.headers['apns-expiration'], String(now / 1000 + 86400));
});

test('sendApns: 200 is sent, to production by default, with the bearer token and the address in the path', async () => {
  const { fetchImpl, calls } = fakeApple([{ status: 200 }]);
  const r = await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl });
  assert.deepEqual(r, { ok: true, calls: 1 });
  assert.equal(calls[0].url, `https://api.push.apple.com/3/device/${IPHONE}`);
  assert.match(calls[0].init.headers.authorization, /^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  assert.equal(calls[0].init.method, 'POST');
});

test('sendApns: APNS_HOST picks the sandbox', async () => {
  const { fetchImpl, calls } = fakeApple([{ status: 200 }]);
  await sendApns({ ...ENV, APNS_HOST: 'api.sandbox.push.apple.com' }, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl });
  assert.equal(calls[0].url, `https://api.sandbox.push.apple.com/3/device/${IPHONE}`);
});

test('sendApns: 410 and the dead-address 400s are dead; another 400 is a failure, never dead', async () => {
  for (const a of [{ status: 410, reason: 'Unregistered' }, { status: 400, reason: 'BadDeviceToken' }, { status: 400, reason: 'Unregistered' }, { status: 400, reason: 'DeviceTokenNotForTopic' }]) {
    const { fetchImpl } = fakeApple([a]);
    assert.deepEqual(await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl }), { dead: true, calls: 1 }, JSON.stringify(a));
  }
  const { fetchImpl } = fakeApple([{ status: 400, reason: 'BadCollapseId' }]);
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    assert.deepEqual(await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl }), { failed: true, status: 400, reason: 'BadCollapseId', calls: 1 });
  } finally {
    console.warn = warn;
  }
});

test('sendApns: a token 403 makes one new token and tries once more', async () => {
  const { fetchImpl, calls } = fakeApple([{ status: 403, reason: 'ExpiredProviderToken' }, { status: 200 }]);
  const r = await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl });
  assert.deepEqual(r, { ok: true, calls: 2 });
  assert.equal(calls.length, 2);
});

test('sendApns: a second token 403 fails, and the run stops sending to Apple (R8)', async () => {
  const lines = [];
  const warn = console.warn;
  console.warn = (...a) => lines.push(a.join(' '));
  try {
    const run = {};
    const { fetchImpl, calls } = fakeApple([{ status: 403, reason: 'InvalidProviderToken' }]);
    const r = await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run });
    assert.deepEqual(r, { failed: true, status: 403, reason: 'InvalidProviderToken', calls: 2 });
    assert.equal(run.appleStopped, true);
    const again = await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run });
    assert.deepEqual(again, { failed: true, status: 0, reason: 'stopped', calls: 0 });
    assert.equal(calls.length, 2, 'no call after the stop');
  } finally {
    console.warn = warn;
  }
  assert.ok(lines.some((l) => l.includes('[push] apple 403 InvalidProviderToken')));
});

test('sendApns: 429 and 5xx fail this run (lost and logged), no retry', async () => {
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    for (const a of [{ status: 429, reason: 'TooManyRequests' }, { status: 503, reason: 'ServiceUnavailable' }]) {
      const { fetchImpl, calls } = fakeApple([a]);
      assert.deepEqual(await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl }), { failed: true, status: a.status, reason: a.reason, calls: 1 });
      assert.equal(calls.length, 1);
    }
  } finally {
    console.warn = warn;
  }
});

test('sendApns: no key on the server: nothing is sent, one calm line, skipped', async () => {
  const { fetchImpl, calls } = fakeApple();
  const lines = [];
  const warn = console.warn;
  console.warn = (...a) => lines.push(a.join(' '));
  try {
    const run = {};
    assert.deepEqual(await sendApns({}, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run }), { skipped: true, calls: 0 });
    assert.deepEqual(await sendApns({}, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run }), { skipped: true, calls: 0 });
  } finally {
    console.warn = warn;
  }
  assert.equal(calls.length, 0);
  assert.equal(lines.filter((l) => l.includes('APNS_KEY')).length, 1, 'one line per run');
});

test('sendApns: a network error fails, never throws', async () => {
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    const r = await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl: async () => { throw new Error('reset'); } });
    assert.equal(r.failed, true);
  } finally {
    console.warn = warn;
  }
});

test('review fix: one token retry per run, not per address (the 50-call cap)', async () => {
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    const run = {};
    const { fetchImpl, calls } = fakeApple([{ status: 403, reason: 'ExpiredProviderToken' }, { status: 200 }, { status: 403, reason: 'ExpiredProviderToken' }]);
    assert.deepEqual(await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run }), { ok: true, calls: 2 });
    const second = await sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run });
    assert.equal(second.failed, true);
    assert.equal(second.calls, 1, 'no second retry in the same run');
    assert.equal(calls.length, 3);
  } finally {
    console.warn = warn;
  }
});

test('review fix NEGATIVE: BadDeviceToken from the SANDBOX host never deletes the address', async () => {
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    const { fetchImpl } = fakeApple([{ status: 400, reason: 'BadDeviceToken' }]);
    const r = await sendApns({ ...ENV, APNS_HOST: 'api.sandbox.push.apple.com' }, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl });
    assert.equal(r.dead, undefined);
    assert.equal(r.failed, true);
  } finally {
    console.warn = warn;
  }
});

test('six iPhones get the 403 together and the new token works: the run goes on for the next iPhones', async () => {
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    const old = `bearer ${await apnsToken(ENV, NOW)}`;
    // Apple refuses the old token, always, and takes the new one.
    const fetchImpl = async (_url, init) => init.headers.authorization === old
      ? new Response(JSON.stringify({ reason: 'ExpiredProviderToken' }), { status: 403 })
      : new Response('', { status: 200 });
    const run = {};
    const send = () => sendApns(ENV, IPHONE, fcmMessage(PAGE, IPHONE), { fetchImpl, run });
    const group = await Promise.all(Array.from({ length: 6 }, send));
    assert.equal(group.filter((r) => r.ok).length, 1, 'one retry a run');
    assert.equal(run.appleStopped, undefined);
    assert.deepEqual(await send(), { ok: true, calls: 1 });
  } finally {
    console.warn = warn;
  }
});
