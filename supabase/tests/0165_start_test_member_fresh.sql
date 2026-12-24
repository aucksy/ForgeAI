-- F395 test (0165 + 0166: "Start as a new member", the Crispy Curves test gym only). Runs in CI after every migration
-- (scripts/ci/db_checks.sh). Built like 0132_remove_test_member.sql. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Design: openspec/changes/start-as-new-member/design.md (E1-E14). Made-up people only (names below, numbers
-- 98111165xx, staff 98765165xx). The test gym has Crispy Curves' gym id (design E14); this is a throw-away CI database.

-- p_sure null = the 5th value is LEFT OUT, as a panel page from before 0175 calls it.
create or replace function pg_temp.t165_go(p_key text, p_member text, p_app uuid default null, p_enq text default null,
                                           p_sure boolean default null) returns jsonb
  language plpgsql as $$
begin
  if p_sure is null then return public.owner_start_test_member_fresh(p_key, p_member, p_app, p_enq); end if;
  return public.owner_start_test_member_fresh(p_key, p_member, p_app, p_enq, p_sure);
exception when others then
  return jsonb_build_object('err', sqlerrm);
end $$;

create or replace function pg_temp.t165_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A made-up MettleUp account. p_via 'phone' = a phone sign-in account.
create or replace function pg_temp.t165_user(p_email text, p_via text, p_made timestamptz) returns uuid
  language plpgsql as $$
declare u uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at)
  values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          case when p_via = 'phone' then '{"via":"phone"}'::jsonb else '{"provider":"google"}'::jsonb end, p_made, p_made);
  return u;
end $$;

-- The phone sign-in e-mail of a number (0132 step 4's formula); p_n > 0 gives the m-<code>-<n> form.
create or replace function pg_temp.t165_pmail(p_num text, p_secret text, p_n int default 0) returns text
  language sql as $$
  select 'm-' || substr(encode(extensions.hmac('account:' || p_num, p_secret, 'sha256'), 'hex'), 1, 40)
         || case when p_n > 0 then '-' || p_n else '' end || '@phone.mettleup.fit'
$$;

-- An app row at a gym (joined now). p_proven = the gym holds the number as proven (phone_checked_at set).
create or replace function pg_temp.t165_app(p_gym uuid, p_name text, p_num text, p_roster text, p_proven boolean) returns uuid
  language plpgsql as $$
declare m uuid;
begin
  insert into public.gym_members(gym_id, name, phone, key_hash, roster_id, checkin_phone, phone_checked_at)
  values (p_gym, p_name, p_num, public._hash_key('t165-' || gen_random_uuid()), p_roster, '+91' || p_num,
          case when p_proven then now() end)
  returning member_id into m;
  return m;
end $$;

create or replace function pg_temp.t165_link(p_member uuid, p_user uuid) returns void
  language sql as $$
  insert into public.gym_member_signins(member_id, user_id, gym_id)
  select p_member, p_user, m.gym_id from public.gym_members m where m.member_id = p_member
$$;

create or replace function pg_temp.t165_items(p_user uuid, p_n int) returns void
  language sql as $$
  insert into public.member_items(member_id, kind, item_id, v, data, edited_at)
  select p_user, 'w', 't165-w' || i, 1, '{"made":"up"}', 1700000000000 + i from generate_series(1, p_n) i
$$;

do $$
declare
  gid uuid := '7990a942-57f3-4154-bbaf-935bab0aa342';
  g2 uuid; rid uuid; dg uuid;
  s_owner uuid; s_staff uuid; s2_owner uuid; r_owner uuid; s_realstaff uuid;
  kop text := 't165-owner-session'; ks text := 't165-desk-session'; k2 text := 't165-second-test-owner'; krop text := 't165-real-owner';
  secret text := 'test-secret-t165-0123456789abcdef0123456789abcdef';
  fails text := ''; checks int := 0;
  -- people (app rows a*, accounts u*)
  ar1 uuid; ur1 uuid; at2 uuid; ut2 uuid;
  aa uuid; ua uuid; ab uuid; ub uuid; ac uuid; uc uuid; ad uuid; ud uuid; ae uuid; ue uuid;
  af uuid; af_r uuid; uf uuid; ag uuid; ag_r uuid; ug uuid; uh uuid; ai uuid; ui uuid;
  aj uuid; uj uuid; ak uuid; uk0 uuid; uk1 uuid; al1 uuid; al2 uuid; ul uuid;
  am uuid; um uuid; uo uuid; an uuid; an_d uuid; un uuid; ua2 uuid;
  r jsonb; r3 jsonb; n0 int; n1 int; t text;
  ao uuid; uo1 uuid; uo2 uuid; ap uuid; up1 uuid;   -- c21, c22 (0171)
  codes text[]; b1 uuid; b2 uuid; v1 uuid; ask1 text; ask2 text;   -- c23 to c30 (0175)
begin
  -- Tests first (F395 G3): until 0175 is built (the 5-value form) this file FAILS.
  if to_regprocedure('public.owner_start_test_member_fresh(text,text,uuid,text,boolean)') is null then
    raise exception 'RESULT FAIL: owner_start_test_member_fresh with p_sure is missing (0175 not built)';
  end if;

  -- ---------------------------------------------------------------- the gyms and staff
  insert into public.gyms(gym_id, name, join_code) values (gid, 'T165 Crispy Test', 'T165CC');
  insert into public.gyms(name, join_code) values ('T165 Second Test', 'T165ST') returning gym_id into g2;
  insert into public.gyms(name, join_code) values ('T165 Real Gym', 'T165RG') returning gym_id into rid;
  perform set_config('mettleup.gym_mark', 'on', true);
  insert into public.gyms(name, join_code, is_demo) values ('T165 Demo Gym', 'T165DG', true) returning gym_id into dg;
  update public.gyms set owner_test_gym = true where gym_id in (gid, g2);
  perform set_config('mettleup.gym_mark', 'off', true);
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Tara', '9876516501', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Mohan', '9876516502', 'staff') returning staff_id into s_staff;
  insert into public.gym_staff(gym_id, name, phone, role) values (g2, 'Second Owner', '9876516503', 'owner') returning staff_id into s2_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (rid, 'Real Owner', '9876516504', 'owner') returning staff_id into r_owner;
  -- c6: a live staff member (front desk) of the real gym whose number is the c6 person's proven number.
  insert into public.gym_staff(gym_id, name, phone, role) values (rid, 'Desk Dev', '9811116506', 'staff') returning staff_id into s_realstaff;
  insert into public.gym_sessions(staff_id, key_hash) values
    (s_owner, public._hash_key(kop)), (s_staff, public._hash_key(ks)), (s2_owner, public._hash_key(k2)), (r_owner, public._hash_key(krop));

  delete from public.phone_code_settings;
  -- 0175: everybody reset below (c3 to c20) uses a listed test number, 9811116503 to 9811116520.
  select array_agg(substr(encode(extensions.hmac('account:98111165' || lpad(i::text, 2, '0'), secret, 'sha256'), 'hex'), 1, 40)) into codes
    from generate_series(3, 20) as i;
  insert into public.phone_code_settings(secret, owner_test_codes) values (secret, codes);

  insert into public.crm_records(gym_id, kind, id, data, version) values
    (rid, 'member', 'm-r1', '{"fullName":"Rohan Verma","phone":"+919811116501"}', 1),
    (g2,  'member', 'm-t2', '{"fullName":"Tanvi Rao","phone":"+919811116502"}', 1),
    (gid, 'member', 'm-a', '{"fullName":"Aarav Shah","phone":"+919811116503"}', 1),
    (gid, 'member', 'm-h', '{"fullName":"Harsh Patel","phone":"+919811116509"}', 1),
    (gid, 'member', 'm-i', '{"fullName":"Isha Nair","phone":"+919811116510"}', 1);
  update public.gyms set crm_version = 1 where gym_id in (gid, g2, rid);

  -- c1 real gym person; c1b second test gym person (a reset-able account: made now, linked, with items).
  ar1 := pg_temp.t165_app(rid, 'Rohan', '9811116501', 'm-r1', false);
  ur1 := pg_temp.t165_user('rohan.t165@example.com', 'google', now()); perform pg_temp.t165_link(ar1, ur1);
  at2 := pg_temp.t165_app(g2, 'Tanvi', '9811116502', 'm-t2', false);
  ut2 := pg_temp.t165_user('tanvi.t165@example.com', 'google', now()); perform pg_temp.t165_link(at2, ut2);
  perform pg_temp.t165_items(ut2, 1);
  -- c3 Aarav: list + app, Google-like account with 2 saved items.
  aa := pg_temp.t165_app(gid, 'Aarav', '9811116503', 'm-a', false);
  ua := pg_temp.t165_user('aarav.t165@example.com', 'google', now()); perform pg_temp.t165_link(aa, ua);
  perform pg_temp.t165_items(ua, 2);
  -- c4 Bina: app only, proven number, ONE phone account.
  ab := pg_temp.t165_app(gid, 'Bina', '9811116504', null, true);
  ub := pg_temp.t165_user(pg_temp.t165_pmail('9811116504', secret), 'phone', now());
  -- c5 Chetan: the account has an owner profile.
  ac := pg_temp.t165_app(gid, 'Chetan', '9811116505', null, false);
  uc := pg_temp.t165_user('chetan.t165@example.com', 'google', now()); perform pg_temp.t165_link(ac, uc);
  insert into public.profiles(id, role) values (uc, 'owner');
  perform pg_temp.t165_items(uc, 1);
  -- c6 Deepa: proven number = a live staff number (real gym's front desk).
  ad := pg_temp.t165_app(gid, 'Deepa', '9811116506', null, true);
  ud := pg_temp.t165_user(pg_temp.t165_pmail('9811116506', secret), 'phone', now());
  -- c7 Esha: a Plus purchase.
  ae := pg_temp.t165_app(gid, 'Esha', '9811116507', null, false);
  ue := pg_temp.t165_user('esha.t165@example.com', 'google', now()); perform pg_temp.t165_link(ae, ue);
  insert into public.plus_purchases(token_hash, token, kind, state, user_id) values ('t165-hash-e', 't165-token-e', 'subscription', 'active', ue);
  -- c8 Farhan: also signed in at the real gym.
  af := pg_temp.t165_app(gid, 'Farhan', '9811116508', null, false);
  af_r := pg_temp.t165_app(rid, 'Farhan', '9811116508', null, false);
  uf := pg_temp.t165_user('farhan.t165@example.com', 'google', now());
  perform pg_temp.t165_link(af, uf); perform pg_temp.t165_link(af_r, uf);
  -- c8b Gita: proven number also checked at the real gym.
  ag := pg_temp.t165_app(gid, 'Gita', '9811116511', null, true);
  ag_r := pg_temp.t165_app(rid, 'Gita', '9811116511', null, true);
  ug := pg_temp.t165_user(pg_temp.t165_pmail('9811116511', secret), 'phone', now());
  -- c9 Harsh: list only, a typed number that has a phone account.
  uh := pg_temp.t165_user(pg_temp.t165_pmail('9811116509', secret), 'phone', now());
  -- c10 Isha: another member, stays.
  ai := pg_temp.t165_app(gid, 'Isha', '9811116510', 'm-i', false);
  ui := pg_temp.t165_user('isha.t165@example.com', 'google', now()); perform pg_temp.t165_link(ai, ui);
  perform pg_temp.t165_items(ui, 1);
  -- c15 Jaya: a personal account made 30 days before she joined now.
  aj := pg_temp.t165_app(gid, 'Jaya', '9811116515', null, false);
  uj := pg_temp.t165_user('jaya.t165@example.com', 'google', now() - interval '30 days'); perform pg_temp.t165_link(aj, uj);
  perform pg_temp.t165_items(uj, 1);
  -- c16 Kiran: proven number with an old (past owner's) and a new phone account.
  ak := pg_temp.t165_app(gid, 'Kiran', '9811116516', null, true);
  uk0 := pg_temp.t165_user(pg_temp.t165_pmail('9811116516', secret), 'phone', now() - interval '200 days');
  uk1 := pg_temp.t165_user(pg_temp.t165_pmail('9811116516', secret, 1), 'phone', now());
  -- c17 Lata and Lalit: two test members on one account.
  al1 := pg_temp.t165_app(gid, 'Lata', '9811116517', null, false);
  al2 := pg_temp.t165_app(gid, 'Lalit', '9811116518', null, false);
  ul := pg_temp.t165_user('lata.t165@example.com', 'google', now());
  perform pg_temp.t165_link(al1, ul); perform pg_temp.t165_link(al2, ul);
  -- c19 Mira: an account with NO saved items; the signed-in caller (an owner account) has a Plus row.
  am := pg_temp.t165_app(gid, 'Mira', '9811116519', null, false);
  um := pg_temp.t165_user('mira.t165@example.com', 'google', now()); perform pg_temp.t165_link(am, um);
  uo := pg_temp.t165_user('owner.t165@example.com', 'google', now() - interval '400 days');
  insert into public.plus_purchases(token_hash, token, kind, state, user_id) values ('t165-hash-o', 't165-token-o', 'subscription', 'active', uo);
  -- c20 Neel: also linked to a member of the demo gym only.
  an := pg_temp.t165_app(gid, 'Neel', '9811116520', null, false);
  an_d := pg_temp.t165_app(dg, 'Neel', '9811116520', null, false);
  un := pg_temp.t165_user('neel.t165@example.com', 'google', now());
  perform pg_temp.t165_link(an, un); perform pg_temp.t165_link(an_d, un);

  -- ---------------------------------------------------------------- refusals (nothing changes)
  select count(*) into n0 from auth.users;
  fails := fails || pg_temp.t165_is('c1 real gym', pg_temp.t165_go(krop, 'm-r1')->>'err', 'NOT_TEST_GYM');
  fails := fails || pg_temp.t165_is('c1 real gym rows unchanged', (
      (select count(*) from public.crm_records where gym_id = rid and id = 'm-r1' and not deleted)
    + (select count(*) from public.gym_members where member_id = ar1)
    + (select count(*) from auth.users where id = ur1))::text, '3');
  fails := fails || pg_temp.t165_is('c1b second test gym', pg_temp.t165_go(k2, 'm-t2')->>'err', 'NOT_TEST_GYM');
  fails := fails || pg_temp.t165_is('c1b member and account still there', (
      (select count(*) from public.crm_records where gym_id = g2 and id = 'm-t2' and not deleted)
    + (select count(*) from public.gym_members where member_id = at2)
    + (select count(*) from auth.users where id = ut2)
    + (select count(*) from public.member_items where member_id = ut2))::text, '4');
  fails := fails || pg_temp.t165_is('c2 front desk', pg_temp.t165_go(ks, 'm-a')->>'err', 'OWNER_ONLY');
  fails := fails || pg_temp.t165_is('c11 unknown list id', pg_temp.t165_go(kop, 'm-nobody')->>'err', 'NOT_FOUND');
  select count(*) into n1 from auth.users;
  fails := fails || pg_temp.t165_is('c11 no account deleted by any refusal', (n1 - n0)::text, '0');
  checks := checks + 7;

  -- ---------------------------------------------------------------- c3 Aarav (Google account, saved items)
  r3 := pg_temp.t165_go(kop, 'm-a');
  fails := fails || pg_temp.t165_is('c3 answer', (r3->>'ok') || '/' || (r3->'accounts'->>'reset') || '/' || (r3->'accounts'->'kept')::text, 'true/1/[]');
  fails := fails || pg_temp.t165_is('c3 app row, account and items gone', (
      (select count(*) from public.gym_members where member_id = aa)
    + (select count(*) from auth.users where id = ua)
    + (select count(*) from public.member_items where member_id = ua))::text, '0');
  fails := fails || pg_temp.t165_is('c3 copy kept in the support trash', (select count(*)::text from public.member_copy_trash where member_id = ua), '2');
  checks := checks + 3;

  -- c18: the same call again (answer lost, second tap) -> the stored answer, nothing more deleted.
  select count(*) into n0 from auth.users;
  r := pg_temp.t165_go(kop, 'm-a');
  select count(*) into n1 from auth.users;
  fails := fails || pg_temp.t165_is('c18 same answer plus again', ((r - 'again') = r3 and (r->>'again') = 'true')::text || ' ' || r::text, 'true ' || r::text);
  fails := fails || pg_temp.t165_is('c18 nothing else deleted', (n1 - n0)::text, '0');
  checks := checks + 2;

  -- c13: the same e-mail signs in again: a brand-new account with nothing.
  ua2 := pg_temp.t165_user('aarav.t165@example.com', 'google', now());
  fails := fails || pg_temp.t165_is('c13 new account has no items and no profile', (
      (select count(*) from public.member_items where member_id = ua2)
    + (select count(*) from public.profiles where id = ua2))::text, '0');
  checks := checks + 1;

  -- ---------------------------------------------------------------- c4 Bina (phone account of a proven number)
  r := pg_temp.t165_go(kop, null, ab);
  fails := fails || pg_temp.t165_is('c4 answer', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '1/[]');
  fails := fails || pg_temp.t165_is('c4 phone account gone', (select count(*)::text from auth.users where id = ub), '0');
  checks := checks + 2;

  -- ---------------------------------------------------------------- the keep rules
  r := pg_temp.t165_go(kop, null, ac);
  fails := fails || pg_temp.t165_is('c5 owner profile kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/["STAFF"]');
  fails := fails || pg_temp.t165_is('c5 user and items still there', (
      (select count(*) from auth.users where id = uc) + (select count(*) from public.member_items where member_id = uc))::text, '2');
  r := pg_temp.t165_go(kop, null, ad);
  fails := fails || pg_temp.t165_is('c6 staff number kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/["STAFF"]');
  fails := fails || pg_temp.t165_is('c6 account still there', (select count(*)::text from auth.users where id = ud), '1');
  r := pg_temp.t165_go(kop, null, ae);
  fails := fails || pg_temp.t165_is('c7 Plus kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/["PLUS"]');
  fails := fails || pg_temp.t165_is('c7 account still there', (select count(*)::text from auth.users where id = ue), '1');
  r := pg_temp.t165_go(kop, null, af);
  fails := fails || pg_temp.t165_is('c8 real gym sign-in kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/["REAL_GYM"]');
  fails := fails || pg_temp.t165_is('c8 account still there', (select count(*)::text from auth.users where id = uf), '1');
  r := pg_temp.t165_go(kop, null, ag);
  fails := fails || pg_temp.t165_is('c8b number checked at a real gym kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/["REAL_GYM"]');
  fails := fails || pg_temp.t165_is('c8b account still there', (select count(*)::text from auth.users where id = ug), '1');
  checks := checks + 10;

  -- c9 Harsh: list only, typed number -> no account found.
  r := pg_temp.t165_go(kop, 'm-h');
  fails := fails || pg_temp.t165_is('c9 typed number finds nothing', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/[]');
  fails := fails || pg_temp.t165_is('c9 phone account of the typed number still there', (select count(*)::text from auth.users where id = uh), '1');
  checks := checks + 2;

  -- c15 Jaya: older personal account (a parent's phone). 0166 (owner, 17 Dec 2026: "Yes, delete it"): reset too.
  r := pg_temp.t165_go(kop, null, aj);
  fails := fails || pg_temp.t165_is('c15 older account reset', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '1/[]');
  fails := fails || pg_temp.t165_is('c15 user and items gone', (
      (select count(*) from auth.users where id = uj) + (select count(*) from public.member_items where member_id = uj))::text, '0');
  checks := checks + 2;

  -- c16 Kiran: only the newest phone account of the number.
  r := pg_temp.t165_go(kop, null, ak);
  fails := fails || pg_temp.t165_is('c16 answer', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '1/[]');
  fails := fails || pg_temp.t165_is('c16 newest gone, old one stays',
    (select count(*) from auth.users where id = uk1)::text || '/' || (select count(*) from auth.users where id = uk0)::text, '0/1');
  checks := checks + 2;

  -- c17 Lata: her account is also Lalit's.
  r := pg_temp.t165_go(kop, null, al1);
  fails := fails || pg_temp.t165_is('c17 shared account kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '0/["OTHER_MEMBER"]');
  fails := fails || pg_temp.t165_is('c17 account and Lalit untouched', (
      (select count(*) from auth.users where id = ul)
    + (select count(*) from public.gym_members where member_id = al2)
    + (select count(*) from public.gym_member_signins where member_id = al2 and user_id = ul))::text, '3');
  checks := checks + 2;

  -- c19 Mira: no saved items; the signed-in caller's own Plus row stays.
  perform set_config('request.jwt.claims', json_build_object('sub', uo)::text, true);
  r := pg_temp.t165_go(kop, null, am);
  perform set_config('request.jwt.claims', '', true);
  fails := fails || pg_temp.t165_is('c19 reset', (r->'accounts'->>'reset') || '/' || coalesce(r->>'err', ''), '1/');
  fails := fails || pg_temp.t165_is('c19 caller''s Plus row still there', (select count(*)::text from public.plus_purchases where user_id = uo), '1');
  checks := checks + 2;

  -- c20 Neel: a demo gym link does not keep the account.
  r := pg_temp.t165_go(kop, null, an);
  fails := fails || pg_temp.t165_is('c20 demo link not kept', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '1/[]');
  fails := fails || pg_temp.t165_is('c20 account gone', (select count(*)::text from auth.users where id = un), '0');
  checks := checks + 2;

  -- ---------------------------------------------------------------- c21, c22 the owner's own test numbers (0171)
  -- c21 Omkar: his number is a live staff number and also proven at the real gym. Listed as a test number: his Google
  -- account goes; the phone account of the same number (his real workouts) stays. Not listed first: both stay.
  ao := pg_temp.t165_app(gid, 'Omkar', '9811116521', null, true);
  uo1 := pg_temp.t165_user('omkar.t165@example.com', 'google', now()); perform pg_temp.t165_link(ao, uo1);
  perform pg_temp.t165_items(uo1, 1);
  uo2 := pg_temp.t165_user(pg_temp.t165_pmail('9811116521', secret), 'phone', now()); perform pg_temp.t165_items(uo2, 3);
  insert into public.gym_staff(gym_id, name, phone, role) values (rid, 'Desk Omkar', '9811116521', 'staff');
  perform pg_temp.t165_app(rid, 'Omkar', '9811116521', null, true);
  -- c22 Pari: the same, but her number is NOT listed: since 0175 the whole call is refused, also with p_sure.
  ap := pg_temp.t165_app(gid, 'Pari', '9811116522', null, true);
  up1 := pg_temp.t165_user('pari.t165@example.com', 'google', now()); perform pg_temp.t165_link(ap, up1);
  insert into public.gym_staff(gym_id, name, phone, role) values (rid, 'Desk Pari', '9811116522', 'staff');
  t := substr(encode(extensions.hmac('account:9811116521', secret, 'sha256'), 'hex'), 1, 40);
  update public.phone_code_settings set owner_test_codes = array[t];
  r := pg_temp.t165_go(kop, null, ao);
  fails := fails || pg_temp.t165_is('c21 answer', (r->'accounts'->>'reset') || '/' || (r->'accounts'->'kept')::text, '1/["STAFF"]');
  fails := fails || pg_temp.t165_is('c21 Google account and items gone', (
      (select count(*) from auth.users where id = uo1) + (select count(*) from public.member_items where member_id = uo1))::text, '0');
  fails := fails || pg_temp.t165_is('c21 the real phone account keeps its workouts', (
      (select count(*) from auth.users where id = uo2) + (select count(*) from public.member_items where member_id = uo2))::text, '4');
  t := (pg_temp.t165_go(kop, null, ap)->>'err') || '/' || (pg_temp.t165_go(kop, null, ap, null, false)->>'err') || '/'
       || (pg_temp.t165_go(kop, null, ap, null, true)->>'err');
  fails := fails || pg_temp.t165_is('c22 not listed: refused, left out / false / true', t, 'NOT_TEST_PERSON/NOT_TEST_PERSON/NOT_TEST_PERSON');
  fails := fails || pg_temp.t165_is('c22 app row and account still there', (
      (select count(*) from public.gym_members where member_id = ap) + (select count(*) from auth.users where id = up1))::text, '2');
  checks := checks + 5;

  -- ---------------------------------------------------------------- c23 to c30 F476 (0175): the desk request, and the lock
  select array_agg(substr(encode(extensions.hmac('account:' || x.num, secret, 'sha256'), 'hex'), 1, 40)) into codes
    from unnest(array['9811116531', '9811116532', '9811116533', '9811116534']) as x(num);
  update public.phone_code_settings set owner_test_codes = codes;

  -- c23 (the owner's case) Uma and Veer joined in the app, are not on the list and asked the desk. Uma starts as new.
  b1 := pg_temp.t165_app(gid, 'Uma', null, null, false);
  b2 := pg_temp.t165_app(gid, 'Veer', null, null, false);
  insert into public.member_pending_phones(member_id, gym_id, phone) values (b1, gid, '9811116531'), (b2, gid, '9811116532');
  update public.gym_members set key_hash = public._hash_key('t165-uma') where member_id = b1;
  update public.gym_members set key_hash = public._hash_key('t165-veer') where member_id = b2;
  v1 := pg_temp.t165_user('uma.t165@example.com', 'google', now()); perform pg_temp.t165_link(b1, v1);
  perform public.member_ask_desk('t165-uma');
  perform public.member_ask_desk('t165-veer');
  select id into ask1 from public.crm_records where gym_id = gid and kind = 'enquiry' and data->'deskAsk'->>'appMember' = b1::text;
  select id into ask2 from public.crm_records where gym_id = gid and kind = 'enquiry' and data->'deskAsk'->>'appMember' = b2::text;
  fails := fails || pg_temp.t165_is('c23 two requests to start with', (select count(*)::text from public.gym_alerts
    where gym_id = gid and kind = 'desk_ask' and ref_id in (ask1, ask2)), '2');
  r := pg_temp.t165_go(kop, null, b1);
  fails := fails || pg_temp.t165_is('c23 reset, nothing extra needed', (r->'accounts'->>'reset') || '/' || coalesce(r->>'err', ''), '1/');
  fails := fails || pg_temp.t165_is('c23 request, alert, app row and account gone', (
      (select count(*) from public.crm_records where gym_id = gid and id = ask1 and not deleted)
    + (select count(*) from public.gym_alerts where gym_id = gid and ref_id in (ask1, b1::text))
    + (select count(*) from public.gym_members where member_id = b1)
    + (select count(*) from auth.users where id = v1))::text, '0');
  fails := fails || pg_temp.t165_is('c23 the other person''s request and alert stay', (
      (select count(*) from public.crm_records where gym_id = gid and id = ask2 and not deleted)
    + (select count(*) from public.gym_alerts where gym_id = gid and kind = 'desk_ask' and ref_id = ask2))::text, '2');
  fails := fails || pg_temp.t165_is('c23 the reset is remembered for the phone', public.member_account_state(v1)->>'state', 'reset');
  checks := checks + 5;

  -- c24 Wali's request was already joined to another list person (Isha): it stays.
  b1 := pg_temp.t165_app(gid, 'Wali', '9811116533', null, true);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'enquiry', 'ask-t165-wali', jsonb_build_object('name', 'Wali', 'phone', '+919811116533', 'status', 'joined',
       'memberId', 'm-i', 'deskAsk', jsonb_build_object('at', 1, 'appMember', b1::text)), 1);
  r := pg_temp.t165_go(kop, null, b1, null, false);
  fails := fails || pg_temp.t165_is('c24 request of another list person stays', coalesce(r->>'err', 'ok') || '/' ||
    (select count(*)::text from public.crm_records where gym_id = gid and id = 'ask-t165-wali' and not deleted), 'ok/1');
  checks := checks + 1;

  -- c25 one listed number on the list, another proven in the app: a possible real member. Refused with p_sure too.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-mix', '{"fullName":"Yash Mixed","phone":"+919811116534"}', 1),
    (gid, 'enquiry', 'enq-real', '{"name":"Real Asker","phone":"+919811116598","memberId":null,"status":"new"}', 1);
  b1 := pg_temp.t165_app(gid, 'Yash', '9811116599', 'm-mix', true);
  v1 := pg_temp.t165_user('yash.t165@example.com', 'google', now()); perform pg_temp.t165_link(b1, v1);
  t := (pg_temp.t165_go(kop, 'm-mix')->>'err') || '/' || (pg_temp.t165_go(kop, 'm-mix', null, null, true)->>'err') || '/'
       || (pg_temp.t165_go(kop, null, b1, null, true)->>'err') || '/' || (pg_temp.t165_go(kop, null, null, 'enq-real', true)->>'err');
  fails := fails || pg_temp.t165_is('c25 mixed by list id, by app id, and an enquiry with another number', t,
    'NOT_TEST_PERSON/NOT_TEST_PERSON/NOT_TEST_PERSON/NOT_TEST_PERSON');
  fails := fails || pg_temp.t165_is('c25 everything stays', (
      (select count(*) from public.crm_records where gym_id = gid and id in ('m-mix', 'enq-real') and not deleted)
    + (select count(*) from public.gym_members where member_id = b1)
    + (select count(*) from auth.users where id = v1))::text, '4');
  checks := checks + 2;

  -- c26 no number at all: only with p_sure. c30 the second tap, with p_sure left out, gets the stored answer.
  b1 := pg_temp.t165_app(gid, 'Zara', null, null, false);
  v1 := pg_temp.t165_user('zara.t165@example.com', 'google', now()); perform pg_temp.t165_link(b1, v1);
  t := (pg_temp.t165_go(kop, null, b1)->>'err') || '/' || (pg_temp.t165_go(kop, null, b1, null, false)->>'err');
  fails := fails || pg_temp.t165_is('c26 no number: asks first', t, 'NEEDS_SURE/NEEDS_SURE');
  fails := fails || pg_temp.t165_is('c26 nothing deleted yet', (
      (select count(*) from public.gym_members where member_id = b1) + (select count(*) from auth.users where id = v1))::text, '2');
  r := pg_temp.t165_go(kop, null, b1, null, true);
  fails := fails || pg_temp.t165_is('c26 with p_sure: reset', (r->'accounts'->>'reset') || '/' || coalesce(r->>'err', ''), '1/');
  fails := fails || pg_temp.t165_is('c26 app row and account gone', (
      (select count(*) from public.gym_members where member_id = b1) + (select count(*) from auth.users where id = v1))::text, '0');
  r := pg_temp.t165_go(kop, null, b1);
  fails := fails || pg_temp.t165_is('c30 second tap: the same answer', (r->>'again') || '/' || (r->'accounts'->>'reset'), 'true/1');
  checks := checks + 5;

  -- c27 a number the gym knows only from the check-in poster (gym_phone_links), and one known only from the phone
  -- sign-in account itself: both are other numbers.
  b1 := pg_temp.t165_app(gid, 'Poster', null, null, false);
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (gid, b1, 'm-other', '+919811116597');
  b2 := pg_temp.t165_app(gid, 'Signin', null, null, false);
  v1 := pg_temp.t165_user(pg_temp.t165_pmail('9811116596', secret), 'phone', now()); perform pg_temp.t165_link(b2, v1);
  t := (pg_temp.t165_go(kop, null, b1, null, true)->>'err') || '/' || (pg_temp.t165_go(kop, null, b2, null, true)->>'err');
  fails := fails || pg_temp.t165_is('c27 poster number, sign-in number', t, 'NOT_TEST_PERSON/NOT_TEST_PERSON');
  fails := fails || pg_temp.t165_is('c27 both rows and the account stay', (
      (select count(*) from public.gym_members where member_id in (b1, b2)) + (select count(*) from auth.users where id = v1))::text, '3');
  checks := checks + 2;

  -- c31 (review, 23 Dec) a signed-in member with no number typed a test person's number at the poster and the desk said
  -- no: starting the test person as new keeps the member and the account. c32 no number in the app, but the desk's record
  -- of them (appMemberId), or their request joined to that record, has a real number: refused with p_sure too.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-typed', '{"fullName":"Typed Person","phone":"+919811116531"}', 1);
  b1 := pg_temp.t165_app(gid, 'Typer', null, null, false);
  v1 := pg_temp.t165_user('typer.t165@example.com', 'google', now()); perform pg_temp.t165_link(b1, v1);
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone, status, decided_at)
    values (gid, b1, 'm-typed', '+919811116531', 'declined', now());
  r := pg_temp.t165_go(kop, 'm-typed');
  fails := fails || pg_temp.t165_is('c31 the test person goes, the member and the account stay', coalesce(r->>'err', 'ok') || '/' ||
    (select count(*) from public.gym_members where member_id = b1)::text || '/' || (select count(*) from auth.users where id = v1)::text, 'ok/1/1');
  b1 := pg_temp.t165_app(gid, 'Seeta', null, null, false);
  b2 := pg_temp.t165_app(gid, 'Tara', null, null, false);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-seeta', jsonb_build_object('fullName', 'Seeta', 'phone', '+919811116595', 'appMemberId', b1::text), 1),
    (gid, 'enquiry', 'ask-t165-tara', jsonb_build_object('name', 'Tara', 'phone', '+919811116594', 'status', 'joined',
       'memberId', 'm-i', 'deskAsk', jsonb_build_object('at', 1, 'appMember', b2::text)), 1);
  t := coalesce(pg_temp.t165_go(kop, null, b1, null, true)->>'err', 'ok') || '/' || coalesce(pg_temp.t165_go(kop, null, b2, null, true)->>'err', 'ok');
  fails := fails || pg_temp.t165_is('c32 a real number on the record or the joined request', t, 'NOT_TEST_PERSON/NOT_TEST_PERSON');
  checks := checks + 2;

  -- c28 an empty code list, and c29 no secret: nobody with a number is a test person.
  select member_id into b2 from public.gym_members where key_hash = public._hash_key('t165-veer');
  update public.phone_code_settings set owner_test_codes = '{}';
  t := (pg_temp.t165_go(kop, null, b2)->>'err') || '/' || (pg_temp.t165_go(kop, null, b2, null, true)->>'err');
  fails := fails || pg_temp.t165_is('c28 empty list', t, 'NOT_TEST_PERSON/NOT_TEST_PERSON');
  delete from public.phone_code_settings;
  fails := fails || pg_temp.t165_is('c29 no secret', pg_temp.t165_go(kop, null, b2, null, true)->>'err', 'NOT_TEST_PERSON');
  fails := fails || pg_temp.t165_is('c29 Veer still there', (select count(*)::text from public.gym_members where member_id = b2), '1');
  insert into public.phone_code_settings(secret) values (secret);
  checks := checks + 3;

  -- ---------------------------------------------------------------- c10 another member untouched (after every call)
  fails := fails || pg_temp.t165_is('c10 Isha untouched', (
      (select count(*) from public.crm_records where gym_id = gid and id = 'm-i' and not deleted)
    + (select count(*) from public.gym_members where member_id = ai)
    + (select count(*) from auth.users where id = ui)
    + (select count(*) from public.member_items where member_id = ui))::text, '4');
  checks := checks + 1;

  -- ---------------------------------------------------------------- c12 the audit row names no person
  fails := fails || pg_temp.t165_is('c12 one audit row for Aarav''s list id', (select count(*)::text from public.hq_audit
    where gym_id = gid and action = 'start_test_member_fresh' and detail->>'target' = 'm-a'), '1');
  fails := fails || pg_temp.t165_is('c12 app member target is the id passed', (select count(*)::text from public.hq_audit
    where gym_id = gid and action = 'start_test_member_fresh' and detail->>'target' = ab::text), '1');
  select string_agg(detail::text, ' ') into t from public.hq_audit where gym_id = gid and action = 'start_test_member_fresh';
  fails := fails || pg_temp.t165_is('c12 no e-mail, name or number in any audit row', (
    t is not null and position('@' in t) = 0 and t !~ '9811116|98765165'
    and t !~* '(Aarav|Bina|Chetan|Deepa|Esha|Farhan|Gita|Harsh|Isha|Jaya|Kiran|Lata|Lalit|Mira|Neel|Omkar|Pari)')::text, 'true');
  checks := checks + 3;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
