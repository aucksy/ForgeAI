-- NOT APPLIED. Needs the owner's yes before it goes live (R-680; the app version that calls it ships only after).
-- Re-runnable. Apply after 0124. Test: supabase/tests/0125_copy_start_fresh.sql (CI runs it after every migration;
-- pasted into the SQL Editor it always ends in an error and so changes nothing).
-- Undo: select cron.unschedule('mettleup-copy-trash-purge'); drop trigger copy_trash_goes_with_copy on
-- public.member_items; drop function public._copy_trash_goes_with_copy(); drop function public.member_copy_start_fresh(bigint);
-- drop function public.member_copy_trash_restore(uuid, uuid); drop function public.member_copy_trash_find(text);
-- drop function public.member_copy_trash_clear(uuid); drop function public._copy_trash_who(text);
-- drop function public.member_copy_trash_purge(timestamptz); drop table public.member_copy_trash;
-- and re-run member_account_delete from 0032 (the version before this file).
--
-- 0125 (R-680, design note docs/designs/R-680.md). A member who signs in on a phone with no workouts, while their
-- MettleUp account holds saved workouts, is asked "Restore" or "Start fresh". The owner, 29 Nov 2026: Start fresh tells
-- the member their saved data "will be deleted permanently after 7 days", and the copy is kept those 7 days as a
-- safeguard: a member who skipped it by mistake writes to us and support brings it back.
-- "Delete my account" works the same way (main chat's pick overnight, 29 Nov 2026, owner to review in the morning):
-- the saved copy is kept 7 days after the account is deleted, then deleted permanently; the screen says so.
--
-- member_copy_start_fresh(ms)      the signed-in member's own copy, in ONE transaction:
--                                  1. every row that holds data is copied into member_copy_trash (trashed_at = now);
--                                  2. the live row becomes a tombstone (data NULL), edited_at = its old edited_at + 1.
--                                  A sign-in then finds nothing to bring back (member_copy_get returns tombstones only),
--                                  and another phone's older copy of the same item cannot win over it.
--                                  edited_at + 1, NOT the server's "now": the phone that tapped Start fresh sends its own
--                                  items next, stamped with the phone's clock; a server-now stamp could be newer than a
--                                  phone whose clock is a few minutes behind, and the phone would then delete its own
--                                  profile and routines on the next bring-back. Returns {trashed: n}.
--                                  Also purges every trash row older than 7 days (any member), as the hourly job does.
-- member_copy_trash_find(text)     SUPPORT ONLY: the account id(s) for a Google e-mail or a phone number.
-- member_copy_trash_clear(uuid)    SUPPORT ONLY: a member who asks us to erase the kept copy now (privacy section 8)
--                                  gets it deleted at once, without deleting the account. Returns {cleared: n}.
-- member_copy_trash_restore(uuid, uuid)  SUPPORT ONLY (service role: the SQL Editor or HQ), for a member who asks
--                                  within the 7 days. Puts each kept row back where the live row is still a tombstone (a
--                                  newer real edit made since is never overwritten), stamped newer than the tombstone;
--                                  removes the restored rows from the trash. The member then taps "Bring back my
--                                  workouts" in Settings, or signs in on a new phone. Returns {restored: n, kept: n}
--                                  (kept = rows left in the trash because a newer edit exists). After "Delete my
--                                  account" the old account is gone: the member signs in again first (a new account),
--                                  and support passes that new account's id as the second argument.
-- member_copy_trash_purge(ts)      SERVICE ROLE ONLY: deletes trash rows trashed more than 7 days before ts (default
--                                  now). Run every hour by pg_cron (job 'mettleup-copy-trash-purge'); the migration
--                                  fails as a whole when pg_cron cannot be enabled.
-- member_account_delete()          REPLACED (0032's version + one step): every row that holds data is copied into the
--                                  trash first, then the copy and the account go exactly as before. So the trash does NOT
--                                  reference auth.users (it must outlive the account); each row carries "who", a SHA-256
--                                  of the login's e-mail (a phone login: of its m-<code> part), so support can still find
--                                  it from the address or number the member writes from. Never the address itself.
--                                  The under-18 delete (0101) still removes everything at once, trash included.
--                                  An account deleted some other way (by hand, in the dashboard) takes its trash with it at
--                                  once: the login's foreign key deletes its member_items rows, and the trigger below then
--                                  deletes the trash of every member whose rows went (review G5 #4, 30 Nov 2026).
-- member_copy_get, member_copy_count and member_copy_put never read the trash.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the trash (kept 7 days)
create table if not exists public.member_copy_trash (
  -- No foreign key to auth.users on purpose: after "Delete my account" the kept copy outlives the login for 7 days.
  member_id  uuid not null,
  who        text,
  kind       text not null,
  item_id    text not null,
  v          smallint not null default 1,
  data       text not null,
  edited_at  bigint not null,
  trashed_at timestamptz not null default now(),
  -- trashed_at is part of the key: a second Start fresh within 7 days adds a second copy of an item (the profile,
  -- say) instead of replacing the first, so each copy keeps its own 7 days and support can still bring back either.
  primary key (member_id, kind, item_id, trashed_at)
);
create index if not exists member_copy_trash_when on public.member_copy_trash(trashed_at);
create index if not exists member_copy_trash_who on public.member_copy_trash(who);

-- ------------------------------------------------------------------ who: find a deleted account's copy
-- A SHA-256 of the login's e-mail, lower case. A phone login's e-mail (m-<code>@phone.mettleup.fit, or
-- m-<code>-<n>@... after a number moved) counts as its m-<code> part, so every login of one number gives one value.
create or replace function public._copy_trash_who(p_email text) returns text
  language sql immutable set search_path = public, extensions as $$
  select case when coalesce(btrim(p_email), '') = '' then null
              else encode(digest(coalesce(substring(lower(btrim(p_email)) from '^(m-[0-9a-f]{40})(-[0-9]+)?@phone\.mettleup\.fit$'),
                                          lower(btrim(p_email))), 'sha256'), 'hex') end
$$;

-- Nobody reads or writes it directly: only the functions below (no policy on purpose; a member cannot see it).
alter table public.member_copy_trash enable row level security;
revoke all on public.member_copy_trash from anon, authenticated;

-- ------------------------------------------------------------------ the purge (one place for the 7 days)
create or replace function public.member_copy_trash_purge(p_now timestamptz default now()) returns int
  language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  delete from public.member_copy_trash where trashed_at < coalesce(p_now, now()) - interval '7 days';
  get diagnostics n = row_count;
  return n;
end $$;

-- ------------------------------------------------------------------ Start fresh
-- p_before_ms: the phone's clock when the member tapped Start fresh (ms). Only items last edited at or before it are
-- trashed, so a Start fresh that waited offline for days never removes what another phone saved in the meantime.
-- Never later than the server's own clock (a phone set ahead cannot reach into the future). Null = up to now.
-- An item the server had already saved before that moment goes too, whatever its edit time says: a phone whose
-- clock runs ahead stamps its own edits up to a day later, and those must not escape the member's choice (review
-- G5 #2, 30 Nov 2026).
drop function if exists public.member_copy_start_fresh();
create or replace function public.member_copy_start_fresh(p_before_ms bigint default null) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  p_before_ms := least(coalesce(p_before_ms, 9223372036854775807), (extract(epoch from clock_timestamp()) * 1000)::bigint);
  perform public.member_copy_trash_purge(now());
  -- now() is the same for the whole call, so a repeated call in one transaction cannot add a row twice.
  insert into public.member_copy_trash (member_id, who, kind, item_id, v, data, edited_at, trashed_at)
  select m.member_id, (select public._copy_trash_who(au.email) from auth.users au where au.id = uid),
         m.kind, m.item_id, m.v, m.data, m.edited_at, now()
    from public.member_items m
   where m.member_id = uid and m.data is not null
     and (m.edited_at <= p_before_ms or m.saved_at <= to_timestamp(p_before_ms / 1000.0))
  on conflict do nothing;
  get diagnostics n = row_count;
  update public.member_items
     set data = null, edited_at = edited_at + 1, saved_at = now()
   where member_id = uid and data is not null
     and (edited_at <= p_before_ms or saved_at <= to_timestamp(p_before_ms / 1000.0));
  return jsonb_build_object('trashed', n);
end $$;

-- ------------------------------------------------------------------ support: bring it back within 7 days
-- p_into: the account to put it into. Null = the same account (Start fresh). After "Delete my account" that account
-- is gone: the member signs in again (a new account) and support passes its id; without it the call says ACCOUNT_GONE.
drop function if exists public.member_copy_trash_restore(uuid);
create or replace function public.member_copy_trash_restore(p_member uuid, p_into uuid default null) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  dest uuid := coalesce(p_into, p_member);
  restored int; kept int;
begin
  if p_member is null then raise exception 'INVALID'; end if;
  if not exists (select 1 from auth.users au where au.id = dest) then raise exception 'ACCOUNT_GONE'; end if;
  perform public.member_copy_trash_purge(now());
  -- One statement: the newest kept copy of each item is put back where the live row is still a deleted marker (a
  -- newer real edit made since is never overwritten), or as a new row where the live row is missing altogether
  -- (should not happen: the copy keeps its markers). Restored items leave the trash (every kept copy of them); the
  -- rest stays until its 7 days end.
  with pick as (
    select distinct on (t.kind, t.item_id) t.kind, t.item_id, t.v, t.data, t.edited_at
      from public.member_copy_trash t
     where t.member_id = p_member
     order by t.kind, t.item_id, t.trashed_at desc),
  up as (
    update public.member_items m
       set v = p.v, data = p.data, edited_at = greatest(m.edited_at + 1, now_ms), saved_at = now()
      from pick p
     where m.member_id = dest and m.kind = p.kind and m.item_id = p.item_id and m.data is null
    returning m.kind, m.item_id),
  ins as (
    insert into public.member_items (member_id, kind, item_id, v, data, edited_at, saved_at)
    select dest, p.kind, p.item_id, p.v, p.data, greatest(p.edited_at + 1, now_ms), now()
      from pick p
     where not exists (select 1 from public.member_items m where m.member_id = dest and m.kind = p.kind and m.item_id = p.item_id)
    on conflict do nothing
    returning kind, item_id),
  done as (select kind, item_id from up union all select kind, item_id from ins),
  del as (
    delete from public.member_copy_trash t using done d
     where t.member_id = p_member and t.kind = d.kind and t.item_id = d.item_id
    returning 1)
  select (select count(*) from done) into restored;
  select count(distinct (kind, item_id)) into kept from public.member_copy_trash where member_id = p_member;
  return jsonb_build_object('restored', restored, 'kept', kept);
end $$;

-- ------------------------------------------------------------------ support: find the account a member means
-- member_copy_trash_find('<Google e-mail>' or '<10-digit phone number>') -> [{id, account, trashed, until}], live
-- accounts first (newest first), then deleted ones. SUPPORT ONLY. A phone account's e-mail is made from an HMAC of the
-- number with the server's phone secret (0099), so support cannot search for the number directly; this does the same
-- sum the sign-in does. account = 'live' or 'deleted' (deleted ones are found by "who" in the trash). "trashed" is the
-- number of kept rows and "until" the time the last of them is purged. Returns no e-mail and no number.
create or replace function public.member_copy_trash_find(p_who text) returns jsonb
  language plpgsql stable security definer set search_path = public, extensions as $$
declare
  who text := btrim(coalesce(p_who, ''));
  d text := right(regexp_replace(coalesce(p_who, ''), '[^0-9]', '', 'g'), 10);
  k text; code text; out jsonb; gone jsonb; h text;
begin
  if position('@' in who) = 0 then
    if d !~ '^[6-9][0-9]{9}$' then raise exception 'INVALID'; end if;
    select secret into k from public.phone_code_settings where id;
    if k is null then raise exception 'NOT_READY'; end if;
    code := substr(encode(hmac('account:' || d, k, 'sha256'), 'hex'), 1, 40);
  end if;
  h := public._copy_trash_who(case when code is null then who else 'm-' || code || '@phone.mettleup.fit' end);
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', au.id,
           'account', 'live',
           'trashed', (select count(*) from public.member_copy_trash t where t.member_id = au.id),
           'until', (select max(t.trashed_at) + interval '7 days' from public.member_copy_trash t where t.member_id = au.id))
         order by au.created_at desc), '[]'::jsonb)
    into out
    from auth.users au
   where (code is null and lower(au.email) = lower(who))
      or (code is not null and (au.email = 'm-' || code || '@phone.mettleup.fit'
                                or au.email ~ ('^m-' || code || '-[0-9]+@phone\.mettleup\.fit$')));
  select coalesce(jsonb_agg(jsonb_build_object('id', g.member_id, 'account', 'deleted', 'trashed', g.n, 'until', g.until)
                            order by g.until desc), '[]'::jsonb)
    into gone
    from (select t.member_id, count(*) as n, max(t.trashed_at) + interval '7 days' as until
            from public.member_copy_trash t
           where t.who = h and not exists (select 1 from auth.users au where au.id = t.member_id)
           group by t.member_id) g;
  return out || gone;
end $$;

-- ------------------------------------------------------------------ support: erase the kept copy now
create or replace function public.member_copy_trash_clear(p_member uuid) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if p_member is null then raise exception 'INVALID'; end if;
  delete from public.member_copy_trash where member_id = p_member;
  get diagnostics n = row_count;
  return jsonb_build_object('cleared', n);
end $$;

-- ------------------------------------------------------------------ Delete my account: kept 7 days too
-- 0032's member_account_delete with ONE added step (the first insert). Everything after it is 0032's, unchanged: the
-- copy goes; an owner's, trainer's or gym member's login is kept; any other login is deleted. The flag tells the
-- trigger below to leave the trash alone during this one call. It stays set to the end: deleting the login also deletes
-- from member_items (its foreign key), and that second delete must not take the kept copy either (CI, 29 Nov 2026).
create or replace function public.member_account_delete() returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  perform public.member_copy_trash_purge(now());
  insert into public.member_copy_trash (member_id, who, kind, item_id, v, data, edited_at, trashed_at)
  select m.member_id, (select public._copy_trash_who(au.email) from auth.users au where au.id = uid),
         m.kind, m.item_id, m.v, m.data, m.edited_at, now()
    from public.member_items m
   where m.member_id = uid and m.data is not null
  on conflict do nothing;
  perform set_config('mettleup.copy_trash_keep', '1', true);
  delete from public.member_items where member_id = uid;
  if exists (select 1 from public.profiles p where p.id = uid and (p.role in ('owner', 'trainer') or p.gym_id is not null)) then
    perform set_config('mettleup.copy_trash_keep', '', true);
    return jsonb_build_object('account', 'kept');
  end if;
  delete from public.member_summary where member_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
  perform set_config('mettleup.copy_trash_keep', '', true);
  return jsonb_build_object('account', 'deleted');
end $$;

-- ------------------------------------------------------------------ any other delete of the copy
-- member_under18_delete (0101) is the other code that deletes from member_items, for the caller's own account: there the
-- trash goes at once too (an under-18 account is not kept). Statement level, so it also fires when the member had no
-- rows. The caller's own trash goes only on a DIRECT delete (trigger depth 1) that touched nobody else's items (the
-- same rule as 0124's _plus_rows_go_with_copy). member_account_delete sets the flag and is skipped.
create or replace function public._copy_trash_goes_with_copy() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); mine boolean;
begin
  if coalesce(current_setting('mettleup.copy_trash_keep', true), '') = '1' then return null; end if;
  mine := me is not null and pg_trigger_depth() = 1 and not exists (select 1 from gone g where g.member_id <> me);
  delete from public.member_copy_trash
   where member_id in (select distinct g.member_id from gone g) or (mine and member_id = me);
  return null;
end $$;
drop trigger if exists copy_trash_goes_with_copy on public.member_items;
create trigger copy_trash_goes_with_copy after delete on public.member_items
  referencing old table as gone for each statement execute function public._copy_trash_goes_with_copy();

-- ------------------------------------------------------------------ who may call what
revoke all on function public.member_copy_start_fresh(bigint) from public, anon;
grant execute on function public.member_copy_start_fresh(bigint) to authenticated;
revoke all on function public.member_copy_trash_restore(uuid, uuid) from public, anon, authenticated;
grant execute on function public.member_copy_trash_restore(uuid, uuid) to service_role;
revoke all on function public._copy_trash_who(text) from public, anon, authenticated;
revoke all on function public.member_account_delete() from public, anon;
grant execute on function public.member_account_delete() to authenticated;
revoke all on function public.member_copy_trash_clear(uuid) from public, anon, authenticated;
grant execute on function public.member_copy_trash_clear(uuid) to service_role;
revoke all on function public.member_copy_trash_find(text) from public, anon, authenticated;
grant execute on function public.member_copy_trash_find(text) to service_role;
revoke all on function public.member_copy_trash_purge(timestamptz) from public, anon, authenticated;
grant execute on function public.member_copy_trash_purge(timestamptz) to service_role;
revoke all on function public._copy_trash_goes_with_copy() from public, anon, authenticated;

-- ------------------------------------------------------------------ the hourly purge (pg_cron)
-- Every hour at :10, so nothing outlives its 7 days by more than an hour (the privacy notice promises 7 days).
-- Re-runnable: an existing job of the same name is replaced. STRICT on purpose: where pg_cron cannot be enabled or the
-- job cannot be scheduled, the whole migration fails and nothing is applied, because the 7-day promise would
-- otherwise depend on someone tapping Start fresh.
create extension if not exists pg_cron;
do $cron$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-copy-trash-purge';
  perform cron.schedule('mettleup-copy-trash-purge', '10 * * * *', 'select public.member_copy_trash_purge(now())');
end $cron$;
