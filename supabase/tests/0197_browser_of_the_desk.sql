-- Two neighbours of the alert work (0076, 0042, 0197): a browser that another sign-in of the gym saves, and the calm rule for
-- an event. Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor.
-- It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Made-up people only.

create or replace function pg_temp.t197b_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- Who has the browser: 'true/false' = the owner reads "on", the desk reads "off".
create or replace function pg_temp.t197b_on(p_owner text, p_desk text, p_ep text) returns text
  language sql as $$
  select (public.owner_web_push_on(p_owner, p_ep)->>'on') || '/' || (public.owner_web_push_on(p_desk, p_ep)->>'on')
$$;

-- The lines that go to this browser now.
create or replace function pg_temp.t197b_lines(r jsonb, p_ep text) returns text
  language sql as $$
  select coalesce(string_agg(x->>'body', ' | ' order by (x->>'body') collate "C"), 'none')
    from jsonb_array_elements(r->'sends') x where x->>'endpoint' = p_ep
$$;

-- A message's quiet mark and its push job: 'false/due', 'true/quiet'.
create or replace function pg_temp.t197b_state(p_msg jsonb) returns text
  language sql as $$
  select (select quiet::text from public.gym_messages where message_id = (p_msg->>'id')::uuid) || '/' ||
         coalesce((select coalesce(why_done, 'due') from public.push_jobs where kind = 'message' and ref_id = (p_msg->>'id')::uuid), 'no job')
$$;

do $$
declare
  gid uuid; gm uuid; sper uuid; sdesk uuid;
  kper text := 't197b-owner-key'; kdesk text := 't197b-desk-key'; km text := 't197b-message-key';
  ep text := 'https://fcm.googleapis.com/fcm/send/t197b-browser-one1';
  pk text := repeat('B', 87); au text := repeat('A', 22);
  c_line text := 'Ravi sent your gym a complaint. Open Member messages to read it.';
  o_line text := 'New shop order 7 from Neha. Get it ready on Shop.';
  m1 jsonb; m2 jsonb; m3 jsonb; r jsonb;
  fails text := ''; checks int := 0;
begin
  -- Real jobs and alerts (live SQL Editor) never get in the way: finished for this test only (undone at the end).
  update public.push_jobs set done_at = now() where done_at is null;
  update public.gym_alerts set sent_at = now() where sent_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T197B Gym', 'T97BGA', 1) returning gym_id into gid;
  insert into public.gyms(name, join_code, crm_version) values ('T197B Messages', 'T97BGB', 1) returning gym_id into gm;
  insert into public.gym_owner_keys(gym_id, key_hash) values (gm, public._hash_key(km));
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Asha', '9876519711', 'owner') returning staff_id into sper;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Ravi', '9876519712', 'staff') returning staff_id into sdesk;
  insert into public.gym_sessions(staff_id, key_hash) values (sper, public._hash_key(kper)), (sdesk, public._hash_key(kdesk));

  -- 1. The owner's browser: his complaint line goes there.
  perform public.owner_save_web_push(kper, ep, pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197b_is('1on', pg_temp.t197b_on(kper, kdesk, ep), 'true/false');
  perform public._alert(gid, 'member_complaint', 'c1', 't197b:c1', 'owner', true, c_line, '/member-messages');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t197b_is('1line', pg_temp.t197b_lines(r, ep), c_line);

  -- 2. The desk saves the same browser: one row, and it is the desk's.
  perform public.owner_save_web_push(kdesk, ep, pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197b_is('2on', pg_temp.t197b_on(kper, kdesk, ep), 'false/true');
  checks := checks + 1; fails := fails || pg_temp.t197b_is('2row',
    (select count(*) || '/' || coalesce(max(s.name), 'none') from public.gym_web_push w left join public.gym_staff s using (staff_id) where w.endpoint = ep),
    '1/Desk Ravi');

  -- 3. A line for the owner only does not go there; a line for all does.
  perform public._alert(gid, 'member_complaint', 'c2', 't197b:c2', 'owner', true, c_line, '/member-messages');
  perform public._alert(gid, 'shop_order', 'o1', 't197b:o1', 'all', true, o_line, '/shop');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t197b_is('3line', pg_temp.t197b_lines(r, ep), o_line);

  -- 4. The owner saves it again: his lines come again.
  perform public.owner_save_web_push(kper, ep, pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197b_is('4on', pg_temp.t197b_on(kper, kdesk, ep), 'true/false');
  perform public._alert(gid, 'member_complaint', 'c3', 't197b:c3', 'owner', true, c_line, '/member-messages');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t197b_is('4line', pg_temp.t197b_lines(r, ep), c_line);

  -- 5. An event is counted like each other message: the third of the day comes quietly.
  m1 := public.owner_send_message(km, 'announcement', 'One', '');
  m2 := public.owner_send_message(km, 'announcement', 'Two', '');
  m3 := public.owner_send_message(km, 'event', 'Three', '');
  checks := checks + 1; fails := fails || pg_temp.t197b_is('5event',
    pg_temp.t197b_state(m1) || ' ' || pg_temp.t197b_state(m2) || ' ' || pg_temp.t197b_state(m3), 'false/due false/due true/quiet');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
