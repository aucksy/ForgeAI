// F551 (R-1223, 23 Dec 2026): when WhatsApp stops, the owner gets an email, not a call from a gym.
// Every 10 minutes (worker.js everyMinute, after the pop-ups) HQ asks the panel GET /api/whatsapp/status
// (deploy/panel/whatsappStatus.js says what each word means). Two alarms that never touch each other, each ONE small KV
// entry (binding BACKUP), written only when something changes, so a normal day writes nothing:
//   alarm/whatsapp-down     nobody can verify: setup | database | silent | number
//   alarm/whatsapp-replies  people can verify, but we cannot answer them: token
//   { badSince, why, badRuns, checkedAt, told, mailedAt, mailed, heardAt }   times in ms
//     badRuns  1 = bad once, 2 = bad two times in a row; told and 1 = good once
//     told     the "stopped" email is out and "works again" is not
//     mailed   { <why>: when its last "stopped" or "Still:" email went }, so each fault has its own 24 hours
//     heardAt  only for 'silent': the last message that reached us, the "since" of the email and of HQ
//   { off: true }           in the first one only: switched off on purpose (PHONE_CODES "off")
//   test: true              set by hand in an entry: the real words go out once with "TEST: ", then the entry is deleted
// The rules (openspec/changes/whatsapp-stop-is-told/design.md B):
//   - An email only after 2 bad checks in a row, a reminder each 24 hours, at most one stopped/works-again pair a day
//     for each fault (a different fault within the 24 hours sends its own email).
//   - Written first, then sent: when KV refuses there is no email, else it would go out every 10 minutes.
//   - No answer or a strange answer changes nothing. "I do not know" is never good news: after 'silent' only a NEW
//     message ends the alarm; 'number' ends only when Meta said how the number is (`sure`), 'token' only when Meta took
//     the key (`keyOk`).
// Never throws. No person, no number, no key anywhere in here.

import { alertTime, howLong, mailTime } from './alarmMail.js';
import { tellOwner } from './alarmPhones.js';
import { TEST_WORDS } from './appPhone.js';
import { night } from './needsMail.js';

export const DOWN_KEY = 'alarm/whatsapp-down';
export const REPLIES_KEY = 'alarm/whatsapp-replies';
const DOWN = ['setup', 'database', 'silent', 'number'];
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
/** Two runs closer than this are one check. */
const COUNT_AFTER_MS = 8 * MIN;
const ASK_MS = 6000;

/** At :05, :15 ... (the read log uses the minutes that end in 3). PURE. */
export function whatsappAlarmDue(nowMs) {
  return new Date(nowMs).getUTCMinutes() % 10 === 5;
}

/**
 * Can this run ask at all? worker.js takes the one call off the pop-ups' budget. The var WHATSAPP_ALARM "off" holds this
 * alarm alone back (R-1228): HQ can then go live before the live count of whatsapp-stop-is-told, task 2.5. PURE.
 */
export function whatsappAlarmOn(env) {
  return Boolean(env && env.WHATSAPP_ALARM !== 'off' && env.BACKUP && /^https:\/\/[a-z0-9.-]+$/.test(String(env.PANEL_ORIGIN ?? '')));
}

// ------------------------------------------------------------------ the words

const CANNOT = 'New members cannot join, and owners cannot reset their PIN.';
const STOPPED = {
  silent: (heard) => `People tried to verify with WhatsApp, but no message has reached MettleUp ${heard}. ${CANNOT} 1. Tell Claude: whatsapp alarm, silent. 2. Look at WhatsApp Manager on business.facebook.com for a warning on the number.`,
  setup: () => `MettleUp cannot verify with WhatsApp: a setting is missing on our server. ${CANNOT} Tell Claude: whatsapp alarm, setup.`,
  database: () => `MettleUp cannot verify with WhatsApp: our small database does not answer. ${CANNOT} Tell Claude: whatsapp alarm, database.`,
  number: () => `Meta says that the MettleUp number is not connected. ${CANNOT} 1. Tell Claude: whatsapp alarm, number. 2. Look at WhatsApp Manager on business.facebook.com.`,
  token: () => 'Members can still verify, but MettleUp cannot answer them in WhatsApp. The key for WhatsApp ended or was removed. Tell Claude: whatsapp alarm, token.',
};
const STILL_NO_REPLIES = 'Members can verify again, but MettleUp still cannot answer them in WhatsApp (tell Claude: whatsapp alarm, token).';

/** "since 23 Dec 2026, 10:54 am (India time)". Our rows live 2 days, so no time at all means longer than that. */
function heardWords(heardAt) {
  return heardAt ? `since ${mailTime(heardAt)}` : 'in the last 2 days';
}

/** R-1245: the short words of the alert on his devices. `still`: the reminder a day later. PURE. */
function stoppedAlert(why, heardAt, still) {
  if (why === 'token') return `MettleUp ${still ? 'still cannot' : 'cannot'} answer members in WhatsApp.`;
  if (why !== 'silent') return `WhatsApp ${still ? 'still does' : 'does'} not work, so new members cannot join.`;
  const since = heardAt ? `since ${alertTime(heardAt)}` : 'in the last 2 days';
  return `${still ? 'Still no' : 'No'} WhatsApp message has reached MettleUp ${since}. New members may not be able to join.`;
}

/** The email for a fault (and `alert`, its short words), or null for a word we do not know. PURE. */
export function stoppedMail(why, heardAt, still = false) {
  if (!Object.hasOwn(STOPPED, why)) return null;
  const subject = why === 'token' ? 'WhatsApp replies stopped' : 'WhatsApp stopped';
  return { subject: still ? `Still: ${subject}` : subject, text: STOPPED[why](heardWords(heardAt)), alert: stoppedAlert(why, heardAt, still) };
}

/** The "works again" email. `repliesBroken`: people can verify, but we still cannot answer them. PURE. */
export function backMail(brokenMs, repliesBroken = false) {
  const text = `It was broken for about ${howLong(brokenMs)}.`;
  return {
    subject: 'WhatsApp works again',
    text: repliesBroken ? `${text} ${STILL_NO_REPLIES}` : text,
    alert: `WhatsApp works again. ${repliesBroken ? 'Members can join again, but MettleUp cannot answer them yet.' : text}`,
  };
}

// ------------------------------------------------------------------ one check

/** The panel's answer, or null when there is none or it is not one we know. */
async function askPanel(env, fetchImpl) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ASK_MS);
  try {
    const r = await fetchImpl(`${env.PANEL_ORIGIN}/api/whatsapp/status`, { cache: 'no-store', signal: stop.signal });
    const j = r.ok ? await r.json() : null;
    if (j && j.on === false) return { on: false };
    const known = j && j.on === true && (j.down === null || DOWN.includes(j.down)) && (j.replies === null || j.replies === 'token')
      && (j.heardAt === null || Number.isFinite(j.heardAt));
    if (known) return { on: true, down: j.down, replies: j.replies, sure: j.sure === true, keyOk: j.keyOk === true, heardAt: j.heardAt };
    console.warn('[whatsapp-alarm] the panel gave no answer that I know, status', r.status);
    return null;
  } catch (e) {
    console.warn('[whatsapp-alarm] the panel did not answer', e instanceof Error ? e.name : 'error');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Is the fault of this entry really gone? A fault that nobody was told of needs no proof beyond "not bad now". PURE. */
function isGone(key, entry, a) {
  if (key === REPLIES_KEY) return a.keyOk && a.down === null; // "works again" is not true while nobody can verify
  // Newer than the last message we knew of. Not "newer than badSince": the panel keeps its rows 60 seconds, so a message
  // can be older than our first bad check and still be news. (An entry set by hand has no heardAt.)
  if (entry.why === 'silent') return a.heardAt !== null && a.heardAt > ('heardAt' in entry ? entry.heardAt ?? 0 : entry.badSince);
  if (entry.why === 'number') return a.sure;
  return true;
}

/** Broken since when: for 'silent' the last message, as in the email; else our first bad check. PURE. */
function brokenSince(entry) {
  return (entry.why === 'silent' && entry.heardAt) || entry.badSince;
}

/** Does HQ show this entry as a fault? PURE. */
function isShown(entry) {
  return Boolean(entry && entry.why && (entry.told || entry.badRuns >= 2));
}

/**
 * What one check does to one entry: null (nothing), or { next, mail } with mail 'stopped' | 'reminder' | 'back' | null.
 * PURE. The rows of the table in design.md B, in its order.
 */
export function step(key, entry, a, now) {
  const e = entry || {};
  if (e.checkedAt && now - e.checkedAt < COUNT_AFTER_MS) return null;
  const open = Number(e.badRuns) > 0;
  const bad = key === REPLIES_KEY ? a.replies : a.down;
  const kept = { mailedAt: e.mailedAt ?? null, mailed: e.mailed ?? {} };
  if (bad) {
    const heardAt = bad === 'silent' ? a.heardAt : null;
    if (!open) return { next: { badSince: now, why: bad, badRuns: 1, checkedAt: now, told: false, heardAt, ...kept }, mail: null };
    // Told of 'silent': only a new message ends it, so another fault on top does not take its place.
    const why = e.told && e.why === 'silent' ? 'silent' : bad;
    const next = { badSince: e.badSince, why, badRuns: 2, checkedAt: now, told: Boolean(e.told), heardAt, ...kept };
    // The time of the last message stays when our row of it is gone (2 days), or while another fault hides it.
    if (why === 'silent' && heardAt === null) next.heardAt = e.heardAt ?? null;
    // Not told, but an email about this same fault within 24 hours: its pair of the day is out, only the red line shows.
    const quiet = now - (e.told ? e.mailedAt ?? 0 : kept.mailed[why] ?? 0) < DAY;
    const mail = quiet ? null : e.told ? 'reminder' : 'stopped';
    if (mail) return { next: { ...next, told: true, mailedAt: now, mailed: { ...kept.mailed, [why]: now } }, mail };
    return e.badRuns === 2 && e.why === why ? null : { next, mail: null };
  }
  if (!open || !isGone(key, e, a)) return null;
  const clear = { badSince: null, why: null, badRuns: 0, checkedAt: now, told: false, heardAt: null, ...kept };
  if (!e.told) return { next: clear, mail: null };
  if (e.why !== 'silent' && e.badRuns === 2) return { next: { ...e, badRuns: 1, checkedAt: now }, mail: null };
  return { next: clear, mail: 'back' };
}

/** For the "works again" email: can we still not answer people? Never throws. */
async function repliesStillBroken(kv, a) {
  if (a.replies) return true;
  try {
    const entry = await kv.get(REPLIES_KEY, 'json');
    return isShown(entry) && !isGone(REPLIES_KEY, entry, a);
  } catch (e) {
    console.warn('[whatsapp-alarm] the replies entry could not be read', e instanceof Error ? e.message : 'error');
    return false;
  }
}

async function oneAlarm(env, key, a, now, wait, fetchImpl) {
  const kv = env.BACKUP;
  const entry = await kv.get(key, 'json');
  if (!a) return;
  if (!a.on) {
    if (key === DOWN_KEY && !entry?.off) await kv.put(key, JSON.stringify({ off: true }));
    if (key !== DOWN_KEY && entry) await kv.delete(key);
    return;
  }
  if (entry?.test === true) {
    // Deleted first, so it can go out once only.
    const mail = stoppedMail(entry.why, a.heardAt);
    await kv.delete(key);
    if (mail) await tellOwner(env, { ...mail, subject: `TEST: ${mail.subject}`, alert: TEST_WORDS }, { fetchImpl, now });
    return;
  }
  const before = entry?.off ? null : entry;
  const todo = step(key, before, a, now);
  if (!todo) {
    if (entry?.off) await kv.delete(key);
    return;
  }
  const { next, mail } = todo;
  await kv.put(key, JSON.stringify(next));
  if (!mail) return;
  const words = mail === 'back'
    ? backMail(now - brokenSince(before), key === DOWN_KEY && (await repliesStillBroken(kv, a)))
    : stoppedMail(next.why, next.heardAt, mail === 'reminder');
  // "No message came" is a guess from people's tries, and anybody can make tries: by night it is an email only (R-1238).
  const quiet = (next.why || before.why) === 'silent' && night(now);
  if (await tellOwner(env, words, { fetchImpl, now, quiet })) {
    console.log('[whatsapp-alarm] told:', mail, next.why || before.why);
    return;
  }
  // Not sent: back to what it was before the email, so the next check tries again. KV takes one write a second for one key.
  await wait(1100);
  const again = mail === 'back' ? { ...before, badRuns: 1 } : { ...next, told: Boolean(before.told), mailedAt: before.mailedAt ?? null, mailed: before.mailed ?? {} };
  await kv.put(key, JSON.stringify({ ...again, checkedAt: now }));
}

/** One check. { calls } = outside calls used (0 or 1). Never throws. `now` in ms. */
export async function runWhatsappAlarm(env, { fetchImpl = fetch, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (!whatsappAlarmOn(env)) return { calls: 0 };
  const a = await askPanel(env, fetchImpl);
  // Each alarm in its own try: one that fails never hides the other.
  for (const key of [DOWN_KEY, REPLIES_KEY]) {
    try {
      await oneAlarm(env, key, a, now, wait, fetchImpl);
    } catch (e) {
      console.error(`[whatsapp-alarm] ${key} failed`, e instanceof Error ? e.message : 'error');
    }
  }
  return { calls: 1 };
}

// ------------------------------------------------------------------ what HQ shows

/**
 * For GET /api/needs: { on: false } (switched off on purpose) or { on: true, down, replies, since }: a fault only after 2
 * bad checks in a row, `since` (ISO) of the bigger one (for 'silent' the last message, the same time as in the email).
 * undefined when it cannot be read (then HQ shows no line).
 */
export async function whatsappState(env) {
  if (!env || !env.BACKUP) return undefined;
  try {
    const [d, r] = await Promise.all([env.BACKUP.get(DOWN_KEY, 'json'), env.BACKUP.get(REPLIES_KEY, 'json')]);
    if (d?.off) return { on: false };
    const first = isShown(d) ? d : isShown(r) ? r : null;
    return { on: true, down: isShown(d) ? d.why : null, replies: isShown(r) ? r.why : null, since: first ? new Date(brokenSince(first)).toISOString() : null };
  } catch (e) {
    console.error('[whatsapp-alarm] state not readable', e instanceof Error ? e.message : 'error');
    return undefined;
  }
}
