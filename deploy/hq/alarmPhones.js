// R-1238 (F596, 24 Dec 2026): HQ rings the owner's own phones and computers, also when HQ is closed. Plan:
// openspec/changes/hq-rings-the-phone/design.md. Before this, an alarm was one email, and Gmail can hold an email back for hours.
// Each browser that turned HQ's alerts on has its own KV entry (binding BACKUP), so two that join in one minute never push each
// other off: `alarm/phone/<hash>` { endpoint, p256dh, auth, signedAt, seen }. signedAt = the second of its HQ sign-in: "Sign out
// of all devices" ends the older ones, also one that came back from an old copy of the store. seen = the last day HQ opened there.
// The sender and its key are the gym panel's (webpush.js, VAPID_PRIVATE_JWK).
// An alert holds the short `alert` words of its alarm: counts and names of our own pages, never a person.
// R-1245: `alarm/took/<hash>` = the time (ms) when the push company last took an alert for this browser, kept 8 days. That is all
// we know: it says nothing about what the browser showed. A key of its own, so an alarm that reads an old copy of the store can
// never write an old device over a new one. The owner's phone is also alerted through the MettleUp app (appPhone.js).

import { sendAlarmMail } from './alarmMail.js';
import { ringApp, TEST_WORDS } from './appPhone.js';
import { signedOutAt } from './auth.js';
import { b64u, PUSH_HOST, readVapidKey, sendWebPush } from './webpush.js';

export const PHONE_KEYS = 'alarm/phone/';
export const TOOK_KEYS = 'alarm/took/';
/** One alarm rings this many, the ones used last, and as many more as had a dead address. */
export const PHONES_MAX = 3;
/** The list is longer: a phone that was set up again and again leaves old addresses, and they must not push a live one off. */
export const PHONES_KEPT = 6;
/** The most outside calls of one alarm: the browsers, the next ones after dead addresses, and 2 for the phone app. */
export const RING_CALLS = PHONES_MAX * 2 + 2;
/** Emails that were refused while a phone took the alarm: [{ subject, text, at }]. They go out at a later check. */
export const MAIL_WAITS_KEY = 'alarm/mail-waits';
const MAIL_WAITS_MAX = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The page's own pop-up has the same tag (apps/hq/public/app.js), so an open HQ shows one of the two, never both. */
export const NEEDS_TAG = 'hq-needs';
export const ALERT_TITLE = 'MettleUp HQ';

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

/**
 * The alert of an alarm: always the same title, and its own short words (R-1245: Chrome on Android reads them and can cover an
 * alert that looks like spam, so no web address, no order to do something, no "TEST:"). PURE.
 */
export function popUp({ subject, alert }, tag) {
  return { title: ALERT_TITLE, body: String(alert || subject), tag: tag || `hq-${subject}`.slice(0, 80) };
}

const keepTook = (env, name, now) => env.BACKUP.put(name.replace(PHONE_KEYS, TOOK_KEYS), String(now), { expirationTtl: (8 * DAY_MS) / 1000 });

/** One change in the store that may fail: the alarm itself went out. */
async function tryStore(what, job) {
  try {
    await job();
  } catch (e) {
    console.warn(`[alarm-phones] ${what}`, e instanceof Error ? e.message : 'error');
  }
}

/** Send to these browsers now. -> { took: their addresses, dead: a number }. An address that no longer exists loses its entry. Never throws. */
async function ring(env, list, message, { fetchImpl = fetch, now = Date.now() } = {}) {
  const jwk = readVapidKey(env.VAPID_PRIVATE_JWK);
  if (!jwk) {
    console.error('[alarm-phones] not rung: VAPID_PRIVATE_JWK is not set');
    return { took: [], dead: 0 };
  }
  // 24 hours: a phone that is off for the night still gets it in the morning.
  const results = await Promise.all(list.map((p) => sendWebPush(p, message, { jwk, subject: 'https://mettleup.fit', fetchImpl, now, ttl: DAY_MS / 1000 })));
  for (const [i, { name }] of list.entries()) {
    if (!name) continue;
    if (results[i].gone) await tryStore('an old address could not be taken out', () => env.BACKUP.delete(name));
    else if (results[i].ok) await tryStore('the time of this alert could not be kept', () => keepTook(env, name, now));
  }
  return { took: list.filter((x, i) => results[i].ok).map((p) => p.endpoint), dead: results.filter((r) => r.gone).length };
}

/** Send to the browsers used last; when addresses of them are dead, to as many of the next ones. -> { asked, took, ends: the addresses that took it } */
async function ringBrowsers(env, list, message, deps) {
  const first = list.slice(0, PHONES_MAX);
  if (first.length === 0) return { asked: 0, took: 0, ends: [] };
  const one = await ring(env, first, message, deps);
  const next = list.slice(PHONES_MAX, PHONES_MAX + one.dead);
  const two = next.length > 0 ? await ring(env, next, message, deps) : { took: [], dead: 0 };
  // A dead address is no device: it does not count.
  const ends = [...one.took, ...two.took];
  return { asked: first.length + next.length - one.dead - two.dead, took: ends.length, ends };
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

/** The browsers and the phone app at the same time. -> { browsers: { asked, took }, app: { asked, took } }. Never throws. */
async function ringAll(env, words, { tag, first = null, ...deps }) {
  const browserJob = async () => {
    try {
      const list = await phones(env);
      return await ringBrowsers(env, first ? [...list.filter((p) => p.endpoint === first), ...list.filter((p) => p.endpoint !== first)] : list, popUp(words, tag), deps);
    } catch (e) {
      console.error('[alarm-phones] not rung', e instanceof Error ? e.message : 'error');
      return { asked: 0, took: 0, ends: [] };
    }
  };
  const [browsers, app] = await Promise.all([browserJob(), ringApp(env, words.alert || words.subject, { ...deps, tag: popUp(words, tag).tag })]);
  // "took": the push company has it. If the device showed it, nobody tells us.
  if (browsers.asked + app.asked > 0) console.log(`[alarm-phones] browsers: ${browsers.took} of ${browsers.asked} took it, phone app: ${app.took} of ${app.asked}`);
  return { browsers, app };
}

/**
 * Tell the owner: the email, his browsers and the MettleUp app on his phone, at the same time. `words`: { subject, text } for
 * the email, `alert` for the others. True = the alarm does not come again in 10 minutes: the email went, or a device took it
 * and the email is kept for the next check. `quiet`: the email alone. Never throws.
 */
export async function tellOwner(env, words, { fetchImpl = fetch, now = Date.now(), tag, quiet = false } = {}) {
  const [mailed, rung] = await Promise.all([
    sendAlarmMail(env, words),
    env?.BACKUP && !quiet ? ringAll(env, words, { fetchImpl, now, tag }) : null,
  ]);
  return mailed || (Boolean(rung) && rung.browsers.took + rung.app.took > 0 && (await keepMail(env, words, now)));
}

/**
 * "Send me a test": all ways, the browser in his hand (`endpoint`) first. No email. -> { browsers: { asked, took }, app:
 * { asked, took, outcome? }, here: did the browser in his hand take it }. Never throws.
 */
export async function sendTest(env, { endpoint = null, fetchImpl = fetch, now = Date.now() } = {}) {
  const { browsers, app } = await ringAll(env, { subject: 'test', alert: TEST_WORDS }, { tag: 'hq-test', first: endpoint, fetchImpl, now });
  return { browsers: { asked: browsers.asked, took: browsers.took }, app, here: browsers.ends.includes(endpoint) };
}

/**
 * This browser wants the alarms. -> { isNew, took, lastAt }: `lastAt` = when the push company last took an alert for it, or
 * null when we do not know. A new one gets a first alert at once, and only one that the push company took is saved: a failed
 * one is tried again. `was`: the address that this browser had before. `signedAt`: the second of its HQ sign-in (auth.js).
 */
// `logged` (api.js, R-1249) writes the Log line around the change of a phone that is new; a known phone writes none.
export async function addPhone(env, phone, { signedAt, was = null, fetchImpl = fetch, now = Date.now(), logged = (change) => change() }) {
  const name = await keyOf(phone.endpoint);
  const row = { ...phone, signedAt, seen: now };
  const old = await env.BACKUP.get(name, 'json');
  if (old && old.p256dh === phone.p256dh && old.auth === phone.auth && old.signedAt > (await signedOutAt(env))) {
    if (now - old.seen >= DAY_MS || signedAt > old.signedAt) await env.BACKUP.put(name, JSON.stringify(row));
    return { isNew: false, took: true, lastAt: Number(await env.BACKUP.get(name.replace(PHONE_KEYS, TOOK_KEYS))) || null };
  }
  return logged(() => addNewPhone(env, { phone, name, row }, { was, fetchImpl, now }));
}

async function addNewPhone(env, { phone, name, row }, { was, fetchImpl, now }) {
  const hello = popUp({ alert: 'This device now gets the alerts of HQ.' }, 'hq-alerts-on');
  if ((await ring(env, [row], hello, { fetchImpl, now })).took.length === 0) return { isNew: true, took: false, lastAt: null };
  await env.BACKUP.put(name, JSON.stringify(row));
  await tryStore('the time of the first alert could not be kept', () => keepTook(env, name, now));
  // The phone is saved here, so a fault from now on must not say "Not saved" (R-1249); the next new phone tries again.
  await tryStore('an old phone could not be taken out', async () => {
    if (was && was !== phone.endpoint) await env.BACKUP.delete(await keyOf(was));
    // Devices that were not used for the longest time make room: a list that only grows would hide a dead one.
    for (const p of (await phones(env)).filter((x) => x.name !== name).slice(PHONES_KEPT - 1)) await env.BACKUP.delete(p.name);
  });
  return { isNew: true, took: true, lastAt: now };
}

/** "Sign out of all devices": a lost phone must not get alarms. The owner's own phone comes back when HQ opens on it again. */
export async function forgetPhones(env) {
  for (const { name } of (await env.BACKUP.list({ prefix: PHONE_KEYS })).keys) await env.BACKUP.delete(name);
}
