-- R-893 test (0126: no desk discount limit, pay-by day, "Remind me later", the fee_due staff alert, the member's
-- phone switch; 0127: trainers get the alert, the server stamps who, the phone's day up to 30 days after). Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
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
  gid uuid; gid2 uuid; s_owner uuid; s_staff uuid; s_staff2 uuid; ks2 text := 't126-staff2-session';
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
  fails := fails || pg_temp.t126_is('2d offline sale made yesterday, day 60 days after it (today + 59)', pg_temp.t126_push(ks, jsonb_build_array(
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

  -- ---------------------------------------------------------------- 6. 0127: the server stamps who; one move; late days
  -- Plans made here, after a push: Meena (day in 2 days), a cancelled plan, Kabir 20 days late, Old 31 days late.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-meena', '{"fullName":"Meena Iyer","phone":"9811112604"}', 1),
    (gid, 'member', 'm-kabir', '{"fullName":"Kabir Das","phone":"9811112605"}', 1),
    (gid, 'member', 'm-old', '{"fullName":"Old Due","phone":"9811112606"}', 1),
    (gid, 'membership', 'ms-mv', jsonb_build_object('memberId', 'm-meena', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'listPriceP', 450000, 'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'discountReason', 'Festival offer', 'dueOn', to_char(td + 2, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'ms-can', jsonb_build_object('memberId', 'm-meena', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', true,
       'dueOn', to_char(td, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'ms-late', jsonb_build_object('memberId', 'm-kabir', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 40, 'YYYY-MM-DD'), 'endsOn', to_char(td + 50, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td - 20, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'ms-old', jsonb_build_object('memberId', 'm-old', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 40, 'YYYY-MM-DD'), 'endsOn', to_char(td + 50, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td - 31, 'YYYY-MM-DD')), 1);
  -- Another gym with its own member due today.
  insert into public.gyms(name, join_code) values ('T126 Other Gym', 'T126OT') returning gym_id into gid2;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid2, 'plan', 'pl-o2', '{"name":"3 Months","durationUnit":"month","durationCount":3,"priceP":450000,"joiningFeeP":0}', 1),
    (gid2, 'member', 'm-o2', '{"fullName":"Other Gym Member","phone":"9811112607"}', 1),
    (gid2, 'membership', 'ms-o2', jsonb_build_object('memberId', 'm-o2', 'planId', 'pl-o2', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td, 'YYYY-MM-DD')), 1);

  -- A successful day move by the desk, with a made-up "who": the server writes the signed-in person and moves = 1.
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-mv';
  fails := fails || pg_temp.t126_is('6a the desk moves the day once', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-mv', 'd', d || jsonb_build_object('dueOn', to_char(td + 5, 'YYYY-MM-DD'),
      'dueSetBy', s_owner::text, 'dueSetByName', 'Made Up', 'dueSetAt', 1, 'dueMoves', 0)))), 'ok');
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-mv';
  fails := fails || pg_temp.t126_is('6b the server wrote who and moves', concat_ws('/', d->>'dueOn', d->>'dueSetByName',
    (d->>'dueSetBy' = s_staff::text)::text, ((d->>'dueSetAt')::bigint > 1)::text, d->>'dueMoves'),
    concat_ws('/', to_char(td + 5, 'YYYY-MM-DD'), 'Desk Ramesh', 'true', 'true', '1'));
  -- A second move by the desk is refused, even when the device says moves = 0.
  fails := fails || pg_temp.t126_is('6c a second desk move is refused', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-mv', 'd', d || jsonb_build_object('dueOn', to_char(td + 6, 'YYYY-MM-DD'),
      'dueMoves', 0)))), 'OWNER_ONLY');
  -- The owner may move it again; the count goes on.
  fails := fails || pg_temp.t126_is('6d the owner moves it again', pg_temp.t126_push(kop, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-mv', 'd', d || jsonb_build_object('dueOn', to_char(td + 6, 'YYYY-MM-DD'),
      'dueMoves', 0)))), 'ok');
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-mv';
  fails := fails || pg_temp.t126_is('6e owner move stamped', concat_ws('/', d->>'dueSetByName', d->>'dueMoves'), 'Owner Om/2');
  -- "Remind me later" with a made-up "who": the server writes the signed-in person and its own clock.
  fails := fails || pg_temp.t126_is('6f the desk snoozes', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-mv', 'd', d || jsonb_build_object('dueSnoozeUntil', to_char(td + 3, 'YYYY-MM-DD'),
      'dueSnoozedBy', s_owner::text, 'dueSnoozedByName', 'Made Up', 'dueSnoozedAt', 1)))), 'ok');
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-mv';
  fails := fails || pg_temp.t126_is('6g the server wrote who snoozed', concat_ws('/', d->>'dueSnoozedByName',
    (d->>'dueSnoozedBy' = s_staff::text)::text, ((d->>'dueSnoozedAt')::bigint > 1)::text), 'Desk Ramesh/true/true');
  -- A later save that does not touch the snooze keeps the stored who, whatever the device sends.
  fails := fails || pg_temp.t126_is('6h a later save keeps who', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-mv', 'd', d || jsonb_build_object('dueSnoozedByName', 'Made Up', 'dueSetByName', 'Made Up')))), 'ok');
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-mv';
  fails := fails || pg_temp.t126_is('6i who is kept', concat_ws('/', d->>'dueSnoozedByName', d->>'dueSetByName'), 'Desk Ramesh/Owner Om');
  -- A cancelled plan: no day move, no snooze.
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-can';
  fails := fails || pg_temp.t126_is('6j cancelled plan: day move refused', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-can', 'd', d || jsonb_build_object('dueOn', to_char(td + 3, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('6k cancelled plan: snooze refused', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-can', 'd', d || jsonb_build_object('dueSnoozeUntil', to_char(td + 3, 'YYYY-MM-DD'))))), 'OWNER_ONLY');
  -- Another gym (2nd G5 review B2): a desk key always writes in its OWN gym, so the other gym's plan is out of reach.
  -- Its record, sent unchanged (no snooze, nothing else refused), is refused by the gym check alone: plan pl-o2 is not
  -- one of this gym's plans. The same record on this gym's plan (control) is accepted, so the plan's gym is the reason.
  select data into d from public.crm_records where gym_id = gid2 and kind = 'membership' and id = 'ms-o2';
  fails := fails || pg_temp.t126_is('6l another gym: its plan is refused by the gym check', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-o2', 'd', d - 'dueOn'))), 'OWNER_ONLY');
  fails := fails || pg_temp.t126_is('6l2 control: the same record on this gym''s plan is accepted', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-o2', 'd', (d - 'dueOn') || '{"planId":"pl-3m"}'))), 'ok');
  fails := fails || pg_temp.t126_is('6m another gym: its plan untouched', (select (data ? 'dueSnoozeUntil')::text
    from public.crm_records where gym_id = gid2 and kind = 'membership' and id = 'ms-o2'), 'false');
  fails := fails || pg_temp.t126_is('6n another gym: lists apart', concat_ws('/',
    (select string_agg(x, ',') from public._fee_due_members(gid2, td) x), coalesce(public._fee_due_on(gid, 'm-o2'), 'none'),
    (select (count(*) filter (where x = 'm-o2'))::text from public._fee_due_members(gid, td) x)), 'm-o2/none/0');
  fails := fails || pg_temp.t126_is('6n2 another gym: its plan kept its own plan and day', (select concat_ws('/', data->>'planId', data->>'dueOn')
    from public.crm_records where gym_id = gid2 and kind = 'membership' and id = 'ms-o2'), concat_ws('/', 'pl-o2', to_char(td, 'YYYY-MM-DD')));
  -- A new sale with made-up stamps: the server writes who and moves = 0.
  fails := fails || pg_temp.t126_is('6o new sale with made-up stamps', pg_temp.t126_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-fake', 'd', sale || jsonb_build_object('dueOn', to_char(td + 7, 'YYYY-MM-DD'),
      'dueSetBy', s_owner::text, 'dueSetByName', 'Made Up', 'dueSetAt', 1, 'dueMoves', 5)))), 'ok');
  select data into d from public.crm_records where gym_id = gid and kind = 'membership' and id = 'ms-fake';
  fails := fails || pg_temp.t126_is('6p new sale stamped', concat_ws('/', d->>'dueSetByName', (d->>'dueSetBy' = s_staff::text)::text,
    d->>'dueMoves'), 'Desk Ramesh/true/0');
  -- G5 B5: the phone gets the day until 30 days after it (the owner's latest reminder day), not after.
  fails := fails || pg_temp.t126_is('6q phone day: 20 days late is still sent', public._fee_due_on(gid, 'm-kabir'), to_char(td - 20, 'YYYY-MM-DD'));
  fails := fails || pg_temp.t126_is('6r phone day: 31 days late is not', public._fee_due_on(gid, 'm-old'), null);
  fails := fails || pg_temp.t126_is('6s the switch still takes 30 days after', pg_temp.t126_clean('{"fee_due":{"on":true,"days":[30]}}'),
    '{"fee_due": {"on": true, "days": [30]}}');
  -- 2nd G5 review B3: odd dueMoves written by a device before 0127 (made with no signed-in person, as then), in the
  -- other gym, which gets its own desk key for this.
  insert into public.gym_staff(gym_id, name, phone, role) values (gid2, 'Desk Two', '9876512603', 'staff') returning staff_id into s_staff2;
  insert into public.gym_sessions(staff_id, key_hash) values (s_staff2, public._hash_key(ks2));
  perform set_config('forgeai.actor_name', '', true);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid2, 'membership', 'ms-odd1', jsonb_build_object('memberId', 'm-o2', 'planId', 'pl-o2', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td + 2, 'YYYY-MM-DD'), 'dueMoves', 'lots'), 1),
    (gid2, 'membership', 'ms-odd2', jsonb_build_object('memberId', 'm-o2', 'planId', 'pl-o2', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td + 2, 'YYYY-MM-DD'), 'dueMoves', -3), 1),
    (gid2, 'membership', 'ms-odd3', jsonb_build_object('memberId', 'm-o2', 'planId', 'pl-o2', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td + 2, 'YYYY-MM-DD'), 'dueMoves', 1.5), 1),
    (gid2, 'membership', 'ms-odd4', jsonb_build_object('memberId', 'm-o2', 'planId', 'pl-o2', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td + 2, 'YYYY-MM-DD'), 'dueMoves', 9), 1);
  fails := fails || pg_temp.t126_is('6t the clean-up changes the 4 odd plans', public._fee_due_moves_clean(gid2)::text, '4');
  fails := fails || pg_temp.t126_is('6u odd moves cleaned', (select string_agg(data->>'dueMoves', ',' order by id) from public.crm_records
    where gym_id = gid2 and kind = 'membership' and id like 'ms-odd%'), '0,0,0,1');
  fails := fails || pg_temp.t126_is('6v a second run changes nothing', public._fee_due_moves_clean(gid2)::text, '0');
  -- The cleaned plan from text: the desk can move its day once (counted 1), then no more.
  select data into d from public.crm_records where gym_id = gid2 and kind = 'membership' and id = 'ms-odd1';
  fails := fails || pg_temp.t126_is('6w a cleaned plan: one desk move', pg_temp.t126_push(ks2, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-odd1', 'd', d || jsonb_build_object('dueOn', to_char(td + 4, 'YYYY-MM-DD'), 'dueMoves', -9)))), 'ok');
  select data into d from public.crm_records where gym_id = gid2 and kind = 'membership' and id = 'ms-odd1';
  fails := fails || pg_temp.t126_is('6x counted 1, the device''s -9 ignored', d->>'dueMoves', '1');
  fails := fails || pg_temp.t126_is('6y no extra desk move', pg_temp.t126_push(ks2, jsonb_build_array(
    jsonb_build_object('k', 'membership', 'id', 'ms-odd1', 'd', d || jsonb_build_object('dueOn', to_char(td + 5, 'YYYY-MM-DD'), 'dueMoves', -9)))), 'OWNER_ONLY');
  checks := checks + 28;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
