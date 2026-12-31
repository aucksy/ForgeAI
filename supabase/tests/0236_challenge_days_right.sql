-- 0236 (F673): the free days of a challenge are given right. Runs in CI after every migration; it ALWAYS ends in an error, so nothing
-- stays: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back". Plan: openspec/changes/challenge-days-right.
create or replace function pg_temp.t236_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
-- The clock of the winners: 'open' = noon is in one hour, 'done' = noon was one hour ago (for a challenge that ended yesterday).
create or replace function pg_temp.t236_clock(p text) returns void language plpgsql as $$
begin
  execute format($x$create or replace function public._challenge_settles_at(p_ends_on date) returns timestamptz language sql stable set search_path = public
    as $y$ select now() + make_interval(hours => %s) + make_interval(days => p_ends_on - ((now() at time zone 'Asia/Kolkata')::date - 1)) $y$ $x$,
    case p when 'open' then '1' else '-1' end);
end $$;
-- A member of the app (p_phone null: not verified), with a record and a plan when asked. -> member id
create or replace function pg_temp.t236_member(p_gym uuid, p_key text, p_name text, p_phone text, p_roster text) returns uuid language sql as $$
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id, joined_at)
    values (p_gym, p_name, p_phone, case when p_phone is null then null else now() end, public._hash_key(p_key), p_roster, clock_timestamp()) returning member_id
$$;
create or replace function pg_temp.t236_person(p_gym uuid, p_id text, p_name text, p_phone text, p_pass text) returns void language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (p_gym, 'member', p_id, jsonb_build_object('fullName', p_name, 'phone', p_phone, 'archived', false, 'createdAt', 1)
              || case when p_pass is null then '{}'::jsonb else jsonb_build_object('passCompany', p_pass) end, 1)
$$;
create or replace function pg_temp.t236_plan(p_gym uuid, p_id text, p_person text, p_from date, p_to date) returns void language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (p_gym, 'membership', p_id, jsonb_build_object('memberId', p_person, 'planName', 'Monthly', 'startsOn', to_char(p_from, 'YYYY-MM-DD'),
              'endsOn', to_char(p_to, 'YYYY-MM-DD'), 'cancelled', false), 1)
$$;
create or replace function pg_temp.t236_ends(p_gym uuid, p_id text) returns text language sql as $$
  select data->>'endsOn' from public.crm_records where gym_id = p_gym and kind = 'membership' and id = p_id
$$;
-- What a phone sends: [day before today, workouts, kg]...
create or replace function pg_temp.t236_push(p_key text, p_rows jsonb) returns void language plpgsql as $$
begin
  update public.gym_member_board b set updated_at = now() - interval '1 minute' from public.gym_members m where m.member_id = b.member_id and m.key_hash = public._hash_key(p_key);
  perform public.member_board_push(p_key, coalesce((select jsonb_agg(jsonb_build_object(
    'd', to_char((now() at time zone 'Asia/Kolkata')::date - (x->>0)::int, 'YYYY-MM-DD'), 'w', (x->>1)::int, 'kg', (x->>2)::numeric)) from jsonb_array_elements(p_rows) x), '[]'::jsonb), false);
end $$;
create or replace function pg_temp.t236_days(p_member uuid) returns text language sql as $$
  select coalesce(string_agg((now() at time zone 'Asia/Kolkata')::date - day || ':' || workouts, ' ' order by day), '-') from public.gym_member_days where member_id = p_member
$$;
create or replace function pg_temp.t236_line(p_key text, p_ch uuid, p_member uuid) returns text language sql as $$
  select coalesce(h->'reward'->>'state', '-') || '/' || coalesce(h->'reward'->>'reason', '-') || '/' || coalesce(h->'reward'->>'can', '-') || '/' || coalesce(h->'reward'->>'waits', '-')
    from jsonb_array_elements(public.owner_challenges(p_key)->'challenges') c, jsonb_array_elements(c->'hitters') h
   where c->>'id' = p_ch::text and h->>'memberId' = p_member::text
$$;
-- A gym of p_n members, each with 12 days, and its challenge. -> challenge id
create or replace function pg_temp.t236_crowd(p_gym uuid, p_tag text, p_phone text, p_n int) returns uuid language plpgsql as $$
declare td date := (now() at time zone 'Asia/Kolkata')::date; c uuid;
begin
  insert into public.crm_records(gym_id, kind, id, data, version)
    select p_gym, 'member', 'b-' || i, jsonb_build_object('fullName', 'Big' || i || ' Test', 'phone', p_phone || to_char(i, 'FM00000')), 1 from generate_series(1, p_n) i;
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id)
    select p_gym, 'Big' || i || ' Test', '+91' || p_phone || to_char(i, 'FM00000'), now(), public._hash_key(p_tag || i), 'b-' || i from generate_series(1, p_n) i;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg)
    select p_gym, m.member_id, td - k, 1, 10 from public.gym_members m, generate_series(1, 12) k where m.gym_id = p_gym;
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (p_gym, 'Big', 'workouts', 12, td - 12, td + 5, 7) returning id into c;
  return c;
end $$;
-- The shortest of three times, in ms (TF-646). A machine that is slow for one moment does not count. The first call loads the functions.
create or replace function pg_temp.t236_best(p_sql text) returns numeric language plpgsql as $$
declare t0 timestamptz; took numeric; best numeric;
begin
  execute p_sql;
  for i in 1..3 loop
    t0 := clock_timestamp(); execute p_sql; took := round((extract(epoch from clock_timestamp() - t0) * 1000)::numeric, 1);
    best := least(best, took);
  end loop;
  return best;
end $$;
-- Four times the people: about 4 times the time is right, 16 times is "each person with each person". More than 8 times = a fault.
create or replace function pg_temp.t236_grows(p_label text, p_quarter numeric, p_all numeric) returns text language sql as $$
  select case when p_all > 8 * greatest(p_quarter, 0.1) then format(' %s: %s ms, for a quarter of the members %s ms', p_label, p_all, p_quarter) else '' end
$$;

do $$
declare
  g uuid; g2 uuid; g3 uuid; g4 uuid; s uuid; own constant text := 't236-owner'; desk constant text := 't236-desk'; own2 constant text := 't236-owner2'; own3 constant text := 't236-owner3'; own4 constant text := 't236-owner4';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  c4row public.gym_challenges;
  fails text := ''; checks int := 0; r jsonb; q jsonb; c1 uuid; c2 uuid; c3 uuid; c4 uuid; n int; t0 timestamptz;
  look4 numeric; look numeric; list4 numeric; list_all numeric; today4 numeric; today numeric;
  asha uuid; bina uuid; late uuid; p1 uuid; p2 uuid; dad uuid; kid uuid; old1 uuid; new1 uuid; h1 uuid; h2 uuid;
  pass uuid; both_ uuid; mark uuid; ended uuid; k uuid; def text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T236 Gym', 'T236GA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T236 Two', 'T236GB', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T236 Big', 'T236GC', 1) returning gym_id into g3;
  insert into public.gyms(name, join_code, crm_version) values ('T236 Quarter', 'T236GD', 1) returning gym_id into g4;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key(own)), (g2, public._hash_key(own2)), (g3, public._hash_key(own3)), (g4, public._hash_key(own4));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Ravi', '9876523601', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key(desk));

  -- ---------------------------------------------------------------- 1. noon
  checks := checks + 1; fails := fails || pg_temp.t236_is('1noon', to_char(public._challenge_settles_at('2027-01-31') at time zone 'UTC', 'YYYY-MM-DD HH24:MI'), '2027-02-01 06:30');
  perform pg_temp.t236_clock('open');
  perform pg_temp.t236_person(g, 'p-asha', 'Asha Verma', '9829023601', null);
  perform pg_temp.t236_plan(g, 'ms-asha', 'p-asha', td - 40, td + 10);
  asha := pg_temp.t236_member(g, 't236-asha', 'Asha Verma', '+919829023601', 'p-asha');
  perform pg_temp.t236_person(g, 'p-late', 'Lata Rao', '9829023602', null);
  perform pg_temp.t236_plan(g, 'ms-late', 'p-late', td - 40, td + 10);
  late := pg_temp.t236_member(g, 't236-late', 'Lata Rao', '+919829023602', 'p-late');
  bina := pg_temp.t236_member(g, 't236-bina', 'Bina Shah', null, null);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Habit', 'workouts', 4, td - 31, td - 1, 7) returning id into c1;
  -- Asha: 4 workouts on 2 days, one of them on the first day of the 31. Lata: 3, the 4th is only on her phone. Bina: 3.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g, asha, td - 31, 1, 10), (g, asha, td - 5, 3, 10), (g, late, td - 6, 3, 10), (g, bina, td - 6, 3, 10);
  q := public.member_board('t236-asha')->'challenge';
  checks := checks + 1; fails := fails || pg_temp.t236_is('1memberMorning', (q->>'title') || '/' || (q->>'myValue') || '/' || (q->>'hit') || '/' || (q->>'prizeDays'), 'Habit/4/true/7');
  r := public.owner_challenges(own)->'challenges'->0;
  checks := checks + 1; fails := fails || pg_temp.t236_is('1ownerMorning', (r->>'status') || '/' || (r->>'settling') || '/' || jsonb_array_length(r->'hitters') || '/' || coalesce(r->'hitters'->0->>'reward', '-') || '/' || (select count(*) from public.gym_challenge_hits where challenge_id = c1), 'running/true/1/-/0');
  -- A look on the day after a 31-day challenge: the phone sends 31 days, so its first day is not among them. It stays.
  perform pg_temp.t236_push('t236-asha', '[[5, 3, 10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('1firstDay', pg_temp.t236_days(asha), '31:1 5:3');
  -- 09:00: Lata's phone sends the workout of the last day.
  perform pg_temp.t236_push('t236-late', '[[6, 3, 10], [1, 1, 10]]');
  -- A new challenge of this day does not hide the ended one before noon.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Next', 'workouts', 9, td, td + 9, 0) returning id into c2;
  checks := checks + 1; fails := fails || pg_temp.t236_is('1stillEnded', public.member_board('t236-asha')->'challenge'->>'title', 'Habit');
  -- The run in an own statement: one statement reads the rows as they were before it.
  n := public.challenge_winners_run();
  checks := checks + 1; fails := fails || pg_temp.t236_is('1runWaits', n || '/' || (select (told_at is null)::text from public.gym_challenges where id = c1), '0/true');
  perform pg_temp.t236_clock('done');
  checks := checks + 1; fails := fails || pg_temp.t236_is('1afterNoon', public.member_board('t236-asha')->'challenge'->>'title', 'Next');

  -- ---------------------------------------------------------------- 2. the owner is told, one time
  def := pg_get_functiondef('public._alert(uuid, text, text, text, text, boolean, text, text)'::regprocedure);
  execute 'create or replace function public._alert(p_gym uuid, p_kind text, p_ref text, p_tag text, p_audience text, p_urgent boolean, p_line text, p_route text) returns void language sql as $x$ select null::void $x$';
  n := public.challenge_winners_run();
  checks := checks + 1; fails := fails || pg_temp.t236_is('2alertFails', n || '/' || (select (told_at is null)::text from public.gym_challenges where id = c1), '0/true');
  execute def;
  checks := checks + 1; fails := fails || pg_temp.t236_is('2run', public.challenge_winners_run()::text || '/' || public.challenge_winners_run()::text, '1/0');
  checks := checks + 1; fails := fails || pg_temp.t236_is('2alert', (select string_agg(audience || '/' || urgent || '/' || route || '/' || (handled_at is null) || '/' || line, ' # ') from public.gym_alerts where gym_id = g and kind = 'challenge_winners'),
    'owner/true//challenges/true/2 winners of “Habit” wait for their free days. Open Challenges, check each one and tap Give.');
  checks := checks + 1; fails := fails || pg_temp.t236_is('2today', (public.owner_offers(own)->>'challengeWinners') || '/' || (public.owner_offers(desk)->>'challengeWinners') || '/' || coalesce(public.owner_offers(own)->>'challengePrize', '-'), '2/0/-');
  checks := checks + 1; fails := fails || pg_temp.t236_is('2lateWon', pg_temp.t236_line(own, c1, late), 'confirm/-/ok/true');
  -- 12:30: too late for Bina.
  perform pg_temp.t236_push('t236-bina', '[[6, 3, 10], [1, 1, 10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('2tooLate', coalesce(pg_temp.t236_line(own, c1, bina), 'no line'), 'no line');
  delete from public.gym_challenges where id = c2;
  q := public.member_board('t236-bina')->'challenge';
  checks := checks + 1; fails := fails || pg_temp.t236_is('2lateNumber', (q->>'myValue') || '/' || (q->>'hit'), '3/false');
  r := (select h from jsonb_array_elements(public.owner_challenges(own)->'challenges'->0->'hitters') h where h->>'memberId' = asha::text);
  checks := checks + 1; fails := fails || pg_temp.t236_is('2days', (r->>'value') || '/' || (r->>'days') || '/' || (r->>'rosterId'), '4/2/p-asha');
  delete from public.gym_member_days where member_id = asha;
  checks := checks + 1; fails := fails || pg_temp.t236_is('2daysKept', (select active_days::text from public.gym_challenge_hits where challenge_id = c1 and member_id = asha), '2');
  -- 99 days later the workouts are gone from the server; the line still says what it said.
  update public.gym_challenges set starts_on = starts_on - 99, ends_on = ends_on - 99 where id = c1;
  checks := checks + 1; fails := fails || pg_temp.t236_is('2monthsLater', (select (h->>'value') || '/' || (h->>'days') from jsonb_array_elements(public.owner_challenges(own)->'challenges') c, jsonb_array_elements(c->'hitters') h
    where c->>'id' = c1::text and h->>'memberId' = asha::text), '4/2');
  update public.gym_challenges set starts_on = starts_on + 99, ends_on = ends_on + 99 where id = c1;
  -- Give, one by one: the alert closes with the last one.
  perform public.owner_confirm_challenge_reward(own, c1, asha, true);
  perform public.owner_confirm_challenge_reward(own, c1, asha, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('2give', pg_temp.t236_ends(g, 'ms-asha') || '/' || (select (handled_at is null)::text from public.gym_alerts where gym_id = g and kind = 'challenge_winners'), to_char(td + 17, 'YYYY-MM-DD') || '/true');
  -- D11: "these days were the reward": no plan changes, no message; undo brings it back.
  n := (select count(*) from public.gym_messages where gym_id = g);
  r := public.owner_challenge_prize_by_hand(own, c1, late);
  checks := checks + 1; fails := fails || pg_temp.t236_is('2byHand', (r->>'state') || '/' || (r->>'reason') || '/' || pg_temp.t236_ends(g, 'ms-late') || '/' || ((select count(*) from public.gym_messages where gym_id = g) - n)
    || '/' || (select handled_how from public.gym_alerts where gym_id = g and kind = 'challenge_winners'), 'added/by_hand/' || to_char(td + 10, 'YYYY-MM-DD') || '/0/done');
  checks := checks + 1; fails := fails || pg_temp.t236_is('2todayDone', public.owner_offers(own)->>'challengeWinners', '0');
  perform public.owner_challenge_prize_by_hand(own, c1, late, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('2undo', pg_temp.t236_line(own, c1, late) || '/' || (public.owner_offers(own)->>'challengeWinners'), 'confirm/-/ok/true/1');
  perform public.owner_confirm_challenge_reward(own, c1, late, false);
  checks := checks + 1; fails := fails || pg_temp.t236_is('2skip', pg_temp.t236_line(own, c1, late), 'none/skipped/-/false');
  delete from public.gym_challenges where gym_id = g;
  delete from public.gym_member_days where gym_id = g;

  -- ---------------------------------------------------------------- 3. one person, one line
  perform pg_temp.t236_person(g, 'p-pia', 'Pia Sen', '9829023603', null);
  perform pg_temp.t236_plan(g, 'ms-pia', 'p-pia', td - 40, td + 10);
  p1 := pg_temp.t236_member(g, 't236-pia1', 'Pia Sen', '+919829023603', 'p-pia');
  p2 := pg_temp.t236_member(g, 't236-pia2', 'Pia Sen', '+919829023603', 'p-pia');
  perform pg_temp.t236_person(g, 'p-dad', 'Ramesh Rao', '9829023604', null);
  perform pg_temp.t236_person(g, 'p-kid', 'Kabir Rao', '9829023604', null);
  dad := pg_temp.t236_member(g, 't236-dad', 'Ramesh Rao', '+919829023604', 'p-dad');
  kid := pg_temp.t236_member(g, 't236-kid', 'Kabir Rao', '+919829023604', 'p-kid');
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Pairs', 'workouts', 4, td - 10, td + 3, 7) returning id into c1;
  -- Phone 1: day 5 one, day 4 one. Phone 2: day 4 two (one of them is the same workout), day 3 one. The person: 1 + 2 + 1.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values
    (g, p1, td - 5, 1, 100), (g, p1, td - 4, 1, 100), (g, p2, td - 4, 2, 150), (g, p2, td - 3, 1, 100), (g, dad, td - 3, 3, 5), (g, dad, td - 2, 2, 5), (g, kid, td - 3, 3, 5), (g, kid, td - 2, 1, 5);
  checks := checks + 1; fails := fails || pg_temp.t236_is('3both', (public.member_board('t236-pia1')->'challenge'->>'myValue') || '/' || (public.member_board('t236-pia2')->'challenge'->>'myValue'), '4/4');
  r := public.owner_challenges(own)->'challenges'->0;
  checks := checks + 1; fails := fails || pg_temp.t236_is('3lines', (r->>'entrants') || '/' || (select string_agg((h->>'name') || ' ' || (h->>'value') || ' ' || (h->>'days'), ', ' order by h->>'name') from jsonb_array_elements(r->'hitters') h),
    '3/Kabir Rao 4 2, Pia Sen 4 3, Ramesh Rao 5 2');
  -- One rule for the record of a person, written two times (for one member, and fast for all): the same answer. Also for a
  -- remembered record that is gone, a shared number that nobody is remembered on, and a number that is not on the list.
  perform pg_temp.t236_person(g, 'p-new', 'Nora Bose', '9829023607', null);
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg)
    select g, pg_temp.t236_member(g, v.k, v.nm, v.ph, v.rid), td - 3, 1, 1 from (values
      ('t236-same1', 'Nora Bose', '+919829023607', 'p-gone'), ('t236-same2', 'Other Bose', '+919829023607', 'p-gone'),
      ('t236-same3', 'Ramesh Rao', '+919829023604', null), ('t236-same4', 'Any Name', '+919829023607', null),
      ('t236-same5', 'No Body', '+919829023699', null)) v(k, nm, ph, rid);
  checks := checks + 1; fails := fails || pg_temp.t236_is('3oneRule', (select count(*) || '/' || count(*) filter (where p.roster_id is distinct from public._challenge_sure_roster(m))
      || '/' || string_agg(coalesce(p.roster_id, '-'), ',' order by m.name, p.roster_id) from public._challenge_people(g, td - 10, td + 3) p join public.gym_members m on m.member_id = p.member_id),
    '8/0/p-new,p-kid,-,p-new,-,p-pia,p-dad,-');
  delete from public.gym_member_days d using public.gym_members m where m.member_id = d.member_id and m.key_hash in (select public._hash_key('t236-same' || i) from generate_series(1, 5) i);
  delete from public.gym_members where key_hash in (select public._hash_key('t236-same' || i) from generate_series(1, 5) i);
  update public.gym_challenges set measure = 'kg', goal = 350 where id = c1;
  checks := checks + 1; fails := fails || pg_temp.t236_is('3kg', trim_scale((public.member_board('t236-pia1')->'challenge'->>'myValue')::numeric)::text, '350');
  update public.gym_challenges set measure = 'workouts', goal = 4, ends_on = td - 1 where id = c1;
  perform public.owner_challenges(own);
  checks := checks + 1; fails := fails || pg_temp.t236_is('3otherPhone', (public.member_board('t236-pia1')->'challenge'->>'hit') || '/' || (public.member_board('t236-pia2')->'challenge'->>'hit'), 'true/true');
  perform public.owner_confirm_challenge_reward(own, c1, p2, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('3once', pg_temp.t236_ends(g, 'ms-pia') || '/' || (select count(*) from public.gym_challenge_hits where challenge_id = c1 and member_id in (p1, p2)), to_char(td + 17, 'YYYY-MM-DD') || '/1');
  delete from public.gym_challenges where gym_id = g;
  delete from public.gym_member_days where gym_id = g;

  -- Known only later: the old phone gets the days, then the new one verifies and the old entry joins into it.
  perform pg_temp.t236_person(g, 'p-om', 'Om Jain', '9829023605', null);
  perform pg_temp.t236_plan(g, 'ms-om', 'p-om', td - 40, td + 10);
  old1 := pg_temp.t236_member(g, 't236-om1', 'Om Jain', '+919829023605', 'p-om');
  new1 := pg_temp.t236_member(g, 't236-om2', 'Om Jain', null, null);
  -- The same with a first line that was marked by hand, and both phones still in use.
  perform pg_temp.t236_person(g, 'p-uma', 'Uma Das', '9829023606', null);
  perform pg_temp.t236_plan(g, 'ms-uma', 'p-uma', td - 40, td + 10);
  h1 := pg_temp.t236_member(g, 't236-uma1', 'Uma Das', '+919829023606', 'p-uma');
  h2 := pg_temp.t236_member(g, 't236-uma2', 'Uma Das', null, null);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'Twins', 'workouts', 2, td - 10, td - 1, 7) returning id into c1;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g, old1, td - 5, 2, 1), (g, new1, td - 4, 2, 1), (g, h1, td - 5, 2, 1), (g, h2, td - 4, 2, 1);
  perform public.owner_challenges(own);
  perform public.owner_confirm_challenge_reward(own, c1, old1, true);
  perform public.owner_confirm_challenge_reward(own, c1, new1, true);
  perform public.owner_challenge_prize_by_hand(own, c1, h1);
  perform public.owner_confirm_challenge_reward(own, c1, h2, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('3notYet', pg_temp.t236_line(own, c1, new1) || ' ' || pg_temp.t236_line(own, c1, h2), 'by_hand/no_match/no_match/false by_hand/no_match/no_match/false');
  update public.gym_members set checkin_phone = '+919829023605', phone_checked_at = now() where member_id = new1;
  perform public._member_join_into(old1, new1);
  update public.gym_members set checkin_phone = '+919829023606', phone_checked_at = now(), roster_id = 'p-uma' where member_id = h2;
  checks := checks + 1; fails := fails || pg_temp.t236_is('3same', pg_temp.t236_line(own, c1, new1) || ' ' || pg_temp.t236_line(own, c1, h2) || ' ' || public._challenge_waiting(c1), 'by_hand/no_match/same/false by_hand/no_match/same/false 0');
  perform public.owner_confirm_challenge_reward(own, c1, new1, true);
  perform public.owner_confirm_challenge_reward(own, c1, h2, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('3guard', pg_temp.t236_line(own, c1, new1) || ' ' || pg_temp.t236_line(own, c1, h2) || ' ' || pg_temp.t236_ends(g, 'ms-om') || ' ' || pg_temp.t236_ends(g, 'ms-uma'),
    'none/same_person/-/false none/same_person/-/false ' || to_char(td + 17, 'YYYY-MM-DD') || ' ' || to_char(td + 10, 'YYYY-MM-DD'));
  delete from public.gym_challenges where gym_id = g;

  -- ---------------------------------------------------------------- 4. pass members, and "Give" again (gym 2)
  perform pg_temp.t236_person(g2, 'p-pass', 'Farah Ali', '9829023611', 'Fitpass');
  pass := pg_temp.t236_member(g2, 't236-pass', 'Farah Ali', '+919829023611', 'p-pass');
  perform pg_temp.t236_person(g2, 'p-both', 'Bhavna Jo', '9829023612', 'Cult');
  perform pg_temp.t236_plan(g2, 'ms-both', 'p-both', td - 40, td + 10);
  both_ := pg_temp.t236_member(g2, 't236-both', 'Bhavna Jo', '+919829023612', 'p-both');
  perform pg_temp.t236_person(g2, 'p-mark', 'Mina Roy', '9829023613', 'Fitpass');
  perform pg_temp.t236_plan(g2, 'ms-mark', 'p-mark', td - 40, td - 2);
  mark := pg_temp.t236_member(g2, 't236-mark', 'Mina Roy', '+919829023613', 'p-mark');
  perform pg_temp.t236_person(g2, 'p-end', 'Esha Nair', '9829023614', null);
  perform pg_temp.t236_plan(g2, 'ms-end', 'p-end', td - 60, td - 3);
  ended := pg_temp.t236_member(g2, 't236-end', 'Esha Nair', '+919829023614', 'p-end');
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g2, 'Open', 'workouts', 2, td - 10, td - 1, 7) returning id into c3;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g2, pass, td - 5, 2, 1), (g2, both_, td - 5, 2, 1), (g2, mark, td - 5, 2, 1), (g2, ended, td - 5, 2, 1);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4app', (select string_agg((x.b->>'hit') || ' ' || (x.b->>'prizeDays'), ', ' order by x.o) from (
    select 1 as o, public.member_board('t236-pass')->'challenge' as b union all select 2, public.member_board('t236-both')->'challenge'
    union all select 3, public.member_board('t236-mark')->'challenge') x), 'true 0, true 7, true 7');
  checks := checks + 1; fails := fails || pg_temp.t236_is('4lines', pg_temp.t236_line(own2, c3, pass) || ' ' || pg_temp.t236_line(own2, c3, both_) || ' ' || pg_temp.t236_line(own2, c3, mark) || ' ' || pg_temp.t236_line(own2, c3, ended),
    'confirm/-/pass/false confirm/-/ok/true confirm/-/no_plan/true confirm/-/no_plan/true');
  perform public.challenge_winners_run();
  checks := checks + 1; fails := fails || pg_temp.t236_is('4alert', (select left(line, 9) from public.gym_alerts where gym_id = g2 and kind = 'challenge_winners'), '3 winners');
  -- Give for a pass member: nothing, no message, and it can be given after a purchase.
  r := public.owner_confirm_challenge_reward(own2, c3, pass, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4passGive', (r->>'state') || '/' || (select count(*) from public.gym_messages where gym_id = g2), 'confirm/0');
  perform pg_temp.t236_plan(g2, 'ms-pass', 'p-pass', td, td + 30);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4bought', pg_temp.t236_line(own2, c3, pass), 'confirm/-/ok/true');
  perform public.owner_confirm_challenge_reward(own2, c3, pass, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4boughtGive', pg_temp.t236_ends(g2, 'ms-pass'), to_char(td + 37, 'YYYY-MM-DD'));
  -- An ended plan: one honest message; asked again, no second one; after the renewal the days and the usual message.
  perform public.owner_confirm_challenge_reward(own2, c3, ended, true);
  perform public.owner_confirm_challenge_reward(own2, c3, ended, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4honest', (select string_agg(m->>'body', ' # ') from jsonb_array_elements(public.member_messages('t236-end')) m),
    'You reached the goal in the gym challenge "Open". The prize is 7 free days on a gym membership. The gym can add them when your membership is active and your number is verified. Please ask at the front desk.');
  checks := checks + 1; fails := fails || pg_temp.t236_is('4waitsNot', pg_temp.t236_line(own2, c3, ended), 'by_hand/no_plan/no_plan/false');
  perform pg_temp.t236_plan(g2, 'ms-end2', 'p-end', td, td + 30);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4renewed', pg_temp.t236_line(own2, c3, ended) || '/' || public._challenge_waiting(c3), 'by_hand/no_plan/ok/true/3');
  perform public.owner_confirm_challenge_reward(own2, c3, ended, true);
  perform public.owner_confirm_challenge_reward(own2, c3, ended, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4given', pg_temp.t236_line(own2, c3, ended) || '/' || pg_temp.t236_ends(g2, 'ms-end2') || '/' || jsonb_array_length(public.member_messages('t236-end')), 'added/-/-/false/' || to_char(td + 37, 'YYYY-MM-DD') || '/2');
  -- A winner who left waits no more.
  update public.gym_members set left_at = now() where member_id = mark;
  checks := checks + 1; fails := fails || pg_temp.t236_is('4left', pg_temp.t236_line(own2, c3, mark) || '/' || public._challenge_waiting(c3), 'confirm/-/left/false/1');
  delete from public.gym_challenges where gym_id = g2;

  -- A paused gym: the winners are fixed at noon, the owner is told when the gym is on again.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g2, 'Paused', 'workouts', 2, td - 10, td - 1, 7) returning id into c4;
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'suspended' where gym_id = g2; perform set_config('forgeai.hq', 'off', true);
  n := public.challenge_winners_run();
  checks := checks + 1; fails := fails || pg_temp.t236_is('4paused', n || '/' || (select (results_at is not null) || '/' || (told_at is null) from public.gym_challenges where id = c4), '0/true/true');
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'active' where gym_id = g2; perform set_config('forgeai.hq', 'off', true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('4onAgain', public.challenge_winners_run()::text, '1');
  -- One winner has own words.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g2, both_, td - 6, 1, 1);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g2, 'Lone', 'workouts', 3, td - 10, td - 1, 7) returning id into c4;
  n := public.challenge_winners_run();
  checks := checks + 1; fails := fails || pg_temp.t236_is('4one', (select line from public.gym_alerts where gym_id = g2 and ref_id = c4::text), '1 winner of “Lone” waits for the free days. Open Challenges, check the member and tap Give.');
  delete from public.gym_challenges where id = c4; delete from public.gym_member_days where member_id = both_ and day = td - 6;
  -- No free days, or nobody won: no alert.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g2, 'Fun', 'workouts', 2, td - 30, td - 12, 0), (g2, 'Hard', 'workouts', 50, td - 30, td - 12, 7);
  n := public.challenge_winners_run();
  checks := checks + 1; fails := fails || pg_temp.t236_is('4nobody', n || '/' || (select count(*) from public.gym_challenges where gym_id = g2 and told_at is null), '0/0');

  -- ---------------------------------------------------------------- 5. what a phone sends
  k := pg_temp.t236_member(g2, 't236-push', 'Kiran Pal', null, null);
  perform pg_temp.t236_push('t236-push', '[[9,1,10],[7,1,500],[5,1,10],[3,1,10],[1,1,10],[0,1,10]]');
  -- The same phone is the truth (R-133): a workout deleted on a later day leaves at once, and a wrong weight goes down.
  perform pg_temp.t236_push('t236-push', '[[9,1,10],[7,1,50],[3,1,10],[1,1,10],[0,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5deleted', pg_temp.t236_days(k) || '/' || (select trim_scale(kg)::text from public.gym_member_days where member_id = k and day = td - 7), '9:1 7:1 3:1 1:1 0:1/50');
  -- Its own backup brings the old workouts back: the days are back too.
  perform pg_temp.t236_push('t236-push', '[[9,1,10],[7,1,50],[5,1,10],[3,1,10],[1,1,10],[0,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5fromBackup', pg_temp.t236_days(k), '9:1 7:1 5:1 3:1 1:1 0:1');
  perform pg_temp.t236_push('t236-push', '[[9,1,10],[7,1,50],[3,1,10],[1,1,10],[0,1,10]]');
  -- A new phone with nothing but one workout of this day: nothing goes down, also not when that workout fills the number of an old one.
  perform public._member_fresh_install(k);
  checks := checks + 1; fails := fails || pg_temp.t236_is('5kept', (select string_agg(kept_workouts || '/' || trim_scale(kept_kg), ' ' order by day) from public.gym_member_days where member_id = k), '1/10 1/50 1/10 1/10 1/10');
  perform pg_temp.t236_push('t236-push', '[[0,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5newPhone', pg_temp.t236_days(k) || '/' || (select count(kept_workouts) from public.gym_member_days where member_id = k), '9:1 7:1 3:1 1:1 0:1/4');
  -- A workout made on the new phone gets another date: it counts one time. Deleted: it leaves.
  perform pg_temp.t236_push('t236-push', '[[2,1,10],[0,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5new', pg_temp.t236_days(k), '9:1 7:1 3:1 2:1 1:1 0:1');
  perform pg_temp.t236_push('t236-push', '[[4,1,10],[0,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5newMoved', pg_temp.t236_days(k), '9:1 7:1 4:1 3:1 1:1 0:1');
  perform pg_temp.t236_push('t236-push', '[]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5newDeleted', pg_temp.t236_days(k), '9:1 7:1 3:1 1:1');
  -- The phone has the old workouts back: no workout counts two times, nothing is kept any more, and the phone is the truth again.
  perform pg_temp.t236_push('t236-push', '[[9,1,10],[7,1,50],[3,1,10],[1,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5back', pg_temp.t236_days(k) || '/' || (select count(kept_workouts) from public.gym_member_days where member_id = k), '9:1 7:1 3:1 1:1/0');
  perform pg_temp.t236_push('t236-push', '[[9,2,100],[7,1,50]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5again', pg_temp.t236_days(k), '9:2 7:1');
  -- Two workouts of one day, and the new phone has one of them: two, with the higher kg. A second new phone changes nothing.
  perform public._member_fresh_install(k);
  perform pg_temp.t236_push('t236-push', '[[9,1,60]]');
  perform public._member_fresh_install(k);
  perform pg_temp.t236_push('t236-push', '[]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5half', pg_temp.t236_days(k) || '/' || (select trim_scale(kg)::text from public.gym_member_days where member_id = k and day = td - 9), '9:2 7:1/100');
  -- The gym is paused at the moment of the new install.
  perform pg_temp.t236_push('t236-push', '[[9,2,100],[7,1,50]]');
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'suspended' where gym_id = g2; perform set_config('forgeai.hq', 'off', true);
  perform public._member_fresh_install(k);
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'active' where gym_id = g2; perform set_config('forgeai.hq', 'off', true);
  perform pg_temp.t236_push('t236-push', '[]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5paused', pg_temp.t236_days(k), '9:2 7:1');
  -- The phone sends 31 days. A workout deleted on the first of them leaves; the day before it is never touched.
  perform pg_temp.t236_push('t236-push', '[[31,1,1],[30,1,1],[9,2,100],[7,1,50]]');
  perform pg_temp.t236_push('t236-push', '[[9,2,100],[7,1,50]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5edge', pg_temp.t236_days(k), '31:1 9:2 7:1');
  delete from public.gym_member_days where member_id = k and day = td - 31;
  -- Two entries join: the days of the old one are kept, the own days of the new phone follow the phone.
  p1 := pg_temp.t236_member(g2, 't236-join', 'Kiran Pal', null, null);
  perform pg_temp.t236_push('t236-join', '[[9,1,5],[4,2,10]]');
  perform public._member_join_into(k, p1);
  checks := checks + 1; fails := fails || pg_temp.t236_is('5join', pg_temp.t236_days(p1) || '/' || (select string_agg(coalesce(kept_workouts::text, '-'), ' ' order by day) from public.gym_member_days where member_id = p1), '9:2 7:1 4:2/2 1 -');
  perform pg_temp.t236_push('t236-join', '[[4,1,10]]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5joined', pg_temp.t236_days(p1), '9:2 7:1 4:1');
  -- The new phone had all old workouts before the join: nothing is kept, and a workout that is deleted leaves.
  k := pg_temp.t236_member(g2, 't236-old2', 'Kiran Pal', null, null); insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g2, k, td - 9, 2, 10);
  p2 := pg_temp.t236_member(g2, 't236-new2', 'Kiran Pal', null, null);
  perform pg_temp.t236_push('t236-new2', '[[9,2,10]]');
  perform public._member_join_into(k, p2);
  checks := checks + 1; fails := fails || pg_temp.t236_is('5hadAll', pg_temp.t236_days(p2) || '/' || (select count(kept_workouts) from public.gym_member_days where member_id = p2), '9:2/0');
  perform pg_temp.t236_push('t236-new2', '[]');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5hadAllGone', pg_temp.t236_days(p2), '-');
  -- The clean-up of 62 days still takes a day that no phone sends any more.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g2, p1, td - 70, 1, 1);
  delete from public.gym_board_meta where gym_id = g2;
  perform public.member_board('t236-join');
  checks := checks + 1; fails := fails || pg_temp.t236_is('5cleanup', (select count(*)::text from public.gym_member_days where member_id = p1 and day < td - 62), '0');

  -- ---------------------------------------------------------------- 6. offers beside a challenge
  delete from public.gym_challenges where gym_id = g2;
  checks := checks + 1; fails := fails || pg_temp.t236_is('6none', (public.owner_challenges(own2)->>'offerRuns') || '/' || coalesce(public.owner_offers(own2)->>'challengePrize', '-'), 'false/-');
  insert into public.gym_offers(gym_id, title, starts_on, join_until) values (g2, 'Offer', td, td + 10);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g2, 'Soon', 'workouts', 5, td + 3, td + 12, 7);
  checks := checks + 1; fails := fails || pg_temp.t236_is('6both', (public.owner_challenges(own2)->>'offerRuns') || '/' || (public.owner_offers(own2)->>'challengePrize'), 'true/Soon');
  update public.gym_offers set stopped_at = now() where gym_id = g2;
  checks := checks + 1; fails := fails || pg_temp.t236_is('6stopped', public.owner_challenges(own2)->>'offerRuns', 'false');

  -- ---------------------------------------------------------------- 7. a gym of 1,000, each with 12 days, beside a gym of 250. The cloud
  -- machines are not equally fast, so the big gym is compared with the small one on the same machine, never with a number of ms.
  c4 := pg_temp.t236_crowd(g3, 't236-big-', '98292', 1000);
  perform pg_temp.t236_crowd(g4, 't236-qtr-', '98293', 250);
  -- As the live database does by itself after many new rows: count them, so the plans fit the size.
  analyze public.crm_records; analyze public.gym_members; analyze public.gym_member_days;
  look4 := pg_temp.t236_best($q$select public.member_board('t236-qtr-100')$q$); look := pg_temp.t236_best($q$select public.member_board('t236-big-500')$q$);
  q := public.member_board('t236-big-500')->'challenge';
  checks := checks + 2; fails := fails || pg_temp.t236_is('7look', q->>'myValue', '12') || pg_temp.t236_grows('7slowLook', look4, look);
  list4 := pg_temp.t236_best(format('select public.owner_challenges(%L)', own4)); list_all := pg_temp.t236_best(format('select public.owner_challenges(%L)', own3));
  r := public.owner_challenges(own3)->'challenges'->0;
  checks := checks + 2; fails := fails || pg_temp.t236_is('7owner', (r->>'entrants') || '/' || jsonb_array_length(r->'hitters'), '1000/1000') || pg_temp.t236_grows('7slowOwner', list4, list_all);
  -- Too slow somewhere: say which part (ms): the ranking (0037), one person, all persons, the winners, one look at the free days.
  if fails like '%7slow%' then
    select * into c4row from public.gym_challenges where id = c4;
    t0 := clock_timestamp(); perform public._board_top(g3, 'kg', null, false); fails := fails || ' [top ' || round(extract(epoch from clock_timestamp() - t0) * 1000);
    select member_id into p1 from public.gym_members where gym_id = g3 limit 1;
    t0 := clock_timestamp(); perform * from public._challenge_people(g3, td - 12, td + 5, p1); fails := fails || ' one ' || round(extract(epoch from clock_timestamp() - t0) * 1000);
    t0 := clock_timestamp(); perform * from public._challenge_people(g3, td - 12, td + 5, null); fails := fails || ' all ' || round(extract(epoch from clock_timestamp() - t0) * 1000);
    t0 := clock_timestamp(); perform * from public._challenge_hitters(c4row); fails := fails || ' winners ' || round(extract(epoch from clock_timestamp() - t0) * 1000);
    t0 := clock_timestamp(); perform public._challenge_can_add(c4row, p1); fails := fails || ' canAdd ' || round(extract(epoch from clock_timestamp() - t0) * 1000) || ']';
  end if;
  update public.gym_challenges set goal = 13, ends_on = td - 1 where gym_id in (g3, g4);
  -- 50 winners in the big gym, 12 in the small one.
  update public.gym_member_days d set workouts = 2 from public.gym_members m where m.member_id = d.member_id and d.day = td - 1
     and ((m.gym_id = g3 and m.roster_id in (select 'b-' || i from generate_series(1, 50) i)) or (m.gym_id = g4 and m.roster_id in (select 'b-' || i from generate_series(1, 12) i)));
  perform public.owner_challenges(own3); perform public.owner_challenges(own4);
  today4 := pg_temp.t236_best(format('select public.owner_offers(%L)', own4)); today := pg_temp.t236_best(format('select public.owner_offers(%L)', own3));
  checks := checks + 2; fails := fails || pg_temp.t236_is('7today', (public.owner_offers(own3)->>'challengeWinners') || '/' || (public.owner_offers(own4)->>'challengeWinners'), '50/12') || pg_temp.t236_grows('7slowToday', today4, today);

  -- ---------------------------------------------------------------- 9. the gaps that the fresh check of 1 Jan 2027 named (a gym of its own)
  insert into public.gyms(name, join_code, crm_version) values ('T236 Gaps', 'T236GE', 1) returning gym_id into g2;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g2, public._hash_key('t236-owner5'));
  perform pg_temp.t236_person(g2, 'p-lv', 'Lata Vyas', '9829023621', null); perform pg_temp.t236_plan(g2, 'ms-lv', 'p-lv', td - 40, td + 10);
  perform pg_temp.t236_person(g2, 'p-tw', 'Tina Wadia', '9829023622', null); perform pg_temp.t236_plan(g2, 'ms-tw', 'p-tw', td - 40, td + 10);
  late := pg_temp.t236_member(g2, 't236-lv', 'Lata Vyas', null, null);
  p1 := pg_temp.t236_member(g2, 't236-tw1', 'Tina Wadia', '+919829023622', 'p-tw');
  p2 := pg_temp.t236_member(g2, 't236-tw2', 'Tina Wadia', '+919829023622', null);
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g2, 'Gaps', 'workouts', 4, td - 20, td - 1, 7) returning id into c4;
  -- Lata has 4 workouts and no verified number. Each of the two phones of Tina has 4 workouts, on other days.
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg)
    select g2, late, td - x, 1, 1 from generate_series(2, 5) x union all select g2, p1, td - x, 1, 1 from generate_series(2, 5) x union all select g2, p2, td - x, 1, 1 from generate_series(6, 9) x;
  -- Tina asked for a pause before the winners are known.
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, freeze_from, freeze_to, status) values (g2, p1, 'p-tw', 'freeze', td + 2, td + 6, 'pending');
  perform public.challenge_winners_run();
  r := public.owner_challenges('t236-owner5')->'challenges'->0;
  checks := checks + 1; fails := fails || pg_temp.t236_is('9twoPhones', (r->>'entrants') || '/' || (select string_agg((h->>'name') || ' ' || (h->>'value') || ' ' || (h->>'days'), ', ' order by h->>'name') from jsonb_array_elements(r->'hitters') h), '2/Lata Vyas 4 4, Tina Wadia 8 8');
  -- Give on the line, two times, and for the other phone too: 7 days, one time.
  perform public.owner_confirm_challenge_reward('t236-owner5', c4, h.member_id, true) from (select member_id from public.gym_challenge_hits where challenge_id = c4 and member_id in (p1, p2)) h;
  for k in select unnest(array[p1, p2]) loop
    begin perform public.owner_confirm_challenge_reward('t236-owner5', c4, k, true); exception when others then null; end;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t236_is('9twoPhonesOnce', pg_temp.t236_ends(g2, 'ms-tw'), to_char(td + 17, 'YYYY-MM-DD'));
  -- The free days are not the pause: her request still waits for an answer.
  checks := checks + 1; fails := fails || pg_temp.t236_is('9pauseWaits', (select string_agg(status, ',') from public.gym_plan_requests where gym_id = g2), 'pending');
  -- The number is verified only after the first Give: the second Give adds the 7 days, a third one nothing.
  perform public.owner_confirm_challenge_reward('t236-owner5', c4, late, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('9notVerified', pg_temp.t236_line('t236-owner5', c4, late) || ' ' || pg_temp.t236_ends(g2, 'ms-lv'), 'by_hand/no_match/no_match/false ' || to_char(td + 10, 'YYYY-MM-DD'));
  update public.gym_members set checkin_phone = '+919829023621', phone_checked_at = now() where member_id = late;
  checks := checks + 1; fails := fails || pg_temp.t236_is('9verified', pg_temp.t236_line('t236-owner5', c4, late) || ' ' || (public.owner_offers('t236-owner5')->>'challengeWinners'), 'by_hand/no_match/ok/true 1');
  -- It waits on the Today page for 365 days, not longer.
  update public.gym_challenges set starts_on = td - 384, ends_on = td - 365 where id = c4; n := (public.owner_offers('t236-owner5')->>'challengeWinners')::int;
  update public.gym_challenges set starts_on = td - 385, ends_on = td - 366 where id = c4;
  checks := checks + 1; fails := fails || pg_temp.t236_is('9oneYear', n || '/' || (public.owner_offers('t236-owner5')->>'challengeWinners'), '1/0');
  update public.gym_challenges set starts_on = td - 20, ends_on = td - 1 where id = c4;
  perform public.owner_confirm_challenge_reward('t236-owner5', c4, late, true); perform public.owner_confirm_challenge_reward('t236-owner5', c4, late, true);
  checks := checks + 1; fails := fails || pg_temp.t236_is('9verifiedGive', pg_temp.t236_line('t236-owner5', c4, late) || ' ' || pg_temp.t236_ends(g2, 'ms-lv'), 'added/-/-/false ' || to_char(td + 17, 'YYYY-MM-DD'));
  -- Nobody waits any more: the alert is done.
  checks := checks + 1; fails := fails || pg_temp.t236_is('9alertDone', (select count(*) || '/' || count(handled_at) from public.gym_alerts where gym_id = g2 and kind = 'challenge_winners'), '1/1');

  -- ---------------------------------------------------------------- 8. who may call
  checks := checks + 1; fails := fails || pg_temp.t236_is('8closed', (select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and (p.proname like '\_challenge\_%' or p.proname = 'challenge_winners_run')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), null);
  checks := checks + 1; fails := fails || pg_temp.t236_is('8job', (select string_agg(schedule || ' ' || command, ',') from cron.job where jobname = 'mettleup-challenge-winners'), '*/10 6-14 * * * select public.challenge_winners_run()');

  if fails = '' then raise exception 'RESULT PASS (% checks). 1,000 members beside 250, in ms: one look % and %, the owner % and %, Today % and %', checks, look, look4, list_all, list4, today, today4; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
