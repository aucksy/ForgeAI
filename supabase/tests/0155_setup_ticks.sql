-- R-1000 test (0155): "Set up your gym" ticks kept with the gym. The owner saves and reads back; a later save adds and
-- never removes a tick; an unknown step name is dropped; another gym's key sees only its own; a desk key reads but
-- cannot save; a bad key is refused; a field sent with no time never changes the kept value (a fresh browser); an older
-- time does not undo a newer one; a time from the future counts as now; link shared only turns on.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).

create or replace function pg_temp.t155_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; gb uuid; s_owner uuid; s_desk uuid;
  ka text := 't155-owner-key-a'; kb text := 't155-owner-key-b'; kop text := 't155-owner-session'; kd text := 't155-desk-session';
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  r jsonb; e text;
  fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code) values ('T155 Gym', 'T155AA') returning gym_id into ga;
  insert into public.gyms(name, join_code) values ('T155 Other', 'T155BB') returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(ka)), (gb, public._hash_key(kb));
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner', '9000015501', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Desk', '9000015502', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_desk, public._hash_key(kd));

  -- 1. A new gym: nothing set.
  r := public.owner_setup_state(ka);
  checks := checks + 1; fails := fails || pg_temp.t155_is('1empty', (r - 'locationTick')::text,
    '{"hidden": false, "ticked": [], "hiddenAt": 0, "linkShared": false, "pageNotNow": false, "pageNotNowAt": 0}');

  -- 2. The owner (an owner session) ticks staff and the poster; an unknown name is dropped.
  r := public.owner_save_setup_state(kop, '{"ticked": ["staff", "poster", "members", "drop table"]}');
  checks := checks + 1; fails := fails || pg_temp.t155_is('2saved', r->>'ticked', '["poster", "staff"]');
  checks := checks + 1; fails := fails || pg_temp.t155_is('2read', public.owner_setup_state(ka)->>'ticked', '["poster", "staff"]');

  -- 3. Another device sends only brand: brand is added, staff and the poster stay (never removed).
  r := public.owner_save_setup_state(ka, '{"ticked": ["brand"]}');
  checks := checks + 1; fails := fails || pg_temp.t155_is('3union', r->>'ticked', '["brand", "poster", "staff"]');

  -- 4. The other gym's key sees only its own (nothing).
  checks := checks + 1; fails := fails || pg_temp.t155_is('4other', public.owner_setup_state(kb)->>'ticked', '[]');

  -- 5. A desk session reads, but cannot save (OWNER_ONLY).
  checks := checks + 1; fails := fails || pg_temp.t155_is('5deskread', public.owner_setup_state(kd)->>'ticked', '["brand", "poster", "staff"]');
  e := '';
  begin
    perform public.owner_save_setup_state(kd, '{"ticked": ["timings"]}');
  exception when others then e := sqlerrm;
  end;
  checks := checks + 1; fails := fails || pg_temp.t155_is('5desksave', e, 'OWNER_ONLY');

  -- 6. A bad key is refused.
  e := '';
  begin
    perform public.owner_setup_state('t155-nobody');
  exception when others then e := sqlerrm;
  end;
  checks := checks + 1; fails := fails || pg_temp.t155_is('6badkey', e, 'BAD_KEY');

  -- 7. "Move this list down" with a time: kept. A fresh browser's "false" with NO time changes nothing (G2 A5).
  r := public.owner_save_setup_state(ka, jsonb_build_object('hidden', true, 'hiddenAt', now_ms - 60000));
  checks := checks + 1; fails := fails || pg_temp.t155_is('7hidden', r->>'hidden', 'true');
  r := public.owner_save_setup_state(ka, '{"hidden": false, "pageNotNow": false}');
  checks := checks + 1; fails := fails || pg_temp.t155_is('7notime', r->>'hidden', 'true');

  -- 8. An OLDER time does not undo it; a newer one does.
  r := public.owner_save_setup_state(ka, jsonb_build_object('hidden', false, 'hiddenAt', now_ms - 120000));
  checks := checks + 1; fails := fails || pg_temp.t155_is('8older', r->>'hidden', 'true');
  r := public.owner_save_setup_state(ka, jsonb_build_object('hidden', false, 'hiddenAt', now_ms - 1000));
  checks := checks + 1; fails := fails || pg_temp.t155_is('8newer', r->>'hidden', 'false');

  -- 9. A time from the future (a clock running ahead) counts as now: a later real change still wins.
  r := public.owner_save_setup_state(ka, jsonb_build_object('pageNotNow', true, 'pageNotNowAt', now_ms + 86400000));
  checks := checks + 1; fails := fails || pg_temp.t155_is('9capped', ((r->>'pageNotNowAt')::bigint <= now_ms + 60000)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t155_is('9kept', r->>'pageNotNow', 'true');
  -- The two fields have their own times: the page choice did not move "hidden".
  checks := checks + 1; fails := fails || pg_temp.t155_is('9apart', r->>'hidden', 'false');

  -- 10. Link shared only turns on.
  r := public.owner_save_setup_state(ka, '{"linkShared": true}');
  checks := checks + 1; fails := fails || pg_temp.t155_is('10on', r->>'linkShared', 'true');
  r := public.owner_save_setup_state(ka, '{"linkShared": false}');
  checks := checks + 1; fails := fails || pg_temp.t155_is('10stays', r->>'linkShared', 'true');

  -- 11. Not a JSON object: nothing changes.
  r := public.owner_save_setup_state(ka, '[1, 2]');
  checks := checks + 1; fails := fails || pg_temp.t155_is('11odd', r->>'ticked', '["brand", "poster", "staff"]');

  -- 12. Only the owner's functions are open to the app's key; the shape helper is not.
  checks := checks + 1; fails := fails || pg_temp.t155_is('12helper',
    has_function_privilege('anon', 'public._setup_state_json(jsonb)', 'execute')::text, 'false');

  if fails = '' then
    raise exception 'RESULT PASS (% checks)', checks;
  else
    raise exception 'RESULT FAIL:%', fails;
  end if;
end $$;
