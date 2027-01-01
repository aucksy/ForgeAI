// F565 (R-1233, 24 Dec 2026): when somebody waits for MettleUp and HQ is closed, one short email tells the owner: an owner
// who cannot sign in (R-1194), an email to contact@ or no room for more of them (R-1196), a help question, a lead, a gym that says it paid, a new gym. Plan: openspec/changes/hq-mails-what-waits/design.md.
// HQ's own sound and pop-up work only while HQ is open in a tab.
// Every 10 minutes (worker.js everyMinute) it counts the same things as "Needs you". More of a kind than told before = new;
// a gym is new when it is younger than the newest one he was told of (robot gyms come and go, so their number says nothing).
// At most one email an hour, but an owner who cannot sign in does not wait for that hour (R-1196). By night nothing goes out.
// A report in the Gym feed must be answered in 24 hours (R-1402): one that ends soon, or in the night or the morning after, does not wait either.
// New feedback starts no email of its own (it is "to read", and the AI answers most of it); it stands in the next one.
// Two faults of our own go the same way (R-1234): a job that failed on the gym server (at most one email a day about them) and
// pop-ups that do not reach phones (one email each time it starts).
// One small KV entry (binding BACKUP), `alarm/needs`: { told: { calls, mails, 'mail-full', help, leads, payments, 'feed-reports', 'feed-urgent' }, gymAt, faultLast (the last failed
// job he was told of), faultAt (when), pushAt, mailedAt }. Written only when
// it changes, and before the email: when KV refuses there is no email, else it would go out every 10 minutes. Never throws.
// The email holds counts only: no name, no number, no question, no sender, no subject.

import { clock, faultLines, needsLines, newGymsToCheck, STORAGE_CHECK_ACTOR } from '../../apps/hq/public/logic.js';
import { NEEDS_TAG, tellOwner } from './alarmPhones.js';
import { rpc } from './db.js';
import { HQ_LINE_MAX } from './push.js';
import { pushDown } from './pushHealth.js';
import { roomRecord } from './room.js';
import { NEEDS_REPLY_SQL, webNeeds } from './web.js';

export const NEEDS_KEY = 'alarm/needs';
/** At most three calls to the gym server; worker.js takes them off the pop-ups' budget. */
export const NEEDS_CALLS = 3;
/** One an hour: a little less, because two runs are never exactly 60 minutes apart. */
const EVERY_MS = 55 * 60 * 1000;
/** Failed jobs of the gym server: at most one email a day about them. */
const FAULTS_EVERY_MS = 24 * 60 * 60 * 1000;
/** India hours without an email: from 10 pm to 8 am. */
const NIGHT = { from: 22, to: 8 };
const ASK_MS = 10_000;
const HOUR_MS = 60 * 60 * 1000;
const INDIA_MS = 5.5 * HOUR_MS;
/** A report is urgent when its 24 hours end within 6 hours; from 21:00 to 08:00 also when they end before 14:00. */
const FEED = { soonMs: 6 * HOUR_MS, evening: 21, until: 14 };

/** At :07, :17 ... (the other jobs use the minutes that end in 3, 5 and 8). PURE. */
export function needsMailDue(nowMs) {
  return new Date(nowMs).getUTCMinutes() % 10 === 7;
}

/** Can this run at all? PURE. */
export function needsMailOn(env) {
  return Boolean(env && env.WEB && env.BACKUP && env.ALARM_MAIL);
}

/** Is it night in India? PURE. */
export function night(nowMs) {
  const hour = new Date(nowMs + 330 * 60 * 1000).getUTCHours();
  return hour >= NIGHT.from || hour < NIGHT.to;
}

/** One call to the gym server, or null. The Log page of HQ hides this actor. */
async function ask(env, fn, fetchImpl, args = { p_actor: STORAGE_CHECK_ACTOR }) {
  try {
    return await rpc(env, fn, args, { fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(ASK_MS) }) });
  } catch (e) {
    console.warn(`[needs-mail] ${fn} not readable`, e instanceof Error ? e.message : 'error');
    return null;
  }
}

/** Until when a report must end to be urgent now (ms). PURE. */
function feedCut(nowMs) {
  const india = new Date(nowMs + INDIA_MS);
  const hour = india.getUTCHours();
  const soon = nowMs + FEED.soonMs;
  if (hour < FEED.evening && hour >= NIGHT.to) return soon;
  const day = Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), india.getUTCDate() + (hour >= FEED.evening ? 1 : 0), FEED.until);
  return Math.max(soon, day - INDIA_MS);
}

/** The open reports of the Gym feed: { open, oldest, urgent, until (the first end) }, or null (also before 0239). PURE. */
export function feedWaits(d, nowMs) {
  if (!Number.isInteger(d?.open)) return null;
  const ends = (Array.isArray(d.reports) ? d.reports : []).filter((r) => r && !r.decidedAt).map((r) => Date.parse(r.until)).filter(Number.isFinite);
  const urgent = ends.filter((t) => t < feedCut(nowMs));
  return { open: d.open, oldest: d.oldest ?? null, urgent: urgent.length, until: urgent.length ? Math.min(...urgent) : null };
}

/** The line of an urgent report, in place of the normal one. PURE. */
export function feedUrgentLine(f, nowMs) {
  const what = f.urgent === 1 ? 'A report' : `${f.urgent} reports`;
  const words = f.until <= nowMs
    ? `${what} in the Gym feed must be answered now: ${f.urgent === 1 ? 'the 24 hours are over' : 'the oldest is late'}`
    : `${what} in the Gym feed must be answered${f.urgent === 1 ? '' : ', the first'} by ${clock(new Date(f.until).toISOString())}`;
  return { key: 'feed-urgent', n: f.urgent, words, href: '#feedreports', tone: 'bad' };
}

/** Help questions that wait, without the one of our own phone test (apps/mobile/qa/uat-rel-13-help-questions.yaml). */
async function helpWaits(db) {
  try {
    return Number((await db.prepare(`SELECT COUNT(*) AS n FROM feedback WHERE ${NEEDS_REPLY_SQL} AND text NOT LIKE 'QA check:%'`).first())?.n) || 0;
  } catch (e) {
    console.warn('[needs-mail] help questions not readable', e instanceof Error ? e.message : 'error');
    return null;
  }
}

/** R-1245: the short words of the alert on his devices: the new lines, 2 at most, then how many more. PURE. */
function needsAlert(fresh) {
  const words = fresh.map((l) => l.subject ?? l.words);
  const say = (n) => `${words.slice(0, n).join(', ')}${words.length > n ? `, and ${words.length - n} more` : ''}.`;
  const text = words.length > 1 && say(2).length <= HQ_LINE_MAX ? say(2) : say(1);
  return text[0].toUpperCase() + text.slice(1);
}

/** The email (and `alert`, its short words): the lines that are new first (`rose`), then what still waits since before. PURE. */
export function needsMail(lines, rose) {
  const fresh = lines.filter((l) => rose.includes(l.key));
  const rest = lines.filter((l) => !rose.includes(l.key));
  return {
    subject: `MettleUp HQ: ${fresh.map((l) => l.subject ?? l.words).join(', ')}`,
    text: `This waits for you in HQ:\n${[...fresh, ...rest].map((l) => `- ${l.words}`).join('\n')}\n\nOpen HQ: https://hq.mettleup.fit/#needs\n\n`
      + 'You get this email only when something new comes in: at most one an hour, sooner when an owner cannot sign in or a report in the Gym feed must be answered, and none from 10 pm to 8 am.',
    alert: needsAlert(fresh),
  };
}

/** One look. Never throws. `now` in ms. */
export async function runNeedsMail(env, { fetchImpl = fetch, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (!needsMailOn(env)) return;
  try {
    const entry = await env.BACKUP.get(NEEDS_KEY, 'json');
    const before = { told: entry?.told ?? {}, gymAt: Number(entry?.gymAt) || 0, faultLast: Number(entry?.faultLast) || 0, faultAt: Number(entry?.faultAt) || 0, pushAt: Number(entry?.pushAt) || 0, mailedAt: Number(entry?.mailedAt) || 0 };
    const hourOver = now - before.mailedAt >= EVERY_MS;

    const web = await webNeeds(env.WEB, now);
    const read = { calls: web.callsWaiting, mails: web.mailsWaiting, 'mail-full': web.mailFull === null ? null : Number(web.mailFull), help: await helpWaits(env.WEB), leads: web.leadsNew, payments: await ask(env, 'hq_mettleup_payments_waiting', fetchImpl) };
    const feed = feedWaits(await ask(env, 'hq_feed_reports', fetchImpl, { p_all: false }), now);
    Object.assign(read, { 'feed-reports': feed?.open ?? null, 'feed-urgent': feed?.urgent ?? null });
    const counts = Object.fromEntries(Object.entries(read).filter(([, n]) => Number.isInteger(n)));
    // The list of all gyms is the big one: only when an email may go for it, two times an hour.
    const gyms = !night(now) && hourOver && new Date(now).getUTCMinutes() % 30 === 7 ? newGymsToCheck(await ask(env, 'hq_gyms', fetchImpl), now) : [];
    const youngest = Math.max(0, ...gyms.map((g) => Date.parse(g.createdAt)));

    // Something was answered: told goes down with it.
    const lower = { ...before, told: Object.fromEntries(Object.entries(before.told).map(([k, n]) => [k, Math.min(n, counts[k] ?? n)])) };
    const rose = Object.keys(counts).filter((k) => counts[k] > (lower.told[k] ?? 0));
    if (youngest > before.gymAt) rose.push('gyms');
    const faults = (await roomRecord(env))?.faults;
    const down = await pushDown(env);
    if (faultLines(faults, now).length && Date.parse(faults.last) > before.faultLast && now - before.faultAt >= FAULTS_EVERY_MS) rose.push('faults');
    if (down && down.since !== before.pushAt) rose.push('push-down');
    const mayMail = !night(now) && (hourOver || rose.includes('calls') || rose.includes('feed-urgent'));
    const save = (e) => env.BACKUP.put(NEEDS_KEY, JSON.stringify(e));
    if (rose.length === 0 || !mayMail) {
      if (JSON.stringify(lower) !== JSON.stringify(before)) await save(lower);
      return;
    }
    const all = needsLines({ callsWaiting: counts.calls, mailsWaiting: counts.mails, mailFull: counts['mail-full'], helpNeedsReply: counts.help, leadsNew: counts.leads, gymsNew: gyms.length, feedbackNew: web.feedbackNew, paymentsWaiting: counts.payments, feedReports: feed, faults, pushDown: down }, now);
    // One line about the reports: the one with the hour when it cannot wait, and then it counts as new.
    const lines = rose.includes('feed-urgent') ? all.map((l) => (l.key === 'feed-reports' ? feedUrgentLine(feed, now) : l)) : all;
    await save({
      told: { ...lower.told, ...counts },
      gymAt: Math.max(before.gymAt, youngest),
      ...(rose.includes('faults') ? { faultLast: Date.parse(faults.last), faultAt: now } : { faultLast: before.faultLast, faultAt: before.faultAt }),
      pushAt: down ? down.since : before.pushAt,
      mailedAt: now,
    });
    if (await tellOwner(env, needsMail(lines, rose), { fetchImpl, now, tag: NEEDS_TAG })) {
      console.log('[needs-mail] told:', rose.join(', '));
      return;
    }
    await wait(1100); // KV takes one write a second for one key
    await save(lower).catch(async () => {
      await wait(1100);
      await save(lower);
    });
  } catch (e) {
    console.error('[needs-mail] failed', e instanceof Error ? e.message : 'error');
  }
}
