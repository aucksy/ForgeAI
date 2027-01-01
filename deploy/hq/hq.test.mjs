// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). MettleUp HQ, #51, 23 Oct 2026.
// Every network call is a stand-in: Google, Cloudflare Access, Supabase and GitHub are never reached.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import {
  FRESH_SECONDS,
  GOOGLE_CERTS,
  GOOGLE_TOKEN,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  b64url,
  clearJwksCache,
  googleFinish,
  googleStart,
  isAllowed,
  makeSession,
  maskEmail,
  missingSettings,
  seal,
  unseal,
  verifyJwt,
  whoIsIt,
} from './auth.js';
import { handleApi } from './api.js';
import { refusalCode, rpc } from './db.js';
import { clearReleaseMemo, releases, removeFiles } from './outside.js';
import { checkMessage, cleanReply, costRupees, deleteRequestsInFeedback, needsReply, indiaDay, nightlyWeb, setAiLimit, aiLimits, aiUsageByGym, ASSIST_NORMAL, ASSIST_UNPAID_PER_DAY, deleteMail, setFeedbackStatus, webNeeds, webTotals, replyListOf, saveReply, claimPushTo, putBackPushTo, listFeedback, MAX_TEAM_REPLIES, GYM_ROWS, deleteGymRows, gymsWithRows } from './web.js';
import { cleanupAlert, failedParts, panelLeftovers } from './cleanupWatch.js';
import { actionWords, afterReply, replyWords, aiCostRows, callRequest, cleanupLines, mailOf, needsLines, needsRose, needsTotal, deletedWords, errorWords } from '../../apps/hq/public/logic.js';
import worker, { CSP, PUBLIC_FILES, everyMinute, handle, nightly, sameOrigin, secure } from './worker.js';

const enc = new TextEncoder();
const ORIGIN = 'https://forgeai-hq.aakashpahuja.in';
const OWNER = 'owner@example.com';
const HQ_KEY = 'sb_secret_test_hq_key_never_shown';
const NOW = 1_800_000_000; // seconds
const GYM = '11111111-2222-4333-8444-555555555555';
const STAFF = '22222222-3333-4444-8555-666666666666';

const env = (extra = {}) => ({
  SUPABASE_URL: 'https://db.example',
  SUPABASE_HQ_KEY: HQ_KEY,
  HQ_ALLOWED_EMAIL: OWNER,
  HQ_SESSION_SECRET: 's'.repeat(64),
  GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  AUTH_MODE: 'google',
  ASSETS: { fetch: async () => new Response('<!doctype html><title>HQ</title>', { headers: { 'Content-Type': 'text/html' } }) },
  ...extra,
});

// ------------------------------------------------------------------ an RSA key pair, like Google's
async function keyPair(kid) {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { kid, privateKey: pair.privateKey, jwk: { kty: 'RSA', n: jwk.n, e: jwk.e, kid, alg: 'RS256', use: 'sig' } };
}
const KEY_A = await keyPair('key-a');
const KEY_B = await keyPair('key-b');

async function jwt(key, claims, kid = key.kid) {
  const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify(claims)));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

const jsonRes = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** One fake network: Google keys and token endpoint, Access keys, Supabase RPCs, GitHub. */
function fakeNet({ idToken = null, keys = [KEY_A.jwk], db = {}, dbFail = null, dbMissing = [] } = {}) {
  const calls = [];
  async function fetchImpl(url, init = {}) {
    const u = String(url);
    calls.push({ url: u, init });
    if (u === GOOGLE_CERTS || u.endsWith('/cdn-cgi/access/certs')) return jsonRes(200, { keys });
    if (u === GOOGLE_TOKEN) return idToken ? jsonRes(200, { id_token: idToken }) : jsonRes(400, { error: 'invalid_grant' });
    const m = /\/rest\/v1\/rpc\/([a-z_]+)$/.exec(u);
    if (m) {
      if (dbFail && dbFail[m[1]]) return jsonRes(400, { code: 'P0001', message: dbFail[m[1]] });
      // A function whose migration is not applied yet: what PostgREST answers.
      if (dbMissing.includes(m[1])) {
        return jsonRes(404, { code: 'PGRST202', message: `Could not find the function public.${m[1]}(p_actor, p_gym) in the schema cache`, hint: null, details: null });
      }
      const answer = db[m[1]];
      const body = JSON.parse(init.body || '{}');
      return jsonRes(200, typeof answer === 'function' ? answer(body) : answer ?? null);
    }
    if (u.includes('api.github.com')) return jsonRes(200, [{ tag_name: 'v0.70.0', published_at: '2026-10-20T00:00:00Z', assets: [{ name: 'forgeai-v0.70.0.apk', download_count: 12 }, { name: 'x.aab', download_count: 3 }] }]);
    if (u.includes('/storage/v1/object/')) return jsonRes(200, []);
    throw new Error(`unexpected fetch ${u}`);
  }
  return { calls, fetchImpl, rpcCalls: (fn) => calls.filter((c) => c.url.endsWith(`/rpc/${fn}`)) };
}

const googleClaims = (extra = {}) => ({
  iss: 'https://accounts.google.com',
  aud: 'client-123.apps.googleusercontent.com',
  sub: '1234',
  email: OWNER,
  email_verified: true,
  iat: NOW - 10,
  exp: NOW + 3600,
  auth_time: NOW - 10,
  ...extra,
});

async function sessionCookie(e = env(), email = OWNER, authAt = NOW - 10) {
  return (await makeSession(e, email, authAt, NOW)).split(';')[0];
}

const quiet = async (fn) => {
  const was = [console.warn, console.error, console.log];
  console.warn = () => {};
  console.error = () => {};
  console.log = () => {};
  try {
    return await fn();
  } finally {
    [console.warn, console.error, console.log] = was;
  }
};

// ------------------------------------------------------------------ sealed cookies
test('a sealed value opens only with the same secret, unchanged and before it expires', async () => {
  const t = await seal({ email: OWNER, exp: NOW + 60 }, 'secret-1');
  assert.deepEqual(await unseal(t, 'secret-1', NOW), { email: OWNER, exp: NOW + 60 });
  assert.equal(await unseal(t, 'secret-2', NOW), null);
  assert.equal(await unseal(t, 'secret-1', NOW + 61), null);
  const [body, sig] = t.split('.');
  const forged = b64url(enc.encode(JSON.stringify({ email: 'attacker@example.com', exp: NOW + 60 })));
  assert.equal(await quiet(() => unseal(`${forged}.${sig}`, 'secret-1', NOW)), null);
  assert.equal(await unseal(`${body}.${sig}.x`, 'secret-1', NOW), null);
  assert.equal(await quiet(() => unseal('not-a-token', 'secret-1', NOW)), null);
});

test('the allow-list: exact addresses, any case; an empty list lets nobody in; logs show a masked address', () => {
  assert.equal(isAllowed(env(), 'OWNER@example.com'), true);
  assert.equal(isAllowed(env(), 'owner@example.co'), false);
  assert.equal(isAllowed(env({ HQ_ALLOWED_EMAIL: '' }), OWNER), false);
  assert.equal(isAllowed(env({ HQ_ALLOWED_EMAIL: 'a@b.com, owner@example.com' }), OWNER), true);
  assert.equal(maskEmail('owner@example.com'), 'o***@example.com');
});

test('missing settings are named (never their values)', () => {
  assert.deepEqual(missingSettings(env()), []);
  assert.deepEqual(missingSettings(env({ SUPABASE_HQ_KEY: '', GOOGLE_CLIENT_SECRET: undefined })), ['SUPABASE_HQ_KEY', 'GOOGLE_CLIENT_SECRET']);
  assert.ok(missingSettings(env({ HQ_SESSION_SECRET: 'short' }))[0].startsWith('HQ_SESSION_SECRET'));
  assert.deepEqual(missingSettings(env({ AUTH_MODE: 'access', HQ_SESSION_SECRET: '', ACCESS_TEAM: 'forge', ACCESS_AUD: 'aud' })), []);
});

// ------------------------------------------------------------------ RS256 tokens
test('a token is accepted only with a good signature, issuer, audience and time', async () => {
  clearJwksCache();
  const net = fakeNet();
  const opts = { certsUrl: GOOGLE_CERTS, issuers: ['https://accounts.google.com'], audience: 'client-123.apps.googleusercontent.com', nowSec: NOW, fetchImpl: net.fetchImpl };
  assert.equal((await verifyJwt(await jwt(KEY_A, googleClaims()), opts)).email, OWNER);
  await assert.rejects(verifyJwt(await jwt(KEY_B, googleClaims(), 'key-a'), opts), /signature/);
  await assert.rejects(verifyJwt(await jwt(KEY_B, googleClaims()), opts), /unknown key/);
  await assert.rejects(verifyJwt(await jwt(KEY_A, googleClaims({ aud: 'someone-else' })), opts), /audience/);
  await assert.rejects(verifyJwt(await jwt(KEY_A, googleClaims({ iss: 'https://evil.example' })), opts), /issuer/);
  await assert.rejects(verifyJwt(await jwt(KEY_A, googleClaims({ exp: NOW - 120 })), opts), /expired/);
  const none = `${b64url(enc.encode(JSON.stringify({ alg: 'none', kid: 'key-a' })))}.${b64url(enc.encode(JSON.stringify(googleClaims())))}.`;
  await assert.rejects(verifyJwt(none, opts), /alg/);
});

test('keys that rotate are fetched again once', async () => {
  clearJwksCache();
  let keys = [KEY_A.jwk];
  const fetchImpl = async () => jsonRes(200, { keys });
  const opts = { certsUrl: GOOGLE_CERTS, issuers: ['https://accounts.google.com'], audience: 'client-123.apps.googleusercontent.com', nowSec: NOW, fetchImpl };
  await verifyJwt(await jwt(KEY_A, googleClaims()), opts);
  keys = [KEY_B.jwk];
  assert.equal((await verifyJwt(await jwt(KEY_B, googleClaims()), opts)).email, OWNER);
});

// ------------------------------------------------------------------ Google sign-in
test('sign-in starts at Google with PKCE, a state and a nonce; a fresh sign-in asks again', async () => {
  const s = await googleStart(env(), ORIGIN, { back: '/#gym' }, NOW);
  const u = new URL(s.location);
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('redirect_uri'), `${ORIGIN}/auth/callback`);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('scope'), 'openid email');
  assert.ok(u.searchParams.get('state').length > 20 && u.searchParams.get('nonce').length > 20);
  assert.ok(s.cookie.startsWith(`${OAUTH_COOKIE}=`) && /HttpOnly; Secure; SameSite=Lax/.test(s.cookie));
  assert.ok(!s.location.includes('google-secret'), 'the client secret never goes to the browser');
  // Google blocks the sign-in when max_age is over a day (31 Oct 2026).
  assert.ok(Number(u.searchParams.get('max_age')) <= 86400, 'max_age at most one day');
  const f = new URL((await googleStart(env(), ORIGIN, { fresh: true }, NOW)).location);
  assert.equal(f.searchParams.get('prompt'), 'login');
  assert.equal(f.searchParams.get('max_age'), '0');
  // Only a path on this site is kept to go back to.
  const sealed = (await googleStart(env(), ORIGIN, { back: 'https://evil.example' }, NOW)).cookie.split(';')[0].split('=')[1];
  assert.equal((await unseal(sealed, env().HQ_SESSION_SECRET, NOW)).back, '/');
});

async function callback(claims, { stateOk = true, e = env(), idKey = KEY_A } = {}) {
  clearJwksCache();
  const start = await googleStart(e, ORIGIN, {}, NOW);
  const u = new URL(start.location);
  const saved = await unseal(start.cookie.split(';')[0].split('=')[1], e.HQ_SESSION_SECRET, NOW);
  const token = await jwt(idKey, { ...claims, nonce: claims.nonce ?? saved.nonce });
  const net = fakeNet({ idToken: token, db: { hq_log: null } });
  const req = new Request(`${ORIGIN}/auth/callback?code=abc&state=${stateOk ? u.searchParams.get('state') : 'wrong'}`, {
    headers: { Cookie: start.cookie.split(';')[0] },
  });
  return { net, req, result: await googleFinish(req, e, { fetchImpl: net.fetchImpl, nowSec: NOW }) };
}

test('Google comes back: the allowed, verified address signs in; anything else is refused', async () => {
  const ok = await callback(googleClaims());
  assert.equal(ok.result.email, OWNER);
  assert.equal(ok.result.authAt, NOW - 10);
  const exchange = ok.net.calls.find((c) => c.url === GOOGLE_TOKEN);
  assert.match(String(exchange.init.body), /code_verifier=/);
  assert.equal((await callback(googleClaims({ email: 'stranger@example.com' }))).result.refused, true);
  assert.match((await callback(googleClaims({ email_verified: false }))).result.error, /not verified/);
  assert.match((await callback(googleClaims({ nonce: 'other' }))).result.error, /nonce/);
  assert.match((await callback(googleClaims(), { stateOk: false })).result.error, /state/);
  assert.match((await callback(googleClaims(), { idKey: KEY_B })).result.error, /BAD_TOKEN/);
  const noCookie = await googleFinish(new Request(`${ORIGIN}/auth/callback?code=a&state=b`), env(), { fetchImpl: fakeNet().fetchImpl, nowSec: NOW });
  assert.match(noCookie.error, /no sign-in in progress/);
});

test('the callback page: signs in only after the audit log has the sign-in', async () => {
  clearJwksCache();
  const e = env();
  const start = await googleStart(e, ORIGIN, { back: '/#system' }, NOW);
  const state = new URL(start.location).searchParams.get('state');
  const saved = await unseal(start.cookie.split(';')[0].split('=')[1], e.HQ_SESSION_SECRET, NOW);
  const token = await jwt(KEY_A, googleClaims({ nonce: saved.nonce }));
  const req = () => new Request(`${ORIGIN}/auth/callback?code=abc&state=${state}`, { headers: { Cookie: start.cookie.split(';')[0], 'CF-Connecting-IP': '203.0.113.9' } });
  const net = fakeNet({ idToken: token, db: { hq_log: null } });
  const res = await handle(req(), e, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('Location'), '/#system');
  assert.ok(res.headers.getSetCookie().some((c) => c.startsWith(`${SESSION_COOKIE}=`)));
  const logged = net.rpcCalls('hq_log')[0];
  assert.equal(JSON.parse(logged.init.body).p_action, 'sign_in');
  assert.equal(logged.init.headers['x-hq-client-ip'], '203.0.113.9');
  // Gym server down: no session.
  clearJwksCache();
  const down = fakeNet({ idToken: token, dbFail: { hq_log: 'connection refused' } });
  const res2 = await quiet(() => handle(req(), e, { fetchImpl: down.fetchImpl, now: new Date(NOW * 1000) }));
  assert.equal(res2.status, 503);
  assert.ok(!res2.headers.getSetCookie().some((c) => c.startsWith(`${SESSION_COOKIE}=`) && !c.includes('Max-Age=0')));
});

// ------------------------------------------------------------------ the door on every request
test('nothing is served without a verified session; a removed address stops at once', async () => {
  const net = fakeNet({ db: { hq_gyms: [] } });
  const page = await handle(new Request(`${ORIGIN}/`), env(), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal(page.status, 302);
  assert.match(page.headers.get('Location'), /^\/auth\/login/);
  const api = await handle(new Request(`${ORIGIN}/api/gyms`), env(), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal(api.status, 401);
  assert.equal(net.rpcCalls('hq_gyms').length, 0, 'the gym server is not asked before sign-in');
  const cookie = await sessionCookie();
  const ok = await handle(new Request(`${ORIGIN}/`, { headers: { Cookie: cookie } }), env(), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal(ok.status, 200);
  const removed = await handle(new Request(`${ORIGIN}/api/gyms`, { headers: { Cookie: cookie } }), env({ HQ_ALLOWED_EMAIL: 'new@example.com' }), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal(removed.status, 401);
  // A header that only says who you are is never trusted in Google mode.
  const header = await handle(new Request(`${ORIGIN}/api/gyms`, { headers: { 'Cf-Access-Authenticated-User-Email': OWNER } }), env(), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal(header.status, 401);
});

test('not set up: a plain page, and the log names what is missing', async () => {
  const lines = [];
  const was = console.error;
  console.error = (...a) => lines.push(a.join(' '));
  try {
    const res = await handle(new Request(`${ORIGIN}/`), env({ SUPABASE_HQ_KEY: '' }), { fetchImpl: fakeNet().fetchImpl });
    assert.equal(res.status, 503);
  } finally {
    console.error = was;
  }
  assert.ok(lines.some((l) => l.includes('SUPABASE_HQ_KEY')));
});

test('a POST from another page is refused (same origin, JSON only)', async () => {
  const net = fakeNet({ db: { hq_end_access: null } });
  const cookie = await sessionCookie();
  const post = (headers) => new Request(`${ORIGIN}/api/access/end`, { method: 'POST', body: JSON.stringify({ gymId: GYM }), headers: { Cookie: cookie, ...headers } });
  const run = (r) => quiet(() => handle(r, env(), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
  assert.equal((await run(post({ 'Content-Type': 'application/json' }))).status, 403);
  assert.equal((await run(post({ Origin: 'https://evil.example', 'Content-Type': 'application/json' }))).status, 403);
  assert.equal((await run(post({ Origin: ORIGIN, 'Content-Type': 'text/plain' }))).status, 403);
  assert.equal((await run(post({ Origin: ORIGIN, 'Content-Type': 'application/json' }))).status, 200);
  assert.equal(sameOrigin(new Request(`${ORIGIN}/api/me`), new URL(`${ORIGIN}/api/me`)), true);
});

test('Cloudflare Access mode: the Worker verifies Access token itself', async () => {
  clearJwksCache();
  const e = env({ AUTH_MODE: 'access', ACCESS_TEAM: 'forgeteam', ACCESS_AUD: 'aud-tag-1', HQ_SESSION_SECRET: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });
  const team = 'https://forgeteam.cloudflareaccess.com';
  const claims = { iss: team, aud: ['aud-tag-1'], email: OWNER, iat: NOW - 5, exp: NOW + 600 };
  const net = fakeNet({ db: { hq_gyms: [] } });
  const go = (headers) => quiet(() => handle(new Request(`${ORIGIN}/api/gyms`, { headers }), e, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
  assert.equal((await go({ 'Cf-Access-Jwt-Assertion': await jwt(KEY_A, claims) })).status, 200);
  assert.equal(net.calls.find((c) => c.url.endsWith('/cdn-cgi/access/certs')).url, `${team}/cdn-cgi/access/certs`);
  assert.equal((await go({})).status, 401);
  assert.equal((await go({ 'Cf-Access-Jwt-Assertion': await jwt(KEY_B, claims, 'key-a') })).status, 401);
  assert.equal((await go({ 'Cf-Access-Jwt-Assertion': await jwt(KEY_A, { ...claims, aud: ['other-app'] }) })).status, 401);
  assert.equal((await go({ 'Cf-Access-Jwt-Assertion': await jwt(KEY_A, { ...claims, email: 'x@example.com' }) })).status, 401);
  const who = await whoIsIt(new Request(ORIGIN, { headers: { 'Cf-Access-Jwt-Assertion': await jwt(KEY_A, claims) } }), e, { fetchImpl: net.fetchImpl, nowSec: NOW });
  assert.deepEqual(who, { email: OWNER, authAt: NOW - 5, madeAt: NOW - 5 });
});

test('every answer carries the strict headers', async () => {
  const res = secure(new Response('x'));
  assert.equal(res.headers.get('Content-Security-Policy'), CSP);
  assert.match(CSP, /connect-src 'self'/);
  assert.match(CSP, /frame-ancestors 'none'/);
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const viaDefault = await worker.fetch(new Request(`${ORIGIN}/`), env({ SUPABASE_URL: '' }));
  assert.equal(viaDefault.headers.get('X-Frame-Options'), 'DENY');
});

// ------------------------------------------------------------------ the API
const who = { email: OWNER, authAt: NOW - 10 };
const api = (method, path, body, e, net, now = new Date(NOW * 1000)) =>
  quiet(() => handleApi(new Request(`${ORIGIN}${path}`, { method, body: body ? JSON.stringify(body) : undefined }), e, who, { fetchImpl: net.fetchImpl, now, clientIp: '198.51.100.7' }));

test('the gym server is called with the HQ key and the verified email; the key never reaches the page', async () => {
  const net = fakeNet({ db: { hq_gyms: [{ gymId: GYM, joinCode: 'ABC123', name: 'Iron' }] } });
  const res = await api('GET', '/api/gyms', null, env(), net);
  const body = await res.text();
  assert.equal(res.status, 200);
  const call = net.rpcCalls('hq_gyms')[0];
  assert.equal(call.init.headers.apikey, HQ_KEY);
  assert.equal(JSON.parse(call.init.body).p_actor, OWNER);
  assert.equal(call.init.headers['x-hq-client-ip'], '198.51.100.7');
  assert.ok(!body.includes(HQ_KEY));
  assert.equal(JSON.parse(body).gyms[0].aiLimit, null, 'no Cloudflare database bound: AI columns empty, page still works');
});

// R-1394 (owner, 28 Dec 2026): what a gym takes from its members is the gym's own business.
test('the money a gym took never goes to the page: not in the list, not for one gym, not after a change', async () => {
  const row = { gymId: GYM, joinCode: 'ABC123', name: 'Iron', owners: [], recentHq: [], membersRegister: 40, checkins7: 30, receiptsCancelledThisMonth: 2, moneyThisMonthP: 4500000, moneyLastMonthP: 1200000 };
  const net = fakeNet({ db: { hq_gyms: [row], hq_gym: row, hq_set_gym_status: row, hq_set_trial: row, hq_set_plan: row } });
  const asks = [
    ['GET', '/api/gyms', null],
    ['GET', `/api/gym?id=${GYM}`, null],
    ['POST', '/api/gym/status', { gymId: GYM, status: 'active', reason: 'Checked' }],
    ['POST', '/api/gym/trial', { gymId: GYM, endsAt: '2027-02-23T18:30:00.000Z', reason: 'Moving 300 members' }],
    ['POST', '/api/gym/plan', { gymId: GYM, plan: 'starter', billing: 'lifetime', reason: 'Paid' }],
  ];
  for (const [method, path, sent] of asks) {
    const res = await api(method, path, sent, env(), net);
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(!/money(This|Last)MonthP|4500000|1200000/.test(body), path);
    const said = JSON.parse(body);
    const g = said.gym ?? said.gyms?.[0] ?? said;
    assert.deepEqual([g.name, g.membersRegister, g.checkins7, g.receiptsCancelledThisMonth], ['Iron', 40, 30, 2], 'the other numbers stay');
  }
});

test('gym groups (0031): passed to the page; a server without 0031 answers no groups, the list still works', async () => {
  const groups = [{ groupId: 'grp-1', name: 'Iron Temple', branches: [{ gymId: GYM, name: 'Iron', membersRegister: 5, membersApp: 1 }] }];
  const net = fakeNet({ db: { hq_gyms: [{ gymId: GYM, joinCode: 'ABC123', name: 'Iron' }], hq_groups: groups } });
  const body = await (await api('GET', '/api/gyms', null, env(), net)).json();
  assert.deepEqual(body.groups, groups);
  assert.equal(JSON.parse(net.rpcCalls('hq_groups')[0].init.body).p_actor, OWNER, 'audited under the verified email');
  const before = fakeNet({ db: { hq_gyms: [{ gymId: GYM, joinCode: 'ABC123', name: 'Iron' }] }, dbMissing: ['hq_groups'] });
  const res = await api('GET', '/api/gyms', null, env(), before);
  assert.equal(res.status, 200);
  const old = await res.json();
  assert.equal(old.groups, null);
  assert.equal(old.gyms.length, 1);
});

test('a refusal comes back as its code, never the raw database message', async () => {
  assert.equal(refusalCode('SUSPENDED'), 'SUSPENDED');
  assert.equal(refusalCode('STILL_ROWS 3 in crm_records'), 'STILL_ROWS');
  assert.equal(refusalCode('permission denied for function hq_gyms'), 'UNKNOWN');
  const net = fakeNet({ dbFail: { hq_set_gym_status: 'NEED_REASON' } });
  const res = await api('POST', '/api/gym/status', { gymId: GYM, status: 'suspended', reason: '' }, env(), net);
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'NEED_REASON' });
  const odd = fakeNet({ dbFail: { hq_gyms: 'relation "x" does not exist at character 5' } });
  assert.deepEqual(await (await api('GET', '/api/gyms', null, env(), odd)).json(), { error: 'UNKNOWN' });
  await assert.rejects(rpc(env(), 'owner_gym', {}, { fetchImpl: net.fetchImpl }), /INVALID/);
});

test('emergency support access needs a sign-in from the last 15 minutes', async () => {
  const net = fakeNet({ db: { hq_open_emergency: { open: true } } });
  const body = { gymId: GYM, reasonKind: 'legal', reason: 'Police letter dated 22 Oct', minutes: 30 };
  const stale = await quiet(() => handleApi(new Request(`${ORIGIN}/api/access/open`, { method: 'POST', body: JSON.stringify(body) }), env(), { email: OWNER, authAt: NOW - FRESH_SECONDS - 5 }, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
  assert.equal(stale.status, 401);
  assert.deepEqual(await stale.json(), { error: 'FRESH' });
  assert.equal(net.rpcCalls('hq_open_emergency').length, 0);
  const fresh = await api('POST', '/api/access/open', body, env(), net);
  assert.equal(fresh.status, 200);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_open_emergency')[0].init.body), { p_actor: OWNER, p_gym: GYM, p_reason_kind: 'legal', p_reason: 'Police letter dated 22 Oct', p_minutes: 30 });
});

test('a new owner code and a gym delete also need a sign-in from the last 15 minutes', async () => {
  const net = fakeNet({ db: { hq_reset_owner_signin: { code: '123456' }, hq_delete_gym: { deleted: true, files: [] } } });
  const stale = { email: OWNER, authAt: NOW - FRESH_SECONDS - 5 };
  const run = (path, body, w) => quiet(() => handleApi(new Request(`${ORIGIN}${path}`, { method: 'POST', body: JSON.stringify(body) }), env(), w, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
  for (const [path, body] of [['/api/gym/reset-signin', { gymId: GYM, called: true }], ['/api/delete-requests/delete-gym', { requestId: GYM, typedCode: 'ABC123' }]]) {
    const res = await run(path, body, stale);
    assert.equal(res.status, 401, path);
    assert.deepEqual(await res.json(), { error: 'FRESH' });
    assert.equal((await run(path, body, who)).status, 200, path);
  }
  assert.equal(net.rpcCalls('hq_reset_owner_signin').length, 1);
  assert.equal(net.rpcCalls('hq_delete_gym').length, 1);
});

// ------------------------------------------------------------------ R-1188: an owner who lost their sign-in
test('a new owner code says how HQ made sure; an open older page, which sends no choice, means the call', async () => {
  const net = fakeNet({ db: { hq_reset_owner_signin: { name: 'Asha', phone: '9800000001', code: '123456' } } });
  const send = (body) => api('POST', '/api/gym/reset-signin', { gymId: GYM, staffId: STAFF, called: true, ...body }, env(), net);
  for (const extra of [{}, { how: 'call' }, { how: 'video' }]) assert.equal((await send(extra)).status, 200);
  assert.deepEqual(net.rpcCalls('hq_reset_owner_signin').map((c) => JSON.parse(c.init.body)), ['call', 'call', 'video'].map((how) => (
    { p_actor: OWNER, p_gym: GYM, p_staff: STAFF, p_called: true, p_how: how })));
  for (const how of ['email', '', null, 1, ['call']]) {
    const res = await send({ how });
    assert.equal(res.status, 400, String(how));
    assert.deepEqual(await res.json(), { error: 'BAD_REQUEST' });
  }
  assert.equal(net.rpcCalls('hq_reset_owner_signin').length, 3, 'an unknown choice never reaches the gym server');
});

test('bring a removed owner back: a sign-in of the last 15 minutes, real ids and a choice of proof', async () => {
  const back = { name: 'Asha', phone: '9800000001', branches: 2, othersOut: 1 };
  const net = fakeNet({ db: { hq_restore_owner: back } });
  const body = { gymId: GYM, staffId: STAFF, how: 'video' };
  const stale = await quiet(() => handleApi(new Request(`${ORIGIN}/api/gym/restore-owner`, { method: 'POST', body: JSON.stringify(body) }), env(), { email: OWNER, authAt: NOW - FRESH_SECONDS - 5 }, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
  assert.equal(stale.status, 401);
  assert.deepEqual(await stale.json(), { error: 'FRESH' });
  for (const [wrong, code] of [[{ gymId: 'x' }, 'BAD_REQUEST'], [{ staffId: 'x' }, 'BAD_REQUEST'], [{ staffId: null }, 'BAD_REQUEST'], [{ how: undefined }, 'CONFIRM_CALL'], [{ how: '' }, 'CONFIRM_CALL'], [{ how: 'email' }, 'CONFIRM_CALL']]) {
    const res = await api('POST', '/api/gym/restore-owner', { ...body, ...wrong }, env(), net);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: code }, JSON.stringify(wrong));
  }
  assert.equal(net.calls.length, 0, 'nothing reached the gym server');
  const ok = await api('POST', '/api/gym/restore-owner', body, env(), net);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), back);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_restore_owner')[0].init.body), { p_actor: OWNER, p_gym: GYM, p_staff: STAFF, p_how: 'video' });
  const twice = await api('POST', '/api/gym/restore-owner', body, env(), fakeNet({ db: { hq_restore_owner: { error: 'ALREADY' } } }));
  assert.deepEqual(await twice.json(), { error: 'ALREADY' }, 'back already: the page says so');
});

test('the gym page passes on the requests for a new PIN and the removed owners', async () => {
  const newPins = [{ name: 'Asha', device: 'Android phone', state: 'waiting', askedAt: '2027-01-14T08:30:00Z', startsAt: '2027-01-15T08:30:00Z', endsAt: '2027-01-17T08:30:00Z', startedAt: null, how: null, newNumber: false }];
  const removedOwners = [{ staffId: STAFF, name: 'Ravi', phone: '9800000002', removedAt: '2027-01-12T08:30:00Z' }];
  const net = fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [], newPins, removedOwners } } });
  const { gym } = await (await api('GET', `/api/gym?id=${GYM}`, null, env(), net)).json();
  assert.deepEqual([gym.newPins, gym.removedOwners], [newPins, removedOwners]);
});

test('a refused gym delete is written to the audit log in its own call', async () => {
  const net = fakeNet({ db: { hq_log: null }, dbFail: { hq_delete_gym: 'WRONG_CODE' } });
  const res = await api('POST', '/api/delete-requests/delete-gym', { requestId: GYM, typedCode: 'NOPE00' }, env(), net);
  assert.deepEqual(await res.json(), { error: 'WRONG_CODE' });
  const logged = JSON.parse(net.rpcCalls('hq_log')[0].init.body);
  assert.equal(logged.p_action, 'delete_gym_refused');
  assert.equal(logged.p_detail.why, 'WRONG_CODE');
  assert.equal(net.calls.filter((c) => c.url.includes('/storage/')).length, 0, 'no picture is touched');
});

test('the sign-in history is passed on as the server shapes it (names only inside support access)', async () => {
  const net = fakeNet({ db: { hq_access_log: { rows: [{ id: 1, at: '2026-10-23T08:00:00Z', action: 'sign_in' }], counts7Days: { sign_in: 1 }, detailed: false } } });
  const body = await (await api('GET', `/api/gym/access-log?id=${GYM}`, null, env(), net)).json();
  assert.equal(body.detailed, false);
  assert.deepEqual(Object.keys(body.rows[0]).sort(), ['action', 'at', 'id']);
});

test('bad input is refused before the gym server is asked', async () => {
  const net = fakeNet();
  assert.equal((await api('GET', '/api/gym?id=not-a-uuid', null, env(), net)).status, 400);
  assert.equal((await api('GET', '/api/access/records?id=' + GYM + '&kind=secrets', null, env(), net)).status, 400);
  assert.equal((await api('POST', '/api/ai/limit', { gymId: GYM, perDay: 999 }, env({ WEB: {} }), net)).status, 400);
  assert.equal((await api('POST', '/api/gym/status', { gymId: GYM, status: 'deleted' }, env(), net)).status, 400);
  assert.equal((await api('DELETE', '/api/gyms', null, env(), net)).status, 404);
  assert.equal(net.calls.length, 0);
});

test('delete a gym: the pictures it returns are removed from Storage with the HQ key', async () => {
  const files = [{ bucket: 'product-photos', path: `${'ab'.repeat(24)}/shaker.jpg` }, { bucket: 'gym-logos', path: `${'cd'.repeat(24)}/logo.png` }];
  const net = fakeNet({ db: { hq_delete_gym: { deleted: true, files, tablesChecked: 30 } } });
  const res = await api('POST', '/api/delete-requests/delete-gym', { requestId: GYM, typedCode: 'abc123' }, env(), net);
  const body = await res.json();
  assert.equal(body.filesRemoved, 2);
  assert.deepEqual(body.filesLeft, []);
  const del = net.calls.filter((c) => c.url.includes('/storage/v1/object/'));
  assert.equal(del.length, 2);
  assert.equal(del[0].init.method, 'DELETE');
  assert.equal(del[0].init.headers.apikey, HQ_KEY);
  // Anything that is not one of our picture paths is never sent.
  const odd = await removeFiles(env(), [{ bucket: 'other', path: 'x' }, { bucket: 'gym-logos', path: '../../etc' }], { fetchImpl: net.fetchImpl });
  assert.deepEqual(odd, { removed: 0, left: [] });
});

// ------------------------------------------------------------------ free trial and plan (0030, R-97)
test('before 0030: the gym list says plans are not ready, and a trial change answers NOT_READY (not broken)', async () => {
  const net = fakeNet({ db: { hq_gyms: [{ gymId: GYM, joinCode: 'ABC123', name: 'Iron', status: 'active' }], hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [] } }, dbMissing: ['hq_set_trial', 'hq_set_plan'] });
  const list = await (await api('GET', '/api/gyms', null, env(), net)).json();
  assert.equal(list.plansReady, false);
  assert.equal(list.gyms.length, 1, 'the list still works');
  assert.equal((await (await api('GET', `/api/gym?id=${GYM}`, null, env(), net)).json()).plansReady, false);
  const trial = await api('POST', '/api/gym/trial', { gymId: GYM, endsAt: '2027-02-24T00:00:00Z', reason: 'Owner asked' }, env(), net);
  assert.equal(trial.status, 400);
  assert.deepEqual(await trial.json(), { error: 'NOT_READY' });
  const plan = await api('POST', '/api/gym/plan', { gymId: GYM, plan: 'pro', billing: 'yearly', paidUntil: '2027-10-24T00:00:00Z', reason: 'Paid' }, env(), net);
  assert.deepEqual(await plan.json(), { error: 'NOT_READY' });
});

test('after 0030: the list says ready; trial and plan changes go to the database as asked', async () => {
  const row = { gymId: GYM, joinCode: 'ABC123', name: 'Iron', trialStartsAt: '2026-10-24T00:00:00Z', trialEndsAt: '2027-01-24T00:00:00Z', plan: null, billing: null, paidUntil: null };
  const net = fakeNet({ db: { hq_gyms: [row], hq_set_trial: row, hq_set_plan: row } });
  assert.equal((await (await api('GET', '/api/gyms', null, env(), net)).json()).plansReady, true);
  assert.equal((await api('POST', '/api/gym/trial', { gymId: GYM, endsAt: '2027-02-24T00:00:00+05:30', reason: 'Moving 300 members' }, env(), net)).status, 200);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_set_trial')[0].init.body), { p_actor: OWNER, p_gym: GYM, p_new_end: '2027-02-23T18:30:00.000Z', p_reason: 'Moving 300 members' });
  // Lifetime has no paid-until; "no plan" sends no billing either.
  await api('POST', '/api/gym/plan', { gymId: GYM, plan: 'pro', billing: 'lifetime', paidUntil: '2030-01-01T00:00:00Z', reason: 'Lifetime deal' }, env(), net);
  await api('POST', '/api/gym/plan', { gymId: GYM, plan: '', billing: 'monthly', paidUntil: '2027-01-01T00:00:00Z', reason: 'Mistake' }, env(), net);
  const [life, none] = net.rpcCalls('hq_set_plan').map((c) => JSON.parse(c.init.body));
  assert.deepEqual([life.p_plan, life.p_billing, life.p_paid_until], ['pro', 'lifetime', null]);
  assert.deepEqual([none.p_plan, none.p_billing, none.p_paid_until], [null, null, null]);
  // F201: the retired 'ai' pack is never set anew; the database is not even asked.
  const ai = await api('POST', '/api/gym/plan', { gymId: GYM, plan: 'ai', billing: 'lifetime', reason: 'Old pack' }, env(), net);
  assert.equal(ai.status, 400);
  assert.equal(net.rpcCalls('hq_set_plan').length, 2);
  // A refusal comes back as its word.
  const capped = fakeNet({ dbFail: { hq_set_trial: 'TRIAL_CAP' } });
  assert.deepEqual(await (await api('POST', '/api/gym/trial', { gymId: GYM, endsAt: '2028-01-01T00:00:00Z', reason: 'Owner asked' }, env(), capped)).json(), { error: 'TRIAL_CAP' });
});

test('trial and plan: bad input is refused before the database is asked', async () => {
  const net = fakeNet();
  for (const body of [{ gymId: 'x', endsAt: '2027-01-01T00:00:00Z' }, { gymId: GYM, endsAt: 'soon' }, { gymId: GYM }]) {
    assert.equal((await api('POST', '/api/gym/trial', body, env(), net)).status, 400);
  }
  for (const body of [{ gymId: GYM, plan: 'gold', billing: 'monthly' }, { gymId: GYM, plan: 'pro', billing: 'weekly' }, { gymId: GYM, plan: 'pro' }]) {
    assert.equal((await api('POST', '/api/gym/plan', body, env(), net)).status, 400);
  }
  assert.equal(net.calls.length, 0);
});

// F551 (R-1223): the WhatsApp alarm's state goes to the page with the rest; without the store the page shows no line.
test('needs: says how WhatsApp is, from the two alarm entries', async () => {
  const net = fakeNet({ db: { hq_gyms: [] } });
  const kept = { 'alarm/whatsapp-down': { badSince: Date.UTC(2026, 11, 23, 6, 5), why: 'silent', badRuns: 2, told: true } };
  const BACKUP = { get: async (k) => kept[k] ?? null };
  const body = await (await api('GET', '/api/needs', null, env({ BACKUP }), net)).json();
  assert.deepEqual(body.whatsapp, { on: true, down: 'silent', replies: null, since: '2026-12-23T06:05:00.000Z' });
  assert.equal('whatsapp' in (await (await api('GET', '/api/needs', null, env(), net)).json()), false);
});

// R-1263: the AI alarm's state goes to the page too; nothing while the AI works.
test('needs: says that the AI stopped, from the alarm entry', async () => {
  const net = fakeNet({ db: { hq_gyms: [] } });
  const kept = { 'alarm/ai-down': { badSince: Date.UTC(2026, 11, 25, 5, 24), why: 'help:credit', badRuns: 2, told: true } };
  const needs = async (BACKUP) => (await api('GET', '/api/needs', null, env({ BACKUP }), net)).json();
  assert.deepEqual((await needs({ get: async (k) => kept[k] ?? null })).ai, { why: 'help:credit', since: '2026-12-25T05:24:00.000Z' });
  assert.equal('ai' in (await needs({ get: async () => null })), false);
});

// ------------------------------------------------------------------ payments to MettleUp (0060, T79)
test('payments: before 0060 the page is told it needs the update; after it, list, confirm and reject go to the database', async () => {
  const before = fakeNet({ dbMissing: ['hq_mettleup_payments', 'hq_payment_details', 'hq_mettleup_payments_waiting'], db: { hq_gyms: [] } });
  const res = await api('GET', '/api/payments', null, env(), before);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'PAY_NOT_READY' });
  assert.deepEqual(await (await api('GET', '/api/pay-details', null, env(), before)).json(), { error: 'PAY_NOT_READY' });
  assert.equal((await (await api('GET', '/api/needs', null, env(), before)).json()).paymentsWaiting, null);

  const PAY = '99999999-2222-4333-8444-555555555555';
  const net = fakeNet({ db: { hq_gyms: [], hq_mettleup_payments: [{ id: PAY }], hq_mettleup_payments_waiting: 2, hq_confirm_mettleup_payment: { id: PAY, status: 'confirmed' }, hq_reject_mettleup_payment: { id: PAY, status: 'rejected' } } });
  const list = await (await api('GET', '/api/payments?status=weird', null, env(), net)).json();
  assert.equal(list.status, 'pending', 'an unknown filter is the waiting list');
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_mettleup_payments')[0].init.body), { p_actor: OWNER, p_status: 'pending' });
  assert.equal((await (await api('GET', '/api/needs', null, env(), net)).json()).paymentsWaiting, 2);
  await api('POST', '/api/payments/confirm', { paymentId: PAY, note: ' Seen in the bank ' }, env(), net);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_confirm_mettleup_payment')[0].init.body), { p_actor: OWNER, p_payment: PAY, p_note: 'Seen in the bank' });
  await api('POST', '/api/payments/reject', { paymentId: PAY, reason: 'No money arrived' }, env(), net);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_reject_mettleup_payment')[0].init.body), { p_actor: OWNER, p_payment: PAY, p_reason: 'No money arrived' });
  assert.equal((await api('POST', '/api/payments/confirm', { paymentId: 'x' }, env(), net)).status, 400);
  const twice = fakeNet({ dbFail: { hq_confirm_mettleup_payment: 'NOT_PENDING' } });
  assert.deepEqual(await (await api('POST', '/api/payments/confirm', { paymentId: PAY }, env(), twice)).json(), { error: 'NOT_PENDING' });
});

// ------------------------------------------------------------------ payments to check (0064)
test('payments to check: off (no var BILLING) the database is not asked; before 0064 the page is told; after it, the list and the mark go to the database', async () => {
  const off = fakeNet({ db: { hq_gyms: [], hq_billing_checks: [], hq_billing_checks_waiting: 3 } });
  const offRes = await api('GET', '/api/billing-checks', null, env(), off);
  assert.equal(offRes.status, 503);
  assert.deepEqual(await offRes.json(), { error: 'CHECKS_NOT_READY' });
  assert.equal((await (await api('GET', '/api/needs', null, env(), off)).json()).paymentsToCheck, null);
  assert.equal(off.rpcCalls('hq_billing_checks').length, 0, 'switched off: hq_billing_checks is never called');
  assert.equal(off.rpcCalls('hq_billing_checks_waiting').length, 0, 'switched off: hq_billing_checks_waiting is never called');
  const on = { BILLING: 'test' };
  const before = fakeNet({ dbMissing: ['hq_billing_checks', 'hq_billing_check_done', 'hq_billing_checks_waiting'], db: { hq_gyms: [] } });
  const res = await api('GET', '/api/billing-checks', null, env(on), before);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'CHECKS_NOT_READY' });
  assert.equal((await (await api('GET', '/api/needs', null, env(on), before)).json()).paymentsToCheck, null);

  const CHK = '99999999-3333-4333-8444-555555555555';
  const net = fakeNet({ db: { hq_gyms: [], hq_billing_checks: [{ id: CHK }], hq_billing_checks_waiting: 1, hq_billing_check_done: { id: CHK, checkedHow: 'refunded' } } });
  const list = await (await api('GET', '/api/billing-checks?which=weird', null, env(on), net)).json();
  assert.equal(list.which, 'open', 'an unknown filter is the open list');
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_billing_checks')[0].init.body), { p_actor: OWNER, p_which: 'open' });
  assert.equal((await (await api('GET', '/api/needs', null, env(on), net)).json()).paymentsToCheck, 1);
  await api('POST', '/api/billing-checks/done', { id: CHK, how: 'refunded', note: ' Refund id rfnd_TEST ' }, env(on), net);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_billing_check_done')[0].init.body), { p_actor: OWNER, p_checkout: CHK, p_how: 'refunded', p_note: 'Refund id rfnd_TEST' });
  assert.equal((await api('POST', '/api/billing-checks/done', { id: CHK, how: 'forgot' }, env(on), net)).status, 400);
  assert.equal((await api('POST', '/api/billing-checks/done', { id: 'x', how: 'refunded' }, env(on), net)).status, 400);
});

test('payment details: changed only with a fresh sign-in, sent to the database as typed (fake values)', async () => {
  const net = fakeNet({ db: { hq_set_payment_details: { details: null } } });
  const body = { upiId: 'test@upi', payeeName: 'Test Payee', accountName: 'Test Account', accountNumber: '000000000000', ifsc: 'TEST0000000', bankName: 'Test Bank' };
  const stale = await quiet(() => handleApi(new Request(`${ORIGIN}/api/pay-details`, { method: 'POST', body: JSON.stringify(body) }), env(), { email: OWNER, authAt: NOW - FRESH_SECONDS - 5 }, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
  assert.deepEqual(await stale.json(), { error: 'FRESH' });
  assert.equal(net.rpcCalls('hq_set_payment_details').length, 0);
  assert.equal((await api('POST', '/api/pay-details', body, env(), net)).status, 200);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_set_payment_details')[0].init.body), {
    p_actor: OWNER, p_upi_id: 'test@upi', p_payee_name: 'Test Payee', p_account_name: 'Test Account',
    p_account_number: '000000000000', p_ifsc: 'TEST0000000', p_bank_name: 'Test Bank',
  });
});

test('Export gyms (CSV) is written to the audit log first', async () => {
  const net = fakeNet({ db: { hq_log: null } });
  const res = await api('POST', '/api/gyms/export-log', { gyms: 12, withTestGyms: false, filter: 'trial' }, env(), net);
  assert.equal(res.status, 200);
  const logged = JSON.parse(net.rpcCalls('hq_log')[0].init.body);
  assert.equal(logged.p_action, 'export_gyms');
  assert.deepEqual(logged.p_detail, { gyms: 12, withTestGyms: false, filter: 'trial' });
  assert.equal((await api('POST', '/api/gyms/export-log', { gyms: -1 }, env(), fakeNet())).status, 400);
  // The log is down: no download (the page only downloads after a 200).
  const down = fakeNet({ dbFail: { hq_log: 'boom' } });
  assert.notEqual((await api('POST', '/api/gyms/export-log', { gyms: 3 }, env(), down)).status, 200);
});

test('GitHub download counts per release (APK and all), cached 10 minutes, null when GitHub is down', async () => {
  clearReleaseMemo();
  const net = fakeNet();
  const r = await releases(env(), { fetchImpl: net.fetchImpl, nowMs: 1000 });
  assert.deepEqual(r, [{ tag: 'v0.70.0', publishedAt: '2026-10-20T00:00:00Z', apkDownloads: 12, allDownloads: 15 }]);
  await releases(env(), { fetchImpl: net.fetchImpl, nowMs: 2000 });
  assert.equal(net.calls.length, 1);
  clearReleaseMemo();
  assert.equal(await quiet(() => releases(env(), { fetchImpl: async () => jsonRes(503, {}), nowMs: 0 })), null);
});

// ------------------------------------------------------------------ Cloudflare D1 on real SQLite
const sqlite = (() => {
  try {
    return createRequire(import.meta.url)('node:sqlite');
  } catch {
    return null; // quiet: Node 20 (CI) has no built-in SQLite; the tests above still run
  }
})();

function d1(files = ['0001_feedback.sql', '0002_leads.sql', '0003_ai_usage.sql', '0004_ai_limits.sql', '0006_hq_messages.sql']) {
  const db = new sqlite.DatabaseSync(':memory:');
  for (const f of files) {
    db.exec(readFileSync(new URL(`../panel/migrations/${f}`, import.meta.url), 'utf8'));
  }
  const stmt = (sql, args) => db.prepare(sql);
  const wrap = (sql, args = []) => ({
    // One statement of a batch, as D1 answers it.
    inBatch: () => (/^\s*SELECT/i.test(sql) ? { results: stmt(sql).all(...args), meta: { changes: 0 } } : { results: [], meta: { changes: Number(stmt(sql).run(...args).changes) } }),
    all: async () => ({ results: stmt(sql).all(...args) }),
    first: async () => stmt(sql).get(...args) ?? null,
    run: async () => {
      const r = stmt(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  // D1 runs a batch as one transaction: a fault undoes all of it.
  const batch = async (list) => {
    db.exec('BEGIN');
    try {
      const out = list.map((s) => s.inBatch());
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
  return { raw: db, batch, prepare: (sql) => ({ ...wrap(sql), bind: (...args) => wrap(sql, args) }) };
}

test('D1: AI use, cost, limits, delete requests in feedback, statuses', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1();
  db.raw.exec(`INSERT INTO ai_usage (day, gym_id, kind, calls, failed, tokens_in, tokens_out, provider) VALUES
    ('2026-10-02', 'g1', 'columns', 3, 1, 12000, 3000, 'gemini'), ('2026-09-30', 'g1', 'columns', 5, 0, 1, 1, 'gemini')`);
  const by = await aiUsageByGym(db, '2026-10-01');
  assert.equal(by.g1.calls, 3);
  assert.equal(by.g1.rupees.toFixed(4), costRupees('gemini', 12000, 3000).toFixed(4));
  assert.ok(costRupees('gemini', 4000, 1000) < 1, 'one spreadsheet costs well under a rupee');
  assert.deepEqual(await aiLimits(db), {});
  await setAiLimit(db, 'g1', 5, new Date());
  await setAiLimit(db, 'g2', 0, new Date());
  assert.deepEqual(await aiLimits(db), { g1: 5, g2: 0 });
  await setAiLimit(db, 'g1', null, new Date());
  assert.deepEqual(await aiLimits(db), { g2: 0 });
  db.raw.exec(`INSERT INTO feedback (at, source, text, screen) VALUES
    ('2026-10-20T10:00:00Z', 'admin', 'DELETE REQUEST: gym "Iron", code IRON01, gym phone -, asked by Ravi (owner).', 'settings/delete-request'),
    ('2026-10-21T10:00:00Z', 'member', 'Love the app', 'settings')`);
  const dr = await deleteRequestsInFeedback(db);
  assert.equal(dr.length, 1);
  assert.equal(dr[0].joinCode, 'IRON01');
  assert.equal(dr[0].checked, false, 'anyone in the admin app could have sent it: call the owner first');
  assert.equal(await setFeedbackStatus(db, dr[0].feedbackId, 'done', 'written in HQ', new Date()), true);
  assert.equal(await setFeedbackStatus(db, dr[0].feedbackId, 'deleted', '', new Date()), false);
});

// R-1194: "Ask MettleUp to call me" of the gym panel's sign-in page. The rows come from the real server part (callMe.js).
test('an owner who cannot sign in: counted on its own, listed on its own, closed by its status, gone after 30 days', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const { handleCallMe } = await import('../panel/callMe.js');
  const db = d1(['0001_feedback.sql', '0002_leads.sql', '0003_ai_usage.sql', '0004_ai_limits.sql', '0005_feedback_input.sql', '0006_hq_messages.sql', '0008_help_answers.sql', '0009_help_replies.sql']);
  const now = new Date('2026-12-24T05:00:00Z');
  const res = await handleCallMe(new Request('https://x/api/call-me', { method: 'POST', body: JSON.stringify({ gym: 'Iron House', phone: '9829012345', when: 'any' }) }), { WEB: db, FEEDBACK_SALT: 's' }, now);
  assert.equal(res.status, 201);
  db.raw.exec("INSERT INTO feedback (at, source, text) VALUES ('2026-12-24T05:00:00Z', 'member', 'Love the app')");
  const needs = await webNeeds(db);
  assert.deepEqual([needs.callsWaiting, needs.feedbackNew, needs.helpNeedsReply], [1, 1, 0]);
  assert.deepEqual((await webTotals(db, now)).feedback, { all: 1, new: 1 }, 'not feedback on System');
  const rows = await listFeedback(db, { status: 'call-me' });
  assert.deepEqual(rows.map((r) => callRequest(r.text)), [{ gym: 'Iron House', number: '9829012345', other: '', time: 'Any time, 8 am to 10 pm' }]);
  assert.equal(await setFeedbackStatus(db, rows[0].id, 'done', '', now), true);
  assert.equal((await webNeeds(db)).callsWaiting, 0);
  // A flood of newer ones, all closed as not real, never hides an old open one: HQ lists the open ones first.
  const put = db.raw.prepare("INSERT INTO feedback (at, source, text, screen, status, ip_hash) VALUES (?, 'admin', ?, 'sign-in/call-me', ?, ?)");
  put.run(new Date(now - 5 * 3600_000).toISOString(), 'Gym: Real\nNumber: 9829012345\nBest time: Any time', 'new', 'r');
  for (let i = 0; i < 250; i++) put.run(new Date(now - i * 1000).toISOString(), `Gym: Fake ${i}`, 'spam', `f${i}`);
  assert.match((await listFeedback(db, { status: 'call-me' }))[0].text, /^Gym: Real/);
  db.raw.prepare("DELETE FROM feedback WHERE text LIKE 'Gym: Real%' OR text LIKE 'Gym: Fake%'").run();
  await nightlyWeb(db, new Date('2027-01-22T21:30:00Z'));
  assert.equal((await listFeedback(db, { status: 'call-me' })).length, 1, 'day 29: still there');
  await nightlyWeb(db, new Date('2027-01-23T21:30:00Z'));
  assert.equal((await listFeedback(db, { status: 'call-me' })).length, 0, 'after 30 days it is deleted');
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, 1, 'feedback stays');
});

// ------------------------------------------------------------------ R-1196: emails to contact@mettleup.fit (deploy/mail saves them)
const DAY = 86400000;
const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString();
let mailNo = 0;
/** One saved email, as deploy/mail/worker.js writes it. -> its id */
function putMail(db, { kind = 'person', status = 'mail', at = daysAgo(0.1), sortedAt = '', subject = 'Refund' } = {}) {
  mailNo += 1;
  const text = `From: Asha\nAddress: asha@example.com\nAnswer to: asha@example.com\nSubject: ${subject}\nProven: yes\n\nHello`;
  return Number(db.raw.prepare("INSERT INTO feedback (at, source, text, app, device, screen, status, ip_hash, input, sorted_at) VALUES (?, 'email', ?, 'copy sent', 'asha@example.com', 'mail/contact', ?, ?, ?, ?)")
    .run(at, text, status, `mail:${mailNo}`, kind, sortedAt).lastInsertRowid);
}
/** Each look is 11 minutes after the one before: "is HQ full" is counted one time in 10 minutes. */
let lookAt = Date.now();
const mailCounts = async (db) => {
  const n = await webNeeds(db, lookAt += 11 * 60000);
  return [n.mailsWaiting, n.mailsQuiet, n.mailFull];
};
const idsOf = async (db, status) => (await listFeedback(db, { status })).map((r) => r.id);

test('R-1196: an email that the mail Worker saved is counted in HQ, and its card has sender, subject and text', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  const mailWorker = (await import('../mail/worker.js')).default;
  const headers = { From: 'Asha <asha@example.com>', Subject: 'Refund', 'Message-ID': '<1@example.com>', 'Content-Type': 'text/plain' };
  const raw = `${Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\nPlease call me.`;
  await quiet(() => mailWorker.email({ from: 'asha@example.com', to: 'contact@mettleup.fit', headers: new Headers(headers), raw: new Response(raw).body, forward: async () => {} }, { WEB: db }));
  assert.deepEqual(await mailCounts(db), [1, 0, false]);
  const [row] = await listFeedback(db, { status: 'mail' });
  assert.deepEqual([row.source, row.status, row.input, row.app], ['email', 'mail', 'person', 'copy sent']);
  assert.deepEqual(mailOf(row.text), { from: 'Asha', address: 'asha@example.com', answerTo: 'asha@example.com', subject: 'Refund', proven: false, text: 'Please call me.' });
});

test('HQ is full: 200 emails of persons in 24 hours, 400 that wait, or 3,000 kept; one less is not full', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const day = d1(ALL_PANEL_MIGRATIONS);
  for (let i = 0; i < 199; i += 1) putMail(day);
  for (let i = 0; i < 200; i += 1) putMail(day, { kind: i % 2 ? 'robot' : 'doubt' });
  putMail(day, { at: daysAgo(2) });
  assert.deepEqual(await mailCounts(day), [200, 200, false], '199 in 24 hours');
  putMail(day, { status: 'done' });
  assert.deepEqual(await mailCounts(day), [200, 200, true], '200 in 24 hours, a closed one too');
  const kept = d1(ALL_PANEL_MIGRATIONS);
  for (let i = 0; i < 399; i += 1) putMail(kept, { at: daysAgo(5) });
  for (let i = 0; i < 2600; i += 1) putMail(kept, { at: daysAgo(5), status: 'done', kind: i % 2 ? 'person' : 'doubt' });
  assert.deepEqual(await mailCounts(kept), [399, 0, false], 'closed ones take no place of the waiting ones');
  const last = putMail(kept, { at: daysAgo(5), status: 'spam' });
  assert.deepEqual(await mailCounts(kept), [399, 0, true], '3,000 kept');
  assert.equal(await deleteMail(kept, last), true);
  assert.equal((await webNeeds(kept, lookAt)).mailFull, false, 'after "Delete" it is counted at once');
  putMail(kept, { at: daysAgo(5) });
  assert.equal((await webNeeds(kept, lookAt)).mailFull, true, '400 wait: seen at once');
  const big = d1(ALL_PANEL_MIGRATIONS);
  putMail(big, { at: daysAgo(5), status: 'done' });
  big.raw.prepare('UPDATE feedback SET text = ?').run('x'.repeat(4000000));
  assert.deepEqual(await mailCounts(big), [0, 0, true], '4 million letters');
});

test('HQ open the whole day: one look reads the waiting emails only; all of them are read one time in 10 minutes', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  for (let i = 0; i < 600; i += 1) putMail(db, { kind: i < 400 ? 'person' : 'robot' });
  const asked = [];
  const seen = { prepare: (sql) => {
    asked.push(sql);
    return db.prepare(sql);
  } };
  const all = () => asked.filter((sql) => /'mail:'/.test(sql)).length;
  const t = Date.now();
  for (let i = 0; i < 10; i += 1) await webNeeds(seen, t + i * 60000);
  assert.equal(all(), 1);
  asked.length = 0;
  await webNeeds(seen, t + 10 * 60000);
  assert.equal(all(), 1);
  const plans = asked.filter((sql) => /FROM feedback/.test(sql)).map((sql) => db.raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail).join(' | '));
  assert.ok(plans.length >= 4);
  assert.deepEqual(plans.filter((p) => !/^SEARCH feedback USING (COVERING )?INDEX feedback_status \(status=\?\)$/.test(p)), ['SEARCH feedback USING INDEX feedback_ip (ip_hash>? AND ip_hash<?)']);
  assert.equal(asked.filter((sql) => /'mail'/.test(sql)).length, 1, 'the others never ask for the status of an email');
});

test('the list of emails: the first 500, and it says when some are missing', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(ALL_PANEL_MIGRATIONS);
  const e = env({ WEB: web });
  const list = async (status) => (await api('GET', `/api/feedback?status=${status}`, null, e, fakeNet({ db: { hq_log: null } }))).json();
  for (let i = 0; i < 500; i += 1) putMail(web, { kind: i < 400 ? 'person' : 'robot' });
  let got = await list('mail');
  assert.deepEqual([got.rows.length, got.more], [500, false]);
  putMail(web, { status: 'done' });
  got = await list('mail');
  assert.deepEqual([got.rows.length, got.more, got.rows.filter((r) => r.status === 'mail').length], [500, true, 500]);
  const add = web.raw.prepare("INSERT INTO feedback (at, source, text) VALUES (?, 'member', 'x')");
  for (let i = 0; i < 201; i += 1) add.run(daysAgo(1));
  assert.equal((await list('new')).rows.length, 200, 'the other lists as before');
});

test('a person asks us to delete their email: the row is gone, and only an email can be deleted this way', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(ALL_PANEL_MIGRATIONS);
  const net = fakeNet({ db: { hq_log: null } });
  const e = env({ WEB: web });
  const id = putMail(web);
  const other = putMail(web);
  web.raw.prepare("INSERT INTO feedback (at, source, text) VALUES (?, 'member', 'Love the app')").run(daysAgo(1));
  const fb = web.raw.prepare("SELECT id FROM feedback WHERE source = 'member'").get().id;
  assert.equal((await api('POST', '/api/mail/delete', { id }, e, net)).status, 200);
  const logged = JSON.parse(net.rpcCalls('hq_log').at(-1).init.body);
  assert.equal(logged.p_action, 'mail_delete');
  assert.ok(!/asha|Refund|Hello/i.test(JSON.stringify(logged)), 'the log holds the id only');
  assert.ok(JSON.stringify(logged).includes(`"id":${id}`));
  for (const bad of [fb, id, 0, 1.5, '1', null]) {
    const res = await api('POST', '/api/mail/delete', { id: bad }, e, net);
    assert.equal(res.status, 400, `${bad}`);
  }
  assert.deepEqual(web.raw.prepare('SELECT id FROM feedback ORDER BY id').all().map((r) => r.id), [other, fb], 'feedback and the other email stay');
});

test('an old email marked "Not real": there for 30 more days, and can be put back', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  const id = putMail(db, { at: daysAgo(60) });
  const tap = new Date();
  const later = (n) => new Date(tap.getTime() + n * DAY);
  assert.equal(await setFeedbackStatus(db, id, 'spam', '', tap), true);
  await nightlyWeb(db, later(29));
  assert.deepEqual(await idsOf(db, 'mail'), [id], 'day 29: still there');
  assert.equal(await setFeedbackStatus(db, id, 'mail', '', later(29)), true);
  assert.deepEqual(await mailCounts(db), [1, 0, false]);
  await nightlyWeb(db, later(31));
  assert.deepEqual(await idsOf(db, 'mail'), [id], 'put back: it stays');
  await setFeedbackStatus(db, id, 'spam', '', later(31));
  await nightlyWeb(db, later(62));
  assert.deepEqual(await idsOf(db, 'mail'), []);
});

test('nobody looked: on day 31 robots are gone; a person and a failed sender stay until 1 year', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  putMail(db, { kind: 'robot', at: daysAgo(31) });
  putMail(db, { kind: 'robot', at: daysAgo(31), status: 'done' });
  const young = putMail(db, { kind: 'robot', at: daysAgo(29) });
  const person = putMail(db, { at: daysAgo(364) });
  const doubt = putMail(db, { kind: 'doubt', at: daysAgo(364) });
  putMail(db, { at: daysAgo(366) });
  putMail(db, { kind: 'doubt', at: daysAgo(366) });
  await nightlyWeb(db, new Date());
  assert.deepEqual((await idsOf(db, 'mail')).sort((a, b) => a - b), [young, person, doubt]);
});

test('a count cannot be read: the three numbers of the emails are null, and the others still come', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(); // without 0005 the query about the emails fails
  web.raw.exec("INSERT INTO leads (at, phone, gym, city, status) VALUES ('2026-11-04T08:00:00Z', '9800000001', 'A', '', 'new')");
  const needs = await quiet(async () => (await api('GET', '/api/needs', null, env({ WEB: web }), fakeNet({ db: { hq_gyms: [] } }))).json());
  assert.deepEqual([needs.mailsWaiting, needs.mailsQuiet, needs.mailFull, needs.leadsNew, needs.callsWaiting], [null, null, null, 1, 0]);
});

test('still works: the other lines and lists: no email stands under "Everything", "New" or another status', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  db.raw.exec(`INSERT INTO feedback (at, source, text, status, covered, screen) VALUES
    ('2026-12-01T10:00:00Z', 'member', 'Love the app', 'new', '', ''), ('2026-12-01T09:00:00Z', 'admin', 'How?', 'question', 'no', ''),
    ('2026-12-01T08:00:00Z', 'member', 'x', 'spam', '', ''), ('2026-12-01T07:00:00Z', 'member', 'y', 'done', '', ''),
    ('2026-12-01T06:00:00Z', 'admin', 'Gym: Iron House', 'new', '', 'sign-in/call-me');`);
  const before = [];
  const look = async () => {
    const lists = {};
    for (const s of [null, 'new', 'question', 'spam', 'done', 'needs-reply', 'call-me']) lists[s ?? 'all'] = await idsOf(db, s);
    const { mailsWaiting, mailsQuiet, mailFull, ...rest } = await webNeeds(db);
    return JSON.stringify([lists, rest, (await webTotals(db, new Date())).feedback]);
  };
  before.push(await look());
  const closed = putMail(db, { status: 'done', at: daysAgo(0.1) });
  const spam = putMail(db, { status: 'spam', at: daysAgo(0.2) });
  const robot = putMail(db, { kind: 'robot', at: daysAgo(0.3) });
  const older = putMail(db, { at: daysAgo(3) });
  const newer = putMail(db, { at: daysAgo(2) });
  const doubt = putMail(db, { kind: 'doubt', at: daysAgo(1) });
  assert.equal(await look(), before[0], 'words, counts and order as before');
  assert.deepEqual(await idsOf(db, 'mail'), [newer, older, robot, doubt, closed, spam], 'waiting persons first, then other waiting ones, then closed; newest first');
  const fb = db.raw.prepare("SELECT id FROM feedback WHERE text = 'Love the app'").get().id;
  assert.equal(await setFeedbackStatus(db, fb, 'mail', '', new Date()), false, 'only an email can wait as an email');
  assert.equal(await look(), before[0]);
});

test('still works: the nightly clean-up: feedback after 1 year, a call after 30 days, a demo request without a deal after 12 months', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  const add = db.raw.prepare("INSERT INTO feedback (at, source, text, status, sorted_at, screen) VALUES (?, 'member', ?, ?, ?, ?)");
  add.run(daysAgo(366), 'over a year', 'new', '', '');
  add.run(daysAgo(60), 'spam feedback', 'spam', daysAgo(59), '');
  add.run(daysAgo(31), 'call', 'done', daysAgo(31), 'sign-in/call-me');
  const lead = db.raw.prepare("INSERT INTO leads (at, phone, gym, city, status) VALUES (?, '9800000001', ?, '', ?)");
  lead.run(daysAgo(366), 'A', 'lost');
  lead.run(daysAgo(366), 'B', 'won');
  putMail(db, { kind: 'robot', at: daysAgo(40) });
  assert.deepEqual(await nightlyWeb(db, new Date()), { feedback: 1, leads: 1, aiUsage: 0 });
  assert.deepEqual(db.raw.prepare('SELECT text FROM feedback').all().map((r) => r.text), ['spam feedback']);
  assert.deepEqual(db.raw.prepare('SELECT gym FROM leads').all().map((r) => r.gym), ['B']);
});

test('HQ messages (R-243): checked words and links', () => {
  assert.equal(checkMessage({ title: 'Hi', body: 'Some words' }).error, 'BAD_TITLE');
  assert.equal(checkMessage({ title: 'New: gym timings', body: '' }).error, 'BAD_BODY');
  assert.deepEqual(checkMessage({ title: '  New:   gym timings ', body: 'Line one\r\n\r\n\r\n\r\nLine  two' }).value, { title: 'New: gym timings', body: 'Line one\n\nLine two', link: '', label: '' });
  assert.equal(checkMessage({ title: 'Title', body: 'Body', link: '/plans' }).error, 'BAD_LINK', 'a link needs button words');
  assert.equal(checkMessage({ title: 'Title', body: 'Body', link: 'javascript:alert(1)', label: 'Go' }).error, 'BAD_LINK');
  assert.equal(checkMessage({ title: 'Title', body: 'Body', link: 'http://mettleup.fit', label: 'Go' }).error, 'BAD_LINK');
  assert.equal(checkMessage({ title: 'Title', body: 'Body', link: 'https://u:p@x.example', label: 'Go' }).error, 'BAD_LINK');
  assert.equal(checkMessage({ title: 'Title', body: 'Body', link: '/plans', label: 'Open plans' }).value.link, '/plans');
  assert.equal(checkMessage({ title: 'Title', body: 'Body', link: 'https://mettleup.fit/help', label: 'Read' }).value.label, 'Read');
  assert.equal(checkMessage({ title: 'x'.repeat(200), body: 'y'.repeat(900) }).value.body.length, 500);
});

test('HQ messages: send, list, take back; each step written in the log first', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1();
  const net = fakeNet({ db: { hq_log: null } });
  const e = env({ WEB: web });
  assert.equal((await api('POST', '/api/messages/send', { title: 'Hi', body: 'Body' }, e, net)).status, 400);
  const sent = await api('POST', '/api/messages/send', { title: 'New: gym timings', body: 'Set your hours in Settings.', link: '/settings', label: 'Open Settings' }, e, net);
  assert.equal(sent.status, 200);
  const { id } = await sent.json();
  assert.equal(id, 1);
  assert.equal(JSON.parse(net.rpcCalls('hq_log').at(-1).init.body).p_action, 'hq_message_sent');
  const list = await (await api('GET', '/api/messages', null, e, net)).json();
  assert.equal(list.rows[0].title, 'New: gym timings');
  assert.equal(list.rows[0].removed_at, null);
  assert.equal((await api('POST', '/api/messages/remove', { id }, e, net)).status, 200);
  assert.equal(JSON.parse(net.rpcCalls('hq_log').at(-1).init.body).p_action, 'hq_message_removed');
  assert.equal((await api('POST', '/api/messages/remove', { id }, e, net)).status, 400, 'already taken back: GONE');
  assert.ok((await (await api('GET', '/api/messages', null, e, net)).json()).rows[0].removed_at);
  web.raw.exec('DROP TABLE hq_messages');
  const before = await api('GET', '/api/messages', null, e, net);
  assert.equal(before.status, 503);
  assert.deepEqual(await before.json(), { error: 'MSG_NOT_READY' });
});

test('D1 nightly clean-up: old feedback, old leads without a deal, old AI use', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const db = d1(ALL_PANEL_MIGRATIONS);
  const now = new Date('2026-10-23T00:00:00Z');
  db.raw.exec(`INSERT INTO feedback (at, source, text) VALUES ('2025-10-01T00:00:00Z', 'member', 'old'), ('2026-10-01T00:00:00Z', 'member', 'new');
    INSERT INTO leads (at, phone, gym, city, status) VALUES ('2025-09-01T00:00:00Z', '9800000001', 'A', '', 'lost'),
      ('2025-09-01T00:00:00Z', '9800000002', 'B', '', 'won'), ('2026-09-01T00:00:00Z', '9800000003', 'C', '', 'new');
    INSERT INTO ai_usage (day, gym_id) VALUES ('2025-01-01', 'g'), ('2026-10-01', 'g');`);
  assert.deepEqual(await nightlyWeb(db, now), { feedback: 1, leads: 1, aiUsage: 1 });
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 2);
});

test('R-1236: the clean-up of the panel is seen by its result: crash reports, codes and taps past their time', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const now = new Date('2026-12-24T21:30:00Z');
  const ago = (days) => now.getTime() - days * 86_400_000;
  const seen = async (sql) => {
    const db = d1(['0001_feedback.sql', '0012_phone_codes.sql', '0013_phone_inbound.sql']);
    db.raw.exec(sql);
    return panelLeftovers(db, now);
  };
  const crash = (days) => `INSERT INTO feedback (at, source, text, status) VALUES ('${new Date(ago(days)).toISOString()}', 'member', 'x', 'crash')`;
  assert.deepEqual(await seen(crash(91)), { old: false }, 'the night of the 90th day may still come');
  assert.deepEqual(await seen(crash(93)), { old: true });
  assert.deepEqual(await seen(crash(93).replace("'crash')", "'new')")), { old: false }, 'normal feedback has its own time');
  assert.deepEqual(await quiet(() => seen('DROP TABLE phone_codes')), { error: 'failed' });
  // R-1329: a locked number goes within 30 minutes; one that is still there after 60 minutes = the 10-minute job stands still.
  const box = (minutes, sealed) => `INSERT INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at, state, verified_at, sender_box)
    VALUES ('i', 'p', 'join', 'c', ${ago(0) - 70 * 60_000}, ${ago(0) - 60 * 60_000}, 'verified', ${ago(0) - minutes * 60_000}, ${sealed})`;
  assert.deepEqual(await seen(box(61, "'locked'")), { old: true });
  assert.deepEqual(await seen(box(59, "'locked'")), { old: false });
  assert.deepEqual(await seen(box(61, 'NULL')), { old: false }, 'an empty box holds no number');
  // It counts on its own, also when the clean-up of the gym server fails.
  assert.deepEqual(failedParts({ ok: true }, {}, { old: true }), ['codes']);
  assert.deepEqual(failedParts({ ok: true }, {}, { old: false }), []);
  assert.deepEqual(failedParts(null, {}, { old: true }), ['server', 'keep', 'door', 'ai', 'tests', 'codes']);
  assert.match(cleanupLines({ failed: ['codes'], nights: 2, since: '2026-12-22T21:30:00.000Z' })[0].words, /Not deleted: old crash reports and WhatsApp codes\./);
});

test('the Cron Trigger: Cloudflare clean-up first, then the gym server, which writes both into its audit row', async () => {
  const fakeWeb = { prepare: () => ({ bind: () => ({ run: async () => ({ meta: { changes: 2 } }), first: async () => null }) }) };
  const net = fakeNet({ db: { hq_nightly_cleanup: (b) => ({ ok: true, web: b.p_detail }) } });
  const out = await quiet(() => nightly(env({ WEB: fakeWeb }), { fetchImpl: net.fetchImpl, now: new Date('2026-10-23T21:30:00Z') }));
  assert.deepEqual(out.web, { feedback: 2, leads: 2, aiUsage: 2 });
  assert.equal(net.rpcCalls('hq_nightly_cleanup')[0].init.headers.apikey, HQ_KEY);
  // The test-gym purge runs after it (R-423); its failure never fails the clean-up.
  assert.equal(net.rpcCalls('hq_purge_qa_gyms').length, 1);
  const purgeDown = fakeNet({ db: { hq_nightly_cleanup: { ok: true } }, dbFail: { hq_purge_qa_gyms: 'boom' } });
  const kept = await quiet(() => nightly(env(), { fetchImpl: purgeDown.fetchImpl }));
  assert.equal(kept.ok, true);
  assert.deepEqual(kept.qaGyms, { error: 'failed' });
  // The old AI request purge runs last (R-477); its failure never fails the clean-up either.
  assert.equal(net.rpcCalls('hq_ai_purge_old').length, 1);
  const aiDown = fakeNet({ db: { hq_nightly_cleanup: { ok: true } }, dbFail: { hq_ai_purge_old: 'boom' } });
  const kept2 = await quiet(() => nightly(env(), { fetchImpl: aiDown.fetchImpl }));
  assert.equal(kept2.ok, true);
  assert.deepEqual(kept2.aiOld, { error: 'failed' });
  // R-631 D7 (0111): door punches and machine visits older than 13 months, last; its failure never fails the clean-up.
  assert.equal(net.rpcCalls('hq_door_punch_purge').length, 1);
  const doorDown = fakeNet({ db: { hq_nightly_cleanup: { ok: true } }, dbFail: { hq_door_punch_purge: 'boom' } });
  const kept3 = await quiet(() => nightly(env(), { fetchImpl: doorDown.fetchImpl }));
  assert.equal(kept3.ok, true);
  assert.deepEqual(kept3.doorOld, { error: 'failed' });
  // R-944 (0136): the keep-for rules run last, only after a good backup; a failed rule is reported, never thrown.
  assert.equal(net.rpcCalls('hq_keep_rules_run').length, 1);
  const noCopy = fakeNet({ db: { hq_nightly_cleanup: { ok: true } } });
  const skipped = await quiet(() => nightly(env(), { fetchImpl: noCopy.fetchImpl, backupOk: false }));
  assert.deepEqual(skipped.keepRules, { skipped: 'backup failed' });
  assert.equal(noCopy.rpcCalls('hq_keep_rules_run').length, 0, 'nothing deleted on a night with no copy');
  const keepDown = fakeNet({ db: { hq_nightly_cleanup: { ok: true } }, dbFail: { hq_keep_rules_run: 'boom' } });
  const kept4 = await quiet(() => nightly(env(), { fetchImpl: keepDown.fetchImpl, backupOk: true }));
  assert.equal(kept4.ok, true);
  assert.deepEqual(kept4.keepRules, { error: 'failed' });
  const down = fakeNet({ dbFail: { hq_nightly_cleanup: 'boom' } });
  await assert.rejects(quiet(() => nightly(env(), { fetchImpl: down.fetchImpl })));
  // R-1236: two bad nights in a row are kept for "Needs you"; a good night clears them; a file that is not live is no failure.
  const box = new Map();
  const BACKUP = { get: async (k) => (box.has(k) ? JSON.parse(box.get(k)) : null), put: async (k, v) => void box.set(k, v) };
  const night = (net2, day) => quiet(() => nightly(env({ BACKUP }), { fetchImpl: net2.fetchImpl, backupOk: true, now: new Date(`2026-12-${day}T21:30:00Z`) })).catch(() => null);
  const good = fakeNet({ db: { hq_nightly_cleanup: { ok: true }, hq_keep_rules_run: { ok: true } } });
  const told = (day) => cleanupAlert({ BACKUP }, new Date(`2026-12-${day}T06:00:00Z`));
  await night(keepDown, 20);
  assert.equal(await told(21), null, 'one bad night: the next one makes it good');
  await night(aiDown, 21);
  assert.equal(await told(22), null, 'another part on another night is no second night');
  await night(keepDown, 22);
  await night(keepDown, 23);
  assert.deepEqual(await told(24), { failed: ['keep'], nights: 2, since: '2026-12-22T21:30:00.000Z' });
  // The gym server's own clean-up fails: the parts after it do not run, so all of them count, each with its own nights.
  await night(down, 24);
  assert.deepEqual(await told(25), { failed: ['keep'], nights: 3, since: '2026-12-22T21:30:00.000Z' });
  await night(down, 25);
  assert.deepEqual(await told(26), { failed: ['server', 'keep', 'door', 'ai', 'tests'], nights: 4, since: '2026-12-22T21:30:00.000Z' });
  await night(good, 26);
  assert.equal(await told(27), null);
  // R-1329: a locked number that the panel's 10-minute job left there, seen on two nights in a row: "codes"; gone: silence.
  const web = d1(['0001_feedback.sql', '0012_phone_codes.sql', '0013_phone_inbound.sql']);
  const stuck = new Date('2026-12-24T20:00:00Z').getTime();
  web.raw.exec(`INSERT INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at, state, verified_at, sender_box)
    VALUES ('i', 'p', 'join', 'c', ${stuck - 60_000}, ${stuck + 9 * 60_000}, 'verified', ${stuck}, 'locked')`);
  const box2 = new Map();
  const B2 = { get: async (k) => (box2.has(k) ? JSON.parse(box2.get(k)) : null), put: async (k, v) => void box2.set(k, v) };
  const night2 = (day) => quiet(() => nightly(env({ BACKUP: B2, WEB: web }), { fetchImpl: good.fetchImpl, backupOk: true, now: new Date(`2026-12-${day}T21:30:00Z`) }));
  const codes = async (day) => ((await cleanupAlert({ BACKUP: B2 }, new Date(`2026-12-${day}T06:00:00Z`)))?.failed ?? []).includes('codes');
  await night2(24);
  assert.equal(await codes(25), false, 'one night says nothing yet');
  await night2(25);
  assert.equal(await codes(26), true);
  web.raw.exec("UPDATE phone_inbound SET sender_box = NULL");
  await night2(26);
  assert.equal(await codes(27), false);
  // No night came to its end for over 54 hours.
  assert.equal(await told(28), null);
  assert.deepEqual(await told(29), { silentSince: '2026-12-26T21:30:00.000Z' });
  assert.equal(await cleanupAlert({ BACKUP: { get: async () => null } }), null, 'before the first night with this code');
  assert.equal(indiaDay(new Date('2026-10-23T18:31:00Z')), '2026-10-24');
});

test('the wrangler file: its own name, addresses, cron, the page folder, no secrets', () => {
  const raw = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(raw, /"name": "forgeai-hq"/);
  assert.match(raw, /"pattern": "forgeai-hq\.aakashpahuja\.in", "custom_domain": true/);
  // MettleUp (R-105): the new address, with the old one kept.
  assert.match(raw, /"pattern": "hq\.mettleup\.fit", "custom_domain": true/);
  assert.match(raw, /"run_worker_first": true/);
  // The nightly clean-up, and every minute the phone pop-ups (push.js, R-153 step 2).
  assert.match(raw, /"crons": \["30 21 \* \* \*", "\* \* \* \* \*", "15 22 \* \* \*"\]/);
  assert.doesNotMatch(raw, /"FCM_SERVICE_ACCOUNT":/);
  // The English helper (english.js): its model is a plain setting, its key only ever a secret.
  assert.match(raw, /"GEMINI_MODEL": "gemini-[a-z0-9.-]+"/);
  assert.doesNotMatch(raw, /"HQ_GEMINI_KEY":|AIza/);
  assert.doesNotMatch(raw, /sb_secret_|GOCSPX-|"SUPABASE_HQ_KEY":/);
});

// ------------------------------------------------------------------ install on a phone (manifest, icons, sw.js)
const PUBLIC_DIR = new URL('../../apps/hq/public/', import.meta.url);
/** The real static files, with the wrong content type on purpose (the Worker must set its own). */
function diskAssets({ redirectOffline = false } = {}) {
  return {
    fetch: async (req) => {
      const path = new URL(req.url).pathname;
      if (redirectOffline && path === '/offline.html') return new Response(null, { status: 307, headers: { Location: '/offline' } });
      const file = redirectOffline && path === '/offline' ? 'offline.html' : path.slice(1);
      if (!file || !existsSync(new URL(file, PUBLIC_DIR))) return new Response('nope', { status: 404 });
      return new Response(readFileSync(new URL(file, PUBLIC_DIR)), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' } });
    },
  };
}
const get = (path, e = env({ ASSETS: diskAssets() }), init) => quiet(() => worker.fetch(new Request(`${ORIGIN}${path}`, init), e));

test('install files open without sign-in, with the right type and cache, and still carry the strict headers', async () => {
  const want = {
    '/manifest.webmanifest': [/^application\/manifest\+json/, /max-age=3600/],
    '/sw.js': [/^text\/javascript/, /no-cache/],
    '/offline.html': [/^text\/html/, /no-cache/],
    '/offline.css': [/^text\/css/, /no-cache/],
    '/icons/icon-192-v2.png': [/^image\/png$/, /max-age=86400/],
    '/icons/icon-512-v2.png': [/^image\/png$/, /max-age=86400/],
    '/icons/icon-maskable-512-v2.png': [/^image\/png$/, /max-age=86400/],
    '/icons/apple-touch-icon-v2.png': [/^image\/png$/, /max-age=86400/],
  };
  assert.deepEqual(Object.keys(PUBLIC_FILES).sort(), Object.keys(want).sort(), 'nothing else is public');
  for (const [path, [type, cache]] of Object.entries(want)) {
    const res = await get(path); // no cookie at all
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('Content-Type'), type, path);
    assert.match(res.headers.get('Cache-Control'), cache, path);
    assert.equal(res.headers.get('Content-Security-Policy'), CSP, path);
    assert.equal(res.headers.get('X-Frame-Options'), 'DENY', path);
    assert.ok((await res.arrayBuffer()).byteLength > 50, path);
  }
  assert.equal((await get('/icons/icon-192-v2.png', undefined, { method: 'HEAD' })).status, 200);
});

test('install files: an asset redirect (/offline.html -> /offline) is followed, a missing file is 404, a POST is not served', async () => {
  const res = await get('/offline.html', env({ ASSETS: diskAssets({ redirectOffline: true }) }));
  assert.equal(res.status, 200);
  assert.match(await res.text(), /You're offline/);
  const gone = await get('/manifest.webmanifest', env({ ASSETS: { fetch: async () => new Response('nope', { status: 404 }) } }));
  assert.equal(gone.status, 404);
  const post = await get('/sw.js', undefined, { method: 'POST', body: '{}' });
  assert.equal(post.status, 302, 'a POST is not a public file: it meets the sign-in like any other path');
});

test('everything else still needs sign-in: the page, the other static files, the API, a look-alike path', async () => {
  for (const path of ['/', '/index.html', '/app.js', '/logic.js', '/style.css', '/pwa.js', '/icons/other.png', '/icons/', '/manifest.webmanifest/x', '/sw.js.map', '/offline']) {
    const res = await get(path);
    assert.equal(res.status, 302, path);
    assert.match(res.headers.get('Location'), /^\/auth\/login/, path);
  }
  for (const path of ['/api/gyms', '/api/me', '/api/system']) {
    const res = await get(path);
    assert.equal(res.status, 401, path);
    assert.deepEqual(await res.json(), { error: 'SIGN_IN' });
  }
});

test('the manifest, the icons, the offline page and sw.js are what a phone needs', () => {
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', PUBLIC_DIR), 'utf8'));
  assert.equal(m.name, 'MettleUp HQ');
  assert.equal(m.short_name, 'HQ');
  assert.equal(m.start_url, '/');
  assert.equal(m.scope, '/');
  assert.equal(m.display, 'standalone');
  assert.equal(m.background_color.toLowerCase(), '#1b1f26');
  assert.equal(m.theme_color.toLowerCase(), '#f0662a');
  const png = (src) => {
    const b = readFileSync(new URL(src.slice(1), PUBLIC_DIR));
    assert.equal(b.subarray(1, 4).toString(), 'PNG', src);
    return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
  };
  const find = (size, purpose) => m.icons.find((i) => i.sizes === size && i.purpose === purpose);
  for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
    const icon = find(size, purpose);
    assert.ok(icon, `${size} ${purpose}`);
    assert.equal(icon.type, 'image/png');
    assert.equal(png(icon.src), size, icon.src);
    assert.ok(Object.hasOwn(PUBLIC_FILES, icon.src), `${icon.src} must be public`);
  }
  assert.equal(png('/icons/apple-touch-icon-v2.png'), '180x180');
  const html = readFileSync(new URL('index.html', PUBLIC_DIR), 'utf8');
  for (const part of ['rel="manifest" href="/manifest.webmanifest"', 'name="theme-color"', 'rel="apple-touch-icon"', 'name="apple-mobile-web-app-capable"', 'viewport-fit=cover']) {
    assert.ok(html.includes(part), part);
  }
  assert.match(readFileSync(new URL('offline.html', PUBLIC_DIR), 'utf8'), /You're offline\.[\s\S]*HQ needs the internet\./);
});

test('sw.js never stores an API answer or a page: the only cache writes are the three offline files', () => {
  const sw = readFileSync(new URL('sw.js', PUBLIC_DIR), 'utf8');
  const code = sw.replace(/\/\/.*$/gm, '');
  assert.deepEqual([...code.matchAll(/\.(put|add|addAll)\(/g)].map((x) => x[1]), ['addAll'], 'only the install step writes to the cache');
  assert.match(code, /OFFLINE = '\/offline\.html'/);
  assert.match(code, /PRECACHE = \[OFFLINE, '\/offline\.css', '\/icons\/icon-192-v2\.png'\]/);
  assert.match(code, /req\.mode !== 'navigate'\) return/, 'API calls and files are left to the network');
  assert.doesNotMatch(code, /\/api\//);
});

// ------------------------------------------------------------------ R-319 items 8 and 10: Needs you, help replies
const ALL_PANEL_MIGRATIONS = ['0001_feedback.sql', '0002_leads.sql', '0003_ai_usage.sql', '0004_ai_limits.sql', '0005_feedback_input.sql', '0006_hq_messages.sql', '0007_lead_source.sql', '0008_help_answers.sql', '0009_help_replies.sql'];

test('needsReply: the AI could not answer, said the team replies, or the person tapped No; never once replied or done', () => {
  const base = { source: 'member', status: 'new', reply: '', covered: 'yes', helped: '' };
  assert.equal(needsReply(base), false);
  assert.equal(needsReply({ ...base, covered: 'no' }), true);
  assert.equal(needsReply({ ...base, covered: 'none' }), true);
  assert.equal(needsReply({ ...base, helped: 'no' }), true);
  assert.equal(needsReply({ ...base, covered: '', status: 'question' }), true);
  assert.equal(needsReply({ ...base, covered: 'no', reply: 'Done it' }), false);
  assert.equal(needsReply({ ...base, covered: 'no', status: 'done' }), false);
  assert.equal(needsReply({ ...base, covered: 'no', status: 'crash' }), false);
  assert.equal(needsReply({ ...base, covered: 'no', source: 'web' }), false);
  assert.equal(cleanReply('  Hi\r\n\r\n\r\n\r\nthere  '), 'Hi\n\nthere');
});

test('Feedback shows the AI answer, the tap and "Needs reply"; a reply is saved, marked done, and pops up once', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(ALL_PANEL_MIGRATIONS);
  web.raw.exec(`INSERT INTO feedback (at, source, text, answer, helped, covered, push_to, sender, reply_key) VALUES
    ('2026-11-04T10:00:00Z', 'member', 'Can I pause for 3 months?', 'The team will reply soon.', '', 'no', 'fcm-token-abcdefghijklmnopqrstuvwxyz', 'install-1', 'h1'),
    ('2026-11-04T09:00:00Z', 'member', 'How do I start?', 'Tap Workout.', 'yes', 'yes', '', 'install-1', 'h2'),
    ('2026-11-04T08:00:00Z', 'admin', 'Receipt?', '', '', 'none', '', 'install-2', 'h3');
    INSERT INTO leads (at, phone, gym, city, status) VALUES ('2026-11-04T08:00:00Z', '9800000001', 'A', '', 'new');`);
  const fcmSent = [];
  const net = fakeNet({ db: { hq_log: null, hq_gyms: [
    { gymId: GYM, name: 'Iron Den', status: 'trial', createdAt: new Date(NOW * 1000 - 2 * 86400000).toISOString(), staff: 1 },
    // R-653 (0120): a test gym is known by its mark, never by its name.
    { gymId: GYM, name: 'QA Gym', status: 'trial', createdAt: new Date(NOW * 1000).toISOString(), staff: 1, isTest: true },
    { gymId: GYM, name: 'Old Gym', status: 'trial', createdAt: '2026-01-01T00:00:00Z', staff: 1 },
  ] } });
  const fetchImpl = async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://oauth2.googleapis.com/')) return jsonRes(200, { access_token: 'at-x', expires_in: 3599 });
    if (u.startsWith('https://fcm.googleapis.com/')) {
      fcmSent.push(JSON.parse(init.body));
      return jsonRes(200, { name: 'm1' });
    }
    return net.fetchImpl(url, init);
  };
  const { generateKeyPairSync } = await import('node:crypto');
  const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const e = env({ WEB: web, FCM_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'p@forgeai-d7eea.iam.gserviceaccount.com', private_key: pem, project_id: 'forgeai-d7eea', token_uri: 'https://oauth2.googleapis.com/token' }) });
  const n2 = { fetchImpl };

  const rows = (await (await api('GET', '/api/feedback', null, e, n2)).json()).rows;
  assert.deepEqual(rows.map((r) => [r.text, r.answer, r.helped, r.needsReply, r.can_push]), [
    ['Can I pause for 3 months?', 'The team will reply soon.', '', true, 1],
    ['How do I start?', 'Tap Workout.', 'yes', false, 0],
    ['Receipt?', '', '', true, 0],
  ]);
  assert.ok(!JSON.stringify(rows).includes('fcm-token'), 'the push address never reaches the page');
  const waiting = (await (await api('GET', '/api/feedback?status=needs-reply', null, e, n2)).json()).rows;
  assert.equal(waiting.length, 2);

  const needs = await (await api('GET', '/api/needs', null, e, n2)).json();
  // 2 help questions waiting; the answered one is the only other new feedback; 1 real new gym (not QA, not old).
  assert.deepEqual(needs, { callsWaiting: 0, mailsWaiting: 0, mailsQuiet: 0, mailFull: false, leadsNew: 1, feedbackNew: 1, helpNeedsReply: 2, gymsNew: 1, paymentsWaiting: null, paymentsToCheck: null, feedReports: null, readLog: { on: false } });

  assert.equal((await api('POST', '/api/feedback/reply', { id: rows[0].id, reply: ' ' }, e, n2)).status, 400);
  const sent = await api('POST', '/api/feedback/reply', { id: rows[0].id, reply: 'Yes, up to 30 days. Ask at the desk.' }, e, n2);
  assert.equal(sent.status, 200);
  assert.deepEqual(await sent.json(), { ok: true, pushed: 'sent', again: false });
  assert.equal(fcmSent.length, 1);
  assert.equal(fcmSent[0].message.token, 'fcm-token-abcdefghijklmnopqrstuvwxyz');
  assert.equal(fcmSent[0].message.data.tag, `help-reply-${rows[0].id}`);
  const row = web.raw.prepare('SELECT reply, status, push_to FROM feedback WHERE id = ?').get(rows[0].id);
  assert.deepEqual([row.reply, row.status, row.push_to], ['Yes, up to 30 days. Ask at the desk.', 'done', '']);
  // A second reply (a correction) is saved, with no second pop-up: the address was used once.
  assert.deepEqual(await (await api('POST', '/api/feedback/reply', { id: rows[0].id, reply: 'Correction: 45 days.' }, e, n2)).json(), { ok: true, pushed: 'no-phone', again: false });
  assert.equal(fcmSent.length, 1);
  assert.equal((await (await api('GET', '/api/needs', null, e, n2)).json()).helpNeedsReply, 1);
  assert.equal((await api('POST', '/api/feedback/reply', { id: 999, reply: 'Hello there' }, e, n2)).status, 400);
});

// R-1249 (C-93): a pop-up that failed can be tried again, and nobody gets the same reply two times.
test('C-93: a pop-up that fails two times puts the phone address back; the same reply again tries only the pop-up; a dead address is forgotten', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1([...ALL_PANEL_MIGRATIONS, '0014_help_reply_list.sql']);
  const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const e = env({ WEB: web, FCM_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'c93@forgeai-d7eea.iam.gserviceaccount.com', private_key: pem, project_id: 'forgeai-d7eea', token_uri: 'https://oauth2.googleapis.com/token' }) });
  const net = fakeNet({ db: { hq_log: null } });
  let fcm = () => jsonRes(503, { error: { status: 'UNAVAILABLE' } });
  const tags = [];
  const fetchImpl = async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://oauth2.googleapis.com/')) return jsonRes(200, { access_token: 'at-c93', expires_in: 3599 });
    if (u.startsWith('https://fcm.googleapis.com/')) {
      tags.push(JSON.parse(init.body).message.data.tag);
      return fcm();
    }
    return net.fetchImpl(url, init);
  };
  const add = (key) => Number(web.raw.prepare("INSERT INTO feedback (at, source, text, covered, push_to, sender, reply_key) VALUES ('2026-12-24T10:00:00Z', 'member', 'Q', 'no', 'phone-address', 'install-1', ?)").run(key).lastInsertRowid);
  const row = (id) => web.raw.prepare('SELECT push_to, replies FROM feedback WHERE id = ?').get(id);
  const reply = (id, words) => quiet(async () => (await api('POST', '/api/feedback/reply', { id, reply: words }, e, { fetchImpl })).json());

  const id = add('k1');
  assert.deepEqual(await reply(id, 'Yes, 30 days.'), { ok: true, pushed: 'retry', again: false });
  assert.equal(tags.length, 2, 'tried once more in the same request');
  assert.equal(row(id).push_to, 'phone-address', 'back for the next try');
  fcm = () => jsonRes(200, { name: 'm1' });
  assert.deepEqual(await reply(id, 'Yes, 30 days.'), { ok: true, pushed: 'sent', again: true });
  assert.deepEqual(net.rpcCalls('hq_log').map((c) => JSON.parse(c.init.body).p_action), ['feedback_reply', 'feedback_reply', 'help_pop_up_again']);
  // R-1375 (audit B-29): the Log keeps the length of a reply and none of its words.
  const line = JSON.parse(net.rpcCalls('hq_log')[0].init.body);
  assert.deepEqual(line.p_detail, { id, length: 'Yes, 30 days.'.length });
  assert.doesNotMatch(JSON.stringify(line), /Yes|30 days/);
  assert.equal(row(id).push_to, '');
  assert.deepEqual(JSON.parse(row(id).replies).map((x) => x.text), ['Yes, 30 days.'], 'the member reads the reply once');
  assert.deepEqual([...new Set(tags)], [`help-reply-${id}`], 'one tag: a second pop-up takes the place of the first');
  assert.deepEqual(await reply(id, 'Yes, 30 days.'), { ok: true, pushed: 'no-phone', again: true });
  assert.equal(tags.length, 3);
  assert.equal(JSON.parse(net.rpcCalls('hq_log').at(-1).init.body).p_action, 'help_same_reply');

  // The first send fails, the second one in the same request leaves.
  const slow = add('k3');
  const answers = [503, 200];
  fcm = () => { const s = answers.shift(); return jsonRes(s, s === 200 ? { name: 'm' } : { error: { status: 'UNAVAILABLE' } }); };
  assert.deepEqual(await reply(slow, 'Hello.'), { ok: true, pushed: 'sent', again: false });
  assert.equal(row(slow).push_to, '');

  // Two requests at the same moment: one takes the address, the other sends nothing.
  const twice = add('k4');
  assert.equal(await claimPushTo(web, twice, 'phone-address'), true);
  assert.equal(await claimPushTo(web, twice, 'phone-address'), false);
  assert.equal(await putBackPushTo(web, twice, 'phone-address'), true);
  assert.equal(row(twice).push_to, 'phone-address');
  fcm = () => jsonRes(200, { name: 'm2' });
  const sentBefore = tags.length;
  const both = await quiet(() => Promise.all([1, 2].map(async () => (await api('POST', '/api/feedback/reply', { id: twice, reply: 'Same words.' }, e, { fetchImpl })).json())));
  assert.equal(tags.length, sentBefore + 1, 'two presses at once ring the phone once');
  assert.deepEqual(both.map((x) => x.pushed ?? x.error).sort(), ['no-phone', 'sent']);

  const gone = add('k2');
  fcm = () => jsonRes(404, { error: { status: 'NOT_FOUND' } });
  assert.deepEqual(await reply(gone, 'Hello there.'), { ok: true, pushed: 'dead', again: false });
  assert.equal(row(gone).push_to, '');
});

test('C-93: another reply saved at the same moment is never lost; when it happens two times, nothing is saved and the Log says so', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1([...ALL_PANEL_MIGRATIONS, '0014_help_reply_list.sql']);
  const id = Number(web.raw.prepare("INSERT INTO feedback (at, source, text, covered, sender, reply_key) VALUES ('2026-12-24T10:00:00Z', 'member', 'Q', 'no', 'install-1', 'k')").run().lastInsertRowid);
  const words = () => replyListOf(web.raw.prepare('SELECT replies FROM feedback WHERE id = ?').get(id).replies).map((x) => x.text);
  // Between the read and the save, the other tab saves its own reply `left` times.
  let left = 1;
  let n = 0;
  const busy = {
    prepare: (sql) => ({
      bind: (...args) => {
        const s = web.prepare(sql).bind(...args);
        return { ...s, run: async () => {
          if (/AND replies = \?/.test(sql) && left > 0) {
            left -= 1;
            n += 1;
            web.raw.prepare('UPDATE feedback SET replies = ? WHERE id = ?').run(JSON.stringify([...replyListOf(web.raw.prepare('SELECT replies FROM feedback WHERE id = ?').get(id).replies), { text: `Other ${n}`, at: `2026-12-24T10:0${n}:00.000Z` }]), id);
          }
          return s.run();
        } };
      },
    }),
  };
  assert.deepEqual(await saveReply(busy, id, 'Mine', new Date('2026-12-24T11:00:00Z')), { pushTo: '' });
  assert.deepEqual(words(), ['Other 1', 'Mine']);
  left = 2;
  const net = fakeNet({ db: { hq_log: null } });
  const res = await quiet(() => api('POST', '/api/feedback/reply', { id, reply: 'Mine again' }, env({ WEB: busy }), net));
  assert.deepEqual([res.status, await res.json()], [400, { error: 'REPLY_BUSY' }], 'the question is still there, so not "gone"');
  assert.ok(!words().includes('Mine again'));
  assert.deepEqual(net.rpcCalls('hq_log').map((c) => JSON.parse(c.init.body).p_action), ['feedback_reply', 'feedback_reply_not_saved']);
});

test('C-93 page: the words stay in the box only when the pop-up can be tried again; the card shows the reply once', () => {
  const r = { id: 1, reply: '', replyList: [], replyListKept: true, needsReply: true, status: 'new', can_push: 1 };
  const failed = afterReply(r, 'Yes.', { pushed: 'retry', again: false }, 't1');
  assert.deepEqual([failed.replyList, failed.can_push, failed.needsReply, failed.status], [[{ text: 'Yes.', at: 't1' }], 1, false, 'done']);
  const sent = afterReply(failed, 'Yes.', { pushed: 'sent', again: true }, 't2');
  assert.deepEqual([sent.replyList, sent.can_push], [[{ text: 'Yes.', at: 't1' }], 0]);
  assert.match(replyWords('retry').words, /is saved, but the pop-up did not go out\. Press .Send reply. to try the pop-up again\./);
  assert.match(replyWords('dead').words, /probably removed the app/);
  assert.equal(replyWords('no-phone').words, 'Sent. They see it the next time they open the app.');
  assert.match(readFileSync(new URL('../../apps/hq/public/app.js', import.meta.url), 'utf8'), /text: res\.pushed === 'retry' \? text : ''/);
});

// R-1249 (C-75): the Log says what really happened.
test('C-75: a change that is not saved gets a second line that says so; a saved one gets one line; with the log down nothing changes', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1([...ALL_PANEL_MIGRATIONS, '0014_help_reply_list.sql', '0015_assist_usage.sql']);
  const e = env({ WEB: web });
  const actions = async (path, body, dbFail = null) => {
    const net = fakeNet({ db: { hq_log: null }, dbFail });
    const res = await quiet(() => api('POST', path, body, e, net));
    const lines = net.rpcCalls('hq_log').map((c) => JSON.parse(c.init.body));
    // The second line has the reason in words: the row is gone (400), or the database gave no good answer (503).
    for (const l of lines.filter((x) => x.p_action.endsWith('_not_saved'))) assert.equal(l.p_reason, res.status === 400 ? 'It is not there any more, or it changed at the same moment' : 'The database gave no good answer');
    return [res.status, ...lines.map((l) => l.p_action)];
  };
  assert.deepEqual(await actions('/api/ai/limit', { gymId: GYM, perDay: 5 }), [200, 'ai_limit_set']);
  assert.notEqual((await actions('/api/ai/limit', { gymId: GYM, perDay: 9 }, { hq_log: 'boom' }))[0], 200);
  assert.deepEqual(await aiLimits(web), { [GYM]: 5 }, 'no line, no change');
  for (const [path, body, action] of [
    ['/api/feedback/status', { id: 999, status: 'done' }, 'feedback_status'],
    ['/api/feedback/reply', { id: 999, reply: 'Hello there' }, 'feedback_reply'],
    ['/api/leads/status', { id: 999, status: 'called' }, 'lead_status'],
    ['/api/messages/remove', { id: 999 }, 'hq_message_removed'],
  ]) assert.deepEqual(await actions(path, body), [400, action, `${action}_not_saved`], path);
  web.raw.exec('DROP TABLE ai_limits; DROP TABLE assist_limits; DROP TABLE hq_messages; DROP TABLE feedback');
  for (const [path, body, action] of [
    ['/api/ai/limit', { gymId: GYM, perDay: 5 }, 'ai_limit_set'],
    ['/api/gym/assist-limit', { gymId: GYM, perDay: 60 }, 'assist_limit_set'],
    ['/api/messages/send', { title: 'New timings', body: 'Set your hours.' }, 'hq_message_sent'],
    ['/api/feedback/reply', { id: 1, reply: 'Hello there' }, 'feedback_reply'],
  ]) assert.deepEqual(await actions(path, body), [503, action, `${action}_not_saved`], path);
  // A word that is no status never reaches the Log.
  for (const path of ['/api/feedback/status', '/api/leads/status']) assert.deepEqual(await actions(path, { id: 1, status: 'x' }), [400], path);
  // The second line cannot be written: the same answer to the page, and the server log names the line and the id.
  let lines = 0;
  const said = [];
  const was = console.error;
  console.error = (...a) => said.push(a.join(' '));
  try {
    const down = fakeNet({ db: { hq_log: null } });
    const fetchImpl = async (url, init) => (String(url).endsWith('/rpc/hq_log') && (lines += 1) > 1 ? jsonRes(500, {}) : down.fetchImpl(url, init));
    const ask = new Request(`${ORIGIN}/api/leads/status`, { method: 'POST', body: JSON.stringify({ id: 999, status: 'called' }) });
    assert.equal((await handleApi(ask, e, who, { fetchImpl, now: new Date(NOW * 1000), clientIp: '198.51.100.7' })).status, 400);
  } finally {
    console.error = was;
  }
  assert.equal(lines, 2);
  assert.ok(said.some((s) => s.includes('no line "lead_status_not_saved" (id 999)')), said.join('\n'));
  assert.equal(actionWords('ai_limit_set_not_saved'), 'Not saved: Changed a gym\u2019s AI limit');
});

test('C-75: the lead of a new gym and the message of a delete request have their Log line too', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(ALL_PANEL_MIGRATIONS);
  web.raw.exec("INSERT INTO leads (at, phone, gym, city, status) VALUES ('2026-12-24T08:00:00Z', '9800000001', 'A', '', 'new'); INSERT INTO feedback (at, source, text) VALUES ('2026-12-24T08:00:00Z', 'admin', 'Q')");
  const net = fakeNet({ db: { hq_log: null, hq_create_gym: { joinCode: 'ABC123' }, hq_delete_request_add: { id: 1 } } });
  const e = env({ WEB: web });
  await api('POST', '/api/gym/create', { gymName: 'A', ownerName: 'B', phone: '9800000001', leadId: 1 }, e, net);
  await api('POST', '/api/delete-requests/add', { gymId: GYM, kind: 'gym', source: 'admin_app', sourceRef: 'fb-1' }, e, net);
  assert.deepEqual(net.rpcCalls('hq_log').map((c) => JSON.parse(c.init.body)).map((l) => [l.p_action, l.p_detail]), [['lead_status', { id: 1, status: 'demo' }], ['feedback_status', { id: 1, status: 'done' }]]);
  assert.equal(web.raw.prepare('SELECT status FROM leads').get().status, 'demo');
  assert.equal(web.raw.prepare('SELECT status FROM feedback').get().status, 'done');
});

// R-1249 (D-43): HQ knows that the pop-up left, not that the phone showed it.
test('D-43: HQ says that it sent a pop-up, never that the phone got one', () => {
  const page = readFileSync(new URL('../../apps/hq/public/app.js', import.meta.url), 'utf8');
  assert.equal(replyWords('sent').words, 'Sent. We sent a pop-up to their phone.');
  assert.doesNotMatch(page, /phone (also )?(got|gets) a pop-up/);
});

// R-1368 (A-13): the Log page does not promise more than it holds.
test('R-1368: the Log page says what is not in the list', () => {
  const page = readFileSync(new URL('../../apps/hq/public/app.js', import.meta.url), 'utf8');
  assert.match(page, /Everything done in HQ, and every look at a gym in HQ\. A look or a change made straight in the database is not in this list\./);
});

// R-452 (owner, 12 Nov 2026: "I had to probably correct it or send a top-up on it manually. So they should be
// able to identify all this"): with panel migration 0014 every reply is kept, in order.
test('with panel migration 0014: a second reply is added under the first, in order; reply holds the newest', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1([...ALL_PANEL_MIGRATIONS, '0014_help_reply_list.sql']);
  web.raw.exec(`INSERT INTO feedback (at, source, text, answer, covered, sender, reply_key) VALUES
    ('2026-11-12T05:07:29Z', 'member', 'Can I pause my plan?', 'Open Gym, then Pause.', 'no', 'install-1', 'h1')`);
  const id = web.raw.prepare('SELECT id FROM feedback').get().id;
  assert.deepEqual(await saveReply(web, id, 'Yes, up to 30 days.', new Date('2026-11-12T05:13:00Z')), { pushTo: '' });
  await saveReply(web, id, 'Correction: 45 days for yearly plans.', new Date('2026-11-12T05:20:00Z'));
  const row = web.raw.prepare('SELECT reply, reply_at, replies, status FROM feedback WHERE id = ?').get(id);
  assert.equal(row.reply, 'Correction: 45 days for yearly plans.');
  assert.equal(row.reply_at, '2026-11-12T05:20:00.000Z');
  assert.equal(row.status, 'done');
  assert.deepEqual(JSON.parse(row.replies), [
    { text: 'Yes, up to 30 days.', at: '2026-11-12T05:13:00.000Z' },
    { text: 'Correction: 45 days for yearly plans.', at: '2026-11-12T05:20:00.000Z' },
  ]);
  const [listed] = await listFeedback(web);
  assert.equal(listed.replyListKept, true);
  assert.deepEqual(listed.replyList.map((x) => x.text), ['Yes, up to 30 days.', 'Correction: 45 days for yearly plans.']);
  assert.ok(!('replies' in listed), 'the raw column is not sent to the page');
  // A question replied to before 0014 (replies '') keeps its first reply when a second comes.
  web.raw.exec(`INSERT INTO feedback (at, source, text, covered, sender, reply_key, reply, reply_at) VALUES
    ('2026-11-12T05:12:55Z', 'member', 'Old one', 'no', 'install-1', 'h2', 'First answer.', '2026-11-12T05:13:43.678Z')`);
  const old = web.raw.prepare("SELECT id FROM feedback WHERE text = 'Old one'").get().id;
  await saveReply(web, old, 'A top-up.', new Date('2026-11-12T06:00:00Z'));
  assert.deepEqual(JSON.parse(web.raw.prepare('SELECT replies FROM feedback WHERE id = ?').get(old).replies).map((x) => x.text), ['First answer.', 'A top-up.']);
  assert.equal(await saveReply(web, 999, 'Hi', new Date()), null);
});

test('before panel migration 0014: a new reply replaces the old one, and the list shows one', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(ALL_PANEL_MIGRATIONS);
  web.raw.exec(`INSERT INTO feedback (at, source, text, covered, sender, reply_key) VALUES ('2026-11-12T05:07:29Z', 'member', 'Q', 'no', 'install-1', 'h1')`);
  const id = web.raw.prepare('SELECT id FROM feedback').get().id;
  await saveReply(web, id, 'One.', new Date('2026-11-12T05:13:00Z'));
  await saveReply(web, id, 'Two.', new Date('2026-11-12T05:20:00Z'));
  const [listed] = await listFeedback(web);
  assert.equal(listed.replyListKept, false);
  assert.deepEqual(listed.replyList, [{ text: 'Two.', at: '2026-11-12T05:20:00.000Z' }]);
  assert.equal(listed.needsReply, false);
});

test('replyListOf: the saved list oldest first, else the one reply; broken JSON falls back; at most MAX_TEAM_REPLIES', () => {
  assert.deepEqual(replyListOf('', '', ''), []);
  assert.deepEqual(replyListOf('', ' Hi ', '2026-11-12T05:00:00Z'), [{ text: 'Hi', at: '2026-11-12T05:00:00Z' }]);
  assert.deepEqual(replyListOf('not json', 'Hi', 'x'), [{ text: 'Hi', at: 'x' }]);
  assert.deepEqual(replyListOf(JSON.stringify([{ text: 'b', at: '2' }, { text: 'a', at: '1' }, { text: ' ', at: '3' }, null]), 'b', '2').map((x) => x.text), ['a', 'b']);
  const many = JSON.stringify(Array.from({ length: MAX_TEAM_REPLIES + 3 }, (_, i) => ({ text: `r${i}`, at: String(100 + i) })));
  const kept = replyListOf(many);
  assert.equal(kept.length, MAX_TEAM_REPLIES);
  assert.equal(kept.at(-1).text, `r${MAX_TEAM_REPLIES + 2}`);
});

test('before panel migration 0009: Feedback still lists, a reply says it needs the update', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1();
  web.raw.exec("INSERT INTO feedback (at, source, text) VALUES ('2026-11-04T10:00:00Z', 'member', 'Hi')");
  const net = fakeNet({ db: { hq_log: null, hq_gyms: [] } });
  const e = env({ WEB: web });
  const rows = (await (await api('GET', '/api/feedback', null, e, net)).json()).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].needsReply, false);
  const res = await api('POST', '/api/feedback/reply', { id: rows[0].id, reply: 'Thanks!' }, e, net);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'REPLY_NOT_READY' });
  const needs = await (await api('GET', '/api/needs', null, e, net)).json();
  assert.deepEqual(needs, { callsWaiting: 0, mailsWaiting: null, mailsQuiet: null, mailFull: null, leadsNew: 0, feedbackNew: 1, helpNeedsReply: null, gymsNew: 0, paymentsWaiting: null, paymentsToCheck: null, feedReports: null, readLog: { on: false } });
});

// ------------------------------------------------------------------ F201 AI assistant credits (0071)
test('AI credits: the gym page shows the wallet and this month\'s assistant use; before 0071 it says so', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1();
  web.raw.exec(`INSERT INTO ai_usage (day, gym_id, kind, calls, failed, tokens_in, tokens_out, provider) VALUES
    ('2026-10-02', '${GYM}', 'columns', 3, 0, 12000, 3000, 'gemini'),
    ('2026-10-02', '${GYM}', 'assist', 7, 1, 40000, 2000, 'claude'),
    ('2026-10-03', '${GYM}', 'assist-voice', 95, 0, 0, 0, 'groq')`);
  const wallet = { balance: 87, monthly_free: 60, plan: 'trial', month: '2026-10', this_month: { spent: 3, tasks_done: 2 }, recent: [] };
  const net = fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [] }, hq_ai_wallet: wallet } });
  const now = new Date('2026-10-05T10:00:00Z');
  const j = await (await api('GET', `/api/gym?id=${GYM}`, null, env({ WEB: web }), net, now)).json();
  assert.deepEqual(j.aiCredits, wallet);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_ai_wallet')[0].init.body), { p_actor: OWNER, p_gym: GYM });
  assert.equal(j.assistMonth.asks, 7);
  assert.equal(j.assistMonth.voiceSeconds, 95);
  assert.equal(j.assistMonth.rupees.toFixed(4), costRupees('claude', 40000, 2000).toFixed(4));
  // The column-matching card counts only its own reads, never the assistant's.
  assert.equal(j.aiDays.reduce((n, d) => n + d.calls, 0), 3);
  const list = await (await api('GET', '/api/gyms', null, env({ WEB: web }), fakeNet({ db: { hq_gyms: [{ gymId: GYM, joinCode: 'ABC123', name: 'Iron' }] } }), now)).json();
  assert.equal(list.gyms[0].aiThisMonth.calls, 3);
  // Before 0071: no wallet, the rest of the page still works.
  const before = fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [] } }, dbMissing: ['hq_ai_wallet'] });
  const j2 = await (await api('GET', `/api/gym?id=${GYM}`, null, env(), before)).json();
  assert.equal(j2.aiCredits, null);
  assert.equal(j2.gym.name, 'Iron');
});

test('AI credits: "Add AI credits" goes to hq_ai_grant as asked; bad input never reaches the database', async () => {
  const net = fakeNet({ db: { hq_ai_grant: { balance: 240 } } });
  const res = await api('POST', '/api/gym/ai-credits', { gymId: GYM, credits: 150, kind: 'purchase', note: 'Paid Rs 399 by UPI' }, env(), net);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { balance: 240 });
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_ai_grant')[0].init.body), { p_actor: OWNER, p_gym: GYM, p_credits: 150, p_note: 'Paid Rs 399 by UPI', p_kind: 'purchase' });
  // No kind = a grant; a minus grant (taking free credits back) is allowed.
  await api('POST', '/api/gym/ai-credits', { gymId: GYM, credits: -10, note: 'Given twice by mistake' }, env(), net);
  assert.equal(JSON.parse(net.rpcCalls('hq_ai_grant')[1].init.body).p_kind, 'grant');
  const bad = fakeNet();
  for (const body of [
    { gymId: 'x', credits: 50, note: 'n' },
    { gymId: GYM, credits: 0, note: 'n' },
    { gymId: GYM, credits: 1.5, note: 'n' },
    { gymId: GYM, credits: 5001, note: 'n' },
    { gymId: GYM, credits: '50', kind: 'gift', note: 'n' },
    { gymId: GYM, credits: -50, kind: 'purchase', note: 'n' },
  ]) {
    assert.equal((await api('POST', '/api/gym/ai-credits', body, env(), bad)).status, 400, JSON.stringify(body));
  }
  assert.equal(bad.calls.length, 0);
  // The database's refusals come back as their words; before 0071, AI_NOT_READY.
  const refused = fakeNet({ dbFail: { hq_ai_grant: 'NOT_ENOUGH' } });
  assert.deepEqual(await (await api('POST', '/api/gym/ai-credits', { gymId: GYM, credits: -500, note: 'Take back' }, env(), refused)).json(), { error: 'NOT_ENOUGH' });
  const missing = fakeNet({ dbMissing: ['hq_ai_grant'] });
  const r = await api('POST', '/api/gym/ai-credits', { gymId: GYM, credits: 50, note: 'Pack' }, env(), missing);
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { error: 'AI_NOT_READY' });
});

test('AI Assistant daily limit (R-467): normal 50 requests and 10 minutes, HQ sets a gym\'s own, logged; same numbers as the panel', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const panel = await import('../panel/assist.js');
  assert.deepEqual(ASSIST_NORMAL, { perDay: panel.ASSIST_PER_DAY, voiceMinutes: panel.VOICE_MINUTES_PER_DAY });
  assert.equal(ASSIST_UNPAID_PER_DAY, panel.TRIAL_PER_DAY);
  const web = d1(['0001_feedback.sql', '0002_leads.sql', '0003_ai_usage.sql', '0004_ai_limits.sql', '0006_hq_messages.sql', '0015_assist_usage.sql']);
  const net = fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [] }, hq_ai_wallet: null, hq_log: null } });
  const page = async () => (await (await api('GET', `/api/gym?id=${GYM}`, null, env({ WEB: web }), net)).json()).assistOwn;
  assert.deepEqual(await page(), { perDay: null, voiceMinutes: null });
  const r = await api('POST', '/api/gym/assist-limit', { gymId: GYM, perDay: 80, voiceMinutes: '', reason: 'Big gym, asked on call' }, env({ WEB: web }), net);
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).assistOwn, { perDay: 80, voiceMinutes: null });
  assert.deepEqual(await page(), { perDay: 80, voiceMinutes: null });
  // R-1236: what the panel reads then: 80, and its own normal minutes.
  assert.deepEqual(await panel.gymAllowance(web, GYM, panel.TRIAL_PER_DAY), { perDay: 80, voiceSeconds: panel.VOICE_SECONDS_PER_DAY });
  const logged = JSON.parse(net.rpcCalls('hq_log')[0].init.body);
  assert.equal(logged.p_action, 'assist_limit_set');
  assert.deepEqual(logged.p_detail, { perDay: 80, voiceMinutes: null });
  // Back to normal.
  await api('POST', '/api/gym/assist-limit', { gymId: GYM, perDay: null, voiceMinutes: null }, env({ WEB: web }), net);
  assert.deepEqual(await page(), { perDay: null, voiceMinutes: null });
  // R-1236: only the minutes are set: a gym without a paid plan keeps its 20 requests, and gets 50 on the day it pays.
  await api('POST', '/api/gym/assist-limit', { gymId: GYM, perDay: null, voiceMinutes: 30 }, env({ WEB: web }), net);
  assert.equal((await panel.gymAllowance(web, GYM, panel.TRIAL_PER_DAY)).perDay, 20);
  assert.equal((await panel.gymAllowance(web, GYM, panel.ASSIST_PER_DAY)).perDay, 50);
  assert.equal((await panel.gymAllowance(web, GYM)).voiceSeconds, 1800);
  // 0 is a real number: off.
  await api('POST', '/api/gym/assist-limit', { gymId: GYM, perDay: 0, voiceMinutes: null }, env({ WEB: web }), net);
  assert.equal((await panel.gymAllowance(web, GYM)).perDay, 0);
  // Bad numbers never reach the table; before 0015 the page says not ready.
  for (const body of [{ gymId: 'x', perDay: 5 }, { gymId: GYM, perDay: 501 }, { gymId: GYM, perDay: -1 }, { gymId: GYM, voiceMinutes: 121 }, { gymId: GYM, perDay: 2.5 }]) {
    assert.equal((await api('POST', '/api/gym/assist-limit', body, env({ WEB: web }), net)).status, 400, JSON.stringify(body));
  }
  const old = d1();
  assert.equal((await (await api('GET', `/api/gym?id=${GYM}`, null, env({ WEB: old }), net)).json()).assistOwn, null);
  assert.equal((await api('POST', '/api/gym/assist-limit', { gymId: GYM, perDay: 60 }, env({ WEB: old }), net)).status, 503);
});

test('R-1236 the gym page knows the normal AI numbers of a gym: 50 with a paid plan, 20 without', async () => {
  const now = new Date('2026-12-24T05:00:00Z');
  const normal = async (gym) => (await (await api('GET', `/api/gym?id=${GYM}`, null, env(), fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [], ...gym } } }), now)).json()).assistNormal;
  assert.deepEqual(await normal({}), { perDay: 20, voiceMinutes: 10, paid: false });
  assert.deepEqual(await normal({ plan: 'pro', billing: 'monthly', paidUntil: '2026-12-23T18:29:59Z' }), { perDay: 20, voiceMinutes: 10, paid: false });
  assert.deepEqual(await normal({ plan: 'pro', billing: 'monthly', paidUntil: '2027-01-23T18:29:59Z' }), { perDay: 50, voiceMinutes: 10, paid: true });
  assert.deepEqual(await normal({ plan: 'pro', billing: 'lifetime', paidUntil: null }), { perDay: 50, voiceMinutes: 10, paid: true });
});

test('R-1236 System: the AI cost of the month holds the Assistant, the column matching, the help answers and the English helper', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(['0001_feedback.sql', '0002_leads.sql', '0003_ai_usage.sql', '0006_hq_messages.sql', '0008_help_answers.sql']);
  web.raw.exec(`INSERT INTO ai_usage (day, gym_id, kind, provider, calls, tokens_in, tokens_out) VALUES
      ('2026-12-02', '${GYM}', 'columns', 'gemini', 3, 1000000, 0), ('2026-12-03', '${GYM}', 'assist', '', 40, 10000000, 0),
      ('2026-12-03', '${GYM}', 'assist-voice', '', 95, 0, 0), ('2026-12-03', 'v:x', 'voice', '', 9, 0, 0), ('2026-11-30', '${GYM}', 'assist', '', 500, 90000000, 0);
    INSERT INTO help_usage (month, calls, tokens_in) VALUES ('2026-12', 5, 1000000), ('2026-11', 99, 90000000);`);
  const kv = { get: async (k) => (k === 'english/month/2026-12' ? { calls: 2, rupees: 0.4 } : null), put: async () => undefined };
  const j = await (await quiet(() => api('GET', '/api/system', null, env({ WEB: web, BACKUP: kv }), fakeNet({ db: { hq_system: {} } }), new Date('2026-12-24T05:00:00Z')))).json();
  assert.equal(j.web.aiThisMonth.calls, 3, 'spoken feedback is no read of a list');
  const { total, rows } = aiCostRows(j.aiCost);
  assert.equal(total, 'about \u20b9119');
  // The English helper's record and the help table cannot be read: never "0", and the Assistant's cost still shows.
  web.raw.exec('DROP TABLE help_usage');
  const broken = { get: async () => { throw new Error('down'); }, put: async () => undefined };
  const j2 = await (await quiet(() => api('GET', '/api/system', null, env({ WEB: web, BACKUP: broken }), fakeNet({ db: { hq_system: {} } }), new Date('2026-12-24T05:00:00Z')))).json();
  assert.equal(aiCostRows(j2.aiCost).total, 'at least \u20b9110');
  assert.deepEqual(aiCostRows(j2.aiCost).rows.slice(2).map((r) => r.words), ['could not be read right now', 'could not be read right now']);
  assert.deepEqual(rows.map((r) => r.words), ['about \u20b988.00, 40 requests', 'about \u20b922.00, 3 reads', 'about \u20b98.80, 5 answers', 'about \u20b90.40, 2 uses']);
});

test('R-1236 words: a part of the AI cost that could not be read, and the line about the nightly clean-up', () => {
  const some = aiCostRows({ english: { calls: 0, rupees: 0 } });
  assert.equal(some.total, 'at least \u20b90.00');
  assert.equal(some.rows[0].words, 'could not be read right now');
  assert.equal(aiCostRows(undefined).total, 'at least \u20b90.00', 'an older HQ server');
  const c = { since: '2026-12-20T21:30:00.000Z', nights: 3, failed: ['web', 'keep'] };
  const [line] = cleanupLines(c);
  assert.match(line.words, /^The nightly clean-up has not worked for 3 nights in a row \(since 21 Dec 2026, 03:00\)\. Not deleted: old feedback, leads and AI counts; old gym and member records past their time in the privacy notice\. They stay longer than our privacy notice promises\. Tell Claude: nightly clean-up, web, keep\.$/);
  for (const odd of [null, {}, { ...c, nights: 1 }, { ...c, failed: ['x'] }, { ...c, since: 'x' }]) assert.deepEqual(cleanupLines(odd), []);
  assert.match(cleanupLines({ silentSince: c.since })[0].words, /^The nightly clean-up has not come to its end since 21 Dec 2026, 03:00\./);
  assert.deepEqual(needsLines({ cleanup: c }).map((l) => l.key), ['cleanup']);
  assert.equal(needsTotal({ cleanup: c }), 1);
  assert.deepEqual(needsRose({ leadsNew: 0 }, { cleanup: c }).map((l) => l.key), ['cleanup']);
  assert.deepEqual(needsRose({ cleanup: c }, { cleanup: { ...c, nights: 4 } }), []);
});

// ------------------------------------------------------------------ R-563 one gym's web page switch (0090)
test('R-563 web page: the gym page reads the switch (0090) and whether pages are open for every gym; before 0090 it says so', async () => {
  const page = { pageOn: false, slug: 'iron-gym', published: true, hiddenByHq: false };
  const panel = [];
  const net = fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [] }, hq_web_page: page } });
  const fetchImpl = async (url, init) => {
    if (String(url) === 'https://app.mettleup.fit/api/switches') {
      panel.push(url);
      return jsonRes(200, { gymPages: false, joinPay: false, aiCharge: true });
    }
    return net.fetchImpl(url, init);
  };
  const j = await (await api('GET', `/api/gym?id=${GYM}`, null, env({ PANEL_ORIGIN: 'https://app.mettleup.fit' }), { ...net, fetchImpl })).json();
  assert.deepEqual(j.webPage, page);
  assert.equal(j.pagesLive, false);
  assert.equal(panel.length, 1);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_web_page')[0].init.body), { p_actor: OWNER, p_gym: GYM });
  // No PANEL_ORIGIN: nothing asked, "could not check". Before 0090: no switch, the rest of the page still works.
  const before = fakeNet({ db: { hq_gym: { gymId: GYM, name: 'Iron', owners: [], recentHq: [] } }, dbMissing: ['hq_web_page'] });
  const j2 = await (await api('GET', `/api/gym?id=${GYM}`, null, env(), before)).json();
  assert.equal(j2.webPage, null);
  assert.equal(j2.pagesLive, null);
  assert.equal(j2.gym.name, 'Iron');
});

test('R-563 web page: switching one gym off and on goes to hq_set_web_page; bad input never reaches the database; before 0090 it says so', async () => {
  const net = fakeNet({ db: { hq_set_web_page: (b) => ({ ok: true, pageOn: b.p_on }) } });
  const off = await api('POST', '/api/gym/web-page', { gymId: GYM, on: false, reason: '  Owner asked  ' }, env(), net);
  assert.equal(off.status, 200);
  assert.deepEqual(await off.json(), { ok: true, pageOn: false });
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_set_web_page')[0].init.body), { p_actor: OWNER, p_gym: GYM, p_on: false, p_note: 'Owner asked' });
  const on = await api('POST', '/api/gym/web-page', { gymId: GYM, on: true }, env(), net);
  assert.deepEqual(await on.json(), { ok: true, pageOn: true });
  assert.equal(JSON.parse(net.rpcCalls('hq_set_web_page')[1].init.body).p_note, null);
  for (const bad of [{ gymId: 'x', on: false }, { gymId: GYM, on: 'no' }, { gymId: GYM }]) {
    assert.equal((await api('POST', '/api/gym/web-page', bad, env(), net)).status, 400);
  }
  assert.equal(net.rpcCalls('hq_set_web_page').length, 2);
  const before = fakeNet({ dbMissing: ['hq_set_web_page'] });
  const r = await quiet(() => api('POST', '/api/gym/web-page', { gymId: GYM, on: false }, env(), before));
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error, 'PAGE_NOT_READY');
});

// ------------------------------------------------------------------ R-1187 HQ: storage line (room.js)
const roomKv = (record) => ({ get: async (key, type) => (key === 'room/last' && record ? (type === 'json' ? record : JSON.stringify(record)) : null), put: async () => {} });

test('storage line: Needs you gets the list only when there is one; every other value is as before', async () => {
  const net = fakeNet({ db: { hq_gyms: [], hq_mettleup_payments_waiting: 2 } });
  const needs = async (extra) => (await api('GET', '/api/needs', null, env(extra), net)).json();
  const at = new Date(NOW * 1000).toISOString();
  const calm = { firstTryAt: at, at, failedAt: null, storePct: 40, storeMb: 400, storeLimitMb: 1000, storeLevel: 0, storeAt: null, filePct: null, fileMb: null, fileLimitMb: null, fileLevel: 0, fileAt: null };
  const before = await needs({ BACKUP: roomKv(null) });
  assert.equal('room' in before, false, 'no record: left out');
  assert.equal(before.paymentsWaiting, 2);
  assert.deepEqual(await needs({ BACKUP: roomKv(calm) }), before);
  const { room, ...rest } = await needs({ BACKUP: roomKv({ ...calm, storePct: 60, storeMb: 600, storeLevel: 60, storeAt: at }) });
  assert.deepEqual(room, [{ kind: 'full', space: 'store', level: 60, pct: 60, mb: 600, limitMb: 1000, since: null }]);
  assert.deepEqual(rest, before);
  const kvDown = { ...roomKv(null), get: async (key) => { if (key === 'room/last') throw new Error('KV is down'); return null; } };
  const { room: unreadable, ...others } = await quiet(() => needs({ BACKUP: kvDown }));
  assert.deepEqual(unreadable, [{ kind: 'unreadable' }]);
  assert.deepEqual(others, before);
});

test('storage line: the System page gets the last check, or null; the rest as before', async () => {
  const net = fakeNet({ db: { hq_system: { dbBytes: 5, dbLimitBytes: 10 } } });
  clearReleaseMemo();
  const system = async (extra) => (await api('GET', '/api/system', null, env(extra), net)).json();
  const none = await system({});
  assert.equal(none.room, null);
  assert.deepEqual(none.system, { dbBytes: 5, dbLimitBytes: 10 });
  const record = { at: '2026-12-23T08:05:00.000Z', storePct: 40 };
  const { room, usageToday, ...rest } = await system({ BACKUP: roomKv(record) });
  assert.deepEqual(room, record);
  assert.deepEqual(usageToday, { blind: true, since: null }); // R-1396: this HQ has no key for Cloudflare's numbers
  const { room: _none, usageToday: noStore, ...before } = none;
  assert.equal(noStore, null);
  // R-1236: the English helper's cost comes from the same store.
  before.aiCost.english = { calls: 0, tokensIn: 0, tokensOut: 0, rupees: 0 };
  assert.deepEqual(rest, before);
});

test('storage line: whatever the check does, the pop-ups of that minute still go out, one call fewer', async () => {
  const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const FCM_SERVICE_ACCOUNT = JSON.stringify({ type: 'service_account', project_id: 'forgeai-test', client_email: 'push@forgeai-test.iam.gserviceaccount.com', private_key: pem });
  const run = async (BACKUP, system) => {
    const seen = { system: 0, sent: 0, max: [] };
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.includes('oauth2')) return jsonRes(200, { access_token: 't', expires_in: 1 });
      if (u.includes('fcm.googleapis.com')) return (seen.sent += 1), jsonRes(200, {});
      if (u.endsWith('/hq_system')) return (seen.system += 1), system();
      if (u.endsWith('/hq_push_next')) {
        seen.max.push(JSON.parse(init.body).p_max);
        return jsonRes(200, seen.max.length === 1 ? { jobId: 'j', kind: 'message', refId: GYM, gymId: GYM, gymName: 'Iron', title: 'Closed', body: 'Sunday', msgKind: 'closed', last: true, tokens: ['phone'] } : null);
      }
      return jsonRes(200, []);
    };
    const out = await quiet(() => everyMinute(env({ BACKUP, FCM_SERVICE_ACCOUNT }), { fetchImpl, now: () => NOW * 1000 }));
    assert.equal(out.sent, 1);
    assert.equal(seen.sent, 1, 'the phone got its pop-up');
    return seen;
  };
  const fine = () => jsonRes(200, { dbBytes: 1, dbLimitBytes: 10 });
  const throws = () => { throw new Error('the gym server is down'); };
  const kvDown = { get: async () => { throw new Error('KV is down'); } };
  const without = await run(kvDown, fine);
  assert.equal(without.system, 0);
  for (const system of [fine, throws, () => jsonRes(500, {})]) {
    const seen = await run(roomKv(null), system);
    assert.equal(seen.system, 1);
    assert.equal(seen.max[0], without.max[0] - 1, 'the check is counted in the run');
  }
});

// ------------------------------------------------------------------ the web database is part of deleting a gym (R-1254)
const PANEL_SQL = new URL('../panel/migrations/', import.meta.url);
const panelFiles = () => readdirSync(PANEL_SQL).filter((f) => f.endsWith('.sql')).sort();

/** Reads table files ([name, sql]): the tables with a gym in them, and the ones that have no rule for a gym delete. */
function gymTables(files) {
  const rules = { gym_id: GYM_ROWS.byGym, request_id: GYM_ROWS.byRequest, gym: Object.keys(GYM_ROWS.kept) };
  const seen = [];
  const noRule = [];
  for (const [f, text] of files) {
    const sql = text.replace(/--.*$/gm, '');
    for (const [, table, columns] of sql.matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+"?(\w+)"?\s*\(([\s\S]*?)\)\s*;/gi)) {
      const column = ['gym_id', 'request_id', 'gym'].find((c) => new RegExp(`(?:^|,)\\s*${c}\\s`, 'm').test(columns));
      if (!column) continue;
      seen.push(table);
      if (!rules[column].includes(table)) noRule.push(`${table}.${column} (${f})`);
    }
    // A gym column that is added later needs a rule too.
    for (const [, table, column] of sql.matchAll(/ALTER TABLE\s+(\w+)\s+ADD COLUMN\s+(gym_id|request_id|gym)\s/gi)) {
      seen.push(table);
      if (!rules[column.toLowerCase()].includes(table)) noRule.push(`${table}.${column} (${f})`);
    }
  }
  return { seen, noRule };
}

test('R-1254: each table of the web database with a gym in it has a rule', () => {
  const files = panelFiles().map((f) => [f, readFileSync(new URL(f, PANEL_SQL), 'utf8')]);
  const { seen, noRule } = gymTables(files);
  assert.deepEqual(noRule, [], 'give the table a rule in GYM_ROWS (deploy/hq/web.js): what happens to it when a gym is deleted?');
  assert.deepEqual([...new Set(seen)].sort(), [...GYM_ROWS.byGym, ...GYM_ROWS.byRequest, ...Object.keys(GYM_ROWS.kept)].sort(), 'the reader sees each table that has a rule');
  // A new table with a gym in it, or a gym column that comes later, is named with its file.
  const made = ['9999_made_up.sql', `CREATE TABLE IF NOT EXISTS made_up (
      id   TEXT PRIMARY KEY,
      gym_id TEXT NOT NULL
    );
    CREATE TABLE no_gym (id TEXT);
    ALTER TABLE feedback ADD COLUMN gym_id TEXT;`];
  assert.deepEqual(gymTables([...files, made]).noRule, ['made_up.gym_id (9999_made_up.sql)', 'feedback.gym_id (9999_made_up.sql)']);
});

const GYM_2 = '99999999-2222-4333-8444-555555555555';
const REQ = 'aaaaaaaa-2222-4333-8444-555555555555';
const goneRequest = (extra = {}) => ({ requestId: REQ, kind: 'gym', gymId: GYM, gymName: 'Iron', joinCode: 'ABC123', doneAt: '2027-01-15T08:00:00Z', cancelledAt: null, gymExists: false, ...extra });
const DELETED = { deleted: true, gymId: GYM, gymName: 'Iron', joinCode: 'ABC123', files: [], tablesChecked: 30, paymentsKept: { paid: 0, notChecked: 0, givenBack: 0 } };
const openRequest = () => goneRequest({ doneAt: null, gymExists: true });

/** Two gyms with a row in each table, and one feedback message and one website form. */
function webWithTwoGyms() {
  const web = d1(panelFiles());
  for (const [g, n] of [[GYM, 1], [GYM_2, 2]]) {
    web.raw.exec(`
      INSERT INTO pay_connections (gym_id, provider, creds, hook, connected_at, updated_at) VALUES ('${g}', 'razorpay', 'sealed', 'hook${n}', 'x', 'x');
      INSERT INTO pay_requests (id, gym_id, kind, amount_p, created_at) VALUES ('pr_${n}', '${g}', 'fee', 100, 'x');
      INSERT INTO pay_events (provider, payment_id, request_id, at) VALUES ('razorpay', 'pay_${n}', 'pr_${n}', 'x');
      INSERT INTO pay_said (request_id, at) VALUES ('pr_${n}', 'x');
      INSERT INTO pay_link_holds (request_id, until) VALUES ('pr_${n}', 'x');
      INSERT INTO pay_gyms (gym_id, updated_at) VALUES ('${g}', 'x');
      INSERT INTO pay_switches (gym_id, updated_at) VALUES ('${g}', 'x');
      INSERT INTO ai_usage (day, gym_id, kind, calls) VALUES ('2027-01-15', '${g}', 'assist', 1);
      INSERT INTO ai_limits (gym_id, per_day) VALUES ('${g}', 5);
      INSERT INTO assist_limits (gym_id, per_day, voice_minutes, set_at) VALUES ('${g}', 5, 5, 'x');
      INSERT INTO once_keys (scope, gym_id, actor, key, at) VALUES ('s', '${g}', 'a', 'k', 'x');`);
  }
  web.raw.exec("INSERT INTO feedback (at, source, text, gym) VALUES ('x', 'member', 'Q', 'ABC123'); INSERT INTO leads (at, phone, gym, city) VALUES ('x', '9800000001', 'Iron', '')");
  return web;
}
const rowsLeft = (web) => Object.fromEntries([...GYM_ROWS.byRequest, ...GYM_ROWS.byGym].map((t) => [t, web.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n]));
const each = (n) => Object.fromEntries([...GYM_ROWS.byRequest, ...GYM_ROWS.byGym].map((t) => [t, n]));
const logged = (net) => net.rpcCalls('hq_log').map((c) => JSON.parse(c.init.body).p_action);

test('R-1254: the web database is part of deleting a gym', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = webWithTwoGyms();
  assert.deepEqual(rowsLeft(web), each(2));
  const net = fakeNet({ db: { hq_delete_requests: [openRequest()], hq_delete_gym: DELETED } });
  const body = await (await api('POST', '/api/delete-requests/delete-gym', { requestId: REQ, typedCode: 'ABC123' }, env({ WEB: web }), net)).json();
  assert.equal(body.webLeft, false);
  assert.deepEqual(rowsLeft(web), each(1), 'one row of the other gym stays in each table');
  assert.deepEqual(await gymsWithRows(web, [{ gymId: GYM, joinCode: 'ABC123' }, { gymId: GYM_2, joinCode: 'XYZ789' }]), [GYM_2]);
  assert.equal(web.raw.prepare('SELECT request_id FROM pay_events').get().request_id, 'pr_2');
  assert.equal(web.raw.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, 1, 'a message has its own time');
  assert.equal(web.raw.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1, 'the website form has its own time');
  assert.deepEqual(logged(net), [], 'the database wrote the line of the delete itself');
  // Still works: a gym with no row there, and the same gym once more.
  assert.equal(await deleteGymRows(web, GYM), 0);
  assert.deepEqual(rowsLeft(web), each(1));
});

test('R-1254: still works: a gym with no row in the web database is deleted as before, and nothing is unfinished', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(panelFiles());
  const net = fakeNet({ db: { hq_delete_requests: [openRequest()], hq_delete_gym: DELETED } });
  const res = await api('POST', '/api/delete-requests/delete-gym', { requestId: REQ, typedCode: 'ABC123' }, env({ WEB: web }), net);
  const body = await res.json();
  assert.deepEqual([res.status, body.deleted, body.webLeft], [200, true, false]);
  assert.match(deletedWords(body).words, /Now tell the gym it is done\.$/);
  assert.deepEqual(logged(net), []);
  const list = await (await api('GET', '/api/delete-requests', null, env({ WEB: web }), fakeNet({ db: { hq_delete_requests: [goneRequest()] } }))).json();
  assert.deepEqual(list.webLeft, []);
});

test('R-1254: a table that is not there yet does not stop the others', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = webWithTwoGyms();
  web.raw.exec('DROP TABLE once_keys; DROP TABLE pay_link_holds');
  assert.equal(await deleteGymRows(web, GYM), 9);
  assert.deepEqual(await gymsWithRows(web, [{ gymId: GYM, joinCode: 'ABC123' }]), []);
  assert.equal(await deleteGymRows(d1(['0001_feedback.sql']), GYM), 0);
});

test('R-1254: a refused delete touches no web row', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = webWithTwoGyms();
  const net = fakeNet({ db: { hq_delete_requests: [openRequest()] }, dbFail: { hq_delete_gym: 'WRONG_CODE' } });
  const res = await api('POST', '/api/delete-requests/delete-gym', { requestId: REQ, typedCode: 'NOPE00' }, env({ WEB: web }), net);
  assert.deepEqual(await res.json(), { error: 'WRONG_CODE' });
  assert.deepEqual(rowsLeft(web), each(2));
  assert.deepEqual(logged(net), ['delete_gym_refused']);
  // A database without 0201 has no function with the fourth value: nothing is deleted, and it is no refusal.
  const old = fakeNet({ dbMissing: ['hq_delete_gym'] });
  assert.deepEqual(await (await api('POST', '/api/delete-requests/delete-gym', { requestId: REQ, typedCode: 'ABC123' }, env({ WEB: web }), old)).json(), { error: 'DELETE_NOT_READY' });
  assert.equal(errorWords('DELETE_NOT_READY'), 'The database is not ready for this. Nothing was deleted.');
  assert.equal(JSON.parse(old.rpcCalls('hq_delete_gym')[0].init.body).p_keep_payments, true, 'each call says that the payments stay');
  assert.deepEqual(rowsLeft(web), each(2));
  assert.deepEqual(logged(old), []);
});

test('R-1254: the web part fails, HQ knows it, and the second try finishes it', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = webWithTwoGyms();
  // The last table refuses: the whole batch is undone, so no payment row is half deleted.
  web.raw.exec("CREATE TRIGGER stop_it BEFORE DELETE ON once_keys BEGIN SELECT RAISE(ABORT, 'no'); END");
  const net = fakeNet({ db: { hq_delete_requests: [openRequest()], hq_delete_gym: DELETED } });
  const res = await api('POST', '/api/delete-requests/delete-gym', { requestId: REQ, typedCode: 'ABC123' }, env({ WEB: web }), net);
  const body = await res.json();
  assert.equal(res.status, 200, 'the gym is deleted, and that cannot be undone');
  assert.deepEqual([body.deleted, body.webLeft], [true, true]);
  assert.deepEqual(rowsLeft(web), each(2));
  assert.deepEqual(logged(net), ['delete_gym_web_left']);
  assert.equal(JSON.parse(net.rpcCalls('hq_log')[0].init.body).p_reason, 'Iron (ABC123)', 'the Log names the gym');

  // The page shows the card; a delete with nothing left and a request for one member have none.
  const others = [goneRequest({ requestId: GYM_2, gymId: REQ }), goneRequest({ requestId: GYM, kind: 'member', gymId: GYM_2, gymExists: true })];
  const later = fakeNet({ db: { hq_delete_requests: [goneRequest(), ...others] } });
  const list = async (w) => (await (await api('GET', '/api/delete-requests', null, env({ WEB: w }), later)).json());
  assert.deepEqual((await list(web)).webLeft, [REQ]);
  const broken = await list({ prepare: () => { throw new Error('down'); } });
  assert.deepEqual([broken.webLeft, broken.requests.length], [null, 3], 'could not look is not "nothing left"');

  // A second fault says "not saved"; then it works, also two times.
  const again = () => api('POST', '/api/delete-requests/web-rows', { requestId: REQ }, env({ WEB: web }), later);
  assert.equal((await again()).status, 503);
  assert.deepEqual(logged(later), ['delete_gym_web_again', 'delete_gym_web_again_not_saved']);
  web.raw.exec('DROP TRIGGER stop_it');
  assert.deepEqual(await (await again()).json(), { ok: true, removed: 11 });
  assert.deepEqual((await list(web)).webLeft, []);
  assert.deepEqual(await (await again()).json(), { ok: true, removed: 0 });
  assert.deepEqual(rowsLeft(web), each(1));
});

test('R-1254: a lost answer is not a refusal: HQ looks again and goes on, or says that it is not sure', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const run = async (requests, dbFail = null) => {
    const web = webWithTwoGyms();
    const net = fakeNet({ db: { hq_delete_requests: requests }, dbFail });
    const fetchImpl = (u, init) => (/\/hq_delete_gym$/.test(String(u)) ? Promise.reject(new Error('reset')) : net.fetchImpl(u, init));
    const res = await api('POST', '/api/delete-requests/delete-gym', { requestId: REQ, typedCode: 'ABC123' }, env({ WEB: web }), { fetchImpl });
    return { web, net, status: res.status, body: await res.json() };
  };
  const gone = await run([goneRequest()]);
  assert.deepEqual([gone.status, gone.body.answerLost, gone.body.webLeft, gone.body.gymName], [200, true, false, 'Iron']);
  assert.deepEqual(rowsLeft(gone.web), each(1));
  assert.deepEqual(logged(gone.net), ['delete_gym_answer_lost']);
  assert.match(deletedWords(gone.body).words, /pictures were not checked/);
  const there = await run([openRequest()]);
  assert.deepEqual([there.status, there.body], [503, { error: 'DELETE_UNSURE' }]);
  assert.deepEqual(rowsLeft(there.web), each(2));
  assert.deepEqual(logged(there.net), [], 'no line says "refused"');
  // The list cannot be read either: HQ does not know, so it says the same and touches nothing.
  const unread = await run([goneRequest()], { hq_delete_requests: 'connection refused' });
  assert.equal(unread.net.rpcCalls('hq_delete_requests').length, 1, 'HQ looked');
  assert.deepEqual([unread.status, unread.body], [503, { error: 'DELETE_UNSURE' }]);
  assert.deepEqual(rowsLeft(unread.web), each(2));
  assert.deepEqual(logged(unread.net), []);
  assert.match(errorWords('DELETE_UNSURE'), /Load this page again before you try once more/);
});

test('R-1254: a website form marked "won" goes off "won" with its gym; the form of another gym stays', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(panelFiles());
  web.raw.exec(`INSERT INTO leads (at, phone, gym, city, status, note) VALUES
    ('x', '9800000001', 'Iron', '', 'won', 'Called | Gym made in HQ: ABC123'), ('x', '9800000002', 'Steel', '', 'won', 'Gym made in HQ: XYZ789'), ('x', '9800000003', 'Tin', '', 'won', '')`);
  const both = [{ gymId: GYM, joinCode: 'ABC123' }, { gymId: GYM_2, joinCode: 'XYZ789' }];
  assert.deepEqual(await gymsWithRows(web, both), [GYM, GYM_2]);
  assert.equal(await deleteGymRows(web, GYM, 'ABC123'), 1);
  assert.deepEqual(web.raw.prepare('SELECT status FROM leads ORDER BY id').all().map((r) => r.status), ['lost', 'won', 'won']);
  assert.deepEqual(await gymsWithRows(web, both), [GYM_2]);
  assert.equal(await deleteGymRows(web, GYM_2), 0, 'no code: no form is touched');
});

test('R-1254: a gym made from a form is found by its form at any status, also after the note is written again', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = d1(panelFiles());
  const long = 'x'.repeat(495);
  web.raw.exec(`INSERT INTO leads (at, phone, gym, city, status, note) VALUES
    ('x', '9800000001', 'Iron', '', 'demo', 'Called'), ('x', '9800000002', 'Steel', '', 'lost', ''), ('x', '9800000003', 'Tin', '', 'new', '${long}')`);
  const leads = () => web.raw.prepare('SELECT status, note FROM leads ORDER BY id').all().map((r) => [r.status, r.note]);
  const post = async (path, body, code = 'ABC123') => {
    const net = fakeNet({ db: { hq_create_gym: { gymId: GYM, joinCode: code } } });
    return (await api('POST', path, body, env({ WEB: web }), net)).status;
  };
  // "Make a gym for this lead" on each form: only "new" and "called" move to "demo"; each form gets the mark, also behind a full note.
  for (const [i, code] of [[1, 'ABC123'], [2, 'XYZ789'], [3, 'QRS456']]) assert.equal(await post('/api/gym/create', { gymName: 'A', ownerName: 'B', phone: '9800000001', leadId: i }, code), 200);
  assert.deepEqual(leads().slice(0, 2), [['demo', 'Called | Gym made in HQ: ABC123'], ['lost', 'Gym made in HQ: XYZ789']]);
  assert.equal(leads()[2][0], 'demo');
  assert.ok(leads()[2][1].endsWith('x | Gym made in HQ: QRS456') && leads()[2][1].length <= 500);
  // The team writes the note again, or empties it (an old page does not know the mark): the mark stays, one time.
  assert.equal(await post('/api/leads/status', { id: 1, status: 'won', note: '' }), 200);
  assert.equal(await post('/api/leads/status', { id: 3, status: 'won', note: 'Paid | Gym made in HQ: QRS456' }), 200);
  assert.deepEqual([leads()[0], leads()[2]], [['won', 'Gym made in HQ: ABC123'], ['won', 'Paid | Gym made in HQ: QRS456']]);
  assert.equal(await deleteGymRows(web, GYM, 'ABC123'), 1);
  assert.deepEqual(leads().map((l) => l[0]), ['lost', 'lost', 'won']);
  // Still works: a form with no gym keeps the note as it was typed.
  web.raw.exec("INSERT INTO leads (at, phone, gym, city, status, note) VALUES ('x', '9800000004', 'Zinc', '', 'new', 'Call | after 6 | ')");
  assert.equal(await post('/api/leads/status', { id: 4, status: 'called', note: 'Call | after 7 | ' }), 200);
  assert.equal(leads()[3][1], 'Call | after 7 | '.trim());
});

test('R-1254: the web part is refused for a gym that lives, an open request and an old sign-in', { skip: !sqlite && 'no node:sqlite here' }, async () => {
  const web = webWithTwoGyms();
  const ask = async (requests, w = who) => {
    const net = fakeNet({ db: { hq_delete_requests: requests } });
    const res = await quiet(() => handleApi(new Request(`${ORIGIN}/api/delete-requests/web-rows`, { method: 'POST', body: JSON.stringify({ requestId: REQ, gymId: GYM }) }), env({ WEB: web }), w, { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) }));
    return (await res.json()).error;
  };
  assert.equal(await ask([]), 'GONE');
  assert.equal(await ask([openRequest()]), 'INVALID');
  assert.equal(await ask([goneRequest({ gymExists: true })]), 'INVALID', 'done, but the gym lives');
  assert.equal(await ask([goneRequest({ kind: 'member' })]), 'INVALID');
  assert.equal(await ask([goneRequest({ doneAt: null, cancelledAt: '2027-01-15T08:00:00Z' })]), 'INVALID');
  assert.equal(await ask([goneRequest()], { email: OWNER, authAt: NOW - FRESH_SECONDS - 5 }), 'FRESH');
  assert.deepEqual(rowsLeft(web), each(2));
});

test('R-1254: HQ says what is done, what is kept and what is not finished', () => {
  const res = { gymName: 'Iron', tablesChecked: 30, filesRemoved: 2, filesLeft: [], webLeft: false };
  assert.deepEqual(deletedWords(res), { words: 'Deleted Iron. Checked 30 tables: nothing left. Pictures removed: 2. Now tell the gym it is done.', tone: 'good' });
  assert.match(deletedWords({ ...res, paymentsKept: { paid: 1, notChecked: 0, givenBack: 0 } }).words, /Kept for tax: 1 payment record \(1 paid\)\./);
  assert.match(deletedWords({ ...res, paymentsKept: { paid: 2, notChecked: 1, givenBack: 1 }, filesLeft: [{}] }).words, /1 pictures are left.*Kept for tax: 4 payment records \(2 paid, 1 not yet checked, 1 given back\)\./);
  const open = deletedWords({ ...res, webLeft: true });
  assert.equal(open.tone, 'warn');
  assert.match(open.words, /Not finished: .*press “Finish the delete”/);
  assert.doesNotMatch(open.words, /Now tell the gym/);
  for (const a of ['delete_gym_answer_lost', 'delete_gym_web_left', 'delete_gym_web_again', 'delete_gym_web_again_not_saved']) assert.doesNotMatch(actionWords(a), /_/);
  const page = readFileSync(new URL('../../apps/hq/public/app.js', import.meta.url), 'utf8');
  assert.match(page, /'Finish the delete'[\s\S]{0,120}\/api\/delete-requests\/web-rows/);
});

// R-1376 (audit D-49): the tests above that need the built-in database are skipped on a computer without it. In the cloud
// that would be a green run that tested nothing, so there it is a fault.
test('the cloud has the built-in database, so no test of this file is skipped there', { skip: !process.env.CI && 'only in the cloud' }, () => {
  assert.ok(sqlite, 'no node:sqlite: the tests of this file that use it were skipped');
});

// ------------------------------------------------------------------ R-1402: reports in the Gym feed (0239)
test('R-1402 feed reports: the list, the photo and the answer go to the database with the verified email; each look is in the Log', async () => {
  const list = { open: 1, oldest: '2027-01-15T01:00:00Z', reports: [{ id: 7 }], many: [] };
  const net = fakeNet({ db: { hq_gyms: [], hq_feed_reports: list, hq_feed_photo: { photo: '/9j/AAAA' }, hq_feed_decide: { report: { id: 7, decision: 'removed' } } } });
  assert.deepEqual((await (await api('GET', '/api/needs', null, env(), net)).json()).feedReports, { open: 1, oldest: list.oldest }, 'counts only: no name');
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_feed_reports')[0].init.body), { p_all: false });
  assert.equal(net.rpcCalls('hq_log').length, 0);
  assert.deepEqual(await (await api('GET', '/api/feed-reports', null, env(), net)).json(), list);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_feed_reports')[1].init.body), { p_all: true });
  assert.equal(JSON.parse(net.rpcCalls('hq_log')[0].init.body).p_action, 'view_feed_reports');
  assert.deepEqual(await (await api('GET', '/api/feed-photo?report=7', null, env(), net)).json(), { photo: '/9j/AAAA' });
  assert.equal((await api('GET', '/api/feed-photo?report=x', null, env(), net)).status, 400);
  assert.equal((await api('POST', '/api/feed-decide', { report: 7, remove: true, stop: false }, env(), net)).status, 200);
  assert.deepEqual(JSON.parse(net.rpcCalls('hq_feed_decide')[0].init.body), { p_who: OWNER, p_report: 7, p_remove: true, p_stop: false });
  for (const bad of [{ report: '7', remove: true, stop: false }, { report: 7, stop: false }, { report: 7, remove: true }]) assert.equal((await api('POST', '/api/feed-decide', bad, env(), net)).status, 400);
  assert.equal(net.rpcCalls('hq_feed_decide').length, 1, 'a half answer never reaches the database');
  const gone = fakeNet({ db: { hq_feed_decide: { report: null } } });
  assert.deepEqual(await (await api('POST', '/api/feed-decide', { report: 7, remove: true, stop: false }, env(), gone)).json(), { error: 'REPORT_GONE' });
});

test('R-1402 feed reports: before 0239 "Needs you" is as before and the page says what is missing; without a sign-in nobody answers a report', async () => {
  const before = fakeNet({ dbMissing: ['hq_feed_reports', 'hq_feed_photo', 'hq_feed_decide'], db: { hq_gyms: [], hq_mettleup_payments_waiting: 2 } });
  const needs = await (await api('GET', '/api/needs', null, env(), before)).json();
  assert.deepEqual([needs.feedReports, needs.paymentsWaiting, needs.gymsNew], [null, 2, 0]);
  assert.deepEqual(await (await api('GET', '/api/feed-reports', null, env(), before)).json(), { error: 'FEED_NOT_READY' });
  const net = fakeNet({ db: { hq_feed_decide: { report: { id: 7 } } } });
  const send = (headers) => handle(new Request(`${ORIGIN}/api/feed-decide`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ report: 7, remove: true, stop: false }) }), env(), { fetchImpl: net.fetchImpl, now: new Date(NOW * 1000) });
  assert.equal((await send({})).status, 401);
  assert.equal(net.rpcCalls('hq_feed_decide').length, 0);
  assert.equal((await send({ Cookie: await sessionCookie() })).status, 200);
});
