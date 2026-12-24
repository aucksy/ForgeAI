-- R-653 A-02 part 2 test (0122): an owner changes a mobile number on Staff & sign-in.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0122 this test fails (no owner_change_person_phone). Fake numbers only (90001 22xxx); the secret is a test value.

do $$
declare
  mk text;
  sec text := 'test-secret-r653-0122-0123456789abcdef0123456789';
  own_ph text := '9000122001'; own_new text := '9000122002'; own2_ph text := '9000122003';
  desk_ph text := '9000122004'; desk_new text := '9000122005'; taken_ph text := '9000122006';
  grp uuid; g1 uuid; g1b uuid; s_own uuid; s_ownb uuid; s_own2 uuid; s_desk uuid; s_taken uuid;
  k_own text; k_desk text; k_desk2 text;
  grp2 uuid; g2 uuid; g2b uuid; s8 uuid; s8b uuid; k8 text; g3 uuid; g4 uuid; s9 uuid; s9desk uuid; k9 text;
  now_s bigint := extract(epoch from now())::bigint;
  r jsonb; p text; body text; n int; err text;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values (sec);

  -- One business with two branches; two owners, two desk people.
  insert into public.gym_groups(name) values ('R653C Group') returning group_id into grp;
  insert into public.gyms(name, join_code, group_id) values ('R653C Iron', 'R653C1', grp) returning gym_id into g1;
  insert into public.gyms(name, join_code, group_id) values ('R653C Iron West', 'R653C2', grp) returning gym_id into g1b;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1, 'Owner C', own_ph, 'owner') returning staff_id into s_own;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1b, 'Owner C', own_ph, 'owner') returning staff_id into s_ownb;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1, 'Partner C', own2_ph, 'owner') returning staff_id into s_own2;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1, 'Desk C', desk_ph, 'staff') returning staff_id into s_desk;
  insert into public.gym_staff(gym_id, name, phone, role) values (g1, 'Taken C', taken_ph, 'staff') returning staff_id into s_taken;
  insert into public.gym_staff_pins(staff_id, pin_hash)
    select x, extensions.crypt('730811', extensions.gen_salt('bf', 4)) from unnest(array[s_own, s_ownb, s_desk]) x;
  k_own := public._new_session(s_own, 'r653c-owner');
  k_desk := public._new_session(s_desk, 'r653c-desk');
  k_desk2 := public._new_session(s_taken, 'r653c-desk2');
  perform public.owner_make_signin_code(k_own, s_desk);

  -- 1. A desk person cannot change numbers.
  err := null;
  begin perform public.owner_change_person_phone(k_desk2, s_desk, desk_new); exception when others then err := sqlerrm; end;
  checks := checks + 1; if err is distinct from 'OWNER_ONLY' then fails := fails || ' 1desk:' || coalesce(err, 'ok'); end if;

  -- 2. A desk person's row: the number changes now; PIN cleared, sign-ins ended, the unused code cancelled.
  r := public.owner_change_person_phone(k_own, s_desk, desk_new);
  checks := checks + 1; if r->>'ok' is distinct from 'true' or r->>'waiting' is distinct from 'false' then fails := fails || ' 2ok:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1; if (select phone from public.gym_staff where staff_id = s_desk) is distinct from desk_new then fails := fails || ' 2phone'; end if;
  checks := checks + 1; if exists (select 1 from public.gym_staff_pins where staff_id = s_desk) then fails := fails || ' 2pin'; end if;
  checks := checks + 1; if exists (select 1 from public.gym_sessions where staff_id = s_desk and ended_at is null) then fails := fails || ' 2session'; end if;
  checks := checks + 1; if exists (select 1 from public.gym_signin_codes where staff_id = s_desk and used_at is null) then fails := fails || ' 2code'; end if;
  -- The old number no longer signs in.
  begin r := public.staff_sign_in(desk_ph, '730811', 'r653c-x'); exception when others then r := jsonb_build_object('raised', sqlerrm); end;
  checks := checks + 1; if r ? 'sessionKey' then fails := fails || ' 2oldsignin'; end if;

  -- 3. Refusals: a number already on the list, the same number, another owner's row.
  err := null;
  begin perform public.owner_change_person_phone(k_own, s_desk, taken_ph); exception when others then err := sqlerrm; end;
  checks := checks + 1; if err is distinct from 'PHONE_TAKEN' then fails := fails || ' 3taken:' || coalesce(err, 'ok'); end if;
  err := null;
  begin perform public.owner_change_person_phone(k_own, s_desk, desk_new); exception when others then err := sqlerrm; end;
  checks := checks + 1; if err is distinct from 'SAME_PHONE' then fails := fails || ' 3same:' || coalesce(err, 'ok'); end if;
  err := null;
  begin perform public.owner_change_person_phone(k_own, s_own2, '9000122009'); exception when others then err := sqlerrm; end;
  checks := checks + 1; if err is distinct from 'OTHER_OWNER' then fails := fails || ' 3other:' || coalesce(err, 'ok'); end if;
  err := null;
  begin perform public.owner_change_person_phone(k_own, s_own, own2_ph); exception when others then err := sqlerrm; end;
  checks := checks + 1; if err is distinct from 'PHONE_TAKEN' then fails := fails || ' 3owntaken:' || coalesce(err, 'ok'); end if;

  -- 4. His own row: the new number WAITS on both branches; the old number still signs in.
  r := public.owner_change_person_phone(k_own, s_own, own_new);
  checks := checks + 1; if r->>'waiting' is distinct from 'true' or r->>'until' is null then fails := fails || ' 4wait:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.gym_staff where staff_id in (s_own, s_ownb) and phone = own_ph and phone_waiting = own_new;
  checks := checks + 1; if n <> 2 then fails := fails || ' 4rows:' || n; end if;
  checks := checks + 1;
  if not exists (select 1 from jsonb_array_elements(public.owner_people(k_own)) e
                  where e->>'staffId' = s_own::text and e->>'phoneWaiting' = own_new and e->>'phone' = own_ph) then
    fails := fails || ' 4list';
  end if;
  r := public.staff_sign_in(own_ph, '730811', 'r653c-old');
  checks := checks + 1; if not (r ? 'sessionKey') then fails := fails || ' 4oldworks:' || coalesce(r::text, 'null'); end if;
  -- The Worker may send a Forgot-PIN code to the waiting number.
  checks := checks + 1;
  if not public.phone_code_has_account(own_new, now_s,
           encode(extensions.hmac('exists.' || own_new || '.' || now_s, sec, 'sha256'), 'hex')) then
    fails := fails || ' 4hasaccount';
  end if;
  -- Changing back to the current number cancels the wait; then set it again.
  r := public.owner_change_person_phone(k_own, s_own, own_ph);
  checks := checks + 1; if exists (select 1 from public.gym_staff where staff_id in (s_own, s_ownb) and phone_waiting is not null) then fails := fails || ' 4cancel'; end if;
  perform public.owner_change_person_phone(k_own, s_own, own_new);

  -- 5. Forgot PIN on the new number: the WhatsApp code switches it on both branches; the old number is gone.
  body := 'v1.pin.' || own_new || '.' || (now_s + 900) || '.' || repeat('e', 32);
  p := body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex');
  mk := public.staff_remember_browser(k_own)->>'mark';  -- 0193: from his known browser, at once
  r := public.staff_ask_new_pin(p, '730812', mk);
  checks := checks + 1; if r->>'ok' is distinct from 'true' or (r->>'people')::int <> 2 then fails := fails || ' 5reset:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.gym_staff where staff_id in (s_own, s_ownb) and phone = own_new and phone_waiting is null;
  checks := checks + 1; if n <> 2 then fails := fails || ' 5rows:' || n; end if;
  begin r := public.staff_sign_in(own_ph, '730811', 'r653c-y'); exception when others then r := jsonb_build_object('raised', sqlerrm); end;
  checks := checks + 1; if r ? 'sessionKey' then fails := fails || ' 5oldgone'; end if;
  r := public.staff_sign_in(own_new, '730812', 'r653c-z');
  checks := checks + 1; if not (r ? 'sessionKey') then fails := fails || ' 5newworks:' || coalesce(r::text, 'null'); end if;

  -- 6. A wait older than 7 days switches nothing.
  k_own := r->>'sessionKey';
  perform public.owner_change_person_phone(k_own, s_own, '9000122007');
  update public.gym_staff set phone_waiting_until = now() - interval '1 minute' where staff_id in (s_own, s_ownb);
  body := 'v1.pin.9000122007.' || (now_s + 900) || '.' || repeat('f', 32);
  r := public.staff_ask_new_pin(body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex'), '730813', mk);
  checks := checks + 1; if r->>'error' is distinct from 'NO_PERSON' then fails := fails || ' 6expired:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1; if (select phone from public.gym_staff where staff_id = s_own) is distinct from own_new then fails := fails || ' 6kept'; end if;

  -- 8. A paused branch is skipped (its list never changes); the change itself still works.
  insert into public.gym_groups(name) values ('R653C Group 2') returning group_id into grp2;
  insert into public.gyms(name, join_code, group_id) values ('R653C Flex', 'R653C3', grp2) returning gym_id into g2;
  insert into public.gyms(name, join_code, group_id) values ('R653C Flex West', 'R653C4', grp2) returning gym_id into g2b;
  insert into public.gym_staff(gym_id, name, phone, role) values (g2, 'Owner E', '9000122010', 'owner') returning staff_id into s8;
  insert into public.gym_staff(gym_id, name, phone, role) values (g2b, 'Owner E', '9000122010', 'owner') returning staff_id into s8b;
  k8 := public._new_session(s8, 'r653c-e');
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = g2b;
  perform set_config('forgeai.hq', 'off', true);
  begin r := public.owner_change_person_phone(k8, s8, '9000122011'); exception when others then r := jsonb_build_object('raised', sqlerrm); end;
  checks := checks + 1; if r->>'waiting' is distinct from 'true' then fails := fails || ' 8paused:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1;
  if (select phone_waiting from public.gym_staff where staff_id = s8) is distinct from '9000122011'
     or (select phone_waiting from public.gym_staff where staff_id = s8b) is not null then fails := fails || ' 8rows'; end if;
  begin r := public.owner_change_person_phone(k8, s8, '9000122010'); exception when others then r := jsonb_build_object('raised', sqlerrm); end;
  checks := checks + 1; if r->>'ok' is distinct from 'true' then fails := fails || ' 8cancel:' || coalesce(r::text, 'null'); end if;

  -- 9. A mistyped number that is a login at ANOTHER business: that person's Forgot PIN never takes the owner's login.
  insert into public.gyms(name, join_code) values ('R653C Gamma', 'R653C5') returning gym_id into g3;
  insert into public.gyms(name, join_code) values ('R653C Delta', 'R653C6') returning gym_id into g4;
  insert into public.gym_staff(gym_id, name, phone, role) values (g3, 'Owner F', '9000122012', 'owner') returning staff_id into s9;
  insert into public.gym_staff(gym_id, name, phone, role) values (g4, 'Desk F', '9000122013', 'staff') returning staff_id into s9desk;
  k9 := public._new_session(s9, 'r653c-f');
  r := public.owner_change_person_phone(k9, s9, '9000122013');
  checks := checks + 1; if r->>'waiting' is distinct from 'true' then fails := fails || ' 9wait:' || coalesce(r::text, 'null'); end if;
  body := 'v1.pin.9000122013.' || (now_s + 900) || '.' || repeat('9', 32);
  mk := public.staff_remember_browser(public._new_session(s9desk, 'r653c-g'))->>'mark';
  r := public.staff_ask_new_pin(body || '.' || encode(extensions.hmac(body, sec, 'sha256'), 'hex'), '730814', mk);
  checks := checks + 1; if r->>'ok' is distinct from 'true' or (r->>'people')::int <> 1 then fails := fails || ' 9reset:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1; if (select phone from public.gym_staff where staff_id = s9) is distinct from '9000122012' then fails := fails || ' 9taken'; end if;
  checks := checks + 1; if exists (select 1 from public.gym_staff_pins where staff_id = s9) then fails := fails || ' 9pin'; end if;

  -- 7. Who may call it.
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.owner_change_person_phone(text, uuid, text)', 'execute') then
    fails := fails || ' 7grants';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
