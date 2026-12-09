-- R-946 test (0144): a member's once-only save ids go with the member: the under-18 delete removes them (the member
-- record stays), and removing the member row removes them; another member's and the staff's rows stay.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).

create or replace function pg_temp.t144_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; m1 uuid; m2 uuid; k1 text := 't144-member-1'; k2 text := 't144-member-2'; n int;
  fails text := ''; checks int := 0;
begin
  update public.member_push_notes set done_at = now() where done_at is null;
  insert into public.gyms(name, join_code, crm_version) values ('T144 Gym', 'T144GA', 1) returning gym_id into ga;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Asha', null, public._hash_key(k1)) returning member_id into m1;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Ravi', null, public._hash_key(k2)) returning member_id into m2;
  insert into public.once_keys(scope, gym_id, actor, key, state, answer) values
    ('member_talk_send', ga, m1::text, 'act1440001-0a1b2c3d', 'done', '{"thread":"x"}'),
    ('member_talk_send', ga, m1::text, 'act1440002-0a1b2c3d', 'done', '{"thread":"y"}'),
    ('member_talk_send', ga, m2::text, 'act1440003-0a1b2c3d', 'done', '{"thread":"z"}'),
    ('owner_talk_reply', ga, 'owner', 'act1440004-0a1b2c3d', 'done', '{"thread":"x"}');

  -- 1. The under-18 delete removes the member's once rows; the member record and everyone else's rows stay.
  perform public.gym_member_under18_delete(k1);
  select count(*) into n from public.once_keys where gym_id = ga and actor = m1::text;
  checks := checks + 1; fails := fails || pg_temp.t144_is('1gone', n::text, '0');
  select count(*) into n from public.once_keys where gym_id = ga;
  checks := checks + 1; fails := fails || pg_temp.t144_is('1others', n::text, '2');
  select count(*) into n from public.gym_members where member_id = m1;
  checks := checks + 1; fails := fails || pg_temp.t144_is('1record', n::text, '1');

  -- 2. Removing a member row removes that member's once rows; the staff's stay.
  delete from public.gym_members where member_id = m2;
  select count(*) into n from public.once_keys where gym_id = ga and actor = m2::text;
  checks := checks + 1; fails := fails || pg_temp.t144_is('2gone', n::text, '0');
  select count(*) into n from public.once_keys where gym_id = ga and actor = 'owner';
  checks := checks + 1; fails := fails || pg_temp.t144_is('2staff', n::text, '1');

  -- 3. Still callable by the phone; the trigger function is not callable by anyone.
  checks := checks + 1; fails := fails || pg_temp.t144_is('3grant',
    has_function_privilege('anon', 'public.gym_member_under18_delete(text)', 'execute')::text
    || has_function_privilege('anon', 'public._once_keys_go_with_member()', 'execute')::text, 'truefalse');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
