// R-1403 (28 Dec 2026): may the front desk type the code of a new member now? Only while WhatsApp is down.
// Setting DESK_CODE (wrangler.jsonc): "off" (as built; every other word too), "auto", "on" (open always, for a test).
//
// "auto" is open while our own watch (whatsappStatus.js) says 'number', or 'silent' with people on 3 networks, or Meta refuses
// our key and somebody waited 10 minutes; and 30 minutes after the last time that one of them was true (D1 desk_door, one row).
// 'setup' keeps it closed: no phone gets a code then. 'database' changes nothing: what stood in the cache still counts.

import { whatsappNow } from './whatsappStatus.js';

export const DOOR_OPEN_MS = 30 * 60_000;
const WRITE_MS = 60_000;
const CLOSED = Object.freeze({ open: false, down: null });
const KEPT = () => new Request('https://cache.forgeai/desk-door');

/**
 * -> { open, down }. `down`: null, 'number' (Meta says that our number is not connected) or 'silent' (messages do not come, or
 * our key is refused). With "off" nothing is read, but with `tell` (the app's waiting screen) `down` is true to the facts also then:
 * the door is about the desk only. Never throws.
 */
export async function deskDoor(env, { now = Date.now(), fetcher = fetch, cache = globalThis.caches?.default, log = console, tell = false } = {}) {
  const setting = env?.DESK_CODE;
  const off = setting !== 'on' && setting !== 'auto';
  if (off && !tell) return CLOSED;
  const w = await whatsappNow(env, { now, fetcher, cache, log });
  let down = null;
  if (w.down === 'number' || (w.down === 'silent' && w.spread)) down = w.down;
  else if (w.on && !w.down && w.replies === 'token' && w.waited) down = 'silent';
  if (off) return { open: false, down };
  if (setting === 'on') return { open: true, down };
  if (!w.on || w.down === 'setup') return CLOSED;
  let until = null;
  try {
    if (down) {
      const r = await env.WEB.prepare('INSERT INTO desk_door (id, down_at) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET down_at = excluded.down_at WHERE excluded.down_at - desk_door.down_at >= ?2')
        .bind(now, WRITE_MS)
        .run();
      if (Number(r?.meta?.changes ?? 0) > 0) await keep(cache, now + DOOR_OPEN_MS, now, log);
      return { open: true, down };
    }
    const row = await env.WEB.prepare('SELECT down_at FROM desk_door WHERE id = 1').first();
    until = row ? Number(row.down_at) + DOOR_OPEN_MS : 0;
  } catch (e) {
    log.warn('[desk-code] the door could not be read or written (apply D1 migration 0022)', e instanceof Error ? e.message : 'error');
    if (down) return { open: true, down };
    until = await keptUntil(cache);
  }
  return { open: now < until, down: null };
}

/** The end of the open time, also in this Cloudflare place: for a moment when D1 does not answer. */
async function keep(cache, until, now, log) {
  try {
    if (cache) await cache.put(KEPT(), new Response(JSON.stringify({ until }), { headers: { 'Cache-Control': `max-age=${Math.ceil((until - now) / 1000)}` } }));
  } catch (e) {
    log.warn('[desk-code] the door could not be kept', e instanceof Error ? e.message : 'error');
  }
}

async function keptUntil(cache) {
  try {
    const hit = cache && (await cache.match(KEPT()));
    return hit ? Number((await hit.json()).until) || 0 : 0;
  } catch {
    return 0; // quiet: no kept answer means closed
  }
}
