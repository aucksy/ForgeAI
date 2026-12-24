// R-1238 (F596, 24 Dec 2026): HQ rings the owner's own phones and computers, also when HQ is closed. Plan:
// openspec/changes/hq-rings-the-phone/design.md. Before this, an alarm was one email, and Gmail can hold an email back for hours.
// Each browser that turned HQ's alerts on has its own KV entry (binding BACKUP), so two that join in one minute never push each
// other off: `alarm/phone/<hash>` { endpoint, p256dh, auth, signedAt, seen }. signedAt = the second of its HQ sign-in: "Sign out
// of all devices" ends the older ones, also one that came back from an old copy of the store. seen = the last day HQ opened there.
// The sender and its key are the gym panel's (webpush.js, VAPID_PRIVATE_JWK).
// A pop-up holds what the email holds: counts and names of our own pages, never a person.

import { sendAlarmMail } from './alarmMail.js';
import { signedOutAt } from './auth.js';
import { b64u, PUSH_HOST, readVapidKey, sendWebPush } from './webpush.js';

export const PHONE_KEYS = 'alarm/phone/';
/** One alarm rings this many at most, the ones used last: their calls fit in the 5 that a run keeps free (push.js). */
export const PHONES_MAX = 3;
/** Emails that were refused while a phone took the alarm: [{ subject, text, at }]. They go out at a later check. */
export const MAIL_WAITS_KEY = 'alarm/mail-waits';
const MAIL_WAITS_MAX = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The page's own pop-up has the same tag (apps/hq/public/app.js), so an open HQ shows one of the two, never both. */
export const NEEDS_TAG = 'hq-needs';
/** Android shows about this much of a pop-up. */
const BODY_MAX = 240;

/** What the browser sent, or null when it is not a real subscription. PURE. */
export function readPhone(b) {
  const { endpoint, p256dh, auth } = b || {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !PUSH_HOST.test(endpoint)) return null;
  // 65 bytes and 16 bytes, as base64url without the "=".
  if (!/^[A-Za-z0-9_-]{87}$/.test(String(p256dh)) || !/^[A-Za-z0-9_-]{22}$/.test(String(auth))) return null;
  return { endpoint, p256dh, auth };
}

const keyOf = async (endpoint) => PHONE_KEYS + b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))).slice(0, 32);

/** Every device that may get an alarm, the one used last first. */
async function phones(env) {
  const { keys } = await env.BACKUP.list({ prefix: PHONE_KEYS, limit: 20 });
  if (keys.length === 0) return [];
  const out = await signedOutAt(env);
  const rows = await Promise.all(keys.map(async ({ name }) => ({ name, row: await env.BACKUP.get(name, 'json') })));
  return rows.filter(({ row }) => row && row.signedAt > out).map(({ name, row }) => ({ ...row, name })).sort((a, b) => b.seen - a.seen);
}

/** The pop-up of an alarm: the subject and the first part of the email. PURE. */
export function popUp({ subject, text }, tag) {
  const first = String(text || '').split('\n\n')[0];
  return { title: String(subject), body: first.length > BODY_MAX ? `${first.slice(0, BODY_MAX - 1)}…` : first, tag: tag || `hq-${subject}`.slice(0, 80) };
}

/** Ring these browsers now. -> how many took it. An address that no longer exists loses its entry. Never throws. */
async function ring(env, list, message, { fetchImpl = fetch, now = Date.now() } = {}) {
  const jwk = readVapidKey(env.VAPID_PRIVATE_JWK);
  if (!jwk) {
    console.error('[alarm-phones] not rung: VAPID_PRIVATE_JWK is not set');
    return 0;
  }
  // 24 hours: a phone that is off for the night still gets it in the morning.
  const results = await Promise.all(list.map((p) => sendWebPush(p, message, { jwk, subject: 'https://mettleup.fit', fetchImpl, now, ttl: DAY_MS / 1000 })));
  for (const p of list.filter((x, i) => x.name && results[i].gone)) {
    try {
      await env.BACKUP.delete(p.name);
    } catch (e) {
      console.warn('[alarm-phones] an old address could not be taken out', e instanceof Error ? e.message : 'error');
    }
  }
  return results.filter((r) => r.ok).length;
}

const mailWaits = async (env) => {
  const list = await env.BACKUP.get(MAIL_WAITS_KEY, 'json');
  return Array.isArray(list) ? list : [];
};

/** The email was refused but a phone took the alarm: keep the email. True when it is kept. */
async function keepMail(env, { subject, text }, now) {
  try {
    await env.BACKUP.put(MAIL_WAITS_KEY, JSON.stringify([...(await mailWaits(env)), { subject, text, at: now }].slice(-MAIL_WAITS_MAX)));
    return true;
  } catch (e) {
    console.error('[alarm-phones] the refused email could not be kept', e instanceof Error ? e.message : 'error');
    return false;
  }
}

/** At each outage check: send the emails that were refused, the oldest first; one older than a day is dropped. Never throws. */
export async function sendWaitingMail(env, now = Date.now()) {
  try {
    const before = await mailWaits(env);
    let list = before.filter((m) => now - m.at < DAY_MS);
    while (list.length > 0 && (await sendAlarmMail(env, list[0]))) list = list.slice(1);
    if (list.length === before.length) return;
    await (list.length > 0 ? env.BACKUP.put(MAIL_WAITS_KEY, JSON.stringify(list)) : env.BACKUP.delete(MAIL_WAITS_KEY));
  } catch (e) {
    console.error('[alarm-phones] the waiting emails could not be sent', e instanceof Error ? e.message : 'error');
  }
}

/**
 * Tell the owner: the email and the phones at the same time. True = the alarm does not come again in 10 minutes: the email
 * went, or a phone took it and the email is kept for the next check. `quiet`: the email alone. Never throws.
 */
export async function tellOwner(env, words, { fetchImpl = fetch, now = Date.now(), tag, quiet = false } = {}) {
  const phoneJob = async () => {
    try {
      const list = env?.BACKUP && !quiet ? (await phones(env)).slice(0, PHONES_MAX) : [];
      return { asked: list.length, took: list.length > 0 ? await ring(env, list, popUp(words, tag), { fetchImpl, now }) : 0 };
    } catch (e) {
      console.error('[alarm-phones] not rung', e instanceof Error ? e.message : 'error');
      return { asked: 0, took: 0 };
    }
  };
  const [mailed, rung] = await Promise.all([sendAlarmMail(env, words), phoneJob()]);
  if (rung.asked > 0) console.log(`[alarm-phones] ${rung.took} of ${rung.asked} rang`);
  return mailed || (rung.took > 0 && (await keepMail(env, words, now)));
}

/**
 * This browser wants the alarms. -> { isNew, rang }. A new one gets a first pop-up at once, and only one that rang is saved:
 * so a failed one is tried again, and "Alerts are on" is always true. `signedAt`: the second of its HQ sign-in (auth.js).
 */
export async function addPhone(env, phone, { signedAt, fetchImpl = fetch, now = Date.now() }) {
  const name = await keyOf(phone.endpoint);
  const row = { ...phone, signedAt, seen: now };
  const old = await env.BACKUP.get(name, 'json');
  if (old && old.p256dh === phone.p256dh && old.auth === phone.auth && old.signedAt > (await signedOutAt(env))) {
    if (now - old.seen >= DAY_MS || signedAt > old.signedAt) await env.BACKUP.put(name, JSON.stringify(row));
    return { isNew: false, rang: true };
  }
  const hello = { title: 'Alerts are on', body: 'MettleUp HQ will now alert you on this device, even when HQ is closed.', tag: 'hq-alerts-on' };
  if ((await ring(env, [row], hello, { fetchImpl, now })) === 0) return { isNew: true, rang: false };
  await env.BACKUP.put(name, JSON.stringify(row));
  // Devices that were not used for the longest time make room: a list that only grows would hide a dead one.
  for (const p of (await phones(env)).filter((x) => x.name !== name).slice(PHONES_MAX - 1)) await env.BACKUP.delete(p.name);
  return { isNew: true, rang: true };
}

/** "Sign out of all devices": a lost phone must not get alarms. The owner's own phone comes back when HQ opens on it again. */
export async function forgetPhones(env) {
  for (const { name } of (await env.BACKUP.list({ prefix: PHONE_KEYS })).keys) await env.BACKUP.delete(name);
}
