-- F463 (0169): the nightly copy finishes inside its time limit again.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."        - the checks that failed.
-- Before 0169 checks 1a, 1c, 3a and 5 fail: the backup call and the keep-for clean-up had no time limit of their own
-- (so the Data API gave them the HQ key's 8 s; from 18 Dec 2026 every backup night went over), and the build rewrote
-- the whole copy once per table. A later migration that re-creates either function without the setting fails 1a/1c.
-- That the Data API really applies the setting: scripts/backup/ci_timeout_check.sh (same CI job).
-- The full copy -> wipe -> restore round trip is scripts/backup/ci_drill.sh.
do $$
declare
  fails  text := '';
  checks int := 0;
  cfg    text[];
  src    text;
  old_c  jsonb;
  new_c  jsonb;
  snap   jsonb;
  t0     timestamptz;
  old_ms numeric;
  new_ms numeric;
begin
  -- Rows in more than one table, one of them with bytea, so the comparison below has something to compare.
  create table public.t169_a(id int primary key, note text, at timestamptz default now());
  create table public.t169_b(id int primary key, b bytea, n numeric, j jsonb);
  insert into public.t169_a(id, note) select g, 'row ' || g from generate_series(1, 300) g;
  insert into public.t169_b values (1, '\x00ff10'::bytea, 1.50, '{"k": [1, 2]}'), (2, null, null, null),
    (3, decode(repeat('00ff10a5', 100), 'hex'), -3, '"s"');
  -- About 5 MB in a table that sorts FIRST, so the old build carries it through every later table (check 5).
  create table public.a169_big(id int primary key, note text);
  insert into public.a169_big select g, repeat(md5(g::text), 8) from generate_series(1, 20000) g;

  -- 1. The backup call and the keep-for clean-up carry their own 55 s limit (the Data API lifts it into the call);
  --    the backup call keeps its search_path; the build inside it has none (a nested setting is not lifted).
  select proconfig into cfg from pg_proc where oid = 'public.hq_backup_snapshot()'::regprocedure;
  checks := checks + 2;
  -- 0170 (22 Dec 2026, stopgap) sets the copy call's own limit to 8 s; its test checks the exact value.
  if not exists (select 1 from unnest(coalesce(cfg, '{}')) c where c like 'statement_timeout=%') then fails := fails || ' 1a:no own time limit ' || coalesce(cfg::text, 'null'); end if;
  if not ('search_path=public' = any(coalesce(cfg, '{}'))) then fails := fails || ' 1b:search_path lost ' || coalesce(cfg::text, 'null'); end if;
  select proconfig into cfg from pg_proc where oid = 'public.hq_keep_rules_run(timestamptz)'::regprocedure;
  checks := checks + 1;
  if not ('statement_timeout=55s' = any(coalesce(cfg, '{}'))) then fails := fails || ' 1c:keep rules no own limit ' || coalesce(cfg::text, 'null'); end if;
  select proconfig into cfg from pg_proc where oid = 'public._hq_backup_build()'::regprocedure;
  checks := checks + 1;
  if exists (select 1 from unnest(coalesce(cfg, '{}')) c where c like 'statement_timeout=%') then fails := fails || ' 1d:limit on the build'; end if;

  -- 2. The copy is the same, value for value and as text, as 0135's build (the old body, kept here as
  --    pg_temp.build_0135). Each is timed for check 5. 0179 (R-1224) leaves two tables out and names them under
  --    "leftOut": the comparison is without them.
  create function pg_temp.build_0135() returns jsonb language plpgsql stable set search_path = public as $f$
  declare
    t record; cols text; b64 text[]; rows_j jsonb;
    tabs jsonb := '{}'::jsonb; counts jsonb := '{}'::jsonb; packed jsonb := '{}'::jsonb; users jsonb; idents jsonb;
    drop_cols text[] := array['encrypted_password', 'confirmation_token', 'recovery_token', 'email_change_token_new',
      'email_change_token_current', 'reauthentication_token', 'phone_change_token'];
  begin
    for t in select c.oid, c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition order by c.relname loop
      select array_agg(a.attname::text order by a.attnum) into b64 from pg_attribute a
       where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and a.atttypid = 'bytea'::regtype;
      if b64 is null then
        execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t.name) into rows_j;
      else
        select string_agg(format('%L, replace(encode(x.%I, ''base64''), E''\n'', '''')', c, c), ', ') into cols from unnest(b64) c;
        execute format('select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(%s)), ''[]''::jsonb) from public.%I x', cols, t.name) into rows_j;
        packed := packed || jsonb_build_object(t.name, to_jsonb(b64));
      end if;
      tabs := tabs || jsonb_build_object(t.name, rows_j);
      counts := counts || jsonb_build_object(t.name, jsonb_array_length(rows_j));
    end loop;
    select coalesce(jsonb_agg(to_jsonb(u) - drop_cols), '[]'::jsonb) into users from auth.users u;
    select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) into idents from auth.identities i;
    return jsonb_build_object('format', 'mettleup-backup-2', 'takenAt', now(), 'counts', counts, 'b64', packed,
      'authUsers', users, 'authIdentities', idents, 'tables', tabs);
  end $f$;
  t0 := clock_timestamp();
  old_c := pg_temp.build_0135();
  old_ms := extract(epoch from clock_timestamp() - t0) * 1000;
  t0 := clock_timestamp();
  new_c := public._hq_backup_build();
  new_ms := extract(epoch from clock_timestamp() - t0) * 1000;
  raise notice 'F463 build times with a 5 MB table first: 0135 % ms, 0169 % ms', round(old_ms), round(new_ms);
  checks := checks + 6;
  if new_c->'leftOut' is distinct from '["gym_new_pin_waits", "gym_signin_codes", "gym_staff_pins"]'::jsonb then
    fails := fails || ' 2f:left out ' || coalesce(new_c->>'leftOut', 'null');
  end if;
  new_c := new_c - 'leftOut';
  old_c := old_c #- '{tables,gym_staff_pins}' #- '{counts,gym_staff_pins}' #- '{b64,gym_staff_pins}'
    #- '{tables,gym_new_pin_waits}' #- '{counts,gym_new_pin_waits}' #- '{b64,gym_new_pin_waits}'
    #- '{tables,gym_signin_codes}' #- '{counts,gym_signin_codes}' #- '{b64,gym_signin_codes}';
  if new_c is distinct from old_c then
    fails := fails || ' 2a:copy differs from 0135 (keys ' || coalesce((select string_agg(k, ',') from jsonb_object_keys(new_c) k
      where new_c->k is distinct from old_c->k), 'none') || ')';
  end if;
  if new_c::text is distinct from old_c::text then fails := fails || ' 2b:copy text differs from 0135'; end if;
  if (new_c->'counts'->>'t169_a')::int is distinct from 300 or (new_c->'counts'->>'a169_big')::int is distinct from 20000 then
    fails := fails || ' 2c:counts ' || coalesce(new_c->'counts'->>'t169_a', 'null') || '/' || coalesce(new_c->'counts'->>'a169_big', 'null');
  end if;
  if new_c->'b64'->'t169_b' is distinct from '["b"]'::jsonb then fails := fails || ' 2d:b64 list ' || coalesce((new_c->'b64'->'t169_b')::text, 'null'); end if;
  if (select count(*) from jsonb_object_keys(new_c->'tables')) <> (select count(*) from jsonb_object_keys(new_c->'counts')) then
    fails := fails || ' 2e:tables and counts differ';
  end if;

  -- 3. The build joins the tables once: no "copy so far || one more table" inside the loop.
  select prosrc into src from pg_proc where oid = 'public._hq_backup_build()'::regprocedure;
  checks := checks + 2;
  if src ~ '\m(\w+)\s*:=\s*\1\s*\|\|\s*jsonb_build_object' then fails := fails || ' 3a:copy rewritten per table'; end if;
  if src !~ 'jsonb_object_agg' then fails := fails || ' 3b:no single join'; end if;

  -- 4. Still one moment, still the only door, still closed to apps; the audit row is still written.
  checks := checks + 4;
  if (select provolatile from pg_proc where oid = 'public._hq_backup_build()'::regprocedure) <> 's' then fails := fails || ' 4a:build not STABLE'; end if;
  select prosrc into src from pg_proc where oid = 'public.hq_backup_snapshot()'::regprocedure;
  if src not like '%snap := public._hq_backup_build();%' then fails := fails || ' 4b:door changed'; end if;
  if has_function_privilege('anon', 'public._hq_backup_build()', 'execute')
     or has_function_privilege('authenticated', 'public._hq_backup_build()', 'execute')
     or has_function_privilege('anon', 'public.hq_backup_snapshot()', 'execute')
     or has_function_privilege('authenticated', 'public.hq_backup_snapshot()', 'execute')
     or has_function_privilege('anon', 'public.hq_keep_rules_run(timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_keep_rules_run(timestamptz)', 'execute') then
    fails := fails || ' 4c:apps can call it';
  end if;
  snap := public.hq_backup_snapshot();
  if snap->>'format' is distinct from 'mettleup-backup-2'
     or not exists (select 1 from public.hq_audit where actor = 'nightly-backup' and action = 'backup'
                     and (detail->>'rows')::bigint = (select coalesce(sum(value::bigint), 0) from jsonb_each_text(snap->'counts'))) then
    fails := fails || ' 4d:door answer or audit row wrong';
  end if;

  -- 5. One pass is much faster than 0135's build when a big table comes first (0135 carried it through every later
  --    table). Measured, not assumed: at least 3 times faster.
  checks := checks + 1;
  if new_ms * 3 > old_ms then fails := fails || format(' 5:not faster (0135 %s ms, 0169 %s ms)', round(old_ms), round(new_ms)); end if;

  if fails = '' then raise exception 'RESULT PASS (% checks; build 0135 % ms, 0169 % ms)', checks, round(old_ms), round(new_ms);
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
