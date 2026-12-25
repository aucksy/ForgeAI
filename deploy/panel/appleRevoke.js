// R-1283 (Apple rule 5.1.1(v)): "Delete my account" of a member with Sign in with Apple also ends the link at Apple.
// The app sends the one-time code of Apple's own sheet; this file deletes the account and then asks Apple to end the link.
//
//   POST /api/account/delete-apple  {code} + the member's own sign-in
//        -> {ok: true, account: 'deleted'|'kept', revoked} | 401 {failure: 'sign-in'} | 502 {failure: 'server'}: nothing was
//        deleted | 504 {error: 'NOT_KNOWN'}: the delete may still end, so the app asks if the account is gone
//   POST /api/account/apple-revoke  {code} + the sign-in: only the link (the under-18 delete) -> {ok: true, revoked}
//   GET  /api/account/apple-revoke/selftest -> {key: 'ok'|'bad'|'off'|'unknown'}: does Apple take our key?
//
// The delete comes BEFORE the link: a delete that failed never ends the member's sign-in. And a fault at Apple, also a
// wrong key, never stops a delete: then `revoked` is false and the app says how to remove the link by hand.
//
// OFF until both secrets exist: APPLE_SIGNIN_KEY (the text of Apple's .p8 file) and APPLE_SIGNIN_KEY_ID.
// PRIVACY: nothing is stored. No log line holds the code, a token, an Apple id, an email or an error's own words.

const APPLE = 'https://appleid.apple.com';
const APP_ID = 'com.mettleup.app';
const TEAM_ID = '6LR22K4WZ9';
/**
 * How long each step may take, in ms. Together under the 45 s that the app waits. The steps after the sign-in stay under
 * the 30 s that Cloudflare gives a job when the phone has left.
 */
export const WAITS = { signIn: 10_000, swap: 8_000, remove: 10_000, revoke: 8_000 };
/** Apple's word about our key is kept this long, so a stranger in a loop never makes us ask Apple each time. */
const KEPT_S = 300;

// ------------------------------------------------------------------ pure helpers

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const textUrl = (text) => b64url(new TextEncoder().encode(text));

/** The bytes of a PEM key, also when its line ends became the two characters backslash and n (as deploy/hq/push.js). PURE. */
export function pemToDer(pem) {
  const b64 = String(pem).replace(/-----[^-]+-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Apple's "client secret": a short-lived JWT signed with our key. Throws when the key cannot be read. */
export async function clientSecret(env, nowSec) {
  const header = textUrl(JSON.stringify({ alg: 'ES256', kid: String(env.APPLE_SIGNIN_KEY_ID).trim() }));
  const claims = textUrl(JSON.stringify({ iss: TEAM_ID, iat: nowSec, exp: nowSec + 300, aud: APPLE, sub: APP_ID }));
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(env.APPLE_SIGNIN_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(sig)}`;
}

/** Whose Apple Account the id token names, or null. Not verified: it comes straight from Apple over TLS. PURE. */
export function idTokenSub(idToken) {
  try {
    const part = String(idToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const sub = JSON.parse(atob(part))?.sub;
    return typeof sub === 'string' && sub ? sub : null;
  } catch {
    return null; // quiet: "cannot be read" is an answer; the caller then says that the link is not ended
  }
}

/** Apple's id of the signed-in member, or null when the account has no Apple sign-in. PURE. */
function appleSubOf(user) {
  const it = (Array.isArray(user.identities) ? user.identities : []).find((i) => i?.provider === 'apple');
  return it ? String(it.identity_data?.sub ?? it.id ?? '') || null : null;
}

const switchedOn = (env) => Boolean(String(env.APPLE_SIGNIN_KEY ?? '').trim() && String(env.APPLE_SIGNIN_KEY_ID ?? '').trim());

// ------------------------------------------------------------------ asking and answering

function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

const say = (route, outcome) => console.log(`[apple-revoke] ${route} ${outcome}`);

/** One question with a time limit: { status, body } (body null when it is no JSON), or null when no whole answer came. */
async function ask(fetcher, url, init, ms) {
  let status;
  let text;
  try {
    const r = await fetcher(url, { ...init, signal: AbortSignal.timeout(ms) });
    status = r.status;
    text = await r.text();
  } catch {
    return null; // quiet: each caller turns "no answer" into its own outcome, which is logged
  }
  try {
    return { status, body: JSON.parse(text) };
  } catch {
    return { status, body: null }; // quiet: Apple's answer to a revoke is empty
  }
}

const askApple = (fetcher, path, fields, ms) => ask(fetcher, `${APPLE}${path}`, { method: 'POST', body: new URLSearchParams({ client_id: APP_ID, ...fields }) }, ms);

/** The checks that both POST routes share: { refuse } or { code, auth, appleSub }. */
async function whoAsks(request, env, route, { supabase, key, fetcher, waits }) {
  const no = (status, body, outcome) => {
    say(route, outcome);
    return { refuse: answer(status, { ok: false, ...body }) };
  };
  if (!switchedOn(env)) return no(503, { error: 'OFF' }, 'off');
  let code = null;
  if (request.method === 'POST') {
    try {
      const raw = await request.text();
      if (raw.length <= 2000) code = JSON.parse(raw)?.code;
    } catch {
      code = null; // quiet: refused and logged on the next line
    }
  }
  if (typeof code !== 'string' || !/^[A-Za-z0-9._-]{10,200}$/.test(code)) return no(400, { error: 'BAD_REQUEST' }, 'bad-request');
  const auth = request.headers.get('Authorization');
  if (!auth) return no(401, { failure: 'sign-in' }, 'not-signed-in');
  const user = await ask(fetcher, `${supabase}/auth/v1/user`, { headers: { apikey: key, Authorization: auth } }, waits.signIn);
  if (user?.status === 401 || user?.status === 403) return no(401, { failure: 'sign-in' }, 'not-signed-in');
  if (user?.status !== 200 || !user.body || typeof user.body !== 'object') return no(502, { failure: 'server' }, 'sign-in-not-read');
  return { code, auth, appleSub: appleSubOf(user.body) };
}

/** The one-time code becomes a token that can be ended. Never throws: null for a wrong key, a refusal or no answer. */
async function swapCode(env, code, { fetcher, now, waits }) {
  let secret;
  try {
    secret = await clientSecret(env, Math.floor(now / 1000));
  } catch {
    return null; // quiet: a wrong key must never stop a delete; the outcome line says code-swapped=false
  }
  const r = await askApple(fetcher, '/auth/token', { client_secret: secret, code, grant_type: 'authorization_code' }, waits.swap);
  if (r?.status !== 200) return null;
  const hint = r.body?.refresh_token ? 'refresh_token' : 'access_token';
  const token = r.body?.[hint];
  return typeof token === 'string' && token ? { secret, token, hint, sub: idTokenSub(r.body.id_token) } : null;
}

/**
 * Is the account's link at Apple gone? Only the link of the account's own Apple ID is ended. For any other Apple ID in the
 * sheet Apple is not asked, because that person can use MettleUp too; the app then says how to remove the link by hand.
 * Never throws.
 */
async function linkGone(swapped, appleSub, { fetcher, waits }) {
  if (!swapped?.sub || swapped.sub !== appleSub) return false;
  const r = await askApple(fetcher, '/auth/revoke', { client_secret: swapped.secret, token: swapped.token, token_type_hint: swapped.hint }, waits.revoke);
  return r?.status === 200;
}

/** The Worker finishes the job also when the phone has left: a deleted account must not keep its link. The job never throws. */
function keepGoing(ctx, job) {
  if (ctx) ctx.waitUntil(job);
  return job;
}

// ------------------------------------------------------------------ the routes

/** POST /api/account/delete-apple */
export function handleAppleDelete(request, env, { supabase, key, ctx, fetcher = fetch, now = Date.now(), waits = WAITS }) {
  return keepGoing(ctx, deleteThenRevoke(request, env, { supabase, key, fetcher, now, waits }));
}

async function deleteThenRevoke(request, env, o) {
  const { supabase, key, fetcher, waits } = o;
  const who = await whoAsks(request, env, 'delete', o);
  if (who.refuse) return who.refuse;
  const swapped = await swapCode(env, who.code, o);
  const gone = await ask(
    fetcher,
    `${supabase}/rest/v1/rpc/member_account_delete`,
    { method: 'POST', headers: { apikey: key, Authorization: who.auth, 'Content-Type': 'application/json' }, body: '{}' },
    waits.remove,
  );
  if (gone?.status === 401 || gone?.status === 403) {
    say('delete', 'refused-sign-in');
    return answer(401, { ok: false, failure: 'sign-in' });
  }
  if (gone && gone.status >= 400 && gone.status < 500) {
    say('delete', `refused status=${gone.status}`);
    return answer(502, { ok: false, failure: 'server' });
  }
  if (gone?.status !== 200) {
    // The database may still finish it: never "nothing was deleted", and the link is left alone.
    say('delete', `not-known status=${gone?.status ?? 'none'}`);
    return answer(504, { error: 'NOT_KNOWN' });
  }
  const account = gone.body?.account === 'kept' ? 'kept' : 'deleted';
  const revoked = await linkGone(swapped, who.appleSub, o);
  say('delete', `${account} code-swapped=${Boolean(swapped)} revoked=${revoked}`);
  return answer(200, { ok: true, account, revoked });
}

/** POST /api/account/apple-revoke */
export function handleAppleRevoke(request, env, { supabase, key, ctx, fetcher = fetch, now = Date.now(), waits = WAITS }) {
  return keepGoing(ctx, revokeOnly(request, env, { supabase, key, fetcher, now, waits }));
}

async function revokeOnly(request, env, o) {
  const who = await whoAsks(request, env, 'revoke', o);
  if (who.refuse) return who.refuse;
  const swapped = await swapCode(env, who.code, o);
  if (!swapped) {
    say('revoke', 'code-swapped=false');
    return answer(502, { ok: false, failure: 'server' });
  }
  const revoked = await linkGone(swapped, who.appleSub, o);
  say('revoke', `code-swapped=true revoked=${revoked}`);
  return answer(200, { ok: true, revoked });
}

/** GET /api/account/apple-revoke/selftest: a made-up code, so "invalid_grant" means that Apple took our key. */
export async function handleAppleSelfTest(request, env, { fetcher = fetch, now = Date.now(), waits = WAITS, cache = globalThis.caches?.default } = {}) {
  if (request.method !== 'GET') {
    say('selftest', 'bad-request');
    return answer(400, { ok: false, error: 'BAD_REQUEST' });
  }
  const out = (body, how = '') => {
    say('selftest', `${body.key}${how}`);
    return answer(200, body);
  };
  // These two ask nobody, so they are never kept: a key that was just set shows at once.
  if (!switchedOn(env)) return out({ key: 'off' });
  let secret;
  try {
    secret = await clientSecret(env, Math.floor(now / 1000));
  } catch {
    return out({ key: 'bad' }, ' the key cannot be read');
  }
  const name = new Request('https://cache.forgeai/apple-selftest');
  try {
    const hit = cache && (await cache.match(name));
    if (hit) return out(await hit.json(), ' (kept)');
  } catch {
    say('selftest', 'the kept answer could not be read');
  }
  const r = await askApple(fetcher, '/auth/token', { client_secret: secret, code: 'selftest.invalid', grant_type: 'authorization_code' }, waits.swap);
  const word = /^[a-z_]{1,40}$/.test(r?.body?.error ?? '') ? r.body.error : 'no answer';
  const body = word === 'invalid_grant' ? { key: 'ok' } : word === 'invalid_client' ? { key: 'bad' } : { key: 'unknown', apple: word };
  try {
    if (cache) await cache.put(name, new Response(JSON.stringify(body), { headers: { 'Cache-Control': `max-age=${KEPT_S}` } }));
  } catch {
    say('selftest', 'the answer could not be kept');
  }
  return out(body);
}
