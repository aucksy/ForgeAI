-- NOT APPLIED. Needs the owner's yes before it goes live (R-1405, F617). Re-runnable. Apply after 0124
-- (member_plus_trials, _plus_rows_go_with_copy), 0136 (keep_rules), 0143 (phone_backups), 0171 (owner_test_codes) and 0183
-- (member_account_delete). Additive: two new tables and seven new functions. One present function is replaced:
-- _plus_rows_go_with_copy. Its newest body is the one of 0124 (no later file changes it); this file adds one delete to it.
-- Test: supabase/tests/0228_plus_for_life.sql (CI runs it after every migration; pasted into the SQL Editor it always ends
-- in an error and so changes nothing) and scripts/ci/plus_life_race.sh (two phones ask for one place at the same moment).
-- Undo: run _plus_rows_go_with_copy from 0124 again; drop function public.hq_plus_life_set(boolean, text);
-- drop function public.hq_plus_life(); drop function public.member_plus_life_ask(jsonb, boolean);
-- drop function public._plus_life_given(public.member_plus_life); drop function public._plus_life_counted(jsonb, date);
-- drop function public._plus_life_twin(uuid); drop function public._plus_life_codes(uuid);
-- drop table public.member_plus_life; drop table public.plus_life_offer;
-- delete from public.keep_rules where table_name in ('plus_life_offer', 'member_plus_life').
-- Never run the undo after the offer was started: members would lose their gift. Stop the offer in HQ.
-- Never run this file or its undo after 0229: 0229 adds one delete to _plus_rows_go_with_copy.
--
-- MettleUp Plus free for life for the first 200 members who finish 4 workouts (openspec/changes/plus-for-life/design.md).
-- The offer starts OFF; HQ starts and stops it (hq_plus_life_set).
--
-- plus_life_offer: one row: how many places there are, how many are taken, and the switch. taken never goes down.
-- member_plus_life: one row for each account that has the gift. via: 'count' took a place; 'number' came from another
--   account of the same phone number; 'test' is one of the owner's test numbers (both take no place).
--
--   member_plus_life_ask(up to 10 finished workouts, was the page shown)   signed in only, acts on auth.uid() only
--     -> {ok, state: 'given', givenOn, show} | {ok, state: 'open'|'full'|'off', since, promise} | {ok: false, error: SIGN_IN}
--     The workouts are only counted, never kept.
--   hq_plus_life(), hq_plus_life_set(on, actor)   service role only (the HQ Worker); totals, never a person.

set lock_timeout = '3s';

create table if not exists public.plus_life_offer (
  id         boolean primary key default true check (id),
  places     int not null default 200 check (places between 0 and 100000),
  taken      int not null default 0 check (taken >= 0),
  is_on      boolean not null default false,
  changed_at timestamptz not null default now(),
  constraint plus_life_never_over check (taken <= places)
);
insert into public.plus_life_offer(id) values (true) on conflict (id) do nothing;
alter table public.plus_life_offer enable row level security;
revoke all on public.plus_life_offer from public, anon, authenticated;

create table if not exists public.member_plus_life (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  via      text not null check (via in ('count', 'number', 'test')),
  given_at timestamptz not null default now(),
  shown_at timestamptz
);
alter table public.member_plus_life enable row level security;
revoke all on public.member_plus_life from public, anon, authenticated;

-- The coded phone numbers that one account has now (0143's join; a number that was changed or given up does not count).
create or replace function public._plus_life_codes(p_user uuid) returns text[]
  language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct b.code), '{}')
    from public.phone_backups b
   where (b.user_id = p_user or b.email = (select au.email from auth.users au where au.id = p_user))
     and b.retired_at is null
$$;

-- Another account of the same number that has the gift (the oldest one).
create or replace function public._plus_life_twin(p_user uuid) returns public.member_plus_life
  language sql stable security definer set search_path = public as $$
  select g.* from public.member_plus_life g
   where g.user_id <> p_user and public._plus_life_codes(g.user_id) && public._plus_life_codes(p_user)
   order by g.given_at limit 1
$$;

-- How many of the sent workouts are believable (design D7).
create or replace function public._plus_life_counted(p_workouts jsonb, p_since date) returns int
  language plpgsql stable set search_path = public as $$
declare ids int; starts int; lo numeric; hi numeric;
begin
  if p_workouts is null or jsonb_typeof(p_workouts) <> 'array' then return 0; end if;
  if jsonb_array_length(p_workouts) > 10 then return 0; end if;
  lo := extract(epoch from ((p_since - 1)::timestamp at time zone 'Asia/Kolkata')) * 1000;
  hi := extract(epoch from now() + interval '1 day') * 1000;
  select count(distinct r.i), count(distinct r.s) into ids, starts
    from (select x->>'i' as i,
                 case when jsonb_typeof(x->'s') = 'number' then (x->>'s')::numeric end as s,
                 case when jsonb_typeof(x->'e') = 'number' then (x->>'e')::numeric end as e
            from jsonb_array_elements(p_workouts) x) r
   where length(r.i) between 1 and 64 and r.s between lo and hi and r.e >= r.s;
  return least(ids, starts);
end $$;

create or replace function public._plus_life_given(g public.member_plus_life) returns jsonb
  language sql stable set search_path = public as $$
  select jsonb_build_object('ok', true, 'state', 'given',
    'givenOn', (g.given_at at time zone 'Asia/Kolkata')::date, 'show', g.shown_at is null)
$$;

create or replace function public.member_plus_life_ask(p_workouts jsonb default '[]'::jsonb, p_shown boolean default false)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid(); made date; trial date; since date; n int; way text; tester boolean;
  mine public.member_plus_life; twin public.member_plus_life; o public.plus_life_offer;
begin
  select (u.created_at at time zone 'Asia/Kolkata')::date into made from auth.users u where u.id = me;
  if made is null then return jsonb_build_object('ok', false, 'error', 'SIGN_IN'); end if;

  select * into mine from public.member_plus_life g where g.user_id = me;
  if mine.user_id is not null then
    if p_shown and mine.shown_at is null then
      update public.member_plus_life set shown_at = now() where user_id = me returning * into mine;
    end if;
    return public._plus_life_given(mine);
  end if;

  select t.started_on into trial from public.member_plus_trials t where t.user_id = me;
  since := least(made, coalesce(trial, made));
  n := public._plus_life_counted(p_workouts, since);
  tester := exists (select 1 from public.phone_code_settings s
                     where s.id and s.owner_test_codes && public._plus_life_codes(me));
  twin := public._plus_life_twin(me);
  select * into o from public.plus_life_offer where id;

  if twin.user_id is not null or (n >= 4 and (tester or (o.is_on and o.taken < o.places))) then
    -- One at a time from here: two phones at the same moment can never make 201.
    select * into o from public.plus_life_offer where id for update;
    select * into mine from public.member_plus_life g where g.user_id = me;
    if mine.user_id is not null then return public._plus_life_given(mine); end if;
    twin := public._plus_life_twin(me);
    way := case when twin.user_id is not null then 'number'
                when tester then 'test'
                when o.is_on and o.taken < o.places then 'count' end;
    if way is not null then
      if way = 'count' then
        update public.plus_life_offer set taken = taken + 1 where id;
      end if;
      insert into public.member_plus_life(user_id, via, shown_at)
      values (me, way, case when way = 'number' then twin.shown_at end) returning * into mine;
      return public._plus_life_given(mine);
    end if;
  end if;

  return jsonb_build_object('ok', true, 'since', since,
    'state', case when tester then 'open' when not o.is_on then 'off' when o.taken >= o.places then 'full' else 'open' end,
    'promise', tester or (o.is_on and o.places - o.taken >= 10));
end $$;

-- HQ: totals only.
create or replace function public.hq_plus_life() returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return (select jsonb_build_object('places', o.places, 'taken', o.taken, 'on', o.is_on, 'changedAt', o.changed_at)
            from public.plus_life_offer o where o.id);
end $$;
create or replace function public.hq_plus_life_set(p_on boolean, p_actor text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare a text;
begin
  perform public._hq_guard();
  a := public._hq_actor(p_actor);
  if p_on is null then raise exception 'BAD_VALUE'; end if;
  update public.plus_life_offer set is_on = p_on, changed_at = now() where id and is_on <> p_on;
  if found then
    perform public._hq_log(a, case when p_on then 'plus_life_start' else 'plus_life_stop' end, null, null,
      jsonb_build_object('taken', (select o.taken from public.plus_life_offer o where o.id)));
  end if;
  return public.hq_plus_life();
end $$;

-- "Delete my account" that keeps the sign-in (0124's body, one delete more).
create or replace function public._plus_rows_go_with_copy() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); mine boolean;
begin
  mine := me is not null and pg_trigger_depth() = 1 and not exists (select 1 from gone g where g.member_id <> me);
  delete from public.plus_purchases
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_trials
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_life
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  return null;
end $$;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('plus_life_offer', 'config', null, null, null, null),
  ('member_plus_life', 'account', null, null, null, $n$MettleUp Plus for life: until you delete your account$n$)
on conflict (table_name) do update set kind = excluded.kind, notice_line = excluded.notice_line;

revoke all on function public._plus_life_codes(uuid) from public, anon, authenticated;
revoke all on function public._plus_life_twin(uuid) from public, anon, authenticated;
revoke all on function public._plus_life_counted(jsonb, date) from public, anon, authenticated;
revoke all on function public._plus_life_given(public.member_plus_life) from public, anon, authenticated;
revoke all on function public._plus_rows_go_with_copy() from public, anon, authenticated;
revoke all on function public.member_plus_life_ask(jsonb, boolean) from public, anon;
grant execute on function public.member_plus_life_ask(jsonb, boolean) to authenticated;
revoke all on function public.hq_plus_life() from public, anon, authenticated;
revoke all on function public.hq_plus_life_set(boolean, text) from public, anon, authenticated;
grant execute on function public.hq_plus_life() to service_role;
grant execute on function public.hq_plus_life_set(boolean, text) to service_role;

notify pgrst, 'reload schema';
