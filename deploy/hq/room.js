// R-1187 HQ: storage line (openspec/changes/hq-storage-line). Once an hour HQ asks the gym server how full our storage
// is and keeps ONE small KV record (binding BACKUP, key room/last).
//   - judgeRoom says which lines HQ shows (/api/needs -> "Needs you"): one per space at 60% or 80%, and "blind" when no
//     check worked for 150 minutes; roomAlert adds "unreadable" when HQ cannot read its own record. The words are in apps/hq/public/logic.js (roomLines).
//   - R-1234 (F567): the same answer says which jobs failed on the gym server (0191 server_faults); `faults` in the record.
//   - the public GET /room/status answers two yes or no values and nothing else. The watch workflow
//     (scripts/watch/outage.mjs) reads it and opens a GitHub issue, so GitHub emails the owner.
// The gym server gives no size of the picture space today: those fields stay null and that line stays away until the
// answer of hq_system has fileBytes and fileLimitBytes.
// Never throws. No member data, no key.

import { STORAGE_CHECK_ACTOR, megabytes } from '../../apps/hq/public/logic.js';
import { rpc } from './db.js';

export const ROOM_KEY = 'room/last';
/** The name in the HQ log. An address, because the gym server refuses any other name (_hq_actor, supabase 0026). */
export const ROOM_ACTOR = STORAGE_CHECK_ACTOR;
/** No check worked for this long = HQ says so. */
export const BLIND_AFTER_MS = 150 * 60 * 1000;
/** The first notice stays open this long after a space went up to 60%. */
export const LOOK_MS = 48 * 60 * 60 * 1000;
/** A level goes down only when the percent is this many points under it (60, 59, 60 is one alarm). */
const DOWN_BY = 2;
/** A slow answer must not hold up the pop-ups of the same minute. */
const TIMEOUT_MS = 10_000;
const SPACES = ['store', 'file'];
const EMPTY = Object.fromEntries(SPACES.flatMap((s) => [[`${s}Pct`, null], [`${s}Mb`, null], [`${s}LimitMb`, null], [`${s}Level`, 0], [`${s}At`, null], [`${s}Down`, false]]));

const iso = (ms) => new Date(ms).toISOString();
const why = (e) => (e instanceof Error ? e.message : 'error');

/** Is a check due: at minute 5 of each hour, and at once while there is no record. PURE. */
export function roomDue(record, nowMs) {
  return !record || new Date(nowMs).getUTCMinutes() === 5;
}

/** 80, 60 or 0 for a percent, given the level before. PURE. */
function levelOf(before, pct) {
  const level = pct >= 80 ? 80 : pct >= 60 ? 60 : 0;
  return level >= before || pct <= before - DOWN_BY ? level : before;
}

/** One space's fields after a good check (empty without a size). PURE. */
function spaceFields(name, before, bytes, limit, nowMs) {
  const sized = Number.isFinite(bytes) && Number.isFinite(limit) && bytes >= 0 && limit > 0;
  const was = Number(before && before[`${name}Level`]) || 0;
  const pct = sized ? Math.floor((bytes / limit) * 100) : null;
  const level = sized ? levelOf(was, pct) : 0;
  return {
    [`${name}Pct`]: pct,
    [`${name}Mb`]: sized ? megabytes(bytes) : null,
    [`${name}LimitMb`]: sized ? megabytes(limit) : null,
    [`${name}Level`]: level,
    [`${name}At`]: level === 0 ? null : level > was ? iso(nowMs) : before[`${name}At`],
    // The level came DOWN to 60: no "new line" notice for it, until it goes up again.
    [`${name}Down`]: level > 0 && (level < was || (level === was && before[`${name}Down`] === true)),
  };
}

/** What the gym server says about its failed jobs (0191): { day, last, week: [{ fn, state, n }] }, or null before 0191. PURE. */
function faultsOf(f) {
  if (!f || !Number.isInteger(f.day)) return null;
  const last = Date.parse(f.last);
  const week = (Array.isArray(f.week) ? f.week : []).filter((x) => x && /^\w{1,80}$/.test(x.fn) && /^\w{5}$/.test(x.state) && Number.isInteger(x.n));
  return { day: f.day, last: Number.isNaN(last) ? null : iso(last), week: week.slice(0, 10).map(({ fn, state, n }) => ({ fn, state, n })) };
}

/** The record after a check: `sys` is hq_system's answer, or null when the check failed. PURE. */
function nextRecord(before, sys, nowMs) {
  const firstTryAt = (before && before.firstTryAt) || iso(nowMs);
  const good = sys && Number.isFinite(sys.dbBytes) && sys.dbBytes > 0 && Number.isFinite(sys.dbLimitBytes) && sys.dbLimitBytes > 0;
  // A failed check keeps every number and level: a full storage can make the check itself fail.
  if (!good) return { at: null, ...EMPTY, ...before, firstTryAt, failedAt: iso(nowMs) };
  const faults = faultsOf(sys.faults);
  return {
    firstTryAt,
    at: iso(nowMs),
    failedAt: null,
    ...(faults ? { faults } : {}),
    ...spaceFields('store', before, sys.dbBytes, sys.dbLimitBytes, nowMs),
    ...spaceFields('file', before, sys.fileBytes, sys.fileLimitBytes, nowMs),
  };
}

/** The hourly check, from the every-minute run. -> { calls } = outside calls made (0 or 1). Never throws. */
export async function runRoom(env, { fetchImpl = fetch, now = Date.now() } = {}) {
  let before;
  try {
    before = await env.BACKUP.get(ROOM_KEY, 'json');
  } catch (e) {
    console.error('[room] record not readable, no check', why(e));
    return { calls: 0 };
  }
  if (!roomDue(before, now)) return { calls: 0 };
  let sys = null;
  try {
    sys = await rpc(env, 'hq_system', { p_actor: ROOM_ACTOR }, { fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }) });
  } catch (e) {
    console.error('[room] check failed', why(e));
  }
  try {
    await env.BACKUP.put(ROOM_KEY, JSON.stringify(nextRecord(before, sys, now)));
  } catch (e) {
    console.error('[room] record not written', why(e));
  }
  return { calls: 1 };
}

/**
 * The lines for HQ: { kind, space, level, pct, mb, limitMb, since }. kind 'full' (space 'store' or 'files') or 'blind'.
 * since: the last good check (or the first try, when none ever worked) once that is over 150 minutes old, else null.
 * PURE.
 */
export function judgeRoom(record, now) {
  if (!record) return [];
  const last = record.at || record.firstTryAt;
  const since = Number(now) - Date.parse(last) > BLIND_AFTER_MS ? last : null;
  const lines = SPACES.filter((s) => record[`${s}Level`] >= 60).map((s) => ({
    kind: 'full',
    space: s === 'file' ? 'files' : s,
    level: record[`${s}Level`],
    pct: record[`${s}Pct`],
    mb: record[`${s}Mb`],
    limitMb: record[`${s}LimitMb`],
    since,
  }));
  if (since && record.storeLevel !== 80) lines.push({ kind: 'blind', space: null, level: null, pct: null, mb: null, limitMb: null, since });
  return lines;
}

/** What the watch reads: urgent = a space at 80% or blind; look = not urgent, and a space went UP to 60% under 48 hours ago (one that came down from 80% does not count). PURE. */
export function roomNotice(record, now) {
  const lines = judgeRoom(record, now);
  const urgent = lines.some((l) => l.kind === 'blind' || l.level === 80);
  const look = !urgent && SPACES.some((s) => record && record[`${s}Level`] === 60 && !record[`${s}Down`] && Number(now) - Date.parse(record[`${s}At`]) < LOOK_MS);
  return { look, urgent };
}

/** The last record for the System page, or null (none yet, no KV, KV not readable). Never throws. */
export async function roomRecord(env) {
  if (!env.BACKUP) return null;
  try {
    return (await env.BACKUP.get(ROOM_KEY, 'json')) || null;
  } catch (e) {
    console.error('[room] record not readable', why(e));
    return null;
  }
}

/**
 * For /api/needs: the lines, or null when there is none. HQ cannot read its own record = one line of kind 'unreadable':
 * roomStatus answers 503 then, the watch sends the urgent e-mail, and that e-mail needs a line to point to. No KV binding at all (tests, a
 * local run) = null, as in backupWatch.js. Never throws.
 */
export async function roomAlert(env, now = new Date()) {
  if (!env.BACKUP) return null;
  try {
    const lines = judgeRoom(await env.BACKUP.get(ROOM_KEY, 'json'), now);
    return lines.length ? lines : null;
  } catch (e) {
    console.error('[room] needs: record not readable', why(e));
    return [{ kind: 'unreadable' }];
  }
}

/** GET /room/status, no sign-in (the watch reads it): { look, urgent } and nothing else; 503 when KV cannot be read. */
export async function roomStatus(env, now = new Date()) {
  let status = 200;
  let body;
  try {
    body = roomNotice(await env.BACKUP.get(ROOM_KEY, 'json'), now);
  } catch (e) {
    console.error('[room] status: record not readable', why(e));
    status = 503;
    body = { error: true };
  }
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
