-- R-946 slice 1d test (0142): a member's message to the gym sent twice with the same once-only id (the answer to the
-- first was lost) makes ONE conversation and counts once; a new id makes a new one; the old 4-argument call is
-- unchanged. Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).

create or replace function pg_temp.t142_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; m1 uuid; k1 text := 't142-member'; r1 jsonb; r2 jsonb; n int;
  fails text := ''; checks int := 0;
begin
  update public.member_push_notes set done_at = now() where done_at is null;
  insert into public.gyms(name, join_code, crm_version) values ('T142 Gym', 'T142GA', 1) returning gym_id into ga;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Asha', null, public._hash_key(k1)) returning member_id into m1;

  -- 1. Same id twice: one conversation, the same thread in both answers.
  r1 := public.member_talk_send(k1, 'question', false, 'Are you open on Sunday?', 'act1420001-0a1b2c3d');
  r2 := public.member_talk_send(k1, 'question', false, 'Are you open on Sunday?', 'act1420001-0a1b2c3d');
  select count(*) into n from public.gym_talk_threads where member_id = m1;
  checks := checks + 1; fails := fails || pg_temp.t142_is('1one', n::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t142_is('1same', r2->'thread'->>'id', r1->'thread'->>'id');
  checks := checks + 1; fails := fails || pg_temp.t142_is('1again', r2->>'again', 'true');
  select count(*) into n from public.gym_talk_messages x join public.gym_talk_threads t on t.thread_id = x.thread_id where t.member_id = m1;
  checks := checks + 1; fails := fails || pg_temp.t142_is('1lines', n::text, '1');

  -- 2. A new id (a new message) makes a new conversation; an old phone (no id) too.
  perform public.member_talk_send(k1, 'feedback', true, 'Great new racks.', 'act1420002-0a1b2c3d');
  perform public.member_talk_send(k1, 'question', false, 'Is the pool open?');
  select count(*) into n from public.gym_talk_threads where member_id = m1;
  checks := checks + 1; fails := fails || pg_temp.t142_is('2new', n::text, '3');

  -- 3. The stored answer holds the thread id only.
  select count(*) into n from public.once_keys where gym_id = ga and (answer::text like '%Sunday%' or answer::text like '%Asha%');
  checks := checks + 1; fails := fails || pg_temp.t142_is('3small', n::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t142_is('3actor', (select actor from public.once_keys where key = 'act1420001-0a1b2c3d'), m1::text);

  -- 4. Callable by the phone as the old ones are.
  checks := checks + 1; fails := fails || pg_temp.t142_is('4grant',
    has_function_privilege('anon', 'public.member_talk_send(text, text, boolean, text, text)', 'execute')::text
    || has_function_privilege('anon', 'public.member_talk_send_to(text, text, boolean, text, text, uuid, text)', 'execute')::text, 'truetrue');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
