// The nightly backup of the gym data (launch audit 3 Nov 2026, ops #1 / owner #1; R-844, 9 Dec 2026). Runs inside
// HQ's existing 03:00 India-time Cron Trigger (worker.js scheduled), BEFORE the nightly clean-up, so the copy still
// holds what the clean-up removes. No paid feature:
//   - the read: ONE call to hq_backup_snapshot() (migrations 0052 + 0135 + 0169 + 0170) with the HQ key this Worker already
//     holds (SUPABASE_HQ_KEY, service_role). Every table is read from ONE moment of the database (0135), so a payment
//     and its receipt are both in a copy or both out. One call stays inside the free plan's 50 outside calls per run.
//     Time limit (F463, 0170): the function is cut at 8 s, so a copy that has grown too big fails and says so. 0169's
//     55 s let it run until the live server restarted (22 Dec 2026).
//     Never run a copy by hand after 18:30 UTC on a night-run day: the bucket lock keeps that India day's first copy,
//     so the 03:00 run would then fail to write its parts.
//   - the store (R-844, owner's pick 1B): Cloudflare R2 in a SECOND, separate Cloudflare account (r2s3.js), when its
//     four values are set; until then Cloudflare KV, binding BACKUP, exactly as before. The answer is stored byte for
//     byte, never parsed or compressed here (a run has 10 ms of CPU). It is cut into 20 MB parts and EACH PART IS
//     WRITTEN AS SOON AS IT FILLS, so the Worker's memory holds one part, never the whole copy.
//   - the web database (R-844): the panel's Cloudflare D1 database forgeai-web (online payments, payment links, sealed
//     payment-company keys, leads, help questions) is copied the same night, read through HQ's own WEB binding, as
//     ONE file web/<day>.json, without the panel's sign-in codes (WEB_LEFT_OUT). It is taken even when the gym copy fails, and the reverse.
//   - 7 days: KV keys carry a 7-day expiry; in R2 the bucket's own lifecycle rule deletes each day after 6 days. This
//     Worker never deletes a copy (its key cannot); it only reports a day that is too old (privacy page: backups expire
//     within 7 days; owner, 4 Nov 2026).
// Keys:   snap/<India day>/part/<n>   the gym copy, in order (join the parts to get the JSON back)
//         snap/<India day>/meta       { format, at, bytes, parts, readMs }  written LAST: no meta = an unfinished copy
//         web/<India day>.json        the web database: { format, takenAt, counts, tables }
//         status (KV, always)         the last run: { ok, at, error?, lastGoodAt, lastGoodDay, bytes, parts, readMs,
//                                     store, web: { ok, bytes, tables, rows, error? } } (read by /backup/status, the
//                                     watch, and backupWatch.js for HQ's "Needs you")
// Restore: scripts/backup/restore.mjs; the drill: docs/BACKUP-RESTORE.md.
// Without the BACKUP binding (KV namespace not created yet) it logs once and does nothing else.
import { r2Config, r2Store } from './r2s3.js';

export const PART_BYTES = 20 * 1024 * 1024; // under KV's 25 MiB value limit
export const KEEP_SECONDS = 7 * 24 * 60 * 60; // 7 nightly copies; never longer than the 7 days the privacy page promises
export const KEEP_DAYS = 7;
export const FRESH_HOURS = 30; // the watch calls a backup "late" after this (nightly + 6 h of slack)
export const WEB_FORMAT = 'mettleup-web-1';
// R-1224 (F552): the panel's sign-in codes (deploy/panel/migrations/0012) live 10 minutes, so no copy holds them.
export const WEB_LEFT_OUT = ['phone_code_asks', 'phone_codes', 'phone_inbound']; // phone_inbound: "Verify with WhatsApp" tries, kept 2 days

/** The India calendar day of a moment, YYYY-MM-DD. PURE. */
export function indiaDay(now) {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Cut a stream of bytes into parts of at most `size` bytes, without looking inside them (kept for tools). */
export async function readParts(stream, size = PART_BYTES) {
  const parts = [];
  const { total } = await streamParts(stream, size, async (p) => {
    parts.push(p);
  });
  return { parts, total };
}

const SPACE = [0x20, 0x0a, 0x0d, 0x09];

/**
 * Cut a stream into parts of at most `size` bytes and hand each to `onPart(bytes, index)` AS SOON AS IT FILLS
 * (memory holds one part). -> { parts: count, total, last: the last byte that is not white space, as a character }.
 * An empty stream is one empty part.
 */
export async function streamParts(stream, size, onPart) {
  let cur = new Uint8Array(size);
  let used = 0;
  let total = 0;
  let count = 0;
  let last = '';
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (let i = value.length - 1; i >= 0; i--) {
      if (!SPACE.includes(value[i])) {
        last = String.fromCharCode(value[i]);
        break;
      }
    }
    let off = 0;
    while (off < value.length) {
      const n = Math.min(size - used, value.length - off);
      cur.set(value.subarray(off, off + n), used);
      used += n;
      off += n;
      total += n;
      if (used === size) {
        await onPart(cur, count++);
        cur = new Uint8Array(size);
        used = 0;
      }
    }
  }
  if (used > 0 || count === 0) await onPart(cur.slice(0, used), count++);
  return { parts: count, total, last };
}

/** KV as a store: every key expires after 7 days by itself. */
function kvStore(kv) {
  return {
    kind: 'kv',
    put: (key, bytes) => kv.put(key, bytes, { expirationTtl: KEEP_SECONDS }),
  };
}

/** Which store tonight's copy goes to: R2 in the second account when set up, else KV. */
export function pickStore(env, { fetchImpl = fetch } = {}) {
  const cfg = r2Config(env);
  return cfg ? r2Store(cfg, { fetchImpl }) : kvStore(env.BACKUP);
}

/** The day in a stored key (snap/<day>/..., web/<day>.json), or null. PURE. */
export function keyDay(key) {
  const m = /^(?:snap\/(\d{4}-\d{2}-\d{2})\/|web\/(\d{4}-\d{2}-\d{2})\.json$)/.exec(String(key));
  return m ? m[1] || m[2] : null;
}

/** The oldest India day still kept: today and the 6 days before it (7 nights). PURE. */
export function oldestKept(now) {
  return indiaDay(new Date(now.getTime() - (KEEP_DAYS - 1) * 86_400_000));
}

/** Copy every table of the web database, but not WEB_LEFT_OUT, into one JSON file that names those. -> { ok, bytes, tables, rows } or { ok: false, error }. */
export async function copyWeb(db, store, day, at) {
  if (!db) return { ok: null, error: 'no web database binding' };
  try {
    const list = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all();
    const names = (list.results || []).map((r) => r.name).filter((name) => !WEB_LEFT_OUT.includes(name));
    const tables = {};
    const counts = {};
    let rows = 0;
    // G2 (9 Dec 2026): every table in ONE batch. D1 runs a batch as one transaction, so a payment request and its
    // "recorded" mark are read at the same moment (before: one query per table, minutes apart on a busy night).
    const answers = names.length ? await db.batch(names.map((name) => db.prepare(`SELECT * FROM "${name.replace(/"/g, '""')}"`))) : [];
    names.forEach((name, i) => {
      tables[name] = (answers[i] && answers[i].results) || [];
      counts[name] = tables[name].length;
      rows += tables[name].length;
    });
    const text = JSON.stringify({ format: WEB_FORMAT, takenAt: at, leftOut: WEB_LEFT_OUT, counts, tables });
    await store.put(`web/${day}.json`, text, 'application/json');
    return { ok: true, bytes: new TextEncoder().encode(text).length, tables: names.length, rows };
  } catch (e) {
    return { ok: false, error: `web database copy failed (${e instanceof Error ? e.message.slice(0, 80) : 'error'})` };
  }
}

/**
 * R2 only: the oldest day still stored, or null. READ ONLY (G2 9 Dec 2026): this Worker's key cannot delete in the
 * second account any more; the bucket's own lock (6 days, no change or delete) and lifecycle rule (delete after 6
 * days) do it, so a takeover of the main account cannot wipe the copies. HQ warns when a day older than 8 nights is
 * still there (backupWatch.js 'keeping-long'): the lifecycle rule has stopped and the notice's 7 days are at risk.
 */
export async function oldestStoredDay(store) {
  if (store.kind !== 'r2') return null;
  const keys = [...(await store.list('snap/')), ...(await store.list('web/'))];
  let oldest = null;
  for (const key of keys) {
    const day = keyDay(key);
    if (day && (!oldest || day < oldest)) oldest = day;
  }
  return oldest;
}

/**
 * F463 (21 Dec 2026): the database's own reason for a refused call, short, on one line. The Data API answers
 * {"code","message","details","hint"}; only the code and the message are kept, never "details" (it can hold row
 * values). '{"code":"57014","message":"canceling statement due to statement timeout"}' ->
 * '57014: canceling statement due to statement timeout'. Not JSON (a gateway page): its first words. PURE.
 */
export function dbWhy(text) {
  const raw = String(text || '');
  const short = (bits) => bits.join(': ').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (raw.trim().startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      return short([j.code, j.message].filter((x) => typeof x === 'string' && x.trim()));
    } catch {
      // Cut short or broken: take only the two fields by name, never the rest (it can hold row values).
      const field = (name) => {
        const m = new RegExp(`"${name}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(raw);
        return m ? m[1].replace(/\\(.)/g, '$1') : '';
      };
      return short([field('code'), field('message')].filter(Boolean));
    }
  }
  // A gateway page: its title, else its words without style or script.
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(raw);
  const words = title
    ? title[1]
    : raw.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');
  return words.replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Tonight's gym copy into `store`. -> { ok, bytes, parts, readMs } or { ok: false, error }. Never throws. */
async function copyGym(env, store, day, at, fetchImpl, clock, partBytes) {
  const t0 = clock();
  let putMs = 0; // G2: the upload to the store is not the database's read time (the 8 s statement limit)
  let res;
  try {
    res = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/hq_backup_snapshot`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_HQ_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: '{}',
    });
  } catch (e) {
    return { ok: false, error: `gym server unreachable (${e instanceof Error ? e.message.slice(0, 80) : 'error'})` };
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => '')).slice(0, 65536);
    // PGRST202: migration 0052 is not on the gym server yet.
    if (/PGRST202/.test(text)) return { ok: false, error: 'NOT_READY: migration 0052 not applied' };
    // F463: the database's own reason goes into the log and the status, so the next failure says why.
    const why = dbWhy(text);
    return { ok: false, error: `gym server answered ${res.status}${why ? ` (${why})` : ''}` };
  }
  let out;
  try {
    out = await streamParts(res.body, partBytes, async (bytes, i) => {
      const p0 = clock();
      await store.put(`snap/${day}/part/${i}`, bytes);
      putMs += Math.max(0, clock() - p0);
    });
  } catch (e) {
    return { ok: false, error: `copy cut short or not stored (${e instanceof Error ? e.message.slice(0, 80) : 'error'})` };
  }
  const readMs = Math.max(0, clock() - t0 - putMs);
  // The answer is one JSON object: it must end in "}". Anything else is a cut-off or an error page. No meta is
  // written, so the parts already stored are never taken for a whole copy.
  if (out.total < 20 || out.last !== '}') return { ok: false, error: `copy looks incomplete (${out.total} bytes)`, readMs };
  try {
    const meta = { format: 'mettleup-parts-1', at, bytes: out.total, parts: out.parts, readMs };
    await store.put(`snap/${day}/meta`, JSON.stringify(meta), 'application/json');
  } catch (e) {
    return { ok: false, error: `could not store the copy (${e instanceof Error ? e.message.slice(0, 80) : 'error'})`, readMs };
  }
  return { ok: true, bytes: out.total, parts: out.parts, readMs };
}

/**
 * Take tonight's copies. -> { ok, day, bytes, parts, store, web } or { ok: false, error, ... }. Never throws: the
 * clean-up after it must still run. The result is also written to the KV key "status".
 */
export async function runBackup(env, { fetchImpl = fetch, now = new Date(), clock = () => Date.now(), partBytes = PART_BYTES } = {}) {
  const kv = env.BACKUP;
  if (!kv) {
    console.warn('[backup] off: no BACKUP binding (create the KV namespace: docs/BACKUP-RESTORE.md)');
    return { ok: false, error: 'NOT_SET_UP' };
  }
  const day = indiaDay(now);
  const at = now.toISOString();
  let prev = {};
  try {
    prev = (await kv.get('status', 'json')) || {};
  } catch {
    prev = {}; // quiet: a missing or broken status only loses "last good", which this run rewrites
  }
  const store = pickStore(env, { fetchImpl });

  // The web database FIRST (G2 9 Dec 2026): a payment that gets its receipt between the two reads is then "paid, not
  // recorded" in the web copy and "receipt made" in the gym copy, and the panel's existing retry of paid-not-recorded
  // requests finds the receipt after a restore; the other order would leave "recorded" with no receipt, silently.
  const web = await copyWeb(env.WEB, store, day, at);
  const gym = await copyGym(env, store, day, at, fetchImpl, clock, partBytes);
  let oldestDay = null;
  try {
    oldestDay = await oldestStoredDay(store);
  } catch (e) {
    console.error('[backup] stored days not listed', e instanceof Error ? e.message.slice(0, 80) : 'error');
    oldestDay = prev.oldestDay || null;
  }

  const errors = [gym.ok ? null : gym.error, web.ok === false ? web.error : null].filter(Boolean);
  // Which copy failed, for HQ's "Needs you" line (G2): 'gym' (members, payments, workouts) or 'web' (online payments,
  // leads, help questions).
  const failed = [gym.ok ? null : 'gym', web.ok === false ? 'web' : null].filter(Boolean);
  const ok = errors.length === 0;
  const status = {
    ok,
    at,
    ...(ok ? {} : { error: errors.join('; '), failed }),
    lastGoodAt: ok ? at : prev.lastGoodAt || null,
    lastGoodDay: ok ? day : prev.lastGoodDay || null,
    bytes: gym.ok ? gym.bytes : prev.bytes || 0,
    parts: gym.ok ? gym.parts : prev.parts || 0,
    readMs: gym.readMs ?? prev.readMs ?? 0,
    store: store.kind,
    // A failed web copy keeps last night's size, so the room percentage never drops on a failure (G2).
    web: web.ok
      ? { ok: true, bytes: web.bytes, tables: web.tables, rows: web.rows }
      : { ok: web.ok, error: web.error, bytes: (prev.web && prev.web.bytes) || 0 },
    oldestDay,
  };
  if (!ok) console.error('[backup] failed:', status.error);
  try {
    await kv.put('status', JSON.stringify(status));
  } catch (e) {
    console.error('[backup] status not written', e instanceof Error ? e.message : 'error');
    return { ok: false, error: 'status not written', day };
  }
  if (ok) console.log('[backup] stored', JSON.stringify({ day, store: store.kind, bytes: gym.bytes, parts: gym.parts, readMs: gym.readMs, webBytes: web.bytes ?? 0, oldestDay }));
  return ok
    ? { ok: true, day, bytes: gym.bytes, parts: gym.parts, store: store.kind, web: status.web }
    : { ok: false, error: status.error, day, store: store.kind, web: status.web };
}

/**
 * GET /backup/status, no sign-in: only whether last night's copy worked and when. No gym data, no sizes.
 * The watch workflow (scripts/watch/outage.mjs) reads it every run and opens an issue when it is late.
 */
export async function backupStatus(env, now = new Date()) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (!env.BACKUP) return new Response(JSON.stringify({ setUp: false, fresh: false }), { status: 200, headers });
  let s = null;
  try {
    s = await env.BACKUP.get('status', 'json');
  } catch {
    s = null; // quiet: reported as "not fresh" below
  }
  // Just deployed, no night yet: remember when we were first asked, and give the first copy the same 30 hours
  // (so the watch does not alarm on the day of the deploy, but does if the nightly run never happens).
  if (!s) {
    s = { ok: null, waitingSince: now.toISOString() };
    try {
      await env.BACKUP.put('status', JSON.stringify(s));
    } catch {
      // quiet: asked again on the next watch run
    }
  }
  const lastGoodAt = s.lastGoodAt || null;
  const since = lastGoodAt || s.waitingSince || null;
  const hours = since ? (now.getTime() - Date.parse(since)) / 3_600_000 : null;
  const body = {
    setUp: true,
    lastRunOk: s.ok === true ? true : s.ok === false ? false : null,
    lastGoodAt,
    fresh: hours !== null && hours <= FRESH_HOURS,
  };
  return new Response(JSON.stringify(body), { status: 200, headers });
}
