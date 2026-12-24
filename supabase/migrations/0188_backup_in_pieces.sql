-- 0188 F560 / R-1229 (24 Dec 2026): the nightly copy of all gyms is made in small pieces.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0170, 0174 (pg_cron) and 0179.
-- Do not call hq_backup_make in the SQL Editor: the record of looks (0097) shows a read by hand to every gym owner.
-- Test: supabase/tests/0188_backup_in_pieces.sql (cloud only), scripts/backup/ci_drill.sh, ci_moment.sh, ci_big_copy.sh.
--
-- WHY: hq_backup_snapshot() (0052, 0135, 0169, 0170) builds the whole copy as ONE value in memory. It is cut at 8 s, because
-- with more time it used up the memory of the small live server (22 Dec 2026). The copy of 22 Dec took 2.1 s for 4.6 MB,
-- so the nights would fail again after 70 to 150 more members with a photo.
--
-- WHAT: the database writes the SAME JSON document (format mettleup-backup-2) as text pieces of about 6 MB into a closed
-- side table, all from ONE moment, with one piece in memory at a time. HQ (deploy/hq/backup.js) fetches piece after piece and
-- stores the bytes one after the other. Joined, they are the same document as before: the restore does not change.
--   _hq_backup_pieces(size)  the document, piece by piece. STABLE: every table is read from the moment of the calling statement.
--   hq_backup_make(size)     fills the side table; answers { takenAt, bytes, dbBytes, sizes: [bytes of piece 1, ...] }.
--   hq_backup_ready()        the same answer again, or {}: for when the first answer got lost on the way.
--   hq_backup_piece(n)       the raw text of one piece (Accept: text/plain, no JSON string around it).
--   hq_backup_clear()        empties the side table; HQ calls it after the night, a timer at 22:10 UTC calls it too.
-- hq_backup_snapshot() stays: HQ uses it when the pieces cannot be made.
--
-- Undo: select cron.unschedule('mettleup-backup-clear');
--   drop function public.hq_backup_make(int), public.hq_backup_ready(), public.hq_backup_piece(int), public.hq_backup_clear(),
--     public._hq_backup_pieces(int);
--   drop domain public."text/plain"; drop schema hq_stage cascade; notify pgrst, 'reload schema';
set lock_timeout = '3s';

-- 0179 first: without it the old way, which HQ still falls back to, copies PINs and sign-in codes.
do $$
begin
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_hq_backup_build'
                   and p.prosrc like '%leftOut%') then
    raise exception '0188: apply 0179_records_stay_guarded.sql first';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the side table
-- A schema of its own, so nothing that walks over all public tables (the copy itself, the restore) meets it.
-- UNLOGGED: a crash empties it. Right: a half copy is worth nothing.
create schema if not exists hq_stage;
revoke all on schema hq_stage from public, anon, authenticated, service_role;

create unlogged table if not exists hq_stage.pieces (
  n     int  primary key,
  bytes int  not null,
  body  text not null
);
alter table hq_stage.pieces alter column body set storage external;  -- no time spent on packing

create unlogged table if not exists hq_stage.run (
  one      boolean     primary key default true check (one),
  taken_at timestamptz not null,
  bytes    bigint      not null,
  db_bytes bigint      not null,  -- the database before this copy: HQ warns long before NO_ROOM
  sizes    int[]       not null
);
alter table hq_stage.pieces enable row level security;
alter table hq_stage.run    enable row level security;
revoke all on all tables in schema hq_stage from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------ 2. the document, piece by piece
-- The list of tables, the bytea columns, the two left-out tables (0179: no PIN and no sign-in code in a copy) and the
-- sign-in secrets left out are those of _hq_backup_build() (0179). The test compares the two builds.
create or replace function public._hq_backup_pieces(p_size int)
  returns setof text language plpgsql stable security definer set search_path = public as $$
declare
  t       record;
  j       text;
  cols    text;
  b64     text[];
  buf     text[] := '{}';
  used    int    := 0;
  sep     text;
  tsep    text   := '';
  n       bigint;
  users   bigint := 0;
  counts  jsonb  := '{}'::jsonb;
  packed  jsonb  := '{}'::jsonb;
  q       text;
  piece   text;
  left_out  text[] := array['gym_signin_codes', 'gym_staff_pins'];
  drop_cols text[] := array['encrypted_password', 'confirmation_token', 'recovery_token', 'email_change_token_new',
    'email_change_token_current', 'reauthentication_token', 'phone_change_token'];
begin
  buf := array_append(buf, '{"format":"mettleup-backup-2","takenAt":' || to_json(now())::text || ',"leftOut":' || to_json(left_out)::text || ',"tables":{');

  for t in
    select 0 as part, c.relname::text as name, c.oid
      from pg_class c join pg_namespace s on s.oid = c.relnamespace
     where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
       and c.relname::text <> all(left_out)
    union all select 1, 'authUsers', null
    union all select 2, 'authIdentities', null
    order by 1, 2
  loop
    if t.part = 0 then
      select array_agg(a.attname::text order by a.attnum) into b64
        from pg_attribute a
       where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and a.atttypid = 'bytea'::regtype;
      if b64 is null then
        q := format('select to_jsonb(x)::text as j from public.%I x', t.name);
      else
        select string_agg(format('%L, replace(encode(x.%I, ''base64''), E''\n'', '''')', c, c), ', ') into cols from unnest(b64) c;
        q := format('select (to_jsonb(x) || jsonb_build_object(%s))::text as j from public.%I x', cols, t.name);
        packed := packed || jsonb_build_object(t.name, to_jsonb(b64));
      end if;
      buf := array_append(buf, tsep || to_json(t.name)::text || ':[');
      tsep := ',';
    elsif t.part = 1 then
      q := format('select (to_jsonb(x) - %L::text[])::text as j from auth.users x', drop_cols);
      buf := array_append(buf, '},"authUsers":[');
    else
      q := 'select to_jsonb(x)::text as j from auth.identities x';
      buf := array_append(buf, ',"authIdentities":[');
    end if;

    n := 0;
    sep := '';
    -- A cursor: the rows come in small groups, never all at once.
    for j in execute q loop
      piece := sep || j;
      buf := array_append(buf, piece);
      used := used + octet_length(piece);
      n := n + 1;
      sep := ',';
      if used >= p_size then
        return next array_to_string(buf, '');
        buf := '{}';
        used := 0;
      end if;
    end loop;
    buf := array_append(buf, ']');

    if t.part = 0 then counts := counts || jsonb_build_object(t.name, n);
    elsif t.part = 1 then users := n;
    end if;
  end loop;

  buf := array_append(buf, ',"b64":' || packed::text || ',"counts":' || counts::text || '}');
  return next array_to_string(buf, '');
  -- For the audit line of hq_backup_make: this transaction only.
  perform set_config('hq.backup_counts', jsonb_build_object('tables', (select count(*) from jsonb_object_keys(counts)),
    'rows', (select coalesce(sum(value::bigint), 0) from jsonb_each_text(counts)), 'authUsers', users)::text, true);
end $$;

revoke all on function public._hq_backup_pieces(int) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------ 3. the doors (HQ's own key only)
create or replace function public.hq_backup_make(p_size int default 6291456)
  returns jsonb language plpgsql volatile security definer set search_path = public set statement_timeout = '55s' as $$
declare
  db_now bigint := pg_database_size(current_database());
  before bigint;
  total  bigint;
  list   int[];
begin
  perform public._hq_guard();
  if p_size is null or p_size < 1 or p_size > 20971520 then raise exception 'BAD_SIZE'; end if;

  -- The free database is read-only for every gym above 500 MB, so the copy never brings it near that. The rows wait in a
  -- temporary file first, then in the side table: two times the copy. No size known yet: half of the database.
  select (detail->>'bytes')::bigint into before from public.hq_audit
   where actor = 'nightly-backup' and action = 'backup' and detail ? 'bytes' order by audit_id desc limit 1;
  if db_now + 2 * coalesce(before, db_now / 2) > 450 * 1024 * 1024::bigint then
    raise exception 'NO_ROOM: database % MB, last copy % MB', db_now / 1048576, coalesce(before, 0) / 1048576;
  end if;

  perform pg_advisory_xact_lock(188, 1);  -- two makes never mix
  truncate hq_stage.pieces;
  delete from hq_stage.run where one;
  -- ONE statement: the STABLE function reads every table from the moment this statement starts.
  insert into hq_stage.pieces(n, bytes, body)
    select p.i::int, octet_length(p.x), p.x from public._hq_backup_pieces(p_size) with ordinality as p(x, i);

  select sum(bytes), array_agg(bytes order by n) into total, list from hq_stage.pieces;
  insert into hq_stage.run(taken_at, bytes, db_bytes, sizes) values (now(), total, db_now, list);
  insert into public.hq_audit(actor, action, detail)
    values ('nightly-backup', 'backup', current_setting('hq.backup_counts')::jsonb
            || jsonb_build_object('pieces', cardinality(list), 'bytes', total));
  return public.hq_backup_ready();
end $$;

create or replace function public.hq_backup_ready()
  returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return coalesce((select jsonb_build_object('takenAt', r.taken_at, 'bytes', r.bytes, 'dbBytes', r.db_bytes, 'sizes', to_jsonb(r.sizes)) from hq_stage.run r),
                  '{}'::jsonb);
end $$;

-- A return type with the name of a media type makes the Data API send the text as it is (PostgREST "media type handlers").
do $$ begin
  if to_regtype('public."text/plain"') is null then create domain public."text/plain" as text; end if;
end $$;

create or replace function public.hq_backup_piece(p_n int)
  returns public."text/plain" language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return (select p.body from hq_stage.pieces p where p.n = p_n);
end $$;

create or replace function public.hq_backup_clear()
  returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._hq_guard();
  truncate hq_stage.pieces;
  delete from hq_stage.run where one;
end $$;

revoke all on function public.hq_backup_make(int)  from public, anon, authenticated;
revoke all on function public.hq_backup_ready()    from public, anon, authenticated;
revoke all on function public.hq_backup_piece(int) from public, anon, authenticated;
revoke all on function public.hq_backup_clear()    from public, anon, authenticated;
grant execute on function public.hq_backup_make(int)  to service_role;
grant execute on function public.hq_backup_ready()    to service_role;
grant execute on function public.hq_backup_piece(int) to service_role;
grant execute on function public.hq_backup_clear()    to service_role;

-- ------------------------------------------------------------------ 4. the timer that only empties (pg_cron)
-- 22:10 UTC = 03:40 India time, 40 minutes after HQ's night starts: for a night on which HQ died in the middle.
do $cron$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-backup-clear';
  perform cron.schedule('mettleup-backup-clear', '10 22 * * *', $job$select public.hq_backup_clear()$job$);
end $cron$;

notify pgrst, 'reload schema';
