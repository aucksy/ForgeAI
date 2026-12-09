-- R-950 slice 3 test (0148): the join photo. Kept only with a kept request, only a small JPEG, read only by that gym's
-- own key, never by anyone else, and deleted by the nightly keep-rules job 30 days after it was sent.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).
-- Fake numbers only (90000 95xxx); the secret here is a test value. Proof nonces must be 32 hex characters.

create or replace function pg_temp.t951_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t951_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.join.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

do $$
declare
  ga uuid; gb uuid; ka text := 't951-owner-key-a'; kb text := 't951-owner-key-b';
  d_today text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  ravi text := '9000095001'; asha text := '9000095002'; neha text := '9000095003'; kiran text := '9000095004';
  pic text := '/9j/' || repeat('QUJD', 60);       -- a small JPEG's base64 shape (the check reads the shape only)
  pic2 text := '/9j/' || repeat('REVG', 60);
  r1 jsonb; r2 jsonb; n int; e1 text; bad boolean;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');

  insert into public.gyms(name, join_code, crm_version) values ('T951 Gym', 'T951AA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T951 Other', 'T951BB', 1) returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(ka)), (gb, public._hash_key(kb));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'gym', ga::text, '{"name":"T951 Gym"}', 1),
    (ga, 'plan', 't951-month', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":150000,"active":true}', 1);

  -- 1. A request with a photo: the request is the usual one, and its photo is kept for THAT enquiry.
  r1 := public.self_join_send('T951AA', 'Ravi Kumar', pg_temp.t951_proof(ravi, repeat('a', 32)), 'male', 't951-month', d_today,
                              true, true, 'en', null, 'act9510001-0a1b2c3d', pic);
  e1 := r1->>'enquiryId';
  checks := checks + 1; fails := fails || pg_temp.t951_is('1ok', r1->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('1said', r1->>'photo', 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('1kept',
    (select count(*)::text from public.join_photos where gym_id = ga and enquiry_id = e1 and photo = pic), '1');

  -- 2. The same request again (its answer was lost): the first answer, still one photo.
  r2 := public.self_join_send('T951AA', 'Ravi Kumar', pg_temp.t951_proof(ravi, repeat('a', 32)), 'male', 't951-month', d_today,
                              true, true, 'en', null, 'act9510001-0a1b2c3d', pic);
  checks := checks + 1; fails := fails || pg_temp.t951_is('2same', (r2->>'enquiryId') || '/' || (r2->>'again'), e1 || '/true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('2one', (select count(*)::text from public.join_photos where gym_id = ga), '1');

  -- 3. The gym's own key reads it; another gym's key gets nothing; no key is refused.
  checks := checks + 1; fails := fails || pg_temp.t951_is('3own', public.owner_join_photo(ka, e1)->>'photo', pic);
  checks := checks + 1; fails := fails || pg_temp.t951_is('3other', public.owner_join_photo(kb, e1)::text, '{}');
  checks := checks + 1; fails := fails || pg_temp.t951_is('3none', public.owner_join_photo(ka, 'join-nobody')::text, '{}');
  bad := false;
  begin
    perform public.owner_join_photo('t951-wrong-key', e1);
  exception when others then bad := sqlerrm like '%BAD_KEY%';
  end;
  checks := checks + 1; fails := fails || pg_temp.t951_is('3badkey', bad::text, 'true');

  -- 4. Not a small JPEG (a PNG, too big, or junk): the request is kept, the photo is not (never a refusal).
  r1 := public.self_join_send('T951AA', 'Asha Rao', pg_temp.t951_proof(asha, repeat('b', 32)), null, 't951-month', d_today,
                              true, true, 'en', null, 'act9510002-0a1b2c3d', 'iVBORw0KGgo' || repeat('A', 200));
  checks := checks + 1; fails := fails || pg_temp.t951_is('4ok', r1->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('4nophoto', coalesce(r1->>'photo', 'none'), 'none');
  r1 := public.self_join_send('T951AA', 'Neha Singh', pg_temp.t951_proof(neha, repeat('c', 32)), null, 't951-month', d_today,
                              true, true, 'en', null, 'act9510003-0a1b2c3d', '/9j/' || repeat('A', 80000));
  checks := checks + 1; fails := fails || pg_temp.t951_is('4big', coalesce(r1->>'photo', 'none') || '/' || (r1->>'ok'), 'none/true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('4count', (select count(*)::text from public.join_photos where gym_id = ga), '1');

  -- 5. A refused request (a plan that is not the gym's) keeps no photo; a bot (hidden box filled) keeps nothing.
  r1 := public.self_join_send('T951AA', 'Kiran Das', pg_temp.t951_proof(kiran, repeat('d', 32)), null, 'not-a-plan', d_today,
                              true, true, 'en', null, 'act9510004-0a1b2c3d', pic2);
  checks := checks + 1; fails := fails || pg_temp.t951_is('5refused', r1->>'error', 'BAD_PLAN');
  r1 := public.self_join_send('T951AA', 'Kiran Das', pg_temp.t951_proof(kiran, repeat('e', 32)), null, 't951-month', d_today,
                              true, true, 'en', 'http://spam.example', 'act9510005-0a1b2c3d', pic2);
  checks := checks + 1; fails := fails || pg_temp.t951_is('5bot', r1->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('5none', (select count(*)::text from public.join_photos where photo = pic2), '0');

  -- 6. The person sends again (a new tap) for the same open enquiry with a new photo: the photo is replaced.
  r1 := public.self_join_send('T951AA', 'Ravi Kumar', pg_temp.t951_proof(ravi, repeat('f', 32)), 'male', 't951-month', d_today,
                              true, true, 'en', null, 'act9510006-0a1b2c3d', pic2);
  checks := checks + 1; fails := fails || pg_temp.t951_is('6linked', (r1->>'enquiryId') || '/' || (r1->>'linked'), e1 || '/true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('6new', public.owner_join_photo(ka, e1)->>'photo', pic2);

  -- 7. 30 days after it was sent it is gone: not shown, and deleted by the nightly keep-rules job.
  checks := checks + 1; fails := fails || pg_temp.t951_is('7rule',
    (select kind || '/' || age_column || '/' || keep_days from public.keep_rules where table_name = 'join_photos'), 'age/created_at/30');
  update public.join_photos set created_at = now() - interval '31 days' where gym_id = ga and enquiry_id = e1;
  checks := checks + 1; fails := fails || pg_temp.t951_is('7hidden', public.owner_join_photo(ka, e1)::text, '{}');
  perform public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t951_is('7deleted', (select count(*)::text from public.join_photos where gym_id = ga), '0');

  -- 8. Locked down: nobody reads the table directly; the two calls are callable as the join page and admin app need.
  checks := checks + 1; fails := fails || pg_temp.t951_is('8table',
    (has_table_privilege('anon', 'public.join_photos', 'select') or has_table_privilege('authenticated', 'public.join_photos', 'select'))::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t951_is('8rls',
    (select relrowsecurity::text from pg_class where oid = 'public.join_photos'::regclass), 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('8send',
    has_function_privilege('anon', 'public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text, text)', 'execute')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('8read',
    has_function_privilege('anon', 'public.owner_join_photo(text, text)', 'execute')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t951_is('8helper',
    has_function_privilege('anon', 'public._join_photo_ok(text)', 'execute')::text, 'false');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
