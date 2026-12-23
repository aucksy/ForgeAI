// Turn one nightly backup copy into a SQL file that puts it back (launch audit 3 Nov 2026, ops #1).
// The copy comes from Cloudflare KV (deploy/hq/backup.js): one or more parts, joined in order.
//
//   node scripts/backup/restore.mjs part-0 [part-1 ...] -o restore.sql
//   psql "<STAGING connection string>" -v ON_ERROR_STOP=1 -f restore.sql
//
// The rows go into the database byte for byte, as they stand in the copy: this script only finds where a row starts
// and ends, it never writes a value itself (so no number, date or text is changed by a JavaScript round trip).
// R-1229: they go in batches of about 1 MB (BATCH). As one value, a copy of 105 MB needed 1,114 MB of the database's
// memory (cloud test, 24 Dec 2026), and the live server has 0.5 GB. All of it is ONE transaction:
//   - foreign keys and triggers are paused for this session only (session_replication_role = replica, the
//     way Supabase's own restore guide does it), so tables can go in any order and the append-only audit
//     log accepts its old rows;
//   - every table must be EMPTY first (a restore never mixes with live rows; it stops otherwise);
//   - sign-in accounts first (auth.users, auth.identities), then every public table in the copy;
//   - counters (identity columns) are moved past the restored rows;
//   - each table's restored row count must equal the count stored in the copy, or NO row is kept (a counter may have moved);
//   - a copy with "leftOut" (since 0179: no staff PINs, no sign-in codes): those tables must be empty too, and every
//     open sign-in ends (an open desk tablet could set a PIN without the old one). Then follow the printed steps.
// The target must have the same migrations applied as the database the copy came from.
// Full drill: docs/BACKUP-RESTORE.md. CI proves the round trip on every push: scripts/backup/ci_drill.sh.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FORMAT = 'mettleup-backup-2';
// R-844: 0135 made copies 'mettleup-backup-2' (bytea columns as base64, listed in "b64"); older copies stay readable.
export const FORMATS = ['mettleup-backup-1', 'mettleup-backup-2'];
export const WEB_FORMAT = 'mettleup-web-1';

/** Join the parts' bytes and check it is one MettleUp copy. -> { text, snap } or throws with plain words. */
export function readCopy(buffers) {
  const text = Buffer.concat(buffers).toString('utf8');
  let snap;
  try {
    snap = JSON.parse(text);
  } catch {
    throw new Error('This is not a whole backup copy (it does not read as JSON). Are all parts there, in order?');
  }
  if (!FORMATS.includes(snap?.format)) throw new Error(`Not a MettleUp backup copy (format is ${JSON.stringify(snap?.format)}).`);
  if (!snap.tables || typeof snap.tables !== 'object' || !snap.counts) throw new Error('The copy has no tables.');
  for (const [t, rows] of Object.entries(snap.tables)) {
    if (!Array.isArray(rows) || rows.length !== snap.counts[t]) throw new Error(`Table ${t}: ${rows?.length} rows but the copy says ${snap.counts[t]}.`);
  }
  for (const t of Object.keys(snap.counts)) if (!(t in snap.tables)) throw new Error(`The copy counts table ${t} but does not hold it.`);
  for (const k of ['authUsers', 'authIdentities']) if (!Array.isArray(snap[k])) throw new Error(k in snap ? `The copy's ${k} is not a list.` : `The copy has no ${k}.`);
  return { text, snap };
}

/** A dollar-quote tag that does not occur in the text. */
export function quoteTag(text, rand = () => randomBytes(6).toString('hex')) {
  for (;;) {
    const tag = `$mu${rand()}$`;
    if (!text.includes(tag)) return tag;
  }
}

/** One line per table, for the person running the restore. PURE. */
export function summary(snap) {
  const rows = Object.values(snap.counts).reduce((a, b) => a + Number(b), 0);
  return [
    `Copy taken ${snap.takenAt}: ${Object.keys(snap.tables).length} tables, ${rows} rows, ${snap.authUsers?.length ?? 0} sign-in accounts.`,
    ...Object.entries(snap.counts).filter(([, n]) => n > 0).map(([t, n]) => `  ${t}: ${n}`),
  ].join('\n');
}

/** What the person must know and do after a restore (0179, R-1224). '' for a copy that leaves nothing out. PURE. */
export function afterRestore(snap) {
  if (!Array.isArray(snap.leftOut)) return '';
  return [
    `After the restore (this copy leaves out: ${snap.leftOut.join(', ')}):`,
    '  1. Nobody has a PIN and nobody is signed in. Each person uses "Forgot PIN" and the WhatsApp code to make a new PIN.',
    '     A very old owner key (gym_owner_keys) still opens its gym.',
    "  2. Never change the secret in phone_code_settings. It came back with the copy, and it finds each phone member's",
    '     account: with another secret each of them gets a new, empty account. The Worker secret PHONE_CODE_SECRET must',
    '     be the same value.',
    '  3. Pop-ups for owners stop until each owner signs in and switches alerts on again.',
  ].join('\n');
}

// ------------------------------------------------------------------ where each value of the copy starts and ends
const WHITE = /[\s]/;
const white = (text, i) => {
  while (WHITE.test(text[i])) i += 1;
  return i;
};
/** The place after the text value whose opening quote is at i. */
function afterText(text, i) {
  for (let k = i + 1; ; k += 1) {
    k = text.indexOf('"', k);
    if (k < 0) throw new Error('The copy ends inside a text.');
    let slashes = 0;
    while (text[k - 1 - slashes] === '\\') slashes += 1;
    if (slashes % 2 === 0) return k + 1;
  }
}
/** The place after the JSON value that starts at i. */
function afterValue(text, i) {
  if (text[i] === '"') return afterText(text, i);
  if (text[i] !== '{' && text[i] !== '[') {
    while (i < text.length && !/[\s,\]}]/.test(text[i])) i += 1;
    return i;
  }
  let depth = 0;
  for (let k = i; k < text.length; k += 1) {
    const c = text.charCodeAt(k);
    if (c === 34) k = afterText(text, k) - 1; // "
    else if (c === 123 || c === 91) depth += 1; // { [
    else if (c === 125 || c === 93) { // } ]
      depth -= 1;
      if (depth === 0) return k + 1;
    }
  }
  throw new Error('The copy ends inside a value.');
}
/** The members of the object (or the items of the list) that starts at i: { key, start, end } each. PURE. */
export function* membersOf(text, i) {
  const list = text[i] === '[';
  let k = white(text, i + 1);
  while (text[k] !== '}' && text[k] !== ']') {
    let key = null;
    if (!list) {
      const end = afterText(text, k);
      key = JSON.parse(text.slice(k, end));
      k = white(text, white(text, end) + 1); // past the colon
    }
    const end = afterValue(text, k);
    yield { key, start: k, end };
    k = white(text, end);
    if (text[k] === ',') k = white(text, k + 1);
  }
}

/** Rows of one table go in together until they hold this many characters. One bigger row goes alone. 4 MB needed 135 MB
 *  of the database's memory (cloud run 51427860647, 24 Dec 2026); ci_big_copy.sh holds it under 128 MB. */
export const BATCH = 1024 * 1024;

/** The list that starts at i, cut into lists of at most `size` characters, never inside a row. PURE. */
export function* batchesOf(text, i, size = BATCH) {
  let from = -1;
  let to = -1;
  for (const { start, end } of membersOf(text, i)) {
    if (from >= 0 && end - from > size) {
      yield `[${text.slice(from, to)}]`;
      from = -1;
    }
    if (from < 0) from = start;
    to = end;
  }
  if (from >= 0) yield `[${text.slice(from, to)}]`;
}

/**
 * The restore SQL. `text` is the copy exactly as stored. Plain SQL only, no psql command: without its two lines `begin;`
 * and `commit;` it also runs from one `do` block in the SQL editor (docs/BACKUP-RESTORE.md, step 4). PURE (given the tag).
 */
export function restoreSql(text, tag = quoteTag(text), size = BATCH) {
  const top = new Map([...membersOf(text, white(text, 0))].map((m) => [m.key, m]));
  const small = [...top.values()].filter((m) => !['tables', 'authUsers', 'authIdentities'].includes(m.key));
  const head = `{${small.map((m) => `${JSON.stringify(m.key)}:${text.slice(m.start, m.end)}`).join(',')}}`;
  const name = (v) => `'${v.replace(/'/g, "''")}'`;
  // One table: it must exist here and be empty, then its batches, then its counters.
  const table = (schema, t, start) => [
    `do $$ begin perform pg_temp.mu_open(${name(schema)}, ${name(t)}); end $$;`,
    ...[...(start === undefined ? [] : batchesOf(text, start, size))].map((rows) => `insert into mu_done select ${name(schema)}, ${name(t)}, pg_temp.mu_put(${name(schema)}, ${name(t)}, ${tag}${rows}${tag}::jsonb);`),
    `do $$ begin perform pg_temp.mu_close(${name(schema)}, ${name(t)}); end $$;`,
  ].join('\n');
  const listLength = (key) => (top.has(key) && text[top.get(key).start] === '[' ? [...membersOf(text, top.get(key).start)].length : 0);
  const auth = (key) => (top.has(key) && text[top.get(key).start] === '[' ? top.get(key).start : undefined);
  const tables = [...membersOf(text, top.get('tables').start)];
  return `-- MettleUp backup restore (scripts/backup/restore.mjs). Run on an EMPTY database with every migration applied:
--   psql "<connection string>" -v ON_ERROR_STOP=1 -f <this file>
-- One transaction: it either restores everything and every count matches, or keeps nothing.
begin;
-- This file is UTF-8. Without this line psql on Windows reads it in its own code page: a Hindi name comes back broken, and
-- every count still matches.
set local client_encoding = 'UTF8';
set local session_replication_role = replica;

-- The copy without its rows: format, time, counts, and which columns came as base64.
create temp table mu_copy(j jsonb) on commit drop;
insert into mu_copy values (${tag}${head}${tag}::jsonb);
create temp table mu_done(sch text, tab text, n int) on commit drop;

do $$
declare s jsonb; t text; has boolean; not_empty text[] := '{}';
begin
  select j into s from mu_copy;
  if s->>'format' not in (${FORMATS.map((f) => `'${f}'`).join(', ')}) then raise exception 'RESTORE: not a MettleUp backup copy'; end if;

  -- 0. Tables that the copy leaves out (0179): they must be empty here, else old PINs or codes would open the restored
  --    gyms. A copy from before 0179 has no "leftOut": nothing to check.
  for t in select jsonb_array_elements_text(s->'leftOut') loop
    if to_regclass(format('public.%I', t)) is null then
      raise exception 'RESTORE: table public.% is not on this database (apply every migration first)', t;
    end if;
    execute format('select exists (select 1 from public.%I)', t) into has;
    if has then not_empty := array_append(not_empty, format('public.%I', t)); end if;
  end loop;
  if cardinality(not_empty) > 0 then
    raise exception 'RESTORE: % already has rows, and this copy leaves that out. Nothing was written. Make sure that this is the new database and never the live one, then empty it: truncate table %;',
      array_to_string(not_empty, ', '), array_to_string(not_empty, ', ');
  end if;
end $$;

-- The table must exist here and be empty.
create or replace function pg_temp.mu_open(p_schema text, p_table text) returns void
  language plpgsql as $$
declare has boolean;
begin
  if not exists (select 1 from information_schema.columns where table_schema = p_schema and table_name = p_table and is_generated = 'NEVER') then
    raise exception 'RESTORE: table %.% is not on this database (apply every migration first)', p_schema, p_table;
  end if;
  execute format('select exists (select 1 from %I.%I)', p_schema, p_table) into has;
  if has then raise exception 'RESTORE: %.% already has rows; restore only into an empty database', p_schema, p_table; end if;
end $$;

-- R-844: bytea columns came as base64 (copy format 2, listed in "b64"): back to the bytes' own text form.
create or replace function pg_temp.mu_unpack(p_rows jsonb, p_cols jsonb) returns jsonb
  language plpgsql as $$
declare c text; out jsonb := p_rows;
begin
  if p_cols is null or p_rows is null then return p_rows; end if;
  for c in select jsonb_array_elements_text(p_cols) loop
    select coalesce(jsonb_agg(case when jsonb_typeof(r->c) = 'string'
        then jsonb_set(r, array[c], to_jsonb('\\x' || encode(decode(r->>c, 'base64'), 'hex'))) else r end), '[]'::jsonb)
      into out from jsonb_array_elements(out) r;
  end loop;
  return out;
end $$;

-- Put one batch of one table's rows back. -> rows written.
create or replace function pg_temp.mu_put(p_schema text, p_table text, p_rows jsonb) returns int
  language plpgsql as $$
declare cols text; n int;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
   where table_schema = p_schema and table_name = p_table and is_generated = 'NEVER';
  execute format('insert into %I.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::%I.%I, $1)',
                 p_schema, p_table, cols, cols, p_schema, p_table)
    using case when p_schema = 'public' then pg_temp.mu_unpack(p_rows, (select j->'b64'->p_table from mu_copy)) else p_rows end;
  get diagnostics n = row_count;
  return n;
end $$;

-- Counters past the restored rows, so the next new row does not collide.
create or replace function pg_temp.mu_close(p_schema text, p_table text) returns void
  language plpgsql as $$
declare c record; seq text;
begin
  if not exists (select 1 from mu_done d where d.sch = p_schema and d.tab = p_table) then return; end if;
  for c in select column_name from information_schema.columns
            where table_schema = p_schema and table_name = p_table
              and (is_identity = 'YES' or column_default like 'nextval(%') loop
    seq := pg_get_serial_sequence(format('%I.%I', p_schema, p_table), c.column_name);
    if seq is not null then
      execute format('select setval(%L, coalesce(max(%I)::bigint, 1), max(%I) is not null) from %I.%I',
                     seq, c.column_name, c.column_name, p_schema, p_table);
    end if;
  end loop;
end $$;

-- 1. Sign-in accounts. Password hashes and one-time tokens were never copied: blank them the way the
--    sign-in service expects (an empty text, not null), so the account loads; email-and-password accounts
--    then need "Forgot password".
${table('auth', 'users', auth('authUsers'))}
do $$
declare col text;
begin
  foreach col in array array['encrypted_password', 'confirmation_token', 'recovery_token', 'email_change_token_new',
      'email_change_token_current', 'reauthentication_token', 'phone_change_token', 'email_change', 'phone_change'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = col) then
      execute format('update auth.users set %I = '''' where %I is null', col, col);
    end if;
  end loop;
end $$;
${table('auth', 'identities', auth('authIdentities'))}

-- 2. Every public table in the copy.
${tables.map((t) => table('public', t.key, t.start)).join('\n')}

-- 3. Each count checked against the copy's own count, or nothing is kept.
do $$
declare s jsonb; bad text; total bigint; signed_out int;
begin
  select j into s from mu_copy;
  select string_agg(format(' %s: %s of %s', w.tab, w.got, w.want), '' order by w.tab) into bad from (
    select 'auth.users' as tab, (select coalesce(sum(d.n), 0) from mu_done d where d.sch = 'auth' and d.tab = 'users') as got, ${listLength('authUsers')}::bigint as want
    union all
    select 'auth.identities', (select coalesce(sum(d.n), 0) from mu_done d where d.sch = 'auth' and d.tab = 'identities'), ${listLength('authIdentities')}
    union all
    select c.key, (select coalesce(sum(d.n), 0) from mu_done d where d.sch = 'public' and d.tab = c.key), c.value::bigint from jsonb_each_text(s->'counts') c
  ) w where w.got <> w.want;
  if bad is not null then raise exception 'RESTORE FAILED, nothing kept:%', bad; end if;

  -- 4. The copy holds no PIN (0179): end every open sign-in, or an open desk tablet could set one without the old PIN.
  --    last_seen_at stays: "Forgot PIN" needs it (0123).
  if s ? 'leftOut' then
    update public.gym_sessions set ended_at = now() where ended_at is null;
    get diagnostics signed_out = row_count;
    raise notice 'RESTORE: % open sign-ins ended (the copy holds no PINs; next steps: docs/BACKUP-RESTORE.md)', signed_out;
  end if;
  -- 5. A table of this database that the copy does not know (a migration newer than the copy made it): say its name.
  select string_agg(c.relname::text, ', ' order by c.relname) into bad from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
     and not (s->'counts' ? c.relname::text) and not (coalesce(s->'leftOut', '[]'::jsonb) ? c.relname::text);
  if bad is not null then
    raise warning 'RESTORE: not in this copy, so nothing was put back into: %. If step 4 emptied it, add its setup rows again from its migration (docs/BACKUP-RESTORE.md)', bad;
  end if;
  select coalesce(sum(d.n), 0) into total from mu_done d where d.sch = 'public';
  raise notice 'RESTORE OK: % tables, % rows, % sign-in accounts (copy taken %)', ${tables.length}, total, ${listLength('authUsers')}, s->>'takenAt';
end $$;

commit;
`;
}

// ---------------------------------------------------------------- R-844: the web database (Cloudflare D1)
/** Read one web-database copy (web/<day>.json). -> snap, or throws with plain words. */
export function readWeb(buffer) {
  let snap;
  try {
    snap = JSON.parse(Buffer.from(buffer).toString('utf8'));
  } catch {
    throw new Error('This is not a whole web-database copy (it does not read as JSON).');
  }
  if (snap?.format !== WEB_FORMAT) throw new Error(`Not a MettleUp web-database copy (format is ${JSON.stringify(snap?.format)}).`);
  for (const [t, rows] of Object.entries(snap.tables || {})) {
    if (!Array.isArray(rows) || rows.length !== snap.counts?.[t]) throw new Error(`Web table ${t}: ${rows?.length} rows but the copy says ${snap.counts?.[t]}.`);
  }
  return snap;
}

/** One SQLite value. PURE. */
export function sqliteValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  const text = typeof v === 'string' ? v : JSON.stringify(v);
  return `'${text.replace(/'/g, "''")}'`;
}

/**
 * The SQL that puts a web-database copy back into an EMPTY D1 database that already has every panel migration
 * (deploy/panel/migrations) applied: `npx wrangler d1 execute <throwaway> --remote --file web.sql`. The table of
 * applied migrations (d1_migrations) is not restored: the target has its own. A copy with "leftOut" (since R-1224: no
 * sign-in codes, they live 10 minutes) leaves those tables empty; an older copy that holds them goes back whole. PURE.
 */
export function webRestoreSql(snap) {
  const out = ['-- MettleUp web-database restore (scripts/backup/restore.mjs --web). Into an EMPTY D1 database with every',
    '-- panel migration applied. D1 runs the file as one batch: an error keeps nothing.'];
  for (const [t, rows] of Object.entries(snap.tables)) {
    if (t === 'd1_migrations') continue;
    for (const r of rows) {
      const cols = Object.keys(r);
      out.push(`INSERT INTO "${t.replace(/"/g, '""')}" (${cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ')}) VALUES (${cols.map((c) => sqliteValue(r[c])).join(', ')});`);
    }
  }
  return `${out.join('\n')}\n`;
}

/** One line per web table, for the drill record. PURE. */
export function webSummary(snap) {
  const rows = Object.values(snap.counts).reduce((a, b) => a + Number(b), 0);
  const leftOut = Array.isArray(snap.leftOut) && snap.leftOut.length ? [`Not in this copy, so empty after the restore: ${snap.leftOut.join(', ')}.`] : [];
  return [`Web copy taken ${snap.takenAt}: ${Object.keys(snap.tables).length} tables, ${rows} rows.`, ...leftOut,
    ...Object.entries(snap.counts).filter(([, n]) => n > 0).map(([t, n]) => `  ${t}: ${n}`)].join('\n');
}

/**
 * Download one day from the second account's R2 (keys BACKUP_R2_ACCOUNT, BACKUP_R2_BUCKET, BACKUP_R2_KEY_ID,
 * BACKUP_R2_SECRET in the environment, never on the command line) into `dir`. -> the file names written.
 */
export async function downloadDay(day, dir, env = process.env, fetchImpl = fetch) {
  const { r2Config, r2Store } = await import('../../deploy/hq/r2s3.js');
  const cfg = r2Config(env);
  if (!cfg) throw new Error('Set BACKUP_R2_ACCOUNT, BACKUP_R2_BUCKET, BACKUP_R2_KEY_ID and BACKUP_R2_SECRET first.');
  const store = r2Store(cfg, { fetchImpl });
  const metaBytes = await store.get(`snap/${day}/meta`);
  if (!metaBytes) throw new Error(`No whole copy for ${day} (no meta: the night failed or the day is gone).`);
  const meta = JSON.parse(Buffer.from(metaBytes).toString('utf8'));
  const files = [];
  for (let i = 0; i < meta.parts; i++) {
    const b = await store.get(`snap/${day}/part/${i}`);
    if (!b) throw new Error(`Part ${i} of ${day} is missing.`);
    const f = join(dir, `part-${i}.json`);
    writeFileSync(f, b, { mode: 0o600 });
    files.push(f);
  }
  const web = await store.get(`web/${day}.json`);
  if (web) {
    const f = join(dir, 'web.json');
    writeFileSync(f, web, { mode: 0o600 });
    files.push(f);
  }
  return files;
}

async function main(argv) {
  if (argv[0] === '--r2') {
    const [, day, dir] = argv;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || !dir) {
      console.error('Use: node scripts/backup/restore.mjs --r2 <YYYY-MM-DD> <private folder>');
      process.exitCode = 2;
      return;
    }
    const files = await downloadDay(day, dir);
    console.log(`Downloaded ${files.length} files into ${dir}. They hold member data: delete them after the drill.`);
    return;
  }
  if (argv[0] === '--web') {
    const o = argv.indexOf('-o');
    if (!argv[1] || o < 0 || !argv[o + 1]) {
      console.error('Use: node scripts/backup/restore.mjs --web web.json -o web.sql');
      process.exitCode = 2;
      return;
    }
    const snap = readWeb(readFileSync(argv[1]));
    writeFileSync(argv[o + 1], webRestoreSql(snap));
    console.log(webSummary(snap));
    console.log(`Wrote ${argv[o + 1]}. Next: npx wrangler d1 execute <THROWAWAY database> --remote --file ${argv[o + 1]}`);
    return;
  }
  const out = argv.indexOf('-o');
  const file = out >= 0 ? argv[out + 1] : null;
  const parts = argv.filter((a, i) => a !== '-o' && i !== out + 1);
  if (!parts.length || !file) {
    console.error('Use: node scripts/backup/restore.mjs <part-0> [part-1 ...] -o restore.sql');
    process.exitCode = 2;
    return;
  }
  const { text, snap } = readCopy(parts.map((p) => readFileSync(p)));
  writeFileSync(file, restoreSql(text));
  console.log(summary(snap));
  console.log(`Wrote ${file}. Next: psql "<STAGING connection string>" -v ON_ERROR_STOP=1 -f ${file}`);
  const steps = afterRestore(snap);
  if (steps) console.log(steps);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
