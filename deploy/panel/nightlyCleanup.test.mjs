// node --test deploy/panel  (CI). Audit B-31, B-32: the Worker's own nightly run, and an address of ours that is not there.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sqliteD1 } from './sqliteD1.mjs';
import worker from './worker.js';

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();
/** The month in India: on the first morning of a month it is not the month of UTC. */
const month = (ms) => iso(ms + 5.5 * 3_600_000).slice(0, 7);

/** What each nightly job deletes: one row that is too old, one that stays. The count reads the table. */
const JOBS = {
  crash: { table: 'feedback', old: 92, keep: 88, add: (db, at) => db.prepare("INSERT INTO feedback (at, source, text, status) VALUES (?, 'member', 'x', 'crash')").run(iso(at)) },
  voice: { table: 'ai_usage', old: 10, keep: 1, add: (db, at, id) => db.prepare("INSERT INTO ai_usage (day, gym_id, kind) VALUES (?, ?, 'voice')").run(iso(at).slice(0, 10), id) },
  owner: { table: 'assist_usage', old: 70, keep: 0, add: (db, at) => db.prepare('INSERT INTO assist_usage (month) VALUES (?)').run(`${month(at)}:trial-owner:k`) },
  codes: { table: 'phone_codes', old: 3, keep: 1, add: (db, at, id) => db.prepare("INSERT INTO phone_codes (id, phone_key, purpose, code_hash, created_at, expires_at) VALUES (?, 'p', 'join', 'h', ?, ?)").run(id, at, at) },
  asks: { table: 'phone_code_asks', old: 3, keep: 1, add: (db, at) => db.prepare("INSERT INTO phone_code_asks (at, phone_key, ip_key) VALUES (?, 'p', 'i')").run(at) },
  inbound: { table: 'phone_inbound', old: 3, keep: 1, add: (db, at, id) => db.prepare("INSERT INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at) VALUES (?, 'p', 'join', ?, ?, ?)").run(id, id, at, at) },
  friend: { table: 'friend_asks', old: 3, keep: 1, add: (db, at) => db.prepare("INSERT INTO friend_asks (at, ip_hash) VALUES (?, 'h')").run(iso(at)) },
  once: { table: 'once_keys', old: 3, keep: 1, add: (db, at, id) => db.prepare("INSERT INTO once_keys (scope, gym_id, actor, key, at) VALUES ('s', 'g', 'a', ?, ?)").run(id, iso(at)) },
};

/** Fills every table, runs the night, answers with the rows that are left per job. `broken`: this table is gone. */
async function night(broken) {
  const WEB = sqliteD1();
  const now = Date.now();
  for (const [name, j] of Object.entries(JOBS)) {
    j.add(WEB.sqlite, now - j.old * DAY, `${name}-old`);
    j.add(WEB.sqlite, now - j.keep * DAY, `${name}-keep`);
  }
  if (broken) WEB.sqlite.exec(`DROP TABLE ${broken}`);
  const jobs = [];
  const said = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = () => {};
  try {
    await worker.scheduled({ cron: '30 21 * * *' }, { WEB }, { waitUntil: (p) => jobs.push(p) });
    await Promise.all(jobs);
  } finally {
    Object.assign(console, said);
  }
  return Object.fromEntries(Object.entries(JOBS).filter(([, j]) => j.table !== broken).map(([name, j]) => [name, WEB.sqlite.prepare(`SELECT count(*) AS n FROM ${j.table}`).get().n]));
}

test('the night deletes the old row of every table and keeps the new one', async () => {
  assert.deepEqual(await night(), Object.fromEntries(Object.keys(JOBS).map((k) => [k, 1])));
});

for (const broken of ['feedback', 'phone_codes', 'once_keys']) {
  test(`the night with a broken table ${broken}: all other tables are cleaned`, async () => {
    const left = await night(broken);
    // The codes and the asks for a code are one job: codes first.
    if (broken === 'phone_codes') delete left.asks;
    for (const [name, n] of Object.entries(left)) assert.equal(n, 1, name);
  });
}

test('an /api address that is not there says "Not found", and never the admin app page', async () => {
  const ASSETS = { fetch: async () => new Response('<html>', { status: 200 }) };
  for (const method of ['GET', 'POST']) {
    for (const path of ['/api/nothing', '/api/', '/api/help/nothing', '/api/assist/nothing']) {
      const r = await worker.fetch(new Request(`https://app.mettleup.fit${path}`, { method, body: method === 'POST' ? '{}' : undefined }), { LANDING: 'live', ASSETS }, { waitUntil() {} });
      assert.equal(r.status, 404, `${method} ${path}`);
      assert.equal(await r.text(), 'Not found', `${method} ${path}`);
    }
  }
});
