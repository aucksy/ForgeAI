-- R-630 G5 code review (29 Nov 2026): the under-18 gym delete (0112) removes everything the member's app sent to the
-- gym, and only that member's. Runs in CI after every migration (scripts/ci/db_checks.sh) and can be pasted into the
-- SQL Editor. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).

create or replace function pg_temp.t112_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; m1 uuid; m2 uuid; k1 text := 't112-member-1'; k2 text := 't112-member-2';
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.gyms(name, join_code) values ('T112 Gym', 'T112GY') returning gym_id into ga;
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'One', public._hash_key(k1)) returning member_id into m1;
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'Two', public._hash_key(k2)) returning member_id into m2;
  insert into public.gym_exercise_starts(gym_id, member_id, day, hour, ex) values
    (ga, m1, current_date, 7, 'bench_press'), (ga, m2, current_date, 7, 'bench_press');
  insert into public.trainer_questions(gym_id, member_id, question) values (ga, m1, 'How many sets?'), (ga, m2, 'Rest time?');
  insert into public.gym_mate_profiles(gym_id, member_id, bio) values (ga, m1, 'Hi'), (ga, m2, 'Hello');
  insert into public.gym_mate_workouts(gym_id, member_id, workout_id, day, name, minutes, kg, exercises) values
    (ga, m1, 'w1', current_date, 'Push', 45, 1200, '[]'::jsonb), (ga, m2, 'w1', current_date, 'Pull', 50, 900, '[]'::jsonb);

  -- 1. The delete, by the member's own key, as the app calls it (not signed in).
  set local role anon;
  perform public.gym_member_under18_delete(k1);
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 2. Everything the app sent for member 1 is gone.
  fails := fails || pg_temp.t112_is('2 machine use', (select count(*)::text from public.gym_exercise_starts where member_id = m1), '0');
  fails := fails || pg_temp.t112_is('2 trainer questions', (select count(*)::text from public.trainer_questions where member_id = m1), '0');
  fails := fails || pg_temp.t112_is('2 mate profile', (select count(*)::text from public.gym_mate_profiles where member_id = m1), '0');
  fails := fails || pg_temp.t112_is('2 mate workouts', (select count(*)::text from public.gym_mate_workouts where member_id = m1), '0');
  checks := checks + 4;

  -- 3. The gym's own member record stays, and member 2 is untouched.
  fails := fails || pg_temp.t112_is('3 gym record kept', (select count(*)::text from public.gym_members where member_id = m1), '1');
  fails := fails || pg_temp.t112_is('3 other machine use', (select count(*)::text from public.gym_exercise_starts where member_id = m2), '1');
  fails := fails || pg_temp.t112_is('3 other questions', (select count(*)::text from public.trainer_questions where member_id = m2), '1');
  fails := fails || pg_temp.t112_is('3 other mate profile', (select count(*)::text from public.gym_mate_profiles where member_id = m2), '1');
  fails := fails || pg_temp.t112_is('3 other mate workouts', (select count(*)::text from public.gym_mate_workouts where member_id = m2), '1');
  checks := checks + 5;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
