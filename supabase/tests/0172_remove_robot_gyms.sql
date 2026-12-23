-- F463 task 6.2 (0172): the one-off tool removes only robot-test gyms, never a gym that could be real.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked;
--   "RESULT FAIL: ..."        - the checks that failed.
-- CI only, never on the live database: it would hold locks on up to 502 gyms before it undoes itself.
-- Before 0172 this test fails (no hq_remove_robot_gyms).
do $$
declare
  fails  text := '';
  checks int := 0;
  old_at timestamptz := now() - interval '2 days';
  base   int;
  total  int;
  r      jsonb;
  ok     boolean;
  bad    int;
  names  text;
  r1 uuid; r2 uuid; r3 uuid; g uuid; grp uuid; m uuid; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  keep   uuid[] := '{}';
begin
  if now() < timestamptz '2026-12-07' then raise exception 'RESULT FAIL: clock before the robot gyms'; end if;
  base := (public.hq_remove_robot_gyms(1, true)->>'matched')::int;

  -- Three robot gyms, oldest first: people, terms and log rows; no staff; suspended.
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172R1', timestamptz '2026-12-03 00:00:01+00') returning gym_id into r1;
  insert into public.gyms(name, join_code, created_at) values ('QA BRAND GYM', 'T172R2', timestamptz '2026-12-03 00:00:02+00') returning gym_id into r2;
  insert into public.gyms(name, join_code, created_at) values ('QA Invite Gym', 'T172R3', timestamptz '2026-12-03 00:00:03+00') returning gym_id into r3;
  insert into public.gym_staff(gym_id, name, phone, role) values (r1, 'QA Owner', '9876500001', 'owner'), (r3, 'QA Owner', '9876500011', 'owner');
  insert into public.gym_members(gym_id, name, phone, key_hash, joined_at, last_seen) values
    (r1, 'QA Member', '+91-98765-00001', extensions.digest('t172-1', 'sha256'), timestamptz '2026-12-03 00:05+00', timestamptz '2026-12-03 00:05+00'),
    (r1, 'QA No Phone', null, extensions.digest('t172-2', 'sha256'), timestamptz '2026-12-03 00:05+00', timestamptz '2026-12-03 00:05+00');
  insert into public.gym_terms_acceptance(gym_id, terms_version, how) values (r1, '2026-10-24', 'create');
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at)
    values (r1, 'plan', 't172', '{}'::jsonb, 1, timestamptz '2026-12-03 00:05+00'), (r3, 'plan', 't172', '{}'::jsonb, 1, timestamptz '2026-12-03 00:05+00');
  delete from public.gym_access_log where gym_id in (r1, r3);
  insert into public.gym_access_log(at, gym_id, person, action) values
    (timestamptz '2026-12-03 00:05+00', r1, 'QA Owner', 'sign_in'), (timestamptz '2026-12-03 00:06+00', r1, 'QA Owner', 'push');
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = r3;
  perform set_config('forgeai.hq', 'off', true);

  -- Neighbours: each breaks exactly one rule, so each must stay.
  insert into public.gyms(name, join_code, created_at) values ('QA Fitness', 'T172K1', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172K2', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Real Owner', '9000172001', 'owner');
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172K3', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_members(gym_id, name, phone, key_hash, last_seen) values (g, 'Real Member', '+919000172002', extensions.digest('t172-3', 'sha256'), old_at);
  insert into public.gyms(name, join_code, created_at, plan, billing, paid_until) values ('QA UAT Gym', 'T172K4', old_at, 'starter', 'monthly', now() + interval '20 days') returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172K5', old_at) returning gym_id into g; keep := keep || g;
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method)
    values (g, 'starter', 'monthly', 99900, 99900, 'T172PAY001', 'upi');
  perform set_config('mettleup.gym_mark', 'on', true);
  insert into public.gyms(name, join_code, created_at, is_demo) values ('QA UAT Gym', 'T172K6', old_at, true) returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at, owner_test_gym) values ('QA UAT Gym', 'T172K7', old_at, true) returning gym_id into g; keep := keep || g;
  perform set_config('mettleup.gym_mark', 'off', true);
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'DAB8DE', old_at)
    on conflict (join_code) do update set name = excluded.name, created_at = excluded.created_at returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', '3A9DE2', old_at)
    on conflict (join_code) do update set name = excluded.name, created_at = excluded.created_at returning gym_id into g; keep := keep || g;
  insert into public.gym_groups(name) values ('T172 Group') returning group_id into grp;
  insert into public.gyms(name, join_code, created_at, group_id) values ('QA UAT Gym', 'T172K8', old_at, grp) returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172K9', now() - interval '10 minutes') returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KA', timestamptz '2026-12-02 12:00+00') returning gym_id into g; keep := keep || g;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KB', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_members(gym_id, name, key_hash, last_seen) values (g, 'Came Back', extensions.digest('t172-4', 'sha256'), now());
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KC', old_at) returning gym_id into g; keep := keep || g;
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at) values (g, 'plan', 't172', '{}'::jsonb, 1, now());
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KD', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_access_log(gym_id, person, action) values (g, 'QA Owner', 'pull_all');
  -- A Google sign-in member has no phone, only an app account.
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 't172-a-' || u || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', u2, 'authenticated', 'authenticated', 't172-b-' || u2 || '@example.invalid');
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KE', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_members(gym_id, name, key_hash, last_seen) values (g, 'Google Member', extensions.digest('t172-5', 'sha256'), old_at) returning member_id into m;
  insert into public.gym_member_signins(member_id, user_id, gym_id) values (m, u, g);
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KF', old_at) returning gym_id into g; keep := keep || g;
  insert into public.profiles(id, gym_id) values (u2, g) on conflict (id) do update set gym_id = excluded.gym_id;
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KG', old_at) returning gym_id into g; keep := keep || g;
  insert into public.member_summary(member_id, gym_id) values (u2, g);
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KH', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, last_seen) values (g, 'Real Number', '+919000172003', extensions.digest('t172-6', 'sha256'), old_at);
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KI', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_checkouts(our_ref, gym_id, kind, plan, billing, amount_paise, provider, expires_at)
    values ('mu_t172checkout01', g, 'renew', 'starter', 'monthly', 99900, 'razorpay', now());
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T172KJ', old_at) returning gym_id into g; keep := keep || g;
  insert into public.gym_payment_ledger(gym_id, plan, billing, source, reference, amount_paise, paid_until)
    values (g, 'starter', 'monthly', 'manual', 'T172LEDGER1', 99900, now());

  -- Since 0174 a robot gym needs a staff row or an owner key: with a key, each neighbour still breaks only its own rule.
  insert into public.gym_owner_keys(gym_id, key_hash)
    select x.gym_id, extensions.digest('t172-key-' || x.gym_id, 'sha256') from public.gyms x
     where (x.gym_id = r2 or x.gym_id = any(keep)) and not exists (select 1 from public.gym_staff s where s.gym_id = x.gym_id)
    on conflict do nothing;

  -- 1. The default call only counts, and counts exactly the three.
  select count(*) into total from public.gyms;
  r := public.hq_remove_robot_gyms();
  checks := checks + 3;
  if (r->>'matched')::int <> base + 3 then fails := fails || ' 1a:matched ' || r::text; end if;
  if (r->>'kept')::int <> total - base - 3 or (r->>'deleted')::int <> 0 then fails := fails || ' 1b:' || r::text; end if;
  if (select count(*) from public.gyms) <> total then fails := fails || ' 1c:dry run deleted'; end if;

  -- 2. Limits outside 1 to 500 are refused.
  foreach bad in array array[0, 501] loop
    ok := false;
    begin perform public.hq_remove_robot_gyms(bad, false); exception when others then ok := sqlerrm = 'LIMIT'; end;
    checks := checks + 1; if not ok then fails := fails || ' 2:limit ' || bad; end if;
  end loop;

  -- 3. A real call with limit 2 takes the two oldest, with everything in them.
  r := public.hq_remove_robot_gyms(2, false);
  checks := checks + 5;
  if (r->>'deleted')::int <> 2 or (r->>'accessLogDeleted')::int <> 2 or r->>'firstCode' <> 'T172R1' or r->>'lastCode' <> 'T172R2' then fails := fails || ' 3a:' || r::text; end if;
  if (r->>'kept')::int <> total - base - 3 then fails := fails || ' 3b:kept ' || r::text; end if;
  if exists (select 1 from public.gyms where gym_id in (r1, r2)) or not exists (select 1 from public.gyms where gym_id = r3) then fails := fails || ' 3c:wrong gyms'; end if;
  if exists (select 1 from public.gym_members where gym_id = r1) or exists (select 1 from public.gym_staff where gym_id = r1)
     or exists (select 1 from public.crm_records where gym_id = r1) or exists (select 1 from public.gym_terms_acceptance where gym_id = r1)
     or exists (select 1 from public.gym_access_log where gym_id = r1) then fails := fails || ' 3d:rows left'; end if;
  if (select count(*) from public.gyms) <> total - 2 then fails := fails || ' 3e:count'; end if;

  -- 4. One audit row, with codes and counts only.
  checks := checks + 1;
  if (select count(*) from public.hq_audit where actor = 'f463-robot-gyms' and at >= now()
        and detail = jsonb_build_object('deleted', 2, 'accessLogDeleted', 2, 'codes', 'T172R1,T172R2')) <> 1 then
    fails := fails || ' 4:audit';
  end if;

  -- 5. A suspended robot gym goes too; every neighbour is still there; nothing is left to remove.
  r := public.hq_remove_robot_gyms(500, false);
  checks := checks + 3;
  if exists (select 1 from public.gyms where gym_id = r3) then fails := fails || ' 5a:suspended stayed'; end if;
  select string_agg(k.id::text, ',') into names from unnest(keep) k(id) where not exists (select 1 from public.gyms x where x.gym_id = k.id);
  if names is not null or cardinality(keep) <> 21 then fails := fails || ' 5b:neighbour gone ' || coalesce(names, cardinality(keep)::text); end if;
  r := public.hq_remove_robot_gyms(500, false);
  if (r->>'matched')::int <> 0 or (r->>'deleted')::int <> 0 then fails := fails || ' 5c:' || r::text; end if;

  -- 6. Only the server key may call it.
  checks := checks + 1;
  if has_function_privilege('anon', 'public.hq_remove_robot_gyms(int, boolean, interval)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_remove_robot_gyms(int, boolean, interval)', 'execute')
     or has_function_privilege('anon', 'public._robot_gym_ids(interval)', 'execute')
     or has_function_privilege('authenticated', 'public._robot_gym_ids(interval)', 'execute')
     or not has_function_privilege('service_role', 'public.hq_remove_robot_gyms(int, boolean, interval)', 'execute') then
    fails := fails || ' 6:grants';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
