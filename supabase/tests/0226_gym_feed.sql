-- 0226 (the Gym feed, tasks 1.1 to 1.6). Runs in CI after every migration; it ALWAYS ends in an error, so nothing stays:
-- "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back". Each block catches its own error, so one run shows all faults.
begin;
create temp table t226(fails text, checks int) on commit drop;
create or replace function pg_temp.f_is(p_label text, p_got text, p_want text) returns text language plpgsql as $$
begin
  perform set_config('t226.n', (coalesce(nullif(current_setting('t226.n', true), ''), '0')::int + 1)::text, false);
  return case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(left(p_got, 160), 'null') end;
end $$;
create or replace function pg_temp.f_try(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return left(sqlerrm, 80); end $$;
create or replace function pg_temp.f_day(p_back int) returns text language sql as $$
  select to_char((now() at time zone 'Asia/Kolkata')::date - p_back, 'YYYY-MM-DD') $$;
-- A person on the gym's list, with a plan (p_from null: none) and the app joined and verified.
create or replace function pg_temp.f_person(p_gym uuid, p_id text, p_name text, p_phone text, p_from int default 30, p_to int default -30, p_more jsonb default '{}')
  returns uuid language plpgsql as $$
declare id uuid;
begin
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (p_gym, 'member', p_id, jsonb_build_object('fullName', p_name, 'phone', '+91' || p_phone) || p_more, 1);
  if p_from is not null then
    insert into public.crm_records(gym_id, kind, id, data, version)
      values (p_gym, 'membership', 'pl-' || p_id, jsonb_build_object('memberId', p_id, 'startsOn', pg_temp.f_day(p_from), 'endsOn', pg_temp.f_day(p_to)), 1);
  end if;
  insert into public.gym_members(gym_id, name, phone, checkin_phone, phone_checked_at, key_hash, roster_id)
    values (p_gym, p_name, '+91' || p_phone, '+91' || p_phone, now(), public._hash_key('t226-' || p_id), p_id) returning member_id into id;
  return id;
end $$;
create or replace function pg_temp.f_on(p_id text) returns text language sql as $$
  select public.member_feed_on('t226-' || p_id, '{"terms":"T1"}')->>'state' $$;
create or replace function pg_temp.f_state(p_id text) returns text language sql as $$
  select public.member_feed('t226-' || p_id)->>'state' $$;
create or replace function pg_temp.f_plan(p_gym uuid, p_id text, p_more jsonb) returns void language sql as $$
  update public.crm_records set data = data || p_more where gym_id = p_gym and kind = 'membership' and id = 'pl-' || p_id $$;
create or replace function pg_temp.f_list(p_gym uuid, p_id text, p_more jsonb) returns void language sql as $$
  update public.crm_records set data = data || p_more where gym_id = p_gym and kind = 'member' and id = p_id $$;
-- Does the first member see the second one?
create or replace function pg_temp.f_sees(p_me uuid, p_other uuid) returns text language sql as $$
  select exists (select 1 from public.gym_feed_people me, lateral public._feed_sees(me) s where me.member_id = p_me and s.member_id = p_other)::text $$;
create or replace function pg_temp.f_item(p_op text, p_id text, p_back int, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('op', p_op, 'id', p_id, 'day', pg_temp.f_day(p_back), 'name', 'Push 1', 'min', 52, 'kg', 4250, 'rec', 2, 'mus', 'chest:2,triceps:1',
    'ex', E'Bench Press (Barbell)\tbench_press\tw\tu40x10,80x8\nMy plank\t\tt\t60') || p_more $$;
-- The result word and the version of one item: "ok 1".
create or replace function pg_temp.f_send(p_who text, p_item jsonb) returns text language sql as $$
  select (r->'done'->0->>1) || coalesce(' ' || (r->'done'->0->>3), '') from (select public.member_feed_send('t226-' || p_who, jsonb_build_array(p_item)) r) x $$;

-- ------------------------------------------------------------------ tables (1.1)
do $$
declare fails text := ''; t text; r text; c text;
begin
  foreach t in array array['gym_feed_gyms', 'gym_feed_people', 'gym_feed_posts', 'gym_feed_likes', 'gym_feed_blocks', 'gym_feed_stops', 'gym_feed_reports'] loop
    foreach r in array array['anon', 'authenticated'] loop
      foreach c in array array['select * from public.%I', 'insert into public.%I default values', 'delete from public.%I', 'truncate public.%I'] loop
        execute format('set local role %I', r);
        c := pg_temp.f_try(format(c, t));
        reset role;
        fails := fails || pg_temp.f_is('tables ' || r || ' ' || t, left(c, 17), 'permission denied');
      end loop;
      fails := fails || pg_temp.f_is('tables update ' || r || ' ' || t, has_any_column_privilege(r, 'public.' || t, 'update')::text, 'false');
    end loop;
    fails := fails || pg_temp.f_is('tables rls ' || t, (select relrowsecurity::text from pg_class where oid = ('public.' || t)::regclass), 'true');
  end loop;
  fails := fails || pg_temp.f_is('tables keep_rules', (select count(*)::text from public.keep_rules where table_name like 'gym\_feed\_%'), '7');
  fails := fails || pg_temp.f_is('tables inner functions closed', (select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname ~ '^_feed_' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), null);
  insert into t226 values (fails, 0);
exception when others then reset role; insert into t226 values (fails || ' TABLES STOPPED:' || sqlerrm, 0);
end $$;

-- ------------------------------------------------------------------ times and words (1.2)
do $$
declare fails text := ''; x record;
begin
  for x in select * from (values ('2026-12-28 08:59', '2026-12-28 10:00'), ('2026-12-28 09:00', '2026-12-28 10:00'), ('2026-12-28 09:01', '2026-12-28 15:00'),
      ('2026-12-28 14:01', '2026-12-28 22:00'), ('2026-12-28 21:00', '2026-12-28 22:00'), ('2026-12-28 21:01', '2026-12-29 10:00'), ('2026-12-28 23:50', '2026-12-29 10:00'),
      ('2026-12-29 00:10', '2026-12-29 10:00')) v(made, want) loop
    fails := fails || pg_temp.f_is('times ' || x.made, to_char(public._feed_show_at((x.made || ' Asia/Kolkata')::timestamptz) at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), x.want);
  end loop;
  for x in select unnest(array['Snatch', 'Butt kicks', 'Clean and jerk', 'Ass to grass squat', 'Killer legs', '5x5 100 120 140', '8x8 100 120 140', 'Hip thrust', 'Dead hang',
      'Dumbbell press', 'Leg day 3', 'पैर का दिन', 'Strength cum cardio', 'XXX legs', 'Asha R.', '']) as w loop
    fails := fails || pg_temp.f_is('words fine ' || x.w, public._feed_word_ok(x.w)::text, 'true');
  end loop;
  for x in select unnest(array['fuck this', 'Shit day', 'my BITCH', 'chutiya', 'Madarchod legs', 'gandu', 'चूतिया', 'रंडी', 'भड़वा', 'भडवा', 'fuuuuck', 'sh1t', '$hit', 'fuck1', 'fu' || chr(8203) || 'ck',
      'call 98765 43210', '+91 987-654-3210', '09876543210', '९८७६५४३२१०', 'wa.me/abc', 'www.abc.com', 'https://x', '@some_name']) as w loop
    fails := fails || pg_temp.f_is('words caught ' || x.w, public._feed_word_ok(x.w)::text, 'false');
  end loop;
  for x in select * from (values ('Evening workout', true), ('evening  Workout ☀', true), ('Late night workout', true), ('Morning', true), ('Good mornings', false), ('Evening push', false), ('Workout', false)) v(w, want) loop
    fails := fails || pg_temp.f_is('words time ' || x.w, public._feed_time_name(x.w)::text, x.want::text);
  end loop;
  insert into t226 values (fails, 0);
exception when others then insert into t226 values (fails || ' WORDS STOPPED:' || sqlerrm, 0);
end $$;

-- ------------------------------------------------------------------ the gym's list (1.3)
do $$
declare fails text := ''; g uuid; w uuid; a uuid; d text; n int; got text; got2 text; p uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T226 List', 'T226LS', 1) returning gym_id into g;
  w := pg_temp.f_person(g, 'l-w', 'Wasim Khan', '9829022601'); a := pg_temp.f_person(g, 'l-a', 'Asha Rao', '9829022602');
  perform pg_temp.f_on('l-w'); perform pg_temp.f_on('l-a');
  fails := fails || pg_temp.f_is('list running', pg_temp.f_sees(w, a), 'true');
  perform pg_temp.f_plan(g, 'l-a', jsonb_build_object('endsOn', pg_temp.f_day(15)));
  fails := fails || pg_temp.f_is('list 15 days', pg_temp.f_sees(w, a) || pg_temp.f_state('l-a'), 'trueon');
  perform pg_temp.f_plan(g, 'l-a', jsonb_build_object('endsOn', pg_temp.f_day(16)));
  fails := fails || pg_temp.f_is('list 16 days', pg_temp.f_sees(w, a) || pg_temp.f_state('l-a'), 'falseended');
  -- A pause moves the end day; it is the same without 0199.
  perform pg_temp.f_plan(g, 'l-a', jsonb_build_object('endsOn', pg_temp.f_day(-60)));
  got := pg_temp.f_sees(w, a);
  begin
    execute 'drop function if exists public._plan_pause(uuid, text)';
    perform pg_temp.f_plan(g, 'l-a', jsonb_build_object('endsOn', pg_temp.f_day(-61)));
    got2 := pg_temp.f_sees(w, a);
    raise exception 'back';
  exception when others then if sqlerrm <> 'back' then raise; end if;
  end;
  fails := fails || pg_temp.f_is('list paused', got || got2, 'truetrue');
  perform pg_temp.f_plan(g, 'l-a', '{"cancelled":true}');
  fails := fails || pg_temp.f_is('list cancelled', pg_temp.f_sees(w, a) || pg_temp.f_state('l-a'), 'falseno_plan');
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'membership', 'pl-new', jsonb_build_object('memberId', 'l-a', 'startsOn', pg_temp.f_day(0), 'endsOn', pg_temp.f_day(-30)), 1);
  fails := fails || pg_temp.f_is('list renewed', pg_temp.f_sees(w, a), 'true');
  delete from public.crm_records where gym_id = g and id = 'pl-new';
  fails := fails || pg_temp.f_is('list plan row gone', pg_temp.f_sees(w, a), 'false');
  got := pg_temp.f_try(format('select pg_temp.f_plan(%L, %L, %L)', g, 'l-a', '{"cancelled":false,"endsOn":"abc"}'));
  fails := fails || pg_temp.f_is('list broken day', got || pg_temp.f_sees(w, a), 'okfalse');
  perform pg_temp.f_plan(g, 'l-a', jsonb_build_object('endsOn', pg_temp.f_day(-30)));

  perform pg_temp.f_list(g, 'l-a', '{"archived":true}');
  fails := fails || pg_temp.f_is('list archived', pg_temp.f_sees(w, a) || (select on_list::text || (off_list_at is not null)::text from public.gym_feed_people where member_id = a), 'falsefalsetrue');
  fails := fails || pg_temp.f_is('list archived state', pg_temp.f_state('l-a'), 'not_on_list');
  perform pg_temp.f_list(g, 'l-a', '{"archived":false}');
  fails := fails || pg_temp.f_is('list put back', pg_temp.f_sees(w, a), 'true');
  update public.crm_records set deleted = true where gym_id = g and id = 'l-a';
  fails := fails || pg_temp.f_is('list deleted', pg_temp.f_sees(w, a), 'false');
  update public.crm_records set deleted = false where gym_id = g and id = 'l-a';
  fails := fails || pg_temp.f_is('list back again', pg_temp.f_sees(w, a), 'true');

  perform pg_temp.f_list(g, 'l-a', '{"fullName":"Asha Roy"}');
  got := (select name from public.gym_feed_people where member_id = a);
  perform pg_temp.f_list(g, 'l-a', '{"fullName":"Asha Shah"}');
  fails := fails || pg_temp.f_is('list name', got || '/' || (select name from public.gym_feed_people where member_id = a), 'Asha R./Asha S.');

  perform pg_temp.f_list(g, 'l-a', jsonb_build_object('dateOfBirth', to_char((now() at time zone 'Asia/Kolkata')::date - interval '17 years', 'YYYY-MM-DD')));
  fails := fails || pg_temp.f_is('list 17', pg_temp.f_sees(w, a) || pg_temp.f_state('l-a'), 'falseminor');
  perform pg_temp.f_list(g, 'l-a', jsonb_build_object('dateOfBirth', to_char((now() at time zone 'Asia/Kolkata')::date - interval '18 years', 'YYYY-MM-DD')));
  fails := fails || pg_temp.f_is('list 18 today', pg_temp.f_sees(w, a) || pg_temp.f_state('l-a'), 'trueon');

  -- A pass member has no end.
  p := pg_temp.f_person(g, 'l-p', 'Pia Das', '9829022603', null, null, '{"passCompany":"Fitpass"}');
  perform pg_temp.f_on('l-p');
  fails := fails || pg_temp.f_is('list pass', pg_temp.f_sees(w, p), 'true');
  -- A new entry of the desk with the same number: found at the next opening.
  update public.crm_records set deleted = true where gym_id = g and id = 'l-a';
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'member', 'l-a2', '{"fullName":"Asha Shah","phone":"9829022602"}', 1),
    (g, 'membership', 'pl-a2', jsonb_build_object('memberId', 'l-a2', 'startsOn', pg_temp.f_day(1), 'endsOn', pg_temp.f_day(-9)), 1);
  got := pg_temp.f_sees(w, a);
  fails := fails || pg_temp.f_is('list new entry', got || pg_temp.f_state('l-a') || pg_temp.f_sees(w, a), 'falseontrue');

  -- A fault made on purpose: the desk's save goes through, the person is closed, HQ counts it, the night opens it again.
  delete from public.server_faults;
  d := pg_get_functiondef('public._feed_refresh(uuid,text)'::regprocedure);
  execute 'create or replace function public._feed_refresh(p_gym uuid, p_roster text) returns void language plpgsql security definer set search_path = public as $x$ begin raise exception ''broken''; end $x$';
  got := pg_temp.f_try(format('select pg_temp.f_list(%L, %L, %L)', g, 'l-a2', '{"fullName":"Asha Sen"}'));
  fails := fails || pg_temp.f_is('list fault save', got || (select data->>'fullName' from public.crm_records where gym_id = g and id = 'l-a2'), 'okAsha Sen');
  fails := fails || pg_temp.f_is('list fault closed', (select on_list::text from public.gym_feed_people where member_id = a), 'false');
  fails := fails || pg_temp.f_is('list fault counted', (select string_agg(fn || ' ' || state, ',') from public.server_faults), '_feed_list_changed P0001');
  execute d;
  perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('list fault night', pg_temp.f_sees(w, a), 'true');

  -- The desk's save of somebody who does not share touches nothing; leaving takes everything.
  perform pg_temp.f_send('l-a', pg_temp.f_item('put', 'lw1', 0));
  update public.gym_members set left_at = now() where member_id = a;
  select count(*) into n from public.gym_feed_posts where member_id = a;
  fails := fails || pg_temp.f_is('list left', n || (select count(*) from public.gym_feed_people where member_id = a)::text, '00');
  fails := fails || pg_temp.f_is('list left key', pg_temp.f_try('select public.member_feed(''t226-l-a'')') || '/' || pg_temp.f_try('select public.member_feed(''nobody'')'), 'BAD_KEY/BAD_KEY');
  -- A gym with people who share can be deleted whole.
  fails := fails || pg_temp.f_is('list gym deleted', pg_temp.f_try(format('delete from public.gyms where gym_id = %L', g)), 'ok');
  insert into t226 values (fails, 0);
exception when others then insert into t226 values (fails || ' LIST STOPPED:' || sqlerrm, 0);
end $$;

-- ------------------------------------------------------------------ states and the switch (1.4)
do $$
declare fails text := ''; g uuid; g0 uuid; a uuid; b uuid; r jsonb; d text; jpg text := encode('\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8'), 'base64'); got text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T226 Switch', 'T226SW', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T226 No list', 'T226NL', 1) returning gym_id into g0;
  a := pg_temp.f_person(g, 's-a', 'Asha Rao', '9829022611'); b := pg_temp.f_person(g, 's-b', 'Bala Iyer', '9829022612');
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash) values
    (g0, 'Nila', '+919829022613', now(), public._hash_key('t226-s-none')),
    (g, 'Zoya', '+919829022614', now(), public._hash_key('t226-s-out'));
  perform pg_temp.f_person(g, 's-v', 'Vir Das', '9829022615'); update public.gym_members set phone_checked_at = null where key_hash = public._hash_key('t226-s-v');
  perform pg_temp.f_person(g, 's-n', 'Noor Ali', '9829022616', null, null);
  perform pg_temp.f_person(g, 's-l', 'Lata Pai', '9829022617', -3, -30);
  perform pg_temp.f_person(g, 's-e', 'Eva Paul', '9829022618', 90, 16);
  perform pg_temp.f_person(g, 's-s', 'Sam Roy', '9829022619');
  insert into public.gym_feed_stops(gym_id, roster_id, by_side, reason) values (g, 's-s', 'gym', 'test');
  perform pg_temp.f_person(g, 's-1', 'Ravi Jain', '9829022620'); perform pg_temp.f_person(g, 's-2', 'Rina Jain', '9829022620');
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash) values (g, 'Papa', '+919829022620', now(), public._hash_key('t226-s-x'));
  fails := fails || pg_temp.f_is('switch no list', public.member_feed('t226-s-none')::text, '{"gym": "T226 No list", "state": "no_list"}');
  fails := fails || pg_temp.f_is('switch not on list', pg_temp.f_state('s-out'), 'not_on_list');
  fails := fails || pg_temp.f_is('switch verify', public.member_feed('t226-s-v')::text, '{"gym": "T226 Switch", "state": "verify"}');
  fails := fails || pg_temp.f_is('switch verify on', pg_temp.f_try('select pg_temp.f_on(''s-v'')'), 'CLOSED');
  fails := fails || pg_temp.f_is('switch verify post', pg_temp.f_try('select pg_temp.f_send(''s-v'', pg_temp.f_item(''put'', ''x1'', 0))'), 'CLOSED');
  fails := fails || pg_temp.f_is('switch shared', pg_temp.f_state('s-x'), 'shared');
  fails := fails || pg_temp.f_is('switch shared but sure', pg_temp.f_state('s-2'), 'off');
  fails := fails || pg_temp.f_is('switch no plan', pg_temp.f_state('s-n') || pg_temp.f_state('s-l'), 'no_planno_plan');
  fails := fails || pg_temp.f_is('switch ended', pg_temp.f_state('s-e'), 'ended');
  fails := fails || pg_temp.f_is('switch stopped', pg_temp.f_state('s-s') || pg_temp.f_try('select pg_temp.f_on(''s-s'')'), 'stoppedCLOSED');
  -- The desk's yes for this phone's number counts as verified.
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone, status, decided_at, decided_by)
    select g, member_id, 's-v', '+919829022615', 'approved', now(), gen_random_uuid() from public.gym_members where key_hash = public._hash_key('t226-s-v');
  fails := fails || pg_temp.f_is('switch desk yes', pg_temp.f_state('s-v'), 'off');

  r := public.member_feed('t226-s-a');
  fails := fails || pg_temp.f_is('switch off answer', r::text, '{"gym": "T226 Switch", "name": "Asha R.", "count": 0, "state": "off", "branch": null}');
  fails := fails || pg_temp.f_is('switch no terms', pg_temp.f_try('select public.member_feed_on(''t226-s-a'', ''{}'')'), 'INVALID');
  fails := fails || pg_temp.f_is('switch png', pg_temp.f_try('select public.member_feed_on(''t226-s-a'', ''{"terms":"T1","photo":"iVBORw0KGgo="}'')'), 'PHOTO');
  fails := fails || pg_temp.f_is('switch big photo', pg_temp.f_try(format('select public.member_feed_on(''t226-s-a'', %L)',
    jsonb_build_object('terms', 'T1', 'photo', encode('\xffd8ff'::bytea || convert_to(repeat('x', 12286), 'UTF8'), 'base64')))), 'PHOTO');
  fails := fails || pg_temp.f_is('switch rude line', pg_temp.f_try('select public.member_feed_on(''t226-s-a'', ''{"terms":"T1","line":"fuck off"}'')') || pg_temp.f_state('s-a'), 'LINEoff');
  -- On, with a photo, a line and the workout of the preview (6 days old, before the switch).
  r := public.member_feed_on('t226-s-a', jsonb_build_object('terms', 'T1', 'photo', jpg, 'line', ' Legs first ', 'post', pg_temp.f_item('put', 'first', 6)));
  fails := fails || pg_temp.f_is('switch on', concat_ws('/', r->>'state', r->'me'->>'name', r->'me'->>'line', r->'me'->>'photoV', r->>'count', jsonb_array_length(r->'posts')), 'on/Asha R./Legs first/1/1/1');
  fails := fails || pg_temp.f_is('switch yes saved', (select terms_version || (on_at = now())::text from public.gym_feed_people where member_id = a), 'T1true');
  fails := fails || pg_temp.f_is('switch on twice', pg_temp.f_try('select pg_temp.f_on(''s-a'')'), 'CLOSED');
  fails := fails || pg_temp.f_is('switch count', public.member_feed('t226-s-b')->>'count', '1');
  -- The photo and the line go; the version moves so phones drop it.
  r := public.member_feed_me('t226-s-a', '{"photo":null,"line":"","likesPush":false}');
  fails := fails || pg_temp.f_is('switch me', concat_ws('/', coalesce(r->'me'->>'photoV', '-'), coalesce(r->'me'->>'line', '-'), r->'me'->>'likesPush') || (select (photo is null)::text || photo_v from public.gym_feed_people where member_id = a), '-/-/falsetrue2');
  fails := fails || pg_temp.f_is('switch me rude', pg_temp.f_try('select public.member_feed_me(''t226-s-a'', ''{"line":"98765 43210"}'')'), 'LINE');
  fails := fails || pg_temp.f_is('switch me closed', pg_temp.f_try('select public.member_feed_me(''t226-s-b'', ''{"line":"hi"}'')'), 'CLOSED');

  -- Off takes people, posts and likes and keeps blocks; twice is fine; on again shows no old post.
  perform pg_temp.f_on('s-b'); perform pg_temp.f_send('s-b', pg_temp.f_item('put', 'b1', 0));
  insert into public.gym_feed_likes(post_id, member_id) select post_id, a from public.gym_feed_posts where member_id = b;
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 's-a', g, 's-s');
  got := public.member_feed_off('t226-s-a')::text || public.member_feed_off('t226-s-a')::text;
  fails := fails || pg_temp.f_is('switch off twice', got, '{"off": true}{"off": true}');
  fails := fails || pg_temp.f_is('switch off took', concat_ws('/', (select count(*) from public.gym_feed_people where member_id = a), (select count(*) from public.gym_feed_posts where member_id = a),
    (select count(*) from public.gym_feed_likes where member_id = a), (select count(*) from public.gym_feed_blocks where by_gym = g)), '0/0/0/1');
  r := public.member_feed_on('t226-s-a', '{"terms":"T1"}');
  fails := fails || pg_temp.f_is('switch on again', (select count(*)::text from public.gym_feed_posts where member_id = a), '0');

  -- The gym's feed off, the feed off for all, the gym on hold: a word, and off and drop still work.
  insert into public.gym_feed_gyms(gym_id, off_by) values (g, 'Olga');
  fails := fails || pg_temp.f_is('switch gym off', public.member_feed('t226-s-a')::text, '{"gym": "T226 Switch", "state": "gym_off"}');
  delete from public.gym_feed_gyms where gym_id = g;
  d := pg_get_functiondef('public._feed_live()'::regprocedure);
  execute 'create or replace function public._feed_live() returns boolean language sql stable set search_path = public as ''select false''';
  fails := fails || pg_temp.f_is('switch all off', pg_temp.f_state('s-a') || pg_temp.f_state('s-v') || pg_temp.f_sees(a, b), 'gym_offgym_offfalse');
  fails := fails || pg_temp.f_is('switch all off, drop', pg_temp.f_send('s-b', pg_temp.f_item('drop', 'b1', 0)), 'ok');
  fails := fails || pg_temp.f_is('switch all off, off', public.member_feed_off('t226-s-b')::text, '{"off": true}');
  execute d;
  perform pg_temp.f_send('s-a', pg_temp.f_item('put', 'a9', 0));
  update public.gyms set status = 'suspended' where gym_id = g;
  fails := fails || pg_temp.f_is('switch hold', pg_temp.f_state('s-a') || pg_temp.f_try('select pg_temp.f_send(''s-a'', pg_temp.f_item(''put'', ''a8'', 0))'), 'holdCLOSED');
  fails := fails || pg_temp.f_is('switch hold keep', pg_temp.f_send('s-a', pg_temp.f_item('keep', 'a9', 0)), 'ok 2');
  fails := fails || pg_temp.f_is('switch hold off', public.member_feed_off('t226-s-a')::text, '{"off": true}');
  insert into t226 values (fails, 0);
exception when others then insert into t226 values (fails || ' SWITCH STOPPED:' || sqlerrm, 0);
end $$;

-- ------------------------------------------------------------------ posts (1.5)
do $$
declare fails text := ''; g uuid; a uuid; b uuid; r jsonb; s0 timestamptz; x record;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T226 Posts', 'T226PO', 1) returning gym_id into g;
  a := pg_temp.f_person(g, 'p-a', 'Asha Rao', '9829022631'); b := pg_temp.f_person(g, 'p-b', 'Bala Iyer', '9829022632');
  perform pg_temp.f_on('p-a'); perform pg_temp.f_on('p-b');
  update public.gym_feed_people set on_at = now() - interval '5 days' where member_id = a;
  fails := fails || pg_temp.f_is('posts put', pg_temp.f_send('p-a', pg_temp.f_item('put', 'w1', 0)), 'ok 1');
  update public.gym_feed_posts set show_at = now() + interval '1 hour', made_at = now() - interval '2 hours' where member_id = a returning show_at into s0;
  fails := fails || pg_temp.f_is('posts put again', pg_temp.f_send('p-a', pg_temp.f_item('put', 'w1', 0)), 'ok 1');
  fails := fails || pg_temp.f_is('posts put changed', pg_temp.f_send('p-a', pg_temp.f_item('put', 'w1', 0, '{"kg":5000.55}')), 'ok 2');
  fails := fails || pg_temp.f_is('posts edit', pg_temp.f_send('p-a', pg_temp.f_item('edit', 'w1', 3, '{"name":"Pull 1"}')), 'ok 3');
  fails := fails || pg_temp.f_is('posts one row', (select count(*) || '/' || max(name) || '/' || max(kg) || '/' || (max(show_at) = s0) || '/' || (max(day)::text = pg_temp.f_day(0))
    from public.gym_feed_posts where member_id = a), '1/Pull 1/4250.0/true/true');
  fails := fails || pg_temp.f_is('posts edit of none', pg_temp.f_send('p-a', pg_temp.f_item('edit', 'nope', 0)), 'none');
  -- Another member's workout id does not reach this post.
  fails := fails || pg_temp.f_is('posts other member', pg_temp.f_send('p-b', pg_temp.f_item('drop', 'w1', 0)) || (select count(*) from public.gym_feed_posts where member_id = a), 'none1');
  -- Keep: empty, no likes, no edit brings it back; show brings it back at its day with a new time.
  insert into public.gym_feed_likes(post_id, member_id) select post_id, b from public.gym_feed_posts where member_id = a;
  fails := fails || pg_temp.f_is('posts keep', pg_temp.f_send('p-a', pg_temp.f_item('keep', 'w1', 0)) || (select name || body || (select count(*) from public.gym_feed_likes where member_id = b) from public.gym_feed_posts where member_id = a), 'ok 40');
  fails := fails || pg_temp.f_is('posts edit after keep', pg_temp.f_send('p-a', pg_temp.f_item('edit', 'w1', 0)) || pg_temp.f_send('p-a', pg_temp.f_item('put', 'w1', 0)), 'kept 4kept 4');
  fails := fails || pg_temp.f_is('posts show', pg_temp.f_send('p-a', pg_temp.f_item('show', 'w1', 0)) || (select name || (kept_at is null)::text || (show_at = public._feed_show_at(now()))::text from public.gym_feed_posts where member_id = a), 'ok 5Push 1truetrue');
  fails := fails || pg_temp.f_is('posts keep first', pg_temp.f_send('p-a', pg_temp.f_item('keep', 'w0', 2)) || pg_temp.f_send('p-a', pg_temp.f_item('put', 'w0', 2)), 'ok 1kept 1');
  fails := fails || pg_temp.f_is('posts drop', pg_temp.f_send('p-a', pg_temp.f_item('drop', 'w0', 0)) || pg_temp.f_send('p-a', pg_temp.f_item('drop', 'w0', 0)), 'oknone');
  -- Days.
  fails := fails || pg_temp.f_is('posts later', pg_temp.f_send('p-a', pg_temp.f_item('put', 'd5', 5)), 'ok 1');
  fails := fails || pg_temp.f_is('posts before the switch', pg_temp.f_send('p-a', pg_temp.f_item('put', 'd6', 6)), 'old');
  update public.gym_feed_people set on_at = now() - interval '50 days' where member_id = a;
  fails := fails || pg_temp.f_is('posts 7 and 8 days', pg_temp.f_send('p-a', pg_temp.f_item('put', 'd7', 7)) || pg_temp.f_send('p-a', pg_temp.f_item('put', 'd8', 8)), 'ok 1old');
  fails := fails || pg_temp.f_is('posts tomorrow', pg_temp.f_send('p-a', pg_temp.f_item('put', 'd9', -1)), 'refused');
  perform pg_temp.f_send('p-a', pg_temp.f_item('put', 'm2', 0)); perform pg_temp.f_send('p-a', pg_temp.f_item('put', 'm3', 0));
  fails := fails || pg_temp.f_is('posts 4th of a day', pg_temp.f_send('p-a', pg_temp.f_item('put', 'm4', 0)), 'many');
  -- Numbers and text that cannot be.
  for x in select * from (values ('kg', '{"kg":60001}'), ('minutes', '{"min":1441}'), ('minus', '{"kg":-1}'), ('no number', '{"min":"52"}'), ('records', '{"rec":100}'), ('5 fields', E'{"ex":"Bench\\tb\\tw\\t10x5\\tx"}'),
      ('kind', E'{"ex":"Bench\\tb\\tz\\t10x5"}'), ('set', E'{"ex":"Bench\\tb\\tw\\t10x5;"}'), ('muscles', '{"mus":"chest"}'), ('muscle word', '{"mus":"fuck:1"}'), ('day', '{"day":"2026-02-31"}'), ('id', '{"id":"a b"}')) v(w, more) loop
    fails := fails || pg_temp.f_is('posts ' || x.w, pg_temp.f_send('p-a', pg_temp.f_item('put', 'bad', 1, x.more::jsonb)), 'refused');
  end loop;
  -- Names: a caught one, a time of day, an exercise with a key.
  perform pg_temp.f_send('p-a', pg_temp.f_item('put', 'n1', 1, jsonb_build_object('name', 'Shit day', 'ex', E'fucking press\tbench_press\tw\t10x5\nRow\t\tw\t10x5')));
  fails := fails || pg_temp.f_is('posts rude names', (select name || '|' || replace(replace(body, chr(9), ';'), chr(10), '|') from public.gym_feed_posts where workout_id = 'n1'), 'Workout|Exercise;bench_press;w;10x5|Row;;w;10x5');
  perform pg_temp.f_send('p-a', pg_temp.f_item('put', 'n2', 1, '{"name":"Evening workout"}'));
  fails := fails || pg_temp.f_is('posts time of day name', (select name from public.gym_feed_posts where workout_id = 'n2'), 'Workout');
  -- The plan is over: drop and keep are done, the rest is closed; in one call the rest has no line.
  perform pg_temp.f_plan(g, 'p-a', jsonb_build_object('endsOn', pg_temp.f_day(20)));
  fails := fails || pg_temp.f_is('posts over put', pg_temp.f_try('select pg_temp.f_send(''p-a'', pg_temp.f_item(''edit'', ''m2'', 0))'), 'CLOSED');
  r := public.member_feed_send('t226-p-a', jsonb_build_array(pg_temp.f_item('drop', 'm2', 0), pg_temp.f_item('put', 'zz', 0), pg_temp.f_item('keep', 'm3', 0)));
  fails := fails || pg_temp.f_is('posts over drop and keep', (select string_agg((e->>0) || (e->>1), ',') from jsonb_array_elements(r->'done') e), 'm2ok,m3ok');
  fails := fails || pg_temp.f_is('posts keep of a stranger', pg_temp.f_try('select public.member_feed_off(''t226-p-b'')') || pg_temp.f_send('p-b', pg_temp.f_item('keep', 'k1', 0)), 'oknone');
  fails := fails || pg_temp.f_is('posts wrong calls', pg_temp.f_try('select public.member_feed_send(''t226-p-a'', ''[]'')') || pg_temp.f_try('select public.member_feed_send(''t226-p-a'', ''[{"op":"x"}]'')') || pg_temp.f_try('select public.member_feed_send(''t226-p-a'', null)'), 'INVALIDINVALIDINVALID');
  insert into t226 values (fails, 0);
exception when others then insert into t226 values (fails || ' POSTS STOPPED:' || sqlerrm, 0);
end $$;

-- ------------------------------------------------------------------ reading (1.6)
do $$
declare fails text := ''; grp uuid; g uuid; g2 uuid; g3 uuid; a uuid; b uuid; c uuid; o uuid; k uuid; pb bigint; pa bigint; r jsonb; r2 jsonb; t text; i int; ord1 text; ids bigint[]; p1 bigint; jpg bytea := '\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T226 North', 'T226RA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T226 South', 'T226RB', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T226 Other', 'T226RC', 1) returning gym_id into g3;
  a := pg_temp.f_person(g, 'r-a', 'Asha Rao', '9829022641'); b := pg_temp.f_person(g, 'r-b', 'Asha Roy', '9829022642'); c := pg_temp.f_person(g2, 'r-c', 'Chitra Sen', '9829022643'); o := pg_temp.f_person(g3, 'r-o', 'Om Puri', '9829022644');
  perform pg_temp.f_on('r-a'); perform pg_temp.f_on('r-b'); perform pg_temp.f_on('r-c'); perform pg_temp.f_on('r-o');
  update public.gym_feed_people set photo = jpg, photo_v = 1, line = 'Slow and steady', on_at = now() - interval '89 days' where member_id = b;
  perform pg_temp.f_send('r-b', pg_temp.f_item('put', 'b1', 0)); perform pg_temp.f_send('r-c', pg_temp.f_item('put', 'c1', 0)); perform pg_temp.f_send('r-o', pg_temp.f_item('put', 'o1', 0));
  select person_id into pb from public.gym_feed_people where member_id = b; select person_id into pa from public.gym_feed_people where member_id = a;
  -- One minute before its time a post is not there; one minute after it is.
  update public.gym_feed_posts set show_at = now() + interval '1 minute' where workout_id = 'b1';
  fails := fails || pg_temp.f_is('read not yet', jsonb_array_length(public.member_feed('t226-r-a')->'list')::text, '0');
  update public.gym_feed_posts set show_at = now() - interval '1 minute' where workout_id in ('b1', 'c1', 'o1');
  r := public.member_feed('t226-r-a');
  fails := fails || pg_temp.f_is('read one branch', concat_ws('/', jsonb_array_length(r->'list'), r->>'branches', r->>'count', (r->'posts'->0->>'p' = pb::text)::text, coalesce(r->'people'->0->>2, '-'), r->'people'->0->>3), '1/1/2/true/-/1');
  fails := fails || pg_temp.f_is('read photo', r->'photos'->0->>2, replace(encode(jpg, 'base64'), chr(10), ''));
  fails := fails || pg_temp.f_is('read photo held', jsonb_array_length(public.member_feed('t226-r-a', jsonb_build_object('faces', jsonb_build_array(jsonb_build_array(pb, 1))))->'photos')::text, '0');
  -- Two branches of one business: both, with the branch; the other gym never.
  insert into public.gym_groups(name) values ('T226 Group') returning group_id into grp;
  update public.gyms set group_id = grp, branch_no = case when gym_id = g then 1 else 2 end where gym_id in (g, g2);
  r := public.member_feed('t226-r-a');
  fails := fails || pg_temp.f_is('read two branches', concat_ws('/', jsonb_array_length(r->'list'), r->>'branches', r->'me'->>'branch', (select string_agg(p->>2, ',' order by p->>2) from jsonb_array_elements(r->'people') p)), '2/2/T226 North/T226 North,T226 South');
  fails := fails || pg_temp.f_is('read other gym', (r::text like '%Om P.%')::text || (public.member_feed_person('t226-r-a', (select person_id from public.gym_feed_people where member_id = o))::text), 'false{"state": "closed"}');
  fails := fails || pg_temp.f_is('read unknown person', public.member_feed_person('t226-r-a', 12345)::text, '{"state": "closed"}');
  update public.gyms set group_id = null, branch_no = null where gym_id = g2;
  fails := fails || pg_temp.f_is('read branch gone', jsonb_array_length(public.member_feed('t226-r-a')->'list')::text, '1');

  -- What never shows.
  perform pg_temp.f_send('r-a', pg_temp.f_item('put', 'a1', 0));
  r := public.member_feed('t226-r-b'); r2 := public.member_feed_person('t226-r-b', pa); t := public.member_feed('t226-r-a')::text || public.member_feed_person('t226-r-a', pb)::text;
  fails := fails || pg_temp.f_is('read what never shows', (t ~ 'phone|made_at|show_at|roster|member_id|98290226' or t like '%' || b || '%' or t like '%' || a || '%' or t like '%' || g || '%')::text, 'false');
  fails := fails || pg_temp.f_is('read no hour of a mate', ((r::text || r2::text) ~ '[0-9]{2}:[0-9]{2}')::text, 'false');
  -- The own post is there at once, with its time; gym mates do not have it.
  select e into r2 from jsonb_array_elements(public.member_feed('t226-r-a')->'posts') e where e->>'p' = pa::text;
  fails := fails || pg_temp.f_is('read own', concat_ws('/', (r2->>'w' = to_char(public._feed_show_at(now()) at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI'))::text, r2->>'n', r2->>'m', r2->>'k', r2->>'r', r2->>'u', jsonb_array_length(r->'list')), 'true/Push 1/52/4250.0/2/chest:2,triceps:1/1');

  -- Likes: the own like stands in the list and first; who shares no more is not counted.
  select post_id into p1 from public.gym_feed_posts where workout_id = 'b1';
  insert into public.gym_feed_likes(post_id, member_id, at) values (p1, a, now() - interval '1 hour'), (p1, b, now()), (p1, c, now());
  select e into r2 from jsonb_array_elements(public.member_feed('t226-r-a')->'list') e where e->>0 = p1::text;
  fails := fails || pg_temp.f_is('read likes', (r2->>2) || (r2->3)::text, '2' || jsonb_build_array(pa, pb)::text);
  -- 60 people like it: the reader is among the 50 names, the number is whole.
  for i in 1 .. 60 loop
    k := pg_temp.f_person(g, 'k-' || i, 'Kin ' || i, '98291' || to_char(i, 'FM00000'));
    perform pg_temp.f_on('k-' || i);
    insert into public.gym_feed_likes(post_id, member_id, at) values (p1, k, now() + make_interval(secs => i));
  end loop;
  update public.gym_feed_people set asked_n = 0 where member_id in (a, b);
  select e into r2 from jsonb_array_elements(public.member_feed('t226-r-a')->'list') e where e->>0 = p1::text;
  fails := fails || pg_temp.f_is('read 62 likes', concat_ws('/', r2->>2, jsonb_array_length(r2->3), (r2->3->0 = to_jsonb(pa))::text), '62/50/true');

  -- 20 posts of one day: neither the ids nor the order follow the time they were made.
  for i in 1 .. 20 loop
    insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, made_at, show_at) select g, member_id, 'o' || i, pg_temp.f_day(3)::date, now() - make_interval(hours => 70 - i), now() - interval '40 hours'
      from public.gym_feed_people where roster_id = 'k-' || i;
  end loop;
  select string_agg(workout_id, ',' order by made_at), array_agg(post_id order by made_at) into ord1, ids from public.gym_feed_posts where workout_id ~ '^o[0-9]+$' and gym_id = g;
  select string_agg(q.workout_id, ',' order by x.n) into t from jsonb_array_elements(public.member_feed('t226-r-a')->'list') with ordinality x(e, n) join public.gym_feed_posts q on q.post_id = (x.e->>0)::bigint where q.workout_id ~ '^o[0-9]+$';
  fails := fails || pg_temp.f_is('read random order', concat_ws('/', cardinality(string_to_array(t, ',')), (t = ord1)::text, (select (array_agg(z order by z) = ids)::text from unnest(ids) z), (select (array_agg(z order by z desc) = ids)::text from unnest(ids) z)), '20/false/false/false');
  delete from public.gym_feed_posts where workout_id ~ '^o[0-9]+$' and gym_id = g;

  -- A person with 60 posts in 12 weeks: 60 entries, 40 posts, then the other 20. 84 to 90 days old: a post, no bar.
  delete from public.gym_feed_posts where gym_id = g;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, name, show_at) select g, b, 'y' || n, pg_temp.f_day(n)::date, 30 + n, 'Day ' || n, now() - interval '1 day' from generate_series(1, 60) n;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, show_at) select g, b, 'y' || n, pg_temp.f_day(n)::date, 1, now() from unnest(array[85, 90, 91]) n;
  r := public.member_feed_person('t226-r-a', pb);
  fails := fails || pg_temp.f_is('read profile', concat_ws('/', r->>'state', r->'person'->>'name', r->'person'->>'line', (r->'person'->>'since' = pg_temp.f_day(89))::text, r->'person'->>'photoV', jsonb_array_length(r->'weeks'), jsonb_array_length(r->'list'), jsonb_array_length(r->'posts'), r->>'more'), 'on/Asha R./Slow and steady/true/1/60/40/40/true');
  fails := fails || pg_temp.f_is('read profile minutes', (select sum((x->>1)::int)::text from jsonb_array_elements(r->'weeks') x), (60 * 30 + 1830)::text);
  r2 := public.member_feed_person('t226-r-a', pb, jsonb_build_object('before', jsonb_build_array(r->'posts'->39->>'day', r->'posts'->39->'id')));
  fails := fails || pg_temp.f_is('read older', concat_ws('/', jsonb_array_length(r2->'list'), r2->'posts'->0->>'n', r2->>'more', (r2 ? 'weeks')::text), '21/Day 41/false/false');
  -- The phone that holds all 40 gets the list and no text; a changed post comes again.
  r2 := public.member_feed('t226-r-a', jsonb_build_object('posts', (select jsonb_agg(jsonb_build_array(e->0, e->1)) from jsonb_array_elements(public.member_feed('t226-r-a')->'list') e)));
  fails := fails || pg_temp.f_is('read holds all', concat_ws('/', jsonb_array_length(r2->'list'), jsonb_array_length(r2->'posts')), '40/0');
  -- Hidden by the member, by reports, removed: gone. Put back: at its old place.
  update public.gym_feed_posts set removed_at = now() where workout_id = 'y2'; update public.gym_feed_posts set hidden_at = now() where workout_id = 'y3';
  perform pg_temp.f_send('r-b', pg_temp.f_item('keep', 'y1', 1));
  r := public.member_feed_person('t226-r-a', pb);
  fails := fails || pg_temp.f_is('read hidden', concat_ws('/', r->'posts'->0->>'n', jsonb_array_length(r->'weeks')), 'Day 4/57');
  update public.gym_feed_posts set removed_at = null where workout_id = 'y2';
  fails := fails || pg_temp.f_is('read put back', public.member_feed('t226-r-a')->'posts'->0->>'n', 'Day 2');
  -- A post that the reader reported is gone for the reader only; the rule for one post says the same.
  select post_id into p1 from public.gym_feed_posts where workout_id = 'y2';
  insert into public.gym_feed_reports(gym_id, kind, post_id, target_roster, reporter_ref, reason) values (g, 'post', p1, 'r-b', g || ':r-a', 'rude');
  fails := fails || pg_temp.f_is('read reported', concat_ws('/', public.member_feed('t226-r-a')->'posts'->0->>'n', public.member_feed('t226-k-1')->'posts'->0->>'n',
    (select public._feed_sees_post(p, p1)::text from public.gym_feed_people p where p.member_id = a), (select public._feed_sees_post(p, p1)::text from public.gym_feed_people p where p.roster_id = 'k-1')), 'Day 4/Day 2/false/true');
  -- The older page gives no line about seen likes, the first page does; the notice comes one time.
  update public.gym_feed_people set notice = '[{"k":"removed","by":"gym","name":"Day 9","day":"2026-12-01"}]', likes_seen_at = now() - interval '1 day' where member_id = a;
  fails := fails || pg_temp.f_is('read notice', concat_ws('/', public.member_feed('t226-r-a')->'notice'->0->>'k', public.member_feed('t226-r-a')->'notice', (select (likes_seen_at = now())::text from public.gym_feed_people where member_id = a)), 'removed/[]/true');

  -- A block, in both directions, by entry and by number. An old screen says "closed".
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 'r-b', g, 'r-a');
  fails := fails || pg_temp.f_is('read block', pg_temp.f_sees(a, b) || pg_temp.f_sees(b, a) || (public.member_feed_person('t226-r-a', pb)::text), 'falsefalse{"state": "closed"}');
  update public.gym_feed_blocks set by_gym = g3, by_roster = 'else', by_phone = '9829022642', of_gym = g3, of_roster = 'else2', of_phone = '9829022641' where by_gym = g;
  fails := fails || pg_temp.f_is('read block by number', pg_temp.f_sees(a, b) || pg_temp.f_sees(b, a), 'falsefalse');
  delete from public.gym_feed_blocks where by_gym = g3;
  -- Watching without sharing.
  perform public.member_feed_off('t226-r-c');
  fails := fails || pg_temp.f_is('read only watching', pg_temp.f_try(format('select public.member_feed_person(''t226-r-c'', %s)', pb)) || (select string_agg(x, ',' order by x) from jsonb_object_keys(public.member_feed('t226-r-c')) x), 'CLOSEDbranch,count,gym,name,state');
  fails := fails || pg_temp.f_is('read owner key', pg_temp.f_try('select public.member_feed(null)') || pg_temp.f_try('select public.member_feed_person(''x'', 1)'), 'BAD_KEYBAD_KEY');
  fails := fails || pg_temp.f_is('read wrong asks', pg_temp.f_try('select public.member_feed(''t226-r-a'', ''[]'')') || pg_temp.f_try('select public.member_feed(''t226-r-a'', ''{"before":["x",1]}'')') || pg_temp.f_try('select public.member_feed(''t226-r-a'', ''{"posts":[["1;",1]]}'')'), 'INVALIDINVALIDINVALID');
  -- 60 reads in 10 minutes.
  update public.gym_feed_people set asked_from = null, asked_n = 0 where member_id = a;
  for i in 1 .. 60 loop t := pg_temp.f_try('select public.member_feed_person(''t226-r-a'', 1)'); end loop;
  fails := fails || pg_temp.f_is('read limit', t || pg_temp.f_try('select public.member_feed(''t226-r-a'')'), 'okSLOW_DOWN');
  update public.gym_feed_people set asked_from = now() - interval '11 minutes' where member_id = a;
  fails := fails || pg_temp.f_is('read limit over', pg_temp.f_try('select public.member_feed(''t226-r-a'')'), 'ok');
  -- 91 days: the nightly job deletes the post with its likes.
  update public.gym_feed_posts set made_at = now() - interval '91 days' where workout_id = 'y60';
  perform public.hq_keep_rules_run(now());
  fails := fails || pg_temp.f_is('read 90 days', (select count(*)::text from public.gym_feed_posts where workout_id = 'y60'), '0');
  insert into t226 values (fails, 0);
exception when others then insert into t226 values (fails || ' READ STOPPED:' || sqlerrm, 0);
end $$;

-- [1.7 to 1.12: the next blocks go here: likes, safety, team, deletes, challenge, speed]

do $$
declare f text; n text := current_setting('t226.n', true);
begin
  select string_agg(fails, '') into f from t226;
  if (select count(*) from t226) <> 6 then raise exception 'RESULT FAIL: % blocks ran, 6 are expected', (select count(*) from t226); end if;
  if f = '' then raise exception 'RESULT PASS (% checks)', n; else raise exception 'RESULT FAIL:%', f; end if;
end $$;
