-- "Two pools of 200 places for MettleUp Plus for life" test (0231, R-1409, F652). Runs in CI after every migration
-- (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Before 0231 it fails at once ("0231 not there"). Fake numbers only (90002 31xxx); made-up accounts and coded numbers.

create or replace function pg_temp.t231_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t231_day(p_n int) returns text
  language sql as $$ select to_char((now() at time zone 'Asia/Kolkata')::date + p_n, 'YYYY-MM-DD') $$;

-- An account 10 days old. p_n: its number 90002 31<n> is added to it; null = no number.
create or replace function pg_temp.t231_user(p_name text, p_n int default null) returns uuid
  language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, created_at, updated_at, last_sign_in_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 't231-' || p_name || '@example.test', now() - interval '10 days', now(), now());
  if p_n is not null then
    insert into public.phone_backups(code, user_id, name_key, via)
    values (substr(encode(extensions.hmac('account:' || (9000231000 + p_n), 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex'), 1, 40), v, 'k', 'link');
  end if;
  return v;
end $$;

-- The phone's ask with p_w finished workouts. p_ua: what the phone's network part says; null = nothing is sent.
create or replace function pg_temp.t231_ask(p_user uuid, p_w int, p_ua text default 'okhttp/4.12.0') returns text
  language plpgsql as $$
declare v jsonb; w jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('i', 'w' || g, 's', ms + g * 3600000, 'e', ms + g * 3600000 + 1800000)), '[]') into w
    from generate_series(1, p_w) g, (select (extract(epoch from now() - interval '3 days') * 1000)::bigint as ms) m;
  perform set_config('request.headers', case when p_ua is null then '' else jsonb_build_object('user-agent', p_ua)::text end, true);
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', p_user), true);
  set local role authenticated;
  v := public.member_plus_life_ask(w, false);
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('request.headers', '', true);
  return (v->>'state') || coalesce(' ' || (v->>'promise'), '');
end $$;

-- The shortest of three times, in ms. A machine that is slow for one moment does not count. The first call loads the functions.
create or replace function pg_temp.t231_best(p_sql text) returns numeric
  language plpgsql as $$
declare t0 timestamptz; took numeric; best numeric;
begin
  execute p_sql;
  for n in 1..3 loop
    t0 := clock_timestamp();
    execute p_sql;
    took := round((extract(epoch from clock_timestamp() - t0) * 1000)::numeric, 1);
    best := least(best, took);
  end loop;
  return best;
end $$;

-- The offer: on, with these given gifts. (plpgsql: its columns are looked up when it runs, so the check for 0231 below comes first.)
create or replace function pg_temp.t231_offer(p_android int, p_iphone int) returns void
  language plpgsql as $$ begin update public.plus_life_offer set is_on = true, places = 200, iphone_places = 200, most = 400, taken = p_android, iphone_taken = p_iphone where id; end $$;
create or replace function pg_temp.t231_taken() returns text
  language plpgsql as $$ begin return (select taken || ' ' || iphone_taken from public.plus_life_offer where id); end $$;

-- A person on the gym's list whose app proved the number 90002 31<n>. The app key is 't231-key-<n>'.
create or replace function pg_temp.t231_person(p_gym uuid, p_n int) returns void
  language plpgsql as $$
begin
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash)
    values (p_gym, 'Asha', '+91' || (9000231000 + p_n), now(), public._hash_key('t231-key-' || p_n));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'member', 't231-m' || p_n, jsonb_build_object('fullName', 'Asha Verma', 'phone', '0' || (9000231000 + p_n), 'archived', false, 'createdAt', 1), 1);
end $$;
create or replace function pg_temp.t231_sale(p_gym uuid, p_n int, p_from int, p_to int, p_cancelled boolean default false) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'membership', 't231-s' || p_n,
    jsonb_build_object('memberId', 't231-m' || p_n, 'planName', 'Monthly', 'startsOn', pg_temp.t231_day(p_from), 'endsOn', pg_temp.t231_day(p_to), 'cancelled', p_cancelled), 1)
$$;

do $$
declare
  gym uuid; a uuid; b uuid; c uuid; g0 uuid; u uuid; r jsonb; e text; i int; ms numeric; ms4 numeric; line0 bigint;
  row1 public.gym_members; mm jsonb; slow numeric; slow4 numeric; part int; had int := 0;
  fails text := ''; checks int := 0;
begin
  if to_regprocedure('public._plus_life_asleep(text)') is null then raise exception 'RESULT FAIL: 0231 not there (_plus_life_asleep)'; end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  delete from public.member_plus_life;   -- undone at the end

  -- 1. The numbers of a new pool: 200 places, 0 given, at most 400.
  checks := checks + 1; fails := fails || pg_temp.t231_is('1columns', (select string_agg(column_name || '=' || column_default, ' ' order by column_name)
    from information_schema.columns where table_schema = 'public' and table_name = 'plus_life_offer' and column_name in ('iphone_places', 'iphone_taken', 'most')),
    'iphone_places=200 iphone_taken=0 most=400');

  -- 2. Which pool: the phone that sends the 4th workout.
  perform pg_temp.t231_offer(5, 7);
  a := pg_temp.t231_user('android');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2android', pg_temp.t231_ask(a, 4), 'given');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2android taken', pg_temp.t231_taken(), '6 7');
  b := pg_temp.t231_user('iphone');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2iphone', pg_temp.t231_ask(b, 4, 'MettleUp/89 CFNetwork/1568.200.51 Darwin/24.1.0'), 'given');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2iphone taken', pg_temp.t231_taken(), '6 8');
  c := pg_temp.t231_user('silent');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2nothing sent', pg_temp.t231_ask(c, 4, null), 'given');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2nothing taken', pg_temp.t231_taken(), '7 8');
  checks := checks + 1; fails := fails || pg_temp.t231_is('2kept', (select string_agg(m.phone, ' ' order by u2.email)
    from public.member_plus_life m join auth.users u2 on u2.id = m.user_id), 'android iphone android');
  -- The gift member asks from the other phone type: the same gift, no second place.
  checks := checks + 1; fails := fails || pg_temp.t231_is('2other phone', pg_temp.t231_ask(a, 4, 'MettleUp/89 CFNetwork/1 Darwin/24') || ' ' || pg_temp.t231_taken(), 'given 7 8');
  -- Headers that are no JSON: Android, never an error.
  perform set_config('request.headers', 'not json', true);
  checks := checks + 1; fails := fails || pg_temp.t231_is('2bad headers', public._plus_life_phone(), 'android');
  perform set_config('request.headers', '', true);

  -- 3. One pool full: the other one still gives. The promise line follows the own pool.
  perform pg_temp.t231_offer(200, 191);
  u := pg_temp.t231_user('late');
  checks := checks + 1; fails := fails || pg_temp.t231_is('3android full', pg_temp.t231_ask(u, 4), 'full false');
  checks := checks + 1; fails := fails || pg_temp.t231_is('3iphone nine left', pg_temp.t231_ask(u, 1, 'MettleUp/89 CFNetwork/1 Darwin/24'), 'open false');
  checks := checks + 1; fails := fails || pg_temp.t231_is('3iphone gives', pg_temp.t231_ask(u, 4, 'MettleUp/89 CFNetwork/1 Darwin/24') || ' ' || pg_temp.t231_taken(), 'given 200 192');

  -- 4. A gift sleeps while its member has a running gym plan, and only then. Each state is held against "My membership".
  insert into public.gyms(name, join_code, crm_version) values ('T231 gym', 'T231GA', 1) returning gym_id into gym;
  perform pg_temp.t231_offer(200, 0);
  delete from public.member_plus_life;
  for i in 1..15 loop
    insert into public.member_plus_life(user_id, via) values (pg_temp.t231_user('g' || i, i), 'count');
    if i <> 13 then perform pg_temp.t231_person(gym, i); end if;   -- 13: no gym
  end loop;
  perform pg_temp.t231_sale(gym, 1, -5, 25);                     -- 1 running plan: sleeps
  perform pg_temp.t231_sale(gym, 2, -5, 0);                      -- 2 the plan's last day: sleeps
  perform pg_temp.t231_sale(gym, 3, 0, 30);                      -- 3 the plan's first day: sleeps
  perform pg_temp.t231_sale(gym, 4, -30, -1);                    -- 4 ended yesterday: counts
  perform pg_temp.t231_sale(gym, 5, 1, 30);                      -- 5 starts tomorrow: counts
  perform pg_temp.t231_sale(gym, 6, -5, 25, true);               -- 6 cancelled: counts
  update public.crm_records set data = data || '{"passCompany": "FITPASS"}' where gym_id = gym and id = 't231-m7';   -- 7 a pass: sleeps
  perform pg_temp.t231_sale(gym, 8, -5, 25);                     -- 8 left the gym in the app: counts
  update public.gym_members set left_at = now() where key_hash = public._hash_key('t231-key-8');
  perform pg_temp.t231_sale(gym, 9, -5, 25);                     -- 9 the number was not proved: counts
  update public.gym_members set phone_checked_at = null where key_hash = public._hash_key('t231-key-9');
  perform pg_temp.t231_sale(gym, 10, -5, 25);                    -- 10 another first name on the list, the number is proved: sleeps
  update public.crm_records set data = data || '{"fullName": "Ravi Verma"}' where gym_id = gym and id = 't231-m10';
  perform pg_temp.t231_sale(gym, 11, -5, 25);                    -- 11 two people with one number on the list: counts
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (gym, 'member', 't231-m11b', '{"fullName": "Asha Verma", "phone": "9000231011", "archived": false, "createdAt": 2}', 1);
  perform pg_temp.t231_sale(gym, 12, -5, 25);                    -- 12 archived on the list: counts
  update public.crm_records set data = data || '{"archived": true}' where gym_id = gym and id = 't231-m12';
  perform pg_temp.t231_sale(gym, 14, -5, 25);                    -- 14 the number was not proved, but the desk named the person: sleeps
  update public.gym_members set phone_checked_at = null, roster_id = 't231-m14' where key_hash = public._hash_key('t231-key-14');
  perform pg_temp.t231_sale(gym, 15, -5, 25);                    -- 15 two people with one number, and the desk named this one: sleeps
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (gym, 'member', 't231-m15b', '{"fullName": "Ravi Verma", "phone": "9000231015", "archived": false, "createdAt": 2}', 1);
  update public.gym_members set roster_id = 't231-m15' where key_hash = public._hash_key('t231-key-15');
  for i in 1..15 loop
    continue when i = 13;
    select * into row1 from public.gym_members where key_hash = public._hash_key('t231-key-' || i);
    checks := checks + 1; fails := fails || pg_temp.t231_is('4state ' || i, public._plus_life_gym_plan(row1)::text, (i in (1, 2, 3, 7, 10, 14, 15))::text);
    if i <> 8 then   -- "My membership" has no answer for a member who left
      mm := public.member_membership('t231-key-' || i);
      checks := checks + 1; fails := fails || pg_temp.t231_is('4same as my membership ' || i,
        coalesce(jsonb_typeof(mm->'current') = 'object' or mm->>'pass' is not null, false)::text, public._plus_life_gym_plan(row1)::text);
    end if;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t231_is('4asleep', public._plus_life_asleep('android') || ' ' || public._plus_life_asleep('iphone'), '7 0');
  -- 16: an account with no coded number (a Google sign-in). The gym knows it by the sign-in that joined.
  u := pg_temp.t231_user('g16');
  insert into public.member_plus_life(user_id, via) values (u, 'count');
  perform pg_temp.t231_person(gym, 16); perform pg_temp.t231_sale(gym, 16, -5, 25);
  checks := checks + 1; fails := fails || pg_temp.t231_is('4no bridge yet', public._plus_life_asleep('android')::text, '7');
  insert into public.gym_member_signins(member_id, user_id, gym_id) select m.member_id, u, gym from public.gym_members m where m.key_hash = public._hash_key('t231-key-16');
  checks := checks + 1; fails := fails || pg_temp.t231_is('4the sign-in that joined', public._plus_life_asleep('android')::text, '8');
  -- The same person in two gyms with a plan in both is one sleeping gift.
  insert into public.gyms(name, join_code, crm_version) values ('T231 gym B', 'T231GB', 1) returning gym_id into g0;
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash) values (g0, 'Asha', '9000231001', now(), public._hash_key('t231-key-b'));
  insert into public.crm_records(gym_id, kind, id, data, version) values (g0, 'member', 't231-m1', '{"fullName": "Asha", "phone": "9000231001"}', 1);
  perform pg_temp.t231_sale(g0, 1, -5, 25);
  checks := checks + 1; fails := fails || pg_temp.t231_is('4two gyms', public._plus_life_asleep('android')::text, '8');
  -- A gift that took no place (a test number, a second account) gives none back.
  update public.member_plus_life set via = 'test' where user_id in (select id from auth.users where email in
    ('t231-g2@example.test', 't231-g10@example.test', 't231-g14@example.test', 't231-g15@example.test', 't231-g16@example.test'));
  update public.member_plus_life set via = 'number' where user_id = (select id from auth.users where email = 't231-g3@example.test');
  checks := checks + 1; fails := fails || pg_temp.t231_is('4no place', public._plus_life_asleep('android')::text, '2');

  -- 5. Full, and 2 gifts sleep: 2 new members get a place, the third does not. Then a member leaves the gym and keeps the gift.
  a := pg_temp.t231_user('n1'); b := pg_temp.t231_user('n2'); c := pg_temp.t231_user('n3');
  checks := checks + 1; fails := fails || pg_temp.t231_is('5before', pg_temp.t231_ask(a, 0), 'open false');
  checks := checks + 1; fails := fails || pg_temp.t231_is('5first', pg_temp.t231_ask(a, 4) || ' ' || pg_temp.t231_taken(), 'given 201 0');
  checks := checks + 1; fails := fails || pg_temp.t231_is('5second', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'given 202 0');
  checks := checks + 1; fails := fails || pg_temp.t231_is('5third', pg_temp.t231_ask(c, 4) || ' ' || pg_temp.t231_taken(), 'full false 202 0');
  update public.gym_members set left_at = now() where key_hash in (public._hash_key('t231-key-1'), public._hash_key('t231-key-b'));
  u := (select id from auth.users where email = 't231-g1@example.test');
  checks := checks + 1; fails := fails || pg_temp.t231_is('5awake', pg_temp.t231_ask(u, 0), 'given');
  r := public.hq_plus_life();
  checks := checks + 1; fails := fails || pg_temp.t231_is('5over', ((r->'pools'->0) - 'phone' - 'places' - 'most')::text, '{"free": 0, "given": 202, "inUse": 201, "asleep": 1}');
  checks := checks + 1; fails := fails || pg_temp.t231_is('5over full', pg_temp.t231_ask(c, 4), 'full false');
  -- One more joins a gym: 200 in use, still full. One more after that: a place is free.
  perform pg_temp.t231_sale(gym, 13, -5, 25); perform pg_temp.t231_person(gym, 13);
  checks := checks + 1; fails := fails || pg_temp.t231_is('5at 200', pg_temp.t231_ask(c, 4), 'full false');
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t231_day(20)) where gym_id = gym and id = 't231-s4';
  checks := checks + 1; fails := fails || pg_temp.t231_is('5renewed', pg_temp.t231_ask(c, 4) || ' ' || pg_temp.t231_taken(), 'given 203 0');

  -- 6. At most 400 gifts for each pool, also when gifts sleep. No limit: it goes on.
  c := pg_temp.t231_user('n4');
  update public.plus_life_offer set taken = 400, places = 398 where id;
  checks := checks + 1; fails := fails || pg_temp.t231_is('6closed', pg_temp.t231_ask(c, 4) || ' ' || pg_temp.t231_taken(), 'full false 400 0');
  checks := checks + 1; fails := fails || pg_temp.t231_is('6closed hq', public.hq_plus_life()->'pools'->0->>'free', '0');
  e := 'no error';
  begin update public.plus_life_offer set iphone_taken = 401 where id; exception when check_violation then e := 'refused'; end;
  checks := checks + 1; fails := fails || pg_temp.t231_is('6iphone 401', e, 'refused');
  update public.plus_life_offer set most = null where id;
  checks := checks + 1; fails := fails || pg_temp.t231_is('6no limit', pg_temp.t231_ask(c, 4) || ' ' || pg_temp.t231_taken(), 'given 401 0');
  update public.plus_life_offer set taken = 0, most = 400 where id;

  -- 7. HQ: both pools, totals for the HQ of 0228, and nothing about a person.
  delete from public.member_plus_life;
  perform pg_temp.t231_offer(37, 3);
  r := public.hq_plus_life();
  checks := checks + 1; fails := fails || pg_temp.t231_is('7old names', (r->>'places') || ' ' || (r->>'taken') || ' ' || (r->>'on'), '400 40 true');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7keys', (select string_agg(k, ',' order by k) from jsonb_object_keys(r) k), 'changedAt,on,places,pools,taken');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7pools', (r->'pools')::text, jsonb_build_array(
    jsonb_build_object('phone', 'android', 'places', 200, 'given', 37, 'most', 400, 'asleep', 0, 'inUse', 37, 'free', 163),
    jsonb_build_object('phone', 'iphone', 'places', 200, 'given', 3, 'most', 400, 'asleep', 0, 'inUse', 3, 'free', 197))::text);
  select coalesce(max(audit_id), 0) into line0 from public.hq_audit;
  r := public.hq_plus_life_set(false, 'owner@example.test');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7log', (select detail::text from public.hq_audit where audit_id > line0), '{"taken": 37, "iphoneTaken": 3}');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7off', pg_temp.t231_ask(pg_temp.t231_user('off'), 4), 'off false');

  -- 7b. HQ changes the limit: for both pools, never under the given gifts, one log line for each change.
  select coalesce(max(audit_id), 0) into line0 from public.hq_audit;
  r := public.hq_plus_life_most(500, 'owner@example.test');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit', (r->'pools'->0->>'most') || ' ' || (r->'pools'->1->>'most'), '500 500');
  perform public.hq_plus_life_most(500, 'owner@example.test');   -- the same number: no second line
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit log', (select string_agg(action || ' ' || detail::text, ',') from public.hq_audit where audit_id > line0), 'plus_life_limit {"to": 500, "from": 400}');
  -- A new limit is no start of the offer: the day of the last start or stop stays (it opens check-in by location, R-1424).
  update public.plus_life_offer set changed_at = '2026-12-29 15:05+00' where id;
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit no start', ((public.hq_plus_life_most(450, 'owner@example.test')->>'changedAt')::timestamptz = '2026-12-29 15:05+00')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit = places', public.hq_plus_life_most(200, 'owner@example.test')->'pools'->0->>'free', '163');
  foreach i in array array[199, 0, 100001, null] loop
    e := 'no error';
    begin perform public.hq_plus_life_most(i, 'owner@example.test'); exception when raise_exception then e := sqlerrm; end;
    checks := checks + 1; fails := fails || pg_temp.t231_is('7limit ' || coalesce(i::text, 'none'), e, case when i = 199 then 'TOO_LOW' else 'BAD_VALUE' end);
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit kept', (select most::text from public.plus_life_offer where id), '200');
  perform public.hq_plus_life_most(400, 'owner@example.test');
  perform pg_temp.t231_offer(250, 3);
  e := 'no error';
  begin perform public.hq_plus_life_most(249, 'owner@example.test'); exception when raise_exception then e := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit under the given gifts', e, 'TOO_LOW');
  checks := checks + 1; fails := fails || pg_temp.t231_is('7limit = given', public.hq_plus_life_most(250, 'owner@example.test')->'pools'->0->>'free', '0');
  perform public.hq_plus_life_most(400, 'owner@example.test');

  -- 8a. A member who has Plus from a gym now: "off", no place, no row. When the plan ends, the gift comes if a place is free.
  delete from public.member_plus_life;
  perform pg_temp.t231_offer(5, 7);
  insert into public.gyms(name, join_code, crm_version) values ('T231 gym C', 'T231GC', 1) returning gym_id into gym;
  a := pg_temp.t231_user('plan', 101); perform pg_temp.t231_person(gym, 101); perform pg_temp.t231_sale(gym, 101, -5, 25);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a plan runs', pg_temp.t231_ask(a, 4) || ' ' || pg_temp.t231_taken(), 'off false 5 7');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a plan runs, no workout yet', pg_temp.t231_ask(a, 0), 'off false');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a on an iPhone', pg_temp.t231_ask(a, 4, 'MettleUp/89 CFNetwork/1 Darwin/24') || ' ' || pg_temp.t231_taken(), 'off false 5 7');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a nothing written', (select count(*)::text from public.member_plus_life), '0');
  -- The 0.89.0 app needs "since" in each answer that is not "given"; without it the app takes the answer for no answer.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', a), true);
  r := public.member_plus_life_ask('[]', false);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a the form of the answer', (r - 'since')::text || ' ' || (r->>'since' ~ '^\d{4}-\d\d-\d\d$')::text, '{"ok": true, "state": "off", "promise": false} true');
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t231_day(-1)) where gym_id = gym and id = 't231-s101';
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a plan ended', pg_temp.t231_ask(a, 4) || ' ' || pg_temp.t231_taken(), 'given 6 7');
  -- The plan ended and no place is free.
  b := pg_temp.t231_user('late2', 102); perform pg_temp.t231_person(gym, 102); perform pg_temp.t231_sale(gym, 102, -5, 25);
  update public.plus_life_offer set taken = 200 where id;
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a all taken, plan runs', pg_temp.t231_ask(b, 4), 'off false');
  update public.crm_records set data = data || '{"cancelled": true}' where gym_id = gym and id = 't231-s102';
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a all taken, plan gone', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'full false 200 7');
  -- A plan that starts in 3 days: the app has Plus from the gym from today, so "off"; it takes no gift out of the count.
  b := pg_temp.t231_user('booked', 111); perform pg_temp.t231_person(gym, 111); perform pg_temp.t231_sale(gym, 111, 3, 33);
  perform pg_temp.t231_offer(5, 7);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a a plan that starts later', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'off false 5 7');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a it does not run yet', (select public._plus_life_gym_plan(m)::text || public._plus_life_gym_plan(m, true)::text from public.gym_members m where m.key_hash = public._hash_key('t231-key-111')), 'falsetrue');
  update public.crm_records set data = data || '{"cancelled": true}' where gym_id = gym and id = 't231-s111';
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a the booked plan is cancelled', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'given 6 7');
  -- Two gyms: the plan of the first ended, the plan of the second runs.
  b := pg_temp.t231_user('twogyms', 112); perform pg_temp.t231_person(gym, 112); perform pg_temp.t231_sale(gym, 112, -40, -10);
  insert into public.gyms(name, join_code, crm_version) values ('T231 gym D', 'T231GD', 1) returning gym_id into g0;
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash) values (g0, 'Asha', '+919000231112', now(), public._hash_key('t231-key-112b'));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g0, 'member', 't231-m112', '{"fullName": "Asha Verma", "phone": "9000231112", "archived": false, "createdAt": 1}', 1);
  perform pg_temp.t231_sale(g0, 112, -5, 25);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a only the second gym', pg_temp.t231_ask(b, 4), 'off false');
  -- A pass; the sign-in that joined, without a number in the account; a member who left; a number that nobody proved.
  perform pg_temp.t231_offer(5, 7);
  b := pg_temp.t231_user('pass', 103); perform pg_temp.t231_person(gym, 103);
  update public.crm_records set data = data || '{"passCompany": "FITPASS"}' where gym_id = gym and id = 't231-m103';
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a a pass', pg_temp.t231_ask(b, 4), 'off false');
  b := pg_temp.t231_user('google'); perform pg_temp.t231_person(gym, 104); perform pg_temp.t231_sale(gym, 104, -5, 25);
  insert into public.gym_member_signins(member_id, user_id, gym_id) select m.member_id, b, gym from public.gym_members m where m.key_hash = public._hash_key('t231-key-104');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a the sign-in that joined', pg_temp.t231_ask(b, 4), 'off false');
  update public.gym_members set left_at = now() where key_hash = public._hash_key('t231-key-104');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a left the gym', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'given 6 7');
  b := pg_temp.t231_user('notproved', 105); perform pg_temp.t231_person(gym, 105); perform pg_temp.t231_sale(gym, 105, -5, 25);
  update public.gym_members set phone_checked_at = null where key_hash = public._hash_key('t231-key-105');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a not proved', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'given 7 7');
  -- A test number: with a running plan as every member; without one the page can still be tried.
  c := pg_temp.t231_user('tester', 106); perform pg_temp.t231_person(gym, 106); perform pg_temp.t231_sale(gym, 106, -5, 25);
  update public.phone_code_settings set owner_test_codes = public._plus_life_codes(c) where id;
  update public.plus_life_offer set is_on = false where id;
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a test number in a gym', pg_temp.t231_ask(c, 4), 'off false');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a test number in a gym, no gift row', (select count(*)::text from public.member_plus_life where user_id = c), '0');
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t231_day(-1)) where gym_id = gym and id = 't231-s106';
  checks := checks + 1; fails := fails || pg_temp.t231_is('8a test number, no plan', pg_temp.t231_ask(c, 4) || ' ' || pg_temp.t231_taken(), 'given 7 7');
  update public.plus_life_offer set is_on = true where id;

  -- 8b. A gift that exists. Not shown yet: "off" while the plan runs, then the page. Shown: always "given".
  u := pg_temp.t231_user('unseen', 107); insert into public.member_plus_life(user_id, via) values (u, 'count');
  perform pg_temp.t231_person(gym, 107); perform pg_temp.t231_sale(gym, 107, -5, 25);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b not shown, plan runs', pg_temp.t231_ask(u, 4), 'off false');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b still not shown', (select (shown_at is null)::text from public.member_plus_life where user_id = u), 'true');
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t231_day(-1)) where gym_id = gym and id = 't231-s107';
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u), true);
  r := public.member_plus_life_ask('[]', false);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b plan ended', (r->>'state') || ' ' || (r->>'show'), 'given true');
  -- The app showed the page and says so while a new plan runs: kept, and "given" from then on.
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t231_day(25)) where gym_id = gym and id = 't231-s107';
  r := public.member_plus_life_ask('[]', true);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b shown while a plan runs', (r->>'state') || ' ' || (r->>'show'), 'given false');
  r := public.member_plus_life_ask('[]', false);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b shown, plan runs', (r->>'state') || ' ' || (r->>'show'), 'given false');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  -- A second account of the same number, with the first account's gift: nothing while the plan runs.
  b := pg_temp.t231_user('second');
  insert into public.phone_backups(code, user_id, name_key, via) select p.code, b, 'k2', 'link' from public.phone_backups p where p.user_id = u;
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b second account', pg_temp.t231_ask(b, 4), 'off false');
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.t231_day(-1)) where gym_id = gym and id = 't231-s107';
  -- Two statements: one statement does not see the row that it writes itself (TF-618).
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b second account, plan ended', pg_temp.t231_ask(b, 0), 'given');
  checks := checks + 1; fails := fails || pg_temp.t231_is('8b second account, how', (select via from public.member_plus_life where user_id = b), 'number');

  -- 8c. The team of a gym (owner, desk, trainer) by the number of the account; after they left the team: as everybody.
  b := pg_temp.t231_user('team', 108);
  insert into public.gym_staff(gym_id, name, phone, role) values (gym, 'Ravi', '9000231108', 'staff');
  perform pg_temp.t231_offer(5, 7);
  foreach e in array array['staff', 'owner'] loop
    update public.gym_staff set role = e where gym_id = gym and phone = '9000231108';
    checks := checks + 1; fails := fails || pg_temp.t231_is('8c team ' || e, pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'off false 5 7');
  end loop;
  update public.gym_staff set removed_at = now() where gym_id = gym and phone = '9000231108';
  checks := checks + 1; fails := fails || pg_temp.t231_is('8c left the team', pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'given 6 7');
  -- No gym at all: as before.
  b := pg_temp.t231_user('nogym', 109);
  checks := checks + 1; fails := fails || pg_temp.t231_is('8c no gym', pg_temp.t231_ask(b, 1) || ' ' || pg_temp.t231_ask(b, 4) || ' ' || pg_temp.t231_taken(), 'open true given 7 7');
  select gym_id into gym from public.gyms where join_code = 'T231GA';

  -- 8. Nobody but the server reads the helpers.
  foreach e in array array['public._plus_life_phone()', 'public._plus_life_gym_plan(public.gym_members, boolean)', 'public._plus_life_by_gym(uuid)', 'public._plus_life_asleep(text)', 'public._plus_life_free(text)', 'public.hq_plus_life_most(int, text)'] loop
    checks := checks + 1; fails := fails || pg_temp.t231_is('8 ' || e, has_function_privilege('authenticated', e, 'execute')::text || has_function_privilege('anon', e, 'execute')::text, 'falsefalse');
  end loop;

  -- 9. The count grows with the people, not faster (design D4): first a quarter (2,500 gym members, 50 gifts that all sleep), then
  -- all (10,000 and 200). Four times the people is about four times the work. A count that walks through the whole gym for each
  -- person is sixteen times the work. No limit in seconds: the cloud machines are not equally fast (TF-610).
  foreach part in array array[50, 200] loop
    insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash)
      select gym, 'Asha', case when g <= 200 then (9000232000 + g)::text else '80' || lpad(g::text, 8, '0') end, now(), public._hash_key('t231-many-' || g)
        from generate_series(had * 50 + 1, part * 50) g;
    insert into public.crm_records(gym_id, kind, id, data, version) select gym, 'member', 't231-m' || (1000 + g),
        jsonb_build_object('fullName', 'Asha Verma', 'phone', (9000232000 + g)::text, 'archived', false, 'createdAt', 1), 1 from generate_series(had + 1, part) g;
    perform pg_temp.t231_sale(gym, 1000 + g, -5, 25) from generate_series(had + 1, part) g;
    insert into public.member_plus_life(user_id, via) select pg_temp.t231_user('many' || g, 1000 + g), 'count' from generate_series(had + 1, part) g;
    -- As on the live server, where autovacuum keeps the counts of the tables fresh. Without it the planner can walk through the
    -- whole gym for each person: 6 seconds in run 52576523537.
    analyze public.crm_records; analyze public.gym_members; analyze public.member_plus_life; analyze public.phone_backups;
    checks := checks + 1; fails := fails || pg_temp.t231_is('9all found of ' || part, public._plus_life_asleep('android')::text, part::text);
    ms4 := ms; ms := pg_temp.t231_best($q$select public._plus_life_asleep('android')$q$);
    had := part;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t231_is('9quick (' || ms || ' ms, a quarter ' || ms4 || ' ms)', (ms < 8 * ms4)::text, 'true');

  -- 9b. One ask of a member with a number and no gym (the slowest way: every number is coded once), with 5,000 open gym members
  -- and with a quarter of them.
  perform pg_temp.t231_offer(20, 0);
  b := pg_temp.t231_user('alone', 110);
  foreach part in array array[5000, 1250] loop
    update public.gym_members m set left_at = now()
      from generate_series(part + 1, 10000) g where m.key_hash = public._hash_key('t231-many-' || g) and m.left_at is null;
    analyze public.gym_members;
    checks := checks + 1; fails := fails || pg_temp.t231_is('9b answer, ' || part, pg_temp.t231_ask(b, 1), 'open true');
    slow := slow4; slow4 := pg_temp.t231_best(format('select pg_temp.t231_ask(%L, 1)', b));
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t231_is('9b quick (' || slow || ' ms, a quarter ' || slow4 || ' ms)', (slow < 8 * slow4)::text, 'true');

  if fails = '' then raise exception 'RESULT PASS (% checks, 200 sleeping gifts counted in % ms and a quarter in % ms, one ask with 5,000 gym members % ms and with a quarter % ms)', checks, ms, ms4, slow, slow4;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
