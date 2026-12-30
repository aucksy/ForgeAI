// R-1405, R-1409: MettleUp Plus free for life has a fixed number of places for each phone type. HQ tells the owner when few are
// left, when none is free, when places come back, and when the gifts for all time end, so that he changes the reel and the posts.
// Every 10 minutes (worker.js everyMinute, after the pop-ups) HQ reads the totals (hq_plus_life, 0231). For each pool one KV
// entry (binding BACKUP) holds what he was told: few, full, last, last-full or closed; no entry = nothing. It changes only after a send
// that worked. At night only "none is free" and "the gifts are over" go out.
// A gym server without 0231 answers without `pools`: then the way of 0228 stays, one pool, 180 and all.
// Never throws. No person in here: only numbers and the switch.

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

/** The note of one pool. PURE. */
export const poolKey = (phone) => `${PLUS_LIFE_KEY}-${phone}`;
const POOL_NAMES = { android: 'Android', iphone: 'iPhone' };
/** Few gifts for all time are left. */
const LAST_GIFTS = 20;
/** Few places are left; and so many must be free before "free again", so that members who come and go ring nothing. */
const FEW_PLACES = 20;
const FREE_AGAIN = 30;
const are = (n, one, many) => `${n} ${n === 1 ? `${one} is` : `${many} are`}`;

/** What to do for one pool: { note, mail }, mail null = only the note changes; or null. `told`: its note, '' = nothing. PURE. */
export function poolNews(pool, told = '', atNight = false) {
  const { phone, places, given, inUse, most } = pool ?? {};
  const name = POOL_NAMES[phone];
  if (!name || ![places, given, inUse].every(Number.isInteger) || places < 1) return null;
  const left = Number.isInteger(most) ? most - given : Infinity;
  const open = places - inUse;
  // He made the limit bigger in HQ: the old word about the end is not true any more.
  const known = (told === 'closed' && left > 0) || (told.startsWith('last') && left > LAST_GIFTS) ? '' : told;
  const news = (note, subject, text) => ({ note, mail: { subject: `Plus for life on ${name}: ${subject}`, text } });
  if (left <= 0) {
    return known === 'closed' ? null : news('closed', `all ${most} gifts are given`, `No new member on ${name} gets it any more. Take the offer out of the reel and the posts.`);
  }
  if (left <= LAST_GIFTS && !known.startsWith('last') && !atNight) {
    return news('last', `${left} of ${most} gifts ${left === 1 ? 'is' : 'are'} left`, `After that no new member on ${name} gets it. Plan to take the offer out of the reel and the posts.`);
  }
  // After "last" he hears one time that no place is free, and then only that the gifts are over.
  if (known === 'last-full' || (known === 'last' && open > 0)) return null;
  if (open <= 0) {
    return known === 'full' ? null : news(known === 'last' ? 'last-full' : 'full', `all ${places} places are in use`, `New members on ${name} do not get it now. Places come back when members join a gym. Change the reel and the posts.`);
  }
  if (open >= FREE_AGAIN && known === 'full') {
    return atNight ? null : news('', `${open} places are free again`, 'You can put the offer back in the reel and the posts.');
  }
  if (open <= FEW_PLACES && known === '' && !atNight) {
    return news('few', `${inUse} of ${places} places are in use`, `${are(open, 'place', 'places')} left. Change the reel and the posts soon.`);
  }
  return known !== told || (open >= FREE_AGAIN && known === 'few') ? { note: '', mail: null } : null;
}

/** Can this run at all? PURE. */
export function plusLifeOn(env) {
  return Boolean(env && env.BACKUP && env.SUPABASE_URL && env.SUPABASE_HQ_KEY);
}

/** The one pool of 0228: { level, subject, text }, or null. `told`: the highest number that he was told. PURE. */
export function plusLifeMail({ places, taken }, told) {
  if (!Number.isInteger(places) || !Number.isInteger(taken) || places < 1) return null;
  if (taken >= places) {
    return { level: places, subject: `Plus for life: all ${places} places are given`, text: 'New members do not get it any more. Take the offer out of the reel and the posts.' };
  }
  if (taken < WARN_AT || told >= WARN_AT) return null;
  const left = places - taken;
  return { level: WARN_AT, subject: `Plus for life: ${taken} of ${places} places are given`, text: `${left} ${left === 1 ? 'place is' : 'places are'} left. Change the reel and the posts soon.` };
}

/** The note of a pool. Android had the one note of 0228 before: 180 = few, more = full. */
async function toldOf(env, phone) {
  const note = await env.BACKUP.get(poolKey(phone));
  if (note !== null || phone !== 'android') return note ?? '';
  const old = Number(await env.BACKUP.get(PLUS_LIFE_KEY)) || 0;
  return old > WARN_AT ? 'full' : old ? 'few' : '';
}

async function onePool(env, pool, deps) {
  try {
    const news = poolNews(pool, await toldOf(env, pool.phone), night(deps.now));
    if (!news || (news.mail && !(await tellOwner(env, news.mail, deps)))) return;
    // An empty note stays an entry: the old note of 0228 is then not read again.
    await env.BACKUP.put(poolKey(pool.phone), news.note);
  } catch (e) {
    console.error('[plus-life-alarm] failed', e instanceof Error ? e.message : 'error');
  }
}

/** One look. Never throws. `now` in ms. */
export async function runPlusLifeAlarm(env, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!plusLifeOn(env)) return;
  try {
    const seen = await rpc(env, 'hq_plus_life', {}, { fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(ASK_MS) }) });
    if (Array.isArray(seen?.pools)) {
      // One after the other: the second send has the key of the first (push.js keeps it).
      if (seen.on === true) for (const pool of seen.pools) await onePool(env, pool, { fetchImpl, now });
      return;
    }
    const told = Number(await env.BACKUP.get(PLUS_LIFE_KEY)) || 0;
    if (told > WARN_AT) return; // he knows that all places are given
    const mail = seen && plusLifeMail(seen, told);
    if (!mail || (mail.level === WARN_AT && night(now))) return;
    const { level, ...words } = mail;
    if (await tellOwner(env, words, { fetchImpl, now })) await env.BACKUP.put(PLUS_LIFE_KEY, String(level));
  } catch (e) {
    console.error('[plus-life-alarm] failed', e instanceof Error ? e.message : 'error');
  }
}
