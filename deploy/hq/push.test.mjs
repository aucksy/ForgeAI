// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). The phone pop-up sender (push.js, R-153 step 2).
// Google, Firebase and the gym server are stand-ins: nothing leaves this machine.
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { test, beforeEach } from 'node:test';

import {
  CHANNEL_ID,
  accessToken,
  fcmHelpReplyMessage,
  fcmHqMessage,
  HQ_LINE_MAX,
  fcmMessage,
  fcmNoteMessage,
  fcmOutcome,
  HELP_ROUTE,
  sendOne,
  forgetAccessToken,
  handlePushKick,
  line,
  readServiceAccount,
  resetKick,
  resetPushWarnings,
  runPush,
  signedJwt,
  SECOND_TRY_UNTIL_MS,
} from './push.js';
import { forgetApnsToken } from './apns.js';
import { BILLING_CRON, cronJob, NIGHTLY_CRON } from './worker.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' });
const SA = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: PEM, token_uri: 'https://oauth2.googleapis.com/token' };
const ENV = { FCM_SERVICE_ACCOUNT: JSON.stringify(SA), SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };

const PAGE = { jobId: 'j1', kind: 'message', refId: '11111111-1111-1111-1111-111111111111', gymId: 'g1', gymName: 'Iron Den', title: 'Closed on Sunday', body: 'Diwali', msgKind: 'closed', last: true };

beforeEach(() => {
  forgetAccessToken();
  forgetApnsToken();
  resetPushWarnings();
  resetKick();
});

/** A stand-in for fetch: Google's token, the gym server's two functions, and FCM. */
function fakeNet({ pages = [PAGE], fcm = () => ({ status: 200, body: '{"name":"x"}' }), google = { status: 200, body: { access_token: 'at-1', expires_in: 3599 } }, next = null, notes = [], direct = null, apple = () => ({ status: 200 }) } = {}) {
  const calls = { google: 0, next: [], drop: [], fcm: [], direct: [], apple: [] };
  const queue = pages.map((p) => ({ ...p }));
  const noteQueue = notes.map((p) => ({ ...p }));
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('https://oauth2.googleapis.com/')) {
      calls.google += 1;
      return new Response(JSON.stringify(google.body), { status: google.status });
    }
    if (u === 'https://db.test/rest/v1/rpc/hq_push_next') {
      assert.equal(init.headers.apikey, 'hq-key');
      calls.next.push(JSON.parse(init.body));
      if (next) return next(JSON.parse(init.body).p_max);
      const p = queue.shift();
      return new Response(p ? JSON.stringify(p) : 'null', { status: 200 });
    }
    if (u === 'https://db.test/rest/v1/rpc/hq_push_direct_next') {
      calls.direct.push(JSON.parse(init.body));
      if (direct) return direct(JSON.parse(init.body).p_max);
      return new Response(JSON.stringify(noteQueue.shift() || { notes: [] }), { status: 200 });
    }
    if (u === 'https://db.test/rest/v1/rpc/hq_push_drop') {
      calls.drop.push(JSON.parse(init.body).p_tokens);
      return new Response('1', { status: 200 });
    }
    if (u.startsWith('https://fcm.googleapis.com/v1/projects/forgeai-d7eea/messages:send')) {
      assert.equal(init.headers.Authorization, 'Bearer at-1');
      const msg = JSON.parse(init.body);
      calls.fcm.push(msg);
      const r = fcm(msg.message.token);
      return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status });
    }
    if (u.startsWith('https://api.push.apple.com/3/device/')) {
      const address = u.slice('https://api.push.apple.com/3/device/'.length);
      calls.apple.push({ address, payload: JSON.parse(init.body), headers: init.headers });
      const r = apple(address);
      return new Response(r.reason ? JSON.stringify({ reason: r.reason }) : '', { status: r.status });
    }
    throw new Error(`unexpected call ${u}`);
  };
  return { fetchImpl, calls };
}

test('readServiceAccount takes a real key file and refuses anything else', () => {
  assert.equal(readServiceAccount(JSON.stringify(SA)).project, 'forgeai-d7eea');
  assert.equal(readServiceAccount(''), null);
  assert.equal(readServiceAccount('not json'), null);
  assert.equal(readServiceAccount(JSON.stringify({ ...SA, private_key: 'x' })), null);
  assert.equal(readServiceAccount(JSON.stringify({ ...SA, client_email: 'nobody' })), null);
});

test('the JWT is RS256, for the FCM scope, and verifies with the public key', async () => {
  const sa = readServiceAccount(JSON.stringify(SA));
  const jwt = await signedJwt(sa, 1_800_000_000);
  const [h, c, s] = jwt.split('.');
  const dec = (x) => JSON.parse(Buffer.from(x, 'base64url').toString());
  assert.deepEqual(dec(h), { alg: 'RS256', typ: 'JWT' });
  assert.deepEqual(dec(c), { iss: SA.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: SA.token_uri, iat: 1_800_000_000, exp: 1_800_003_600 });
  const v = createVerify('RSA-SHA256');
  v.update(`${h}.${c}`);
  assert.ok(v.verify(publicKey, Buffer.from(s, 'base64url')));
});

test('the access token is kept about 55 minutes, then fetched again', async () => {
  const sa = readServiceAccount(JSON.stringify(SA));
  const { fetchImpl, calls } = fakeNet();
  const t0 = 1_800_000_000_000;
  assert.deepEqual(await accessToken(sa, { fetchImpl, now: t0 }), { token: 'at-1', fetched: true });
  assert.deepEqual(await accessToken(sa, { fetchImpl, now: t0 + 54 * 60_000 }), { token: 'at-1', fetched: false });
  await accessToken(sa, { fetchImpl, now: t0 + 56 * 60_000 });
  assert.equal(calls.google, 2);
});

test('a message is data-only, on the gym channel, under the tag the phone check uses', () => {
  const m = fcmMessage(PAGE, 'tok-1').message;
  assert.equal(m.token, 'tok-1');
  assert.equal(m.notification, undefined);
  assert.equal(m.android.priority, 'HIGH');
  assert.equal(m.android.ttl, '21600s'); // a phone that was off for more than 6 hours gets no pop-up (F687)
  assert.equal(m.data.title, 'Iron Den');
  assert.equal(m.data.message, 'Closed on Sunday');
  assert.equal(m.data.channelId, CHANNEL_ID);
  assert.equal(m.data.tag, `gym-notice-${PAGE.refId}`);
  assert.deepEqual(JSON.parse(m.data.body), { kind: 'gym-message', route: '/shop/inbox', push: 'message', noticeId: PAGE.refId, gymId: 'g1' });
  for (const v of Object.values(m.data)) assert.equal(typeof v, 'string');
  const o = fcmMessage({ ...PAGE, kind: 'offer', title: 'Log 10 workouts, get 3 days', gymName: '' }, 't').message;
  assert.equal(o.data.title, 'Your gym');
  assert.equal(o.data.message, 'New offer: Log 10 workouts, get 3 days');
  assert.equal(o.data.tag, `gym-offer-${PAGE.refId}`);
  assert.equal(JSON.parse(o.data.body).route, '/shop');
});

test("a reply from the gym (0053) opens the Ask about your workout page and says who replied", () => {
  const page = { ...PAGE, kind: 'trainer_reply', title: 'Rohit', body: 'Keep your chest up.\nAnd push your knees out.', msgKind: 'trainer_reply' };
  const m = fcmMessage(page, 'tok-1').message;
  assert.equal(m.data.title, 'Iron Den');
  assert.equal(m.data.message, 'Rohit replied: Keep your chest up.');
  assert.equal(m.data.tag, `trainer-reply-${PAGE.refId}`);
  assert.equal(m.data.channelId, CHANNEL_ID);
  assert.deepEqual(JSON.parse(m.data.body), { kind: 'gym-message', route: '/shop/ask', push: 'reply', noticeId: PAGE.refId, gymId: 'g1' });
  for (const v of Object.values(m.data)) assert.equal(typeof v, 'string');
  assert.equal(fcmMessage({ ...page, title: '' }, 't').message.data.message, 'Your gym replied: Keep your chest up.');
  assert.equal(fcmMessage({ ...page, title: 'Your' }, 't').message.data.message, 'Your gym replied: Keep your chest up.');
  assert.equal(fcmMessage({ ...page, title: 'Your trainer' }, 't').message.data.message, 'Your gym replied: Keep your chest up.');
});

test('line keeps the first line and cuts a long one', () => {
  assert.equal(line('\n  Gym  closed \nsecond'), 'Gym closed');
  const long = line('x'.repeat(300));
  assert.equal(long.length, 120);
  assert.ok(long.endsWith('…'));
});

test('fcmOutcome: only a bad address is dead, never a bad message', () => {
  assert.equal(fcmOutcome(200, '{}'), 'sent');
  assert.equal(fcmOutcome(404, JSON.stringify({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } })), 'dead');
  assert.equal(fcmOutcome(400, JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'The registration token is not a valid FCM registration token' } })), 'dead');
  assert.equal(fcmOutcome(400, JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'Invalid JSON payload received.' } })), 'retry');
  assert.equal(fcmOutcome(403, JSON.stringify({ error: { details: [{ errorCode: 'SENDER_ID_MISMATCH' }] } })), 'dead');
  assert.equal(fcmOutcome(401, '{}'), 'auth');
  assert.equal(fcmOutcome(503, 'oops'), 'retry');
  assert.equal(fcmOutcome(429, ''), 'retry');
});

test('no secret: nothing is asked, nothing is sent, one calm log line', async () => {
  const { fetchImpl, calls } = fakeNet();
  const warn = console.warn;
  const lines = [];
  console.warn = (...a) => lines.push(a.join(' '));
  try {
    assert.deepEqual(await runPush({ ...ENV, FCM_SERVICE_ACCOUNT: '' }, { fetchImpl }), { skipped: 'no-secret' });
    assert.deepEqual(await runPush({ ...ENV, FCM_SERVICE_ACCOUNT: '' }, { fetchImpl }), { skipped: 'no-secret' });
    assert.deepEqual(await runPush({ ...ENV, FCM_SERVICE_ACCOUNT: '{"x":1}' }, { fetchImpl }), { skipped: 'bad-secret' });
  } finally {
    console.warn = warn;
  }
  assert.equal(calls.google + calls.next.length + calls.fcm.length, 0);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /FCM_SERVICE_ACCOUNT is not set/);
});

test('Google refuses the key: nothing is claimed from the gym server', async () => {
  const { fetchImpl, calls } = fakeNet({ google: { status: 400, body: { error: 'invalid_grant' } } });
  const err = console.error;
  console.error = () => undefined;
  try {
    assert.deepEqual(await runPush(ENV, { fetchImpl }), { skipped: 'google' });
  } finally {
    console.error = err;
  }
  assert.equal(calls.next.length, 0);
});

test('migration 0038 not applied: stops calmly', async () => {
  const { fetchImpl } = fakeNet({ next: () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 }) });
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    assert.deepEqual(await runPush(ENV, { fetchImpl }), { skipped: 'not-ready' });
  } finally {
    console.warn = warn;
  }
});

test('sends one message per phone, deletes dead addresses, keeps going till nothing is due', async () => {
  const pages = [
    { ...PAGE, tokens: ['a', 'b', 'gone'] },
    { ...PAGE, kind: 'offer', refId: '22222222-2222-2222-2222-222222222222', title: 'Offer', tokens: ['a'] },
  ];
  const { fetchImpl, calls } = fakeNet({
    pages,
    fcm: (t) => (t === 'gone' ? { status: 404, body: { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } } } : { status: 200, body: '{}' }),
  });
  const log = console.log;
  console.log = () => undefined;
  let out;
  try {
    out = await runPush(ENV, { fetchImpl });
  } finally {
    console.log = log;
  }
  assert.deepEqual(out, { jobs: 2, sent: 3, dead: 1, failed: 0, left: false, fresh: true });
  assert.equal(calls.fcm.length, 4);
  assert.deepEqual(calls.drop, [['gone']]);
  assert.equal(calls.next.length, 3); // two pages, then "nothing due"
  assert.equal(calls.fcm[3].message.data.tag, 'gym-offer-22222222-2222-2222-2222-222222222222');
});

test('stays inside the free plan: at most PUSH_SUBREQUESTS calls in one run', async () => {
  const many = Array.from({ length: 200 }, (_, i) => `t${i}`);
  let served = 0;
  const { fetchImpl, calls } = fakeNet({
    next: (max) => {
      const take = many.slice(served, served + max);
      served += take.length;
      return new Response(JSON.stringify({ ...PAGE, tokens: take }), { status: 200 });
    },
  });
  const log = console.log;
  console.log = () => undefined;
  let out;
  try {
    out = await runPush({ ...ENV, PUSH_SUBREQUESTS: '45' }, { fetchImpl });
  } finally {
    console.log = log;
  }
  const total = calls.google + calls.next.length + calls.drop.length + calls.fcm.length;
  assert.ok(total <= 45, `made ${total} calls`);
  assert.equal(calls.next[0].p_max, 42); // 45 - Google's token - ask - drop
  assert.equal(out.left, true);
});

test('Firebase refuses our token: the run stops and the token is fetched fresh next time', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['a', 'b'] }, { ...PAGE, tokens: ['c'] }], fcm: () => ({ status: 401, body: '{}' }) });
  const err = console.error;
  const log = console.log;
  console.error = () => undefined;
  console.log = () => undefined;
  try {
    const out = await runPush(ENV, { fetchImpl });
    assert.equal(out.failed, 2);
    assert.equal(calls.next.length, 1);
    await runPush(ENV, { fetchImpl });
  } finally {
    console.error = err;
    console.log = log;
  }
  assert.equal(calls.google, 2);
});

/**
 * POST /push/run with a clock and timers of our own. `at(ms)` moves the clock there and ends the waits that are due.
 * The access token is fetched first: signing takes real time, and a run must not still be signing when the clock moves.
 */
async function kickClock(net, fetchImpl) {
  let now = 10_000;
  await accessToken(readServiceAccount(JSON.stringify(SA)), { fetchImpl: net.fetchImpl, now });
  const waits = [];
  const timers = [];
  const deps = { now: () => now, fetchImpl, wait: (ms) => new Promise((done) => timers.push({ due: now + ms, done })) };
  const settle = async () => {
    for (let i = 0; i < 20; i += 1) await new Promise((done) => setImmediate(done));
  };
  return {
    waits,
    timers,
    settle,
    now: () => now,
    kick: async () => {
      const { status } = handlePushKick(new Request('https://hq.test/push/run', { method: 'POST' }), ENV, { waitUntil: (p) => waits.push(p) }, deps);
      await settle();
      return status;
    },
    at: async (ms) => {
      now = ms;
      for (const t of timers.filter((x) => x.due <= now)) {
        timers.splice(timers.indexOf(t), 1);
        t.done();
      }
      await settle();
    },
  };
}

test('POST /push/run answers at once and runs at most once every 3 seconds; a call in between runs when they are over', async () => {
  const runs = [];
  const net = fakeNet({ pages: [] });
  const c = await kickClock(net, (url, init) => {
    if (String(url).endsWith('/hq_push_next')) runs.push(c.now());
    return net.fetchImpl(url, init);
  });
  assert.equal(await c.kick(), 202);
  await c.at(11_000);
  assert.equal(await c.kick(), 202);
  await c.at(12_500);
  assert.equal(await c.kick(), 202);
  // Three calls in 3 seconds: one run at once, one that waits, and nothing for the third.
  assert.equal(c.waits.length, 2);
  assert.deepEqual(runs, [10_000]);
  await c.at(12_999);
  assert.deepEqual(runs, [10_000]);
  await c.at(13_000);
  assert.deepEqual(runs, [10_000, 13_000]);
  // The late run counts as a run: the next call waits for ITS 3 seconds.
  await c.at(14_000);
  assert.equal(await c.kick(), 202);
  assert.deepEqual(runs, [10_000, 13_000]);
  await c.at(16_000);
  assert.deepEqual(runs, [10_000, 13_000, 16_000]);
  await Promise.all(c.waits);
  assert.equal(c.timers.length, 0);
  assert.equal(handlePushKick(new Request('https://hq.test/push/run'), ENV, undefined).status, 404);
});

test('POST /push/run: a call while a run is still going tries once more after 3 seconds and sends the note', async () => {
  const net = fakeNet({ pages: [] });
  const waiting = []; // the notes in the database
  let hold = null; // while set, a run stands still after it has read the notes
  const c = await kickClock(net, async (url, init) => {
    if (!String(url).endsWith('/hq_push_direct_next')) return net.fetchImpl(url, init);
    const notes = waiting.splice(0);
    if (hold) await hold;
    return new Response(JSON.stringify({ notes }), { status: 200 });
  });
  let release;
  hold = new Promise((done) => { release = done; });
  await c.kick();
  await c.at(13_500);
  // The desk answers now; the first run has read the notes already.
  waiting.push(NOTE);
  await c.kick();
  assert.equal(net.calls.fcm.length, 0);
  assert.deepEqual(c.timers.map((x) => x.due), [16_500]);
  release();
  hold = null;
  await c.settle();
  assert.equal(net.calls.fcm.length, 0);
  await c.at(16_500);
  assert.equal(net.calls.fcm.length, 1);
  await Promise.all(c.waits);

  // Still busy at the second try: no third one. The note stays for the run of the next minute.
  hold = new Promise((done) => { release = done; });
  await c.at(20_000);
  await c.kick();
  await c.at(23_500);
  waiting.push({ ...NOTE, noteId: '44444444-4444-4444-4444-444444444444' });
  await c.kick();
  await c.at(26_500);
  assert.equal(c.timers.length, 0);
  release();
  await Promise.all(c.waits);
  assert.equal(net.calls.fcm.length, 1);
  assert.equal(waiting.length, 1);
});

// ------------------------------------------------------------------ R-319 item 8: member notes (0054)
const NOTE = { noteId: '33333333-3333-3333-3333-333333333333', kind: 'order', refId: 'o1', gymId: 'g1', gymName: 'Iron Den', line: 'Your order 12 is ready. Collect it at the desk.', route: '/shop/orders', tokens: ['a'] };

test('a member note pops up on the same channel and a tap opens its own page', () => {
  const m = fcmNoteMessage(NOTE, 'tok-1').message;
  assert.equal(m.token, 'tok-1');
  assert.equal(m.data.title, 'Iron Den');
  assert.equal(m.data.message, NOTE.line);
  assert.equal(m.data.channelId, CHANNEL_ID);
  assert.equal(m.data.tag, `gym-order-${NOTE.noteId}`);
  assert.deepEqual(JSON.parse(m.data.body), { kind: 'gym-message', route: '/shop/orders', push: 'order', noteId: NOTE.noteId, gymId: 'g1' });
  // A route that is not an app path never reaches the phone.
  assert.equal(JSON.parse(fcmNoteMessage({ ...NOTE, route: 'https://evil.test' }, 't').message.data.body).route, '/shop');
});

// F153 (migration 0239): the pop-up about likes opens the Gym feed.
test('the pop-up about likes in the Gym feed keeps its page', () => {
  const m = fcmNoteMessage({ ...NOTE, kind: 'feed_like', line: 'Asha R. and 2 others liked your workout', route: '/shop/feed' }, 'tok-1').message;
  assert.equal(m.data.title, 'Iron Den');
  assert.equal(m.data.message, 'Asha R. and 2 others liked your workout');
  assert.equal(m.data.push, 'feed_like');
  assert.equal(JSON.parse(m.data.body).route, '/shop/feed');
});

test('R-1245: an alarm of HQ in the app: its own title, no page to open, 120 letters at most and then "Open HQ."', () => {
  const m = fcmHqMessage('The gym panel has not answered.', 'tok-1', 'hq-x').message;
  assert.deepEqual([m.token, m.data.title, m.data.message, m.data.tag, m.data.push], ['tok-1', 'MettleUp HQ', 'The gym panel has not answered. Open HQ.', 'hq-x', 'hq_alarm']);
  assert.deepEqual(JSON.parse(m.data.body), { kind: 'gym-message', push: 'hq_alarm' });
  assert.ok(Object.values(m.data).every((v) => typeof v === 'string'), 'Google takes text only');
  assert.equal(fcmHqMessage('x'.repeat(300), 't').message.data.message.length, HQ_LINE_MAX + ' Open HQ.'.length);
});

test('a help reply pop-up opens Help and feedback', () => {
  const m = fcmHelpReplyMessage(42, 'tok-9').message;
  assert.equal(m.data.title, 'MettleUp');
  assert.equal(m.data.tag, 'help-reply-42');
  assert.deepEqual(JSON.parse(m.data.body), { kind: 'gym-message', route: HELP_ROUTE, push: 'help_reply', noteId: '42' });
});

test('after the messages, each member note goes to that member\'s phones; dead ones are deleted', async () => {
  const { fetchImpl, calls } = fakeNet({
    pages: [],
    notes: [{ notes: [NOTE, { ...NOTE, noteId: '44444444-4444-4444-4444-444444444444', kind: 'plan_request', route: '/shop', tokens: ['b', 'gone'] }] }],
    fcm: (t) => (t === 'gone' ? { status: 404, body: { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } } } : { status: 200, body: '{}' }),
  });
  const log = console.log;
  console.log = () => undefined;
  let out;
  try {
    out = await runPush(ENV, { fetchImpl });
  } finally {
    console.log = log;
  }
  assert.deepEqual(out, { jobs: 0, sent: 2, dead: 1, failed: 0, left: false, notes: 2, fresh: true });
  assert.equal(calls.fcm.length, 3);
  assert.deepEqual(calls.drop, [['gone']]);
  assert.equal(calls.direct.length, 2); // the notes, then "nothing waiting"
  assert.equal(calls.fcm[1].message.data.tag, 'gym-plan_request-44444444-4444-4444-4444-444444444444');
});

test('before migration 0054 the member notes are skipped quietly; messages still go', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['a'] }], direct: () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 }) });
  const log = console.log;
  const warn = console.warn;
  console.log = () => undefined;
  console.warn = () => undefined;
  let out;
  try {
    out = await runPush(ENV, { fetchImpl });
  } finally {
    console.log = log;
    console.warn = warn;
  }
  assert.deepEqual(out, { jobs: 1, sent: 1, dead: 0, failed: 0, left: false, fresh: true });
  assert.equal(calls.direct.length, 1);
});

test('sendOne sends one pop-up now, and says when there is no key', async () => {
  const { fetchImpl, calls } = fakeNet();
  assert.equal(await sendOne(ENV, fcmHelpReplyMessage(7, 'tok-7'), { fetchImpl }), 'sent');
  assert.equal(calls.fcm[0].message.token, 'tok-7');
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    assert.equal(await sendOne({ ...ENV, FCM_SERVICE_ACCOUNT: '' }, fcmHelpReplyMessage(7, 'x'), { fetchImpl }), 'no-secret');
  } finally {
    console.warn = warn;
  }
});

test('the nightly cron still runs the clean-up; the minute one sends pop-ups', () => {
  assert.equal(cronJob(NIGHTLY_CRON), 'nightly');
  assert.equal(cronJob('* * * * *'), 'push');
  assert.equal(cronJob(BILLING_CRON), 'billing');
});

test('R-533: a run that never finished does not stop every later minute', async () => {
  const t0 = Date.now() - 200_000;
  const hang = () => new Promise(() => undefined); // Google never answers
  void runPush(ENV, { fetchImpl: hang, now: () => t0 });
  assert.deepEqual(await runPush({ ...ENV, FCM_SERVICE_ACCOUNT: '' }, { now: () => t0 + 1_000 }), { skipped: 'busy' });
  const warn = console.warn;
  const lines = [];
  console.warn = (...a) => lines.push(a.join(' '));
  try {
    // 90 seconds later the hung run counts as gone: this one runs (and stops on the missing secret).
    assert.deepEqual(await runPush({ ...ENV, FCM_SERVICE_ACCOUNT: '' }), { skipped: 'no-secret' });
    assert.deepEqual(await runPush({ ...ENV, FCM_SERVICE_ACCOUNT: '' }), { skipped: 'no-secret' });
  } finally {
    console.warn = warn;
  }
  assert.ok(lines.some((l) => l.includes('the last run never finished')));
});

// ------------------------------------------------------------------ F444: iPhone addresses go to Apple (apns.js)

const { privateKey: ecKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const APPLE = { APNS_KEY_P8: ecKey.export({ type: 'pkcs8', format: 'pem' }), APNS_KEY_ID: 'ABCDE12345' };
const IPHONE = 'b'.repeat(64);
const IPHONE_DEAD = 'c'.repeat(64);

test('F444: one run sends Android addresses to Google and iPhone addresses to Apple, with the same words', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['tok-a', IPHONE] }] });
  const out = await runPush({ ...ENV, ...APPLE }, { fetchImpl });
  assert.equal(out.sent, 2);
  assert.deepEqual(calls.fcm.map((m) => m.message.token), ['tok-a']);
  assert.deepEqual(calls.apple.map((c) => c.address), [IPHONE]);
  const fcmData = calls.fcm[0].message.data;
  assert.equal(calls.apple[0].payload.aps.alert.title, fcmData.title);
  assert.equal(calls.apple[0].payload.aps.alert.body, fcmData.message);
  assert.equal(calls.apple[0].payload.body.route, JSON.parse(fcmData.body).route);
});

test('F444: a dead iPhone address joins the same drop list as a dead Android one', async () => {
  const { fetchImpl, calls } = fakeNet({
    pages: [{ ...PAGE, tokens: ['tok-dead', IPHONE_DEAD, IPHONE] }],
    fcm: (t) => (t === 'tok-dead' ? { status: 404, body: '{"error":{"status":"NOT_FOUND"}}' } : { status: 200, body: '{}' }),
    apple: (a) => (a === IPHONE_DEAD ? { status: 410, reason: 'Unregistered' } : { status: 200 }),
  });
  const out = await runPush({ ...ENV, ...APPLE }, { fetchImpl });
  assert.equal(out.dead, 2);
  assert.equal(out.sent, 1);
  assert.deepEqual(calls.drop, [['tok-dead', IPHONE_DEAD]]);
});

test('F444: no Apple key: iPhone addresses are skipped (never sent to Google, never dropped), Android goes as before', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['tok-a', IPHONE] }] });
  const warn = console.warn;
  const lines = [];
  console.warn = (...a) => lines.push(a.join(' '));
  let out;
  try {
    out = await runPush(ENV, { fetchImpl });
  } finally {
    console.warn = warn;
  }
  assert.equal(out.sent, 1);
  assert.equal(out.failed, 1);
  assert.deepEqual(calls.fcm.map((m) => m.message.token), ['tok-a']);
  assert.equal(calls.apple.length, 0);
  assert.deepEqual(calls.drop, []);
  assert.ok(lines.some((l) => l.includes('APNS_KEY')));
});

test("F444 R8: Apple's retry counts in the run's call budget", async () => {
  let n = 0;
  const { fetchImpl, calls } = fakeNet({
    pages: [{ ...PAGE, tokens: [IPHONE] }],
    apple: () => (n++ === 0 ? { status: 403, reason: 'ExpiredProviderToken' } : { status: 200 }),
  });
  const out = await runPush({ ...ENV, ...APPLE, PUSH_SUBREQUESTS: '6' }, { fetchImpl });
  assert.equal(out.sent, 1);
  assert.equal(calls.apple.length, 2);
  // 6 calls: Google token 1, ask 1, Apple 2 (one retry) -> 2 left, below the 3 a further ask needs.
  assert.equal(calls.next.length, 1);
});

test('F444: a member note to an iPhone goes to Apple and opens its own page', async () => {
  const note = { noteId: 'n9', gymId: 'g1', gymName: 'Iron Den', kind: 'gym_reply', route: '/shop/talk', line: 'Iron Den replied: see you', tokens: [IPHONE] };
  const { fetchImpl, calls } = fakeNet({ pages: [], notes: [{ notes: [note] }] });
  const out = await runPush({ ...ENV, ...APPLE }, { fetchImpl });
  assert.equal(out.sent, 1);
  assert.equal(out.apple, 1); // no proof that Google takes our key (pushHealth.js)
  assert.equal(calls.fcm.length, 0);
  assert.equal(calls.apple[0].payload.body.route, '/shop/talk');
  assert.equal(calls.apple[0].payload.body.push, 'gym_reply');
});

test('F444 R4: a help reply to an iPhone goes to Apple, never to Google', async () => {
  const { fetchImpl, calls } = fakeNet();
  assert.equal(await sendOne({ ...ENV, ...APPLE }, fcmHelpReplyMessage(7, IPHONE), { fetchImpl }), 'sent');
  assert.equal(calls.fcm.length, 0);
  assert.equal(calls.google, 0);
  assert.equal(calls.apple[0].address, IPHONE);
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    assert.equal(await sendOne(ENV, fcmHelpReplyMessage(7, IPHONE), { fetchImpl }), 'no-secret');
  } finally {
    console.warn = warn;
  }
  assert.equal(calls.fcm.length, 0);
});

// ------------------------------------------------------------------ review 24 Dec 2026: Google refuses, Apple goes on

const IPHONE_NOTE = { ...NOTE, noteId: '44444444-4444-4444-4444-444444444444', tokens: ['tok-n', IPHONE] };
async function silently(fn) {
  const was = [console.warn, console.error, console.log];
  console.warn = console.error = console.log = () => undefined;
  try {
    return await fn();
  } finally {
    [console.warn, console.error, console.log] = was;
  }
}

test('F444: Google refuses our key, or the key is gone: iPhones get the message and the member note; the alarm still hears it', async () => {
  for (const [env, google, why] of [
    [ENV, { status: 400, body: { error: 'invalid_grant' } }, 'google'],
    [{ ...ENV, FCM_SERVICE_ACCOUNT: '' }, undefined, 'no-secret'],
    [{ ...ENV, FCM_SERVICE_ACCOUNT: 'x' }, undefined, 'bad-secret'],
  ]) {
    const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['tok-a', IPHONE] }], notes: [{ notes: [IPHONE_NOTE] }], ...(google ? { google } : {}) });
    const out = await silently(() => runPush({ ...env, ...APPLE }, { fetchImpl }));
    assert.equal(out.skipped, why);
    assert.equal(out.sent, 2);
    assert.equal(out.apple, 2);
    assert.equal(calls.fcm.length, 0);
    assert.equal(calls.apple.length, 2);
    assert.deepEqual(calls.drop, [], 'no Android address is deleted');
  }
});

test('F444 NEGATIVE: Google only does not answer (503): nothing is claimed, so no Android pop-up is lost', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['tok-a', IPHONE] }], google: { status: 503, body: {} } });
  assert.deepEqual(await silently(() => runPush({ ...ENV, ...APPLE }, { fetchImpl })), { skipped: 'google' });
  assert.equal(calls.next.length, 0);
});

test('F444: Firebase refuses a new pass in the middle of a page: the later iPhones, pages and member notes still go', async () => {
  const androids = ['t1', 't2', 't3', 't4', 't5', 't6', 't7'];
  const { fetchImpl, calls } = fakeNet({
    pages: [{ ...PAGE, tokens: [...androids, IPHONE] }, { ...PAGE, tokens: [IPHONE] }],
    notes: [{ notes: [IPHONE_NOTE] }],
    fcm: () => ({ status: 403, body: '{}' }),
  });
  const out = await silently(() => runPush({ ...ENV, ...APPLE }, { fetchImpl }));
  assert.equal(out.refused, true);
  assert.equal(calls.apple.length, 3);
  assert.equal(calls.fcm.length, 6, 'Google is not asked again after the first group');
  assert.equal(calls.google, 1);
});

test('F444: Firebase refuses an OLD kept pass: a new one is asked for once, and Android goes on in the same run', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [] });
  await silently(() => runPush({ ...ENV, ...APPLE }, { fetchImpl })); // the pass is kept
  let n = 0;
  const next = fakeNet({
    pages: [{ ...PAGE, tokens: ['old', 'b', 'c', 'd', 'e', 'f', 'g'] }],
    fcm: () => (n++ === 0 ? { status: 401, body: '{}' } : { status: 200, body: '{}' }),
  });
  const out = await silently(() => runPush({ ...ENV, ...APPLE }, { fetchImpl: next.fetchImpl }));
  assert.equal(calls.google, 1);
  assert.equal(next.calls.google, 1);
  assert.equal(out.sent, 6);
  assert.equal(out.failed, 1);
  assert.equal(out.refused, undefined, 'the new pass works: no alarm');
});

// ---------------------------------------------------------------- R-1372 (audit D-43): "busy" is asked one more time
const busyOnce = (names) => {
  const seen = new Map();
  return (t) => {
    seen.set(t, (seen.get(t) || 0) + 1);
    return names.includes(t) && seen.get(t) === 1 ? { status: 503, body: 'busy' } : { status: 200, body: '{}' };
  };
};
const quietly = async (run) => {
  const log = console.log;
  console.log = () => undefined;
  try {
    return await run();
  } finally {
    console.log = log;
  }
};

test('R-1372: a phone that Firebase was too busy for gets its pop-up on the second try, the others get one only', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['a', 'b', 'c'] }], fcm: busyOnce(['b']) });
  const out = await quietly(() => runPush(ENV, { fetchImpl, again: 0 }));
  assert.equal(out.sent, 3);
  assert.equal(out.failed, 0);
  assert.deepEqual(calls.fcm.map((c) => c.message.token), ['a', 'b', 'c', 'b']);
});

test('R-1372: the member\u2019s own note gets a second try too', async () => {
  const note = { id: '33333333-3333-3333-3333-333333333333', kind: 'order', title: 'T', body: 'B', route: '/shop', tokens: ['n1'] };
  const { fetchImpl, calls } = fakeNet({ pages: [], notes: [{ notes: [note] }], fcm: busyOnce(['n1']) });
  const out = await quietly(() => runPush(ENV, { fetchImpl, again: 0 }));
  assert.equal(out.sent, 1);
  assert.equal(out.failed, 0);
  assert.equal(calls.fcm.length, 2);
});

test('R-1372: a run that is 10 seconds old asks nobody a second time', async () => {
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens: ['a', 'b'] }], fcm: busyOnce(['b']) });
  let at = Date.now();
  const net = async (url, init) => {
    if (String(url).includes('hq_push_next')) at += SECOND_TRY_UNTIL_MS;
    return fetchImpl(url, init);
  };
  const out = await quietly(() => runPush(ENV, { fetchImpl: net, again: 0, now: () => at }));
  assert.deepEqual([out.sent, out.failed, calls.fcm.length], [1, 1, 2]);
});

test('R-1372: two tries, not more; a dead address and a bad message get no second try', async () => {
  const all = fakeNet({ pages: [{ ...PAGE, tokens: ['a'] }], fcm: () => ({ status: 429, body: '' }) });
  assert.equal((await quietly(() => runPush(ENV, { fetchImpl: all.fetchImpl, again: 0 }))).failed, 1);
  assert.equal(all.calls.fcm.length, 2);
  for (const r of [{ status: 404, body: '{}' }, { status: 400, body: JSON.stringify({ error: { message: 'Invalid JSON payload received.' } }) }]) {
    const one = fakeNet({ pages: [{ ...PAGE, tokens: ['a'] }], fcm: () => r });
    await quietly(() => runPush(ENV, { fetchImpl: one.fetchImpl, again: 0 }));
    assert.equal(one.calls.fcm.length, 1, `status ${r.status}`);
  }
});

test('R-1372: the second try stays inside the free plan and never takes the first try of another phone', async () => {
  const tokens = Array.from({ length: 12 }, (_, i) => `t${i}`);
  const { fetchImpl, calls } = fakeNet({ pages: [{ ...PAGE, tokens }], fcm: () => ({ status: 503, body: 'busy' }) });
  await quietly(() => runPush({ ...ENV, PUSH_SUBREQUESTS: '16' }, { fetchImpl, again: 0 }));
  const total = calls.google + calls.next.length + calls.direct.length + calls.drop.length + calls.fcm.length;
  assert.ok(total <= 16, `made ${total} calls`);
  assert.deepEqual(tokens.filter((t) => !calls.fcm.some((c) => c.message.token === t)), []);
});
