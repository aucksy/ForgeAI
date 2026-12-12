-- R-1008 "Members pick what their message is about" test (0158). Runs in CI after every migration
-- (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  — everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         — the checks that failed (label:what came back).
-- Who: an owner key, an owner person who is also ticked as Trainer, the front desk (no tick), two trainers (ticked).
-- Each message's first line is its label: kind (q question, f feedback, c complaint) - topic (wo My workout,
-- tr A trainer, ds Front desk staff, cl Cleanliness, ma Machines, fe Fees and payments, ti Timings, ot Something else).
-- 'q-wo-tara' is a My workout question sent to the trainer Tara by name.
-- The expected lists below are written out by hand from the owner-approved table (docs/designs/R-1008.md section 6),
-- never computed from the code under test:
--   My workout: trainers + owner (every kind). A trainer, Front desk staff: question desk + owner; feedback and
--   complaint owner only. Cleanliness, Machines, Fees, Timings: desk + owner. Something else: desk + owner, but a
--   complaint owner only.

create or replace function pg_temp.t158_run(q text) returns text
  language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t158_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The labels of the threads a key lists, sorted.
create or replace function pg_temp.t158_list(p_key text) returns text
  language sql as $$
  select coalesce(string_agg(x->'messages'->0->>'text', ',' order by x->'messages'->0->>'text'), '-')
    from jsonb_array_elements(public.owner_talk_list(p_key)->'threads') x
$$;

-- The labels of the member-message alerts a person (null: the owner key) may see, from the alerts saved before the
-- threads were deleted (so the same check runs with and without the thread).
create temp table t158_al(label text, a public.gym_alerts) on commit drop;
create or replace function pg_temp.t158_alerted(p_gym uuid, p_staff uuid) returns text
  language sql as $$
  select coalesce(string_agg(distinct x.label, ',' order by x.label), '-')
    from t158_al x
   where public._alert_visible(public._alert_viewer(p_gym, p_staff), x.a)
$$;

do $$
declare
  ga uuid; s_owner uuid; s_desk uuid; s_tara uuid; s_vik uuid; s_zed uuid; gb uuid; m uuid;
  kok text := 't158-owner-key'; kop text := 't158-owner-session'; kd text := 't158-desk-session';
  kt text := 't158-tara-session'; kv text := 't158-vikram-session';
  ka text := 't158-member-asha';
  fails text := ''; checks int := 0; r jsonb; k text; tp text; lbl text; mk text; n int := 0;
  t_cds uuid; t_cma uuid; t_fma uuid; t_cwo uuid; t_qtara uuid;
  want_owner text := 'c-cl,c-ds,c-fe,c-ma,c-ot,c-ti,c-tr,c-wo,f-cl,f-ds,f-fe,f-ma,f-ot,f-ti,f-tr,f-wo,q-cl,q-ds,q-fe,q-ma,q-ot,q-ti,q-tr,q-wo,q-wo-tara';
  want_desk text := 'c-cl,c-fe,c-ma,c-ti,f-cl,f-fe,f-ma,f-ot,f-ti,q-cl,q-ds,q-fe,q-ma,q-ot,q-ti,q-tr';
  want_tara text := 'c-wo,f-wo,q-wo,q-wo-tara';
  want_vik text := 'c-wo,f-wo,q-wo';
begin
  update public.member_push_notes set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T158 Gym', 'T158GA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T158 Other', 'T158GB', 1) returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(kok));
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Om Prakash', '9876515801', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Dinesh Desk', '9876515802', 'staff') returning staff_id into s_desk;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Tara Singh', '9876515803', 'staff') returning staff_id into s_tara;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Vikram Rao', '9876515804', 'staff') returning staff_id into s_vik;
  insert into public.gym_staff(gym_id, name, phone, role) values (gb, 'Zed Other', '9876515805', 'staff') returning staff_id into s_zed;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_desk, public._hash_key(kd)),
    (s_tara, public._hash_key(kt)), (s_vik, public._hash_key(kv));
  insert into public.gym_trainers(staff_id, gym_id) values (s_tara, ga), (s_vik, ga), (s_owner, ga), (s_zed, gb);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Asha', '+919829158000', public._hash_key(ka));
  update public.gym_members set phone_checked_at = now() where gym_id = ga and phone_checked_at is null;

  -- 1. The probe: member_talk_topics answers (the new app's sign that this server knows topics), with the trainers.
  r := public.member_talk_topics(ka);
  checks := checks + 1; fails := fails || pg_temp.t158_is('1probe',
    (r->>'topics') || '/' || (select string_agg(x->>'name', ',' order by x->>'name') from jsonb_array_elements(r->'trainers') x),
    'true/Tara Singh,Vikram Rao');

  -- 2. Refused, and nothing written.
  checks := checks + 1; fails := fails || pg_temp.t158_is('2notopic', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, null, null, null)', ka, 'question', 'x')), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2badtopic', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, null, null)', ka, 'question', 'x', 'parking')), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2badkind', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, null, null)', ka, 'praise', 'x', 'machines')), 'INVALID');
  -- A trainer by name only for a My workout question.
  checks := checks + 1; fails := fails || pg_temp.t158_is('2staffcomplaint', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, %L::uuid, null)', ka, 'complaint', 'x', 'workout', s_tara)), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2stafftopic', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, %L::uuid, null)', ka, 'question', 'x', 'machines', s_tara)), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2deskperson', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, %L::uuid, null)', ka, 'question', 'x', 'workout', s_desk)), 'NOT_TRAINER');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2othergym', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, %L::uuid, null)', ka, 'question', 'x', 'workout', s_zed)), 'NOT_TRAINER');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2anoncomplaint', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, true, %L, %L, null, null)', ka, 'complaint', 'x', 'machines')), 'ANON_FEEDBACK_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2badkey', pg_temp.t158_run(format('select public.member_talk_send_topic(%L, %L, false, %L, %L, null, null)', 'nope', 'question', 'x', 'machines')), 'BAD_KEY');
  checks := checks + 1; fails := fails || pg_temp.t158_is('2nothing', (select count(*)::text from public.gym_talk_threads where gym_id = ga), '0');
  -- The table refuses an unknown topic, and a trainer by name on anything but a My workout question.
  select member_id into m from public.gym_members where gym_id = ga limit 1;
  checks := checks + 1; fails := fails || pg_temp.t158_is('2table',
    pg_temp.t158_run(format('insert into public.gym_talk_threads(gym_id, member_id, kind, topic) values (%L, %L, %L, %L)', ga, m, 'question', 'parking')) || '/' ||
    pg_temp.t158_run(format('insert into public.gym_talk_threads(gym_id, member_id, kind, topic, to_who, to_staff, to_name) values (%L, %L, %L, %L, %L, %L, %L)', ga, m, 'question', 'machines', 'trainer', s_tara, 'Tara Singh')),
    'new row for relation "gym_talk_threads" violates check constraint "gym_talk_topic"/new row for relation "gym_talk_threads" violates check constraint "gym_talk_topic_to"');

  -- 3. One message per kind and topic, each from its own member (the 5-a-day limit), first line = label.
  foreach k in array array['q', 'f', 'c'] loop
    foreach tp in array array['wo', 'tr', 'ds', 'cl', 'ma', 'fe', 'ti', 'ot'] loop
      lbl := k || '-' || tp; n := n + 1; mk := 't158-m-' || lbl;
      insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at)
        values (ga, 'Ravi', '+9198291581' || lpad(n::text, 2, '0'), public._hash_key(mk), now());
      r := public.member_talk_send_topic(mk,
             case k when 'q' then 'question' when 'f' then 'feedback' else 'complaint' end, false, lbl,
             case tp when 'wo' then 'workout' when 'tr' then 'trainer' when 'ds' then 'desk_staff' when 'cl' then 'cleanliness'
                     when 'ma' then 'machines' when 'fe' then 'fees' when 'ti' then 'timings' else 'other' end,
             null, 'once-' || lbl);
      if lbl = 'c-ds' then t_cds := (r->'thread'->>'id')::uuid; end if;
      if lbl = 'c-ma' then t_cma := (r->'thread'->>'id')::uuid; end if;
      if lbl = 'f-ma' then t_fma := (r->'thread'->>'id')::uuid; end if;
      if lbl = 'c-wo' then t_cwo := (r->'thread'->>'id')::uuid; end if;
    end loop;
  end loop;
  r := public.member_talk_send_topic(ka, 'question', false, 'q-wo-tara', 'workout', s_tara, 'once-qtara');
  t_qtara := (r->'thread'->>'id')::uuid;
  checks := checks + 1; fails := fails || pg_temp.t158_is('3memberrow',
    (r->'thread'->>'topic') || '/' || (r->'thread'->>'to') || '/' || (r->'thread'->>'toName'), 'workout/trainer/Tara Singh');
  -- The same tap twice (no signal, the app tries again with the same once-key): one thread.
  r := public.member_talk_send_topic(ka, 'question', false, 'q-wo-tara', 'workout', s_tara, 'once-qtara');
  checks := checks + 1; fails := fails || pg_temp.t158_is('3once',
    (r->>'again') || '/' || (r->'thread'->>'id') || '/' || (select count(*)::text from public.gym_talk_threads where member_id = m),
    'true/' || t_qtara::text || '/1');
  -- Anonymous feedback is allowed (feedback only, as today).
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at)
    values (ga, 'Neha', '+919829158199', public._hash_key('t158-m-anon'), now());
  r := public.member_talk_send_topic('t158-m-anon', 'feedback', true, 'anon', 'machines', null, null);
  checks := checks + 1; fails := fails || pg_temp.t158_is('3anon', (r->'thread'->>'anonymous') || '/' || (r->'thread'->>'topic'), 'true/machines');
  -- The gym's row carries the topic.
  r := (select x from jsonb_array_elements(public.owner_talk_list(kok)->'threads') x where x->>'id' = t_cma::text);
  checks := checks + 1; fails := fails || pg_temp.t158_is('3gymrow', (r->>'topic') || '/' || coalesce(r->>'to', 'none'), 'machines/none');
  delete from public.gym_talk_threads where member_id = (select member_id from public.gym_members where key_hash = public._hash_key('t158-m-anon'));

  -- 4. Who lists what (all 24 cells, plus the question to Tara by name).
  checks := checks + 1; fails := fails || pg_temp.t158_is('4ownerkey', pg_temp.t158_list(kok), want_owner);
  checks := checks + 1; fails := fails || pg_temp.t158_is('4owner', pg_temp.t158_list(kop), want_owner);
  checks := checks + 1; fails := fails || pg_temp.t158_is('4desk', pg_temp.t158_list(kd), want_desk);
  checks := checks + 1; fails := fails || pg_temp.t158_is('4tara', pg_temp.t158_list(kt), want_tara);
  checks := checks + 1; fails := fails || pg_temp.t158_is('4vikram', pg_temp.t158_list(kv), want_vik);
  -- Nothing of the complaint about the front desk reaches the desk or a trainer (not its words, not its id).
  checks := checks + 1; fails := fails || pg_temp.t158_is('4nodesk',
    (position(t_cds::text in public.owner_talk_list(kd)::text) + position(t_cds::text in public.owner_talk_list(kt)::text))::text, '0');
  -- A trainer now sees My workout feedback, so the panel offers trainers the Feedback filter.
  checks := checks + 1; fails := fails || pg_temp.t158_is('4trainerfeedback',
    (public.owner_talk_list(kt)->>'feedback') || '/' || (public.owner_talk_list(kd)->>'feedback'), 'true/true');

  -- 5. The count (the menu badge).
  checks := checks + 1; fails := fails || pg_temp.t158_is('5count',
    (public.owner_talk_count(kok)->>'waiting') || '/' || (public.owner_talk_count(kd)->>'waiting') || '/' ||
    (public.owner_talk_count(kt)->>'waiting') || '/' || (public.owner_talk_count(kv)->>'waiting'), '25/16/4/3');

  -- 6. Alerts (bell, Today, browser push all ask _alert_visible person by person). Who is alerted = who reads.
  insert into t158_al(label, a)
    select l.body, a from public.gym_alerts a
      join public.gym_talk_threads t on t.thread_id::text = a.ref_id
      join lateral (select x.body from public.gym_talk_messages x where x.thread_id = t.thread_id
                     order by x.created_at, x.seq limit 1) l on true
     where a.gym_id = ga and a.kind in ('member_question', 'member_feedback', 'member_complaint');
  checks := checks + 1; fails := fails || pg_temp.t158_is('6ownerkey', pg_temp.t158_alerted(ga, null), want_owner);
  checks := checks + 1; fails := fails || pg_temp.t158_is('6owner', pg_temp.t158_alerted(ga, s_owner), want_owner);
  checks := checks + 1; fails := fails || pg_temp.t158_is('6desk', pg_temp.t158_alerted(ga, s_desk), want_desk);
  checks := checks + 1; fails := fails || pg_temp.t158_is('6tara', pg_temp.t158_alerted(ga, s_tara), want_tara);
  checks := checks + 1; fails := fails || pg_temp.t158_is('6vikram', pg_temp.t158_alerted(ga, s_vik), want_vik);
  -- No new alert kind: an older admin panel still shows these. The audience is saved from the routing cell.
  checks := checks + 1; fails := fails || pg_temp.t158_is('6kinds',
    (select string_agg(distinct (x.a).kind, ',' order by (x.a).kind) from t158_al x), 'member_complaint,member_feedback,member_question');
  checks := checks + 1; fails := fails || pg_temp.t158_is('6audience',
    (select string_agg(x.label || ':' || (x.a).audience, ',' order by x.label) from t158_al x where x.label in ('c-ds', 'c-ma', 'c-wo', 'c-ot', 'q-wo-tara')),
    'c-ds:owner,c-ma:desk,c-ot:owner,c-wo:trainers,q-wo-tara:owner');
  -- The line names the kind and topic, never the message text; a complaint stays instant.
  checks := checks + 1; fails := fails || pg_temp.t158_is('6lines',
    (select string_agg((x.a).line || '|' || (x.a).urgent::text, ' / ' order by x.label) from t158_al x where x.label in ('c-ds', 'f-ma', 'q-ti', 'q-wo-tara')),
    'Ravi sent a complaint about the front desk staff. Open Member messages to read it.|true / ' ||
    'Ravi sent feedback about machines. Open Member messages to read it.|false / ' ||
    'Ravi sent a question about timings. Open Member messages to reply.|false / ' ||
    'Asha sent you a question about their workout. Open Member messages to reply.|false');
  checks := checks + 1; fails := fails || pg_temp.t158_is('6notext',
    (select count(*)::text from t158_al x where position(x.label in (x.a).line) > 0), '0');

  -- 7. The bell list (owner_alert_list) adds the topic, who sent it and the first 80 characters, only to a viewer
  -- who may see the alert; the push reads the alert itself, which holds no text.
  r := (select x from jsonb_array_elements(public.owner_alert_list(kok)->'open') x where x->>'id' = (select ((y.a).alert_id)::text from t158_al y where y.label = 'c-ma'));
  checks := checks + 1; fails := fails || pg_temp.t158_is('7preview', (r->>'topic') || '/' || (r->>'from') || '/' || (r->>'preview'), 'machines/Ravi/c-ma');
  update public.gym_talk_messages set body = repeat('a', 100) where thread_id = t_fma and not from_gym;
  r := (select x from jsonb_array_elements(public.owner_alert_list(kd)->'open') x where x->>'id' = (select ((y.a).alert_id)::text from t158_al y where y.label = 'f-ma'));
  checks := checks + 1; fails := fails || pg_temp.t158_is('7preview80', length(r->>'preview')::text, '80');
  checks := checks + 1; fails := fails || pg_temp.t158_is('7deskhidden',
    (position('c-ds' in public.owner_alert_list(kd)::text) + position('c-ds' in public.owner_alert_list(kt)::text))::text, '0');

  -- 8. Replies only by the people who read it: the desk may not answer the complaint about the desk; Vikram may not
  -- answer the question to Tara; Tara may answer a My workout complaint.
  checks := checks + 1; fails := fails || pg_temp.t158_is('8desk', pg_temp.t158_run(format('select public.owner_talk_reply(%L, %L::uuid, %L)', kd, t_cds, 'Hi')), 'NOT_FOUND');
  checks := checks + 1; fails := fails || pg_temp.t158_is('8vikram', pg_temp.t158_run(format('select public.owner_talk_reply(%L, %L::uuid, %L)', kv, t_qtara, 'Hi')), 'NOT_FOUND');
  checks := checks + 1; fails := fails || pg_temp.t158_is('8tara', pg_temp.t158_run(format('select public.owner_talk_reply(%L, %L::uuid, %L)', kt, t_cwo, 'Sorry, I will plan it better.')), 'ok');

  -- 9. The threads are gone (180 days, or the member left): every alert still reaches only its readers, from its
  -- saved audience alone. The question to Tara by name falls back to the owner only (safe side).
  delete from public.gym_talk_threads where gym_id = ga;
  checks := checks + 1; fails := fails || pg_temp.t158_is('9owner', pg_temp.t158_alerted(ga, null), want_owner);
  checks := checks + 1; fails := fails || pg_temp.t158_is('9desk', pg_temp.t158_alerted(ga, s_desk), want_desk);
  checks := checks + 1; fails := fails || pg_temp.t158_is('9tara', pg_temp.t158_alerted(ga, s_tara), want_vik);
  checks := checks + 1; fails := fails || pg_temp.t158_is('9vikram', pg_temp.t158_alerted(ga, s_vik), want_vik);

  -- 10. Who may call: the two member calls check the key themselves; the helpers stay closed.
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.member_talk_topics(text)', 'execute')
     or not has_function_privilege('anon', 'public.member_talk_send_topic(text, text, boolean, text, text, uuid, text)', 'execute')
     or has_function_privilege('anon', 'public._talk_readers(text, text)', 'execute')
     or has_function_privilege('anon', 'public._alert_preview(public.gym_alerts)', 'execute')
     or has_function_privilege('anon', 'public._talk_visible(jsonb, public.gym_talk_threads)', 'execute')
     or has_function_privilege('anon', 'public._alert_visible(jsonb, public.gym_alerts)', 'execute') then fails := fails || ' 10fn'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
