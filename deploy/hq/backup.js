// The nightly backup of the gym data (launch audit 3 Nov 2026, ops #1 / owner #1; R-844, 9 Dec 2026). Runs inside
// HQ's existing 03:00 India-time Cron Trigger (worker.js scheduled), BEFORE the nightly clean-up, so the copy still
// holds what the clean-up removes. No paid feature:
//   - the read, in pieces (R-1229, migration 0188): hq_backup_make() lets the database write the copy into a closed side
//     table as text pieces of about 6 MB, all from ONE moment, with one piece in memory at a time; then one call for each
//     piece. Joined, the pieces are the same JSON document as before. The HQ key this Worker already holds
//     (SUPABASE_HQ_KEY, service_role). A payment and its receipt are both in a copy or both out. At most MAX_PIECES pieces and
//     3 repeated tries a night, so a whole night stays under the free plan's 50 outside calls (backup.test.mjs counts them).
//   - the old way, only while nothing of the night is stored yet (0188 not live, or the pieces cannot be made): ONE call to
//     hq_backup_snapshot() (0052 + 0135 + 0169 + 0170), cut at 8 s: 0169's 55 s let it run until the live server
//     restarted (22 Dec 2026). HQ's "Needs you" says it when a night used it after one that worked in pieces
//     (backupWatch.js 'old-way'); the status always says why.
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
//                                     how: 'pieces' | 'whole', why?, makeMs?, pieces?, dbBytes?, piecesSince?, started,
//                                     store, web: { ok, bytes, tables, rows, error? } } (read by /backup/status, the
//                                     watch, and backupWatch.js for HQ's "Needs you"). "started" is written first: later
//                                     than "at" = a run that never finished
// Restore: scripts/backup/restore.mjs; the drill: docs/BACKUP-RESTORE.md.
// Without the BACKUP binding (KV namespace not created yet) it logs once and does nothing else.
import { r2Config, r2Store } from './r2s3.js';

export const PART_BYTES = 20 * 1024 * 1024; // under KV's 25 MiB value limit
export const KEEP_SECONDS = 7 * 24 * 60 * 60; // 7 nightly copies; never longer than the 7 days the privacy page promises
export const KEEP_DAYS = 7;
export const FRESH_HOURS = 30; // the watch calls a backup "late" after this (nightly + 6 h of slack)
export const WEB_FORMAT = 'mettleup-web-1';
export const MAX_PIECES = 16; // of about 6 MB (0188): more than this and the night fails, out loud
export const PIECE_TRIES = 3; // repeated tries in one night, all pieces together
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

/** One call to a function of the gym server, with the HQ key. */
function callDb(env, fetchImpl, name, body = '{}', accept = 'application/json') {
  return fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_HQ_KEY, 'Content-Type': 'application/json', Accept: accept },
    body,
  });
}
/** The database's own error code (57014, P0001, PGRST...), or '' for a gateway's answer. PURE. */
function dbCode(text) {
  try {
    const j = JSON.parse(text);
    return j && typeof j.code === 'string' ? j.code : '';
  } catch {
    return '';
  }
}
const said = (e) => (e instanceof Error ? e.message.slice(0, 80) : 'error');

/** The answer of hq_backup_make / hq_backup_ready when it names pieces, else null. PURE. */
function piecesOf(j) {
  const sizes = j && Array.isArray(j.sizes) ? j.sizes : [];
  return sizes.length && sizes.every((n) => Number.isInteger(n) && n > 0) && Number.isFinite(Date.parse(j.takenAt)) ? { takenAt: j.takenAt, sizes, dbBytes: Number(j.dbBytes) || 0 } : null;
}

/**
 * R-1229: tonight's gym copy in pieces (0188). -> { ok: true, bytes, parts, readMs, makeMs, pieces },
 * { ok: false, error } (the night failed: too big, or something is stored already), or
 * { skip: why, missing? } (nothing is stored: the old way may still take the copy). Never throws.
 */
async function copyPieces(env, store, day, at, { fetchImpl, clock, partBytes, sleep }) {
  const t0 = clock();
  let made = null;
  let why = '';
  let makeMs = null;
  try {
    const res = await callDb(env, fetchImpl, 'hq_backup_make');
    if (res.ok) {
      made = piecesOf(await res.json());
      makeMs = Math.max(0, clock() - t0);
      if (!made) return { skip: 'the database named no pieces' };
    } else {
      const text = (await res.text().catch(() => '')).slice(0, 65536);
      if (/PGRST202/.test(text)) return { skip: 'migration 0188 not applied', missing: true };
      why = `making the pieces answered ${res.status}${dbWhy(text) ? ` (${dbWhy(text)})` : ''}`;
      // The database itself said no (time limit, no room): its answer has a code and is final. A gateway's is not,
      // also when it is JSON: the database may still be at work.
      if (dbCode(text)) return { skip: why };
    }
  } catch (e) {
    why = `making the pieces got no answer (${said(e)})`;
  }
  // The answer got lost on the way; the database may still finish. Only pieces made after this night's web copy count
  // (one minute of room for two clocks that differ).
  for (let i = 0; !made && i < 3; i++) {
    await sleep(20_000);
    try {
      const res = await callDb(env, fetchImpl, 'hq_backup_ready');
      const ready = res.ok ? piecesOf(await res.json()) : null;
      if (ready && Date.parse(ready.takenAt) > t0 - 60_000) {
        made = ready;
        makeMs = Math.max(0, clock() - t0); // at most this long; the watch rather warns early than never
      }
    } catch {
      // quiet: asked again; after the third time the old way is used and the status says why
    }
  }
  if (!made) return { skip: why };
  const { sizes, takenAt, dbBytes } = made;
  if (sizes.length > MAX_PIECES) return { ok: false, error: `copy too big: ${sizes.length} pieces, ${MAX_PIECES} is the most` };

  let triesLeft = PIECE_TRIES;
  const piece = async (n) => {
    for (;;) {
      let bad;
      try {
        const res = await callDb(env, fetchImpl, 'hq_backup_piece', JSON.stringify({ p_n: n }), 'text/plain');
        if (!res.ok) bad = `answered ${res.status} ${dbWhy((await res.text()).slice(0, 65536))}`.trim();
        else if (!/^text\/plain/i.test(res.headers.get('Content-Type') || '')) bad = 'did not answer plain text';
        else {
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.length === sizes[n - 1]) return bytes;
          bad = `has ${bytes.length} bytes, not ${sizes[n - 1]}`;
        }
      } catch (e) {
        bad = `did not arrive (${said(e)})`;
      }
      if (triesLeft === 0) throw new Error(`piece ${n} of ${sizes.length} ${bad}`);
      triesLeft -= 1;
      await sleep(5_000);
    }
  };
  // Read like one stream; one piece in memory at a time. The end comes only after the database says that these are still
  // the pieces of the same moment, so a copy that fits in one part is never stored half.
  let n = 0;
  const stream = {
    getReader: () => ({
      async read() {
        if (n < sizes.length) return { done: false, value: await piece((n += 1)) };
        for (;;) {
          let still;
          try {
            const res = await callDb(env, fetchImpl, 'hq_backup_ready');
            if (res.ok) still = piecesOf(await res.json()) || {};
          } catch {
            // quiet: no answer, asked again below
          }
          if (still && still.takenAt === takenAt) return { done: true };
          if (still) throw new Error('the pieces changed while they were read');
          if (triesLeft === 0) throw new Error('the last question about the pieces got no answer');
          triesLeft -= 1;
          await sleep(5_000);
        }
      },
    }),
  };
  let stored = 0;
  let putMs = 0;
  let out;
  try {
    out = await streamParts(stream, partBytes, async (bytes, i) => {
      const p0 = clock();
      stored += 1; // counted before the call: a lost answer may still have stored it, and a stored part is locked
      await store.put(`snap/${day}/part/${i}`, bytes);
      putMs += Math.max(0, clock() - p0);
    });
  } catch (e) {
    const error = `copy cut short or not stored (${said(e)})`;
    return stored ? { ok: false, error } : { skip: error };
  }
  const readMs = Math.max(0, clock() - t0 - putMs);
  if (out.total < 20 || out.last !== '}') return { ok: false, error: `copy looks incomplete (${out.total} bytes)`, readMs };
  try {
    const meta = { format: 'mettleup-parts-1', at, bytes: out.total, parts: out.parts, readMs, how: 'pieces', takenAt };
    await store.put(`snap/${day}/meta`, JSON.stringify(meta), 'application/json');
  } catch (e) {
    return { ok: false, error: `could not store the copy (${said(e)})`, readMs };
  }
  return { ok: true, bytes: out.total, parts: out.parts, readMs, makeMs, pieces: sizes.length, dbBytes };
}

/** Tonight's gym copy: in pieces, else the old way while nothing is stored. -> as copyWhole, with { how, why? }. Never throws. */
async function copyGym(env, store, day, at, opts) {
  const p = await copyPieces(env, store, day, at, opts);
  if (!p.missing) {
    try {
      const res = await callDb(env, opts.fetchImpl, 'hq_backup_clear');
      if (!res.ok) throw new Error(`answered ${res.status}`);
    } catch (e) {
      console.warn('[backup] pieces not emptied, the 03:40 timer does it', said(e));
    }
  }
  if (!p.skip) return { ...p, how: 'pieces' };
  const w = await copyWhole(env, store, day, at, opts.fetchImpl, opts.clock, opts.partBytes);
  return { ...w, ...(w.ok || p.missing ? {} : { error: `${w.error}; before it: ${p.skip}` }), how: 'whole', why: p.skip };
}

/** The old way: the whole copy in one call. -> { ok, bytes, parts, readMs } or { ok: false, error }. Never throws. */
async function copyWhole(env, store, day, at, fetchImpl, clock, partBytes) {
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
export async function runBackup(env, { fetchImpl = fetch, now = new Date(), clock = () => Date.now(), partBytes = PART_BYTES, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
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
  // First, so a run that is stopped in the middle leaves a trace (backupWatch.js 'night-late').
  try {
    await kv.put('status', JSON.stringify({ ...prev, started: at }));
  } catch (e) {
    console.warn('[backup] start not written', said(e));
  }
  const store = pickStore(env, { fetchImpl });

  // The web database FIRST (G2 9 Dec 2026): a payment that gets its receipt between the two reads is then "paid, not
  // recorded" in the web copy and "receipt made" in the gym copy, and the panel's existing retry of paid-not-recorded
  // requests finds the receipt after a restore; the other order would leave "recorded" with no receipt, silently.
  const web = await copyWeb(env.WEB, store, day, at);
  const gym = await copyGym(env, store, day, at, { fetchImpl, clock, partBytes, sleep });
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
    how: gym.how,
    ...(gym.why ? { why: gym.why } : {}),
    ...(gym.how === 'pieces' && gym.ok ? { makeMs: gym.makeMs, pieces: gym.pieces, dbBytes: gym.dbBytes } : {}),
    // The first night that worked in pieces. From then on a night the old way is worth a line on HQ.
    piecesSince: prev.piecesSince || (gym.how === 'pieces' && gym.ok ? day : null),
    started: at,
    store: store.kind,
    // A failed web copy keeps last night's size, so the room percentage never drops on a failure (G2).
    web: web.ok
      ? { ok: true, bytes: web.bytes, tables: web.tables, rows: web.rows }
      : { ok: web.ok, error: web.error, bytes: (prev.web && prev.web.bytes) || 0 },
    oldestDay,
  };
  if (!ok) console.error('[backup] failed:', status.error);
  try {
    // KV takes one write a second for one key, and "started" was written on this key: a very short night asks again.
    await kv.put('status', JSON.stringify(status)).catch(async () => {
      await sleep(1_100);
      await kv.put('status', JSON.stringify(status));
    });
  } catch (e) {
    console.error('[backup] status not written', e instanceof Error ? e.message : 'error');
    return { ok: false, error: 'status not written', day };
  }
  if (ok) console.log('[backup] stored', JSON.stringify({ day, store: store.kind, bytes: gym.bytes, parts: gym.parts, readMs: gym.readMs, how: gym.how, pieces: gym.pieces, makeMs: gym.makeMs, webBytes: web.bytes ?? 0, oldestDay }));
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
