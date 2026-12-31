-- UNDO of 0231 (R-1409). Needs the owner's own yes. Safe to run twice; 0231 can go on again after it.
-- In the same hour the gym panel goes back too: the terms, the privacy notice and docs/legal/no-tick-needed.json name two pools.
-- Every member keeps the gift. Both pools become one count again: taken = the gifts of both pools, all of them "android".
-- The three functions below are those of 0228, word for word. The columns and the rule plus_life_never_over_most stay.
begin;
set local lock_timeout = '3s';
alter table public.plus_life_offer drop constraint if exists plus_life_never_over_most;
update public.plus_life_offer set taken = taken + iphone_taken, iphone_taken = 0 where id and iphone_taken > 0;
update public.plus_life_offer set most = greatest(coalesce(most, 0), taken, places) where id;
alter table public.plus_life_offer add constraint plus_life_never_over_most check (taken <= most and iphone_taken <= most);
update public.member_plus_life set phone = 'android' where phone <> 'android';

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

drop function if exists public.hq_plus_life_most(int, text);
drop function if exists public._plus_life_free(text);
drop function if exists public._plus_life_by_gym(uuid);
drop function if exists public._plus_life_asleep(text);
drop function if exists public._plus_life_gym_plan(public.gym_members, boolean);
drop function if exists public._plus_life_phone();
notify pgrst, 'reload schema';
commit;
