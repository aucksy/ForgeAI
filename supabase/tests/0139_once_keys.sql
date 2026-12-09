-- R-946 slice 1 test (0139): a gym reply sent twice with the same once-only id (the answer to the first was lost)
-- saves ONE reply and answers the same thread both times. A new id saves again; a refusal stores nothing; one
-- person's id never answers for another; the old 3-argument call is unchanged; the store is locked down.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).

create or replace function pg_temp.t139_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t139_run(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  ga uuid; gb uuid; s_owner uuid; s_desk uuid; m1 uuid; tq uuid;
  kop text := 't139-owner-session'; kd text := 't139-desk-session'; k1 text := 't139-member';
  id1 text := 'act0001abcd-0a1b2c3d'; id2 text := 'act0002abcd-0a1b2c3d';
  r1 jsonb; r2 jsonb; n int;
  fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T139 Gym', 'T139GA', 1) returning gym_id into ga;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner Rao', '9876513901', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Desk Meena', '9876513902', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop));
  insert into public.gym_sessions(staff_id, key_hash) values (s_desk, public._hash_key(kd));
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Asha', null, public._hash_key(k1)) returning member_id into m1;
  tq := (public.member_talk_send(k1, 'question', false, 'What time do you open on Sunday?')->'thread'->>'id')::uuid;

  -- 1. Same id twice (the first answer was lost): one reply saved, both answers name the same thread.
  r1 := public.owner_talk_reply(kop, tq, 'We open at 7 am on Sunday.', id1);
  r2 := public.owner_talk_reply(kop, tq, 'We open at 7 am on Sunday.', id1);
  select count(*) into n from public.gym_talk_messages where thread_id = tq and from_gym;
  checks := checks + 1; fails := fails || pg_temp.t139_is('1once', n::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t139_is('1ok', (r1->>'ok') || '/' || (r2->>'ok'), 'true/true');
  checks := checks + 1; fails := fails || pg_temp.t139_is('1same', r2->'thread'->>'id', r1->'thread'->>'id');
  checks := checks + 1; fails := fails || pg_temp.t139_is('1again', coalesce(r1->>'again', 'no') || '/' || (r2->>'again'), 'no/true');

  -- 2. The store holds ids only: no message text, no name.
  select count(*) into n from public.once_keys
   where gym_id = ga and (answer::text like '%7 am%' or answer::text like '%Rao%' or answer::text like '%Asha%');
  checks := checks + 1; fails := fails || pg_temp.t139_is('2small', n::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t139_is('2state', (select state from public.once_keys where gym_id = ga and key = id1), 'done');

  -- 3. A new id (a new reply) saves again.
  perform public.owner_talk_reply(kop, tq, 'And 6 am on weekdays.', id2);
  select count(*) into n from public.gym_talk_messages where thread_id = tq and from_gym;
  checks := checks + 1; fails := fails || pg_temp.t139_is('3new', n::text, '2');

  -- 4. Another person with the same id is a different action: the desk's reply saves.
  perform public.owner_talk_reply(kd, tq, 'Desk here: yes, 7 am.', id1);
  select count(*) into n from public.gym_talk_messages where thread_id = tq and from_gym;
  checks := checks + 1; fails := fails || pg_temp.t139_is('4actor', n::text, '3');

  -- 5. A refusal stores nothing: an empty reply is INVALID, and the same id then saves a real reply.
  checks := checks + 1; fails := fails || pg_temp.t139_is('5refused',
    pg_temp.t139_run(format('select public.owner_talk_reply(%L, %L::uuid, %L, %L)', kop, tq, '  ', 'act0003abcd-00000000')), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t139_is('5nostore',
    (select count(*)::text from public.once_keys where key = 'act0003abcd-00000000'), '0');
  perform public.owner_talk_reply(kop, tq, 'Sorry, we open at 7.', 'act0003abcd-00000000');
  select count(*) into n from public.gym_talk_messages where thread_id = tq and from_gym;
  checks := checks + 1; fails := fails || pg_temp.t139_is('5after', n::text, '4');

  -- 6. A malformed id is refused; no id at all (an old dashboard) saves as before.
  checks := checks + 1; fails := fails || pg_temp.t139_is('6bad',
    pg_temp.t139_run(format('select public.owner_talk_reply(%L, %L::uuid, %L, %L)', kop, tq, 'Hi', 'bad id!')), 'INVALID');
  perform public.owner_talk_reply(kop, tq, 'Old dashboard line.', null);
  perform public.owner_talk_reply(kop, tq, 'Old dashboard line 2.');
  select count(*) into n from public.gym_talk_messages where thread_id = tq and from_gym;
  checks := checks + 1; fails := fails || pg_temp.t139_is('6old', n::text, '6');

  -- 7. A try that never finished (running, older than 60 s) is taken over; a fresh running one says STILL_SAVING.
  insert into public.once_keys(scope, gym_id, actor, key, state, at)
    values ('owner_talk_reply', ga, s_owner::text, 'act0004abcd-00000000', 'running', now());
  checks := checks + 1; fails := fails || pg_temp.t139_is('7busy',
    pg_temp.t139_run(format('select public.owner_talk_reply(%L, %L::uuid, %L, %L)', kop, tq, 'Hi', 'act0004abcd-00000000')), 'STILL_SAVING');
  update public.once_keys set at = now() - interval '2 minutes' where key = 'act0004abcd-00000000';
  checks := checks + 1; fails := fails || pg_temp.t139_is('7stale',
    pg_temp.t139_run(format('select public.owner_talk_reply(%L, %L::uuid, %L, %L)', kop, tq, 'Hi again', 'act0004abcd-00000000')), 'ok');

  -- 8. Locked down: nobody outside reads the store or calls the helpers; the 4-argument reply is callable.
  checks := checks + 1; fails := fails || pg_temp.t139_is('8table',
    has_table_privilege('anon', 'public.once_keys', 'select')::text || has_table_privilege('authenticated', 'public.once_keys', 'select')::text, 'falsefalse');
  checks := checks + 1; fails := fails || pg_temp.t139_is('8begin',
    has_function_privilege('anon', 'public._once_begin(text, text, uuid, text)', 'execute')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t139_is('8reply',
    has_function_privilege('anon', 'public.owner_talk_reply(text, uuid, text, text)', 'execute')::text, 'true');

  -- 9. Kept 2 days by the nightly keep-rules job; deleted with the gym.
  checks := checks + 1; fails := fails || pg_temp.t139_is('9keep',
    (select kind || '/' || age_column || '/' || keep_days from public.keep_rules where table_name = 'once_keys'), 'age/at/2');
  insert into public.gyms(name, join_code, crm_version) values ('T139 Gym B', 'T139GB', 1) returning gym_id into gb;
  insert into public.once_keys(scope, gym_id, actor, key, state) values ('owner_talk_reply', gb, 'owner', 'act0005abcd-00000000', 'done');
  delete from public.gyms where gym_id = gb;
  checks := checks + 1; fails := fails || pg_temp.t139_is('9gym', (select count(*)::text from public.once_keys where gym_id = gb), '0');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
