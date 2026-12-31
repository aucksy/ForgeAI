-- 0225: names and shared workouts only for a verified person. ALWAYS ends in an error: "RESULT PASS (n checks)" or "RESULT FAIL: ...".
create or replace function pg_temp.t225_run(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.t225_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end $$;
create or replace function pg_temp.t225_names(j jsonb) returns text language sql as $$
  select coalesce(string_agg((e->>'rank') || (e->>'name'), ',' order by n), 'none') from jsonb_array_elements(j) with ordinality x(e, n) $$;
do $$
declare
  g uuid; a uuid; b uuid; s uuid; w uuid; l uuid; id text; r jsonb; fails text := ''; checks int := 0;
  today text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T225 Gym', 'T225GY', 1) returning gym_id into g;
  -- Asha and Bina are verified. The stranger joined with the poster and logged; the watcher joined and logged nothing. The gym's list holds Lata.
  insert into public.gym_members(gym_id, name, key_hash, phone_checked_at) values (g, 'Asha Rao', public._hash_key('t225-asha'), now()) returning member_id into a;
  insert into public.gym_members(gym_id, name, key_hash, phone_checked_at) values (g, 'Bina Shah', public._hash_key('t225-bina'), now()) returning member_id into b;
  insert into public.gym_members(gym_id, name, phone, checkin_phone, key_hash) values (g, 'Some Stranger', '9876522501', '9876522501', public._hash_key('t225-stranger')) returning member_id into s;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Only Watches', public._hash_key('t225-watcher')) returning member_id into w;
  insert into public.gym_members(gym_id, name, key_hash, roster_id) values (g, 'Lata Pal', public._hash_key('t225-lata'), 'p-lata') returning member_id into l;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values
    (g, a, today::date, 3, 300), (g, b, today::date, 2, 200), (g, s, today::date, 1, 100);
  insert into public.gym_member_board(gym_id, member_id, show_name) values (g, a, true), (g, b, true), (g, s, true);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Two', 'workouts', 1, today::date, today::date + 6, 0);
  perform public.member_mate_share('t225-asha', jsonb_build_object('workouts', jsonb_build_array(
    jsonb_build_object('id', 'w1', 'd', today, 'name', 'Push', 'min', 50, 'kg', 300, 'ex', '[]'::jsonb))));
  select share_id::text into id from public.gym_mate_profiles where member_id = a;

  -- 1. A verified member: all as before.
  r := public.member_board('t225-bina');
  checks := checks + 1; fails := fails || pg_temp.t225_is('1top', pg_temp.t225_names(r->'workouts'->'top'), '1Asha R.,2Bina S.,3Some S.');
  checks := checks + 1; fails := fails || pg_temp.t225_is('1kg', pg_temp.t225_names(r->'kg'->'top'), '1Asha R.,2Bina S.,3Some S.');
  checks := checks + 1; fails := fails || pg_temp.t225_is('1me', r->'workouts'->'me'->>'rank', '2');
  checks := checks + 1; fails := fails || pg_temp.t225_is('1mates', public.member_mate_board('t225-bina')->'workouts'->0->>'profile', id);
  checks := checks + 1; fails := fails || pg_temp.t225_is('1profile', public.member_mate_profile('t225-bina', id::uuid)->>'name', 'Asha R.');
  -- 2. On the gym's list, no WhatsApp check: also as before.
  checks := checks + 1; fails := fails || pg_temp.t225_is('2top', pg_temp.t225_names(public.member_board('t225-lata')->'workouts'->'top'), '1Asha R.,2Bina S.,3Some S.');
  checks := checks + 1; fails := fails || pg_temp.t225_is('2profile', public.member_mate_profile('t225-lata', id::uuid)->>'name', 'Asha R.');
  -- 3. The stranger who logs: the own row, the own place, the own challenge number; no other person.
  r := public.member_board('t225-stranger');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3top', pg_temp.t225_names(r->'workouts'->'top'), '3Some S.');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3kg', pg_temp.t225_names(r->'kg'->'top'), '3Some S.');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3mine', r->'workouts'->'top'->0->>'me', 'true');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3me', (r->'workouts'->'me'->>'rank') || ' ' || trim_scale((r->'workouts'->'me'->>'value')::numeric)::text, '3 1');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3challenge', r->'challenge'->>'hit', 'true');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3shape', (r->>'ok') || (r->>'gymName') || (r->>'members'), 'trueT225 Gym3');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3noname', (r::text ~ 'Asha|Bina')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3mates', public.member_mate_board('t225-stranger')::jsonb::text, '{"kg": [], "ok": true, "workouts": []}');
  checks := checks + 1; fails := fails || pg_temp.t225_is('3profile', pg_temp.t225_run(format('select public.member_mate_profile(%L, %L)', 't225-stranger', id)), 'NOT_SHARED');
  -- 4. The one who only looks: empty lists, no number.
  r := public.member_board('t225-watcher');
  checks := checks + 1; fails := fails || pg_temp.t225_is('4top', (r->'workouts'->'top')::text || (r->'kg'->'top')::text || (r->'workouts'->'me')::text, '[][]null');
  -- 5. A stranger may still share and stop sharing; nothing is lost when they verify, and then all opens at once.
  checks := checks + 1; fails := fails || pg_temp.t225_is('5share', public.member_mate_share('t225-stranger', '{"workouts":[]}')->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t225_is('5stop', public.member_mate_stop('t225-stranger')->>'removed', 'true');
  update public.gym_members set phone_checked_at = now() where member_id = s;
  checks := checks + 1; fails := fails || pg_temp.t225_is('5opens', pg_temp.t225_names(public.member_board('t225-stranger')->'workouts'->'top'), '1Asha R.,2Bina S.,3Some S.');
  checks := checks + 1; fails := fails || pg_temp.t225_is('5profile', public.member_mate_profile('t225-stranger', id::uuid)->>'name', 'Asha R.');
  -- 6. After leaving: refused as before.
  update public.gym_members set left_at = now() where member_id = b;
  checks := checks + 1; fails := fails || pg_temp.t225_is('6left', pg_temp.t225_run('select public.member_mate_board(''t225-bina'')'), 'BAD_KEY');
  -- The way the app does it: the server also changes the key, so the old key opens nothing at all.
  update public.gym_members set left_at = null where member_id = b;
  perform public.member_leave('t225-bina');
  checks := checks + 1; fails := fails || pg_temp.t225_is('6leftboard', pg_temp.t225_run('select public.member_board(''t225-bina'')'), 'BAD_KEY');
  checks := checks + 1; fails := fails || pg_temp.t225_is('6leftprofile', pg_temp.t225_run(format('select public.member_mate_profile(%L, %L)', 't225-bina', id)), 'BAD_KEY');
  -- 7. The two helpers are not callable from outside; the three doors still are.
  checks := checks + 1; fails := fails || pg_temp.t225_is('7grants', (select coalesce(string_agg(has_function_privilege('anon', p.oid, 'execute')::text || has_function_privilege('authenticated', p.oid, 'execute')::text, ','), 'none')
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_sees_gym_mates', '_board_for')), 'falsefalse,falsefalse');
  checks := checks + 1; fails := fails || pg_temp.t225_is('7doors', (has_function_privilege('anon', 'public.member_board(text)', 'execute')
    and has_function_privilege('anon', 'public.member_mate_board(text)', 'execute') and has_function_privilege('anon', 'public.member_mate_profile(text, uuid)', 'execute'))::text, 'true');
  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
