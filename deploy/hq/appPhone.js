// R-1245 (24 Dec 2026): HQ also rings the owner's phone through the MettleUp app. Plan:
// openspec/changes/hq-rings-the-app/design.md. Chrome on Android can cover or lose a browser alert, and we cannot see that;
// the gym's messages reach the same phone through the app (push.js), so an alarm goes that way too.
// Which phone: he sends any message from the app ("Help and feedback"), picks it in HQ, and says that the test showed. The
// address is the one the app put in that message, the same one HQ uses for "The MettleUp team replied". No gym data is read,
// and the page never gets the address.
// KV (binding BACKUP): `alarm/app-phone` { to, addedAt, signedAt } or { off: true }; `alarm/app-phone-seen`
// { addedAt, tookAt?, deadAt? } = what the alarms learned. Two keys, so an alarm can never bring a removed phone back.

import { signedOutAt } from './auth.js';
import { fcmHqMessage, sendOne } from './push.js';
import { CALL_ME_SCREEN } from './web.js';

export const APP_KEY = 'alarm/app-phone';
export const APP_SEEN_KEY = 'alarm/app-phone-seen';
export const ADDED_NOTE = 'HQ alerts: phone added';
/** The messages the card offers: this young, and this many. */
const FRESH_MS = 10 * 60_000;
const LIST_MAX = 3;
/** "Yes, it showed" may come this long after the message. */
const ANSWER_MS = 60 * 60_000;
const FIRST_WORDS = 80;
export const TEST_WORDS = 'This is a test. Alerts of HQ reach this device.';

/** The phone that gets the alarms, or null: none, taken off, or added before the last "Sign out of all devices". */
async function savedPhone(env) {
  const row = await env.BACKUP.get(APP_KEY, 'json');
  if (!row || row.off || typeof row.to !== 'string' || !row.to) return null;
  return row.signedAt > (await signedOutAt(env)) ? row : null;
}

/** What the alarms learned about this phone. Something about a phone from before does not count. */
async function learned(env, row) {
  const seen = await env.BACKUP.get(APP_SEEN_KEY, 'json');
  return seen && seen.addedAt === row.addedAt ? seen : { addedAt: row.addedAt };
}

/** For the card. -> { state: 'none' | 'on' | 'dead', lastAt? }: `lastAt` = when Google last took an alert for it. */
export async function appPhoneState(env) {
  const row = await savedPhone(env);
  if (!row) return { state: 'none' };
  const seen = await learned(env, row);
  return seen.deadAt ? { state: 'dead' } : { state: 'on', lastAt: seen.tookAt ?? row.addedAt };
}

/** Send one alert to the phone app. -> { asked, took, outcome? }. A dead address is kept as dead and never asked again. Never throws. */
export async function ringApp(env, words, { fetchImpl = fetch, now = Date.now(), tag } = {}) {
  try {
    const row = env?.BACKUP ? await savedPhone(env) : null;
    if (!row) return { asked: 0, took: 0 };
    const seen = await learned(env, row);
    if (seen.deadAt) return { asked: 0, took: 0, outcome: 'dead' };
    const outcome = await sendOne(env, fcmHqMessage(words, row.to, tag), { fetchImpl, now });
    if (outcome === 'sent' || outcome === 'dead') {
      try {
        await env.BACKUP.put(APP_SEEN_KEY, JSON.stringify({ ...seen, ...(outcome === 'sent' ? { tookAt: now } : { deadAt: now }) }));
      } catch (e) {
        console.warn('[app-phone] the time of this alert could not be kept', e instanceof Error ? e.message : 'error');
      }
    }
    return { asked: 1, took: outcome === 'sent' ? 1 : 0, outcome };
  } catch (e) {
    console.error('[app-phone] not sent', e instanceof Error ? e.message : 'error');
    return { asked: 0, took: 0 };
  }
}

/** The newest messages of the member app, for "Which message is yours?". Never an address. */
export async function newestAppMessages(db, now) {
  const { results } = await db
    .prepare(`SELECT id, at, text, (push_to <> '') AS can_push FROM feedback WHERE source = 'member' AND status <> 'done' AND screen <> '${CALL_ME_SCREEN}' AND at >= ? ORDER BY id DESC LIMIT ${LIST_MAX}`)
    .bind(new Date(now - FRESH_MS).toISOString())
    .all();
  return (results || []).map((r) => {
    const words = String(r.text || '').replace(/\s+/g, ' ').trim();
    return { id: r.id, at: r.at, words: words.length > FIRST_WORDS ? `${words.slice(0, FIRST_WORDS - 1)}…` : words, canPush: Boolean(r.can_push) };
  });
}

/** The address in one message of the member app that is young enough, or ''. null: no such message. */
async function addressOf(db, id, now) {
  const row = await db
    .prepare("SELECT push_to FROM feedback WHERE id = ? AND source = 'member' AND at >= ?")
    .bind(id, new Date(now - ANSWER_MS).toISOString())
    .first();
  return row ? String(row.push_to || '') : null;
}

/** A test to the phone of this message. Nothing is saved. -> 'sent' | 'dead' | 'retry' | ... (sendOne) | 'no-address' | 'gone' */
export async function testAppPhone(env, id, { fetchImpl = fetch, now = Date.now() } = {}) {
  const to = await addressOf(env.WEB, id, now);
  if (to === null) return 'gone';
  return to ? sendOne(env, fcmHqMessage(TEST_WORDS, to, 'hq-test'), { fetchImpl, now }) : 'no-address';
}

/** "Yes, it showed": this phone gets the alarms from now on, and the message is no open question. True when it is saved. */
export async function addAppPhone(env, id, { signedAt, now = Date.now() }) {
  const to = await addressOf(env.WEB, id, now);
  if (!to) return false;
  await env.BACKUP.put(APP_KEY, JSON.stringify({ to, addedAt: now, signedAt }));
  try {
    await env.WEB.prepare("UPDATE feedback SET status = 'done', note = ?, push_to = '', sorted_at = ? WHERE id = ?")
      .bind(ADDED_NOTE, new Date(now).toISOString(), id)
      .run();
  } catch (e) {
    console.warn('[app-phone] the message could not be marked done', e instanceof Error ? e.message : 'error');
  }
  return true;
}

/** "Take this phone off" and "Sign out of all devices". Written, not deleted: a run with an old copy sees it sooner. */
export async function forgetAppPhone(env) {
  await env.BACKUP.put(APP_KEY, JSON.stringify({ off: true }));
}
