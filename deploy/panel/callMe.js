// "Ask MettleUp to call me" (R-1194, 24 Dec 2026): POST /api/call-me from the gym panel's sign-in page, for an owner with no
// other way back in. Before it, the only last way was an email, and mail to contact@ came up to 19 hours late.
// Plan: openspec/changes/call-me-to-sign-in/design.md.
//
// One request = one row of D1 `forgeai-web`, table `feedback`, with its own screen 'sign-in/call-me' and status 'new'. HQ shows
// it first in "Needs you". It gives no code and says nothing about the number: the answer is the same for every number.
// Kept 30 days (HQ's nightly clean-up). The log never holds a name or a number.

import { cleanMobile } from '../../packages/theme/src/indianMobile.ts';
import { answer, CALL_ME_SCREEN, dayBefore, hashIp, NEWEST_ROWS } from './feedback.js';

export const PER_ADDRESS = 10; // requests of one address in 24 hours (one gym's Wi-Fi is one address)
export const BUSY_FROM = 100; // from this many in all, an address may send only its first one
export const ALL_PER_DAY = 500;
const MAX_BODY = 2000;

/** When to call, as HQ reads it. */
export const TIMES = {
  any: 'Any time, 8 am to 10 pm',
  morning: 'Morning, 8 am to 12 noon',
  afternoon: 'Afternoon, 12 noon to 5 pm',
  evening: 'Evening, 5 pm to 10 pm',
};

export const STOPPED = 'Your request was not sent, because too many came from here today. Email contact@mettleup.fit.';
export const STOPPED_ALL = 'Your request was not sent, because we got too many requests today. Email contact@mettleup.fit.';

/** Until when a full day is known, for each database: so a flood does not count the whole table at every try. */
const fullUntil = new WeakMap();
const FULL_FOR = 10 * 60_000;

const oneLine = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const isMobile = (d) => /^[6-9]\d{9}$/.test(d);

/** The checked request as the text that HQ reads, or a plain reason. Typed text is one line, so it never makes a line of its own. PURE. */
export function checkCallMe(body) {
  if (!body || typeof body !== 'object') return { error: 'Send a JSON object.' };
  const gym = oneLine(body.gym, 80);
  if (!gym) return { error: 'Type your gym’s name.' };
  const phone = cleanMobile(String(body.phone ?? ''));
  if (!isMobile(phone)) return { error: 'Type a 10-digit mobile number, like 98290 12345.' };
  const typedOther = String(body.other ?? '').trim();
  const other = typedOther ? cleanMobile(typedOther) : '';
  if (typedOther && !isMobile(other)) return { error: 'Type a 10-digit mobile number, like 98290 12345.' };
  const time = Object.hasOwn(TIMES, body.when) ? TIMES[body.when] : TIMES.any;
  return { text: [`Gym: ${gym}`, `Number: ${phone}`, ...(other && other !== phone ? [`Other number: ${other}`] : []), `Best time: ${time}`].join('\n') };
}

/** POST /api/call-me -> 201 { ok: true } | 400/405/413/429/503 { error }. */
export async function handleCallMe(request, env, now = new Date()) {
  const refused = (status, words, why, more = {}) => {
    console.warn(`[call-me] refused ${status}: ${why}`);
    return answer(status, { error: words, ...more });
  };
  if (request.method !== 'POST') return refused(405, 'Use POST.', 'not a POST');
  if (!env.WEB || !env.FEEDBACK_SALT) {
    console.error('[call-me] not set up: D1 binding WEB or secret FEEDBACK_SALT missing');
    return answer(503, { error: 'Not set up yet.' });
  }
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return refused(413, 'Too long.', 'body too big');
  const raw = await request.text();
  if (raw.length > MAX_BODY) return refused(413, 'Too long.', 'body too big');
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return refused(400, 'Send a JSON object.', 'not JSON'); // the parser's own message would quote the text
  }
  const checked = checkCallMe(body);
  if (checked.error) return refused(400, checked.error, 'a box is empty or wrong');
  const at = now.toISOString();
  try {
    const ipHash = await hashIp(request.headers.get('CF-Connecting-IP') || 'unknown', env.FEEDBACK_SALT, at.slice(0, 10));
    // This address first (index feedback_ip): a flood from one place costs one small read a try.
    const own = await env.WEB.prepare("SELECT COUNT(*) AS mine, COALESCE(SUM(text = ? AND status = 'new'), 0) AS same FROM feedback WHERE ip_hash = ? AND at > ? AND screen = ?")
      .bind(checked.text, ipHash, dayBefore(now), CALL_ME_SCREEN)
      .first();
    const mine = Number(own?.mine) || 0;
    if (Number(own?.same) > 0) return answer(201, { ok: true }); // asked again, still open: one row
    if (mine >= PER_ADDRESS) return refused(429, STOPPED, 'limit of one address');
    const dayFull = () => refused(429, STOPPED_ALL, 'limit of the day', { reason: 'day' });
    if (now.getTime() < (fullUntil.get(env.WEB) ?? 0)) return dayFull();
    const row = await env.WEB.prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(text = ? AND status = 'new'), 0) AS same FROM feedback WHERE ${NEWEST_ROWS} AND at > ? AND screen = ?`,
    )
      .bind(checked.text, dayBefore(now), CALL_ME_SCREEN)
      .first();
    if (Number(row?.same) > 0) return answer(201, { ok: true }); // the same request from another network
    const n = Number(row?.n) || 0;
    if (n >= BUSY_FROM) console.error(`[call-me] ${n} requests in 24 hours: look at HQ, Needs you`);
    if (n >= ALL_PER_DAY) {
      fullUntil.set(env.WEB, now.getTime() + FULL_FOR);
      return dayFull();
    }
    if (n >= BUSY_FROM && mine >= 1) return refused(429, STOPPED, 'a busy day: one for each address');
    // The limits stand in the step that writes too, so requests at the same moment cannot all pass.
    const put = await env.WEB.prepare(
      "INSERT INTO feedback (at, source, text, app, device, screen, gym, sender, ip_hash, input) SELECT ?1, 'admin', ?2, 'admin', '', ?3, '', '', ?4, '' " +
        'WHERE (SELECT COUNT(*) FROM feedback WHERE ip_hash = ?4 AND at > ?5 AND screen = ?3) < ?6 ' +
        `AND (SELECT COUNT(*) FROM feedback WHERE ${NEWEST_ROWS} AND at > ?5 AND screen = ?3) < ?7`,
    )
      .bind(at, checked.text, CALL_ME_SCREEN, ipHash, dayBefore(now), n >= BUSY_FROM ? 1 : PER_ADDRESS, ALL_PER_DAY)
      .run();
    if (Number(put?.meta?.changes ?? 0) !== 1) return refused(429, STOPPED, 'others took the last place in the same moment');
  } catch (e) {
    console.error('[call-me] could not save', e instanceof Error ? e.message : 'error');
    return answer(503, { error: 'Could not save. Try again.' });
  }
  return answer(201, { ok: true });
}
