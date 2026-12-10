// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-946 slice 1 (docs/designs/R-946.md): the Workers'
// once-only store. A write sent twice with the same id (the answer to the first was lost) runs ONCE and the second
// try gets the first one's small answer; a try while the first still runs is told "still saving"; a refusal or an
// error stores nothing; the store being down lets a free write run (logged) but refuses a paid one.
// D1 is real SQLite built from ./migrations (sqliteD1.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { deleteOldOnceKeys, ONCE_RUNNING_MS, withOnce } from './once.js';
import { sqliteD1 } from './sqliteD1.mjs';

const base = { scope: 'feedback', gym: 'gym-1', actor: 'staff-1', key: 'act0001abcd-0a1b2c3d' };

test('same id twice: the write runs once, the retry gets the stored small answer', async () => {
  const db = sqliteD1();
  let runs = 0;
  const fn = async () => {
    runs += 1;
    return { done: true, answer: { id: 'fb-1' }, value: { ok: true, id: 'fb-1', text: 'secret words' } };
  };
  const a = await withOnce(db, base, fn);
  const b = await withOnce(db, base, fn);
  assert.equal(runs, 1);
  assert.deepEqual(a, { kind: 'new', value: { ok: true, id: 'fb-1', text: 'secret words' } });
  assert.deepEqual(b, { kind: 'again', answer: { id: 'fb-1' } });
  const row = db.sqlite.prepare('SELECT state, answer FROM once_keys').get();
  assert.equal(row.state, 'done');
  assert.equal(row.answer, '{"id":"fb-1"}');
});

test('a new id, another person or another gym is a new action', async () => {
  const db = sqliteD1();
  let runs = 0;
  const fn = async () => ({ done: true, answer: { n: ++runs }, value: runs });
  await withOnce(db, base, fn);
  await withOnce(db, { ...base, key: 'act0002abcd-0a1b2c3d' }, fn);
  await withOnce(db, { ...base, actor: 'staff-2' }, fn);
  await withOnce(db, { ...base, gym: 'gym-2' }, fn);
  await withOnce(db, { ...base, scope: 'leads' }, fn);
  assert.equal(runs, 5);
});

test('a retry while the first try still runs is told still saving; an old unfinished try is taken over', async () => {
  const db = sqliteD1();
  let release;
  const slow = () => new Promise((r) => (release = r));
  const first = withOnce(db, base, async () => {
    await slow();
    return { done: true, answer: { id: 'x' }, value: 'first' };
  });
  await new Promise((r) => setImmediate(r));
  let runs = 0;
  const second = await withOnce(db, base, async () => ({ done: true, answer: {}, value: ++runs }));
  assert.deepEqual(second, { kind: 'busy' });
  release();
  assert.deepEqual(await first, { kind: 'new', value: 'first' });

  const db2 = sqliteD1();
  const old = new Date(Date.now() - ONCE_RUNNING_MS - 5000).toISOString();
  db2.sqlite
    .prepare("INSERT INTO once_keys (scope, gym_id, actor, key, state, at) VALUES (?, ?, ?, ?, 'running', ?)")
    .run(base.scope, base.gym, base.actor, base.key, old);
  const r = await withOnce(db2, base, async () => ({ done: true, answer: { id: 'y' }, value: 'taken over' }));
  assert.deepEqual(r, { kind: 'new', value: 'taken over' });
});

test('a refusal or an error stores nothing, so the same id can save later', async () => {
  const db = sqliteD1();
  const refused = await withOnce(db, base, async () => ({ done: false, value: { error: 'INVALID' } }));
  assert.deepEqual(refused, { kind: 'new', value: { error: 'INVALID' } });
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM once_keys').get().n, 0);
  await assert.rejects(withOnce(db, base, async () => { throw new Error('boom'); }), /boom/);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM once_keys').get().n, 0);
  const ok = await withOnce(db, base, async () => ({ done: true, answer: { id: 'z' }, value: 'saved' }));
  assert.deepEqual(ok, { kind: 'new', value: 'saved' });
});

test('no id (an old app) runs as before and stores nothing; a malformed id is refused', async () => {
  const db = sqliteD1();
  let runs = 0;
  const fn = async () => ({ done: true, answer: {}, value: ++runs });
  await withOnce(db, { ...base, key: '' }, fn);
  await withOnce(db, { ...base, key: null }, fn);
  assert.equal(runs, 2);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM once_keys').get().n, 0);
  assert.deepEqual(await withOnce(db, { ...base, key: 'bad id!' }, fn), { kind: 'invalid' });
  assert.equal(runs, 2);
});

test('store down: a free write runs (and logs), a paid write is refused', async () => {
  const broken = { prepare: () => ({ bind: () => ({ run: async () => { throw new Error('D1 down'); }, first: async () => { throw new Error('D1 down'); } }) }) };
  const warn = console.warn;
  const logged = [];
  console.warn = (...a) => logged.push(a.join(' '));
  try {
    let runs = 0;
    const free = await withOnce(broken, base, async () => ({ done: true, answer: {}, value: ++runs }));
    assert.deepEqual(free, { kind: 'new', value: 1 });
    const paid = await withOnce(broken, { ...base, paid: true }, async () => ({ done: true, answer: {}, value: ++runs }));
    assert.deepEqual(paid, { kind: 'down' });
    assert.equal(runs, 1);
    assert.ok(logged.some((l) => l.includes('[once]')));
  } finally {
    console.warn = warn;
  }
});

test('the nightly clean-up deletes ids older than 2 days and keeps newer ones', async () => {
  const db = sqliteD1();
  const ins = db.sqlite.prepare("INSERT INTO once_keys (scope, gym_id, actor, key, state, at) VALUES ('s', 'g', 'a', ?, 'done', ?)");
  ins.run('act-old-0001', new Date(Date.now() - 3 * 86400000).toISOString());
  ins.run('act-new-0001', new Date(Date.now() - 1 * 86400000).toISOString());
  assert.equal(await deleteOldOnceKeys(db), 1);
  assert.deepEqual(db.sqlite.prepare('SELECT key FROM once_keys').all().map((r) => r.key), ['act-new-0001']);
});

// G5 code review A1 (10 Dec 2026): fn notes its saved answer before a slow, paid part; if that try is cut off, a
// take-over after 60 s answers from the note and never runs fn again.
test('a try cut off after it saved: the take-over gets the noted answer and does not run again', async () => {
  const db = sqliteD1();
  let release;
  const first = withOnce(db, base, async (saved) => {
    await saved({ id: 'q-7' });
    await new Promise((r) => (release = r));
    return { done: true, answer: { id: 'q-7', ai: true }, value: 'first' };
  });
  for (let i = 0; i < 50 && !release; i++) await new Promise((r) => setImmediate(r));
  db.sqlite.prepare('UPDATE once_keys SET at = ?').run(new Date(Date.now() - ONCE_RUNNING_MS - 5000).toISOString());
  let runs = 0;
  const r = await withOnce(db, base, async () => ({ done: true, answer: {}, value: ++runs }));
  assert.deepEqual(r, { kind: 'again', answer: { id: 'q-7' } });
  assert.equal(runs, 0);
  assert.equal(db.sqlite.prepare('SELECT state FROM once_keys').get().state, 'done');
  release();
  await first;
});
