-- R-1435 (F689) test (0241): the numbers of the one public stats page. Runs in CI after every migration
-- (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so nothing stays: "RESULT PASS (n checks)" or "RESULT FAIL: ...".
-- EXAMPLES ONLY: every date and number here is made up (this repository is public).
create or replace function pg_temp.t241_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
create or replace function pg_temp.t241_as(p_role text, p_sql text) returns text language plpgsql as $$
declare v text;
begin
  execute format('set local role %I', p_role);
  execute p_sql into v;
  reset role;
  return v;
exception when others then
  reset role;
  return sqlerrm;
end $$;

do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  ask text := 'select public.public_stats_page()::text';
  fails text := ''; checks int := 0; r jsonb; want jsonb; x text; sum1 text; t0 timestamptz;
begin
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', a, 'authenticated', 'authenticated', 't241-a@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', b, 'authenticated', 'authenticated', 't241-b@example.invalid');
  delete from public.public_stats_pages;

  insert into public.member_items(member_id, kind, item_id, data, edited_at) values
    (a, 'w', 'w1', '[[
        ["c:barbell_bench_press", [[1,50,10,1],[2,60,10],[3,70,5],[4,70,8]]],
        ["c:arnold_press", [[1,10,10]]],
        ["c:barbell_bulgarian_split_squat", [[1,20,10]]],
        ["c:dumbbell_lunge", [[1,10,10]]],
        ["c:leg_press", [[1,100,10,0,null,null,"PRIVATE set note",null,null,"side"],[2,90,10]]],
        ["c:pull_up", [[1,0,12]]],
        ["c:weighted_pull_up", [[1,10,5]]],
        ["c:assisted_pull_up", [[1,-20,5]]],
        ["c:air_bike", [[1,5,5,0,null,null,null,600,2000]]],
        ["c:barbell_curl", [[1,20,10]]],
        ["x:own1", [[1,15,10]]],
        ["c:barbell_back_squat", [[1,-5,10],[2,"90",10],[3,40,10,0,null,null,null,null,null,"weird"]]]
      ], "2026-12-28", 1798430000000, "push", "manual", 1798433600000, "PRIVATE title", "PRIVATE notes"]', 1),
    (a, 'w', 'w2', '[[["c:machine_lat_pulldown", [[1,50.25,4]]]], "2026-12-21", 1797820000000, "legs"]', 1),
    (a, 'w', 'w3', '[[], "2026-12-07", 1796610000000, "PRIVATE kind", "manual", 1796615400000]', 1),
    (a, 'w', 'w4', '[[], "2025-11-03", 1762140000000, "full"]', 1),
    -- Broken or deleted: left out, and the rest stands.
    (a, 'w', 'bad1', '{not json', 1),
    (a, 'w', 'bad2', null, 1),
    (a, 'w', 'bad3', '[[], "2026-02-31", 1796610000000, "push"]', 1),
    (a, 'w', 'bad4', '[["c:leg_press"], "2026-12-28", 1796610000000, "push"]', 1),
    (a, 'w', 'bad5', '{"a": 1}', 1),
    (a, 'w', 'bad6', '[[["c:leg_press", [["one",500,10]]]], "2026-12-28", 1796610000000, "push"]', 1),
    (a, 'p', 'count', '[1,[5,"c:barbell_curl","one"],[9,"c:barbell_curl","both"],[3,"c:leg_press","nonsense","nonsense"],["x","c:barbell_bench_press","both"]]', 1),
    (a, 'x', 'own1', '["PRIVATE exercise","chest","other",0,2.5,null,null,"weight_reps","both"]', 1),
    (a, 'b', '2026-12-28', '[77.7]', 1),
    (a, 'u', 'me', '["PRIVATE name",36,180,"PRIVATE goal","x","PRIVATE gym"]', 1),
    (b, 'w', 'w1', '[[["c:barbell_bench_press", [[1,999,10]]]], "2020-01-06", 1578300000000, "upper"]', 1);
  select md5(string_agg(m::text, '|' order by m::text)) into sum1 from public.member_items m where member_id in (a, b);

  -- 1. No row = off.
  fails := fails || pg_temp.t241_is('1 no row', pg_temp.t241_as('anon', ask), '{"state": "off"}');
  checks := checks + 1;

  -- 2. The whole answer, field by field, by hand. Kilos: bench 600 + 350 + 560 (the warm-up is out), arnold 200 (x2), split
  -- squat 400 (x2), lunge 400 (x4), leg press 2000 (that set says "side") + 900, pull-up 0, weighted 50, assisted 0, bike 0,
  -- curl 400 (his list, the newest row: x2), own exercise 300 (x2), squat 0 + 0 + 400 (unknown word = as typed), pulldown 201.
  insert into public.public_stats_pages(member_id) values (a);
  want := jsonb_build_object('state', 'ok', 'v', 1, 'kg', 6761, 'workouts', 4, 'hours', 2, 'weeks', 2, 'since', '2025-11',
    'years', '[[2025,1],[2026,3]]'::jsonb,
    'best', '[["leg_press",90,10],["barbell_bench_press",70,8],["machine_lat_pulldown",50.25,4]]'::jsonb,
    'recent', '[["2026-12-28","push"],["2026-12-21","legs"],["2026-12-07","other"],["2025-11-03","full"]]'::jsonb,
    'updated', to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'));
  x := pg_temp.t241_as('anon', ask);
  if x is distinct from want::text then fails := fails || ' 2 answer:' || coalesce(x, 'null'); end if;
  if x ~* 'private|77\.7|999|example\.invalid' or strpos(x, a::text) > 0 or strpos(x, '17984') > 0 then fails := fails || ' 2 something private'; end if;
  fails := fails || pg_temp.t241_is('2 signed in', pg_temp.t241_as('authenticated', ask), want::text);
  checks := checks + 3;

  -- 3. Nobody else reaches the row or the helpers.
  foreach x in array array['anon', 'authenticated'] loop
    fails := fails || pg_temp.t241_is('3 row ' || x, pg_temp.t241_as(x, 'select count(*)::text from public.public_stats_pages'), 'permission denied for table public_stats_pages');
    fails := fails || pg_temp.t241_is('3 change ' || x, pg_temp.t241_as(x, format('update public.public_stats_pages set member_id = %L returning ''x''', b)), 'permission denied for table public_stats_pages');
    fails := fails || pg_temp.t241_is('3 helper ' || x, pg_temp.t241_as(x, format('select public._public_stats_make(%L)::text', b)), 'permission denied for function _public_stats_make');
    fails := fails || pg_temp.t241_is('3 text ' || x, pg_temp.t241_as(x, 'select public._public_stats_json(''1'')::text'), 'permission denied for function _public_stats_json');
    checks := checks + 4;
  end loop;
  checks := checks + 1;
  begin
    insert into public.public_stats_pages(only_one, member_id) values (false, b);
    fails := fails || ' 3 a second page';
  exception when check_violation then null;
  end;

  -- 4. Kept 6 hours, then made new.
  insert into public.member_items(member_id, kind, item_id, data, edited_at) values (a, 'w', 'w5', '[[], "2026-12-29", 1798520000000, "pull"]', 1);
  update public.public_stats_pages set made_at = now() - interval '5 hours 59 minutes';
  fails := fails || pg_temp.t241_is('4 kept', (pg_temp.t241_as('anon', ask))::jsonb->>'workouts', '4');
  update public.public_stats_pages set made_at = now() - interval '6 hours 1 minute';
  fails := fails || pg_temp.t241_is('4 new', (pg_temp.t241_as('anon', ask))::jsonb->>'workouts', '5');
  fails := fails || pg_temp.t241_is('4 clock', (select (made_at = now())::text from public.public_stats_pages), 'true');
  delete from public.member_items where member_id = a and item_id = 'w5';
  fails := fails || pg_temp.t241_is('4 the copy is as before', (select md5(string_agg(m::text, '|' order by m::text)) from public.member_items m where member_id in (a, b)), sum1);
  checks := checks + 4;

  -- 5. The workouts go and the login stays: off at once, and no number stays.
  update public.member_items set data = null where member_id = a and kind = 'w';
  fails := fails || pg_temp.t241_is('5 off', pg_temp.t241_as('anon', ask), '{"state": "off"}');
  fails := fails || pg_temp.t241_is('5 empty', (select (data is null and made_at is null)::text from public.public_stats_pages), 'true');
  -- Only broken workouts: off too.
  update public.member_items set data = '{' where member_id = a and item_id = 'bad1';
  fails := fails || pg_temp.t241_is('5 only broken', pg_temp.t241_as('anon', ask), '{"state": "off"}');
  checks := checks + 3;

  -- 6. Real size: 600 workouts with 12,000 sets, well inside the 3 seconds of a visitor.
  insert into public.member_items(member_id, kind, item_id, data, edited_at)
    select a, 'w', 'big' || i, jsonb_build_array((select jsonb_agg(jsonb_build_array((array['c:leg_press','c:arnold_press','c:pull_up','x:own1'])[g],
             (select jsonb_agg(jsonb_build_array(n, 50, 10)) from generate_series(1, 5) n))) from generate_series(1, 4) g),
             to_char(date '2022-01-01' + i, 'YYYY-MM-DD'), 1640975400000 + i::bigint * 86400000, 'push', 'manual', 1640979000000 + i::bigint * 86400000)::text, 1
      from generate_series(1, 600) i;
  t0 := clock_timestamp();
  r := (pg_temp.t241_as('anon', ask))::jsonb;
  -- One workout: leg press 2,500 + arnold 5,000 + pull-up with 50 kg 2,500 + own exercise 5,000.
  fails := fails || pg_temp.t241_is('6 big', (r->>'workouts') || '/' || (r->>'kg') || '/' || (r->>'hours'), '600/9000000/600');
  if clock_timestamp() - t0 > interval '2 seconds' then fails := fails || ' 6 slow:' || (clock_timestamp() - t0)::text; end if;
  checks := checks + 2;

  -- 7. The login is deleted: the row goes with it.
  delete from auth.users where id = a;
  fails := fails || pg_temp.t241_is('7 row', (select count(*)::text from public.public_stats_pages), '0');
  fails := fails || pg_temp.t241_is('7 off', pg_temp.t241_as('anon', ask), '{"state": "off"}');
  checks := checks + 2;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
