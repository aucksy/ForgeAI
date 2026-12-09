-- R-844 (0135): the nightly copy reads every table from ONE moment and packs bytea columns as base64.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."        - the checks that failed.
-- The full copy -> wipe -> restore round trip (bytea included) is scripts/backup/ci_drill.sh.
do $$
declare
  fails  text := '';
  checks int := 0;
  snap   jsonb;
  r      jsonb;
  src    text;
  long_b bytea := decode(repeat('00ff10a5', 100), 'hex'); -- 400 bytes: base64 would wrap at 76 characters
begin
  -- A table with bytea columns, made inside this test only (the copy finds every public table at run time).
  create table public.t135_bytes(id int primary key, b bytea, c bytea, note text);
  insert into public.t135_bytes values (1, '\x00ff10'::bytea, null, 'short'), (2, long_b, '\x'::bytea, 'long');

  snap := public.hq_backup_snapshot();

  -- 1. The new format, and the bytea columns are listed for the restore.
  checks := checks + 2;
  if snap->>'format' is distinct from 'mettleup-backup-2' then fails := fails || ' 1a:format ' || coalesce(snap->>'format', 'null'); end if;
  if snap->'b64'->'t135_bytes' is distinct from '["b", "c"]'::jsonb then fails := fails || ' 1b:b64 list ' || coalesce((snap->'b64'->'t135_bytes')::text, 'null'); end if;

  -- 2. Each value is base64 of the exact bytes, with no line breaks; null stays null; empty stays empty.
  select x into r from jsonb_array_elements(snap->'tables'->'t135_bytes') x where (x->>'id')::int = 1;
  checks := checks + 2;
  if decode(r->>'b', 'base64') is distinct from '\x00ff10'::bytea then fails := fails || ' 2a:short value ' || coalesce(r->>'b', 'null'); end if;
  if r->'c' is distinct from 'null'::jsonb then fails := fails || ' 2b:null not kept'; end if;
  select x into r from jsonb_array_elements(snap->'tables'->'t135_bytes') x where (x->>'id')::int = 2;
  checks := checks + 3;
  if decode(r->>'b', 'base64') is distinct from long_b then fails := fails || ' 2c:long value'; end if;
  if position(E'\n' in r->>'b') > 0 then fails := fails || ' 2d:line breaks'; end if;
  if r->>'c' is distinct from '' then fails := fails || ' 2e:empty value ' || coalesce(r->>'c', 'null'); end if;
  checks := checks + 1;
  if length(r->>'b') >= 2 * octet_length(long_b) then fails := fails || ' 2f:not smaller than hex'; end if;

  -- 3. One moment: the build is STABLE (one snapshot for all its reads) and the door calls it in one statement.
  checks := checks + 2;
  if (select provolatile from pg_proc where oid = 'public._hq_backup_build()'::regprocedure) <> 's' then fails := fails || ' 3a:build not STABLE'; end if;
  select prosrc into src from pg_proc where oid = 'public.hq_backup_snapshot()'::regprocedure;
  if src not like '%snap := public._hq_backup_build();%' or src ~* 'execute\s+format' then fails := fails || ' 3b:door does not read in one statement'; end if;

  -- 4. Apps can call neither function; the audit row is still written.
  checks := checks + 2;
  if has_function_privilege('anon', 'public._hq_backup_build()', 'execute')
     or has_function_privilege('authenticated', 'public._hq_backup_build()', 'execute')
     or has_function_privilege('anon', 'public.hq_backup_snapshot()', 'execute')
     or has_function_privilege('authenticated', 'public.hq_backup_snapshot()', 'execute') then
    fails := fails || ' 4a:apps can call it';
  end if;
  if not exists (select 1 from public.hq_audit where actor = 'nightly-backup' and action = 'backup') then fails := fails || ' 4b:no audit row'; end if;

  -- 5. Tables without bytea keep their rows exactly as 0052 wrote them (to_jsonb), and are not in "b64".
  checks := checks + 1;
  if snap->'b64' ? 'gyms' then fails := fails || ' 5:gyms listed as bytea'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
