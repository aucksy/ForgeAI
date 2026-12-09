-- "A gym added you" for a number added to a Google backup, on 0143's clock (0145, R-808 slice 1). Runs in CI after
-- every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error,
-- so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Before 0145, check 1code fails (a Google account always got NOT_PHONE_ACCOUNT) and so do 2, 3 and 4.
-- Fake numbers only (90001 45xxx); the secret here is a test value.

create or replace function pg_temp.t145_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t145_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

create or replace function pg_temp.t145_code(p_phone text) returns text
  language sql as $$
  select substr(encode(extensions.hmac('account:' || p_phone, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex'), 1, 40)
$$;

create or replace function pg_temp.t145_user(p_email text, p_via text) returns uuid
  language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at, last_sign_in_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          jsonb_build_object('via', p_via), now(), now(), now());
  return v;
end $$;

create or replace function pg_temp.t145_as(p_user uuid) returns void
  language sql as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '{"role":"service_role"}'
         else jsonb_build_object('role', 'authenticated', 'sub', p_user::text)::text end, true);
  select null::void;
$$;

do $$
declare
  n1 text := '9000145001'; n2 text := '9000145002'; n3 text := '9000145003'; n4 text := '9000145004';
  gd uuid; mid uuid; mkey text := 't145-member-key-0123456789';
  g uuid; h uuid; nobody uuid; a uuid; b uuid; c uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  r jsonb; r2 jsonb; fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  update public.phone_gym_check_settings set "on" = true;

  insert into public.gyms(name, join_code, crm_version) values ('T145 Delta', 'T145DD', 1) returning gym_id into gd;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gd, 'member', 't145-mona', jsonb_build_object('fullName', 'Mona Das', 'phone', '+91' || n1), 1),
    (gd, 'membership', 't145-mona-m', jsonb_build_object('memberId', 't145-mona',
       'startsOn', to_char(today - 60, 'YYYY-MM-DD'), 'endsOn', to_char(today + 25, 'YYYY-MM-DD'), 'cancelled', false), 1);

  -- 1. Q1: a Google member who added their number finds the gym that listed it, and links the gym's list row.
  g := pg_temp.t145_user('g145-g@example.test', 'google');
  perform pg_temp.t145_as(g);
  r := public.phone_account_link(pg_temp.t145_proof(n1, repeat('a', 32)), 'Mona');
  checks := checks + 1; fails := fails || pg_temp.t145_is('1link', r->>'linked', 'true');
  checks := checks + 1; fails := fails || pg_temp.t145_is('1code', public._phone_account_code(), pg_temp.t145_code(n1));
  r := public.phone_account_gyms('Mona');
  checks := checks + 1; fails := fails || pg_temp.t145_is('1gyms', jsonb_array_length(r->'matches')::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t145_is('1gymname', r->'matches'->0->>'gymName', 'T145 Delta');
  insert into public.gym_members(gym_id, name, key_hash) values (gd, 'Mona', public._hash_key(mkey)) returning member_id into mid;
  r := public.phone_account_claim(mkey);
  checks := checks + 1; fails := fails || pg_temp.t145_is('1claim', r->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t145_is('1phone',
    (select checkin_phone from public.gym_members where member_id = mid), '+91' || n1);

  -- 2. Critic 1: 120 days with Google sign-ins only (no number proof) -> PROVE_AGAIN; finds and links nothing.
  perform pg_temp.t145_as(null);
  update public.phone_backups set last_proved_at = now() - interval '120 days' where user_id = g;
  update auth.users set last_sign_in_at = now() where id = g;
  perform pg_temp.t145_as(g);
  checks := checks + 1; fails := fails || pg_temp.t145_is('2code', public._phone_account_code(), 'PROVE_AGAIN');
  r := public.phone_account_gyms('Mona');
  checks := checks + 1; fails := fails || pg_temp.t145_is('2gyms', r->>'error', 'PROVE_AGAIN');
  -- A number sign-in (proof) moves the clock back: found again.
  perform pg_temp.t145_as(null);
  r := public.phone_account_open(pg_temp.t145_proof(n1, repeat('b', 32)), 'Mona');
  checks := checks + 1; fails := fails || pg_temp.t145_is('2open', r->>'email', 'g145-g@example.test');
  perform pg_temp.t145_as(g);
  checks := checks + 1; fails := fails || pg_temp.t145_is('2back', public._phone_account_code(), pg_temp.t145_code(n1));

  -- 3. A number backup retired when the number was added to a Google backup: NOT_YOUR_NUMBER; the Google one: the code.
  perform pg_temp.t145_as(null);
  r := public.phone_account_open(pg_temp.t145_proof(n2, repeat('c', 32)), 'Hari');
  a := pg_temp.t145_user(r->>'email', 'phone');
  h := pg_temp.t145_user('g145-h@example.test', 'google');
  perform pg_temp.t145_as(a);
  checks := checks + 1; fails := fails || pg_temp.t145_is('3before', public._phone_account_code(), pg_temp.t145_code(n2));
  perform pg_temp.t145_as(h);
  r2 := public.phone_account_link(pg_temp.t145_proof(n2, repeat('d', 32)), 'Hari');
  checks := checks + 1; fails := fails || pg_temp.t145_is('3retired', r2->>'other_backup', '0');
  checks := checks + 1; fails := fails || pg_temp.t145_is('3google', public._phone_account_code(), pg_temp.t145_code(n2));
  perform pg_temp.t145_as(a);
  checks := checks + 1; fails := fails || pg_temp.t145_is('3old', public._phone_account_code(), 'NOT_YOUR_NUMBER');

  -- 4. Recycled number: the old holder's backup gets NOT_YOUR_NUMBER once the new holder's backup is the newest.
  perform pg_temp.t145_as(null);
  r := public.phone_account_open(pg_temp.t145_proof(n3, repeat('e', 32)), 'Ravi');
  b := pg_temp.t145_user(r->>'email', 'phone');
  update public.phone_backups set last_proved_at = now() - interval '120 days' where code = pg_temp.t145_code(n3);
  perform pg_temp.t145_as(b);
  checks := checks + 1; fails := fails || pg_temp.t145_is('4stale', public._phone_account_code(), 'PROVE_AGAIN');
  perform pg_temp.t145_as(null);
  r2 := public.phone_account_open(pg_temp.t145_proof(n3, repeat('f', 32)), 'Meena', 'new');
  c := pg_temp.t145_user(r2->>'email', 'phone');
  perform pg_temp.t145_as(b);
  checks := checks + 1; fails := fails || pg_temp.t145_is('4old', public._phone_account_code(), 'NOT_YOUR_NUMBER');
  perform pg_temp.t145_as(c);
  checks := checks + 1; fails := fails || pg_temp.t145_is('4new', public._phone_account_code(), pg_temp.t145_code(n3));

  -- 5. A Google account with no number added: as before (0100 test 7).
  nobody := pg_temp.t145_user('g145-nobody@example.test', 'google');
  perform pg_temp.t145_as(nobody);
  checks := checks + 1; fails := fails || pg_temp.t145_is('5google', public._phone_account_code(), 'NOT_PHONE_ACCOUNT');
  r := public.phone_account_gyms('Mona');
  checks := checks + 1; fails := fails || pg_temp.t145_is('5gyms', r->>'error', 'NOT_PHONE_ACCOUNT');
  -- A number account with no 0143 row yet keeps 0123's rule (its own newest account, proved lately).
  perform pg_temp.t145_as(null);
  a := pg_temp.t145_user('m-' || pg_temp.t145_code(n4) || '@phone.mettleup.fit', 'phone');
  perform pg_temp.t145_as(a);
  checks := checks + 1; fails := fails || pg_temp.t145_is('5legacy', public._phone_account_code(), pg_temp.t145_code(n4));

  perform pg_temp.t145_as(null);
  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
