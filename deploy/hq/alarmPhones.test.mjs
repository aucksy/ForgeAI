// node --test deploy/hq/alarmPhones.test.mjs. R-1238 (F596): HQ rings the owner's own devices, also when HQ is closed.
// The push companies, the email sender and the store are stand-ins; the encryption is the real one (webpush.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import vm from 'node:vm';

import { addPhone, forgetPhones, MAIL_WAITS_KEY, PHONE_KEYS, PHONES_MAX, popUp, readPhone, sendWaitingMail, tellOwner } from './alarmPhones.js';
import { forgetSignedOutAt, SIGNED_OUT_KEY } from './auth.js';
import { b64u } from './webpush.js';

const NOW = Date.UTC(2026, 11, 24, 3);
mock.timers.enable({ apis: ['Date'], now: NOW }); // the code under test sees the same day as the tests (TF-097)
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const VAPID = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
const browserKey = async () => b64u(new Uint8Array(await crypto.subtle.exportKey('raw', (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])).publicKey)));
const phone = async (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: await browserKey(), auth: 'BTBZMqHH6r4Tts7J_aSIgg' });

const SIGNED = Date.UTC(2026, 11, 23) / 1000; // the HQ sign-in of the devices
function world({ list, mail = async () => {}, answer = () => 201, key = VAPID } = {}) {
  forgetSignedOutAt();
  const kv = new Map((list ?? []).map((p, i) => [PHONE_KEYS + p.endpoint.split('/').pop(), JSON.stringify({ signedAt: SIGNED, seen: NOW - i, ...p })]));
  const w = { kv, puts: 0, mails: [], rings: [], ttl: [] };
  w.env = {
    VAPID_PRIVATE_JWK: key,
    ALARM_MAIL: { send: async (m) => { await mail(m); w.mails.push(m); } },
    BACKUP: {
      get: async (k) => (kv.has(k) ? JSON.parse(kv.get(k)) : null),
      list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })) }),
      put: async (k, v) => { w.puts += 1; kv.set(k, v); },
      delete: async (k) => void kv.delete(k),
    },
  };
  w.deps = { now: NOW, signedAt: SIGNED, fetchImpl: async (url, init) => { w.rings.push(String(url)); w.ttl.push(init.headers.TTL); const s = answer(String(url)); if (s instanceof Error) throw s; return new Response(null, { status: s }); } };
  w.saved = () => [...kv.keys()].filter((k) => k.startsWith(PHONE_KEYS)).map((k) => JSON.parse(kv.get(k)).endpoint.split('/').pop()).sort();
  return w;
}
async function quiet(fn) {
  const keep = [console.log, console.warn, console.error];
  const lines = [];
  console.log = console.warn = console.error = (...a) => lines.push(a.join(' '));
  try {
    return { out: await fn(), lines };
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
}
const WORDS = { subject: 'MettleUp is down: the website', text: 'Since 8 am this does not answer.\n\nOpen HQ' };

test('an alarm goes to the email and to each saved device', async () => {
  const w = world({ list: [await phone('a'), await phone('b')] });
  const { out } = await quiet(() => tellOwner(w.env, WORDS, w.deps));
  assert.equal(out, true);
  assert.equal(w.mails.length, 1);
  assert.deepEqual(w.rings.map((u) => u.slice(-1)).sort(), ['a', 'b']);
  assert.equal(w.puts, 0, 'nothing is written on a normal alarm');
  assert.deepEqual(w.ttl, ['86400', '86400'], 'a phone that is off for the night still gets it');
});

test('the email is refused: the phone rings one time, and the email goes out at a later check', async () => {
  let refused = true;
  const w = world({ list: [await phone('a')], mail: async () => { if (refused) throw new Error('421'); } });
  assert.equal((await quiet(() => tellOwner(w.env, WORDS, w.deps))).out, true);
  await quiet(() => tellOwner(w.env, { subject: 'Second', text: 'B' }, w.deps));
  assert.equal(w.rings.length, 2);
  const at = w.deps.now;
  await quiet(() => sendWaitingMail(w.env, at + 10 * 60_000));
  assert.equal(JSON.parse(w.kv.get(MAIL_WAITS_KEY)).length, 2, 'still refused: both wait');
  refused = false;
  await quiet(() => sendWaitingMail(w.env, at + 20 * 60_000));
  assert.deepEqual(w.mails.map((m) => m.subject), [WORDS.subject, 'Second']);
  assert.equal(w.kv.has(MAIL_WAITS_KEY), false);
  await quiet(() => sendWaitingMail(w.env, at + 30 * 60_000));
  assert.deepEqual([w.mails.length, w.rings.length], [2, 2], 'each one time only');
});

test('a refused email that is a day old is dropped; one that cannot be kept lets the alarm come again', async () => {
  const w = world({ list: [await phone('a')], mail: async () => { throw new Error('421'); } });
  await quiet(() => tellOwner(w.env, WORDS, w.deps));
  await quiet(() => sendWaitingMail(w.env, w.deps.now + 25 * 60 * 60_000));
  assert.equal(w.kv.has(MAIL_WAITS_KEY), false);
  w.env.BACKUP.put = async () => { throw new Error('KV'); };
  assert.equal((await quiet(() => tellOwner(w.env, WORDS, w.deps))).out, false);
});

test('a quiet alarm is the email alone', async () => {
  const w = world({ list: [await phone('a')] });
  assert.equal((await quiet(() => tellOwner(w.env, WORDS, { ...w.deps, quiet: true }))).out, true);
  assert.deepEqual([w.mails.length, w.rings.length], [1, 0]);
});

test('both fail: not told, so the alarm comes again; a push company that fails keeps the device on the list', async () => {
  for (const answer of [() => 500, () => new Error('no answer')]) {
    const w = world({ list: [await phone('a')], answer, mail: async () => { throw new Error('421'); } });
    const { out } = await quiet(() => tellOwner(w.env, WORDS, w.deps));
    assert.equal(out, false);
    assert.deepEqual(w.saved(), ['a']);
  }
});

test('still works: no device saved, no store, or no key: the email decides alone, as before', async () => {
  const none = world();
  assert.equal((await quiet(() => tellOwner(none.env, WORDS, none.deps))).out, true);
  assert.equal(none.rings.length, 0);
  assert.equal((await quiet(() => tellOwner({ ALARM_MAIL: none.env.ALARM_MAIL }, WORDS, none.deps))).out, true);
  const keyless = world({ list: [await phone('a')], key: '' });
  const { out, lines } = await quiet(() => tellOwner(keyless.env, WORDS, keyless.deps));
  assert.equal(out, true);
  assert.equal(keyless.rings.length, 0);
  assert.ok(lines.some((l) => l.includes('VAPID_PRIVATE_JWK is not set')));
  const broken = world();
  broken.env.BACKUP.list = async () => { throw new Error('KV'); };
  assert.equal((await quiet(() => tellOwner(broken.env, WORDS, broken.deps))).out, true);
});

test('a device that removed HQ (410) leaves the list; the other one stays', async () => {
  const w = world({ list: [await phone('gone'), await phone('b')], answer: (u) => (u.endsWith('gone') ? 410 : 201) });
  await quiet(() => tellOwner(w.env, WORDS, w.deps));
  assert.deepEqual(w.saved(), ['b']);
});

test('a new device is saved and rings at once; the same one again writes and rings nothing; the newest 3 stay', async () => {
  const w = world();
  const a = await phone('a');
  assert.deepEqual((await quiet(() => addPhone(w.env, a, w.deps))).out, { isNew: true, rang: true });
  assert.equal(w.rings.length, 1);
  assert.deepEqual((await quiet(() => addPhone(w.env, a, w.deps))).out, { isNew: false, rang: true });
  assert.deepEqual([w.rings.length, w.puts], [1, 1]);
  // The devices used last stay: 'a' was opened again after 'b' joined, so 'b' makes room for 'd'.
  const DAY = 24 * 60 * 60_000;
  const later = (days) => ({ ...w.deps, now: w.deps.now + days * DAY });
  await quiet(async () => addPhone(w.env, await phone('b'), later(1)));
  await quiet(() => addPhone(w.env, a, later(2)));
  assert.equal(w.puts, 3, 'one write a day to say that it is in use');
  for (const [n, day] of [['c', 3], ['d', 4]]) await quiet(async () => addPhone(w.env, await phone(n), later(day)));
  assert.equal(PHONES_MAX, 3);
  assert.deepEqual(w.saved(), ['a', 'c', 'd']);
  // The browser made new keys for the same address: the row is replaced, not doubled.
  await quiet(async () => addPhone(w.env, await phone('c'), later(5)));
  assert.deepEqual(w.saved(), ['a', 'c', 'd']);
});

test('a new device that cannot ring is told so and is not saved: the next try rings again', async () => {
  for (const status of [500, 410]) {
    let now = status;
    const w = world({ answer: () => now });
    const a = await phone('a');
    assert.deepEqual((await quiet(() => addPhone(w.env, a, w.deps))).out, { isNew: true, rang: false });
    assert.deepEqual(w.saved(), []);
    now = 201;
    assert.deepEqual((await quiet(() => addPhone(w.env, a, w.deps))).out, { isNew: true, rang: true });
    assert.deepEqual([w.saved(), w.rings.length], [['a'], 2]);
  }
});

test('two devices that join at the same time both stay', async () => {
  const w = world();
  const [a, b] = [await phone('a'), await phone('b')];
  await quiet(() => Promise.all([addPhone(w.env, a, w.deps), addPhone(w.env, b, w.deps)]));
  assert.deepEqual(w.saved(), ['a', 'b']);
});

test('"Sign out of all devices" forgets every device', async () => {
  const w = world({ list: [await phone('a')] });
  await forgetPhones(w.env);
  assert.deepEqual(w.saved(), []);
});

test('a lost phone that is on the list again with its old sign-in never rings; a new sign-in does', async () => {
  const w = world();
  const a = await phone('a');
  w.kv.set(SIGNED_OUT_KEY, String(SIGNED + 60));
  await quiet(() => addPhone(w.env, a, w.deps)); // its old sign-in still worked in another place for a minute
  w.rings.length = 0;
  await quiet(() => tellOwner(w.env, WORDS, w.deps));
  assert.equal(w.rings.length, 0);
  assert.deepEqual((await quiet(() => addPhone(w.env, a, { ...w.deps, signedAt: SIGNED + 100 }))).out, { isNew: true, rang: true });
  await quiet(() => tellOwner(w.env, WORDS, w.deps));
  assert.equal(w.rings.length, 2);
});

test('only a real browser subscription is taken: a push company of the list, keys of the right length', async () => {
  const good = await phone('a');
  assert.deepEqual(readPhone({ ...good, more: 1 }), good);
  for (const bad of [null, {}, { ...good, endpoint: 'https://evil.example/x' }, { ...good, endpoint: 'http://fcm.googleapis.com/x' }, { ...good, endpoint: `https://fcm.googleapis.com/${'x'.repeat(1000)}` }, { ...good, p256dh: 'short' }, { ...good, auth: undefined }]) {
    assert.equal(readPhone(bad), null);
  }
});

test('the pop-up: the subject, the first part of the email, never too long; "needs you" has the tag of the open page', () => {
  assert.deepEqual(popUp(WORDS), { title: WORDS.subject, body: 'Since 8 am this does not answer.', tag: 'hq-MettleUp is down: the website' });
  assert.equal(popUp({ subject: 'S', text: 'x'.repeat(500) }).body.length, 240);
  assert.equal(popUp(WORDS, 'hq-needs').tag, 'hq-needs');
  assert.ok(readFileSync(new URL('../../apps/hq/public/app.js', import.meta.url), 'utf8').includes("tag: 'hq-needs'"));
});

// ------------------------------------------------------------------ the service worker of HQ, as it stands

function worker(windows = []) {
  const on = {};
  const shown = [];
  const opened = [];
  const self = {
    addEventListener: (type, fn) => { on[type] = fn; },
    registration: { showNotification: async (title, o) => void shown.push({ title, ...o }) },
    clients: { matchAll: async () => windows, openWindow: async (u) => void opened.push(u) },
  };
  vm.runInNewContext(readFileSync(new URL('../../apps/hq/public/sw.js', import.meta.url), 'utf8'), { self, URL, console: { warn() {} } });
  const run = async (type, event) => {
    let job;
    on[type]({ ...event, waitUntil: (p) => { job = p; } });
    await job;
  };
  return { run, shown, opened };
}

test('HQ closed: the pop-up shows the alarm; an alarm that cannot be read still shows a line', async () => {
  const w = worker();
  await w.run('push', { data: { json: () => ({ title: 'T', body: 'B', tag: 'x' }) } });
  await w.run('push', { data: { json: () => { throw new Error('bad'); } } });
  await w.run('push', { data: null });
  assert.deepEqual(w.shown.map((s) => [s.title, s.body, s.tag]), [['T', 'B', 'x'], ['MettleUp HQ: needs you', 'Open HQ to see it.', 'hq-needs'], ['MettleUp HQ: needs you', 'Open HQ to see it.', 'hq-needs']]);
  assert.ok(w.shown.every((s) => s.renotify === true), 'a second alarm in the place of an unread one sounds again');
});

test('a tap opens "Needs you": in the open window, or in a new one', async () => {
  let closed = 0;
  const event = { notification: { close: () => { closed += 1; } } };
  const none = worker();
  await none.run('notificationclick', event);
  assert.deepEqual(none.opened, ['/#needs']);
  const went = [];
  const HQ = 'https://hq.test/#leads';
  const signIn = { url: 'https://hq.test/signed-out', focus: async () => void went.push('wrong window'), postMessage() {} };
  const open = worker([signIn, { url: HQ, focus: async () => void went.push('focus'), postMessage: (m) => void went.push(m.open) }]);
  await open.run('notificationclick', event);
  await open.run('notificationclick', { notification: { close() {}, data: { href: '#payments' } } });
  assert.deepEqual([went, open.opened, closed], [['focus', '#needs', 'focus', '#payments'], [], 2]);
  const dead = worker([{ url: HQ, focus: async () => { throw new Error('gone'); }, postMessage() {} }]);
  await dead.run('notificationclick', event);
  assert.deepEqual(dead.opened, ['/#needs']);
});
