-- 0169 F463 (21 Dec 2026): the nightly backup finishes inside its time limit again.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0135. Test: supabase/tests/0169_backup_in_time.sql.
--
-- WHAT BROKE (very likely; the database's own log line is read before the live apply, task 5.0): since 18 Dec 2026
-- (21:30 UTC) every nightly copy failed with "gym server answered 500". The HQ key's calls run through the Supabase
-- Data API, which gives service_role the 8 s statement limit of its login role (authenticator); over it the database
-- cancels the call (57014) and the Data API answers 500. The copy's read time (database + download) grew 7.7 s
-- (16 Dec copy, 11.9 MB) -> 8.4 s (17 Dec, 12.7 MB) -> 10.5 s (18 Dec, 15.2 MB, the last good copy), and the next
-- night went over.
-- WHY IT WAS SLOW: 0135's _hq_backup_build() added each table with `tabs := tabs || jsonb_build_object(...)`. Each `||`
-- rewrites the whole copy built so far, so the copy is rewritten about once per table (121 tables): the cost is about
-- (number of tables) x (copy size), every night's growth paid about a hundred times over.
--
-- THE FIX, three parts:
-- 1. _hq_backup_build() keeps each table's rows in a list and joins them ONCE at the end (jsonb_object_agg). The copy
--    is the same, value for value (the test compares it with 0135's build, and times both).
--    Still STABLE (one moment for every table), still service_role only.
-- 2. hq_backup_snapshot() carries its own limit: statement_timeout 55 s. The Data API (PostgREST 12.2 and later)
--    lifts the CALLED function's statement_timeout into the request, in place of the 8 s (Supabase docs "Timeouts";
--    PostgREST "Hoisted function settings"; scripts/backup/ci_timeout_check.sh proves it on CI's own Data API). 55 s
--    stays under Supabase's documented 60 s cap for API calls. The backup watch (deploy/hq/backupWatch.js) now compares
--    the read time with 55 s and warns at 60% and 80% of it, long before a night fails.
-- 3. hq_keep_rules_run() (0136, 0167; the privacy keep-for clean-up the HQ night runs only after a good backup) gets
--    the same 55 s. Its own `set_config('statement_timeout', '120s', true)` never applied: Postgres arms the time-out
--    when the call starts, and a time-out is not caught by its `when others`, so a slow night failed the whole call.
--    After the failed nights since 18 Dec it has a backlog to clear.
-- Every other HQ call keeps 8 s.
--
-- Undo: re-run 0135 (it puts back the old build), then
--   alter function public.hq_backup_snapshot() reset statement_timeout;
--   alter function public.hq_keep_rules_run(timestamptz) reset statement_timeout; notify pgrst, 'reload schema';
set lock_timeout = '3s';

create or replace function public._hq_backup_build()
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  t      record;
  cols   text;
  b64    text[];
  rows_j jsonb;
  names  text[]  := '{}';
  vals   jsonb[] := '{}';
  bnames text[]  := '{}';
  bvals  jsonb[] := '{}';
  users  jsonb;
  idents jsonb;
  drop_cols text[] := array['encrypted_password', 'confirmation_token', 'recovery_token', 'email_change_token_new',
    'email_change_token_current', 'reauthentication_token', 'phone_change_token'];
begin
  for t in
    select c.oid, c.relname as name
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
     order by c.relname
  loop
    select array_agg(a.attname::text order by a.attnum) into b64
      from pg_attribute a
     where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and a.atttypid = 'bytea'::regtype;
    if b64 is null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t.name) into rows_j;
    else
      -- Each bytea column replaced by its base64 text (null stays null), as 0135.
      select string_agg(format('%L, replace(encode(x.%I, ''base64''), E''\n'', '''')', c, c), ', ') into cols from unnest(b64) c;
      execute format('select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(%s)), ''[]''::jsonb) from public.%I x', cols, t.name)
        into rows_j;
      bnames := array_append(bnames, t.name::text);
      bvals  := array_append(bvals, to_jsonb(b64));
    end if;
    -- 0169: kept in a list (no rewrite of the copy so far); joined once below.
    names := array_append(names, t.name::text);
    vals  := array_append(vals, rows_j);
  end loop;

  select coalesce(jsonb_agg(to_jsonb(u) - drop_cols), '[]'::jsonb) into users from auth.users u;
  select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) into idents from auth.identities i;

  return jsonb_build_object('format', 'mettleup-backup-2', 'takenAt', now(),
    'counts', (select coalesce(jsonb_object_agg(n, jsonb_array_length(v)), '{}'::jsonb) from unnest(names, vals) as u(n, v)),
    'b64', (select coalesce(jsonb_object_agg(n, v), '{}'::jsonb) from unnest(bnames, bvals) as u(n, v)),
    'authUsers', users, 'authIdentities', idents,
    'tables', (select coalesce(jsonb_object_agg(n, v), '{}'::jsonb) from unnest(names, vals) as u(n, v)));
end $$;

revoke all on function public._hq_backup_build() from public, anon, authenticated;

-- The door keeps 0135's body; only its own time limit is added (the Data API applies it to the call).
alter function public.hq_backup_snapshot() set statement_timeout = '55s';

revoke all on function public.hq_backup_snapshot() from public, anon, authenticated;
grant execute on function public.hq_backup_snapshot() to service_role;

-- The keep-for clean-up: same limit, body unchanged (0167's).
alter function public.hq_keep_rules_run(timestamptz) set statement_timeout = '55s';

notify pgrst, 'reload schema';
