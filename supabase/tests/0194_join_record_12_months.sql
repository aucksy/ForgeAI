-- The join record ends after 12 months (0194, R-1244). Runs in CI after every migration (scripts/ci/db_checks.sh);
-- not on the live database: part 9 puts a trigger on a table for a moment. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Fake numbers only (90001 94xxx); the secret here is a test value. Proof nonces must be 32 hex characters.

create or replace function pg_temp.t194_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A signed 'join' proof for the test secret (the Worker's makeProof shape).
create or replace function pg_temp.t194_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.join.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

-- The clean-up of one gym breaks (part 9).
create or replace function pg_temp.t194_break() returns trigger
  language plpgsql as $$
begin
  if old.gym_id::text = tg_argv[0] then raise exception 'T194_BROKEN'; end if;
  return old;
end $$;

do $$
declare
  gd uuid; ge uuid;
  ga uuid; gb uuid; gc uuid;
  d_today text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  old_at timestamptz := now() - interval '366 days';
  young_at timestamptz := now() - interval '364 days';
  old_join text := '9000194001'; young_join text := '9000194002';
  old_trial text := '9000194003'; young_trial text := '9000194004'; new_person text := '9000194005';
  r jsonb; x record; t text; refused boolean; fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T194 Gym', 'T194AA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T194 Other', 'T194BB', 1) returning gym_id into gb;
  insert into public.gyms(name, join_code, crm_version) values ('T194 Night', 'T194CC', 1) returning gym_id into gc;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'gym', ga::text, '{"name":"T194 Gym","joinTrialDays":3}', 1),
    (gb, 'gym', gb::text, '{"name":"T194 Other","joinTrialDays":3}', 1),
    (ga, 'enquiry', 't194-old', jsonb_build_object('id', 't194-old', 'name', 'Ravi', 'phone', '+91' || old_join, 'status', 'open'), 1),
    (ga, 'enquiry', 't194-trial', jsonb_build_object('id', 't194-trial', 'name', 'Asha', 'phone', '+91' || old_trial, 'status', 'lost'), 1);
  insert into public.gym_self_joins(gym_id, enquiry_id, phone, trial, created_at) values
    (ga, 't194-old', old_join, false, old_at),
    (ga, 't194-young', young_join, false, young_at),
    (ga, 't194-trial', old_trial, true, old_at),
    (ga, 't194-ytrial', young_trial, true, young_at),
    (gb, 't194-b-old', old_join, false, old_at),
    (gb, 't194-b-trial', old_trial, true, old_at),
    (gc, 't194-c-old', old_join, false, old_at),
    (gc, 't194-c-trial', old_trial, true, old_at);

  -- 1. With no secret nothing fails: the join request goes, the free trial stays as it is until the next night.
  delete from public.phone_code_settings;
  checks := checks + 1; fails := fails || pg_temp.t194_is('1nocode', public._trial_code(ga, old_trial), null);
  checks := checks + 1; fails := fails || pg_temp.t194_is('1count', public._self_join_tidy(ga)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t194_is('1stays', (select count(*) from public.gym_self_joins
    where gym_id = ga and trial and phone = old_trial and enquiry_id = 't194-trial' and created_at = old_at)::text, '1');

  -- 2. 366 days goes, 364 days stays; the enquiry itself stays.
  checks := checks + 1; fails := fails || pg_temp.t194_is('2old', (select count(*) from public.gym_self_joins where gym_id = ga and phone = old_join)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t194_is('2young', (select count(*) from public.gym_self_joins
    where gym_id = ga and phone = young_join and enquiry_id = 't194-young' and created_at = young_at)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t194_is('2enquiry', (select count(*) from public.crm_records
    where gym_id = ga and kind = 'enquiry' and not deleted and id in ('t194-old', 't194-trial'))::text, '2');

  -- 3. With the secret: the old free trial holds a coded number, no enquiry and only its day in India.
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  checks := checks + 1; fails := fails || pg_temp.t194_is('3count', public._self_join_tidy(ga)::text, '1');
  select * into x from public.gym_self_joins where gym_id = ga and trial and enquiry_id = '-';
  checks := checks + 1; fails := fails || pg_temp.t194_is('3code', x.phone, public._trial_code(ga, old_trial));
  checks := checks + 1; fails := fails || pg_temp.t194_is('3shape', (x.phone ~ '^c[0-9a-f]{40}$')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t194_is('3day', to_char(x.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS.US'),
    to_char(old_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') || ' 00:00:00.000000');
  checks := checks + 1; fails := fails || pg_temp.t194_is('3noplain', (select count(*) from public.gym_self_joins j
    where j.gym_id = ga and position(old_trial in to_jsonb(j)::text) > 0)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t194_is('3young', (select count(*) from public.gym_self_joins
    where gym_id = ga and trial and phone = young_trial and enquiry_id = 't194-ytrial' and created_at = young_at)::text, '1');
  -- A second run changes nothing.
  checks := checks + 1; fails := fails || pg_temp.t194_is('3again', public._self_join_tidy(ga)::text, '0');

  -- 4. Another gym is untouched; there the same number has another code.
  checks := checks + 1; fails := fails || pg_temp.t194_is('4other', (select count(*) from public.gym_self_joins
    where gym_id = gb and created_at = old_at and phone in (old_join, old_trial))::text, '2');
  checks := checks + 1; fails := fails || pg_temp.t194_is('4code', (public._trial_code(ga, old_trial) <> public._trial_code(gb, old_trial))::text, 'true');

  -- 5. One free trial for each number, by the code and by the plain number; another number gets its trial.
  r := public.self_join_send('T194AA', 'Asha Rao', pg_temp.t194_proof(old_trial, repeat('a', 32)), null, '_trial', d_today, true, true, 'en');
  checks := checks + 1; fails := fails || pg_temp.t194_is('5coded', r->>'error', 'TRIAL_USED');
  r := public.self_join_send('T194AA', 'Neha Singh', pg_temp.t194_proof(young_trial, repeat('b', 32)), null, '_trial', d_today, true, true, 'en');
  checks := checks + 1; fails := fails || pg_temp.t194_is('5plain', r->>'error', 'TRIAL_USED');
  r := public.self_join_send('T194AA', 'Omar Khan', pg_temp.t194_proof(new_person, repeat('c', 32)), null, '_trial', d_today, true, true, 'en');
  checks := checks + 1; fails := fails || pg_temp.t194_is('5new', r->>'ok', 'true');

  -- 6. Only a free trial may hold a coded number.
  refused := false;
  begin
    insert into public.gym_self_joins(gym_id, enquiry_id, phone, trial) values (ga, '-', public._trial_code(ga, new_person), false);
  exception when check_violation then refused := true;
  end;
  checks := checks + 1; fails := fails || pg_temp.t194_is('6check', refused::text, 'true');

  -- 7. The rule names a function that exists, and the nightly clean-up calls it without an error.
  select run_fn into t from public.keep_rules where table_name = 'gym_self_joins' and kind = 'gym_fn';
  checks := checks + 1; fails := fails || pg_temp.t194_is('7rule', t, '_self_join_tidy');
  checks := checks + 1; fails := fails || pg_temp.t194_is('7exists', (to_regprocedure('public.' || t || '(uuid)') is not null)::text, 'true');
  r := public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t194_is('7errors', (select count(*) from jsonb_array_elements(r->'errors') e
    where e->>'rule' = '_self_join_tidy')::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t194_is('7joingone', (select count(*) from public.gym_self_joins where gym_id = gc and not trial)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t194_is('7trialcoded', (select phone from public.gym_self_joins where gym_id = gc and trial), public._trial_code(gc, old_trial));

  -- 8. Nobody signed in, and nobody signed out, can call the two functions.
  foreach t in array array['anon', 'authenticated'] loop
    checks := checks + 2;
    fails := fails || pg_temp.t194_is('8tidy-' || t, has_function_privilege(t, 'public._self_join_tidy(uuid)', 'execute')::text, 'false');
    fails := fails || pg_temp.t194_is('8code-' || t, has_function_privilege(t, 'public._trial_code(uuid, text)', 'execute')::text, 'false');
  end loop;

  -- 9. "still works: the nightly clean-up": it breaks for one gym; that gym is named, and the other gyms still run.
  insert into public.gyms(name, join_code, crm_version) values ('T194 Broken', 'T194DD', 1) returning gym_id into gd;
  insert into public.gyms(name, join_code, crm_version) values ('T194 After', 'T194EE', 1) returning gym_id into ge;
  insert into public.gym_self_joins(gym_id, enquiry_id, phone, trial, created_at) values
    (gc, 't194-c-9', old_join, false, old_at), (gd, 't194-d-9', old_join, false, old_at), (ge, 't194-e-9', old_join, false, old_at);
  execute format('create trigger t194_break before delete on public.gym_self_joins for each row execute function pg_temp.t194_break(%L)', gd);
  r := public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t194_is('9named', (select string_agg((e->>'gym' = gd::text)::text || ' ' || (e->>'error'), ',')
    from jsonb_array_elements(r->'errors') e where e->>'rule' = '_self_join_tidy'), 'true T194_BROKEN');
  checks := checks + 1; fails := fails || pg_temp.t194_is('9broken', (select count(*) from public.gym_self_joins where gym_id = gd)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t194_is('9others', (select count(*) from public.gym_self_joins where gym_id in (gc, ge) and not trial)::text, '0');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
