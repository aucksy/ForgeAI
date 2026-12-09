-- 0146 R-914 slice 1 (9 Dec 2026): "Possible duplicate" app members. Remove the older one, or keep both.
--
-- SEEN (owner, 5 Dec 2026): a member who reinstalled the app showed twice in the admin panel's Members list and its
-- "Joined in the app" tab. member_join (0020) makes a new gym_members row for every new install; the old install's row
-- stays live, so the gym sees two people with one name.
-- SLICE 1 (docs/designs/R-914.md, "G2 round 1 and slice 1"): no automatic merge yet (slice 2 waits for the owner's
-- answer on a kept sign-in mark). The panel tags the OLDER of a same-name pair, and the OWNER can:
--   remove  = the older entry leaves the gym, exactly as member_leave (0025) does: its offers end, its key is replaced
--             (the old install can never open the gym again), left_at is set and its numbers are cleared; the
--             existing leave triggers delete its board, gym mates, push, machine and trainer rows. NOTHING moves to the
--             newer entry (a mistaken remove must never hand one person's messages or orders to another).
--   keep    = the pair is saved as "not the same person"; the panel never tags that pair again.
-- The server checks the WHOLE pair rule for the exact pair (never only what the screen checked):
--   same gym, both live (NOT_FOUND / GONE); the same written name (trim, squeeze spaces, lower case) and the older
--   joined first (NOT_A_REPEAT); for remove: not proven different (two numbers the panel shows that differ, two
--   different list people, or a list person's "Not the same person" mark: DIFFERENT), and the older one went quiet no
--   later than 1 day after the newer one joined and has not opened the app for 3 days (NOT_QUIET).
-- Who: the owner only (_owner_only_gym: OWNER_ONLY for the front desk and trainers), like "Remove test member".
-- Re-runnable. No data is kept that the privacy notice does not already cover: the pair table holds two member ids
-- the gym already has, and goes with either row.
-- UNDO: drop function public.owner_app_member_twin(text, uuid, uuid, text); drop table public.gym_member_not_twins;
--       then re-run section 4 of 0121 (owner_app_members without not_twin_of).

-- ------------------------------------------------------------------ 1. "Keep both", per pair
create table if not exists public.gym_member_not_twins (
  gym_id   uuid not null references public.gyms(gym_id) on delete cascade,
  older_id uuid not null references public.gym_members(member_id) on delete cascade,
  newer_id uuid not null references public.gym_members(member_id) on delete cascade,
  at       timestamptz not null default now(),
  primary key (older_id, newer_id)
);
create index if not exists gym_member_not_twins_newer on public.gym_member_not_twins(newer_id);
alter table public.gym_member_not_twins enable row level security;
revoke all on table public.gym_member_not_twins from public, anon, authenticated;
-- How long it is kept (0136): it goes with either gym_members row (on delete cascade), like the other linked tables.
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_member_not_twins', 'linked', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

-- The panel's nameKey (apps/dashboard/src/crm/shop/logic.ts): trim, squeeze spaces, lower case. Nothing else.
create or replace function public._twin_name_key(p_name text) returns text
  language sql immutable set search_path = public as $$
  select lower(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')))
$$;

-- The number the panel shows for an app member (0121: proven, or the desk said yes), as its last 10 digits; '' = none.
create or replace function public._twin_shown_phone(m public.gym_members) returns text
  language sql immutable set search_path = public as $$
  select case when m.phone_checked_at is not null or m.roster_id is not null
              then right(regexp_replace(coalesce(m.checkin_phone, ''), '\D', '', 'g'), 10) else '' end
$$;

-- ------------------------------------------------------------------ 2. owner_app_members + not_twin_of
-- 0121's list, unchanged, plus the newer entries the owner kept apart from each row. An older panel ignores the column.
drop function if exists public.owner_app_members(text);
create function public.owner_app_members(p_key text)
  returns table(member_id uuid, name text, phone text, joined_at timestamptz, last_seen timestamptz,
                orders bigint, spent_p bigint, roster_id text, not_twin_of uuid[])
  language sql security definer set search_path = public as $$
  select m.member_id, m.name,
         -- 0121: only a proven number, or one the desk said yes to (roster_id); never the number typed at join.
         case when m.phone_checked_at is not null or m.roster_id is not null then m.checkin_phone end,
         m.joined_at, m.last_seen,
         count(o.order_id) filter (where o.status <> 'cancelled'),
         coalesce(sum(o.total_p) filter (where o.status = 'collected'), 0),
         m.roster_id,
         coalesce((select array_agg(t.newer_id order by t.at) from public.gym_member_not_twins t
                    where t.older_id = m.member_id), '{}'::uuid[])
  from public.gym_members m
  left join public.shop_orders o on o.member_id = m.member_id
  where m.gym_id = public._owner_gym(p_key) and m.left_at is null
  group by m.member_id
  order by m.joined_at desc
$$;
revoke all on function public.owner_app_members(text) from public;
grant execute on function public.owner_app_members(text) to anon, authenticated;

-- ------------------------------------------------------------------ 3. remove the older one, or keep both
create or replace function public.owner_app_member_twin(p_key text, p_older uuid, p_newer uuid, p_action text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  o public.gym_members;
  n public.gym_members;
  po text; pn text;
  r public.offer_members;
begin
  if p_action is null or p_action not in ('remove', 'keep') or p_older is null or p_newer is null or p_older = p_newer then
    raise exception 'INVALID';
  end if;
  -- Both rows locked in one order, so two desks at once cannot both act on the pair.
  perform 1 from public.gym_members where member_id in (p_older, p_newer) and gym_id = g order by member_id for update;
  select * into o from public.gym_members where member_id = p_older and gym_id = g;
  select * into n from public.gym_members where member_id = p_newer and gym_id = g;
  if o.member_id is null or n.member_id is null then raise exception 'NOT_FOUND'; end if;
  if o.left_at is not null or n.left_at is not null then raise exception 'GONE'; end if;
  if public._twin_name_key(o.name) = '' or public._twin_name_key(o.name) <> public._twin_name_key(n.name)
     or o.joined_at >= n.joined_at then
    raise exception 'NOT_A_REPEAT';
  end if;

  if p_action = 'keep' then
    insert into public.gym_member_not_twins(gym_id, older_id, newer_id) values (g, o.member_id, n.member_id)
      on conflict (older_id, newer_id) do nothing;
    return jsonb_build_object('ok', true, 'kept', true);
  end if;

  -- remove: never two people proven different.
  po := public._twin_shown_phone(o);
  pn := public._twin_shown_phone(n);
  if (po <> '' and pn <> '' and po <> pn)
     or (o.roster_id is not null and n.roster_id is not null and o.roster_id <> n.roster_id)
     or exists (select 1 from public.crm_records c
                 where c.gym_id = g and c.kind = 'member' and not c.deleted
                   and ((c.id = o.roster_id or c.data->>'appMemberId' = o.member_id::text)
                          and coalesce(c.data->'notSameAppMembers', '[]'::jsonb) ? n.member_id::text
                        or (c.id = n.roster_id or c.data->>'appMemberId' = n.member_id::text)
                          and coalesce(c.data->'notSameAppMembers', '[]'::jsonb) ? o.member_id::text))
     or exists (select 1 from public.gym_member_not_twins t where t.older_id = o.member_id and t.newer_id = n.member_id) then
    raise exception 'DIFFERENT';
  end if;
  -- remove: only an install that went quiet when (or before) the newer one joined, and has stayed quiet 3 days.
  if coalesce(o.last_seen, o.joined_at) > n.joined_at + interval '1 day'
     or coalesce(o.last_seen, o.joined_at) > now() - interval '3 days' then
    raise exception 'NOT_QUIET';
  end if;

  -- The member_leave steps (0025), for the older row.
  for r in select * from public.offer_members where member_id = o.member_id and left_at is null for update loop
    delete from public.offer_days where offer_id = r.offer_id and roster_id = r.roster_id;
    update public.offer_members set left_at = now(), member_id = null where offer_id = r.offer_id and roster_id = r.roster_id;
    insert into public.offer_log(gym_id, offer_id, roster_id, event, detail)
      values (r.gym_id, r.offer_id, r.roster_id, 'left', '{"why":"removed as a possible duplicate"}'::jsonb);
  end loop;
  update public.gym_members
     set key_hash = public._hash_key(public._new_key()), left_at = now(), phone = null, checkin_phone = null
   where member_id = o.member_id;
  return jsonb_build_object('ok', true, 'removed', true);
end $$;
revoke all on function public.owner_app_member_twin(text, uuid, uuid, text) from public;
grant execute on function public.owner_app_member_twin(text, uuid, uuid, text) to anon, authenticated;
revoke all on function public._twin_name_key(text) from public, anon, authenticated;
revoke all on function public._twin_shown_phone(public.gym_members) from public, anon, authenticated;

notify pgrst, 'reload schema';
