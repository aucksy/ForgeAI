\set cases `cat supabase/tests/challenge-move-cases.json`
-- 0237 (F673): free numbers, a first day in the past, and the replace of a running challenge. Runs in CI after every migration; it
-- ALWAYS ends in an error, so nothing stays: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- The first line reads the cases of the moves; apps/dashboard/test/crm/challengeReplace.test.ts reads the same file.
create temp table t237_cases(j jsonb);
insert into t237_cases select :'cases'::jsonb;

create or replace function pg_temp.t237_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
create or replace function pg_temp.t237_day(n int) returns text language sql as $$
  select to_char((now() at time zone 'Asia/Kolkata')::date + n, 'YYYY-MM-DD')
$$;
-- A challenge as the panel sends it: first and last day counted from this day.
create or replace function pg_temp.t237_ch(p_from int, p_to int, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('title', 'New one', 'measure', 'workouts', 'goal', 12, 'prizeDays', 7,
    'startsOn', pg_temp.t237_day(p_from), 'endsOn', pg_temp.t237_day(p_to)) || p_extra
$$;
-- The answer, or the code of the refusal.
create or replace function pg_temp.t237_save(p_key text, p_ch jsonb) returns text language plpgsql as $$
begin
  perform public.owner_save_challenge(p_key, p_ch);
  return 'ok';
exception when others then return sqlerrm;
end $$;
create or replace function pg_temp.t237_swap(p_key text, p_old uuid, p_ch jsonb, p_later jsonb) returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.owner_replace_challenge(p_key, p_old, p_ch, p_later);
  return 'ok ' || jsonb_array_length(r->'moved') || ' ' || jsonb_array_length(r->'cancelled');
exception when others then return sqlerrm;
end $$;
-- All live challenges of a gym: "title from to", counted from this day.
create or replace function pg_temp.t237_list(p_gym uuid) returns text language sql as $$
  select string_agg(title || ' ' || starts_on - (now() at time zone 'Asia/Kolkata')::date || ' ' || ends_on - (now() at time zone 'Asia/Kolkata')::date, ', ' order by starts_on, title)
    from public.gym_challenges where gym_id = p_gym and cancelled_at is null
$$;
create or replace function pg_temp.t237_seen(p_do text, variadic p_ids uuid[]) returns jsonb language sql as $$
  select jsonb_build_object('do', p_do, 'seen', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'startsOn', to_char(c.starts_on, 'YYYY-MM-DD'), 'endsOn', to_char(c.ends_on, 'YYYY-MM-DD')))
    from public.gym_challenges c where c.id = any(p_ids)), '[]'::jsonb))
$$;

do $$
declare
  g uuid; g2 uuid; s uuid; own constant text := 't237-owner'; own2 constant text := 't237-owner2'; desk constant text := 't237-desk';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  fails text := ''; checks int := 0; r jsonb; q jsonb; asha uuid; bina uuid; chand uuid; oldc uuid; later uuid; newc uuid; seen jsonb; e jsonb; got text; n int;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T237 Gym', 'T237GA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T237 Two', 'T237GB', 1) returning gym_id into g2;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key(own)), (g2, public._hash_key(own2));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Ravi', '9876523701', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key(desk));

  -- 1. The numbers. Each refused one leaves nothing.
  checks := checks + 1; fails := fails || pg_temp.t237_is('1limits', (public.owner_challenges(own)->'limits')::text || (public.owner_challenges(own)->>'canReplace'), '{"goalMax": 366, "pastDays": 21, "prizeMax": 365}true');
  foreach e in array array[
      '[0, 6, {"goal": 22}, "INVALID"]', '[0, 6, {"goal": 21}, "ok"]', '[0, 30, {"goal": 94}, "INVALID"]', '[0, 30, {"goal": 93}, "ok"]',
      '[0, 6, {"measure": "kg", "goal": 420001}, "INVALID"]', '[0, 6, {"measure": "kg", "goal": 420000}, "ok"]',
      '[0, 6, {"measure": "checkins", "goal": 8}, "INVALID"]', '[0, 6, {"measure": "checkins", "goal": 7}, "ok"]', '[0, 6, {"measure": "checkins", "goal": 2.5}, "INVALID"]',
      '[0, 30, {"prizeDays": 366}, "INVALID"]', '[0, 30, {"prizeDays": 365}, "ok"]', '[0, 30, {"prizeDays": 0}, "ok"]', '[0, 30, {"prizeDays": -1}, "INVALID"]', '[0, 30, {"prizeDays": 7.5}, "INVALID"]',
      '[-21, 9, {}, "ok"]', '[-22, 8, {}, "INVALID"]', '[-21, -1, {}, "INVALID"]', '[-6, 0, {"goal": 5}, "ok"]', '[-21, 10, {}, "INVALID"]',
      '[60, 70, {}, "ok"]', '[61, 71, {}, "INVALID"]', '[0, 5, {}, "INVALID"]', '[0, 31, {}, "INVALID"]']::jsonb[] loop
    checks := checks + 1; fails := fails || pg_temp.t237_is('1n' || replace(e::text, ' ', ''), pg_temp.t237_save(own, pg_temp.t237_ch((e->>0)::int, (e->>1)::int, e->2)), e->>3);
    delete from public.gym_challenges where gym_id = g;
  end loop;
  -- A finished challenge keeps its days.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days, results_at) values (g, 'Finished', 'workouts', 5, td - 20, td - 8, 0, now());
  checks := checks + 2; fails := fails || pg_temp.t237_is('1used', pg_temp.t237_save(own, pg_temp.t237_ch(-8, 10)), 'OVERLAP') || pg_temp.t237_is('1free', pg_temp.t237_save(own, pg_temp.t237_ch(-7, 10)), 'ok');
  delete from public.gym_challenges where gym_id = g;
  -- A challenge that a replace moved more than 60 days ahead can still be changed, on the same first day only.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Far', 'workouts', 5, td + 70, td + 80, 3) returning id into later;
  checks := checks + 2; fails := fails || pg_temp.t237_is('1far', pg_temp.t237_save(own, pg_temp.t237_ch(70, 80, jsonb_build_object('id', later, 'goal', 9))), 'ok')
    || pg_temp.t237_is('1farther', pg_temp.t237_save(own, pg_temp.t237_ch(71, 81, jsonb_build_object('id', later))), 'INVALID');
  delete from public.gym_challenges where gym_id = g;

  -- 2. The case of the promise, on the last possible day: 12 workouts, 7 days, from 21 days ago; the running one gives 3 for 4.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'p-asha', '{"fullName":"Asha Verma","phone":"9829023701","archived":false,"createdAt":1}', 1),
    (g, 'membership', 'ms-asha', jsonb_build_object('memberId', 'p-asha', 'planName', 'Monthly', 'startsOn', pg_temp.t237_day(-40), 'endsOn', pg_temp.t237_day(40), 'cancelled', false), 1);
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Asha Verma', '+919829023701', now(), public._hash_key('t237-asha'), 'p-asha') returning member_id into asha;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Bina Shah', public._hash_key('t237-bina')) returning member_id into bina;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Chand Rao', public._hash_key('t237-chand')) returning member_id into chand;
  -- Asha: 11 workouts since that day, the first one on it, 6 of them since the start of the old one. Bina: 4 since then. Chand: 1.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) select g, asha, td - x, 1, 10 from unnest(array[21,20,18,16,14,10,8,6,4,2,1]) x;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) select g, bina, td - x, 1, 10 from unnest(array[9,7,5,3]) x;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g, chand, td - 3, 1, 10);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Old one', 'workouts', 4, td - 10, td + 1, 3) returning id into oldc;
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Later one', 'workouts', 4, td + 2, td + 15, 5) returning id into later;
  seen := pg_temp.t237_seen('move', later);
  -- Refusals first: nothing changes by any of them.
  got := pg_temp.t237_list(g);
  checks := checks + 1; fails := fails || pg_temp.t237_is('2refused', concat_ws(' ',
    pg_temp.t237_swap(desk, oldc, pg_temp.t237_ch(-21, 9), seen), pg_temp.t237_swap(own2, oldc, pg_temp.t237_ch(-21, 9), seen),
    pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9), null), pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9, '{"prizeDays": 400}'), seen),
    pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(1, 20), seen), pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9, jsonb_build_object('id', oldc)), seen),
    pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9), '{"do":"drop","seen":[]}'), pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9), '{"do":"move","seen":[]}'),
    pg_temp.t237_swap(own, later, pg_temp.t237_ch(-21, 9), seen), pg_temp.t237_swap(own, null, pg_temp.t237_ch(-21, 9), seen)),
    'OWNER_ONLY GONE OVERLAP INVALID INVALID INVALID INVALID CHANGED GONE OVERLAP');
  checks := checks + 1; fails := fails || pg_temp.t237_is('2nothing', (pg_temp.t237_list(g) = got)::text || '/' || (select count(*) from public.gym_messages where gym_id = g), 'true/0');
  -- New days of the later one from another device.
  update public.gym_challenges set ends_on = td + 14 where id = later;
  checks := checks + 1; fails := fails || pg_temp.t237_is('2changed', pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9), seen), 'CHANGED');
  update public.gym_challenges set ends_on = td + 15 where id = later;
  -- The replace. Asha and Chand get pop-ups on their phones, Bina does not.
  perform public.member_save_push_token('t237-asha', 't237-token-aaaaaaaaaaaaaaaaaaaa'); perform public.member_save_push_token('t237-chand', 't237-token-cccccccccccccccccccc');
  r := public.owner_replace_challenge(own, oldc, pg_temp.t237_ch(-21, 9), seen);
  newc := (r->>'id')::uuid;
  checks := checks + 1; fails := fails || pg_temp.t237_is('2list', pg_temp.t237_list(g), 'New one -21 9, Later one 17 30');
  checks := checks + 1; fails := fails || pg_temp.t237_is('2answer', (r->'moved')::text || (r->'cancelled')::text, jsonb_build_array(jsonb_build_object('id', later, 'startsOn', pg_temp.t237_day(17), 'endsOn', pg_temp.t237_day(30)))::text || '[]');
  checks := checks + 1; fails := fails || pg_temp.t237_is('2again', pg_temp.t237_swap(own, oldc, pg_temp.t237_ch(-21, 9), seen) || '/' || pg_temp.t237_list(g), 'GONE/New one -21 9, Later one 17 30');
  -- The members: the workouts since the first day count, also the one of that day.
  checks := checks + 1; fails := fails || pg_temp.t237_is('2counts', (public.member_board('t237-asha')->'challenge'->>'title') || '/' || (public.member_board('t237-asha')->'challenge'->>'myValue') || '/' || (public.member_board('t237-bina')->'challenge'->>'myValue'), 'New one/11/4');
  -- One message for each phone about the new challenge, none about the one that moved.
  checks := checks + 1; fails := fails || pg_temp.t237_is('2popups', (select string_agg(m.name || ' ' || (x.ref_id = newc), ', ' order by m.name) from public.member_push_notes x join public.gym_members m on m.member_id = x.member_id
    where x.gym_id = g and x.ref_id in (newc, later, oldc)), 'Asha Verma true, Chand Rao true');
  -- Only who had reached the old goal reads that it was ended.
  checks := checks + 1; fails := fails || pg_temp.t237_is('2told', (select string_agg(m.recipients || '/' || m.apart || '/' || m.title || '/' || m.body, ' # ') from public.gym_messages m where m.gym_id = g),
    '2/prize/The gym challenge has changed/Your gym ended the challenge "Old one" and started "New one" in its place. Your workouts since ' || public._note_day(td - 21) || ' count in the new one. You can see your progress on the Gym tab.');
  checks := checks + 1; fails := fails || pg_temp.t237_is('2whom', (select string_agg(x.name, ',' order by x.name) from public.gym_message_to t join public.gym_members x on x.member_id = t.member_id where t.member_id in (asha, bina, chand)), 'Asha Verma,Bina Shah');
  -- The end: the 12th workout, the next day, 7 days one time.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g, asha, td, 1, 10);
  update public.gym_challenges set starts_on = starts_on - 10, ends_on = ends_on - 10 where id = newc;
  update public.gym_member_days set day = td - 3 where member_id = asha and day = td;
  execute $x$create or replace function public._challenge_settles_at(p_ends_on date) returns timestamptz language sql stable set search_path = public as $y$ select (p_ends_on + 1)::timestamp at time zone 'Asia/Kolkata' $y$ $x$;
  perform public.owner_challenges(own);
  checks := checks + 1; fails := fails || pg_temp.t237_is('2won', (select count(*) || '/' || max(value) from public.gym_challenge_hits where challenge_id = newc), '1/12');
  perform public.owner_confirm_challenge_reward(own, newc, asha, true); perform public.owner_confirm_challenge_reward(own, newc, asha, true);
  checks := checks + 1; fails := fails || pg_temp.t237_is('2seven', (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-asha'), pg_temp.t237_day(47));
  delete from public.gym_challenges where gym_id = g;

  -- 3. "Cancel it", and a new challenge without a running one.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Later one', 'workouts', 4, td + 5, td + 15, 5) returning id into later;
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Free one', 'workouts', 4, td + 40, td + 50, 5);
  checks := checks + 1; fails := fails || pg_temp.t237_is('3cancel', pg_temp.t237_swap(own, null, pg_temp.t237_ch(3, 12), pg_temp.t237_seen('cancel', later)) || '/' || pg_temp.t237_list(g), 'ok 0 1/New one 3 12, Free one 40 50');
  delete from public.gym_challenges where gym_id = g;

  -- 4. The moves, the same cases as in the panel.
  for e in select x from t237_cases, jsonb_array_elements(j->'cases') x loop
    insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days)
      select g, 'L' || o, 'workouts', 1, td + (v->>0)::int, td + (v->>1)::int, 0 from jsonb_array_elements(e->'later') with ordinality t(v, o);
    seen := jsonb_build_object('do', 'move', 'seen', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'startsOn', to_char(c.starts_on, 'YYYY-MM-DD'), 'endsOn', to_char(c.ends_on, 'YYYY-MM-DD')))
      from public.gym_challenges c where c.gym_id = g and jsonb_typeof(e->'moved'->(substr(c.title, 2)::int - 1)) = 'array'), '[]'::jsonb));
    n := (select count(*) from jsonb_array_elements(e->'moved') v where jsonb_typeof(v) = 'array');
    got := pg_temp.t237_swap(own, null, pg_temp.t237_ch((e->'new'->>0)::int, (e->'new'->>1)::int, '{"goal": 5}'), seen);
    checks := checks + 1; fails := fails || pg_temp.t237_is('4' || (e->>'name'), got || '/' || (select coalesce(string_agg((c.starts_on - td) || ',' || (c.ends_on - td), ' ' order by c.title), '-') from public.gym_challenges c where c.gym_id = g and c.title like 'L%'),
      'ok ' || n || ' 0/' || (select coalesce(string_agg(case when jsonb_typeof(e->'moved'->(o - 1)::int) = 'array' then (e->'moved'->(o - 1)::int->>0) || ',' || (e->'moved'->(o - 1)::int->>1) else (v->>0) || ',' || (v->>1) end, ' ' order by o), '-')
                                from jsonb_array_elements(e->'later') with ordinality t(v, o)));
    delete from public.gym_challenges where gym_id = g;
  end loop;

  -- 5. More than 60 free days in the app of now: no number, the true one in the new key. A pass member: 0 in both.
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'member', 'p-pass', '{"fullName":"Farah Ali","phone":"9829023702","archived":false,"createdAt":1,"passCompany":"Fitpass"}', 1);
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Farah Ali', '+919829023702', now(), public._hash_key('t237-pass'), 'p-pass');
  perform public.owner_save_challenge(own, pg_temp.t237_ch(-21, 9, '{"prizeDays": 100, "goal": 5}'));
  q := public.member_board('t237-asha')->'challenge';
  checks := checks + 1; fails := fails || pg_temp.t237_is('5hundred', (q->>'hit') || '/' || (q->>'prizeDays') || '/' || (q->>'prize'), 'true/0/100');
  update public.gym_challenges set prize_days = 60 where gym_id = g;
  q := public.member_board('t237-asha')->'challenge';
  checks := checks + 1; fails := fails || pg_temp.t237_is('5sixty', (q->>'prizeDays') || '/' || (q->>'prize'), '60/60');
  q := public.member_board('t237-pass')->'challenge';
  checks := checks + 1; fails := fails || pg_temp.t237_is('5pass', (q->>'prizeDays') || '/' || (q->>'prize'), '0/0');
  -- 100 free days are given, one time.
  update public.gym_challenges set prize_days = 100, ends_on = td - 1 where gym_id = g returning id into newc;
  perform public.owner_challenges(own);
  got := (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-asha');
  perform public.owner_confirm_challenge_reward(own, newc, asha, true); perform public.owner_confirm_challenge_reward(own, newc, asha, true);
  checks := checks + 1; fails := fails || pg_temp.t237_is('5hundredGiven', (select (data->>'endsOn')::date - got::date from public.crm_records where gym_id = g and id = 'ms-asha')::text, '100');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
