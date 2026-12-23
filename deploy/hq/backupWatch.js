// R-844 (9 Dec 2026): the nightly backup's own watch. The backup was built for today's small database and nothing
// compared it with its limits, so the first warning would have been a failed night. This file compares last night's
// copy (backup.js writes its size and read time into the KV key "status") and the last real restore drill (KV key
// "drill/last", written by Claude after each monthly drill on staging, owner's pick 2B) with every limit, and gives
// HQ's "Needs you" AT MOST ONE line, only when there is something to do:
//   night-failed  last night's copy failed                                   (most urgent)
//   night-late    no night has written its record for over 30 hours, or last night began and never finished
//   old-way       last night's copy is good, but it was made the old way although the pieces (0188) worked before
//   drill-failed  the last real restore check failed
//   full 80       the tightest limit is 80% used: a night will soon fail
//   drill-late    the monthly restore check is over 35 days old, or never ran
//   full 60       the tightest limit is 60% used: plan the next step
// Nothing at all while every limit is under 60% and the drill is fresh (no "all good" noise).
// The limits (tightest wins):
//   room    the store holds 7 nights: (gym copy + web copy) x 7 against the store's free room
//           (R2 in the second account: 10 GB; KV, while R2 is off: 1 GB);
//   answer  in pieces (R-1229, 0188): the number of pieces against the most that HQ takes in one night (MAX_PIECES);
//           the old way: the database builds the copy as ONE value, 200 MB is the ceiling we allow (Postgres: 255 MB);
//   disk    in pieces: 0188 refuses (NO_ROOM) when the database and two times the copy would pass 450 MB;
//   time    in pieces: the time of the make call against its own 55 s. The old way: the copy's read time against the backup call's statement time limit (var BACKUP_STMT_LIMIT_MS; 8000 ms
//           when not set: F463, migration 0170 cuts hq_backup_snapshot at 8 s. 0169's 55 s let the copy run until the
//           live server restarted on 22 Dec 2026). Change this together with the function's own limit.
// PURE parts are tested in backupWatch.test.mjs. Never throws.

import { FRESH_HOURS, MAX_PIECES, indiaDay } from './backup.js';

export const KEEP_NIGHTS = 7;
export const ROOM_BYTES = { r2: 10 * 1000 ** 3, kv: 1000 ** 3 };
export const ANSWER_BYTES = 200 * 1024 * 1024;
export const DEFAULT_STMT_MS = 8000; // F463: 0170's own limit on hq_backup_snapshot
export const DISK_BYTES = 450 * 1024 * 1024; // 0188's NO_ROOM line
export const MAKE_STMT_MS = 55_000; // 0188's own limit on hq_backup_make
export const DRILL_LATE_DAYS = 35;
export const LEVELS = [80, 60]; // highest first
export const DRILL_KEY = 'drill/last';
const DAY_MS = 24 * 60 * 60 * 1000;

/** How full each limit is, in whole percent, and the tightest one. PURE. */
export function limitsUsed(status, { stmtMs = DEFAULT_STMT_MS } = {}) {
  const s = status || {};
  const bytes = Math.max(0, Number(s.bytes) || 0);
  const web = Math.max(0, Number(s.web && s.web.bytes) || 0);
  const room = ROOM_BYTES[s.store === 'r2' ? 'r2' : 'kv'];
  const used = {
    room: Math.round((((bytes + web) * KEEP_NIGHTS) / room) * 100),
    answer: s.how === 'pieces' ? Math.round(((Number(s.pieces) || 0) / MAX_PIECES) * 100) : Math.round((bytes / ANSWER_BYTES) * 100),
    time: s.how === 'pieces' ? Math.round(((Number(s.makeMs) || 0) / MAKE_STMT_MS) * 100)
      : Number(s.readMs) > 0 ? Math.round((Number(s.readMs) / (Number(stmtMs) || DEFAULT_STMT_MS)) * 100) : 0,
    ...(s.how === 'pieces' ? { disk: Math.round((((Number(s.dbBytes) || 0) + 2 * bytes) / DISK_BYTES) * 100) } : {}),
  };
  const tightest = Object.keys(used).reduce((a, k) => (used[k] > used[a] ? k : a), 'room');
  return { used, tightest, pct: used[tightest] };
}

/**
 * The one backup line for "Needs you", or null. status: the KV "status" record; drill: the KV "drill/last" record
 * ({ at, ok, day? }) or null when no real restore was ever recorded. -> { kind, ... } PURE.
 */
export function judgeBackup(status, drill, now = new Date(), opts = {}) {
  const { used, tightest, pct } = limitsUsed(status, opts);
  const level = LEVELS.find((l) => pct >= l) ?? null;
  const drillAt = drill && Date.parse(drill.at || '');
  // The India day (G2: a drill finished before 05:30 IST showed the day before).
  const drillDay = Number.isFinite(drillAt) ? indiaDay(new Date(drillAt)) : null;
  // G2 (9 Dec 2026): a failed night says so, naming which copy failed. Top of the list: a night with no copy is the
  // gap this whole card exists to close.
  if (status && status.ok === false) {
    const atMs = Date.parse(status.at || '');
    return { kind: 'night-failed', failed: Array.isArray(status.failed) ? status.failed : [], day: Number.isFinite(atMs) ? indiaDay(new Date(atMs)) : null };
  }
  // R-844 G5 review (10 Dec 2026): a night that never wrote its record (the run was stopped or crashed, or the trigger
  // did not fire) leaves last night's "ok" in place. A record older than FRESH_HOURS = the nightly backup has not run.
  const atMs = Date.parse((status && status.at) || '');
  if (Number.isFinite(atMs) && now.getTime() - atMs > FRESH_HOURS * 60 * 60 * 1000) {
    return { kind: 'night-late', day: indiaDay(new Date(atMs)) };
  }
  // R-1229: a run writes "started" first. Begun over an hour ago and no result = it was stopped in the middle.
  const startedMs = Date.parse((status && status.started) || '');
  if (Number.isFinite(startedMs) && (!Number.isFinite(atMs) || startedMs > atMs) && now.getTime() - startedMs > 60 * 60 * 1000) {
    return { kind: 'night-late', day: Number.isFinite(atMs) ? indiaDay(new Date(atMs)) : null };
  }
  if (status && status.ok && status.how === 'whole' && status.piecesSince) return { kind: 'old-way' };
  if (drill && drill.ok === false && drillDay) return { kind: 'drill-failed', day: drillDay };
  // R2 copies are deleted by the second account's own lifecycle rule (6 days). A day older than 8 nights still there =
  // the rule stopped, and copies outlive the privacy notice's 7 days. KV copies expire by themselves: not judged.
  if (status && status.store === 'r2' && status.oldestDay && status.oldestDay < indiaDay(new Date(now.getTime() - 8 * DAY_MS))) {
    return { kind: 'keeping-long', since: status.oldestDay };
  }
  if (level === 80) return { kind: 'full', level, pct, limit: tightest, used };
  if (!drillDay) return { kind: 'drill-never' };
  const age = Math.floor((now.getTime() - drillAt) / DAY_MS);
  if (age > DRILL_LATE_DAYS) return { kind: 'drill-late', daysLate: age - 30, lastDay: drillDay };
  if (level === 60) return { kind: 'full', level, pct, limit: tightest, used };
  return null;
}

/** For /api/needs: read both records and judge. Before the backup is set up (no KV): null. Never throws. */
export async function backupAlert(env, now = new Date()) {
  if (!env.BACKUP) return null;
  try {
    const [status, drill] = await Promise.all([env.BACKUP.get('status', 'json'), env.BACKUP.get(DRILL_KEY, 'json')]);
    return judgeBackup(status, drill, now, { stmtMs: Number(env.BACKUP_STMT_LIMIT_MS) || DEFAULT_STMT_MS });
  } catch (e) {
    console.error('[backup-watch] not readable', e instanceof Error ? e.message : 'error');
    return null;
  }
}
