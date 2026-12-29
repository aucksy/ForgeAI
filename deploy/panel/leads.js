// The landing page's "free demo" form (launch I3, 21 Oct 2026): POST /api/lead -> Cloudflare D1
// `forgeai-web`, table `leads` (migrations/0002_leads.sql), not the gym server. Kept to call the gym
// back about a demo; deleted after 12 months if no deal (the form says so). Read with
// `python scripts/leads.py`. Bots: a hidden "website" box (filled = dropped, with a log line), 5 a
// day per network address, 300 a day in all for the demo forms and 300 for "Tell my gym", counted apart (R-1265).
// The address is kept only as a salted, daily one-way hash.
// 25 Oct 2026 (owner's own demo request never reached HQ): the gym name is OPTIONAL. The top form
// ("Or we call you") has only a number box and borrowed the gym name from the coloured box at the
// top of the page; when that was empty the page refused, jumped up to it, and nothing was sent. A
// number is enough to call back, so a lead is never refused for a missing gym name (HQ shows
// "Gym name: not entered"). Every refusal is logged here (reason only, never the number).
// F184 (R-242, 31 Oct 2026): `source` says where the lead came from. The gym page opened from a
// member's shared link (gyms.mettleup.fit/?from=member) sends 'member-referral'; anything else is
// kept as '' (the gym found us by itself). Only known words are kept (migrations/0007_lead_source.sql).
// F56 (R-461): 'member-app' = "Tell my gym" in the member app: a gym name (and city), no number (HQ calls the gym).
// R-1248: 'paper-en' and 'paper-hi' = the QR code of a printed pamphlet (English, Hinglish).

import { cleanMobile } from '../../packages/theme/src/indianMobile.ts';
import { limitNet, took } from './oneStep.js';

export const PER_DAY = 5;
export const ALL_PER_DAY = 300;
const TOO_MANY = 'You have sent too many demo requests today. Please try again tomorrow.';
/** R-1418: 300 requests of all people together: not this person's own doing, so another way to reach us. */
const FULL = 'This form is full for today. Please write to contact@mettleup.fit, or try again tomorrow.';
const SIZES = ['Under 100', '100-300', '300-600', 'Over 600'];
// 'ggms' stays accepted for forms sent before 24 Oct 2026; the page now offers 'software' (R-118).
const TODAY = ['register', 'excel', 'software', 'other', 'ggms'];
/** Where a lead came from (F184). '' = not said: the gym found the page by itself. */
export const SOURCES = ['member-referral', 'member-app', 'paper-en', 'paper-hi'];
/** 1 = "Tell my gym" (the member app), 0 = a demo form: each has its own daily numbers. PURE. */
const isApp = (v) => (v.source === 'member-app' ? 1 : 0);
/** The live table has no `source` column yet (migration 0007 not applied). PURE. */
const noSource = (e) => /no (such )?column|has no column/i.test(String(e && e.message));

/** The checked lead, a bot (drop it), or a plain reason. PURE. */
export function checkLead(body) {
  if (!body || typeof body !== 'object') return { error: 'Send a JSON object.' };
  if (typeof body.website === 'string' && body.website.trim()) return { bot: true };
  // R-580: the shared rule (packages/theme/src/indianMobile.ts): "+91 98765 43210" -> "9876543210".
  const digits = cleanMobile(String(body.phone ?? ''));
  const text = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const gym = text(body.gym, 80);
  // F56 "Tell my gym" (R-461, 12 Nov 2026): the member app sends only the gym's name and city a member typed,
  // never the member's own number, so a 'member-app' lead has no number and needs the gym's name instead.
  const fromApp = body.source === 'member-app';
  if (fromApp && !digits && !gym) return { error: "Type the gym's name." };
  if (!(fromApp && !digits) && !/^[6-9]\d{9}$/.test(digits)) return { error: 'Type a 10-digit mobile number.' };
  // gym and city are optional: the page's top form asks only the number (see the top of this file).
  const city = text(body.city, 40);
  return {
    value: {
      phone: digits,
      gym,
      city,
      size: SIZES.includes(body.size) ? body.size : '',
      today: TODAY.includes(body.today) ? body.today : '',
      lang: body.lang === 'hi' ? 'hi' : 'en',
      source: SOURCES.includes(body.source) ? body.source : '',
    },
  };
}

async function hashIp(ip, salt, day) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lead:${salt}:${day}:${ip}`));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

/** A refusal the sender is told about, logged with its reason (never the number or the address). */
function refused(status, words, why, reason) {
  console.warn(`[lead] refused ${status}: ${why}`);
  return answer(status, reason ? { error: words, reason } : { error: words });
}

/**
 * Writes one lead. F184: with its source; if the live table has no `source` column yet (migration
 * 0007 not applied: the Worker can be deployed first), the lead is still saved without it, so a
 * demo request is never lost to a missing column. Logged so the missing migration can be spotted.
 * R-1195: both limits stand in the step that writes, so requests at the same moment cannot all pass.
 * R-1265: "Tell my gym" and the demo forms are counted apart (without the column they share one count).
 * -> true = saved, false = a limit is reached.
 */
async function saveLead(db, at, v, ipHash, dayAgo) {
  try {
    return took(await db.prepare(
      'INSERT INTO leads (at, phone, gym, city, size, today, lang, ip_hash, source) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9' +
        ' WHERE (SELECT COUNT(*) FROM leads WHERE at > ?10 AND (source = \'member-app\') = ?13) < ?11' +
        ' AND (SELECT COUNT(*) FROM leads WHERE ip_hash = ?8 AND at > ?10 AND (source = \'member-app\') = ?13) < ?12',
    )
      .bind(at, v.phone, v.gym, v.city, v.size, v.today, v.lang, ipHash, v.source, dayAgo, ALL_PER_DAY, PER_DAY, isApp(v))
      .run());
  } catch (e) {
    if (!noSource(e)) throw e;
    console.warn(`[lead] table has no source column yet (apply migration 0007); saved without source '${v.source}'`);
    return took(await db.prepare(
      'INSERT INTO leads (at, phone, gym, city, size, today, lang, ip_hash) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8' +
        ' WHERE (SELECT COUNT(*) FROM leads WHERE at > ?9) < ?10 AND (SELECT COUNT(*) FROM leads WHERE ip_hash = ?8 AND at > ?9) < ?11',
    )
      .bind(at, v.phone, v.gym, v.city, v.size, v.today, v.lang, ipHash, dayAgo, ALL_PER_DAY, PER_DAY)
      .run());
  }
}

/** POST /api/lead -> 201 { ok } | 400/405/413/429/503 { error }. A bot also gets 201 (and nothing is kept). */
export async function handleLead(request, env, now = new Date()) {
  if (request.method !== 'POST') return refused(405, 'Use POST.', 'not a POST');
  if (!env.WEB || !env.FEEDBACK_SALT) {
    console.error('[lead] not set up: D1 binding WEB or secret FEEDBACK_SALT missing');
    return answer(503, { error: 'Not set up yet.' });
  }
  if (Number(request.headers.get('Content-Length') || 0) > 2000) return refused(413, 'Too long.', 'body over 2000 bytes');
  const raw = await request.text();
  if (raw.length > 2000) return refused(413, 'Too long.', 'body over 2000 bytes');
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    // D-92: a fixed reason only: the parser's message quotes the start of the text (a name, a number).
    return refused(400, 'Send a JSON object.', `not JSON (${raw.length} characters)`);
  }
  const checked = checkLead(body);
  if (checked.bot) {
    // Answered as a success so a bot learns nothing; logged so a real person whose browser filled
    // the hidden box can still be spotted in the Worker's logs.
    console.warn('[lead] dropped: the hidden "website" box was filled (a bot, or a browser autofill)');
    return answer(201, { ok: true });
  }
  if (checked.error) return refused(400, checked.error, checked.error);
  const v = checked.value;
  const at = now.toISOString();
  const ipHash = await hashIp(limitNet(request.headers.get('CF-Connecting-IP') || 'unknown'), env.FEEDBACK_SALT, at.slice(0, 10));
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  try {
    // null = the table has no source column yet: saveLead has the limits too.
    const counts = () => env.WEB.prepare("SELECT COUNT(*) AS n, SUM(ip_hash = ?1) AS ip FROM leads WHERE at > ?2 AND (source = 'member-app') = ?3")
      .bind(ipHash, dayAgo, isApp(v))
      .first()
      .catch((e) => {
        if (noSource(e)) return null;
        throw e;
      });
    const row = await counts();
    if (row?.ip >= PER_DAY) return refused(429, TOO_MANY, `${PER_DAY} a day from one address reached`);
    if (row?.n >= ALL_PER_DAY) return refused(429, FULL, `${ALL_PER_DAY} a day in all reached`, 'full');
    if (!(await saveLead(env.WEB, at, v, ipHash, dayAgo))) {
      const now2 = await counts(); // whose limit was it: this address, or the last place of the day?
      const full = now2?.n >= ALL_PER_DAY && !(now2.ip >= PER_DAY);
      return refused(429, full ? FULL : TOO_MANY, 'another request took the place in the same moment', full ? 'full' : undefined);
    }
  } catch (e) {
    console.error('[lead] could not save', e);
    return answer(503, { error: 'Could not save. Try again.' });
  }
  return answer(201, { ok: true });
}
