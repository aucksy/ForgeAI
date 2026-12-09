-- R-945 part 3 test (0137): a member message the gym has not answered stays in "Member messages" up to 180 days,
-- and is listed first. Answered threads keep the 90-day window. The list and the count use the same rule.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).

create or replace function pg_temp.t137_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; s_owner uuid; m1 uuid; m2 uuid; m3 uuid;
  kop text := 't137-owner-session';
  k1 text := 't137-member-old-waiting'; k2 text := 't137-member-old-answered'; k3 text := 't137-member-new-answered';
  t1 uuid; t2 uuid; t3 uuid; r jsonb; ids text;
  fails text := ''; checks int := 0;
begin
  update public.member_push_notes set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T137 Gym', 'T137GA', 1) returning gym_id into ga;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner Rao', '9876513701', 'owner') returning staff_id into s_owner;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop));
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Old Waiting', null, public._hash_key(k1)) returning member_id into m1;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Old Answered', null, public._hash_key(k2)) returning member_id into m2;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'New Answered', null, public._hash_key(k3)) returning member_id into m3;

  t1 := (public.member_talk_send(k1, 'question', false, 'Can I freeze my plan for a month?')->'thread'->>'id')::uuid;
  t2 := (public.member_talk_send(k2, 'question', false, 'Is the pool open?')->'thread'->>'id')::uuid;
  t3 := (public.member_talk_send(k3, 'question', false, 'What time do you close?')->'thread'->>'id')::uuid;

  -- t1: the member asked 120 days ago; nobody answered. t2: answered, last line 120 days ago. t3: answered 10 days ago.
  update public.gym_talk_threads set last_at = now() - interval '120 days' where thread_id = t1;
  update public.gym_talk_threads set last_at = now() - interval '120 days', last_from = 'gym' where thread_id = t2;
  update public.gym_talk_threads set last_at = now() - interval '10 days', last_from = 'gym' where thread_id = t3;

  r := public.owner_talk_list(kop);
  select string_agg(x->>'id', ',' order by n) into ids from jsonb_array_elements(r->'threads') with ordinality as a(x, n);
  -- 1. The old unanswered one is still there, and on top; the old answered one is gone; the new answered one stays.
  checks := checks + 1; fails := fails || pg_temp.t137_is('1list', ids, t1::text || ',' || t3::text);
  checks := checks + 1; fails := fails || pg_temp.t137_is('1waiting', r->>'waiting', '1');
  -- 2. The count matches the list.
  checks := checks + 1; fails := fails || pg_temp.t137_is('2count', public.owner_talk_count(kop)->>'waiting', '1');

  -- 3. A waiting thread marked done falls back to the 90-day rule.
  update public.gym_talk_threads set done_at = now() where thread_id = t1;
  r := public.owner_talk_list(kop);
  checks := checks + 1; fails := fails || pg_temp.t137_is('3done', jsonb_array_length(r->'threads')::text || '/' || (r->>'waiting'), '1/0');
  checks := checks + 1; fails := fails || pg_temp.t137_is('3count', public.owner_talk_count(kop)->>'waiting', '0');

  -- 4. Past 180 days even a waiting thread is deleted (the privacy notice limit is unchanged).
  update public.gym_talk_threads set done_at = null, last_at = now() - interval '181 days' where thread_id = t1;
  r := public.owner_talk_list(kop);
  checks := checks + 1; fails := fails || pg_temp.t137_is('4gone', (select count(*)::text from public.gym_talk_threads where thread_id = t1), '0');
  checks := checks + 1; fails := fails || pg_temp.t137_is('4count', public.owner_talk_count(kop)->>'waiting', '0');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
