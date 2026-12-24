-- R-653 A-02 part 3 test (0123): a number proven long ago must be proven again.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0123 this test fails (Forgot PIN resets an idle login; an old phone account still finds gyms).
-- Fake numbers only (90001 23xxx); the secret is a test value. The web forms are checked in 0080 (9), 0085 (1-4),
-- 0094 (8) and the recycled number in 0100 (17).

do $$
declare
  mk text;
  sec text := 'test-secret-r653-0123-0123456789abcdef0123456789';
  idle_ph text := '9000123001'; live_ph text := '9000123002'; new_ph text := '9000123003';
  g1 uuid; g2 uuid; g3 uuid; s_idle uuid; s_live uuid; s_new uuid; k text;
  now_s bigint := extract(epoch from now())::bigint;
  r jsonb; p text; body text; code text; u_old uuid := gen_random_uuid(); mail text;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values (sec);

  -- An owner nobody used for 120 days; an owner who signed in yesterday; a desk person added 5 days ago (no PIN yet).
  insert into public.gyms(name, join_code) values ('R653D Idle', 'R653D1') returning gym_id into g1;
  insert into public.gyms(name, join_code) values ('R653D Live', 'R653D2') returning gym_id into g2;
  insert into public.gyms(name, join_code) values ('R653D New', 'R653D3') returning gym_id into g3;
  insert into public.gym_staff(gym_id, name, phone, role, created_at)
    values (g1, 'Owner Idle', idle_ph, 'owner', now() - interval '400 days') returning staff_id into s_idle;
  insert into public.gym_staff(gym_id, name, phone, role, created_at)
    values (g2, 'Owner Live', live_ph, 'owner', now() - interval '400 days') returning staff_id into s_live;
  insert into public.gym_staff(gym_id, name, phone, role, created_at)
    values (g3, 'Desk New', new_ph, 'staff', now() - interval '5 days') returning staff_id into s_new;
  insert into public.gym_staff_pins(staff_id, pin_hash, set_at)
    select x, extensions.crypt('730811', extensions.gen_salt('bf', 4)), now() - interval '300 days'
      from unnest(array[s_idle, s_live]) x;
  k := public._new_session(s_idle, 'r653d-idle');
  update public.gym_sessions set created_at = now() - interval '200 days', last_seen_at = now() - interval '120 days',
         ended_at = now() - interval '120 days' where key_hash = public._hash_key(k);
  k := public._new_session(s_live, 'r653d-live');
  update public.gym_sessions set created_at = now() - interval '200 days', last_seen_at = now() - interval '1 day'
   where key_hash = public._hash_key(k);

  -- 1. The idle login: IDLE_LOGIN, the PIN stays, the WhatsApp check is not used up.
  body := 'v1.pin.' || idle_ph || '.' || (now_s + 900) || '.' || repeat('a', 32);
  p := body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex');
  r := public.staff_ask_new_pin(p, '730812');
  checks := checks + 1; if r->>'error' is distinct from 'IDLE_LOGIN' then fails := fails || ' 1idle:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1;
  if (select pin_hash from public.gym_staff_pins where staff_id = s_idle) <> extensions.crypt('730811', (select pin_hash from public.gym_staff_pins where staff_id = s_idle)) then
    fails := fails || ' 1pinkept';
  end if;
  checks := checks + 1;
  if public._phone_proof(p, 'pin', false) is distinct from idle_ph then fails := fails || ' 1proofkept'; end if;
  -- Once the login is used again (an owner's sign-in code, say), the same check works (0193: at once on that browser).
  update public.gym_sessions set last_seen_at = now() where staff_id = s_idle;
  mk := public.staff_remember_browser(public._new_session(s_idle, 'r653d-back'))->>'mark';
  r := public.staff_ask_new_pin(p, '730812', mk);
  checks := checks + 1; if r->>'now' is distinct from 'true' then fails := fails || ' 1after:' || coalesce(r::text, 'null'); end if;

  -- 2. A login used yesterday: reset as before.
  body := 'v1.pin.' || live_ph || '.' || (now_s + 900) || '.' || repeat('b', 32);
  mk := public.staff_remember_browser(k)->>'mark';
  r := public.staff_ask_new_pin(body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex'), '730813', mk);
  checks := checks + 1; if r->>'now' is distinct from 'true' then fails := fails || ' 2live:' || coalesce(r::text, 'null'); end if;

  -- 3. A person added 5 days ago who never signed in is not idle: the first PIN is taken (0193: it waits, no known browser).
  body := 'v1.pin.' || new_ph || '.' || (now_s + 900) || '.' || repeat('c', 32);
  r := public.staff_ask_new_pin(body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex'), '730814');
  checks := checks + 1; if r->>'ok' is distinct from 'true' or r->>'now' is distinct from 'false' then fails := fails || ' 3new:' || coalesce(r::text, 'null'); end if;

  -- 4. A member-app phone account proven 120 days ago: PROVE_AGAIN, so it finds and links nothing.
  mail := 'm-' || substr(md5('r653-0123-a') || md5('r653-0123-b'), 1, 40) || '@phone.mettleup.fit';
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at, last_sign_in_at)
  values (u_old, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', mail,
          jsonb_build_object('via', 'phone'), now() - interval '200 days', now() - interval '200 days', now() - interval '120 days');
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', u_old::text)::text, true);
  code := public._phone_account_code();
  checks := checks + 1; if code is distinct from 'PROVE_AGAIN' then fails := fails || ' 4code:' || coalesce(code, 'null'); end if;
  r := public.phone_account_gyms('Sam');
  checks := checks + 1; if r->>'error' is distinct from 'PROVE_AGAIN' then fails := fails || ' 4gyms:' || coalesce(r::text, 'null'); end if;
  insert into public.gym_members(gym_id, name, key_hash) values (g2, 'Sam', public._hash_key('r653-0123-member-key'));
  r := public.phone_account_claim('r653-0123-member-key');
  checks := checks + 1; if r->>'error' is distinct from 'PROVE_AGAIN' then fails := fails || ' 4claim:' || coalesce(r::text, 'null'); end if;
  -- Signed in again with a WhatsApp code today: the account works again.
  update auth.users set last_sign_in_at = now() where id = u_old;
  code := public._phone_account_code();
  checks := checks + 1; if code !~ '^[0-9a-f]{40}$' then fails := fails || ' 4again:' || coalesce(code, 'null'); end if;
  perform set_config('request.jwt.claims', '', true);

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
