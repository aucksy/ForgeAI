-- R-1234 F567 (0191): an alert that the database could not make is written down, and HQ can read it.
-- Plan: openspec/changes/failed-alerts-are-seen.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." with the checks that failed (label:what came back).
-- Before 0191 every check fails: there is no table and no function _fault.
-- Check 1 goes red when a later migration replaces one of these functions and forgets the _fault line.

create or replace function pg_temp.t191_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  g uuid; m uuid; m2 uuid; r jsonb; bad text; n int; i int;
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  delete from public.server_faults;

  -- 1. No function hides an error without writing it down. Only the nightly door clean-up may: "busy" is no fault.
  checks := checks + 1;
  select string_agg(p.proname, ', ' order by p.proname) into bad
    from pg_proc p join pg_language l on l.oid = p.prolang
   where p.pronamespace = 'public'::regnamespace and l.lanname = 'plpgsql'
     and regexp_count(p.prosrc, 'raise warning') <> regexp_count(p.prosrc, 'perform public\._fault\([^;]*, sqlstate\); raise warning')
     and p.proname <> 'hq_door_punch_purge';
  if bad is not null then
    fails := fails || ' 1:write "perform public._fault(''<name>'', sqlstate);" before "raise warning" in: ' || bad;
  end if;

  -- 1b. The same functions by name: a later file that takes out both the warning and its _fault line passes check 1.
  --     A function that really goes away leaves this list in the same commit.
  checks := checks + 1;
  select string_agg(x.name, ', ' order by x.name) into bad
    from unnest(string_to_array('_ai_low_alert _ai_members_limit_alert _alert _alert_done_enquiry _alert_done_phone_link _alert_done_plan_request _alert_done_question'
         || ' _alert_done_shop_order _alert_done_talk_line _alert_done_talk_thread _alert_friend_referred _alert_handle _alert_joined_words _alert_member_joined'
         || ' _alert_mettleup_payment _alert_phone_link _alert_plan_request _alert_report_sent _alert_shop_order _alert_talk_line _alert_trainer_question'
         || ' _desk_ask_tidy _member_proof_joins_up _member_reuse _member_signin_on_join _push_job_message _push_job_offer _push_note _push_note_challenge'
         || ' _push_note_diet_plan _push_note_measurement _push_note_order _push_note_plan_request _push_note_report_request _push_note_workout_plan'
         || ' _r1082_ask_closed _r1082_closed _r1082_number_set _r1317_let_in _r1317_plan_came _r1317_saved _r950_joined fee_due_alerts_run hq_fee_request_notes hq_paid_alerts owner_answer_question'
         || ' page_chat_sweep', ' ')) as x(name)
   where not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.name and p.prosrc ~ 'perform public\._fault\(');
  fails := fails || pg_temp.t191_is('1names', bad, null);

  -- 2. The functions kept what they were: they still run with the owner's rights and a fixed search path.
  checks := checks + 2;
  select count(*), string_agg(p.proname, ', ') filter (where not p.prosecdef or not coalesce('search_path=public' = any(p.proconfig), false))
    into n, bad from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ~ 'perform public\._fault\(';
  fails := fails || pg_temp.t191_is('2many', (n >= 40)::text, 'true') || pg_temp.t191_is('2rights', bad, null);

  -- 3. A member joins and the bell alert cannot be made: the member is in, and the fault is written with its code only.
  insert into public.gyms(name, join_code) values ('T191 Gym', 'T191G1') returning gym_id into g;
  alter table public.gym_alerts add constraint t191_no_alert check (kind <> 'member_joined') not valid;
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'Asha Rao', public._hash_key('t191-m-a'), '9876519101') returning member_id into m;
  checks := checks + 3;
  fails := fails || pg_temp.t191_is('3member', (select name from public.gym_members where member_id = m), 'Asha Rao');
  fails := fails || pg_temp.t191_is('3alert', (select count(*)::text from public.gym_alerts where gym_id = g), '0');
  fails := fails || pg_temp.t191_is('3fault', (select string_agg(fn || ' ' || state, ',' order by fault_id) from public.server_faults), '_alert 23514');
  alter table public.gym_alerts drop constraint t191_no_alert;

  -- 4. The same for a pop-up to a member's phone; a good one writes nothing.
  perform public._push_note(g, m, 'no_such_kind', gen_random_uuid(), 't191:bad', 'Your order is ready.', '/shop');
  perform public._push_note(g, m, 'order', gen_random_uuid(), 't191:good', 'Your order is ready.', '/shop');
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'Bina', public._hash_key('t191-m-b'), '9876519102') returning member_id into m2;
  checks := checks + 2;
  fails := fails || pg_temp.t191_is('4fault', (select string_agg(fn || ' ' || state, ',' order by fault_id) from public.server_faults), '_alert 23514,_push_note 23514');
  fails := fails || pg_temp.t191_is('4good', (select count(*)::text from public.member_push_notes where tag = 't191:good')
    || '/' || (select count(*)::text from public.gym_alerts where tag = 'joined:' || m2), '1/1');

  -- 5. What HQ reads: how many in a day, the last time, and the names of a week. Older ones are not in the names.
  insert into public.server_faults(at, fn, state) values (now() - interval '3 days', '_alert', '23514'), (now() - interval '8 days', '_old', '23514');
  r := public.hq_system('owner@example.com')->'faults';
  checks := checks + 3;
  fails := fails || pg_temp.t191_is('5day', r->>'day', '2');
  fails := fails || pg_temp.t191_is('5last', ((r->>'last')::timestamptz > now() - interval '1 minute')::text, 'true');
  fails := fails || pg_temp.t191_is('5week', r->>'week', '[{"n": 2, "fn": "_alert", "state": "23514"}, {"n": 1, "fn": "_push_note", "state": "23514"}]');

  -- 6. No room for a gym, a person or the words of an error.
  checks := checks + 1;
  select string_agg(column_name, ',' order by ordinal_position) into bad from information_schema.columns
   where table_schema = 'public' and table_name = 'server_faults';
  fails := fails || pg_temp.t191_is('6columns', bad, 'fault_id,at,fn,state');

  -- 7. A wrong call is quiet and writes nothing (without its own handler this test would stop here). "Busy" for the
  --    words of a join is no fault. A storm stops at 200 rows an hour, and another function still gets its row.
  perform public._fault('t191', 'not a code');
  perform public._fault(null, null);
  perform public._fault('_alert_joined_words', '55P03');
  checks := checks + 3;
  fails := fails || pg_temp.t191_is('7wrong', (select count(*)::text from public.server_faults where fn in ('t191', '_alert_joined_words')), '0');
  for i in 1 .. 250 loop perform public._fault('t191', 'P0001'); end loop;
  perform public._fault('t191_other', 'P0001');
  fails := fails || pg_temp.t191_is('7storm', (select count(*)::text from public.server_faults where fn = 't191'), '200');
  fails := fails || pg_temp.t191_is('7other', (select count(*)::text from public.server_faults where fn = 't191_other'), '1');

  -- 8. Nobody else can write it, read it or ask for it.
  checks := checks + 3;
  fails := fails || pg_temp.t191_is('8table', (has_table_privilege('anon', 'public.server_faults', 'select')
    or has_table_privilege('authenticated', 'public.server_faults', 'select, insert'))::text, 'false');
  fails := fails || pg_temp.t191_is('8fault', (has_function_privilege('anon', 'public._fault(text, text)', 'execute')
    or has_function_privilege('authenticated', 'public._fault(text, text)', 'execute'))::text, 'false');
  fails := fails || pg_temp.t191_is('8system', (has_function_privilege('anon', 'public.hq_system(text)', 'execute')
    or has_function_privilege('authenticated', 'public.hq_system(text)', 'execute')
    or not has_function_privilege('service_role', 'public.hq_system(text)', 'execute'))::text, 'false');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
