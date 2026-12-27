-- 0222 (R-1369). Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the SQL Editor.
-- It ALWAYS ends in an error, which undoes the test rows: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
create or replace function pg_temp.t222_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
create or replace function pg_temp.t222_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  a uuid; b uuid; s uuid; m uuid; o uuid; c uuid; q_old uuid; q_new uuid; r jsonb; fails text := ''; checks int := 0;
  td date := public._ist_today(); d10 text := to_char(public._ist_today() + 10, 'YYYY-MM-DD'); today text := to_char(public._ist_today(), 'YYYY-MM-DD');
  soon text := to_char(public._ist_today() + 3, 'YYYY-MM-DD'); plan_before jsonb;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T222 Gym A', 'T222GA', 1) returning gym_id into a;
  insert into public.gyms(name, join_code, crm_version) values ('T222 Gym B', 'T222GB', 1) returning gym_id into b;
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Olga Owner', '9876522201', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t222-owner'));
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Dina Desk', '9876522202', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t222-desk'));
  insert into public.gym_staff(gym_id, name, phone, role) values (b, 'Other Owner', '9876522203', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t222-other'));
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (a, 'Asha Verma', '+919829022201', public._hash_key('t222-asha')) returning member_id into m;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (a, 'member', 'p-asha', '{"fullName":"Asha Verma","phone":"+919829022201"}', 1),
    (a, 'member', 'p-none', '{"fullName":"No Plan","phone":"+919829022209"}', 1),
    (a, 'membership', 'ms-asha', jsonb_build_object('memberId', 'p-asha', 'startsOn', today, 'endsOn', d10), 1);
  select data into plan_before from public.crm_records where gym_id = a and id = 'ms-asha';

  -- ---------------------------------------------------------------- A. the reward of a workout offer
  insert into public.gym_offers(gym_id, title, starts_on, join_until) values (a, 'T222 offer', td, td + 5) returning offer_id into o;
  insert into public.offer_members(offer_id, roster_id, gym_id, joined_on, window_ends_on, notice_version, earned_at) values
    (o, 'p-asha', a, td, td + 30, 'v1', now()), (o, 'p-none', a, td, td + 30, 'v1', now()), (o, 'p-early', a, td, td + 30, 'v1', null);
  checks := checks + 1; fails := fails || pg_temp.t222_is('other gym', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, 3)', 't222-other', o, 'p-asha')), 'GONE');
  checks := checks + 1; fails := fails || pg_temp.t222_is('early', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, 3)', 't222-desk', o, 'p-early')), 'NOT_EARNED');
  checks := checks + 1; fails := fails || pg_temp.t222_is('no plan', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, 3)', 't222-desk', o, 'p-none')), 'NO_PLAN');
  checks := checks + 1; fails := fails || pg_temp.t222_is('days', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, 0)', 't222-desk', o, 'p-asha')), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t222_is('not by hand', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, null, true)', 't222-owner', o, 'p-asha')), 'NOT_BY_HAND');
  r := public.staff_reward_by_hand('t222-desk', o, 'p-asha', 5);
  checks := checks + 1; fails := fails || pg_temp.t222_is('marked', (r->>'byHand') || ' ' || (r->>'newEnd'), 'true ' || d10);
  checks := checks + 1; fails := fails || pg_temp.t222_is('no day added', (select (data = plan_before)::text from public.crm_records where gym_id = a and id = 'ms-asha'), 'true');
  select x into r from jsonb_array_elements(public.owner_offers('t222-owner')->'members') x where x->>'rosterId' = 'p-asha';
  checks := checks + 1; fails := fails || pg_temp.t222_is('read', (r->>'givenByName') || ' ' || (r->>'givenDays') || ' ' || coalesce(r->>'oldEnd', '-') || ' ' || (r->>'newEnd'), 'Dina Desk 5 - ' || d10);
  r := public.staff_give_reward('t222-desk', o, 'p-asha');
  checks := checks + 1; fails := fails || pg_temp.t222_is('give after', r->>'alreadyGiven', 'true');
  checks := checks + 1; fails := fails || pg_temp.t222_is('old take back', pg_temp.t222_try(format('select public.owner_undo_reward(%L, %L, %L)', 't222-owner', o, 'p-asha')), 'CHANGED');
  checks := checks + 1; fails := fails || pg_temp.t222_is('desk undo', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, null, true)', 't222-desk', o, 'p-asha')), 'OWNER_ONLY');
  perform public.staff_reward_by_hand('t222-owner', o, 'p-asha', null, true);
  -- The lock after a take-back stays: no desk, no give by itself.
  checks := checks + 1; fails := fails || pg_temp.t222_is('desk give after undo', pg_temp.t222_try(format('select public.staff_give_reward(%L, %L, %L)', 't222-desk', o, 'p-asha')), 'TAKEN_BACK');
  checks := checks + 1; fails := fails || pg_temp.t222_is('desk mark after undo', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, 5)', 't222-desk', o, 'p-asha')), 'TAKEN_BACK');
  checks := checks + 1; fails := fails || pg_temp.t222_is('auto after undo', pg_temp.t222_try(format('select public._offer_give(%L, %L, null, %L, true, false)', o, 'p-asha', 'Automatic')), 'TAKEN_BACK');
  r := public.staff_give_reward('t222-owner', o, 'p-asha');
  checks := checks + 1; fails := fails || pg_temp.t222_is('undone, then given', r->>'newEnd', to_char(td + 13, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t222_is('real one stays', pg_temp.t222_try(format('select public.staff_reward_by_hand(%L, %L, %L, null, true)', 't222-owner', o, 'p-asha')), 'NOT_BY_HAND');

  -- A plan that ended: the mark is made, with its last day. The give by itself waits after days by hand, not after a freeze.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (a, 'member', 'p-late', '{"fullName":"Late Plan","phone":"+919829022210"}', 1), (a, 'member', 'p-hand', '{"fullName":"Hand Days","phone":"+919829022211"}', 1),
    (a, 'membership', 'ms-late', jsonb_build_object('memberId', 'p-late', 'startsOn', to_char(td - 40, 'YYYY-MM-DD'), 'endsOn', to_char(td - 1, 'YYYY-MM-DD')), 1),
    (a, 'membership', 'ms-hand', jsonb_build_object('memberId', 'p-hand', 'startsOn', today, 'endsOn', d10, 'extraDays', 3, 'extraDaysAt', floor(extract(epoch from now()) * 1000)::bigint,
      'notes', E'typed line\n+3 days (Gift - extra days): 2026-01-01 -> 2026-01-04'), 1);
  insert into public.offer_members(offer_id, roster_id, gym_id, joined_on, window_ends_on, notice_version, earned_at) values
    (o, 'p-late', a, td - 20, td + 10, 'v1', now()), (o, 'p-hand', a, td, td + 30, 'v1', now());
  checks := checks + 1; fails := fails || pg_temp.t222_is('ended plan', public.staff_reward_by_hand('t222-desk', o, 'p-late', 3)->>'newEnd', to_char(td - 1, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t222_is('auto waits', pg_temp.t222_try(format('select public._offer_give(%L, %L, null, %L, true, false)', o, 'p-hand', 'Automatic')), 'BY_HAND');
  -- It stands as reached and not given, so the desk can still answer.
  select x into r from jsonb_array_elements(public.owner_offers('t222-owner')->'members') x where x->>'rosterId' = 'p-hand';
  checks := checks + 1; fails := fails || pg_temp.t222_is('auto still asks', ((r->>'earnedAt') is not null)::text || ' ' || ((r->>'givenAt') is null)::text, 'true true');
  update public.crm_records set data = data || '{"notes":"+3 days (Freeze - medical): 2026-01-01 -> 2026-01-04"}' where gym_id = a and id = 'ms-hand';
  checks := checks + 1; fails := fails || pg_temp.t222_is('auto after a freeze', pg_temp.t222_try(format('select public._offer_give(%L, %L, null, %L, true, false)', o, 'p-hand', 'Automatic')), 'ok');

  -- ---------------------------------------------------------------- B. the prize of a gym challenge
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days, results_at) values (a, 'T222 challenge', 'workouts', 5, td - 20, td - 10, 7, now()) returning id into c;
  insert into public.gym_challenge_hits(challenge_id, member_id, name, value, reward_state, reward_reason, reward_days) values (c, m, 'Asha Verma', 9, 'by_hand', 'no_plan', 7);
  checks := checks + 1; fails := fails || pg_temp.t222_is('prize desk', pg_temp.t222_try(format('select public.owner_challenge_prize_by_hand(%L, %L, %L)', 't222-desk', c, m)), 'NOT_OWNER');
  checks := checks + 1; fails := fails || pg_temp.t222_is('prize other gym', pg_temp.t222_try(format('select public.owner_challenge_prize_by_hand(%L, %L, %L)', 't222-other', c, m)), 'GONE');
  checks := checks + 1; fails := fails || pg_temp.t222_is('prize', public.owner_challenge_prize_by_hand('t222-owner', c, m)::text, '{"days": 7, "state": "added", "newEnd": null, "reason": "no_plan"}');
  checks := checks + 1; fails := fails || pg_temp.t222_is('prize undo', public.owner_challenge_prize_by_hand('t222-owner', c, m, true)->>'state', 'by_hand');
  update public.gym_challenge_hits set reward_state = 'added', reward_reason = null, given_membership_id = 'ms-asha' where challenge_id = c;
  checks := checks + 1; fails := fails || pg_temp.t222_is('server prize stays', public.owner_challenge_prize_by_hand('t222-owner', c, m, true)->>'state', 'added');

  -- ---------------------------------------------------------------- C. a question of 14 days
  insert into public.trainer_questions(gym_id, member_id, roster_id, question, asked_at) values (a, m, 'p-asha', 'Old question?', now() - interval '15 days') returning question_id into q_old;
  insert into public.trainer_questions(gym_id, member_id, roster_id, question, asked_at) values (a, m, 'p-asha', 'New question?', now() - interval '2 days') returning question_id into q_new;
  checks := checks + 1; fails := fails || pg_temp.t222_is('two wait', (select count(*)::text from public.gym_alerts where gym_id = a and kind = 'trainer_question' and handled_at is null), '2');
  perform public.owner_questions('t222-owner');
  checks := checks + 1; fails := fails || pg_temp.t222_is('new waits', (select string_agg(ref_id, ',') from public.gym_alerts where gym_id = a and kind = 'trainer_question' and handled_at is null), q_new::text);
  -- An answered question closes its alert, as before.
  update public.trainer_questions set answer = 'Yes.', answered_at = now(), answered_by_name = 'Dina Desk' where question_id = q_new;
  checks := checks + 1; fails := fails || pg_temp.t222_is('answered', (select handled_how from public.gym_alerts where gym_id = a and kind = 'trainer_question' and ref_id = q_new::text), 'answered');

  -- ---------------------------------------------------------------- D. an alert done with "Call later"
  insert into public.crm_records(gym_id, kind, id, data, version) values (a, 'enquiry', 't222-e', jsonb_build_object('name', 'Ravi', 'phone', '+919829022207', 'status', 'open', 'followUpOn', today), 1);
  insert into public.gym_alerts(gym_id, kind, ref_id, tag, line, route) values (a, 'online_join', 't222-e', 't222:first', 'Ravi wants to join', '/enquiries');
  update public.crm_records set data = data || jsonb_build_object('followUpOn', soon) where gym_id = a and id = 't222-e';
  checks := checks + 1; fails := fails || pg_temp.t222_is('called', (select handled_how from public.gym_alerts where tag = 't222:first'), 'called');
  update public.crm_records set data = data || jsonb_build_object('followUpOn', today, 'selfJoin', jsonb_build_object('at', 1)) where gym_id = a and id = 't222-e';
  checks := checks + 1; fails := fails || pg_temp.t222_is('new request', (select handled_how from public.gym_alerts where tag = 't222:first'), 'called');
  insert into public.gym_alerts(gym_id, kind, ref_id, tag, line, route) values (a, 'online_join', 't222-e', 't222:second', 'Ravi wants to join', '/enquiries');
  checks := checks + 1; fails := fails || pg_temp.t222_is('its own alert', (select string_agg(tag, ',') from public.gym_alerts where gym_id = a and ref_id = 't222-e' and handled_at is null), 't222:second');
  update public.crm_records set data = data || jsonb_build_object('followUpOn', soon) where gym_id = a and id = 't222-e';
  update public.crm_records set data = data || jsonb_build_object('followUpOn', today) where gym_id = a and id = 't222-e';
  checks := checks + 1; fails := fails || pg_temp.t222_is('a person moved it', (select coalesce(handled_how, 'waits') from public.gym_alerts where tag = 't222:first'), 'waits');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
