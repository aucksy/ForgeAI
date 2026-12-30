-- R-1421 test (0232): the status after a pause; booked classes and classes left; the credit of an AI task. Each rule both
-- ways. Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS
-- ends in an error, so nothing stays: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
create or replace function pg_temp.t232_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
create or replace function pg_temp.t232_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
-- One AI task: saved, its credit taken with this result, then asked back.
create or replace function pg_temp.t232_back(p_gym uuid, p_result jsonb, p_kind text, p_id text, p_data jsonb) returns text language plpgsql as $$
declare t uuid := gen_random_uuid();
begin
  perform public.owner_ai_task_save('t232-owner', t, 'A task of the test', false, '[]'::jsonb);
  perform public.owner_ai_spend('t232-owner', t, 1, p_result);
  if p_kind is not null then
    insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, p_kind, p_id, p_data, 1)
      on conflict (gym_id, kind, id) do update set data = excluded.data, updated_at = now();
  end if;
  return pg_temp.t232_try(format('select public.owner_ai_refund(%L, %L)', 't232-owner', t));
end $$;

do $$
declare
  hq text := 'hq@example.com'; a uuid; b uuid; s uuid; tr uuid; fails text := ''; checks int := 0; r jsonb; i int;
  td date := public._ist_today(); tm date := public._ist_today() + 1; pack jsonb;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T232 New', 'T232GA', 1) returning gym_id into a;
  insert into public.gyms(name, join_code, crm_version) values ('T232 Checked', 'T232GB', 1) returning gym_id into b;
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Olga Owner', '9876523201', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t232-owner'));
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Dina Desk', '9876523202', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t232-desk'));
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Tara Trainer', '9876523203', 'staff') returning staff_id into tr;
  insert into public.gym_trainers(staff_id, gym_id) values (tr, a);

  -- ---------------------------------------------------------------- A. un-pause
  checks := checks + 1; fails := fails || pg_temp.t232_is('1start', (select status from public.gyms where gym_id = a), 'trial');
  perform public.hq_set_gym_status(hq, a, 'suspended', 'Test of the pause');
  perform public.hq_set_gym_status(hq, a, 'suspended', 'Paused a second time');
  r := public.hq_set_gym_status(hq, a, 'active', null);
  checks := checks + 1; fails := fails || pg_temp.t232_is('1new stays new', (select status from public.gyms where gym_id = a), 'trial');
  checks := checks + 1; fails := fails || pg_temp.t232_is('1word in log', (select action || '/' || (detail->>'from') || '/' || (detail->>'to') from public.hq_audit where gym_id = a order by audit_id desc limit 1), 'restore_gym/suspended/trial');
  -- A second press of "Un-pause" (a lost answer, a second tab) changes nothing.
  r := public.hq_set_gym_status(hq, a, 'active', 'Un-pause');
  checks := checks + 1; fails := fails || pg_temp.t232_is('1second press', (select status from public.gyms where gym_id = a) || (select count(*) from public.hq_audit where gym_id = a and action = 'approve_gym'), 'trial0');
  -- HQ can still mark it as checked, and then a pause keeps that.
  perform public.hq_set_gym_status(hq, a, 'active', null);
  checks := checks + 1; fails := fails || pg_temp.t232_is('1checked', (select status from public.gyms where gym_id = a), 'active');
  perform public.hq_set_gym_status(hq, a, 'suspended', 'Test of the pause');
  perform public.hq_set_gym_status(hq, a, 'active', null);
  checks := checks + 1; fails := fails || pg_temp.t232_is('1checked stays', (select status from public.gyms where gym_id = a), 'active');
  -- A pause that HQ's log does not know: as before.
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = b;
  perform set_config('forgeai.hq', 'off', true);
  perform public.hq_set_gym_status(hq, b, 'active', 'Un-pause');
  checks := checks + 1; fails := fails || pg_temp.t232_is('1no log', (select status from public.gyms where gym_id = b), 'active');

  -- ---------------------------------------------------------------- B. the last class
  pack := jsonb_build_object('startsOn', to_char(td - 5, 'YYYY-MM-DD'), 'endsOn', to_char(td + 40, 'YYYY-MM-DD'));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (a, 'member', 'm-one', '{"fullName":"Asha Verma","phone":"+919829023201"}', 1),
    (a, 'member', 'm-two', '{"fullName":"Bilal Khan","phone":"+919829023202"}', 1),
    (a, 'member', 'm-none', '{"fullName":"Neha Joshi","phone":"+919829023203"}', 1),
    (a, 'membership', 'k-one', pack || '{"memberId":"m-one","ptSessions":3,"ptLog":["2026-01-01","2026-01-02"]}', 1),
    (a, 'membership', 'k-two', pack || '{"memberId":"m-two","ptSessions":1,"ptLog":[]}', 1),
    (a, 'membership', 'k-two-b', pack || '{"memberId":"m-two","ptSessions":1}', 1),
    (a, 'membership', 'k-none', pack || '{"memberId":"m-none","ptSessions":1,"ptLog":["2026-01-01"]}', 1);
  checks := checks + 1; fails := fails || pg_temp.t232_is('2first desk', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 420, 60, false, %L)', 't232-owner', tr, 'm-one', tm, 'req-t232-0001')), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('2second desk', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 600, 60, false, %L)', 't232-desk', tr, 'm-one', tm, 'req-t232-0002')), 'NO_CLASSES');
  -- The same press again is the same booking, not a refusal.
  checks := checks + 1; fails := fails || pg_temp.t232_is('2same press', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 420, 60, false, %L)', 't232-owner', tr, 'm-one', tm, 'req-t232-0001')), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('2one row', (select count(*)::text from public.gym_pt_bookings where gym_id = a and roster_id = 'm-one'), '1');
  -- The first one is cancelled: the class is free again.
  update public.gym_pt_bookings set cancelled_at = now() where gym_id = a and roster_id = 'm-one';
  checks := checks + 1; fails := fails || pg_temp.t232_is('2free again', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 600, 60, false, %L)', 't232-desk', tr, 'm-one', tm, 'req-t232-0003')), 'ok');
  -- Two packs with one class each: two bookings, not three.
  for i in 1..3 loop
    checks := checks + 1; fails := fails || pg_temp.t232_is('2two packs ' || i, pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 720, 60, false, null)', 't232-desk', tr, 'm-two', tm + i)), case when i < 3 then 'ok' else 'NO_CLASSES' end);
  end loop;
  -- A pack that is cancelled, over or not started gives no class; a class of the past takes none.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (a, 'member', 'm-mix', '{"fullName":"Ravi Mehta","phone":"+919829023204"}', 1),
    (a, 'membership', 'k-mix', pack || '{"memberId":"m-mix","ptSessions":1}', 1),
    (a, 'membership', 'k-mix-c', pack || '{"memberId":"m-mix","ptSessions":5,"cancelled":true}', 1),
    (a, 'membership', 'k-mix-o', jsonb_build_object('memberId', 'm-mix', 'ptSessions', 5, 'startsOn', to_char(td - 60, 'YYYY-MM-DD'), 'endsOn', to_char(td - 1, 'YYYY-MM-DD')), 1),
    (a, 'membership', 'k-mix-f', jsonb_build_object('memberId', 'm-mix', 'ptSessions', 5, 'startsOn', to_char(td + 10, 'YYYY-MM-DD'), 'endsOn', to_char(td + 60, 'YYYY-MM-DD')), 1);
  insert into public.gym_pt_bookings(gym_id, staff_id, roster_id, day, start_min, length_min) values (a, tr, 'm-mix', td - 1, 600, 60);
  checks := checks + 1; fails := fails || pg_temp.t232_is('2past class', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 1020, 60, false, null)', 't232-desk', tr, 'm-mix', tm)), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('2only the running pack', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 1020, 60, false, null)', 't232-desk', tr, 'm-mix', tm + 1)), 'NO_CLASSES');
  -- No class left at all: as before.
  checks := checks + 1; fails := fails || pg_temp.t232_is('2none left', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 900, 60, false, null)', 't232-desk', tr, 'm-none', tm)), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('2none left again', pg_temp.t232_try(format('select public.owner_book_pt(%L, %L, %L, %L::date, 960, 60, false, null)', 't232-desk', tr, 'm-none', tm)), 'ok');

  -- ---------------------------------------------------------------- C. the AI credit
  -- The rows of this test and the credit have the same clock (one transaction), as a save right after the spend.
  checks := checks + 1; fails := fails || pg_temp.t232_is('3payment saved', pg_temp.t232_back(a, '{"drafts":[{"tool":"record_payment","requestId":"rq-t232-pay-1"}]}', 'payment', 'p-1', '{"memberId":"m-one","requestId":"rq-t232-pay-1"}'), 'TASK_DONE');
  checks := checks + 1; fails := fails || pg_temp.t232_is('3payment not saved', pg_temp.t232_back(a, '{"drafts":[{"tool":"record_payment","requestId":"rq-t232-pay-2"}]}', null, null, null), 'ok');
  -- The same id on another kind of record is no proof.
  checks := checks + 1; fails := fails || pg_temp.t232_is('3other kind', pg_temp.t232_back(a, '{"drafts":[{"tool":"record_payment","requestId":"rq-t232-pay-3"}]}', 'expense', 'e-3', '{"requestId":"rq-t232-pay-3"}'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('3sale saved', pg_temp.t232_back(a, '{"drafts":[{"tool":"add_member","requestId":"rq-t232-sale-1"}]}', 'membership', 'k-9', '{"memberId":"m-9","requestId":"rq-t232-sale-1"}'), 'TASK_DONE');
  -- A member without a plan leaves no mark: the credit comes back, as before.
  checks := checks + 1; fails := fails || pg_temp.t232_is('3no mark', pg_temp.t232_back(a, '{"drafts":[{"tool":"add_member","requestId":"rq-t232-mem-1"}]}', 'member', 'm-9', '{"fullName":"Chand Rao"}'), 'ok');
  -- Two things in one task and only one is there: the task did not finish.
  checks := checks + 1; fails := fails || pg_temp.t232_is('3half', pg_temp.t232_back(a, '{"drafts":[{"tool":"add_enquiry","requestId":"rq-t232-enq-1"},{"tool":"add_expense","requestId":"rq-t232-exp-1"}]}', 'enquiry', 'q-1', '{"requestId":"rq-t232-enq-1"}'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('3days saved', pg_temp.t232_back(a, '{"drafts":[{"tool":"extend","requestId":"rq-t232-ext-1","membershipId":"k-8","endsOn":"2027-03-08"}]}', 'membership', 'k-8', '{"memberId":"m-8","endsOn":"2027-03-08"}'), 'TASK_DONE');
  -- The plan changed, but not to the day that the task asked for: that is other work.
  checks := checks + 1; fails := fails || pg_temp.t232_is('3other days', pg_temp.t232_back(a, '{"drafts":[{"tool":"extend","requestId":"rq-t232-ext-3","membershipId":"k-8","endsOn":"2027-03-15"}]}', 'membership', 'k-8', '{"memberId":"m-8","endsOn":"2027-03-10"}'), 'ok');
  update public.crm_records set updated_at = now() - interval '1 hour' where gym_id = a and id = 'k-8';
  checks := checks + 1; fails := fails || pg_temp.t232_is('3days not saved', pg_temp.t232_back(a, '{"drafts":[{"tool":"extend","requestId":"rq-t232-ext-2","membershipId":"k-8","endsOn":"2027-03-10"}]}', null, null, null), 'ok');
  insert into public.once_keys(scope, gym_id, actor, key, state, at) values ('owner_send_message', a, 'owner', 'ai1111111122222222-33333333', 'done', now());
  checks := checks + 1; fails := fails || pg_temp.t232_is('3message sent', pg_temp.t232_back(a, '{"drafts":[{"tool":"draft_message","requestId":"rq-t232-msg-1","once":"ai1111111122222222"}]}', null, null, null), 'TASK_DONE');
  checks := checks + 1; fails := fails || pg_temp.t232_is('3message not sent', pg_temp.t232_back(a, '{"drafts":[{"tool":"draft_message","requestId":"rq-t232-msg-2","once":"ai4444444422222222"}]}', null, null, null), 'ok');
  -- A panel of before 0232 sends no mark for a message, and a task can have no result: as before.
  checks := checks + 1; fails := fails || pg_temp.t232_is('3old panel', pg_temp.t232_back(a, '{"drafts":[{"tool":"draft_message","requestId":"rq-t232-msg-1"}]}', null, null, null), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t232_is('3no result', pg_temp.t232_back(a, null, null, null, null), 'ok');
  if has_function_privilege('anon', 'public._ai_task_saved(uuid, uuid, timestamptz)', 'execute') then fails := fails || ' 4helper is open'; end if;
  checks := checks + 1;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
