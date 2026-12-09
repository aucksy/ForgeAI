-- R-944 (fix queue A-08; 0136): every keep-for limit the privacy notice promises is kept by ONE nightly job.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."        - the checks that failed.
do $$
declare
  fails  text := '';
  checks int := 0;
  t      record;
  r      record;
  n      int;
  g      jsonb;
  gid    uuid;
begin
  -- 1. THE GUARD: every ordinary public table has a keep_rules row (a new table cannot ship without saying how long
  --    it lives), and every row names a real table and, for an age rule, a real date column.
  for t in select c.relname as name from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition loop
    checks := checks + 1;
    if not exists (select 1 from public.keep_rules k where k.table_name = t.name) then fails := fails || ' 1:no rule for ' || t.name; end if;
  end loop;
  for r in select * from public.keep_rules where kind = 'age' loop
    checks := checks + 1;
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = r.table_name and column_name = r.age_column
                    and data_type in ('timestamp with time zone', 'date')) then
      fails := fails || format(' 1b:%s.%s is not a date column', r.table_name, r.age_column);
    end if;
  end loop;

  -- 2. No database timer (G2): HQ calls the job only after a good backup, so a night with no copy deletes nothing.
  checks := checks + 1;
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from cron.job where jobname = 'mettleup-keep-rules') then fails := fails || ' 2:a database timer still runs it'; end if;

  -- 3. One day past a limit is deleted; one day inside it is kept (every simple age rule, on a real gym's rows).
  g := public.demo_start_gym('T136 Keep Gym');
  gid := (g->>'gymId')::uuid;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg)
    select gid, m.member_id, d, 1, 10 from public.gym_members m, (values (current_date - 63), (current_date - 61)) v(d)
     where m.gym_id = gid limit 2;
  perform public.hq_keep_rules_run(now());
  checks := checks + 2;
  select count(*) into n from public.gym_member_days where gym_id = gid and day = current_date - 63;
  if n <> 0 then fails := fails || ' 3a:62-day row past its limit kept'; end if;
  select count(*) into n from public.gym_member_days where gym_id = gid and day = current_date - 61;
  if n = 0 and exists (select 1 from public.gym_members where gym_id = gid) then fails := fails || ' 3b:row inside its limit deleted'; end if;

  -- 3c. A quiet gym's misuse counter goes at night too (before: only when someone signed in again).
  insert into public.gym_signin_fails(phone, at) values ('+910000013601', now() - interval '2 days'), ('+910000013602', now() - interval '1 hour');
  perform public.hq_keep_rules_run(now());
  checks := checks + 2;
  if exists (select 1 from public.gym_signin_fails where phone = '+910000013601') then fails := fails || ' 3c:2-day-old wrong sign-in kept'; end if;
  if not exists (select 1 from public.gym_signin_fails where phone = '+910000013602') then fails := fails || ' 3d:1-hour-old wrong sign-in deleted'; end if;

  -- 3e. One broken rule is reported, and every other rule still runs (G2: one error used to undo the whole night).
  insert into public.keep_rules(table_name, kind, age_column, keep_days) values ('t136_missing_table', 'age', 'at', 1);
  insert into public.gym_signin_fails(phone, at) values ('+910000013603', now() - interval '2 days');
  g := public.hq_keep_rules_run(now());
  checks := checks + 3;
  if (g->>'ok')::boolean then fails := fails || ' 3e:a broken rule was not reported'; end if;
  if not exists (select 1 from jsonb_array_elements(g->'errors') e where e->>'rule' = 't136_missing_table') then fails := fails || ' 3f:the broken rule is not named'; end if;
  if exists (select 1 from public.gym_signin_fails where phone = '+910000013603') then fails := fails || ' 3g:the other rules stopped'; end if;
  delete from public.keep_rules where table_name = 't136_missing_table';

  -- 4. Rules of kind "while linked" / "until account deleted" are never touched by the job.
  checks := checks + 1;
  if not exists (select 1 from public.gyms where gym_id = gid) then fails := fails || ' 4:the job deleted a gym'; end if;

  -- 5. The job leaves one audit row a night (so a job that stops is visible), and apps cannot call it.
  checks := checks + 2;
  if not exists (select 1 from public.hq_audit where actor = 'keep-rules' and action = 'cleanup') then fails := fails || ' 5a:no audit row'; end if;
  if has_function_privilege('anon', 'public.hq_keep_rules_run(timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_keep_rules_run(timestamptz)', 'execute') then
    fails := fails || ' 5b:apps can call it';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
