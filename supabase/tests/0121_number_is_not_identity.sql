-- R-653 A-02 test (0121): a typed phone number is not a person.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0121 this test fails (no staff_sign_in_gym / staff_reset_pin_with_proof_gym; Forgot PIN resets every gym).
-- Fake numbers only (90001 21xxx); the secret here is a test value.

do $$
declare
  mk text;
  sec text := 'test-secret-r653-0123456789abcdef0123456789abcd';
  own_ph text := '9000121001'; solo_ph text := '9000121002'; mem_ph text := '9000121003'; chk_ph text := '9000121004';
  grp uuid; g1 uuid; g1b uuid; g2 uuid; s1 uuid; s1b uuid; s2 uuid; s3 uuid; s3b uuid;
  k1 text; k2 text; mk_typed text := 'r653-member-typed-key'; mk_proven text := 'r653-member-proven-key';
  m_typed uuid; m_proven uuid;
  now_s bigint := extract(epoch from now())::bigint;
  r jsonb; p text; body text; n int; ok boolean;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values (sec);

  -- One business with two branches (g1, g1b) and another business (g2). The owner has the same number on all three.
  insert into public.gym_groups(name) values ('R653 Group') returning group_id into grp;
  insert into public.gyms(name, join_code, group_id) values ('R653 Iron', 'R653B1', grp) returning gym_id into g1;
  insert into public.gyms(name, join_code, group_id) values ('R653 Iron West', 'R653B2', grp) returning gym_id into g1b;
  insert into public.gyms(name, join_code) values ('R653 Other', 'R653B3') returning gym_id into g2;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1, 'Owner R', own_ph, 'owner') returning staff_id into s1;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1b, 'Owner R', own_ph, 'owner') returning staff_id into s1b;
  insert into public.gym_staff(gym_id, name, phone, role) values (g2, 'Desk R', own_ph, 'staff') returning staff_id into s2;
  -- A second number on the two branches of ONE business only.
  insert into public.gym_staff(gym_id, name, phone, role) values (g1, 'Coach R', solo_ph, 'staff') returning staff_id into s3;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1b, 'Coach R', solo_ph, 'staff') returning staff_id into s3b;
  k1 := public._new_session(s1, 'r653-phone-1');
  k2 := public._new_session(s2, 'r653-phone-2');
  mk := public.staff_remember_browser(k1)->>'mark';  -- 0193: a known browser, so the new PIN starts at once

  -- 1. Forgot PIN, number on two businesses, no pick: "Which gym?" and the WhatsApp proof is NOT used up.
  body := 'v1.pin.' || own_ph || '.' || (now_s + 900) || '.' || repeat('c', 32);
  p := body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex');
  r := public.staff_ask_new_pin(p, '730611', mk);
  checks := checks + 1;
  if r->>'error' is distinct from 'PICK_GYM' or jsonb_array_length(coalesce(r->'gyms', '[]')) <> 2 then
    fails := fails || ' 1pick:' || coalesce(r::text, 'null');
  end if;
  checks := checks + 1;
  if not exists (select 1 from jsonb_array_elements(coalesce(r->'gyms', '[]')) e
                  where e->>'gymName' = 'R653 Other' and e->>'role' = 'staff' and e ? 'gymId' and e ? 'madeAt') then
    fails := fails || ' 1list';
  end if;
  checks := checks + 1;
  if exists (select 1 from public.gym_staff_pins where staff_id in (s1, s1b, s2)) then fails := fails || ' 1nopin'; end if;

  -- 2. The pick resets only the picked business (both of its branches), with the same proof.
  r := public.staff_ask_new_pin(p, '730611', mk, g1b);
  checks := checks + 1;
  if r->>'ok' is distinct from 'true' or (r->>'people')::int <> 2 then fails := fails || ' 2reset:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.gym_staff_pins where staff_id in (s1, s1b) and pin_hash = extensions.crypt('730611', pin_hash);
  checks := checks + 1; if n <> 2 then fails := fails || ' 2pins:' || n; end if;
  checks := checks + 1;
  if exists (select 1 from public.gym_staff_pins where staff_id = s2) then fails := fails || ' 2other'; end if;
  -- The proof works once.
  r := public.staff_ask_new_pin(p, '730612', mk, g2);
  checks := checks + 1; if r->>'error' is distinct from 'BAD_PROOF' then fails := fails || ' 2once:' || coalesce(r::text, 'null'); end if;

  -- 3. The reset ends every open sign-in of the reset logins (a recycled SIM signs the real owner out) ...
  checks := checks + 1;
  if exists (select 1 from public.gym_sessions where staff_id = s1 and ended_at is null) then fails := fails || ' 3ended'; end if;
  checks := checks + 1;
  if not exists (select 1 from public.gym_sessions where staff_id = s2 and ended_at is null) then fails := fails || ' 3kept'; end if;
  -- ... and tells the owners of that gym in the bell.
  checks := checks + 1;
  if not exists (select 1 from public.gym_alerts where gym_id = g1 and kind = 'pin_reset' and audience = 'owner'
                  and position('Owner R' in line) > 0 and route = '/settings/people') then
    fails := fails || ' 3bell';
  end if;
  checks := checks + 1;
  if exists (select 1 from public.gym_alerts where gym_id = g2 and kind = 'pin_reset') then fails := fails || ' 3bellother'; end if;

  -- 4. One business only: Forgot PIN resets as before (no pick).
  body := 'v1.pin.' || solo_ph || '.' || (now_s + 900) || '.' || repeat('d', 32);
  mk := public.staff_remember_browser(public._new_session(s3, 'r653-solo'))->>'mark';
  r := public.staff_ask_new_pin(body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex'), '730613', mk);
  checks := checks + 1;
  if r->>'ok' is distinct from 'true' or (r->>'people')::int <> 2 then fails := fails || ' 4solo:' || coalesce(r::text, 'null'); end if;

  -- 5. Sign in: the same number and PIN on two businesses asks "Which gym?" and opens nothing.
  insert into public.gym_staff_pins(staff_id, pin_hash) values (s2, extensions.crypt('730611', extensions.gen_salt('bf', 4)));
  select count(*) into n from public.gym_sessions;
  r := public.staff_sign_in(own_ph, '730611', 'r653-new');
  checks := checks + 1;
  if r->>'error' is distinct from 'PICK_GYM' or jsonb_array_length(coalesce(r->'gyms', '[]')) <> 2 then
    fails := fails || ' 5pick:' || coalesce(r::text, 'null');
  end if;
  checks := checks + 1;
  if (select count(*) from public.gym_sessions) <> n then fails := fails || ' 5nosession'; end if;
  checks := checks + 1;
  if exists (select 1 from public.gym_signin_fails where phone = own_ph) then fails := fails || ' 5nofail'; end if;
  -- The picked gym opens, and only that login.
  r := public.staff_sign_in_gym(own_ph, '730611', g2, 'r653-new');
  checks := checks + 1;
  if r->>'via' is distinct from 'pin' or (r->>'gymId')::uuid is distinct from g2 then fails := fails || ' 5open:' || coalesce(r::text, 'null'); end if;
  -- A wrong PIN with a pick is still a wrong try.
  r := public.staff_sign_in_gym(own_ph, '111999', g2, 'r653-new');
  checks := checks + 1; if r->>'error' is distinct from 'WRONG_CODE' then fails := fails || ' 5wrong:' || coalesce(r::text, 'null'); end if;
  -- Inside one business (two branches) sign-in opens at once, as before.
  r := public.staff_sign_in(solo_ph, '730613', 'r653-solo');
  checks := checks + 1; if r->>'via' is distinct from 'pin' then fails := fails || ' 5solo:' || coalesce(r::text, 'null'); end if;

  -- 6. App members on the panel: a number only typed at join is never sent; a proven one is, with the list person.
  k1 := public._new_session(s1, 'r653-phone-1b');  -- the reset in 2 ended the old one
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (g1, 'member', 'r653-asha', jsonb_build_object('fullName', 'Asha Rao', 'phone', mem_ph), 1),
           (g1, 'member', 'r653-bina', jsonb_build_object('fullName', 'Bina Shah', 'phone', chk_ph), 2);
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone)
    values (g1, 'Asha', mem_ph, public._hash_key(mk_typed), mem_ph) returning member_id into m_typed;
  insert into public.gym_members(gym_id, name, phone, key_hash, checkin_phone, phone_checked_at, roster_id)
    values (g1, 'Bina', chk_ph, public._hash_key(mk_proven), chk_ph, now(), 'r653-bina') returning member_id into m_proven;
  checks := checks + 1;
  if exists (select 1 from public.owner_app_members(k1) x where x.member_id = m_typed and x.phone is not null) then
    fails := fails || ' 6typed';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.owner_app_members(k1) x
                  where x.member_id = m_proven and x.phone = chk_ph and x.roster_id = 'r653-bina') then
    fails := fails || ' 6proven';
  end if;

  -- 7. The B list: a typed number with the RIGHT first name no longer opens the list person's membership.
  r := public.member_membership(mk_typed);
  checks := checks + 1;
  if r ? 'error' is not true then fails := fails || ' 7typed:' || coalesce(left(r::text, 120), 'null'); end if;
  r := public.member_membership(mk_proven);
  checks := checks + 1;
  if r->>'error' in ('NAME_MISMATCH', 'NOT_ON_ROSTER', 'NO_PHONE') then fails := fails || ' 7proven:' || r::text; end if;

  -- 8. Who may call the new functions.
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.staff_sign_in_gym(text, text, uuid, text)', 'execute')
     or not has_function_privilege('anon', 'public.staff_reset_pin_with_proof_gym(text, text, uuid)', 'execute') then
    fails := fails || ' 8grants';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
