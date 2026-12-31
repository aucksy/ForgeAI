// R-1408 (F651): may the website name "MettleUp Plus, free for life"? The page /get-app asks through the gym panel's Worker
// (deploy/panel/appLink.js, service binding HQ_PUSH), so the card comes and goes with the switch in HQ, without a deploy.
//
//   GET /plus-life/status, no sign-in  -> { open, iphone }, each true or false, and nothing else: no number, no person.
//
// open = the offer runs and at least 10 Android places are free; iphone = the same for the iPhone places (R-1409). A gym server
// without 0231 has one pool: open is that pool, iphone is false. It is the same line as the app's promise (0228 member_plus_life_ask), so
// nobody reads the offer here on the day it fills. An answer is kept 10 minutes, a failed look 1 minute (it says "no").

import { rpc } from './db.js';

export const FEW_LEFT = 10;
const KEEP_S = 600;
const FAILED_S = 60;
const ASK_MS = 5_000;
const KEY = 'https://hq.mettleup.fit/plus-life/status';

/** { open, iphone } from the answer of hq_plus_life. PURE. */
export function plusLifeOpen(seen) {
  const on = seen?.on === true;
  if (Array.isArray(seen?.pools)) {
    const free = (phone) => on && seen.pools.some((p) => p?.phone === phone && Number.isInteger(p.free) && p.free >= FEW_LEFT);
    return { open: free('android'), iphone: free('iphone') };
  }
  return { open: on && Number.isInteger(seen.places) && Number.isInteger(seen.taken) && seen.places - seen.taken >= FEW_LEFT, iphone: false };
}

export async function plusLifeStatus(env, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  const kept = await cache?.match(KEY).catch(() => undefined);
  if (kept) return kept;
  let says = { open: false, iphone: false };
  let keep = KEEP_S;
  try {
    says = plusLifeOpen(await rpc(env, 'hq_plus_life', {}, { fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(ASK_MS) }) }));
  } catch (e) {
    console.error('[plus-life] status not read', e instanceof Error ? e.message : 'error');
    keep = FAILED_S;
  }
  const res = new Response(JSON.stringify(says), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${keep}` } });
  await cache?.put(KEY, res.clone()).catch(() => undefined);
  return res;
}
