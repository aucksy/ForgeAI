-- A renewal by hand at the desk closes the member's open request (0182, R-1182). Runs in CI after every
-- migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Made-up people and gyms only. now() stands still inside this one transaction, so a close that must look like
-- an EARLIER save gets its decided_at moved back by hand.

-- Run one statement: 'ok', or the error it raised (nothing kept on an error).
create or replace function pg_temp.t182_run(q text) returns text
  language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- '' when got = want, else ' label:got'.
create or replace function pg_temp.t182_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- One gym plan as the panel saves it (p_more overwrites or adds fields).
create or replace function pg_temp.t182_sale(p_id text, p_member text, p_plan text, p_name text, p_start date, p_end date,
                                             p_more jsonb default '{}'::jsonb) returns jsonb
  language sql as $$
  select jsonb_build_object('k', 'membership', 'id', p_id, 'd', jsonb_build_object(
    'memberId', p_member, 'planId', p_plan, 'planName', p_name, 'priceP', 300000, 'joiningFeeP', 0, 'listPriceP', 300000,
    'startsOn', to_char(p_start, 'YYYY-MM-DD'), 'endsOn', to_char(p_end, 'YYYY-MM-DD'), 'cancelled', false,
    'notes', null, 'soldBy', null, 'createdAt', floor(extract(epoch from now()) * 1000)::bigint) || p_more)
$$;

-- Save rows as the panel does: 'ok' or the error.
create or replace function pg_temp.t182_push(p_key text, p_gym uuid, p_rows jsonb) returns text
  language plpgsql as $$
declare v bigint;
begin
  select g.crm_version into v from public.gyms g where g.gym_id = p_gym;
  perform public.crm_push(p_key, v, p_rows);
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- A pending request for Gold 3 months (or a pause) of this list entry, asked at p_at, from an app member of its own.
create or replace function pg_temp.t182_ask(p_gym uuid, p_roster text, p_at timestamptz, p_kind text default 'renew') returns uuid
  language plpgsql as $$
declare am uuid; rid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash)
    values (p_gym, 'Tester', public._hash_key('t182-' || gen_random_uuid()::text)) returning member_id into am;
  if p_kind = 'freeze' then
    insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, freeze_from, freeze_to, created_at)
      values (p_gym, am, p_roster, 'freeze', p_at::date + 3, p_at::date + 9, p_at) returning request_id into rid;
  else
    insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, plan_id, plan_name, created_at)
      values (p_gym, am, p_roster, 'renew', 'pl-gold', 'Gold 3 months', p_at) returning request_id into rid;
  end if;
  return rid;
end $$;

-- 'status|membership|plan id|plan name|last day' (what is empty is left out), and the notes made for the request.
create or replace function pg_temp.t182_state(p_id uuid) returns text
  language sql as $$
  select concat_ws('|', q.status, q.membership_id, q.plan_id, q.plan_name, to_char(q.new_ends_on, 'YYYY-MM-DD'))
         || ' notes=' || (select count(*) from public.member_push_notes n where n.ref_id = q.request_id)
    from public.gym_plan_requests q where q.request_id = p_id
$$;

create or replace function pg_temp.t182_line(p_id uuid) returns text
  language sql as $$
  select string_agg(n.line, ' + ' order by n.line) from public.member_push_notes n where n.ref_id = p_id
$$;

do $$
declare
  gid uuid; gb uuid; gs uuid; s_owner uuid; s_staff uuid; alert uuid;
  ko text := 't182-owner-key'; kop text := 't182-owner-session'; ks text := 't182-staff-session';
  kob text := 't182-owner-b'; ka text := 't182-member-a';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  asked timestamptz := now() - interval '1 hour';
  dq date := ((now() - interval '1 hour') at time zone 'Asia/Kolkata')::date;
  open_gold text := 'pending|pl-gold|Gold 3 months notes=0';
  fails text := ''; checks int := 0; r jsonb; q uuid; q2 uuid; q3 uuid; q4 uuid; q5 uuid; q6 uuid; q7 uuid; f text; how text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T182 Gym', 'T182GA', 1) returning gym_id into gid;
  insert into public.gyms(name, join_code, crm_version) values ('T182 Other', 'T182GB', 1) returning gym_id into gb;
  insert into public.gyms(name, join_code, crm_version) values ('T182 Paused', 'T182GS', 1) returning gym_id into gs;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Meena', '9876501821', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Ravi', '9876501822', 'staff') returning staff_id into s_staff;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_staff, public._hash_key(ks));
  insert into public.gym_owner_keys(gym_id, key_hash) values (gid, public._hash_key(ko)), (gb, public._hash_key(kob));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl-gold', '{"name":"Gold 3 months","durationUnit":"month","durationCount":3,"priceP":300000,"active":true,"sortOrder":1}', 1),
    (gid, 'plan', 'pl-silver', '{"name":"Silver 1 month","durationUnit":"month","durationCount":1,"priceP":100000,"active":true,"sortOrder":2}', 1),
    (gid, 'member', 'm-asha', '{"fullName":"Asha Verma","phone":"+919829018201"}', 1),
    -- Her plan of today: it ends in 10 days.
    (gid, 'membership', 'ms-a', jsonb_build_object('memberId', 'm-asha', 'planId', 'pl-gold', 'planName', 'Gold 3 months',
       'startsOn', to_char(td - 80, 'YYYY-MM-DD'), 'endsOn', to_char(td + 10, 'YYYY-MM-DD'), 'cancelled', false), 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at)
    values (gid, 'Asha', '+919829018201', public._hash_key(ka), now());

  -- 1. The reported case: Asha asks in the app, the desk then sells Gold on her page. The request is approved with
  --    that plan, she is told once, the bell no longer waits, and there is one new plan.
  q := (public.member_ask_plan_change(ka, 'renew', null, null, 'pl-gold')->'request'->>'id')::uuid;
  checks := checks + 1; fails := fails || pg_temp.t182_is('1asked', pg_temp.t182_state(q), open_gold);
  select a.alert_id into alert from public.gym_alerts a where a.tag = 'plan_request:' || q;
  checks := checks + 1; fails := fails || pg_temp.t182_is('1bell-before',
    (select count(*) from jsonb_array_elements(public.owner_alert_list(kop)->'open') x where x->>'id' = alert::text)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1sale', pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-a2', 'm-asha', 'pl-gold', 'Gold 3 months', td + 11, td + 101))), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1state', pg_temp.t182_state(q),
    'approved|ms-a2|pl-gold|Gold 3 months|' || to_char(td + 101, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1line', pg_temp.t182_line(q),
    'Approved: your plan is renewed till ' || public._note_day(td + 101) || '.');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1handled',
    (select a.handled_how || ' ' || a.handled_by from public.gym_alerts a where a.alert_id = alert), 'decided Owner');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1bell-after',
    (select count(*) from jsonb_array_elements(public.owner_alert_list(kop)->'open') x where x->>'id' = alert::text)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1desk',
    (select (x->>'status') || ' ' || (x->>'membershipId') from jsonb_array_elements(public.owner_plan_requests(ko)) x
      where x->>'id' = q::text), 'approved ms-a2');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1plans',
    (select count(*) from public.crm_records c where c.gym_id = gid and c.kind = 'membership' and c.data->>'memberId' = 'm-asha')::text, '2');
  -- The later Approve of another desk: the same row, no second note. Decline comes too late.
  r := public.owner_decide_plan_request(ko, q, 'approved', 'ms-a2');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1again', (r->>'status') || ' ' || (r->>'membershipId'), 'approved ms-a2');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1one-note',
    (select count(*) from public.member_push_notes n where n.ref_id = q)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('1late-no', pg_temp.t182_run(format(
    'select public.owner_decide_plan_request(%L, %L, %L, null)', ko, q, 'declined')), 'ALREADY_DECIDED');

  -- 2. Another plan than the one asked for: the request, her app and the desk all name the plan that was sold.
  update public.gym_plan_requests set seen_at = now() where request_id = q;
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-a2', 'm-asha', 'pl-gold', 'Gold 3 months',
    td + 11, td + 101, '{"cancelled":true}')));
  -- (8. The hand-sold plan is cancelled: the request stays approved, and she can ask again.)
  checks := checks + 1; fails := fails || pg_temp.t182_is('8stays', pg_temp.t182_state(q),
    'approved|ms-a2|pl-gold|Gold 3 months|' || to_char(td + 101, 'YYYY-MM-DD') || ' notes=1');
  r := public.member_ask_plan_change(ka, 'renew', null, null, 'pl-gold');
  checks := checks + 1; fails := fails || pg_temp.t182_is('8again', r->>'ok', 'true');
  q2 := (r->'request'->>'id')::uuid;
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-a3', 'm-asha', 'pl-silver', 'Silver 1 month', td + 11, td + 40)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('2state', pg_temp.t182_state(q2),
    'approved|ms-a3|pl-silver|Silver 1 month|' || to_char(td + 40, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('2member',
    (select concat_ws('|', x->>'status', x->>'planId', x->>'planName', x->>'startsOn', x->>'endsOn')
       from jsonb_array_elements(public.member_plan_requests(ka)->'requests') x where x->>'id' = q2::text),
    concat_ws('|', 'approved', 'pl-silver', 'Silver 1 month', to_char(td + 11, 'YYYY-MM-DD'), to_char(td + 40, 'YYYY-MM-DD')));
  checks := checks + 1; fails := fails || pg_temp.t182_is('2desk',
    (select x->>'planName' from jsonb_array_elements(public.owner_plan_requests(ko)) x where x->>'id' = q2::text), 'Silver 1 month');

  -- 3. No internet at the desk: a sale made before the request and sent after it closes it too.
  q := pg_temp.t182_ask(gid, 'm-3', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-3', 'm-3', 'pl-gold', 'Gold 3 months', td - 1, td + 89,
    jsonb_build_object('createdAt', floor(extract(epoch from now() - interval '9 hours') * 1000)::bigint))));
  checks := checks + 1; fails := fails || pg_temp.t182_is('3offline', split_part(pg_temp.t182_state(q), '|', 2), 'ms-3');

  -- 4. A sale that does not answer it: saved, and the request stays as it was. Nobody is told anything.
  for f, r in select * from (values
      ('pack', pg_temp.t182_sale('ms-4pack', 'm-4pack', 'pl-pt', 'PT 12', td, td + 60, '{"ptSessions":12}')),
      ('cancelled', pg_temp.t182_sale('ms-4cancelled', 'm-4cancelled', 'pl-gold', 'Gold', td, td + 60, '{"cancelled":true}')),
      ('import', pg_temp.t182_sale('ms-4import', 'm-4import', 'pl-gold', 'Gold', td, td + 60, '{"importId":"imp-a"}')),
      ('old', pg_temp.t182_sale('ms-4old', 'm-4old', 'pl-gold', 'Gold', dq - 8, td + 60)),
      ('ended', pg_temp.t182_sale('ms-4ended', 'm-4ended', 'pl-gold', 'Gold', dq - 5, td - 1)),
      ('badstart', pg_temp.t182_sale('ms-4badstart', 'm-4badstart', 'pl-gold', 'Gold', td, td + 60, '{"startsOn":"soon"}')),
      ('badend', pg_temp.t182_sale('ms-4badend', 'm-4badend', 'pl-gold', 'Gold', td, td + 60, '{"endsOn":"2026-02-31"}')),
      ('noend', pg_temp.t182_sale('ms-4noend', 'm-4noend', 'pl-gold', 'Gold', td, td + 60, '{"endsOn":null}'))) t(label, sale) loop
    q := pg_temp.t182_ask(gid, 'm-4' || f, asked);
    checks := checks + 1; fails := fails || pg_temp.t182_is('4saved-' || f, pg_temp.t182_push(ko, gid, jsonb_build_array(r)), 'ok');
    checks := checks + 1; fails := fails || pg_temp.t182_is('4' || f, pg_temp.t182_state(q), open_gold);
  end loop;
  -- The edges of the same rules: 7 days before the request, and a last day of today, do answer it. So does "0 sessions".
  q := pg_temp.t182_ask(gid, 'm-4edge', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-4edge', 'm-4edge', 'pl-gold', 'Gold', dq - 7, td, '{"ptSessions":0}')));
  checks := checks + 1; fails := fails || pg_temp.t182_is('4edge', split_part(pg_temp.t182_state(q), '|', 2), 'ms-4edge');
  -- Another plan of hers ends on the same day, or later. A cancelled plan or a pack that ends later does not count.
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-4same0', 'm-4same', 'pl-gold', 'Gold', td - 30, td + 60),
    pg_temp.t182_sale('ms-4later0', 'm-4later', 'pl-gold', 'Gold', td - 30, td + 90),
    pg_temp.t182_sale('ms-4free0', 'm-4free', 'pl-gold', 'Gold', td - 30, td + 90, '{"cancelled":true}'),
    pg_temp.t182_sale('ms-4free1', 'm-4free', 'pl-pt', 'PT 12', td - 30, td + 90, '{"ptSessions":12}')));
  q := pg_temp.t182_ask(gid, 'm-4same', asked);
  q2 := pg_temp.t182_ask(gid, 'm-4later', asked);
  q3 := pg_temp.t182_ask(gid, 'm-4free', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-4same', 'm-4same', 'pl-gold', 'Gold', td, td + 60),
    pg_temp.t182_sale('ms-4later', 'm-4later', 'pl-gold', 'Gold', td, td + 60),
    pg_temp.t182_sale('ms-4free', 'm-4free', 'pl-gold', 'Gold', td, td + 60)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('4same', pg_temp.t182_state(q), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('4later', pg_temp.t182_state(q2), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('4free', split_part(pg_temp.t182_state(q3), '|', 2), 'ms-4free');

  -- 4b. The server closes by itself only with the plan that was asked for, or with 15 days or more. A day pass or 14
  --     days of another plan: the request for 3 months stays open and she hears nothing; the plan sold next closes it.
  q := pg_temp.t182_ask(gid, 'm-4day', asked);
  q2 := pg_temp.t182_ask(gid, 'm-4d14', asked);
  q3 := pg_temp.t182_ask(gid, 'm-4d15', asked);
  q4 := pg_temp.t182_ask(gid, 'm-4week', asked);
  update public.gym_plan_requests set plan_id = 'pl-week', plan_name = 'Week' where request_id = q4;
  checks := checks + 1; fails := fails || pg_temp.t182_is('4day-saved', pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-4day', 'm-4day', 'pl-day', 'Day pass', td, td),
    pg_temp.t182_sale('ms-4d14', 'm-4d14', 'pl-half', 'Two weeks', td, td + 13),
    pg_temp.t182_sale('ms-4d15', 'm-4d15', 'pl-half', 'Half month', td, td + 14),
    pg_temp.t182_sale('ms-4week', 'm-4week', 'pl-week', 'Week', td, td + 6))), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('4day', pg_temp.t182_state(q), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('4d14', pg_temp.t182_state(q2), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('4d15', pg_temp.t182_state(q3),
    'approved|ms-4d15|pl-half|Half month|' || to_char(td + 14, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('4week', pg_temp.t182_state(q4),
    'approved|ms-4week|pl-week|Week|' || to_char(td + 6, 'YYYY-MM-DD') || ' notes=1');
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-4day2', 'm-4day', 'pl-gold', 'Gold 3 months', td + 1, td + 91)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('4day-then-gold', pg_temp.t182_state(q),
    'approved|ms-4day2|pl-gold|Gold 3 months|' || to_char(td + 91, 'YYYY-MM-DD') || ' notes=1');
  -- The desk itself may still say that the 14 days were the answer (D2 keeps the wide rule).
  how := pg_temp.t182_run(format('select public.owner_decide_plan_request(%L, %L, %L, %L)', ko, q2, 'approved', 'ms-4d14'));
  checks := checks + 1; fails := fails || pg_temp.t182_is('4d14-yes', how || ' ' || split_part(pg_temp.t182_state(q2), '|', 2), 'ok ms-4d14');
  -- The plan that closed a request is cancelled and a day pass is sold: the answer does not move to the day pass.
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-4d15', 'm-4d15', 'pl-half', 'Half month', td, td + 14, '{"cancelled":true}')));
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-4d15day', 'm-4d15', 'pl-day', 'Day pass', td, td)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('4d15-kept', split_part(pg_temp.t182_state(q3), '|', 2), 'ms-4d15');

  -- 5. Another member, or a member with the same id in another gym.
  q := pg_temp.t182_ask(gid, 'm-5', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-5x', 'm-5x', 'pl-gold', 'Gold', td, td + 60)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('5other-gym-saved', pg_temp.t182_push(kob, gb, jsonb_build_array(
    pg_temp.t182_sale('ms-5', 'm-5', 'pl-gold', 'Gold', td, td + 60))), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('5other', pg_temp.t182_state(q), open_gold);

  -- 6. A big import: 1,000 plans in one save, one of them for a member with an open request.
  q := pg_temp.t182_ask(gid, 'm-imp-500', asked);
  checks := checks + 1; fails := fails || pg_temp.t182_is('6import', pg_temp.t182_push(ko, gid,
    (select jsonb_agg(pg_temp.t182_sale('ms-imp-' || i, 'm-imp-' || i, 'pl-gold', 'Gold', td, td + 60, '{"importId":"imp-1"}'))
       from generate_series(1, 1000) i)), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('6all',
    (select count(*) from public.crm_records c where c.gym_id = gid and c.kind = 'membership' and c.data->>'importId' = 'imp-1')::text, '1000');
  checks := checks + 1; fails := fails || pg_temp.t182_is('6open', pg_temp.t182_state(q), open_gold);
  -- 1,000 plans sold by hand in one save (many offline sales): saved, and the one request closes.
  q := pg_temp.t182_ask(gid, 'm-many-500', asked);
  checks := checks + 1; fails := fails || pg_temp.t182_is('6many', pg_temp.t182_push(ko, gid,
    (select jsonb_agg(pg_temp.t182_sale('ms-many-' || i, 'm-many-' || i, 'pl-gold', 'Gold', td, td + 60))
       from generate_series(1, 1000) i)), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('6closed', split_part(pg_temp.t182_state(q), '|', 2), 'ms-many-500');

  -- 7. A wrong hand sale, cancelled and sold again before she opened the app: the request names the new plan and its
  --    days. The first note went out already: no second note, and the sent one is not touched.
  q := pg_temp.t182_ask(gid, 'm-7', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7a', 'm-7', 'pl-gold', 'Gold 3 months', td, td + 90)));
  update public.gym_plan_requests set decided_at = now() - interval '5 minutes' where request_id = q;
  update public.member_push_notes set done_at = now(), why_done = 'sent' where ref_id = q;
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-7a', 'm-7', 'pl-gold', 'Gold 3 months', td, td + 90, '{"cancelled":true}')));
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7b', 'm-7', 'pl-silver', 'Silver 1 month', td, td + 29)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('7again', pg_temp.t182_state(q),
    'approved|ms-7b|pl-silver|Silver 1 month|' || to_char(td + 29, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('7sent-line', pg_temp.t182_line(q),
    'Approved: your plan is renewed till ' || public._note_day(td + 90) || '.');
  -- She read the answer already: it stays as she read it.
  q := pg_temp.t182_ask(gid, 'm-7seen', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7s', 'm-7seen', 'pl-gold', 'Gold', td, td + 90)));
  update public.gym_plan_requests set decided_at = now() - interval '5 minutes', seen_at = now() where request_id = q;
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7s', 'm-7seen', 'pl-gold', 'Gold', td, td + 90, '{"cancelled":true}')));
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7t', 'm-7seen', 'pl-silver', 'Silver', td, td + 29)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('7seen', split_part(pg_temp.t182_state(q), '|', 2), 'ms-7s');
  -- One more plan on purpose, later, with the first one still good: the answer keeps the first.
  q := pg_temp.t182_ask(gid, 'm-7more', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7m', 'm-7more', 'pl-gold', 'Gold', td, td + 90)));
  update public.gym_plan_requests set decided_at = now() - interval '5 minutes' where request_id = q;
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-7n', 'm-7more', 'pl-gold', 'Gold', td + 91, td + 180)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('7more', split_part(pg_temp.t182_state(q), '|', 2), 'ms-7m');

  -- 9. Two plans in one save: the one that ends later is the answer, in either order; one note, with its day.
  q := pg_temp.t182_ask(gid, 'm-9a', asked);
  q2 := pg_temp.t182_ask(gid, 'm-9b', asked);
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-9a1', 'm-9a', 'pl-silver', 'Silver 1 month', td, td + 29),
    pg_temp.t182_sale('ms-9a2', 'm-9a', 'pl-gold', 'Gold 3 months', td + 30, td + 120),
    pg_temp.t182_sale('ms-9b2', 'm-9b', 'pl-gold', 'Gold 3 months', td + 30, td + 120),
    pg_temp.t182_sale('ms-9b1', 'm-9b', 'pl-silver', 'Silver 1 month', td, td + 29)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('9two', pg_temp.t182_state(q),
    'approved|ms-9a2|pl-gold|Gold 3 months|' || to_char(td + 120, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('9line', pg_temp.t182_line(q),
    'Approved: your plan is renewed till ' || public._note_day(td + 120) || '.');
  checks := checks + 1; fails := fails || pg_temp.t182_is('9turned', split_part(pg_temp.t182_state(q2), '|', 2), 'ms-9b2');

  -- 10. A pause that waits beside the renewal stays open: each kind on its own.
  q := pg_temp.t182_ask(gid, 'm-10', asked);
  q2 := pg_temp.t182_ask(gid, 'm-10', asked, 'freeze');
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(pg_temp.t182_sale('ms-10', 'm-10', 'pl-gold', 'Gold', td, td + 90)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('10renew', split_part(pg_temp.t182_state(q), '|', 1), 'approved');
  checks := checks + 1; fails := fails || pg_temp.t182_is('10pause', pg_temp.t182_state(q2), 'pending notes=0');

  -- 11. Who sold it: a front desk person by id and name; a soldBy that is not an id is only a name; nobody = the owner.
  q := pg_temp.t182_ask(gid, 'm-11a', asked);
  q2 := pg_temp.t182_ask(gid, 'm-11b', asked);
  q3 := pg_temp.t182_ask(gid, 'm-11c', asked);
  checks := checks + 1; fails := fails || pg_temp.t182_is('11staff-sale', pg_temp.t182_push(ks, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-11a', 'm-11a', 'pl-gold', 'Gold 3 months', td, td + 60))), 'ok');
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-11b', 'm-11b', 'pl-gold', 'Gold', td, td + 60, '{"soldBy":"not-an-id","soldByName":"Old Desk"}'),
    pg_temp.t182_sale('ms-11c', 'm-11c', 'pl-gold', 'Gold', td, td + 60)));
  checks := checks + 1; fails := fails || pg_temp.t182_is('11staff',
    (select x.status || ' ' || (x.decided_by = s_staff)::text || ' ' || x.decided_by_name from public.gym_plan_requests x where x.request_id = q), 'approved true Ravi');
  checks := checks + 1; fails := fails || pg_temp.t182_is('11name',
    (select x.status || ' ' || coalesce(x.decided_by::text, 'none') || ' ' || x.decided_by_name from public.gym_plan_requests x where x.request_id = q2), 'approved none Old Desk');
  checks := checks + 1; fails := fails || pg_temp.t182_is('11owner',
    (select x.status || ' ' || coalesce(x.decided_by::text, 'none') || ' ' || x.decided_by_name from public.gym_plan_requests x where x.request_id = q3), 'approved none Owner');

  -- 12. The desk's answer (D2). The plans are saved first and the requests put in after them with an earlier time, so
  --     no sale closed them: this is a request that is still open beside a newer plan.
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-12a', 'm-12a', 'pl-silver', 'Silver 1 month', td, td + 29),
    pg_temp.t182_sale('ms-12p', 'm-12a', 'pl-pt', 'PT 12', td, td + 29, '{"ptSessions":12}'),
    pg_temp.t182_sale('ms-12b', 'm-12b', 'pl-gold', 'Gold', td - 3, td + 87),
    pg_temp.t182_sale('ms-12c', 'm-12c', 'pl-gold', 'Gold', td, td + 90)));
  q := pg_temp.t182_ask(gid, 'm-12a', asked);
  q2 := pg_temp.t182_ask(gid, 'm-12b', asked);
  q3 := pg_temp.t182_ask(gid, 'm-12c', asked);
  checks := checks + 1; fails := fails || pg_temp.t182_is('12pack', pg_temp.t182_run(format(
    'select public.owner_decide_plan_request(%L, %L, %L, %L)', ko, q, 'approved', 'ms-12p')), 'NOT_DONE');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12other-member', pg_temp.t182_run(format(
    'select public.owner_decide_plan_request(%L, %L, %L, %L)', ko, q, 'approved', 'ms-12c')), 'NOT_DONE');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12none', pg_temp.t182_run(format(
    'select public.owner_decide_plan_request(%L, %L, %L, null)', ko, q, 'approved')), 'NOT_DONE');
  how := pg_temp.t182_run(format('select public.owner_decide_plan_request(%L, %L, %L, %L)', kop, q, 'approved', 'ms-12a'));
  checks := checks + 1; fails := fails || pg_temp.t182_is('12yes', how, 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12state', pg_temp.t182_state(q),
    'approved|ms-12a|pl-silver|Silver 1 month|' || to_char(td + 29, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12line', pg_temp.t182_line(q),
    'Approved: your plan is renewed till ' || public._note_day(td + 29) || '.');
  -- A plan that the server had before the request (she joined 3 days ago, then asked): it is not an answer to it.
  update public.crm_records set updated_at = now() - interval '2 days' where gym_id = gid and kind = 'membership' and id = 'ms-12b';
  checks := checks + 1; fails := fails || pg_temp.t182_is('12before', pg_temp.t182_run(format(
    'select public.owner_decide_plan_request(%L, %L, %L, %L)', ko, q2, 'approved', 'ms-12b')), 'NOT_DONE');
  -- Decline keeps the plan that she asked for.
  r := public.owner_decide_plan_request(ko, q3, 'declined', null);
  checks := checks + 1; fails := fails || pg_temp.t182_is('12declined', pg_temp.t182_state(q3), 'declined|pl-gold|Gold 3 months notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12no-line', pg_temp.t182_line(q3),
    'Your gym said no to your renewal request. Ask at the desk to know why.');
  -- Approve as every panel does it: the sale carries the request's id and closes it; the answer is the same row, one note.
  q4 := pg_temp.t182_ask(gid, 'm-12d', asked);
  perform pg_temp.t182_push(kop, gid, jsonb_build_array(pg_temp.t182_sale('ms-12d', 'm-12d', 'pl-gold', 'Gold 3 months', td, td + 90,
    jsonb_build_object('requestId', q4::text))));
  r := public.owner_decide_plan_request(kop, q4, 'approved', 'ms-12d');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12approve', (r->>'status') || ' ' || (r->>'endsOn'),
    'approved ' || to_char(td + 90, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t182_is('12approve-one', (select count(*) from public.member_push_notes n where n.ref_id = q4)::text, '1');
  -- A pause still needs its own mark, also with a new plan beside it.
  q5 := pg_temp.t182_ask(gid, 'm-12d', asked, 'freeze');
  checks := checks + 1; fails := fails || pg_temp.t182_is('12pause', pg_temp.t182_run(format(
    'select public.owner_decide_plan_request(%L, %L, %L, %L)', ko, q5, 'approved', 'ms-12d')), 'NOT_DONE');

  -- 13. The clean-up of the day of the change (D3): requests of 2 days ago, plans sold after or before them.
  perform pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-13a', 'm-13a', 'pl-silver', 'Silver 1 month', td, td + 29),
    pg_temp.t182_sale('ms-13a2', 'm-13a', 'pl-gold', 'Gold 3 months', td + 30, td + 120),
    pg_temp.t182_sale('ms-13b', 'm-13b', 'pl-gold', 'Gold', td - 3, td + 60,
      jsonb_build_object('createdAt', floor(extract(epoch from now() - interval '3 days') * 1000)::bigint)),
    pg_temp.t182_sale('ms-13c', 'm-13c', 'pl-gold', 'Gold', td, td + 60, '{"createdAt":"yesterday"}'),
    pg_temp.t182_sale('ms-13d', 'm-13d', 'pl-gold', 'Gold 3 months', td - 80, td + 10,
      jsonb_build_object('createdAt', floor(extract(epoch from now() - interval '80 days') * 1000)::bigint)),
    -- A day pass beside a request for 3 months.
    pg_temp.t182_sale('ms-13day', 'm-13day', 'pl-day', 'Day pass', td, td)));
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (gs, 'membership', 'ms-13s', pg_temp.t182_sale('ms-13s', 'm-13s', 'pl-gold', 'Gold', td, td + 60)->'d', 1);
  q := pg_temp.t182_ask(gid, 'm-13a', now() - interval '2 days');
  q2 := pg_temp.t182_ask(gid, 'm-13b', now() - interval '2 days');
  q3 := pg_temp.t182_ask(gid, 'm-13c', now() - interval '2 days');
  q4 := pg_temp.t182_ask(gid, 'm-13d', now() - interval '90 days');
  q5 := pg_temp.t182_ask(gs, 'm-13s', now() - interval '2 days');
  q6 := pg_temp.t182_ask(gid, 'm-13none', now() - interval '2 days');
  q7 := pg_temp.t182_ask(gid, 'm-13day', now() - interval '2 days');
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = gs;
  perform set_config('forgeai.hq', 'off', true);
  checks := checks + 1; fails := fails || pg_temp.t182_is('13runs', pg_temp.t182_run('select public._plan_requests_clean_up()'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('13after', pg_temp.t182_state(q),
    'approved|ms-13a2|pl-gold|Gold 3 months|' || to_char(td + 120, 'YYYY-MM-DD') || ' notes=1');
  checks := checks + 1; fails := fails || pg_temp.t182_is('13sold-before', pg_temp.t182_state(q2), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('13no-time', pg_temp.t182_state(q3), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('13no-plan', pg_temp.t182_state(q6), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('13day', pg_temp.t182_state(q7), open_gold);
  checks := checks + 1; fails := fails || pg_temp.t182_is('13suspended', pg_temp.t182_state(q5), open_gold);
  -- Older than 7 days: closed now, no note, and no line in her app (it is marked as seen).
  checks := checks + 1; fails := fails || pg_temp.t182_is('13old', pg_temp.t182_state(q4),
    'approved|ms-13d|pl-gold|Gold 3 months|' || to_char(td + 10, 'YYYY-MM-DD') || ' notes=0');
  checks := checks + 1; fails := fails || pg_temp.t182_is('13old-times',
    (select (x.seen_at is not null)::text || ' ' || (x.decided_at = now())::text
       from public.gym_plan_requests x where x.request_id = q4), 'true true');
  -- Money that was paid online for that old request (kept outside this database) finds its plan only by this row: the
  -- request is in the desk's list, approved, with the plan that was sold, although it and the sale are 80 days old.
  checks := checks + 1; fails := fails || pg_temp.t182_is('13old-in-list',
    (select concat_ws(' ', x->>'status', x->>'membershipId') from jsonb_array_elements(public.owner_plan_requests(ko)) x
      where x->>'id' = q4::text), 'approved ms-13d');
  checks := checks + 1; fails := fails || pg_temp.t182_is('13new-unseen',
    (select (x.seen_at is null)::text || ' ' || (x.decided_at = now())::text from public.gym_plan_requests x where x.request_id = q), 'true true');
  -- Run once more: nothing is left to close, and nobody hears it twice.
  checks := checks + 1; fails := fails || pg_temp.t182_is('13twice', pg_temp.t182_run('select public._plan_requests_clean_up()'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('13twice-note', (select count(*) from public.member_push_notes n where n.ref_id = q)::text, '1');

  -- 14. The close fails (a column is gone): the sale and an import are saved all the same, and the request waits.
  q := pg_temp.t182_ask(gid, 'm-14', asked);
  alter table public.gym_plan_requests rename column plan_name to plan_name_x;
  how := pg_temp.t182_push(ko, gid, jsonb_build_array(
    pg_temp.t182_sale('ms-14', 'm-14', 'pl-gold', 'Gold', td, td + 60),
    pg_temp.t182_sale('ms-14i', 'm-14i', 'pl-gold', 'Gold', td, td + 60, '{"importId":"imp-2"}')));
  alter table public.gym_plan_requests rename column plan_name_x to plan_name;
  checks := checks + 1; fails := fails || pg_temp.t182_is('14saved', how, 'ok');
  checks := checks + 1; fails := fails || pg_temp.t182_is('14rows',
    (select count(*) from public.crm_records c where c.gym_id = gid and c.kind = 'membership' and c.id in ('ms-14', 'ms-14i'))::text, '2');
  checks := checks + 1; fails := fails || pg_temp.t182_is('14open', pg_temp.t182_state(q), open_gold);

  -- 15. Nobody outside may call the new helpers; the desk's answer stays open to the panel's key check.
  foreach f in array array['public._plan_answers_request(jsonb,timestamptz)',
                           'public._plan_closes_request(jsonb,timestamptz,text)',
                           'public._plan_request_sold(public.gym_plan_requests,text,jsonb)',
                           'public._plan_request_done_by_sale()', 'public._plan_requests_clean_up()'] loop
    checks := checks + 1;
    if to_regprocedure(f) is null then fails := fails || ' 15missing:' || f;
    elsif has_function_privilege('anon', to_regprocedure(f)::oid, 'execute')
       or has_function_privilege('authenticated', to_regprocedure(f)::oid, 'execute') then fails := fails || ' 15open:' || f;
    end if;
  end loop;
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.owner_decide_plan_request(text, uuid, text, text)', 'execute') then
    fails := fails || ' 15decide';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
