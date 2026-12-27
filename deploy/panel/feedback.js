// "Send feedback" (launch plan H7, inbox #39; 21 Oct 2026). Both apps POST here; the message is kept
// in Cloudflare's free database (D1 `forgeai-web`, table `feedback`, migrations/0001_feedback.sql),
// NOT in the gym server. Claude reads and sorts it (scripts/feedback.py; runbook docs/launch/FEEDBACK.md).
//
// The text is written by members and strangers: it is stored as data and never acted on as an order.
// What is kept: the text, which app, its version, the phone or browser, the screen, the gym code if
// any, a random id per install (no name, no number), and a one-way hash of the network address (only
// to stop floods). Kept 1 year (the privacy notice says so).
// R-149 (28 Oct 2026): optional `input` ('voice' | 'typed') from the member app's floating button
// (migrations/0005_feedback_input.sql). Older apps never send it and keep working; it reads ''.
// F553 (R-1225, 23 Dec 2026): a real message is saved, only a script is stopped. One gym's Wi-Fi is one address, so an
// address may send 100 a day; from 800 messages in all, each address can still send its first 3; at 1,000 it closes.
// "Delete our gym" has its own small limit and a busy day does not stop it. An install id is no limit here: a caller
// makes it up.

import { onceOf, withOnce } from './once.js';
import { limitNet, manySince, took } from './oneStep.js';

export { limitNet };

export const MAX_TEXT = 2000;
export const PER_ADDRESS = 100; // messages one network address may send in 24 hours
export const ALL_PER_DAY = 1000; // all messages together in 24 hours (keeps the free database's limits safe)
export const BUSY_FROM = 800; // from this many in all, an address may send only its first FIRST_WHEN_BUSY
export const FIRST_WHEN_BUSY = 3;
/** From this many rows in a day, the step that writes counts the day too (up to 4,000 rows read, so not on a quiet day). */
const NEAR_FULL = 700;
export const DELETE_PER_ADDRESS = 3; // "Delete our gym" requests from one address in 24 hours
export const DELETE_PER_DAY = 200; // all of them together; they never use up the 1,000

/** The words of a stop (F553). Both apps show them as they are, and the text stays in the box. */
export const STOP_HERE = 'This message was not sent, because too many came from here today. Try again tomorrow, or email contact@mettleup.fit.';
export const STOP_ALL = 'This message was not sent, because we got too many messages today. Try again tomorrow, or email contact@mettleup.fit.';

/**
 * The newest rows by id. A day holds at most 1,000 messages, 2,000 crash reports and 250 emails (deploy/mail), so a count of the last 24 hours
 * reads at most these 4,000 rows, never the whole year.
 */
export const NEWEST_ROWS = 'id > (SELECT COALESCE(MAX(id), 0) FROM feedback) - 4000';

/** The rows of "Ask MettleUp to call me" (R-1194, callMe.js): not feedback, so no count here holds them. */
export const CALL_ME_SCREEN = 'sign-in/call-me';

const SHORT = 120;

const short = (v) => (typeof v === 'string' ? v.trim().slice(0, SHORT) : '');

/** Is this the owner's "Delete our gym from MettleUp" (GymDataActions.tsx)? PURE. */
export function isDeleteRequest(v) {
  return v?.source === 'admin' && short(v.screen) === 'settings/delete-request';
}

/** The checked message, or a plain reason it was refused. PURE. */
export function checkFeedback(body) {
  if (!body || typeof body !== 'object') return { error: 'Send a JSON object.' };
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return { error: 'Write something first.' };
  if (text.length > MAX_TEXT) return { error: `Keep it under ${MAX_TEXT} letters.` };
  const source = body.source === 'admin' ? 'admin' : body.source === 'member' ? 'member' : null;
  if (!source) return { error: 'Unknown app.' };
  const gym = short(body.gym).toUpperCase();
  return {
    value: {
      source,
      text,
      app: short(body.app),
      device: short(body.device),
      screen: short(body.screen) === CALL_ME_SCREEN ? '' : short(body.screen), // only callMe.js writes that one
      input: body.input === 'voice' || body.input === 'typed' ? body.input : '',
      gym: /^[A-Z0-9]{6}$/.test(gym) ? gym : '',
      sender: /^[A-Za-z0-9-]{8,64}$/.test(body.sender ?? '') ? body.sender : '',
    },
  };
}

export async function hashIp(ip, salt, day) {
  const data = new TextEncoder().encode(`${salt}:${day}:${limitNet(ip)}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

// R-946: a question or message sent again with the same once-only id (the phone lost the answer, or tried the backup
// address) is saved once. The help box and this box share the scope 'help', so either one's save answers the other.
// Owner-approved words (9 Dec 2026, docs/CLAUDE-NOTES.md R-944/R-946).
export const ONCE_STILL_SAVING = 'Still saving. Wait a moment, then check before sending again.';
export const ONCE_TRY_LATER = 'Try again in a minute.';
export const HELP_ONCE_SCOPE = 'help';

/** The once-only id and who sent it (the install id), from the raw body; once '' = none or malformed. */
export async function onceFields(request) {
  if (request.method !== 'POST') return { once: '', sender: '' };
  try {
    const body = JSON.parse((await request.clone().text()).slice(0, 20_000));
    const sender = typeof body?.sender === 'string' ? body.sender.trim().slice(0, 80) : '';
    return { once: onceOf(body) ?? '', sender: sender || 'anon' };
  } catch {
    return { once: '', sender: '' }; // quiet: takeMessage answers a bad body itself
  }
}

/**
 * The answer to a withOnce result. 'again': the first try's question, with its saved answer (read back from the
 * feedback row; the once store keeps ids and flags only). `fallback` = the words when it has no answer.
 */
export async function onceAnswer(env, r, fallback = '') {
  if (r.kind === 'new') return r.value;
  if (r.kind === 'busy') return answer(409, { error: ONCE_STILL_SAVING });
  if (r.kind === 'down') return answer(503, { error: ONCE_TRY_LATER });
  if (r.kind === 'invalid') return answer(400, { error: 'Send a JSON object.' });
  const id = Number(r.answer?.id) || null;
  let text = '';
  if (id) {
    try {
      const row = await env.WEB.prepare('SELECT answer FROM feedback WHERE id = ?').bind(id).first();
      text = typeof row?.answer === 'string' ? row.answer : '';
    } catch (e) {
      console.warn('[feedback] first answer not read back', e instanceof Error ? e.message : e);
    }
  }
  const words = text || fallback;
  return answer(201, {
    ok: true,
    id,
    ...(words ? { answer: words, covered: r.answer?.covered === true, ai: !!text && r.answer?.ai === true } : {}),
    again: true,
  });
}

/** 24 hours before `now`, as the table keeps times. PURE. */
export function dayBefore(now) {
  return new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
}

const ipHashOf = (request, env, now) =>
  hashIp(request.headers.get('CF-Connecting-IP') || 'unknown', env.FEEDBACK_SALT, now.toISOString().slice(0, 10));

const IS_DELETE = "source = 'admin' AND screen = 'settings/delete-request'";

/** All messages and all delete requests of 24 hours, kept in this Worker's memory for a minute: a flood must not read
 *  thousands of rows for each try. Messages saved here in that minute are added (countSaved). */
const COUNT_KEEP_MS = 60_000;
const counted = new WeakMap(); // env.WEB -> { until, all, deletes }

/** Messages and delete requests of the last 24 hours. Emails to contact@ (R-1196, deploy/mail) have their own limits. */
async function dayCounts(env, now) {
  const kept = counted.get(env.WEB);
  if (kept && now.getTime() < kept.until && now.getTime() >= kept.until - COUNT_KEEP_MS) return kept;
  const row = await env.WEB.prepare(
    `SELECT COUNT(*) AS n, COALESCE(SUM(${IS_DELETE}), 0) AS deletes FROM feedback WHERE ${NEWEST_ROWS} AND at > ? AND status <> 'crash' AND screen <> '${CALL_ME_SCREEN}' AND source <> 'email'`,
  )
    .bind(dayBefore(now))
    .first();
  const deletes = Number(row?.deletes) || 0;
  const fresh = { until: now.getTime() + COUNT_KEEP_MS, all: (Number(row?.n) || 0) - deletes, deletes };
  counted.set(env.WEB, fresh);
  return fresh;
}

function countSaved(env, isDelete) {
  const kept = counted.get(env.WEB);
  if (kept) kept[isDelete ? 'deletes' : 'all'] += 1;
}

/**
 * Which limit stops this message: '' (none) | 'here' (its address) | 'all' (the day) | 'delete' (delete requests of its
 * address) | 'delete-all' (delete requests of the day). Crash reports (crash.js) have their own limits. The address code
 * changes at 00:00 UTC, so an address has its limit for each UTC day.
 */
async function stopFor(env, ipHash, isDelete, now) {
  const row = await env.WEB.prepare(
    `SELECT COUNT(*) AS n FROM (SELECT 1 FROM feedback WHERE ip_hash = ? AND at > ? AND status <> 'crash' AND screen <> '${CALL_ME_SCREEN}'${
      isDelete ? ` AND ${IS_DELETE}` : ''
    } LIMIT ${isDelete ? DELETE_PER_ADDRESS : PER_ADDRESS})`,
  )
    .bind(ipHash, dayBefore(now))
    .first();
  const mine = Number(row?.n) || 0;
  if (isDelete) {
    if (mine >= DELETE_PER_ADDRESS) return 'delete';
    return (await dayCounts(env, now)).deletes >= DELETE_PER_DAY ? 'delete-all' : '';
  }
  if (mine >= PER_ADDRESS) return 'here';
  const { all } = await dayCounts(env, now);
  return all >= ALL_PER_DAY || (all >= BUSY_FROM && mine >= FIRST_WHEN_BUSY) ? 'all' : '';
}

/**
 * Writes one message, with its limits in the same step (R-1195): messages at the same moment cannot all pass, whatever
 * stopFor told them before. On a day with many rows the step counts the day too; it asks the database, because each
 * running copy of this Worker has its own memory. -> D1's answer (no row changed = stopped).
 */
function saveMessage(db, { at, v, ipHash, since, isDelete }) {
  // Emails to contact@ (R-1196) have their own limits, as in dayCounts.
  const day = `FROM feedback WHERE ${NEWEST_ROWS} AND at > ?11 AND status <> 'crash' AND screen <> '${CALL_ME_SCREEN}' AND source <> 'email'`;
  const byDay = `(SELECT CASE WHEN n < ${BUSY_FROM} THEN ${PER_ADDRESS} WHEN n < ${ALL_PER_DAY} THEN ${FIRST_WHEN_BUSY} ELSE 0 END FROM (SELECT COUNT(*) AS n ${day} AND NOT (${IS_DELETE})))`;
  const most = isDelete
    ? `${DELETE_PER_ADDRESS} AND (SELECT COUNT(*) ${day} AND ${IS_DELETE}) < ${DELETE_PER_DAY}`
    : `CASE WHEN ${manySince(NEAR_FULL, '?11')} THEN ${byDay} ELSE ${PER_ADDRESS} END`;
  return db
    .prepare(
      'INSERT INTO feedback (at, source, text, app, device, screen, gym, sender, ip_hash, input) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10' +
        ` WHERE (SELECT COUNT(*) FROM (SELECT 1 FROM feedback WHERE ip_hash = ?9 AND at > ?11 AND status <> 'crash' AND screen <> '${CALL_ME_SCREEN}'${
          isDelete ? ` AND ${IS_DELETE}` : ''
        } LIMIT ${isDelete ? DELETE_PER_ADDRESS : PER_ADDRESS})) < ${most}`,
    )
    .bind(at, v.source, v.text, v.app, v.device, v.screen, v.gym, v.sender, ipHash, v.input, since)
    .run();
}

/** The refusal of a stop; the log gets its name only, never the text or the address. */
function stopped(name) {
  if (name === 'delete-all') console.error('[feedback] delete requests of the day are full: look at HQ, Delete requests');
  else console.warn('[feedback] message stopped by the limit:', name);
  return answer(429, { error: name === 'all' || name === 'delete-all' ? STOP_ALL : STOP_HERE });
}

/**
 * F553: does a limit stop this message? Asked BEFORE the once-only id is written, so a refused try writes nothing.
 * -> the refusal, or null = go on. A retry of a message whose first try is saved, or still runs, goes on too: withOnce
 * gives it the first answer or "Still saving", never "not sent".
 */
export async function stoppedHere(request, env, now) {
  if (request.method !== 'POST' || !env.WEB || !env.FEEDBACK_SALT) return null;
  let body;
  try {
    body = JSON.parse((await request.clone().text()).slice(0, 20_000));
  } catch {
    return null; // quiet: takeMessage answers a bad body itself
  }
  let stop;
  try {
    stop = await stopFor(env, await ipHashOf(request, env, now), isDeleteRequest(body), now);
  } catch (e) {
    console.warn('[feedback] limits not read before the once-only id', e instanceof Error ? e.message : e);
    return null; // takeMessage counts again and answers when the database is down
  }
  if (!stop) return null;
  const o = await onceFields(request);
  try {
    const first = await env.WEB.prepare("SELECT state FROM once_keys WHERE scope = ? AND gym_id = '' AND actor = ? AND key = ?")
      .bind(HELP_ONCE_SCOPE, o.sender, o.once)
      .first();
    if (first) return null;
  } catch (e) {
    console.warn('[feedback] once-only id not read', e instanceof Error ? e.message : e);
  }
  return stopped(stop);
}

/** POST /api/feedback -> 201 { ok: true } | 400/405/409/413/429/503 { error }. */
export async function handleFeedback(request, env, now = new Date()) {
  const o = await onceFields(request);
  if (!o.once || !env.WEB) {
    const taken = await takeMessage(request, env, now);
    return taken.refused ?? answer(201, { ok: true });
  }
  const refused = await stoppedHere(request, env, now);
  if (refused) return refused;
  const r = await withOnce(env.WEB, { scope: HELP_ONCE_SCOPE, gym: '', actor: o.sender, key: o.once }, async () => {
    const taken = await takeMessage(request, env, now);
    if (taken.refused) return { done: false, value: taken.refused };
    return { done: true, answer: { id: taken.id, ai: false, covered: false }, value: answer(201, { ok: true }) };
  });
  return onceAnswer(env, r);
}

/**
 * Check, limit and save one message (also used by help.js, which then answers it).
 * -> { refused: Response } | { id: number | null, value, at, ipHash }.
 */
export async function takeMessage(request, env, now = new Date()) {
  const refused = (status, body) => ({ refused: answer(status, body) });
  if (request.method !== 'POST') return refused(405, { error: 'Use POST.' });
  if (!env.WEB || !env.FEEDBACK_SALT) {
    console.error('[feedback] not set up: D1 binding WEB or secret FEEDBACK_SALT missing');
    return refused(503, { error: 'Feedback is not set up yet.' });
  }
  // Refuse a big body before reading it (the length the sender declares), then check what came.
  if (Number(request.headers.get('Content-Length') || 0) > MAX_TEXT * 4) return refused(413, { error: 'Too long.' });
  const raw = await request.text();
  if (raw.length > MAX_TEXT * 4) return refused(413, { error: 'Too long.' });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return refused(400, { error: 'Send a JSON object.' }); // quiet: a bad body is the sender's mistake, answered
  }
  const checked = checkFeedback(body);
  if (checked.error) return refused(400, { error: checked.error });
  const v = checked.value;
  const at = now.toISOString();
  const ipHash = await ipHashOf(request, env, now);
  let saved;
  try {
    const isDelete = isDeleteRequest(v);
    const stop = await stopFor(env, ipHash, isDelete, now);
    if (stop) return { refused: stopped(stop) };
    saved = await saveMessage(env.WEB, { at, v, ipHash, since: dayBefore(now), isDelete });
    if (!took(saved)) {
      // Another message took the last place. stopFor names the limit. Delete requests are few, so their day is counted
      // again, for the right words and the loud line. For a message its count can be a minute old: when it names no
      // limit, the address is under its own, so it was the day.
      if (isDelete) counted.delete(env.WEB);
      const name = (await stopFor(env, ipHash, isDelete, now)) || (isDelete ? 'delete' : 'all');
      return { refused: stopped(name) };
    }
    countSaved(env, isDelete);
  } catch (e) {
    console.error('[feedback] could not save', e);
    return refused(503, { error: 'Could not save. Try again.' });
  }
  return { id: Number(saved?.meta?.last_row_id) || null, value: v, at, ipHash };
}
