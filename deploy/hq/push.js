// The gym's messages and offers pop up on members' phones (R-151, R-153 step 2, R-158). The sender:
// Firebase Cloud Messaging (FCM HTTP v1) to the push addresses the member app saved (migration 0038).
//
// WHY HERE. This Worker already holds the only Supabase secret key ("hq", service_role), which the
// sender's two functions (hq_push_next, hq_push_drop) need; it already has a Cron Trigger; and it
// costs nothing new. Every minute (wrangler.jsonc) it sends whatever is due, and at once when the
// admin app sends a message or starts an offer (the panel Worker calls POST /push/run through a
// service binding; anyone else calling it only makes it send what is due a little sooner).
//
// WHAT IT NEEDS. The secret FCM_SERVICE_ACCOUNT: a Google service-account JSON key of Firebase
// project forgeai-d7eea that may send messages (role "Firebase Cloud Messaging API Admin",
// roles/firebasemessaging.admin). `npx wrangler secret put FCM_SERVICE_ACCOUNT` from deploy/hq.
// Without it (or without migration 0038 on the gym server) every run stops at once, quietly, with
// one line in the log; nothing is claimed, so nothing is lost and nothing is sent twice later.
// F444, review 24 Dec 2026: with Apple's key here, a missing or REFUSED Google key skips only the Google addresses;
// iPhones still get their pop-ups. When Google only does not answer, nothing is claimed: the next minute tries again.
//
// HOW. The Worker signs a short JWT with the service account's private key (RS256), swaps it at
// Google for an access token (kept ~55 minutes), then asks the gym server for the next due job's
// next addresses and sends one FCM message per address. A message is DATA-ONLY with title, message,
// channelId and tag: the app's notification library shows it itself (also with the app closed),
// on the "Messages from your gym" channel, under the same tag the phone's own 15-minute check uses,
// so the two can never stack; and it wakes the app's push task, which marks the notice as shown.
// Addresses Firebase calls dead (the app was removed, the address replaced) are deleted.
// The free Workers plan allows 50 outside calls per run: PUSH_SUBREQUESTS (default 45) caps the
// run; what is left is sent by the next run (a minute later, or the next send).

import { rpc } from './db.js';
import { apnsToken, isApnsAddress, sendApns } from './apns.js';
import { notePushRun } from './pushHealth.js';
import { PUSH_WAIT_MS, SECOND_TRY_MS, saidBusy } from './webpush.js';

export const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const CHANNEL_ID = 'gym-messages';
/** Same as the app's noticeAlerts.ts NOTICE_ROUTE / the gym tab (the offer card is at its top). */
export const INBOX_ROUTE = '/shop/inbox';
export const OFFER_ROUTE = '/shop';
/** The member app's "Ask about your workout" page (src/app/shop/ask.tsx; "Ask a trainer" until R-533), where the reply shows. */
export const ASK_ROUTE = '/shop/ask';
/** The longest line a pop-up shows (the app's noticeAlertWords NOTICE_BODY_MAX). */
export const LINE_MAX = 120;
/** Phones sent to at the same time. */
// Cloudflare lets 6 calls of one run wait for an answer; more would stand in the queue while their time limit runs (R-1232).
const PARALLEL = 6;
/** R-1232: a run asks for no new pop-ups after this time, so slow phones cannot make it run into the next ones. */
const CLAIM_MS = 20_000;
// R-1372: a run this old asks nobody a second time: the first try of the phones that wait comes first.
export const SECOND_TRY_UNTIL_MS = 10_000;
/** A pop-up older than this is not worth showing (the job is skipped by the server after 6 hours too). */
const TTL = '21600s';
/** Access tokens live 60 minutes; this one is used for 55 at most. */
const TOKEN_KEEP_MS = 55 * 60 * 1000;

// ------------------------------------------------------------------ pure helpers

export function b64url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
  let s = '';
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The service account from the secret, or null when it is not one. PURE. */
export function readServiceAccount(raw) {
  if (!raw) return null;
  let sa;
  try {
    sa = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  if (!sa || typeof sa !== 'object') return null;
  const { client_email: email, private_key: key, project_id: project } = sa;
  if (typeof email !== 'string' || !email.includes('@')) return null;
  if (typeof key !== 'string' || !key.includes('PRIVATE KEY')) return null;
  if (typeof project !== 'string' || !/^[a-z0-9-]{4,40}$/.test(project)) return null;
  return { email, key, project, tokenUri: typeof sa.token_uri === 'string' ? sa.token_uri : GOOGLE_TOKEN_URL };
}

/** The first line of a notice's title, cut to fit a pop-up (the app's noticeLine). PURE. */
export function line(title) {
  const first = (String(title || '').split(/\r?\n/).find((l) => l.trim()) || '').replace(/\s+/g, ' ').trim();
  if (first.length <= LINE_MAX) return first;
  return `${first.slice(0, LINE_MAX - 1).trimEnd()}…`;
}

/**
 * The FCM v1 message for one phone. Data only (strings): the app's notification library shows it
 * from title/message/channelId/tag, and `body` (JSON) becomes the notification's data in the app.
 * PURE.
 */
export function fcmMessage(page, token) {
  const gym = String(page.gymName || '').trim() || 'Your gym';
  const isOffer = page.kind === 'offer';
  // R-319 item 1 (0053): a trainer replied to the member's question. Title = who replied (first name), body = the reply.
  const isReply = page.kind === 'trainer_reply';
  const id = String(page.refId);
  const tag = isReply ? `trainer-reply-${id}` : isOffer ? `gym-offer-${id}` : `gym-notice-${id}`;
  const route = isReply ? ASK_ROUTE : isOffer ? OFFER_ROUTE : INBOX_ROUTE;
  // R-533: the owner replies too. The gym's server sends the first word of who replied, so a reply the gym itself
  // signed ("Your gym") arrives as "Your"; and "Your trainer" when there is no name.
  const named = String(page.title || '').trim();
  const who = !named || named === 'Your' || named === 'Your trainer' ? 'Your gym' : named;
  const message = isReply ? line(`${who} replied: ${page.body || ''}`) : isOffer ? line(`New offer: ${page.title}`) : line(page.title);
  const push = isReply ? 'reply' : isOffer ? 'offer' : 'message';
  const body = { kind: 'gym-message', route, push, noticeId: id, gymId: String(page.gymId || '') };
  return {
    message: {
      token,
      data: {
        title: gym,
        message,
        channelId: CHANNEL_ID,
        tag,
        body: JSON.stringify(body),
        push: body.push,
        noticeId: id,
        gymId: body.gymId,
      },
      android: { priority: 'HIGH', ttl: TTL },
    },
  };
}

/**
 * R-319 item 8 (migration 0054): the FCM v1 message for one of a member's own notes (their pause or
 * renew request answered, the gym asked for their report, their order is ready or was cancelled).
 * Same shape as fcmMessage, so the app shows it on the same channel and a tap opens `note.route`;
 * `push` is the note's kind, which the app's push task does not count as an inbox message. PURE.
 */
export function fcmNoteMessage(note, token) {
  const gym = String(note.gymName || '').trim() || 'Your gym';
  const id = String(note.noteId);
  const route = /^\/[a-z0-9/_-]{0,60}$/.test(String(note.route || '')) ? String(note.route) : OFFER_ROUTE;
  const kind = String(note.kind || 'note').replace(/[^a-z_]/g, '').slice(0, 30) || 'note';
  const body = { kind: 'gym-message', route, push: kind, noteId: id, gymId: String(note.gymId || '') };
  return {
    message: {
      token,
      data: {
        title: gym,
        message: line(note.line),
        channelId: CHANNEL_ID,
        tag: `gym-${kind}-${id}`,
        body: JSON.stringify(body),
        push: kind,
        noteId: id,
        gymId: body.gymId,
      },
      android: { priority: 'HIGH', ttl: TTL },
    },
  };
}

/**
 * R-319 item 10: "The MettleUp team replied" for one phone (a help question's reply, sent from HQ).
 * Shown on the same channel; a tap opens Help and feedback, where the reply is. PURE.
 */
export const HELP_ROUTE = '/settings/feedback';
export function fcmHelpReplyMessage(feedbackId, token) {
  const id = String(feedbackId);
  const body = { kind: 'gym-message', route: HELP_ROUTE, push: 'help_reply', noteId: id };
  return {
    message: {
      token,
      data: {
        title: 'MettleUp',
        message: 'The MettleUp team replied to your question. Tap to read it.',
        channelId: CHANNEL_ID,
        tag: `help-reply-${id}`,
        body: JSON.stringify(body),
        push: 'help_reply',
        noteId: id,
      },
      android: { priority: 'HIGH', ttl: '86400s' },
    },
  };
}

/** R-1245: the longest text of an HQ alert (alarmPhones.js, the words of every alarm). */
export const HQ_LINE_MAX = 120;

/**
 * R-1245: an alarm of HQ on the owner's own phone, through the member app (appPhone.js). The shape of the help reply, on the
 * same channel (it rings and pops up). NO route: a tap opens the app and no page of it, so the text ends with "Open HQ.".
 * PURE.
 */
export function fcmHqMessage(words, token, tag = 'hq-alarm') {
  const text = line(String(words).slice(0, HQ_LINE_MAX));
  const body = { kind: 'gym-message', push: 'hq_alarm' };
  return {
    message: {
      token,
      data: { title: 'MettleUp HQ', message: `${text} Open HQ.`, channelId: CHANNEL_ID, tag: String(tag).slice(0, 80), body: JSON.stringify(body), push: body.push },
      android: { priority: 'HIGH', ttl: '86400s' },
    },
  };
}

/**
 * Send one message to one phone now (HQ's help reply). Never throws.
 * -> 'sent' | 'dead' | 'retry' | 'auth' | 'no-secret' | 'google'
 */
export async function sendOne(env, message, { fetchImpl = fetch, now = Date.now() } = {}) {
  // F444 R4: an iPhone address goes to Apple, never to Google (Google would call it dead).
  const address = message && message.message ? message.message.token : '';
  if (isApnsAddress(address)) {
    const r = await sendApns(env, address, message, { fetchImpl, now });
    return r.ok ? 'sent' : r.dead ? 'dead' : r.skipped ? 'no-secret' : 'retry';
  }
  const sa = readServiceAccount(env.FCM_SERVICE_ACCOUNT);
  if (!sa) {
    console.warn('[push] FCM_SERVICE_ACCOUNT missing or not a service-account key: no pop-up sent');
    return 'no-secret';
  }
  let token;
  try {
    token = (await accessToken(sa, { fetchImpl, now })).token;
  } catch (e) {
    console.error('[push]', e instanceof Error ? e.message : 'error');
    return 'google';
  }
  try {
    const res = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${sa.project}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(PUSH_WAIT_MS),
    });
    const outcome = fcmOutcome(res.status, await res.text());
    if (outcome === 'auth') forgetAccessToken();
    if (outcome !== 'sent') console.warn('[push] one pop-up not sent:', outcome, res.status);
    return outcome;
  } catch (e) {
    console.error('[push] one pop-up failed', e instanceof Error ? e.message : 'error');
    return 'retry';
  }
}

/**
 * What an FCM answer means: 'sent', 'dead' (delete the address), 'auth' (our key is refused: stop),
 * or 'retry' (Firebase is busy or down: this phone is skipped). PURE.
 */
export function fcmOutcome(status, bodyText) {
  if (status >= 200 && status < 300) return 'sent';
  let err = {};
  try {
    err = JSON.parse(bodyText || '{}').error || {};
  } catch {
    err = {};
  }
  const codes = (Array.isArray(err.details) ? err.details : []).map((d) => d && d.errorCode).filter(Boolean);
  if (status === 404 || codes.includes('UNREGISTERED') || err.status === 'NOT_FOUND') return 'dead';
  if (codes.includes('SENDER_ID_MISMATCH')) return 'dead';
  // Only a bad ADDRESS is dead; a bad message (our bug) must never delete every phone.
  if (status === 400 && /registration token/i.test(String(err.message || ''))) return 'dead';
  if (status === 401 || status === 403) return 'auth';
  return 'retry';
}

function pemToDer(pem) {
  const b64 = String(pem).replace(/-----[^-]+-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The signed JWT Google swaps for an access token (RS256). */
export async function signedJwt(sa, nowSec) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: sa.email, scope: FCM_SCOPE, aud: sa.tokenUri, iat: nowSec, exp: nowSec + 3600 }));
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(sa.key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(new Uint8Array(sig))}`;
}

/**
 * F444: one message to one phone, by the address's shape (D2, R4): an iPhone address through Apple, any other through
 * Google. -> { t, outcome: 'sent'|'dead'|'auth'|'retry'|'skipped', calls, busy }. Never throws.
 */
async function sendTo(env, fetchImpl, url, token, message, t, run, nowMs) {
  if (isApnsAddress(t)) {
    const r = await sendApns(env, t, message, { fetchImpl, now: nowMs, run });
    return { t, outcome: r.ok ? 'sent' : r.dead ? 'dead' : r.skipped ? 'skipped' : 'retry', calls: r.calls, apple: true };
  }
  if (run.googleOff) return { t, outcome: 'skipped', calls: 0 };
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(PUSH_WAIT_MS),
    });
    return { t, outcome: fcmOutcome(res.status, await res.text()), calls: 1, busy: saidBusy(res.status) };
  } catch {
    return { t, outcome: 'retry', calls: 1 }; // quiet: counted as failed in the run's log line
  }
}

/** R8: the outside calls of one group, off the run's budget (Apple's one retry counts; a skipped phone costs none). */
function callsOf(results) {
  return results.reduce((n, r) => n + (r.calls || 0), 0);
}

/**
 * Firebase refused our pass. Without Apple's key the run stops, as before. With it: a kept pass is asked for again once
 * (it may only be old); refused again, or it was new already, the Google addresses are skipped from here on and iPhones
 * go on. -> { token, calls, stop }. Never throws.
 */
async function afterGoogleRefusal(env, sa, fetchImpl, now, run) {
  forgetAccessToken();
  const goOn = Boolean(await apnsToken(env, now()));
  if (goOn && !run.googleNew) {
    run.googleNew = true;
    try {
      return { token: (await accessToken(sa, { fetchImpl, now: now() })).token, calls: 1, stop: false };
    } catch (e) {
      console.error('[push]', e instanceof Error ? e.message : 'error');
      run.googleOff = true;
      return { calls: 1, stop: false };
    }
  }
  console.error(`[push] Firebase refused our access token; ${goOn ? 'only iPhones get pop-ups in this run' : 'stopped this run'}`);
  run.googleOff = true;
  return { calls: 0, stop: !goOn };
}

// ------------------------------------------------------------------ the access token (kept)

let kept = null; // { email, token, until }

/** Tests only. */
export function forgetAccessToken() {
  kept = null;
}

export async function accessToken(sa, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (kept && kept.email === sa.email && kept.until > now) return { token: kept.token, fetched: false };
  const assertion = await signedJwt(sa, Math.floor(now / 1000));
  const res = await fetchImpl(sa.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${assertion}`,
    signal: AbortSignal.timeout(PUSH_WAIT_MS),
  });
  const text = await res.text();
  let body = {};
  try {
    body = JSON.parse(text);
  } catch {
    body = {};
  }
  if (!res.ok || typeof body.access_token !== 'string') {
    // Google's own words (never the key): "invalid_grant", "unauthorized_client", ...
    const e = new Error(`Google refused the service account (${res.status} ${String(body.error || '').slice(0, 60)})`);
    e.refused = [400, 401, 403].includes(res.status); // our key; anything else is Google's own trouble
    throw e;
  }
  const life = Math.max(60, Math.min(Number(body.expires_in) || 3600, 3600)) * 1000;
  kept = { email: sa.email, token: body.access_token, until: now + Math.min(TOKEN_KEEP_MS, life - 5 * 60 * 1000) };
  return { token: body.access_token, fetched: true };
}

// ------------------------------------------------------------------ the run

const warned = new Set();
function warnOnce(key, ...args) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(...args);
}
/** Tests only. */
export function resetPushWarnings() {
  warned.clear();
}

// When the run started (0 = none). R-533: a run that never finished (a call that hung until the Worker was stopped
// mid-run) could hold this for as long as the Worker stayed warm, so every later minute said "busy" and no phone
// alert went. A run older than RUN_STALE_MS is treated as gone.
let runningSince = 0;
export const RUN_STALE_MS = 90_000;

/**
 * Send what is due. Never throws. -> { skipped?: why } or { jobs, sent, dead, failed, left }.
 * `left`: true when the run stopped at its call budget with more perhaps to send.
 */
export async function runPush(env, { fetchImpl = fetch, now = () => Date.now(), spent = 0, claimMs = CLAIM_MS, again = SECOND_TRY_MS } = {}) {
  const started = now();
  if (runningSince && started - runningSince < RUN_STALE_MS) return { skipped: 'busy' };
  if (runningSince) console.warn('[push] the last run never finished; starting again');
  runningSince = started;
  try {
    return await runOnce(env, fetchImpl, now, spent, claimMs, again);
  } catch (e) {
    console.error('[push] run failed', e instanceof Error ? e.message : 'error');
    return { skipped: 'error' };
  } finally {
    if (runningSince === started) runningSince = 0;
  }
}

/**
 * One group of pop-ups at the same time. R-1372: when Google says "busy" (429 or 5xx) for a phone, it is asked one more time
 * after a short pause, while `left` calls of the run are free (the first tries of this group come off it). Never throws.
 * -> { results: [{ t, outcome, apple }], used: all calls of this group }
 */
async function sendGroup(group, { env, fetchImpl, url, token, left, again, run, now }) {
  const one = ({ t, message }) => sendTo(env, fetchImpl, url, token, message, t, run, now());
  const results = await Promise.all(group.map(one));
  let used = callsOf(results);
  if (results.some((r) => r.outcome === 'auth')) return { results, used };
  const busy = results.map((r, k) => (r.busy ? k : -1)).filter((k) => k >= 0).slice(0, Math.max(0, left - used));
  if (busy.length) {
    await new Promise((go) => setTimeout(go, again));
    const second = await Promise.all(busy.map((k) => one(group[k])));
    used += callsOf(second);
    busy.forEach((k, i) => (results[k] = second[i]));
  }
  return { results, used };
}

async function runOnce(env, fetchImpl, now, spent, claimMs, again) {
  const started = now();
  const early = () => now() - started < SECOND_TRY_UNTIL_MS;
  let late = false;
  let noGoogle = ''; // why the Google addresses are skipped from the start (pushHealth.js reads it as `skipped`)
  const sa = readServiceAccount(env.FCM_SERVICE_ACCOUNT);
  if (!env.FCM_SERVICE_ACCOUNT) {
    warnOnce('secret', '[push] FCM_SERVICE_ACCOUNT is not set: no Android pop-ups are sent (the app still checks every ~15 minutes)');
    noGoogle = 'no-secret';
  } else if (!sa) {
    warnOnce('bad-secret', '[push] FCM_SERVICE_ACCOUNT is not a service-account JSON key (client_email, private_key, project_id)');
    noGoogle = 'bad-secret';
  }
  if (noGoogle && !(await apnsToken(env, now()))) return { skipped: noGoogle };
  if (!env.SUPABASE_URL || !env.SUPABASE_HQ_KEY) {
    warnOnce('db', '[push] SUPABASE_URL or SUPABASE_HQ_KEY is not set');
    return { skipped: 'no-db' };
  }
  // `spent`: outside calls this run made before the pop-ups (worker.js everyMinute's feeds).
  let budget = Math.max(3, Math.min(Number(env.PUSH_SUBREQUESTS) || 45, 990) - (Number(spent) || 0));
  // The access token FIRST: when Google does not answer, nothing is claimed (so nothing is lost).
  let token;
  let fresh = false;
  if (!noGoogle) {
    try {
      const t = await accessToken(sa, { fetchImpl, now: now() });
      token = t.token;
      fresh = t.fetched;
    } catch (e) {
      console.error('[push]', e instanceof Error ? e.message : 'error');
      if (!(e && e.refused) || !(await apnsToken(env, now()))) return { skipped: 'google' };
      noGoogle = 'google';
    }
    if (fresh || noGoogle) budget -= 1;
  }
  // fresh, skipped: pushHealth.js
  const out = { ...(noGoogle ? { skipped: noGoogle } : {}), jobs: 0, sent: 0, dead: 0, failed: 0, left: false, ...(fresh ? { fresh } : {}) };
  const url = sa ? `https://fcm.googleapis.com/v1/projects/${sa.project}/messages:send` : '';
  // F444: one run's state. Apple: stop after the new token is refused, one missing-key line. Google: `googleOff` skips
  // its addresses, `googleNew` = this run's pass is new.
  const run = { googleOff: Boolean(noGoogle), googleNew: fresh };
  let stopped = false;
  while (budget >= 3 && !(late = now() - started > claimMs)) {
    const max = Math.min(100, budget - 2); // one call to ask, one to drop dead addresses
    let page;
    try {
      page = await rpc(env, 'hq_push_next', { p_max: max }, { fetchImpl });
    } catch (e) {
      if (e && e.code === 'NOT_READY') {
        warnOnce('not-ready', '[push] the gym server has no push tables yet (migration 0038 not applied)');
        return { skipped: 'not-ready' };
      }
      console.error('[push] could not ask the gym server', e instanceof Error ? e.message : 'error');
      break;
    }
    budget -= 1;
    if (!page || !Array.isArray(page.tokens)) break;
    out.jobs += 1;
    const tokens = page.tokens.filter((t) => typeof t === 'string');
    const dead = [];
    let stop = false;
    for (let i = 0; i < tokens.length; i += PARALLEL) {
      const group = tokens.slice(i, i + PARALLEL);
      const { results, used } = await sendGroup(group.map((t) => ({ t, message: fcmMessage(page, t) })), { env, fetchImpl, url, token, left: early() ? budget - (tokens.length - i - group.length) - 2 : 0, again, run, now });
      budget -= used;
      let auth = false;
      for (const r of results) {
        if (r.outcome === 'sent') {
          out.sent += 1;
          if (r.apple) out.apple = (out.apple || 0) + 1; // pushHealth.js: no proof that Google takes our key
        } else if (r.outcome === 'dead') {
          out.dead += 1;
          dead.push(r.t);
        } else out.failed += 1;
        if (r.outcome === 'auth') auth = true;
      }
      if (auth) {
        const next = await afterGoogleRefusal(env, sa, fetchImpl, now, run);
        if (run.googleOff) out.refused = true; // R-1234: pushHealth.js tells the owner
        token = next.token;
        budget -= next.calls;
        stop = next.stop;
      }
      if (stop) break;
    }
    if (dead.length) {
      try {
        await rpc(env, 'hq_push_drop', { p_tokens: dead }, { fetchImpl });
      } catch (e) {
        console.error('[push] could not delete dead addresses', e instanceof Error ? e.message : 'error');
      }
      budget -= 1;
    }
    if (stop) {
      stopped = true;
      break;
    }
    if (budget < 3) out.left = true;
  }
  if (late) out.left = true;
  // R-319 item 8 (0054): each member's own notes (request answered, report asked, order ready).
  if (!stopped && !out.left && budget >= 3) {
    const notes = await sendNotes(env, sa, fetchImpl, token, url, budget, run, now, again, early);
    if (notes.notes) out.notes = notes.notes;
    out.sent += notes.sent;
    if (notes.apple) out.apple = (out.apple || 0) + notes.apple;
    out.dead += notes.dead;
    out.failed += notes.failed;
    if (notes.left) out.left = true;
    if (notes.refused) out.refused = true;
  }
  if (out.jobs || out.notes) console.log('[push] done', JSON.stringify(out));
  return out;
}

/** The 0054 notes, within what is left of the run's call budget. Never throws. */
async function sendNotes(env, sa, fetchImpl, token, url, budget, run, now, again, early) {
  const out = { notes: 0, sent: 0, dead: 0, failed: 0, left: false };
  while (budget >= 3) {
    let page;
    try {
      page = await rpc(env, 'hq_push_direct_next', { p_max: Math.min(100, budget - 2) }, { fetchImpl });
    } catch (e) {
      if (e && e.code === 'NOT_READY') {
        warnOnce('notes-not-ready', '[push] the gym server has no member notes yet (migration 0054 not applied)');
        return out;
      }
      console.error('[push] could not ask the gym server for member notes', e instanceof Error ? e.message : 'error');
      return out;
    }
    budget -= 1;
    const notes = page && Array.isArray(page.notes) ? page.notes : [];
    if (!notes.length) return out;
    const sends = [];
    for (const n of notes) for (const t of Array.isArray(n.tokens) ? n.tokens : []) if (typeof t === 'string') sends.push({ n, t });
    const dead = [];
    let stop = false;
    for (let i = 0; i < sends.length && !stop; i += PARALLEL) {
      const group = sends.slice(i, i + PARALLEL);
      const { results, used } = await sendGroup(group.map(({ n, t }) => ({ t, message: fcmNoteMessage(n, t) })), { env, fetchImpl, url, token, left: early() ? budget - (sends.length - i - group.length) - 2 : 0, again, run, now });
      budget -= used;
      let auth = false;
      for (const r of results) {
        if (r.outcome === 'sent') {
          out.sent += 1;
          if (r.apple) out.apple = (out.apple || 0) + 1; // pushHealth.js: no proof that Google takes our key
        } else if (r.outcome === 'dead') {
          out.dead += 1;
          dead.push(r.t);
        } else out.failed += 1;
        if (r.outcome === 'auth') auth = true;
      }
      if (auth) {
        const next = await afterGoogleRefusal(env, sa, fetchImpl, now, run);
        if (run.googleOff) out.refused = true; // R-1234: pushHealth.js tells the owner
        token = next.token;
        budget -= next.calls;
        stop = next.stop;
      }
    }
    out.notes += notes.length;
    if (dead.length) {
      try {
        await rpc(env, 'hq_push_drop', { p_tokens: dead }, { fetchImpl });
      } catch (e) {
        console.error('[push] could not delete dead addresses', e instanceof Error ? e.message : 'error');
      }
      budget -= 1;
    }
    if (stop) return out;
    if (budget < 3) out.left = true;
  }
  return out;
}

// ------------------------------------------------------------------ POST /push/run

const KICK_MS = 3000;
let lastKick = 0;
let lateDue = 0; // when the run starts that waits for the end of the 3 seconds
/** Tests only. */
export function resetKick() {
  lastKick = 0;
  lateDue = 0;
}

/**
 * F402: one run. When another run is still going, that one may have read the notes before this one was written: wait
 * 3 seconds and try once more. Still busy then: the run of the next minute sends it. The time that was waited since
 * `asked` goes off the time to claim notes, so a run ends before Cloudflare stops it.
 */
async function runSoon(env, deps, now, wait, asked) {
  const run = (at) => runPush(env, { ...deps, claimMs: CLAIM_MS - (at - asked) });
  let at = now();
  let out = await run(at);
  if (out.skipped === 'busy') {
    await wait(KICK_MS);
    at = now();
    out = await run(at);
  }
  await notePushRun(env, out, at);
}

/**
 * "Something was just sent": run now (at most once every 3 seconds). Answers at once. A call that comes sooner is not
 * lost (F402): one more run starts when the 3 seconds are over, for all the calls that came in between.
 */
export function handlePushKick(request, env, ctx, deps = {}) {
  if (request.method !== 'POST') return new Response('Not found', { status: 404 });
  const now = deps.now || Date.now;
  const wait = deps.wait || ((ms) => new Promise((done) => setTimeout(done, ms)));
  const canWait = Boolean(ctx && typeof ctx.waitUntil === 'function');
  const t = now();
  if (t - lastKick >= KICK_MS) {
    lastKick = t;
    const run = runSoon(env, deps, now, wait, t);
    if (canWait) ctx.waitUntil(run);
  } else if (t >= lateDue && canWait) {
    lateDue = lastKick + KICK_MS;
    ctx.waitUntil(
      wait(lateDue - t).then(() => {
        lastKick = now();
        return runSoon(env, deps, now, wait, t);
      }),
    );
  }
  return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });
}
