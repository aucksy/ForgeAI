// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). R-844: the backup's own watch (backupWatch.js).
// The example table below is the G3 numbers table: copy size, read time and drill age against each limit.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { indiaDay } from './backup.js';
import { ANSWER_BYTES, DRILL_KEY, backupAlert, judgeBackup, limitsUsed } from './backupWatch.js';

const NOW = new Date('2026-12-10T05:00:00Z');
const MB = 1024 * 1024;
const daysAgo = (d) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const fresh = { at: daysAgo(3), ok: true };
const indiaDayOf = (iso) => indiaDay(new Date(iso));

// [what, status, drill, expected kind or null, expected level]
const TABLE = [
  ['today: 19 MB in KV, fresh drill', { store: 'kv', bytes: 19 * MB, readMs: 900, web: { bytes: 200_000 } }, fresh, null],
  ['19 MB in R2, fresh drill', { store: 'r2', bytes: 19 * MB, readMs: 900 }, fresh, null],
  ['KV room 60%: 90 MB x 7 of 1 GB', { store: 'kv', bytes: 90 * MB, readMs: 900 }, fresh, 'full', 60, 'room'],
  ['KV room 80%: 120 MB x 7', { store: 'kv', bytes: 120 * MB, readMs: 900 }, fresh, 'full', 80, 'room'],
  ['same 120 MB in R2: room is fine, one answer 60%', { store: 'r2', bytes: 120 * MB, readMs: 900 }, fresh, 'full', 60, 'answer'],
  ['R2, one answer 80% (160 MB)', { store: 'r2', bytes: 160 * MB, readMs: 900 }, fresh, 'full', 80, 'answer'],
  // F463 (0170): the backup call is cut at 8 s again (0169's 55 s let the copy run the server out of memory).
  ['read time 5 s of 8 s = 63%', { store: 'r2', bytes: 19 * MB, readMs: 5000 }, fresh, 'full', 60, 'time'],
  ['read time 6.5 s of 8 s = 81%', { store: 'r2', bytes: 19 * MB, readMs: 6500 }, fresh, 'full', 80, 'time'],
  ['F463: the 23 Dec copy, 4.1 s of 8 s = 51%: no line', { store: 'r2', bytes: 4_628_770, readMs: 4056 }, fresh, null],
  // R-1229 (0188): in pieces the limits are the make call's 55 s and the 16 pieces.
  ['in pieces: 5 MB, 3 s, 1 piece', { store: 'r2', how: 'pieces', bytes: 5 * MB, readMs: 9000, makeMs: 3000, pieces: 1 }, fresh, null],
  ['in pieces: 9 of 16 = 56%', { store: 'r2', how: 'pieces', bytes: 54 * MB, readMs: 60000, makeMs: 9000, pieces: 9 }, fresh, null],
  ['in pieces: 10 of 16 = 63%', { store: 'r2', how: 'pieces', bytes: 60 * MB, makeMs: 9000, pieces: 10 }, fresh, 'full', 60, 'answer'],
  ['in pieces: 13 of 16 = 81%', { store: 'r2', how: 'pieces', bytes: 78 * MB, makeMs: 9000, pieces: 13 }, fresh, 'full', 80, 'answer'],
  ['in pieces: make 45 s of 55 s = 82%', { store: 'r2', how: 'pieces', bytes: 5 * MB, makeMs: 45000, pieces: 1 }, fresh, 'full', 80, 'time'],
  ['in pieces: today, 55 MB database', { store: 'r2', how: 'pieces', bytes: 5 * MB, makeMs: 3000, pieces: 1, dbBytes: 55 * MB }, fresh, null],
  ['in pieces: 180 MB database and a 50 MB copy = 62% of the room', { store: 'r2', how: 'pieces', bytes: 50 * MB, makeMs: 9000, pieces: 9, dbBytes: 180 * MB }, fresh, 'full', 60, 'disk'],
  ['in pieces: 260 MB database and a 55 MB copy = 82%', { store: 'r2', how: 'pieces', bytes: 55 * MB, makeMs: 9000, pieces: 9, dbBytes: 260 * MB }, fresh, 'full', 80, 'disk'],
  ['the old way after pieces worked: a line', { ok: true, store: 'r2', how: 'whole', piecesSince: '2026-12-08', bytes: 5 * MB }, fresh, 'old-way'],
  ['the old way before 0188 is live: no line', { ok: true, store: 'r2', how: 'whole', piecesSince: null, bytes: 5 * MB }, fresh, null],
  ['began 7 hours ago, never finished', { ok: true, store: 'r2', at: daysAgo(1), started: new Date(NOW.getTime() - 7 * 3_600_000).toISOString() }, fresh, 'night-late'],
  ['began 5 minutes ago: still running', { ok: true, store: 'r2', at: daysAgo(1), started: new Date(NOW.getTime() - 300_000).toISOString() }, fresh, null],
  ['began and finished', { ok: true, store: 'r2', at: daysAgo(0.3), started: daysAgo(0.3) }, fresh, null],
  ['drill never ran', { store: 'r2', bytes: 19 * MB }, null, 'drill-never'],
  ['drill 35 days ago: not late yet', { store: 'r2', bytes: 19 * MB }, { at: daysAgo(35), ok: true }, null],
  ['drill 36 days ago: late', { store: 'r2', bytes: 19 * MB }, { at: daysAgo(36), ok: true }, 'drill-late'],
  ['drill failed beats 80%', { store: 'kv', bytes: 120 * MB }, { at: daysAgo(2), ok: false }, 'drill-failed'],
  ['80% beats a late drill', { store: 'kv', bytes: 120 * MB }, { at: daysAgo(50), ok: true }, 'full', 80, 'room'],
  ['a late drill beats 60%', { store: 'kv', bytes: 90 * MB }, { at: daysAgo(50), ok: true }, 'drill-late'],
  ['no status yet (just deployed), fresh drill', null, fresh, null],
];

for (const [what, status, drill, kind, level, limit] of TABLE) {
  test(`backup line: ${what}`, () => {
    const got = judgeBackup(status, drill, NOW);
    if (kind === null) return assert.equal(got, null);
    assert.equal(got.kind, kind);
    if (level) assert.equal(got.level, level);
    if (limit) assert.equal(got.limit, limit);
  });
}

test('a late drill says how many days late and when the last one passed', () => {
  assert.deepEqual(judgeBackup({}, { at: daysAgo(36), ok: true }, NOW), { kind: 'drill-late', daysLate: 6, lastDay: daysAgo(36).slice(0, 10) });
  assert.deepEqual(judgeBackup({}, { at: '2026-12-09T10:00:00Z', ok: false }, NOW), { kind: 'drill-failed', day: '2026-12-09' });
});

test('the web copy counts toward the room; the statement limit can be set; bad numbers read as zero', () => {
  assert.equal(limitsUsed({ store: 'kv', bytes: 50 * MB, web: { bytes: 50 * MB } }).used.room, 73);
  assert.equal(limitsUsed({ bytes: ANSWER_BYTES }).used.answer, 100);
  assert.equal(limitsUsed({ readMs: 3000 }, { stmtMs: 60000 }).used.time, 5);
  assert.deepEqual(limitsUsed({ bytes: 'x', readMs: -5 }).used, { room: 0, answer: 0, time: 0 });
});

test('backupAlert reads status and drill from KV; no KV or a broken read = no line, never a throw', async () => {
  const data = new Map([['status', { store: 'kv', bytes: 120 * MB }], [DRILL_KEY, fresh]]);
  const kv = { get: async (k) => data.get(k) ?? null };
  assert.equal((await backupAlert({ BACKUP: kv }, NOW)).level, 80);
  data.set('status', { store: 'r2', bytes: MB, readMs: 2000 });
  assert.equal(await backupAlert({ BACKUP: kv, BACKUP_STMT_LIMIT_MS: '60000' }, NOW), null);
  assert.equal((await backupAlert({ BACKUP: kv, BACKUP_STMT_LIMIT_MS: '2500' }, NOW)).level, 80);
  assert.equal(await backupAlert({}, NOW), null);
  const was = console.error;
  console.error = () => {};
  try {
    assert.equal(await backupAlert({ BACKUP: { get: async () => { throw new Error('down'); } } }, NOW), null);
  } finally {
    console.error = was;
  }
});

test('G2: a failed night comes first and names the copy; R2 days older than 8 nights warn; drill day is the India day', () => {
  assert.deepEqual(judgeBackup({ ok: false, at: '2026-12-08T21:35:00Z', failed: ['web'] }, null, NOW), { kind: 'night-failed', failed: ['web'], day: '2026-12-09' });
  assert.deepEqual(judgeBackup({ ok: false, at: 'x' }, { at: daysAgo(1), ok: false }, NOW), { kind: 'night-failed', failed: [], day: null });
  const old = new Date(NOW.getTime() - 9 * 86400000).toISOString().slice(0, 10);
  assert.deepEqual(judgeBackup({ store: 'r2', oldestDay: old }, fresh, NOW), { kind: 'keeping-long', since: old });
  assert.equal(judgeBackup({ store: 'kv', oldestDay: old }, fresh, NOW), null, 'KV copies expire by themselves');
  assert.equal(judgeBackup({ store: 'r2', oldestDay: daysAgo(6).slice(0, 10) }, fresh, NOW), null);
  assert.deepEqual(judgeBackup({}, { at: '2026-12-08T20:00:00Z', ok: false }, NOW), { kind: 'drill-failed', day: '2026-12-09' }, '01:30 IST is the 9th in India');
});

// R-844 G5 review (10 Dec 2026, finding A1): a night that never wrote its result (the run was stopped, crashed, or the
// trigger did not fire) left last night's "ok" record in place, so HQ said nothing on every night with no copy.
test('G5: a backup record older than 30 hours says the nightly backup has not run, above every other line', () => {
  const at = daysAgo(2);
  assert.deepEqual(judgeBackup({ ok: true, at, store: 'r2', bytes: MB }, fresh, NOW), { kind: 'night-late', day: indiaDayOf(at) });
  assert.equal(judgeBackup({ ok: true, at, store: 'kv', bytes: 120 * MB }, { at: daysAgo(2), ok: false }, NOW).kind, 'night-late');
  assert.equal(judgeBackup({ ok: true, at: daysAgo(1), store: 'r2', bytes: MB }, fresh, NOW), null, '24 hours old is last night');
  assert.equal(judgeBackup({ ok: true, at: new Date(NOW.getTime() - 30 * 3600000).toISOString(), store: 'r2', bytes: MB }, fresh, NOW), null, '30 hours is still in time');
  assert.equal(judgeBackup({ ok: false, at, failed: ['gym'] }, fresh, NOW).kind, 'night-failed', 'a failed night keeps its own words');
  assert.equal(judgeBackup({ store: 'r2', bytes: MB }, fresh, NOW), null, 'no time in the record: not judged late');
});
