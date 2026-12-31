-- 0240 (F673 find B3): a new phone keeps the count of a workout offer. Runs in CI after every migration (scripts/ci/db_checks.sh).
-- It ALWAYS ends in an error, so nothing stays: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- The joins go the real way: member_join signed in, and the join of two entries by the verified number. Nobody here is real.
create or replace function pg_temp.t240_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
create or replace function pg_temp.t240_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_user is null then '{"role":"anon"}' else format('{"role":"authenticated","sub":"%s"}', p_user) end, true)::text
$$;
create or replace function pg_temp.t240_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql; return 'ok';
exception when others then return sqlerrm;
end $$;
-- The card of the member: canJoin/open/days/last day (counted from this day)/left/earned/given.
create or replace function pg_temp.t240_card(r jsonb) returns text language sql as $$
  select coalesce(r->>'canJoin', r->>'error') || '/' || coalesce(r->'offer'->>'open', '-') || '/' || coalesce(r->'me'->>'counted', '-') || '/'
    || coalesce(((r->'me'->>'windowEndsOn')::date - public._ist_today())::text, '-') || '/' || coalesce(r->'me'->>'left', '-') || '/' || coalesce(r->'me'->>'earned', '-') || '/' || coalesce(r->'me'->>'given', '-')
$$;
create or replace function pg_temp.t240_dates(p_from int, p_to int) returns jsonb language sql as $$
  select jsonb_agg(to_char(public._ist_today() - x, 'YYYY-MM-DD')) from generate_series(p_from, p_to) x
$$;
-- A person of the gym: record, plan from 60 days ago to p_ends, and a check-in on each of the last 13 days.
create or replace function pg_temp.t240_person(p_gym uuid, p_id text, p_name text, p_phone text, p_ends int) returns void language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version)
    select p_gym, 'member', 'm-' || p_id, jsonb_build_object('fullName', p_name, 'phone', p_phone, 'archived', false, 'createdAt', 1), 1
    union all select p_gym, 'membership', 'ms-' || p_id, jsonb_build_object('memberId', 'm-' || p_id, 'planName', 'Yearly', 'startsOn', to_char(public._ist_today() - 60, 'YYYY-MM-DD'),
      'endsOn', to_char(public._ist_today() + p_ends, 'YYYY-MM-DD'), 'cancelled', false, 'notes', null), 1
    union all select p_gym, 'visit', 'm-' || p_id || ':' || x, jsonb_build_object('memberId', 'm-' || p_id, 'visitedOn', to_char(public._ist_today() - x, 'YYYY-MM-DD'), 'source', 'desk'), 1 from generate_series(0, 12) x
$$;
-- An entry of the app that joined p_age days ago, verified, and in the offer since 10 days with 6 days counted (last day: in 19 days).
create or replace function pg_temp.t240_in(p_gym uuid, p_offer uuid, p_id text, p_name text, p_phone text) returns uuid language plpgsql as $$
declare mid uuid;
begin
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id, joined_at, last_seen)
    values (p_gym, p_name, '+91' || p_phone, now() - interval '20 days', public._hash_key('t240-' || p_id), 'm-' || p_id, now() - interval '20 days', now() - interval '5 days') returning member_id into mid;
  perform public.member_join_offer('t240-' || p_id, p_offer, 'v1');
  update public.offer_members set joined_on = public._ist_today() - 10, window_ends_on = public._ist_today() + 19 where offer_id = p_offer and member_id = mid;
  perform public.member_offer_days('t240-' || p_id, p_offer, pg_temp.t240_dates(1, 6));
  return mid;
end $$;

do $$
declare
  g uuid; own constant text := 't240-owner'; o uuid; o2 uuid; ua uuid := gen_random_uuid(); td date := public._ist_today();
  fails text := ''; checks int := 0; r jsonb; r2 jsonb; k1 text; k2 text; ravi uuid; sita uuid; new_ uuid; x uuid; y uuid; s record; a text; n int;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T240 Gym', 'T240GG', 1) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key(own));
  insert into auth.users(instance_id, id, aud, role, email) values ('00000000-0000-0000-0000-000000000000', ua, 'authenticated', 'authenticated', 't240-' || ua || '@example.invalid');
  perform pg_temp.t240_person(g, 'ravi', 'Ravi Kumar', '9829024001', 40); perform pg_temp.t240_person(g, 'sita', 'Sita Rao', '9829024002', 40);
  perform pg_temp.t240_person(g, 'omar', 'Omar Ali', '9829024003', 40); perform pg_temp.t240_person(g, 'tara', 'Tara Sen', '9829024004', 40);
  perform pg_temp.t240_person(g, 'uma', 'Uma Das', '9829024005', 40); perform pg_temp.t240_person(g, 'vani', 'Vani Jo', '9829024006', 40);
  insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until, auto_give) values (g, 'Ten', 10, 30, 3, td - 12, td + 5, true) returning offer_id into o;

  -- ---------------------------------------------------------------- 1. signed in on the new phone
  perform pg_temp.t240_as(ua);
  r := public.member_join('T240GG', 'Ravi Kumar', null, gen_random_uuid()); ravi := (r->>'memberId')::uuid; k1 := r->>'memberKey';
  update public.gym_members set joined_at = now() - interval '20 days', last_seen = now() - interval '5 days', roster_id = 'm-ravi', checkin_phone = '+919829024001', phone_checked_at = now() where member_id = ravi;
  checks := checks + 1; fails := fails || pg_temp.t240_is('1join', pg_temp.t240_card(public.member_join_offer(k1, o, 'v1')), 'JOINED/true/0/29/false/false/false');
  update public.offer_members set joined_on = td - 10, window_ends_on = td + 19 where offer_id = o and member_id = ravi;
  checks := checks + 1; fails := fails || pg_temp.t240_is('1six', pg_temp.t240_card(public.member_offer_days(k1, o, pg_temp.t240_dates(1, 6))), 'JOINED/true/6/19/false/false/false');
  r := public.member_join('T240GG', 'Ravi Kumar', null, gen_random_uuid()); k2 := r->>'memberKey';
  checks := checks + 1; fails := fails || pg_temp.t240_is('1sameEntry', r->>'memberId', ravi::text);
  checks := checks + 1; fails := fails || pg_temp.t240_is('1again', pg_temp.t240_card(public.member_offers(k2)), 'yes/true/6/19/false/false/false');
  -- The gym sees the member in the offer all the time.
  checks := checks + 1; fails := fails || pg_temp.t240_is('1gym', jsonb_path_query_first(public.owner_offers(own), '$.**.inNow')::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t240_is('1oldPhone', pg_temp.t240_try(format('select public.member_offer_days(%L, %L, ''[]'')', k1, o)), 'BAD_KEY');
  checks := checks + 1; fails := fails || pg_temp.t240_is('1tap', pg_temp.t240_card(public.member_join_offer(k2, o, 'v2')), 'JOINED/true/6/19/false/false/false');
  checks := checks + 1; fails := fails || pg_temp.t240_is('1log', (select string_agg(event || coalesce(' ' || (detail->>'why'), '') || coalesce(' ' || notice_version, ''), ', ' order by log_id) from public.offer_log where offer_id = o and roster_id = 'm-ravi'), 'joined v1, joined again new phone v2');
  checks := checks + 1; fails := fails || pg_temp.t240_is('1consent', (select notice_version || '/' || (new_phone_at is null) from public.offer_members where offer_id = o and roster_id = 'm-ravi'), 'v2/true');
  -- The new phone knows only its own workout: the six old days stay.
  checks := checks + 1; fails := fails || pg_temp.t240_is('1seven', pg_temp.t240_card(public.member_offer_days(k2, o, pg_temp.t240_dates(0, 0))), 'JOINED/true/7/19/false/false/false');
  perform public.member_join_offer(k2, o, 'v2');
  checks := checks + 1; fails := fails || pg_temp.t240_is('1twoTaps', pg_temp.t240_card(public.member_offers(k2)) || ' ' || (select count(*) from public.offer_log where offer_id = o and roster_id = 'm-ravi'), 'JOINED/true/7/19/false/false/false 2');

  -- ---------------------------------------------------------------- 2. verified on the new phone; joining is closed
  perform pg_temp.t240_as(null);
  sita := pg_temp.t240_in(g, o, 'sita', 'Sita Rao', '9829024002');
  checks := checks + 1; fails := fails || pg_temp.t240_is('2before', pg_temp.t240_card(public.member_offers('t240-sita')), 'JOINED/true/6/19/false/false/false');
  r := public.member_join('T240GG', 'Sita', null, gen_random_uuid()); new_ := (r->>'memberId')::uuid; k1 := r->>'memberKey';
  update public.gym_offers set stopped_at = now() where offer_id = o;
  update public.gym_members set checkin_phone = '+919829024002', phone_checked_at = now() where member_id = new_;
  checks := checks + 1; fails := fails || pg_temp.t240_is('2oneEntry', (select count(*)::text from public.gym_members where gym_id = g and left_at is null and public._first_name_key(name) = 'sita'), '1');
  checks := checks + 1; fails := fails || pg_temp.t240_is('2again', pg_temp.t240_card(public.member_offers(k1)), 'yes/true/6/19/false/false/false');
  -- Who was never in it can not join any more.
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Omar Ali', '+919829024003', now(), public._hash_key('t240-omar'), 'm-omar');
  checks := checks + 1; fails := fails || pg_temp.t240_is('2closed', public.member_join_offer('t240-omar', o, 'v1')->>'error', 'CLOSED');
  -- The first answer was lost: the second tap says the same, not "closed".
  perform public.member_join_offer(k1, o, 'v2');
  checks := checks + 1; fails := fails || pg_temp.t240_is('2tapTwice', pg_temp.t240_card(public.member_join_offer(k1, o, 'v2')), 'JOINED/false/6/19/false/false/false');
  checks := checks + 1; fails := fails || pg_temp.t240_is('2counts', pg_temp.t240_card(public.member_offer_days(k1, o, pg_temp.t240_dates(7, 7))), 'JOINED/false/7/19/false/false/false');

  -- ---------------------------------------------------------------- 3. two offers: the older one that still counts comes first, with the button
  insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until, auto_give, created_at) values (g, 'Next', 5, 30, 2, td, td + 20, false, now() + interval '1 minute') returning offer_id into o2;
  perform public._member_fresh_install(new_);
  r := public.member_offers(k1);
  checks := checks + 1; fails := fails || pg_temp.t240_is('3older', (r->'offer'->>'title') || ' ' || pg_temp.t240_card(r), 'Ten yes/true/7/19/false/false/false');
  perform public.member_join_offer(k1, o, 'v2');
  delete from public.gym_offers where offer_id = o2;
  update public.gym_offers set stopped_at = null where offer_id = o;

  -- ---------------------------------------------------------------- 4. no plan runs; then the goal; the reward one time
  update public.crm_records set data = data || jsonb_build_object('endsOn', to_char(td - 2, 'YYYY-MM-DD')) where gym_id = g and id = 'ms-sita';
  perform public._member_fresh_install(new_);
  checks := checks + 1; fails := fails || pg_temp.t240_is('4noPlan', pg_temp.t240_card(public.member_join_offer(k1, o, 'v3')), 'JOINED/true/7/19/false/false/false');
  checks := checks + 1; fails := fails || pg_temp.t240_is('4earned', pg_temp.t240_card(public.member_offer_days(k1, o, pg_temp.t240_dates(7, 10))), 'JOINED/true/10/19/false/true/false');
  perform public._member_fresh_install(new_);
  checks := checks + 1; fails := fails || pg_temp.t240_is('4earnedNewPhone', pg_temp.t240_card(public.member_offers(k1)), 'JOINED/true/10/19/false/true/false');
  update public.crm_records set data = data || jsonb_build_object('endsOn', to_char(td + 30, 'YYYY-MM-DD')) where gym_id = g and id = 'ms-sita';
  perform public.member_offers(k1); perform public._member_fresh_install(new_); perform public.member_join_offer(k1, o, 'v3'); perform public.member_offers(k1);
  checks := checks + 1; fails := fails || pg_temp.t240_is('4once', pg_temp.t240_card(public.member_offers(k1)) || ' ' || (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-sita'), 'JOINED/true/10/19/false/true/true ' || to_char(td + 33, 'YYYY-MM-DD'));

  -- The days are given, and a third phone verifies the number: the two entries become one, nothing is given again.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Sita R', public._hash_key('t240-sita3')) returning member_id into y;
  perform public._member_join_into(new_, y);
  checks := checks + 1; fails := fails || pg_temp.t240_is('4givenJoined', pg_temp.t240_card(public.member_offers('t240-sita3')) || ' ' || (select data->>'endsOn' from public.crm_records where gym_id = g and id = 'ms-sita')
    || (select ' ' || (member_id = y) || (new_phone_at is null) from public.offer_members where offer_id = o and roster_id = 'm-sita'), 'JOINED/true/10/19/false/true/true ' || to_char(td + 33, 'YYYY-MM-DD') || ' truetrue');

  -- ---------------------------------------------------------------- 5. states in which a new phone changes nothing
  x := pg_temp.t240_in(g, o, 'tara', 'Tara Sen', '9829024004');
  -- "Members can join until" was yesterday: she can go on, Omar can not start.
  perform public._member_fresh_install(x); update public.gym_offers set join_until = td - 1 where offer_id = o;
  checks := checks + 1; fails := fails || pg_temp.t240_is('5untilNew', public.member_join_offer('t240-omar', o, 'v1')->>'error', 'CLOSED');
  checks := checks + 1; fails := fails || pg_temp.t240_is('5untilCard', pg_temp.t240_card(public.member_offers('t240-tara')), 'yes/true/6/19/false/false/false');
  checks := checks + 1; fails := fails || pg_temp.t240_is('5untilTap', pg_temp.t240_card(public.member_join_offer('t240-tara', o, 'v2')), 'JOINED/false/6/19/false/false/false');
  update public.gym_offers set join_until = td + 5 where offer_id = o;
  -- The new phone came while the offer ran, the first look comes after her last day: the end, or the next offer of the gym.
  perform public._member_fresh_install(x);
  update public.offer_members set window_ends_on = td - 1 where offer_id = o and member_id = x; update public.gym_offers set stopped_at = now() where offer_id = o;
  checks := checks + 1; fails := fails || pg_temp.t240_is('5ended', pg_temp.t240_card(public.member_offers('t240-tara')) || (select ' ' || (new_phone_at is not null) from public.offer_members where offer_id = o and member_id = x), 'JOINED/false/6/-1/false/false/false true');
  insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until, auto_give, created_at) values (g, 'Next', 5, 30, 2, td, td + 20, false, now() + interval '1 minute') returning offer_id into o2;
  r := public.member_offers('t240-tara');
  checks := checks + 1; fails := fails || pg_temp.t240_is('5endedNext', (r->'offer'->>'title') || ' ' || pg_temp.t240_card(r), 'Next yes/true/-/-/-/-/-');
  delete from public.gym_offers where offer_id = o2; update public.gym_offers set stopped_at = null where offer_id = o;
  update public.offer_members set new_phone_at = null where offer_id = o and member_id = x;
  for s in select * from (values
      ('window over', 'window_ends_on = public._ist_today() - 1'), ('taken back', 'window_ends_on = public._ist_today() + 19, earned_at = now(), undone_at = now()')) v(what, put) loop
    execute format('update public.offer_members set %s where offer_id = %L and member_id = %L', s.put, o, x);
    a := public.member_offers('t240-tara')::text;
    perform public._member_fresh_install(x);
    checks := checks + 1; fails := fails || pg_temp.t240_is('5 ' || s.what, (public.member_offers('t240-tara')::text = a)::text || (select (new_phone_at is null)::text from public.offer_members where offer_id = o and member_id = x), 'truetrue');
  end loop;

  -- Taken back, and the two entries become one.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Tara S', public._hash_key('t240-tara2')) returning member_id into y;
  perform public._member_join_into(x, y);
  checks := checks + 1; fails := fails || pg_temp.t240_is('5takenBackJoined', (public.member_offers('t240-tara2')::text = a)::text || (select (new_phone_at is null)::text || (member_id = y) from public.offer_members where offer_id = o and roster_id = 'm-tara'), 'truetruetrue');

  -- ---------------------------------------------------------------- 6. joined on the new phone before the two entries became one: no second tap
  x := pg_temp.t240_in(g, o, 'uma', 'Uma Das', '9829024005');
  perform public._member_fresh_install(x);
  insert into public.gym_members(gym_id, name, key_hash, roster_id, checkin_phone, phone_checked_at, joined_at) values (g, 'Uma D', public._hash_key('t240-uma2'), 'm-uma', '+919829024005', null, now() - interval '9 days') returning member_id into y;
  update public.gym_members set last_seen = now() where member_id = x;  -- the old phone is still in use, so the entries stay apart at the verification
  update public.gym_members set phone_checked_at = now() where member_id = y;
  r := public.member_join_offer('t240-uma2', o, 'v2');  -- alone: a query does not see what a function in it changes
  checks := checks + 1; fails := fails || pg_temp.t240_is('6takesOver', pg_temp.t240_card(r) || ' ' || (select (new_phone_at is null) || '/' || (member_id = y) from public.offer_members where offer_id = o and roster_id = 'm-uma'), 'JOINED/true/6/19/false/false/false true/true');
  perform public._member_join_into(x, y);
  checks := checks + 1; fails := fails || pg_temp.t240_is('6noSecondTap', pg_temp.t240_card(public.member_offers('t240-uma2')), 'JOINED/true/6/19/false/false/false');

  -- ---------------------------------------------------------------- 7. a paused gym: the tap works, the dates wait
  perform public._member_fresh_install(y);
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'suspended' where gym_id = g; perform set_config('forgeai.hq', 'off', true);
  checks := checks + 1; fails := fails || pg_temp.t240_is('7tap', pg_temp.t240_card(public.member_join_offer('t240-uma2', o, 'v2')), 'JOINED/true/6/19/false/false/false');
  checks := checks + 1; fails := fails || pg_temp.t240_is('7waits', pg_temp.t240_try(format('select public.member_offer_days(''t240-uma2'', %L, pg_temp.t240_dates(7, 7))', o)), 'SUSPENDED');
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'active' where gym_id = g; perform set_config('forgeai.hq', 'off', true);
  checks := checks + 1; fails := fails || pg_temp.t240_is('7on', pg_temp.t240_card(public.member_offer_days('t240-uma2', o, pg_temp.t240_dates(7, 7))), 'JOINED/true/7/19/false/false/false');

  -- ---------------------------------------------------------------- 8. leaving deletes the dates
  perform public._member_fresh_install(y);
  perform public.member_leave_offer('t240-uma2', o);
  perform public._member_fresh_install(y);
  checks := checks + 1; fails := fails || pg_temp.t240_is('8leftByTap', pg_temp.t240_card(public.member_offers('t240-uma2')) || ' ' || (select count(*) from public.offer_days where offer_id = o and roster_id = 'm-uma'), 'yes/true/0/19/true/false/false 0');
  x := pg_temp.t240_in(g, o, 'vani', 'Vani Jo', '9829024006');
  perform public._member_fresh_install(x);
  n := (select count(*) from public.offer_days where offer_id = o and roster_id = 'm-vani');
  perform public.member_leave('t240-vani');
  checks := checks + 1; fails := fails || pg_temp.t240_is('8leftGym', n || '/' || (select count(*) from public.offer_days where offer_id = o and roster_id = 'm-vani'), '6/0');

  -- ---------------------------------------------------------------- 9. the doors are as before
  checks := checks + 1; fails := fails || pg_temp.t240_is('9doors', has_function_privilege('anon', 'public.member_offers(text)', 'execute')::text || has_function_privilege('anon', 'public.member_join_offer(text, uuid, text)', 'execute')
    || has_function_privilege('anon', 'public._member_fresh_install(uuid)', 'execute') || has_function_privilege('anon', 'public._member_join_into(uuid, uuid)', 'execute') || has_table_privilege('anon', 'public.offer_members', 'select'), 'truetruefalsefalsefalse');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
