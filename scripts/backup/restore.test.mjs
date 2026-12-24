// node --test scripts/backup  (CI: ci.yml "Panel Worker tests"). The restore file maker, 3 Nov 2026.
// The real round trip against a database is scripts/backup/ci_drill.sh (CI "database" job).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { afterRestore, batchesOf, downloadDay, membersOf, quoteTag, readCopy, readWeb, restoreSql, sqliteValue, summary, webRestoreSql, webSummary } from './restore.mjs';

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
  assert.throws(() => readCopy([Buffer.from(JSON.stringify({ ...copy, counts: { gyms: 1, shop_orders: 0, gone: 3 } }))]), /counts table gone but does not hold it/);
  for (const odd of [null, { a: 1 }]) assert.throws(() => readCopy([Buffer.from(JSON.stringify({ ...copy, authUsers: odd }))]), /authUsers is not a list/);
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

// ---------------------------------------------------------------- R-1224 (0179): PINs and codes are in no copy
const v3 = { ...copy, format: 'mettleup-backup-2', leftOut: ['gym_signin_codes', 'gym_staff_pins'] };

test('the SQL says its own encoding before any row, and names a table that the copy does not know (R-1229)', () => {
  const sql = restoreSql(JSON.stringify({ ...copy, tables: { gyms: [{ name: 'आशा जिम' }] }, counts: { gyms: 1 } }), '$t$');
  const at = sql.indexOf("set local client_encoding = 'UTF8';");
  assert.ok(at > sql.indexOf('begin;') && at < sql.indexOf('आशा'));
  assert.match(sql, /raise warning 'RESTORE: not in this copy, so nothing was put back into: %/);
  assert.ok(sql.indexOf('RESTORE: not in this copy') < sql.indexOf('RESTORE OK'));
});

test('a copy without one of the two sign-in lists is refused', () => {
  for (const k of ['authUsers', 'authIdentities']) {
    const less = { ...copy };
    delete less[k];
    assert.throws(() => readCopy([Buffer.from(JSON.stringify(less))]), new RegExp(`has no ${k}`));
  }
});

test('0179: rows in a left-out table stop the restore before its first write; open sign-ins end after the counts are checked', () => {
  const sql = restoreSql(JSON.stringify(v3), '$mutest$');
  const block = sql.slice(sql.indexOf('\ndo $$'));
  const at = (what) => {
    const i = block.indexOf(what);
    assert.ok(i >= 0, `not in the restore file: ${what}`);
    return i;
  };
  // Read from the copy itself, so a copy without "leftOut" (before 0179) goes on as before (proven by ci_drill.sh).
  assert.ok(at("jsonb_array_elements_text(s->'leftOut')") < at("mu_put('auth', 'users'"));
  assert.ok(at('truncate table %;') < at("mu_put('auth', 'users'"), 'the message says how to empty the table');
  assert.ok(at("if s ? 'leftOut' then") > at('RESTORE FAILED, nothing kept'));
  assert.ok(at('update public.gym_sessions set ended_at = now() where ended_at is null') > at("if s ? 'leftOut' then"));
});

test('0179: the tool prints the steps after a restore; for a copy from before 0179 it prints none', async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const dir = mkdtempSync(join(tmpdir(), 'r1224-'));
  const run = (snap) => {
    writeFileSync(join(dir, 'copy.json'), JSON.stringify(snap));
    return execFileSync(process.execPath, [fileURLToPath(new URL('./restore.mjs', import.meta.url)), join(dir, 'copy.json'), '-o', join(dir, 'restore.sql')], { encoding: 'utf8' });
  };
  try {
    const out = run(v3);
    assert.ok(out.includes(afterRestore(v3)));
    for (const words of [/gym_signin_codes, gym_staff_pins/, /Forgot PIN/, /gym_owner_keys/, /Never change the secret in phone_code_settings/, /PHONE_CODE_SECRET/, /alerts on again/]) assert.match(out, words);
    const old = run(copy);
    assert.equal(afterRestore(copy), '');
    assert.doesNotMatch(old, /Forgot PIN|After the restore/);
    assert.match(old, /Next: psql/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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

test('web copy without the sign-in codes (R-1224): read, put back, and the summary names what it leaves out; an older copy as before', () => {
  const web = { format: 'mettleup-web-1', takenAt: '2026-12-24T21:30:00Z', leftOut: ['phone_code_asks', 'phone_codes'], counts: { leads: 1 }, tables: { leads: [{ id: 1 }] } };
  const snap = readWeb(Buffer.from(JSON.stringify(web)));
  const sql = webRestoreSql(snap);
  assert.ok(sql.includes('INSERT INTO "leads" ("id") VALUES (1);'));
  assert.doesNotMatch(sql, /phone_code/);
  assert.match(webSummary(snap), /1 tables, 1 rows\./);
  assert.match(webSummary(snap), /Not in this copy, so empty after the restore: phone_code_asks, phone_codes/);
  const old = { format: web.format, takenAt: web.takenAt, counts: { phone_codes: 1 }, tables: { phone_codes: [{ id: 'c1' }] } };
  const oldSnap = readWeb(Buffer.from(JSON.stringify(old)));
  assert.match(webRestoreSql(oldSnap), /INSERT INTO "phone_codes"/);
  assert.doesNotMatch(webSummary(oldSnap), /Not in this copy/);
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
