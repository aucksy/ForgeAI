-- 0106 (R-657, F291): a new member does not get a pile of old gym messages. Runs in CI after every migration
-- (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error, so it
-- changes nothing:
--   "RESULT PASS (n checks)" - every rule held;
--   "RESULT FAIL: ..."       - the checks that failed (label:what came back).
--
-- The rule (docs/designs/R-657.md section 4), for a message that appeared BEFORE the member joined
-- ("appeared" = its send time, or its creation time when it was not scheduled):
--   1. it shows only when it appeared at most 7 days before the member joined (counted from the join, not today);
--   2. it comes already read (seen: true): no red dot, no count, no pop-up;
--   3. the push sender never sends it to that member.
-- Messages that appear after the member joined (or at the same moment): no change.

-- '' when got = want, else ' label:got'.
create or replace function pg_temp.t106_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A member's inbox as "title:seen" in title order, e.g. 'r2:true,r6:false'.
create or replace function pg_temp.t106_inbox(p_key text) returns text
  language sql as $$
  select string_agg((x->>'title') || ':' || (x->>'seen'), ',' order by x->>'title')
    from jsonb_array_elements(public.member_messages(p_key)) x
$$;

do $t106$
declare
  ga uuid; gp uuid; s uuid;
  ko text := 't106-owner-a';
  ka text := 't106-member-new';   -- joined 2 hours ago
  kb text := 't106-member-old';   -- joined 60 days ago
  kc text := 't106-member-push-new';
  kd text := 't106-member-push-old';
  tc text := 't106-token-new-cccccccccccccccccc';
  td text := 't106-token-old-dddddddddddddddddd';
  nw timestamptz := now();
  j timestamptz := now() - interval '2 hours';
  ma uuid; mb uuid; mc uuid; md uuid;
  m2 uuid; m6 uuid;
  r jsonb;
  fails text := ''; checks int := 0;
begin
  -- Real jobs (live SQL Editor) never get in the way: finished for this test only (undone by the error at the end).
  update public.push_jobs set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T106 A', 'T106GA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T106 P', 'T106GP', 1) returning gym_id into gp;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner', '9876501061', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key(ko));
  insert into public.gym_members(gym_id, name, key_hash, joined_at) values (ga, 'New', public._hash_key(ka), j) returning member_id into ma;
  insert into public.gym_members(gym_id, name, key_hash, joined_at) values (ga, 'Old', public._hash_key(kb), nw - interval '60 days') returning member_id into mb;

  -- The example table (R-657.md section 4). Titles name the rows.
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'announcement', 'r01', '', nw - interval '16 days');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'closed', 'r02', '', nw - interval '6 days') returning message_id into m2;
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'offer', 'r03', '', nw - interval '8 days');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'event', 'r04', '', nw - interval '1 day');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'reminder', 'r05', '', j - interval '1 minute');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'timing', 'r06', '', j + interval '1 minute') returning message_id into m6;
  insert into public.gym_messages(gym_id, kind, title, body, created_at, withdrawn_at) values (ga, 'offer', 'r07', '', nw - interval '3 days', nw - interval '1 day');
  insert into public.gym_messages(gym_id, kind, title, body, created_at, to_group) values (ga, 'announcement', 'r08', '', nw - interval '1 day', true);
  insert into public.gym_messages(gym_id, kind, title, body, created_at, send_at) values (ga, 'announcement', 'r09', '', nw - interval '3 days', j + interval '30 minutes');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'closed', 'r10', '', j - interval '7 days 1 minute');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'announcement', 'r11', '', nw - interval '6 days 23 hours');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'announcement', 'r12', '', nw - interval '63 days');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'announcement', 'r13', '', nw - interval '20 days');
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'announcement', 'r14', '', j);  -- same moment as the join: after
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (ga, 'event', 'r15', '', j - interval '7 days');  -- exactly 7 days before: shows
  -- r08 goes only to the old member.
  insert into public.gym_message_to(message_id, member_id) select message_id, mb from public.gym_messages where gym_id = ga and title = 'r08';

  -- 1. The new member: only pre-join news from the 7 days before joining, already read; post-join as before (unread).
  checks := checks + 1; fails := fails || pg_temp.t106_is('1new', pg_temp.t106_inbox(ka),
    'r02:true,r04:true,r05:true,r06:false,r09:false,r11:true,r14:false,r15:true');
  -- 2. The old member: everything after their join, unread as before; r12 (3 days before they joined) shows read; nothing
  --    a member saw on day one vanishes later, because the 7 days count back from the join, not from today.
  checks := checks + 1; fails := fails || pg_temp.t106_is('2old', pg_temp.t106_inbox(kb),
    'r01:false,r02:false,r03:false,r04:false,r05:false,r06:false,r08:false,r09:false,r10:false,r11:false,r12:true,r13:false,r14:false,r15:false');
  -- 3. The red dot: the phone counts rows with seen false. New member: only the three post-join ones.
  checks := checks + 1; fails := fails || pg_temp.t106_is('3unread',
    (select count(*) from jsonb_array_elements(public.member_messages(ka)) x where not (x->>'seen')::boolean)::text, '3');
  -- 4. The admin panel's "seen by": the new member opening a pre-join message does not count; a post-join one does.
  perform public.member_saw_messages(ka, array[m2, m6]);
  select coalesce(jsonb_agg(x), '[]'::jsonb) into r from jsonb_array_elements(public.owner_messages(ko)) x where x->>'title' in ('r02', 'r06');
  checks := checks + 1; fails := fails || pg_temp.t106_is('4seen',
    (select string_agg((x->>'title') || ':' || (x->>'seen'), ',' order by x->>'title') from jsonb_array_elements(r) x), 'r02:0,r06:1');
  -- 5. A seen mark keeps post-join rows read; pre-join rows stay read.
  checks := checks + 1; fails := fails || pg_temp.t106_is('5afterSeen', pg_temp.t106_inbox(ka),
    'r02:true,r04:true,r05:true,r06:true,r09:false,r11:true,r14:false,r15:true');

  -- 6. The push sender: a message sent 3 hours ago (its job still runs; jobs end after 6 hours) goes to the member
  --    who was there (joined 5 hours ago), never to the one who joined an hour ago.
  update public.push_jobs set done_at = now() where done_at is null;
  insert into public.gym_members(gym_id, name, key_hash, joined_at) values (gp, 'Push new', public._hash_key(kc), nw - interval '1 hour') returning member_id into mc;
  insert into public.gym_members(gym_id, name, key_hash, joined_at) values (gp, 'Push old', public._hash_key(kd), nw - interval '5 hours') returning member_id into md;
  perform public.member_save_push_token(kc, tc);
  perform public.member_save_push_token(kd, td);
  insert into public.gym_messages(gym_id, kind, title, body, created_at) values (gp, 'announcement', 'p1', '', nw - interval '3 hours');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.hq_push_next(40);
  checks := checks + 1; fails := fails || pg_temp.t106_is('6push', coalesce(r->'tokens', '[]'::jsonb)::text, jsonb_build_array(td)::text);

  -- 7. Who may call what: unchanged.
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.member_messages(text)', 'execute')
     or has_function_privilege('anon', 'public.hq_push_next(integer)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_push_next(integer)', 'execute') then fails := fails || ' 7grants'; end if;
  checks := checks + 1; fails := fails || pg_temp.t106_is('7searchPath',
    (select string_agg(p.proname, ',' order by p.proname) from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname in ('member_messages', 'hq_push_next')
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), null);

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $t106$;
