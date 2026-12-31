-- 0239 (the Gym feed with its ranking, tasks 1.1 to 1.12). Runs in CI after every migration; it ALWAYS ends in an error, so nothing stays:
-- "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back". Each block catches its own error, so one run shows all faults.
begin;
create temp table t239(fails text, checks int) on commit drop;
create or replace function pg_temp.f_is(p_label text, p_got text, p_want text) returns text language plpgsql as $$
begin
  perform set_config('t239.n', (coalesce(nullif(current_setting('t239.n', true), ''), '0')::int + 1)::text, false);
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
    values (p_gym, p_name, '+91' || p_phone, '+91' || p_phone, now(), public._hash_key('t239-' || p_id), p_id) returning member_id into id;
  return id;
end $$;
create or replace function pg_temp.f_on(p_id text) returns text language sql as $$
  select public.member_feed_on('t239-' || p_id, '{"terms":"T1"}')->>'state' $$;
create or replace function pg_temp.f_state(p_id text) returns text language sql as $$
  select public.member_feed('t239-' || p_id)->>'state' $$;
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
  select (r->'done'->0->>1) || coalesce(' ' || (r->'done'->0->>3), '') from (select public.member_feed_send('t239-' || p_who, jsonb_build_object('items', jsonb_build_array(p_item))) r) x $$;

-- ------------------------------------------------------------------ tables (1.1)
do $$
declare fails text := ''; fails_at text; t text; r text; c text;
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
  insert into t239 values (fails, 0);
exception when others then reset role; get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' TABLES STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ times and words (1.2)
do $$
declare fails text := ''; fails_at text; x record;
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
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' WORDS STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ the gym's list (1.3)
do $$
declare fails text := ''; fails_at text; g uuid; w uuid; a uuid; d text; n int; got text; got2 text; p uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 List', 'T239LS', 1) returning gym_id into g;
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
  fails := fails || pg_temp.f_is('list left key', pg_temp.f_try('select public.member_feed(''t239-l-a'')') || '/' || pg_temp.f_try('select public.member_feed(''nobody'')'), 'BAD_KEY/BAD_KEY');
  -- A gym with people who share can be deleted whole.
  fails := fails || pg_temp.f_is('list gym deleted', pg_temp.f_try(format('delete from public.gyms where gym_id = %L', g)), 'ok');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' LIST STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ states and the switch (1.4)
do $$
declare fails text := ''; fails_at text; g uuid; g0 uuid; a uuid; b uuid; r jsonb; d text; jpg text := encode('\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8'), 'base64'); got text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 Switch', 'T239SW', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 No list', 'T239NL', 1) returning gym_id into g0;
  a := pg_temp.f_person(g, 's-a', 'Asha Rao', '9829022611'); b := pg_temp.f_person(g, 's-b', 'Bala Iyer', '9829022612');
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash) values
    (g0, 'Nila', '+919829022613', now(), public._hash_key('t239-s-none')),
    (g, 'Zoya', '+919829022614', now(), public._hash_key('t239-s-out'));
  perform pg_temp.f_person(g, 's-v', 'Vir Das', '9829022615'); update public.gym_members set phone_checked_at = null where key_hash = public._hash_key('t239-s-v');
  perform pg_temp.f_person(g, 's-n', 'Noor Ali', '9829022616', null, null);
  perform pg_temp.f_person(g, 's-l', 'Lata Pai', '9829022617', -3, -30);
  perform pg_temp.f_person(g, 's-e', 'Eva Paul', '9829022618', 90, 16);
  perform pg_temp.f_person(g, 's-s', 'Sam Roy', '9829022619');
  insert into public.gym_feed_stops(gym_id, roster_id, by_side, reason) values (g, 's-s', 'gym', 'test');
  perform pg_temp.f_person(g, 's-1', 'Ravi Jain', '9829022620'); perform pg_temp.f_person(g, 's-2', 'Rina Jain', '9829022620');
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash) values (g, 'Papa', '+919829022620', now(), public._hash_key('t239-s-x'));
  fails := fails || pg_temp.f_is('switch no list', public.member_feed('t239-s-none')::text, '{"gym": "T239 No list", "state": "no_list"}');
  fails := fails || pg_temp.f_is('switch not on list', pg_temp.f_state('s-out'), 'not_on_list');
  fails := fails || pg_temp.f_is('switch verify', public.member_feed('t239-s-v')::text, '{"gym": "T239 Switch", "state": "verify"}');
  fails := fails || pg_temp.f_is('switch verify on', pg_temp.f_try('select pg_temp.f_on(''s-v'')'), 'CLOSED');
  fails := fails || pg_temp.f_is('switch verify post', pg_temp.f_try('select pg_temp.f_send(''s-v'', pg_temp.f_item(''put'', ''x1'', 0))'), 'CLOSED');
  fails := fails || pg_temp.f_is('switch shared', pg_temp.f_state('s-x'), 'shared');
  fails := fails || pg_temp.f_is('switch shared but sure', pg_temp.f_state('s-2'), 'off');
  fails := fails || pg_temp.f_is('switch no plan', pg_temp.f_state('s-n') || pg_temp.f_state('s-l'), 'no_planno_plan');
  fails := fails || pg_temp.f_is('switch ended', pg_temp.f_state('s-e'), 'ended');
  fails := fails || pg_temp.f_is('switch stopped', pg_temp.f_state('s-s') || pg_temp.f_try('select pg_temp.f_on(''s-s'')'), 'stoppedCLOSED');
  -- The desk's yes for this phone's number counts as verified.
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone, status, decided_at, decided_by)
    select g, member_id, 's-v', '+919829022615', 'approved', now(), gen_random_uuid() from public.gym_members where key_hash = public._hash_key('t239-s-v');
  fails := fails || pg_temp.f_is('switch desk yes', pg_temp.f_state('s-v'), 'off');

  r := public.member_feed('t239-s-a');
  fails := fails || pg_temp.f_is('switch off answer', r::text, '{"gym": "T239 Switch", "name": "Asha R.", "count": 0, "state": "off", "branch": null}');
  fails := fails || pg_temp.f_is('switch no terms', pg_temp.f_try('select public.member_feed_on(''t239-s-a'', ''{}'')'), 'INVALID');
  fails := fails || pg_temp.f_is('switch png', pg_temp.f_try('select public.member_feed_on(''t239-s-a'', ''{"terms":"T1","photo":"iVBORw0KGgo="}'')'), 'PHOTO');
  fails := fails || pg_temp.f_is('switch big photo', pg_temp.f_try(format('select public.member_feed_on(''t239-s-a'', %L)',
    jsonb_build_object('terms', 'T1', 'photo', encode('\xffd8ff'::bytea || convert_to(repeat('x', 12286), 'UTF8'), 'base64')))), 'PHOTO');
  fails := fails || pg_temp.f_is('switch rude line', pg_temp.f_try('select public.member_feed_on(''t239-s-a'', ''{"terms":"T1","line":"fuck off"}'')') || pg_temp.f_state('s-a'), 'LINEoff');
  fails := fails || pg_temp.f_is('switch long line', pg_temp.f_try(format('select public.member_feed_on(''t239-s-a'', %L)', jsonb_build_object('terms', 'T1', 'line', repeat('ab ', 50) || 'a'))), 'LINE');
  -- On, with a photo, a line and the workout of the preview (6 days old, before the switch).
  r := public.member_feed_on('t239-s-a', jsonb_build_object('terms', 'T1', 'photo', jpg, 'line', ' Legs first ', 'post', pg_temp.f_item('put', 'first', 6)));
  fails := fails || pg_temp.f_is('switch on', concat_ws('/', r->>'state', r->'me'->>'name', r->'me'->>'line', r->'me'->>'photoV', r->>'count', jsonb_array_length(r->'posts')), 'on/Asha R./Legs first/1/1/1');
  fails := fails || pg_temp.f_is('switch yes saved', (select terms_version || (on_at = now())::text from public.gym_feed_people where member_id = a), 'T1true');
  fails := fails || pg_temp.f_is('switch on twice', pg_temp.f_try('select pg_temp.f_on(''s-a'')'), 'CLOSED');
  fails := fails || pg_temp.f_is('switch count', public.member_feed('t239-s-b')->>'count', '1');
  -- The photo and the line go; the version moves so phones drop it.
  r := public.member_feed_me('t239-s-a', '{"photo":null,"line":"","likesPush":false}');
  fails := fails || pg_temp.f_is('switch me', concat_ws('/', coalesce(r->'me'->>'photoV', '-'), coalesce(r->'me'->>'line', '-'), r->'me'->>'likesPush') || (select (photo is null)::text || photo_v from public.gym_feed_people where member_id = a), '-/-/falsetrue2');
  fails := fails || pg_temp.f_is('switch me rude', pg_temp.f_try('select public.member_feed_me(''t239-s-a'', ''{"line":"98765 43210"}'')'), 'LINE');
  fails := fails || pg_temp.f_is('switch me closed', pg_temp.f_try('select public.member_feed_me(''t239-s-b'', ''{"line":"hi"}'')'), 'CLOSED');

  -- Off takes people, posts and likes and keeps blocks; twice is fine; on again shows no old post.
  perform pg_temp.f_on('s-b'); perform pg_temp.f_send('s-b', pg_temp.f_item('put', 'b1', 0));
  insert into public.gym_feed_likes(post_id, member_id) select post_id, a from public.gym_feed_posts where member_id = b;
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 's-a', g, 's-s');
  got := public.member_feed_off('t239-s-a')::text || public.member_feed_off('t239-s-a')::text;
  fails := fails || pg_temp.f_is('switch off twice', got, '{"off": true}{"off": true}');
  fails := fails || pg_temp.f_is('switch off took', concat_ws('/', (select count(*) from public.gym_feed_people where member_id = a), (select count(*) from public.gym_feed_posts where member_id = a),
    (select count(*) from public.gym_feed_likes where member_id = a), (select count(*) from public.gym_feed_blocks where by_gym = g)), '0/0/0/1');
  r := public.member_feed_on('t239-s-a', '{"terms":"T1"}');
  fails := fails || pg_temp.f_is('switch on again', (select count(*)::text from public.gym_feed_posts where member_id = a), '0');

  -- The gym's feed off, the feed off for all, the gym on hold: a word, and off and drop still work.
  insert into public.gym_feed_gyms(gym_id, off_by) values (g, 'Olga');
  fails := fails || pg_temp.f_is('switch gym off', public.member_feed('t239-s-a')::text, '{"gym": "T239 Switch", "state": "gym_off"}');
  delete from public.gym_feed_gyms where gym_id = g;
  d := pg_get_functiondef('public._feed_live()'::regprocedure);
  execute 'create or replace function public._feed_live() returns boolean language sql stable set search_path = public as ''select false''';
  fails := fails || pg_temp.f_is('switch all off', pg_temp.f_state('s-a') || pg_temp.f_state('s-v') || pg_temp.f_sees(a, b), 'gym_offgym_offfalse');
  fails := fails || pg_temp.f_is('switch all off, drop', pg_temp.f_send('s-b', pg_temp.f_item('drop', 'b1', 0)), 'ok');
  fails := fails || pg_temp.f_is('switch all off, off', public.member_feed_off('t239-s-b')::text, '{"off": true}');
  execute d;
  perform pg_temp.f_send('s-a', pg_temp.f_item('put', 'a9', 0));
  perform set_config('forgeai.hq', 'on', true); update public.gyms set status = 'suspended' where gym_id = g; perform set_config('forgeai.hq', 'off', true);
  fails := fails || pg_temp.f_is('switch hold', pg_temp.f_state('s-a') || pg_temp.f_try('select pg_temp.f_send(''s-a'', pg_temp.f_item(''put'', ''a8'', 0))'), 'holdCLOSED');
  fails := fails || pg_temp.f_is('switch hold keep', pg_temp.f_send('s-a', pg_temp.f_item('keep', 'a9', 0)), 'ok 2');
  fails := fails || pg_temp.f_is('switch hold off', public.member_feed_off('t239-s-a')::text, '{"off": true}');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' SWITCH STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ posts (1.5)
do $$
declare fails text := ''; fails_at text; g uuid; a uuid; b uuid; r jsonb; s0 timestamptz; x record; got text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 Posts', 'T239PO', 1) returning gym_id into g;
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
  -- The answer and the row in two steps: one statement would read the row as it was before the call.
  got := pg_temp.f_send('p-a', pg_temp.f_item('keep', 'w1', 0));
  fails := fails || pg_temp.f_is('posts keep', got || (select name || body || (select count(*) from public.gym_feed_likes where member_id = b) from public.gym_feed_posts where member_id = a), 'ok 40');
  fails := fails || pg_temp.f_is('posts edit after keep', pg_temp.f_send('p-a', pg_temp.f_item('edit', 'w1', 0)) || pg_temp.f_send('p-a', pg_temp.f_item('put', 'w1', 0)), 'kept 4kept 4');
  got := pg_temp.f_send('p-a', pg_temp.f_item('show', 'w1', 0));
  fails := fails || pg_temp.f_is('posts show', got || (select name || (kept_at is null)::text || (show_at = public._feed_show_at(now()))::text from public.gym_feed_posts where member_id = a), 'ok 5Push 1truetrue');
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
  r := public.member_feed_send('t239-p-a', jsonb_build_object('items', jsonb_build_array(pg_temp.f_item('drop', 'm2', 0), pg_temp.f_item('put', 'zz', 0), pg_temp.f_item('keep', 'm3', 0))));
  fails := fails || pg_temp.f_is('posts over drop and keep', (select string_agg((e->>0) || (e->>1), ',') from jsonb_array_elements(r->'done') e), 'm2ok,m3ok');
  fails := fails || pg_temp.f_is('posts keep of a stranger', pg_temp.f_try('select public.member_feed_off(''t239-p-b'')') || pg_temp.f_send('p-b', pg_temp.f_item('keep', 'k1', 0)), 'oknone');
  fails := fails || pg_temp.f_is('posts wrong calls', pg_temp.f_try('select public.member_feed_send(''t239-p-a'', ''[]'')') || pg_temp.f_try('select public.member_feed_send(''t239-p-a'', ''{"items":[{"op":"x"}]}'')') || pg_temp.f_try('select public.member_feed_send(''t239-p-a'', null)'), 'INVALIDINVALIDINVALID');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' POSTS STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ reading (1.6)
do $$
declare fails text := ''; fails_at text; grp uuid; g uuid; g2 uuid; g3 uuid; a uuid; b uuid; c uuid; o uuid; k uuid; pb bigint; pa bigint; r jsonb; r2 jsonb; t text; i int; ord1 text; ids bigint[]; p1 bigint; jpg bytea := '\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 North', 'T239RA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 South', 'T239RB', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Other', 'T239RC', 1) returning gym_id into g3;
  a := pg_temp.f_person(g, 'r-a', 'Asha Rao', '9829022641'); b := pg_temp.f_person(g, 'r-b', 'Asha Roy', '9829022642'); c := pg_temp.f_person(g2, 'r-c', 'Chitra Sen', '9829022643'); o := pg_temp.f_person(g3, 'r-o', 'Om Puri', '9829022644');
  perform pg_temp.f_on('r-a'); perform pg_temp.f_on('r-b'); perform pg_temp.f_on('r-c'); perform pg_temp.f_on('r-o');
  update public.gym_feed_people set photo = jpg, photo_v = 1, line = 'Slow and steady', on_at = now() - interval '89 days' where member_id = b;
  perform pg_temp.f_send('r-b', pg_temp.f_item('put', 'b1', 0)); perform pg_temp.f_send('r-c', pg_temp.f_item('put', 'c1', 0)); perform pg_temp.f_send('r-o', pg_temp.f_item('put', 'o1', 0));
  select person_id into pb from public.gym_feed_people where member_id = b; select person_id into pa from public.gym_feed_people where member_id = a;
  -- One minute before its time a post is not there; one minute after it is.
  update public.gym_feed_posts set show_at = now() + interval '1 minute' where workout_id = 'b1';
  fails := fails || pg_temp.f_is('read not yet', jsonb_array_length(public.member_feed('t239-r-a')->'list')::text, '0');
  update public.gym_feed_posts set show_at = now() - interval '1 minute' where workout_id in ('b1', 'c1', 'o1');
  r := public.member_feed('t239-r-a');
  fails := fails || pg_temp.f_is('read one branch', concat_ws('/', jsonb_array_length(r->'list'), r->>'branches', r->>'count', (r->'posts'->0->>'p' = pb::text)::text, coalesce(r->'people'->0->>2, '-'), r->'people'->0->>3), '1/1/2/true/-/1');
  fails := fails || pg_temp.f_is('read photo', r->'photos'->0->>2, replace(encode(jpg, 'base64'), chr(10), ''));
  fails := fails || pg_temp.f_is('read photo held', jsonb_array_length(public.member_feed('t239-r-a', jsonb_build_object('faces', jsonb_build_array(jsonb_build_array(pb, 1))))->'photos')::text, '0');
  -- Two branches of one business: both, with the branch; the other gym never.
  insert into public.gym_groups(name) values ('T239 Group') returning group_id into grp;
  update public.gyms set group_id = grp, branch_no = case when gym_id = g then 1 else 2 end where gym_id in (g, g2);
  r := public.member_feed('t239-r-a');
  fails := fails || pg_temp.f_is('read two branches', concat_ws('/', jsonb_array_length(r->'list'), r->>'branches', r->'me'->>'branch', (select string_agg(p->>2, ',' order by p->>2) from jsonb_array_elements(r->'people') p)), '2/2/T239 North/T239 North,T239 South');
  fails := fails || pg_temp.f_is('read other gym', (r::text like '%Om P.%')::text || (public.member_feed_person('t239-r-a', (select person_id from public.gym_feed_people where member_id = o))::text), 'false{"state": "closed"}');
  fails := fails || pg_temp.f_is('read unknown person', public.member_feed_person('t239-r-a', 12345)::text, '{"state": "closed"}');
  update public.gyms set group_id = null, branch_no = null where gym_id = g2;
  fails := fails || pg_temp.f_is('read branch gone', jsonb_array_length(public.member_feed('t239-r-a')->'list')::text, '1');

  -- What never shows.
  perform pg_temp.f_send('r-a', pg_temp.f_item('put', 'a1', 0));
  r := public.member_feed('t239-r-b'); r2 := public.member_feed_person('t239-r-b', pa); t := public.member_feed('t239-r-a')::text || public.member_feed_person('t239-r-a', pb)::text;
  fails := fails || pg_temp.f_is('read what never shows', (t ~ 'phone|made_at|show_at|roster|member_id|98290226' or t like '%' || b || '%' or t like '%' || a || '%' or t like '%' || g || '%')::text, 'false');
  fails := fails || pg_temp.f_is('read no hour of a mate', (((r - 'now')::text || (r2 - 'now')::text) ~ '[0-9]{2}:[0-9]{2}')::text, 'false');
  fails := fails || pg_temp.f_is('read clock', concat_ws('/', (r->>'now' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$')::text, (r2 ? 'now')::text, jsonb_array_length(r->'people'->0)), 'true/true/4');
  -- The own post is there at once, with its time; gym mates do not have it.
  select e into r2 from jsonb_array_elements(public.member_feed('t239-r-a')->'posts') e where e->>'p' = pa::text;
  fails := fails || pg_temp.f_is('read own', concat_ws('/', (r2->>'w' = to_char(public._feed_show_at(now()) at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI'))::text, r2->>'n', r2->>'m', r2->>'k', r2->>'r', r2->>'u', jsonb_array_length(r->'list')), 'true/Push 1/52/4250.0/2/chest:2,triceps:1/1');

  -- Likes: the own like stands in the list and first; who shares no more is not counted.
  select post_id into p1 from public.gym_feed_posts where workout_id = 'b1';
  insert into public.gym_feed_likes(post_id, member_id, at) values (p1, a, now() - interval '1 hour'), (p1, b, now()), (p1, c, now());
  select e into r2 from jsonb_array_elements(public.member_feed('t239-r-a')->'list') e where e->>0 = p1::text;
  fails := fails || pg_temp.f_is('read likes', (r2->>2) || (r2->3)::text, '2' || jsonb_build_array(pa, pb)::text);
  -- 60 people like it: the reader is among the 50 names, the number is whole.
  for i in 1 .. 60 loop
    k := pg_temp.f_person(g, 'k-' || i, 'Kin ' || i, '98291' || to_char(i, 'FM00000'));
    perform pg_temp.f_on('k-' || i);
    insert into public.gym_feed_likes(post_id, member_id, at) values (p1, k, now() + make_interval(secs => i));
  end loop;
  update public.gym_feed_people set asked_n = 0 where member_id in (a, b);
  select e into r2 from jsonb_array_elements(public.member_feed('t239-r-a')->'list') e where e->>0 = p1::text;
  fails := fails || pg_temp.f_is('read 62 likes', concat_ws('/', r2->>2, jsonb_array_length(r2->3), (r2->3->0 = to_jsonb(pa))::text), '62/50/true');

  -- 20 posts of one day: neither the ids nor the order follow the time they were made.
  for i in 1 .. 20 loop
    insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, made_at, show_at) select g, member_id, 'o' || i, pg_temp.f_day(3)::date, now() - make_interval(hours => 70 - i), now() - interval '40 hours'
      from public.gym_feed_people where roster_id = 'k-' || i;
  end loop;
  select string_agg(workout_id, ',' order by made_at), array_agg(post_id order by made_at) into ord1, ids from public.gym_feed_posts where workout_id ~ '^o[0-9]+$' and gym_id = g;
  select string_agg(q.workout_id, ',' order by x.n) into t from jsonb_array_elements(public.member_feed('t239-r-a')->'list') with ordinality x(e, n) join public.gym_feed_posts q on q.post_id = (x.e->>0)::bigint where q.workout_id ~ '^o[0-9]+$';
  fails := fails || pg_temp.f_is('read random order', concat_ws('/', cardinality(string_to_array(t, ',')), (t = ord1)::text, (select (array_agg(z order by z) = ids)::text from unnest(ids) z), (select (array_agg(z order by z desc) = ids)::text from unnest(ids) z)), '20/false/false/false');
  delete from public.gym_feed_posts where workout_id ~ '^o[0-9]+$' and gym_id = g;

  -- A person with 60 posts in 12 weeks: 60 entries, 40 posts, then the other 20. 84 to 90 days old: a post, no bar.
  delete from public.gym_feed_posts where gym_id = g;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, name, show_at) select g, b, 'y' || n, pg_temp.f_day(n)::date, 30 + n, 'Day ' || n, now() - interval '1 day' from generate_series(1, 60) n;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, show_at) select g, b, 'y' || n, pg_temp.f_day(n)::date, 1, now() from unnest(array[85, 90, 91]) n;
  r := public.member_feed_person('t239-r-a', pb);
  fails := fails || pg_temp.f_is('read profile', concat_ws('/', r->>'state', r->'person'->>'name', r->'person'->>'line', (r->'person' ? 'since')::text, r->'person'->>'photoV', (select sum((x->>1)::int) from jsonb_array_elements(r->'months') x), jsonb_array_length(r->'list'), jsonb_array_length(r->'posts'), r->>'more'), 'on/Asha R./Slow and steady/false/1/61/40/40/true');
  fails := fails || pg_temp.f_is('read profile months', (r->'months')::text, (select jsonb_agg(jsonb_build_array(mon, n) order by mon desc)::text
    from (select to_char(day, 'YYYY-MM') as mon, count(*) as n from public.gym_feed_posts where gym_id = g and day > public._feed_today() - 90 group by 1) x));
  r2 := public.member_feed_person('t239-r-a', pb, jsonb_build_object('before', jsonb_build_array(r->'posts'->39->>'day', r->'posts'->39->'id')));
  fails := fails || pg_temp.f_is('read older', concat_ws('/', jsonb_array_length(r2->'list'), r2->'posts'->0->>'n', r2->>'more', (r2 ? 'months' or r2 ? 'sum')::text), '21/Day 41/false/false');
  -- The phone that holds all 40 gets the list and no text; a changed post comes again.
  r2 := public.member_feed('t239-r-a', jsonb_build_object('posts', (select jsonb_agg(jsonb_build_array(e->0, e->1)) from jsonb_array_elements(public.member_feed('t239-r-a')->'list') e)));
  fails := fails || pg_temp.f_is('read holds all', concat_ws('/', jsonb_array_length(r2->'list'), jsonb_array_length(r2->'posts')), '40/0');
  -- Hidden by the member, by reports, removed: gone. Put back: at its old place.
  update public.gym_feed_posts set removed_at = now() where workout_id = 'y2'; update public.gym_feed_posts set hidden_at = now() where workout_id = 'y3';
  perform pg_temp.f_send('r-b', pg_temp.f_item('keep', 'y1', 1));
  r := public.member_feed_person('t239-r-a', pb);
  fails := fails || pg_temp.f_is('read hidden', concat_ws('/', r->'posts'->0->>'n', (select sum((x->>1)::int) from jsonb_array_elements(r->'months') x)), 'Day 4/58');
  update public.gym_feed_posts set removed_at = null where workout_id = 'y2';
  fails := fails || pg_temp.f_is('read put back', public.member_feed('t239-r-a')->'posts'->0->>'n', 'Day 2');
  -- A post that the reader reported is gone for the reader only; the rule for one post says the same.
  select post_id into p1 from public.gym_feed_posts where workout_id = 'y2';
  insert into public.gym_feed_reports(gym_id, kind, post_id, target_roster, reporter_ref, reason) values (g, 'post', p1, 'r-b', g || ':r-a', 'rude');
  fails := fails || pg_temp.f_is('read reported', concat_ws('/', public.member_feed('t239-r-a')->'posts'->0->>'n', public.member_feed('t239-k-1')->'posts'->0->>'n',
    (select public._feed_sees_post(p, p1)::text from public.gym_feed_people p where p.member_id = a), (select public._feed_sees_post(p, p1)::text from public.gym_feed_people p where p.roster_id = 'k-1')), 'Day 4/Day 2/false/true');
  -- The older page gives no line about seen likes, the first page does; the notice comes one time.
  update public.gym_feed_people set notice = '[{"k":"removed","by":"gym","name":"Day 9","day":"2026-12-01"}]', likes_seen_at = now() - interval '1 day' where member_id = a;
  t := concat_ws('/', public.member_feed('t239-r-a')->'notice'->0->>'k', public.member_feed('t239-r-a')->'notice');
  fails := fails || pg_temp.f_is('read notice', concat_ws('/', t, (select (likes_seen_at = now())::text from public.gym_feed_people where member_id = a)), 'removed/[]/true');

  -- A block, in both directions, by entry and by number. An old screen says "closed".
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 'r-b', g, 'r-a');
  fails := fails || pg_temp.f_is('read block', pg_temp.f_sees(a, b) || pg_temp.f_sees(b, a) || (public.member_feed_person('t239-r-a', pb)::text), 'falsefalse{"state": "closed"}');
  update public.gym_feed_blocks set by_gym = g3, by_roster = 'else', by_phone = '9829022642', of_gym = g3, of_roster = 'else2', of_phone = '9829022641' where by_gym = g;
  fails := fails || pg_temp.f_is('read block by number', pg_temp.f_sees(a, b) || pg_temp.f_sees(b, a), 'falsefalse');
  delete from public.gym_feed_blocks where by_gym = g3;
  -- Watching without sharing.
  perform public.member_feed_off('t239-r-c');
  fails := fails || pg_temp.f_is('read only watching', pg_temp.f_try(format('select public.member_feed_person(''t239-r-c'', %s)', pb)) || (select string_agg(x, ',' order by x) from jsonb_object_keys(public.member_feed('t239-r-c')) x), 'CLOSEDbranch,count,gym,name,state');
  fails := fails || pg_temp.f_is('read owner key', pg_temp.f_try('select public.member_feed(null)') || pg_temp.f_try('select public.member_feed_person(''x'', 1)'), 'BAD_KEYBAD_KEY');
  fails := fails || pg_temp.f_is('read wrong asks', pg_temp.f_try('select public.member_feed(''t239-r-a'', ''[]'')') || pg_temp.f_try('select public.member_feed(''t239-r-a'', ''{"before":["x",1]}'')') || pg_temp.f_try('select public.member_feed(''t239-r-a'', ''{"posts":[["1;",1]]}'')') || pg_temp.f_try('select public.member_feed(''t239-r-a'', ''{"mine":1}'')'), 'INVALIDINVALIDINVALIDINVALID');
  -- 60 reads in 10 minutes.
  update public.gym_feed_people set asked_from = null, asked_n = 0 where member_id = a;
  for i in 1 .. 60 loop t := pg_temp.f_try('select public.member_feed_person(''t239-r-a'', 1)'); end loop;
  fails := fails || pg_temp.f_is('read limit', t || pg_temp.f_try('select public.member_feed(''t239-r-a'')'), 'okSLOW_DOWN');
  update public.gym_feed_people set asked_from = now() - interval '11 minutes' where member_id = a;
  fails := fails || pg_temp.f_is('read limit over', pg_temp.f_try('select public.member_feed(''t239-r-a'')'), 'ok');
  -- 91 days: the nightly job deletes the post with its likes.
  update public.gym_feed_posts set made_at = now() - interval '91 days' where workout_id = 'y60';
  perform public.hq_keep_rules_run(now());
  fails := fails || pg_temp.f_is('read 90 days', (select count(*)::text from public.gym_feed_posts where workout_id = 'y60'), '0');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' READ STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ helpers of the next blocks
-- A post that gym mates see by now; the answer is its id.
create or replace function pg_temp.f_post(p_who text, p_id text, p_back int default 0, p_more jsonb default '{}') returns bigint language plpgsql as $$
declare r jsonb;
begin
  r := public.member_feed_send('t239-' || p_who, jsonb_build_object('items', jsonb_build_array(pg_temp.f_item('put', p_id, p_back, p_more))));
  update public.gym_feed_posts set show_at = now() - interval '1 minute' where post_id = (r->'done'->0->>2)::bigint;
  return (r->'done'->0->>2)::bigint;
end $$;
create or replace function pg_temp.f_like(p_who text, p_post bigint, p_yes boolean default true) returns text language sql as $$
  select public.member_feed_like('t239-' || p_who, jsonb_build_array(jsonb_build_array(p_post, p_yes)))->>'gone' $$;
-- The line of the waiting pop-up, or "-".
create or replace function pg_temp.f_note(p_member uuid) returns text language sql as $$
  select coalesce((select string_agg(line, '|') from public.member_push_notes where member_id = p_member and kind = 'feed_like' and done_at is null), '-') $$;
create or replace function pg_temp.f_person_id(p_member uuid) returns bigint language sql as $$ select person_id from public.gym_feed_people where member_id = p_member $$;
create or replace function pg_temp.f_report(p_who text, p_what text, p_id bigint, p_why text default 'rude') returns text language sql as $$
  select public.member_feed_report('t239-' || p_who, jsonb_build_object(p_what, p_id, 'reason', p_why))::text $$;
-- Does this member have the post in the feed?
create or replace function pg_temp.f_has(p_member uuid, p_post bigint) returns text language sql as $$
  select exists (select 1 from public.gym_feed_people me, lateral public._feed_page(me, null, null, null, 200) q where me.member_id = p_member and q.post_id = p_post)::text $$;
create or replace function pg_temp.f_staff(p_gym uuid, p_name text, p_phone text, p_role text, p_key text, p_trainer boolean default false) returns uuid language plpgsql as $$
declare id uuid;
begin
  insert into public.gym_staff(gym_id, name, phone, role) values (p_gym, p_name, p_phone, p_role) returning staff_id into id;
  insert into public.gym_sessions(staff_id, key_hash) values (id, public._hash_key(p_key));
  if p_trainer then insert into public.gym_trainers(staff_id, gym_id) values (id, p_gym); end if;
  return id;
end $$;
create or replace function pg_temp.f_hold(p_gym uuid, p_status text) returns void language plpgsql as $$
begin
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = p_status where gym_id = p_gym;
  perform set_config('forgeai.hq', 'off', true);
end $$;
-- people/posts/likes/blocks/stops/reports/gyms of one gym
create or replace function pg_temp.f_counts(p_gym uuid) returns text language sql as $$
  select concat_ws('/', (select count(*) from public.gym_feed_people where gym_id = p_gym), (select count(*) from public.gym_feed_posts where gym_id = p_gym),
    (select count(*) from public.gym_feed_likes l join public.gym_feed_posts q on q.post_id = l.post_id where q.gym_id = p_gym),
    (select count(*) from public.gym_feed_blocks where by_gym = p_gym or of_gym = p_gym), (select count(*) from public.gym_feed_stops where gym_id = p_gym),
    (select count(*) from public.gym_feed_reports where gym_id = p_gym), (select count(*) from public.gym_feed_gyms where gym_id = p_gym)) $$;

-- ------------------------------------------------------------------ likes and the pop-up (1.7)
do $$
declare fails text := ''; fails_at text; g uuid; g3 uuid; a uuid; b uuid; c uuid; d uuid; p bigint; p2 bigint; po bigint; x record; got text; n int;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 Likes', 'T239LK', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Likes other', 'T239LO', 1) returning gym_id into g3;
  a := pg_temp.f_person(g, 'k-a', 'Asha Rao', '9829022651'); b := pg_temp.f_person(g, 'k-b', 'Bala Iyer', '9829022652');
  c := pg_temp.f_person(g, 'k-c', 'Chitra Sen', '9829022653'); d := pg_temp.f_person(g, 'k-d', 'Deepa Nair', '9829022654'); perform pg_temp.f_person(g3, 'k-o', 'Om Puri', '9829022655');
  perform pg_temp.f_on('k-a'); perform pg_temp.f_on('k-b'); perform pg_temp.f_on('k-c'); perform pg_temp.f_on('k-d'); perform pg_temp.f_on('k-o');
  update public.gym_feed_people set likes_seen_at = now() - interval '1 day' where member_id = a;
  p := pg_temp.f_post('k-a', 'l1'); p2 := pg_temp.f_post('k-a', 'l2'); po := pg_temp.f_post('k-o', 'l3');
  for x in select * from (values ('2026-12-28 10:00', '2026-12-28 19:00'), ('2026-12-28 18:59', '2026-12-28 19:00'), ('2026-12-28 19:00', '2026-12-29 19:00'),
      ('2026-12-28 19:30', '2026-12-29 19:00'), ('2026-12-28 00:10', '2026-12-28 19:00')) v(made, want) loop
    fails := fails || pg_temp.f_is('likes hour ' || x.made, to_char(public._feed_note_at((x.made || ' Asia/Kolkata')::timestamptz) at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), x.want);
  end loop;
  got := pg_temp.f_like('k-b', p) || pg_temp.f_like('k-b', p);
  fails := fails || pg_temp.f_is('likes twice', got || (select count(*) from public.gym_feed_likes where post_id = p), '[][]1');
  fails := fails || pg_temp.f_is('likes note', (select concat_ws('|', count(*), max(line), max(route), bool_and(created_at = public._feed_note_at(now()))::text, bool_and(ref_id = a)::text) from public.member_push_notes where member_id = a),
    '1|Bala I. liked your workout|/shop/feed|true|true');
  perform pg_temp.f_like('k-c', p2); perform pg_temp.f_like('k-d', p);
  update public.gym_feed_likes set at = now() - case member_id when b then interval '1 minute' when c then interval '2 minutes' else interval '3 minutes' end where post_id in (p, p2);
  perform public._feed_like_note(a);
  fails := fails || pg_temp.f_is('likes three', pg_temp.f_note(a), 'Bala I. and 2 others liked your workout');
  perform pg_temp.f_like('k-d', p, false);
  fails := fails || pg_temp.f_is('likes two', pg_temp.f_note(a), 'Bala I. and Chitra S. liked your workout');
  -- The liker switches off: the number, the name and the line go.
  perform public.member_feed_off('t239-k-b');
  fails := fails || pg_temp.f_is('likes liker off', pg_temp.f_note(a) || (select count(*) from public.gym_feed_likes where post_id = p), 'Chitra S. liked your workout0');
  got := pg_temp.f_like('k-c', p2, false);
  fails := fails || pg_temp.f_is('likes all back', got || pg_temp.f_note(a), '[]-');
  -- Read in the feed: no pop-up, also not after the next call.
  perform pg_temp.f_like('k-c', p2); got := pg_temp.f_note(a); perform pg_temp.f_state('k-a'); got := got || '/' || pg_temp.f_note(a); perform public._feed_like_note(a);
  fails := fails || pg_temp.f_is('likes read', got || '/' || pg_temp.f_note(a), 'Chitra S. liked your workout/-/-');
  -- The switch "Likes in the Gym feed".
  update public.gym_feed_people set likes_seen_at = now() - interval '1 day' where member_id = a;
  perform public._feed_like_note(a); got := pg_temp.f_note(a);
  perform public.member_feed_me('t239-k-a', '{"likesPush":false}'); got := got || '/' || pg_temp.f_note(a);
  perform pg_temp.f_like('k-d', p); got := got || '/' || pg_temp.f_note(a);
  fails := fails || pg_temp.f_is('likes switch', got, 'Chitra S. liked your workout/-/-');
  perform public.member_feed_me('t239-k-a', '{"likesPush":true}');
  -- What a pop-up has told is not told again; only the new like is in the next one.
  update public.member_push_notes set created_at = now() - interval '1 hour', done_at = now() - interval '1 hour', why_done = 'sent', tag = 'feed_like:told:' || a where member_id = a;
  update public.gym_feed_likes set at = now() - interval '2 hours' where post_id in (p, p2);
  perform public._feed_like_note(a); got := pg_temp.f_note(a);
  perform pg_temp.f_like('k-d', p2);
  fails := fails || pg_temp.f_is('likes told', got || '/' || pg_temp.f_note(a), '-/Deepa N. liked your workout');
  -- What cannot be liked: the own post, another gym, no such post, not shown yet, hidden, removed, kept.
  fails := fails || pg_temp.f_is('likes own', pg_temp.f_like('k-a', p), '[' || p || ']');
  fails := fails || pg_temp.f_is('likes strange', pg_temp.f_like('k-c', po) || pg_temp.f_like('k-c', 12345), '[' || po || '][12345]');
  delete from public.gym_feed_likes where member_id = c;
  update public.gym_feed_posts set show_at = now() + interval '1 minute' where post_id = p; got := pg_temp.f_like('k-c', p);
  update public.gym_feed_posts set show_at = now() - interval '1 minute', hidden_at = now() where post_id = p; got := got || pg_temp.f_like('k-c', p);
  update public.gym_feed_posts set hidden_at = null, removed_at = now() where post_id = p; got := got || pg_temp.f_like('k-c', p);
  update public.gym_feed_posts set removed_at = null where post_id = p; perform pg_temp.f_send('k-a', pg_temp.f_item('keep', 'l1', 0)); got := got || pg_temp.f_like('k-c', p);
  fails := fails || pg_temp.f_is('likes gone', replace(got, p::text, 'p') || (select count(*) from public.gym_feed_likes where member_id = c), '[p][p][p][p]0');
  fails := fails || pg_temp.f_is('likes closed', pg_temp.f_try(format('select pg_temp.f_like(''k-b'', %s)', p2)), 'CLOSED');
  fails := fails || pg_temp.f_is('likes wrong calls', pg_temp.f_try('select public.member_feed_like(''t239-k-c'', ''[]'')') || pg_temp.f_try('select public.member_feed_like(''t239-k-c'', ''[[1,"x"]]'')')
    || pg_temp.f_try('select public.member_feed_like(''t239-k-c'', ''[{"a":1}]'')') || pg_temp.f_try('select public.member_feed_like(''nobody'', ''[[1,true]]'')'), 'INVALIDINVALIDINVALIDBAD_KEY');
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, show_at) select g, a, 'many' || i, pg_temp.f_day(2)::date, now() from generate_series(1, 300) i;
  insert into public.gym_feed_likes(post_id, member_id) select post_id, c from public.gym_feed_posts where workout_id like 'many%' and member_id = a;
  fails := fails || pg_temp.f_is('likes too many', pg_temp.f_try(format('select pg_temp.f_like(''k-c'', %s)', p2)), 'SLOW_DOWN');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' LIKES STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ report and block (1.8)
do $$
declare fails text := ''; fails_at text; grp uuid; g uuid; g2 uuid; g3 uuid; a uuid; b uuid; c uuid; d uuid; e uuid; s uuid; o uuid; h uuid; b2 uuid; b3 uuid; tr uuid; dk uuid; ow uuid;
  p bigint; po bigint; pb bigint; r public.gym_feed_reports; al public.gym_alerts; got text; j jsonb; jpg bytea := '\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8');
begin
  insert into public.gym_groups(name) values ('T239 Safe') returning group_id into grp;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Safe', 'T239SA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Safe two', 'T239SB', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Safe other', 'T239SC', 1) returning gym_id into g3;
  update public.gyms set group_id = grp, branch_no = case when gym_id = g then 1 else 2 end where gym_id in (g, g2);
  a := pg_temp.f_person(g, 'f-a', 'Asha Rao', '9829022661'); b := pg_temp.f_person(g, 'f-b', 'Bala Iyer', '9829022662'); c := pg_temp.f_person(g, 'f-c', 'Chitra Sen', '9829022663');
  d := pg_temp.f_person(g, 'f-d', 'Deepa Nair', '9829022664'); e := pg_temp.f_person(g2, 'f-e', 'Esha Pal', '9829022665'); s := pg_temp.f_person(g, 'f-s', 'Sam Trainer', '9829022666');
  o := pg_temp.f_person(g3, 'f-o', 'Om Puri', '9829022667'); h := pg_temp.f_person(g, 'f-h', 'Hari Om', '9829022668');
  perform pg_temp.f_on('f-a'); perform pg_temp.f_on('f-b'); perform pg_temp.f_on('f-c'); perform pg_temp.f_on('f-d'); perform pg_temp.f_on('f-e'); perform pg_temp.f_on('f-s'); perform pg_temp.f_on('f-o'); perform pg_temp.f_on('f-h');
  ow := pg_temp.f_staff(g, 'Olga Owner', '9829022691', 'owner', 't239-f-own'); dk := pg_temp.f_staff(g, 'Dinesh Desk', '9829022692', 'staff', 't239-f-desk');
  tr := pg_temp.f_staff(g, 'Sam Trainer', '9829022666', 'staff', 't239-f-train', true);
  p := pg_temp.f_post('f-b', 'r1'); po := pg_temp.f_post('f-o', 'r2');
  update public.gym_feed_people set photo = jpg, photo_v = 1, line = 'Slow and steady' where member_id in (b, s);

  -- A report hides the post for the one who reported, and for nobody else.
  got := pg_temp.f_report('f-a', 'post', p);
  fails := fails || pg_temp.f_is('safety report', got || pg_temp.f_has(a, p) || pg_temp.f_has(c, p), '{"saved": true}falsetrue');
  select * into r from public.gym_feed_reports where post_id = p;
  fails := fails || pg_temp.f_is('safety report row', concat_ws('/', r.gym_id = g, r.target_roster, r.reporter_ref = g || ':f-a', r.only_hq, r.copy->>'name', r.copy->>'workout', r.copy->'ex', r.copy_photo is null), 't/f-b/t/f/Bala I./Push 1/["My plank"]/t');
  select * into al from public.gym_alerts where kind = 'feed_report' and ref_id = r.report_id::text;
  fails := fails || pg_temp.f_is('safety bell', concat_ws('/', al.gym_id = g, al.line, al.route, al.audience, al.urgent, public._alert_needs(al.kind, al.route)), 't/A member reported a post in the Gym feed//feed/all/t/action');
  fails := fails || pg_temp.f_is('safety bell who', concat_ws('/', public._alert_visible(public._alert_viewer(g, ow), al), public._alert_visible(public._alert_viewer(g, null), al), public._alert_visible(public._alert_viewer(g, dk), al), public._alert_visible(public._alert_viewer(g, tr), al)), 't/t/t/f');
  got := pg_temp.f_report('f-a', 'post', p);
  fails := fails || pg_temp.f_is('safety same again', got || (select count(*) from public.gym_feed_reports where post_id = p) || pg_temp.f_has(c, p), '{"already": true}1true');
  -- The second person: hidden from all.
  got := pg_temp.f_report('f-c', 'post', p);
  fails := fails || pg_temp.f_is('safety two', got || pg_temp.f_has(d, p) || pg_temp.f_has(e, p), '{"saved": true}falsefalse');
  fails := fails || pg_temp.f_is('safety silent', (public.member_feed('t239-f-b')::text ~* 'report|hidden|blocked|Asha')::text, 'false');
  -- "Keep it": back for all but the two; both bells done; two new reports on the same text hide nothing.
  got := public.owner_feed_report('t239-f-desk', r.report_id, false)->'report'->>'decision';
  fails := fails || pg_temp.f_is('safety kept', concat_ws('/', got, pg_temp.f_has(d, p), pg_temp.f_has(a, p), (select count(*) from public.gym_alerts where gym_id = g and kind = 'feed_report' and handled_at is null),
    (select string_agg(decision || decided_by || decided_name, ',') from public.gym_feed_reports where post_id = p)), 'kept/true/false/0/keptgymDinesh Desk,keptgymDinesh Desk');
  got := pg_temp.f_report('f-d', 'post', p) || pg_temp.f_report('f-e', 'post', p);
  fails := fails || pg_temp.f_is('safety after kept', got || pg_temp.f_has(h, p) || jsonb_array_length(public.owner_feed('t239-f-own')->'reports'), '{"saved": true}{"saved": true}true2');
  -- The text is another one now: the next report counts with the open ones.
  perform pg_temp.f_send('f-b', pg_temp.f_item('edit', 'r1', 0, '{"name":"Push 2"}')); got := pg_temp.f_report('f-h', 'post', p);
  fails := fails || pg_temp.f_is('safety after edit', got || (select (hidden_at is not null)::text from public.gym_feed_posts where post_id = p), '{"saved": true}true');
  -- A person: the copy of that moment. About the gym's own team: only HQ.
  got := pg_temp.f_report('f-a', 'person', pg_temp.f_person_id(b), 'photo');
  select * into r from public.gym_feed_reports where kind = 'person' and target_member = b;
  fails := fails || pg_temp.f_is('safety person', concat_ws('/', got, r.copy->>'name', r.copy->>'line', r.copy_photo = jpg, r.only_hq), '{"saved": true}/Bala I./Slow and steady/t/f');
  got := pg_temp.f_report('f-a', 'person', pg_temp.f_person_id(s));
  select * into r from public.gym_feed_reports where kind = 'person' and target_member = s;
  j := public.owner_feed('t239-f-own');
  fails := fails || pg_temp.f_is('safety team', concat_ws('/', got, r.only_hq, (select count(*) from public.gym_alerts where kind = 'feed_report' and ref_id = r.report_id::text), (select count(*) from jsonb_array_elements(j->'reports') x where x->>'roster' = 'f-s'),
    public.owner_feed_report('t239-f-own', r.report_id, true)), '{"saved": true}/t/0/0/{"report": null}');
  -- Strangers: the same answer as for an id that does not exist, and no row.
  got := pg_temp.f_report('f-a', 'post', po) || pg_temp.f_report('f-a', 'person', pg_temp.f_person_id(o)) || pg_temp.f_report('f-a', 'post', 12345) || public.member_feed_block('t239-f-a', pg_temp.f_person_id(o)) || public.member_feed_block('t239-f-a', 12345);
  fails := fails || pg_temp.f_is('safety stranger', replace(got, '{"gone": true}', 'g') || (select count(*) from public.gym_feed_reports where gym_id = g3) || (select count(*) from public.gym_feed_blocks where of_gym = g3), 'ggggg00');
  fails := fails || pg_temp.f_is('safety wrong calls', pg_temp.f_try('select public.member_feed_report(''t239-f-a'', ''{"post":1}'')') || pg_temp.f_try('select public.member_feed_report(''t239-f-a'', ''{"post":1,"person":1,"reason":"rude"}'')')
    || pg_temp.f_try('select public.member_feed_report(''t239-f-a'', null)') || pg_temp.f_try('select public.member_feed_report(''nobody'', ''{"post":1,"reason":"rude"}'')'), 'INVALIDINVALIDINVALIDBAD_KEY');
  -- The 11th of a day.
  insert into public.gym_feed_reports(gym_id, kind, target_roster, reporter_ref, reporter, reason) select g, 'person', 'x' || i, g || ':f-c', c, 'other' from generate_series(1, 9) i;
  fails := fails || pg_temp.f_is('safety 11th', pg_temp.f_report('f-c', 'person', pg_temp.f_person_id(d)) || (select count(*) from public.gym_feed_reports where target_roster = 'f-d'), '{"already": true}0');

  -- Block: in both directions, in the likes too, without a word.
  pb := pg_temp.f_post('f-d', 'r5'); perform pg_temp.f_like('f-b', pb); perform pg_temp.f_like('f-c', pb);
  got := public.member_feed_block('t239-f-a', pg_temp.f_person_id(b))->'blocked'->0->>1;
  select x into j from jsonb_array_elements(public.member_feed('t239-f-a')->'list') x where x->>0 = pb::text;
  fails := fails || pg_temp.f_is('safety block', concat_ws('/', got, pg_temp.f_sees(a, b), pg_temp.f_sees(b, a), j->>2, pg_temp.f_sees(c, b)), 'Bala I./false/false/1/true');
  fails := fails || pg_temp.f_is('safety block again', jsonb_array_length(public.member_feed_block('t239-f-a', pg_temp.f_person_id(b))->'blocked')::text, '1');
  fails := fails || pg_temp.f_is('safety block silent', public.member_feed_person('t239-f-b', pg_temp.f_person_id(a))::text || public.member_feed_unblock('t239-f-b')::text, '{"state": "closed"}{"blocked": []}');
  -- The blocked person leaves and joins again; joins the other branch; gets a new entry with the same number.
  update public.gym_members set left_at = now() where member_id = b;
  insert into public.gym_members(gym_id, name, phone, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Bala', '+919829022662', '+919829022662', now(), public._hash_key('t239-f-b2'), 'f-b') returning member_id into b2;
  perform pg_temp.f_on('f-b2');
  b3 := pg_temp.f_person(g2, 'f-b3', 'Bala Iyer', '9829022662'); perform pg_temp.f_on('f-b3');
  got := pg_temp.f_sees(a, b2) || pg_temp.f_sees(b2, a) || pg_temp.f_sees(a, b3) || pg_temp.f_sees(c, b3);
  fails := fails || pg_temp.f_is('safety block stays', got, 'falsefalsefalsetrue');
  -- Back: only by the one who blocked, and never for a number that is not proven.
  update public.gym_members set phone_checked_at = null where member_id = a;
  got := public.member_feed_unblock('t239-f-a')::text; update public.gym_members set phone_checked_at = now() where member_id = a;
  fails := fails || pg_temp.f_is('safety unblock unproven', got, '{"blocked": []}');
  j := public.member_feed_unblock('t239-f-a'); got := public.member_feed_unblock('t239-f-c', (j->'blocked'->0->>0)::bigint)::text || pg_temp.f_sees(a, b2);
  got := got || public.member_feed_unblock('t239-f-a', (j->'blocked'->0->>0)::bigint)::text;
  fails := fails || pg_temp.f_is('safety unblock', got || pg_temp.f_sees(a, b2) || pg_temp.f_sees(b2, a) || pg_temp.f_sees(a, b3), '{"blocked": []}false{"blocked": []}truetruetrue');
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) select g, 'f-a', g, 'x' || i from generate_series(1, 100) i;
  fails := fails || pg_temp.f_is('safety full', pg_temp.f_try(format('select public.member_feed_block(''t239-f-a'', %s)', pg_temp.f_person_id(c))), 'FULL');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' SAFETY STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ the gym's team and HQ (1.9)
do $$
declare fails text := ''; fails_at text; grp uuid; g uuid; g2 uuid; g3 uuid; a uuid; a2 uuid; b uuid; c uuid; d uuid; pa bigint; pa2 bigint; pb bigint; pc bigint; rid bigint; r jsonb; j jsonb; got text; i int; k text;
  jpg bytea := '\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8');
begin
  insert into public.gym_groups(name) values ('T239 Team') returning group_id into grp;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Team', 'T239TA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Team two', 'T239TB', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Team other', 'T239TC', 1) returning gym_id into g3;
  update public.gyms set group_id = grp, branch_no = case when gym_id = g then 1 else 2 end where gym_id in (g, g2);
  perform pg_temp.f_staff(g, 'Olga Owner', '9829022693', 'owner', 't239-t-own'); perform pg_temp.f_staff(g, 'Dinesh Desk', '9829022694', 'staff', 't239-t-desk');
  perform pg_temp.f_staff(g, 'Tara Trainer', '9829022695', 'staff', 't239-t-train', true); perform pg_temp.f_staff(g3, 'Zed Owner', '9829022696', 'owner', 't239-t-zed');
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t239-t-old'));
  a := pg_temp.f_person(g, 't-a', 'Asha Rao', '9829022671'); b := pg_temp.f_person(g2, 't-b', 'Bala Iyer', '9829022672'); c := pg_temp.f_person(g, 't-c', 'Chitra Sen', '9829022673'); d := pg_temp.f_person(g, 't-d', 'Deepa Nair', '9829022674');
  a2 := pg_temp.f_person(g2, 't-a2', 'Asha Rao', '9829022671');
  perform pg_temp.f_on('t-a'); perform pg_temp.f_on('t-b'); perform pg_temp.f_on('t-c'); perform pg_temp.f_on('t-d'); perform pg_temp.f_on('t-a2');
  -- They switched on 5 days ago: a workout from before the day of the switch is not taken (the posts below are 1 to 3 days old).
  update public.gym_feed_people set on_at = now() - interval '5 days' where gym_id in (g, g2);
  update public.gym_feed_people set photo = jpg, photo_v = 1, line = 'Hello' where member_id = a;
  pa := pg_temp.f_post('t-a', 'g1', 1); pa2 := pg_temp.f_post('t-a', 'g2', 2); pb := pg_temp.f_post('t-b', 'g3', 3);
  perform pg_temp.f_send('t-c', pg_temp.f_item('put', 'g4', 0));   -- not shown yet: also not in the panel
  perform pg_temp.f_like('t-c', pa);

  r := public.owner_feed('t239-t-own');
  fails := fails || pg_temp.f_is('team owner', concat_ws('/', r->>'canStop', r->>'on', coalesce(r->>'offAt', '-'), r->>'sharing', r->>'members', jsonb_array_length(r->'posts'), r->>'more', r->'posts'->0->>'name', r->'posts'->0->>'likes', r->'posts'->0->>'branch', r->'posts'->2->>'branch', jsonb_array_length(r->'photos'), jsonb_array_length(r->'stopped')),
    'true/true/-/5/5/3/false/Asha Rao/1/T239 Team/T239 Team two/1/0');
  fails := fails || pg_temp.f_is('team no hour', (r::text ~ '[0-9]{2}:[0-9]{2}' or r::text ~ '98290226')::text, 'false');
  fails := fails || pg_temp.f_is('team older', (select string_agg(x->>'day', ',') from jsonb_array_elements(public.owner_feed('t239-t-own', jsonb_build_array(pg_temp.f_day(2), pa2))->'posts') x), pg_temp.f_day(3));
  r := public.owner_feed('t239-t-desk');
  fails := fails || pg_temp.f_is('team desk', concat_ws('/', r->>'canStop', r->>'sharing', jsonb_array_length(r->'posts'), public.owner_feed_post('t239-t-desk', pb, false)), 'false/3/2/{"post": null}');
  fails := fails || pg_temp.f_is('team desk no stop', pg_temp.f_try(format('select public.owner_feed_stop(''t239-t-desk'', %L, ''t-a'', true, ''rude words'')', g)) || pg_temp.f_try('select public.owner_feed_switch(''t239-t-desk'', false)'), 'OWNER_ONLYOWNER_ONLY');
  got := '';
  foreach k in array array['owner_feed(%L)', 'owner_feed_post(%L, 1, false)', 'owner_feed_report(%L, 1, false)', 'owner_feed_stop(%L, null, ''x'', true, ''abc'')', 'owner_feed_switch(%L, false)'] loop
    got := got || pg_temp.f_try('select public.' || format(k, 't239-t-train')) || pg_temp.f_try('select public.' || format(k, 't239-t-a')) || ' ';
  end loop;
  fails := fails || pg_temp.f_is('team trainer and member', got, repeat('NOT_ALLOWEDBAD_KEY ', 5));
  r := public.owner_feed('t239-t-zed');
  fails := fails || pg_temp.f_is('team other business', concat_ws('/', r->>'sharing', r->>'members', jsonb_array_length(r->'posts'), public.owner_feed_post('t239-t-zed', pa, false), public.owner_feed_stop('t239-t-zed', g, 't-a', true, 'abc')), '0/0/0/{"post": null}/{"stopped": null}');
  fails := fails || pg_temp.f_is('team old key', public.owner_feed('t239-t-old')->>'sharing', '5');

  -- Remove, the line for the member, put back; not after 30 days, not what HQ removed.
  got := public.owner_feed_post('t239-t-desk', pa, false)::text || pg_temp.f_has(c, pa);
  r := public.owner_feed('t239-t-desk'); j := public.member_feed('t239-t-a');
  fails := fails || pg_temp.f_is('team remove', concat_ws('/', got, r->'removed'->0->>'by', r->'removed'->0->>'who', r->'removed'->0->>'workout', jsonb_array_length(r->'posts'), j->'notice'), '{"post": {"by": "gym", "id": ' || pa || ', "removed": true}}false/gym/Dinesh Desk/Push 1/1/[{"k": "removed", "by": "gym", "day": "' || pg_temp.f_day(1) || '", "name": "Push 1"}]');
  perform public.owner_feed_post('t239-t-own', pa, true);
  fails := fails || pg_temp.f_is('team put back', pg_temp.f_has(c, pa) || (select count(*) from public.gym_feed_likes where post_id = pa), 'true1');
  perform public.owner_feed_post('t239-t-own', pa, false); perform public.owner_feed_post('t239-t-own', pa, true);
  fails := fails || pg_temp.f_is('team unread line goes', (select coalesce(notice::text, '-') from public.gym_feed_people where member_id = a), '-');
  perform public.owner_feed_post('t239-t-own', pa2, false);
  update public.gym_feed_posts set removed_at = now() - interval '31 days' where post_id = pa2;
  fails := fails || pg_temp.f_is('team too late', pg_temp.f_try(format('select public.owner_feed_post(''t239-t-own'', %s, true)', pa2)), 'TOO_LATE');
  -- 12 removals: at most 10 lines and 1,000 bytes.
  for i in 1 .. 12 loop perform public._feed_notice(a, 'gym', repeat('ल', 40), current_date); end loop;
  fails := fails || pg_temp.f_is('team lines', (select (jsonb_array_length(notice) between 2 and 10 and octet_length(notice::text) <= 1000)::text from public.gym_feed_people where member_id = a), 'true');
  update public.gym_feed_people set notice = null where member_id = a;

  -- HQ answers, also for a gym on hold; the gym cannot turn it round.
  perform pg_temp.f_report('t-c', 'post', pb);
  select report_id into rid from public.gym_feed_reports where post_id = pb;
  r := public.hq_feed_reports(false);
  fails := fails || pg_temp.f_is('team hq list', concat_ws('/', r->>'open', (r->>'oldest' ~ '^20.*Z$')::text, (select concat_ws(',', x->>'gym', x->>'reason', x->>'name', x->>'reporter', x->'copy'->>'workout', x->>'onlyHq') from jsonb_array_elements(r->'reports') x where x->>'id' = rid::text)),
    (select count(*) from public.gym_feed_reports where decided_at is null) || '/true/T239 Team two,rude,Bala I.,Chitra S.,Push 1,false');
  perform pg_temp.f_hold(g2, 'suspended');
  j := public.hq_feed_decide('hq@example.com', rid, true);
  fails := fails || pg_temp.f_is('team hq removes on hold', concat_ws('/', j->'report'->>'decision', j->'report'->>'decidedBy', (select removed_by from public.gym_feed_posts where post_id = pb), current_setting('forgeai.hq', true),
    (select detail->>'remove' from public.hq_audit where action = 'feed_report' and gym_id = g2)), 'removed/hq/hq/off/true');
  perform pg_temp.f_hold(g2, 'active');
  r := public.owner_feed('t239-t-own');
  fails := fails || pg_temp.f_is('team by mettleup', pg_temp.f_try(format('select public.owner_feed_post(''t239-t-own'', %s, true)', pb)) || (select concat_ws(',', x->>'by', coalesce(x->>'who', '-')) from jsonb_array_elements(r->'removed') x where x->>'id' = pb::text)
    || (select concat_ws(',', x->>'state', x->>'decision') from jsonb_array_elements(r->'reports') x where x->>'id' = rid::text), 'BY_METTLEUPhq,-hq,removed');
  fails := fails || pg_temp.f_is('team hq notice', (select notice->0->>'by' from public.gym_feed_people where member_id = b), 'hq');
  -- The gym first: HQ's entry closes. A second answer of the gym is refused; HQ may answer again.
  perform pg_temp.f_report('t-c', 'person', pg_temp.f_person_id(a), 'photo'); perform pg_temp.f_report('t-d', 'person', pg_temp.f_person_id(a), 'photo');
  select min(report_id) into rid from public.gym_feed_reports where kind = 'person' and target_member = a;
  got := pg_temp.f_sees(c, a) || (public.hq_feed_photo(rid)->>'photo' is not null)::text;
  perform public.owner_feed_report('t239-t-desk', rid, true);
  fails := fails || pg_temp.f_is('team person removed', got || pg_temp.f_sees(c, a) || (select concat_ws('/', photo is null, line is null, photo_v, notice is null) from public.gym_feed_people where member_id = a)
    || (select count(*) from public.gym_feed_reports where target_member = a and decided_at is null), 'falsetruetruet/t/2/t0');
  fails := fails || pg_temp.f_is('team decided', pg_temp.f_try(format('select public.owner_feed_report(''t239-t-own'', %s, false)', rid)) || (public.hq_feed_decide('hq@example.com', rid, false)->'report'->>'decidedBy'), 'DECIDEDhq');
  fails := fails || pg_temp.f_is('team hq actor', pg_temp.f_try(format('select public.hq_feed_decide(''x'', %s, false)', rid)) || (public.hq_feed_decide('hq@example.com', 999999999, false))::text, 'NO_ACTOR{"report": null}');

  -- Stop: in every branch, also after leaving and joining again. Allow: all as before.
  fails := fails || pg_temp.f_is('team stop reason', pg_temp.f_try(format('select public.owner_feed_stop(''t239-t-own'', %L, ''t-a'', true, '' a '')', g)), 'INVALID');
  r := public.owner_feed_stop('t239-t-own', g, 't-a', true, 'Rude  words');
  fails := fails || pg_temp.f_is('team stop', concat_ws('/', r->'stopped'->0->>'name', r->'stopped'->0->>'reason', r->'stopped'->0->>'by', r->'stopped'->0->>'who', pg_temp.f_state('t-a'), pg_temp.f_state('t-a2'), pg_temp.f_sees(c, a), pg_temp.f_sees(c, a2)), 'Asha Rao/Rude words/gym/Olga Owner/stopped/stopped/false/false');
  perform public.owner_feed_stop('t239-t-own', g, 't-a', false, null);
  fails := fails || pg_temp.f_is('team allow', concat_ws('/', pg_temp.f_state('t-a'), pg_temp.f_state('t-a2'), pg_temp.f_sees(c, a), pg_temp.f_has(c, pa)), 'on/on/true/true');
  perform public.owner_feed_stop('t239-t-own', g, 't-a', true, 'Rude words');
  update public.gym_members set left_at = now() where member_id = a;
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Asha', '+919829022671', now(), public._hash_key('t239-t-again'), 't-a');
  fails := fails || pg_temp.f_is('team stop stays', pg_temp.f_state('t-again'), 'stopped');
  -- HQ's stop stands above the gym.
  perform public.hq_feed_decide('hq@example.com', rid, true, true);
  fails := fails || pg_temp.f_is('team hq stop', pg_temp.f_try(format('select public.owner_feed_stop(''t239-t-own'', %L, ''t-a'', false, null)', g)) || (select by_side from public.gym_feed_stops where gym_id = g and roster_id = 't-a'), 'BY_METTLEUPhq');

  -- Blocked by 3 people: in HQ, not in the panel.
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 't-a', g2, 't-b'), (g, 't-c', g2, 't-b'), (g, 't-d', g2, 't-b'), (g, 't-a', g, 't-c'), (g, 't-d', g, 't-c');
  fails := fails || pg_temp.f_is('team many blocks', (select string_agg((x->>'name') || (x->>'count'), ',') from jsonb_array_elements(public.hq_feed_reports(false)->'many') x where (x->>'gymId')::uuid in (g, g2)) || (public.owner_feed('t239-t-own')::text ~* 'block|report(er|ed)')::text, 'Bala I.3false');
  delete from public.gym_feed_blocks where by_gym = g;

  -- The feed off for the gym, in all branches; on again: all as before.
  perform pg_temp.f_like('t-c', pg_temp.f_post('t-d', 'g8', 1)); update public.gym_feed_likes set at = now() + interval '1 second' where member_id = c; perform public._feed_like_note(d); got := pg_temp.f_note(d);
  perform public.owner_feed_switch('t239-t-own', false);
  r := public.owner_feed('t239-t-own');
  fails := fails || pg_temp.f_is('team off', concat_ws('/', got, pg_temp.f_note(d), pg_temp.f_state('t-c'), pg_temp.f_state('t-b'), r->>'on', (r->>'offAt' = pg_temp.f_day(0))::text), 'Chitra S. liked your workout/-/gym_off/gym_off/false/true');
  update public.gym_feed_gyms set off_at = now() - interval '29 days' where gym_id in (g, g2);
  perform public.owner_feed_switch('t239-t-own', false); perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('team off twice', (select (off_at < now() - interval '28 days')::text from public.gym_feed_gyms where gym_id = g), 'true');
  perform public.owner_feed_switch('t239-t-own', true);
  fails := fails || pg_temp.f_is('team on again', concat_ws('/', pg_temp.f_state('t-c'), pg_temp.f_state('t-b'), pg_temp.f_sees(c, d), (select count(*) from public.gym_feed_posts where member_id = d)), 'on/on/true/1');
  fails := fails || pg_temp.f_is('team hq rights', (select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^hq_feed_'
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or not has_function_privilege('service_role', p.oid, 'execute'))), null);
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' TEAM STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ deletes (1.10)
do $$
declare fails text := ''; fails_at text; g uuid; a uuid; b uuid; c uuid; d uuid; e uuid; f uuid; n uuid; u uuid := gen_random_uuid(); rid bigint; got text; pa bigint; pb bigint; n0 bigint; had bigint;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 Deletes', 'T239DE', 1) returning gym_id into g;
  a := pg_temp.f_person(g, 'd-a', 'Asha Rao', '9829022681'); b := pg_temp.f_person(g, 'd-b', 'Bala Iyer', '9829022682'); c := pg_temp.f_person(g, 'd-c', 'Chitra Sen', '9829022683'); d := pg_temp.f_person(g, 'd-d', 'Deepa Nair', '9829022684');
  e := pg_temp.f_person(g, 'd-e', 'Esha Pal', '9829022685'); f := pg_temp.f_person(g, 'd-f', 'Farah Ali', '9829022686');
  had := public._try_out_used(g, 'app');
  perform pg_temp.f_on('d-a'); perform pg_temp.f_on('d-b'); perform pg_temp.f_on('d-c'); perform pg_temp.f_on('d-d'); perform pg_temp.f_on('d-e'); perform pg_temp.f_on('d-f');
  pa := pg_temp.f_post('d-a', 'e1'); pb := pg_temp.f_post('d-b', 'e2'); perform pg_temp.f_post('d-c', 'e3'); perform pg_temp.f_post('d-d', 'e4'); perform pg_temp.f_post('d-e', 'e5'); perform pg_temp.f_post('d-f', 'e6');
  -- 6 people (300 each) and 6 posts (300 each and the text).
  fails := fails || pg_temp.f_is('deletes size', (public._try_out_used(g, 'app') - had between 3600 and 6000)::text, 'true');
  perform pg_temp.f_like('d-a', pb); perform pg_temp.f_like('d-b', pa); perform pg_temp.f_report('d-a', 'post', pb); perform pg_temp.f_report('d-b', 'person', pg_temp.f_person_id(a));
  perform public.member_feed_block('t239-d-a', pg_temp.f_person_id(c)); perform public.member_feed_block('t239-d-d', pg_temp.f_person_id(a)); perform public.member_feed_block('t239-d-b', pg_temp.f_person_id(c)); perform public.member_feed_block('t239-d-c', pg_temp.f_person_id(e));
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'member', 'd-x', '{"fullName":"Xena Rao","phone":"9829022689"}', 1);
  insert into public.gym_feed_stops(gym_id, roster_id, by_side, reason, phone) values (g, 'd-x', 'gym', 'test', '9829022689');
  fails := fails || pg_temp.f_is('deletes start', pg_temp.f_counts(g), '6/6/2/4/1/2/0');
  -- Under 18 by the member: post, like, own block, the report made and the one about the person. The block of another stays.
  perform public.gym_member_under18_delete('t239-d-a');
  fails := fails || pg_temp.f_is('deletes under 18', pg_temp.f_counts(g) || (select count(*) from public.gym_feed_blocks where of_roster = 'd-a'), '5/5/0/3/1/0/01');
  -- The birthday on the list: closed at once, deleted the same night.
  perform pg_temp.f_list(g, 'd-b', jsonb_build_object('dateOfBirth', pg_temp.f_day(3650))); got := pg_temp.f_counts(g); perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes minor', got || ' ' || pg_temp.f_counts(g), '5/5/0/3/1/0/0 4/4/0/3/1/0/0');
  -- The account: also when it is "kept"; the own blocks go, those of others stay.
  insert into auth.users(instance_id, id, aud, role, email) values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 't239-' || u || '@example.invalid');
  insert into public.gym_member_signins(member_id, user_id, gym_id) values (c, u, g);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
  got := public.member_account_delete()->>'account';
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
  fails := fails || pg_temp.f_is('deletes account', got || ' ' || pg_temp.f_counts(g) || (select count(*) from public.gym_feed_people where member_id = c), 'deleted 3/3/0/2/1/0/00');
  -- Off the list: hidden at once, deleted after 30 days.
  perform pg_temp.f_list(g, 'd-d', '{"archived":true}'); update public.gym_feed_people set off_list_at = now() - interval '29 days' where member_id = d; perform public._feed_tidy(g); got := pg_temp.f_counts(g);
  update public.gym_feed_people set off_list_at = now() - interval '31 days' where member_id = d; perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes off list', got || ' ' || pg_temp.f_counts(g), '3/3/0/2/1/0/0 2/2/0/2/1/0/0');
  -- The plan over for 105 days, then 106.
  perform pg_temp.f_plan(g, 'd-e', jsonb_build_object('startsOn', pg_temp.f_day(200), 'endsOn', pg_temp.f_day(105))); perform public._feed_tidy(g); got := pg_temp.f_counts(g) || pg_temp.f_state('d-e');
  perform pg_temp.f_plan(g, 'd-e', jsonb_build_object('endsOn', pg_temp.f_day(106))); perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes plan over', got || ' ' || pg_temp.f_counts(g), '2/2/0/2/1/0/0ended 1/1/0/2/1/0/0');
  -- No plan at all: 105 days from the day the last one went.
  perform pg_temp.f_plan(g, 'd-f', '{"cancelled":true}'); perform public._feed_tidy(g); got := pg_temp.f_counts(g);
  update public.gym_feed_people set off_list_at = now() - interval '106 days' where member_id = f; perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes no plan', got || ' ' || pg_temp.f_counts(g), '1/1/0/2/1/0/0 0/0/0/2/1/0/0');
  -- A block: archived stays; deleted with the number on another entry stays; deleted with no such number goes.
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster, by_phone, of_phone) values (g, 'd-e', g, 'd-d', '9829022685', '9829022684'); delete from public.gym_feed_blocks where of_roster <> 'd-d';
  perform public._feed_tidy(g); got := pg_temp.f_counts(g);
  update public.crm_records set deleted = true where gym_id = g and id = 'd-d';
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'member', 'd-d2', '{"fullName":"Deepa Nair","phone":"9829022684"}', 1); perform public._feed_tidy(g); got := got || ' ' || pg_temp.f_counts(g);
  update public.crm_records set deleted = true where gym_id = g and id = 'd-d2'; perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes block', got || ' ' || pg_temp.f_counts(g), '0/0/0/1/1/0/0 0/0/0/1/1/0/0 0/0/0/0/1/0/0');

  -- A new phone: the posts of both sides are with the new entry, one each; the own row of the new one wins.
  a := pg_temp.f_person(g, 'd-g', 'Gita Bose', '9829022687'); perform pg_temp.f_on('d-g');
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Gita Bose', '+919829022687', now(), public._hash_key('t239-d-g2'), 'd-g') returning member_id into n;
  perform pg_temp.f_post('d-g', 'j1'); perform pg_temp.f_post('d-g', 'j2');
  perform public._member_join_into(a, n);
  fails := fails || pg_temp.f_is('deletes new phone', concat_ws('/', pg_temp.f_state('d-g2'), (select count(*) from public.gym_feed_posts where member_id = n), (select count(*) from public.gym_feed_people where gym_id = g), pg_temp.f_try('select pg_temp.f_state(''d-g'')')), 'on/2/1/BAD_KEY');
  b := pg_temp.f_person(g, 'd-h', 'Hema Jha', '9829022688'); perform pg_temp.f_on('d-h'); perform pg_temp.f_post('d-h', 'j1'); perform pg_temp.f_post('d-h', 'j2');
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id) values (g, 'Hema Jha', '+919829022688', now(), public._hash_key('t239-d-h2'), 'd-h') returning member_id into n;
  perform pg_temp.f_on('d-h2'); perform pg_temp.f_post('d-h2', 'j2'); perform pg_temp.f_post('d-h2', 'j3');
  perform public._member_join_into(b, n);
  fails := fails || pg_temp.f_is('deletes both sides', (select string_agg(workout_id, ',' order by workout_id) from public.gym_feed_posts where member_id = n) || (select count(*) from public.gym_feed_posts where member_id = b), 'j1,j2,j30');

  -- Removed for 30 days; the report after 180 days with its copy, and what it hid shows again; the feed off for 30 days.
  update public.gym_feed_posts set removed_at = now() - interval '31 days', removed_by = 'gym' where member_id = n and workout_id = 'j1';
  select post_id into pa from public.gym_feed_posts where member_id = n and workout_id = 'j3';
  insert into public.gym_feed_reports(gym_id, kind, post_id, target_roster, reporter_ref, reason, made_at) values (g, 'post', pa, 'd-h', g || ':d-g', 'rude', now() - interval '181 days'), (g, 'post', pa, 'd-h', g || ':d-z', 'rude', now() - interval '179 days');
  update public.gym_feed_posts set hidden_at = now() where post_id = pa;
  perform public.hq_keep_rules_run(now()); got := pg_temp.f_counts(g) || (select (hidden_at is null)::text from public.gym_feed_posts where post_id = pa);
  delete from public.gym_feed_reports where gym_id = g; perform public._feed_tidy(g); got := got || (select (hidden_at is null)::text from public.gym_feed_posts where post_id = pa);
  fails := fails || pg_temp.f_is('deletes old report', got, '2/4/0/0/1/1/0falsetrue');
  insert into public.gym_feed_gyms(gym_id, off_at) values (g, now() - interval '29 days'); perform public._feed_tidy(g); got := pg_temp.f_counts(g);
  update public.gym_feed_gyms set off_at = now() - interval '31 days' where gym_id = g; perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes feed off', got || ' ' || pg_temp.f_counts(g), '2/4/0/0/1/0/1 0/0/0/0/1/0/1');
  -- A stop: archived stays; deleted with the number on another entry stays; deleted with no such number goes.
  perform pg_temp.f_list(g, 'd-x', '{"archived":true}'); perform public._feed_tidy(g); got := pg_temp.f_counts(g);
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'member', 'd-x2', '{"fullName":"Xena Rao","phone":"9829022689"}', 1);
  update public.crm_records set deleted = true where gym_id = g and id = 'd-x'; perform public._feed_tidy(g); got := got || ' ' || pg_temp.f_counts(g);
  update public.crm_records set deleted = true where gym_id = g and id = 'd-x2'; perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes stop', got || ' ' || pg_temp.f_counts(g), '0/0/0/0/1/0/1 0/0/0/0/1/0/1 0/0/0/0/0/0/1');
  insert into public.gym_feed_stops(gym_id, roster_id, by_side, reason, phone) values (g, 'd-x', 'hq', 'test', '9829022689'); perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('deletes stop by MettleUp', pg_temp.f_counts(g), '0/0/0/0/1/0/1');
  fails := fails || pg_temp.f_is('deletes no fault', (select string_agg(distinct s.fn || ' ' || s.state, ',') from public.server_faults s where s.fn like '%feed%' and s.fn <> '_feed_list_changed'), null);
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' DELETES STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ what was taken away does not come back (fresh read of 31 Dec 2026)
-- The own rows: "b1 empty kept" in the order of the workout ids.
create or replace function pg_temp.f_rows(p_member uuid) returns text language sql as $$
  select coalesce(string_agg(workout_id || case when name || muscles || body = '' and sum is null then ' empty' else ' text' end || case when kept_at is null then '' else ' kept' end, ', ' order by workout_id), '-')
    from public.gym_feed_posts where member_id = p_member $$;
do $$
declare fails text := ''; fails_at text; grp uuid; g uuid; g2 uuid; a uuid; c uuid; d uuid; e uuid; c2 uuid; p1 bigint; p2 bigint; p3 bigint; p4 bigint; p5 bigint; got text; rid bigint; j jsonb; ids bigint[];
begin
  insert into public.gym_groups(name) values ('T239 Back') returning group_id into grp;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Back', 'T239BA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Back two', 'T239BB', 1) returning gym_id into g2;
  update public.gyms set group_id = grp, branch_no = case when gym_id = g then 1 else 2 end where gym_id in (g, g2);
  perform pg_temp.f_staff(g, 'Olga Owner', '9829022697', 'owner', 't239-b-own');
  a := pg_temp.f_person(g, 'b-a', 'Asha Rao', '9829022501'); c := pg_temp.f_person(g, 'b-c', 'Chitra Sen', '9829022502'); d := pg_temp.f_person(g, 'b-d', 'Deepa Nair', '9829022503'); e := pg_temp.f_person(g, 'b-e', 'Esha Pal', '9829022504');
  perform pg_temp.f_on('b-a'); perform pg_temp.f_on('b-c'); perform pg_temp.f_on('b-d'); perform pg_temp.f_on('b-e');
  update public.gym_feed_people set on_at = now() - interval '5 days' where gym_id = g;
  p1 := pg_temp.f_post('b-a', 'b1', 1); p2 := pg_temp.f_post('b-a', 'b2', 1); p3 := pg_temp.f_post('b-a', 'b3', 0);
  perform pg_temp.f_like('b-c', p1);
  perform public.owner_feed_post('t239-b-own', p1, false);                                    -- b1: removed by the gym
  perform pg_temp.f_report('b-c', 'post', p2); perform pg_temp.f_report('b-d', 'post', p2);     -- b2: hidden by two reports
  select min(report_id) into rid from public.gym_feed_reports where post_id = p2;
  -- Off: the text goes, two empty rows hold the place, nobody sees anything, also after the night.
  perform public.member_feed_off('t239-b-a'); got := pg_temp.f_rows(a); perform public._feed_tidy(g);
  fails := fails || pg_temp.f_is('back off', concat_ws(' | ', got, pg_temp.f_rows(a), (select count(*) from public.gym_feed_people where member_id = a), (select count(*) from public.gym_feed_likes where post_id = p1)),
    'b1 empty kept, b2 empty kept | b1 empty kept, b2 empty kept | 0 | 0');
  -- On with the removed one as the workout of the preview, then all three again: only the third is a post.
  perform public.member_feed_on('t239-b-a', jsonb_build_object('terms', 'T1', 'post', pg_temp.f_item('put', 'b1', 1)));
  got := concat_ws(',', split_part(pg_temp.f_send('b-a', pg_temp.f_item('put', 'b1', 1)), ' ', 1), split_part(pg_temp.f_send('b-a', pg_temp.f_item('put', 'b2', 1)), ' ', 1),
    split_part(pg_temp.f_send('b-a', pg_temp.f_item('put', 'b3', 0)), ' ', 1), split_part(pg_temp.f_send('b-a', pg_temp.f_item('show', 'b1', 1)), ' ', 1));
  fails := fails || pg_temp.f_is('back on again', got || ' | ' || pg_temp.f_rows(a), 'kept,kept,ok,kept | b1 empty kept, b2 empty kept, b3 text');
  -- The desk answers the old report: it is about the same row, and no empty line goes to the member.
  j := public.owner_feed_report('t239-b-own', rid, true);
  fails := fails || pg_temp.f_is('back old report', concat_ws('/', j->'report'->>'decision', (select (removed_at is not null)::text from public.gym_feed_posts where post_id = p2), (select coalesce(notice::text, '-') from public.gym_feed_people where member_id = a), pg_temp.f_has(c, p2)), 'removed/true/-/false');
  -- Deleted and saved again: the same. A post that nobody took away goes whole.
  update public.gym_feed_people set on_at = now() - interval '5 days' where member_id = a;
  p4 := pg_temp.f_post('b-a', 'b4', 2); p5 := pg_temp.f_post('b-a', 'b5', 3); perform public.owner_feed_post('t239-b-own', p4, false);
  got := concat_ws(',', pg_temp.f_send('b-a', pg_temp.f_item('drop', 'b4', 2)), pg_temp.f_send('b-a', pg_temp.f_item('drop', 'b5', 3)));
  got := got || ',' || split_part(pg_temp.f_send('b-a', pg_temp.f_item('put', 'b4', 2)), ' ', 1);
  fails := fails || pg_temp.f_is('back drop', got || ' | ' || pg_temp.f_rows(a), 'ok,ok,kept | b1 empty kept, b2 empty kept, b3 text, b4 empty kept');
  -- A workout that is too old to be posted needs no row; leaving the gym leaves nothing.
  perform public.member_feed_off('t239-b-a'); update public.gym_feed_posts set day = day - 7 where member_id = a and workout_id = 'b4'; perform public._feed_tidy(g); got := pg_temp.f_rows(a);
  perform public.member_feed_on('t239-b-a', '{"terms":"T1"}'); update public.gym_members set left_at = now() where member_id = a;
  fails := fails || pg_temp.f_is('back too old', got || ' | ' || pg_temp.f_rows(a), 'b1 empty kept, b2 empty kept | -');

  -- One person who reports from two branches is one person; a second person hides it.
  p1 := pg_temp.f_post('b-e', 'e1', 0); perform pg_temp.f_report('b-c', 'post', p1);
  c2 := pg_temp.f_person(g2, 'b-c2', 'Chitra Sen', '9829022502'); perform pg_temp.f_on('b-c2');
  got := pg_temp.f_report('b-c2', 'post', p1);   -- the call and the look in two steps: one statement would read the rows as they were before
  got := got || (select count(*) from public.gym_feed_reports where post_id = p1) || pg_temp.f_has(d, p1);
  got := got || pg_temp.f_report('b-d', 'post', p1);
  got := got || (select (hidden_at is not null)::text from public.gym_feed_posts where post_id = p1);
  fails := fails || pg_temp.f_is('back one reporter', got, '{"saved": true}2true{"saved": true}true');
  fails := fails || pg_temp.f_is('back no number in clear', (select string_agg(distinct (reporter_who ~ '^[0-9a-f]{32}$')::text, ',') from public.gym_feed_reports where post_id = p1), 'true');

  -- One report that nobody answered: off and on, or delete and save again, makes no new post; "Show" brings the old one back
  -- with its report, and only the one who reported does not see it.
  p2 := pg_temp.f_post('b-e', 'e2', 1); perform pg_temp.f_report('b-c', 'post', p2);
  perform public.member_feed_off('t239-b-e'); perform pg_temp.f_on('b-e');
  got := split_part(pg_temp.f_send('b-e', pg_temp.f_item('put', 'e2', 1)), ' ', 1); got := got || ' ' || pg_temp.f_has(d, p2);
  got := got || ' ' || split_part(pg_temp.f_send('b-e', pg_temp.f_item('show', 'e2', 1)), ' ', 1);
  update public.gym_feed_posts set show_at = now() - interval '1 minute' where post_id = p2;
  fails := fails || pg_temp.f_is('back one report', concat_ws(' ', got, pg_temp.f_has(d, p2), pg_temp.f_has(c, p2)), 'kept false ok true false');

  -- The ids of blocks are random, not 1, 2, 3.
  perform public.member_feed_block('t239-b-c', pg_temp.f_person_id(d)); perform public.member_feed_block('t239-b-c', pg_temp.f_person_id(e)); perform public.member_feed_block('t239-b-d', pg_temp.f_person_id(e));
  select array_agg(block_id order by at, block_id) into ids from public.gym_feed_blocks where by_gym = g;
  fails := fails || pg_temp.f_is('back block ids', concat_ws('/', cardinality(ids), (select max(x) > 1000000000 from unnest(ids) x), (select max(x) - min(x) > 1000 from unnest(ids) x)), '3/t/t');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' BACK STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ sum, base, mine (1.5, 1.6; design D1.10, D1.11)
create or replace function pg_temp.f_sum(p_n int) returns text language sql as $$ select p_n || ',2,3;2026-09-28;3,182,14250,310;0,0,0,0;4,240,18900,402' $$;
-- The number of workouts in the "sum" that the first one reads of the second one; "-" = no text.
create or replace function pg_temp.f_total(p_who text, p_other uuid) returns text language plpgsql as $$
begin
  update public.gym_feed_people set asked_n = 0;
  return coalesce(split_part(public.member_feed_person('t239-' || p_who, (select person_id from public.gym_feed_people where member_id = p_other))->>'sum', ',', 1), '-');
end $$;
do $$
declare fails text := ''; fails_at text; g uuid; g3 uuid; a uuid; b uuid; r jsonb; got text; x record; had text; day1 text := pg_temp.f_day(1);
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 Numbers', 'T239NU', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Numbers other', 'T239NO', 1) returning gym_id into g3;
  a := pg_temp.f_person(g, 'n-a', 'Asha Rao', '9829022751'); b := pg_temp.f_person(g, 'n-b', 'Bala Iyer', '9829022752'); perform pg_temp.f_person(g3, 'n-o', 'Om Puri', '9829022753');
  perform public.member_feed_on('t239-n-a', jsonb_build_object('terms', 'T1', 'sum', pg_temp.f_sum(10), 'base', day1 || ',1,500')); perform pg_temp.f_on('n-b'); perform pg_temp.f_on('n-o');
  fails := fails || pg_temp.f_is('numbers on', (select concat_ws('/', sum = pg_temp.f_sum(10), sum_at = now(), base) from public.gym_feed_people where member_id = a), 't/t/' || day1 || ',1,500');
  fails := fails || pg_temp.f_is('numbers from the first minute', pg_temp.f_total('n-b', a) || pg_temp.f_total('n-a', b), '10-');
  -- A text that breaks its rule changes nothing.
  for x in select * from (values ('sum words', 'sum', to_jsonb('hello'::text)), ('sum of 501 bytes', 'sum', to_jsonb(rpad(pg_temp.f_sum(9), 501, '0'))), ('sum with 15 weeks', 'sum', to_jsonb('9,2,3;2026-09-28' || repeat(';1,2,3,4', 15))),
      ('sum day', 'sum', to_jsonb('9,2,3;2026-02-30;1,2,3,4'::text)), ('sum number', 'sum', '5'::jsonb), ('sum null', 'sum', 'null'::jsonb),
      ('base 31 parts', 'base', to_jsonb((select string_agg(pg_temp.f_day(i) || ',1,5', ';') from generate_series(1, 31) i))), ('base day', 'base', to_jsonb('2026-02-30,1,5'::text)),
      ('base 4 workouts', 'base', to_jsonb(day1 || ',4,5')), ('base of 601 bytes', 'base', to_jsonb(rpad(day1 || ',1,5', 601, '0'))), ('base object', 'base', '{}'::jsonb), ('base null', 'base', 'null'::jsonb)) v(w, k, val) loop
    perform public.member_feed_send('t239-n-a', jsonb_build_object('items', '[]'::jsonb, x.k, x.val));
    fails := fails || pg_temp.f_is('numbers ' || x.w, (select (sum = pg_temp.f_sum(10) and base = day1 || ',1,500')::text from public.gym_feed_people where member_id = a), 'true');
  end loop;
  -- Both alone, without an item; an empty base empties it; items left out = no items.
  r := public.member_feed_send('t239-n-a', jsonb_build_object('items', '[]'::jsonb, 'sum', pg_temp.f_sum(11), 'base', ''));
  fails := fails || pg_temp.f_is('numbers alone', concat_ws('/', r->'done', (r->>'now' ~ 'Z$')::text, (select split_part(sum, ',', 1) || coalesce(base, '-') from public.gym_feed_people where member_id = a)), '[]/true/11-');
  perform public.member_feed_send('t239-n-a', jsonb_build_object('base', day1 || ',2,900'));
  fails := fails || pg_temp.f_is('numbers no items', (select split_part(sum, ',', 1) || base from public.gym_feed_people where member_id = a), '11' || day1 || ',2,900');

  -- Two posts that wait: "done" has the time of each. A broken text of an item: the post is saved without it.
  r := public.member_feed_send('t239-n-a', jsonb_build_object('sum', pg_temp.f_sum(20), 'items', jsonb_build_array(pg_temp.f_item('put', 'n1', 0, jsonb_build_object('sum', pg_temp.f_sum(21))), pg_temp.f_item('put', 'n2', 0, jsonb_build_object('sum', pg_temp.f_sum(22))),
    pg_temp.f_item('put', 'n3', 0, '{"sum":"broken"}'), pg_temp.f_item('drop', 'nope', 0))));
  fails := fails || pg_temp.f_is('numbers done', concat_ws('/', (r->'done'->0->>4 = to_char(public._feed_show_at(now()) at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI'))::text, r->'done'->2->>1, r->'done'->3, (select count(*) from public.gym_feed_posts where member_id = a and sum is not null)),
    'true/ok/["nope", "none", null, null, null]/2');
  perform pg_temp.f_send('n-a', pg_temp.f_item('drop', 'n3', 0));
  -- 14:59, 15:00 and 22:00.
  update public.gym_feed_people set sum_at = now() - interval '10 minutes' where member_id = a;
  update public.gym_feed_posts set show_at = now() + interval '1 minute', made_at = now() - interval '3 hours' where workout_id = 'n1' and member_id = a;
  update public.gym_feed_posts set show_at = now() + interval '7 hours', made_at = now() - interval '2 hours' where workout_id = 'n2' and member_id = a;
  got := pg_temp.f_total('n-b', a);
  update public.gym_feed_posts set show_at = now() - interval '2 minutes' where workout_id = 'n1' and member_id = a; got := got || '/' || pg_temp.f_total('n-b', a);
  update public.gym_feed_posts set show_at = now() - interval '1 minute' where workout_id = 'n2' and member_id = a; got := got || '/' || pg_temp.f_total('n-b', a);
  fails := fails || pg_temp.f_is('numbers three times', got, '20/21/22');
  -- The same time: the later saved post; a post before the person's text.
  update public.gym_feed_posts set show_at = now() - interval '10 minutes' where member_id = a and workout_id in ('n1', 'n2');
  fails := fails || pg_temp.f_is('numbers same time', pg_temp.f_total('n-b', a), '22');
  update public.gym_feed_posts set show_at = now() - interval '2 minutes' where workout_id = 'n1' and member_id = a; update public.gym_feed_posts set show_at = now() - interval '1 minute' where workout_id = 'n2' and member_id = a;
  -- Removed by the gym or hidden by reports: the numbers stay.
  update public.gym_feed_posts set removed_at = now(), removed_by = 'gym' where workout_id = 'n2' and member_id = a; got := pg_temp.f_total('n-b', a);
  update public.gym_feed_posts set removed_at = null, removed_by = null, hidden_at = now() where workout_id = 'n2' and member_id = a; got := got || pg_temp.f_total('n-b', a);
  update public.gym_feed_posts set hidden_at = null where workout_id = 'n2' and member_id = a;
  fails := fails || pg_temp.f_is('numbers removed', got, '2222');
  -- A send empties the texts of shown posts that are not the answer any more.
  perform public.member_feed_send('t239-n-a', '{"items":[]}'); had := (select string_agg(workout_id, ',') from public.gym_feed_posts where member_id = a and sum is not null);
  -- n1 waits again: an edit gives it new numbers and no new version; for a shown post the numbers of an edit are not taken.
  update public.gym_feed_posts set show_at = now() + interval '7 hours' where workout_id = 'n1' and member_id = a;
  got := pg_temp.f_send('n-a', pg_temp.f_item('edit', 'n1', 0, jsonb_build_object('sum', pg_temp.f_sum(25)))) || '/' || pg_temp.f_send('n-a', pg_temp.f_item('edit', 'n2', 0, jsonb_build_object('sum', pg_temp.f_sum(99))));
  fails := fails || pg_temp.f_is('numbers edit', concat_ws('/', had, got, (select string_agg(split_part(sum, ',', 1), ',' order by workout_id) from public.gym_feed_posts where member_id = a)), 'n2/ok 1/ok 1/25,22');
  -- n2 is hidden by the member: one less at once by the person's text; the text of n1 is put right by its edit.
  perform public.member_feed_send('t239-n-a', jsonb_build_object('sum', pg_temp.f_sum(19), 'items', jsonb_build_array(pg_temp.f_item('keep', 'n2', 0), pg_temp.f_item('edit', 'n1', 0, jsonb_build_object('sum', pg_temp.f_sum(20))))));
  got := pg_temp.f_total('n-b', a); update public.gym_feed_people set sum_at = now() - interval '5 minutes' where member_id = a; update public.gym_feed_posts set show_at = now() - interval '1 minute' where workout_id = 'n1' and member_id = a;
  fails := fails || pg_temp.f_is('numbers hidden', got || '/' || pg_temp.f_total('n-b', a) || (select coalesce(sum, '-') from public.gym_feed_posts where workout_id = 'n2' and member_id = a), '19/20-');
  -- The only post goes: the person's text, not nothing.
  perform pg_temp.f_send('n-a', pg_temp.f_item('drop', 'n1', 0));
  fails := fails || pg_temp.f_is('numbers only post gone', pg_temp.f_total('n-b', a), '19');

  -- mine: the own ids, only when asked.
  perform pg_temp.f_send('n-a', pg_temp.f_item('put', 'q1', 0)); perform pg_temp.f_send('n-b', pg_temp.f_item('put', 'z1', 0)); perform pg_temp.f_send('n-b', pg_temp.f_item('keep', 'z2', 0));
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, show_at) values (g, a, 'q29', public._feed_today() - 29, now()), (g, a, 'q30', public._feed_today() - 30, now());
  r := public.member_feed('t239-n-a', '{"mine":true}');
  fails := fails || pg_temp.f_is('numbers mine', concat_ws('/', r->'mine'->'posts', r->'mine'->'kept', (public.member_feed('t239-n-a') ? 'mine')::text, (public.member_feed('t239-n-a', '{"mine":false}') ? 'mine')::text), '["q1", "q29"]/["n2"]/false/false');
  r := public.member_feed('t239-n-b');
  fails := fails || pg_temp.f_is('numbers no id of a mate', ((r - 'mine')::text || public.member_feed_person('t239-n-b', pg_temp.f_person_id(a))::text ~ '"(q1|q29|n2|base|workout_id)"')::text, 'false');
  fails := fails || pg_temp.f_is('numbers other gym', public.member_feed_person('t239-n-o', pg_temp.f_person_id(a))::text, '{"state": "closed"}');

  -- The plan is over: with a drop, or alone, both are saved; a put alone is closed and saves nothing. Who does not share: closed.
  perform pg_temp.f_plan(g, 'n-a', jsonb_build_object('endsOn', pg_temp.f_day(20)));
  perform public.member_feed_send('t239-n-a', jsonb_build_object('sum', pg_temp.f_sum(30), 'base', day1 || ',1,1', 'items', jsonb_build_array(pg_temp.f_item('drop', 'q1', 0))));
  got := (select split_part(sum, ',', 1) || '/' || base from public.gym_feed_people where member_id = a) || '/' || pg_temp.f_try(format('select public.member_feed_send(''t239-n-a'', %L)', jsonb_build_object('sum', pg_temp.f_sum(31), 'items', jsonb_build_array(pg_temp.f_item('put', 'q7', 0)))));
  fails := fails || pg_temp.f_is('numbers plan over', got || (select split_part(sum, ',', 1) from public.gym_feed_people where member_id = a), '30/' || day1 || ',1,1/CLOSED30');
  perform public.member_feed_send('t239-n-a', jsonb_build_object('sum', pg_temp.f_sum(32)));
  fails := fails || pg_temp.f_is('numbers plan over, alone', (select split_part(sum, ',', 1) from public.gym_feed_people where member_id = a), '32');
  perform public.member_feed_off('t239-n-b');
  fails := fails || pg_temp.f_is('numbers off', pg_temp.f_try(format('select public.member_feed_send(''t239-n-b'', %L)', jsonb_build_object('sum', pg_temp.f_sum(1)))) || pg_temp.f_try('select public.member_feed_send(''nobody'', ''{}'')'), 'CLOSEDBAD_KEY');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' NUMBERS STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ the ranking, and the old list of old apps (1.11)
-- Gives a person this many workouts and kg in the past days, as "base".
create or replace function pg_temp.f_nums(p_who text, p_w int, p_kg int) returns void language sql as $$
  update public.gym_feed_people set base = (select string_agg(pg_temp.f_day(i) || ',' || least(3, p_w - (i - 1) * 3) || ',' || case when i = 1 then p_kg else 0 end, ';' order by i) from generate_series(1, (p_w + 2) / 3) i)
   where roster_id = p_who $$;
-- One list as "place roster value, ..." and the own place: "1 h-a 9,2 h-b 8 | 3 5 | 4".
create or replace function pg_temp.f_rank(p_who text, p_measure text default 'workouts', p_own jsonb default null) returns text language plpgsql as $$
declare r jsonb;
begin
  update public.gym_feed_people set asked_n = 0;
  r := public.member_ranking('t239-' || p_who, jsonb_build_object('own', p_own));
  if r->>'state' <> 'on' then return r::text; end if;
  return coalesce((select string_agg((e->>0) || ' ' || p.roster_id || ' ' || (e->>2), ',' order by (e->>0)::int) from jsonb_array_elements(r->p_measure->'top') e join public.gym_feed_people p on p.person_id = (e->>1)::bigint), '-')
    || ' | ' || coalesce((r->p_measure->'me'->>0) || ' ' || (r->p_measure->'me'->>1), '-') || ' | ' || (r->p_measure->>'of');
end $$;
-- The number of one person in the ranking of another; "-" = no row.
create or replace function pg_temp.f_num(p_who text, p_other text, p_measure text default 'workouts') returns text language sql as $$
  select coalesce(substring(pg_temp.f_rank(p_who, p_measure) from '[0-9]+ ' || p_other || ' ([0-9]+)'), '-') $$;
-- The old list as an old app reads it, both measures and the shared-workouts list, without the count of members.
create or replace function pg_temp.f_old(p_key text) returns text language sql as $$
  select (public.member_board(p_key) - 'members')::text || public.member_mate_board(p_key)::text $$;
do $$
declare fails text := ''; fails_at text; grp uuid; g uuid; g2 uuid; g3 uuid; me uuid; a uuid; b uuid; c uuid; o uuid; w uuid; old_ uuid; p bigint; r jsonb; got text; got2 text; i int; d text; t text; today date := public._feed_today();
begin
  insert into public.gym_groups(name) values ('T239 Rank') returning group_id into grp;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Rank', 'T239KA', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Rank two', 'T239KB', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Rank other', 'T239KC', 1) returning gym_id into g3;
  update public.gyms set group_id = grp, branch_no = case when gym_id = g then 1 else 2 end where gym_id in (g, g2);
  me := pg_temp.f_person(g, 'h-me', 'Meera Nair', '9829022760'); a := pg_temp.f_person(g, 'h-a', 'Asha Rao', '9829022761'); b := pg_temp.f_person(g, 'h-b', 'Bala Iyer', '9829022762'); c := pg_temp.f_person(g, 'h-c', 'Chitra Sen', '9829022763');
  perform pg_temp.f_person(g, 'h-d', 'Deepa Nair', '9829022764'); perform pg_temp.f_person(g2, 'h-e', 'Esha Pal', '9829022765'); perform pg_temp.f_person(g, 'h-f', 'Farah Ali', '9829022766');
  o := pg_temp.f_person(g3, 'h-o', 'Om Puri', '9829022767'); w := pg_temp.f_person(g, 'h-w', 'Wasim Khan', '9829022768'); old_ := pg_temp.f_person(g, 'h-old', 'Olga Das', '9829022769');
  foreach t in array array['h-me', 'h-a', 'h-b', 'h-c', 'h-d', 'h-e', 'h-f', 'h-o', 'h-w'] loop perform pg_temp.f_on(t); end loop;
  update public.gym_feed_people set on_at = now() - interval '40 days' where gym_id in (g, g2, g3);
  -- D joined the gym after E.
  update public.gym_members set joined_at = now() - interval '9 days' where roster_id = 'h-e' and gym_id = g2; update public.gym_members set joined_at = now() - interval '8 days' where roster_id = 'h-d' and gym_id = g;
  perform pg_temp.f_nums('h-a', 9, 1000); perform pg_temp.f_nums('h-b', 8, 900); perform pg_temp.f_nums('h-c', 5, 300); perform pg_temp.f_nums('h-d', 5, 200); perform pg_temp.f_nums('h-e', 5, 200); perform pg_temp.f_nums('h-f', 2, 300);
  perform pg_temp.f_nums('h-o', 30, 9000);
  -- Both branches in one list, nobody of the other gym, nobody with 0. Equal workouts: more kg, then who joined first; the same for kg.
  fails := fails || pg_temp.f_is('ranking workouts', pg_temp.f_rank('h-me'), '1 h-a 9,2 h-b 8,3 h-c 5,4 h-e 5,5 h-d 5,6 h-f 2 | - | 6');
  fails := fails || pg_temp.f_is('ranking kg', pg_temp.f_rank('h-me', 'kg'), '1 h-a 1000,2 h-b 900,3 h-c 300,4 h-f 300,5 h-e 200,6 h-d 200 | - | 6');
  -- The own numbers stand in the own answer and in nobody else's, and are not saved.
  got := pg_temp.f_rank('h-me', 'workouts', '{"w":5,"kg":250}');
  fails := fails || pg_temp.f_is('ranking own', got || ' # ' || pg_temp.f_num('h-a', 'h-me'), '1 h-a 9,2 h-b 8,3 h-c 5,4 h-me 5,5 h-e 5,6 h-d 5,7 h-f 2 | 4 5 | 7 # -');
  r := public.member_feed('t239-h-me', '{"own":{"w":5,"kg":250}}');
  fails := fails || pg_temp.f_is('ranking row in the feed', concat_ws('/', r->'rank', public.member_feed('t239-h-me')->'rank', public.member_feed('t239-h-me', '{"own":{"w":0,"kg":0}}')->'rank',
    (public.member_feed('t239-h-me', jsonb_build_object('own', '{"w":5,"kg":250}'::jsonb, 'before', jsonb_build_array(pg_temp.f_day(0), 1))) ? 'rank')::text), '[4, 7]/null/null/false');
  r := public.member_ranking('t239-h-me', '{"own":{"w":5,"kg":250}}');
  fails := fails || pg_temp.f_is('ranking answer', concat_ws('/', r->>'state', r->>'gym', r->>'count', (r->>'person' = pg_temp.f_person_id(me)::text)::text, jsonb_array_length(r->'people'), (select string_agg(distinct x->>2, ',' order by x->>2) from jsonb_array_elements(r->'people') x), r->'photos', r->>'morePhotos'),
    'on/T239 Rank/8/true/7/T239 Rank,T239 Rank two/[]/false');
  fails := fails || pg_temp.f_is('ranking what never shows', ((r - 'now')::text ~ '[0-9]{4}-[0-9]{2}|[0-9]{2}:[0-9]{2}|98290227|h-a|base|roster|member_id' or r::text like '%' || a || '%')::text, 'false');
  -- A photo comes one time.
  update public.gym_feed_people set photo = '\xffd8ff'::bytea || convert_to(repeat('x', 100), 'UTF8'), photo_v = 1 where member_id = a;
  fails := fails || pg_temp.f_is('ranking photo', jsonb_array_length(public.member_ranking('t239-h-me')->'photos') || '/' || jsonb_array_length(public.member_ranking('t239-h-me', jsonb_build_object('faces', jsonb_build_array(jsonb_build_array(pg_temp.f_person_id(a), 1))))->'photos'), '1/0');

  -- Who has no row for this reader. After each one all is as before.
  got := '';
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 'h-me', g, 'h-a'); got := got || pg_temp.f_num('h-me', 'h-a') || pg_temp.f_num('h-a', 'h-me') || pg_temp.f_num('h-b', 'h-a'); delete from public.gym_feed_blocks where by_gym = g;
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster) values (g, 'h-a', g, 'h-me'); got := got || pg_temp.f_num('h-me', 'h-a'); delete from public.gym_feed_blocks where by_gym = g;
  fails := fails || pg_temp.f_is('ranking blocked', got, '--9-');
  update public.gym_feed_people set stopped = true where member_id = a; got := pg_temp.f_rank('h-me'); update public.gym_feed_people set stopped = false where member_id = a;
  fails := fails || pg_temp.f_is('ranking stopped, places close up', got, '1 h-b 8,2 h-c 5,3 h-e 5,4 h-d 5,5 h-f 2 | - | 5');
  perform pg_temp.f_plan(g, 'h-a', jsonb_build_object('endsOn', pg_temp.f_day(16))); got := pg_temp.f_num('h-me', 'h-a'); perform pg_temp.f_plan(g, 'h-a', jsonb_build_object('endsOn', pg_temp.f_day(15))); got := got || pg_temp.f_num('h-me', 'h-a');
  fails := fails || pg_temp.f_is('ranking plan over', got, '-9');
  perform pg_temp.f_list(g, 'h-a', jsonb_build_object('dateOfBirth', pg_temp.f_day(3650))); got := pg_temp.f_num('h-me', 'h-a'); perform pg_temp.f_list(g, 'h-a', '{"dateOfBirth":null}');
  perform pg_temp.f_list(g, 'h-a', '{"archived":true}'); got := got || pg_temp.f_num('h-me', 'h-a'); perform pg_temp.f_list(g, 'h-a', '{"archived":false}'); got := got || pg_temp.f_num('h-me', 'h-a');
  fails := fails || pg_temp.f_is('ranking under 18, off the list', got, '--9');
  -- Hidden by the owner: no row for others, the own place stays.
  insert into public.gym_member_board(gym_id, member_id, hidden) values (g, a, true);
  got := pg_temp.f_num('h-me', 'h-a') || ' ' || pg_temp.f_rank('h-a', 'workouts', '{"w":9,"kg":1000}'); update public.gym_member_board set hidden = false where member_id = a;
  fails := fails || pg_temp.f_is('ranking hidden by the owner', got || ' ' || pg_temp.f_num('h-me', 'h-a'), '- 1 h-a 9,2 h-b 8,3 h-c 5,4 h-e 5,5 h-d 5,6 h-f 2 | 1 9 | 6 9');

  -- What counts for others. W has only what stands here.
  p := pg_temp.f_post('h-w', 'v1', 0, '{"kg":100}');
  update public.gym_feed_posts set show_at = now() + interval '1 minute' where post_id = p; got := pg_temp.f_num('h-me', 'h-w');
  update public.gym_feed_posts set show_at = now() - interval '1 minute' where post_id = p; got := got || pg_temp.f_num('h-me', 'h-w');
  perform pg_temp.f_send('h-w', pg_temp.f_item('put', 'v2', 0, '{"kg":50}')); got := got || pg_temp.f_num('h-me', 'h-w');
  update public.gym_feed_posts set show_at = now() where workout_id = 'v2' and member_id = w; got := got || pg_temp.f_num('h-me', 'h-w') || ' ' || pg_temp.f_num('h-me', 'h-w', 'kg');
  fails := fails || pg_temp.f_is('ranking with the post', got, '-112 150');
  update public.gym_feed_posts set removed_at = now(), removed_by = 'gym' where post_id = p; got := pg_temp.f_num('h-me', 'h-w');
  update public.gym_feed_posts set removed_at = null, removed_by = null, hidden_at = now() where post_id = p; got := got || pg_temp.f_num('h-me', 'h-w'); update public.gym_feed_posts set hidden_at = null where post_id = p;
  fails := fails || pg_temp.f_is('ranking removed post', got, '22');
  perform pg_temp.f_send('h-w', pg_temp.f_item('keep', 'v1', 0)); got := pg_temp.f_num('h-me', 'h-w') || ' ' || pg_temp.f_num('h-me', 'h-w', 'kg');
  update public.gym_feed_people set base = pg_temp.f_day(1) || ',1,70' where member_id = w; perform pg_temp.f_send('h-w', pg_temp.f_item('keep', 'v2', 0));
  fails := fails || pg_temp.f_is('ranking kept private', got || ' ' || pg_temp.f_num('h-me', 'h-w') || ' ' || pg_temp.f_num('h-me', 'h-w', 'kg'), '1 50 1 70');
  -- "base": never for today; the window is 30 days with today; 3 workouts a day at most; a day over 60,000 kg is left out.
  delete from public.gym_feed_posts where member_id = w;
  update public.gym_feed_people set base = pg_temp.f_day(0) || ',2,70' where member_id = w; got := pg_temp.f_num('h-me', 'h-w');
  update public.gym_feed_people set base = pg_temp.f_day(30) || ',2,70' where member_id = w; got := got || pg_temp.f_num('h-me', 'h-w');
  update public.gym_feed_people set base = pg_temp.f_day(29) || ',2,70' where member_id = w; got := got || pg_temp.f_num('h-me', 'h-w');
  fails := fails || pg_temp.f_is('ranking days', got, '--2');
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, kg, show_at) select g, w, 'u' || n, today - 2, 20000, now() from generate_series(1, 3) n;
  update public.gym_feed_people set base = pg_temp.f_day(2) || ',2,0;' || pg_temp.f_day(3) || ',1,5' where member_id = w; got := pg_temp.f_num('h-me', 'h-w') || ' ' || pg_temp.f_num('h-me', 'h-w', 'kg');
  update public.gym_feed_people set base = pg_temp.f_day(2) || ',2,1;' || pg_temp.f_day(3) || ',1,5' where member_id = w; got := got || ' ' || pg_temp.f_num('h-me', 'h-w') || ' ' || pg_temp.f_num('h-me', 'h-w', 'kg');
  fails := fails || pg_temp.f_is('ranking one day', got, '4 60005 1 5');
  delete from public.gym_feed_posts where member_id = w;
  -- 0 kg stands under the equal ones and is not in the list Kg lifted.
  perform pg_temp.f_nums('h-w', 5, 0);
  fails := fails || pg_temp.f_is('ranking 0 kg', pg_temp.f_rank('h-me') || pg_temp.f_num('h-me', 'h-w', 'kg'), '1 h-a 9,2 h-b 8,3 h-c 5,4 h-e 5,5 h-d 5,6 h-w 5,7 h-f 2 | - | 7-');
  update public.gym_feed_people set base = null where member_id = w;
  -- More than 10 people: 10 rows and the own place.
  for i in 1 .. 6 loop perform pg_temp.f_person(g, 'h-x' || i, 'Xen ' || i, '98291' || to_char(200 + i, 'FM00000')); perform pg_temp.f_on('h-x' || i); perform pg_temp.f_nums('h-x' || i, 4, 100 + i); end loop;
  got := pg_temp.f_rank('h-me', 'workouts', '{"w":1,"kg":10}');
  fails := fails || pg_temp.f_is('ranking 13 people', cardinality(string_to_array(split_part(got, ' | ', 1), ',')) || ' | ' || split_part(got, ' | ', 2) || ' | ' || split_part(got, ' | ', 3), '10 | 13 1 | 13');

  -- Who does not share gets a count and nothing else; closed, a wrong key and wrong questions.
  fails := fails || pg_temp.f_is('ranking off', public.member_ranking('t239-h-old', '{"own":{"w":5,"kg":250}}')::text, (public.member_feed('t239-h-old'))::text);
  fails := fails || pg_temp.f_is('ranking off keys', (select string_agg(x, ',' order by x) from jsonb_object_keys(public.member_ranking('t239-h-old')) x), 'branch,count,gym,name,state');
  update public.gym_members set phone_checked_at = null where member_id = old_; got := public.member_ranking('t239-h-old')::text; update public.gym_members set phone_checked_at = now() where member_id = old_;
  fails := fails || pg_temp.f_is('ranking not verified', got, '{"gym": "T239 Rank", "state": "verify"}');
  perform pg_temp.f_plan(g, 'h-me', jsonb_build_object('endsOn', pg_temp.f_day(20))); got := pg_temp.f_rank('h-me'); perform pg_temp.f_plan(g, 'h-me', jsonb_build_object('endsOn', pg_temp.f_day(-20)));
  fails := fails || pg_temp.f_is('ranking plan of the reader over', got, '{"gym": "T239 Rank", "state": "ended"}');
  d := pg_get_functiondef('public._feed_live()'::regprocedure);
  execute 'create or replace function public._feed_live() returns boolean language sql stable set search_path = public as ''select false''';
  got := pg_temp.f_rank('h-me'); execute d;
  fails := fails || pg_temp.f_is('ranking feed off for all', got, '{"gym": "T239 Rank", "state": "gym_off"}');
  fails := fails || pg_temp.f_is('ranking keys', pg_temp.f_try('select public.member_ranking(''nobody'')') || pg_temp.f_try('select public.member_ranking(null)'), 'BAD_KEYBAD_KEY');
  got := '';
  foreach t in array array['{"own":{"w":94,"kg":1}}', '{"own":{"w":1,"kg":1860001}}', '{"own":{"w":-1,"kg":1}}', '{"own":{"w":1.5,"kg":1}}', '{"own":{"w":"1","kg":1}}', '{"own":{"w":1}}', '{"own":[1,2]}', '[]'] loop
    got := got || pg_temp.f_try(format('select public.member_ranking(''t239-h-me'', %L)', t)) || ' ';
  end loop;
  fails := fails || pg_temp.f_is('ranking wrong questions', got, repeat('INVALID ', 8));
  update public.gym_feed_people set asked_from = null, asked_n = 0 where member_id = me;
  for i in 1 .. 60 loop t := pg_temp.f_try('select public.member_ranking(''t239-h-me'')'); end loop;
  fails := fails || pg_temp.f_is('ranking limit', t || pg_temp.f_try('select public.member_ranking(''t239-h-me'')') || pg_temp.f_try('select public.member_feed(''t239-h-me'')'), 'okSLOW_DOWNSLOW_DOWN');
  update public.gym_feed_people set asked_n = 0;

  -- THE OLD LIST. Old apps push day totals at the save. Olga has an old app and does not share: 7. Asha shares: 9 for gym mates, 20 by day totals.
  delete from public.gym_feed_people where roster_id like 'h-x%'; perform pg_temp.f_staff(g, 'Olga Owner', '9829022697', 'owner', 't239-h-own');
  update public.gym_members set joined_at = now() - interval '20 days' where member_id = old_;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) select g, old_, today - n, 1, 100 from generate_series(1, 7) n;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) select g, a, today - n, 2, 500 from generate_series(1, 10) n;
  r := public.member_board('t239-h-old');
  fails := fails || pg_temp.f_is('old list', (select string_agg(concat_ws(' ', x->>'rank', x->>'name', x->>'value', case when (x->>'me')::boolean then 'me' end), ',' order by n) from jsonb_array_elements(r->'workouts'->'top') with ordinality z(x, n)) || ' | ' || (r->'workouts'->'me'),
    '1 A member 9,2 A member 8,3 A member 7 me,4 A member 5,5 A member 5,6 A member 2 | {"rank": 3, "value": 7}');
  fails := fails || pg_temp.f_is('old list of shared workouts', (select string_agg((x->>'rank') || (x->>'name'), ',' order by n) from jsonb_array_elements(public.member_mate_board('t239-h-old')->'workouts') with ordinality z(x, n)), '1A member,2A member,3A member,4A member,5A member,6A member');
  -- The same number for the person herself on an old phone.
  fails := fails || pg_temp.f_is('old list, own row', (public.member_board('t239-h-a')->'workouts'->'me')::text, '{"rank": 1, "value": 9}');
  fails := fails || pg_temp.f_is('old list, owner', (public.owner_board('t239-h-own')->'workouts'->'top'->0->>'value') || '/' || (public.owner_board('t239-h-own')->'workouts'->'top'->0->>'memberId' = a::text)::text, '20/true');
  -- Asha saves: the day totals go up, the post waits. Nothing in the old list moves for anybody; the owner's list moves.
  update public.gym_member_board set updated_at = now() - interval '1 minute' where member_id = a;   -- else the push is taken for a double one
  got := pg_temp.f_old('t239-h-old'); got2 := pg_temp.f_old('t239-h-a');
  t := pg_temp.f_try(format('select public.member_board_push(''t239-h-a'', %L, false)', (select jsonb_agg(jsonb_build_object('d', pg_temp.f_day(n), 'w', 2, 'kg', 500)) from generate_series(0, 10) n)));
  perform pg_temp.f_send('h-a', pg_temp.f_item('put', 'old1', 0, '{"kg":500}'));
  fails := fails || pg_temp.f_is('old list at the save', concat_ws('/', t, (got = pg_temp.f_old('t239-h-old'))::text, (got2 = pg_temp.f_old('t239-h-a'))::text, public.owner_board('t239-h-own')->'workouts'->'top'->0->>'value'), 'ok/true/true/22');
  update public.gym_feed_posts set show_at = now() where workout_id = 'old1' and member_id = a;
  fails := fails || pg_temp.f_is('old list with the post', concat_ws('/', public.member_board('t239-h-old')->'workouts'->'top'->0->>'value', public.member_board('t239-h-old')->'kg'->'top'->0->>'value', pg_temp.f_num('h-b', 'h-a'), pg_temp.f_num('h-b', 'h-a', 'kg')), '10/1500/10/1500');
  -- Hidden by the owner in the old list too. A person whose feed is closed, or the feed off: the day totals, as before this file.
  update public.gym_member_board set hidden = true where member_id = a; got := public.member_board('t239-h-old')->'workouts'->'top'->0->>'value'; update public.gym_member_board set hidden = false where member_id = a;
  insert into public.gym_feed_gyms(gym_id) values (g); got := got || '/' || (public.member_board('t239-h-old')->'workouts'->'top'->0->>'value') || '/' || jsonb_array_length(public.member_board('t239-h-old')->'workouts'->'top'); delete from public.gym_feed_gyms where gym_id = g;
  perform public.member_feed_off('t239-h-a'); got := got || '/' || (public.member_board('t239-h-old')->'workouts'->'top'->0->>'value');
  fails := fails || pg_temp.f_is('old list, hidden, feed off, switch off', got, '8/22/2/22');
  -- A member who is not verified has only the own row (0225).
  update public.gym_members set phone_checked_at = null, roster_id = null where member_id = old_;
  fails := fails || pg_temp.f_is('old list, not verified', (public.member_board('t239-h-old')->'workouts')::text, '{"me": {"rank": 3, "value": 7}, "top": [{"me": true, "name": "A member", "rank": 3, "value": 7}]}');
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' RANKING STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

-- ------------------------------------------------------------------ speed (1.12)
do $$
declare fails text := ''; fails_at text; g uuid; go uuid; t0 timestamptz; ms_off numeric; ms_on numeric; ms_upd numeric; reads numeric[]; md numeric; ranks numeric[]; mdr numeric; r jsonb; r2 jsonb; jpg bytea := '\xffd8ff'::bytea || convert_to(repeat('x', 12000), 'UTF8');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T239 Speed', 'T239SP', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T239 Speed off', 'T239SQ', 1) returning gym_id into go;
  -- One small import first, so that neither of the two measured ones pays for a cold start.
  insert into public.crm_records(gym_id, kind, id, data, version) select go, 'membership', 'warm' || i, jsonb_build_object('memberId', 'warm' || i, 'startsOn', pg_temp.f_day(1), 'endsOn', pg_temp.f_day(-9)), 1 from generate_series(1, 200) i;
  execute 'set constraints all immediate';   -- else the ALTER is refused: the insert above left deferred checks open
  execute 'alter table public.crm_records disable trigger crm_records_feed_ins'; execute 'alter table public.crm_records disable trigger crm_records_feed_upd';
  t0 := clock_timestamp();
  insert into public.crm_records(gym_id, kind, id, data, version)
    select go, 'member', 'm' || i, jsonb_build_object('fullName', 'Person ' || i, 'phone', '97' || to_char(i, 'FM00000000')), 1 from generate_series(1, 2000) i
    union all select go, 'membership', 'p' || i, jsonb_build_object('memberId', 'm' || i, 'startsOn', pg_temp.f_day(20), 'endsOn', pg_temp.f_day(-20)), 1 from generate_series(1, 2000) i;
  ms_off := round(extract(epoch from clock_timestamp() - t0) * 1000);
  execute 'alter table public.crm_records enable trigger crm_records_feed_ins'; execute 'alter table public.crm_records enable trigger crm_records_feed_upd';
  t0 := clock_timestamp();
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'member', 'm' || i, jsonb_build_object('fullName', 'Person ' || i, 'phone', '96' || to_char(i, 'FM00000000')), 1 from generate_series(1, 2000) i
    union all select g, 'membership', 'p' || i, jsonb_build_object('memberId', 'm' || i, 'startsOn', pg_temp.f_day(20), 'endsOn', pg_temp.f_day(-20)), 1 from generate_series(1, 2000) i;
  ms_on := round(extract(epoch from clock_timestamp() - t0) * 1000);
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash, roster_id)
    select g, 'Person ' || i, '+9196' || to_char(i, 'FM00000000'), now(), public._hash_key('t239-v-' || i), 'm' || i from generate_series(1, 300) i;
  insert into public.gym_feed_people(member_id, gym_id, roster_id, name, phone, on_list, starts_on, ends_on, terms_version, photo, photo_v)
    select m.member_id, g, m.roster_id, 'Person P.', public._norm_phone(m.checkin_phone), true, current_date - 20, current_date + 20, 'T1', jpg, 1 from public.gym_members m where m.gym_id = g;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, kg, name, body, show_at)
    select g, p.member_id, 'w' || i, public._feed_today() - (i * 2), 50, 4000, 'Push', repeat(E'Bench Press (Barbell)\tbench_press\tw\t40x10,80x8,80x8\n', 8), now() - interval '1 hour'
      from public.gym_feed_people p, generate_series(1, 34) i where p.gym_id = g limit 10000;
  insert into public.gym_feed_likes(post_id, member_id)
    select q.post_id, p.member_id from (select post_id from public.gym_feed_posts where gym_id = g order by day desc, post_id desc limit 400) q, (select member_id from public.gym_feed_people where gym_id = g limit 30) p;
  update public.gym_feed_people set base = (select string_agg(pg_temp.f_day(i) || ',1,4000', ';') from generate_series(1, 29, 2) i), sum = pg_temp.f_sum(200), sum_at = now() where gym_id = g;
  execute 'analyze public.gym_feed_people'; execute 'analyze public.gym_feed_posts'; execute 'analyze public.gym_feed_likes';
  for i in 1 .. 5 loop
    t0 := clock_timestamp(); r := public.member_feed('t239-v-7', '{"own":{"w":20,"kg":90000}}'); reads := reads || round(extract(epoch from clock_timestamp() - t0) * 1000, 1);
    t0 := clock_timestamp(); r2 := public.member_ranking('t239-v-7', '{"own":{"w":20,"kg":90000}}'); ranks := ranks || round(extract(epoch from clock_timestamp() - t0) * 1000, 1);
  end loop;
  select percentile_disc(0.5) within group (order by x) into md from unnest(reads) x;
  select percentile_disc(0.5) within group (order by x) into mdr from unnest(ranks) x;
  -- Only for the log: the desk's import changes all 2,000 plans, 300 of them of people who share.
  t0 := clock_timestamp();
  update public.crm_records set data = data || jsonb_build_object('endsOn', pg_temp.f_day(-40)) where gym_id = g and kind = 'membership';
  ms_upd := round(extract(epoch from clock_timestamp() - t0) * 1000);
  fails := fails || pg_temp.f_is('speed whole', concat_ws('/', r->>'state', r->>'count', jsonb_array_length(r->'posts'), jsonb_array_length(r->'photos'), (select count(*) from public.gym_feed_posts where gym_id = g),
    (select count(*) from public.gym_feed_people where gym_id = g and ends_on = public._feed_today() + 40), r->'rank'->>1, r2->'workouts'->>'of', jsonb_array_length(r2->'kg'->'top')), 'on/300/40/20/10000/300/300/300/10');
  -- No fixed milliseconds (TF-610: the cloud machines are not equally fast). The measure is ms_off, the same import on this machine
  -- without our triggers (about 920 ms where one read takes 86 ms): the import at most twice as long, one read at most a quarter of it.
  fails := fails || pg_temp.f_is('speed import', case when ms_on <= 2 * ms_off then 'ok' else ms_off || ' to ' || ms_on || ' ms' end, 'ok');
  fails := fails || pg_temp.f_is('speed read', case when md * 4 <= ms_off then 'ok' else md || ' ms, import ' || ms_off || ' ms' end, 'ok');
  fails := fails || pg_temp.f_is('speed ranking', case when mdr * 4 <= ms_off then 'ok' else mdr || ' ms, import ' || ms_off || ' ms' end, 'ok');
  perform set_config('t239.times', format('import of 2,000 people and plans: triggers off %s ms, on %s ms; change of 2,000 plans with 300 sharing %s ms; member_feed %s ms (middle of %s); member_ranking %s ms (middle of %s)', ms_off, ms_on, ms_upd, md, array_to_string(reads, ', '), mdr, array_to_string(ranks, ', ')), false);
  insert into t239 values (fails, 0);
exception when others then get stacked diagnostics fails_at = pg_exception_context;
  insert into t239 values (fails || ' SPEED STOPPED:' || sqlerrm || ' AT ' || left(fails_at, 400), 0);
end $$;

do $$
declare f text; n text := current_setting('t239.n', true); ms text := coalesce(current_setting('t239.times', true), 'no times');
begin
  select string_agg(fails, '') into f from t239;
  if (select count(*) from t239) <> 13 then raise exception 'RESULT FAIL: % blocks ran, 13 are expected', (select count(*) from t239); end if;
  if f = '' then raise exception 'RESULT PASS (% checks). Times: %', n, ms; else raise exception 'RESULT FAIL:% Times: %', f, ms; end if;
end $$;
