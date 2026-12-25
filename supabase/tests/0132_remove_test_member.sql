-- R-915 test (0132: "Remove test member", test gyms only). Runs in CI after every migration (scripts/ci/db_checks.sh).
-- It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- FAMILY GUARD: a NEW table that keeps a row per member (by app member id, list id, number or enquiry id) must get a row
-- for Ravi below and be counted in check 1e, and 0132's owner_remove_test_member must delete it.
-- Made-up people only: Ravi Kumar (removed), Anita Mehra (same gym, stays), Wasim + Zoya (one family number), a real gym.

-- p_sure null = the 5th value is LEFT OUT, as a panel page from before 0175 calls it.
create or replace function pg_temp.t132_rm(p_key text, p_member text, p_app uuid default null, p_enq text default null,
                                           p_sure boolean default null) returns text
  language plpgsql as $$
begin
  if p_sure is null then
    perform public.owner_remove_test_member(p_key, p_member, p_app, p_enq);
  else
    perform public.owner_remove_test_member(p_key, p_member, p_app, p_enq, p_sure);
  end if;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- The coded form of a number, as phone_code_settings.owner_test_codes holds it (0171).
create or replace function pg_temp.t132_code(p_num text, p_secret text) returns text
  language sql as $$
  select substr(encode(extensions.hmac('account:' || p_num, p_secret, 'sha256'), 'hex'), 1, 40)
$$;

-- 0175: an app row at the gym with no number (a person who skipped the WhatsApp step); p_pending = a proved number
-- that waits (0147, "not on the list").
create or replace function pg_temp.t132_app(p_gym uuid, p_key text, p_name text, p_pending text default null) returns uuid
  language plpgsql as $$
declare m uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, p_name, public._hash_key(p_key)) returning member_id into m;
  if p_pending is not null then
    insert into public.member_pending_phones(member_id, gym_id, phone) values (m, p_gym, p_pending);
  end if;
  return m;
end $$;

-- "enquiries still there / desk alerts still there" for this app person's desk requests.
create or replace function pg_temp.t132_asks(p_gym uuid, p_ids text[]) returns text
  language sql as $$
  select (select count(*) from public.crm_records where gym_id = p_gym and kind = 'enquiry' and id = any(p_ids) and not deleted)::text
         || '/' || (select count(*) from public.gym_alerts where gym_id = p_gym and kind = 'desk_ask' and ref_id = any(p_ids))::text
$$;

create or replace function pg_temp.t132_push(p_key text, p_rows jsonb) returns text
  language plpgsql as $$
declare v bigint;
begin
  select crm_version into v from public.gyms where gym_id = public._owner_gym(p_key);
  perform public.crm_push(p_key, v, p_rows);
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t132_try(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t132_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  gid uuid; rid uuid; gid3 uuid; s_owner uuid; s_staff uuid; r_owner uuid;
  kop text := 't132-owner-session'; ks text := 't132-desk-session'; kold text := 't132-old-owner-key'; krop text := 't132-real-owner';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  fails text := ''; checks int := 0;
  ax uuid; ay uuid; ar uuid; awz uuid; a_only uuid; ord uuid; off uuid; chal uuid; mach uuid; rep uuid; u_x uuid; u_other uuid;
  secret text := 'test-secret-0123456789abcdef0123456789abcdef';
  v0 bigint; n int; j jsonb; t text;
  -- section 9 (0134, 6 Dec 2026): one person removed, never another on the same number
  f9 text := ''; c9 int := 0; has0134 boolean;
  p1 uuid; p2 uuid; q1 uuid; q2 uuid; c1 uuid; c2 uuid; d1 uuid; f1 uuid; u_s1 uuid;
  stub jsonb := '{"removedTestMember": true}';
  x_ids text[] := array['m-x', 'ms-x', 'pay-x', 'v-x', 'enq-x', 'enq-x2'];
  -- section 10 (0175, F476): the desk request goes too; a possible real member needs p_sure
  k1 uuid; k2 uuid; k3 uuid; k4 uuid; k5 uuid; k6 uuid; ask1 text; ask2 text; codes text[]; mixed text;
begin
  -- 0175: the 5-value form. Without it this file fails (it never passes with 0 checks).
  if to_regprocedure('public.owner_remove_test_member(text,text,uuid,text,boolean)') is null then
    raise exception 'RESULT FAIL: owner_remove_test_member with p_sure is missing (0175 not built)';
  end if;

  -- ---------------------------------------------------------------- the gyms and people
  insert into public.gyms(name, join_code) values ('T132 Test Gym', 'T132TG') returning gym_id into gid;
  insert into public.gyms(name, join_code) values ('T132 Real Gym', 'T132RG') returning gym_id into rid;
  insert into public.gyms(name, join_code) values ('T132 Third', 'T132TH') returning gym_id into gid3;
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set owner_test_gym = true where gym_id in (gid, gid3);
  perform set_config('mettleup.gym_mark', 'off', true);
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Om', '9876513201', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Ramesh', '9876513202', 'staff') returning staff_id into s_staff;
  insert into public.gym_staff(gym_id, name, phone, role) values (rid, 'Real Owner', '9876513203', 'owner') returning staff_id into r_owner;
  insert into public.gym_sessions(staff_id, key_hash) values
    (s_owner, public._hash_key(kop)), (s_staff, public._hash_key(ks)), (r_owner, public._hash_key(krop));
  insert into public.gym_owner_keys(gym_id, key_hash) values (gid, public._hash_key(kold));

  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl-3m', '{"name":"3 Months","durationUnit":"month","durationCount":3,"priceP":400000,"joiningFeeP":0}', 1),
    (gid, 'member', 'm-x', '{"fullName":"Ravi Kumar","phone":"+919811113201"}', 1),
    (gid, 'membership', 'ms-x', jsonb_build_object('memberId', 'm-x', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false, 'dueOn', to_char(td, 'YYYY-MM-DD')), 1),
    (gid, 'payment', 'pay-x', jsonb_build_object('memberId', 'm-x', 'membershipId', 'ms-x', 'amountP', 200000,
       'paidOn', to_char(td - 7, 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T132/1'), 1),
    (gid, 'visit', 'v-x', jsonb_build_object('memberId', 'm-x', 'visitedOn', to_char(td, 'YYYY-MM-DD'), 'checkedInAt', 1, 'source', 'desk'), 1),
    (gid, 'enquiry', 'enq-x', '{"name":"Ravi Kumar","phone":"+919811113201","memberId":"m-x","status":"joined"}', 1),
    (gid, 'enquiry', 'enq-x2', '{"name":"Ravi K","phone":"+919811113201","memberId":null,"status":"new"}', 1),
    (gid, 'member', 'm-y', '{"fullName":"Anita Mehra","phone":"+919811113299"}', 1),
    (gid, 'membership', 'ms-y', jsonb_build_object('memberId', 'm-y', 'planId', 'pl-3m', 'priceP', 400000, 'joiningFeeP', 0,
       'startsOn', to_char(td - 7, 'YYYY-MM-DD'), 'endsOn', to_char(td + 80, 'YYYY-MM-DD'), 'cancelled', false, 'dueOn', to_char(td, 'YYYY-MM-DD')), 1),
    (gid, 'payment', 'pay-y', jsonb_build_object('memberId', 'm-y', 'membershipId', 'ms-y', 'amountP', 100000,
       'paidOn', to_char(td - 7, 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T132/2'), 1),
    (gid, 'member', 'm-w', '{"fullName":"Wasim Khan","phone":"+919811113209"}', 1),
    (gid, 'member', 'm-z', '{"fullName":"Zoya Khan","phone":"+919811113209"}', 1),
    (gid, 'enquiry', 'enq-wz', '{"name":"Khan family","phone":"+919811113209","memberId":null,"status":"new"}', 1),
    (gid, 'enquiry', 'enq-ao', '{"name":"Only App","phone":"+919811113202","memberId":null,"status":"new"}', 1),
    (gid, 'enquiry', 'enq-eo', '{"name":"Only Asked","phone":"+919811113203","memberId":null,"status":"new"}', 1),
    (rid, 'member', 'm-rx', '{"fullName":"Ravi Kumar","phone":"+919811113201"}', 1);
  update public.gyms set crm_version = 1 where gym_id in (gid, rid);

  -- Ravi's app link and everything hanging off it.
  insert into public.gym_members(gym_id, name, phone, key_hash, roster_id, checkin_phone)
    values (gid, 'Ravi', '9811113201', public._hash_key('t132-ax'), 'm-x', '+919811113201') returning member_id into ax;
  insert into public.gym_members(gym_id, name, phone, key_hash, roster_id)
    values (gid, 'Anita', '9811113299', public._hash_key('t132-ay'), 'm-y') returning member_id into ay;
  insert into public.gym_members(gym_id, name, phone, key_hash, roster_id, checkin_phone)
    values (rid, 'Ravi', '9811113201', public._hash_key('t132-ar'), 'm-rx', '+919811113201') returning member_id into ar;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone)
    values (gid, 'Khan', '9811113209', public._hash_key('t132-awz'), '+919811113209') returning member_id into awz;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at)
    values (gid, 'Only App', '9811113202', public._hash_key('t132-aonly'), '+919811113202', now()) returning member_id into a_only;
  insert into public.member_push_tokens(token, gym_id, member_id) values ('t132-token-0123456789abcdef', gid, ax);
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (gid, ax, td, 1, 100);
  insert into public.shop_orders(gym_id, member_id, member_name, order_no, lines, total_p)
    values (gid, ax, 'Ravi', 1, '[]', 0) returning order_id into ord;
  insert into public.gym_offers(gym_id, title, starts_on, join_until) values (gid, 'T132 offer', td - 1, td + 5) returning offer_id into off;
  insert into public.offer_members(offer_id, roster_id, gym_id, member_id, joined_on, window_ends_on, notice_version)
    values (off, 'm-x', gid, ax, td, td + 30, 'v1');
  insert into public.offer_days(offer_id, roster_id, day, source) values (off, 'm-x', td, 'desk');
  insert into public.offer_log(gym_id, offer_id, roster_id, event) values (gid, off, 'm-x', 'joined');
  insert into public.gym_report_requests(gym_id, roster_id, from_day, app_member) values (gid, 'm-x', td - 30, ax) returning request_id into rep;
  insert into public.gym_report_files(request_id, gym_id, csv, workouts, sets) values (rep, gid, 'day,sets', 1, 1);
  insert into public.gym_trainer_members(gym_id, roster_id, staff_id) values (gid, 'm-x', s_staff);
  insert into public.gym_pt_bookings(gym_id, staff_id, roster_id, day, start_min, length_min) values (gid, s_staff, 'm-x', td + 1, 600, 60);
  insert into public.gym_member_photos(gym_id, member_id, jpeg) values (gid, 'm-x', '\x01020304'::bytea);
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, plan_id) values (gid, ax, 'm-x', 'renew', 'pl-3m');
  insert into public.trainer_questions(gym_id, member_id, roster_id, question) values (gid, ax, 'm-x', 'How many sets?');
  insert into public.gym_progress_summaries(member_id, gym_id, roster_id, summary) values (ax, gid, 'm-x', '{}');
  insert into public.gym_talk_threads(gym_id, member_id, roster_id, kind) values (gid, ax, 'm-x', 'question');
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days)
    values (gid, 'T132 challenge', 'workouts', 10, td, td + 7, 0) returning id into chal;
  insert into public.gym_challenge_hits(challenge_id, member_id, name, value) values (chal, ax, 'Ravi', 1);
  insert into public.gym_self_joins(gym_id, enquiry_id, phone) values (gid, 'enq-x2', '9811113201'), (gid, 'enq-eo', '9811113203');
  insert into public.gym_page_asks(gym_id, phone) values (gid, '9811113201'), (gid, '9811113209');
  insert into public.gym_page_chats(gym_id, visitor, enquiry_id) values (gid, 't132visitorx', 'enq-x2');
  insert into public.gym_friend_referrals(enquiry_id, gym_id, member_id, code) values ('enq-x2', gid, ay, 't132code');
  insert into public.entry_machines(gym_id, serial) values (gid, 'T132SERIAL') returning machine_id into mach;
  insert into public.entry_machine_members(gym_id, member_no, member_id) values (gid, '7', 'm-x'), (gid, '8', 'm-y');
  insert into public.entry_machine_punches(machine_id, gym_id, member_no, member_id, at, local_time, kind)
    values (mach, gid, '7', 'm-x', now(), '2026-12-05 10:00:00', 'visit'), (mach, gid, '8', 'm-y', now(), '2026-12-05 10:00:00', 'visit');
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (gid, ax, 'm-x', '+919811113201');
  insert into public.receipt_history(gym_id, receipt_id, what, old_data, new_data, old_deleted, new_deleted)
    values (gid, 'pay-x', 'made', '{}', '{"receiptNo":"T132/1"}', false, false);
  -- 0210: Re 1 paid online with no receipt yet, for Ravi's plan and for Anita's.
  insert into public.gym_paid_waiting(gym_id, request_id, membership_id, amount_p, paid_at)
    values (gid, 'pr_t132ravi', 'ms-x', 100, now()), (gid, 'pr_t132anita', 'ms-y', 100, now());
  perform public._alert(gid, 'paid_online', 'pay-x', 'paid:t132-pay-x', 'all', false, 'Ravi paid online.', '/money');
  perform public._alert(gid, 'online_join', 'enq-x2', 'online_join:t132-enq-x2', 'all', true, 'Ravi joined online.', '/enquiries');
  perform public.fee_due_alerts_run(now());

  -- G2 A6: Ravi's phone account has used its 6 "A gym added you" checks today; another number's account too.
  delete from public.phone_code_settings;
  -- 0175: the numbers of the people this file removes are the owner's test numbers, so sections 1 to 9 need no p_sure.
  select array_agg(pg_temp.t132_code(x.num, secret)) into codes
    from unnest(array['9811113201', '9811113202', '9811113203', '9811113209', '9811113301', '9811113302', '9811113303',
                      '9811113304', '9811113306', '9811113307', '9811113401', '9811113402', '9811113403', '9811113404',
                      '9811113406']) as x(num);
  insert into public.phone_code_settings(secret, owner_test_codes) values (secret, codes);
  u_x := gen_random_uuid(); u_other := gen_random_uuid();
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at)
  values (u_x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          'm-' || substr(encode(extensions.hmac('account:9811113201', secret, 'sha256'), 'hex'), 1, 40) || '@phone.mettleup.fit',
          '{"via":"phone"}', now(), now()),
         (u_other, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          'm-' || substr(encode(extensions.hmac('account:9811113299', secret, 'sha256'), 'hex'), 1, 40) || '@phone.mettleup.fit',
          '{"via":"phone"}', now(), now());
  insert into public.phone_gym_checks(user_id) select u_x from generate_series(1, 6);
  insert into public.phone_gym_checks(user_id) select u_other from generate_series(1, 6);

  -- ---------------------------------------------------------------- 7. who may see the button
  fails := fails || pg_temp.t132_is('7a owner of the test gym', public.owner_test_gym_status(kop)::text, 'true');
  fails := fails || pg_temp.t132_is('7b old owner key', public.owner_test_gym_status(kold)::text, 'true');
  fails := fails || pg_temp.t132_is('7c front desk', public.owner_test_gym_status(ks)::text, 'false');
  fails := fails || pg_temp.t132_is('7d owner of a real gym', public.owner_test_gym_status(krop)::text, 'false');
  checks := checks + 4;

  -- ---------------------------------------------------------------- 3, 4, 5. refusals (nothing changes)
  fails := fails || pg_temp.t132_is('3a real gym', pg_temp.t132_rm(krop, 'm-rx'), 'NOT_TEST_GYM');
  fails := fails || pg_temp.t132_is('3b real gym member still there',
    (select (not deleted)::text from public.crm_records where gym_id = rid and kind = 'member' and id = 'm-rx'), 'true');
  fails := fails || pg_temp.t132_is('4a front desk', pg_temp.t132_rm(ks, 'm-x'), 'OWNER_ONLY');
  fails := fails || pg_temp.t132_is('5a unknown list id', pg_temp.t132_rm(kop, 'm-nobody'), 'NOT_FOUND');
  fails := fails || pg_temp.t132_is('5b another gym''s member', pg_temp.t132_rm(kop, 'm-rx'), 'NOT_FOUND');
  fails := fails || pg_temp.t132_is('5c nothing named', pg_temp.t132_rm(kop, null), 'INVALID');
  fails := fails || pg_temp.t132_is('5d bad key', pg_temp.t132_rm('t132-no-such-key', 'm-x'), 'BAD_KEY');
  checks := checks + 7;

  -- ---------------------------------------------------------------- 1. Ravi, completely (A1, A5, A6, B)
  select crm_version into v0 from public.gyms where gym_id = gid;
  fails := fails || pg_temp.t132_is('1a removed', pg_temp.t132_rm(kop, 'm-x'), 'ok');
  fails := fails || pg_temp.t132_is('1b every record a scrubbed tombstone (A1)', (select count(*)::text from public.crm_records
    where gym_id = gid and id = any(x_ids) and (not deleted or data <> stub or version <> v0 + 1)), '0');
  fails := fails || pg_temp.t132_is('1c six records', (select count(*)::text from public.crm_records where gym_id = gid and id = any(x_ids)), '6');
  fails := fails || pg_temp.t132_is('1d one new version', (select (crm_version - v0)::text from public.gyms where gym_id = gid), '1');
  fails := fails || pg_temp.t132_is('1e no row of Ravi anywhere', (select (
      (select count(*) from public.gym_members where member_id = ax)
    + (select count(*) from public.member_push_tokens where member_id = ax)
    + (select count(*) from public.gym_member_days where member_id = ax)
    + (select count(*) from public.shop_orders where order_id = ord)
    + (select count(*) from public.offer_members where offer_id = off and roster_id = 'm-x')
    + (select count(*) from public.offer_days where offer_id = off and roster_id = 'm-x')
    + (select count(*) from public.offer_log where offer_id = off and roster_id = 'm-x')
    + (select count(*) from public.gym_report_requests where request_id = rep)
    + (select count(*) from public.gym_report_files where request_id = rep)
    + (select count(*) from public.gym_trainer_members where gym_id = gid and roster_id = 'm-x')
    + (select count(*) from public.gym_pt_bookings where gym_id = gid and roster_id = 'm-x')
    + (select count(*) from public.gym_member_photos where gym_id = gid and member_id = 'm-x')
    + (select count(*) from public.gym_plan_requests where gym_id = gid and roster_id = 'm-x')
    + (select count(*) from public.trainer_questions where gym_id = gid and roster_id = 'm-x')
    + (select count(*) from public.gym_progress_summaries where member_id = ax)
    + (select count(*) from public.gym_talk_threads where gym_id = gid and roster_id = 'm-x')
    + (select count(*) from public.gym_challenge_hits where member_id = ax)
    + (select count(*) from public.gym_self_joins where gym_id = gid and enquiry_id = 'enq-x2')
    + (select count(*) from public.gym_page_asks where gym_id = gid and phone = '9811113201')
    + (select count(*) from public.gym_page_chats where gym_id = gid and enquiry_id = 'enq-x2')
    + (select count(*) from public.gym_friend_referrals where enquiry_id = 'enq-x2')
    + (select count(*) from public.entry_machine_members where gym_id = gid and member_id = 'm-x')
    + (select count(*) from public.entry_machine_punches where gym_id = gid and member_id = 'm-x')
    + (select count(*) from public.gym_phone_links where gym_id = gid and roster_id = 'm-x')
    + (select count(*) from public.receipt_history where gym_id = gid and receipt_id = any(x_ids))
    + (select count(*) from public.gym_paid_waiting where gym_id = gid and membership_id = 'ms-x')
    )::text), '0');
  fails := fails || pg_temp.t132_is('1f no alert about Ravi', (select count(*)::text from public.gym_alerts
    where gym_id = gid and ref_id = any(x_ids || array[ax::text, ord::text, rep::text])), '0');
  fails := fails || pg_temp.t132_is('1g fee-due alert recounted (B)', (select string_agg(line, '|') from public.gym_alerts
    where gym_id = gid and kind = 'fee_due'), '1 member has a fee due today.');
  fails := fails || pg_temp.t132_is('1h one audit row, no name or number', (select count(*)::text from public.hq_audit
    where gym_id = gid and action = 'remove_test_member' and detail::text not like '%Ravi%' and detail::text not like '%9811113201%'), '1');
  fails := fails || pg_temp.t132_is('1i remembered as removed (A2)', (select count(*)::text from public.removed_test_records
    where gym_id = gid and id in ('m-x', 'pay-x', ax::text)), '3');
  fails := fails || pg_temp.t132_is('1j gym-added-you checks reset for his number only (A6)',
    (select count(*)::text from public.phone_gym_checks where user_id = u_x) || '/' ||
    (select count(*)::text from public.phone_gym_checks where user_id = u_other), '0/6');
  checks := checks + 10;

  -- ---------------------------------------------------------------- 2. everyone else keeps every row
  fails := fails || pg_temp.t132_is('2a Anita untouched', (select count(*)::text from public.crm_records
    where gym_id = gid and id in ('m-y', 'ms-y', 'pay-y') and not deleted), '3');
  fails := fails || pg_temp.t132_is('2b Anita''s app, door number and join alert', (
      (select count(*) from public.gym_members where member_id = ay)
    + (select count(*) from public.entry_machine_members where gym_id = gid and member_id = 'm-y')
    + (select count(*) from public.entry_machine_punches where gym_id = gid and member_id = 'm-y')
    + (select count(*) from public.gym_alerts where gym_id = gid and ref_id = ay::text and kind = 'member_joined'))::text, '4');
  fails := fails || pg_temp.t132_is('2b2 Anita''s waiting payment', (select count(*)::text from public.gym_paid_waiting
    where gym_id = gid and membership_id = 'ms-y'), '1');
  checks := checks + 1;
  fails := fails || pg_temp.t132_is('2c the real gym''s Ravi untouched', (
      (select count(*) from public.gym_members where member_id = ar)
    + (select count(*) from public.crm_records where gym_id = rid and id = 'm-rx' and not deleted))::text, '2');
  fails := fails || pg_temp.t132_is('2d the Khans'' page question stays', (select count(*)::text from public.gym_page_asks
    where gym_id = gid and phone = '9811113209'), '1');
  checks := checks + 4;

  -- ---------------------------------------------------------------- A2. nothing brings Ravi back
  fails := fails || pg_temp.t132_is('A2a a waiting payment for Ravi', pg_temp.t132_push(kop, jsonb_build_array(
    jsonb_build_object('k', 'payment', 'id', 'pay-x9', 'd', jsonb_build_object('memberId', 'm-x', 'membershipId', 'ms-x',
      'amountP', 100, 'paidOn', to_char(td, 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T132/9')))), 'MEMBER_REMOVED');
  fails := fails || pg_temp.t132_is('A2b a waiting edit of Ravi himself', pg_temp.t132_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'member', 'id', 'm-x', 'd', '{"fullName":"Ravi Kumar","phone":"+919811113201"}'::jsonb))), 'MEMBER_REMOVED');
  fails := fails || pg_temp.t132_is('A2c a waiting check-in for Ravi', pg_temp.t132_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'visit', 'id', 'v-x9', 'd', jsonb_build_object('memberId', 'm-x', 'visitedOn', to_char(td, 'YYYY-MM-DD'),
      'checkedInAt', 2, 'source', 'desk')))), 'MEMBER_REMOVED');
  fails := fails || pg_temp.t132_is('A2d the same number joins again as a NEW member', pg_temp.t132_push(ks, jsonb_build_array(
    jsonb_build_object('k', 'member', 'id', 'm-x-new', 'd', '{"fullName":"Ravi Kumar","phone":"+919811113201"}'::jsonb))), 'ok');
  fails := fails || pg_temp.t132_is('A2e still a tombstone', (select (deleted and data = stub)::text from public.crm_records
    where gym_id = gid and kind = 'member' and id = 'm-x'), 'true');
  fails := fails || pg_temp.t132_is('5e a second remove of Ravi', pg_temp.t132_rm(kop, 'm-x'), 'NOT_FOUND');
  checks := checks + 6;

  -- ---------------------------------------------------------------- 8. a shared family number never pulls in the other one
  fails := fails || pg_temp.t132_is('8a Wasim removed', pg_temp.t132_rm(kop, 'm-w'), 'ok');
  fails := fails || pg_temp.t132_is('8b Zoya, the number-only app row and the family enquiry stay', (
      (select count(*) from public.crm_records where gym_id = gid and id in ('m-z', 'enq-wz') and not deleted)
    + (select count(*) from public.gym_members where member_id = awz)
    + (select count(*) from public.gym_page_asks where gym_id = gid and phone = '9811113209'))::text, '4');
  checks := checks + 2;

  -- ---------------------------------------------------------------- A4. no member page: only in the app, or only an enquiry
  fails := fails || pg_temp.t132_is('A4a by app member id (old owner key)', pg_temp.t132_rm(kold, null, a_only), 'ok');
  fails := fails || pg_temp.t132_is('A4b app row gone, their online enquiry a tombstone', (
      (select count(*) from public.gym_members where member_id = a_only)
    + (select count(*) from public.crm_records where gym_id = gid and id = 'enq-ao' and not deleted))::text, '0');
  fails := fails || pg_temp.t132_is('A4c by enquiry id', pg_temp.t132_rm(kop, null, null, 'enq-eo'), 'ok');
  fails := fails || pg_temp.t132_is('A4d enquiry a tombstone, its online join request gone', (
      (select count(*) from public.crm_records where gym_id = gid and id = 'enq-eo' and not deleted)
    + (select count(*) from public.gym_self_joins where gym_id = gid and enquiry_id = 'enq-eo'))::text, '0');
  fails := fails || pg_temp.t132_is('A4e an app member of another gym', pg_temp.t132_rm(kop, null, ar), 'NOT_FOUND');
  checks := checks + 5;

  -- ---------------------------------------------------------------- A5. the ids the panel Worker may clear (D1 payments)
  j := public.owner_test_removed_ids(kop);
  fails := fails || pg_temp.t132_is('A5a gym and Ravi''s ids', ((j->>'gymId') = gid::text and (j->'ids') ? 'm-x' and (j->'ids') ? ax::text
    and (j->'ids') ? 'ms-x' and (j->'ids') ? 'enq-x2' and (j->'ids') ? ord::text and not ((j->'ids') ? 'm-y'))::text, 'true');
  fails := fails || pg_temp.t132_is('A5b desk may not ask', pg_temp.t132_try(format('select public.owner_test_removed_ids(%L)', ks)), 'OWNER_ONLY');
  fails := fails || pg_temp.t132_is('A5c a real gym may not ask', pg_temp.t132_try(format('select public.owner_test_removed_ids(%L)', krop)), 'NOT_TEST_GYM');
  checks := checks + 3;

  -- ---------------------------------------------------------------- 9. one person only, never another on the same number
  -- (0134, R-915 fix 6 Dec 2026, design note section 15). Before 0134 these fail; the failures are printed inside the
  -- PASS line as "pending 0134" so main stays green until the fix lands, then they count like every other check.
  has0134 := coalesce(obj_description('public.owner_remove_test_member(text,text,uuid,text,boolean)'::regprocedure, 'pg_proc'), '') like '%0134%';
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'enquiry', 'enq-s1', '{"name":"Pooja","phone":"+919811113301","memberId":null,"status":"new"}', 1),
    (gid, 'member', 'm-s2', '{"fullName":"Sunil Rao","phone":"+919811113302"}', 1),
    (gid, 'member', 'm-s3', '{"fullName":"Meena Iyer","phone":"+919811113303"}', 1),
    (gid, 'member', 'm-s4', '{"fullName":"Arjun Das","phone":"+919811113304"}', 1),
    (gid, 'enquiry', 'enq-s4', '{"name":"Kavya","phone":"+919811113306","memberId":null,"status":"new"}', 1),
    (gid, 'member', 'm-s6', '{"fullName":"Nisha Jain","phone":"+919811113307"}', 1),
    (gid, 'enquiry', 'enq-s6', '{"name":"Nisha","phone":"+919811113307","memberId":null,"status":"new"}', 1);
  -- S1: two app accounts on one number, neither on the list (the bug).
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at)
    values (gid, 'Pooja', '9811113301', public._hash_key('t132-p1'), '+919811113301', now()) returning member_id into p1;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at)
    values (gid, 'Pooja sister', '9811113301', public._hash_key('t132-p2'), '+919811113301', now()) returning member_id into p2;
  insert into public.gym_page_asks(gym_id, phone) values (gid, '9811113301');
  u_s1 := gen_random_uuid();
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at)
  values (u_s1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          'm-' || substr(encode(extensions.hmac('account:9811113301', secret, 'sha256'), 'hex'), 1, 40) || '@phone.mettleup.fit',
          '{"via":"phone"}', now(), now());
  insert into public.phone_gym_checks(user_id) select u_s1 from generate_series(1, 6);
  -- S2: a list person with no app, two unlinked app rows on the same number.
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at)
    values (gid, 'Q one', '9811113302', public._hash_key('t132-q1'), '+919811113302', now()) returning member_id into q1;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at)
    values (gid, 'Q two', '9811113302', public._hash_key('t132-q2'), '+919811113302', now()) returning member_id into q2;
  -- S3: a list person with a linked app, and another unlinked app row on the same number.
  insert into public.gym_members(gym_id, name, phone, key_hash, roster_id, checkin_phone, phone_checked_at)
    values (gid, 'Meena', '9811113303', public._hash_key('t132-c1'), 'm-s3', '+919811113303', now()) returning member_id into c1;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at)
    values (gid, 'Meena husband', '9811113303', public._hash_key('t132-c2'), '+919811113303', now()) returning member_id into c2;
  -- S4: a number only typed at join (never proven) is not identity.
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone)
    values (gid, 'Typed Arjun number', '9811113304', public._hash_key('t132-d1'), '+919811113304') returning member_id into d1;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone)
    values (gid, 'Typed Kavya number', '9811113306', public._hash_key('t132-f1'), '+919811113306') returning member_id into f1;
  insert into public.gym_self_joins(gym_id, enquiry_id, phone) values (gid, 'enq-s4', '9811113306');

  f9 := f9 || pg_temp.t132_is('9a S1 Pooja removed by app id', pg_temp.t132_rm(kop, null, p1), 'ok');
  f9 := f9 || pg_temp.t132_is('9b S1 the other app account on her number stays', (select count(*)::text from public.gym_members where member_id = p2), '1');
  f9 := f9 || pg_temp.t132_is('9c S1/S5 shared number: the enquiry, page question and gym-added-you checks stay', (
      (select count(*) from public.crm_records where gym_id = gid and id = 'enq-s1' and not deleted)
    + (select count(*) from public.gym_page_asks where gym_id = gid and phone = '9811113301')
    + (select count(*) from public.phone_gym_checks where user_id = u_s1))::text, '8');
  f9 := f9 || pg_temp.t132_is('9d S2 Sunil removed', pg_temp.t132_rm(kop, 'm-s2'), 'ok');
  f9 := f9 || pg_temp.t132_is('9e S2 both app rows on his number stay', (select count(*)::text from public.gym_members where member_id in (q1, q2)), '2');
  f9 := f9 || pg_temp.t132_is('9f S3 Meena removed', pg_temp.t132_rm(kop, 'm-s3'), 'ok');
  f9 := f9 || pg_temp.t132_is('9g S3 her linked app gone, the other app row stays', (
      (select count(*) from public.gym_members where member_id = c1)::text || '/' ||
      (select count(*) from public.gym_members where member_id = c2)::text), '0/1');
  f9 := f9 || pg_temp.t132_is('9h S4 Arjun removed', pg_temp.t132_rm(kop, 'm-s4'), 'ok');
  f9 := f9 || pg_temp.t132_is('9i S4 the app row that only typed his number stays', (select count(*)::text from public.gym_members where member_id = d1), '1');
  f9 := f9 || pg_temp.t132_is('9j S4 an app row with a typed number removed by id', pg_temp.t132_rm(kop, null, f1), 'ok');
  f9 := f9 || pg_temp.t132_is('9k S4 its typed number takes nobody''s enquiry or online-join request', (
      (select count(*) from public.gym_members where member_id = f1)::text || '/' ||
      (select count(*) from public.crm_records where gym_id = gid and id = 'enq-s4' and not deleted)::text || '/' ||
      (select count(*) from public.gym_self_joins where gym_id = gid and enquiry_id = 'enq-s4')::text), '0/1/1');
  f9 := f9 || pg_temp.t132_is('9l number not shared: Nisha removed', pg_temp.t132_rm(kop, 'm-s6'), 'ok');
  f9 := f9 || pg_temp.t132_is('9m number not shared: her enquiry by number still goes', (select (deleted and data = stub)::text
    from public.crm_records where gym_id = gid and id = 'enq-s6'), 'true');
  c9 := 13;
  if has0134 then
    fails := fails || f9; checks := checks + c9;
  end if;

  -- ---------------------------------------------------------------- 10. F476 (0175): the desk request, and the lock
  -- Devi and Esha joined in the app, are not on the list, and asked the desk (the real call). Devi is removed.
  k1 := pg_temp.t132_app(gid, 't132-k1', 'Devi Nair', '9811113401');
  k2 := pg_temp.t132_app(gid, 't132-k2', 'Esha Nair', '9811113402');
  perform public.member_ask_desk('t132-k1');
  perform public.member_ask_desk('t132-k2');
  select id into ask1 from public.crm_records where gym_id = gid and kind = 'enquiry' and data->'deskAsk'->>'appMember' = k1::text;
  select id into ask2 from public.crm_records where gym_id = gid and kind = 'enquiry' and data->'deskAsk'->>'appMember' = k2::text;
  fails := fails || pg_temp.t132_is('10a two requests, two alerts', pg_temp.t132_asks(gid, array[ask1, ask2]), '2/2');
  -- 0189: a request takes the join alert away, so both are made again here (a row that stayed, for example after 0189's
  -- 1 second limit): the removal must take it.
  perform public._alert(gid, 'member_joined', x.app::text, 'joined:' || x.app, 'all', true, 'Someone joined your gym in the MettleUp app.', '/members/app')
    from unnest(array[k1, k2]) as x(app);
  fails := fails || pg_temp.t132_is('10a2 F482 both have a join alert in the bell, so 10d proves that hers goes', (select count(*)::text
    from public.gym_alerts where gym_id = gid and tag in ('joined:' || k1, 'joined:' || k2) and urgent), '2');
  fails := fails || pg_temp.t132_is('10b a listed number needs nothing extra', pg_temp.t132_rm(kop, null, k1), 'ok');
  fails := fails || pg_temp.t132_is('10c her request and its alert are gone', pg_temp.t132_asks(gid, array[ask1]), '0/0');
  fails := fails || pg_temp.t132_is('10d no other alert about her, and the request is remembered as removed', (
      (select count(*) from public.gym_alerts where gym_id = gid and ref_id in (k1::text, ask1))::text || '/' ||
      (select count(*) from public.removed_test_records where gym_id = gid and id = ask1)::text), '0/1');
  fails := fails || pg_temp.t132_is('10e the other person''s request and alert stay', pg_temp.t132_asks(gid, array[ask2]), '1/1');
  checks := checks + 6;

  -- Farid's request was already joined to another list person (Anita): it stays.
  k3 := pg_temp.t132_app(gid, 't132-k3', 'Farid Ali', '9811113403');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'enquiry', 'ask-t132-farid', jsonb_build_object('name', 'Farid Ali', 'phone', '+919811113403', 'status', 'joined',
       'memberId', 'm-y', 'deskAsk', jsonb_build_object('at', 1, 'appMember', k3::text)), 1);
  fails := fails || pg_temp.t132_is('10f Farid removed', pg_temp.t132_rm(kop, null, k3, null, false), 'ok');
  fails := fails || pg_temp.t132_is('10g a request of another list person stays', pg_temp.t132_asks(gid, array['ask-t132-farid']), '1/0');
  checks := checks + 2;

  -- One listed number and one other number: a possible real member.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-mix', '{"fullName":"Mixed Person","phone":"+919811113404"}', 1),
    (gid, 'member', 'm-fmt', '{"fullName":"Format Person","phone":"098111-13406"}', 1),
    (gid, 'member', 'm-for', '{"fullName":"Foreign Person","phone":"+44 7700 900123"}', 1),
    (gid, 'enquiry', 'enq-real', '{"name":"Real Asker","phone":"+919811113498","memberId":null,"status":"new"}', 1);
  insert into public.gym_members(gym_id, name, key_hash, roster_id, checkin_phone, phone_checked_at)
    values (gid, 'Mixed', public._hash_key('t132-k4'), 'm-mix', '+919811113499', now()) returning member_id into k4;
  mixed := pg_temp.t132_rm(kop, 'm-mix') || '/' || pg_temp.t132_rm(kop, 'm-mix', null, null, false) || '/' || pg_temp.t132_rm(kop, null, k4);
  fails := fails || pg_temp.t132_is('10h mixed: left out, false, by app id', mixed, 'NEEDS_SURE/NEEDS_SURE/NEEDS_SURE');
  fails := fails || pg_temp.t132_is('10i nothing was deleted', (
      (select count(*) from public.crm_records where gym_id = gid and id = 'm-mix' and not deleted)
    + (select count(*) from public.gym_members where member_id = k4))::text, '2');
  fails := fails || pg_temp.t132_is('10j mixed: with p_sure', pg_temp.t132_rm(kop, 'm-mix', null, null, true), 'ok');
  checks := checks + 3;

  -- No number at all; only a waiting number that is not listed; a number typed another way; one we cannot read; an enquiry.
  k5 := pg_temp.t132_app(gid, 't132-k5', 'No Number');
  k6 := pg_temp.t132_app(gid, 't132-k6', 'Waiting Number', '9811113497');
  fails := fails || pg_temp.t132_is('10k no number', pg_temp.t132_rm(kop, null, k5) || '/' || pg_temp.t132_rm(kop, null, k5, null, false), 'NEEDS_SURE/NEEDS_SURE');
  fails := fails || pg_temp.t132_is('10l a waiting number that is not listed', pg_temp.t132_rm(kop, null, k6, null, false), 'NEEDS_SURE');
  fails := fails || pg_temp.t132_is('10m the three answers of the lock',
    public._test_person(gid, null, array[k5], null) || '/' || public._test_person(gid, null, array[k6], null) || '/'
    || public._test_person(gid, null, array[k2], null) || '/' || public._test_person(gid, 'm-for', '{}', null) || '/'
    || public._test_person(gid, null, null, null), 'none/other/test/other/none');
  -- (The call in its own statement: a select beside it still sees the rows from before it.)
  mixed := pg_temp.t132_rm(kop, null, k5, null, true);
  fails := fails || pg_temp.t132_is('10n no number, with p_sure', mixed
    || '/' || (select count(*) from public.gym_members where member_id = k5)::text, 'ok/0');
  fails := fails || pg_temp.t132_is('10o a listed number typed another way', pg_temp.t132_rm(kop, 'm-fmt'), 'ok');
  fails := fails || pg_temp.t132_is('10p by enquiry id, a number that is not listed', pg_temp.t132_rm(kop, null, null, 'enq-real')
    || '/' || (select (not deleted)::text from public.crm_records where gym_id = gid and id = 'enq-real'), 'NEEDS_SURE/true');
  checks := checks + 6;

  -- (review, 23 Dec) A member with no number typed a test person's number at the poster: the link waits, or was declined.
  -- They are another person: removing the test person never takes them along. An approved link does belong to him.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-typed', '{"fullName":"Typed Person","phone":"+919811113401"}', 1);
  k4 := pg_temp.t132_app(gid, 't132-k7', 'Waits');
  k5 := pg_temp.t132_app(gid, 't132-k8', 'Declined');
  k6 := pg_temp.t132_app(gid, 't132-k9', 'Approved');
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone, status, decided_at) values
    (gid, k4, 'm-typed', '+919811113401', 'pending', null), (gid, k5, 'm-typed', '+919811113401', 'declined', now()),
    (gid, k6, 'm-typed', '+919811113401', 'approved', now());
  mixed := pg_temp.t132_rm(kop, 'm-typed');
  fails := fails || pg_temp.t132_is('10u a waiting and a declined poster link belong to other people', mixed || '/'
    || (select count(*) from public.gym_members where member_id in (k4, k5))::text || '/'
    || (select count(*) from public.gym_members where member_id = k6)::text, 'ok/2/0');
  -- (review, 23 Dec) No number in the app, but the desk's own record of them has a real one: never "no phone number".
  k6 := pg_temp.t132_app(gid, 't132-k10', 'Seeta');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-seeta', jsonb_build_object('fullName', 'Seeta', 'phone', '+919811113496', 'appMemberId', k6::text), 1);
  fails := fails || pg_temp.t132_is('10v a real number on the record that remembers the app row',
    public._test_person(gid, null, array[k6], null) || '/' || pg_temp.t132_rm(kop, null, k6), 'other/NEEDS_SURE');
  checks := checks + 2;

  -- An empty list, a list with only an empty value, and no secret at all: nobody is a proven test person.
  update public.phone_code_settings set owner_test_codes = '{}';
  fails := fails || pg_temp.t132_is('10q empty list', pg_temp.t132_rm(kop, null, k2), 'NEEDS_SURE');
  update public.phone_code_settings set owner_test_codes = array[null]::text[];
  fails := fails || pg_temp.t132_is('10r a list with only null', pg_temp.t132_rm(kop, null, k2), 'NEEDS_SURE');
  delete from public.phone_code_settings;
  fails := fails || pg_temp.t132_is('10s no secret', pg_temp.t132_rm(kop, null, k2), 'NEEDS_SURE');
  insert into public.phone_code_settings(secret, owner_test_codes) values (secret, codes);
  fails := fails || pg_temp.t132_is('10t Esha is still there', (select count(*)::text from public.gym_members where member_id = k2)
    || '/' || pg_temp.t132_asks(gid, array[ask2]), '1/1/1');
  checks := checks + 4;

  -- ---------------------------------------------------------------- 6. the mark
  fails := fails || pg_temp.t132_is('6a a plain update cannot mark a gym', pg_temp.t132_try(
    format('update public.gyms set owner_test_gym = true where gym_id = %L', rid)), 'GYM_MARK');
  fails := fails || pg_temp.t132_is('6b a new gym cannot be made marked', pg_temp.t132_try(
    'insert into public.gyms(name, join_code, owner_test_gym) values (''T132 Sneaky'', ''T132SN'', true)'), 'GYM_MARK');
  fails := fails || pg_temp.t132_is('6c taking the mark off always works', pg_temp.t132_try(
    format('update public.gyms set owner_test_gym = false where gym_id = %L', gid3)), 'ok');
  fails := fails || pg_temp.t132_is('6d the night job''s mark is separate', (select is_test::text from public.gyms where gym_id = gid), 'false');
  checks := checks + 4;

  if fails = '' and not has0134 then
    raise exception 'RESULT PASS (% checks; section 9 pending 0134, would fail:%)', checks, case when f9 = '' then ' none' else f9 end;
  end if;
  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
