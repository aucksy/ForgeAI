// node --test deploy/hq/pushWait.test.mjs  (CI: ci.yml "HQ Worker tests"). R-1232 F562: one phone company that never
// answers holds nobody up: every outside call of the pop-up job has a time limit. Nothing leaves this machine.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';

import { forgetAccessToken, resetPushWarnings, runPush, sendOne } from './push.js';
import { runPanelPush } from './panelPush.js';
import { PUSH_WAIT_MS, sendWebPush } from './webpush.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ENV = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_HQ_KEY: 'hq-key',
  FCM_SERVICE_ACCOUNT: JSON.stringify({ type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' }),
};

// The real limit is asked for, but the test waits only 30 ms.
const realTimeout = AbortSignal.timeout;
const realWarn = [console.warn, console.error, console.log];
let asked = [];
beforeEach(() => {
  asked = [];
  forgetAccessToken();
  resetPushWarnings();
  AbortSignal.timeout = (ms) => {
    asked.push(ms);
    return realTimeout.call(AbortSignal, 30);
  };
  console.warn = console.error = console.log = () => {};
});
afterEach(() => {
  AbortSignal.timeout = realTimeout;
  [console.warn, console.error, console.log] = realWarn;
});

/** A server that never answers; it ends only when the caller stops waiting. */
const never = (init) => new Promise((_, stop) => {
  // keepalive-ok: `within` below holds a timer of 1.5 seconds until the test ends.
  init?.signal?.addEventListener('abort', () => stop(init.signal.reason));
});

/** Fails with plain words in place of a test that hangs. */
const within = (run) => Promise.race([run, new Promise((_, stop) => setTimeout(() => stop(new Error('still waiting: this call has no time limit')), 1500))]);

function net({ page = null, notes = [], silent = [], googleSilent = false }) {
  const seen = { sent: [], drop: [] };
  const pages = page ? [page] : [];
  const noteQueue = notes.length ? [notes] : [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('https://oauth2.googleapis.com/')) return googleSilent ? never(init) : new Response(JSON.stringify({ access_token: 'at', expires_in: 3599 }));
    if (u.endsWith('/hq_push_next')) return new Response(JSON.stringify(pages.shift() ?? null));
    if (u.endsWith('/hq_push_direct_next')) return new Response(JSON.stringify({ notes: noteQueue.shift() ?? [] }));
    if (u.endsWith('/hq_push_drop')) {
      seen.drop.push(...JSON.parse(init.body).p_tokens);
      return new Response('1');
    }
    if (u.startsWith('https://fcm.googleapis.com/')) {
      const { token } = JSON.parse(init.body).message;
      if (silent.includes(token)) return never(init);
      seen.sent.push(token);
      return new Response('{"name":"x"}');
    }
    throw new Error(`not expected: ${u}`);
  };
  return { fetchImpl, seen };
}

const PAGE = { jobId: 'j1', kind: 'message', refId: '11111111-1111-1111-1111-111111111111', gymId: 'g1', gymName: 'Iron Den', title: 'Closed on Sunday', body: 'Diwali', more: false, tokens: ['a', 'hangs', 'b'] };

test('a gym message: the phone that never answers is counted as failed, the others get it, no address is dropped', async () => {
  const { fetchImpl, seen } = net({ page: PAGE, silent: ['hangs'] });
  const out = await within(runPush(ENV, { fetchImpl }));
  assert.deepEqual(seen.sent, ['a', 'b']);
  assert.equal(out.sent, 2);
  assert.equal(out.failed, 1);
  assert.deepEqual(seen.drop, []);
  assert.ok(asked.length > 0 && asked.every((ms) => ms === PUSH_WAIT_MS), `limits asked: ${asked}`);
});

test('a member note: the same', async () => {
  const note = (tokens) => ({ noteId: '22222222-2222-2222-2222-222222222222', gymId: 'g1', gymName: 'Iron Den', kind: 'pay_request', title: 'Your fee', body: 'x', tokens });
  const { fetchImpl, seen } = net({ notes: [note(['hangs']), note(['c'])], silent: ['hangs'] });
  await within(runPush(ENV, { fetchImpl }));
  assert.deepEqual(seen.sent, ['c']);
  assert.deepEqual(seen.drop, []);
});

test('Google never gives the key: the run ends calmly and asks the gym server for nothing', async () => {
  const { fetchImpl, seen } = net({ page: PAGE, googleSilent: true });
  assert.deepEqual(await within(runPush(ENV, { fetchImpl })), { skipped: 'google' });
  assert.deepEqual(seen.sent, []);
});

test('one single pop-up that never gets an answer says "retry"', async () => {
  const { fetchImpl } = net({ silent: ['hangs'] });
  assert.equal(await within(sendOne(ENV, { message: { token: 'hangs' } }, { fetchImpl })), 'retry');
});

test('a browser that never answers: not sent, and its address stays', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const theirs = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
  const sub = { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/x', p256dh: b64(await crypto.subtle.exportKey('raw', theirs.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))) };
  const out = await within(sendWebPush(sub, { title: 't', body: 'b' }, { jwk, subject: 'mailto:a@b.test', fetchImpl: (_, init) => never(init) }));
  assert.deepEqual(out, { ok: false, status: 0, gone: false });
  assert.deepEqual(asked, [PUSH_WAIT_MS]);
});

test('Cloudflare lets only 6 calls wait: phones that hang take no time from the healthy ones', async () => {
  let open = 0;
  const line = [];
  const { fetchImpl, seen } = net({ page: { ...PAGE, tokens: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'b', 'c', 'd'] }, silent: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] });
  const six = async (url, init) => {
    const wait = open >= 6 && new Promise((go, stop) => {
      line.push(go); // keepalive-ok: `within` holds a timer until the test ends
      init?.signal?.addEventListener('abort', () => stop(init.signal.reason));
    });
    if (wait) await wait;
    open += 1;
    try {
      await new Promise((go) => setTimeout(go, 5)); // an answer needs some time
      init?.signal?.throwIfAborted();
      return await fetchImpl(url, init);
    } finally {
      open -= 1;
      line.shift()?.();
    }
  };
  await within(runPush(ENV, { fetchImpl: six }));
  assert.deepEqual(seen.sent, ['a', 'b', 'c', 'd']);
});

test('slow phones: after 20 seconds a run asks for no new pop-ups, and says that some are left', async () => {
  let clock = 0;
  let asks = 0;
  const { fetchImpl } = net({});
  const slow = async (url, init) => {
    if (String(url).endsWith('/hq_push_next')) {
      asks += 1;
      clock += 11_000;
      return new Response(JSON.stringify({ ...PAGE, tokens: ['a'] }));
    }
    return fetchImpl(url, init);
  };
  const out = await within(runPush(ENV, { fetchImpl: slow, now: () => clock }));
  assert.equal(asks, 2);
  assert.equal(out.left, true);
});

test('desk alerts: two browsers that hang take the time of one, and the good one gets its alert', async () => {
  const { privateKey: pk } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const theirs = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', theirs.publicKey)).toString('base64url');
  const to = (id) => ({ endpoint: `https://updates.push.services.mozilla.com/wpush/v2/${id}`, p256dh, auth: Buffer.alloc(16, 1).toString('base64url'), title: 't', body: 'b', route: '/' });
  const got = [];
  let waiting = 0;
  let most = 0;
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/hq_panel_push_instant')) return new Response(JSON.stringify({ sends: [to('hang1'), to('hang2'), to('good')] }));
    if (u.endsWith('/hq_panel_digest_gyms')) return new Response('{"gyms":[]}');
    if (u.includes('hang')) {
      waiting += 1;
      most = Math.max(most, waiting);
      return never(init).finally(() => { waiting -= 1; });
    }
    got.push(u);
    return new Response(null, { status: 201 });
  };
  const out = await within(runPanelPush({ ...ENV, VAPID_PRIVATE_JWK: JSON.stringify(pk.export({ format: 'jwk' })) }, { fetchImpl }));
  assert.equal(got.length, 1);
  assert.equal(most, 2, 'they hang together, not one after the other');
  assert.equal(out.sent, 1);
  assert.equal(out.failed, 2);
  assert.equal(out.dropped, 0);
});

test('no outside call in these files is without a time limit', () => {
  for (const file of ['push.js', 'webpush.js', 'apns.js']) {
    const text = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    const calls = text.split(/(?<!\w)fetchImpl\(/).slice(1);
    assert.ok(calls.length > 0, file);
    for (const c of calls) assert.match(c.slice(0, c.indexOf('});')), /signal: AbortSignal\.timeout\(PUSH_WAIT_MS\)/, `${file}: ${c.slice(0, 80)}`);
  }
});
