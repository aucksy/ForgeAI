-- R-1310 (0209): a new branch has the first branch's free trial and no MettleUp plan. Runs in CI after every migration.
-- It ALWAYS ends in an error, so it changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Red with the functions of 0031: the plan checks give pro/yearly and pro/lifetime.
create or replace function pg_temp.t209_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- What a branch has: status / plan / billing / paid until / days until the trial ends.
create or replace function pg_temp.t209_has(p_gym uuid) returns text
  language sql as $$
  select status || '/' || coalesce(plan, '-') || '/' || coalesce(billing, '-') || '/' || coalesce(paid_until::text, '-')
         || '/' || round(extract(epoch from trial_ends_at - now()) / 86400)::text
    from public.gyms where gym_id = p_gym
$$;

-- A gym with an owner and a front desk; HQ has checked it. Returns its id.
create or replace function pg_temp.t209_gym(p_n int, p_plan text, p_billing text, p_paid timestamptz, p_trial timestamptz) returns uuid
  language plpgsql as $$
declare g uuid; o uuid; d uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T209 Gym ' || p_n, 'T209G' || p_n, 1) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner', '987652090' || p_n, 'owner') returning staff_id into o;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk', '987652091' || p_n, 'staff') returning staff_id into d;
  insert into public.gym_sessions(staff_id, key_hash) values (o, public._hash_key('t209-owner-' || p_n)), (d, public._hash_key('t209-desk-' || p_n));
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'active', plan = p_plan, billing = p_billing, paid_until = p_paid,
                         trial_starts_at = now() - interval '60 days', trial_ends_at = p_trial
   where gym_id = g;
  perform set_config('forgeai.hq', 'off', true);
  return g;
end $$;

do $$
declare g1 uuid; g2 uuid; g3 uuid; g4 uuid; b uuid; b2 uuid; r jsonb; founders int; plans text; fails text := ''; checks int := 0; says timestamptz;
begin
  g1 := pg_temp.t209_gym(1, 'pro', 'yearly', now() + interval '300 days', now() + interval '40 days');
  g2 := pg_temp.t209_gym(2, 'pro', 'lifetime', null, now() - interval '20 days');
  g3 := pg_temp.t209_gym(3, null, null, null, now() - interval '1 day');
  g4 := pg_temp.t209_gym(4, 'starter', 'monthly', now() + interval '10 days', now() + interval '3 days');
  founders := public._founding_taken(now(), null);

  -- 1. The free trial still runs; the first branch pays yearly.
  says := (public.owner_branches('t209-owner-1')->>'newBranchTrialEndsAt')::timestamptz;
  r := public.owner_add_branch('t209-owner-1', 'T209 Branch 1B', true);
  b := (r->>'gymId')::uuid;
  fails := fails || pg_temp.t209_is('1 no plan, the first trial', pg_temp.t209_has(b), 'active/-/-/-/40');
  fails := fails || pg_temp.t209_is('1 the day the sheet said', (select (trial_ends_at = says)::text from public.gyms where gym_id = b), 'true');
  fails := fails || pg_temp.t209_is('1 the first branch keeps its plan', (select plan || '/' || billing || '/' || (paid_until = now() + interval '300 days') from public.gyms where gym_id = g1), 'pro/yearly/true');
  -- The second new branch: the first branch counts, not the one that was open (which has 90 days here).
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set trial_ends_at = now() + interval '90 days' where gym_id = b;
  perform set_config('forgeai.hq', 'off', true);
  r := public.owner_add_branch(r->>'sessionKey', 'T209 Branch 1C', false);
  fails := fails || pg_temp.t209_is('1 a third branch', pg_temp.t209_has((r->>'gymId')::uuid), 'active/-/-/-/40');
  -- HQ deletes a branch and the owner adds one: the same day, no new free months.
  perform set_config('forgeai.hq', 'on', true);
  delete from public.gyms where gym_id = (r->>'gymId')::uuid;
  perform set_config('forgeai.hq', 'off', true);
  r := public.owner_add_branch('t209-owner-1', 'T209 Branch 1D', false);
  fails := fails || pg_temp.t209_is('1 made again', pg_temp.t209_has((r->>'gymId')::uuid), 'active/-/-/-/40');
  checks := checks + 5;

  -- 2. Pro for life, the trial is over: no plan, 7 days, and no founding place is used.
  r := public.owner_add_branch('t209-owner-2', 'T209 Branch 2B', false);
  b2 := (r->>'gymId')::uuid;
  fails := fails || pg_temp.t209_is('2 no plan, 7 days', pg_temp.t209_has(b2), 'active/-/-/-/7');
  fails := fails || pg_temp.t209_is('2 founding places', public._founding_taken(now(), null)::text, founders::text);
  fails := fails || pg_temp.t209_is('2 the first branch keeps Pro for life', (select plan || '/' || billing from public.gyms where gym_id = g2), 'pro/lifetime');
  -- 3. No plan at all, the trial is over. 4. The trial ends in 3 days.
  r := public.owner_add_branch('t209-owner-3', 'T209 Branch 3B', false);
  fails := fails || pg_temp.t209_is('3 trial over, 7 days', pg_temp.t209_has((r->>'gymId')::uuid), 'active/-/-/-/7');
  r := public.owner_add_branch('t209-owner-4', 'T209 Branch 4B', false);
  fails := fails || pg_temp.t209_is('4 3 days left, 7 days', pg_temp.t209_has((r->>'gymId')::uuid), 'active/-/-/-/7');
  checks := checks + 5;

  -- 5. Only an owner reads the day. The rest of the answer is there for both.
  fails := fails || pg_temp.t209_is('5 the desk gets no day', public.owner_branches('t209-desk-1')->>'newBranchTrialEndsAt', null);
  fails := fails || pg_temp.t209_is('5 the desk gets the list', jsonb_array_length(public.owner_branches('t209-desk-1')->'branches')::text, '3');
  checks := checks + 2;

  -- 5b. R-1313: a new branch gets the highest number + 1, also when an older branch in between is gone.
  r := public.owner_add_branch('t209-owner-3', 'T209 Branch 3C', false);
  perform set_config('forgeai.hq', 'on', true);
  delete from public.gyms where group_id = (select group_id from public.gyms where gym_id = g3) and branch_no = 2;
  perform set_config('forgeai.hq', 'off', true);
  r := public.owner_add_branch('t209-owner-3', 'T209 Branch 3D', false);
  fails := fails || pg_temp.t209_is('5b number', concat_ws('/', r->>'receiptPrefix', (select branch_no from public.gyms where gym_id = (r->>'gymId')::uuid)), 'B4/4');
  checks := checks + 1;

  -- 6. HQ can put a plan on the branch.
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set plan = 'starter', billing = 'monthly', paid_until = now() + interval '1 month' where gym_id = b;
  perform set_config('forgeai.hq', 'off', true);
  fails := fails || pg_temp.t209_is('6 HQ sets a plan', (select plan from public.gyms where gym_id = b), 'starter');
  checks := checks + 1;

  -- 7. The rule for each later function: who makes a gym row gives it no paid MettleUp plan. Limit: this reads the insert
  -- only. A function that makes the row first and then updates its plan is not found here; checks 1 to 4 find it for branches.
  select string_agg(p.proname, ',' order by p.proname) into plans
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f'
     and exists (select 1 from regexp_matches(p.prosrc, 'insert\s+into\s+(?:public\.)?gyms\s*(?:as\s+\w+\s*)?\(([^)]*)\)', 'gi') m
                  where m[1] ~* '\m(plan|billing|paid_until)\M');
  fails := fails || pg_temp.t209_is('7 a function gives a plan to a new gym', plans, null);
  -- The rule is not empty: it finds the function that makes a branch.
  fails := fails || pg_temp.t209_is('7 the rule reads owner_add_branch', (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'owner_add_branch' and p.prosrc ~* 'insert\s+into\s+public\.gyms\s*\('), '1');
  checks := checks + 2;

  -- 8. Nobody outside calls the private function.
  fails := fails || pg_temp.t209_is('8 private', (has_function_privilege('anon', 'public._new_branch_trial_end(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._new_branch_trial_end(uuid)', 'execute'))::text, 'false');
  checks := checks + 1;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
