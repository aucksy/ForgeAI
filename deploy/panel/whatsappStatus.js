// F551 (R-1223, 23 Dec 2026): is "Verify with WhatsApp" working? HQ's alarm (deploy/hq/whatsappAlarm.js) and GitHub's
// outage watch (scripts/watch/outage.mjs) ask this every 10 minutes, each by itself, and tell the owner.
//
//   GET /api/whatsapp/status  (no sign-in: no person, no number and no count in it)
//     -> { on: false }                                        PHONE_CODES is "off": switched off on purpose
//     -> { on: true, down, replies, sure, keyOk, heardAt }
//        down     null, or the first of these that is true:
//                   'setup'     a secret or a setting is missing (inboundConfigured)
//                   'database'  D1 could not be read: nobody can start or finish verifying
//                   'silent'    SILENT_PEOPLE people started after the last message that we heard, none was heard since
//                   'number'    Meta says that our number is not connected
//        replies  null, or 'token': the key is missing, ended or was removed. People can still verify; we cannot answer.
//        sure     false when "all is well" is only "I cannot know": Meta's word about the number was not read, or no
//                 message and no try is left in the rows
//        keyOk    true when Meta answered and took our key, also when it did not say how the number is
//        heardAt  when the last message reached us, in ms (or null)
//
// REAL PEOPLE ARE THE TEST, not our settings: our key can be good while messages still do not come. phoneInbound.js
// keeps one row for all, state 'heard'. Rows live 2 days (its clean-up). Our own iPhone and Android tests start
// tries and never send; their rows carry a mark and are left out (robotPhones.mjs).
// However often a stranger opens this address, for each Cloudflare place Meta is asked at most once in 5 minutes and the
// rows are read at most once in 60 seconds. No keyed hash here: the free plan gives a request 10 ms of CPU.
// Never throws. Logs never hold the token or a number.

import { GRAPH_VERSION } from './phoneCode.js';
import { inboundConfigured } from './phoneInbound.js';

/** This many different people started and no message came: that is not a coincidence (measured 23 Dec 2026). */
export const SILENT_PEOPLE = 5;
/**
 * 28 Dec 2026, 06:00 India time. Tries before it are never counted: until this commit our phone tests used random numbers,
 * which nobody can tell from people, and their rows stay up to 2 days. The other causes (number, setup, database, token) do
 * not wait for it. An old branch still makes such rows: read the live count before this day (task 2.5).
 */
export const COUNT_FROM = Date.UTC(2026, 11, 28, 0, 30);
/** The door of the front desk and the words on a phone also need this many networks: one Wi-Fi with a fault is not WhatsApp. */
export const SILENT_NETS = 3;
/** Somebody who started a moment ago may still be typing. */
const WAIT_MS = 10 * 60 * 1000;
/** HQ waits 6 seconds for the whole answer. */
const META_MS = 2500;
const META_KEPT_S = 300;
const ROWS_KEPT_S = 60;
/** Meta's words for "no message can come". Every other word (FLAGGED, RATE_LIMITED, new ones) is only logged. */
const DEAD_NUMBER = ['DISCONNECTED', 'BANNED', 'DELETED'];

function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

/** What the rows say: { heardAt, silent, spread, tried, waited }. Throws when D1 cannot be read. */
async function fromRows(env, now) {
  // The "heard" row has verified_at too, so the newest of all is the last message, also before the first "heard" row.
  // R-1403: a try that a front desk confirmed (desk_gym) is no message. Below it still counts as a person who waited.
  const last = await env.WEB.prepare('SELECT MAX(verified_at) AS at FROM phone_inbound WHERE desk_gym IS NULL').first();
  const heardAt = last?.at == null ? null : Number(last.at);
  const from = Math.max(heardAt ?? 0, COUNT_FROM - 1);
  // The first try after it of each of the first SILENT_PEOPLE people, oldest first.
  const { results } = await env.WEB.prepare("SELECT phone_key, MIN(created_at) AS first_at FROM phone_inbound WHERE state <> 'heard' AND phone_key NOT LIKE 'robot-%' AND created_at > ? GROUP BY phone_key ORDER BY first_at LIMIT ?")
    .bind(from, SILENT_PEOPLE)
    .all();
  const waited = results.filter((r) => Number(r.first_at) <= now - WAIT_MS);
  const silent = waited.length >= SILENT_PEOPLE;
  // A try and its line in the limits (phoneInbound.js) have the same time. That line holds the network, as a code that nobody can read back.
  const nets = silent
    ? await env.WEB.prepare("SELECT COUNT(DISTINCT a.ip_key) AS n FROM phone_inbound p JOIN phone_code_asks a ON a.at = p.created_at WHERE p.state <> 'heard' AND p.purpose IN ('member', 'join', 'desk') AND p.phone_key NOT LIKE 'robot-%' AND p.created_at > ? AND p.created_at <= ?")
        .bind(from, now - WAIT_MS)
        .first()
    : null;
  return { heardAt, silent, spread: Number(nets?.n ?? 0) >= SILENT_NETS, tried: results.length > 0, waited: waited.length > 0 };
}

/**
 * One question to Meta: { read, dead, token, keyOk }. `read`: Meta said how the number is. `keyOk`: Meta answered and did
 * not refuse the key; an error of Meta's own server (500 or more) says nothing about the key. Never throws.
 */
async function askMeta(env, fetcher, log) {
  const url = `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION || GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}?fields=status`;
  let keyOk = false;
  try {
    const r = await fetcher(url, { headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }, signal: AbortSignal.timeout(META_MS) });
    let body = null;
    try {
      body = await r.json();
    } catch {
      body = null;
    }
    const code = body?.error?.code ?? null;
    if (r.status === 401 || code === 190) {
      log.warn(`[whatsapp-status] Meta refused the key status=${r.status} code=${code}`);
      return { read: false, dead: false, token: true, keyOk };
    }
    keyOk = r.status < 500;
    if (r.ok && typeof body?.status === 'string') {
      if (body.status !== 'CONNECTED') log.warn(`[whatsapp-status] Meta says the number is ${body.status.slice(0, 40)}`);
      return { read: true, dead: DEAD_NUMBER.includes(body.status), token: false, keyOk };
    }
    log.warn(`[whatsapp-status] Meta did not say how the number is status=${r.status} code=${code}`);
  } catch (e) {
    // The name only: an error text could hold the address or the headers.
    log.warn(`[whatsapp-status] Meta did not answer (${e instanceof Error ? e.name : 'error'})`);
  }
  return { read: false, dead: false, token: false, keyOk };
}

/**
 * What `make` answers, kept `seconds` in this Cloudflare place. A cache fault only means asking again. When `make` throws,
 * nothing is kept and the caller gets the error.
 */
async function kept(name, seconds, make, { cache, log }) {
  const key = new Request(`https://cache.forgeai/${name}`);
  try {
    const hit = cache && (await cache.match(key));
    if (hit) return await hit.json();
  } catch (e) {
    log.warn(`[whatsapp-status] the kept ${name} could not be read`, e instanceof Error ? e.message : 'error');
  }
  const made = await make();
  try {
    if (cache) await cache.put(key, new Response(JSON.stringify(made), { headers: { 'Cache-Control': `max-age=${seconds}` } }));
  } catch (e) {
    log.warn(`[whatsapp-status] the ${name} could not be kept`, e instanceof Error ? e.message : 'error');
  }
  return made;
}

/** Meta's word, kept 5 minutes; "no answer" is kept too. */
async function metaWord(env, { fetcher, cache, log }) {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return { read: false, dead: false, token: true, keyOk: false };
  return kept('whatsapp-number', META_KEPT_S, () => askMeta(env, fetcher, log), { cache, log });
}

/**
 * How WhatsApp is now: the answer above, `waited` (at least one person waited 10 minutes and no message came since) and `spread`
 * (those who waited came from SILENT_NETS networks), for the route and for the door of the front desk (deskDoor.js). `now` in
 * ms. Never throws.
 */
export async function whatsappNow(env, { now = Date.now(), fetcher = fetch, cache = globalThis.caches?.default, log = console } = {}) {
  if (env.PHONE_CODES === 'off') return { on: false };
  const configured = inboundConfigured(env);
  const [rows, meta] = await Promise.all([
    configured
      ? kept('whatsapp-rows', ROWS_KEPT_S, () => fromRows(env, now), { cache, log }).catch((e) => {
          log.error('[whatsapp-status] D1 could not be read', e instanceof Error ? e.message : 'error');
          return null;
        })
      : null,
    metaWord(env, { fetcher, cache, log }),
  ]);
  let down = null;
  if (!configured) down = 'setup';
  else if (!rows) down = 'database';
  else if (rows.silent) down = 'silent';
  else if (meta.dead) down = 'number';
  const heardAt = rows ? rows.heardAt : null;
  const sure = meta.read && Boolean(rows && (rows.tried || heardAt !== null));
  return { on: true, down, replies: meta.token ? 'token' : null, sure, keyOk: meta.keyOk, heardAt, waited: Boolean(rows?.waited), spread: Boolean(rows?.spread) };
}

/** GET /api/whatsapp/status. */
export async function handleWhatsAppStatus(request, env, opts = {}) {
  if (request.method !== 'GET') return answer(405, { error: 'BAD_REQUEST' });
  const { waited, spread, ...body } = await whatsappNow(env, opts); // these two are for the desk only
  return answer(200, body);
}
