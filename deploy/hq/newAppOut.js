// R-1408: is app 0.89.0 on Google Play for everyone? The help pages about check-in by location are true only from then on, and
// the help must open them without a new deploy (deploy/panel/switches.js withNewApp asks here, service binding HQ_PUSH).
//
//   GET /new-app/status, no sign-in  -> { out: true | false } and nothing else: no number, no person.
//
// No server can ask Google Play for this. But the owner starts "MettleUp Plus for life" in HQ only when 0.89.0 is out for
// everyone (R-1405). So out = the offer runs, or a gift was given, or the owner's switch was moved at all: the offer began
// as "off" (0228, live on 29 Dec 2026), so its first move is always a start. It stays true after the offer stops or is full.
// An answer is kept 10 minutes, a failed look 1 minute (it says "no").

import { rpc } from './db.js';

const KEEP_S = 600;
const FAILED_S = 60;
const ASK_MS = 5_000;
const KEY = 'https://hq.mettleup.fit/new-app/status';

/** The offer was put on the server, switched off, before this moment; only the owner's switch moves `changedAt` after it. */
const OFFER_MADE = Date.parse('2026-12-30T00:00:00Z');

/** From the answer of hq_plus_life, with (0231) or without (0228) `pools`. PURE. */
export function newAppOut(seen) {
  const given = (n) => Number.isInteger(n) && n > 0;
  return seen?.on === true || Date.parse(seen?.changedAt) > OFFER_MADE || given(seen?.taken) || (Array.isArray(seen?.pools) && seen.pools.some((p) => given(p?.given)));
}

export async function newAppStatus(env, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  const kept = await cache?.match(KEY).catch(() => undefined);
  if (kept) return kept;
  let out = false;
  let keep = KEEP_S;
  try {
    out = newAppOut(await rpc(env, 'hq_plus_life', {}, { fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(ASK_MS) }) }));
  } catch (e) {
    console.error('[new-app] status not read', e instanceof Error ? e.message : 'error');
    keep = FAILED_S;
  }
  const res = new Response(JSON.stringify({ out }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${keep}` } });
  await cache?.put(KEY, res.clone()).catch(() => undefined);
  return res;
}
