-- R-1003: "Fees due today" (fee_due, 0126) is news, like the admin app already shows it
-- (apps/dashboard/src/crm/logic/alertHandled.ts). Before 0156 the server counted it as a job, and no rule ever marks
-- it done, so each day's item stayed in the bell number for 30 days. "PIN changed" (pin_reset) stays a job on purpose
-- (docs/designs/R-1003.md section 4): as news it could leave the bell after 7 days unseen.
-- Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS
-- ends in an error:
--   "RESULT PASS (n checks)"  — everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         — the checks that failed (label:what came back).

create or replace function pg_temp.t1003_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  gid uuid; s_owner uuid; s_desk uuid;
  kop text := 't1003-owner-session'; kd text := 't1003-desk-session';
  fails text := ''; checks int := 0;
  ids uuid[];
begin
  -- 1. fee_due is news; nothing else moved (pin_reset stays a job).
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1fee', public._alert_needs('fee_due', '/money/dues'), 'info');
  -- 0193: a question about a new PIN and an owner who is back are news too.
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1newPin', public._alert_needs('new_pin_ask', '/'), 'info');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1ownerBack', public._alert_needs('owner_back', '/settings/people'), 'info');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1pin', public._alert_needs('pin_reset', '/staff'), 'action');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1paid', public._alert_needs('paid_online', '/money'), 'info');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1question', public._alert_needs('member_question', '/messages'), 'action');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1order', public._alert_needs('shop_order', '/shop'), 'action');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1friendEnq', public._alert_needs('friend_referred', '/enquiries'), 'action');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('1friendMember', public._alert_needs('friend_referred', '/members/m-1'), 'info');

  -- 2. In the bell: once a person has seen fees due, it leaves that person's number (and only that person's);
  --    PIN changed still counts until it is dealt with.
  insert into public.gyms(name, join_code) values ('T1003 Gym', 'T1003G') returning gym_id into gid;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Om', '9876510031', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Ramesh', '9876510032', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_desk, public._hash_key(kd));
  perform public._alert(gid, 'fee_due', gid::text, 't1003:fee_due:' || gid, 'dues', true,
                        'Fees due today: 3 members.', '/money/dues');
  perform public._alert(gid, 'pin_reset', s_desk::text, 't1003:pin_reset:' || gid, 'owner', true,
                        'Desk Ramesh''s staff PIN was reset with a WhatsApp code.', '/staff');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2made',
    (select string_agg(kind, ',' order by kind) from public.gym_alerts where gym_id = gid), 'fee_due,pin_reset');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2ownerBefore', public.owner_alert_list(kop)->>'count', '2');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2deskBefore', public.owner_alert_list(kd)->>'count', '1');

  select array_agg((x->>'id')::uuid) into ids from jsonb_array_elements(public.owner_alert_list(kop)->'open') x;
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2read', public.owner_alerts_read(kop, ids)->>'read', '2');
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2ownerAfter', public.owner_alert_list(kop)->>'count', '1');
  -- Both still in the owner's list: fees due as news (7 days unless opened or removed), PIN changed as a job.
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2ownerList',
    (select string_agg(x->>'kind' || ':' || (x->>'needs'), ',' order by x->>'kind')
       from jsonb_array_elements(public.owner_alert_list(kop)->'open') x), 'fee_due:info,pin_reset:action');
  -- The desk has not opened the bell: fees due still counts for them.
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2deskStill', public.owner_alert_list(kd)->>'count', '1');
  -- Nothing was marked done by reading.
  checks := checks + 1; fails := fails || pg_temp.t1003_is('2notDone',
    (select count(*)::text from public.gym_alerts where gym_id = gid and handled_at is not null), '0');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
