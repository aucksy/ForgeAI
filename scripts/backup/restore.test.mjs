// node --test scripts/backup  (CI: ci.yml "Panel Worker tests"). The restore file maker, 3 Nov 2026.
// The real round trip against a database is scripts/backup/ci_drill.sh (CI "database" job).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { downloadDay, quoteTag, readCopy, readWeb, restoreSql, sqliteValue, summary, webRestoreSql, webSummary } from './restore.mjs';

const copy = { format: 'mettleup-backup-1', takenAt: '2026-11-04T03:00:00Z', counts: { gyms: 1, shop_orders: 0 },
  authUsers: [{ id: 'u1' }], authIdentities: [], tables: { gyms: [{ gym_id: 'g1', name: "Ram's $$ gym" }], shop_orders: [] } };

test('parts join back into one copy; a missing part or a wrong file is refused in plain words', () => {
  const text = JSON.stringify(copy);
  const cut = Math.floor(text.length / 2);
  const { snap } = readCopy([Buffer.from(text.slice(0, cut)), Buffer.from(text.slice(cut))]);
  assert.equal(snap.tables.gyms[0].name, "Ram's $$ gym");
  assert.throws(() => readCopy([Buffer.from(text.slice(0, cut))]), /not a whole backup copy/);
  assert.throws(() => readCopy([Buffer.from('{"format":"other"}')]), /Not a MettleUp backup/);
  assert.throws(() => readCopy([Buffer.from(JSON.stringify({ ...copy, counts: { gyms: 2, shop_orders: 0 } }))]), /gyms: 1 rows but the copy says 2/);
  assert.match(summary(snap), /2 tables, 1 rows, 1 sign-in accounts/);
});

test('the SQL carries the copy byte for byte, in one transaction, under a tag that is not in the data', () => {
  const text = JSON.stringify(copy);
  let i = 0;
  const tag = quoteTag(`x $muaaa$ y`, () => ['aaa', 'bbb'][i++]);
  assert.equal(tag, '$mubbb$');
  const sql = restoreSql(text, '$mutest$');
  assert.ok(sql.includes(`$mutest$${text}$mutest$::jsonb`));
  assert.match(sql, /^begin;$/m);
  assert.match(sql, /^commit;$/m);
  assert.match(sql, /set local session_replication_role = replica/);
  assert.match(sql, /already has rows/);
  assert.match(sql, /RESTORE FAILED, nothing kept/);
});

// ---------------------------------------------------------------- R-844 (9 Dec 2026)
test('copy format 2 (0135) is read; its base64 bytea columns are turned back inside the SQL', () => {
  const v2 = { ...copy, format: 'mettleup-backup-2', b64: { member_photos: ['jpeg'] } };
  const { snap } = readCopy([Buffer.from(JSON.stringify(v2))]);
  assert.equal(snap.format, 'mettleup-backup-2');
  const sql = restoreSql(JSON.stringify(v2), '$mutest$');
  assert.match(sql, /'mettleup-backup-1', 'mettleup-backup-2'/);
  assert.match(sql, /pg_temp\.mu_unpack\(s->'tables'->t, s->'b64'->t\)/);
  assert.ok(sql.includes(String.raw`to_jsonb('\x' || encode(decode(r->>c, 'base64'), 'hex'))`), 'one backslash in the SQL');
});

test('web copy: read, refused when cut or miscounted, and turned into SQLite inserts with every value kind', () => {
  const web = { format: 'mettleup-web-1', takenAt: '2026-12-09T21:30:00Z', counts: { billing_payments: 2, d1_migrations: 1, leads: 0 },
    tables: { billing_payments: [{ id: 'p1', amount: 999, paid: true, note: "Ram's gym", extra: { a: 1 } }, { id: 'p2', amount: null, paid: false, note: '' }],
      d1_migrations: [{ id: 1, name: '0001.sql' }], leads: [] } };
  const snap = readWeb(Buffer.from(JSON.stringify(web)));
  assert.throws(() => readWeb(Buffer.from(JSON.stringify(web).slice(0, 40))), /not a whole web-database copy/);
  assert.throws(() => readWeb(Buffer.from(JSON.stringify({ ...web, counts: { ...web.counts, leads: 3 } }))), /leads: 0 rows but the copy says 3/);
  const sql = webRestoreSql(snap);
  assert.ok(sql.includes(`INSERT INTO "billing_payments" ("id", "amount", "paid", "note", "extra") VALUES ('p1', 999, 1, 'Ram''s gym', '{"a":1}');`));
  assert.ok(sql.includes(`VALUES ('p2', NULL, 0, '');`));
  assert.ok(!sql.includes('d1_migrations'), 'the target keeps its own migration list');
  assert.match(webSummary(snap), /3 tables, 3 rows\./);
  assert.equal(sqliteValue(Number.NaN), 'NULL');
});

test('download from R2: meta first, every part, the web copy; a day without meta is refused', async () => {
  const { mkdtempSync, readFileSync: rf, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(`${tmpdir()}/r844-`);
  const objects = new Map([
    ['snap/2026-12-09/meta', JSON.stringify({ parts: 2 })], ['snap/2026-12-09/part/0', '{"a":'], ['snap/2026-12-09/part/1', '1}'], ['web/2026-12-09.json', '{}'],
  ]);
  const fetchImpl = async (url) => {
    const key = decodeURIComponent(new URL(url).pathname.split('/').slice(2).join('/'));
    return objects.has(key) ? new Response(objects.get(key)) : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
  };
  const env = { BACKUP_R2_ACCOUNT: 'acc2', BACKUP_R2_BUCKET: 'b', BACKUP_R2_KEY_ID: 'k', BACKUP_R2_SECRET: 's' };
  try {
    const files = await downloadDay('2026-12-09', dir, env, fetchImpl);
    assert.equal(files.length, 3);
    assert.equal(rf(files[0], 'utf8') + rf(files[1], 'utf8'), '{"a":1}');
    await assert.rejects(downloadDay('2026-12-01', dir, env, fetchImpl), /No whole copy for 2026-12-01/);
    await assert.rejects(downloadDay('2026-12-09', dir, {}, fetchImpl), /Set BACKUP_R2_ACCOUNT/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
