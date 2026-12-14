-- R-1060 test (0163): Find my gym (member_find_gyms) and phone sign-in (phone_sign_in_find) find a list member whose
-- plan runs today or who comes on a pass (the number alone, as before), and now also one whose plan ended within 12
-- months, starts later, or who has no plan and was added within 90 days, but ONLY when her first name on the list
-- matches the one the app sends. Such a widened row sends no end date. When nothing is found but a widened row with
-- another first name exists, member_find_gyms answers nameCheck true (the app asks for the first name once).
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0163 this test fails (the ended, future and new no-plan members are not found; no nameCheck).
-- Fake numbers only (90001060xx); the secret is a test value.

create or replace function pg_temp.t1060_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t1060_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-r1060-0123456789abcdef0123456789a', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

-- Find my gym: "<gyms found>/<first gym's endsOn>/<nameCheck>", or the error code. A fresh proof per call.
create or replace function pg_temp.t1060_find(p_label text, p_phone text, p_name text) returns text
  language plpgsql as $$
declare r jsonb := public.member_find_gyms(pg_temp.t1060_proof(p_phone, rpad(md5('f' || p_label), 32, '0')), p_name);
begin
  if r->>'ok' is distinct from 'true' then return coalesce(r->>'error', r::text); end if;
  return jsonb_array_length(r->'gyms') || '/' || coalesce(r->'gyms'->0->>'endsOn', 'null') || '/'
         || coalesce(r->>'nameCheck', 'null');
end $$;

-- Phone sign-in: "<member lines>/<first member line's endsOn>", or the error code.
create or replace function pg_temp.t1060_sign(p_label text, p_phone text, p_name text) returns text
  language plpgsql as $$
declare r jsonb := public.phone_sign_in_find(pg_temp.t1060_proof(p_phone, rpad(md5('s' || p_label), 32, '0')), p_name);
begin
  if r->>'ok' is distinct from 'true' then return coalesce(r->>'error', r::text); end if;
  return (select count(*) from jsonb_array_elements(r->'matches') e where e->>'role' = 'member') || '/'
         || coalesce((select e->>'endsOn' from jsonb_array_elements(r->'matches') e where e->>'role' = 'member' limit 1), 'null');
end $$;

do $$
declare
  g uuid;
  d date := (now() at time zone 'Asia/Kolkata')::date;
  ms_now bigint := (extract(epoch from now()) * 1000)::bigint;
  old_ms bigint := (extract(epoch from now()) * 1000)::bigint - 400::bigint * 86400000;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r1060-0123456789abcdef0123456789a');
  insert into public.gyms(name, join_code, crm_version) values ('T1060 Gym', 'T1060G', 1) returning gym_id into g;

  insert into public.crm_records(gym_id, kind, id, data, version) values
    -- 01 a running plan; 02 a plan that ended 3 months ago; 03 ended 14 months ago; 04 starts in 10 days; 05 a pass;
    -- 06 no plan, added 30 days ago; 07 no plan, added 120 days ago; 08 running plan under another first name;
    -- 09 archived, ended 3 months ago; 10 two people on one number: a running plan (Mona) and an ended one (Neel).
    (g, 'member', 't1060-01', jsonb_build_object('fullName', 'Asha Rao', 'phone', '9000106001', 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-01-m', jsonb_build_object('memberId', 't1060-01', 'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 10, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-02', jsonb_build_object('fullName', 'Bina Sharma', 'phone', '9000106002', 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-02-m', jsonb_build_object('memberId', 't1060-02', 'startsOn', to_char((d - interval '6 months')::date, 'YYYY-MM-DD'), 'endsOn', to_char((d - interval '3 months')::date, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-03', jsonb_build_object('fullName', 'Gita', 'phone', '9000106003', 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-03-m', jsonb_build_object('memberId', 't1060-03', 'startsOn', to_char((d - interval '17 months')::date, 'YYYY-MM-DD'), 'endsOn', to_char((d - interval '14 months')::date, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-04', jsonb_build_object('fullName', 'Chetan', 'phone', '9000106004', 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-04-m', jsonb_build_object('memberId', 't1060-04', 'startsOn', to_char(d + 10, 'YYYY-MM-DD'), 'endsOn', to_char(d + 40, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-05', jsonb_build_object('fullName', 'Divya', 'phone', '9000106005', 'passCompany', 'FITPASS', 'createdAt', old_ms), 1),
    (g, 'member', 't1060-06', jsonb_build_object('fullName', 'Esha', 'phone', '9000106006', 'createdAt', ms_now - 30::bigint * 86400000), 1),
    (g, 'member', 't1060-07', jsonb_build_object('fullName', 'Hari', 'phone', '9000106007', 'createdAt', ms_now - 120::bigint * 86400000), 1),
    (g, 'member', 't1060-08', jsonb_build_object('fullName', 'Kavya', 'phone', '9000106008', 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-08-m', jsonb_build_object('memberId', 't1060-08', 'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 15, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-09', jsonb_build_object('fullName', 'Isha', 'phone', '9000106009', 'archived', true, 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-09-m', jsonb_build_object('memberId', 't1060-09', 'startsOn', to_char((d - interval '6 months')::date, 'YYYY-MM-DD'), 'endsOn', to_char((d - interval '3 months')::date, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-10a', jsonb_build_object('fullName', 'Mona', 'phone', '9000106010', 'createdAt', old_ms + 1000), 1),
    (g, 'membership', 't1060-10a-m', jsonb_build_object('memberId', 't1060-10a', 'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 20, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't1060-10b', jsonb_build_object('fullName', 'Neel', 'phone', '9000106010', 'createdAt', old_ms), 1),
    (g, 'membership', 't1060-10b-m', jsonb_build_object('memberId', 't1060-10b', 'startsOn', to_char(d - 90, 'YYYY-MM-DD'), 'endsOn', to_char(d - 60, 'YYYY-MM-DD'), 'cancelled', false), 1);

  -- Find my gym
  checks := checks + 1; fails := fails || pg_temp.t1060_is('01running', pg_temp.t1060_find('01', '9000106001', 'Asha'), '1/' || to_char(d + 10, 'YYYY-MM-DD') || '/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('02ended3', pg_temp.t1060_find('02', '9000106002', 'Bina'), '1/null/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('03ended14', pg_temp.t1060_find('03', '9000106003', 'Gita'), '0/null/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('04future', pg_temp.t1060_find('04', '9000106004', 'Chetan'), '1/null/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('05pass', pg_temp.t1060_find('05', '9000106005', 'Someone'), '1/null/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('06new30', pg_temp.t1060_find('06', '9000106006', 'esha'), '1/null/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('07old120', pg_temp.t1060_find('07', '9000106007', 'Hari'), '0/null/false');
  -- A reused number: the ended plan's first name is another one -> not found; the app asks for the first name once.
  checks := checks + 1; fails := fails || pg_temp.t1060_is('08othername', pg_temp.t1060_find('08', '9000106002', 'Priya'), '0/null/true');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('09noname', pg_temp.t1060_find('09', '9000106002', ''), '0/null/true');
  -- A running plan: the number alone (0103), whatever first name.
  checks := checks + 1; fails := fails || pg_temp.t1060_is('10runother', pg_temp.t1060_find('10', '9000106008', 'Rani'), '1/' || to_char(d + 15, 'YYYY-MM-DD') || '/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('11archived', pg_temp.t1060_find('11', '9000106009', 'Isha'), '0/null/false');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('12notlisted', pg_temp.t1060_find('12', '9000106099', 'Asha'), '0/null/false');
  -- Two people on one number: the running one is picked first, so its end date shows.
  checks := checks + 1; fails := fails || pg_temp.t1060_is('13runfirst', pg_temp.t1060_find('13', '9000106010', 'Neel'), '1/' || to_char(d + 20, 'YYYY-MM-DD') || '/false');
  -- 14: nothing about a widened row's plan is sent (no endsOn, no plan words).
  checks := checks + 1; fails := fails || pg_temp.t1060_is('14nodate',
    (select string_agg(k, ',' order by k) from jsonb_object_keys(
       public.member_find_gyms(pg_temp.t1060_proof('9000106002', rpad(md5('f14'), 32, '0')), 'Bina')->'gyms'->0) k),
    'endsOn,gymId,gymName,joinCode,pass');

  -- Phone sign-in
  checks := checks + 1; fails := fails || pg_temp.t1060_is('15signrun', pg_temp.t1060_sign('15', '9000106001', 'Asha'), '1/' || to_char(d + 10, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t1060_is('16signended', pg_temp.t1060_sign('16', '9000106002', 'Bina'), '1/null');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('17signother', pg_temp.t1060_sign('17', '9000106002', 'Priya'), '0/null');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('18sign14', pg_temp.t1060_sign('18', '9000106003', 'Gita'), '0/null');
  checks := checks + 1; fails := fails || pg_temp.t1060_is('19signfuture', pg_temp.t1060_sign('19', '9000106004', 'Chetan'), '1/null');

  -- 20: both stay callable without signing in (the app calls them before an account exists); the helper does not.
  checks := checks + 1; fails := fails || pg_temp.t1060_is('20grants',
    has_function_privilege('anon', 'public.member_find_gyms(text, text)', 'execute')::text || '/'
    || has_function_privilege('anon', 'public.phone_sign_in_find(text, text)', 'execute')::text || '/'
    || has_function_privilege('anon', 'public._claim_recent_ok(public.crm_records)', 'execute')::text, 'true/true/false');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
