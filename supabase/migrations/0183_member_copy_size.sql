-- 0183: a top size for one member's saved copy. LIVE since 24 Dec 2026, 12:10 IST (his yes, 24 Dec 09:52).
-- Re-runnable. Apply after 0175. Test: supabase/tests/0183_member_copy_size.sql.
--
-- WHY. member_copy_put had a top number of rows (30,000) but no top size, so one account could take all the space that
-- the gyms share.
-- SIZE. 25,000,000 bytes for each member, the 7-day bin (0125) included. Each item counts as its text plus 500 bytes,
-- because a row takes space too, also with an empty text. Measured on 24 Dec 2026: the largest copy was
-- 338,361 bytes (532 workouts). A very big workout with a note on each set, every day for 10 years, is 19.3 MB.
-- WHAT THE MEMBER SEES at the top: the app gets COPY_FULL, as for the top number of rows. Its Settings line says "Your
-- space on MettleUp is full, so new workouts stay on this phone only. Please tell us in Settings -> Help and feedback."
-- The workouts wait on the phone and go up when there is space again. A call that does not make the copy bigger always fits.
-- HQ: hq_copies_near() = how many members are at 80% or more, a number only, counted again at each call. A call that is
-- refused leaves no row, so a member who jumps from under 80% over the top in one call (more than 5 MB) is not in it.
--
-- LOCK. Two phones of ONE member wait for each other (an advisory lock on the member), so two calls at one moment
-- cannot go over the top together. member_copy_start_fresh and member_account_delete take the same lock first, so an item
-- cannot be moved to the bin and written again at the same moment. Nobody else waits.
-- ORDER. It works with and without 0141: the largest size of ONE item is read from the check on the table, so this file does
-- not change it (32,768 today, 131,072 after 0141). When 0141 goes live AFTER this file, run only its two "alter table"
-- lines: its function would take the top size away again.
--
-- Undo: run member_copy_put of 0032 (of 0141 when its table check is live), member_copy_start_fresh and member_account_delete
-- of 0125 again (only these functions, never whole files);
-- drop function public.hq_copies_near(), public._copy_bytes(uuid), public._copy_max_bytes(), public._copy_item_max(); drop table
-- public.member_copy_near; delete from public.keep_rules where table_name = 'member_copy_near';
-- notify pgrst, 'reload schema';

set lock_timeout = '3s';

-- Members whose copy is at 80% or more: written by member_copy_put, only so that HQ can count them. It goes with the account.
create table if not exists public.member_copy_near (
  member_id uuid primary key references auth.users(id) on delete cascade,
  at        timestamptz not null default now()
);
alter table public.member_copy_near enable row level security;
revoke all on public.member_copy_near from public, anon, authenticated;
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('member_copy_near', 'account', null, null, null, 'until the account is deleted')
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

create or replace function public._copy_max_bytes() returns bigint
  language sql immutable set search_path = public as $$ select 25000000::bigint $$;
revoke all on function public._copy_max_bytes() from public, anon, authenticated;

-- The largest text of ONE item, as the check on the table says it now (0032: 32,768; 0141: 131,072).
create or replace function public._copy_item_max() returns int
  language sql stable set search_path = public as $$
  select coalesce((select (regexp_match(pg_get_constraintdef(c.oid), '<= ([0-9]+)'))[1]::int from pg_constraint c
                    where c.conrelid = 'public.member_items'::regclass and c.conname = 'member_items_data_check'), 32768)
$$;
revoke all on function public._copy_item_max() from public, anon, authenticated;

-- What one member's copy counts now: the live items that hold data, and the bin of this account or of an account that
-- the same person deleted ("who", 0125). A deleted item counts nothing (the top number of rows holds those).
create or replace function public._copy_bytes(p_member uuid) returns bigint
  language sql stable security definer set search_path = public as $$
  select coalesce((select sum(octet_length(m.data) + 500) from public.member_items m
                    where m.member_id = p_member and m.data is not null), 0)::bigint
       + coalesce((select sum(octet_length(t.data) + 500) from public.member_copy_trash t
                    where t.member_id = p_member
                       or t.who = (select public._copy_trash_who(au.email) from auth.users au where au.id = p_member)), 0)::bigint
$$;
revoke all on function public._copy_bytes(uuid) from public, anon, authenticated;

create or replace function public.member_copy_put(p_items jsonb) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  it jsonb;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  have int;
  fresh int;
  item_max int := public._copy_item_max();                                                                -- 0183
  used bigint;                                                                                            -- 0183
  growth bigint;                                                                                          -- 0183
  saved int := 0;
  older_ids jsonb;
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'INVALID'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'TOO_MANY'; end if;
  if jsonb_array_length(p_items) = 0 then return jsonb_build_object('saved', 0, 'older', 0, 'olderIds', '[]'::jsonb); end if;

  -- Every item is checked before anything is written: one bad item refuses the whole call.
  for it in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) <> 'object'
       or jsonb_typeof(it->'k') is distinct from 'string' or (it->>'k') not in ('w', 'r', 'x', 'p', 'b', 'm', 'f', 'u')
       or jsonb_typeof(it->'i') is distinct from 'string' or length(it->>'i') not between 1 and 64
       or jsonb_typeof(it->'e') is distinct from 'number' or (it->>'e')::numeric <= 0
       or not (it ? 'd') or jsonb_typeof(it->'d') not in ('string', 'null')
       or (it ? 'v' and (jsonb_typeof(it->'v') <> 'number' or (it->>'v')::numeric not between 1 and 100)) then
      raise exception 'INVALID';
    end if;
    if length(it->>'d') > item_max then raise exception 'TOO_BIG'; end if;                                -- 0183: the table's own check
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('member_copy:' || uid::text, 0));                         -- 0183

  -- Room for the new rows (updates of rows already there always fit).
  select count(*) into have from public.member_items where member_id = uid;
  select count(distinct (x->>'k', x->>'i')) into fresh from jsonb_array_elements(p_items) x
   where not exists (select 1 from public.member_items m
                      where m.member_id = uid and m.kind = x->>'k' and m.item_id = x->>'i');
  if have + fresh > public._copy_max_rows() then raise exception 'COPY_FULL'; end if;

  -- 0183: the top size. Growth counts only what this call would write (the newest edit of each item, and not one the
  -- server holds a newer edit of), less what it replaces.
  with n as (
    select distinct on (x->>'k', x->>'i') x->>'k' as kind, x->>'i' as item_id, x->>'d' as data,
           least(floor((x->>'e')::numeric), (now_ms + 86400000)::numeric)::bigint as edited_at
      from jsonb_array_elements(p_items) x
     order by x->>'k', x->>'i', (x->>'e')::numeric desc)
  select coalesce(sum(coalesce(octet_length(n.data) + 500, 0) - coalesce(octet_length(m.data) + 500, 0)), 0) into growth
    from n left join public.member_items m on m.member_id = uid and m.kind = n.kind and m.item_id = n.item_id
   where m.member_id is null or m.edited_at <= n.edited_at;
  used := public._copy_bytes(uid) + growth;
  if growth > 0 and used > public._copy_max_bytes() then raise exception 'COPY_FULL'; end if;
  if used * 5 >= public._copy_max_bytes() * 4 then
    insert into public.member_copy_near(member_id) values (uid) on conflict do nothing;
  else
    delete from public.member_copy_near where member_id = uid;
  end if;

  -- The same id twice in one call: the newest edit of it is the one kept. Items the server already
  -- holds a newer edit of are not written and come back in olderIds (the phone brings them in).
  with c as (
    select distinct on (x->>'k', x->>'i') x->>'k' as kind, x->>'i' as item_id,
           coalesce((x->>'v')::smallint, 1::smallint) as v, x->>'d' as data,
           -- A phone whose clock runs far ahead cannot lock a row for ever: at most a day ahead
           -- (capped BEFORE the cast, so a huge number is refused by nothing and stored as the cap).
           least(floor((x->>'e')::numeric), (now_ms + 86400000)::numeric)::bigint as edited_at
      from jsonb_array_elements(p_items) x
     order by x->>'k', x->>'i', (x->>'e')::numeric desc),
  w as (
    insert into public.member_items as m (member_id, kind, item_id, v, data, edited_at, saved_at)
    select uid, c.kind, c.item_id, c.v, c.data, c.edited_at, now() from c
    on conflict (member_id, kind, item_id) do update
       set v = excluded.v, data = excluded.data, edited_at = excluded.edited_at, saved_at = now()
     where m.edited_at <= excluded.edited_at
    returning m.kind, m.item_id)
  select (select count(*) from w),
         coalesce((select jsonb_agg(jsonb_build_object('k', c.kind, 'i', c.item_id) order by c.kind, c.item_id) from c
                    where not exists (select 1 from w where w.kind = c.kind and w.item_id = c.item_id)), '[]'::jsonb)
    into saved, older_ids;
  return jsonb_build_object('saved', saved, 'older', jsonb_array_length(older_ids), 'olderIds', older_ids);
end $$;

-- The body of 0125, one line more.
create or replace function public.member_copy_start_fresh(p_before_ms bigint default null) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('member_copy:' || uid::text, 0));                         -- 0183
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

-- The body of 0125, one line more: a phone that saves at the same moment waits, so nothing is written past the top.
create or replace function public.member_account_delete() returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('member_copy:' || uid::text, 0));                         -- 0183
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

-- For HQ: how many members are at 80% or more now. A member who is under it again leaves the list here.
create or replace function public.hq_copies_near() returns int
  language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  perform public._hq_guard();
  delete from public.member_copy_near x where public._copy_bytes(x.member_id) * 5 < public._copy_max_bytes() * 4;
  select count(*) into n from public.member_copy_near;
  return n;
end $$;
revoke all on function public.hq_copies_near() from public, anon, authenticated;
grant execute on function public.hq_copies_near() to service_role;

notify pgrst, 'reload schema';
