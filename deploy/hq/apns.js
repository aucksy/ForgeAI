// F444 (iphone-gym-alerts): gym pop-ups reach iPhones. push.js builds one Google (FCM) message per phone; for an
// iPhone address this file turns it into Apple's form and sends it straight to Apple's push service (APNs) over
// plain fetch (Cloudflare speaks HTTP/2 to Apple: probe 21 Dec 2026, Apple answered 403 MissingProviderToken).
//
// Secrets on forgeai-hq (`npx wrangler secret put <NAME> --name forgeai-hq`, through his "Add a key" box):
//   APNS_KEY_P8   the Apple key file "MettleUp push" as it is (-----BEGIN PRIVATE KEY----- ...)
//   APNS_KEY_ID   its 10-character Key ID
//   APNS_HOST     optional: api.sandbox.push.apple.com for a test; default api.push.apple.com (TestFlight, App Store)
// Without the key, iPhone pop-ups are skipped (one log line a run); Android is never held back.

import { b64url } from './push.js';
import { PUSH_WAIT_MS } from './webpush.js';

export const APNS_TEAM = '6LR22K4WZ9';
export const APNS_TOPIC = 'com.mettleup.app';
const DEFAULT_HOST = 'api.push.apple.com';
/** R11: every Worker copy signs for the same 40-minute step, so Apple sees at most one new token per step. */
const STEP_S = 2400;
/** Apple's answers that mean the address is gone (drop it, like Google's UNREGISTERED). */
const DEAD_REASONS = new Set(['BadDeviceToken', 'Unregistered', 'DeviceTokenNotForTopic']);
const TOKEN_REASONS = new Set(['ExpiredProviderToken', 'InvalidProviderToken']);

/**
 * An iPhone address: whole bytes in hex, 64 characters today (D2). Apple says that the length can change, so up to 200
 * are taken: a longer one sent to Google would be called dead and deleted. Google's are long and hold ':'. PURE.
 */
export function isApnsAddress(t) {
  return typeof t === 'string' && /^(?:[0-9a-f]{2}){32,100}$/i.test(t);
}

function p8ToDer(pem) {
  const b64 = String(pem).replace(/-----[^-]+-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let kept = null; // { kid, step, jwt: the PROMISE of the token }

/** Tests only. */
export function forgetApnsToken() {
  kept = null;
}

/**
 * Apple's signed token (D4): ES256, header {alg, kid}, claims {iss: team, iat}. Kept for its 40-minute step.
 * -> the token, or null when the key or its id is missing or not a key. The signing PROMISE is kept, not its result:
 * each signature is random, so six phones that ask at once would otherwise show Apple six tokens, and Apple refuses
 * many new tokens in a short time. `fresh` (Apple refused the kept one) signs again with the time now, not the step's.
 */
export async function apnsToken(env, now = Date.now(), { fresh = false } = {}) {
  const kid = String(env.APNS_KEY_ID || '').trim();
  const p8 = env.APNS_KEY_P8;
  if (!kid || !p8) return null;
  const step = Math.floor(now / 1000 / STEP_S) * STEP_S;
  if (!fresh && kept && kept.kid === kid && kept.step === step) return kept.jwt;
  const mine = { kid, step, jwt: signToken(kid, p8, fresh ? Math.floor(now / 1000) : step) };
  kept = mine;
  const jwt = await mine.jwt;
  if (!jwt && kept === mine) kept = null; // not a key: nothing to keep
  return jwt;
}

/** -> the signed token, or null when `p8` is not a key. Never throws. */
async function signToken(kid, p8, iat) {
  let key;
  try {
    key = await crypto.subtle.importKey('pkcs8', p8ToDer(p8), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  } catch {
    return null;
  }
  const head = b64url(JSON.stringify({ alg: 'ES256', kid }));
  const claims = b64url(JSON.stringify({ iss: APNS_TEAM, iat }));
  // WebCrypto's ECDSA signature is already the raw r||s form a JWT needs.
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64url(new Uint8Array(sig))}`;
}

function ttlSeconds(ttl) {
  const n = parseInt(String(ttl || ''), 10);
  return Number.isFinite(n) && n > 0 ? n : 21600;
}

function cutBytes(s, max) {
  let out = '';
  const enc = new TextEncoder();
  for (const ch of String(s)) {
    if (enc.encode(out + ch).length > max) break;
    out += ch;
  }
  return out;
}

/**
 * The Google message push.js built, in Apple's form (D3): same title and line (L2), the tap's data as a top-level
 * `body` dictionary (expo-notifications hands it to the app as `data`). -> { payload, headers }. PURE.
 */
export function toApns(fcm, now = Date.now()) {
  const m = (fcm && fcm.message) || {};
  const d = m.data || {};
  let body = {};
  try {
    body = d.body ? JSON.parse(d.body) : {};
  } catch {
    body = {};
  }
  for (const k of ['push', 'noticeId', 'noteId', 'gymId']) if (d[k] !== undefined && body[k] === undefined) body[k] = d[k];
  const payload = {
    aps: {
      alert: { title: String(d.title || 'MettleUp'), body: String(d.message || '') },
      sound: 'default',
      'thread-id': String(d.gymId || '') || 'mettleup',
    },
    body,
  };
  const headers = {
    'apns-topic': APNS_TOPIC,
    'apns-push-type': 'alert',
    'apns-priority': '10',
    'apns-expiration': String(Math.floor(now / 1000) + ttlSeconds(m.android && m.android.ttl)),
  };
  if (d.tag) headers['apns-collapse-id'] = cutBytes(d.tag, 64);
  return { payload, headers };
}

/**
 * Send one Google-shaped message to one iPhone address through Apple (D5, R3, R8). Never throws.
 * `run` is one push run's shared state: after a second token refusal Apple sends stop for that run, and the
 * missing-key line is written once. -> {ok} | {dead} | {skipped} | {failed, status, reason}, each with `calls`
 * (outside calls made, for the run's budget).
 */
export async function sendApns(env, address, fcm, { fetchImpl = fetch, now = Date.now(), run = {} } = {}) {
  if (run.appleStopped) return { failed: true, status: 0, reason: 'stopped', calls: 0 };
  let jwt = await apnsToken(env, now);
  if (!jwt) {
    if (!run.appleNoKeyWarned) {
      run.appleNoKeyWarned = true;
      console.warn('[push] APNS_KEY_P8 or APNS_KEY_ID is not set (or not a key): iPhone pop-ups are skipped this run');
    }
    return { skipped: true, calls: 0 };
  }
  const host = String(env.APNS_HOST || DEFAULT_HOST).trim() || DEFAULT_HOST;
  const { payload, headers } = toApns(fcm, now);
  const text = JSON.stringify(payload);
  let calls = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    let status = 0;
    let reason = '';
    try {
      calls += 1;
      const res = await fetchImpl(`https://${host}/3/device/${address}`, {
        method: 'POST',
        headers: { ...headers, authorization: `bearer ${jwt}`, 'content-type': 'application/json' },
        body: text,
        // R-1232: as every outside call of the pop-up job, an Apple that never answers holds nobody up.
        signal: AbortSignal.timeout(PUSH_WAIT_MS),
      });
      status = res.status;
      const raw = await res.text();
      try {
        reason = raw ? String(JSON.parse(raw).reason || '') : '';
      } catch {
        reason = '';
      }
    } catch (e) {
      console.warn('[push] apple 0', e instanceof Error ? e.message : 'error');
      return { failed: true, status: 0, reason: 'network', calls };
    }
    if (status >= 200 && status < 300) return { ok: true, calls };
    // Review fix: an address is dead by Apple's word only on the production host. A production address sent to the
    // sandbox (APNS_HOST left on after a test) answers BadDeviceToken: never delete every iPhone for our own setting.
    const dead = status === 410 || (status === 400 && DEAD_REASONS.has(reason));
    if (dead && host === DEFAULT_HOST) return { dead: true, calls };
    // R8 + review fix: one new token and one retry per RUN, not per address, so a refused key never pushes a run past
    // the Worker's call cap (a group of 6 iPhones would otherwise retry 6 times at once).
    const tokenRefused = status === 403 && TOKEN_REASONS.has(reason);
    if (tokenRefused && !run.appleRetried) {
      run.appleRetried = true;
      jwt = await apnsToken(env, now, { fresh: true });
      run.appleNew = jwt;
      if (jwt) continue;
    }
    // R8: a key Apple keeps refusing must not eat the run's budget meant for Android. Review 24 Dec 2026: the phones
    // sent to together with the first one were refused with the OLD token; that says nothing about the new one.
    if (status === 403 && !(tokenRefused && run.appleNew !== jwt)) run.appleStopped = true;
    console.warn(`[push] apple ${status} ${reason}`);
    return { failed: true, status, reason, calls };
  }
  return { failed: true, status: 0, reason: 'retry', calls };
}
