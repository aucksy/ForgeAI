// node --test deploy/panel/appleRevoke.test.mjs. R-1283: the account delete of a member with Sign in with Apple. The gym
// server, Apple and Cloudflare's cache are stand-ins, and the key is made here. No real key, code or person.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { WAITS, clientSecret, handleAppleDelete, handleAppleRevoke, handleAppleSelfTest, idTokenSub, pemToDer } from './appleRevoke.js';

const SB = 'https://gym-server.example';
const KEY = 'public-app-key';
const MEMBER = 'Bearer member-session-token';
const CODE = 'c0de.from-Apple_sheet.0001';
const SUB = '000111.applesubofthemember.0001';
const OTHER_SUB = '000222.applesubofsomeoneelse.0002';
const REFRESH = 'refresh-token-of-the-sheet';
const ACCESS = 'access-token-of-the-sheet';
const EMAIL = 'member@example.com';

const b64url = (v) => Buffer.from(v).toString('base64url');
const idToken = (sub) => `${b64url('{"alg":"RS256"}')}.${b64url(JSON.stringify({ sub }))}.sig`;
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
const PEM = `-----BEGIN PRIVATE KEY-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
const ENV = { APPLE_SIGNIN_KEY: PEM, APPLE_SIGNIN_KEY_ID: ' KEYID12345 ' };

const userWith = (...identities) => ({ status: 200, body: { id: 'u1', email: EMAIL, identities } });
const APPLE_USER = userWith({ provider: 'google', id: 'g1' }, { provider: 'apple', id: 'x', identity_data: { sub: SUB } });
const GOOD = {
  signIn: APPLE_USER,
  swap: { status: 200, body: { access_token: ACCESS, refresh_token: REFRESH, id_token: idToken(SUB) } },
  remove: { status: 200, body: { account: 'deleted' } },
  revoke: { status: 200, body: null },
};
const HANG = 'hang';
const DOWN = 'down';

/** Never answers until its time limit ends it. */
const hang = (signal) =>
  new Promise((_, reject) => {
    const keepAlive = setInterval(() => {}, 1000);
    signal.addEventListener('abort', () => {
      clearInterval(keepAlive);
      reject(signal.reason);
    });
  });

/** The gym server and Apple. `steps` says what each step answers; `calls` holds what was asked, in order. */
function world(steps = {}) {
  const say = { ...GOOD, ...steps };
  const calls = [];
  const stepOf = {
    [`${SB}/auth/v1/user`]: 'signIn',
    'https://appleid.apple.com/auth/token': 'swap',
    [`${SB}/rest/v1/rpc/member_account_delete`]: 'remove',
    'https://appleid.apple.com/auth/revoke': 'revoke',
  };
  const fetcher = async (url, init) => {
    const step = stepOf[url];
    assert.ok(step, `unknown address ${url}`);
    calls.push({ step, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body });
    const it = say[step];
    if (it === HANG) return hang(init.signal);
    if (it === DOWN) throw new TypeError('fetch failed');
    if (it.slowBody) return { status: it.status, text: () => hang(init.signal) };
    return new Response(it.raw ?? (it.body == null ? '' : JSON.stringify(it.body)), { status: it.status });
  };
  return { fetcher, calls, steps: () => calls.map((c) => c.step) };
}

const lines = [];
async function listen(fn) {
  const saved = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = (...a) => lines.push(a.map(String).join(' '));
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = saved;
  }
}

async function ask(handler, w, { env = ENV, method = 'POST', body = { code: CODE }, auth = MEMBER, ...extra } = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const req = new Request('https://app.mettleup.fit/api/account/x', { method, body: method === 'GET' ? undefined : raw, headers: auth ? { Authorization: auth } : {} });
  const r = await listen(() => handler(req, env, { supabase: SB, key: KEY, fetcher: w.fetcher, ...extra }));
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  return { status: r.status, body: await r.json() };
}
const del = (w, o) => ask(handleAppleDelete, w, o);
const revoke = (w, o) => ask(handleAppleRevoke, w, o);
const deleted = (revoked, account = 'deleted') => ({ status: 200, body: { ok: true, account, revoked } });
const SHORT = { signIn: 20, swap: 20, remove: 20, revoke: 20 };
const form = (call) => Object.fromEntries(new URLSearchParams(String(call.body)));

test('delete: the account first, then Apple is asked to end the link', async () => {
  const w = world();
  assert.deepEqual(await del(w), deleted(true));
  assert.deepEqual(w.steps(), ['signIn', 'swap', 'remove', 'revoke']);
  const [signIn, swap, remove, end] = w.calls;
  assert.deepEqual(signIn.headers, { apikey: KEY, Authorization: MEMBER });
  assert.deepEqual(remove, { step: 'remove', method: 'POST', headers: { apikey: KEY, Authorization: MEMBER, 'Content-Type': 'application/json' }, body: '{}' });
  const { client_secret: s1, ...swapForm } = form(swap);
  assert.deepEqual(swapForm, { client_id: 'com.mettleup.app', code: CODE, grant_type: 'authorization_code' });
  const { client_secret: s2, ...endForm } = form(end);
  assert.deepEqual(endForm, { client_id: 'com.mettleup.app', token: REFRESH, token_type_hint: 'refresh_token' });
  assert.ok(s1 && s2);
  assert.ok(!swap.headers.Authorization && !end.headers.Authorization, "the member's sign-in never goes to Apple");
});

test('delete: with no refresh token the access token is ended; "kept" is passed on', async () => {
  const w = world({ swap: { status: 200, body: { access_token: ACCESS, id_token: idToken(SUB) } }, remove: { status: 200, body: { account: 'kept' } } });
  assert.deepEqual(await del(w), deleted(true, 'kept'));
  const end = form(w.calls[3]);
  assert.deepEqual([end.token, end.token_type_hint], [ACCESS, 'access_token']);
});

test('off without each secret: nobody is asked', async () => {
  for (const env of [{}, { APPLE_SIGNIN_KEY: PEM }, { APPLE_SIGNIN_KEY_ID: 'K' }, { APPLE_SIGNIN_KEY: ' ', APPLE_SIGNIN_KEY_ID: 'K' }]) {
    for (const go of [del, revoke]) {
      const w = world();
      assert.deepEqual(await go(w, { env }), { status: 503, body: { ok: false, error: 'OFF' } });
      assert.deepEqual(w.steps(), []);
    }
  }
});

test('a call that is no Apple code is refused, and nobody is asked', async () => {
  const bad = [{ method: 'GET' }, { body: 'not json' }, { body: '[]' }, { body: 'null' }, { body: {} }, { body: { code: 'a'.repeat(9) } }, { body: { code: 'a'.repeat(201) } }, { body: { code: 'abcdef ghijkl' } }, { body: { code: 1234567890 } }, { body: { code: CODE, more: 'x'.repeat(2000) } }];
  for (const o of bad) {
    for (const go of [del, revoke]) {
      const w = world();
      assert.deepEqual(await go(w, o), { status: 400, body: { ok: false, error: 'BAD_REQUEST' } }, JSON.stringify(o).slice(0, 60));
      assert.deepEqual(w.steps(), []);
    }
  }
});

test('not signed in, or the sign-in cannot be read: no Apple call and no delete', async () => {
  for (const go of [del, revoke]) {
    const none = world();
    assert.deepEqual(await go(none, { auth: null }), { status: 401, body: { ok: false, failure: 'sign-in' } });
    assert.deepEqual(none.steps(), []);
    for (const [signIn, status, failure] of [
      [{ status: 401, body: {} }, 401, 'sign-in'], [{ status: 403, body: {} }, 401, 'sign-in'],
      [{ status: 500, body: {} }, 502, 'server'], [{ status: 200, raw: '<html>' }, 502, 'server'], [DOWN, 502, 'server'], [HANG, 502, 'server'],
    ]) {
      const w = world({ signIn });
      assert.deepEqual(await go(w, { waits: SHORT }), { status, body: { ok: false, failure } });
      assert.deepEqual(w.steps(), ['signIn']);
    }
  }
});

test('the delete was refused, or its end is not known: Apple is never asked to end the link', async () => {
  for (const [remove, want] of [
    [{ status: 400, body: {} }, { status: 502, body: { ok: false, failure: 'server' } }],
    [{ status: 401, body: {} }, { status: 401, body: { ok: false, failure: 'sign-in' } }],
    [{ status: 403, body: {} }, { status: 401, body: { ok: false, failure: 'sign-in' } }],
    // The database may still finish these, so the answer never says "not deleted".
    [{ status: 500, body: {} }, { status: 504, body: { error: 'NOT_KNOWN' } }],
    [DOWN, { status: 504, body: { error: 'NOT_KNOWN' } }],
    [HANG, { status: 504, body: { error: 'NOT_KNOWN' } }],
    [{ status: 200, slowBody: true }, { status: 504, body: { error: 'NOT_KNOWN' } }],
  ]) {
    const w = world({ remove });
    assert.deepEqual(await del(w, { waits: SHORT }), want);
    assert.deepEqual(w.steps(), ['signIn', 'swap', 'remove']);
  }
});

test('a fault at Apple never stops the delete', async () => {
  for (const swap of [{ status: 400, body: { error: 'invalid_grant' } }, { status: 200, body: {} }, { status: 200, raw: '<html>' }, DOWN, HANG]) {
    const w = world({ swap });
    assert.deepEqual(await del(w, { waits: SHORT }), deleted(false));
    assert.deepEqual(w.steps(), ['signIn', 'swap', 'remove']);
  }
  for (const end of [{ status: 400, body: { error: 'invalid_client' } }, { status: 500, body: null }, DOWN, HANG]) {
    const w = world({ revoke: end });
    assert.deepEqual(await del(w, { waits: SHORT }), deleted(false));
    assert.deepEqual(w.steps(), ['signIn', 'swap', 'remove', 'revoke']);
  }
});

test('a key text that is no key: the member is still deleted', async () => {
  for (const text of ['not a key', '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----']) {
    const w = world();
    assert.deepEqual(await del(w, { env: { ...ENV, APPLE_SIGNIN_KEY: text } }), deleted(false));
    assert.deepEqual(w.steps(), ['signIn', 'remove']);
  }
});

test('whose link was it: only the link of the account\'s own Apple ID ends; for any other Apple ID Apple is not asked', async () => {
  const swapFor = (id_token) => ({ status: 200, body: { refresh_token: REFRESH, id_token } });
  const noApple = userWith({ provider: 'google', id: 'g1', identity_data: { sub: 'g1' } });
  const oldForm = userWith({ provider: 'apple', id: SUB });
  for (const [steps, revoked] of [
    [{ swap: swapFor(idToken(OTHER_SUB)) }, false],
    [{ swap: swapFor('no-token') }, false],
    [{ swap: swapFor(undefined) }, false],
    [{ signIn: noApple, swap: swapFor(idToken(OTHER_SUB)) }, false],
    [{ signIn: noApple, swap: swapFor(undefined) }, false],
    [{}, true],
    [{ signIn: oldForm }, true],
  ]) {
    const w = world(steps);
    assert.deepEqual(await del(w), deleted(revoked));
    assert.deepEqual(w.steps(), ['signIn', 'swap', 'remove', ...(revoked ? ['revoke'] : [])]);
    if (revoked) assert.equal(form(w.calls[3]).token, REFRESH);
  }
});

test('the phone leaves in the middle: the job stays with the Worker and the link still ends', async () => {
  for (const [handler, last] of [[handleAppleDelete, 'revoke'], [handleAppleRevoke, 'revoke']]) {
    let go;
    const gate = new Promise((r) => { go = r; });
    const w = world();
    const slow = async (url, init) => {
      if (url.endsWith('/auth/v1/user')) await gate;
      return w.fetcher(url, init);
    };
    const kept = [];
    const req = new Request('https://app.mettleup.fit/x', { method: 'POST', body: JSON.stringify({ code: CODE }), headers: { Authorization: MEMBER } });
    // Nobody waits for the answer: the phone is gone.
    await listen(async () => {
      void handler(req, ENV, { supabase: SB, key: KEY, fetcher: slow, ctx: { waitUntil: (p) => kept.push(p) } });
      assert.equal(kept.length, 1, 'handed over before anything is asked');
      assert.deepEqual(w.steps(), []);
      go();
      await kept[0];
    });
    assert.equal(w.steps().at(-1), last);
  }
});

test('the time limits together stay under the 45 seconds of the app', () => {
  assert.deepEqual(Object.keys(WAITS), ['signIn', 'swap', 'remove', 'revoke']);
  assert.ok(Object.values(WAITS).reduce((a, b) => a + b, 0) < 45_000);
  // After the phone left, Cloudflare gives the job 30 seconds.
  assert.ok(WAITS.swap + WAITS.remove + WAITS.revoke < 30_000);
});

test('only the link (under 18): ended, or said that it is not; the delete is never called', async () => {
  for (const [steps, want] of [
    [{}, { status: 200, body: { ok: true, revoked: true } }],
    [{ swap: { status: 200, body: { refresh_token: REFRESH, id_token: idToken(OTHER_SUB) } } }, { status: 200, body: { ok: true, revoked: false } }],
    [{ revoke: { status: 400, body: {} } }, { status: 200, body: { ok: true, revoked: false } }],
    [{ swap: { status: 400, body: { error: 'invalid_grant' } } }, { status: 502, body: { ok: false, failure: 'server' } }],
  ]) {
    const w = world(steps);
    assert.deepEqual(await revoke(w), want);
    assert.ok(!w.steps().includes('remove'));
  }
  // Another person's Apple ID in the sheet: that person's link stays.
  const w = world({ swap: { status: 200, body: { refresh_token: REFRESH, id_token: idToken(OTHER_SUB) } } });
  await revoke(w);
  assert.deepEqual(w.steps(), ['signIn', 'swap']);
});

/** Cloudflare's cache for one place; a copy older than its max-age is gone. */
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
async function selfTest(w, { env = ENV, method = 'GET', ...extra } = {}) {
  const r = await listen(() => handleAppleSelfTest(new Request('https://app.mettleup.fit/x', { method }), env, { fetcher: w.fetcher, cache: undefined, ...extra }));
  return { status: r.status, body: await r.json() };
}

test('self-test: Apple says if our key is right', async () => {
  const apple = (status, body) => ({ swap: { status, body } });
  for (const [steps, body] of [
    [apple(400, { error: 'invalid_grant' }), { key: 'ok' }],
    [apple(400, { error: 'invalid_client' }), { key: 'bad' }],
    [apple(400, { error: 'invalid_request' }), { key: 'unknown', apple: 'invalid_request' }],
    [apple(500, null), { key: 'unknown', apple: 'no answer' }],
    [{ swap: DOWN }, { key: 'unknown', apple: 'no answer' }],
    [{ swap: HANG }, { key: 'unknown', apple: 'no answer' }],
  ]) {
    const w = world(steps);
    assert.deepEqual(await selfTest(w, { waits: SHORT }), { status: 200, body });
    assert.deepEqual(w.steps(), ['swap']);
    assert.equal(form(w.calls[0]).code, 'selftest.invalid');
  }
  const w = world();
  assert.deepEqual(await selfTest(w, { env: {} }), { status: 200, body: { key: 'off' } });
  assert.deepEqual(await selfTest(w, { env: { ...ENV, APPLE_SIGNIN_KEY: 'not a key' } }), { status: 200, body: { key: 'bad' } });
  assert.equal((await selfTest(w, { method: 'POST' })).status, 400);
  assert.deepEqual(w.steps(), []);
});

test('self-test in a loop: Apple is asked once in 5 minutes; a key that is not there yet is not remembered', async () => {
  const clock = { now: 0 };
  const cache = fakeCache(clock);
  const w = world({ swap: { status: 400, body: { error: 'invalid_grant' } } });
  assert.deepEqual((await selfTest(w, { env: {}, cache })).body, { key: 'off' });
  assert.deepEqual((await selfTest(w, { cache })).body, { key: 'ok' });
  assert.deepEqual((await selfTest(w, { cache })).body, { key: 'ok' });
  assert.equal(w.calls.length, 1);
  clock.now = 5 * 60_000 + 1;
  assert.deepEqual((await selfTest(w, { cache })).body, { key: 'ok' });
  assert.equal(w.calls.length, 2);
  const broken = { match: async () => { throw new Error('x'); }, put: async () => { throw new Error('x'); } };
  assert.deepEqual((await selfTest(w, { cache: broken })).body, { key: 'ok' });
});

test('the client secret: header, claims, and a signature that our public key accepts', async () => {
  const jwt = await clientSecret(ENV, 1_000_000);
  const [h, c, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'ES256', kid: 'KEYID12345' });
  assert.deepEqual(JSON.parse(Buffer.from(c, 'base64url')), { iss: '6LR22K4WZ9', iat: 1_000_000, exp: 1_000_300, aud: 'https://appleid.apple.com', sub: 'com.mettleup.app' });
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(s, 'base64url'), Buffer.from(`${h}.${c}`)));
  assert.doesNotMatch(jwt, /[+/=]/);
});

test('a key whose line ends became backslash and n is the same key; the id token is read, or null', () => {
  assert.deepEqual(Buffer.from(pemToDer(PEM.replaceAll('\n', '\\n'))), der);
  assert.deepEqual(Buffer.from(pemToDer(PEM)), der);
  assert.equal(idTokenSub(idToken(SUB)), SUB);
  for (const bad of [undefined, null, '', 'a.b', 'a.!!.c', `a.${b64url('null')}.c`, `a.${b64url('{"sub":5}')}.c`]) assert.equal(idTokenSub(bad), null);
});

test('no log line of all the calls above holds a code, a token, an Apple id or an address', () => {
  assert.ok(lines.length > 20);
  for (const l of lines) assert.match(l, /^\[apple-revoke\] /);
  const all = lines.join('\n');
  for (const secret of [CODE, SUB, OTHER_SUB, REFRESH, ACCESS, EMAIL, 'member-session-token', 'eyJ']) assert.ok(!all.includes(secret), 'a log line holds a secret');
});

test('worker.js serves the three routes, and gives the two jobs its ctx', () => {
  const worker = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  for (const line of [
    "if (url.pathname === '/api/account/delete-apple') return handleAppleDelete(request, env, { supabase: SUPABASE, key: KEY, ctx });",
    "if (url.pathname === '/api/account/apple-revoke') return handleAppleRevoke(request, env, { supabase: SUPABASE, key: KEY, ctx });",
    "if (url.pathname === '/api/account/apple-revoke/selftest') return handleAppleSelfTest(request, env);",
  ]) assert.ok(worker.includes(line), line);
});
