// Outage alerts (#34, built 28 Oct 2026; no new accounts: GitHub Actions + GitHub issues).
// Run by .github/workflows/watch.yml:  node scripts/watch/outage.mjs. It asks for every 10 minutes, but GitHub starts it only
// a few times a day (33 runs in 7 days, December 2026). The fast alarm is HQ's own (deploy/hq/outageAlarm.js, F559).
//
// Opens the website, the admin app, HQ, and the gym server (Supabase) through our own /sb address,
// the way the apps reach it. Each check is tried 3 times, a little apart, so one slow answer is not
// an outage. Then, on the GitHub issue labelled "outage":
//   something down, no open issue  -> open one (GitHub emails the owner; the issue @mentions him)
//   something down, issue open     -> a comment only when WHAT is down changes (no email every 10 min)
//   all fine, issue open           -> a comment "back" and the issue is closed
// The public, read-only app key is the only key used (the same one inside both apps).
// R-601: HQ's direct-read record (hq.mettleup.fit/readlog/status) counts as down when it has failed for an hour
// (same issue, same emails). And once, 30 days before the logs key ends, a reminder issue labelled "key-reminder"
// (closed by itself when a new end date is saved).
// F551: "Verify with WhatsApp" (app.mettleup.fit/api/whatsapp/status) is the second way beside HQ's own email
// (deploy/hq/whatsappAlarm.js). It asks the panel itself, so it works with HQ down.
// R-1187: when HQ has a new or an urgent line for the owner (hq.mettleup.fit/room/status), one issue labelled
// "hq-notice" with its own words (never an outage's). The issue does not say what the line is about.
import { pathToFileURL } from 'node:url';

import { github, indiaTime } from './github.mjs';

const KEY = 'sb_publishable_-GBJ1u036bdCX2mtff3ghQ_Gx-hZyGo';
export const OWNER = 'aucksy';
export const LABEL = 'outage';
export const REMINDER_LABEL = 'key-reminder';
const READ_LOG_URL = 'https://hq.mettleup.fit/readlog/status';
const WHATSAPP_URL = 'https://app.mettleup.fit/api/whatsapp/status';
export const NOTICE_LABEL = 'hq-notice';
const ROOM_URL = 'https://hq.mettleup.fit/room/status';

// A new check here: two made-up internets must answer its address too, or their tests ring this alarm (TF-679):
// world() in scripts/watch/watch.test.mjs and watchWorld() in deploy/hq/readLogAlert.test.mjs. Run both before a push.
export const CHECKS = [
  { name: 'Website (mettleup.fit)', url: 'https://mettleup.fit/', ok: (s, t) => s === 200 && /<html/i.test(t) },
  { name: 'Admin app (app.mettleup.fit)', url: 'https://app.mettleup.fit/', ok: (s, t) => s === 200 && t.includes('id="root"') },
  { name: 'HQ (hq.mettleup.fit)', url: 'https://hq.mettleup.fit/signin.css', ok: (s) => s === 200 },
  {
    name: 'Gym server (data, through app.mettleup.fit/sb)',
    url: 'https://app.mettleup.fit/sb/rest/v1/gyms?select=gym_id&limit=1',
    headers: { apikey: KEY },
    ok: (s, t) => s === 200 && t.trim().startsWith('['),
  },
  {
    name: 'Gym server (sign-in, through app.mettleup.fit/sb)',
    url: 'https://app.mettleup.fit/sb/auth/v1/health',
    headers: { apikey: KEY },
    ok: (s) => s === 200,
  },
  {
    // The nightly backup (deploy/hq/backup.js, launch audit 3 Nov 2026): "down" when last night's copy failed or
    // is older than 30 hours. It runs since 4 Nov 2026, so every other answer (setUp:false, a page) is an alarm too (F566).
    name: 'Nightly backup (hq.mettleup.fit/backup/status)',
    url: 'https://hq.mettleup.fit/backup/status',
    ok: (s, t) => backupOk(s, t),
    why: () => "last night's copy of the gym data failed or is late (older than 30 hours)",
  },
  {
    // R-601 (deploy/hq/readLogAlert.js): "down" only after the record has failed for an hour without a break.
    // Not deployed yet (the sign-in page answers) or no logs key saved: never an alarm.
    name: 'Read log (hq.mettleup.fit/readlog/status)',
    url: READ_LOG_URL,
    members: false,
    ok: (s, t) => readLogOk(s, t),
    why: (s, t) => readLogWhy(t),
  },
  {
    // F551 (deploy/panel/whatsappStatus.js): "down" when nobody can verify. Not deployed yet (404) or switched off: no
    // alarm. An answer of 500 or more: nobody can tell, so that is an alarm too, with its own words.
    name: 'Verify with WhatsApp (app.mettleup.fit/api/whatsapp/status)',
    url: WHATSAPP_URL,
    ok: (s, t) => whatsappOk(s, t),
    why: (s, t) => whatsappWhy(s, t),
  },
  {
    // The same address: only our replies stopped, so its words must say that members are not affected.
    name: 'WhatsApp replies (app.mettleup.fit/api/whatsapp/status)',
    url: WHATSAPP_URL,
    members: false,
    ok: (s, t) => whatsappRepliesOk(s, t),
    why: () => 'the key for WhatsApp ended or was removed: members can still verify, but MettleUp cannot answer them in WhatsApp. Tell Claude: whatsapp alarm, token',
  },
  {
    // F689 (deploy/panel/ownerStats.js): the owner's public stats page; his portfolio links to it. Switched off on purpose
    // (its one row taken out of public_stats_pages, 0241): take this check out too.
    name: 'Owner stats page (mettleup.fit/@aucksy.json)',
    url: 'https://mettleup.fit/@aucksy.json',
    members: false,
    ok: (s, t) => ownerStatsOk(s, t),
    why: (s) => (s === 200 ? 'it opens, but it does not show the total kilos' : `answered ${s}`),
  },
];

/** The owner's stats page: fine only with a total above 0 kg. PURE. */
export function ownerStatsOk(status, text) {
  try {
    const kg = JSON.parse(text)?.kg;
    return status === 200 && typeof kg === 'number' && kg > 0;
  } catch {
    return false;
  }
}

/** The panel's WhatsApp answer as JSON when it is switched on, else null (off, or not deployed yet). PURE. */
function whatsappBody(status, text) {
  try {
    const b = JSON.parse(text);
    return status === 200 && b && b.on === true ? b : null;
  } catch {
    return null;
  }
}

/** Can people verify with WhatsApp? Down when the panel says so, or when it answers with a server error. PURE. */
export function whatsappOk(status, text) {
  return status < 500 && !whatsappBody(status, text)?.down;
}

/** Do our replies go? With everything stopped the check above says it. PURE. */
export function whatsappRepliesOk(status, text) {
  const b = whatsappBody(status, text);
  return !b?.replies || Boolean(b.down);
}

const WHATSAPP_WHY = {
  silent: 'people tried to verify with WhatsApp, but no message has reached MettleUp',
  setup: 'a setting is missing on our server',
  database: 'our small database does not answer',
  number: 'Meta says that the MettleUp number is not connected',
};

/** WhatsApp's trouble in plain words. PURE. */
export function whatsappWhy(status, text) {
  if (status >= 500) return `our server answered with an error (${status}), so we cannot see if WhatsApp messages still reach MettleUp. Tell Claude: whatsapp alarm, status`;
  const { down } = whatsappBody(200, text) || {};
  // Only a word that we know goes into the issue.
  const known = Object.hasOwn(WHATSAPP_WHY, down);
  return `${known ? WHATSAPP_WHY[down] : 'it stopped with an error'}. New members cannot join, and owners cannot reset their PIN. Tell Claude: whatsapp alarm${known ? `, ${down}` : ''}`;
}

/** The backup's answer: fine only with a fresh copy. PURE. */
export function backupOk(status, text) {
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    return false; // not our answer: the backup is unhooked, or HQ is down
  }
  return status === 200 && b?.fresh === true;
}

/** The read log's answer as JSON, or null (not deployed yet). PURE. */
function readLogBody(text) {
  try {
    const b = JSON.parse(text);
    return b && typeof b === 'object' && 'on' in b ? b : null;
  } catch {
    return null;
  }
}

/** The read log: fine, off, or not deployed yet; down only when it has failed for an hour. PURE. */
export function readLogOk(status, text) {
  const b = readLogBody(text);
  if (!b || b.on !== true) return true;
  return !(status === 200 && b.failing === true);
}

const READ_LOG_WHY = {
  key: 'Supabase refused the logs key (it may have ended or been deleted)',
  unreachable: "Supabase's logs service did not answer",
  logs: 'Supabase would not give the logs',
  server: 'the gym server did not take the record',
  setup: 'the gym server is missing the read log setup',
};

/** The read log's trouble in plain words. PURE. */
export function readLogWhy(text) {
  const b = readLogBody(text) || {};
  const since = Date.parse(b.failingSince || '');
  return `the record of direct looks at gym data has not worked since ${Number.isFinite(since) ? `${indiaTime(new Date(since))} (India time)` : 'over an hour ago'}: `
    + `${READ_LOG_WHY[b.why] || 'it stopped with an error'}. Supabase keeps its logs only about a day, so fix it today. HQ shows the same warning.`;
}

/** "14 Nov 2027" from "2027-11-14". PURE. */
function dayWords(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}

/** The reminder issue's title for a key end date. PURE. */
export function reminderTitle(keyEnds) {
  return `Reminder: the Supabase logs key ends on ${dayWords(keyEnds)}`;
}

/** The reminder issue's words. PURE. */
export function reminderBody(keyEnds) {
  return [
    `MettleUp HQ reads Supabase's logs with a key that ends on ${dayWords(keyEnds)}. After that day, direct looks at gym data stop being recorded.`,
    '',
    'Before then:',
    '- In Supabase, make a new "Logs read" token for the MettleUp project.',
    '- Paste it into Add a key as SUPABASE_LOGS_TOKEN.',
    '- Tell Claude its end date. This reminder then closes by itself.',
    '',
    `@${OWNER}`,
  ].join('\n');
}

/**
 * The key reminder: open one issue per end date (never twice, even after it was closed), close an open one when
 * the end date moved. `status`: /readlog/status as JSON or null; `issues`: every key-reminder issue. PURE.
 */
export function reminderPlan(status, issues) {
  if (!status || status.on !== true || !/^\d{4}-\d\d-\d\d$/.test(String(status.keyEnds || ''))) return { open: null, close: [] };
  const title = reminderTitle(status.keyEnds);
  const list = Array.isArray(issues) ? issues : [];
  const open = status.renewNow === true && !list.some((i) => i.title === title) ? title : null;
  const close = list.filter((i) => i.state === 'open' && (status.renewNow !== true || i.title !== title)).map((i) => i.number);
  return { open, close };
}

/** The two HQ notices. This repo is public: none may say what the line in HQ is about. */
export const NOTICES = {
  look: {
    title: 'HQ has a new line for you',
    body: 'There is a new line under Needs you in HQ. Open hq.mettleup.fit and read it. This notice closes by itself after two days. If you close it before, a new one comes.',
    closed: 'This notice is closed. It does not mean that the line in HQ is solved. Open hq.mettleup.fit to see it.',
  },
  urgent: {
    title: 'HQ has an urgent line for you',
    body: 'There is an urgent line under Needs you in HQ. Open hq.mettleup.fit and read it now. This notice closes by itself when the line is solved. If you close it before, a new one comes.',
    closed: 'The urgent line in HQ is gone.',
  },
};

/** /room/status as { look, urgent }, or null for any other answer (the sign-in page before the deploy). PURE. */
function roomBody(text) {
  try {
    const b = JSON.parse(text);
    return b && typeof b.look === 'boolean' && typeof b.urgent === 'boolean' ? { look: b.look, urgent: b.urgent } : null;
  } catch {
    return null;
  }
}

/**
 * The HQ notices to open and close. `openIssues`: the OPEN hq-notice issues only, so a second alarm next month opens a
 * new issue (a new email). -> { open: [kind], close: [{ number, kind }] }. PURE.
 */
export function noticePlan(status, openIssues) {
  const plan = { open: [], close: [] };
  if (!status || typeof status.look !== 'boolean' || typeof status.urgent !== 'boolean') return plan;
  for (const [kind, { title }] of Object.entries(NOTICES)) {
    const same = openIssues.filter((i) => i.title === title);
    if (status[kind] && same.length === 0) plan.open.push(kind);
    if (!status[kind]) plan.close.push(...same.map((i) => ({ number: i.number, kind })));
  }
  return plan;
}

/** One check, tried up to `tries` times. Returns null when fine, else what went wrong (plain words). */
export async function runCheck(check, { fetchImpl = fetch, tries = 3, gapMs = 20_000, timeoutMs = 20_000, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last = '';
  for (let i = 0; i < tries; i++) {
    if (i > 0) await wait(gapMs);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(check.url, { headers: { 'User-Agent': 'mettleup-watch', ...check.headers }, signal: ctrl.signal, redirect: 'follow' });
      const text = await res.text();
      if (check.ok(res.status, text)) return null;
      last = check.why ? check.why(res.status, text) : `answered ${res.status}`;
    } catch (e) {
      last = e?.name === 'AbortError' ? `no answer in ${timeoutMs / 1000} s` : `could not connect (${String(e?.message ?? e).slice(0, 120)})`;
    } finally {
      clearTimeout(timer);
    }
    console.log(`[outage] ${check.name}: try ${i + 1} failed: ${last}`);
  }
  return last;
}

const TITLE_PREFIX = 'Outage: ';

/** The issue's title for what is down. PURE. */
export function titleFor(down) {
  return `${TITLE_PREFIX}${down.map((d) => d.name.replace(/ \(.*\)$/, '')).join(', ')} ${down.every((d) => d.members === false) ? 'not working' : 'not answering'}`;
}

/** What to do on GitHub. PURE. `down`: [{ name, why }]; `open`: the open outage issue or null. */
export function plan(down, open) {
  if (down.length === 0) return open ? { kind: 'close' } : { kind: 'none' };
  if (!open) return { kind: 'open', title: titleFor(down) };
  return open.title === titleFor(down) ? { kind: 'none' } : { kind: 'change', title: titleFor(down) };
}

/** The words of a report. PURE. */
export function reportBody(down, when, runUrl) {
  return [
    `MettleUp check at ${when} (India time): ${down.length === 1 ? 'this part is' : 'these parts are'} not answering.`,
    '',
    ...down.map((d) => `- **${d.name}**: ${d.why}`),
    '',
    down.some((d) => d.members !== false)
      ? 'Members or gyms may not be able to open it now. I check a few times a day and close this issue by myself when everything answers again.'
      : 'Members and gyms are not affected. I check a few times a day and close this issue by myself when it works again.',
    runUrl ? `\nCheck details: ${runUrl}` : '',
    `\n@${OWNER}`,
  ].join('\n');
}

export async function main({ env = process.env, fetchImpl = fetch, now = () => new Date(), checkOpts = {} } = {}) {
  const results = await Promise.all(CHECKS.map(async (c) => ({ name: c.name, members: c.members !== false, why: await runCheck(c, { fetchImpl, ...checkOpts }) })));
  const down = results.filter((r) => r.why !== null);
  for (const r of results) console.log(`[outage] ${r.why === null ? 'OK  ' : 'DOWN'} ${r.name}${r.why ? `: ${r.why}` : ''}`);

  const gh = github({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY, fetchImpl });
  const open = (await gh.issues(LABEL, 'open'))[0] ?? null;
  const step = plan(down, open);
  const runUrl = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : '';
  const when = indiaTime(now());
  if (step.kind === 'open') {
    await gh.ensureLabel(LABEL, 'b60205', 'A part of MettleUp is not answering (opened and closed by the watch workflow)');
    const issue = await gh.create(step.title, reportBody(down, when, runUrl), [LABEL]);
    console.log(`[outage] opened issue #${issue.number}`);
  } else if (step.kind === 'change') {
    await gh.update(open.number, { title: step.title });
    await gh.comment(open.number, `What is down changed.\n\n${reportBody(down, when, runUrl)}`);
    console.log(`[outage] updated issue #${open.number}`);
  } else if (step.kind === 'close') {
    await gh.comment(open.number, `Everything answers again (checked ${when}, India time). Closing.`);
    await gh.update(open.number, { state: 'closed', state_reason: 'completed' });
    console.log(`[outage] closed issue #${open.number}`);
  }
  // R-601: the logs key reminder. Its own try: it never stops the outage alert above.
  let reminder = { open: null, close: [] };
  try {
    reminder = await keyReminder(gh, fetchImpl, when);
  } catch (e) {
    console.error('[outage] key reminder failed:', String(e?.message ?? e).slice(0, 200));
  }
  // R-1187: the HQ notices. Their own try, as above.
  let notices = { open: [], close: [] };
  try {
    notices = await hqNotices(gh, fetchImpl, when, { ...checkOpts, url: env.ROOM_STATUS_URL || ROOM_URL });
  } catch (e) {
    console.error('[outage] HQ notice failed:', String(e?.message ?? e).slice(0, 200));
  }
  return { down, step, reminder, notices };
}

/**
 * HQ's two yes or no values, or null = do nothing (HQ being down is an outage check above). HQ's own 503
 * ({ "error": true }: it cannot read its record) in every try counts as urgent.
 */
async function readNotice(url, fetchImpl, { tries = 3, gapMs = 20_000, timeoutMs = 20_000, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  for (let i = 0; i < tries; i++) {
    if (i > 0) await wait(gapMs);
    let res;
    let text;
    try {
      res = await fetchImpl(url, { headers: { 'User-Agent': 'mettleup-watch' }, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
      text = await res.text();
    } catch {
      return null;
    }
    const status = res.status === 200 ? roomBody(text) : null;
    if (status) return status;
    if (res.status !== 503 || !/^\s*\{\s*"error"\s*:\s*true\s*\}\s*$/.test(text)) {
      console.log(`[outage] HQ notice: unexpected answer (HTTP ${res.status}), nothing opened or closed`);
      return null;
    }
  }
  return { look: false, urgent: true };
}

/** Reads /room/status and opens or closes the HQ notices. */
async function hqNotices(gh, fetchImpl, when, { url, ...opts }) {
  const status = await readNotice(url, fetchImpl, opts);
  if (!status) return { open: [], close: [] };
  const step = noticePlan(status, await gh.issues(NOTICE_LABEL, 'open'));
  if (step.open.length) await gh.ensureLabel(NOTICE_LABEL, 'fbca04', 'HQ has a line for the owner (opened and closed by the watch workflow)');
  for (const kind of step.open) {
    const issue = await gh.create(NOTICES[kind].title, `${NOTICES[kind].body}\n\n@${OWNER}`, [NOTICE_LABEL]);
    console.log(`[outage] opened HQ notice #${issue.number} (${when})`);
  }
  for (const { number, kind } of step.close) {
    await gh.comment(number, NOTICES[kind].closed);
    await gh.update(number, { state: 'closed', state_reason: 'completed' });
    console.log(`[outage] closed HQ notice #${number} (${when})`);
  }
  return step;
}

/** Reads /readlog/status once and opens or closes the key reminder issue. */
async function keyReminder(gh, fetchImpl, when) {
  let status = null;
  try {
    const res = await fetchImpl(READ_LOG_URL, { headers: { 'User-Agent': 'mettleup-watch' }, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    status = res.ok ? readLogBody(await res.text()) : null;
  } catch {
    status = null;
  }
  if (!status || status.on !== true || !status.keyEnds) return { open: null, close: [] };
  const step = reminderPlan(status, await gh.issues(REMINDER_LABEL, 'all'));
  if (step.open) {
    await gh.ensureLabel(REMINDER_LABEL, 'fbca04', 'A key MettleUp uses is about to end (opened and closed by the watch workflow)');
    const issue = await gh.create(step.open, reminderBody(status.keyEnds), [REMINDER_LABEL]);
    console.log(`[outage] opened key reminder #${issue.number}`);
  }
  for (const n of step.close) {
    await gh.comment(n, `A new end date is saved for the logs key (${status.keyEnds}, checked ${when}, India time). Closing this reminder.`);
    await gh.update(n, { state: 'closed', state_reason: 'completed' });
    console.log(`[outage] closed key reminder #${n}`);
  }
  return step;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error('[outage] the watch itself failed:', e);
    process.exitCode = 1;
  });
}
