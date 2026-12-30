-- R-1424 test (0235): "Skip this step" for check-in by location is one more hand tick that the gym's server keeps.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).

create or replace function pg_temp.t235_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; gb uuid; s_desk uuid;
  ka text := 't235-owner-key-a'; kb text := 't235-owner-key-b'; kd text := 't235-desk-session';
  r jsonb; e text;
  fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code) values ('T235 Gym', 'T235AA') returning gym_id into ga;
  insert into public.gyms(name, join_code) values ('T235 Other', 'T235BB') returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(ka)), (gb, public._hash_key(kb));
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Desk', '9000023502', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_desk, public._hash_key(kd));

  -- 1. A new gym: no tick, and the server says that it can keep this one.
  r := public.owner_setup_state(ka);
  checks := checks + 1; fails := fails || pg_temp.t235_is('1none', r->>'ticked', '[]');
  checks := checks + 1; fails := fails || pg_temp.t235_is('1mark', r->>'locationTick', 'true');

  -- 2. Skipped: kept, beside another tick, and an unknown name is still dropped.
  r := public.owner_save_setup_state(ka, '{"ticked": ["location", "staff", "phone"]}');
  checks := checks + 1; fails := fails || pg_temp.t235_is('2saved', r->>'ticked', '["location", "staff"]');
  checks := checks + 1; fails := fails || pg_temp.t235_is('2mark', r->>'locationTick', 'true');
  checks := checks + 1; fails := fails || pg_temp.t235_is('2read', public.owner_setup_state(ka)->>'ticked', '["location", "staff"]');

  -- 3. The mark is never stored, and a panel cannot switch it off.
  r := public.owner_save_setup_state(ka, '{"locationTick": false}');
  checks := checks + 1; fails := fails || pg_temp.t235_is('3mark', r->>'locationTick', 'true');
  checks := checks + 1; fails := fails || pg_temp.t235_is('3not stored', (select (setup_state ? 'locationTick')::text from public.gyms where gym_id = ga), 'false');

  -- 4. An older panel on another device sends only what it knows: the tick stays.
  r := public.owner_save_setup_state(ka, '{"ticked": ["brand"]}');
  checks := checks + 1; fails := fails || pg_temp.t235_is('4stays', r->>'ticked', '["brand", "location", "staff"]');

  -- 5. Another gym sees nothing of it; the front desk reads, but cannot save.
  checks := checks + 1; fails := fails || pg_temp.t235_is('5other', public.owner_setup_state(kb)->>'ticked', '[]');
  e := '';
  begin
    perform public.owner_save_setup_state(kd, '{"ticked": ["location"]}');
  exception when others then e := sqlerrm;
  end;
  checks := checks + 1; fails := fails || pg_temp.t235_is('5desk', e, 'OWNER_ONLY');

  -- 6. The rights are as before: the two calls are open to the app's key, the helper is not.
  checks := checks + 1; fails := fails || pg_temp.t235_is('6rights',
    has_function_privilege('anon', 'public.owner_setup_state(text)', 'execute')::text || has_function_privilege('anon', 'public.owner_save_setup_state(text, jsonb)', 'execute')::text
      || has_function_privilege('anon', 'public._setup_state_json(jsonb)', 'execute')::text, 'truetruefalse');

  if fails = '' then
    raise exception 'RESULT PASS (% checks)', checks;
  else
    raise exception 'RESULT FAIL:%', fails;
  end if;
end $$;
