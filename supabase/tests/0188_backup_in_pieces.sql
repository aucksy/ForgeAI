-- F560 / R-1229 (0188): the nightly copy in pieces is the same document as the copy in one value.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked;  "RESULT FAIL: ..." - the checks that failed.
-- NOT for the live database: it builds the whole copy in memory to compare (that is what 0188 takes away). Live, the first
-- night makes the first copy in pieces (the plan's step 2.3); the old way stands behind it.
-- Without 0188 it fails at once (no function hq_backup_make).
-- The way through the Data API: scripts/backup/ci_drill.sh; one moment, with a second session: ci_moment.sh; memory: ci_big_copy.sh.
do $$
declare
  fails  text := '';
  checks int  := 0;
  whole  jsonb;
  ans    jsonb;
  doc    jsonb;
  n      int;
  got    text;
  who    text;
  stmt   text;
  nasty  text := E'Asha "A" \\ O''Neil\nline two\ttab / आशा 💪 {"x":[1,2]}';
begin
  create table public.t188_a(id int primary key, note text, at timestamptz default now());
  create table public.t188_b(id int primary key, b bytea, n numeric, j jsonb);
  create table public.t188_empty(id int primary key);
  create table public."t188 Odd""name"(id int primary key, "Col ""q""" text);
  insert into public.t188_a(id, note) select g, 'row ' || g || ' ' || repeat('x', 40) from generate_series(1, 300) g;
  insert into public.t188_a values (1001, nasty), (1002, repeat('long', 3000)), (1003, null);
  insert into public.t188_b values (1, '\x00ff10'::bytea, 1.50, '{"k": [1, 2]}'), (2, null, null, null),
    (3, decode(repeat('00ff10a5', 100), 'hex'), -3, '"s"');
  insert into public."t188 Odd""name" values (1, 'odd');
  insert into auth.users(id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
    values ('0d000000-0000-4000-8000-000000000188', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            't188@example.com', 'SECRET188', now(), now());

  -- 1. The same document, key by key.
  whole := public._hq_backup_build();
  ans := public.hq_backup_make(2000);
  select string_agg(p.body, '' order by p.n) into got from hq_stage.pieces p;
  doc := got::jsonb;
  checks := checks + 3;
  if doc is distinct from whole then
    fails := fails || ' 1a:differs in ' || coalesce((select string_agg(k, ',') from jsonb_object_keys(whole || doc) k
      where whole->k is distinct from doc->k), 'nothing?')
      || ' tables ' || coalesce((select string_agg(k, ',') from jsonb_object_keys((whole->'tables') || (doc->'tables')) k
      where whole->'tables'->k is distinct from doc->'tables'->k), 'none');
  end if;
  if (select x->>'note' from jsonb_array_elements(doc->'tables'->'t188_a') x where x->>'id' = '1001') is distinct from nasty then
    fails := fails || ' 1b:odd letters changed';
  end if;
  if got like '%SECRET188%' then fails := fails || ' 1c:a sign-in secret is in the copy'; end if;

  -- 2. Really in pieces: many, a table cut between two rows, a long row whole, an empty table there.
  select count(*) into n from hq_stage.pieces;
  checks := checks + 5;
  if n < 10 then fails := fails || ' 2a:only ' || n || ' pieces'; end if;
  if (select count(*) from hq_stage.pieces p where p.body like '%row 1__ xxx%') < 2 then fails := fails || ' 2b:t188_a is in one piece'; end if;
  if (select count(*) from hq_stage.pieces p where p.body like '%' || repeat('long', 3000) || '%') <> 1 then fails := fails || ' 2c:long row cut'; end if;
  if doc->'tables'->'t188_empty' is distinct from '[]'::jsonb then fails := fails || ' 2d:empty table missing'; end if;
  if exists (select 1 from hq_stage.pieces p, lateral (select max(p2.n) as m from hq_stage.pieces p2) z
              where p.n < z.m and p.bytes < 2000) then fails := fails || ' 2e:a small piece in the middle'; end if;

  -- 3. The answer tells the truth, a second time too; the audit line is there.
  checks := checks + 6;
  if ans->'sizes' is distinct from (select jsonb_agg(octet_length(p.body) order by p.n) from hq_stage.pieces p) then fails := fails || ' 3a:sizes'; end if;
  if (ans->>'bytes')::bigint is distinct from octet_length(got) then fails := fails || ' 3b:bytes'; end if;
  if (ans->>'takenAt')::timestamptz is distinct from now() or doc->'takenAt' is distinct from ans->'takenAt' then fails := fails || ' 3c:takenAt'; end if;
  if (ans->>'dbBytes')::bigint not between 1000000 and pg_database_size(current_database()) then fails := fails || ' 3f:dbBytes ' || coalesce(ans->>'dbBytes', 'null'); end if;
  if public.hq_backup_ready() is distinct from ans then fails := fails || ' 3d:ready differs'; end if;
  if not exists (select 1 from public.hq_audit h where h.actor = 'nightly-backup' and h.action = 'backup'
                  and (h.detail->>'bytes')::bigint = octet_length(got) and (h.detail->>'pieces')::int = n
                  and (h.detail->>'rows')::bigint = (select sum(value::bigint) from jsonb_each_text(whole->'counts'))
                  and (h.detail->>'tables')::int = (select count(*) from jsonb_object_keys(whole->'counts'))
                  and (h.detail->>'authUsers')::int = jsonb_array_length(whole->'authUsers')) then fails := fails || ' 3e:audit line'; end if;

  -- 4. One piece; no piece; a second make leaves nothing of the first; one piece of the normal size.
  checks := checks + 4;
  if public.hq_backup_piece(2)::text is distinct from (select p.body from hq_stage.pieces p where p.n = 2) then fails := fails || ' 4a:piece 2'; end if;
  if public.hq_backup_piece(99999) is not null then fails := fails || ' 4b:a piece that is not there'; end if;
  ans := public.hq_backup_make();
  if (select count(*) from hq_stage.pieces) <> jsonb_array_length(ans->'sizes') or jsonb_array_length(ans->'sizes') >= n then fails := fails || ' 4c:old pieces left'; end if;
  begin
    perform public.hq_backup_make(0);
    fails := fails || ' 4d:size 0 allowed';
  exception when others then
    if sqlerrm <> 'BAD_SIZE' then fails := fails || ' 4d:' || sqlerrm; end if;
  end;

  -- 5. One moment, own time limit, its own schema, closed.
  checks := checks + 5;
  if (select provolatile from pg_proc where oid = 'public._hq_backup_pieces(int)'::regprocedure) <> 's' then fails := fails || ' 5a:not STABLE'; end if;
  if not ('statement_timeout=55s' = any(coalesce((select proconfig from pg_proc where oid = 'public.hq_backup_make(int)'::regprocedure), '{}'))) then
    fails := fails || ' 5b:no own time limit';
  end if;
  if not ('statement_timeout=8s' = any(coalesce((select proconfig from pg_proc where oid = 'public.hq_backup_snapshot()'::regprocedure), '{}'))) then
    fails := fails || ' 5c:the old way changed';
  end if;
  foreach who in array array['anon', 'authenticated', 'service_role'] loop
    if has_schema_privilege(who, 'hq_stage', 'usage') or has_table_privilege(who, 'hq_stage.pieces', 'select')
       or has_table_privilege(who, 'hq_stage.run', 'select')
       or has_function_privilege(who, 'public._hq_backup_pieces(int)', 'execute') then fails := fails || ' 5d:' || who || ' reaches the side table'; end if;
  end loop;
  foreach stmt in array array['select public.hq_backup_make()', 'select public.hq_backup_ready()', 'select public.hq_backup_piece(1)', 'select public.hq_backup_clear()'] loop
    foreach who in array array['anon', 'authenticated'] loop
      checks := checks + 2;
      -- The grant says no.
      begin
        execute 'set local role ' || who;
        execute stmt;
        fails := fails || ' 5e:' || who || ' ran ' || stmt;
      exception when insufficient_privilege then null;  -- quiet: the refusal we want
        when others then fails := fails || ' 5e:' || who || ' ' || sqlerrm;
      end;
      reset role;
      -- The guard behind the grant says no too.
      begin
        perform set_config('request.jwt.claims', format('{"role":"%s"}', who), true);
        execute stmt;
        fails := fails || ' 5f:' || who || ' passed the guard: ' || stmt;
      exception when others then
        if sqlerrm <> 'HQ_ONLY' then fails := fails || ' 5f:' || sqlerrm; end if;
      end;
      perform set_config('request.jwt.claims', '', true);
    end loop;
  end loop;

  -- 6. No room: nothing is written, and the copy before stays.
  checks := checks + 1;
  insert into public.hq_audit(actor, action, detail) values ('nightly-backup', 'backup', '{"bytes": 300000000}');
  begin
    perform public.hq_backup_make();
    fails := fails || ' 6:made without room';
  exception when others then
    if sqlerrm not like 'NO_ROOM%' then fails := fails || ' 6:' || sqlerrm; end if;
  end;

  -- 7. Clear empties; the timer is there one time.
  checks := checks + 2;
  perform public.hq_backup_clear();
  if exists (select 1 from hq_stage.pieces) or public.hq_backup_ready() <> '{}'::jsonb then fails := fails || ' 7a:not empty'; end if;
  if (select count(*) from cron.job where jobname = 'mettleup-backup-clear' and schedule = '10 22 * * *' and active
        and command = 'select public.hq_backup_clear()') <> 1
     or (select count(*) from cron.job where jobname = 'mettleup-backup-clear') <> 1 then fails := fails || ' 7b:timer'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks, % pieces)', checks, n;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
