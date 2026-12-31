// R-519 (14 Nov 2026): the free-limit alert, "just keep it to minimum". Once a WEEK (Monday, inside the nightly
// 03:00 India-time Cron Trigger; no cron of its own) HQ asks Cloudflare how many requests ALL our Workers served on
// each of the last 7 days. The free plan stops at 100,000 a day for the whole account (resets 00:00 UTC = 05:30
// India time; past it every Worker answers error 1027). If the busiest day passed 60% (or 80%), ONE line appears on
// HQ's "Needs you" for that week. Silent otherwise. Supabase is not checked: it emails the billing address itself.
//   - the read: ONE call to Cloudflare's GraphQL Analytics API, dataset workersInvocationsAdaptive (account level,
//     every Worker together), one alias per UTC day, only sum { requests } with a datetime_geq / datetime_leq filter
//     (the fields Cloudflare's "Querying Workers Metrics with GraphQL" tutorial documents).
//   - the token: secret CF_ANALYTICS_TOKEN (Account > Account Analytics > Read, this account only); var
//     CF_ACCOUNT_ID. Either missing: one log line, nothing else.
//   - the store: KV binding BACKUP (already there), key usage/week, 21 days' expiry. No database change.
// R-1396 (28 Dec 2026, audit D-15): the week's line comes after the day is over. So every 10 minutes (every-minute trigger, the
// minutes that end in 9) the same question goes out for TODAY: at 80%, and again at 95%, the owner gets one email and one alert while there is
// still time, and one when the limit is passed (when HQ stopped before it could tell, the first look of the next day tells it). Silent
// below 80%: one call to Cloudflare, one small write an hour. No good look for 3 hours, or no key: HQ says so. The store: KV key usage/day.
// Never throws.

import { mailTime } from './alarmMail.js';
import { tellOwner } from './alarmPhones.js';
import { night } from './needsMail.js';

export const DAILY_LIMIT = 100_000;
export const LEVELS = [80, 60]; // highest first
export const CHECK_WEEKDAY = 1; // Monday, India time
export const KEY = 'usage/week';
export const KEEP_SECONDS = 21 * 24 * 60 * 60;
export const GRAPHQL_URL = 'https://api.cloudflare.com/client/v4/graphql';
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;

/** The India calendar day of a moment, YYYY-MM-DD. PURE. */
export function indiaDay(now) {
  return new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);
}

/** Is it the check day (Monday in India)? PURE. */
export function isCheckDay(now) {
  return new Date(now.getTime() + IST_MS).getUTCDay() === CHECK_WEEKDAY;
}

/**
 * The 7 whole UTC days before the current UTC day, oldest first (the limit counts UTC days). Checked every Monday
 * 03:00 India (Sunday 21:30 UTC), so each week covers Sunday to Saturday with no gap and no overlap. PURE.
 */
export function lastSevenDays(now) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: 7 }, (_, i) => new Date(today - (7 - i) * DAY_MS).toISOString().slice(0, 10));
}

/** The one GraphQL query: one alias per day, all Workers of the account together. PURE. */
export function usageQuery(accountId, days) {
  const parts = days.map((d, i) =>
    `d${i}: workersInvocationsAdaptive(limit: 1, filter: { datetime_geq: "${d}T00:00:00Z", datetime_leq: "${d}T23:59:59Z" }) { sum { requests } }`);
  return `query { viewer { accounts(filter: { accountTag: "${accountId}" }) { ${parts.join(' ')} } } }`;
}

/** Cloudflare's answer -> [{ day, requests }] or null when it is not the expected shape. PURE. */
export function readDays(body, days) {
  const acct = body && body.data && body.data.viewer && Array.isArray(body.data.viewer.accounts) ? body.data.viewer.accounts[0] : null;
  if (!acct) return null;
  return days.map((day, i) => {
    const rows = Array.isArray(acct[`d${i}`]) ? acct[`d${i}`] : [];
    const requests = rows.reduce((a, r) => a + (Number(r && r.sum && r.sum.requests) || 0), 0);
    return { day, requests };
  });
}

/** The busiest day and the alert level it reached (80, 60 or null). PURE. */
export function judge(daysUsed, limit = DAILY_LIMIT) {
  const busiest = daysUsed.reduce((a, d) => (d.requests > a.requests ? d : a), daysUsed[0] || { day: null, requests: 0 });
  const pct = Math.round((busiest.requests / limit) * 100);
  const level = LEVELS.find((l) => busiest.requests >= (limit * l) / 100) ?? null;
  return { busiest, pct, level };
}

/**
 * What /api/needs shows: today's alert (R-1396), else { blind, since } when HQ cannot see today's count, else the alert of the last
 * weekly check while it is less than 7 days old. Else null.
 */
export async function usageAlert(env, now = new Date()) {
  const [last, today] = await Promise.all([lastCheck(env), dayEntry(env)]);
  if (today && today.level && today.day === utcDay(now)) return { level: today.level, pct: today.pct, requests: today.requests, day: today.day, limit: DAILY_LIMIT };
  const blind = blindOf(env, today, now);
  if (blind) return blind;
  if (!last || !last.level) return null;
  if (now.getTime() - Date.parse(last.at || '') > 7 * DAY_MS) return null;
  return { level: last.level, pct: last.pct, requests: last.requests, day: last.day, limit: last.limit || DAILY_LIMIT };
}

/** The last weekly check as stored (for the System page), or null. */
export async function lastCheck(env) {
  if (!env.BACKUP) return null;
  try {
    return await env.BACKUP.get(KEY, 'json');
  } catch (e) {
    console.error('[usage] last check not readable', e instanceof Error ? e.message : 'error');
    return null;
  }
}

/** The key and the account for Cloudflare's analytics, or null when one is not set. PURE. */
function keysOf(env) {
  const token = String(env.CF_ANALYTICS_TOKEN || '').trim();
  const account = String(env.CF_ACCOUNT_ID || '').trim().toLowerCase();
  return token && /^[0-9a-f]{32}$/.test(account) ? { token, account } : null;
}

/** The one call to Cloudflare -> { used: [{ day, requests }] } | { error }. Never throws. */
async function askCloudflare({ token, account }, days, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(GRAPHQL_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: usageQuery(account, days) }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.error('[usage] Cloudflare analytics not reachable', e instanceof Error ? e.message : 'error');
    return { error: 'unreachable' };
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok || !body || (Array.isArray(body.errors) && body.errors.length)) {
    const why = body && Array.isArray(body.errors) && body.errors[0] ? String(body.errors[0].message || '').slice(0, 200) : '';
    console.error('[usage] Cloudflare analytics refused', res.status, why);
    return { error: `status ${res.status}` };
  }
  const used = readDays(body, days);
  if (!used) {
    console.error('[usage] Cloudflare analytics answer not understood (no account in it)');
    return { error: 'shape' };
  }
  return { used };
}

/**
 * The weekly check. -> { skipped } | { error } | { week, level, pct, requests, day }. Never throws.
 * deps: { fetchImpl, now }.
 */
export async function runUsageWeekly(env, { fetchImpl = fetch, now = new Date() } = {}) {
  try {
    if (!isCheckDay(now)) return { skipped: 'not-today' };
    const week = indiaDay(now);
    const keys = keysOf(env);
    if (!keys) {
      console.log('[usage] free-limit check skipped: CF_ANALYTICS_TOKEN or CF_ACCOUNT_ID is not set');
      return { skipped: 'not-set-up' };
    }
    const before = await lastCheck(env);
    if (before && before.week === week) return { skipped: 'done-this-week' };

    const days = lastSevenDays(now);
    const { used, error } = await askCloudflare(keys, days, fetchImpl);
    if (error) return { error };
    const { busiest, pct, level } = judge(used);
    const out = { week, at: now.toISOString(), level, pct, requests: busiest.requests, day: busiest.day, limit: DAILY_LIMIT, days: used };
    if (env.BACKUP) {
      try {
        await env.BACKUP.put(KEY, JSON.stringify(out), { expirationTtl: KEEP_SECONDS });
      } catch (e) {
        console.error('[usage] check not stored', e instanceof Error ? e.message : 'error');
      }
    }
    if (level) console.warn('[usage] free limit: busiest day', busiest.day, busiest.requests, `(${pct}%) passed ${level}%`);
    else console.log('[usage] free limit fine: busiest day', busiest.day, busiest.requests, `(${pct}%)`);
    return { week, level, pct, requests: busiest.requests, day: busiest.day };
  } catch (e) {
    console.error('[usage] free-limit check failed', e instanceof Error ? e.message : 'error');
    return { error: 'failed' };
  }
}

// ------------------------------------------------------------------ R-1396: today, while there is still time

export const DAY_KEY = 'usage/day';
export const DAY_LEVELS = [100, 95, 80]; // highest first
/** The call to Cloudflare. An alarm needs ALARM_CALLS (worker.js) too. */
export const DAY_CALLS = 1;
/** No good look for this long: HQ says so (a wrong or ended key must not look like a quiet day). */
export const BLIND_AFTER_MS = 3 * 60 * 60 * 1000;
const STORE_EVERY_MS = 55 * 60 * 1000;

/** The UTC day of a moment, YYYY-MM-DD: the limit counts these days, and starts again at 05:30 India time. PURE. */
export function utcDay(now) {
  return new Date(now).toISOString().slice(0, 10);
}

/** Every 10 minutes, at the minutes that end in 9 (the other jobs use 1, 3, 5, 7 and 8). PURE. */
export function dayLimitDue(nowMs) {
  return new Date(nowMs).getUTCMinutes() % 10 === 9;
}

/** Can this run at all? PURE. */
export function dayLimitOn(env) {
  return Boolean(env && env.BACKUP && keysOf(env));
}

/** The entry as stored, or null. */
async function dayEntry(env) {
  if (!env.BACKUP) return null;
  try {
    return await env.BACKUP.get(DAY_KEY, 'json');
  } catch (e) {
    console.error('[usage] today not readable', e instanceof Error ? e.message : 'error');
    return null;
  }
}

/** Does HQ see today's count at all? { blind, since } (`since` null: the key is missing), or null when all is well. PURE. */
function blindOf(env, entry, now) {
  if (!env.BACKUP) return null;
  if (!keysOf(env)) return { blind: true, since: null };
  const good = entry && (entry.at || entry.firstTryAt);
  return good && now.getTime() - Date.parse(good) > BLIND_AFTER_MS ? { blind: true, since: good } : null;
}

/** For the System page: { requests, pct, at, limit } of today, or { blind, since }, or null before the first look of the day. */
export async function usageToday(env, now = new Date()) {
  const e = await dayEntry(env);
  const blind = blindOf(env, e, now);
  if (blind) return blind;
  return e && e.day === utcDay(now) ? { requests: e.requests, pct: e.pct, at: e.at, limit: DAILY_LIMIT } : null;
}

/** The email and the alert of one level. `ended`: the day is over, and it passed the limit. PURE. */
export function dayLimitMail(requests, { now, limit = DAILY_LIMIT, ended = false }) {
  const n = (v) => Math.round(v).toLocaleString('en-IN');
  const count = `${n(requests)} of the ${n(limit)} free requests for one day`;
  const lift = [
    'Only you can lift the limit. Open dash.cloudflare.com with the Cloudflare account that has mettleup.fit (not the simpleapps108 one), then Workers & Pages, then Plans. The paid plan is $5 a month.',
    'To find what makes so many requests, tell Claude: day limit.',
  ];
  if (ended) {
    return {
      subject: 'MettleUp went over its free limit yesterday',
      text: [
        `In the 24 hours before 5:30 am today, our website, the gym panel, HQ and the app used ${count} at Cloudflare.`,
        'From the moment we passed the limit until 5:30 am, the website and HQ did not open, nobody could join a gym or verify a number, and the gym panel may not have opened. Now the count is new, and all works again.',
        ...lift,
      ].join(' '),
      alert: `Over the free limit yesterday: ${n(requests)} of ${n(limit)} requests.`,
    };
  }
  const over = requests >= limit;
  return {
    subject: over ? 'MettleUp is over its free limit for today' : 'MettleUp is near its free limit for today',
    text: [
      `${mailTime(now)}: our website, the gym panel, HQ and the app have used ${count} at Cloudflare.`,
      over
        ? 'Until 5:30 am the website and HQ do not open, nobody can join a gym or verify a number, and the gym panel may not open. Then the count starts again.'
        : 'The count starts again at 5:30 am. If we reach the limit before that, the website and HQ do not open, nobody can join a gym or verify a number, and the gym panel may not open.',
      ...lift,
    ].join(' '),
    alert: `${over ? 'Over' : 'Near'} the free limit for today: ${n(requests)} of ${n(limit)} requests.`,
  };
}

/** One look at today. Tells the owner at most once for each level and day. Never throws. `now` in ms. */
export async function runDayLimit(env, { fetchImpl = fetch, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (!dayLimitOn(env)) return { skipped: 'not-set-up' };
  const put = (e) => env.BACKUP.put(DAY_KEY, JSON.stringify(e), { expirationTtl: 30 * 24 * 60 * 60 });
  /** Written first, then sent: when KV refuses there is no email, else it would go out at each look. */
  const tell = async (entry, level, mail, quiet) => {
    await put({ ...entry, told: level });
    if (await tellOwner(env, mail, { fetchImpl, now, quiet })) {
      console.warn('[usage] told:', entry.day, entry.requests, `(${entry.pct}%)`);
      return true;
    }
    // Not sent: the next look tries again. KV takes one write a second for one key; a write that fails is tried once more.
    for (let i = 0; i < 2; i += 1) {
      await wait(1100);
      try {
        await put(entry);
        break;
      } catch (e) {
        if (i) throw e;
      }
    }
    return false;
  };
  try {
    const day = utcDay(now);
    const at = new Date(now).toISOString();
    const before = await env.BACKUP.get(DAY_KEY, 'json');
    // The first look of a day asks for the day before too: when the limit was passed fast, HQ stopped before it could tell.
    const first = !before || before.day !== day;
    const days = first ? [utcDay(now - DAY_MS), day] : [day];
    const { used, error } = await askCloudflare(keysOf(env), days, fetchImpl);
    // HQ itself runs each minute, so 0 is never the true count: the answer had no rows.
    const { requests } = used ? used[used.length - 1] : { requests: 0 };
    if (error || (!requests && !(first && used[0].requests >= DAILY_LIMIT))) {
      if (!error) console.error('[usage] Cloudflare analytics gave no count for today');
      if (!before) await put({ firstTryAt: at }); // from here HQ counts the hours without a good look
      return { error: error || 'empty' };
    }
    const pctOf = (v) => Math.round((v / DAILY_LIMIT) * 100);
    if (first && used[0].requests >= DAILY_LIMIT) {
      const y = used[0];
      const known = before && before.day === y.day ? Number(before.told) || 0 : 0;
      if (known < 100) {
        const entry = { day: y.day, level: 100, told: known, pct: pctOf(y.requests), requests: y.requests, at };
        // Today's own count is for the next look.
        return { level: 100, pct: entry.pct, told: await tell(entry, 100, dayLimitMail(y.requests, { now, ended: true }), night(now)) };
      }
    }
    if (!requests) return { error: 'empty' };
    const pct = pctOf(requests);
    const level = DAY_LEVELS.find((l) => requests >= (DAILY_LIMIT * l) / 100) ?? null;
    const known = first ? 0 : Number(before.told) || 0;
    const entry = { day, level, told: known, pct, requests, at };
    // At night nobody can do much about 80%: the email alone, no sound.
    if (level && level > known) return { level, pct, told: await tell(entry, level, dayLimitMail(requests, { now }), level === 80 && night(now)) };
    // Below 80% one write an hour is enough; from 80% on, HQ shows the newest count.
    if (level || first || !(now - Date.parse(before.at) < STORE_EVERY_MS)) await put(entry);
    return { level, pct, told: false };
  } catch (e) {
    console.error('[usage] today not checked', e instanceof Error ? e.message : 'error');
    return { error: 'failed' };
  }
}
