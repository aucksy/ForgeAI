-- NOT APPLIED. Needs the owner's yes before it goes live (R-1409, F652). Re-runnable. Apply after 0055 (_checkin_plan_ok),
-- 0104 (_member_roster_pick), 0121, 0143 (phone_backups), 0151 (gym_member_signins) and 0228 (plus_life_offer,
-- member_plus_life). It may run while the offer is on: every gift that exists then belongs to the Android pool. HQ and the panel
-- that read both answers go live before it. If 0228 ever runs again, run this file after it: 0228 knows one pool only.
-- Additive: three new columns on plus_life_offer, one on member_plus_life, six new functions. Three functions of 0228 get a
-- new body with the same names and arguments: member_plus_life_ask, hq_plus_life, hq_plus_life_set. The rule
-- plus_life_never_over of 0228 is replaced by the rule plus_life_never_over_most.
-- Test: supabase/tests/0231_plus_gift_two_pools.sql (CI runs it after every migration; it always ends in an error and so
-- changes nothing), supabase/tests/0228_plus_for_life.sql and scripts/ci/plus_life_race.sh.
-- Undo: openspec/changes/plus-gift-two-pools/undo-0231.sql. Each member keeps the gift; both pools become one count again.
--
-- MettleUp Plus free for life: 200 places for Android and 200 for iPhone (openspec/changes/plus-gift-two-pools/design.md).
--
-- plus_life_offer: places and taken are the Android pool, iphone_places and iphone_taken the iPhone pool. taken = the gifts
--   that ever took a place; it never goes down. most: the most gifts that one pool ever gives; null = no limit.
-- A gift sleeps while its member has a running gym plan: the place is free for another member. Nothing is kept about it; the
--   sleeping gifts are counted at the moment of the ask. The gift itself never goes: it counts again when the plan ends.
-- A member with a running gym plan, and the staff of a gym, have Plus from the gym: the ask answers "off" and gives nothing
--   (owner, 30 Dec 2026). When that ends, the next ask of the app counts as for everybody. The same for a test number.

begin;
set local lock_timeout = '3s';

alter table public.plus_life_offer
  add column if not exists iphone_places int not null default 200 check (iphone_places between 0 and 100000),
  add column if not exists iphone_taken  int not null default 0 check (iphone_taken >= 0),
  add column if not exists most          int default 400 check (most between 0 and 100000);
alter table public.plus_life_offer drop constraint if exists plus_life_never_over_most;
alter table public.plus_life_offer add constraint plus_life_never_over_most check (taken <= most and iphone_taken <= most);
alter table public.plus_life_offer drop constraint if exists plus_life_never_over;

alter table public.member_plus_life
  add column if not exists phone text not null default 'android' check (phone in ('android', 'iphone'));

-- The phone type of this call. The phone's own network part names itself: an iPhone says CFNetwork and Darwin.
create or replace function public._plus_life_phone() returns text
  language plpgsql stable set search_path = public as $$
declare ua text;
begin
  begin
    ua := nullif(current_setting('request.headers', true), '')::json->>'user-agent';
  exception when others then
    ua := null;  -- quiet: no request headers (SQL editor, tests)
  end;
  return case when ua ~* '(cfnetwork|darwin|iphone|ipad)' then 'iphone' else 'android' end;
end $$;

-- Has this gym member a running plan (or a pass) today? The rule of "My membership" as it is live (0103, 0104, 0121): the
-- number is proved, or the desk named the person; a shared number counts only for a person who is known. No name check.
-- p_booked: also a plan that starts later (a renewal, or the first plan from Monday). The app gives Plus for it from today.
create or replace function public._plus_life_gym_plan(m public.gym_members, p_booked boolean default false) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare ph text := public._norm_phone(m.checkin_phone); r public.crm_records; day text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD');
begin
  if m.left_at is not null or ph is null or (m.phone_checked_at is null and m.roster_id is null) then return false; end if;
  r := public._member_roster_pick(m.member_id, m.gym_id, ph);
  if r.id is null then return false; end if;
  if r.id is distinct from m.roster_id
     and (select count(*) from public.crm_records r2
           where r2.gym_id = m.gym_id and r2.kind = 'member' and not r2.deleted
             and coalesce(r2.data->>'archived', 'false') <> 'true'
             and public._norm_phone(r2.data->>'phone') = ph) > 1 then return false; end if;
  return public._checkin_plan_ok(m.gym_id, r.id, day) or (p_booked and exists (
    select 1 from public.crm_records b
     where b.gym_id = m.gym_id and b.kind = 'membership' and not b.deleted and b.data->>'memberId' = r.id
       and coalesce(b.data->>'cancelled', 'false') <> 'true' and b.data->>'startsOn' > day and b.data->>'endsOn' >= day));
end $$;

-- Has this account Plus from a gym now: a plan that runs or is booked, a pass, or a place in the gym's team? The same two bridges as
-- _plus_life_asleep, for one account; the sign-in first, because it needs no coding of numbers.
create or replace function public._plus_life_by_gym(p_user uuid) returns boolean
  language plpgsql stable security definer set search_path = public, extensions as $$
declare mine text[]; key text;
begin
  if exists (select 1 from public.gym_member_signins s join public.gym_members m on m.member_id = s.member_id
              where s.user_id = p_user and public._plus_life_gym_plan(m, true)) then return true; end if;
  mine := public._plus_life_codes(p_user);
  if cardinality(mine) = 0 then return false; end if;
  select s.secret into key from public.phone_code_settings s where s.id;
  if key is null then return false; end if;
  if exists (select 1 from public.gym_staff st where st.removed_at is null
              and substr(encode(hmac('account:' || public._norm_phone(st.phone), key, 'sha256'), 'hex'), 1, 40) = any (mine)) then return true; end if;
  return exists (
    with people as materialized (
      select m.member_id from public.gym_members m
       where m.left_at is null and (m.phone_checked_at is not null or m.roster_id is not null)
         and substr(encode(hmac('account:' || public._norm_phone(m.checkin_phone), key, 'sha256'), 'hex'), 1, 40) = any (mine)
    )
    select 1 from people p join public.gym_members m on m.member_id = p.member_id where public._plus_life_gym_plan(m, true));
end $$;

-- How many gifts of this pool sleep now. Two bridges from an account to a gym member: the sign-in that the phone had when it
-- joined or proved the number (0151, gym_member_signins), and the coded phone number (0143, phone_backups).
create or replace function public._plus_life_asleep(p_phone text) returns int
  language sql stable security definer set search_path = public, extensions as $$
  with gifts as materialized (
    select g.user_id from public.member_plus_life g where g.via = 'count' and g.phone = p_phone
  ), coded as materialized (
    select g.user_id, c.code from gifts g cross join lateral unnest(public._plus_life_codes(g.user_id)) as c(code)
  ), people as materialized (
    select m.member_id, substr(encode(hmac('account:' || public._norm_phone(m.checkin_phone), s.secret, 'sha256'), 'hex'), 1, 40) as code
      from public.gym_members m join public.phone_code_settings s on s.id
     where m.left_at is null and (m.phone_checked_at is not null or m.roster_id is not null)
       and public._norm_phone(m.checkin_phone) is not null and exists (select 1 from coded)
  ), pairs as (
    select c.user_id, p.member_id from coded c join people p on p.code = c.code
    union
    select g.user_id, s.member_id from gifts g join public.gym_member_signins s on s.user_id = g.user_id
  )
  select count(distinct f.user_id)::int
    from pairs f join public.gym_members m on m.member_id = f.member_id
   where public._plus_life_gym_plan(m)
$$;

-- Free places of this pool. The sleeping gifts are counted only when few places look free.
create or replace function public._plus_life_free(p_phone text) returns int
  language plpgsql stable security definer set search_path = public as $$
declare o public.plus_life_offer; given int; room int;
begin
  select * into o from public.plus_life_offer where id;
  given := case when p_phone = 'iphone' then o.iphone_taken else o.taken end;
  room := case when p_phone = 'iphone' then o.iphone_places else o.places end - given;
  if room < 10 then room := room + public._plus_life_asleep(p_phone); end if;
  return greatest(0, least(room, o.most - given));  -- most null = no limit: least() leaves a null out
end $$;

-- 0228's ask. Changed (0231): the pool of this phone, places that come back while a gift sleeps, and "off" for a member who
-- has Plus from a gym now. A gift that the member never saw answers "off" too in that time: the app of 0.89.0 keeps
-- "given, do not show" for good, and would then never open the page. A gift that was shown stays "given" always.
create or replace function public.member_plus_life_ask(p_workouts jsonb default '[]'::jsonb, p_shown boolean default false)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid(); made date; trial date; since date; n int; way text; tester boolean;
  kind text := public._plus_life_phone(); free int;
  mine public.member_plus_life; twin public.member_plus_life; o public.plus_life_offer;
begin
  select (u.created_at at time zone 'Asia/Kolkata')::date into made from auth.users u where u.id = me;
  if made is null then return jsonb_build_object('ok', false, 'error', 'SIGN_IN'); end if;

  select * into mine from public.member_plus_life g where g.user_id = me;
  if mine.user_id is not null then
    if p_shown and mine.shown_at is null then
      update public.member_plus_life set shown_at = now() where user_id = me returning * into mine;
    end if;
    if mine.shown_at is not null or not public._plus_life_by_gym(me) then return public._plus_life_given(mine); end if;
  end if;

  select t.started_on into trial from public.member_plus_trials t where t.user_id = me;
  since := least(made, coalesce(trial, made));
  if mine.user_id is not null then return jsonb_build_object('ok', true, 'since', since, 'state', 'off', 'promise', false); end if;
  n := public._plus_life_counted(p_workouts, since);
  tester := exists (select 1 from public.phone_code_settings s
                     where s.id and s.owner_test_codes && public._plus_life_codes(me));
  twin := public._plus_life_twin(me);
  select * into o from public.plus_life_offer where id;
  -- With the offer off, no test number and no second account the answer is "off" anyway: no look at the gyms then.
  if (o.is_on or tester or twin.user_id is not null) and public._plus_life_by_gym(me) then
    return jsonb_build_object('ok', true, 'since', since, 'state', 'off', 'promise', false);
  end if;
  free := case when o.is_on then public._plus_life_free(kind) else 0 end;

  if twin.user_id is not null or (n >= 4 and (tester or free > 0)) then
    -- One at a time from here: two phones at the same moment can never take one place.
    select * into o from public.plus_life_offer where id for update;
    select * into mine from public.member_plus_life g where g.user_id = me;
    if mine.user_id is not null then return public._plus_life_given(mine); end if;
    twin := public._plus_life_twin(me);
    free := case when o.is_on then public._plus_life_free(kind) else 0 end;
    way := case when twin.user_id is not null then 'number'
                when tester then 'test'
                when free > 0 then 'count' end;
    if way is not null then
      if way = 'count' then
        update public.plus_life_offer
           set taken = taken + case when kind = 'iphone' then 0 else 1 end,
               iphone_taken = iphone_taken + case when kind = 'iphone' then 1 else 0 end
         where id;
      end if;
      insert into public.member_plus_life(user_id, via, phone, shown_at)
      values (me, way, kind, case when way = 'number' then twin.shown_at end) returning * into mine;
      return public._plus_life_given(mine);
    end if;
  end if;

  return jsonb_build_object('ok', true, 'since', since,
    'state', case when tester then 'open' when not o.is_on then 'off' when free < 1 then 'full' else 'open' end,
    'promise', tester or (o.is_on and free >= 10));
end $$;

-- HQ: totals only. places and taken (= in use) are both pools together, for the HQ of 0228; pools has each one.
create or replace function public.hq_plus_life() returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return (
    with pool as (
      select 1 as n, 'android' as phone, o.places, o.taken as given, o.most, public._plus_life_asleep('android') as asleep
        from public.plus_life_offer o where o.id
      union all
      select 2, 'iphone', o.iphone_places, o.iphone_taken, o.most, public._plus_life_asleep('iphone')
        from public.plus_life_offer o where o.id
    )
    select jsonb_build_object('places', sum(p.places), 'taken', sum(p.given - p.asleep), 'on', max(o.is_on::int) = 1, 'changedAt', max(o.changed_at),
             'pools', jsonb_agg(jsonb_build_object('phone', p.phone, 'places', p.places, 'given', p.given, 'most', p.most, 'asleep', p.asleep,
               'inUse', p.given - p.asleep, 'free', greatest(0, least(p.places - p.given + p.asleep, p.most - p.given))) order by p.n))
      from pool p cross join public.plus_life_offer o where o.id);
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
      (select jsonb_build_object('taken', o.taken, 'iphoneTaken', o.iphone_taken) from public.plus_life_offer o where o.id));
  end if;
  return public.hq_plus_life();
end $$;

-- HQ: the most gifts that each pool ever gives. Never under the gifts that are given already, and never under the 200 places
-- that the page and the terms promise.
create or replace function public.hq_plus_life_most(p_most int, p_actor text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare a text; o public.plus_life_offer;
begin
  perform public._hq_guard();
  a := public._hq_actor(p_actor);
  if p_most is null or p_most not between 1 and 100000 then raise exception 'BAD_VALUE'; end if;
  select * into o from public.plus_life_offer where id for update;
  if p_most < greatest(o.taken, o.iphone_taken, o.places, o.iphone_places) then raise exception 'TOO_LOW'; end if;
  if o.most is distinct from p_most then
    -- Not changed_at: that is the day of the last start or stop, and HQ reads it as "the new app is out" (deploy/hq/newAppOut.js).
    update public.plus_life_offer set most = p_most where id;
    perform public._hq_log(a, 'plus_life_limit', null, null, jsonb_build_object('from', o.most, 'to', p_most));
  end if;
  return public.hq_plus_life();
end $$;

revoke all on function public._plus_life_phone() from public, anon, authenticated;
revoke all on function public._plus_life_gym_plan(public.gym_members, boolean) from public, anon, authenticated;
revoke all on function public._plus_life_by_gym(uuid) from public, anon, authenticated;
revoke all on function public._plus_life_asleep(text) from public, anon, authenticated;
revoke all on function public._plus_life_free(text) from public, anon, authenticated;
revoke all on function public.member_plus_life_ask(jsonb, boolean) from public, anon;
grant execute on function public.member_plus_life_ask(jsonb, boolean) to authenticated;
revoke all on function public.hq_plus_life() from public, anon, authenticated;
revoke all on function public.hq_plus_life_set(boolean, text) from public, anon, authenticated;
revoke all on function public.hq_plus_life_most(int, text) from public, anon, authenticated;
grant execute on function public.hq_plus_life_most(int, text) to service_role;
grant execute on function public.hq_plus_life() to service_role;
grant execute on function public.hq_plus_life_set(boolean, text) to service_role;

notify pgrst, 'reload schema';
commit;
