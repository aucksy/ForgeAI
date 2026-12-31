// "Verify with WhatsApp" (8 Nov 2026, owner approved). The person sends ONE WhatsApp message FROM their phone TO
// MettleUp's business number, so nothing is sent by us: Meta blocks every message we send (131042, a tax flag
// stuck on Meta's side), but messages people send to us are free and still arrive.
//
//   POST /api/phone-code/inbound/start  {phone, purpose: 'pin'|'signup'|'member' (R-458, the member app)|'join' (R-513), website}
//        -> {ok, id, code, waNumber, waText: "MettleUp code 123456 for a new PIN for your gym panel. Send this only if ...", expiresAt}
//        (R-448: an optional `lang: 'hinglish'` gives the next step in Hinglish)
//   GET  /api/phone-code/inbound/status?id=<id>
//        -> {ok, state: 'waiting'|'verified'|'wrong_number'|'expired'|'too_many', expiresAt?, hint?, proof?}
//   POST /api/phone-code/inbound/review  {id, code}: the app-review number only (R-1283)
//        -> {ok: true} | WRONG_CODE + triesLeft | LOCKED | NOT_REVIEW | OFF | TRY_AGAIN; then status gives the proof
//   Meta's webhook (whatsappHook.js) hands each incoming message to inboundMessages() below.
//
// WHO PROVES WHAT. WhatsApp itself tells us the sender's number (value.messages[].from), and the webhook is only
// believed when Meta's signature is right (WHATSAPP_APP_SECRET). So: the code in the message finds the waiting tap,
// and the sender's number must be the number that was typed. A right message gives the SAME proof as the old
// "we send you a code" way (phoneCode.js makeProof, checked by the gym server itself, supabase 0061), so the gym
// server needs no change. A message from another number only says "wrong number" and keeps waiting (5 = dead).
//
// SWITCHED OFF until all of these exist: the var WHATSAPP_INBOUND_NUMBER (the business number people send to,
// digits), the secrets PHONE_CODE_SECRET and WHATSAPP_APP_SECRET (without Meta's signature anybody could post a
// fake "message from your number"), D1 binding WEB with migrations/0013_phone_inbound.sql, PHONE_CODES not "off",
// and Meta's webhook subscribed to the "messages" field.
//
// PRIVACY, as phoneCode.js: D1 keeps keyed hashes of the number, the code and the id, never the number or the
// code. Only a verified row holds the number, encrypted, until the proof is handed out, at most 17 minutes (a new PIN: 10) after the
// message arrived (R-1329). Then the row holds that proof (it has the number in it), encrypted, for 2 minutes (R-1325: the first
// answer can get lost), and is emptied: at the next question, at the next start of anybody, or by the 10-minute job. Together
// 17 + 2 + 10 = 29 minutes with the job on time.
// Logs never hold the number (only its last 2 digits), the code or the message text.
// LIMITS (the numbers of phoneCode.js LIMITS, counted in phone_code_asks): per number AND network address together, for
// each purpose, 1 a minute, 3 an hour, 5 a day; per network address 10 an hour (200 an hour for members verifying with
// WhatsApp and the Become a member page: purposes 'member' and 'join', F465). An address is its network form
// (callerNet). There is no limit for a number alone (R-1188): a message to us costs nothing. Codes last 10 minutes; a
// verified one never works again.
// The app-review number (R-1283): our own business number, purpose 'member', takes the fixed code REVIEW_PHONE_CODE and no
// WhatsApp message. It needs the Worker setting REVIEW_WRONG_PER_DAY too. Each use is a row of review_number_uses.

import { CODE_MINUTES, GRAPH_VERSION, LIMITS, MAX_WRONG, callerNet, hmacHex, indianMobile, ipKey, senderMobile, limitFor, makeProof, newCode, phoneKey, sameText } from './phoneCode.js';
import { took } from './oneStep.js';
import { markRobot } from './robotPhones.mjs';

export const WA_PREFIX = 'MettleUp code';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LIVE = "('waiting','wrong_number')";
const NO_LIMIT = 1_000_000_000;

// ------------------------------------------------------------------ pure helpers

/**
 * The message the person sends. R-448 (10 Nov 2026): after tapping Send people stayed in WhatsApp waiting for an
 * answer (our reply is refused by Meta while 131042 lasts), so the message itself now says what to do next. Only
 * "MettleUp code 123456" is read (parseCode finds it anywhere in the text), so a short message still works.
 * R-1185 (23 Dec 2026): it also names what the code does (MESSAGE below), so nobody sends it without knowing.
 * `lang` 'hinglish' when the page is in Hinglish. PURE.
 *
 * R-458 (12 Nov 2026): purpose 'member' ("Find my gym by my number", supabase 0068) is started from the MettleUp
 * member APP, not the admin page, so its message and reply say "app". Inbound only: phoneCode.js (codes WE send)
 * keeps its own PURPOSES, so no paid send can ever go to a member's number from this.
 */
// Spelled out, not [...PURPOSES]: phoneCode.js imports this file, so PURPOSES is not set yet when this line runs.
// R-513 (14 Nov 2026): purpose 'join' is the public "Become a member" page (app.mettleup.fit/m/<CODE>, selfJoin.js,
// supabase 0077). A web page, so its message and reply say "page" like 'pin' and 'signup'.
export const INBOUND_PURPOSES = ['pin', 'signup', 'member', 'join'];
/** What the code does, and where to go after it. No digit in any of them (it could be read as the code). */
export const MESSAGE = {
  pin: {
    en: 'for a new PIN for your gym panel. Send this only if you asked for it. Then go back to the MettleUp page.',
    hinglish: 'aapke gym panel ke naye PIN ke liye. Yeh tabhi bhejo jab aapne khud maanga ho. Phir MettleUp page par wapas jao.',
  },
  signup: {
    en: 'to set up a new gym on MettleUp. Send this only if you asked for it. Then go back to the MettleUp page.',
    hinglish: 'MettleUp par naya gym banane ke liye. Yeh tabhi bhejo jab aapne khud maanga ho. Phir MettleUp page par wapas jao.',
  },
  member: {
    en: 'opens your gym membership and any saved workouts in the MettleUp app. Send this only if you started it in the app yourself. Then go back to the MettleUp app.',
    hinglish: 'MettleUp app mein aapki gym membership aur saved workouts kholta hai. Yeh tabhi bhejo jab aapne khud app mein shuru kiya ho. Phir MettleUp app par wapas jao.',
  },
  join: {
    en: 'to join a gym. Send this only if you asked for it. Then go back to the MettleUp page.',
    hinglish: 'gym join karne ke liye. Yeh tabhi bhejo jab aapne khud maanga ho. Phir MettleUp page par wapas jao.',
  },
};
export const inboundText = (code, lang = 'en', purpose = 'pin') => {
  const words = MESSAGE[purpose] ?? MESSAGE.pin;
  return `${WA_PREFIX} ${code} ${lang === 'hinglish' ? words.hinglish : words.en}`;
};

/** The business number from the var, as digits with the country code ("91XXXXXXXXXX"), or null. PURE. */
export function inboundNumber(env) {
  const d = String(env?.WHATSAPP_INBOUND_NUMBER ?? '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}

/** The app-review number (R-1283): our own business number as a 10-digit Indian mobile, or null. PURE. */
export function reviewNumber(env) {
  return /^91([6-9]\d{9})$/.exec(inboundNumber(env) ?? '')?.[1] ?? null;
}

/** The daily limit of the review code: the Worker setting REVIEW_WRONG_PER_DAY, a whole number from 1 to 100, or null. PURE. */
export function reviewLimit(env) {
  const set = String(env?.REVIEW_WRONG_PER_DAY ?? '');
  return /^([1-9]\d?|100)$/.test(set) ? Number(set) : null;
}

/** The review code is switched on: its code is exactly 6 digits, and its daily limit is set. PURE. */
export const reviewOn = (env) => /^\d{6}$/.test(String(env?.REVIEW_PHONE_CODE ?? '')) && reviewLimit(env) !== null;

/** The 6-digit code after "MettleUp code" in a message, or null. Case, spaces, ":" or "-" do not matter. PURE. */
export function parseCode(text) {
  if (typeof text !== 'string' || text.length > 2000) return null;
  const m = /mettle\s*up\s*code\s*[:\-#]?\s*(\d{3})\s?(\d{3})(?!\d)/i.exec(text);
  return m ? `${m[1]}${m[2]}` : null;
}

/** Everything needed is in place (the table is checked separately). PURE. */
export function inboundConfigured(env) {
  return Boolean(inboundNumber(env) && env.PHONE_CODE_SECRET && env.WHATSAPP_APP_SECRET && env.WEB && env.PHONE_CODES !== 'off');
}

/** R-1325: this long the same id gets its proof again (a lost answer). The proof itself lives 15 minutes, as before. */
export const AGAIN_MS = 2 * 60_000;
/** R-1329: how long after the message arrived a person can still come back. The pages wait the same time (WhatsAppVerify.tsx, join-online.html). */
export const KEEP_MS = 17 * 60_000;
/** R-1329: the same for a new PIN: a shared desk computer. */
export const KEEP_PIN_MS = 10 * 60_000;

export const idKey = (secret, id) => hmacHex(secret, `inbound-id:${id}`);
export const inboundCodeKey = (secret, code) => hmacHex(secret, `inbound-code:${code}`);

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function boxKey(secret) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`inbound-box:${secret}`));
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/** The verified number, encrypted for its own row only (the row's id_key is bound in). */
export async function sealPhone(secret, rowKey, phone) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(rowKey) }, await boxKey(secret), new TextEncoder().encode(phone));
  return `${b64(iv)}.${b64(ct)}`;
}

export async function openPhone(secret, rowKey, box) {
  const [iv, ct] = String(box).split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: new TextEncoder().encode(rowKey) }, await boxKey(secret), unb64(ct));
  return new TextDecoder().decode(pt);
}

/** What the status answer says about a row, before any proof. PURE. */
export function stateOf(row, nowMs) {
  if (!row) return 'expired';
  if (row.state === 'verified') return 'verified';
  if (row.state === 'dead') return Number(row.wrong_msgs) >= MAX_WRONG ? 'too_many' : 'expired';
  if (Number(row.expires_at) <= nowMs) return 'expired';
  return row.state === 'wrong_number' ? 'wrong_number' : 'waiting';
}

const tail = (v) => (typeof v === 'string' && v.length >= 2 ? `..${v.slice(-2)}` : '?');

// ------------------------------------------------------------------ answers

function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

function refused(status, body, why) {
  console.warn(`[phone-inbound] refused ${status} ${body.error}: ${why}`);
  return answer(status, body);
}

/** On: configured and the 0013 table can be read. Errors = off. */
export async function inboundAvailable(env) {
  if (!inboundConfigured(env)) return false;
  try {
    await env.WEB.prepare('SELECT 1 FROM phone_inbound LIMIT 1').first();
    return true;
  } catch (e) {
    console.warn('[phone-inbound] off: table phone_inbound could not be read (apply D1 migration 0013)', e instanceof Error ? e.message : e);
    return false;
  }
}

/** /api/phone-code/inbound/*. `now` in ms. */
export async function handleInbound(request, env, path, url, { now = Date.now() } = {}) {
  if (path === '/api/phone-code/inbound/start') return start(request, env, now);
  if (path === '/api/phone-code/inbound/review') return review(request, env, now);
  if (path === '/api/phone-code/inbound/status') {
    if (request.method !== 'GET') return answer(405, { error: 'BAD_REQUEST' });
    return status(env, url.searchParams.get('id') || '', now);
  }
  return answer(404, { error: 'NOT_FOUND' });
}

async function readJson(request) {
  if (request.method !== 'POST') return { error: 'not a POST', status: 405 };
  const raw = await request.text();
  if (raw.length > 1000) return { error: 'body over 1000 bytes', status: 413 };
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'not an object', status: 400 };
    return { body };
  } catch {
    return { error: 'not JSON', status: 400 };
  }
}

async function start(request, env, now) {
  const read = await readJson(request);
  if (read.error) return refused(read.status, { error: 'BAD_REQUEST' }, read.error);
  const body = read.body;
  const purpose = INBOUND_PURPOSES.includes(body.purpose) ? body.purpose : null;
  if (!purpose) return refused(400, { error: 'BAD_REQUEST' }, 'unknown purpose');
  const phone = indianMobile(body.phone);
  if (!phone) return refused(400, { error: 'BAD_PHONE' }, 'not an Indian mobile');
  if (!inboundConfigured(env)) return refused(503, { error: 'NOT_AVAILABLE' }, 'switched off (number, secrets or D1 missing)');
  const waNumber = inboundNumber(env);
  const expiresAt = now + CODE_MINUTES * MIN;
  const lang = body.lang === 'hinglish' ? 'hinglish' : 'en';
  if (typeof body.website === 'string' && body.website.trim()) {
    // A bot: a normal-looking answer whose id is never stored (its status says "expired").
    console.warn('[phone-inbound] dropped: the hidden "website" box was filled (a bot, or a browser autofill)');
    const code = newCode();
    return answer(200, { ok: true, id: crypto.randomUUID(), code, waNumber, waText: inboundText(code, lang, purpose), expiresAt });
  }

  const secret = env.PHONE_CODE_SECRET;
  const pk = await phoneKey(secret, phone);
  const isReview = purpose === 'member' && reviewOn(env) && phone === reviewNumber(env);
  // F551: table phone_inbound marks our test robots; the limits (phone_code_asks) keep the plain key of phoneCode.js.
  // An app reviewer sends no WhatsApp message, so the alarm must not count that try either.
  const rowKey = isReview ? `robot-${pk}` : markRobot(phone, pk);
  // F465: a gym's Wi-Fi is one address. Members ('member' = the app, 'join' = the Become a member page) share 200
  // an hour; owner PIN reset and gym sign-up ('pin', 'signup') keep 10. The two are counted apart (their own ip key), so
  // a busy gym never stops the owner's PIN reset (code review, 22 Dec 2026).
  const members = purpose === 'member' || purpose === 'join';
  const net = callerNet(request.headers.get('CF-Connecting-IP') || 'unknown');
  const ik = await ipKey(secret, members ? `members:${net}` : net);
  // The tries count for the number, the purpose and the address together (LIMITS above).
  const askKey = await phoneKey(secret, `${purpose}|${phone}|${net}`);
  try {
    // The limits stand in the same step that writes the ask, so asks in the same moment cannot all pass (as R-1184).
    // sent stays 0: a message TO us costs nothing, so the paid daily cap does not count it.
    const ins = await env.WEB.prepare(
      'INSERT INTO phone_code_asks (at, phone_key, ip_key, sent) SELECT ?1, ?2, ?3, 0' +
        ' WHERE (SELECT COUNT(*) FROM phone_code_asks WHERE phone_key = ?2 AND at > ?4) < ?5' +
        ' AND (SELECT COUNT(*) FROM phone_code_asks WHERE phone_key = ?2 AND at > ?6) < ?7' +
        ' AND (SELECT COUNT(*) FROM phone_code_asks WHERE phone_key = ?2 AND at > ?8) < ?9' +
        ' AND (SELECT COUNT(*) FROM phone_code_asks WHERE ip_key = ?3 AND at > ?6) < ?10',
    )
      .bind(
        now,
        askKey,
        ik,
        now - MIN,
        isReview ? NO_LIMIT : LIMITS.perMinute,
        now - HOUR,
        isReview ? NO_LIMIT : LIMITS.perHour,
        now - DAY,
        isReview ? NO_LIMIT : LIMITS.perDay,
        members ? LIMITS.perIpHourMembers : LIMITS.perIpHour,
      )
      .run();
    const written = Number(ins?.meta?.changes ?? 0) === 1;
    const timesOf = async (column, key, since) =>
      (await env.WEB.prepare(`SELECT at FROM phone_code_asks WHERE ${column} = ? AND at > ?`).bind(key, since).all()).results.map((r) => Number(r.at));
    if (!written) {
      // Only now the times are read, to choose the words. BUSY_HERE says "this network", so it never reads as a fault of the number.
      const over = limitFor({ phoneTimes: isReview ? [] : await timesOf('phone_key', askKey, now - DAY), ipTimes: await timesOf('ip_key', ik, now - HOUR) }, now, { members, busyCode: members }) ?? { error: 'TOO_SOON', retryAfter: 60 };
      return refused(429, over.error === 'TOO_SOON' ? { error: 'TOO_SOON', retryAfter: over.retryAfter } : { error: over.error }, over.why ?? 'one a minute');
    }
    // Loud log (accepted risk B7): one address with 30+ member starts in an hour. No number, no address.
    if (members) {
      const earlier = (await timesOf('ip_key', ik, now - HOUR)).length - 1;
      if (earlier >= 30) console.warn(`[phone-inbound] busy address: ${earlier} member starts this hour`);
    }
    // The code finds the row when the message arrives, so no two live rows share one.
    let code = null;
    let ck = null;
    for (let i = 0; i < 8 && !code; i++) {
      const c = newCode();
      const k = await inboundCodeKey(secret, c);
      const taken = await env.WEB.prepare(`SELECT 1 AS x FROM phone_inbound WHERE code_key = ? AND state IN ${LIVE} AND expires_at > ?`).bind(k, now).first();
      if (!taken) [code, ck] = [c, k];
    }
    if (!code) return refused(503, { error: 'TRY_AGAIN' }, 'no free code after 8 draws');
    const id = crypto.randomUUID();
    await env.WEB.prepare('INSERT INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(await idKey(secret, id), rowKey, purpose, ck, now, expiresAt)
      .run();
    // R-1329: each start empties old boxes too, for the case that the 10-minute job stands still. A fault here never stops the start.
    try {
      await emptyGivenProofs(env.WEB, now);
    } catch (e) {
      console.warn('[phone-inbound] old boxes could not be emptied', e instanceof Error ? e.message : e);
    }
    if (isReview) {
      // No use without its log row: a fault here answers 503 below.
      await env.WEB.prepare("INSERT INTO review_number_uses (at, what, ok, ip_key) VALUES (?, 'start', 1, ?)").bind(now, ik).run();
      console.log('[review-number] start');
    }
    console.log(`[phone-inbound] started purpose=${purpose}`);
    return answer(200, { ok: true, id, code, waNumber, waText: inboundText(code, lang, purpose), expiresAt, ...(isReview ? { review: true } : {}) });
  } catch (e) {
    console.error('[phone-inbound] D1 could not be used (apply D1 migration 0013)', e instanceof Error ? e.message : e);
    return answer(503, { error: 'NOT_AVAILABLE' });
  }
}

/** R-1325: the proof that was given already, once more for AGAIN_MS; after that the box is emptied and nothing comes. */
async function sameProof(env, secret, key, row, now) {
  if (!row?.sender_box) return answer(200, { ok: true, state: 'verified' });
  if (now - Number(row.proof_at) > AGAIN_MS) {
    await env.WEB.prepare('UPDATE phone_inbound SET sender_box = NULL WHERE id_key = ?').bind(key).run();
    return answer(200, { ok: true, state: 'verified' });
  }
  try {
    const { proof, expiresAt } = JSON.parse(await openPhone(secret, key, row.sender_box));
    console.log(`[phone-inbound] the same proof given again purpose=${row.purpose}`);
    return answer(200, { ok: true, state: 'verified', proof, expiresAt });
  } catch (e) {
    console.error('[phone-inbound] the kept proof could not be opened', e instanceof Error ? e.message : e);
    return answer(200, { ok: true, state: 'verified' });
  }
}

/** R-1283: the fixed code of the app-review number, in place of a WhatsApp message. */
async function review(request, env, now) {
  const read = await readJson(request);
  if (read.error) return refused(read.status, { error: 'BAD_REQUEST' }, read.error);
  const number = reviewNumber(env);
  if (!inboundConfigured(env) || !reviewOn(env) || !number) return refused(503, { error: 'OFF' }, 'the review code is switched off');
  const id = String(read.body.id ?? '');
  const code = String(read.body.code ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^\d{6}$/.test(code)) return refused(400, { error: 'BAD_REQUEST' }, 'no id or no 6-digit code');
  const secret = env.PHONE_CODE_SECRET;
  const key = await idKey(secret, id);
  try {
    const row = await env.WEB.prepare('SELECT * FROM phone_inbound WHERE id_key = ?').bind(key).first();
    const mine = row && row.purpose === 'member' && sameText(String(row.phone_key), `robot-${await phoneKey(secret, number)}`);
    if (!mine) return refused(400, { error: 'NOT_REVIEW' }, 'not a try of the review number');
    // The first answer was lost: right already, so nothing is compared or counted.
    if (row.state === 'verified') return answer(200, { ok: true });
    if (!['waiting', 'wrong_number'].includes(stateOf(row, now))) return refused(400, { error: 'NOT_REVIEW' }, 'this try has ended');

    // The guess is counted BEFORE the code is compared, in the statement that holds the limit: guesses at the same moment
    // can never pass it together, and a database fault means no comparison. This row is also the log.
    const ik = await ipKey(secret, `members:${callerNet(request.headers.get('CF-Connecting-IP') || 'unknown')}`);
    const slot = await env.WEB.prepare(
      "INSERT INTO review_number_uses (at, what, ok, ip_key) SELECT ?1, 'code', 0, ?2" +
        " WHERE (SELECT COUNT(*) FROM review_number_uses WHERE what = 'code' AND ok = 0 AND at > ?3) < ?4",
    )
      .bind(now, ik, now - DAY, reviewLimit(env))
      .run();
    if (!took(slot)) {
      console.warn('[review-number] LOCKED');
      return answer(429, { error: 'LOCKED' });
    }

    if (!sameText(code, String(env.REVIEW_PHONE_CODE))) {
      const counted = await env.WEB.prepare(
        `UPDATE phone_inbound SET wrong_msgs = wrong_msgs + 1, state = CASE WHEN wrong_msgs + 1 >= ?1 THEN 'dead' ELSE state END WHERE id_key = ?2 AND state IN ${LIVE} RETURNING wrong_msgs`,
      )
        .bind(MAX_WRONG, key)
        .first();
      console.warn('[review-number] code ok=0');
      return answer(400, { error: 'WRONG_CODE', triesLeft: Math.max(0, MAX_WRONG - Number(counted?.wrong_msgs ?? MAX_WRONG)) });
    }

    // verified_at stays empty: the alarm reads its newest value as "a WhatsApp message arrived", and none did.
    const box = await sealPhone(secret, key, number);
    const done = await env.WEB.prepare(`UPDATE phone_inbound SET state = 'verified', sender_box = ? WHERE id_key = ? AND state IN ${LIVE}`).bind(box, key).run();
    if (!took(done)) return refused(400, { error: 'NOT_REVIEW' }, 'this try has just ended');
    try {
      await env.WEB.prepare('UPDATE review_number_uses SET ok = 1 WHERE rowid = ?').bind(slot.meta.last_row_id).run();
    } catch (e) {
      console.warn('[review-number] the right code stays counted as a wrong one', e instanceof Error ? e.message : e);
    }
    console.log('[review-number] code ok=1');
    return answer(200, { ok: true });
  } catch (e) {
    console.error('[review-number] D1 could not be used (apply D1 migration 0021)', e instanceof Error ? e.message : e);
    return answer(503, { error: 'TRY_AGAIN' });
  }
}

async function status(env, id, now) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return refused(400, { error: 'BAD_REQUEST' }, 'no id');
  if (!inboundConfigured(env)) return refused(503, { error: 'NOT_AVAILABLE' }, 'switched off');
  const secret = env.PHONE_CODE_SECRET;
  const key = await idKey(secret, id);
  let row;
  try {
    row = await env.WEB.prepare('SELECT * FROM phone_inbound WHERE id_key = ?').bind(key).first();
  } catch (e) {
    console.error('[phone-inbound] D1 could not be used (apply D1 migration 0013)', e instanceof Error ? e.message : e);
    return answer(503, { error: 'NOT_AVAILABLE' });
  }
  const state = stateOf(row, now);
  if (state !== 'verified') {
    const out = { ok: true, state };
    if (state === 'waiting' || state === 'wrong_number') {
      out.expiresAt = Number(row.expires_at);
      if (Number(row.no_code) === 1) out.hint = 'no_code';
    }
    return answer(200, out);
  }
  // Verified: ONE proof is made. R-1325: the page or app that asks again within AGAIN_MS gets the SAME proof, because its first
  // answer can get lost on a phone that comes back from WhatsApp. So the row keeps that proof, encrypted, in place of the number.
  if (row.proof_at != null) return sameProof(env, secret, key, row, now);
  if (!row.sender_box) return answer(200, { ok: true, state: 'verified' });
  // R-1329: too late to come back. The number goes now, also when the 10-minute job is late.
  const keep = row.purpose === 'pin' ? KEEP_PIN_MS : KEEP_MS;
  // A try of the app-review number has no verified_at (review()), so its time counts from the end of the try.
  if (now - Number(row.verified_at ?? row.expires_at) > keep) {
    const emptied = await env.WEB.prepare('UPDATE phone_inbound SET sender_box = NULL WHERE id_key = ? AND proof_at IS NULL').bind(key).run();
    if (Number(emptied?.meta?.changes ?? 0) === 1) return answer(200, { ok: true, state: 'verified' });
    // Another question made the proof in the same moment: this one gets the same.
    return sameProof(env, secret, key, await env.WEB.prepare('SELECT * FROM phone_inbound WHERE id_key = ?').bind(key).first(), now);
  }
  let phone;
  try {
    phone = await openPhone(secret, key, row.sender_box);
  } catch (e) {
    console.error('[phone-inbound] the stored number could not be opened (secret changed?)', e instanceof Error ? e.message : e);
    return answer(200, { ok: true, state: 'expired' });
  }
  const { proof, expiresAt } = await makeProof(secret, row.purpose, phone, now);
  const box = await sealPhone(secret, key, JSON.stringify({ proof, expiresAt }));
  const taken = await env.WEB.prepare('UPDATE phone_inbound SET proof_at = ?, sender_box = ? WHERE id_key = ? AND proof_at IS NULL').bind(now, box, key).run();
  if (Number(taken?.meta?.changes ?? 0) !== 1) {
    // Two questions at the same time: the other one made the proof. This one gets the same.
    return sameProof(env, secret, key, await env.WEB.prepare('SELECT * FROM phone_inbound WHERE id_key = ?').bind(key).first(), now);
  }
  console.log(`[phone-inbound] proof given purpose=${row.purpose}`);
  return answer(200, { ok: true, state: 'verified', proof, expiresAt });
}

// ------------------------------------------------------------------ the webhook side

/** The text messages in Meta's webhook body: [{from, text}]. PURE. */
export function incomingTexts(body) {
  const out = [];
  for (const entry of Array.isArray(body?.entry) ? body.entry : []) {
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      for (const m of Array.isArray(change?.value?.messages) ? change.value.messages : []) {
        if (m && typeof m.from === 'string' && m.type === 'text' && typeof m.text?.body === 'string') out.push({ from: m.from, text: m.text.body });
      }
    }
  }
  return out;
}

/**
 * F551 (R-1223): "a message reached us", one row for all of them, for any type of message and any sender. No person is
 * in it. The alarm reads it (whatsappStatus.js); the queries above never see state 'heard'. Its own try: a fault here
 * never stops the verifying. The daily clean-up takes it after 2 quiet days.
 */
async function noteHeard(env, body, now, log) {
  try {
    const messages = (Array.isArray(body?.entry) ? body.entry : [])
      .flatMap((entry) => (Array.isArray(entry?.changes) ? entry.changes : []))
      .some((change) => Array.isArray(change?.value?.messages) && change.value.messages.length > 0);
    if (!messages) return;
    await env.WEB.prepare("INSERT OR REPLACE INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at, state, verified_at) VALUES ('heard', 'heard', 'heard', 'heard', ?, ?, 'heard', ?)")
      .bind(now, now, now)
      .run();
  } catch (e) {
    log.warn('[phone-inbound] the "heard" row could not be written', e instanceof Error ? e.message : e);
  }
}

/**
 * Called by whatsappHook.js for a SIGNED webhook POST only. Checks each incoming text message against the waiting
 * taps. Returns what happened per message (for the test): 'verified' | 'wrong_number' | 'no_code' | 'none'.
 * Never throws (Meta must always get its 200); never logs the number, the code or the text.
 */
export async function inboundMessages(env, body, now = Date.now(), log = console, fetcher = fetch) {
  const results = [];
  if (!inboundConfigured(env)) return results;
  const secret = env.PHONE_CODE_SECRET;
  // Beside the verifying, not before it: a slow write never makes a person wait. It never throws.
  const heard = noteHeard(env, body, now, log);
  for (const { from, text } of incomingTexts(body)) {
    try {
      const seen = {};
      const result = await oneMessage(env, secret, from, text, now, log, seen);
      results.push(result);
      const reply = replyFor(result, seen);
      if (reply) await replyText(env, from, reply, log, fetcher);
    } catch (e) {
      log.error(`[phone-inbound] message from=${tail(from)} could not be checked`, e instanceof Error ? e.message : e);
      results.push('none');
    }
  }
  await heard;
  return results;
}

/**
 * Owner, 8 Nov 2026: "WhatsApp can send back a response saying ... the verification is complete". The person just
 * wrote to us, so this is a free reply inside Meta's 24-hour service window (no template). Best try only: if Meta
 * refuses (for example its 131042 billing block), the page still turns green by itself. Never logs the number or text.
 */
export const REPLY = {
  // Members in the app read this too, so it names no page and no app.
  no_code: 'We could not find your MettleUp code in this message. Go back to MettleUp, tap "Open WhatsApp again" and send the message without changes.',
};
/** R-1185: the answer says what the code opened, and what to do if you did not ask for it. */
export const VERIFIED = {
  pin: 'Your number is verified. Go back to the MettleUp page to set your new PIN. If you did not ask for a new PIN, open app.mettleup.fit where you are signed in and tap "No, stop it". Or tap "Forgot your PIN?" there and set a new PIN yourself. If that does not work, write to us at contact@mettleup.fit.',
  signup: 'Your number is verified. Go back to the MettleUp page to set up your gym. If you did not ask for this, write to us at contact@mettleup.fit.',
  member: 'Your number is verified. Go back to the MettleUp app to finish. If you did not start this yourself, someone else can open your gym membership and any saved workouts. Write to us now at contact@mettleup.fit.',
  join: 'Your number is verified. Go back to the MettleUp page to finish joining. If you did not ask for this, write to us at contact@mettleup.fit.',
};

/**
 * R-1373: the code came from another number than the typed one. Before, we stayed silent here: the person saw nothing in
 * WhatsApp and waited. It never says the typed number, or any digit of it. The code still works from the right number.
 */
export const WRONG_NUMBER = {
  pin: 'This WhatsApp has a different number from the one that you typed on the MettleUp page, so your number is not verified yet. Copy your message with the code and send it from the WhatsApp with the number that you typed. If you typed a wrong number, start again on the page. If you did not ask for a new PIN, do not send the message again.',
  signup: 'This WhatsApp has a different number from the one that you typed on the MettleUp page, so your number is not verified yet. To use the number of this WhatsApp, start again on the page and type it. Or copy your message with the code and send it from the WhatsApp with the number that you typed. If you did not start this yourself, do not send the message again.',
  member: 'This WhatsApp has a different number from the one that you typed in the MettleUp app, so your number is not verified yet. If your gym has the number of this WhatsApp, start again in the app and type it. If not, copy your message with the code and send it from the WhatsApp with the number that you typed. If you did not start this yourself, do not send the message again.',
  join: 'This WhatsApp has a different number from the one that you typed on the MettleUp page, so your number is not verified yet. To use the number of this WhatsApp, start again on the page and type it. Or copy your message with the code and send it from the WhatsApp with the number that you typed. If you did not start this yourself, do not send the message again.',
};

/** What we answer in WhatsApp, or undefined for silence. One answer for each try: only its first wrong message gets one. PURE. */
export function replyFor(result, seen = {}) {
  if (result === 'verified') return VERIFIED[seen.purpose] ?? VERIFIED.join;
  if (result === 'wrong_number') return seen.wrong === 1 ? WRONG_NUMBER[seen.purpose] ?? WRONG_NUMBER.join : undefined;
  return REPLY[result];
}

export async function replyText(env, to, text, log = console, fetcher = fetch) {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID || !/^\d{8,15}$/.test(String(to))) return false;
  const url = `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION || GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  try {
    const r = await fetcher(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: String(to), type: 'text', text: { preview_url: false, body: text } }),
      signal: AbortSignal.timeout(8_000), // R-1374: the number is verified already; a silent Meta holds nothing up
    });
    if (r.ok) {
      log.log(`[phone-inbound] reply sent to=${tail(to)}`);
      return true;
    }
    let code = null;
    try {
      code = (await r.json())?.error?.code ?? null;
    } catch {
      code = null;
    }
    log.warn(`[phone-inbound] reply refused by Meta status=${r.status} code=${code} to=${tail(to)}`);
  } catch (e) {
    log.warn(`[phone-inbound] reply could not be sent to=${tail(to)}`, e instanceof Error ? e.message : e);
  }
  return false;
}

async function oneMessage(env, secret, from, text, now, log, seen = {}) {
  const sender = senderMobile(from);
  const senderKey = sender ? markRobot(sender, await phoneKey(secret, sender)) : null;
  const code = parseCode(text);
  if (code) {
    const row = await env.WEB.prepare(`SELECT id_key, phone_key, purpose, wrong_msgs FROM phone_inbound WHERE code_key = ? AND state IN ${LIVE} AND expires_at > ? ORDER BY created_at DESC LIMIT 1`)
      .bind(await inboundCodeKey(secret, code), now)
      .first();
    if (row) {
      if (senderKey && sameText(senderKey, row.phone_key)) {
        const box = await sealPhone(secret, row.id_key, sender);
        const done = await env.WEB.prepare(`UPDATE phone_inbound SET state = 'verified', verified_at = ?, sender_box = ? WHERE id_key = ? AND state IN ${LIVE}`).bind(now, box, row.id_key).run();
        if (Number(done?.meta?.changes ?? 0) === 1) {
          log.log(`[phone-inbound] verified purpose=${row.purpose} from=${tail(from)}`);
          seen.purpose = row.purpose;
          return 'verified';
        }
        return 'none';
      }
      // Counted in the statement: messages at the same moment are each counted. no_code = 0: the newest message decides
      // what the page says (F590).
      const counted = await env.WEB.prepare(
        `UPDATE phone_inbound SET wrong_msgs = wrong_msgs + 1, no_code = 0, state = CASE WHEN wrong_msgs + 1 >= ? THEN 'dead' ELSE 'wrong_number' END WHERE id_key = ? AND state IN ${LIVE} RETURNING wrong_msgs`,
      )
        .bind(MAX_WRONG, row.id_key)
        .first();
      const wrong = Number(counted?.wrong_msgs ?? row.wrong_msgs);
      seen.purpose = row.purpose;
      seen.wrong = counted ? wrong : null; // null: another message ended this try at the same moment
      log.warn(`[phone-inbound] code sent from a different number (${wrong} of ${MAX_WRONG}) from=${tail(from)}`);
      return 'wrong_number';
    }
  }
  // No code, or a code that is not waiting (changed, expired, or already used): if this number is waiting, say so.
  // The newest message decides here too: an earlier wrong number no longer shows.
  if (!senderKey) return 'none';
  const marked = await env.WEB.prepare(`UPDATE phone_inbound SET no_code = 1, state = 'waiting' WHERE phone_key = ? AND state IN ${LIVE} AND expires_at > ?`).bind(senderKey, now).run();
  if (Number(marked?.meta?.changes ?? 0) > 0) {
    log.warn(`[phone-inbound] a message from a waiting number had no right code from=${tail(from)}`);
    return 'no_code';
  }
  return 'none';
}

/**
 * R-1325: empties the kept proofs that nobody asked for again, and the verified numbers that nobody came back for (R-1329:
 * KEEP_MS after the message arrived). The 10-minute job of worker.js runs it, and each start(). So a locked number goes within
 * 30 minutes: 17 (KEEP_MS) + 2 (AGAIN_MS) + 10 (the job). The privacy notice, section 4D, says these 30 minutes. When the job
 * stands still, HQ tells us (deploy/hq/cleanupWatch.js).
 */
export async function emptyGivenProofs(db, nowMs = Date.now()) {
  const r = await db
    .prepare('UPDATE phone_inbound SET sender_box = NULL WHERE sender_box IS NOT NULL AND (proof_at < ? OR (proof_at IS NULL AND COALESCE(verified_at, expires_at) < ?))')
    .bind(nowMs - AGAIN_MS, nowMs - KEEP_MS)
    .run();
  return Number(r?.meta?.changes ?? 0);
}

/** Daily clean-up (worker.js scheduled): the log of the app-review number is kept 1 year. Returns how many went. */
export async function deleteOldReviewUses(db, nowMs = Date.now()) {
  const r = await db.prepare('DELETE FROM review_number_uses WHERE at < ?').bind(nowMs - 365 * DAY).run();
  return Number(r?.meta?.changes ?? 0);
}

/** Daily clean-up (worker.js scheduled): rows older than 2 days. Returns how many went. */
export async function deleteOldInbound(db, nowMs = Date.now()) {
  const r = await db.prepare('DELETE FROM phone_inbound WHERE created_at < ?').bind(nowMs - 2 * DAY).run();
  return Number(r?.meta?.changes ?? 0);
}

