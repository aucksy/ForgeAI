// R-1416 (audit C-24, D-60): what HQ's "Needs you" says about the parts that stopped with only a hidden log line, and about the cost of the AI:
//   payCheck   the panel's 10-minute payment check had no good end for an hour, failed or not started (the panel writes it: deploy/panel/jobWatch.js)
//   aiLimit    the AI's money for this month is used up in Help, or for the trial gyms (the same file)
//   billing    HQ's own billing night did not do its work (billing.js; one small KV record for each of its two jobs, binding BACKUP)
//   aiMonth    all AI of this month together costs more than AI_MONTH_TELL_INR
// The words are in apps/hq/public/logic.js (payCheckLines and the three after it). Never throws. No member data, no key.
import { nextCleanup } from './cleanupWatch.js';
import { monthUseOrThrow as englishCost } from './english.js';
import { aiUsageByGym, assistTotal, helpTotal, monthStart } from './web.js';

const HOUR = 60 * 60 * 1000;
/** The check runs every 10 minutes: 6 of them without a good end. */
export const PAY_QUIET_MS = HOUR;
/** Two nights without a word. */
export const BILLING_QUIET_MS = 54 * HOUR;
/** HQ says so when the AI of one month costs more than this, in rupees (var AI_MONTH_TELL_INR overrides it). */
export const AI_MONTH_TELL_INR = 2000;

const why = (e) => (e instanceof Error ? e.message : 'error');
const iso = (ms) => new Date(ms).toISOString();

/** The India month of a moment, as the panel names its rows: "2026-12". PURE. */
const indiaMonth = (now) => iso(now.getTime() + 5.5 * HOUR).slice(0, 7);

/** { payCheck: { since } | null, aiLimit: { parts, since } | null }; both null when they cannot be read. */
export async function panelWatch(env, now = new Date()) {
  const none = { payCheck: null, aiLimit: null };
  if (!env.WEB) return none;
  try {
    const month = indiaMonth(now);
    const { results } = await env.WEB
      .prepare("SELECT month, failed, tokens_in, tokens_out FROM assist_usage WHERE month IN ('job:pay', ?1, ?2)")
      .bind(`limit:help:${month}`, `limit:trial:${month}`)
      .all();
    const row = (name) => results.find((r) => r.month === name);
    const pay = row('job:pay');
    // No good check yet: from the first bad one on.
    const from = pay ? Number(pay.tokens_out) || Number(pay.tokens_in) : 0;
    const parts = ['help', 'trial'].filter((p) => row(`limit:${p}:${month}`));
    return {
      payCheck: from && now.getTime() - from > PAY_QUIET_MS ? { since: iso(from) } : null,
      aiLimit: parts.length ? { parts, since: iso(Math.min(...parts.map((p) => Number(row(`limit:${p}:${month}`).tokens_in)))) } : null,
    };
  } catch (e) {
    console.error('[hq-api] needs: the panel jobs could not be read', why(e));
    return none;
  }
}

// ------------------------------------------------------------------ the billing night

/** KV: one record for each job { at, parts: { <what failed>: { nights, since } } }. They run at two times of the night, so they never share one. */
export const BILLING_KEYS = { daily: 'billing/daily', links: 'billing/links' };
/** What can stay undone, in the order of the words. */
export const BILLING_PARTS = ['plans', 'reminders', 'links'];

/** `job`: 'daily' | 'links'; `bad`: the parts that failed this night. */
export async function noteBilling(env, job, bad, now = new Date()) {
  if (!env.BACKUP) return;
  try {
    const key = BILLING_KEYS[job];
    await env.BACKUP.put(key, JSON.stringify(nextCleanup(await env.BACKUP.get(key, 'json'), bad, now)));
  } catch (e) {
    console.error('[billing-cron] record not written', why(e));
  }
}

/** For /api/needs: { failed: [part], nights, since }, { silentSince }, or null when all is well or it cannot be read. */
export async function billingAlert(env, now = new Date()) {
  if (!env.BACKUP) return null;
  try {
    const [daily, links] = await Promise.all([env.BACKUP.get(BILLING_KEYS.daily, 'json'), env.BACKUP.get(BILLING_KEYS.links, 'json')]);
    // The daily job writes every night, also with online buying off. The links job writes only with online buying on, so its silence says nothing.
    if (daily && now.getTime() - Date.parse(daily.at) > BILLING_QUIET_MS) return { silentSince: daily.at };
    const fresh = (r) => (r && now.getTime() - Date.parse(r.at) <= BILLING_QUIET_MS ? r.parts : {});
    const parts = { ...fresh(daily), ...fresh(links) };
    const failed = BILLING_PARTS.filter((p) => parts[p]);
    if (!failed.length) return null;
    const first = failed.map((p) => parts[p]).reduce((a, b) => (b.nights > a.nights ? b : a));
    return { failed, nights: first.nights, since: first.since };
  } catch (e) {
    console.error('[hq-api] needs: billing record not readable', why(e));
    return null;
  }
}

// ------------------------------------------------------------------ the AI's cost of the month

async function part(name, run) {
  try {
    return await run();
  } catch (e) {
    console.error(`[hq-api] ${name} not readable`, why(e));
    return null;
  }
}

/** Every AI cost of this month: { columns, assist, help, english }, each { calls, rupees, ... } or null when it could not be read. */
export async function aiMonthCost(env, now) {
  const from = monthStart(now);
  const [columns, assist, help, english] = await Promise.all([
    env.WEB ? part('column matching cost', async () => Object.values(await aiUsageByGym(env.WEB, from)).reduce(
      (a, g) => ({ calls: a.calls + g.calls, failed: a.failed + g.failed, rupees: a.rupees + g.rupees }), { calls: 0, failed: 0, rupees: 0 })) : null,
    env.WEB ? part('AI Assistant cost', () => assistTotal(env.WEB, from)) : null,
    env.WEB ? part('help answers cost', () => helpTotal(env.WEB, from.slice(0, 7))) : null,
    env.BACKUP ? part('English helper cost', () => englishCost(env, now)) : null,
  ]);
  return { columns, assist, help, english };
}

/** { rupees, limit } when the AI of this month costs more than the mark, else null. A part that cannot be read counts as nothing. */
export async function aiMonthAlert(env, now = new Date()) {
  const own = Number(env.AI_MONTH_TELL_INR);
  const limit = Number.isFinite(own) && own > 0 ? own : AI_MONTH_TELL_INR;
  const rupees = Object.values(await aiMonthCost(env, now)).reduce((n, c) => n + (Number(c && c.rupees) || 0), 0);
  return rupees > limit ? { rupees: Math.round(rupees), limit } : null;
}
