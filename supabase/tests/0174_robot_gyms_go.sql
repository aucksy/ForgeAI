-- F467 (0174): the timed clean-up takes only robot gyms over 7 hours old, and HQ hides them for their first 14 hours.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked;
--   "RESULT FAIL: ..."        - the checks that failed.
-- CI only, never on the live database: it runs the real clean-up command before it undoes itself.
-- Before 0174 this test fails (no mettleup-robot-gyms job).
begin;

-- 0. The file run a second time leaves one robot job and every other timed job as it was. Undone before the checks below,
--    so they always test the newest rules.
create temp table t174_jobs on commit drop as
  select jobname, schedule, command, active, case when jobname <> 'mettleup-robot-gyms' then jobid end as id from cron.job;
savepoint before_second_run;
\ir ../migrations/0174_robot_gyms_go.sql
do $again$
declare j text;
begin
  select string_agg(distinct x.jobname, ',') into j from (
    (select * from t174_jobs except all
     select jobname, schedule, command, active, case when jobname <> 'mettleup-robot-gyms' then jobid end from cron.job)
    union all
    (select jobname, schedule, command, active, case when jobname <> 'mettleup-robot-gyms' then jobid end from cron.job
     except all select * from t174_jobs)) x;
  if j is not null then raise exception 'RESULT FAIL: 0:second run changed %', j; end if;
end $again$;
rollback to savepoint before_second_run;

do $$
declare
  fails  text := '';
  checks int := 0;
  old_at timestamptz := now() - interval '2 days';
  rob    text := '9876500001';
  cmd    text;
  base   int;
  r      jsonb;
  r_old  jsonb;
  row_   jsonb;
  ok     boolean;
  age    interval;
  names  text;
  want   text;
  d      text;
  old_g uuid; young_g uuid; g uuid; m uuid;
  keep   uuid[] := '{}';
  hidden uuid[] := '{}';
  shown  uuid[] := '{}';
  demo_g uuid;
begin
  if now() < timestamptz '2026-12-07' then raise exception 'RESULT FAIL: clock before the robot gyms'; end if;
  select command into cmd from cron.job where jobname = 'mettleup-robot-gyms';
  if cmd is null then raise exception 'RESULT FAIL: no mettleup-robot-gyms job'; end if;
  if cardinality(public._robot_gym_ids(interval '7 hours')) <> 0 then raise exception 'RESULT FAIL: robot gyms here before the test'; end if;

  -- 1. The job's own command takes a robot gym of 7 h 1 min with its people, and keeps one of 6 h 59 min.
  insert into public.gyms(name, join_code, created_at) values ('QA Invite Gym', 'T174R1', now() - interval '7 hours 1 minute') returning gym_id into old_g;
  insert into public.gym_staff(gym_id, name, phone, role) values (old_g, 'QA Owner', '9876500011', 'owner');
  insert into public.gym_members(gym_id, name, phone, key_hash) values (old_g, 'QA Member', '9876500002', extensions.digest('t174-1', 'sha256'));
  insert into public.gyms(name, join_code, created_at) values ('QA Invite Gym', 'T174R2', now() - interval '6 hours 59 minutes') returning gym_id into young_g;
  insert into public.gym_staff(gym_id, name, phone, role) values (young_g, 'QA Owner', '9876500011', 'owner');
  execute cmd;
  checks := checks + 3;
  if exists (select 1 from public.gyms where gym_id = old_g) or exists (select 1 from public.gym_staff where gym_id = old_g)
     or exists (select 1 from public.gym_members where gym_id = old_g) then fails := fails || ' 1a:old robot gym stayed'; end if;
  if not exists (select 1 from public.gyms where gym_id = young_g) then fails := fails || ' 1b:young robot gym gone'; end if;
  if (select count(*) from public.hq_audit where actor = 'f463-robot-gyms' and action = 'remove_robot_gyms' and at >= now()
        and detail->>'codes' = 'T174R1' and (detail->>'deleted')::int = 1
        and reason = 'Deleted 1 fake gym made by our test robots') <> 1 then fails := fails || ' 1c:audit'; end if;

  -- 2. Nothing to delete: nothing is written.
  execute cmd;
  checks := checks + 1;
  if not exists (select 1 from public.gyms where gym_id = young_g)
     or (select count(*) from public.hq_audit where actor = 'f463-robot-gyms' and at >= now()) <> 1 then fails := fails || ' 2:second run'; end if;

  -- 3. An age under 1 hour, or none, is refused.
  foreach age in array array[interval '59 minutes', null::interval] loop
    ok := false;
    begin perform public.hq_remove_robot_gyms(1, false, age); exception when others then ok := sqlerrm = 'AGE'; end;
    checks := checks + 1; if not ok then fails := fails || ' 3:age ' || coalesce(age::text, 'null'); end if;
  end loop;

  -- 4. A plain call still goes by 1 hour. Two gyms and a real delete: the codes come oldest first, in the plural.
  base := (public.hq_remove_robot_gyms(1, true)->>'matched')::int;
  insert into public.gyms(name, join_code, created_at) values ('QA BRAND GYM', 'T174R3', now() - interval '8 hours') returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, extensions.digest('t174-key-1', 'sha256'));
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174R4', now() - interval '9 hours') returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, extensions.digest('t174-key-2', 'sha256'));
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174R5', now() - interval '2 hours') returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner');
  checks := checks + 2;
  if (public.hq_remove_robot_gyms(1, true)->>'matched')::int <> base + 3 then fails := fails || ' 4a:plain call age'; end if;
  execute cmd;
  if (select count(*) from public.hq_audit where actor = 'f463-robot-gyms' and at >= now() and detail->>'codes' = 'T174R4,T174R3'
        and reason = 'Deleted 2 fake gyms made by our test robots') <> 1
     or not exists (select 1 from public.gyms where gym_id = g) then fails := fails || ' 4b:two gyms'; end if;

  -- 5. HQ's list: a young robot gym and a marked gym are test gyms; everything that could be real is not.
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174H1', now() - interval '1 minute') returning gym_id into g; hidden := hidden || g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner');
  perform set_config('mettleup.gym_mark', 'on', true);
  insert into public.gyms(name, join_code, is_test) values ('T174 Marked Gym', 'T174H2', true) returning gym_id into g; hidden := hidden || g;
  insert into public.gyms(name, join_code, is_demo) values ('T174 Demo Gym', 'T174H3', true) returning gym_id into demo_g;
  perform set_config('mettleup.gym_mark', 'off', true);
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174S1', now() - interval '14 hours 1 minute') returning gym_id into g; shown := shown || g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner');
  -- One minute old, like T174H1: a gym made at this very moment is never matched, so it would prove nothing.
  insert into public.gyms(name, join_code, created_at) values ('QA Fitness', 'T174S2', now() - interval '1 minute') returning gym_id into g; shown := shown || g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner');
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174S3', now() - interval '1 minute') returning gym_id into g; shown := shown || g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Real Owner', '9000174001', 'owner');
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174S4', now() - interval '1 minute') returning gym_id into g; shown := shown || g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner');
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method)
    values (g, 'starter', 'monthly', 99900, 99900, 'T174PAY001', 'upi');
  r := public.hq_gyms('t174-test@example.com');
  checks := checks + 4;
  if (select count(*) from jsonb_array_elements(r) e where (e->>'gymId')::uuid = any(hidden) and (e->>'isTest')::boolean) <> 2 then fails := fails || ' 5a:not hidden'; end if;
  if (select count(*) from jsonb_array_elements(r) e where (e->>'gymId')::uuid = any(shown) and not (e->>'isTest')::boolean and not (e->>'isDemo')::boolean) <> 4 then fails := fails || ' 5b:hidden by mistake'; end if;
  if not exists (select 1 from jsonb_array_elements(r) e where (e->>'gymId')::uuid = demo_g and (e->>'isDemo')::boolean and not (e->>'isTest')::boolean) then fails := fails || ' 5c:demo'; end if;
  if jsonb_array_length(r) <> (select count(*) from public.gyms) then fails := fails || ' 5d:a gym is missing'; end if;
  -- The same list by the text before 0174: every field but isTest is equal, and isTest differs for the 3 young robot gyms only.
  select replace(replace(pg_get_functiondef('public.hq_gyms(text)'::regprocedure),
      '(g.is_test or (g.created_at > now() - interval ''14 hours'' and g.gym_id = any((select public._robot_gym_ids(interval ''0''))::uuid[])))',
      'g.is_test'), 'FUNCTION public.hq_gyms(', 'FUNCTION public.t174_hq_gyms_before(') into d;
  checks := checks + 2;
  if position('_robot_gym_ids' in d) > 0 or position('t174_hq_gyms_before' in d) = 0 then fails := fails || ' 5e:text before 0174';
  else
    execute d;
    execute 'select public.t174_hq_gyms_before($1)' into r_old using 't174-test@example.com';
    if (select jsonb_agg(e - 'isTest' order by e->>'gymId') from jsonb_array_elements(r) e)
       is distinct from (select jsonb_agg(e - 'isTest' order by e->>'gymId') from jsonb_array_elements(r_old) e) then
      fails := fails || ' 5e:another field changed'; end if;
    select string_agg(b.join_code, ',' order by b.join_code) into names from jsonb_array_elements(r) e
      join jsonb_array_elements(r_old) o on o->>'gymId' = e->>'gymId' join public.gyms b on b.gym_id = (e->>'gymId')::uuid
     where e->'isTest' is distinct from o->'isTest';
    if names is distinct from 'T174H1,T174R2,T174R5' then fails := fails || ' 5f:' || coalesce(names, 'none'); end if;
  end if;

  -- 6. The rules run once for the whole list.
  select pg_get_functiondef('public.hq_gyms(text)'::regprocedure) into d;
  checks := checks + 1;
  if (length(d) - length(replace(d, '(select public._robot_gym_ids(', ''))) / length('(select public._robot_gym_ids(') <> 1 then fails := fails || ' 6:hq_gyms text'; end if;

  -- 7. The timed job, and the two older ones as they were.
  foreach row_ in array array['["mettleup-robot-gyms", "20 3,9,15,21 * * *"]'::jsonb, '["mettleup-copy-trash-purge", "10 * * * *"]'::jsonb,
                              '["mettleup-fee-due-alerts", "0 4 * * *"]'::jsonb] loop
    checks := checks + 1;
    if (select count(*) from cron.job where jobname = row_->>0 and schedule = row_->>1 and active) <> 1
       or (select count(*) from cron.job where jobname = row_->>0) <> 1 then fails := fails || ' 7:' || (row_->>0); end if;
  end loop;

  -- 8. Only the server key may call the tool; one version of each.
  checks := checks + 2;
  if has_function_privilege('anon', 'public.hq_remove_robot_gyms(int, boolean, interval)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_remove_robot_gyms(int, boolean, interval)', 'execute')
     or has_function_privilege('anon', 'public._robot_gym_ids(interval)', 'execute')
     or has_function_privilege('authenticated', 'public._robot_gym_ids(interval)', 'execute')
     or not has_function_privilege('service_role', 'public.hq_remove_robot_gyms(int, boolean, interval)', 'execute') then
    fails := fails || ' 8a:grants';
  end if;
  select string_agg(p.proname || ' ' || p.n, ',') into names from (select proname, count(*) n from pg_proc
    where pronamespace = 'public'::regnamespace and proname in ('_robot_gym_ids', 'hq_remove_robot_gyms') group by 1) p where p.n <> 1;
  if names is not null then fails := fails || ' 8b:' || names; end if;

  -- 9. Neighbours: a robot name and a robot owner, 2 days old, each breaking one new rule. None may be matched.
  foreach want in array array['plan', 'member', 'enquiry', 'pending', 'ticket', 'selfjoin', 'link', 'ask', 'waiting', 'nobody'] loop
    insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174N' || cardinality(keep), old_at) returning gym_id into g;
    keep := keep || g;
    if want <> 'nobody' then insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner'); end if;
    -- The same gym without its one broken rule is a robot gym, so the rule is what keeps it.
    checks := checks + 1;
    if (g = any(public._robot_gym_ids())) <> (want <> 'nobody') then fails := fails || ' 9a:' || want; end if;
    case want
      when 'plan' then
        perform set_config('forgeai.hq', 'on', true);
        update public.gyms set plan = 'pro', billing = 'yearly' where gym_id = g;
        perform set_config('forgeai.hq', 'off', true);
      when 'member' then insert into public.crm_records(gym_id, kind, id, data, version, updated_at)
        values (g, 'member', 't174', '{"fullName": "Real Member", "phone": "+919000174002"}'::jsonb, 1, old_at);
      when 'enquiry' then insert into public.crm_records(gym_id, kind, id, data, version, updated_at)
        values (g, 'enquiry', 't174', '{"name": "Real Lead", "phone": "9000174003"}'::jsonb, 1, old_at);
      when 'pending' then
        insert into public.gym_members(gym_id, name, key_hash, last_seen) values (g, 'QA Member', extensions.digest('t174-2', 'sha256'), old_at) returning member_id into m;
        insert into public.member_pending_phones(member_id, gym_id, phone) values (m, g, '9000174004');
      when 'ticket' then insert into public.join_tickets(ticket_hash, gym_id, phone, expires_at)
        values (encode(extensions.digest('t174-ticket', 'sha256'), 'hex'), g, '9000174005', now());
      when 'selfjoin' then insert into public.gym_self_joins(gym_id, enquiry_id, phone) values (g, 't174', '9000174006');
      when 'link' then
        insert into public.gym_members(gym_id, name, key_hash, last_seen) values (g, 'QA Member', extensions.digest('t174-3', 'sha256'), old_at) returning member_id into m;
        insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (g, m, 't174', '+919000174007');
      when 'ask' then insert into public.gym_page_asks(gym_id, phone) values (g, '9000174008');
      when 'waiting' then update public.gym_staff set phone_waiting = '9000174009', phone_waiting_until = now() + interval '7 days' where gym_id = g;
      else null;
    end case;
    checks := checks + 1;
    if g = any(public._robot_gym_ids()) then fails := fails || ' 9b:' || want; end if;
  end loop;
  -- The tests' other made-up range (900000xxxx) keeps a robot gym a robot gym.
  insert into public.gyms(name, join_code, created_at) values ('QA UAT Gym', 'T174P1', old_at) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'QA Owner', rob, 'owner');
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at) values (g, 'member', 't174', '{"fullName": "QA Row", "phone": "9000000293"}'::jsonb, 1, old_at);
  checks := checks + 2;
  if not g = any(public._robot_gym_ids()) then fails := fails || ' 9c:made-up range'; end if;
  -- An end date without a plan has no neighbour of its own: the table refuses it.
  ok := false;
  perform set_config('forgeai.hq', 'on', true);
  begin update public.gyms set paid_until = now() + interval '30 days' where gym_id = g; exception when check_violation then ok := true; end;
  perform set_config('forgeai.hq', 'off', true);
  checks := checks + 1; if not ok then fails := fails || ' 9e:end date without a plan'; end if;
  execute cmd;
  if (select count(*) from public.gyms where gym_id = any(keep)) <> cardinality(keep) or cardinality(keep) <> 10
     or exists (select 1 from public.gyms where gym_id = g) then fails := fails || ' 9d:after the run'; end if;
  -- HQ shows all ten, also while they are one minute old: only the broken rule keeps them on the list then.
  update public.gyms set created_at = now() - interval '1 minute' where gym_id = any(keep);
  checks := checks + 1;
  if (select count(*) from jsonb_array_elements(public.hq_gyms('t174-test@example.com')) e where (e->>'gymId')::uuid = any(keep)
        and not (e->>'isTest')::boolean and not (e->>'isDemo')::boolean) <> 10 then fails := fails || ' 9f:HQ hides a kept gym'; end if;

  -- 10. The store pictures' gym (run-store-shots.sh): never a robot gym under its picture name; renamed with its own key, it goes.
  r := public.demo_start_gym('Iron Temple Fitness');
  g := (r->>'gymId')::uuid;
  update public.gyms set created_at = now() - interval '8 hours' where gym_id = g;
  execute cmd;
  checks := checks + 2;
  if not exists (select 1 from public.gyms where gym_id = g) then fails := fails || ' 10a:gone under its picture name'; end if;
  perform public.owner_rename_gym(r->>'ownerKey', 'QA Test Gym');
  execute cmd;
  if exists (select 1 from public.gyms where gym_id = g) then fails := fails || ' 10b:renamed gym stayed'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
