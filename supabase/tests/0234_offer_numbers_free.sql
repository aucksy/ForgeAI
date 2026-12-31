-- R-1422 (F662) test (0234): the owner sets the workout offer as the gym wants: 2 to 60 workouts, 2 to 90 days, 1 to 30
-- extra days. Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so nothing stays:
-- "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
create or replace function pg_temp.t234_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
create or replace function pg_temp.t234_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
-- The answer to a new offer with these numbers; a started one is stopped at once, so the next can start.
create or replace function pg_temp.t234_start(p_w int, p_wd int, p_rd int) returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.owner_save_offer('t234-owner', jsonb_build_object('title', 'T', 'workouts', p_w, 'windowDays', p_wd,
         'rewardDays', p_rd, 'joinUntil', to_char(public._ist_today() + 30, 'YYYY-MM-DD')));
  perform public.owner_stop_offer('t234-owner', (r->>'id')::uuid);
  return (r->>'workouts') || '/' || (r->>'windowDays') || '/' || (r->>'rewardDays');
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  g uuid; s uuid; o uuid; fails text := ''; checks int := 0; r jsonb; k record; days jsonb;
  td date := public._ist_today(); ends date := public._ist_today() + 40;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T234 Gym', 'T234GA', 1) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Olga Owner', '9876523401', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t234-owner'));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Dina Desk', '9876523402', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t234-desk'));

  -- 1. The numbers that are taken: those of the reel, both ends, and the start numbers of the form.
  for k in select * from (values (20, 60, 10), (60, 90, 30), (2, 2, 1), (10, 30, 3), (30, 30, 8)) v(w, wd, rd) loop
    checks := checks + 1;
    fails := fails || pg_temp.t234_is('1 taken', pg_temp.t234_start(k.w, k.wd, k.rd), k.w || '/' || k.wd || '/' || k.rd);
  end loop;

  -- 2. The slips that are refused, and nothing is saved.
  for k in select * from (values (1, 30, 3), (61, 90, 3), (2, 1, 3), (10, 91, 3), (10, 30, 0), (10, 30, 31), (20, 14, 3), (180, 180, 3), (10, 30, 100)) v(w, wd, rd) loop
    checks := checks + 1;
    fails := fails || pg_temp.t234_is('2 refused ' || k.w || '/' || k.wd || '/' || k.rd, pg_temp.t234_start(k.w, k.wd, k.rd), 'INVALID');
  end loop;
  checks := checks + 1;
  fails := fails || pg_temp.t234_is('2 none saved', (select count(*)::text from public.gym_offers where gym_id = g), '5');
  -- The table itself refuses them too.
  checks := checks + 3;
  fails := fails || case when pg_temp.t234_try(format('insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until, stopped_at) values (%L, ''T'', 61, 90, 3, %L, %L, now())', g, td, td)) like '%gym_offers_workouts_check%' then '' else ' 2 table workouts' end;
  fails := fails || case when pg_temp.t234_try(format('insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until, stopped_at) values (%L, ''T'', 10, 91, 3, %L, %L, now())', g, td, td)) like '%gym_offers_window_days_check%' then '' else ' 2 table days' end;
  fails := fails || case when pg_temp.t234_try(format('insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until, stopped_at) values (%L, ''T'', 10, 30, 31, %L, %L, now())', g, td, td)) like '%gym_offers_reward_days_check%' then '' else ' 2 table reward' end;
  -- The desk still cannot start one.
  checks := checks + 1;
  fails := fails || pg_temp.t234_is('2 desk', pg_temp.t234_try('select public.owner_save_offer(''t234-desk'', ''{"title":"T","workouts":20,"windowDays":60,"rewardDays":10}'')'), 'OWNER_ONLY');

  -- 3. A running offer keeps its numbers: a change moves only how the days are given and the last day to join.
  r := public.owner_save_offer('t234-owner', jsonb_build_object('title', 'Old', 'workouts', 10, 'windowDays', 30, 'rewardDays', 3,
         'joinUntil', to_char(td + 30, 'YYYY-MM-DD')));
  o := (r->>'id')::uuid;
  r := public.owner_save_offer('t234-owner', jsonb_build_object('id', o, 'autoGive', true, 'workouts', 20, 'windowDays', 60, 'rewardDays', 10));
  checks := checks + 1;
  fails := fails || pg_temp.t234_is('3 keeps', (r->>'workouts') || '/' || (r->>'windowDays') || '/' || (r->>'rewardDays') || '/' || (r->>'autoGive'), '10/30/3/true');
  perform public.owner_stop_offer('t234-owner', o);

  -- 4. The biggest offer to its end: 60 workouts in 90 days, given by itself, 30 days on the plan, once.
  insert into public.gym_members(gym_id, name, phone, checkin_phone, key_hash, phone_checked_at)
    values (g, 'Asha', null, '+919829023401', public._hash_key('t234-asha'), now());
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'm-asha', '{"fullName":"Asha Verma","phone":"98290 23401","archived":false,"createdAt":1}', 1),
    (g, 'membership', 'ms-a', jsonb_build_object('memberId', 'm-asha', 'planName', 'Yearly', 'startsOn', to_char(td - 100, 'YYYY-MM-DD'),
       'endsOn', to_char(ends, 'YYYY-MM-DD'), 'cancelled', false, 'notes', null), 1);
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'visit', 'v' || i, jsonb_build_object('memberId', 'm-asha', 'visitedOn', to_char(td - i, 'YYYY-MM-DD'), 'source', 'desk'), 1
      from generate_series(0, 89) i;
  r := public.owner_save_offer('t234-owner', jsonb_build_object('title', 'Train 60 times in 90 days, get 30 extra days', 'workouts', 60,
         'windowDays', 90, 'rewardDays', 30, 'joinUntil', to_char(td + 30, 'YYYY-MM-DD'), 'autoGive', true));
  o := (r->>'id')::uuid;
  r := public.member_join_offer('t234-asha', o, 'offer-consent-v1');
  checks := checks + 1;
  fails := fails || pg_temp.t234_is('4 window', (select (window_ends_on - joined_on)::text from public.offer_members where offer_id = o), '89');
  update public.offer_members set joined_on = td - 89, window_ends_on = td where offer_id = o;
  -- 59 workouts: not there yet, and the plan is as before.
  select jsonb_agg(to_char(td - i, 'YYYY-MM-DD')) into days from generate_series(1, 59) i;
  r := public.member_offer_days('t234-asha', o, days);
  checks := checks + 1;
  fails := fails || pg_temp.t234_is('4 at 59', (r->'me'->>'counted') || ':' || (r->'me'->>'earned') || ':' || (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-a'), '59:false:' || to_char(ends, 'YYYY-MM-DD'));
  -- The 60th: 30 days, given by itself, and the same dates again give nothing more.
  select jsonb_agg(to_char(td - i, 'YYYY-MM-DD')) into days from generate_series(0, 59) i;
  r := public.member_offer_days('t234-asha', o, days);
  r := public.member_offer_days('t234-asha', o, days);
  checks := checks + 2;
  fails := fails || pg_temp.t234_is('4 given', (r->'me'->>'given') || ':' || (r->'me'->>'givenDays') || ':' || (r->'me'->>'newEnd'), 'true:30:' || to_char(ends + 30, 'YYYY-MM-DD'));
  fails := fails || pg_temp.t234_is('4 plan line', (select data->>'notes' from public.crm_records where gym_id = g and id = 'ms-a'),
    '+30 days (Reward - Workout offer): ' || to_char(ends, 'YYYY-MM-DD') || ' -> ' || to_char(ends + 30, 'YYYY-MM-DD'));

  perform public.owner_stop_offer('t234-owner', o);

  -- 5. The owner's own example, given BY ITSELF: 20 workouts in 60 days, 10 extra days. Bilal has the desk or the QR poster on
  -- each day; Chand came one time by location only (F221), so his days wait for one tap of the desk.
  insert into public.gym_members(gym_id, name, phone, checkin_phone, key_hash, phone_checked_at) values
    (g, 'Bilal', null, '+919829023402', public._hash_key('t234-bilal'), now()),
    (g, 'Chand', null, '+919829023403', public._hash_key('t234-chand'), now());
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'm-bilal', '{"fullName":"Bilal Khan","phone":"98290 23402","archived":false,"createdAt":2}', 1),
    (g, 'member', 'm-chand', '{"fullName":"Chand Rao","phone":"98290 23403","archived":false,"createdAt":3}', 1);
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'membership', 'ms-' || x, jsonb_build_object('memberId', 'm-' || x, 'planName', 'Yearly', 'startsOn', to_char(td - 100, 'YYYY-MM-DD'),
       'endsOn', to_char(ends, 'YYYY-MM-DD'), 'cancelled', false, 'notes', null), 1 from unnest(array['bilal', 'chand']) x;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'visit', 'm-' || x || case when x = 'chand' and i = 7 then ':near:' else ':' end || to_char(td - i, 'YYYY-MM-DD'),
       jsonb_build_object('memberId', 'm-' || x, 'visitedOn', to_char(td - i, 'YYYY-MM-DD'), 'source', case when i % 2 = 1 then 'app' else 'desk' end)
         || case when x = 'chand' and i = 7 then '{"how":"near"}'::jsonb else '{}'::jsonb end, 1
      from unnest(array['bilal', 'chand']) x, generate_series(0, 19) i;
  r := public.owner_save_offer('t234-owner', jsonb_build_object('title', 'Train 20 times in 60 days, get 10 extra days', 'workouts', 20,
         'windowDays', 60, 'rewardDays', 10, 'joinUntil', to_char(td + 30, 'YYYY-MM-DD'), 'autoGive', true));
  o := (r->>'id')::uuid;
  perform public.member_join_offer('t234-bilal', o, 'offer-consent-v1');
  perform public.member_join_offer('t234-chand', o, 'offer-consent-v1');
  update public.offer_members set joined_on = td - 30, window_ends_on = td + 29 where offer_id = o;
  -- 19 workouts: nothing yet.
  select jsonb_agg(to_char(td - i, 'YYYY-MM-DD')) into days from generate_series(1, 19) i;
  r := public.member_offer_days('t234-bilal', o, days);
  checks := checks + 1;
  fails := fails || pg_temp.t234_is('5 at 19', (r->'me'->>'counted') || ':' || (r->'me'->>'given'), '19:false');
  -- The 20th: 10 days on the plan, nobody taps.
  select jsonb_agg(to_char(td - i, 'YYYY-MM-DD')) into days from generate_series(0, 19) i;
  r := public.member_offer_days('t234-bilal', o, days);
  checks := checks + 2;
  fails := fails || pg_temp.t234_is('5 by itself', (r->'me'->>'given') || ':' || (r->'me'->>'givenAuto') || ':' || (r->'me'->>'givenDays') || ':' || (r->'me'->>'newEnd'), 'true:true:10:' || to_char(ends + 10, 'YYYY-MM-DD'));
  fails := fails || pg_temp.t234_is('5 plan', (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-bilal'), to_char(ends + 10, 'YYYY-MM-DD'));
  -- Chand: all 20 count, one by location only. He waits; one tap of the desk gives the same 10 days.
  r := public.member_offer_days('t234-chand', o, days);
  r := public.member_offers('t234-chand');
  checks := checks + 2;
  fails := fails || pg_temp.t234_is('5 location waits', (r->'me'->>'counted') || ':' || (r->'me'->>'earned') || ':' || (r->'me'->>'given'), '20:true:false');
  r := public.staff_give_reward('t234-desk', o, 'm-chand');
  fails := fails || pg_temp.t234_is('5 one tap', (r->>'days') || ':' || (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-chand'), '10:' || to_char(ends + 10, 'YYYY-MM-DD'));

  -- 6. Who may call it is as before.
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.owner_save_offer(text, jsonb)', 'execute') then fails := fails || ' 6 grant'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
