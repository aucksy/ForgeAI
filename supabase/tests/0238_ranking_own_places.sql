-- 0238: each person has an own place in the gym's ranking (F670). ALWAYS ends in an error: "RESULT PASS (n checks)" or "RESULT FAIL: ...".
create or replace function pg_temp.t238_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end $$;
-- A list as "place name value, ...": the names of this gym are one word and shown, so a row is one person for sure.
create or replace function pg_temp.t238_list(j jsonb) returns text language sql as $$
  select coalesce(string_agg((e->>'rank') || ' ' || split_part(e->>'name', ' ', 1) || ' ' || trim_scale((e->>'value')::numeric)::text, ', ' order by n), 'none')
    from jsonb_array_elements(j->'top') with ordinality x(e, n) $$;
create or replace function pg_temp.t238_me(j jsonb) returns text language sql as $$
  select coalesce((j->'me'->>'rank') || ' ' || trim_scale((j->'me'->>'value')::numeric)::text, 'none') $$;
do $$
declare
  g uuid; o text := 't238-owner'; ids uuid[] := '{}'; id_ uuid; i int; r jsonb; s jsonb; w jsonb; fails text := ''; checks int := 0;
  today date := (now() at time zone 'Asia/Kolkata')::date; joined timestamptz := now() - interval '20 days'; bad int;
  names text[] := array['Asha','Bina','Chetan','Dev','Esha','Farhan','Gita','Hari','Isha','Jaya','Kabir','Lata'];
  --                     9      8      5 more  5       5 less   4 kg    4 kg     3 first  3 same   3 same  2 no kg 2 kg
  wk int[]      := array[9,     8,     5,      5,      5,       4,      4,       3,       3,       3,      2,      2];
  kg numeric[]  := array[900,   9000,  700,    600,    500,     400,    400,     300,     300,     300,    0,      10];
  -- Farhan joined after Gita. Hari joined first of the three; Isha and Jaya at the same moment (then the id decides).
  days int[]    := array[1,     2,     3,      4,      5,       9,      6,       7,       8,       8,      10,     11];
  third text; fourth text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T238 Gym', 'T238GY', 1) returning gym_id into g;
  for i in 1..12 loop
    insert into public.gym_members(gym_id, name, key_hash, joined_at, phone_checked_at)
      values (g, names[i] || ' Test', public._hash_key('t238-' || lower(names[i])), joined + days[i] * interval '1 hour', now()) returning member_id into id_;
    ids := ids || id_;
    insert into public.gym_member_board(gym_id, member_id, show_name) values (g, id_, true);
    -- At most 3 workouts a day; the kg all on the first day.
    for k in 0..((wk[i] - 1) / 3) loop
      insert into public.gym_member_days(gym_id, member_id, day, workouts, kg)
        values (g, id_, today - k, least(3, wk[i] - 3 * k), case when k = 0 then kg[i] else 0 end);
    end loop;
  end loop;
  third := case when ids[9] < ids[10] then 'Isha' else 'Jaya' end; fourth := case when third = 'Isha' then 'Jaya' else 'Isha' end;

  -- 1. Equal workouts: more kg stands higher, each person has an own place (his picture: three members were all "3rd").
  r := public.member_board('t238-dev');
  checks := checks + 1; fails := fails || pg_temp.t238_is('1workouts', pg_temp.t238_list(r->'workouts'),
    '1 Asha 9, 2 Bina 8, 3 Chetan 5, 4 Dev 5, 5 Esha 5, 6 Gita 4, 7 Farhan 4, 8 Hari 3, 9 ' || third || ' 3, 10 ' || fourth || ' 3');
  -- 2. The same for kg: equal kg, then more workouts, then who joined first, then the id. Kabir has no kg: no row.
  checks := checks + 1; fails := fails || pg_temp.t238_is('2kg', pg_temp.t238_list(r->'kg'),
    '1 Bina 9000, 2 Asha 900, 3 Chetan 700, 4 Dev 600, 5 Esha 500, 6 Gita 400, 7 Farhan 400, 8 Hari 300, 9 ' || third || ' 300, 10 ' || fourth || ' 300');
  update public.gym_member_days set kg = 700 where member_id = ids[2] and day = today;
  checks := checks + 1; fails := fails || pg_temp.t238_is('2equalkg', left(pg_temp.t238_list(public.member_board('t238-dev')->'kg'), 38), '1 Asha 900, 2 Bina 700, 3 Chetan 700, ');
  update public.gym_member_days set kg = 9000 where member_id = ids[2] and day = today;
  -- 3. Two reads give the same order, also for two people who joined at the same moment.
  checks := checks + 1; fails := fails || pg_temp.t238_is('3again', (public.member_board('t238-dev')->'workouts'->'top')::text, (r->'workouts'->'top')::text);
  -- 4. 2 workouts with 0 kg stand under 2 workouts with kg, outside the first ten too.
  checks := checks + 1; fails := fails || pg_temp.t238_is('4lata', pg_temp.t238_me(public.member_board('t238-lata')->'workouts'), '11 2');
  checks := checks + 1; fails := fails || pg_temp.t238_is('4kabir', pg_temp.t238_me(public.member_board('t238-kabir')->'workouts'), '12 2');
  checks := checks + 1; fails := fails || pg_temp.t238_is('4kabirkg', pg_temp.t238_me(public.member_board('t238-kabir')->'kg'), 'none');
  -- 5. For each member and both lists: "You: 4th" says the place of the own row.
  bad := 0;
  for i in 1..10 loop
    r := public.member_board('t238-' || lower(names[i]));
    if (r->'workouts'->'me'->>'rank') is distinct from (select e->>'rank' from jsonb_array_elements(r->'workouts'->'top') e where (e->>'me')::boolean) then bad := bad + 1; end if;
    if (r->'kg'->'me'->>'rank') is distinct from (select e->>'rank' from jsonb_array_elements(r->'kg'->'top') e where (e->>'me')::boolean) then bad := bad + 1; end if;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t238_is('5own', bad::text, '0');
  -- 6. The list of shared workouts has the same people in the same rows (an old app pairs them by row, place and name).
  r := public.member_board('t238-dev'); s := public.member_mate_board('t238-dev');
  checks := checks + 1; fails := fails || pg_temp.t238_is('6mates', (select string_agg((e->>'rank') || (e->>'name'), ',' order by n) from jsonb_array_elements(s->'workouts') with ordinality x(e, n)),
    (select string_agg((e->>'rank') || (e->>'name'), ',' order by n) from jsonb_array_elements(r->'workouts'->'top') with ordinality x(e, n)));
  checks := checks + 1; fails := fails || pg_temp.t238_is('6mateskg', (select string_agg((e->>'rank') || (e->>'name'), ',' order by n) from jsonb_array_elements(s->'kg') with ordinality x(e, n)),
    (select string_agg((e->>'rank') || (e->>'name'), ',' order by n) from jsonb_array_elements(r->'kg'->'top') with ordinality x(e, n)));
  -- 7. The gym hid Chetan: in no member's list, sees the own place, and stands in the owner's list at the full place.
  update public.gym_member_board set hidden = true where member_id = ids[3];
  checks := checks + 1; fails := fails || pg_temp.t238_is('7others', left(pg_temp.t238_list(public.member_board('t238-dev')->'workouts'), 40), '1 Asha 9, 2 Bina 8, 3 Dev 5, 4 Esha 5, 5');
  checks := checks + 1; fails := fails || pg_temp.t238_is('7mine', pg_temp.t238_me(public.member_board('t238-chetan')->'workouts'), '3 5');
  checks := checks + 1; fails := fails || pg_temp.t238_is('7esha', pg_temp.t238_me(public.member_board('t238-esha')->'workouts'), '4 5');
  w := public._board_top(g, 'workouts', null, true);
  checks := checks + 1; fails := fails || pg_temp.t238_is('7owner', left(pg_temp.t238_list(w), 43) || '/' || (w->'top'->2->>'hidden') || '/' || (w->'top'->3->>'hidden'), '1 Asha 9, 2 Bina 8, 3 Chetan 5, 4 Dev 5, 5 /true/false');
  update public.gym_member_board set hidden = false where member_id = ids[3];
  -- 8. A member who is not verified gets only the own row, with the own place (0225).
  update public.gym_members set phone_checked_at = null where member_id = ids[5];
  checks := checks + 1; fails := fails || pg_temp.t238_is('8notverified', pg_temp.t238_list(public.member_board('t238-esha')->'workouts') || '/' || pg_temp.t238_me(public.member_board('t238-esha')->'workouts'), '5 Esha 5/5 5');
  -- 9. Nobody outside can call the new function.
  checks := checks + 1; fails := fails || pg_temp.t238_is('9grants', (select string_agg(has_function_privilege('anon', p.oid, 'execute')::text || has_function_privilege('authenticated', p.oid, 'execute')::text, ',')
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_board_order', '_board_top', '_mate_top')), 'falsefalse,falsefalse,falsefalse');
  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
