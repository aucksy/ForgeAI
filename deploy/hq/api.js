// MettleUp HQ's JSON API (/api/*), for the HQ page only. Every call here has already passed the
// sign-in check in worker.js (a verified email on the allow-list), and every POST came from HQ's own
// page (same-origin check in worker.js). Every gym server call goes through the hq_* functions, which
// write the audit log themselves; anything done in Cloudflare's database (feedback, leads, AI limits)
// is written to the same audit log first, with hq_log; when the change is then not saved, a second line says so (R-1249).
// Answers: 200 JSON, or { error: CODE } with 400 (refused), 401 (FRESH: sign in again), 404, 503.

import { addPhone, forgetPhones, readPhone, sendTest } from './alarmPhones.js';
import { addAppPhone, appPhoneState, forgetAppPhone, newestAppMessages, testAppPhone } from './appPhone.js';
import { isFresh, SESSION_COOKIE, signOutEverywhere } from './auth.js';
import { DbError, rpc } from './db.js';
import { releases, removeFiles } from './outside.js';
import { fcmHelpReplyMessage, sendOne } from './push.js';
import { keyOn as englishKeyOn, monthUse as englishMonth, monthUseOrThrow as englishCost, rewrite as englishRewrite } from './english.js';
import { newGymsToCheck } from '../../apps/hq/public/logic.js';
import { cleanMobile } from '../../packages/theme/src/indianMobile.ts';
import { lastCheck as usageLastCheck, usageAlert, usageToday } from './usage.js';
import { backupAlert } from './backupWatch.js';
import { readLogState } from './readLogAlert.js';
import { aiState } from './aiAlarm.js';
import { whatsappState } from './whatsappAlarm.js';
import { outageState } from './outageAlarm.js';
import { roomAlert, roomRecord } from './room.js';
import { pushDown } from './pushHealth.js';
import { cleanupAlert } from './cleanupWatch.js';
import {
  AI_LIMIT_MAX,
  aiLimits,
  aiUsageByGym,
  aiUsageDays,
  addMessage,
  assistTotal,
  assistUsage,
  assistLimit,
  assistNormal,
  ASSIST_LIMIT_MAX,
  checkMessage,
  claimPushTo,
  cleanReply,
  deleteMail,
  deleteGymRows,
  deleteRequestsInFeedback,
  FEEDBACK_STATUS,
  getHelpQuestion,
  helpTotal,
  getLead,
  gymsWithRows,
  indiaDay,
  LEAD_STATUS,
  listFeedback,
  MAIL_LIST,
  listLeads,
  listMessages,
  MADE_NOTE,
  monthStart,
  newFeedbackByGym,
  putBackPushTo,
  removeMessage,
  saveReply,
  setAiLimit,
  setAssistLimit,
  setFeedbackStatus,
  setLeadStatus,
  webNeeds,
  webTotals,
} from './web.js';

export const NORMAL_AI_LIMIT = 20; // deploy/panel/aiMatch.js PER_GYM_PER_DAY
const MAX_BODY = 20_000;
/** R-1249: the reason on a "Not saved" line of the Log, as the owner reads it. */
const NOT_SAVED_WHY = Object.freeze({
  gone: 'It is not there any more, or it changed at the same moment',
  refused: 'The push service did not take the phone',
  fault: 'The database gave no good answer',
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

const refuse = (code, status = 400) => json(status, { error: code });

async function readBody(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return null;
  const raw = await request.text();
  if (raw.length > MAX_BODY) return null;
  try {
    const v = JSON.parse(raw || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null; // quiet: answered as BAD_REQUEST by the caller
  }
}

const isUuid = (v) => typeof v === 'string' && UUID.test(v);
const text = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
/** An ISO moment from the page, as ISO again; null when missing or not a date. */
const moment = (v) => (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
/**
 * R-1394 (owner, 28 Dec 2026): what a gym takes from its members is the gym's own business, so its month sums stop here
 * and never reach the page. Every answer of the database for the page passes here: the list, one gym, and what a change
 * of its status, trial or plan gives back. Money paid to MettleUp is another list (GET /api/payments).
 */
function noGymMoney(answer) {
  if (Array.isArray(answer)) return answer.map(noGymMoney);
  if (!answer || typeof answer !== 'object') return answer;
  const { moneyThisMonthP: _now, moneyLastMonthP: _before, ...rest } = answer;
  return rest;
}
/** The gym row came from a database with 0030 (free trial and plan). Before it, the page says so. */
const plansReady = (g) => Boolean(g) && typeof g === 'object' && Object.prototype.hasOwnProperty.call(g, 'trialEndsAt');
// F201: HQ sets Starter or Pro only. The retired 'ai' pack stays valid in the database for old rows, never set anew.
const PLANS = ['starter', 'pro'];
const PAY_STATUSES = ['pending', 'confirmed', 'rejected', 'all'];
const CHECK_LISTS = ['open', 'done', 'all'];
const CHECK_HOWS = ['refunded', 'applied_by_hand'];

/** A 0064 call; before 0064 is applied the page gets CHECKS_NOT_READY. */
async function checksDb(run, env) {
  // Off while var BILLING is not set (0063/0064 are applied only when online buying is switched on): the
  // page is told "not ready" without calling a database function that may not exist yet.
  if (!checksOn(env)) throw new DbError('CHECKS_NOT_READY', 503);
  try {
    return await run();
  } catch (e) {
    if (e instanceof DbError && e.code === 'NOT_READY') throw new DbError('CHECKS_NOT_READY', 503);
    throw e;
  }
}

/** Online payments to check (0064) are asked for only while online buying is set up (var BILLING). */
function checksOn(env) {
  return Boolean(env && String(env.BILLING || '').trim());
}

/** A 0060 call; before 0060 is applied the page gets PAY_NOT_READY ("needs the database update"). */
async function payDb(run) {
  try {
    return await run();
  } catch (e) {
    if (e instanceof DbError && e.code === 'NOT_READY') throw new DbError('PAY_NOT_READY', 503);
    throw e;
  }
}
const BILLINGS = ['monthly', 'yearly', 'lifetime'];

/**
 * #41 (0031): every gym group with its branches. Null on a server without 0031 (the page then shows
 * no groups); any other failure is thrown like every other read.
 */
async function groupsPart(db) {
  try {
    const groups = await db('hq_groups', {});
    return Array.isArray(groups) ? groups : [];
  } catch (e) {
    if (e instanceof DbError && e.code === 'NOT_READY') return null;
    throw e;
  }
}

/** F201: the most credits HQ adds (or takes back) in one go (the database allows the same). */
export const AI_CREDITS_MAX = 5000;

/** F201 (0071): a gym's AI credits for its HQ page; null before 0071 is applied or when it cannot be read. */
async function creditsPart(db, gymId) {
  try {
    return await db('hq_ai_wallet', { p_gym: gymId });
  } catch (e) {
    if (!(e instanceof DbError && e.code === 'NOT_READY')) console.error('[hq-api] AI credits not readable', e instanceof Error ? e.message : 'error');
    return null;
  }
}

/**
 * R-563 (0090, NOT LIVE): one gym's web page switch, as HQ sees it: {pageOn, slug, published, hiddenByHq}. null before
 * 0090 is applied (the card then says the database update waits for his yes) or on a failure.
 */
async function webPagePart(db, gymId) {
  try {
    return await db('hq_web_page', { p_gym: gymId });
  } catch (e) {
    if (!(e instanceof DbError && e.code === 'NOT_READY')) console.error('[hq-api] web page switch not readable', e instanceof Error ? e.message : 'error');
    return null;
  }
}

/**
 * R-563: are gym web pages switched on for every gym (the panel Worker's GYM_PAGES, said at its GET /api/switches)?
 * true / false, or null when it could not be asked (no PANEL_ORIGIN var, no answer in 4 seconds, a strange answer).
 */
export async function pagesLivePart(env, fetchImpl = fetch) {
  const origin = String(env?.PANEL_ORIGIN ?? '');
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin)) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 4000);
  try {
    const r = await fetchImpl(`${origin}/api/switches`, { cache: 'no-store', signal: stop.signal });
    const j = r.ok ? await r.json() : null;
    return j && typeof j.gymPages === 'boolean' ? j.gymPages : null;
  } catch (e) {
    console.warn('[hq-api] the panel switches could not be read', e instanceof Error ? e.message : 'error');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** One delete request by its id, or null. */
const requestOf = async (db, id) => {
  const all = await db('hq_delete_requests', {});
  return (Array.isArray(all) ? all : []).find((r) => r.requestId === id) ?? null;
};
/** The gym in a line of the Log: its row is gone, so the Log cannot look the name up. PURE. */
const gymWords = (g) => (g && g.gymName ? `${g.gymName} (${g.joinCode})` : null);
/** A delete request of a whole gym that is done, and the gym is not there any more (0027, _hq_request_json). PURE. */
const gymIsGone = (r) => Boolean(r) && r.kind === 'gym' && Boolean(r.doneAt) && !r.cancelledAt && r.gymExists === false && isUuid(r.gymId);

/** The D1 part of a page; null (and a log line) when Cloudflare's database could not be read. */
async function webPart(what, fn) {
  try {
    return await fn();
  } catch (e) {
    console.error(`[hq-api] ${what} not readable`, e instanceof Error ? e.message : 'error');
    return null;
  }
}

// How HQ made sure that it is the owner: a call to the saved number, or a video call.
const HOW_SURE = ['call', 'video'];

/**
 * handleApi(request, env, who, { fetchImpl, now, clientIp }) -> Response.
 * who = { email, authAt } (verified in worker.js).
 */
export async function handleApi(request, env, who, deps = {}) {
  const url = new URL(request.url);
  const now = deps.now || new Date();
  const fetchImpl = deps.fetchImpl || fetch;
  const ctx = { fetchImpl, clientIp: deps.clientIp || '' };
  const db = async (fn, args) => noGymMoney(await rpc(env, fn, { p_actor: who.email, ...args }, ctx));
  // R-1402 (0239): the three calls of the Gym feed take no p_actor; the answer to a report writes its own line in the Log.
  const feedDb = async (fn, args) => {
    try {
      return await rpc(env, fn, args, ctx);
    } catch (e) {
      throw e instanceof DbError && e.code === 'NOT_READY' ? new DbError('FEED_NOT_READY', e.status) : e;
    }
  };
  const log = (action, gym = null, reason = null, detail = {}) =>
    rpc(env, 'hq_log', { p_actor: who.email, p_action: action, p_gym: gym, p_reason: reason, p_detail: detail }, ctx);
  const secondLine = async (action, gym, reason, detail) => {
    try {
      await log(action, gym, reason, detail);
    } catch (e) {
      console.error(`[hq-api] the Log has no line "${action}" (id ${detail?.id ?? 'none'})`, e instanceof Error ? e.message : 'error');
    }
  };
  // R-1249 (C-75): a change in Cloudflare's database. The line first, so no change is ever made without one (the log down =
  // nothing changes); when the change is then not saved, a second line "<action>_not_saved" says so. `save` answers false
  // or null when nothing was saved.
  const loggedChange = async (action, gym, reason, detail, save, no = NOT_SAVED_WHY.gone) => {
    await log(action, gym, reason, detail);
    const notSaved = (why) => secondLine(`${action}_not_saved`, gym, why, detail);
    let done;
    try {
      done = await save();
    } catch (e) {
      await notSaved(NOT_SAVED_WHY.fault);
      throw e;
    }
    if (done === false || done === null) await notSaved(no);
    return done;
  };
  const route = `${request.method} ${url.pathname}`;
  const q = url.searchParams;

  try {
    // ------------------------------------------------------------------ reads
    if (route === 'GET /api/me') {
      const nowSec = Math.floor(now.getTime() / 1000);
      return json(200, { email: who.email, mode: env.AUTH_MODE === 'access' ? 'access' : 'google', fresh: isFresh(who, nowSec) });
    }

    if (route === 'GET /api/gyms') {
      const gyms = await db('hq_gyms', {});
      const groups = await groupsPart(db);
      const web = env.WEB;
      const ai = web ? await webPart('ai usage', () => aiUsageByGym(web, monthStart(now))) : null;
      const today = web ? await webPart('ai usage today', () => aiUsageByGym(web, indiaDay(now))) : null;
      const limits = web ? await webPart('ai limits', () => aiLimits(web)) : null;
      const fb = web ? await webPart('feedback counts', () => newFeedbackByGym(web)) : null;
      const out = (Array.isArray(gyms) ? gyms : []).map((g) => ({
        ...g,
        aiThisMonth: ai ? ai[g.gymId] || { calls: 0, failed: 0, rupees: 0 } : null,
        aiToday: today ? (today[g.gymId]?.calls ?? 0) : null,
        aiLimit: limits ? (limits[g.gymId] ?? NORMAL_AI_LIMIT) : null,
        newFeedback: fb ? fb[g.joinCode] || 0 : null,
      }));
      // plansReady: false until 0030 is applied (the page then shows "needs the database update").
      return json(200, { gyms: out, groups, webOk: Boolean(ai && limits && fb), today: indiaDay(now), plansReady: out.some(plansReady) });
    }

    if (route === 'GET /api/gym') {
      const id = q.get('id');
      if (!isUuid(id)) return refuse('BAD_REQUEST');
      const gym = await db('hq_gym', { p_gym: id });
      const web = env.WEB;
      const days = web ? await webPart('ai days', () => aiUsageDays(web, id, indiaDay(now, 30))) : null;
      const limits = web ? await webPart('ai limits', () => aiLimits(web)) : null;
      // F201 (0071): the gym's AI credits and this month's assistant use. null before 0071 / on a failure.
      const aiCredits = await creditsPart(db, id);
      const assistMonth = web ? await webPart('assistant use', () => assistUsage(web, id, monthStart(now))) : null;
      // R-467: the gym's own AI Assistant numbers a day (null in it = the normal one, assistNormal); null before panel D1 0015.
      const assistOwn = web ? await webPart('assistant limit', () => assistLimit(web, id)) : null;
      // R-563: the gym's web page switch (0090) and whether gym web pages are open at all (the panel's GYM_PAGES).
      const [webPage, pagesLive] = await Promise.all([webPagePart(db, id), pagesLivePart(env, fetchImpl)]);
      return json(200, { gym, aiDays: days, aiLimit: limits ? (limits[id] ?? NORMAL_AI_LIMIT) : null, normalAiLimit: NORMAL_AI_LIMIT, plansReady: plansReady(gym), aiCredits, assistMonth, assistOwn, assistNormal: assistNormal(gym, now), webPage, pagesLive });
    }

    if (route === 'GET /api/system') {
      const sys = await db('hq_system', {});
      const web = env.WEB ? await webPart('totals', () => webTotals(env.WEB, now)) : null;
      // R-1236: every AI cost of the month, not only the column matching.
      const from = monthStart(now);
      const aiCost = {
        columns: web ? web.aiThisMonth : null,
        assist: env.WEB ? await webPart('AI Assistant cost', () => assistTotal(env.WEB, from)) : null,
        help: env.WEB ? await webPart('help answers cost', () => helpTotal(env.WEB, from.slice(0, 7))) : null,
        english: env.BACKUP ? await webPart('English helper cost', () => englishCost(env, now)) : null,
      };
      const rel = await releases(env, { fetchImpl, nowMs: now.getTime() });
      // R-519: the last weekly Cloudflare free-limit check (usage.js), or null before the first one.
      const usage = await usageLastCheck(env);
      // R-1396: today's count so far, or { blind, since } when HQ cannot read it.
      const today = await usageToday(env, now);
      // R-1187 HQ: storage line: the last hourly check (room.js), or null before the first one.
      const room = await roomRecord(env);
      // R-1405 (0228): the places of MettleUp Plus for life, totals only; null when they could not be read.
      const plusLife = await webPart('Plus for life', () => rpc(env, 'hq_plus_life', {}, ctx));
      return json(200, { system: sys, web, releases: rel, usage, usageToday: today, room, aiCost, plusLife });
    }

    if (route === 'GET /api/feedback') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      await log('view_feedback');
      // R-1196: up to 600 emails can wait. One more is asked for than shown, so the page can say that some are missing.
      const mail = q.get('status') === 'mail';
      const rows = await listFeedback(env.WEB, { status: q.get('status'), limit: mail ? MAIL_LIST + 1 : 200 });
      return json(200, mail ? { rows: rows.slice(0, MAIL_LIST), more: rows.length > MAIL_LIST } : { rows });
    }

    // R-319 item 8: HQ's "Needs you" (the page asks every minute). Counts only; a part that cannot be
    // read is null. Not written to the audit log: it opens no gym and no message.
    if (route === 'GET /api/needs') {
      const web = env.WEB ? await webPart('needs', () => webNeeds(env.WEB)) : null;
      let gymsNew = null;
      try {
        const gyms = await db('hq_gyms', {});
        gymsNew = newGymsToCheck(Array.isArray(gyms) ? gyms : [], now.getTime()).length;
      } catch (e) {
        console.error('[hq-api] needs: gyms not readable', e instanceof Error ? e.message : 'error');
      }
      // T79 (0060): payments waiting to be confirmed (a count only; null before 0060 or on a failure).
      let paymentsWaiting = null;
      try {
        const n = await db('hq_mettleup_payments_waiting', {});
        paymentsWaiting = typeof n === 'number' ? n : null;
      } catch (e) {
        if (!(e instanceof DbError && e.code === 'NOT_READY')) console.error('[hq-api] needs: payments not readable', e instanceof Error ? e.message : 'error');
      }
      // 0064: online payments taken but not applied (a count only; null while switched off, before 0064 or
      // on a failure). Switched off (no var BILLING): the database is not asked.
      let paymentsToCheck = null;
      if (checksOn(env)) {
        try {
          const n = await db('hq_billing_checks_waiting', {});
          paymentsToCheck = typeof n === 'number' ? n : null;
        } catch (e) {
          if (!(e instanceof DbError && e.code === 'NOT_READY')) console.error('[hq-api] needs: payments to check not readable', e instanceof Error ? e.message : 'error');
        }
      }
      // R-1402 (0239): reports in the Gym feed that nobody has answered { open, oldest }; null before 0239 or on a failure.
      let feedReports = null;
      try {
        const f = await feedDb('hq_feed_reports', { p_all: false });
        feedReports = Number.isInteger(f?.open) ? { open: f.open, oldest: f.oldest ?? null } : null;
      } catch (e) {
        if (!(e instanceof DbError && e.code === 'FEED_NOT_READY')) console.error('[hq-api] needs: feed reports not readable', e instanceof Error ? e.message : 'error');
      }
      return json(200, {
        callsWaiting: web ? web.callsWaiting : null,
        mailsWaiting: web ? web.mailsWaiting : null,
        mailsQuiet: web ? web.mailsQuiet : null,
        mailFull: web ? web.mailFull : null,
        leadsNew: web ? web.leadsNew : null,
        feedbackNew: web ? web.feedbackNew : null,
        helpNeedsReply: web ? web.helpNeedsReply : null,
        gymsNew,
        paymentsWaiting,
        paymentsToCheck,
        feedReports,
        // R-519, R-1396: today's or the week's Cloudflare free-limit alert (usage.js): { level, pct, requests, day, limit } or { blind, since }; left out
        // of the answer when there is none.
        usageAlert: (await usageAlert(env, now)) || undefined,
        // R-844: the nightly backup's one line (backupWatch.js): { kind, level?, pct?, limit?, daysLate?, lastDay?, day? };
        // left out when nothing needs doing.
        backupAlert: (await backupAlert(env, now)) || undefined,
        // R-601: the direct-read record (readLogAlert.js): { on:false } or { on, failing, failingSince, why, keyEnds,
        // renewNow }. HQ shows a red line, the key reminder, or a grey "off" line.
        readLog: await readLogState(env, now),
        // R-1238: what the outage alarm told and is not back yet (outageAlarm.js): { keys, names, since }; left out when all works.
        outage: await outageState(env),
        // F551: does WhatsApp work (whatsappAlarm.js): { on:false } or { on, down, replies, since }; left out when it
        // cannot be read. HQ shows a red line, or a grey "switched off" line.
        whatsapp: await whatsappState(env),
        // R-1263: the AI service stopped { why, since } (aiAlarm.js); left out when it works.
        ai: await aiState(env),
        // R-1187 HQ: storage line (room.js): the list of lines { kind, space, level, pct, mb, limitMb, since }, or
        // [{ kind: 'unreadable' }]; left out when there is none.
        room: (await roomAlert(env, now)) || undefined,
        // R-1234: jobs that failed on the gym server { day, last, week } (room.js), and pop-ups that do not leave { since, why }
        // (pushHealth.js); left out when there is nothing.
        faults: (await roomRecord(env))?.faults || undefined,
        pushDown: (await pushDown(env)) || undefined,
        // R-1236: the clean-up of old records failed two nights in a row or more { failed, nights, since }, or did not come to its end { silentSince } (cleanupWatch.js).
        cleanup: (await cleanupAlert(env, now)) || undefined,
      });
    }

    // T79 (0060): what gym owners say they paid MettleUp (UPI / bank transfer), to confirm or not.
    if (route === 'GET /api/payments') {
      const status = PAY_STATUSES.includes(q.get('status')) ? q.get('status') : 'pending';
      return json(200, { status, rows: await payDb(() => db('hq_mettleup_payments', { p_status: status })) });
    }

    // 0064: online payments the company took that did not become a plan (wrong amount, the gym changed).
    if (route === 'GET /api/billing-checks') {
      const which = CHECK_LISTS.includes(q.get('which')) ? q.get('which') : 'open';
      return json(200, { which, rows: await checksDb(() => db('hq_billing_checks', { p_which: which }), env) });
    }

    // T79: MettleUp's own payment details (UPI ID, bank account), shown to gym owners on Pay MettleUp.
    if (route === 'GET /api/pay-details') {
      return json(200, await payDb(() => db('hq_payment_details', {})));
    }

    // The English helper's state for the reply boxes (english.js): is the Gemini key there, and this month's
    // rough cost. Never the key itself. Not written to the audit log: it opens nothing.
    if (route === 'GET /api/english') {
      const on = englishKeyOn(env);
      return json(200, { keyOn: on, month: on ? await englishMonth(env, now) : null });
    }

    if (route === 'GET /api/leads') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      await log('view_leads');
      return json(200, { rows: await listLeads(env.WEB) });
    }

    // R-1402: the reports of the Gym feed, the open ones first. A look is in the Log, as for every other list with people in it.
    if (route === 'GET /api/feed-reports') {
      const list = await feedDb('hq_feed_reports', { p_all: true });
      await log('view_feed_reports');
      return json(200, list);
    }

    if (route === 'GET /api/feed-photo') {
      const id = Number(q.get('report'));
      if (!Number.isSafeInteger(id) || id < 1) return refuse('BAD_REQUEST');
      return json(200, await feedDb('hq_feed_photo', { p_report: id }));
    }

    if (route === 'GET /api/messages') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      try {
        return json(200, { rows: await listMessages(env.WEB) });
      } catch (e) {
        // The table comes with deploy/panel/migrations/0006 (R-243): the page says it is not switched on.
        console.warn('[hq-api] messages not readable', e instanceof Error ? e.message : 'error');
        return refuse('MSG_NOT_READY', 503);
      }
    }

    if (route === 'GET /api/audit') {
      const before = q.get('before');
      const gym = q.get('gym');
      return json(200, {
        rows: await db('hq_audit_list', {
          p_before: before && /^\d{1,15}$/.test(before) ? Number(before) : null,
          p_gym: isUuid(gym) ? gym : null,
          p_limit: 100,
        }),
      });
    }

    if (route === 'GET /api/delete-requests') {
      const requests = await db('hq_delete_requests', {});
      const fromApp = env.WEB ? await webPart('delete requests in feedback', () => deleteRequestsInFeedback(env.WEB)) : null;
      const known = new Set((Array.isArray(requests) ? requests : []).filter((r) => r.source === 'admin_app').map((r) => r.sourceRef));
      // R-1254: the deletes whose part in the web database is not finished (ids of the requests); null = could not look.
      const gone = (Array.isArray(requests) ? requests : []).filter(gymIsGone);
      const left = env.WEB ? await webPart('web part of gym deletes', () => gymsWithRows(env.WEB, gone)) : null;
      return json(200, {
        requests,
        waiting: fromApp ? fromApp.filter((f) => !known.has(`fb-${f.feedbackId}`)) : null,
        webLeft: left ? gone.filter((r) => left.includes(r.gymId)).map((r) => r.requestId) : null,
      });
    }

    if (route === 'GET /api/gym/access-log') {
      const id = q.get('id');
      const before = q.get('before');
      if (!isUuid(id)) return refuse('BAD_REQUEST');
      // { rows, counts7Days, detailed }: names, devices and addresses only inside open support access (0028).
      return json(200, await db('hq_access_log', { p_gym: id, p_before: before && /^\d{1,15}$/.test(before) ? Number(before) : null }));
    }

    if (route === 'GET /api/access/records') {
      const id = q.get('id');
      const kind = q.get('kind');
      const offset = Number(q.get('offset') || 0);
      if (!isUuid(id) || !['member', 'plan', 'membership', 'payment', 'visit', 'order', 'staff'].includes(kind)) return refuse('BAD_REQUEST');
      return json(200, await db('hq_gym_records', { p_gym: id, p_kind: kind, p_offset: Number.isInteger(offset) && offset >= 0 ? offset : 0 }));
    }

    // R-1245: does the owner's phone get the alarms through the MettleUp app?
    if (route === 'GET /api/app-phone') {
      if (!env.BACKUP) return refuse('NOT_SET_UP', 503);
      return json(200, await appPhoneState(env));
    }

    if (request.method !== 'POST') return refuse('NOT_FOUND', 404);

    // ------------------------------------------------------------------ actions
    const b = await readBody(request);
    if (!b) return refuse('BAD_REQUEST');

    // R-1238: this browser gets the alarms too, also when HQ is closed.
    if (route === 'POST /api/alarm-phone') {
      const phone = readPhone(b);
      if (!phone) return refuse('BAD_REQUEST');
      if (!env.BACKUP) return refuse('NOT_SET_UP', 503);
      const was = readPhone({ ...phone, endpoint: b.was })?.endpoint ?? null; // the address that this browser had before
      const logged = async (change) => {
        let out;
        await loggedChange('alarm_phone_on', null, null, { browser: true }, async () => {
          out = await change();
          return out.took;
        }, NOT_SAVED_WHY.refused);
        return out;
      };
      return json(200, { ok: true, ...(await addPhone(env, phone, { signedAt: who.madeAt, was, fetchImpl, now: now.getTime(), logged })) });
    }

    // R-1245: "Send me a test": the phone app and the browsers, the one in his hand first.
    if (route === 'POST /api/alarm-test') {
      if (!env.BACKUP) return refuse('NOT_SET_UP', 503);
      return json(200, await sendTest(env, { endpoint: text(b.endpoint, 1000), fetchImpl, now: now.getTime() }));
    }

    // R-1245 (appPhone.js): the owner's phone, through the MettleUp app. `list` reads messages as the Feedback page does, so
    // it is written in the log the same way. The page never gets a phone address.
    if (route === 'POST /api/app-phone') {
      if (!env.BACKUP) return refuse('NOT_SET_UP', 503);
      if (b.what === 'off') {
        await loggedChange('alarm_phone_off', null, null, {}, () => forgetAppPhone(env));
        return json(200, { state: 'none' });
      }
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      if (b.what === 'list') {
        await log('view_feedback');
        return json(200, { rows: await newestAppMessages(env.WEB, now.getTime()) });
      }
      if (!Number.isInteger(b.id) || b.id < 1) return refuse('BAD_REQUEST');
      if (b.what === 'test') return json(200, { sent: await testAppPhone(env, b.id, { fetchImpl, now: now.getTime() }) });
      if (b.what === 'yes') {
        const added = await loggedChange('alarm_phone_on', null, null, { id: b.id }, async () => Boolean(await addAppPhone(env, b.id, { signedAt: who.madeAt, now: now.getTime() })));
        return added ? json(200, { state: 'on', lastAt: now.getTime() }) : refuse('GONE');
      }
      return refuse('BAD_REQUEST');
    }

    // R-1405: start or stop MettleUp Plus for life. The gym server writes the log line itself (0228).
    if (route === 'POST /api/plus-life') {
      // R-1409: { most } = the most gifts that each phone type ever gives (0231); below the given gifts or the places it says TOO_LOW.
      if (Number.isInteger(b.most) && b.most >= 1 && b.most <= 100_000 && b.on === undefined) return json(200, { plusLife: await db('hq_plus_life_most', { p_most: b.most }) });
      if (typeof b.on !== 'boolean' || b.most !== undefined) return refuse('BAD_REQUEST');
      return json(200, { plusLife: await db('hq_plus_life_set', { p_on: b.on }) });
    }

    // R-1231 F561: end HQ's sign-in on every device. The sign-out first: when the audit line cannot be written, it stands.
    if (route === 'POST /api/sign-out-all') {
      if (env.AUTH_MODE === 'access') return refuse('NOT_HERE');
      try {
        await signOutEverywhere(env, Math.floor(now.getTime() / 1000));
      } catch (e) {
        console.error('[hq-api] sign out of all devices not saved', e instanceof Error ? e.message : 'error');
        return refuse('SIGN_OUT_FAILED', 503);
      }
      try {
        await forgetPhones(env); // R-1238: a lost phone gets no alarms
      } catch (e) {
        console.error('[hq-api] the phones that get alarms were not forgotten', e instanceof Error ? e.message : 'error');
      }
      try {
        await forgetAppPhone(env); // R-1245: its sign-in is over too (appPhone.js), so it rings nothing even when this fails
      } catch (e) {
        console.error('[hq-api] the phone app that gets alarms was not forgotten', e instanceof Error ? e.message : 'error');
      }
      try {
        await log('sign_out_all');
      } catch (e) {
        console.error('[hq-api] sign out of all devices not written to the audit log', e instanceof Error ? e.message : 'error');
      }
      const out = json(200, { ok: true });
      out.headers.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
      return out;
    }

    if (route === 'POST /api/feedback/status') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      if (!Number.isInteger(b.id) || !FEEDBACK_STATUS.includes(b.status)) return refuse('BAD_REQUEST');
      const done = await loggedChange('feedback_status', null, null, { id: b.id, status: b.status }, () => setFeedbackStatus(env.WEB, b.id, b.status, text(b.note, 500), now));
      return done ? json(200, { ok: true }) : refuse('GONE');
    }

    // R-1196: an email to contact@ goes from HQ (the copy in Gmail stays). The log holds its id only.
    if (route === 'POST /api/mail/delete') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      if (!Number.isInteger(b.id)) return refuse('BAD_REQUEST');
      await log('mail_delete', null, null, { id: b.id });
      return (await deleteMail(env.WEB, b.id)) ? json(200, { ok: true }) : refuse('GONE');
    }

    // R-319 item 10: the owner's reply to a help question. Saved beside the question (the app reads it
    // with its own secret, deploy/panel/help.js /api/help/replies); the message is marked done; a phone
    // that left a push address gets "The MettleUp team replied" once. R-1249 (C-93): this request
    // takes the address first, so two requests never send two pop-ups; after a passing fault it tries once more, and when
    // that fails too the address goes back and the page keeps the words: "Send reply" then tries only the pop-up.
    // pushed: 'sent' | 'dead' (the address is not valid any more) | 'retry' | 'no-phone'.
    if (route === 'POST /api/feedback/reply') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      const reply = cleanReply(b.reply);
      if (!Number.isInteger(b.id) || b.id < 1) return refuse('BAD_REQUEST');
      if (reply.length < 2) return refuse('EMPTY');
      const line = { id: b.id, length: reply.length };
      let saved;
      try {
        saved = await loggedChange('feedback_reply', null, null, line, () => saveReply(env.WEB, b.id, reply, now));
      } catch (e) {
        if (e instanceof DbError) throw e; // the log itself is down: nothing was saved
        console.error('[hq-api] reply not saved', e instanceof Error ? e.message : 'error');
        return refuse('REPLY_NOT_READY', 503);
      }
      if (!saved) return refuse((await getHelpQuestion(env.WEB, b.id)) ? 'REPLY_BUSY' : 'GONE');
      let pushed = 'no-phone';
      let mine = false;
      if (saved.pushTo) {
        try {
          mine = await claimPushTo(env.WEB, b.id, saved.pushTo);
        } catch (e) {
          console.error('[hq-api] the phone address could not be taken', e instanceof Error ? e.message : 'error');
          pushed = 'retry';
        }
      }
      if (mine) {
        const over = (o) => o === 'sent' || o === 'dead';
        let noKey = false; // no key for pop-ups in this HQ: a next try cannot work either
        const send = () => sendOne(env, fcmHelpReplyMessage(b.id, saved.pushTo), { fetchImpl, now: now.getTime() }); // waits 5 s at most
        pushed = await send();
        if (pushed === 'no-secret') noKey = true;
        else if (!over(pushed)) pushed = await send();
        // Not put back = no next try, so the page must not promise one.
        if (!over(pushed)) pushed = (await webPart('phone address after a pop-up that did not leave', () => putBackPushTo(env.WEB, b.id, saved.pushTo))) && !noKey ? 'retry' : 'no-phone';
      }
      if (saved.again) await secondLine(mine ? 'help_pop_up_again' : 'help_same_reply', null, null, { id: b.id });
      return json(200, { ok: true, pushed, again: saved.again === true });
    }

    // The English helper (owner, 12 Nov 2026): Gemini rewrites the owner's draft reply. The question is
    // read HERE by its id (the page sends only the id and the draft), so only that one message goes to
    // Google. The text comes back to the reply box; nothing reaches the person until "Send reply".
    if (route === 'POST /api/english/rewrite') {
      if (!englishKeyOn(env)) return refuse('GEMINI_KEY_MISSING');
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      const draft = cleanReply(b.draft);
      if (!Number.isInteger(b.id) || b.id < 1) return refuse('BAD_REQUEST');
      if (draft.length < 2) return refuse('DRAFT_EMPTY');
      const q = await getHelpQuestion(env.WEB, b.id);
      if (!q) return refuse('GONE');
      const out = await englishRewrite(env, { ...q, draft }, { fetchImpl, now });
      if (out.error) return refuse(out.error, out.error === 'GEMINI_BUSY' || out.error === 'GEMINI_TIER_UNKNOWN' ? 503 : 400);
      // Tokens and rough cost only: never the question, the draft or the answer.
      await webPart('audit of an English rewrite', () => log('english_rewrite', null, null, {
        id: b.id, model: out.model, fellBack: out.fellBack, tokensIn: out.tokensIn, tokensOut: out.tokensOut, rupees: Math.round(out.rupees * 100) / 100,
      }));
      return json(200, { text: out.text, model: out.model, month: out.month });
    }

    if (route === 'POST /api/leads/status') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      if (!Number.isInteger(b.id) || !LEAD_STATUS.includes(b.status)) return refuse('BAD_REQUEST');
      const done = await loggedChange('lead_status', null, null, { id: b.id, status: b.status }, () => setLeadStatus(env.WEB, b.id, b.status, text(b.note, 500)));
      return done ? json(200, { ok: true }) : refuse('GONE');
    }

    if (route === 'POST /api/messages/send') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      const checked = checkMessage(b);
      if (checked.error) return refuse(checked.error);
      const made = await loggedChange('hq_message_sent', null, null, { title: checked.value.title }, async () => ({ id: await addMessage(env.WEB, checked.value, now) }));
      return json(200, { ok: true, id: made.id });
    }

    if (route === 'POST /api/messages/remove') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      if (!Number.isInteger(b.id)) return refuse('BAD_REQUEST');
      const done = await loggedChange('hq_message_removed', null, null, { id: b.id }, () => removeMessage(env.WEB, b.id, now));
      return done ? json(200, { ok: true }) : refuse('GONE');
    }

    if (route === 'POST /api/gym/status') {
      if (!isUuid(b.gymId) || !['active', 'suspended'].includes(b.status)) return refuse('BAD_REQUEST');
      return json(200, await db('hq_set_gym_status', { p_gym: b.gymId, p_status: b.status, p_reason: text(b.reason, 500) || null }));
    }

    // R-97 (0030): the free trial's end (3 months; at most 6 from its start, the database checks).
    if (route === 'POST /api/gym/trial') {
      const endsAt = moment(b.endsAt);
      if (!isUuid(b.gymId) || !endsAt) return refuse('BAD_REQUEST');
      return json(200, await db('hq_set_trial', { p_gym: b.gymId, p_new_end: endsAt, p_reason: text(b.reason, 500) }));
    }

    // R-97 (0030): the gym's plan after a payment, or back to "no plan" (plan null).
    if (route === 'POST /api/gym/plan') {
      const plan = b.plan === null || b.plan === '' ? null : b.plan;
      const billing = plan === null ? null : b.billing;
      if (!isUuid(b.gymId) || (plan !== null && !PLANS.includes(plan)) || (plan !== null && !BILLINGS.includes(billing))) return refuse('BAD_REQUEST');
      const paidUntil = plan === null || billing === 'lifetime' ? null : moment(b.paidUntil);
      return json(200, await db('hq_set_plan', { p_gym: b.gymId, p_plan: plan, p_billing: billing, p_paid_until: paidUntil, p_reason: text(b.reason, 500) }));
    }

    // T79 (0060): Confirm applies the payment through apply_gym_payment (source 'manual'): the gym's plan and
    // paid-until move on 1 or 12 months. Not confirming needs a reason; the gym owner reads it.
    if (route === 'POST /api/payments/confirm') {
      if (!isUuid(b.paymentId)) return refuse('BAD_REQUEST');
      return json(200, await payDb(() => db('hq_confirm_mettleup_payment', { p_payment: b.paymentId, p_note: text(b.note, 500) || null })));
    }

    // 0064: HQ marks a payment to check as refunded or applied by hand (one audit row, with the note).
    if (route === 'POST /api/billing-checks/done') {
      if (!isUuid(b.id) || !CHECK_HOWS.includes(b.how)) return refuse('BAD_REQUEST');
      return json(200, await checksDb(() => db('hq_billing_check_done', { p_checkout: b.id, p_how: b.how, p_note: text(b.note, 500) }), env));
    }

    if (route === 'POST /api/payments/reject') {
      if (!isUuid(b.paymentId)) return refuse('BAD_REQUEST');
      return json(200, await payDb(() => db('hq_reject_mettleup_payment', { p_payment: b.paymentId, p_reason: text(b.reason, 500) })));
    }

    // "Export gyms (CSV)": the page builds the file from the gym list it already has (gym-level facts
    // only); it is written down here first, and the page downloads only after this answered.
    if (route === 'POST /api/gyms/export-log') {
      const gyms = Number.isInteger(b.gyms) && b.gyms >= 0 ? b.gyms : null;
      if (gyms === null) return refuse('BAD_REQUEST');
      await log('export_gyms', null, null, { gyms, withTestGyms: b.withTestGyms === true, filter: text(b.filter, 20) });
      return json(200, { ok: true });
    }

    if (route === 'POST /api/gym/create') {
      const leadId = Number.isInteger(b.leadId) ? b.leadId : null;
      const made = await db('hq_create_gym', {
        p_gym_name: text(b.gymName, 60),
        p_owner_name: text(b.ownerName, 60),
        // R-580: the shared 10-digit rule first ("+91 98765 43210" -> "9876543210"); the gym server checks it again.
        p_phone: cleanMobile(text(b.phone, 40)),
        p_lead: leadId ? `lead-${leadId}` : null,
      });
      if (leadId && env.WEB) {
        await webPart('lead after gym made', async () => {
          const lead = await getLead(env.WEB, leadId);
          if (lead) {
            // R-1254: every form gets the mark (the gym delete finds the form by it); only a new or called one moves on to "demo".
            const status = lead.status === 'new' || lead.status === 'called' ? 'demo' : lead.status;
            await loggedChange('lead_status', null, null, { id: leadId, status }, () => setLeadStatus(env.WEB, leadId, status, `${lead.note ? `${lead.note} | ` : ''}${MADE_NOTE}${made.joinCode}`));
          }
        });
      }
      return json(200, made);
    }

    // A new owner code and a gym delete need a sign-in from the last 15 minutes, like support access.
    const fresh = isFresh(who, Math.floor(now.getTime() / 1000));

    // T79: where gym owners send money changes only with a sign-in from the last 15 minutes. The values go
    // straight to the database (never logged here; the audit row says only which parts are set).
    if (route === 'POST /api/pay-details') {
      if (!fresh) return refuse('FRESH', 401);
      return json(200, await payDb(() => db('hq_set_payment_details', {
        p_upi_id: text(b.upiId, 300),
        p_payee_name: text(b.payeeName, 80),
        p_account_name: text(b.accountName, 100),
        p_account_number: text(b.accountNumber, 40),
        p_ifsc: text(b.ifsc, 20),
        p_bank_name: text(b.bankName, 80),
      })));
    }

    if (route === 'POST /api/gym/reset-signin') {
      if (!fresh) return refuse('FRESH', 401);
      if (!isUuid(b.gymId) || (b.staffId != null && !isUuid(b.staffId))) return refuse('BAD_REQUEST');
      // R-1188: how HQ made sure ('call' or 'video'). A page opened before that sends none: it asked for the call.
      const how = b.how === undefined ? 'call' : b.how;
      if (!HOW_SURE.includes(how)) return refuse('BAD_REQUEST');
      return json(200, await db('hq_reset_owner_signin', { p_gym: b.gymId, p_staff: b.staffId ?? null, p_called: b.called === true, p_how: how }));
    }

    // R-1188: an owner who was removed in the last 30 days is an owner again. { error: 'ALREADY' } = back already.
    if (route === 'POST /api/gym/restore-owner') {
      if (!fresh) return refuse('FRESH', 401);
      if (!isUuid(b.gymId) || !isUuid(b.staffId)) return refuse('BAD_REQUEST');
      if (!HOW_SURE.includes(b.how)) return refuse('CONFIRM_CALL');
      return json(200, await db('hq_restore_owner', { p_gym: b.gymId, p_staff: b.staffId, p_how: b.how }));
    }

    if (route === 'POST /api/gym/sign-out-all') {
      if (!isUuid(b.gymId)) return refuse('BAD_REQUEST');
      return json(200, await db('hq_sign_out_gym', { p_gym: b.gymId, p_reason: text(b.reason, 500) }));
    }

    if (route === 'POST /api/delete-requests/add') {
      if (!isUuid(b.gymId)) return refuse('BAD_REQUEST');
      const at = typeof b.requestedAt === 'string' && !Number.isNaN(Date.parse(b.requestedAt)) ? new Date(b.requestedAt).toISOString() : now.toISOString();
      const made = await db('hq_delete_request_add', {
        p_gym: b.gymId,
        p_kind: b.kind,
        p_requested_at: at,
        p_source: b.source,
        p_source_ref: text(b.sourceRef, 40) || null,
        p_member_ref: text(b.memberRef, 80) || null,
        p_note: text(b.note, 500) || null,
      });
      const fb = /^fb-(\d{1,12})$/.exec(text(b.sourceRef, 40));
      if (fb && b.source === 'admin_app' && env.WEB) {
        await webPart('feedback after request written', () => loggedChange('feedback_status', null, null, { id: Number(fb[1]), status: 'done' }, () => setFeedbackStatus(env.WEB, Number(fb[1]), 'done', 'Delete request written in HQ', now)));
      }
      return json(200, made);
    }

    if (route === 'POST /api/delete-requests/step') {
      if (!isUuid(b.requestId) || typeof b.step !== 'string') return refuse('BAD_REQUEST');
      return json(200, await db('hq_delete_request_step', { p_request: b.requestId, p_step: b.step, p_note: text(b.note, 500) || null }));
    }

    if (route === 'POST /api/delete-requests/delete-gym') {
      if (!fresh) return refuse('FRESH', 401);
      if (!isUuid(b.requestId)) return refuse('BAD_REQUEST');
      let done;
      try {
        // R-1254: the fourth value makes the database the guard: without 0201 there is no such function, and nothing is deleted.
        done = await db('hq_delete_gym', { p_request: b.requestId, p_typed_code: text(b.typedCode, 10), p_keep_payments: true });
      } catch (e) {
        if (!(e instanceof DbError)) throw e;
        if (e.code === 'NOT_READY') return refuse('DELETE_NOT_READY', 503);
        if (e.status === 503) {
          // A lost answer is not a refusal: look whether the gym is gone.
          const r = await webPart('a delete request after a lost answer', () => requestOf(db, b.requestId));
          if (!gymIsGone(r)) return refuse('DELETE_UNSURE', 503);
          done = { deleted: true, gymId: r.gymId, gymName: r.gymName, joinCode: r.joinCode, answerLost: true };
          await webPart('audit of a lost answer', () => log('delete_gym_answer_lost', null, gymWords(r), { requestId: b.requestId }));
        } else {
          // The refusal undid everything in the database, its audit row too: write it down separately.
          await webPart('audit of a refused delete', () => log('delete_gym_refused', null, e.code, { requestId: b.requestId, why: e.code }));
          throw e;
        }
      }
      // After a lost answer the list of the pictures is lost too: HQ says so.
      const files = done.answerLost ? { removed: 0, left: [] } : await removeFiles(env, done.files, { fetchImpl });
      if (files.left.length) {
        await webPart('audit of pictures left', () => log('delete_gym_files_left', null, gymWords(done), { requestId: b.requestId, left: files.left.length }));
      }
      // R-1254: the web database is part of deleting a gym. The main delete cannot be undone, so a fault here is told to HQ
      // and written down; "Finish the delete" (web-rows below) runs it again.
      const web = env.WEB && isUuid(done.gymId) ? await webPart('web part of a gym delete', () => deleteGymRows(env.WEB, done.gymId, done.joinCode)) : null;
      if (web === null) await webPart('audit of the web part', () => log('delete_gym_web_left', null, gymWords(done), { requestId: b.requestId }));
      return json(200, { ...done, filesRemoved: files.removed, filesLeft: files.left, webLeft: web === null });
    }

    // R-1254: finish the web part of a gym delete. Only for a delete that is done, and by the request, never by a gym's id:
    // a gym that lives cannot lose a row here. Safe to run again.
    if (route === 'POST /api/delete-requests/web-rows') {
      if (!fresh) return refuse('FRESH', 401);
      if (!isUuid(b.requestId)) return refuse('BAD_REQUEST');
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      const r = await requestOf(db, b.requestId);
      if (!r) return refuse('GONE');
      if (!gymIsGone(r)) return refuse('INVALID');
      const removed = await loggedChange('delete_gym_web_again', null, gymWords(r), { requestId: b.requestId }, () => deleteGymRows(env.WEB, r.gymId, r.joinCode));
      return json(200, { ok: true, removed });
    }

    // F201 (0071): "Add AI credits": a pack the gym paid for (kind 'purchase') or credits from MettleUp ('grant';
    // a minus number takes credits back, never below 0). The note is required and written in the audit log.
    if (route === 'POST /api/gym/ai-credits') {
      const credits = Number(b.credits);
      const kind = b.kind === 'purchase' ? 'purchase' : b.kind === undefined || b.kind === 'grant' ? 'grant' : '';
      if (!isUuid(b.gymId) || !Number.isInteger(credits) || credits === 0 || Math.abs(credits) > AI_CREDITS_MAX || !kind || (kind === 'purchase' && credits < 0)) {
        return refuse('BAD_REQUEST');
      }
      try {
        return json(200, await db('hq_ai_grant', { p_gym: b.gymId, p_credits: credits, p_note: text(b.note, 500), p_kind: kind }));
      } catch (e) {
        if (e instanceof DbError && e.code === 'NOT_READY') return refuse('AI_NOT_READY', 503);
        throw e;
      }
    }

    // R-563 (0090): switch one gym's web page off (its page answers "not here", its admin app hides the web page parts;
    // the join link keeps working) or back on. On by default. Logged in HQ's audit by the database.
    if (route === 'POST /api/gym/web-page') {
      if (!isUuid(b.gymId) || typeof b.on !== 'boolean') return refuse('BAD_REQUEST');
      try {
        return json(200, await db('hq_set_web_page', { p_gym: b.gymId, p_on: b.on, p_note: text(b.reason, 300) || null }));
      } catch (e) {
        if (e instanceof DbError && e.code === 'NOT_READY') return refuse('PAGE_NOT_READY', 503);
        throw e;
      }
    }

    // R-467: one gym's AI Assistant allowance a day (requests, spoken minutes; 0 = off for the gym). Both null = normal.
    if (route === 'POST /api/gym/assist-limit') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      const n = (v, max) => (v === null || v === undefined || v === '' ? null : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Number(v) : NaN);
      const perDay = n(b.perDay, ASSIST_LIMIT_MAX.perDay);
      const voiceMinutes = n(b.voiceMinutes, ASSIST_LIMIT_MAX.voiceMinutes);
      if (!isUuid(b.gymId) || Number.isNaN(perDay) || Number.isNaN(voiceMinutes)) return refuse('BAD_REQUEST');
      try {
        await loggedChange('assist_limit_set', b.gymId, text(b.reason, 500) || null, { perDay, voiceMinutes }, () => setAssistLimit(env.WEB, b.gymId, perDay, voiceMinutes, now));
      } catch (e) {
        if (e instanceof DbError) throw e; // the log itself is down: nothing was saved
        console.warn('[hq] assist_limits not writable (panel D1 0015 not applied?)', e instanceof Error ? e.message : 'error');
        return refuse('AI_NOT_READY', 503);
      }
      return json(200, { ok: true, assistOwn: await assistLimit(env.WEB, b.gymId) });
    }

    if (route === 'POST /api/ai/limit') {
      if (!env.WEB) return refuse('NO_WEB_DB', 503);
      const perDay = b.perDay === null ? null : Number(b.perDay);
      if (!isUuid(b.gymId) || (perDay !== null && (!Number.isInteger(perDay) || perDay < 0 || perDay > AI_LIMIT_MAX))) return refuse('BAD_REQUEST');
      await loggedChange('ai_limit_set', b.gymId, text(b.reason, 500) || null, { perDay }, () => setAiLimit(env.WEB, b.gymId, perDay, now));
      return json(200, { ok: true, aiLimit: perDay ?? NORMAL_AI_LIMIT });
    }

    if (route === 'POST /api/access/open') {
      if (!fresh) return refuse('FRESH', 401);
      if (!isUuid(b.gymId) || !Number.isInteger(b.minutes)) return refuse('BAD_REQUEST');
      return json(200, await db('hq_open_emergency', { p_gym: b.gymId, p_reason_kind: b.reasonKind, p_reason: text(b.reason, 500), p_minutes: b.minutes }));
    }

    if (route === 'POST /api/feed-decide') {
      if (!Number.isSafeInteger(b.report) || b.report < 1 || typeof b.remove !== 'boolean' || typeof b.stop !== 'boolean') return refuse('BAD_REQUEST');
      const done = await feedDb('hq_feed_decide', { p_who: who.email, p_report: b.report, p_remove: b.remove, p_stop: b.stop });
      return done?.report ? json(200, done) : refuse('REPORT_GONE');
    }

    if (route === 'POST /api/access/end') {
      if (!isUuid(b.gymId)) return refuse('BAD_REQUEST');
      await db('hq_end_access', { p_gym: b.gymId });
      return json(200, { ok: true });
    }

    return refuse('NOT_FOUND', 404);
  } catch (e) {
    if (e instanceof DbError) return refuse(e.code, e.status === 503 ? 503 : 400);
    console.error('[hq-api] failed', route, e instanceof Error ? e.message : 'error');
    return refuse('UNKNOWN', 503);
  }
}
