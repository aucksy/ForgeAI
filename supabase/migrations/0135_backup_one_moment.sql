-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-844). The live apply waits for the owner's yes.
-- SQL Editor -> paste this file -> Run. Additive and re-runnable: one new inner function, the snapshot function replaced.
--
-- 0135: the nightly backup reads every table from ONE moment, and packs bytea columns smaller.
--
-- WHY: 0052's hq_backup_snapshot() is VOLATILE. In Postgres a VOLATILE function takes a FRESH snapshot for every
-- statement it runs, so each table's EXECUTE saw the database at a slightly later moment: a payment saved while
-- the copy ran could land in the copy without its receipt (audit finding FN-A5-server-database-2-3-01), although
-- 0052's comment promised it could not.
-- THE FIX: the copy is built by _hq_backup_build(), which is STABLE. A STABLE function sees the database as it was
-- when the calling statement started, for ALL its reads (Postgres docs, "Function Volatility Categories"). The outer
-- hq_backup_snapshot() stays the only door: the guard, the hq_audit row (a write, which a STABLE function may not
-- do), then ONE statement that calls the build. So every table, and the sign-in accounts, come from one moment.
--
-- SMALLER: bytea columns (member desk photos in member_photos.jpeg, key and code fingerprints) were written as hex
-- text (2 characters a byte). They are now base64 (about 1.33), with no line breaks. The copy lists them in "b64":
-- { "<table>": ["<column>", ...] }, and scripts/backup/restore.mjs turns them back before the rows go in.
-- The format is now 'mettleup-backup-2'; restore.mjs still reads 'mettleup-backup-1' copies.
--
-- Everything else is as 0052: every ordinary public table found at run time, the sign-in accounts without password
-- hashes or one-time tokens, service_role only, one hq_audit row. supabase/tests/0135_backup_one_moment.sql checks it;
-- scripts/backup/ci_drill.sh proves the full copy -> wipe -> restore round trip on every push.
-- Undo: re-run 0052 (it replaces hq_backup_snapshot) and drop function public._hq_backup_build().
set lock_timeout = '3s';

create or replace function public._hq_backup_build()
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  t      record;
  cols   text;
  b64    text[];
  rows_j jsonb;
  tabs   jsonb := '{}'::jsonb;
  counts jsonb := '{}'::jsonb;
  packed jsonb := '{}'::jsonb;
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
      -- Each bytea column replaced by its base64 text (null stays null).
      select string_agg(format('%L, replace(encode(x.%I, ''base64''), E''\n'', '''')', c, c), ', ') into cols from unnest(b64) c;
      execute format('select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(%s)), ''[]''::jsonb) from public.%I x', cols, t.name)
        into rows_j;
      packed := packed || jsonb_build_object(t.name, to_jsonb(b64));
    end if;
    tabs   := tabs   || jsonb_build_object(t.name, rows_j);
    counts := counts || jsonb_build_object(t.name, jsonb_array_length(rows_j));
  end loop;

  select coalesce(jsonb_agg(to_jsonb(u) - drop_cols), '[]'::jsonb) into users from auth.users u;
  select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) into idents from auth.identities i;

  return jsonb_build_object('format', 'mettleup-backup-2', 'takenAt', now(), 'counts', counts, 'b64', packed,
    'authUsers', users, 'authIdentities', idents, 'tables', tabs);
end $$;

revoke all on function public._hq_backup_build() from public, anon, authenticated;

create or replace function public.hq_backup_snapshot()
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  snap jsonb;
begin
  perform public._hq_guard();
  -- ONE statement: the STABLE build reads every table from the moment this statement starts.
  snap := public._hq_backup_build();
  insert into public.hq_audit(actor, action, detail)
    values ('nightly-backup', 'backup', jsonb_build_object('tables', (select count(*) from jsonb_object_keys(snap->'counts')),
            'rows', (select coalesce(sum(value::bigint), 0) from jsonb_each_text(snap->'counts')),
            'authUsers', jsonb_array_length(snap->'authUsers')));
  return snap;
end $$;

revoke all on function public.hq_backup_snapshot() from public, anon, authenticated;
grant execute on function public.hq_backup_snapshot() to service_role;
