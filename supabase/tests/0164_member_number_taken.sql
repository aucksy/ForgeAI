-- R-1059 test (0164): member_number_taken says ONLY whether a freshly proved number is the phone sign-in of ANOTHER
-- account. Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends
-- in an error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0164 it fails at the first call (member_number_taken does not exist). Fake numbers only (90000 164xx).

create or replace function pg_temp.t164_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t164_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

create or replace function pg_temp.t164_code(p_phone text) returns text
  language sql as $$
  select substr(encode(extensions.hmac('account:' || p_phone, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex'), 1, 40)
$$;

create or replace function pg_temp.t164_user(p_email text) returns uuid
  language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at, last_sign_in_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          jsonb_build_object('via', 'phone', 'name_key', 'x'), now(), now(), now());
  return v;
end $$;

create or replace function pg_temp.t164_as(p_user uuid) returns void
  language sql as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '{"role":"anon"}' else format('{"role":"authenticated","sub":"%s"}', p_user) end, true)
$$;

do $$
declare
  taken_ph text := '9000016401'; free_ph text := '9000016402'; old_ph text := '9000016403'; link_ph text := '9000016404';
  own_ph text := '9000016405'; ret_ph text := '9000016406';
  me uuid; other uuid; old_u uuid; own_u uuid; ret_u uuid; g uuid;
  r jsonb; fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  me := pg_temp.t164_user('t164-me@example.com');
  g := pg_temp.t164_user('t164-google@example.com');
  -- Another account signs in with taken_ph (a phone-number account, as the Edge Function makes it).
  other := pg_temp.t164_user('m-' || pg_temp.t164_code(taken_ph) || '@phone.mettleup.fit');
  old_u := pg_temp.t164_user('m-' || pg_temp.t164_code(old_ph) || '@phone.mettleup.fit');
  ret_u := pg_temp.t164_user('m-' || pg_temp.t164_code(ret_ph) || '@phone.mettleup.fit');
  own_u := pg_temp.t164_user('m-' || pg_temp.t164_code(own_ph) || '@phone.mettleup.fit');
  perform public._phone_backups_tidy(pg_temp.t164_code(old_ph));
  update public.phone_backups set last_proved_at = now() - interval '120 days' where code = pg_temp.t164_code(old_ph);
  perform public._phone_backups_tidy(pg_temp.t164_code(ret_ph));
  update public.phone_backups set retired_at = now() where code = pg_temp.t164_code(ret_ph);
  -- link_ph is only linked to a Google account (0143 'link'): not a phone sign-in.
  insert into public.phone_backups(code, user_id, name_key, via) values (pg_temp.t164_code(link_ph), g, 'x', 'link');

  -- 1. Nobody signed in: SIGN_IN, never an answer.
  perform pg_temp.t164_as(null);
  r := public.member_number_taken(pg_temp.t164_proof(taken_ph, repeat('a', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('1signin', r->>'error', 'SIGN_IN');
  checks := checks + 1; fails := fails || pg_temp.t164_is('1notaken', r->>'taken', null);

  perform pg_temp.t164_as(me);
  -- 2. The number is another account's phone sign-in: taken.
  r := public.member_number_taken(pg_temp.t164_proof(taken_ph, repeat('b', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('2taken', r->>'taken', 'true');
  -- 3. Only ok and taken come back: no email, no list, no count.
  checks := checks + 1; fails := fails || pg_temp.t164_is('3keys',
    (select string_agg(k, ',' order by k) from jsonb_object_keys(r) k), 'ok,taken');
  -- 4. A number nobody signs in with: not taken.
  r := public.member_number_taken(pg_temp.t164_proof(free_ph, repeat('c', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('4free', r->>'taken', 'false');
  -- 5. Not proved for 120 days (a recycled number): not taken.
  r := public.member_number_taken(pg_temp.t164_proof(old_ph, repeat('d', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('5old', r->>'taken', 'false');
  -- 6. Only linked to a Google account: not a phone sign-in, not taken.
  r := public.member_number_taken(pg_temp.t164_proof(link_ph, repeat('e', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('6link', r->>'taken', 'false');
  -- 7. A retired backup: not taken.
  r := public.member_number_taken(pg_temp.t164_proof(ret_ph, repeat('f', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('7retired', r->>'taken', 'false');
  -- 8. Her own phone account: never "another account".
  perform pg_temp.t164_as(own_u);
  r := public.member_number_taken(pg_temp.t164_proof(own_ph, repeat('1', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('8own', r->>'taken', 'false');
  -- 9. A bad proof: BAD_PROOF.
  perform pg_temp.t164_as(me);
  r := public.member_number_taken('v1.member.9000016401.1.' || repeat('2', 32) || '.' || repeat('0', 64));
  checks := checks + 1; fails := fails || pg_temp.t164_is('9bad', r->>'error', 'BAD_PROOF');
  -- 10. The proof is only looked at, never used up (the join uses it next).
  checks := checks + 1; fails := fails || pg_temp.t164_is('10notused',
    (select count(*) from public.phone_proofs_used where nonce = repeat('b', 32))::text, '0');
  -- 11. anon may not call it at all.
  checks := checks + 1; fails := fails || pg_temp.t164_is('11anon',
    has_function_privilege('anon', 'public.member_number_taken(text)', 'execute')::text, 'false');
  -- 12. 0171: the same taken number, listed as the owner's own test number: never "another account"; a bad proof still fails.
  update public.phone_code_settings set owner_test_codes = array[pg_temp.t164_code(taken_ph)];
  r := public.member_number_taken(pg_temp.t164_proof(taken_ph, repeat('3', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('12listed', r->>'taken', 'false');
  r := public.member_number_taken('v1.member.9000016401.1.' || repeat('4', 32) || '.' || repeat('0', 64));
  checks := checks + 1; fails := fails || pg_temp.t164_is('12bad', r->>'error', 'BAD_PROOF');
  update public.phone_code_settings set owner_test_codes = '{}';
  r := public.member_number_taken(pg_temp.t164_proof(taken_ph, repeat('5', 32)));
  checks := checks + 1; fails := fails || pg_temp.t164_is('12unlisted', r->>'taken', 'true');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
