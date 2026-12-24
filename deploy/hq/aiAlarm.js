// R-1263 (25 Dec 2026): when the AI service (Claude) stops, the owner gets an email and an alert, not a call from a gym.
// Every 10 minutes (worker.js everyMinute, after the pop-ups) HQ reads how the real questions of the Help chat and the AI Assistant
// ended (D1 assist_usage, rows 'service:<part>:<cause>', written by deploy/panel/aiService.js). No address is asked and no test question is sent.
// The two parts, the AI Assistant ('assist') and Help ('help'), are judged apart:
//   stopped     SURE_AT failures or more of a sure cause (key, credit, model) since its last good answer, or STOPPED_AT failures
//               of any cause, the newest one at least SPAN_MS after the first (one bad minute is no stop)
//   works       a good answer came and no question of the part failed after it
//   in between  a few failed questions: no news for a part that he was told of
// The rules are those of the WhatsApp alarm, by its own step(): an email after 2 bad looks in a row, a reminder each 24 hours, "works
// again" after 2 good looks of all parts, nothing written on a normal day. One KV entry (binding BACKUP) for both parts, so one email
// names both: `alarm/ai-down`, in the same form; `why` = the stopped parts with their causes, "assist:key+help:busy"; `mailed` has the
// time for each of them; badSince = the first failed question of what is stopped now; `parts` and `from` = every part that stopped since
// the alarm began, and when it began: for "works again", which goes for all of them together. By night busy and down ring no phone. One rule more: while he was told, news() says what does not wait for the
// reminder.
//   test: true  set by hand in the entry (with `why`, as "assist:credit+help:credit"): the real words go out once with "TEST: ", then the entry is deleted
//   the var AI_ALARM "off" (wrangler.jsonc) stops this alarm and its line in HQ
// Never throws. No question, no person, no gym, no key anywhere in here.

import { howLong, mailTime } from './alarmMail.js';
import { tellOwner } from './alarmPhones.js';
import { TEST_WORDS } from './appPhone.js';
import { night } from './needsMail.js';
import { step } from './whatsappAlarm.js';

export const AI_KEY = 'alarm/ai-down';
/** This many questions in a row without an answer: no coincidence. */
export const STOPPED_AT = 5;
/** The service said no for a reason that does not pass: 2 are enough. */
export const SURE_AT = 2;
export const SPAN_MS = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
/** These do not end by themselves. */
const REPAIR = ['key', 'credit', 'model'];
/** At :01, :11 ... (the other jobs use the minutes that end in 3, 5, 7 and 8). PURE. */
export function aiAlarmDue(nowMs) {
  return new Date(nowMs).getUTCMinutes() % 10 === 1;
}

/** Can this run at all? PURE. */
export function aiAlarmOn(env) {
  return Boolean(env && env.AI_ALARM !== 'off' && env.WEB && env.BACKUP);
}

// ------------------------------------------------------------------ the words

const PART = {
  assist: { name: 'The AI Assistant', stopped: 'The AI Assistant stopped', back: 'The AI Assistant works again', ask: 'in the AI Assistant', hurt: (at) => `The AI Assistant of the gym owners has not worked since ${at}.` },
  help: { name: 'Help', stopped: 'The AI in Help stopped', back: 'The AI in Help works again', ask: 'in Help', hurt: (at) => `The AI answers in Help have not worked since ${at}: people get a help page or a short thank-you.` },
};
const WHY = {
  credit: 'The credit for the AI is used up, or a spending limit is reached. Only you can repair this. Open platform.claude.com and look at Billing and at Spend limits. Then add credit or raise the limit.',
  key: 'The AI service does not accept our key. The key ended, was removed or lost its rights. Tell Claude: ai alarm, key.',
  model: 'The AI service does not know the AI model that we use. The model was probably retired. Tell Claude: ai alarm, model.',
  busy: 'The AI service says that it gets too many questions now.',
  down: 'The AI service has a fault or does not answer in time.',
};

/** What to do. By night few people ask, so the line in HQ stays although the AI may work again. */
function whatToDo(cause, atNight) {
  if (REPAIR.includes(cause)) return WHY[cause];
  return `${WHY[cause]} This can end by itself. ${atNight
    ? `Few people ask at night, so look at HQ in the morning. If the red line is still there, tell Claude: ai alarm, ${cause}.`
    : `If the red line in HQ is still there after 2 hours, tell Claude: ai alarm, ${cause}.`}`;
}

/** "assist:key+help:busy" -> [{ part, cause }]; [] for a word that we do not know. PURE. */
function partsOf(why) {
  const list = String(why ?? '').split('+').map((w) => ({ part: w.split(':')[0], cause: w.split(':')[1] }));
  return list.every((x) => Object.hasOwn(PART, x.part) && Object.hasOwn(WHY, x.cause)) ? list : [];
}

/**
 * The email for the stopped parts (and `alert`, its short words), or null for a word we do not know. `since`: { part: ms }; `still`: the
 * reminder; `noneSince`: no question failed since the email before it. PURE. */
export function aiStoppedMail(why, since, { still = false, noneSince = false, atNight = false } = {}) {
  const list = partsOf(why);
  if (!list.length) return null;
  const causes = [...new Set(list.map((x) => x.cause))];
  const subject = list.length > 1 ? 'The AI stopped' : PART[list[0].part].stopped;
  const hurt = list.map((x) => PART[x.part].hurt(mailTime(since[x.part])));
  const next = causes.length > 1 ? list.map((x) => `${PART[x.part].name}: ${whatToDo(x.cause, atNight)}`) : [whatToDo(causes[0], atNight)];
  const nobody = noneSince ? ['Nobody has asked since the last email, so we do not know if it works now.'] : [];
  const end = `The alarm ends when somebody gets a good answer. After a repair, ask one question ${list.map((x) => PART[x.part].ask).join(' and one ')} yourself.`;
  return {
    subject: still ? `Still: ${subject}` : subject,
    text: [...hurt, ...nobody, ...next, end].join(' '),
    alert: `The AI ${still ? 'still does' : 'does'} not answer in ${list.map((x) => (x.part === 'assist' ? 'the AI Assistant' : 'Help')).join(' and in ')}.${causes.includes('credit') ? ' Its credit is used up, or a limit is reached.' : ''}`,
  };
}

/** The "works again" email, for every part that had stopped. PURE. */
export function aiBackMail(parts, brokenMs) {
  const subject = parts.length === 1 ? PART[parts[0]].back : 'The AI works again';
  const text = `${parts.length === 1 ? subject : 'The AI Assistant and the AI in Help work again'}. It was broken for about ${howLong(brokenMs)}.`;
  return { subject, text, alert: text };
}

// ------------------------------------------------------------------ one look

/**
 * What the rows say: { assist: { failed, cause, since, last }, help: ... }, or null when there is no row or they cannot be read. `cause`:
 * why the part is stopped, or null when it is not.
 */
async function readService(db) {
  try {
    const { results } = await db.prepare("SELECT month, failed, tokens_in, tokens_out FROM assist_usage WHERE month GLOB 'service:*'").all();
    if (!results.length) {
      console.log('[ai-alarm] looked: no question has failed yet');
      return null;
    }
    return Object.fromEntries(Object.keys(PART).map((part) => {
      const open = results
        .filter((r) => r.month.startsWith(`service:${part}:`) && Number(r.failed) > 0)
        .map((r) => ({ cause: r.month.split(':')[2], failed: Number(r.failed), first: Number(r.tokens_in), last: Number(r.tokens_out) }))
        .sort((a, b) => b.last - a.last); // the newest cause first
      const sum = (list) => list.reduce((n, r) => n + r.failed, 0);
      const sure = open.filter((r) => REPAIR.includes(r.cause));
      const since = open.length ? Math.min(...open.map((r) => r.first)) : null;
      const last = open.length ? open[0].last : null;
      let cause = null;
      if (sum(sure) >= SURE_AT) cause = sure[0].cause;
      else if (sum(open) >= STOPPED_AT && last - since >= SPAN_MS) cause = open[0].cause;
      return [part, { failed: sum(open), cause, since, last }];
    }));
  } catch (e) {
    console.warn('[ai-alarm] the counts could not be read', e instanceof Error ? e.name : 'error');
    return null;
  }
}

/**
 * He was told of `before`; is `x` news that does not wait for the reminder? The same part: a cause that does not end by itself. The
 * other part stops too: yes, but not for a cause that he knows (the service is down for both), only a second key is news. PURE.
 */
function news(before, x) {
  if (before.some((b) => b.part === x.part)) return REPAIR.includes(x.cause) && !before.some((b) => b.part === x.part && b.cause === x.cause);
  return x.cause === 'key' || !before.some((b) => b.cause === x.cause);
}

/** One look. Never throws. `now` in ms. */
export async function runAiAlarm(env, { fetchImpl = fetch, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (!aiAlarmOn(env)) return;
  try {
    const kv = env.BACKUP;
    const entry = await kv.get(AI_KEY, 'json');
    if (entry?.test === true) {
      // Deleted first, so it can go out once only.
      await kv.delete(AI_KEY);
      const mail = aiStoppedMail(entry.why, { assist: now, help: now });
      if (mail) await tellOwner(env, { ...mail, subject: `TEST: ${mail.subject}`, alert: TEST_WORDS }, { fetchImpl, now });
      return;
    }
    const seen = await readService(env.WEB);
    if (!seen) return;
    console.log(`[ai-alarm] looked: failed since the last good answer: AI Assistant ${seen.assist.failed}, Help ${seen.help.failed}`);
    const known = partsOf(entry?.why);
    const list = Object.keys(PART).filter((p) => seen[p].cause).map((part) => ({ part, cause: seen[part].cause }));
    const down = list.map((x) => `${x.part}:${x.cause}`).join('+') || null;
    const open = Number(entry?.badRuns) > 0;
    const stopped = (open && entry.parts) || known.map((x) => x.part);
    if (!down && entry?.told && stopped.some((p) => seen[p].failed > 0)) {
      // No good look: the 2 good ones of "works again" must follow each other.
      if (entry.badRuns === 1) await kv.put(AI_KEY, JSON.stringify({ ...entry, badRuns: 2, checkedAt: now }));
      return;
    }
    const old = entry?.mailed ?? {};
    const mailedAt = (x) => old[`${x.part}:${x.cause}`] ?? 0;
    // As if not told, so that this email goes now.
    const worse = Boolean(entry?.told) && list.some((x) => news(known, x) && now - mailedAt(x) >= DAY);
    // step() knows one word for the whole stop: it was mailed when each part of it was.
    const before = entry && { ...entry, told: worse ? false : entry.told, mailed: down ? { [down]: Math.min(...list.map(mailedAt)) } : {} };
    const todo = step(AI_KEY, before, { down }, now);
    if (!todo) return;
    const { mail } = todo;
    const since = Object.fromEntries(list.map((x) => [x.part, seen[x.part].since]));
    const next = {
      ...todo.next,
      ...(down ? { badSince: Math.min(...Object.values(since)) } : {}),
      parts: down ? Object.keys(PART).filter((p) => (open && stopped.includes(p)) || since[p]) : todo.next.badRuns ? stopped : [],
      from: down ? Math.min(open ? entry.from ?? entry.badSince : Infinity, ...Object.values(since)) : todo.next.badRuns ? entry.from ?? entry.badSince : null,
      mailed: mail && down ? { ...old, ...Object.fromEntries(list.map((x) => [`${x.part}:${x.cause}`, now])) } : old,
    };
    // Written first, then sent: when KV refuses there is no email, else it would go out every 10 minutes.
    await kv.put(AI_KEY, JSON.stringify(next));
    if (!mail) return;
    const words = mail === 'back'
      ? aiBackMail(stopped, now - (entry.from ?? entry.badSince))
      : aiStoppedMail(next.why, since, { still: mail === 'reminder', noneSince: mail === 'reminder' && list.every((x) => seen[x.part].last <= entry.mailedAt), atNight: night(now) });
    // Busy and down: nobody can do anything about it at night, so the email alone.
    const quiet = night(now) && !(down ? list : known).some((x) => REPAIR.includes(x.cause));
    if (await tellOwner(env, words, { fetchImpl, now, quiet })) {
      console.log('[ai-alarm] told:', mail, next.why || entry.why);
      return;
    }
    // Not sent: back to what it was before the email, so the next look tries again. KV takes one write a second for one key.
    await wait(1100);
    const again = mail === 'back' ? { ...entry, badRuns: 1 } : worse ? entry : { ...next, told: Boolean(entry.told), mailedAt: entry.mailedAt ?? null, mailed: old };
    await kv.put(AI_KEY, JSON.stringify({ ...again, checkedAt: now }));
  } catch (e) {
    console.error('[ai-alarm] failed', e instanceof Error ? e.message : 'error');
  }
}

// ------------------------------------------------------------------ what HQ shows

/** For GET /api/needs: { why: "assist:key+help:busy", since } (ISO) after 2 bad looks in a row; undefined when it works, is switched off or cannot be read. */
export async function aiState(env) {
  if (!env?.BACKUP || env.AI_ALARM === 'off') return undefined;
  try {
    const e = await env.BACKUP.get(AI_KEY, 'json');
    return e && e.why && e.badSince && (e.told || e.badRuns >= 2) ? { why: e.why, since: new Date(e.badSince).toISOString() } : undefined;
  } catch (e) {
    console.error('[ai-alarm] state not readable', e instanceof Error ? e.message : 'error');
    return undefined;
  }
}
