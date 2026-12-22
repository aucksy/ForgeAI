-- R-1123 test (0173): one gym takes 100 new people a day on the web join page and 100 desk asks from the app. Person 31
-- and person 100 get in; person 101 is refused; another gym is not touched; the 3 a day per person stays.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0173 this test fails (31 is refused). Fake numbers only (90011 73xxx); the secret is a test value.

create or replace function pg_temp.t173_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t173_web(p_code text, p_phone text, p_nonce text) returns jsonb
  language sql as $$
  select public.self_join_send(p_code, 'Web Person', b || '.' || encode(extensions.hmac(b, 'test-secret-r1123-0123456789abcdef0123456789ab', 'sha256'), 'hex'),
           null, 't173-month', to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'), true, true, 'en', null::text)
    from (select 'v1.join.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

create or replace function pg_temp.t173_ask(p_gym uuid, p_key text, p_phone text) returns jsonb
  language plpgsql as $$
declare mid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, 'App Person', public._hash_key(p_key)) returning member_id into mid;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (mid, p_gym, p_phone);
  return public.member_ask_desk(p_key);
end $$;

do $$
declare
  g uuid; go uuid; r jsonb; fails text := ''; checks int := 0;
  ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r1123-0123456789abcdef0123456789ab');
  insert into public.gyms(name, join_code, crm_version) values ('T173 Gym', 'T173GY', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T173 Other', 'T173GX', 1) returning gym_id into go;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select x, 'plan', 't173-month', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":150000,"active":true}'::jsonb, 1
      from unnest(array[g, go]) x;

  -- 1. The web join page: 30 today, and person 31 gets in.
  insert into public.gym_self_joins(gym_id, enquiry_id, phone) select g, 'filler-' || i, '9001173999' from generate_series(1, 30) i;
  r := pg_temp.t173_web('T173GY', '9001173001', repeat('1', 32));
  checks := checks + 1; fails := fails || pg_temp.t173_is('1web31', coalesce(r->>'error', r->>'ok'), 'true');
  -- 99 today: person 100 gets in, person 101 does not. The other gym still takes people.
  insert into public.gym_self_joins(gym_id, enquiry_id, phone) select g, 'filler-' || i, '9001173999' from generate_series(31, 98) i;
  r := pg_temp.t173_web('T173GY', '9001173002', repeat('2', 32));
  checks := checks + 1; fails := fails || pg_temp.t173_is('2web100', coalesce(r->>'error', r->>'ok'), 'true');
  r := pg_temp.t173_web('T173GY', '9001173003', repeat('3', 32));
  checks := checks + 1; fails := fails || pg_temp.t173_is('3web101', r->>'error', 'TOO_MANY');
  r := pg_temp.t173_web('T173GX', '9001173004', repeat('4', 32));
  checks := checks + 1; fails := fails || pg_temp.t173_is('4webother', coalesce(r->>'error', r->>'ok'), 'true');

  -- 2. "Ask the desk to add me": the same three, counted apart from the web page.
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'enquiry', 'ask-filler-' || i, jsonb_build_object('name', 'Filler', 'phone', '9001173999', 'status', 'lost', 'createdAt', ms), 1
      from generate_series(1, 30) i;
  r := pg_temp.t173_ask(g, 't173-k31', '9001173031');
  checks := checks + 1; fails := fails || pg_temp.t173_is('5ask31', coalesce(r->>'error', r->>'sent'), 'true');
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'enquiry', 'ask-filler-' || i, jsonb_build_object('name', 'Filler', 'phone', '9001173999', 'status', 'lost', 'createdAt', ms), 1
      from generate_series(31, 98) i;
  r := pg_temp.t173_ask(g, 't173-k100', '9001173100');
  checks := checks + 1; fails := fails || pg_temp.t173_is('6ask100', coalesce(r->>'error', r->>'sent'), 'true');
  r := pg_temp.t173_ask(g, 't173-k101', '9001173101');
  checks := checks + 1; fails := fails || pg_temp.t173_is('7ask101', r->>'error', 'TOO_MANY');
  r := pg_temp.t173_ask(go, 't173-kother', '9001173102');
  checks := checks + 1; fails := fails || pg_temp.t173_is('7askother', coalesce(r->>'error', r->>'sent'), 'true');

  -- 3. One person still gets 3 asks a day.
  r := public.member_ask_desk('t173-k31');
  r := public.member_ask_desk('t173-k31');
  r := public.member_ask_desk('t173-k31');
  checks := checks + 1; fails := fails || pg_temp.t173_is('8perperson', r->>'error', 'TOO_MANY');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
