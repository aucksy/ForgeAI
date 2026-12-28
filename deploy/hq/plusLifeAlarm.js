// R-1405 (28 Dec 2026): MettleUp Plus free for life has a fixed number of places. HQ tells the owner one time when few are left,
// and one time when all are given, so that he changes the reel and the posts.
// Every 10 minutes (worker.js everyMinute, after the pop-ups) HQ reads the totals (hq_plus_life, 0228). One KV entry (binding
// BACKUP) holds the highest number that he was told: WARN_AT, or all the places. It is written only after a send that worked.
// "Few are left" waits for the morning; "all are given" goes out at once. After that one, HQ asks nothing any more.
// Never throws. No person in here: only the places, the taken places and the switch.

import { tellOwner } from './alarmPhones.js';
import { rpc } from './db.js';
import { night } from './needsMail.js';

export const PLUS_LIFE_KEY = 'alarm/plus-life';
export const WARN_AT = 180;
/** One call to the gym server; worker.js takes it off the pop-ups' budget. */
export const PLUS_LIFE_CALLS = 1;
const ASK_MS = 10_000;

/** At :06, :16 ... (the other jobs use the minutes that end in 1, 3, 5, 7 and 8). PURE. */
export function plusLifeDue(nowMs) {
  return new Date(nowMs).getUTCMinutes() % 10 === 6;
}

/** Can this run at all? PURE. */
export function plusLifeOn(env) {
  return Boolean(env && env.BACKUP && env.SUPABASE_URL && env.SUPABASE_HQ_KEY);
}

/** What to tell: { level, subject, text }, or null. `told`: the highest number that he was told. PURE. */
export function plusLifeMail({ places, taken }, told) {
  if (!Number.isInteger(places) || !Number.isInteger(taken) || places < 1) return null;
  if (taken >= places) {
    return { level: places, subject: `Plus for life: all ${places} places are given`, text: 'New members do not get it any more. Take the offer out of the reel and the posts.' };
  }
  if (taken < WARN_AT || told >= WARN_AT) return null;
  const left = places - taken;
  return { level: WARN_AT, subject: `Plus for life: ${taken} of ${places} places are given`, text: `${left} ${left === 1 ? 'place is' : 'places are'} left. Change the reel and the posts soon.` };
}

/** One look. Never throws. `now` in ms. */
export async function runPlusLifeAlarm(env, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!plusLifeOn(env)) return;
  try {
    const told = Number(await env.BACKUP.get(PLUS_LIFE_KEY)) || 0;
    if (told > WARN_AT) return; // he knows that all places are given
    const seen = await rpc(env, 'hq_plus_life', {}, { fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(ASK_MS) }) });
    const mail = seen && plusLifeMail(seen, told);
    if (!mail || (mail.level === WARN_AT && night(now))) return;
    const { level, ...words } = mail;
    if (await tellOwner(env, words, { fetchImpl, now })) await env.BACKUP.put(PLUS_LIFE_KEY, String(level));
  } catch (e) {
    console.error('[plus-life-alarm] failed', e instanceof Error ? e.message : 'error');
  }
}
