-- R-999 test (0154): no list of a gym's plans is cut silently. Runs in CI after every migration
-- (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0154 it fails: the page list stops at 12, the join list at 40, the renew list takes any 40. Fake numbers only.

create or replace function pg_temp.t154_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  g15 uuid; g150 uuid;
  ka text := 't154-member-a';
  fails text := ''; checks int := 0; r jsonb;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T154 Small', 'T154GA', 1) returning gym_id into g15;
  insert into public.gyms(name, join_code, crm_version) values ('T154 Big', 'T154GB', 1) returning gym_id into g150;
  -- 15 plans, sortOrder 15 down to 1 (so the gym's order is plan 15 first), each 1,000 rupees + its number.
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g15, 'plan', 'a' || lpad(i::text, 3, '0'),
           jsonb_build_object('name', 'Plan ' || i, 'durationUnit', 'month', 'durationCount', 1, 'priceP', 100000 + i * 100,
                              'active', true, 'sortOrder', 16 - i), 1
      from generate_series(1, 15) i;
  -- 150 plans in the big gym; sortOrder runs backwards so "any 100" and "the first 100" differ.
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g150, 'plan', 'b' || lpad(i::text, 3, '0'),
           jsonb_build_object('name', 'Plan ' || lpad(i::text, 3, '0'), 'durationUnit', 'month', 'durationCount', 1,
                              'priceP', 100000 + i * 100, 'active', true, 'sortOrder', 151 - i), 1
      from generate_series(1, 150) i;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g150, 'member', 'm-asha', '{"fullName":"Asha Verma","phone":"+919000154001"}', 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at) values
    (g150, 'Asha', '+919000154001', public._hash_key(ka), now());

  -- 1-2: 15 plans -> the page and the join form get all 15 (the page stopped at 12), in the gym's order.
  checks := checks + 1; fails := fails || pg_temp.t154_is('1page15', jsonb_array_length(public._gym_page_plans(g15))::text, '15');
  checks := checks + 1; fails := fails || pg_temp.t154_is('2join15', jsonb_array_length(public._self_join_plans(g15))::text, '15');
  checks := checks + 1; fails := fails || pg_temp.t154_is('3order', public._gym_page_plans(g15)->0->>'id', 'a015');

  -- 4-6: 150 plans -> page and join get 101 (100 shown + "there are more"), the first ones in the gym's order.
  checks := checks + 1; fails := fails || pg_temp.t154_is('4page150', jsonb_array_length(public._gym_page_plans(g150))::text, '101');
  checks := checks + 1; fails := fails || pg_temp.t154_is('5join150', jsonb_array_length(public._self_join_plans(g150))::text, '101');
  checks := checks + 1; fails := fails || pg_temp.t154_is('6first', public._self_join_plans(g150)->0->>'id', 'b150');

  -- 7-9: the renew list: 100, the FIRST 100 in the gym's order (b150 .. b051), prices kept (0149).
  r := public.member_plan_requests(ka);
  checks := checks + 1; fails := fails || pg_temp.t154_is('7renew100', jsonb_array_length(r->'plans')::text, '100');
  checks := checks + 1; fails := fails || pg_temp.t154_is('8renewEnds',
    (r->'plans'->0->>'id') || '..' || (r->'plans'->99->>'id'), 'b150..b051');
  checks := checks + 1; fails := fails || pg_temp.t154_is('9price', r->'plans'->0->>'priceP', '115000');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
