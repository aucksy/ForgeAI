// R-1236 (audit C-24): the nightly clean-up deletes old records, as the privacy notice promises. When a part of it fails, it was only
// written in the log of the server, so it could stop for weeks and nobody was told. This file keeps ONE small KV record (binding
// BACKUP, key cleanup/last) after each night. HQ's "Needs you" shows one line for the parts that failed on two nights in a row or more
// (one bad night is made good by the next one: every part deletes by age), and when no clean-up came to its end for 54 hours.
// The words are in apps/hq/public/logic.js (cleanupLines). Never throws. No member data, no key.

export const CLEANUP_KEY = 'cleanup/last';
/** A part is told from this many bad nights in a row. */
export const TELL_AFTER_NIGHTS = 2;
/** No record for this long: two nights did not come to their end. */
export const SILENT_AFTER_MS = 54 * 60 * 60 * 1000;
/** The parts, in the order of the words. */
export const PARTS = ['server', 'web', 'keep', 'door', 'ai', 'tests', 'codes'];

/**
 * The panel's own clean-up runs in another Worker (deploy/panel/worker.js), so HQ looks at its RESULT: crash reports are kept 90 days
 * and WhatsApp codes 2 days. Rows older than that plus 2 days = that clean-up does not work. R-1329: a locked number goes within 30
 * minutes (phoneInbound.js), so one still there 60 minutes after its message says the same. { old } or { error: 'failed' }. Never throws.
 */
export async function panelLeftovers(db, now = new Date()) {
  const day = 24 * 60 * 60 * 1000;
  const t = now.getTime();
  try {
    const crash = await db.prepare("SELECT 1 AS x FROM feedback WHERE status = 'crash' AND at < ? LIMIT 1").bind(new Date(t - 92 * day).toISOString()).first();
    const code = await db.prepare('SELECT 1 AS x FROM phone_codes WHERE created_at < ? LIMIT 1').bind(t - 4 * day).first();
    const tap = await db.prepare('SELECT 1 AS x FROM phone_inbound WHERE created_at < ? LIMIT 1').bind(t - 4 * day).first();
    const box = await db.prepare('SELECT 1 AS x FROM phone_inbound WHERE sender_box IS NOT NULL AND verified_at < ? LIMIT 1').bind(t - 60 * 60 * 1000).first();
    return { old: Boolean(crash || code || tap || box) };
  } catch (e) {
    console.error('[hq-cron] the panel clean-up could not be read', why(e));
    return { error: 'failed' };
  }
}

const why = (e) => (e instanceof Error ? e.message : 'error');
const failed = (x) => Boolean(x) && x.error === 'failed';

/**
 * The parts that deleted nothing or not all: `out` is what nightly() gives, or null when the gym server's own clean-up
 * failed (the parts after it do not run then). PURE.
 */
export function failedParts(out, web = null, codes = null) {
  const codesBad = failed(codes) || Boolean(codes && codes.old);
  if (!out) return PARTS.filter((p) => (p === 'web' ? failed(web) : p !== 'codes' || codesBad));
  const keep = out.keepRules || {};
  const bad = {
    web: failed(web),
    // Skipped because there was no copy that night: nothing was deleted then too.
    keep: failed(keep) || keep.ok === false || Boolean(keep.skipped),
    door: failed(out.doorOld) || Boolean(out.doorOld && out.doorOld.overLimit),
    ai: failed(out.aiOld),
    tests: failed(out.qaGyms),
    codes: codesBad,
  };
  return PARTS.filter((p) => bad[p]);
}

/** The record after a night: { at, parts: { <part>: { nights, since } } }, only the parts that failed now. PURE. */
export function nextCleanup(before, bad, now) {
  const at = now.toISOString();
  const was = (before && before.parts) || {};
  return { at, parts: Object.fromEntries(bad.map((p) => [p, was[p] ? { nights: was[p].nights + 1, since: was[p].since } : { nights: 1, since: at }])) };
}

export async function noteCleanup(env, bad, now = new Date()) {
  if (!env.BACKUP) return;
  try {
    await env.BACKUP.put(CLEANUP_KEY, JSON.stringify(nextCleanup(await env.BACKUP.get(CLEANUP_KEY, 'json'), bad, now)));
  } catch (e) {
    console.error('[hq-cron] clean-up record not written', why(e));
  }
}

/** For /api/needs: { failed: [part], nights, since } (the longest one), { silentSince }, or null when all is well or it cannot be read. */
export async function cleanupAlert(env, now = new Date()) {
  if (!env.BACKUP) return null;
  try {
    const r = await env.BACKUP.get(CLEANUP_KEY, 'json');
    if (!r) return null; // before the first night with this code
    if (now.getTime() - Date.parse(r.at) > SILENT_AFTER_MS) return { silentSince: r.at };
    const long = PARTS.filter((p) => r.parts[p] && r.parts[p].nights >= TELL_AFTER_NIGHTS);
    if (!long.length) return null;
    const first = long.map((p) => r.parts[p]).reduce((a, b) => (b.nights > a.nights ? b : a));
    return { failed: long, nights: first.nights, since: first.since };
  } catch (e) {
    console.error('[hq-api] needs: clean-up record not readable', why(e));
    return null;
  }
}
