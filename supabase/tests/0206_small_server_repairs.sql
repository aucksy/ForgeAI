-- 0206 (R-1265). Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor.
-- It ALWAYS ends in an error, which undoes the test rows: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Red without 0206: door, line, owner, fn, rule.
create or replace function pg_temp.t206_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
create or replace function pg_temp.t206_try(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlerrm; end $$;

do $$
declare g uuid[] := '{}'; x uuid; s uuid; i int; t timestamptz; fails text := ''; checks int := 0; has_fn boolean; keys text;
begin
  -- 1 online for 2 days; 2 no owner; 3 nothing sent up; 4 went online 2 hours ago; 5 the answer of "Put gym online" was
  -- lost, then the owner signed in on a phone and saved the gym's details there: the browser still needs its old key.
  for i in 1..5 loop
    t := now() - case when i = 4 then interval '2 hours' else interval '2 days' end;
    insert into public.gyms(name, join_code, crm_version) values ('T206 Gym ' || i, 'T206G' || i, 1) returning gym_id into x;
    g := g || x;
    insert into public.gym_owner_keys(gym_id, key_hash) values (x, public._hash_key('t206-old-key-' || i));
    if i <> 2 then
      insert into public.gym_staff(gym_id, name, phone, role, created_at) values (x, 'Owner', '987652060' || i, 'owner', t) returning staff_id into s;
      insert into public.gym_sessions(staff_id, key_hash, created_at, last_seen_at)
        values (s, public._hash_key('t206-session-' || i), t, case when i = 5 then t else t + interval '1 hour' end);
      if i = 5 then
        insert into public.gym_sessions(staff_id, key_hash, created_at, last_seen_at)
          values (s, public._hash_key('t206-phone-5'), t + interval '1 hour', now());
      end if;
    end if;
    if i <> 3 then insert into public.crm_records(gym_id, kind, id, data, version) values (x, 'gym', 'gym', '{}', 1); end if;
  end loop;

  checks := checks + 1; fails := fails || pg_temp.t206_is('door', (has_function_privilege('anon', 'public.create_gym(text)', 'execute')
    or has_function_privilege('authenticated', 'public.create_gym(text)', 'execute'))::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t206_is('join', has_function_privilege('authenticated', 'public.join_gym_by_code(text)', 'execute')::text, 'true');

  checks := checks + 1; fails := fails || pg_temp.t206_is('code', (length(public.support_make_signin_code('9876520601')->>'code'))::text, '6');
  checks := checks + 1; fails := fails || pg_temp.t206_is('line', (select string_agg(actor || '|' || gym_name || '|' || detail::text, ';')
    from public.hq_audit where gym_id = g[1] and action = 'support_signin_code'), 'database|T206 Gym 1|{"ownerPhoneEnds": "0601"}');
  checks := checks + 1; fails := fails || pg_temp.t206_is('gone', pg_temp.t206_try('select public.support_make_signin_code(''9876520699'')'), 'GONE');
  insert into public.gym_staff(gym_id, name, phone, role) values (g[4], 'Same number', '9876520603', 'owner');
  checks := checks + 1; fails := fails || pg_temp.t206_is('pick', pg_temp.t206_try('select public.support_make_signin_code(''9876520603'')'), 'PICK_GYM');
  checks := checks + 1; fails := fails || pg_temp.t206_is('oneline', (select count(*)::text from public.hq_audit where action = 'support_signin_code' and at = now()),
    case when position('support_signin_code' in pg_get_functiondef('public.support_make_signin_code(text, uuid)'::regprocedure)) > 0 then '1' else '0' end);
  checks := checks + 1; fails := fails || pg_temp.t206_is('owner', (public.owner_hq_access('t206-session-1')->'actions'->0->>'action'), 'support_signin_code');
  checks := checks + 1; fails := fails || pg_temp.t206_is('rights', (has_function_privilege('anon', 'public.support_make_signin_code(text, uuid)', 'execute')
    or not has_function_privilege('anon', 'public.owner_hq_access(text)', 'execute'))::text, 'false');

  has_fn := to_regprocedure('public._old_owner_key_tidy(uuid)') is not null;
  checks := checks + 1; fails := fails || pg_temp.t206_is('fn', has_fn::text, 'true');
  if has_fn then
    foreach x in array g loop execute 'select public._old_owner_key_tidy($1)' using x; end loop;
    select string_agg(array_position(g, k.gym_id)::text, ',' order by array_position(g, k.gym_id)) into keys
      from public.gym_owner_keys k where k.gym_id = any(g);
    checks := checks + 1; fails := fails || pg_temp.t206_is('keys', keys, '2,3,4,5');
    checks := checks + 1; fails := fails || pg_temp.t206_is('signedin', (public._owner_gym('t206-session-1') = g[1])::text, 'true');
    checks := checks + 1; fails := fails || pg_temp.t206_is('oldkey', pg_temp.t206_try('select public._owner_gym(''t206-old-key-1'')'), 'BAD_KEY');
    checks := checks + 1; fails := fails || pg_temp.t206_is('stillopens', pg_temp.t206_try('select public._owner_gym(''t206-old-key-5'')'), 'ok');
    checks := checks + 1; fails := fails || pg_temp.t206_is('fnrights', (has_function_privilege('anon', 'public._old_owner_key_tidy(uuid)', 'execute')
      or has_function_privilege('authenticated', 'public._old_owner_key_tidy(uuid)', 'execute'))::text, 'false');
  end if;
  checks := checks + 1; fails := fails || pg_temp.t206_is('rule', (select kind || '|' || run_fn from public.keep_rules where table_name = 'gym_owner_keys'), 'gym_fn|_old_owner_key_tidy');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
