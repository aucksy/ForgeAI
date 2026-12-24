-- R-1188 test (0193): sign-in to the gym panel, known devices.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0193 this test fails (no staff_ask_new_pin). Fake numbers only (90001 85xxx); the secret is a test value.
-- All of it is one transaction, so now() stands still: a request is moved in time by its row.

create or replace function pg_temp.t185_is(p_label text, p_got text, p_want text) returns text
  language plpgsql as $$
begin
  perform set_config('t185.n', (coalesce(nullif(current_setting('t185.n', true), ''), '0')::int + 1)::text, true);
  if p_got is distinct from p_want then return ' ' || p_label || ':' || coalesce(left(p_got, 160), 'null'); end if;
  return '';
end $$;

-- The answer, or {"raised": "<the error>"}.
create or replace function pg_temp.t185_try(p_sql text) returns jsonb
  language plpgsql as $$
declare r jsonb;
begin
  execute p_sql into r;
  return coalesce(r, '{"done": true}'::jsonb);
exception when others then
  return jsonb_build_object('raised', sqlerrm);
end $$;

create or replace function pg_temp.t185_proof(p_phone text) returns text
  language sql volatile as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-r1188-0123456789abcdef0123456789ab', 'sha256'), 'hex')
    from (select 'v1.pin.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || md5(random()::text || clock_timestamp()::text) as b) x
$$;

create or replace function pg_temp.t185_ask(p_phone text, p_pin text, p_mark text default null, p_gym uuid default null, p_device text default 'iPhone')
  returns jsonb language sql volatile as $$
  select public.staff_ask_new_pin(pg_temp.t185_proof(p_phone), p_pin, p_mark, p_gym, p_device)
$$;

-- Sign in from one address.
create or replace function pg_temp.t185_in(p_phone text, p_pin text, p_ip text) returns jsonb
  language plpgsql as $$
begin
  perform set_config('request.headers', jsonb_build_object('cf-connecting-ip', p_ip)::text, true);
  return public.staff_sign_in(p_phone, p_pin, 't185');
end $$;

-- The same, and everything it wrote is taken back: two tries can be compared from the very same state.
create or replace function pg_temp.t185_peek(p_phone text, p_pin text, p_ip text) returns jsonb
  language plpgsql as $$
declare r jsonb;
begin
  r := pg_temp.t185_in(p_phone, p_pin, p_ip);
  r := r || jsonb_build_object('tries', (select count(distinct at) from public.gym_signin_fails where phone = p_phone));
  raise exception 'T185 %', r;
exception when others then
  if sqlerrm like 'T185 %' then return substr(sqlerrm, 6)::jsonb; end if;
  return jsonb_build_object('raised', sqlerrm);
end $$;

create or replace function pg_temp.t185_gym(p_name text, p_code text, p_group uuid default null) returns uuid
  language sql volatile as $$
  insert into public.gyms(name, join_code, group_id) values (p_name, p_code, p_group) returning gym_id
$$;

create or replace function pg_temp.t185_person(p_gym uuid, p_name text, p_phone text, p_role text, p_pin text default null) returns uuid
  language plpgsql as $$
declare s uuid;
begin
  insert into public.gym_staff(gym_id, name, phone, role) values (p_gym, p_name, p_phone, p_role) returning staff_id into s;
  if p_pin is not null then
    insert into public.gym_staff_pins(staff_id, pin_hash) values (s, extensions.crypt(p_pin, extensions.gen_salt('bf', 4)));
  end if;
  return s;
end $$;

create or replace function pg_temp.t185_pin_is(p_staff uuid, p_pin text) returns text
  language sql as $$
  select coalesce((select pin_hash = extensions.crypt(p_pin, pin_hash) from public.gym_staff_pins where staff_id = p_staff), false)::text
$$;

create or replace function pg_temp.t185_live(p_key text) returns text
  language sql as $$
  select coalesce((select (ended_at is null)::text from public.gym_sessions where key_hash = public._hash_key(p_key)), 'none')
$$;

create or replace function pg_temp.t185_known(p_mark text, p_staff uuid) returns text
  language sql as $$ select public._browser_known(p_mark, array[p_staff])::text $$;

create or replace function pg_temp.t185_mark(p_key text, p_mark text default null) returns text
  language sql volatile as $$ select public.staff_remember_browser(p_key, p_mark)->>'mark' $$;

-- 'ready': the start time was a minute ago. 'over': the end was a minute ago.
create or replace function pg_temp.t185_move(p_wait_key text, p_to text) returns void
  language sql as $$
  update public.gym_new_pin_waits
     set starts_at = case p_to when 'ready' then now() - interval '1 minute' else now() - interval '48 hours 1 minute' end,
         ends_at   = case p_to when 'ready' then now() + interval '47 hours 59 minutes' else now() - interval '1 minute' end
   where key_hash = public._hash_key(p_wait_key)
$$;

create or replace function pg_temp.t185_state(p_wait_key text) returns text
  language sql as $$ select public.staff_new_pin_state(p_wait_key)->>'state' $$;

create or replace function pg_temp.t185_paused(p_gym uuid, p_status text) returns void
  language plpgsql as $$
begin
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = p_status where gym_id = p_gym;
  perform set_config('forgeai.hq', 'off', true);
end $$;

-- Is the lock of this number held by this connection?
create or replace function pg_temp.t185_locked(p_phone text) returns text
  language sql as $$
  select exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and objsubid = 1
                    and objid::bigint = (hashtext('signin:' || p_phone)::bigint & 4294967295))::text
$$;

do $$
declare
  hq text := 'person@example.com';
  grp uuid; g1 uuid; g1b uuid; g2 uuid; g3 uuid; gx uuid; s1 uuid; s1b uuid; s2 uuid; s2b uuid; sd uuid; sx uuid; sy uuid;
  k1 text; k1b text; k2 text; kd text; kx text; ky text; m1 text; m2 text; m3 text;
  r jsonb; r2 jsonb; w text; w2 text; id_ uuid; c text; i int; n int; fn text; src text; a int; b int; t timestamptz; p text;
  fails text := '';
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r1188-0123456789abcdef0123456789ab');

  -- Business A: two branches, two owners, one desk person.
  insert into public.gym_groups(name) values ('T185 A') returning group_id into grp;
  g1 := pg_temp.t185_gym('T185 Iron', 'T185A1', grp);
  g1b := pg_temp.t185_gym('T185 Iron West', 'T185A2', grp);
  s1 := pg_temp.t185_person(g1, 'Asha Owner', '9000193001', 'owner', '730811');
  s1b := pg_temp.t185_person(g1b, 'Asha Owner', '9000193001', 'owner', '730811');
  s2 := pg_temp.t185_person(g1, 'Bina Partner', '9000193002', 'owner', '730821');
  s2b := pg_temp.t185_person(g1b, 'Bina Partner', '9000193002', 'owner', '730821');
  sd := pg_temp.t185_person(g1, 'Dev Desk', '9000193003', 'staff', '730831');
  k1 := public._new_session(s1, 't185'); k1b := public._new_session(s1b, 't185');
  k2 := public._new_session(s2, 't185'); kd := public._new_session(sd, 't185');

  -- ================================================================ 1. a new PIN asked on an unknown device
  r := pg_temp.t185_ask('9000193001', '730812');
  w := r->>'waitKey';
  fails := fails || pg_temp.t185_is('1 waits', (r->>'ok') || (r->>'now') || (r->>'role') || (r->>'hasOldPin'), 'truefalseownertrue');
  fails := fails || pg_temp.t185_is('1 state', pg_temp.t185_state(w), 'waiting');
  fails := fails || pg_temp.t185_is('1 times', ((r->>'startsAt')::timestamptz = public._new_pin_starts_at(now())
    and (r->>'endsAt')::timestamptz = (r->>'startsAt')::timestamptz + interval '48 hours')::text, 'true');
  fails := fails || pg_temp.t185_is('1 old PIN kept', pg_temp.t185_pin_is(s1, '730811') || pg_temp.t185_pin_is(s1b, '730811'), 'truetrue');
  fails := fails || pg_temp.t185_is('1 still signed in', pg_temp.t185_live(k1) || pg_temp.t185_live(k1b), 'truetrue');
  fails := fails || pg_temp.t185_is('1 bell', (select count(*) from public.gym_alerts where kind = 'new_pin_ask' and gym_id in (g1, g1b)
    and audience = 'owner' and urgent and route = '/' and line = 'Someone asks for a new PIN for Asha Owner. '
      || 'Is it really Asha Owner? Open MettleUp and tap Yes or No. If you see no question, close MettleUp and open it again.')::text, '2');
  fails := fails || pg_temp.t185_is('1 bell is news', public._alert_needs('new_pin_ask', '/'), 'info');
  -- the page was closed: sign-in with the new PIN says when, and it is not a wrong try.
  r2 := pg_temp.t185_in('9000193001', '730812', '10.85.1.1');
  fails := fails || pg_temp.t185_is('1 too early', (r2->>'error') || (r2->>'role') || (r2->>'hasOldPin') || ((r2->>'startsAt') = (r->>'startsAt'))::text, 'PIN_WAITSownertruetrue');
  fails := fails || pg_temp.t185_is('1 not counted', (select count(*) from public.gym_signin_fails where phone = '9000193001')::text, '0');
  -- the old PIN and a wrong PIN work as before.
  fails := fails || pg_temp.t185_is('1 old PIN signs in', pg_temp.t185_in('9000193001', '730811', '10.85.1.1')->>'via', 'pin');
  fails := fails || pg_temp.t185_is('1 wrong PIN', pg_temp.t185_in('9000193001', '555123', '10.85.1.1')->>'error', 'WRONG_CODE');
  delete from public.gym_signin_fails where phone = '9000193001';

  -- device names: only the 7 words of the panel.
  fails := fails || pg_temp.t185_is('1 device', (select device from public.gym_new_pin_waits where key_hash = public._hash_key(w)), 'iPhone');

  -- ================================================================ 2. who sees the question
  r := public.staff_new_pin_asks(k1);
  id_ := (r->0->>'waitId')::uuid;
  fails := fails || pg_temp.t185_is('2 the owner sees it', jsonb_array_length(r) || (r->0->>'me') || (r->0->>'name') || (r->0->>'device') || (r->0->>'role')
    || coalesce(r->0->>'newNumberEnds', '-'), '1trueAsha OwneriPhoneowner-');
  fails := fails || pg_temp.t185_is('2 signed in at another branch is me', public.staff_new_pin_asks(k1b)->0->>'me', 'true');
  r := public.staff_new_pin_asks(k2);
  fails := fails || pg_temp.t185_is('2 another owner sees it', jsonb_array_length(r) || (r->0->>'me') || (r->0->>'name'), '1falseAsha Owner');
  fails := fails || pg_temp.t185_is('2 no number, no key', (r::text like '%90001930%' or r::text like '%hash%')::text, 'false');
  fails := fails || pg_temp.t185_is('2 the front desk does not', public.staff_new_pin_asks(kd)::text, '[]');
  fails := fails || pg_temp.t185_is('2 the front desk may not answer', public.staff_answer_new_pin(kd, id_, true)->>'error', 'GONE');
  fails := fails || pg_temp.t185_is('2 no such request', public.staff_answer_new_pin(k1, gen_random_uuid(), true)->>'error', 'GONE');
  fails := fails || pg_temp.t185_is('2 no key', pg_temp.t185_try(format('select public.staff_new_pin_asks(%L)', 'nobody'))->>'raised', 'BAD_KEY');
  -- an old owner key of the gym may answer too.
  insert into public.gym_owner_keys(gym_id, key_hash) values (g1, public._hash_key('t185-old-owner-key'));
  fails := fails || pg_temp.t185_is('2 old owner key', jsonb_array_length(public.staff_new_pin_asks('t185-old-owner-key'))::text, '1');
  fails := fails || pg_temp.t185_is('2 old owner key has no mark', coalesce(pg_temp.t185_mark('t185-old-owner-key'), 'null'), 'null');

  -- ================================================================ 3. yes, and known devices after a new PIN
  m1 := pg_temp.t185_mark(k1); m2 := pg_temp.t185_mark(k1b);
  c := public.owner_make_signin_code(k2, s1)->>'code';
  r := public.staff_answer_new_pin(k1, id_, true);
  fails := fails || pg_temp.t185_is('3 yes', r::text, '{"ok": true, "state": "started"}');
  fails := fails || pg_temp.t185_is('3 the page hears it', pg_temp.t185_state(w), 'started');
  fails := fails || pg_temp.t185_is('3 PIN in both branches', pg_temp.t185_pin_is(s1, '730812') || pg_temp.t185_pin_is(s1b, '730812'), 'truetrue');
  fails := fails || pg_temp.t185_is('3 only this device stays', pg_temp.t185_live(k1) || pg_temp.t185_live(k1b), 'truefalse');
  fails := fails || pg_temp.t185_is('3 known devices after yes', pg_temp.t185_known(m1, s1) || pg_temp.t185_known(m2, s1b), 'truefalse');
  fails := fails || pg_temp.t185_is('3 an older code is gone', pg_temp.t185_in('9000193001', c, '10.85.1.2')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.t185_is('3 the new PIN signs in', pg_temp.t185_in('9000193001', '730812', '10.85.1.2')->>'via', 'pin');
  fails := fails || pg_temp.t185_is('3 bell', (select count(*) from public.gym_alerts where kind = 'pin_reset' and gym_id = g1
    and line like 'Asha Owner''s new PIN works now. They are signed out on every other phone%')::text, '1');
  fails := fails || pg_temp.t185_is('3 how', (select how || (started_at is not null)::text || (pin_hash is null)::text || (answered_by = s1)::text
    from public.gym_new_pin_waits where wait_id = id_), 'yestruetruetrue');
  -- two answers at the same time: the second one hears what happened.
  fails := fails || pg_temp.t185_is('3 yes then no', public.staff_answer_new_pin(k2, id_, false)::text, '{"ok": false, "state": "started"}');
  fails := fails || pg_temp.t185_is('3 nothing changed', pg_temp.t185_pin_is(s1, '730812'), 'true');

  -- ================================================================ 4. no
  r := pg_temp.t185_ask('9000193001', '730813', null, null, 'MettleUp help');
  w := r->>'waitKey';
  r2 := public.staff_new_pin_asks(k2);
  id_ := (r2->0->>'waitId')::uuid;
  fails := fails || pg_temp.t185_is('4 device names', r2->0->>'device', 'Browser');
  fails := fails || pg_temp.t185_is('4 no', public.staff_answer_new_pin(k2, id_, false)::text, '{"ok": true, "state": "stopped"}');
  fails := fails || pg_temp.t185_is('4 the page hears it', pg_temp.t185_state(w), 'stopped');
  fails := fails || pg_temp.t185_is('4 no then yes', public.staff_answer_new_pin(k1, id_, true)::text, '{"ok": false, "state": "stopped"}');
  fails := fails || pg_temp.t185_is('4 PIN and sign-in stay', pg_temp.t185_pin_is(s1, '730812') || pg_temp.t185_live(k1), 'truetrue');
  fails := fails || pg_temp.t185_is('4 the PIN is not a PIN', pg_temp.t185_in('9000193001', '730813', '10.85.1.3')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.t185_is('4 no card left', public.staff_new_pin_asks(k1)::text, '[]');

  -- ================================================================ 5. a known device: at once
  c := public.owner_make_signin_code(k2, s1)->>'code';
  k1b := public._new_session(s1b, 't185');
  m2 := pg_temp.t185_mark(k1b);
  w := pg_temp.t185_ask('9000193001', '730814')->>'waitKey';
  r := pg_temp.t185_ask('9000193001', '730815', m1);
  fails := fails || pg_temp.t185_is('5 at once', r::text, '{"ok": true, "now": true, "people": 2}');
  fails := fails || pg_temp.t185_is('5 PIN', pg_temp.t185_pin_is(s1, '730815') || pg_temp.t185_pin_is(s1b, '730815'), 'truetrue');
  fails := fails || pg_temp.t185_is('5 every other sign-in ends', pg_temp.t185_live(k1) || pg_temp.t185_live(k1b), 'falsefalse');
  fails := fails || pg_temp.t185_is('5 the open request ends', pg_temp.t185_state(w), 'over');
  fails := fails || pg_temp.t185_is('5 known devices', pg_temp.t185_known(m1, s1) || pg_temp.t185_known(m2, s1), 'truefalse');
  fails := fails || pg_temp.t185_is('5 an older code is gone', pg_temp.t185_in('9000193001', c, '10.85.1.4')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.t185_is('5 an ended key is not remembered',
    pg_temp.t185_try(format('select public.staff_remember_browser(%L, %L)', k1, m1))->>'raised', 'BAD_KEY');
  delete from public.gym_signin_fails where phone = '9000193001';

  -- a gym on its first day.
  r := public.gym_create_online('T185 First Day', 'First Owner', '9000193010', null, null, '730816');
  m3 := pg_temp.t185_mark(r->>'sessionKey');
  perform public.staff_sign_out(r->>'sessionKey');
  fails := fails || pg_temp.t185_is('5 first day', pg_temp.t185_ask('9000193010', '730817', m3)->>'now', 'true');

  -- ================================================================ 6. a shared desk computer, other gyms, ended marks
  k1 := public._new_session(s1, 't185');
  m3 := pg_temp.t185_mark(kd);                        -- the desk person first
  fails := fails || pg_temp.t185_is('6 one mark', (pg_temp.t185_mark(k1, m3) = m3)::text, 'true');  -- then the owner
  fails := fails || pg_temp.t185_is('6 shared', pg_temp.t185_known(m3, s1) || pg_temp.t185_known(m3, sd), 'falsefalse');
  fails := fails || pg_temp.t185_is('6 shared asks', (pg_temp.t185_ask('9000193001', '730818', m3)->>'now') || (pg_temp.t185_ask('9000193003', '730819', m3)->>'now'), 'falsefalse');
  k2 := public._new_session(s2, 't185');
  m2 := pg_temp.t185_mark(k2);                        -- the other order: an owner first, then the desk person
  perform pg_temp.t185_mark(kd, m2);
  fails := fails || pg_temp.t185_is('6 other order', pg_temp.t185_known(m2, s2) || pg_temp.t185_known(m2, sd), 'falsefalse');
  -- a made-up mark is never taken over.
  p := repeat('ab', 32);
  fails := fails || pg_temp.t185_is('6 made-up mark', (pg_temp.t185_mark(k1, p) = p)::text, 'false');
  -- the desk person is removed: the computer stays shared, and the open request ends.
  perform public.owner_remove_person(k2, sd);
  fails := fails || pg_temp.t185_is('6 shared after removing', pg_temp.t185_known(m3, s1), 'false');
  fails := fails || pg_temp.t185_is('6 removed ends the request', (select state from public.gym_new_pin_waits where staff_id = sd), 'stopped');
  -- added again: the old device is not known.
  sd := (public.owner_add_person(k2, 'Dev Desk', '9000193003', 'staff')->>'staffId')::uuid;
  fails := fails || pg_temp.t185_is('6 added again', pg_temp.t185_ask('9000193003', '730819', m3)->>'now', 'false');
  update public.gym_new_pin_waits set state = 'stopped', pin_hash = null where staff_id = sd;
  -- more than 90 days ago does not count, for the person and for the other person.
  update public.gym_known_browsers set seen_at = now() - interval '91 days' where mark_hash = public._hash_key(m3) and staff_id <> s1;
  fails := fails || pg_temp.t185_is('6 other person long ago', pg_temp.t185_known(m3, s1), 'true');
  update public.gym_known_browsers set seen_at = now() - interval '91 days' where mark_hash = public._hash_key(m3);
  fails := fails || pg_temp.t185_is('6 person long ago', pg_temp.t185_known(m3, s1), 'false');

  -- a mark from another gym does not count; one number on two gyms.
  g2 := pg_temp.t185_gym('T185 Other', 'T185B1');
  sx := pg_temp.t185_person(g2, 'Asha Elsewhere', '9000193001', 'staff', '730841');
  kx := public._new_session(sx, 't185');
  m3 := pg_temp.t185_mark(kx);
  r := pg_temp.t185_ask('9000193001', '730818', m3);
  fails := fails || pg_temp.t185_is('6 which gym', (r->>'error') || jsonb_array_length(r->'gyms') || (r->'gyms'->0 ? 'gymId')::text || (r->'gyms'->0 ? 'madeAt')::text, 'PICK_GYM2truetrue');
  r := pg_temp.t185_ask('9000193001', '730818', m3, g1b);
  w := r->>'waitKey';
  fails := fails || pg_temp.t185_is('6 mark from another gym', r->>'now', 'false');
  fails := fails || pg_temp.t185_is('6 the other gym shows no card', public.staff_new_pin_asks(kx)::text, '[]');
  id_ := (public.staff_new_pin_asks(k1)->0->>'waitId')::uuid;
  fails := fails || pg_temp.t185_is('6 the other gym may not answer', public.staff_answer_new_pin(kx, id_, true)->>'error', 'GONE');
  fails := fails || pg_temp.t185_is('6 the other gym at once', pg_temp.t185_ask('9000193001', '730842', m3, g2)::text, '{"ok": true, "now": true, "people": 1}');
  fails := fails || pg_temp.t185_is('6 and this one waits on', pg_temp.t185_state(w), 'waiting');
  fails := fails || pg_temp.t185_is('6 unknown gym', pg_temp.t185_ask('9000193001', '730842', m3, gen_random_uuid())->>'error', 'NO_PERSON');

  -- a new request takes the place of the older one.
  r := pg_temp.t185_ask('9000193001', '730820', null, g1);
  fails := fails || pg_temp.t185_is('6 replaced', pg_temp.t185_state(w) || pg_temp.t185_state(r->>'waitKey'), 'overwaiting');
  fails := fails || pg_temp.t185_is('6 one card', jsonb_array_length(public.staff_new_pin_asks(k1))::text, '1');

  -- ================================================================ 7. sign out everywhere, set my PIN, a desk number
  m1 := pg_temp.t185_mark(k1);
  k1b := public._new_session(s1b, 't185');
  m2 := pg_temp.t185_mark(k1b);
  c := public.owner_make_signin_code(k2, s1)->>'code';
  perform public.owner_sign_out_person(k1, s1);
  fails := fails || pg_temp.t185_is('7 sign out everywhere', pg_temp.t185_live(k1) || pg_temp.t185_live(k1b) || pg_temp.t185_pin_is(s1, '730815')
    || pg_temp.t185_state(r->>'waitKey'), 'truefalsefalsestopped');
  fails := fails || pg_temp.t185_is('7 the device that tapped stays known', pg_temp.t185_known(m1, s1) || pg_temp.t185_known(m2, s1b), 'truefalse');
  fails := fails || pg_temp.t185_is('7 an older code is gone', pg_temp.t185_in('9000193001', c, '10.85.1.5')->>'error', 'WRONG_CODE');
  -- a person with no old PIN.
  r := pg_temp.t185_ask('9000193001', '730822', null, g1);
  fails := fails || pg_temp.t185_is('7 no old PIN', (r->>'hasOldPin') || (public.staff_new_pin_state(r->>'waitKey')->>'hasOldPin')
    || (public.staff_new_pin_asks(k1)->0->>'hasOldPin') || (pg_temp.t185_in('9000193001', '730822', '10.85.1.6')->>'hasOldPin'), 'falsefalsefalsefalse');
  r2 := public.staff_set_pin(k1, '730823');
  fails := fails || pg_temp.t185_is('7 set my PIN', (r2->>'ok') || pg_temp.t185_state(r->>'waitKey'), 'trueover');
  -- the front desk: its own words, its own request; a changed number ends it.
  r := pg_temp.t185_ask('9000193003', '730824');
  w := r->>'waitKey';
  fails := fails || pg_temp.t185_is('7 staff words', (r->>'role') || (r->>'hasOldPin') || (public.staff_new_pin_state(w)->>'role')
    || (public.staff_new_pin_asks(k1)->0->>'role') || (pg_temp.t185_in('9000193003', '730824', '10.85.1.7')->>'role'), 'stafffalsestaffstaffstaff');
  kd := public._new_session(sd, 't185');
  m3 := pg_temp.t185_mark(kd);
  fails := fails || pg_temp.t185_is('7 the desk sees its own', public.staff_new_pin_asks(kd)->0->>'me', 'true');
  r := public.owner_change_person_phone(k1, sd, '9000193004');
  fails := fails || pg_temp.t185_is('7 desk number', (r->>'ok') || (r->>'waiting') || pg_temp.t185_live(kd) || pg_temp.t185_state(w) || pg_temp.t185_known(m3, sd), 'truefalsefalsestoppedfalse');
  -- the desk person says yes for himself; the owners hear it.
  kd := public._new_session(sd, 't185');
  w := pg_temp.t185_ask('9000193004', '730825')->>'waitKey';
  r := public.staff_answer_new_pin(kd, (public.staff_new_pin_asks(kd)->0->>'waitId')::uuid, true);
  fails := fails || pg_temp.t185_is('7 desk yes', (r->>'state') || pg_temp.t185_live(kd) || pg_temp.t185_pin_is(sd, '730825'), 'startedtruetrue');

  -- ================================================================ 8. start hours
  for r in select x from jsonb_array_elements('[["2026-12-26 21:00","2026-12-28 10:00"],["2026-12-26 14:00","2026-12-27 14:00"],
      ["2026-12-26 08:00","2026-12-27 10:00"],["2026-12-26 19:59","2026-12-27 19:59"],["2026-12-26 20:00","2026-12-28 10:00"],
      ["2026-12-26 09:59","2026-12-27 10:00"],["2026-12-26 10:00","2026-12-27 10:00"]]'::jsonb) x loop
    fails := fails || pg_temp.t185_is('8 asked ' || (r->>0),
      to_char(public._new_pin_starts_at((r->>0)::timestamp at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), r->>1);
  end loop;

  -- ================================================================ 9. nobody answers; the time comes; nobody uses it
  g3 := pg_temp.t185_gym('T185 Quiet', 'T185C1');
  sx := pg_temp.t185_person(g3, 'Chandra Owner', '9000193020', 'owner', '730851');
  kx := public._new_session(sx, 't185');
  m1 := pg_temp.t185_mark(kx);
  w := pg_temp.t185_ask('9000193020', '730852')->>'waitKey';
  perform pg_temp.t185_move(w, 'ready');
  fails := fails || pg_temp.t185_is('9 ready', pg_temp.t185_state(w), 'ready');
  fails := fails || pg_temp.t185_is('9 card says ready', public.staff_new_pin_asks(kx)->0->>'ready', 'true');
  fails := fails || pg_temp.t185_is('9 card stays', jsonb_array_length(public.staff_new_pin_asks(kx))::text, '1');
  fails := fails || pg_temp.t185_is('9 signed in until then', pg_temp.t185_live(kx), 'true');
  r := pg_temp.t185_in('9000193020', '730852', '10.85.2.1');
  ky := r->>'sessionKey';
  fails := fails || pg_temp.t185_is('9 opens', (r->>'via') || pg_temp.t185_live(ky) || pg_temp.t185_live(kx), 'pintruefalse');
  fails := fails || pg_temp.t185_is('9 PIN', pg_temp.t185_pin_is(sx, '730852') || pg_temp.t185_state(w), 'truestarted');
  fails := fails || pg_temp.t185_is('9 known devices stay', pg_temp.t185_known(m1, sx), 'true');
  fails := fails || pg_temp.t185_is('9 bell', (select count(*) from public.gym_alerts where gym_id = g3 and kind = 'pin_reset'
    and line like '%works now on a new phone or computer. If they did not ask for it,%Sign out everywhere%sign-in code.')::text, '1');
  -- his known device brings him back at once, and ends the other sign-in.
  r := pg_temp.t185_ask('9000193020', '730853', m1);
  fails := fails || pg_temp.t185_is('9 the way back', (r->>'now') || pg_temp.t185_live(ky), 'truefalse');
  -- nobody uses the new PIN.
  w := pg_temp.t185_ask('9000193020', '730854')->>'waitKey';
  perform pg_temp.t185_move(w, 'over');
  r := pg_temp.t185_in('9000193020', '730854', '10.85.2.2');
  fails := fails || pg_temp.t185_is('9 over', (r->>'error') || (r->>'role') || pg_temp.t185_state(w), 'PIN_OVERownerover');
  fails := fails || pg_temp.t185_is('9 over is not a wrong try', (select count(*) from public.gym_signin_fails where phone = '9000193020')::text, '0');
  fails := fails || pg_temp.t185_is('9 old PIN', pg_temp.t185_in('9000193020', '730853', '10.85.2.2')->>'via', 'pin');
  update public.gym_new_pin_waits set ends_at = now() - interval '8 days' where key_hash = public._hash_key(w);
  fails := fails || pg_temp.t185_is('9 after a week', pg_temp.t185_in('9000193020', '730854', '10.85.2.3')->>'error', 'WRONG_CODE');
  delete from public.gym_signin_fails where phone = '9000193020';
  fails := fails || pg_temp.t185_is('9 ask again after the end', pg_temp.t185_ask('9000193020', '730855')->>'now', 'false');

  -- ================================================================ 10. an old page; the proof
  p := pg_temp.t185_proof('9000193020');
  r := pg_temp.t185_try(format('select public.staff_reset_pin_with_proof(%L, %L)', p, '730856'));
  fails := fails || pg_temp.t185_is('10 old call', (r->>'raised' ~* 'could not find the function')::text, 'true');
  r := pg_temp.t185_try(format('select public.staff_reset_pin_with_proof_gym(%L, %L, %L)', p, '730856', g3));
  fails := fails || pg_temp.t185_is('10 old call with a gym', (r->>'raised' ~* 'could not find the function')::text, 'true');
  fails := fails || pg_temp.t185_is('10 no PIN set', pg_temp.t185_pin_is(sx, '730853'), 'true');
  fails := fails || pg_temp.t185_is('10 bad proof', public.staff_reset_pin_with_proof('anything', '730856')->>'error', 'BAD_PROOF');
  fails := fails || pg_temp.t185_is('10 weak PIN', public.staff_ask_new_pin(p, '123456')->>'error', 'WEAK_PIN');
  fails := fails || pg_temp.t185_is('10 the proof is still good', public.staff_ask_new_pin(p, '730856')->>'ok', 'true');
  fails := fails || pg_temp.t185_is('10 and works once', public.staff_ask_new_pin(p, '730857')->>'error', 'BAD_PROOF');
  -- a login with no use for 90 days: no request, on a known and on an unknown device.
  update public.gym_staff set created_at = now() - interval '400 days' where staff_id = sx;
  update public.gym_staff_pins set set_at = now() - interval '300 days' where staff_id = sx;
  update public.gym_sessions set last_seen_at = now() - interval '120 days' where staff_id = sx;
  fails := fails || pg_temp.t185_is('10 idle', (pg_temp.t185_ask('9000193020', '730858', m1)->>'error') || (pg_temp.t185_ask('9000193020', '730858')->>'error'), 'IDLE_LOGINIDLE_LOGIN');

  -- ================================================================ 11. many wrong tries while a PIN waits
  g3 := pg_temp.t185_gym('T185 Tries', 'T185D1');
  sx := pg_temp.t185_person(g3, 'Esha Owner', '9000193030', 'owner', '730861');
  sy := pg_temp.t185_person(g3, 'Farah Owner', '9000193031', 'owner', '730861');
  ky := public._new_session(sy, 't185');
  w := pg_temp.t185_ask('9000193030', '730862')->>'waitKey';
  -- a hundred guesses: each step the same for a login with and without a request.
  for i in 1..100 loop
    if i % 20 = 0 then  -- the lock runs out, so the next ones count again
      update public.gym_staff_pins set locked_until = now() - interval '1 second' where staff_id in (sx, sy) and locked_until is not null;
    end if;
    r := pg_temp.t185_in('9000193030', (200100 + i)::text, '10.85.3.' || (i / 4));
    r2 := pg_temp.t185_in('9000193031', (200100 + i)::text, '10.85.3.' || (i / 4));
    if (select (wrong_tries, lock_streak, locked_until)::text from public.gym_staff_pins where staff_id = sx)
         is distinct from (select (wrong_tries, lock_streak, locked_until)::text from public.gym_staff_pins where staff_id = sy)
       or (select count(*) from public.gym_signin_fails where phone = '9000193030') <> i
       or (select count(*) from public.gym_signin_fails where phone = '9000193031') <> i then
      fails := fails || ' 11 guess ' || i || ' differs'; exit;
    end if;
  end loop;
  fails := fails || pg_temp.t185_is('11 a PIN was locked', (select (lock_streak > 1)::text from public.gym_staff_pins where staff_id = sx), 'true');
  -- the right and a wrong waiting PIN, from the very same state: one answer, one time, both counted.
  r := pg_temp.t185_peek('9000193030', '730862', '10.85.4.1');
  r2 := pg_temp.t185_peek('9000193030', '730869', '10.85.4.1');
  fails := fails || pg_temp.t185_is('11 too many', r->>'error', 'TOO_MANY_TRIES');
  fails := fails || pg_temp.t185_is('11 same answer', (r = r2)::text, 'true');
  fails := fails || pg_temp.t185_is('11 both counted', (r->>'tries') || '|' || (r2->>'tries'), '101|101');
  fails := fails || pg_temp.t185_is('11 it holds no role', (r ? 'role' or r ? 'hasOldPin')::text, 'false');
  fails := fails || pg_temp.t185_is('11 a time', ((r->>'lockedUntil')::timestamptz > now())::text, 'true');
  -- a code opens, and so does the live PIN when it is not locked.
  c := public.owner_make_signin_code(ky, sx)->>'code';
  update public.gym_staff_pins set locked_until = null where staff_id = sx;
  fails := fails || pg_temp.t185_is('11 the live PIN', pg_temp.t185_peek('9000193030', '730861', '10.85.4.2')->>'via', 'pin');
  fails := fails || pg_temp.t185_is('11 a code', pg_temp.t185_in('9000193030', c, '10.85.4.2')->>'via', 'code');
  fails := fails || pg_temp.t185_is('11 it still waits', pg_temp.t185_state(w), 'waiting');

  -- ================================================================ 12. a new mobile number of an owner waits too
  insert into public.gym_groups(name) values ('T185 E') returning group_id into grp;
  g1 := pg_temp.t185_gym('T185 Flex', 'T185E1', grp);
  g1b := pg_temp.t185_gym('T185 Flex West', 'T185E2', grp);
  g2 := pg_temp.t185_gym('T185 Flex Paused', 'T185E3', grp);
  s1 := pg_temp.t185_person(g1, 'Gita Owner', '9000193040', 'owner', '730871');
  s1b := pg_temp.t185_person(g1b, 'Gita Owner', '9000193040', 'owner', '730871');
  s2 := pg_temp.t185_person(g2, 'Gita Owner', '9000193040', 'owner', '730871');
  k1 := public._new_session(s1, 't185');
  m1 := pg_temp.t185_mark(k1);
  perform pg_temp.t185_mark(public._new_session(s2, 't185'), m1);  -- the same browser, in the branch that is paused next
  perform public.owner_change_person_phone(k1, s1, '9000193041');
  perform pg_temp.t185_paused(g2, 'suspended');
  -- confirmed on day 7: longer, one time only.
  update public.gym_staff set phone_waiting_until = now() + interval '1 hour' where staff_id in (s1, s1b);
  r := pg_temp.t185_ask('9000193041', '730872');
  fails := fails || pg_temp.t185_is('12 waits', r->>'now', 'false');
  fails := fails || pg_temp.t185_is('12 day 7', (select bool_and(phone_waiting_until = (r->>'endsAt')::timestamptz)::text from public.gym_staff where staff_id in (s1, s1b)), 'true');
  fails := fails || pg_temp.t185_is('12 both numbers are locked', pg_temp.t185_locked('9000193040') || pg_temp.t185_locked('9000193041'), 'truetrue');
  fails := fails || pg_temp.t185_is('12 not a third one', pg_temp.t185_locked('9000193049'), 'false');
  r2 := public.staff_new_pin_asks(k1);
  fails := fails || pg_temp.t185_is('12 the card says it', (r2->0->>'newNumberEnds') || (r2->0->>'me'), '41true');
  fails := fails || pg_temp.t185_is('12 the old number signs in', pg_temp.t185_in('9000193040', '730871', '10.85.5.1')->>'via', 'pin');
  fails := fails || pg_temp.t185_is('12 the new number says when', pg_temp.t185_in('9000193041', '730872', '10.85.5.1')->>'error', 'PIN_WAITS');
  update public.gym_staff set phone_waiting_until = now() + interval '1 hour' where staff_id in (s1, s1b);
  r := pg_temp.t185_ask('9000193041', '730873');
  fails := fails || pg_temp.t185_is('12 not a second time', (select bool_and(phone_waiting_until = now() + interval '1 hour')::text from public.gym_staff where staff_id in (s1, s1b)), 'true');
  -- no: the new number is cancelled in both open branches; the paused one is skipped and raises nothing.
  r2 := pg_temp.t185_try(format('select public.staff_answer_new_pin(%L, %L, false)', k1, public.staff_new_pin_asks(k1)->0->>'waitId'));
  fails := fails || pg_temp.t185_is('12 no', r2::text, '{"ok": true, "state": "stopped"}');
  fails := fails || pg_temp.t185_is('12 the new number is gone', (select count(*) from public.gym_staff where staff_id in (s1, s1b) and phone_waiting is null and phone = '9000193040')::text, '2');
  fails := fails || pg_temp.t185_is('12 the paused branch keeps its row', (select phone_waiting from public.gym_staff where staff_id = s2), '9000193041');
  -- yes: the login moves in both branches.
  perform public.owner_change_person_phone(k1, s1, '9000193042');
  w := pg_temp.t185_ask('9000193042', '730874')->>'waitKey';
  r := public.staff_answer_new_pin(k1, (public.staff_new_pin_asks(k1)->0->>'waitId')::uuid, true);
  fails := fails || pg_temp.t185_is('12 yes moves it', (r->>'state') || (select count(*) from public.gym_staff
    where staff_id in (s1, s1b) and phone = '9000193042' and phone_waiting is null)::text || pg_temp.t185_pin_is(s1, '730874') || pg_temp.t185_live(k1), 'started2truetrue');
  -- the paused branch keeps the old number: still the same person, in both directions; a front desk person is another one.
  fails := fails || pg_temp.t185_is('12 paused branch, same person', (select phone from public.gym_staff where staff_id = s2)
    || pg_temp.t185_known(m1, s1) || pg_temp.t185_known(m1, s2), '9000193040truetrue');
  sd := pg_temp.t185_person(g1, 'Moti Desk', '9000193047', 'staff');
  perform pg_temp.t185_mark(public._new_session(sd, 't185'), m1);
  fails := fails || pg_temp.t185_is('12 the front desk is another person', pg_temp.t185_known(m1, s1) || pg_temp.t185_known(m1, s2), 'falsefalse');
  delete from public.gym_known_browsers where staff_id = sd;
  -- from my known phone: at once.
  perform public.owner_change_person_phone(k1, s1, '9000193043');
  r := pg_temp.t185_ask('9000193043', '730875', m1);
  fails := fails || pg_temp.t185_is('12 known phone', (r->>'now')
    || (select phone from public.gym_staff where staff_id = s1), 'true9000193043');
  -- cancelled while the PIN waits: yes changes nothing.
  k1 := public._new_session(s1, 't185');
  perform public.owner_change_person_phone(k1, s1, '9000193044');
  w := pg_temp.t185_ask('9000193044', '730876')->>'waitKey';
  id_ := (public.staff_new_pin_asks(k1)->0->>'waitId')::uuid;
  perform public.owner_change_person_phone(k1, s1, '9000193043');
  fails := fails || pg_temp.t185_is('12 cancelled', public.staff_answer_new_pin(k1, id_, true)->>'error', 'NO_PERSON');
  fails := fails || pg_temp.t185_is('12 nothing changed', (select phone from public.gym_staff where staff_id = s1) || pg_temp.t185_pin_is(s1, '730875') || pg_temp.t185_live(k1), '9000193043truetrue');
  fails := fails || pg_temp.t185_is('12 no card left', public.staff_new_pin_asks(k1)::text, '[]');

  -- ================================================================ 13. HQ's code after a call ends everything
  g3 := pg_temp.t185_gym('T185 Flex East', 'T185E4', grp);
  sx := pg_temp.t185_person(g3, 'Gita Owner', '9000193043', 'owner');
  kx := public._new_session(sx, 't185');              -- a second sign-in of the owner, in another branch
  m2 := pg_temp.t185_mark(kx);
  c := public.owner_make_signin_code(kx, sx)->>'code';
  perform public.owner_change_person_phone(kx, sx, '9000193045');
  w := pg_temp.t185_ask('9000193045', '730877')->>'waitKey';
  -- an old owner key in each branch of this owner, and one in a gym that is not theirs.
  gx := pg_temp.t185_gym('T185 Not Theirs', 'T185E5');
  insert into public.gym_owner_keys(gym_id, key_hash)
    select x.g, public._hash_key('t185-old-key-' || x.n) from (values (g1, 1), (g3, 2), (gx, 3)) as x(g, n)
    on conflict (gym_id) do update set key_hash = excluded.key_hash;
  r := public.hq_reset_owner_signin(hq, g1, null, true);
  fails := fails || pg_temp.t185_is('13 the old owner keys end', (select count(*) from public.gym_owner_keys where gym_id in (g1, g3))::text
    || (pg_temp.t185_try(format('select public.staff_new_pin_asks(%L)', 't185-old-key-1'))->>'raised')
    || (select count(*) from public.gym_owner_keys where gym_id = gx)::text, '0BAD_KEY1');
  fails := fails || pg_temp.t185_is('13 every sign-in ends', pg_temp.t185_live(k1) || pg_temp.t185_live(kx), 'falsefalse');
  fails := fails || pg_temp.t185_is('13 no card for that page', pg_temp.t185_try(format('select public.staff_new_pin_asks(%L)', kx))->>'raised', 'BAD_KEY');
  fails := fails || pg_temp.t185_is('13 not known again', pg_temp.t185_try(format('select public.staff_remember_browser(%L, %L)', kx, m2))->>'raised', 'BAD_KEY');
  fails := fails || pg_temp.t185_is('13 the request ends', pg_temp.t185_state(w), 'over');
  fails := fails || pg_temp.t185_is('13 no waiting number', (select count(*) from public.gym_staff where staff_id in (s1, s1b, sx) and phone_waiting is not null)::text, '0');
  fails := fails || pg_temp.t185_is('13 the older code is gone', pg_temp.t185_in('9000193043', c, '10.85.6.1')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.t185_is('13 the new code opens', pg_temp.t185_in('9000193043', r->>'code', '10.85.6.2')->>'via', 'code');
  fails := fails || pg_temp.t185_is('13 the old marks wait', (pg_temp.t185_ask('9000193043', '730878', m2)->>'now') || (pg_temp.t185_ask('9000193043', '730878', m1)->>'now'), 'falsefalse');
  fails := fails || pg_temp.t185_is('13 audit', (select reason || (detail ? 'devices')::text from public.hq_audit where gym_id = g1 and action = 'reset_owner_signin' order by at desc, audit_id desc limit 1),
    'called the saved number and the owner confirmedtrue');
  -- a real owner on a new phone writes to us: his PIN waits, the code from HQ opens at once. After a video call too.
  r := public.hq_reset_owner_signin(hq, g1, s1, true, 'video');
  fails := fails || pg_temp.t185_is('13 video', (select count(*) from public.hq_audit where gym_id = g1 and action = 'reset_owner_signin'
    and reason = 'video call: the owner showed the gym and an ID, and knew 2 things about it')::text, '1');
  r2 := pg_temp.t185_in('9000193043', r->>'code', '10.85.6.3');
  fails := fails || pg_temp.t185_is('13 inside at once', (r2->>'via') || jsonb_array_length(public.staff_new_pin_asks(r2->>'sessionKey')), 'code0');
  fails := fails || pg_temp.t185_is('13 how', pg_temp.t185_try(format('select public.hq_reset_owner_signin(%L, %L, null, true, %L)', hq, g1, 'letter'))->>'raised', 'INVALID');
  fails := fails || pg_temp.t185_is('13 call first', pg_temp.t185_try(format('select public.hq_reset_owner_signin(%L, %L)', hq, g1))->>'raised', 'CONFIRM_CALL');
  -- the owner's number is gone too: the old number and the code, then the new number from that same browser.
  k1 := r2->>'sessionKey';
  m1 := pg_temp.t185_mark(k1);
  perform public.owner_change_person_phone(k1, s1, '9000193046');
  r := pg_temp.t185_ask('9000193046', '730879', m1);
  fails := fails || pg_temp.t185_is('13 number gone', (r->>'now') || (select phone from public.gym_staff where staff_id = s1), 'true9000193046');

  -- ================================================================ 14. HQ sees the requests; a removed owner comes back
  insert into public.gym_groups(name) values ('T185 F') returning group_id into grp;
  g1 := pg_temp.t185_gym('T185 Peak', 'T185F1', grp);
  g1b := pg_temp.t185_gym('T185 Peak West', 'T185F2', grp);
  s1 := pg_temp.t185_person(g1, 'Hari Owner', '9000193050', 'owner', '730881');
  s1b := pg_temp.t185_person(g1b, 'Hari Owner', '9000193050', 'owner', '730881');
  s2 := pg_temp.t185_person(g1, 'Isha Partner', '9000193051', 'owner', '730882');
  s2b := pg_temp.t185_person(g1b, 'Isha Partner', '9000193051', 'owner', '730882');
  sd := pg_temp.t185_person(g1, 'Jai Desk', '9000193052', 'staff', '730883');
  k1 := public._new_session(s1, 't185'); k2 := public._new_session(s2, 't185'); kd := public._new_session(sd, 't185');
  r := public.hq_gym(hq, g1);
  fails := fails || pg_temp.t185_is('14 nothing to show', (r->'newPins')::text || (r->'removedOwners')::text || jsonb_array_length(r->'owners'), '[][]2');
  w := pg_temp.t185_ask('9000193050', '730884', null, null, 'Mac')->>'waitKey';
  r := public.hq_gym(hq, g1)->'newPins'->0;
  fails := fails || pg_temp.t185_is('14 waiting', (r->>'name') || (r->>'device') || (r->>'state') || (r->>'newNumber') || coalesce(r->>'how', '-'), 'Hari OwnerMacwaitingfalse-');
  fails := fails || pg_temp.t185_is('14 also in the other branch', public.hq_gym(hq, g1b)->'newPins'->0->>'name', 'Hari Owner');
  fails := fails || pg_temp.t185_is('14 no secrets', (r ? 'pin_hash' or r ? 'key_hash' or r ? 'phone' or r::text like '%$2a$%')::text, 'false');
  perform pg_temp.t185_move(w, 'ready');
  fails := fails || pg_temp.t185_is('14 ready', public.hq_gym(hq, g1)->'newPins'->0->>'state', 'ready');
  perform pg_temp.t185_in('9000193050', '730884', '10.85.7.1');
  r := public.hq_gym(hq, g1)->'newPins'->0;
  fails := fails || pg_temp.t185_is('14 started by time', (r->>'state') || (r->>'how') || (r->>'startedAt' is not null)::text, 'startedtimetrue');
  update public.gym_new_pin_waits set asked_at = now() - interval '1 hour' where key_hash = public._hash_key(w);
  perform pg_temp.t185_ask('9000193050', '730885');
  k1 := public._new_session(s1, 't185');
  perform public.staff_answer_new_pin(k1, (public.staff_new_pin_asks(k1)->0->>'waitId')::uuid, false);
  r := public.hq_gym(hq, g1)->'newPins';
  fails := fails || pg_temp.t185_is('14 stopped', (r->0->>'state') || jsonb_array_length(r), 'stopped2');
  update public.gym_new_pin_waits set asked_at = now() - interval '15 days' where staff_id in (s1, s1b);
  fails := fails || pg_temp.t185_is('14 after 14 days', (public.hq_gym(hq, g1)->'newPins')::text, '[]');

  -- somebody removed the real owner.
  m2 := pg_temp.t185_mark(k2);
  perform public.owner_remove_person(k2, s1);
  c := public.owner_make_signin_code(k2, s2)->>'code';
  r := public.hq_gym(hq, g1)->'removedOwners';
  fails := fails || pg_temp.t185_is('14 removed owner', jsonb_array_length(r) || (r->0->>'staffId'), '1' || s1);
  fails := fails || pg_temp.t185_is('14 restore needs a call', pg_temp.t185_try(format('select public.hq_restore_owner(%L, %L, %L, null)', hq, g1, s1))->>'raised', 'CONFIRM_CALL');
  fails := fails || pg_temp.t185_is('14 restore: a desk person', pg_temp.t185_try(format('select public.hq_restore_owner(%L, %L, %L, %L)', hq, g1, sd, 'call'))->>'raised', 'GONE');
  perform pg_temp.t185_paused(g1b, 'suspended');  -- also in a paused branch
  r := pg_temp.t185_try(format('select public.hq_restore_owner(%L, %L, %L, %L)', hq, g1, s1, 'call'));
  fails := fails || pg_temp.t185_is('14 back in both branches', (r->>'branches') || (r->>'othersOut') || (r->>'phone')
    || (select count(*) from public.gym_staff where staff_id in (s1, s1b) and removed_at is null), '2190001930502');
  perform pg_temp.t185_paused(g1b, 'active');
  fails := fails || pg_temp.t185_is('14 every owner is told', (select count(*) || max(line) from public.gym_alerts where kind = 'owner_back' and gym_id in (g1, g1b)
    and audience = 'owner' and urgent and route = '/settings/people'),
    '2MettleUp brought Hari Owner back as an owner, after a call. The other owners need a new sign-in code. Not right? Email contact@mettleup.fit.');
  fails := fails || pg_temp.t185_is('14 the other owner is out', pg_temp.t185_live(k2) || pg_temp.t185_pin_is(s2, '730882') || pg_temp.t185_pin_is(s2b, '730882'), 'falsefalsefalse');
  fails := fails || pg_temp.t185_is('14 his code too', pg_temp.t185_in('9000193051', c, '10.85.7.2')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.t185_is('14 his new PIN waits', pg_temp.t185_ask('9000193051', '730886', m2)->>'now', 'false');
  fails := fails || pg_temp.t185_is('14 the front desk stays', pg_temp.t185_live(kd), 'true');
  fails := fails || pg_temp.t185_is('14 back already', public.hq_restore_owner(hq, g1, s1, 'call')->>'error', 'ALREADY');
  r := public.hq_reset_owner_signin(hq, g1, s1, true);
  r2 := pg_temp.t185_in('9000193050', r->>'code', '10.85.7.3');
  fails := fails || pg_temp.t185_is('14 the code opens', r2->>'via', 'code');
  fails := fails || pg_temp.t185_is('14 the gym reads it in its list', (select count(*) from jsonb_array_elements(public.owner_hq_access(r2->>'sessionKey')->'actions') x
    where x->>'action' = 'restore_owner')::text, '1');
  perform public.owner_remove_person(r2->>'sessionKey', s2);
  update public.gym_staff set removed_at = now() - interval '31 days' where staff_id in (s2, s2b);
  fails := fails || pg_temp.t185_is('14 31 days ago', pg_temp.t185_try(format('select public.hq_restore_owner(%L, %L, %L, %L)', hq, g1, s2, 'video'))->>'raised', 'GONE');

  -- the removed owner was added again as front desk: HQ still lists him and brings him back; that desk login ends.
  insert into public.gym_groups(name) values ('T185 G') returning group_id into grp;
  g1 := pg_temp.t185_gym('T185 Desk Again', 'T185G1', grp);
  g1b := pg_temp.t185_gym('T185 Desk Again West', 'T185G2', grp);
  s1 := pg_temp.t185_person(g1, 'Kavi Owner', '9000193060', 'owner', '730891');
  s1b := pg_temp.t185_person(g1b, 'Kavi Owner', '9000193060', 'owner', '730891');
  s2 := pg_temp.t185_person(g1, 'Leela Partner', '9000193061', 'owner', '730892');
  s2b := pg_temp.t185_person(g1b, 'Leela Partner', '9000193061', 'owner', '730892');
  k2 := public._new_session(s2, 't185');
  perform public.owner_remove_person(k2, s1);
  sd := (public.owner_add_person(k2, 'Kavi Owner', '9000193060', 'staff')->>'staffId')::uuid;
  kd := public._new_session(sd, 't185');
  m3 := pg_temp.t185_mark(kd);
  c := public.owner_make_signin_code(k2, sd)->>'code';
  r := public.hq_gym(hq, g1)->'removedOwners';
  fails := fails || pg_temp.t185_is('14b still on the list', jsonb_array_length(r) || coalesce(r->0->>'staffId', '-'), '1' || s1);
  r := pg_temp.t185_try(format('select public.hq_restore_owner(%L, %L, %L, %L)', hq, g1, s1, 'call'));
  fails := fails || pg_temp.t185_is('14b back in both branches', coalesce(r->>'branches', r::text), '2');
  fails := fails || pg_temp.t185_is('14b one login, as owner', (select string_agg(role || (staff_id = s1)::text, ',') from public.gym_staff
    where gym_id = g1 and phone = '9000193060' and removed_at is null), 'ownertrue');
  fails := fails || pg_temp.t185_is('14b the desk login ends', pg_temp.t185_live(kd) || pg_temp.t185_known(m3, sd), 'falsefalse');
  fails := fails || pg_temp.t185_is('14b its code too', pg_temp.t185_in('9000193060', c, '10.85.7.4')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.t185_is('14b off the list', (public.hq_gym(hq, g1)->'removedOwners')::text, '[]');
  fails := fails || pg_temp.t185_is('14b back already', public.hq_restore_owner(hq, g1, s1, 'call')->>'error', 'ALREADY');

  -- a known browser that also moves the number leaves a row for HQ, and five stopped requests do not push it off the list.
  g3 := pg_temp.t185_gym('T185 Moved', 'T185M1', null);
  sy := pg_temp.t185_person(g3, 'Kiran Owner', '9000193070', 'owner', '730891');
  ky := public._new_session(sy, 't185');
  m3 := pg_temp.t185_mark(ky);
  perform public.owner_change_person_phone(ky, sy, '9000193071');
  r := pg_temp.t185_ask('9000193071', '730892', m3, null, 'iPhone');
  fails := fails || pg_temp.t185_is('14 known and moved: at once', r->>'now', 'true');
  r := public.hq_gym(hq, g3)->'newPins';
  fails := fails || pg_temp.t185_is('14 known and moved: HQ sees it', jsonb_array_length(r) || (r->0->>'state') || (r->0->>'how') || (r->0->>'newNumber') || (r->0->>'device'),
    '1startedknowntrueiPhone');
  insert into public.gym_new_pin_waits(key_hash, staff_id, phone, state, new_number, asked_at, starts_at, ends_at)
    select public._hash_key('t185-stopped-' || x), sy, '9000193072', 'stopped', true, now() + x * interval '1 second', now(), now()
      from generate_series(1, 6) as x;
  r := public.hq_gym(hq, g3)->'newPins';
  fails := fails || pg_temp.t185_is('14 the move stays on the list', jsonb_array_length(r) || (select count(*) from jsonb_array_elements(r) e where e->>'state' = 'started')::text, '51');

  -- that row does not use up the one longer time of a waiting number: the next change on an unknown phone still gets it.
  delete from public.gym_new_pin_waits where key_hash in (select public._hash_key('t185-stopped-' || x) from generate_series(1, 6) as x);
  ky := public._new_session(sy, 't185');
  perform public.owner_change_person_phone(ky, sy, '9000193073');
  update public.gym_staff set phone_waiting_until = now() + interval '1 hour' where staff_id = sy;
  r := pg_temp.t185_ask('9000193073', '730893');
  fails := fails || pg_temp.t185_is('14 the next number still gets its time', (r->>'now') || (select phone_waiting_until = (r->>'endsAt')::timestamptz from public.gym_staff where staff_id = sy)::text, 'falsetrue');
  -- a desk person in two branches: one request, and "Sign out everywhere" in the newer branch ends it.
  insert into public.gym_groups(name) values ('T185 N') returning group_id into grp;
  g3 := pg_temp.t185_gym('T185 Two', 'T185N1', grp);
  g2 := pg_temp.t185_gym('T185 Two West', 'T185N2', grp);
  sy := pg_temp.t185_person(g2, 'Lata Owner', '9000193074', 'owner', '730894');
  sd := pg_temp.t185_person(g3, 'Mina Desk', '9000193075', 'staff', '730895');
  update public.gym_staff set created_at = now() - interval '2 days' where staff_id = sd;
  sx := pg_temp.t185_person(g2, 'Mina Desk', '9000193075', 'staff', '730895');
  w := pg_temp.t185_ask('9000193075', '730896')->>'waitKey';
  fails := fails || pg_temp.t185_is('14 the row stands on the older login', (select (staff_id = sd)::text from public.gym_new_pin_waits where key_hash = public._hash_key(w)), 'true');
  perform public.owner_sign_out_person(public._new_session(sy, 't185'), sx);
  fails := fails || pg_temp.t185_is('14 signed out in the other branch', pg_temp.t185_state(w), 'stopped');

  -- ================================================================ 15. the order of the locks (one connection cannot collide)
  foreach fn in array array['staff_sign_in', 'staff_ask_new_pin', 'staff_answer_new_pin', 'owner_sign_out_person', 'hq_reset_owner_signin', 'owner_change_person_phone'] loop
    select lower(pg_get_functiondef(p1.oid)) into src from pg_proc p1 join pg_namespace ns on ns.oid = p1.pronamespace where ns.nspname = 'public' and p1.proname = fn;
    a := position('_signin_locks(' in src);
    select min(x) into b from unnest(array[position('_branch_lock(' in src), position('for update' in src), position('update public.' in src)]) x where x > 0;
    fails := fails || pg_temp.t185_is('15 order ' || fn, (a > 0 and a < b)::text, 'true');
    fails := fails || pg_temp.t185_is('15 one way ' || fn, (position('hashtext(''signin:' in src) = 0)::text, 'true');
  end loop;

  -- Sign-in touches no row of another login before it waits (0193_two_sign_ins.sql proves it).
  select lower(pg_get_functiondef(p1.oid)) into src from pg_proc p1 join pg_namespace ns on ns.oid = p1.pronamespace where ns.nspname = 'public' and p1.proname = 'staff_sign_in';
  fails := fails || pg_temp.t185_is('15 no clean-up in sign-in', (position('delete from public.gym_signin_fails where at <' in src) = 0)::text, 'true');

  -- A call that waited for a lock reads its sign-in again (0193_two_sign_ins.sql proves it with two connections).
  foreach fn in array array['owner_make_signin_code', 'owner_add_person', 'owner_remove_person', 'owner_change_person_phone'] loop
    select lower(pg_get_functiondef(p1.oid)) into src from pg_proc p1 join pg_namespace ns on ns.oid = p1.pronamespace where ns.nspname = 'public' and p1.proname = fn;
    a := position('_branch_lock(' in src);
    b := position('for update' in src);
    fails := fails || pg_temp.t185_is('15 again ' || fn, (a > 0 and a < b and position('g := public._people_admin(p_key);' in substr(src, b)) > 0)::text, 'true');
  end loop;
  select lower(pg_get_functiondef(p1.oid)) into src from pg_proc p1 join pg_namespace ns on ns.oid = p1.pronamespace where ns.nspname = 'public' and p1.proname = 'staff_set_pin';
  a := position('pg_advisory_xact_lock(' in src);
  fails := fails || pg_temp.t185_is('15 again staff_set_pin', (a > 0 and position('g := public._owner_gym(p_key);' in substr(src, a)) > 0 and position('bad_key' in substr(src, a)) > 0)::text, 'true');

  -- ================================================================ 15b. sign-in codes and browsers have a limit
  g2 := pg_temp.t185_gym('T185 Limits', 'T185L1');
  sx := pg_temp.t185_person(g2, 'Lata Limit', '9000193091', 'owner', '730861');
  kx := public._new_session(sx, 't185');
  for a in 1..20 loop
    c := public.owner_make_signin_code(kx, sx)->>'code';
  end loop;
  fails := fails || pg_temp.t185_is('15b one code works', (select count(*) from public.gym_signin_codes where staff_id = sx and used_at is null and expires_at > now())::text, '1');
  fails := fails || pg_temp.t185_is('15b 20 an hour', pg_temp.t185_try(format('select public.owner_make_signin_code(%L, %L)', kx, sx))->>'raised', 'TOO_MANY');
  fails := fails || pg_temp.t185_is('15b the newest opens', (pg_temp.t185_in('9000193091', c, '203.0.113.91') ? 'sessionKey')::text, 'true');
  update public.gym_signin_codes set created_at = now() - interval '61 minutes' where staff_id = sx;
  perform public.owner_make_signin_code(kx, sx);
  fails := fails || pg_temp.t185_is('15b older unused codes are gone', (select count(*) from public.gym_signin_codes where staff_id = sx and used_at is null)::text, '1');

  for a in 1..30 loop
    m3 := public.staff_remember_browser(kx)->>'mark';
  end loop;
  fails := fails || pg_temp.t185_is('15b 20 stay known', (select count(*) from public.gym_known_browsers where staff_id = sx and ended_at is null)::text, '20');
  fails := fails || pg_temp.t185_is('15b 30 new ones in a day', public.staff_remember_browser(kx)::text, '{"mark": null}');
  fails := fails || pg_temp.t185_is('15b a known one still counts', public.staff_remember_browser(kx, m3)->>'mark', m3);
  -- A day later there is room again, and the ended rows are still there.
  update public.gym_known_browsers set made_at = now() - interval '25 hours' where staff_id = sx;
  perform public.staff_remember_browser(kx, m3);
  fails := fails || pg_temp.t185_is('15b ended rows stay', (select count(*) from public.gym_known_browsers where staff_id = sx and ended_at is not null)::text, '10');
  -- The desk person's row ended days ago; he signs in elsewhere; then the owner uses that computer: it is a shared one.
  s2 := pg_temp.t185_person(g2, 'Om Limit', '9000193092', 'staff', '730862');
  m1 := pg_temp.t185_mark(public._new_session(s2, 't185'));
  perform public.owner_sign_out_person(kx, s2);
  update public.gym_known_browsers set made_at = now() - interval '3 days', seen_at = now() - interval '3 days' where staff_id = s2;
  perform pg_temp.t185_mark(public._new_session(s2, 't185'));
  p := pg_temp.t185_mark(kx, m1);
  fails := fails || pg_temp.t185_is('15b shared stays shared', (p = m1)::text || pg_temp.t185_known(p, sx), 'truefalse');

  -- ================================================================ 16. who may call what; how long a row stays
  foreach fn in array array['staff_remember_browser(text, text)', 'staff_ask_new_pin(text, text, text, uuid, text)', 'staff_new_pin_state(text)',
                            'staff_new_pin_asks(text)', 'staff_answer_new_pin(text, uuid, boolean)'] loop
    fails := fails || pg_temp.t185_is('16 ' || fn, (has_function_privilege('anon', 'public.' || fn, 'execute') and has_function_privilege('authenticated', 'public.' || fn, 'execute'))::text, 'true');
  end loop;
  foreach fn in array array['_signin_locks(text[])', '_new_pin_people(text, uuid)', '_new_pin_has_old(uuid)', '_browser_known(text, uuid[])',
      '_new_pin_start(uuid[], text, text, bytea, bytea, text)', '_new_pin_try(text, text, uuid)', '_new_pin_starts_at(timestamptz)',
      'hq_reset_owner_signin(text, uuid, uuid, boolean, text)', 'hq_restore_owner(text, uuid, uuid, text)', 'hq_gym(text, uuid)'] loop
    fails := fails || pg_temp.t185_is('16 not ' || fn, (has_function_privilege('anon', 'public.' || fn, 'execute') or has_function_privilege('authenticated', 'public.' || fn, 'execute'))::text, 'false');
  end loop;
  fails := fails || pg_temp.t185_is('16 HQ may', (has_function_privilege('service_role', 'public.hq_restore_owner(text, uuid, uuid, text)', 'execute')
    and has_function_privilege('service_role', 'public.hq_reset_owner_signin(text, uuid, uuid, boolean, text)', 'execute'))::text, 'true');
  fails := fails || pg_temp.t185_is('16 one form of the reset', (select count(*) from pg_proc where proname = 'hq_reset_owner_signin')::text, '1');
  fails := fails || pg_temp.t185_is('16 tables closed', (has_table_privilege('anon', 'public.gym_known_browsers', 'select')
    or has_table_privilege('authenticated', 'public.gym_new_pin_waits', 'select'))::text, 'false');
  fails := fails || pg_temp.t185_is('16 keep rules', (select string_agg(table_name || age_column || keep_days, ',' order by table_name)
    from public.keep_rules where table_name in ('gym_known_browsers', 'gym_new_pin_waits')), 'gym_known_browsersseen_at90,gym_new_pin_waitsasked_at14');

  if fails = '' then raise exception 'RESULT PASS (% checks)', current_setting('t185.n');
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
