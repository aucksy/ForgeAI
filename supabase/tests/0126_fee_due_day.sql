-- R-893 test (0126: no desk discount limit, pay-by day, "Remind me later", the fee_due staff alert, the member's
-- phone switch). Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  — everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         — the checks that failed (label:what came back).

create or replace function pg_temp.t126_push(p_key text, p_rows jsonb) returns text
  language plpgsql as $$
declare v bigint;
begin
  select crm_version into v from public.gyms where gym_id = public._owner_gym(p_key);
  perform public.crm_push(p_key, v, p_rows);
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t126_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t126_clean(p jsonb) returns text
  language plpgsql as $$
begin
  return public._auto_reminders_clean(p)::text;
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  gid uuid; s_owner uuid; s_staff uuid;
  ks text := 't126-staff-session'; kop text := 't126-owner-session';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  fails text := ''; checks int := 0;
  sale jsonb; d jsonb; a public.gym_alerts; n int;
begin
  insert into public.gyms(name, join_code) values ('T126 Gym', 'T126GY') returning gym_id into gid;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Om', '9876512601', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Ramesh', '9876512602', 'staff') returning staff_id into s_staff;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_staff, public._hash_key(ks));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl-3m', '{"name":"3 Months","durationUnit":"month","durationCount":3,"priceP":450000,"joiningFeeP":0}', 1),
    (gid, 'member', 'm-riya', '{"fullName":"Riya Sharma","phone":"9811112601"}', 1),
    (gid, 'member', 'm-amit', '{"fullName":"Amit Rao","phone":"9811112602"}', 1),
    (gid, 'member', 'm-left', '{"fullName":"Left One","phone":"9811112603","archived":true}', 1),
    (gid, 'membership', 'ms-due', jsonb_build_object('memberId', 'm-riya', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'listPriceP', 450000, 'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'discountReason', 'Festival offer', 'dueOn', to_char(td, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'ms-paid', jsonb_build_object('memberId', 'm-amit', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'ms-left', jsonb_build_object('memberId', 'm-left', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td, 'YYYY-MM-DD')), 1),
    (gid, 'payment', 'pay-riya', jsonb_build_object('memberId', 'm-riya', 'membershipId', 'ms-due', 'amountP', 200000,
       'paidOn', to_char(td - 7, 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T126/1'), 1),
    (gid, 'payment', 'pay-amit', jsonb_build_object('memberId', 'm-amit', 'membershipId', 'ms-paid', 'amountP', 400000,
       'paidOn', to_char(td - 7, 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T126/2'), 1);
  update public.gyms set crm_version = 1 where gym_id = gid;

  sale := jsonb_build_object('memberId', 'm-riya', 'planId', 'pl-3m', 'priceP', 450000, 'joiningFeeP', 0, 'listPriceP', 450000,
            'startsOn', to_char(td + 81, 'YYYY-MM-DD'), 'endsOn', to_char(public._plan_end(td + 81, 'month', 3), 'YYYY-MM-DD'),
            'cancelled', false, 'notes', null, 'soldBy', null, 'createdAt', floor(extract(epoch from now()) * 1000), 'updatedAt', 1);

  -- ---------------------------------------------------------------- 1. no desk discount limit (owner, 4 Dec 2026)
  fails := fails || pg_temp.t126_is('1a desk gives 50% off with a reason', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-half', 'd', sale || '{"priceP":225000,"discountReason":"Friend or family"}'))), 'ok');
  fails := fails || pg_temp.t126_is('1b desk sells at Rs 0', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-zero', 'd', sale || '{"priceP":0,"discountReason":"Other"}'))), 'ok');
  fails := fails || pg_temp.t126_is('1c a minus price is still refused', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-minus', 'd', sale || '{"priceP":-1}'))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('1d a reason over 60 characters', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-long', 'd', sale || jsonb_build_object('discountReason', repeat('x', 61))))), 'OWNER_ONLY');
  checks := checks + 4;

  -- ---------------------------------------------------------------- 2. pay-by day on a new sale
  fails := fails || pg_temp.t126_is('2a day in 7 days', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-d7', 'd', sale || jsonb_build_object('dueOn', to_char(td + 7, 'YYYY-MM-DD'))))), 'ok');
  fails := fails || pg_temp.t126_is('2b day in 61 days', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-d61', 'd', sale || jsonb_build_object('dueOn', to_char(td + 61, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('2c day 2 days back', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-dback', 'd', sale || jsonb_build_object('dueOn', to_char(td - 2, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('2d offline sale from yesterday, day today', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-off', 'd', sale || jsonb_build_object('dueOn', to_char(td + 59, 'YYYY-MM-DD'),
      'createdAt', floor(extract(epoch from now() - interval '1 day') * 1000))))), 'ok');
  fails := fails || pg_temp.t126_is('2e a new sale cannot come snoozed', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-sn', 'd', sale || jsonb_build_object('dueSnoozeUntil', to_char(td + 2, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  checks := checks + 5;

  -- ---------------------------------------------------------------- 3. Remind me later and moving the day (saved sale)
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-due';
  fails := fails || pg_temp.t126_is('3a snooze 16 days', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-due', 'd', d || jsonb_build_object('dueSnoozeUntil', to_char(td + 16, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('3b snooze today', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-due', 'd', d || jsonb_build_object('dueSnoozeUntil', to_char(td, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('3c snooze and change the price', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-due', 'd', d || jsonb_build_object('priceP', 1, 'dueSnoozeUntil', to_char(td + 3, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('3d move the day by 16', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-due', 'd', d || jsonb_build_object('dueOn', to_char(td + 16, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('3e snooze 4 days', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-due', 'd', d || jsonb_build_object('dueSnoozeUntil', to_char(td + 4, 'YYYY-MM-DD'),
      'dueSnoozedBy', s_staff::text, 'dueSnoozedByName', 'Desk Ramesh', 'dueSnoozedAt', 1)))), 'ok');
  checks := checks + 5;

  -- ---------------------------------------------------------------- 4. the 9:30 alert: count only, dues audience, urgent
  -- Riya is snoozed (3e); Amit paid; the left member never counts: nothing today.
  fails := fails || pg_temp.t126_is('4a snoozed, paid and left: no member', (select count(*)::text from public._fee_due_members(gid, td)), '0');
  -- On the snooze day she is back.
  fails := fails || pg_temp.t126_is('4b back on the snooze day', (select string_agg(x, ',') from public._fee_due_members(gid, td + 4) x), 'm-riya');
  update public.crm_records set data = data - 'dueSnoozeUntil' where gym_id = gid and kind = 'membership' and id = 'ms-due';
  perform public.fee_due_alerts_run(now());
  perform public.fee_due_alerts_run(now());
  select count(*) into n from public.gym_alerts where gym_id = gid and kind = 'fee_due';
  fails := fails || pg_temp.t126_is('4c once a day', n::text, '1');
  select * into a from public.gym_alerts where gym_id = gid and kind = 'fee_due' limit 1;
  fails := fails || pg_temp.t126_is('4d count words for one', a.line, '1 member has a fee due today.');
  fails := fails || pg_temp.t126_is('4e urgent', a.urgent::text, 'true');
  fails := fails || pg_temp.t126_is('4f dues audience', a.audience, 'dues');
  -- 0127 (owner, 4 Dec 2026): a person ticked as Trainer sees it too.
  fails := fails || pg_temp.t126_is('4g a trainer sees it too (0127)', public._alert_visible(
    jsonb_build_object('gym', gid, 'staff', s_staff, 'owner', false, 'trainer', true), a)::text, 'true');
  fails := fails || pg_temp.t126_is('4h the desk sees it', public._alert_visible(
    jsonb_build_object('gym', gid, 'staff', s_staff, 'owner', false, 'trainer', false), a)::text, 'true');
  fails := fails || pg_temp.t126_is('4i the owner sees it', public._alert_visible(
    jsonb_build_object('gym', gid, 'staff', s_owner, 'owner', true, 'trainer', true), a)::text, 'true');
  checks := checks + 9;

  -- ---------------------------------------------------------------- 5. the owner's switch and the phone's day
  fails := fails || pg_temp.t126_is('5a fee_due days -3 0 3 7', pg_temp.t126_clean('{"fee_due":{"on":true,"days":[-3,0,3,7]}}'),
    '{"fee_due": {"on": true, "days": [7, 3, 0, -3]}}');
  fails := fails || pg_temp.t126_is('5b 8 days before', pg_temp.t126_clean('{"fee_due":{"on":true,"days":[-8]}}'), 'INVALID');
  fails := fails || pg_temp.t126_is('5c five days', pg_temp.t126_clean('{"fee_due":{"on":true,"days":[-3,0,1,3,7]}}'), 'INVALID');
  fails := fails || pg_temp.t126_is('5d phone day: Riya', public._fee_due_on(gid, 'm-riya'), to_char(td, 'YYYY-MM-DD'));
  fails := fails || pg_temp.t126_is('5e phone day: Amit paid', public._fee_due_on(gid, 'm-amit'), null);
  checks := checks + 5;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
