-- 0208 F221 (R-1208, 25 Dec 2026): check-in by location, the server part.
-- Plan: openspec change checkin-by-location (design.md, D1 to D4 and D14).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0199. Needs 0018 (_owner_only_gym), 0025 (the workout
-- offer), 0027 (_gym_not_suspended), 0031 (_branch_ids), 0055 (_pass_company), 0105 (_member_roster_pick), 0136 (keep_rules).
-- BEFORE the live apply: the live text of _offer_give and owner_offers must be the text of 0025. When it differs, stop.
-- Test: supabase/tests/0208_checkin_by_location.sql.
--
-- WHY: a visit needs a scan or the desk each time, and people forget. A member who works out at the gym and saves the
--   workout now gets the visit too. The PHONE compares its own position with the gym's spot. The server never gets a
--   member's position: only the gym's code and "so many minutes ago".
--
-- WHAT:
--   1. Table gym_checkin_spots: the one spot of a gym (the gym's place, nothing about a member). keep_rules knows it.
--   2. The owner reads it, saves it, turns it off and on: owner_checkin_spot, owner_save_checkin_spot,
--      owner_set_checkin_spot_on. The front desk gets OWNER_ONLY. A gym with more than one branch gets BRANCHES.
--   3. member_checkin_spots: the member's own gym, only for a person the gym's list knows for sure.
--   4. member_check_in_near: the visit, {source: 'app', how: 'near'}, id '<person>:near:<day>'. One visit a day, whoever
--      came first. One that the desk undid stays undone; the desk and the QR poster use other ids and still work.
--      The QR check-in (member_check_in) does not change.
--   5. Free days are money, and a phone can be fooled: _offer_give (0025 plus one line) does not give by itself when a
--      counted day is by location only, and owner_offers (0025 plus one key, 'byLocation') says how many there are.
--
-- Undo: run _offer_give and owner_offers of 0025 again, then:
--   drop function public.member_check_in_near(text, text, int); drop function public.member_checkin_spots(text);
--   drop function public.owner_set_checkin_spot_on(text, boolean);
--   drop function public.owner_save_checkin_spot(text, double precision, double precision, int, text);
--   drop function public.owner_checkin_spot(text); drop function public._near_only_days(uuid, text);
--   drop function public._checkin_spot_json(uuid); drop function public._near_person(public.gym_members);
--   drop function public._checkin_spot_live(uuid); drop table public.gym_checkin_spots;
--   delete from public.keep_rules where table_name = 'gym_checkin_spots';
--   Visits that came by location stay, and count like a QR visit.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the gym's spot
create table if not exists public.gym_checkin_spots (
  gym_id     uuid primary key references public.gyms(gym_id) on delete cascade,
  lat        double precision not null check (lat between 6 and 38),
  lng        double precision not null check (lng between 68 and 98),
  how        text not null check (how in ('here', 'paste')),
  accuracy_m int,
  is_on      boolean not null default true,
  saved_at   timestamptz not null default now(),
  constraint gym_checkin_spots_accuracy check (
    (how = 'here' and accuracy_m is not null and accuracy_m between 0 and 50) or (how = 'paste' and accuracy_m is null))
);
alter table public.gym_checkin_spots enable row level security;
revoke all on public.gym_checkin_spots from public, anon, authenticated;

-- A paused gym is read-only (0027).
drop trigger if exists gym_checkin_spots_not_suspended on public.gym_checkin_spots;
create trigger gym_checkin_spots_not_suspended before insert or update or delete on public.gym_checkin_spots
  for each row execute function public._gym_not_suspended();

-- The spot lives as long as the gym (0136: every table says how long it is kept).
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_checkin_spots', 'linked', null, null, null, null)
  on conflict (table_name) do nothing;

-- ------------------------------------------------------------------ helpers (no grants)
-- The spot that counts now: on, the gym is not paused, and it has one branch. Null when one of these is not true.
create or replace function public._checkin_spot_live(p_gym uuid) returns public.gym_checkin_spots
  language sql stable security definer set search_path = public as $$
  select s.* from public.gym_checkin_spots s join public.gyms g on g.gym_id = s.gym_id
   where s.gym_id = p_gym and s.is_on and g.status <> 'suspended'
     and cardinality(public._branch_ids(p_gym)) = 1
$$;

-- The person on the gym's list this app member surely is, or null. Null for: no kept number; a number with no proof and
-- no person named by the desk (0121); nobody on the list; a shared number whose person is not known (0104); a pass member.
create or replace function public._near_person(p_m public.gym_members) returns public.crm_records
  language plpgsql stable security definer set search_path = public as $$
declare ph text := public._norm_phone(p_m.checkin_phone); r public.crm_records; nobody public.crm_records;
begin
  if ph is null or (p_m.phone_checked_at is null and p_m.roster_id is null) then return nobody; end if;
  r := public._member_roster_pick(p_m.member_id, p_m.gym_id, ph);
  if r.id is null or public._pass_company(r.data) is not null then return nobody; end if;
  if r.id is distinct from p_m.roster_id
     and (select count(*) from public.crm_records r2
           where r2.gym_id = p_m.gym_id and r2.kind = 'member' and not r2.deleted
             and coalesce(r2.data->>'archived', 'false') <> 'true'
             and public._norm_phone(r2.data->>'phone') = ph) > 1 then
    return nobody;
  end if;
  return r;
end $$;

-- What the owner's card reads.
create or replace function public._checkin_spot_json(p_gym uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'spot', (select jsonb_build_object('lat', s.lat, 'lng', s.lng, 'on', s.is_on, 'savedAt', s.saved_at)
               from public.gym_checkin_spots s where s.gym_id = p_gym),
    'branches', cardinality(public._branch_ids(p_gym)) > 1)
$$;

-- How many counted days of this person in this offer are by location only: the day has a visit by location (undone or
-- not) and no other visit that still stands. The desk's own check-in takes 'how' away, so such a day is not one of them.
create or replace function public._near_only_days(p_offer uuid, p_roster text) returns int
  language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.offer_days d join public.gym_offers o on o.offer_id = d.offer_id
   where d.offer_id = p_offer and d.roster_id = p_roster
     and exists (select 1 from public.crm_records n
                  where n.gym_id = o.gym_id and n.kind = 'visit'
                    and n.id = d.roster_id || ':near:' || to_char(d.day, 'YYYY-MM-DD')
                    and (n.data->>'how' = 'near' or n.data = '{}'::jsonb))
     and not exists (select 1 from public.crm_records v
                      where v.gym_id = o.gym_id and v.kind = 'visit' and not v.deleted
                        and v.data->>'memberId' = d.roster_id and v.data->>'visitedOn' = to_char(d.day, 'YYYY-MM-DD')
                        and v.data->>'how' is distinct from 'near')
$$;

revoke all on function public._checkin_spot_live(uuid)            from public, anon, authenticated;
revoke all on function public._near_person(public.gym_members)    from public, anon, authenticated;
revoke all on function public._checkin_spot_json(uuid)            from public, anon, authenticated;
revoke all on function public._near_only_days(uuid, text)         from public, anon, authenticated;

-- ------------------------------------------------------------------ the owner
-- {spot: null | {lat, lng, on, savedAt}, branches}. Raises BAD_KEY, OWNER_ONLY.
create or replace function public.owner_checkin_spot(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_only_gym(p_key);
begin
  return public._checkin_spot_json(g);
end $$;

-- Save the spot and switch it on. p_how: 'here' (p_accuracy_m = the device's own error in metres) or 'paste'.
-- Raises BAD_KEY, OWNER_ONLY, BRANCHES, BAD_SPOT, NOT_EXACT, SUSPENDED.
create or replace function public.owner_save_checkin_spot(p_key text, p_lat double precision, p_lng double precision,
                                                          p_accuracy_m int, p_how text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_only_gym(p_key);
begin
  if cardinality(public._branch_ids(g)) > 1 then raise exception 'BRANCHES'; end if;
  if p_lat is null or p_lng is null or not (p_lat between 6 and 38) or not (p_lng between 68 and 98)
     or p_how is null or p_how not in ('here', 'paste') then
    raise exception 'BAD_SPOT';
  end if;
  if p_how = 'here' and (p_accuracy_m is null or p_accuracy_m not between 0 and 50) then raise exception 'NOT_EXACT'; end if;
  insert into public.gym_checkin_spots(gym_id, lat, lng, how, accuracy_m)
    values (g, p_lat, p_lng, p_how, case when p_how = 'here' then p_accuracy_m end)
    on conflict (gym_id) do update
      set lat = excluded.lat, lng = excluded.lng, how = excluded.how, accuracy_m = excluded.accuracy_m,
          is_on = true, saved_at = now();
  return public._checkin_spot_json(g);
end $$;

-- Turn it off (the spot stays saved) or on again. Raises BAD_KEY, OWNER_ONLY, NO_SPOT, SUSPENDED.
create or replace function public.owner_set_checkin_spot_on(p_key text, p_on boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_only_gym(p_key);
begin
  update public.gym_checkin_spots set is_on = coalesce(p_on, false) where gym_id = g;
  if not found then raise exception 'NO_SPOT'; end if;
  return public._checkin_spot_json(g);
end $$;

-- ------------------------------------------------------------------ the member
-- {spots: []} or {spots: [{code, gymName, lat, lng}]}: the member's own gym. A list, so branches can come later. Raises BAD_KEY.
create or replace function public.member_checkin_spots(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  s public.gym_checkin_spots := public._checkin_spot_live(m.gym_id);
  g public.gyms;
begin
  if s.gym_id is null or (public._near_person(m)).id is null then return jsonb_build_object('spots', '[]'::jsonb); end if;
  select * into g from public.gyms where gym_id = m.gym_id;
  return jsonb_build_object('spots', jsonb_build_array(
    jsonb_build_object('code', g.join_code, 'gymName', g.name, 'lat', s.lat, 'lng', s.lng)));
end $$;

-- The visit of a member whose phone was at the gym's spot p_minutes_ago, sent after the workout is saved.
--   {ok, alreadyIn, gymName, day, planOk}, or {error: TOO_MANY | TOO_OLD | OTHER_GYM | SPOT_OFF | NOT_SURE}.
-- Raises BAD_KEY. Day and time are those of the look, by the server's clock.
create or replace function public.member_check_in_near(p_key text, p_code text, p_minutes_ago int)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  g public.gyms;
  tries int;
  roster public.crm_records;
  at_time timestamptz;
  day text;
  vid text;
  v bigint;
  answer jsonb;
begin
  -- The same 10 a minute per member as the QR check-in (0048), counted together with it.
  perform pg_advisory_xact_lock(hashtextextended('checkin:' || m.member_id::text, 0));
  select count(*) into tries from public.member_checkin_tries
   where member_id = m.member_id and at > now() - interval '1 minute';
  if tries >= 10 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  insert into public.member_checkin_tries(member_id) values (m.member_id);
  delete from public.member_checkin_tries where member_id = m.member_id and what = 'try' and at < now() - interval '10 minutes';
  delete from public.member_checkin_tries where member_id = m.member_id and at < now() - interval '2 days';

  if p_minutes_ago is null or p_minutes_ago not between 0 and 2880 then return jsonb_build_object('error', 'TOO_OLD'); end if;
  select * into g from public.gyms where gym_id = m.gym_id;
  if upper(btrim(coalesce(p_code, ''))) <> g.join_code then return jsonb_build_object('error', 'OTHER_GYM'); end if;
  if (public._checkin_spot_live(g.gym_id)).gym_id is null then return jsonb_build_object('error', 'SPOT_OFF'); end if;
  roster := public._near_person(m);
  if roster.id is null then return jsonb_build_object('error', 'NOT_SURE'); end if;

  at_time := now() - make_interval(mins => p_minutes_ago);
  day := to_char((at_time at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  vid := roster.id || ':near:' || day;
  answer := jsonb_build_object('ok', true, 'gymName', g.name, 'day', day,
                               'planOk', public._checkin_plan_ok(g.gym_id, roster.id, day));

  -- The gym's row lock (the one crm_push and member_check_in take) just before the look and the write.
  select * into g from public.gyms where gym_id = g.gym_id for update;
  -- In that day already, however it was recorded; or a visit by location that the desk undid, which stays undone.
  if exists (select 1 from public.crm_records r
              where r.gym_id = g.gym_id and r.kind = 'visit'
                and ((not r.deleted and r.data->>'memberId' = roster.id and r.data->>'visitedOn' = day)
                     or (r.deleted and r.id = vid))) then
    return answer || jsonb_build_object('alreadyIn', true);
  end if;

  v := coalesce(g.crm_version, 0) + 1;
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (g.gym_id, 'visit', vid,
            jsonb_build_object('id', vid, 'gymId', g.gym_id::text, 'memberId', roster.id, 'visitedOn', day,
                               'checkedInAt', floor(extract(epoch from at_time) * 1000)::bigint, 'source', 'app', 'how', 'near'),
            v);
  update public.gyms set crm_version = v where gym_id = g.gym_id;
  update public.gym_members set last_seen = now() where member_id = m.member_id;
  return answer || jsonb_build_object('alreadyIn', false);
end $$;

-- ------------------------------------------------------------------ free days
-- 0025's _offer_give, word for word, with the one line marked 0208.
create or replace function public._offer_give(p_offer uuid, p_roster text, p_by uuid, p_by_name text, p_auto boolean,
                                              p_owner boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.gym_offers; om public.offer_members; g public.gyms; ms public.crm_records;
  today date := public._ist_today(); v_old date; v_new date; v bigint; line text;
begin
  select * into o from public.gym_offers where offer_id = p_offer;
  if o.offer_id is null then raise exception 'GONE'; end if;
  select * into g from public.gyms where gym_id = o.gym_id for update;
  select * into om from public.offer_members where offer_id = p_offer and roster_id = p_roster for update;
  if om.offer_id is null then raise exception 'GONE'; end if;
  if om.given_at is not null then
    return jsonb_build_object('ok', true, 'alreadyGiven', true, 'days', om.given_days,
      'oldEnd', to_char(om.old_end, 'YYYY-MM-DD'), 'newEnd', to_char(om.new_end, 'YYYY-MM-DD'),
      'membershipId', om.given_membership_id, 'version', g.crm_version);
  end if;
  if om.earned_at is null then raise exception 'NOT_EARNED'; end if;
  if om.undone_at is not null and not coalesce(p_owner, false) then raise exception 'TAKEN_BACK'; end if;
  -- 0208: days by location only never give by themselves; the desk or the owner looks at the number and taps Give.
  if p_auto and not coalesce(p_owner, false) and public._near_only_days(p_offer, p_roster) > 0 then raise exception 'BY_LOCATION'; end if;
  ms := public._offer_plan(o.gym_id, p_roster, today, false);
  if ms.id is null then raise exception 'NO_PLAN'; end if;
  v_old := public._iso_day(ms.data->>'endsOn');
  v_new := v_old + o.reward_days;
  line := '+' || o.reward_days || ' days (Reward - Workout offer): ' || to_char(v_old, 'YYYY-MM-DD') || ' -> ' || to_char(v_new, 'YYYY-MM-DD');
  v := coalesce(g.crm_version, 0) + 1;
  update public.crm_records
     set data = data || jsonb_build_object(
                  'endsOn', to_char(v_new, 'YYYY-MM-DD'),
                  'notes', case when coalesce(btrim(data->>'notes'), '') = '' then line else (data->>'notes') || E'\n' || line end,
                  'updatedAt', floor(extract(epoch from now()) * 1000)::bigint),
         version = v, updated_at = now()
   where gym_id = o.gym_id and kind = 'membership' and id = ms.id;
  update public.gyms set crm_version = v where gym_id = o.gym_id;
  update public.offer_members
     set given_at = now(), given_by = p_by, given_by_name = p_by_name, given_auto = p_auto,
         given_membership_id = ms.id, given_days = o.reward_days, old_end = v_old, new_end = v_new,
         undone_at = null, undone_by_name = null
   where offer_id = p_offer and roster_id = p_roster;
  insert into public.offer_log(gym_id, offer_id, roster_id, event, by_staff, by_name, detail)
    values (o.gym_id, p_offer, p_roster, 'given', p_by, p_by_name,
            jsonb_build_object('days', o.reward_days, 'membershipId', ms.id, 'oldEnd', v_old, 'newEnd', v_new, 'auto', p_auto));
  return jsonb_build_object('ok', true, 'alreadyGiven', false, 'days', o.reward_days,
    'oldEnd', to_char(v_old, 'YYYY-MM-DD'), 'newEnd', to_char(v_new, 'YYYY-MM-DD'),
    'membershipId', ms.id, 'version', v);
end $$;

-- 0025's owner_offers, word for word, with one more key: 'byLocation'.
create or replace function public.owner_offers(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); today date := public._ist_today(); offers jsonb; members jsonb;
begin
  perform public._offer_tidy(g);
  select coalesce(jsonb_agg(public._offer_json(o) || jsonb_build_object(
           'joined', (select count(*) from public.offer_members m where m.offer_id = o.offer_id),
           'inNow', (select count(*) from public.offer_members m where m.offer_id = o.offer_id and m.left_at is null
                       and m.earned_at is null and m.window_ends_on >= today),
           'ready', (select count(*) from public.offer_members m where m.offer_id = o.offer_id and m.earned_at is not null
                       and m.given_at is null and m.undone_at is null),
           'given', (select count(*) from public.offer_members m where m.offer_id = o.offer_id and m.given_at is not null))
           order by o.created_at desc), '[]'::jsonb)
    into offers
    from public.gym_offers o
   where o.offer_id in (select x.offer_id from public.gym_offers x where x.gym_id = g order by x.created_at desc limit 10);

  select coalesce(jsonb_agg(jsonb_build_object(
           'offerId', m.offer_id, 'rosterId', m.roster_id,
           'joinedOn', to_char(m.joined_on, 'YYYY-MM-DD'), 'windowEndsOn', to_char(m.window_ends_on, 'YYYY-MM-DD'),
           'counted', (select count(*) from public.offer_days d where d.offer_id = m.offer_id and d.roster_id = m.roster_id),
           'deskDays', (select count(*) from public.offer_days d where d.offer_id = m.offer_id and d.roster_id = m.roster_id and d.source <> 'app'),
           'appDays', (select count(*) from public.offer_days d where d.offer_id = m.offer_id and d.roster_id = m.roster_id and d.source = 'app'),
           'byLocation', public._near_only_days(m.offer_id, m.roster_id),  -- 0208
           'left', m.left_at is not null, 'earnedAt', m.earned_at,
           'givenAt', m.given_at, 'givenAuto', m.given_auto, 'givenByName', m.given_by_name, 'givenDays', m.given_days,
           'oldEnd', to_char(m.old_end, 'YYYY-MM-DD'), 'newEnd', to_char(m.new_end, 'YYYY-MM-DD'),
           'undoneAt', m.undone_at, 'undoneByName', m.undone_by_name)
           order by m.offer_id, m.joined_at), '[]'::jsonb)
    into members
    from public.offer_members m
   where m.gym_id = g
     and m.offer_id in (select offer_id from public.gym_offers where gym_id = g order by created_at desc limit 10);

  return jsonb_build_object('offers', offers, 'members', members, 'today', to_char(today, 'YYYY-MM-DD'));
end $$;

-- ------------------------------------------------------------------ rights
-- _offer_give and owner_offers keep the rights of 0025.
revoke all on function public.owner_checkin_spot(text)                                                         from public;
revoke all on function public.owner_save_checkin_spot(text, double precision, double precision, int, text)     from public;
revoke all on function public.owner_set_checkin_spot_on(text, boolean)                                         from public;
revoke all on function public.member_checkin_spots(text)                                                       from public;
revoke all on function public.member_check_in_near(text, text, int)                                            from public;
grant execute on function public.owner_checkin_spot(text)                                                      to anon, authenticated;
grant execute on function public.owner_save_checkin_spot(text, double precision, double precision, int, text)  to anon, authenticated;
grant execute on function public.owner_set_checkin_spot_on(text, boolean)                                      to anon, authenticated;
grant execute on function public.member_checkin_spots(text)                                                    to anon, authenticated;
grant execute on function public.member_check_in_near(text, text, int)                                         to anon, authenticated;

notify pgrst, 'reload schema';
