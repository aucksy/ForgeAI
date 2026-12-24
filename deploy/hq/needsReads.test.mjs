// node --test deploy/hq/needsReads.test.mjs  (CI: ci.yml "HQ Worker tests"). F554 (R-1231): "Needs you" counts the open help
// questions without reading the finished messages. Node's own SQLite, with the panel's real migrations.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { FEEDBACK_STATUS, needsReply, NEEDS_REPLY_SQL } from './web.js';

const DIR = new URL('../panel/migrations/', import.meta.url);
const db = new DatabaseSync(':memory:');
for (const f of readdirSync(DIR).filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, DIR), 'utf8'));
const add = db.prepare('INSERT INTO feedback (at, source, text, status, covered, helped, reply) VALUES (?, ?, ?, ?, ?, ?, ?)');
for (const source of ['member', 'admin', 'web'])
  for (const status of [...FEEDBACK_STATUS, 'crash'])
    for (const covered of ['', 'yes', 'no', 'none'])
      for (const helped of ['', 'yes', 'no'])
        for (const reply of ['', 'Hello']) add.run('2026-12-24T00:00:00Z', source, 't', status, covered, helped, reply);

test('still works: "Needs you" numbers: the same rows as the rule in words, on every mix of values', () => {
  const all = db.prepare('SELECT * FROM feedback').all();
  const want = all.filter(needsReply).map((r) => r.id);
  assert.ok(want.length > 10 && want.length < all.length);
  assert.deepEqual(db.prepare(`SELECT id FROM feedback WHERE ${NEEDS_REPLY_SQL} ORDER BY id`).all().map((r) => r.id), want);
});

test('the open statuses are all of ours without done and spam: a new status word cannot be forgotten', () => {
  const inSql = [.../status IN \(([^)]*)\)/.exec(NEEDS_REPLY_SQL)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(inSql.sort(), FEEDBACK_STATUS.filter((s) => s !== 'done' && s !== 'spam').sort());
});

test('the count uses the index and does not read the whole table', () => {
  const plan = db.prepare(`EXPLAIN QUERY PLAN SELECT COUNT(*) AS n FROM feedback WHERE ${NEEDS_REPLY_SQL}`).all().map((r) => r.detail).join(' ');
  assert.match(plan, /SEARCH feedback USING INDEX feedback_status/);
});
