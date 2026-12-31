-- The admin app's alerts with the app closed (0076). Runs in CI after every migration (scripts/ci/db_checks.sh); can
-- also be pasted into the live SQL Editor. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  — everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         — the checks that failed (label:what came back).
-- One transaction, so now() stands still: times are set by hand (created_at, last_digest_at, the slot).

create or replace function pg_temp.t76_run(q text) returns text
  language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t76_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- "endpoint-tail body tag" of each push, sorted, for comparing.
create or replace function pg_temp.t76_sends(r jsonb) returns text
  language sql as $$
  select coalesce(string_agg(right(x->>'endpoint', 6) || ' ' || (x->>'body') || ' ' || (x->>'tag'), ' | '
                             order by right(x->>'endpoint', 6) collate "C", x->>'body' collate "C"), '')
    from jsonb_array_elements(r->'sends') x
$$;

-- The same without the tags (part 14).
create or replace function pg_temp.t76_bodies(r jsonb) returns text
  language sql as $$
  select coalesce(string_agg(right(x->>'endpoint', 6) || ' ' || (x->>'body'), ' | '
                             order by right(x->>'endpoint', 6) collate "C", (x->>'body') collate "C"), '')
    from jsonb_array_elements(r->'sends') x
$$;

-- Part 14 (F482): a person joins the gym in the app p_age ago; with a number, it waits as "not linked" (0147).
create or replace function pg_temp.t76_join(p_gym uuid, p_name text, p_key text, p_age interval, p_pending text default null) returns uuid
  language plpgsql as $$
declare mid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, p_name, public._hash_key(p_key)) returning member_id into mid;
  if p_pending is not null then
    insert into public.member_pending_phones(member_id, gym_id, phone) values (mid, p_gym, p_pending);
  end if;
  update public.gym_alerts set created_at = now() - p_age where tag = 'joined:' || mid;
  return mid;
end $$;

-- What became of this person's join alert, and its words.
create or replace function pg_temp.t76_how(p_member uuid) returns text
  language sql as $$
  select coalesce((select coalesce(sent_how, 'waiting') from public.gym_alerts where tag = 'joined:' || p_member), 'no row')
$$;
create or replace function pg_temp.t76_line(p_member uuid) returns text
  language sql as $$ select line from public.gym_alerts where tag = 'joined:' || p_member $$;

-- Everything sent so far at this gym was sent 2 hours ago (so one case does not fill the busy hour of the next).
create or replace function pg_temp.t76_past(p_gym uuid) returns void
  language sql as $$
  update public.gym_alerts set sent_at = now() - interval '2 hours' where gym_id = p_gym and sent_at is not null
$$;

do $$
declare
  gid uuid; gb uuid; sdesk uuid; sper uuid;
  ko text := 't76-owner-key'; kdesk text := 't76-desk-key'; kpo text := 't76-person-owner-key'; kb text := 't76-other-key';
  e_own text := 'https://fcm.googleapis.com/fcm/send/t76-browser-own001';
  e_desk text := 'https://updates.push.services.mozilla.com/wpush/v2/t76-browser-dsk002';
  e_po text := 'https://web.push.apple.com/t76-browser-per003';
  pk text := repeat('B', 87); au text := repeat('A', 22);
  a1 uuid; a2 uuid; a3 uuid; a4 uuid;
  fails text := ''; checks int := 0; r jsonb; slot bigint;
  -- Part 14 (F482).
  gj uuid; gk uuid; sj uuid; kj text := 't76-j-owner-key'; kjd text := 't76-j-desk-key'; kk text := 't76-k-owner-key';
  j_on text := ' joined your gym in the MettleUp app. Their phone number is on your member list.';
  j_off text := ' joined your gym in the MettleUp app. Their phone number is not on your member list. Tap to add them.';
  j_see text := ' joined your gym in the MettleUp app. See them in Members using the app.';
  asha uuid; m1 uuid; m2 uuid; m3 uuid; m4 uuid; mk uuid; ids uuid[]; sig text; was timestamptz;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T76 Gym', 'T76GYA', 1) returning gym_id into gid;
  insert into public.gyms(name, join_code, crm_version) values ('T76 Other', 'T76GYB', 1) returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (gid, public._hash_key(ko)), (gb, public._hash_key(kb));
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Dinesh', '9876507511', 'staff') returning staff_id into sdesk;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Om', '9876507513', 'owner') returning staff_id into sper;
  insert into public.gym_sessions(staff_id, key_hash) values (sdesk, public._hash_key(kdesk)), (sper, public._hash_key(kpo));

  -- 1. Turning alerts on: the owner key (no person) and the desk; only the big push companies, only real keys.
  r := public.owner_save_web_push(ko, e_own, pk, au);
  checks := checks + 1; fails := fails || pg_temp.t76_is('1own', r::text, '{"ok": true, "on": true}');
  perform public.owner_save_web_push(kdesk, e_desk, pk, au);
  checks := checks + 1; fails := fails || pg_temp.t76_is('1rows',
    (select string_agg(coalesce(s.name, 'owner-key'), ',' order by w.endpoint collate "C") from public.gym_web_push w left join public.gym_staff s on s.staff_id = w.staff_id where w.gym_id = gid),
    'owner-key,Desk Dinesh');
  checks := checks + 1; fails := fails || pg_temp.t76_is('1badhost',
    pg_temp.t76_run(format('select public.owner_save_web_push(%L, %L, %L, %L)', ko, 'https://evil.example.com/push/t76-xxxxxxxx', pk, au)), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t76_is('1badkeys',
    pg_temp.t76_run(format('select public.owner_save_web_push(%L, %L, %L, %L)', ko, e_own, 'short', au)), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t76_is('1badkey',
    pg_temp.t76_run(format('select public.owner_save_web_push(%L, %L, %L, %L)', 't76-nobody', e_own, pk, au)), 'BAD_KEY');
  -- Saved again: one row, still one.
  perform public.owner_save_web_push(ko, e_own, pk, au);
  checks := checks + 1; fails := fails || pg_temp.t76_is('1once', (select count(*) from public.gym_web_push where gym_id = gid)::text, '2');
  -- "On for this browser" only for the sign-in that saved it.
  checks := checks + 1; fails := fails || pg_temp.t76_is('2on',
    (public.owner_web_push_on(ko, e_own)->>'on') || (public.owner_web_push_on(kdesk, e_own)->>'on') || (public.owner_web_push_on(kb, e_own)->>'on'),
    'truefalsefalse');

  -- 3. The setting: daily at 11:00 am by default; only the owner changes it.
  checks := checks + 1; fails := fails || pg_temp.t76_is('3default', (public.owner_alert_settings(ko) - 'devices' - 'mine' - 'stopped')::text,
    '{"ok": true, "mode": "daily", "minute": 660, "canEdit": true, "weekday": 1}');
  checks := checks + 1; fails := fails || pg_temp.t76_is('3desk', public.owner_alert_settings(kdesk)->>'canEdit', 'false');
  checks := checks + 1; fails := fails || pg_temp.t76_is('3person', public.owner_alert_settings(kpo)->>'canEdit', 'true');
  checks := checks + 1; fails := fails || pg_temp.t76_is('3deskSave',
    pg_temp.t76_run(format('select public.owner_save_alert_settings(%L, %L, 600, 1)', kdesk, 'instant')), 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t76_is('3bad',
    pg_temp.t76_run(format('select public.owner_save_alert_settings(%L, %L, 1440, 1)', ko, 'daily')), 'INVALID');
  r := public.owner_save_alert_settings(kpo, 'weekly', 1200, 5);
  checks := checks + 1; fails := fails || pg_temp.t76_is('3saved', (r->>'mode') || ' ' || (r->>'minute') || ' ' || (r->>'weekday'), 'weekly 1200 5');
  perform public.owner_save_alert_settings(ko, 'daily', 660, 1);

  -- The owner-person's browser too (Safari).
  perform public.owner_save_web_push(kpo, e_po, pk, au);

  -- 4. Urgent alerts go at once, each to who may see it: the complaint to the two owner browsers only, the shop order
  --    to all three. The member who joined waits for the summary.
  perform public._alert(gid, 'member_complaint', 'c1', 't76:c1', 'owner', true, 'Ravi sent your gym a complaint. Open Member messages to read it.', '/member-messages');
  perform public._alert(gid, 'shop_order', 'o1', 't76:o1', 'all', true, 'New shop order 7 from Neha. Get it ready on Shop.', '/shop');
  perform public._alert(gid, 'member_joined', 'j1', 't76:j1', 'all', false, 'Vikram joined your gym in the MettleUp app. See them in Members using the app.', '/members/app');
  select alert_id into a1 from public.gym_alerts where tag = 't76:c1';
  select alert_id into a2 from public.gym_alerts where tag = 't76:o1';
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('4sends', pg_temp.t76_sends(r),
    'dsk002 New shop order 7 from Neha. Get it ready on Shop. mettleup-alert-' || a2
    || ' | own001 New shop order 7 from Neha. Get it ready on Shop. mettleup-alert-' || a2
    || ' | own001 Ravi sent your gym a complaint. Open Member messages to read it. mettleup-alert-' || a1
    || ' | per003 New shop order 7 from Neha. Get it ready on Shop. mettleup-alert-' || a2
    || ' | per003 Ravi sent your gym a complaint. Open Member messages to read it. mettleup-alert-' || a1);
  checks := checks + 1; fails := fails || pg_temp.t76_is('4shape',
    (select string_agg(k, ',' order by k) from jsonb_object_keys(r->'sends'->0) k), 'auth,body,endpoint,p256dh,route,subId,tag,title');
  checks := checks + 1; fails := fails || pg_temp.t76_is('4marked',
    (select string_agg(tag || '=' || coalesce(sent_how, 'waiting'), ',' order by tag) from public.gym_alerts where gym_id = gid),
    't76:c1=instant,t76:j1=waiting,t76:o1=instant');
  -- No double send.
  checks := checks + 1; fails := fails || pg_temp.t76_is('4again', jsonb_array_length(public.hq_panel_push_instant(40)->'sends')::text, '0');

  -- 5. The cap: a first alert always fits whole; the next one waits for the next run.
  perform public._alert(gid, 'phone_link', 'p1', 't76:p1', 'all', true, 'Asha typed their number at the check-in poster. Confirm it on Today.', '/');
  perform public._alert(gid, 'friend_referred', 'f1', 't76:f1', 'all', true, 'Asha''s friend asked about joining your gym. Call them from Enquiries.', '/enquiries');
  update public.gym_alerts set created_at = now() - interval '1 minute' where tag = 't76:p1';
  r := public.hq_panel_push_instant(1);
  checks := checks + 1; fails := fails || pg_temp.t76_is('5cap', jsonb_array_length(r->'sends')::text || ' '
    || (select sent_how from public.gym_alerts where tag = 't76:p1') || ' ' || coalesce((select sent_how from public.gym_alerts where tag = 't76:f1'), 'waiting'),
    '3 instant waiting');
  checks := checks + 1; fails := fails || pg_temp.t76_is('5next', jsonb_array_length(public.hq_panel_push_instant(40)->'sends')::text, '3');

  -- 6. Too old: never sent. 7. A gym with no browser: 'none'.
  perform public._alert(gid, 'shop_order', 'o2', 't76:o2', 'all', true, 'New shop order 8 from Neha. Get it ready on Shop.', '/shop');
  update public.gym_alerts set created_at = now() - interval '7 hours' where tag = 't76:o2';
  perform public._alert(gb, 'shop_order', 'o3', 't76:o3', 'all', true, 'New shop order 9 from Zoya. Get it ready on Shop.', '/shop');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('6late', jsonb_array_length(r->'sends')::text || ' '
    || (select sent_how from public.gym_alerts where tag = 't76:o2') || ' ' || (select sent_how from public.gym_alerts where tag = 't76:o3'), '0 late none');

  -- 8. 'instant' gym: everything at once (the feedback, and the joined member who waited).
  update public.gym_alert_settings set mode = 'instant' where gym_id = gid;
  perform public._alert(gid, 'member_feedback', 'fb0', 't76:fb0', 'all', false, 'Bina sent your gym feedback. Open Member messages to read it.', '/member-messages');
  -- (Its own statement first: a select in the same statement as the call still sees the rows from before it.)
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('8instant', jsonb_array_length(r->'sends')::text || ' '
    || coalesce((select sent_how from public.gym_alerts where tag = 't76:j1'), 'waiting'), '6 instant');
  -- ...and no summary for it.
  checks := checks + 1; fails := fails || pg_temp.t76_is('8nogyms', (select count(*) from jsonb_array_elements(public.hq_panel_digest_gyms()->'gyms') g where g->>'gymId' = gid::text)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t76_is('8noclaim', public.hq_panel_digest_claim(gid, (extract(epoch from now()) * 1000)::bigint - 60000)->>'claimed', 'false');
  update public.gym_alert_settings set mode = 'daily' where gym_id = gid;

  -- 9. The summary. Waiting from 2 hours ago: a joined member (all), feedback (all), an owner-only line.
  perform public._alert(gid, 'member_joined', 'j2', 't76:j2', 'all', false, 'Kiran joined your gym in the MettleUp app. See them in Members using the app.', '/members/app');
  perform public._alert(gid, 'member_feedback', 'fb1', 't76:fb1', 'all', false, 'Bina sent your gym feedback. Open Member messages to read it.', '/member-messages');
  perform public._alert(gid, 'member_complaint', 'c2', 't76:c2', 'owner', false, 'Ravi replied in Member messages. Open it to read the reply.', '/member-messages');
  update public.gym_alerts set created_at = now() - interval '2 hours' where tag in ('t76:j2', 't76:fb1', 't76:c2');
  r := public.hq_panel_digest_gyms();
  checks := checks + 1; fails := fails || pg_temp.t76_is('9gyms',
    (select (g->>'mode') || ' ' || (g->>'minute') || ' ' || (g->>'weekday') || ' ' || coalesce(g->>'lastAt', 'never') || ' '
            || ((g->>'oldestAt')::bigint = floor(extract(epoch from now() - interval '2 hours') * 1000)::bigint)
       from jsonb_array_elements(r->'gyms') g where g->>'gymId' = gid::text),
    'daily 660 1 never true');
  checks := checks + 1; fails := fails || pg_temp.t76_is('9other', (select count(*) from jsonb_array_elements(r->'gyms') g where g->>'gymId' = gb::text)::text, '0');
  slot := floor(extract(epoch from now() - interval '1 hour') * 1000)::bigint;
  r := public.hq_panel_digest_claim(gid, slot, 40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('9claim', (r->>'claimed') || ' | ' || pg_temp.t76_sends(r),
    'true | dsk002 2 new updates from your members. Open the admin app to see them. mettleup-digest'
    || ' | own001 3 new updates from your members. Open the admin app to see them. mettleup-digest'
    || ' | per003 3 new updates from your members. Open the admin app to see them. mettleup-digest');
  checks := checks + 1; fails := fails || pg_temp.t76_is('9marked',
    (select string_agg(tag || '=' || coalesce(sent_how, 'waiting'), ',' order by tag) from public.gym_alerts where tag in ('t76:j2', 't76:fb1', 't76:c2')),
    't76:c2=digest,t76:fb1=digest,t76:j2=digest');
  -- The same slot again (a second run, a retry): nothing.
  r := public.hq_panel_digest_claim(gid, slot, 40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('9twice', (r->>'claimed') || ' ' || jsonb_array_length(r->'sends'), 'false 0');
  -- A slot in the future, or no gym: refused.
  checks := checks + 1; fails := fails || pg_temp.t76_is('9future',
    pg_temp.t76_run(format('select public.hq_panel_digest_claim(%L::uuid, %s)', gid, floor(extract(epoch from now() + interval '1 hour') * 1000)::bigint)), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t76_is('9nogym',
    pg_temp.t76_run(format('select public.hq_panel_digest_claim(%L::uuid, %s)', gen_random_uuid(), slot)), 'INVALID');

  -- 10. The next summary (a day later): one alert, so each browser gets its own line and page.
  update public.gym_alert_settings set last_digest_at = now() - interval '1 day' where gym_id = gid;
  perform public._alert(gid, 'report_sent', 'rp1', 't76:rp1', 'all', false, 'Asha sent the workout report you asked for. Open their page to read it.', '/members/t76-r-asha');
  update public.gym_alerts set created_at = now() - interval '30 minutes' where tag = 't76:rp1';
  select alert_id into a3 from public.gym_alerts where tag = 't76:rp1';
  r := public.hq_panel_digest_claim(gid, floor(extract(epoch from now() - interval '10 minutes') * 1000)::bigint, 40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('10one',
    (select string_agg(distinct (x->>'body') || ' ' || (x->>'route') || ' ' || (x->>'tag'), '|') from jsonb_array_elements(r->'sends') x)
      || ' ' || jsonb_array_length(r->'sends'),
    'Asha sent the workout report you asked for. Open their page to read it. /members/t76-r-asha mettleup-alert-' || a3 || ' 3');

  -- 11. A desk person signs out: their browser gets nothing more and is dropped.
  update public.gym_sessions set ended_at = now() where key_hash = public._hash_key(kdesk);
  perform public._alert(gid, 'shop_order', 'o4', 't76:o4', 'all', true, 'New shop order 10 from Neha. Get it ready on Shop.', '/shop');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('11signedout', jsonb_array_length(r->'sends') || ' '
    || (select count(*) from public.gym_web_push where gym_id = gid), '2 2');

  -- 12. A browser turned off, and an address the push company says is gone.
  checks := checks + 1; fails := fails || pg_temp.t76_is('12off', public.owner_clear_web_push(kpo, e_po)->>'removed', '1');
  checks := checks + 1; fails := fails || pg_temp.t76_is('12drop', public.hq_panel_drop_push(jsonb_build_array(e_own, 'https://fcm.googleapis.com/fcm/send/none'))->>'dropped', '1');
  checks := checks + 1; fails := fails || pg_temp.t76_is('12empty', (select count(*) from public.gym_web_push where gym_id = gid)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t76_is('12invalid', pg_temp.t76_run('select public.hq_panel_drop_push(''{}''::jsonb)'), 'INVALID');

  -- 13. Who may call what.
  checks := checks + 1;
  if has_function_privilege('anon', 'public.hq_panel_push_instant(int)', 'execute')
     or has_function_privilege('anon', 'public.hq_panel_digest_gyms()', 'execute')
     or has_function_privilege('authenticated', 'public.hq_panel_digest_claim(uuid, bigint, int)', 'execute')
     or has_function_privilege('anon', 'public.hq_panel_drop_push(jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.hq_panel_digest_claim(uuid, bigint, int)', 'execute')
     or not has_function_privilege('anon', 'public.owner_save_web_push(text, text, text, text)', 'execute')
     or not has_function_privilege('anon', 'public.owner_save_alert_settings(text, text, int, int)', 'execute')
     or has_function_privilege('anon', 'public._web_push_live(public.gym_web_push)', 'execute')
     or has_table_privilege('anon', 'public.gym_web_push', 'select')
     or has_table_privilege('authenticated', 'public.gym_alert_settings', 'update') then fails := fails || ' 13'; end if;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  checks := checks + 1; fails := fails || pg_temp.t76_is('13guard', pg_temp.t76_run('select public.hq_panel_push_instant(1)'), 'HQ_ONLY');
  perform set_config('request.jwt.claims', '', true);

  -- 14. F482 (0175): a person joins the gym in the app. The real trigger writes the row; two gyms; "once a day".
  insert into public.gyms(name, join_code, crm_version) values ('T76 Joins', 'T76GYJ', 1) returning gym_id into gj;
  insert into public.gyms(name, join_code, crm_version) values ('T76 Busy', 'T76GYK', 1) returning gym_id into gk;
  insert into public.gym_owner_keys(gym_id, key_hash) values (gj, public._hash_key(kj)), (gk, public._hash_key(kk));
  insert into public.gym_staff(gym_id, name, phone, role) values (gj, 'Desk Divya', '9876507521', 'staff') returning staff_id into sj;
  insert into public.gym_sessions(staff_id, key_hash) values (sj, public._hash_key(kjd));
  perform public.owner_save_web_push(kj, 'https://fcm.googleapis.com/fcm/send/t76-browser-jow001', pk, au);
  perform public.owner_save_web_push(kjd, 'https://fcm.googleapis.com/fcm/send/t76-browser-jdk002', pk, au);
  perform public.owner_save_web_push(kk, 'https://fcm.googleapis.com/fcm/send/t76-browser-kow001', pk, au);
  perform public.owner_save_alert_settings(kj, 'daily', 660, 1);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gj, 'member', 't76-r-bina', '{"fullName":"Bina Shah","phone":"9876507601"}', 1),
    (gj, 'member', 't76-r-dev', '{"fullName":"Dev Old","phone":"9876507603"}', 1),
    (gj, 'member', 't76-r-asha', '{"fullName":"Asha Rao","phone":"9876507607"}', 1);

  -- 14a. Younger than 40 seconds: it waits for the number.
  asha := pg_temp.t76_join(gj, 'Asha Rao', 't76-j-asha', interval '20 seconds');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14young', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(asha), '/waiting');
  -- 14b. The summary runs now: it leaves the join, and still takes the old kinds.
  perform public._alert(gj, 'member_feedback', 'fbj', 't76:fbj', 'all', false, 'Bina sent your gym feedback. Open Member messages to read it.', '/member-messages');
  update public.gym_alerts set created_at = now() - interval '20 seconds' where tag = 't76:fbj';
  r := public.hq_panel_digest_claim(gj, floor(extract(epoch from now() - interval '10 seconds') * 1000)::bigint, 40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14digest', (r->>'claimed') || '/' || pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(asha),
    'true/jdk002 Bina sent your gym feedback. Open Member messages to read it. | jow001 Bina sent your gym feedback. Open Member messages to read it./waiting');
  -- 14c. 0189: with no number yet it waits 5 minutes; then it goes at once, also with "once a day", with the first words,
  --      its own tag and page. (The times of 0189 are in tests/0189; below, who is not on the list joined 6 minutes ago.)
  update public.gym_alerts set created_at = now() - interval '5 minutes' where tag = 'joined:' || asha;
  r := public.hq_panel_push_instant(40);
  select alert_id into a4 from public.gym_alerts where tag = 'joined:' || asha;
  checks := checks + 1; fails := fails || pg_temp.t76_is('14once', pg_temp.t76_sends(r) || '/' || (r->'sends'->0->>'route'),
    'jdk002 Asha' || j_see || ' mettleup-alert-' || a4 || ' | jow001 Asha' || j_see || ' mettleup-alert-' || a4 || '//members/app');
  -- 14d. Three in one round, one round can send them all: one push each. On the list; not on the list; on the list but
  --      not linked.
  m1 := pg_temp.t76_join(gj, 'Bina Shah', 't76-j-bina', interval '3 minutes');
  update public.gym_members set checkin_phone = '+919876507601', phone_checked_at = now() where member_id = m1;
  m2 := pg_temp.t76_join(gj, 'Chetan Das', 't76-j-chetan', interval '6 minutes', '9876507602');
  m3 := pg_temp.t76_join(gj, 'Dev Jain', 't76-j-dev', interval '1 minute', '9876507603');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14three', pg_temp.t76_bodies(r),
    'jdk002 Bina' || j_on || ' | jdk002 Chetan' || j_off || ' | jdk002 Dev' || j_see
    || ' | jow001 Bina' || j_on || ' | jow001 Chetan' || j_off || ' | jow001 Dev' || j_see);
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14threeagain', pg_temp.t76_bodies(r), '');
  -- 14e. The number is proved after the alert: the bell line changes, nothing more is sent.
  select sent_at into was from public.gym_alerts where tag = 'joined:' || asha;
  update public.gym_members set checkin_phone = '+919876507607', phone_checked_at = now() where member_id = asha;
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14later', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_line(asha) || '/'
    || (was is not null and was = (select sent_at from public.gym_alerts where tag = 'joined:' || asha)), '/Asha' || j_on || '/true');
  -- 14f. A person who is gone (a reset deletes the waiting number, which fires the trigger): nothing, and no error.
  checks := checks + 1; fails := fails || pg_temp.t76_is('14nobody',
    pg_temp.t76_run(format('select public._alert_joined_words(%L::uuid)', gen_random_uuid())), 'ok');
  perform pg_temp.t76_past(gj);

  -- 14g. The person asks the desk after the join (the real call): only the desk request goes, and its row takes the join's row away (0189).
  m1 := pg_temp.t76_join(gj, 'Esha Nair', 't76-j-esha', interval '1 minute', '9876507604');
  perform public.member_ask_desk('t76-j-esha');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14desk', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(m1),
    'jdk002 Esha asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.'
    || ' | jow001 Esha asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.'
    || '/no row');
  -- 14h. The person waits at the check-in poster after the join: only that alert goes.
  m1 := pg_temp.t76_join(gj, 'Farid Khan', 't76-j-farid', interval '1 minute');
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (gj, m1, 't76-r-none', '+919876507605');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14poster', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(m1),
    'jdk002 Farid typed their number at the check-in poster. Confirm it on Today.'
    || ' | jow001 Farid typed their number at the check-in poster. Confirm it on Today./no row');
  -- 14i. The person left before the alert: nothing goes, and the bell line keeps its words.
  m1 := pg_temp.t76_join(gj, 'Gita Bose', 't76-j-gita', interval '6 minutes', '9876507608');
  update public.gym_members set left_at = now() where member_id = m1;
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14left', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(m1) || '/' || pg_temp.t76_line(m1),
    '/none/Gita' || j_off);
  -- 14j. The words change while it waits (a new list record alone fires nothing): the words of now are sent.
  m1 := pg_temp.t76_join(gj, 'Kavi Rao', 't76-j-kavi', interval '1 minute', '9876507606');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gj, 'member', 't76-r-kavi', '{"fullName":"Kavi Rao","phone":"9876507606"}', 1);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14oldwords', pg_temp.t76_line(m1), 'Kavi' || j_off);
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14newwords', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_line(m1),
    'jdk002 Kavi' || j_see || ' | jow001 Kavi' || j_see || '/Kavi' || j_see);
  perform pg_temp.t76_past(gj);

  -- 14k. Four in one round: one push to each browser with the count, every row marked, nothing the second time. The
  --      other gym in the same round has one join: its own words, to its own browser.
  m1 := pg_temp.t76_join(gj, 'Lata One', 't76-j-l1', interval '9 minutes');
  m2 := pg_temp.t76_join(gj, 'Lata Two', 't76-j-l2', interval '8 minutes');
  m3 := pg_temp.t76_join(gj, 'Lata Three', 't76-j-l3', interval '7 minutes');
  m4 := pg_temp.t76_join(gj, 'Lata Four', 't76-j-l4', interval '6 minutes');
  mk := pg_temp.t76_join(gk, 'Zoya Ali', 't76-j-zoya', interval '6 minutes');
  select alert_id into a4 from public.gym_alerts where tag = 'joined:' || m1;
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14four', pg_temp.t76_sends(r),
    'jdk002 4 people joined your gym in the MettleUp app. mettleup-joined-' || a4
    || ' | jow001 4 people joined your gym in the MettleUp app. mettleup-joined-' || a4
    || ' | kow001 Zoya' || j_see || ' mettleup-alert-' || (select alert_id from public.gym_alerts where tag = 'joined:' || mk));
  checks := checks + 1; fails := fails || pg_temp.t76_is('14fourmarked',
    concat_ws(',', pg_temp.t76_how(m1), pg_temp.t76_how(m2), pg_temp.t76_how(m3), pg_temp.t76_how(m4), pg_temp.t76_how(mk)),
    'instant,instant,instant,instant,instant');
  checks := checks + 1; fails := fails || pg_temp.t76_is('14fourroute',
    (select string_agg(distinct x->>'route', ',') from jsonb_array_elements(r->'sends') x), '/members/app');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14fouragain', pg_temp.t76_bodies(r), '');
  perform pg_temp.t76_past(gj);
  perform pg_temp.t76_past(gk);

  -- 14l. More browsers than one round can send: 3 joins x 4 browsers, at most 10 a round.
  perform public.owner_save_web_push(kj, 'https://fcm.googleapis.com/fcm/send/t76-browser-jow003', pk, au);
  perform public.owner_save_web_push(kj, 'https://fcm.googleapis.com/fcm/send/t76-browser-jow004', pk, au);
  m1 := pg_temp.t76_join(gj, 'Mona One', 't76-j-m1', interval '8 minutes');
  m2 := pg_temp.t76_join(gj, 'Mona Two', 't76-j-m2', interval '7 minutes');
  m3 := pg_temp.t76_join(gj, 'Mona Three', 't76-j-m3', interval '6 minutes');
  r := public.hq_panel_push_instant(10);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14many', pg_temp.t76_bodies(r),
    'jdk002 3 people joined your gym in the MettleUp app. | jow001 3 people joined your gym in the MettleUp app.'
    || ' | jow003 3 people joined your gym in the MettleUp app. | jow004 3 people joined your gym in the MettleUp app.');
  -- 14m. One join is never a count, however many browsers.
  m1 := pg_temp.t76_join(gj, 'Nila Sen', 't76-j-nila', interval '6 minutes');
  r := public.hq_panel_push_instant(2);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14single', pg_temp.t76_bodies(r),
    'jdk002 Nila' || j_see || ' | jow001 Nila' || j_see || ' | jow003 Nila' || j_see || ' | jow004 Nila' || j_see);
  perform pg_temp.t76_past(gj);

  -- 14n. A browser whose person has read every row gets nothing. And when the count does not fit after another alert,
  --      nothing is marked: it goes whole in the next round.
  m1 := pg_temp.t76_join(gj, 'Omar One', 't76-j-o1', interval '9 minutes');
  m2 := pg_temp.t76_join(gj, 'Omar Two', 't76-j-o2', interval '8 minutes');
  m3 := pg_temp.t76_join(gj, 'Omar Three', 't76-j-o3', interval '7 minutes');
  m4 := pg_temp.t76_join(gj, 'Omar Four', 't76-j-o4', interval '6 minutes');
  select array_agg(alert_id) into ids from public.gym_alerts
   where tag in ('joined:' || m1, 'joined:' || m2, 'joined:' || m3, 'joined:' || m4);
  perform public.owner_alerts_read(kjd, ids);
  perform public._alert(gj, 'shop_order', 'oj', 't76:oj', 'all', true, 'New shop order 11 from Neha. Get it ready on Shop.', '/shop');
  update public.gym_alerts set created_at = now() - interval '10 minutes' where tag = 't76:oj';
  r := public.hq_panel_push_instant(5);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14nofit',
    jsonb_array_length(r->'sends') || '/' || (r->'sends'->0->>'body') || '/' || concat_ws(',', pg_temp.t76_how(m1), pg_temp.t76_how(m4)),
    '4/New shop order 11 from Neha. Get it ready on Shop./waiting,waiting');
  r := public.hq_panel_push_instant(5);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14read', pg_temp.t76_bodies(r) || '/' || concat_ws(',', pg_temp.t76_how(m1), pg_temp.t76_how(m4)),
    'jow001 4 people joined your gym in the MettleUp app. | jow003 4 people joined your gym in the MettleUp app.'
    || ' | jow004 4 people joined your gym in the MettleUp app./instant,instant');

  -- 14o. A busy hour. 9 sent in the last hour: the next one still goes. 10 sent, the newest 5 minutes old: a join waits
  --      (a shop order does not). The newest 11 minutes old: it goes.
  insert into public.gym_alerts(gym_id, kind, ref_id, tag, audience, urgent, line, route, created_at, sent_at, sent_how)
    select gk, 'member_joined', 't76-h' || i, 'joined:t76-h' || i, 'all', true, 'Someone' || j_see, '/members/app',
           now() - interval '6 minutes', now() - interval '5 minutes', 'instant' from generate_series(1, 9) i;
  m1 := pg_temp.t76_join(gk, 'Ivan Paul', 't76-j-ivan', interval '6 minutes');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14nine', pg_temp.t76_bodies(r), 'kow001 Ivan' || j_see);
  update public.gym_alerts set sent_at = now() - interval '5 minutes' where tag = 'joined:' || m1;
  m2 := pg_temp.t76_join(gk, 'Hari Om', 't76-j-hari', interval '6 minutes');
  perform public._alert(gk, 'shop_order', 'ok', 't76:ok', 'all', true, 'New shop order 12 from Neha. Get it ready on Shop.', '/shop');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14busy', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(m2),
    'kow001 New shop order 12 from Neha. Get it ready on Shop./waiting');
  update public.gym_alerts set sent_at = now() - interval '11 minutes'
   where gym_id = gk and tag like 'joined:%' and sent_at = now() - interval '5 minutes';
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14busyover', pg_temp.t76_bodies(r) || '/' || pg_temp.t76_how(m2), 'kow001 Hari' || j_see || '/instant');
  perform pg_temp.t76_past(gk);

  -- 14p. A gym that gets everything at once: one push for a join, never two.
  insert into public.gym_alert_settings(gym_id, mode) values (gk, 'instant') on conflict (gym_id) do update set mode = 'instant';
  m1 := pg_temp.t76_join(gk, 'Jaya Rao', 't76-j-jaya', interval '6 minutes');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14instant', pg_temp.t76_bodies(r), 'kow001 Jaya' || j_see);
  r := public.hq_panel_push_instant(40);
  checks := checks + 1; fails := fails || pg_temp.t76_is('14instantagain', pg_temp.t76_bodies(r), '');

  -- 14q. Nobody outside may call the helpers.
  foreach sig in array array['_alert_joined_line(text, boolean)', '_alert_joined_words(uuid)', '_alert_joined_on_member()',
                             '_alert_joined_on_pending()', '_alert_joined_hold(uuid)', '_alert_joined_wanted(public.gym_alerts)',
                             '_alert_member_joined()'] loop
    checks := checks + 1;
    if has_function_privilege('anon', 'public.' || sig, 'execute')
       or has_function_privilege('authenticated', 'public.' || sig, 'execute') then fails := fails || ' 14q:' || sig; end if;
  end loop;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
