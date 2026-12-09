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

import { onceOf, withOnce } from './once.js';

export const MAX_TEXT = 2000;
export const PER_DAY = 20; // messages one network address, or one install, may send in 24 hours
export const ALL_PER_DAY = 1000; // all messages together in 24 hours (keeps the free database's limits safe)

const SHORT = 120;

/** The checked message, or a plain reason it was refused. PURE. */
export function checkFeedback(body) {
  if (!body || typeof body !== 'object') return { error: 'Send a JSON object.' };
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return { error: 'Write something first.' };
  if (text.length > MAX_TEXT) return { error: `Keep it under ${MAX_TEXT} letters.` };
  const source = body.source === 'admin' ? 'admin' : body.source === 'member' ? 'member' : null;
  if (!source) return { error: 'Unknown app.' };
  const short = (v) => (typeof v === 'string' ? v.trim().slice(0, SHORT) : '');
  const gym = short(body.gym).toUpperCase();
  return {
    value: {
      source,
      text,
      app: short(body.app),
      device: short(body.device),
      screen: short(body.screen),
      input: body.input === 'voice' || body.input === 'typed' ? body.input : '',
      gym: /^[A-Z0-9]{6}$/.test(gym) ? gym : '',
      sender: /^[A-Za-z0-9-]{8,64}$/.test(body.sender ?? '') ? body.sender : '',
    },
  };
}

/**
 * The network a limit counts by: an IPv4 address as it is, an IPv6 address cut to its /64 (one home
 * or phone gets a whole /64, so per-address limits on IPv6 were free to dodge; R-286 security check).
 */
export function limitNet(ip) {
  const s = String(ip ?? '').trim().toLowerCase();
  if (!s.includes(':')) return s;
  const [head, tail = ''] = s.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const full = s.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return `${full.slice(0, 4).map((g) => (g || '0').replace(/^0+(?=.)/, '')).join(':')}::/64`;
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

/** POST /api/feedback -> 201 { ok: true } | 400/405/409/413/429/503 { error }. */
export async function handleFeedback(request, env, now = new Date()) {
  const o = await onceFields(request);
  if (!o.once || !env.WEB) {
    const taken = await takeMessage(request, env, now);
    return taken.refused ?? answer(201, { ok: true });
  }
  const r = await withOnce(env.WEB, { scope: HELP_ONCE_SCOPE, gym: '', actor: o.sender, key: o.once }, async () => {
    const taken = await takeMessage(request, env, now);
    if (taken.refused) return { done: false, value: taken.refused };
    return { done: true, answer: { id: taken.id, ai: false, covered: false }, value: answer(201, { ok: true }) };
  });
  return onceAnswer(env, r);
}

/**
 * Check, limit and save one message (also used by help.js, which then answers it).
 * -> { refused: Response } | { id: number | null, value, at }.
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
  const ipHash = await hashIp(request.headers.get('CF-Connecting-IP') || 'unknown', env.FEEDBACK_SALT, at.slice(0, 10));
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  let saved;
  try {
    const row = await env.WEB.prepare(
      // Crash reports (crash.js) share the table and have their own limits: they never use up these.
      "SELECT COUNT(*) AS n, SUM(ip_hash = ?) AS ip, SUM(sender <> '' AND sender = ?) AS me FROM feedback WHERE at > ? AND status <> 'crash'",
    )
      .bind(ipHash, v.sender, dayAgo)
      .first();
    if (row && (row.n >= ALL_PER_DAY || row.ip >= PER_DAY || row.me >= PER_DAY)) {
      return refused(429, { error: 'Too many messages today. Try again tomorrow.' });
    }
    saved = await env.WEB.prepare(
      'INSERT INTO feedback (at, source, text, app, device, screen, gym, sender, ip_hash, input) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(at, v.source, v.text, v.app, v.device, v.screen, v.gym, v.sender, ipHash, v.input)
      .run();
  } catch (e) {
    console.error('[feedback] could not save', e);
    return refused(503, { error: 'Could not save. Try again.' });
  }
  return { id: Number(saved?.meta?.last_row_id) || null, value: v, at };
}
