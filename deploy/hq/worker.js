// MettleUp HQ (#51): the system owner's own panel, at https://hq.mettleup.fit (R-105; the old
// https://forgeai-hq.aakashpahuja.in answers too). Sign-in uses the address it was opened on.
// Plan: docs/overhaul/research/R-owner-panel.md. A separate Worker from the gym panel
// (deploy/panel) on purpose: its own address, its own sign-in, its own server key; the gym admin app
// has no way in.
//
// Every request runs this Worker first (wrangler.jsonc run_worker_first: true), so nothing of HQ,
// not even its page, is served before the sign-in check:
//   /auth/login, /auth/callback, /auth/logout   Google sign-in (auth.js), Google mode only
//   /api/*                                      the JSON API (api.js); POST only from HQ's own page
//   PUBLIC_FILES below                          the install files (manifest, icons, sw.js, offline page):
//                                               no sign-in, because a browser fetches them without cookies
//   everything else                             the static page (apps/hq/public), signed in only
// A Cron Trigger runs the nightly backup (backup.js) and then the clean-up at 03:00 India time (scheduled() below).
// /backup/status (no sign-in) says only whether last night's backup worked; the watch workflow reads it.
// Mondays, in the same 03:00 trigger: the weekly Cloudflare free-limit check (usage.js, R-519).
// /billing/* (billing.js, billing step 3): online buying of MettleUp plans and the payment webhook; off until set up.
// Phone pop-ups for the gym's messages and offers (push.js, R-153 step 2): a second Cron Trigger every
// minute, and POST /push/run (no sign-in: it only sends what is already due, at most once every 3 s).
// Strict headers on every answer (the install files too): a Content-Security-Policy that allows only this address
// (connect-src 'self'), no framing, no referrer, HSTS.

import { googleFinish, googleStart, isAllowed, makeSession, maskEmail, missingSettings, OAUTH_COOKIE, SESSION_COOKIE, whoIsIt } from './auth.js';
import { RING_CALLS } from './alarmPhones.js';
import { handleApi, json } from './api.js';
import { rpc } from './db.js';
import { newAppStatus } from './newAppOut.js';
import { plusLifeStatus } from './plusLifeStatus.js';
import { nightlyWeb } from './web.js';
import { handlePushKick, runPush } from './push.js';
import { notePushRun } from './pushHealth.js';
import { feedCalls, feedFeeRequests, feedPaidDone, feedPaidOnline } from './payFeed.js';
import { panelPushKey, runPanelPush } from './panelPush.js';
import { backupStatus, runBackup } from './backup.js';
import { readLogDue, runReadLog } from './readLog.js';
import { noteReadLogRun, readLogStatus } from './readLogAlert.js';
import { NEEDS_CALLS, needsMailDue, needsMailOn, runNeedsMail } from './needsMail.js';
import { OUTAGE_CALLS, outageAlarmDue, outageAlarmOn, runOutageAlarm } from './outageAlarm.js';
import { aiAlarmDue, aiAlarmOn, runAiAlarm } from './aiAlarm.js';
import { PLUS_LIFE_CALLS, plusLifeDue, plusLifeOn, runPlusLifeAlarm } from './plusLifeAlarm.js';
import { runWhatsappAlarm, whatsappAlarmDue, whatsappAlarmOn } from './whatsappAlarm.js';
import { roomStatus, runRoom } from './room.js';
import { failedParts, noteCleanup, panelLeftovers } from './cleanupWatch.js';
import { handleBilling, runBillingDaily, runBillingReconcile } from './billing.js';
import { DAY_CALLS, dayLimitDue, dayLimitOn, runDayLimit, runUsageWeekly } from './usage.js';

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

export function secure(response) {
  const r = new Response(response.body, response);
  r.headers.set('Content-Security-Policy', CSP);
  r.headers.set('X-Frame-Options', 'DENY');
  r.headers.set('X-Content-Type-Options', 'nosniff');
  r.headers.set('Referrer-Policy', 'no-referrer');
  r.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  r.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  r.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  r.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (!r.headers.has('Cache-Control')) r.headers.set('Cache-Control', 'no-store');
  return r;
}

/**
 * The only files served without sign-in besides /signin.css: what a phone needs to install HQ and
 * to show "You're offline". None has any private data. Exact paths, no prefix match.
 */
export const PUBLIC_FILES = {
  '/manifest.webmanifest': { type: 'application/manifest+json; charset=utf-8', cache: 'public, max-age=3600' },
  '/icons/icon-192-v2.png': { type: 'image/png', cache: 'public, max-age=86400' },
  '/icons/icon-512-v2.png': { type: 'image/png', cache: 'public, max-age=86400' },
  '/icons/icon-maskable-512-v2.png': { type: 'image/png', cache: 'public, max-age=86400' },
  '/icons/apple-touch-icon-v2.png': { type: 'image/png', cache: 'public, max-age=86400' },
  // The browser re-checks the service worker on every visit, so an old one never sticks.
  '/sw.js': { type: 'text/javascript; charset=utf-8', cache: 'no-cache' },
  '/offline.html': { type: 'text/html; charset=utf-8', cache: 'no-cache' },
  '/offline.css': { type: 'text/css; charset=utf-8', cache: 'no-cache' },
};

/** One of PUBLIC_FILES from the static files (a redirect such as /offline.html -> /offline is followed here). */
async function publicFile(request, env, url) {
  const spec = PUBLIC_FILES[url.pathname];
  let res = await env.ASSETS.fetch(request);
  for (let hops = 0; hops < 2 && res.status >= 300 && res.status < 400 && res.headers.get('Location'); hops++) {
    res = await env.ASSETS.fetch(new Request(new URL(res.headers.get('Location'), url), { method: request.method }));
  }
  if (res.status !== 200) return new Response('Not found', { status: 404 });
  const out = new Response(res.body, { status: 200, headers: { 'Content-Type': spec.type, 'Cache-Control': spec.cache } });
  return out;
}

const PAGE_STYLE =
  'body{font:16px/1.5 system-ui,sans-serif;background:#0f1115;color:#e9ecf1;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}' +
  'main{max-width:420px}a{color:#ff8a3d}';

/** A tiny page for the sign-in steps: no script, and its look from /signin.css (the strict CSP allows no inline style). */
function page(status, title, words, link) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="/signin.css"></head><body><main><h1>${esc(title)}</h1><p>${esc(words)}</p>${link ? `<p><a href="${esc(link.href)}">${esc(link.text)}</a></p>` : ''}</main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function redirect(location, cookies = []) {
  const h = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers: h });
}

/** A POST must come from HQ's own page: same origin, JSON. */
export function sameOrigin(request, url) {
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  const origin = request.headers.get('Origin');
  const type = request.headers.get('Content-Type') || '';
  return origin === url.origin && type.startsWith('application/json');
}

export async function handle(request, env, deps = {}) {
  const url = new URL(request.url);
  const fetchImpl = deps.fetchImpl || fetch;
  const nowSec = Math.floor((deps.now || new Date()).getTime() / 1000);
  const missing = missingSettings(env);
  if (missing.length) {
    console.error('[hq] not set up; missing:', missing.join(', '));
    return page(503, 'MettleUp HQ is not set up yet', 'A setting is missing. Ask Claude to check the HQ setup list.');
  }
  // The sign-in page's own stylesheet is the one file served before sign-in.
  if (url.pathname === '/signin.css') {
    return new Response(PAGE_STYLE, { headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'max-age=3600' } });
  }
  if (Object.hasOwn(PUBLIC_FILES, url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
    return publicFile(request, env, url);
  }
  const google = env.AUTH_MODE !== 'access';

  if (google && url.pathname === '/auth/login') {
    const start = await googleStart(env, url.origin, { fresh: url.searchParams.get('fresh') === '1', back: url.searchParams.get('back') || '/' }, nowSec);
    return redirect(start.location, [start.cookie]);
  }
  if (google && url.pathname === '/auth/callback') {
    const done = await googleFinish(request, env, { fetchImpl, nowSec });
    const clear = `${OAUTH_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
    if (done.error) {
      console.warn('[hq] sign-in refused:', done.error);
      const r = page(403, 'Could not sign you in', done.refused
        ? 'This Google account cannot open MettleUp HQ.'
        : 'The sign-in did not finish. Try again.', { href: '/auth/login', text: 'Try again' });
      r.headers.append('Set-Cookie', clear);
      return r;
    }
    try {
      await rpc(env, 'hq_log', { p_actor: done.email, p_action: 'sign_in', p_detail: { fresh: nowSec - done.authAt < 120 } }, { fetchImpl, clientIp: request.headers.get('CF-Connecting-IP') || '' });
    } catch (e) {
      console.error('[hq] sign-in not written to the audit log', e instanceof Error ? e.message : 'error');
      return page(503, 'Could not sign you in', 'The gym server did not answer, so the sign-in could not be written down. Try again in a minute.', { href: '/auth/login', text: 'Try again' });
    }
    return redirect(done.back || '/', [await makeSession(env, done.email, done.authAt, nowSec), clear]);
  }
  if (url.pathname === '/auth/logout') {
    if (!google) return redirect('/cdn-cgi/access/logout');
    return redirect('/signed-out', [`${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`]);
  }
  if (url.pathname === '/signed-out') {
    return page(200, 'Signed out', url.searchParams.get('all') === '1' ? 'This device is signed out of HQ. Your other devices are out in a minute or two.' : 'You are signed out of MettleUp HQ.', google ? { href: '/auth/login', text: 'Sign in again' } : null);
  }

  const who = await whoIsIt(request, env, { fetchImpl, nowSec });
  if (!who || !isAllowed(env, who.email)) {
    if (url.pathname.startsWith('/api/')) return json(401, { error: 'SIGN_IN' });
    if (!google) return page(403, 'Not allowed', 'Open this page through Cloudflare Access with the allowed account.');
    return redirect(`/auth/login?back=${encodeURIComponent(url.pathname)}`);
  }

  if (url.pathname.startsWith('/api/')) {
    if (!sameOrigin(request, url)) {
      console.warn('[hq] refused a POST from another page', maskEmail(who.email));
      return json(403, { error: 'SAME_ORIGIN' });
    }
    return handleApi(request, env, who, { fetchImpl, now: deps.now, clientIp: request.headers.get('CF-Connecting-IP') || '' });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not found', { status: 404 });
  return env.ASSETS.fetch(request);
}

/** The nightly clean-up: Cloudflare's database first, then the gym server (which logs both). */
export async function nightly(env, { fetchImpl = fetch, now = new Date(), backupOk = null } = {}) {
  let web = {};
  if (env.WEB) {
    try {
      web = await nightlyWeb(env.WEB, now);
    } catch (e) {
      console.error('[hq-cron] web clean-up failed', e instanceof Error ? e.message : 'error');
      web = { error: 'failed' };
    }
  }
  const codes = env.WEB ? await panelLeftovers(env.WEB, now) : null; // R-1236: the panel's own clean-up, seen by its result
  try {
    const out = await rpc(env, 'hq_nightly_cleanup', { p_detail: web }, { fetchImpl });
    console.log('[hq-cron] clean-up done', JSON.stringify(out));
    // The phone tests' own "QA ..." gyms older than a day (0066, owner R-423). Its own try: a failure here
    // (or 0066 not applied yet) never fails the clean-up above.
    try {
      out.qaGyms = await rpc(env, 'hq_purge_qa_gyms', {}, { fetchImpl });
      console.log('[hq-cron] test gyms deleted', JSON.stringify(out.qaGyms));
    } catch (e) {
      console.error('[hq-cron] test-gym purge failed', e instanceof Error ? e.message : 'error');
      out.qaGyms = { error: 'failed' };
    }
    // F201 privacy (R-477): AI Assistant requests older than 400 days, for every gym (supabase 0071). Its own try:
    // a failure here (or 0071 not applied yet) never fails the clean-up above.
    try {
      out.aiOld = await rpc(env, 'hq_ai_purge_old', {}, { fetchImpl });
      console.log('[hq-cron] old AI requests deleted', JSON.stringify(out.aiOld));
    } catch (e) {
      console.error('[hq-cron] old AI request purge failed', e instanceof Error ? e.message : 'error');
      out.aiOld = { error: 'failed' };
    }
    // R-631 D7 privacy: door punches and the visits they made, older than 13 months (supabase 0111). Its own try:
    // a failure here (or 0111 not applied yet) never fails the clean-up above. overLimit = punches older than the
    // limit are still there (the clean-up is not working): logged as an error so the log shows it.
    try {
      out.doorOld = await rpc(env, 'hq_door_punch_purge', {}, { fetchImpl });
      console.log('[hq-cron] old door punches deleted', JSON.stringify(out.doorOld));
      if (out.doorOld && out.doorOld.overLimit) console.error('[hq-cron] door punches older than 13 months are still kept', out.doorOld.oldestDays);
      // R-630 G5 point 9: a gym busy for 3 s is skipped (its part undone, the others kept); the next night tries it again.
      if (out.doorOld && out.doorOld.skipped > 0) console.error('[hq-cron] door punch clean-up skipped busy gyms', JSON.stringify(out.doorOld.skippedGyms));
    } catch (e) {
      console.error('[hq-cron] old door punch purge failed', e instanceof Error ? e.message : 'error');
      out.doorOld = { error: 'failed' };
    }
    // R-944 (A-08, supabase 0136): every keep-for limit of the privacy notice, for every table, in one call. ONLY after
    // a good backup (backupOk false = tonight has no copy, so nothing is deleted). Its own try: a failure here (or
    // 0136 not applied yet) never fails the clean-up above. A rule that failed is named in the log.
    if (backupOk === false) {
      console.error('[hq-cron] keep-for clean-up skipped: the backup failed tonight');
      out.keepRules = { skipped: 'backup failed' };
    } else {
      try {
        out.keepRules = await rpc(env, 'hq_keep_rules_run', {}, { fetchImpl });
        if (out.keepRules && out.keepRules.ok === false) console.error('[hq-cron] keep-for rules failed', JSON.stringify(out.keepRules.errors));
        else console.log('[hq-cron] keep-for clean-up done', JSON.stringify(out.keepRules && out.keepRules.deleted));
      } catch (e) {
        console.error('[hq-cron] keep-for clean-up failed', e instanceof Error ? e.message : 'error');
        out.keepRules = { error: 'failed' };
      }
    }
    await noteCleanup(env, failedParts(out, web, codes), now);
    return out;
  } catch (e) {
    await noteCleanup(env, failedParts(null, web, codes), now);
    console.error('[hq-cron] gym server clean-up failed', e instanceof Error ? e.message : 'error');
    throw e;
  }
}

/** Which Cron Trigger fired: the nightly clean-up, the nightly billing check, or the every-minute phone pop-ups. PURE. */
export function cronJob(cron) {
  if (cron === NIGHTLY_CRON) return 'nightly';
  if (cron === BILLING_CRON) return 'billing';
  return 'push';
}
export const NIGHTLY_CRON = '30 21 * * *';
// 03:45 India time (22:15 UTC), on its own so the payment company's calls get their own per-run allowance.
export const BILLING_CRON = '15 22 * * *';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/push/run') return secure(handlePushKick(request, env, ctx));
    // R-506 (0076): the public key browsers subscribe with, for the gym admin app (forwarded by the panel Worker,
    // /api/push/web-key). Public by nature; no sign-in. 503 until the VAPID_PRIVATE_JWK secret is set.
    if (url.pathname === '/push/web-key' && request.method === 'GET') return secure(webKey(env));
    // The nightly backup's health, no sign-in: only whether it is fresh and when (backup.js). The watch reads it.
    if (url.pathname === '/backup/status' && request.method === 'GET') return secure(await backupStatus(env));
    // R-601: the direct-read record's health, no sign-in: on or off, failing for an hour or not, the key's end date
    // (readLogAlert.js). The watch workflow reads it and emails the owner through a GitHub issue.
    if (url.pathname === '/readlog/status' && request.method === 'GET') return secure(await readLogStatus(env));
    // R-1187 HQ: storage line, no sign-in: two yes or no values (room.js). The watch workflow reads it.
    if (url.pathname === '/room/status' && request.method === 'GET') return secure(await roomStatus(env));
    // R-1408: may the website name the Plus offer? One yes or no, no sign-in (plusLifeStatus.js); the gym panel's Worker asks.
    if (url.pathname === '/plus-life/status' && request.method === 'GET') return secure(await plusLifeStatus(env));
    // R-1408: is the app of check-in by location out for everyone? One yes or no, no sign-in (newAppOut.js); the help asks.
    if (url.pathname === '/new-app/status' && request.method === 'GET') return secure(await newAppStatus(env));
    // Billing step 3 (billing.js, OFF until its settings exist): the owner's online purchase (forwarded by the
    // gym panel) and the payment company's webhook. No HQ sign-in: a signature or the owner's key proves them.
    if (url.pathname.startsWith('/billing/')) return secure(await handleBilling(request, env));
    return secure(await handle(request, env));
  },
  async scheduled(event, env, ctx) {
    // The backup first (backup.js; it never throws), so the copy still holds what the clean-up removes.
    // Then billing (billing.js; off until set up, never throws): due downgrades and plan-end reminders.
    const job = cronJob(event.cron);
    // Last, on Mondays only (usage.js, R-519; never throws): the weekly Cloudflare free-limit check.
    if (job === 'nightly') ctx.waitUntil(runBackup(env).then((b) => nightly(env, { backupOk: Boolean(b && b.ok) })).finally(() => runBillingDaily(env)).finally(() => runUsageWeekly(env)));
    // The payment company's paid links that no webhook brought (billing.js; off until set up, never throws).
    else if (job === 'billing') ctx.waitUntil(runBillingReconcile(env));
    else ctx.waitUntil(everyMinute(env));
  },
};

export function webKey(env) {
  const key = panelPushKey(env);
  return new Response(JSON.stringify(key ? { key } : { error: 'NOT_SET_UP' }), {
    status: key ? 200 : 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': key ? 'public, max-age=3600' : 'no-store' },
  });
}

/**
 * R-1245: what one alarm may use on top of the 5 calls that a run keeps free (push.js), with 2 of them left for a slow night:
 * taken off the pop-ups' budget in the minutes of an alarm. What does not go out then goes a minute later.
 */
const ALARM_SPARE = 3;
const ALARM_CALLS = RING_CALLS - ALARM_SPARE;

/**
 * The every-minute run. R-507 (supabase 0073): first the desk's new fee requests become member notes
 * (payFeed.js), so the phone pop-ups below send them in the same run. R-506 (0075): then what members paid online
 * becomes a gym alert. R-1312 (0210): then which of these payments have their receipt now. Each feed uses at most one
 * server call, taken off the pop-ups' call budget. R-506 (0076): then the gym's alerts go to the
 * staff's browsers (panelPush.js, at most PANEL_PUSH_SUBREQUESTS calls, also taken off the pop-ups' budget). Never throws.
 */
async function minuteJobs(env, deps, firstSpent) {
  const feedDeps = { fetchImpl: deps.fetchImpl, now: deps.now ? deps.now() : Date.now() };
  if (!feedDeps.fetchImpl) delete feedDeps.fetchImpl;
  let spent = firstSpent;
  for (const [name, feed] of [
    ['fee request', feedFeeRequests],
    ['online payment', feedPaidOnline],
    ['saved receipt', feedPaidDone],
  ]) {
    try {
      spent += feedCalls(await feed(env, feedDeps));
    } catch (e) {
      console.error(`[hq-cron] ${name} feed failed`, e instanceof Error ? e.message : 'error');
    }
  }
  // R-595 (0097): checked every 10 minutes, the log read every 30 (R-1262): the owner login's direct reads from Supabase's log into the gym server (readLog.js;
  // off until the SUPABASE_LOGS_TOKEN secret is set; at most 4 calls, never throws).
  // R-601: then when the pulls started failing (or that they work again) is noted in KV (readLogAlert.js, never throws).
  if (readLogDue(feedDeps.now)) {
    let pulled = null;
    try {
      pulled = await runReadLog(env, feedDeps);
      spent += Number(pulled.calls) || 0;
    } catch (e) {
      console.error('[hq-cron] direct-read record failed', e instanceof Error ? e.message : 'error');
    }
    await noteReadLogRun(env, pulled, feedDeps.now);
  }
  // R-1187 HQ: storage line: once an hour, how full our storage is (room.js; at most 1 call, never throws).
  try {
    spent += (await runRoom(env, feedDeps)).calls;
  } catch (e) {
    console.error('[hq-cron] storage check failed', e instanceof Error ? e.message : 'error');
  }
  try {
    const panel = await runPanelPush(env, feedDeps);
    spent += Number(panel && panel.calls) || 0;
  } catch (e) {
    console.error('[hq-cron] admin app alerts failed', e instanceof Error ? e.message : 'error');
  }
  // F551: every 10 minutes, does WhatsApp still work? (whatsappAlarm.js: it emails the owner). Its one call is taken off the
  // pop-ups' budget here, but it runs after them, so a slow or failed alarm never holds a pop-up back.
  const alarm = whatsappAlarmDue(feedDeps.now) && whatsappAlarmOn(env);
  // Its own call, and two alarms in one check; the second one has the key of the first (push.js keeps it), so one call less.
  if (alarm) spent += 1 + ALARM_CALLS + RING_CALLS - 1;
  // F565: every 10 minutes, does somebody wait for MettleUp? (needsMail.js: it emails the owner). After the pop-ups too.
  const needs = needsMailDue(feedDeps.now) && needsMailOn(env);
  if (needs) spent += NEEDS_CALLS + ALARM_CALLS;
  // R-1263: every 10 minutes, does the AI still answer? (aiAlarm.js: it emails the owner). It asks no address; only an alarm needs calls.
  const ai = aiAlarmDue(feedDeps.now) && aiAlarmOn(env);
  if (ai) spent += ALARM_CALLS;
  // R-1396: every 10 minutes, is today near Cloudflare's free limit? (usage.js: it emails the owner at 80%, at 95% and past it).
  const dayLimit = dayLimitDue(feedDeps.now) && dayLimitOn(env);
  if (dayLimit) spent += DAY_CALLS + ALARM_CALLS;
  // R-1405: every 10 minutes, how many places of MettleUp Plus for life are free? (plusLifeAlarm.js: it tells the owner.)
  const plusLife = plusLifeDue(feedDeps.now) && plusLifeOn(env);
  // R-1409: both phone types can ring in one look; the second one has the key of the first, so one call less.
  if (plusLife) spent += PLUS_LIFE_CALLS + ALARM_CALLS + RING_CALLS - 1;
  try {
    const run = await runPush(env, { ...deps, spent });
    // F568: before the email below, so it knows of this run too.
    await notePushRun(env, run, feedDeps.now);
    return run;
  } finally {
    if (needs) await runNeedsMail(env, feedDeps);
    if (ai) await runAiAlarm(env, feedDeps);
    if (dayLimit) await runDayLimit(env, feedDeps);
    if (plusLife) await runPlusLifeAlarm(env, feedDeps);
    if (alarm) {
      try {
        await runWhatsappAlarm(env, feedDeps);
      } catch (e) {
        console.error('[hq-cron] WhatsApp alarm failed', e instanceof Error ? e.message : 'error');
      }
    }
  }
}

/** The outage check starts after the pop-ups, but never later than this: a gym server that hangs cannot hold it back. */
const OUTAGE_WAIT_MS = 20_000;

/**
 * The every-minute run: the jobs above, and every 10 minutes the outage check (F559, outageAlarm.js: it emails the owner). Its
 * calls are taken off the pop-ups' budget before, and it runs after them. Never throws.
 */
export async function everyMinute(env, deps = {}) {
  const now = deps.now ? deps.now() : Date.now();
  if (!outageAlarmDue(now) || !outageAlarmOn(env)) return minuteJobs(env, deps, 0);
  let check = null;
  const start = () => (check ??= runOutageAlarm(env, { ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}), now }));
  const timer = setTimeout(start, deps.outageWaitMs ?? OUTAGE_WAIT_MS);
  try {
    return await minuteJobs(env, deps, OUTAGE_CALLS + ALARM_CALLS);
  } finally {
    clearTimeout(timer);
    await start();
  }
}
