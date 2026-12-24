// F559 (R-1228, 23 Dec 2026): when a part of MettleUp stops, the owner gets an email in 10 to 25 minutes. GitHub's own watch
// (scripts/watch/outage.mjs) runs only a few times a day; it stays for the one thing this cannot see: HQ itself down.
// Every 10 minutes (worker.js everyMinute) HQ asks 5 parts. Plan: openspec/changes/outage-check-on-time/design.md.
// One small KV entry (binding BACKUP), `alarm/outage`; no entry = all good, so a normal day writes nothing:
//   { checkedAt, parts: { <key>: { last, badSince, goodSince, told, mailedAt } } }   times in ms
//     last       up to 6 newest results, the newest at the end: "gbb"
//     badSince   the first bad check of this trouble; goodSince: the first good one after an email
//     told       the "is down" email is out and "works again" is not
//     mailedAt   when the last "is down" or "Still down" email of this part went
//   { test: true }   set by hand: both emails go out once with "TEST: ", then the entry is deleted
// Each part is counted alone, so a small fault never hides a big one. Written first, then sent: when KV refuses there is
// no email, else it would go out every 10 minutes. Never throws. No person and no secret anywhere in here.

import { alertTime, howLong, mailTime } from './alarmMail.js';
import { sendWaitingMail, tellOwner } from './alarmPhones.js';
import { TEST_WORDS } from './appPhone.js';
import { HQ_LINE_MAX } from './push.js';

export const OUTAGE_KEY = 'alarm/outage';
/** 5 parts, each asked at most twice: worker.js takes them off the pop-ups' budget. */
export const OUTAGE_CALLS = 10;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
/** Two runs closer than this are one check. */
const COUNT_AFTER_MS = 8 * MIN;
/** After an email about a part, no new "is down" email about the same part for this long. */
const QUIET_MS = 2 * HOUR;
const REMIND_MS = 24 * HOUR;
const ASK_MS = 8000;
const AGAIN_MS = 5000;
// The public, read-only app key (the same one inside both apps and in scripts/watch/outage.mjs).
const KEY = 'sb_publishable_-GBJ1u036bdCX2mtff3ghQ_Gx-hZyGo';

const PARTS = {
  site: { name: 'the website', url: () => 'https://mettleup.fit/', ok: (text) => /<html/i.test(text) },
  panel: { name: 'the gym panel', url: (panel) => `${panel}/`, ok: (text) => text.includes('id="root"') },
  data: { name: 'the gym server', url: (panel) => `${panel}/sb/rest/v1/gyms?select=gym_id&limit=1`, key: true, ok: (text) => text.trim().startsWith('[') },
  signin: { name: 'the member sign-in', url: (panel) => `${panel}/sb/auth/v1/health`, key: true, ok: () => true },
  // F564: the page behind every gym's QR code and link, with a code that no gym has (the app makes codes without a 0). The
  // panel writes `__GYM__` into the page only when the gym server answered: null = no such gym, with 404.
  join: { name: 'the join page', url: (panel) => `${panel}/j/000000`, status: [404, 200], ok: (text) => text.includes('window.__GYM__=') },
};

/** At :08, :18 ... (the read log uses the minutes that end in 3, the WhatsApp alarm those that end in 5). PURE. */
export function outageAlarmDue(nowMs) {
  return new Date(nowMs).getUTCMinutes() % 10 === 8;
}

/** Can this run ask at all? PURE. */
export function outageAlarmOn(env) {
  return Boolean(env && env.BACKUP && /^https:\/\/[a-z0-9.-]+$/.test(String(env.PANEL_ORIGIN ?? '')));
}

// ------------------------------------------------------------------ the words

const list = (keys) => {
  const names = keys.map((k) => PARTS[k].name);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
};
const first = (rows) => Math.min(...Object.values(rows).map((r) => r.badSince));
const longest = (rows) => Math.max(...Object.values(rows).map((r) => r.goodSince - r.badSince));
const upper = (text) => text[0].toUpperCase() + text.slice(1);

/** R-1245: who an alert talks about: 1 or 2 names, else the number of parts. PURE. */
const short = (keys) => (keys.length > 2 ? `${keys.length} parts of MettleUp` : list(keys));

/** The words of the alert: whole sentences, the most important first, as many as fit. PURE. */
function outageAlert({ down, still, back, bad, open }) {
  const say = [];
  const [d, s, b] = [down, still, back].map(Object.keys);
  if (d.length > 0) say.push(`${upper(short(d))} ${d.length > 1 ? 'have' : 'has'} not answered since ${alertTime(first(down))}.`);
  if (s.length > 0) say.push(`${upper(short(s))} still ${s.length > 1 ? 'do not answer. They' : 'does not answer. It'} stopped on ${alertTime(first(still))}.`);
  if (b.length > 0) {
    const others = [...new Set([...bad, ...open])];
    const rest = others.length > 0
      ? `Still down: ${short(others)}.`
      : `${b.length > 1 ? 'They were' : 'It was'} down for about ${howLong(longest(back))}.`;
    say.push(`${upper(short(b))} ${b.length > 1 ? 'work' : 'works'} again. ${rest}`);
  }
  return say.reduce((all, one) => (`${all} ${one}`.length > HQ_LINE_MAX ? all : `${all} ${one}`));
}

/**
 * The one email of a check (and `alert`, its short words for his devices), or null. { <key>: row }: `down` new stops, `still` reminders, `back` they work again (their rows
 * from before, with goodSince). Keys: `bad` every part that is bad in this check, `open` told, and good only once. PURE.
 */
export function outageMail({ down, still, back, bad = [], open = [] }) {
  const mails = [];
  for (const [rows, subject] of [[down, 'MettleUp is down: '], [still, 'Still down: ']]) {
    const keys = Object.keys(rows);
    if (keys.length === 0) continue;
    mails.push({
      subject: subject + list(keys),
      text: `Since ${mailTime(first(rows))} this does not answer: ${list(keys)}. Members or gyms may not be able to use it now. Tell Claude: outage, ${keys.join(', ')}. You get one more email when it works again.`,
    });
  }
  const again = Object.keys(back);
  if (again.length > 0) {
    const long = howLong(longest(back));
    mails.push({
      subject: bad.length + open.length > 0 ? `Works again: ${list(again)}` : 'MettleUp works again',
      text: `${upper(list(again))}: down for about ${long}.${bad.length > 0 ? ` Not good now: ${list(bad)}.` : ''}`,
    });
  }
  if (mails.length === 0) return null;
  return { subject: mails[0].subject, text: mails.map((m) => m.text).join('\n'), alert: outageAlert({ down, still, back, bad, open }) };
}

/** For GET /api/needs (R-1238): what is down now, as in the email: { keys, names, since }, or undefined. Never throws. */
export async function outageState(env) {
  if (!env || !env.BACKUP) return undefined;
  try {
    const parts = (await env.BACKUP.get(OUTAGE_KEY, 'json'))?.parts ?? {};
    const told = Object.fromEntries(Object.keys(PARTS).filter((k) => isRow(parts[k]) && parts[k].told).map((k) => [k, parts[k]]));
    const keys = Object.keys(told);
    return keys.length > 0 ? { keys, names: list(keys), since: new Date(first(told)).toISOString() } : undefined;
  } catch (e) {
    console.error('[outage-alarm] state not readable', e instanceof Error ? e.message : 'error');
    return undefined;
  }
}

// ------------------------------------------------------------------ one check

/** What one result does to the row of one part: { row (null = none), mail: 'down' | 'still' | 'back' | null }. PURE. */
export function partStep(row, good, now) {
  if (!row) return { row: good ? null : { last: 'b', badSince: now, goodSince: null, told: false, mailedAt: null }, mail: null };
  const last = (row.last + (good ? 'g' : 'b')).slice(-6);
  if (row.told) {
    if (!good) {
      const remind = now - row.mailedAt >= REMIND_MS;
      return { row: { ...row, last, goodSince: null, mailedAt: remind ? now : row.mailedAt }, mail: remind ? 'still' : null };
    }
    if (!row.last.endsWith('g')) return { row: { ...row, last, goodSince: now }, mail: null };
    return { row: { ...row, last: '', badSince: null, goodSince: null, told: false }, mail: 'back' };
  }
  const quiet = row.mailedAt !== null && now - row.mailedAt < QUIET_MS;
  if (good) {
    if (last.includes('b')) return { row: { ...row, last }, mail: null };
    return { row: quiet ? { ...row, last: '', badSince: null } : null, mail: null };
  }
  const trouble = row.last.endsWith('b') || last.split('b').length - 1 >= 3;
  const tell = trouble && !quiet;
  // Two good answers in a row ended the trouble before, so this one starts now.
  const same = row.last.includes('b') && !row.last.endsWith('gg');
  return {
    row: { ...row, last, badSince: same ? row.badSince : now, told: tell, mailedAt: tell ? now : row.mailedAt },
    mail: tell ? 'down' : null,
  };
}

async function askOnce(part, panel, fetchImpl, askMs) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), askMs);
  try {
    const headers = { 'User-Agent': 'mettleup-watch', ...(part.key ? { apikey: KEY } : {}) };
    const r = await fetchImpl(part.url(panel), { cache: 'no-store', headers, signal: stop.signal });
    return (part.status ?? [200]).includes(r.status) && part.ok(await r.text());
  } catch {
    return false; // quiet: the log line of the check names the part
  } finally {
    clearTimeout(timer);
  }
}

/** { site: true, panel: false, ... }: a part that fails is asked one more time, 5 seconds later. */
async function askAll(env, fetchImpl, wait, askMs) {
  const ask = async (keys) => Promise.all(keys.map(async (k) => [k, await askOnce(PARTS[k], env.PANEL_ORIGIN, fetchImpl, askMs)]));
  const good = Object.fromEntries(await ask(Object.keys(PARTS)));
  const bad = Object.keys(good).filter((k) => !good[k]);
  if (bad.length > 0) {
    await wait(AGAIN_MS);
    Object.assign(good, Object.fromEntries(await ask(bad)));
  }
  return good;
}

const isRow = (row) => Boolean(row && typeof row.last === 'string' && typeof row.told === 'boolean');
const save = (kv, parts, now) => (Object.keys(parts).length > 0 ? kv.put(OUTAGE_KEY, JSON.stringify({ checkedAt: now, parts })) : kv.delete(OUTAGE_KEY));

/** One check. Never throws. `now` in ms. */
export async function runOutageAlarm(env, { fetchImpl = fetch, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), askMs = ASK_MS } = {}) {
  if (!outageAlarmOn(env)) return;
  try {
    const good = await askAll(env, fetchImpl, wait, askMs);
    const line = `[outage-alarm] ${Object.keys(PARTS).map((k) => `${k} ${good[k] ? 'ok' : 'BAD'}`).join(', ')}`;
    if (Object.values(good).every(Boolean)) console.log(line);
    else console.warn(line);

    await sendWaitingMail(env, now); // emails of any alarm that were refused before (R-1238)
    const kv = env.BACKUP;
    const entry = await kv.get(OUTAGE_KEY, 'json');
    if (entry?.test === true) {
      await kv.delete(OUTAGE_KEY); // first, so it can go out once only
      const none = { down: {}, still: {}, back: {} };
      const two = [outageMail({ ...none, down: { site: { badSince: now } } }), outageMail({ ...none, back: { site: { badSince: now - 12 * MIN, goodSince: now } } })];
      for (const [i, m] of two.entries()) {
        // His devices get the first one only: two alerts are more calls than this minute has.
        await tellOwner(env, { ...m, subject: `TEST: ${m.subject}`, alert: TEST_WORDS }, { fetchImpl, now, quiet: i > 0 });
      }
      return;
    }
    if (entry?.checkedAt && now - entry.checkedAt < COUNT_AFTER_MS) return;

    const next = {};
    const undo = {}; // the rows when the email could not be sent
    const mail = { down: {}, still: {}, back: {}, bad: Object.keys(PARTS).filter((k) => !good[k]), open: [] };
    for (const k of Object.keys(PARTS)) {
      const before = isRow(entry?.parts?.[k]) ? entry.parts[k] : null;
      const s = partStep(before, good[k], now);
      if (s.row) next[k] = undo[k] = s.row;
      if (s.mail) {
        // Not sent: this result still counts, but nobody was told, so the next check with the same result sends it.
        undo[k] = { ...before, last: (before.last + (good[k] ? 'g' : 'b')).slice(-6), badSince: before.badSince ?? now };
        mail[s.mail][k] = s.mail === 'back' ? before : s.row;
      } else if (s.row?.told && good[k]) mail.open.push(k);
    }
    if (JSON.stringify(next) === JSON.stringify(entry?.parts ?? {})) return;
    const words = outageMail(mail); // before the write, so nothing slow stands between the write and the email
    await save(kv, next, now);
    if (!words) return;
    if (await tellOwner(env, words, { fetchImpl, now })) {
      console.log('[outage-alarm] told:', words.subject);
      return;
    }
    await wait(1100); // KV takes one write a second for one key
    await save(kv, undo, now);
  } catch (e) {
    console.error('[outage-alarm] failed', e instanceof Error ? e.message : 'error');
  }
}
