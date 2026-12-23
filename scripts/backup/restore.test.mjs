// node --test scripts/backup  (CI: ci.yml "Panel Worker tests"). The restore file maker, 3 Nov 2026.
// The real round trip against a database is scripts/backup/ci_drill.sh (CI "database" job).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { batchesOf, downloadDay, membersOf, quoteTag, readCopy, readWeb, restoreSql, sqliteValue, summary, webRestoreSql, webSummary } from './restore.mjs';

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

/** The batches of one table in the SQL, in order. */
const batches = (sql, table, tag = '$mutest$') => [...sql.matchAll(/^insert into mu_done select '(\w+)', '(\w+)', .*$/gm)]
  .filter((m) => m[2] === table).map((m) => m[0].split(tag)[1]);

test('the SQL carries the rows byte for byte, in one transaction, under a tag that is not in the data', () => {
  const text = JSON.stringify(copy);
  let i = 0;
  const tag = quoteTag(`x $muaaa$ y`, () => ['aaa', 'bbb'][i++]);
  assert.equal(tag, '$mubbb$');
  const sql = restoreSql(text, '$mutest$');
  assert.deepEqual(batches(sql, 'gyms'), [JSON.stringify(copy.tables.gyms)]);
  assert.deepEqual(batches(sql, 'users'), ['[{"id":"u1"}]']);
  assert.deepEqual(batches(sql, 'shop_orders'), []);
  assert.equal(sql.match(/^do \$\$ begin perform pg_temp\.mu_open\('public', 'shop_orders'\); end \$\$;$/gm).length, 1, 'an empty table must be there and be empty too');
  assert.equal(sql.match(/^begin;$/gm).length, 1);
  assert.equal(sql.match(/^commit;$/gm).length, 1);
  assert.doesNotMatch(sql.replaceAll('$mutest$', ''), /^\\|\\g /m, 'no psql command: the SQL editor must be able to run it');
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
  assert.match(sql, /pg_temp\.mu_unpack\(p_rows, \(select j->'b64'->p_table from mu_copy\)\)/);
  assert.match(sql, /insert into mu_copy values \(\$mutest\$\{.*"b64":\{"member_photos":\["jpeg"\]\}.*\}\$mutest\$::jsonb\)/);
  assert.ok(sql.includes(String.raw`to_jsonb('\x' || encode(decode(r->>c, 'base64'), 'hex'))`), 'one backslash in the SQL');
});

// R-1229 (24 Dec 2026): as one value a copy of 105 MB needed 1,114 MB of memory in the database; now it goes in batches.
const UGLY = [
  String.raw`{"id": 1, "kg": 1.10, "big": 123456789012345678901234567890.5, "e": 1E+400}`,
  String.raw`{"id":2,"t":"a \"quoted\" ]},{ text","back":"ends with a slash \\"}`,
  String.raw`{ "id" : 3 , "deep" : [ [ ] , { "x" : "\\\"]" } , "\u20b9 \ud83d\ude00" ] , "n" : null, "b": false }`,
  String.raw`{"id":4,"name":"Ram's ₹ ज़िम 😀 \\\\"}`,
];

test('rows are cut out at their own edges and never written again: odd numbers, quotes, brackets and slashes stay as they are', () => {
  for (const [open, comma, close] of [['[', ',', ']'], ['[ ', ' , ', ' ]'], ['[\n', ',\n ', '\n]']]) {
    const list = `${open}${UGLY.join(comma)}${close}`;
    assert.equal(JSON.parse(list).length, 4);
    assert.deepEqual([...membersOf(list, 0)].map((m) => list.slice(m.start, m.end)), UGLY);
    for (const [size, wanted] of [[1, 4], [200, 0], [1e6, 1]]) {
      const cut = [...batchesOf(list, 0, size)];
      assert.deepEqual(cut.flatMap((b) => [...membersOf(b, 0)].map((m) => b.slice(m.start, m.end))), UGLY, `size ${size}`);
      if (wanted) assert.equal(cut.length, wanted);
    }
  }
  assert.deepEqual([...batchesOf('[]', 0)], []);
  assert.deepEqual([...batchesOf('[ ]', 0)], []);
});

test('a big table goes in batches of at most the size; a row bigger than that goes alone', () => {
  const rows = [10, 10, 10, 500, 10, 10].map((n, i) => ({ id: i, t: 'x'.repeat(n) }));
  const text = JSON.stringify({ ...copy, counts: { gyms: 6 }, tables: { gyms: rows } });
  const parts = batches(restoreSql(text, '$mutest$', 60), 'gyms');
  assert.deepEqual(parts.map((b) => JSON.parse(b).map((r) => r.id)), [[0, 1], [2], [3], [4, 5]]);
  assert.equal(batches(restoreSql(text, '$mutest$'), 'gyms').length, 1);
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
