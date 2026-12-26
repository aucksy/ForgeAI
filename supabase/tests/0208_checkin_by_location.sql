-- Check-in by location (0208, F221). Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted
-- into the live SQL Editor. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  or  "RESULT FAIL: ..." (label:what came back).
-- Before 0208 it fails: none of the functions is there. Made-up people and gyms only; every day is counted from today.

-- A statement's result as text: 'ok', or the error it raised (nothing kept on an error).
create or replace function pg_temp.t208_try(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- '' when got = want, else ' label:got'.
create or replace function pg_temp.t208_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The day p_ago days before today, in India.
create or replace function pg_temp.t208_day(p_ago int) returns text language sql as $$
  select to_char((now() at time zone 'Asia/Kolkata')::date - p_ago, 'YYYY-MM-DD')
$$;

-- A gym with an owner (key t208-o<n>), a front desk (t208-d<n>) and a spot that is on. p_n is 1 to 99.
create or replace function pg_temp.t208_gym(p_n int) returns uuid language plpgsql as $$
declare g uuid; s uuid; nn text := lpad(p_n::text, 2, '0');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T208 Gym ' || p_n, 'T208G' || nn, 1) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner', '98700208' || nn, 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t208-o' || p_n));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk', '98710208' || nn, 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t208-d' || p_n));
  perform public.owner_save_checkin_spot('t208-o' || p_n, 19.076, 72.8777, 12, 'here');
  return g;
end $$;

-- One person on the gym's list ('m-<p_key>', with a plan that covers today) and the app with the key 't208-<p_key>'.
create or replace function pg_temp.t208_member(p_gym uuid, p_key text, p_phone text, p_proven boolean default true) returns void
  language plpgsql as $$
begin
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'member', 'm-' || p_key, jsonb_build_object('fullName', 'Tess Rao', 'phone', p_phone, 'archived', false, 'createdAt', 1), 1),
    (p_gym, 'membership', 'ms-' || p_key, jsonb_build_object('memberId', 'm-' || p_key, 'planName', 'Gold',
       'startsOn', pg_temp.t208_day(60), 'endsOn', pg_temp.t208_day(-30), 'cancelled', false), 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at)
    values (p_gym, 'Tess', p_phone, public._hash_key('t208-' || p_key), case when p_proven then now() end);
end $$;

-- What the app gets: 'new:<planOk>', 'already:<planOk>' or the error. The minute count starts anew before each call.
create or replace function pg_temp.t208_near(p_key text, p_minutes int, p_code text) returns text language plpgsql as $$
declare r jsonb;
begin
  delete from public.member_checkin_tries t using public.gym_members m
   where t.member_id = m.member_id and m.key_hash = public._hash_key('t208-' || p_key);
  r := public.member_check_in_near('t208-' || p_key, p_code, p_minutes);
  if r ? 'error' then return r->>'error'; end if;
  return case when (r->>'alreadyIn')::boolean then 'already' else 'new' end || ':' || (r->>'planOk');
exception when others then
  return 'raised ' || sqlerrm;
end $$;

-- How many spots the app gets.
create or replace function pg_temp.t208_spots(p_key text) returns text language sql as $$
  select jsonb_array_length(public.member_checkin_spots('t208-' || p_key)->'spots')::text
$$;

-- The visits of a person that still stand: '<day> <source> <how>', oldest first.
create or replace function pg_temp.t208_visits(p_gym uuid, p_key text) returns text language sql as $$
  select coalesce(string_agg((r.data->>'visitedOn') || ' ' || (r.data->>'source') || ' ' || coalesce(r.data->>'how', '-'), ', '
                             order by r.data->>'visitedOn', r.id), 'none')
    from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'visit' and not r.deleted and r.data->>'memberId' = 'm-' || p_key
$$;

-- One visit written straight into the list, p_ago days ago.
create or replace function pg_temp.t208_visit(p_gym uuid, p_key text, p_ago int, p_near boolean, p_source text default 'desk')
  returns void language plpgsql as $$
declare d text := pg_temp.t208_day(p_ago); i text := 'm-' || p_key || case when p_near then ':near:' else ':' end || d;
begin
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (p_gym, 'visit', i, jsonb_build_object('id', i, 'memberId', 'm-' || p_key, 'visitedOn', d, 'checkedInAt', 1,
              'source', case when p_near then 'app' else p_source end)
              || case when p_near then '{"how":"near"}'::jsonb else '{}'::jsonb end, 1);
end $$;

-- The desk saves or undoes one record, with the panel's own call.
create or replace function pg_temp.t208_push(p_gym uuid, p_key text, p_rec jsonb) returns void language plpgsql as $$
begin
  perform public.crm_push(p_key, (select crm_version from public.gyms where gym_id = p_gym), jsonb_build_array(p_rec));
end $$;

-- Tess joins a new offer of p_goal workouts in gym p_n, and the window is moved p_goal + 3 days back.
create or replace function pg_temp.t208_offer(p_gym uuid, p_n int, p_goal int, p_auto boolean, p_app boolean default true)
  returns uuid language plpgsql as $$
declare o uuid; td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  o := (public.owner_save_offer('t208-o' || p_n, jsonb_build_object('title', 'Train', 'workouts', p_goal, 'windowDays', 30,
          'rewardDays', 3, 'joinUntil', pg_temp.t208_day(-30), 'countAppCheckins', p_app, 'autoGive', p_auto))->>'id')::uuid;
  perform public.member_join_offer('t208-g' || p_n, o, 'offer-consent-v1');
  update public.offer_members set joined_on = td - (p_goal + 3), window_ends_on = td + 5 where offer_id = o;
  return o;
end $$;

-- The phone sends the workout dates from p_from to p_to days ago.
create or replace function pg_temp.t208_send(p_n int, p_offer uuid, p_from int, p_to int) returns jsonb language sql as $$
  select public.member_offer_days('t208-g' || p_n, p_offer,
    (select jsonb_agg(pg_temp.t208_day(d)) from generate_series(p_to, p_from) d))
$$;

-- What the desk reads of that offer: 'counted/byLocation ready given <plan's last day, days from today>'.
create or replace function pg_temp.t208_reads(p_gym uuid, p_n int, p_offer uuid) returns text language plpgsql as $$
declare r jsonb := public.owner_offers('t208-d' || p_n); m jsonb; o jsonb;
begin
  select x into m from jsonb_array_elements(r->'members') x where x->>'offerId' = p_offer::text;
  select x into o from jsonb_array_elements(r->'offers') x where x->>'id' = p_offer::text;
  return (m->>'counted') || '/' || coalesce(m->>'byLocation', 'no key') || ' ' || (o->>'ready') || ' ' || (o->>'given') || ' '
    || (select (c.data->>'endsOn')::date - (now() at time zone 'Asia/Kolkata')::date from public.crm_records c
         where c.gym_id = p_gym and c.kind = 'membership' and c.id = 'ms-g' || p_n)::text;
end $$;

do $$
declare
  g uuid; g2 uuid; grp uuid; o uuid; r jsonb; before jsonb; v bigint; i int; fn text; x text; d text;
  t0 text := pg_temp.t208_day(0); t1 text := pg_temp.t208_day(1); t2 text := pg_temp.t208_day(2);
  -- Minutes since midnight in India: one more is yesterday.
  since int := floor(extract(epoch from (now() at time zone 'Asia/Kolkata') - date_trunc('day', now() at time zone 'Asia/Kolkata')) / 60)::int;
  fails text := ''; checks int := 0;
begin
  -- ------------------------------------------------ 1. rights
  foreach x in array array['anon', 'authenticated'] loop
    checks := checks + 2;
    fails := fails || pg_temp.t208_is('1 read ' || x, has_table_privilege(x::name, 'public.gym_checkin_spots', 'select')::text, 'false');
    fails := fails || pg_temp.t208_is('1 write ' || x, has_table_privilege(x::name, 'public.gym_checkin_spots', 'insert, update, delete')::text, 'false');
    foreach fn in array array['public._checkin_spot_live(uuid)', 'public._near_person(public.gym_members)',
                              'public._checkin_spot_json(uuid)', 'public._near_only_days(uuid, text)',
                              'public._offer_give(uuid, text, uuid, text, boolean, boolean)'] loop
      checks := checks + 1;
      fails := fails || pg_temp.t208_is('1 ' || x || ' ' || fn, has_function_privilege(x::name, fn, 'execute')::text, 'false');
    end loop;
    foreach fn in array array['public.owner_checkin_spot(text)', 'public.owner_set_checkin_spot_on(text, boolean)',
                              'public.owner_save_checkin_spot(text, double precision, double precision, int, text)',
                              'public.member_checkin_spots(text)', 'public.member_check_in_near(text, text, int)',
                              'public.owner_offers(text)'] loop
      checks := checks + 1;
      fails := fails || pg_temp.t208_is('1 ' || x || ' ' || fn, has_function_privilege(x::name, fn, 'execute')::text, 'true');
    end loop;
  end loop;
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('1 rls', (select c.relrowsecurity::text from pg_class c where c.oid = 'public.gym_checkin_spots'::regclass), 'true');

  -- ------------------------------------------------ 2. the owner's card
  g := pg_temp.t208_gym(1);
  delete from public.gym_checkin_spots where gym_id = g;
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 none', public.owner_checkin_spot('t208-o1')::text, '{"spot": null, "branches": false}');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 no spot', pg_temp.t208_try('select public.owner_set_checkin_spot_on(''t208-o1'', true)'), 'NO_SPOT');
  -- The front desk, and a key that is no key.
  foreach x in array array['select public.owner_checkin_spot(%L)', 'select public.owner_save_checkin_spot(%L, 19.076, 72.8777, 12, ''here'')',
                           'select public.owner_set_checkin_spot_on(%L, false)'] loop
    checks := checks + 2;
    fails := fails || pg_temp.t208_is('2 desk', pg_temp.t208_try(format(x, 't208-d1')), 'OWNER_ONLY');
    fails := fails || pg_temp.t208_is('2 bad key', pg_temp.t208_try(format(x, 't208-nobody')), 'BAD_KEY');
  end loop;
  -- 50 m is exact enough, 51 m and an unknown error are not.
  foreach x in array array['19.076, 72.8777, 51, ''here''|NOT_EXACT', '19.076, 72.8777, null, ''here''|NOT_EXACT',
                           '19.076, 72.8777, -1, ''here''|NOT_EXACT', '51.5072, -0.1276, null, ''paste''|BAD_SPOT',
                           '38.1, 72.8, null, ''paste''|BAD_SPOT', '19.0, 98.1, null, ''paste''|BAD_SPOT',
                           'null, 72.8, null, ''paste''|BAD_SPOT', '19.0, null, null, ''paste''|BAD_SPOT',
                           '''NaN'', 72.8, null, ''paste''|BAD_SPOT', '19.0, 72.8, null, ''guess''|BAD_SPOT',
                           '19.0, 72.8, null, null|BAD_SPOT'] loop
    checks := checks + 1;
    fails := fails || pg_temp.t208_is('2 save ' || x,
      pg_temp.t208_try('select public.owner_save_checkin_spot(''t208-o1'', ' || split_part(x, '|', 1) || ')'), split_part(x, '|', 2));
  end loop;
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 nothing kept', (select count(*)::text from public.gym_checkin_spots where gym_id = g), '0');
  r := public.owner_save_checkin_spot('t208-o1', 19.076, 72.8777, 50, 'here');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 saved', ((r #- '{spot,savedAt}')::text), '{"spot": {"on": true, "lat": 19.076, "lng": 72.8777}, "branches": false}');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 saved at', ((r->'spot'->>'savedAt')::timestamptz = now())::text, 'true');
  -- Off and on: the spot and its day stay. A new save switches it on.
  update public.gym_checkin_spots set saved_at = now() - interval '9 days' where gym_id = g;
  r := public.owner_set_checkin_spot_on('t208-o1', false);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 off', (r->'spot'->>'on') || ' ' || (r->'spot'->>'lat') || ' '
    || ((r->'spot'->>'savedAt')::timestamptz < now() - interval '8 days')::text, 'false 19.076 true');
  r := public.owner_set_checkin_spot_on('t208-o1', true);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 on', r->'spot'->>'on', 'true');
  perform public.owner_set_checkin_spot_on('t208-o1', false);
  r := public.owner_save_checkin_spot('t208-o1', 28.6139, 77.209, null, 'paste');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('2 paste', (r->'spot'->>'on') || ' ' || (r->'spot'->>'lng') || ' '
    || (select coalesce(accuracy_m::text, '-') from public.gym_checkin_spots where gym_id = g), 'true 77.209 -');

  -- ------------------------------------------------ 3. who gets the spot, and 4. whose visit is taken (the same people)
  perform pg_temp.t208_member(g, 'a', '+919820208001');
  r := public.member_checkin_spots('t208-a');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('3 own gym', r::text,
    '{"spots": [{"lat": 28.6139, "lng": 77.209, "code": "T208G01", "gymName": "T208 Gym 1"}]}');
  -- No kept number; a typed number with no proof and no named person; not on the list; a pass member.
  perform pg_temp.t208_member(g, 'nonumber', '+919820208002');
  update public.gym_members set checkin_phone = null where key_hash = public._hash_key('t208-nonumber');
  perform pg_temp.t208_member(g, 'typed', '+919820208003', false);
  perform pg_temp.t208_member(g, 'notlisted', '+919820208004');
  update public.crm_records set deleted = true where gym_id = g and kind = 'member' and id = 'm-notlisted';
  perform pg_temp.t208_member(g, 'pass', '+919820208005');
  update public.crm_records set data = data || '{"passCompany":"FITPASS"}' where gym_id = g and kind = 'member' and id = 'm-pass';
  -- Two people on one number, and nobody knows which one uses this app.
  perform pg_temp.t208_member(g, 'son', '+919820208006');
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (g, 'member', 'm-father', '{"fullName":"Tess Rao","phone":"+919820208006","archived":false,"createdAt":0}', 1);
  -- An archived member. And a person the desk named whose record is archived, while someone else has the same number.
  perform pg_temp.t208_member(g, 'archived', '+919820208011');
  perform pg_temp.t208_member(g, 'oldnamed', '+919820208012');
  update public.gym_members set roster_id = 'm-oldnamed' where key_hash = public._hash_key('t208-oldnamed');
  update public.crm_records set data = data || '{"archived":true}' where gym_id = g and kind = 'member' and id in ('m-archived', 'm-oldnamed');
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (g, 'member', 'm-sister', '{"fullName":"Meera Rao","phone":"+919820208012","archived":false,"createdAt":0}', 1);
  foreach x in array array['nonumber', 'typed', 'notlisted', 'pass', 'son', 'archived', 'oldnamed'] loop
    checks := checks + 3;
    fails := fails || pg_temp.t208_is('3 ' || x, pg_temp.t208_spots(x), '0');
    fails := fails || pg_temp.t208_is('4 ' || x, pg_temp.t208_near(x, 0, 'T208G01'), 'NOT_SURE');
    fails := fails || pg_temp.t208_is('4 no visit ' || x, pg_temp.t208_visits(g, x), 'none');
  end loop;
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('4 not the sister', pg_temp.t208_visits(g, 'sister'), 'none');
  -- The desk named the person: the typed number counts, and on a shared number the right one gets the visit.
  update public.gym_members set roster_id = 'm-typed' where key_hash = public._hash_key('t208-typed');
  update public.gym_members set roster_id = 'm-son' where key_hash = public._hash_key('t208-son');
  checks := checks + 4;
  fails := fails || pg_temp.t208_is('3 named', pg_temp.t208_spots('typed') || pg_temp.t208_spots('son'), '11');
  fails := fails || pg_temp.t208_is('4 named', pg_temp.t208_near('son', 0, 'T208G01'), 'new:true');
  fails := fails || pg_temp.t208_is('4 the son', pg_temp.t208_visits(g, 'son'), t0 || ' app near');
  fails := fails || pg_temp.t208_is('4 not the father', pg_temp.t208_visits(g, 'father'), 'none');
  -- A key that is no key.
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('3 bad key', pg_temp.t208_try('select public.member_checkin_spots(''t208-nobody'')'), 'BAD_KEY');
  fails := fails || pg_temp.t208_is('4 bad key', pg_temp.t208_try('select public.member_check_in_near(''t208-nobody'', ''T208G01'', 0)'), 'BAD_KEY');

  -- The spot is off; no spot; a paused gym; a second branch, opened after the save.
  perform public.owner_set_checkin_spot_on('t208-o1', false);
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('3 off', pg_temp.t208_spots('a'), '0');
  fails := fails || pg_temp.t208_is('4 off', pg_temp.t208_near('a', 0, 'T208G01'), 'SPOT_OFF');
  delete from public.gym_checkin_spots where gym_id = g;
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('3 no spot', pg_temp.t208_spots('a'), '0');
  fails := fails || pg_temp.t208_is('4 no spot', pg_temp.t208_near('a', 0, 'T208G01'), 'SPOT_OFF');
  perform public.owner_save_checkin_spot('t208-o1', 19.076, 72.8777, 12, 'here');
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = g;
  perform set_config('forgeai.hq', 'off', true);
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('3 paused', pg_temp.t208_spots('a'), '0');
  fails := fails || pg_temp.t208_is('4 paused', pg_temp.t208_near('a', 0, 'T208G01'), 'SPOT_OFF');
  fails := fails || pg_temp.t208_is('2 paused gym saves nothing',
    pg_temp.t208_try('select public.owner_save_checkin_spot(''t208-o1'', 19.1, 72.9, 12, ''here'')'), 'SUSPENDED');
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'active' where gym_id = g;
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_groups(name) values ('T208 Group') returning group_id into grp;
  insert into public.gyms(name, join_code, crm_version, group_id, branch_no) values ('T208 Two', 'T208GB', 1, grp, 2) returning gym_id into g2;
  update public.gyms set group_id = grp, branch_no = 1 where gym_id = g;
  r := public.owner_checkin_spot('t208-o1');
  checks := checks + 4;
  fails := fails || pg_temp.t208_is('2 branches', (r->>'branches') || ' ' || (r->'spot'->>'on'), 'true true');
  fails := fails || pg_temp.t208_is('2 branches refused',
    pg_temp.t208_try('select public.owner_save_checkin_spot(''t208-o1'', 19.076, 72.8777, 12, ''here'')'), 'BRANCHES');
  fails := fails || pg_temp.t208_is('3 branches', pg_temp.t208_spots('a'), '0');
  fails := fails || pg_temp.t208_is('4 branches', pg_temp.t208_near('a', 0, 'T208G01'), 'SPOT_OFF');
  update public.gyms set group_id = null, branch_no = null where gym_id = g;
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('4 no visit came of it', pg_temp.t208_visits(g, 'a'), 'none');

  -- ------------------------------------------------ 5. the visit: its day, its time, one a day
  checks := checks + 6;
  fails := fails || pg_temp.t208_is('5 other gym', pg_temp.t208_near('a', 0, 'T208GB'), 'OTHER_GYM');
  fails := fails || pg_temp.t208_is('5 no code', pg_temp.t208_near('a', 0, null), 'OTHER_GYM');
  fails := fails || pg_temp.t208_is('5 -1', pg_temp.t208_near('a', -1, 'T208G01'), 'TOO_OLD');
  fails := fails || pg_temp.t208_is('5 null', pg_temp.t208_near('a', null, 'T208G01'), 'TOO_OLD');
  fails := fails || pg_temp.t208_is('5 2881', pg_temp.t208_near('a', 2881, 'T208G01'), 'TOO_OLD');
  fails := fails || pg_temp.t208_is('5 2880', pg_temp.t208_near('a', 2880, 'T208G01'), 'new:true');
  -- A look before midnight, sent after it: the visit is on the day of the look, and today is still free.
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('5 before midnight', pg_temp.t208_near('a', since + 1, 'T208G01'), 'new:true');
  fails := fails || pg_temp.t208_is('5 today', pg_temp.t208_near('a', 0, 't208g01'), 'new:true');
  fails := fails || pg_temp.t208_is('5 once a day', pg_temp.t208_near('a', 0, 'T208G01'), 'already:true');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('5 days', pg_temp.t208_visits(g, 'a'), t2 || ' app near, ' || t1 || ' app near, ' || t0 || ' app near');
  -- 30 minutes ago: the time is the time of the look, and the record holds exactly these seven values.
  perform pg_temp.t208_member(g, 'b', '+919820208007');
  select crm_version into v from public.gyms where gym_id = g;
  d := to_char(((now() - interval '30 minutes') at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  r := public.member_check_in_near('t208-b', 'T208G01', 30);
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('5 answer', r::text, jsonb_build_object('ok', true, 'alreadyIn', false, 'gymName', 'T208 Gym 1', 'day', d, 'planOk', true)::text);
  fails := fails || pg_temp.t208_is('5 record', (select c.data::text || c.version from public.crm_records c where c.gym_id = g and c.id = 'm-b:near:' || d),
    jsonb_build_object('id', 'm-b:near:' || d, 'gymId', g::text, 'memberId', 'm-b', 'visitedOn', d, 'source', 'app', 'how', 'near',
      'checkedInAt', floor(extract(epoch from now() - interval '30 minutes') * 1000)::bigint)::text || (v + 1));
  fails := fails || pg_temp.t208_is('5 version', (select crm_version::text from public.gyms where gym_id = g), (v + 1)::text);
  -- The plan ended: the visit is saved, and the answer says so.
  perform pg_temp.t208_member(g, 'ended', '+919820208008');
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t208_day(5)) where gym_id = g and id = 'ms-ended';
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('5 plan ended', pg_temp.t208_near('ended', 0, 'T208G01'), 'new:false');
  fails := fails || pg_temp.t208_is('5 plan ended, saved', pg_temp.t208_visits(g, 'ended'), t0 || ' app near');
  -- The 11th try in a minute, counted together with the QR scans.
  perform pg_temp.t208_member(g, 'fast', '+919820208009');
  for i in 1..9 loop perform public.member_check_in_near('t208-fast', 'T208G01', 9999); end loop;
  perform public.member_check_in('t208-fast', 'NOCODE');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('5 11th try', public.member_check_in_near('t208-fast', 'T208G01', 0)::text, '{"error": "TOO_MANY"}');

  -- ------------------------------------------------ 6. the desk, the QR poster and an undo
  -- The desk came first: its visit stays as it is.
  perform pg_temp.t208_member(g, 'c', '+919820208010');
  perform pg_temp.t208_visit(g, 'c', 0, false);
  select c.data || jsonb_build_object('v', c.version) into before from public.crm_records c where c.gym_id = g and c.id = 'm-c:' || t0;
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('6 desk first', pg_temp.t208_near('c', 0, 'T208G01'), 'already:true');
  fails := fails || pg_temp.t208_is('6 desk first, one', pg_temp.t208_visits(g, 'c'), t0 || ' desk -');
  fails := fails || pg_temp.t208_is('6 desk first, same',
    (select (c.data || jsonb_build_object('v', c.version) = before)::text from public.crm_records c where c.gym_id = g and c.id = 'm-c:' || t0), 'true');
  -- The entry machine came first (0058 writes the same id as the desk): one visit, the machine's, no word changed.
  perform pg_temp.t208_member(g, 'machine', '+919820208013');
  perform pg_temp.t208_visit(g, 'machine', 0, false, 'machine');
  select c.data || jsonb_build_object('v', c.version) into before from public.crm_records c where c.gym_id = g and c.id = 'm-machine:' || t0;
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('6 machine first', pg_temp.t208_near('machine', 0, 'T208G01'), 'already:true');
  fails := fails || pg_temp.t208_is('6 machine first, one', pg_temp.t208_visits(g, 'machine'), t0 || ' machine -');
  fails := fails || pg_temp.t208_is('6 machine first, same',
    (select (c.data || jsonb_build_object('v', c.version) = before)::text from public.crm_records c where c.gym_id = g and c.id = 'm-machine:' || t0), 'true');
  -- By location first, then a QR scan: already in, still by location.
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('6 QR after', public.member_check_in('t208-ended', 'T208G01')->>'alreadyIn', 'true');
  fails := fails || pg_temp.t208_is('6 QR after, one', pg_temp.t208_visits(g, 'ended'), t0 || ' app near');
  -- The front desk takes it over, with the panel's own call: one visit, the desk's, with the first time.
  perform pg_temp.t208_push(g, 't208-d1', (select jsonb_build_object('k', 'visit', 'id', c.id, 'd', (c.data - 'how') || '{"source":"desk"}')
    from public.crm_records c where c.gym_id = g and c.id = 'm-ended:near:' || t0));
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('6 taken over', pg_temp.t208_visits(g, 'ended'), t0 || ' desk -');
  fails := fails || pg_temp.t208_is('6 taken over, then a look', pg_temp.t208_near('ended', 0, 'T208G01'), 'already:false');
  -- The desk undoes a visit by location: a look brings nothing back, also when the record was emptied; a QR scan does.
  perform pg_temp.t208_push(g, 't208-d1', jsonb_build_object('k', 'visit', 'id', 'm-a:near:' || t0, 'x', true));
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('6 undone', pg_temp.t208_near('a', 0, 'T208G01'), 'already:true');
  update public.crm_records set data = '{}'::jsonb where gym_id = g and id = 'm-a:near:' || t0;
  fails := fails || pg_temp.t208_is('6 undone, empty', pg_temp.t208_near('a', 0, 'T208G01'), 'already:true');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('6 stays undone', pg_temp.t208_visits(g, 'a'), t2 || ' app near, ' || t1 || ' app near');
  r := public.member_check_in('t208-a', 'T208G01');
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('6 QR after undo', (r->>'ok') || ' ' || (r->>'alreadyIn'), 'true false');
  fails := fails || pg_temp.t208_is('6 QR after undo, visits', pg_temp.t208_visits(g, 'a'), t2 || ' app near, ' || t1 || ' app near, ' || t0 || ' app -');
  -- "Days at the gym this month": each day once, by location or not.
  fails := fails || pg_temp.t208_is('6 this month', public.member_membership('t208-a')->>'visitsThisMonth',
    (select count(*)::text from unnest(array[t0, t1, t2]) z where left(z, 7) = left(t0, 7)));

  -- ------------------------------------------------ 7. free days: the number by location
  -- 12 days for a goal of 12, 5 of them by location: the desk reads 5, and gives.
  g := pg_temp.t208_gym(2);
  perform pg_temp.t208_member(g, 'g2', '+919820208020');
  o := pg_temp.t208_offer(g, 2, 12, false);
  for i in 1..12 loop perform pg_temp.t208_visit(g, 'g2', i, i <= 5); end loop;
  perform pg_temp.t208_send(2, o, 12, 1);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('7 five', pg_temp.t208_reads(g, 2, o), '12/5 1 0 30');
  -- One is taken over by the desk: 4. One is undone: still 4. One is undone and a QR visit stands there: 3.
  perform pg_temp.t208_push(g, 't208-d2', (select jsonb_build_object('k', 'visit', 'id', c.id, 'd', (c.data - 'how') || '{"source":"desk"}')
    from public.crm_records c where c.gym_id = g and c.id = 'm-g2:near:' || t1));
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('7 taken over', pg_temp.t208_reads(g, 2, o), '12/4 1 0 30');
  perform pg_temp.t208_push(g, 't208-d2', jsonb_build_object('k', 'visit', 'id', 'm-g2:near:' || t2, 'x', true));
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('7 undone', pg_temp.t208_reads(g, 2, o), '12/4 1 0 30');
  update public.crm_records set data = '{}'::jsonb where gym_id = g and id = 'm-g2:near:' || t2;
  fails := fails || pg_temp.t208_is('7 undone, empty', pg_temp.t208_reads(g, 2, o), '12/4 1 0 30');
  perform pg_temp.t208_visit(g, 'g2', 2, false, 'app');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('7 undone, then QR', pg_temp.t208_reads(g, 2, o), '12/3 1 0 30');
  -- A QR visit that was undone is not by location.
  update public.crm_records set data = data || '{"source":"app"}' where gym_id = g and id = 'm-g2:' || pg_temp.t208_day(6);
  perform pg_temp.t208_push(g, 't208-d2', jsonb_build_object('k', 'visit', 'id', 'm-g2:' || pg_temp.t208_day(6), 'x', true));
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('7 undone QR', pg_temp.t208_reads(g, 2, o), '12/3 1 0 30');
  perform public.staff_give_reward('t208-d2', o, 'm-g2');
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('7 given by hand', pg_temp.t208_reads(g, 2, o), '12/3 0 1 33');

  -- ------------------------------------------------ 8. free days: an offer that gives by itself
  -- No day by location: given at once. A QR day is not a day by location.
  g := pg_temp.t208_gym(3);
  perform pg_temp.t208_member(g, 'g3', '+919820208030');
  o := pg_temp.t208_offer(g, 3, 4, true);
  for i in 1..4 loop perform pg_temp.t208_visit(g, 'g3', i, false, case when i = 1 then 'app' else 'desk' end); end loop;
  perform pg_temp.t208_send(3, o, 4, 1);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('8 none by location', pg_temp.t208_reads(g, 3, o), '4/0 0 1 33');
  -- One day by location, with the member's own call: not given, "ready"; the next look of the app does not give it either.
  g := pg_temp.t208_gym(4);
  perform pg_temp.t208_member(g, 'g4', '+919820208040');
  o := pg_temp.t208_offer(g, 4, 4, true);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('8 real visit', pg_temp.t208_near('g4', 1440, 'T208G04'), 'new:true');
  for i in 2..4 loop perform pg_temp.t208_visit(g, 'g4', i, false); end loop;
  r := pg_temp.t208_send(4, o, 4, 1);
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('8 member reads', (r->'me'->>'earned') || ' ' || (r->'me'->>'given'), 'true false');
  fails := fails || pg_temp.t208_is('8 waits', pg_temp.t208_reads(g, 4, o), '4/1 1 0 30');
  r := public.member_offers('t208-g4');
  fails := fails || pg_temp.t208_is('8 still waits', (r->'me'->>'given') || ' ' || pg_temp.t208_reads(g, 4, o), 'false 4/1 1 0 30');
  -- The front desk's tap gives them, once.
  r := public.staff_give_reward('t208-d4', o, 'm-g4');
  checks := checks + 2;
  fails := fails || pg_temp.t208_is('8 the desk gives', (r->>'alreadyGiven') || ' ' || pg_temp.t208_reads(g, 4, o), 'false 4/1 0 1 33');
  r := public.staff_give_reward('t208-d4', o, 'm-g4');
  fails := fails || pg_temp.t208_is('8 once', (r->>'alreadyGiven') || ' ' || pg_temp.t208_reads(g, 4, o), 'true 4/1 0 1 33');
  -- The owner takes them back and gives them again, as today; the desk cannot.
  perform public.owner_undo_reward('t208-o4', o, 'm-g4');
  checks := checks + 3;
  fails := fails || pg_temp.t208_is('8 taken back', pg_temp.t208_reads(g, 4, o), '4/1 0 0 30');
  fails := fails || pg_temp.t208_is('8 desk after take-back',
    pg_temp.t208_try(format('select public.staff_give_reward(''t208-d4'', %L, ''m-g4'')', o)), 'TAKEN_BACK');
  perform public.staff_give_reward('t208-o4', o, 'm-g4');
  fails := fails || pg_temp.t208_is('8 owner again', pg_temp.t208_reads(g, 4, o), '4/1 0 1 33');

  -- The same through member_offers: earned while no plan ran, then the plan is back.
  for i in 5..6 loop
    g := pg_temp.t208_gym(i);
    perform pg_temp.t208_member(g, 'g' || i, '+9198202080' || i || '0');
    o := pg_temp.t208_offer(g, i, 4, true);
    perform pg_temp.t208_visit(g, 'g' || i, 1, i = 6);
    perform pg_temp.t208_visit(g, 'g' || i, z, false) from generate_series(2, 4) z;
    update public.crm_records set data = data || '{"cancelled":true}' where gym_id = g and id = 'ms-g' || i;
    perform pg_temp.t208_send(i, o, 4, 1);
    checks := checks + 2;
    fails := fails || pg_temp.t208_is('8 no plan ' || i, pg_temp.t208_reads(g, i, o), case when i = 5 then '4/0 1 0 30' else '4/1 1 0 30' end);
    update public.crm_records set data = data || '{"cancelled":false}' where gym_id = g and id = 'ms-g' || i;
    perform public.member_offers('t208-g' || i);
    fails := fails || pg_temp.t208_is('8 plan back ' || i, pg_temp.t208_reads(g, i, o), case when i = 5 then '4/0 0 1 33' else '4/1 1 0 30' end);
  end loop;

  -- ------------------------------------------------ 9. an offer that counts only the desk
  g := pg_temp.t208_gym(7);
  perform pg_temp.t208_member(g, 'g7', '+919820208070');
  o := pg_temp.t208_offer(g, 7, 4, true, false);
  perform pg_temp.t208_visit(g, 'g7', 1, true);
  for i in 2..4 loop perform pg_temp.t208_visit(g, 'g7', i, false); end loop;
  perform pg_temp.t208_send(7, o, 4, 1);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('9 does not count', pg_temp.t208_reads(g, 7, o), '3/0 0 0 30');
  -- The desk's "Check in" takes the day over: it counts now, and nothing is by location.
  perform pg_temp.t208_push(g, 't208-d7', (select jsonb_build_object('k', 'visit', 'id', c.id, 'd', (c.data - 'how') || '{"source":"desk"}')
    from public.crm_records c where c.gym_id = g and c.id = 'm-g7:near:' || t1));
  perform pg_temp.t208_send(7, o, 4, 1);
  checks := checks + 1;
  fails := fails || pg_temp.t208_is('9 counts after the desk', pg_temp.t208_reads(g, 7, o), '4/0 0 1 33');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
