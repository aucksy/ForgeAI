-- R-1221 test (0178, F550): limits count the caller's true address; a sign-in that nobody uses for 30 days ends; a
-- planned plan change happens also when online buying is off.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0178 this test fails (the signed address is not read; gym_sessions has no used_at). Fake numbers only
-- (90001 78xxx); the secret is a test value. now() stands still in one run, so the ages below are exact.
-- Not here, because only the live way shows it: a typed-in cf-connecting-ip (Cloudflare replaces it).

create or replace function pg_temp.t178_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The next call comes through our own server (one shared Cloudflare address) with the address it signed.
create or replace function pg_temp.t178_via(p_ip text, p_age int default 0, p_secret text default 'test-secret-r1221-0123456789abcdef0123456789ab')
  returns void language plpgsql as $$
declare s bigint := extract(epoch from now())::bigint - p_age;
begin
  perform set_config('request.headers', json_build_object('cf-connecting-ip', '198.51.100.250', 'x-mu-caller',
    'v1|' || p_ip || '|' || s || '|' || encode(extensions.hmac('caller|' || p_ip || '|' || s, p_secret, 'sha256'), 'hex'))::text, true);
end $$;

-- What the gym server makes of these headers.
create or replace function pg_temp.t178_raw(p_headers text) returns text
  language plpgsql as $$
begin
  perform set_config('request.headers', p_headers, true);
  return public._caller_ip();
end $$;

-- 'ok', or the word that the call refused with.
create or replace function pg_temp.t178_try(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t178_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-r1221-0123456789abcdef0123456789ab', 'sha256'), 'hex')
    from (select 'v1.pin.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || repeat(p_nonce, 32) as b) x
$$;

do $$
declare
  a text := '203.0.113.5'; b text := '203.0.113.6'; shared text := '198.51.100.250';
  g uuid; s_own uuid; s_desk uuid; s_ten uuid; s_day uuid; s_gone uuid;
  ph_own text := '9000178001'; ph_desk text := '9000178002'; ph_ten text := '9000178003'; ph_day text := '9000178004';
  kown text := 't178-owner-key'; k text; k1 text; k2 text; r jsonb; c text; wrong text; i int; n int; due int; pu timestamptz;
  g_due uuid; g_life uuid; g_later uuid; g_rem uuid; g_none uuid; g_two uuid; g_pro uuid; g_odd uuid; hq text := 'person@example.com'; w public.gym_web_push;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r1221-0123456789abcdef0123456789ab');

  -- ================================================================ A. the true address
  -- 1. Two callers through our server are two addresses.
  perform pg_temp.t178_via(a); fails := fails || pg_temp.t178_is('1a', public._caller_ip(), a);
  perform pg_temp.t178_via(b); fails := fails || pg_temp.t178_is('1b', public._caller_ip(), b);
  checks := checks + 2;

  -- 2. A typed-in header (wrong signature, wrong shape, another version) is not used: Cloudflare's address counts.
  perform pg_temp.t178_via(a, 0, 'another-secret-0123456789abcdef0123456789');
  fails := fails || pg_temp.t178_is('2wrongsig', public._caller_ip(), shared);
  fails := fails || pg_temp.t178_is('2shape', pg_temp.t178_raw('{"cf-connecting-ip":"198.51.100.250","x-mu-caller":"203.0.113.5"}'), shared);
  fails := fails || pg_temp.t178_is('2nosig', pg_temp.t178_raw(json_build_object('cf-connecting-ip', shared, 'x-mu-caller',
    'v1|203.0.113.5|' || extract(epoch from now())::bigint || '|')::text), shared);
  fails := fails || pg_temp.t178_is('2time', pg_temp.t178_raw(json_build_object('cf-connecting-ip', shared, 'x-mu-caller',
    'v1|203.0.113.5|soon|' || repeat('a', 64))::text), shared);
  perform pg_temp.t178_via(a);
  fails := fails || pg_temp.t178_is('2version',
    pg_temp.t178_raw(replace(current_setting('request.headers', true), 'v1|', 'v2|')), shared);
  checks := checks + 5;

  -- 3. A right signature counts for 300 seconds, both ways.
  perform pg_temp.t178_via(a, 299);  fails := fails || pg_temp.t178_is('3young', public._caller_ip(), a);
  perform pg_temp.t178_via(a, 302);  fails := fails || pg_temp.t178_is('3old', public._caller_ip(), shared);
  perform pg_temp.t178_via(a, -302); fails := fails || pg_temp.t178_is('3future', public._caller_ip(), shared);
  checks := checks + 3;

  -- 4. Odd forms: an IPv4 inside IPv6 is that IPv4; a signed text that is no address gives Cloudflare's address.
  perform pg_temp.t178_via('::ffff:203.0.113.5'); fails := fails || pg_temp.t178_is('4mapped', public._caller_ip(), a);
  perform pg_temp.t178_via('::ffff:cb00:7105');   fails := fails || pg_temp.t178_is('4mappedhex', public._caller_ip(), a);
  perform pg_temp.t178_via('not-an-address');     fails := fails || pg_temp.t178_is('4text', public._caller_ip(), shared);
  -- One phone, two IPv6 addresses with the same first 64 bits = one caller; another network = another caller.
  perform pg_temp.t178_via('2001:db8:1:2:aaaa::1');    fails := fails || pg_temp.t178_is('4v6a', public._caller_ip(), '2001:db8:1:2::/64');
  perform pg_temp.t178_via('2001:DB8:1:2:bbbb:0:0:9'); fails := fails || pg_temp.t178_is('4v6b', public._caller_ip(), '2001:db8:1:2::/64');
  perform pg_temp.t178_via('2001:db8:1:3::1');         fails := fails || pg_temp.t178_is('4v6c', public._caller_ip(), '2001:db8:1:3::/64');
  checks := checks + 6;

  -- 5. A call without our server: Cloudflare's address, in one form. x-forwarded-for is never used. Never an error.
  fails := fails || pg_temp.t178_is('5straight', pg_temp.t178_raw('{"cf-connecting-ip":" 203.0.113.9 "}'), '203.0.113.9');
  fails := fails || pg_temp.t178_is('5v6', pg_temp.t178_raw('{"cf-connecting-ip":"2001:db8:1:2::7"}'), '2001:db8:1:2::/64');
  fails := fails || pg_temp.t178_is('5forwarded', pg_temp.t178_raw('{"x-forwarded-for":"192.0.2.66"}'), '');
  fails := fails || pg_temp.t178_is('5both', pg_temp.t178_raw('{"x-forwarded-for":"192.0.2.66","cf-connecting-ip":"203.0.113.9"}'), '203.0.113.9');
  fails := fails || pg_temp.t178_is('5text', pg_temp.t178_raw('{"cf-connecting-ip":"what"}'), '');
  fails := fails || pg_temp.t178_is('5none', pg_temp.t178_raw(''), '');
  fails := fails || pg_temp.t178_is('5badjson', pg_temp.t178_raw('{broken'), '');
  checks := checks + 7;

  -- 6. The gym server has no shared secret: the call counts as today.
  delete from public.phone_code_settings;
  perform pg_temp.t178_via(a); fails := fails || pg_temp.t178_is('6nosecret', public._caller_ip(), shared);
  insert into public.phone_code_settings(secret) values ('test-secret-r1221-0123456789abcdef0123456789ab');
  checks := checks + 1;

  -- 7. Five new gyms in one hour from A: the sixth is BUSY, and a person at B still makes one (with the free trial).
  perform pg_temp.t178_via(a);
  for i in 1..5 loop
    perform public.gym_create_online('T178 New ' || i, 'Owner ' || i, '900017810' || i, null, null, '730599');
  end loop;
  fails := fails || pg_temp.t178_is('7sixth', pg_temp.t178_try($q$select public.gym_create_online('T178 New 6', 'Owner 6', '9000178106')$q$), 'BUSY');
  perform pg_temp.t178_via(b);
  r := public.gym_create_online('T178 Other', 'Owner B', '9000178107', null, null, '730599');
  fails := fails || pg_temp.t178_is('7other', (r->>'freeTrial') || '|' || (r->>'hasPin'), 'true|true');
  fails := fails || pg_temp.t178_is('7kept', (select ip from public.gym_creator_ips where gym_id = (r->>'gymId')::uuid), b);
  fails := fails || pg_temp.t178_is('7trial', (select (trial_ends_at > now() + interval '80 days')::text from public.gyms where gym_id = (r->>'gymId')::uuid), 'true');
  checks := checks + 4;

  -- The gym for the rest: an old owner key, an owner and a desk person.
  insert into public.gyms(name, join_code, crm_version) values ('T178 Gym', 'T178GA', 1) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key(kown));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner One', ph_own, 'owner') returning staff_id into s_own;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk Two', ph_desk, 'staff') returning staff_id into s_desk;
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'member', 't178-m1', '{"fullName":"Member One"}', 1);

  -- 8. A stranger at A types 5 wrong codes for the owner's number: A waits, the owner at B signs in with the right code.
  c := public._make_code(s_own)->>'code';
  wrong := case when c = '000001' then '000002' else '000001' end;
  perform pg_temp.t178_via(a);
  for i in 1..5 loop r := public.staff_sign_in(ph_own, wrong, 't178 stranger'); end loop;
  r := public.staff_sign_in(ph_own, c, 't178 stranger');
  fails := fails || pg_temp.t178_is('8stranger', r->>'error', 'TOO_MANY_TRIES');
  perform pg_temp.t178_via(b);
  r := public.staff_sign_in(ph_own, c, 't178 owner');
  fails := fails || pg_temp.t178_is('8owner', coalesce(r->>'error', r->>'via'), 'code');
  -- HQ's sign-in log has one new line, with the true network.
  fails := fails || pg_temp.t178_is('8log', (select string_agg(ip, ',') from public.gym_access_log where staff_id = s_own and action = 'sign_in'), b);
  checks := checks + 3;

  -- 9. The PIN: the right one signs in; 5 wrong ones from 5 addresses lock it for 15 minutes; "Forgot PIN" opens it.
  insert into public.gym_staff_pins(staff_id, pin_hash) values (s_desk, extensions.crypt('271828', extensions.gen_salt('bf', 4)));
  perform pg_temp.t178_via('203.0.113.30');
  fails := fails || pg_temp.t178_is('9pin', public.staff_sign_in(ph_desk, '271828', 't178 desk')->>'via', 'pin');
  for i in 1..5 loop
    perform pg_temp.t178_via('203.0.113.4' || i);
    r := public.staff_sign_in(ph_desk, '000001', 't178 stranger');
  end loop;
  fails := fails || pg_temp.t178_is('9locked', (select (locked_until = now() + interval '15 minutes')::text from public.gym_staff_pins where staff_id = s_desk), 'true');
  perform pg_temp.t178_via('203.0.113.30');
  fails := fails || pg_temp.t178_is('9rightpin', public.staff_sign_in(ph_desk, '271828', 't178 desk')->>'error', 'TOO_MANY_TRIES');
  fails := fails || pg_temp.t178_is('9forgot', public.staff_ask_new_pin(pg_temp.t178_proof(ph_desk, 'a'), '314160',
    public.staff_remember_browser(public._new_session(s_desk, 't178 desk'))->>'mark')->>'now', 'true');
  fails := fails || pg_temp.t178_is('9open', public.staff_sign_in(ph_desk, '314160', 't178 desk')->>'via', 'pin');
  checks := checks + 5;

  -- ================================================================ B. a sign-in ends after 30 days with no use
  -- 10. The go-live day: the new column starts every sign-in with 30 full days, however old it is.
  fails := fails || pg_temp.t178_is('10column', (select is_nullable || '|' || column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'gym_sessions' and column_name = 'used_at'), 'NO|now()');
  k := 't178-old-session';
  insert into public.gym_sessions(staff_id, key_hash, created_at, last_seen_at)
    values (s_own, public._hash_key(k), now() - interval '400 days', now() - interval '300 days');
  fails := fails || pg_temp.t178_is('10old', public.staff_key_status(k), 'live');
  checks := checks + 2;

  -- 11. 31 days with no use: every call answers BAD_KEY, the status is 'idle', and the owner's list counts it no more.
  n := (select (x->>'devices')::int from jsonb_array_elements(public.owner_people(kown)) x where x->>'staffId' = s_own::text);
  update public.gym_sessions set used_at = now() - interval '31 days' where key_hash = public._hash_key(k);
  fails := fails || pg_temp.t178_is('11pull', pg_temp.t178_try(format('select public.crm_pull(%L, 1)', k)), 'BAD_KEY');
  fails := fails || pg_temp.t178_is('11me', pg_temp.t178_try(format('select public.staff_me(%L)', k)), 'BAD_KEY');
  fails := fails || pg_temp.t178_is('11people', pg_temp.t178_try(format('select public.owner_people(%L)', k)), 'BAD_KEY');
  fails := fails || pg_temp.t178_is('11status', public.staff_key_status(k), 'idle');
  fails := fails || pg_temp.t178_is('11devices', (select x->>'devices' from jsonb_array_elements(public.owner_people(kown)) x
    where x->>'staffId' = s_own::text), (n - 1)::text);
  fails := fails || pg_temp.t178_is('11stays', (select (used_at = now() - interval '31 days')::text from public.gym_sessions where key_hash = public._hash_key(k)), 'true');
  checks := checks + 6;

  -- 12. 29 days with no use: the panel works, and the 30 days start again. "Last seen" moves too.
  update public.gym_sessions set used_at = now() - interval '29 days', last_seen_at = now() - interval '29 days' where key_hash = public._hash_key(k);
  fails := fails || pg_temp.t178_is('12pull', public.crm_pull(k, 0)->'records'->0->>'id', 't178-m1');
  fails := fails || pg_temp.t178_is('12again', (select (used_at = now() and last_seen_at = now())::text from public.gym_sessions where key_hash = public._hash_key(k)), 'true');
  update public.gym_sessions set used_at = now() - interval '29 days' where key_hash = public._hash_key(k);
  fails := fails || pg_temp.t178_is('12me', public.staff_me(k)->'person'->>'staffId', s_own::text);
  fails := fails || pg_temp.t178_is('12meagain', (select (used_at = now())::text from public.gym_sessions where key_hash = public._hash_key(k)), 'true');
  -- A desk that is open all day: at most one write an hour.
  update public.gym_sessions set used_at = now() - interval '59 minutes' where key_hash = public._hash_key(k);
  perform public.crm_pull(k, 1);
  perform public.staff_me(k);
  fails := fails || pg_temp.t178_is('12onewrite', (select (used_at = now() - interval '59 minutes')::text from public.gym_sessions where key_hash = public._hash_key(k)), 'true');
  update public.gym_sessions set used_at = now() - interval '61 minutes' where key_hash = public._hash_key(k);
  perform public.crm_pull(k, 1);
  fails := fails || pg_temp.t178_is('12nexthour', (select (used_at = now())::text from public.gym_sessions where key_hash = public._hash_key(k)), 'true');
  -- An old owner key has no sign-in and does not end.
  fails := fails || pg_temp.t178_is('12ownerkey', public.crm_pull(kown, 1)->>'version', '1');
  checks := checks + 7;

  -- 13. Web alerts: a browser gets them also after 30 days with no use; one that was signed out gets none.
  insert into public.gym_web_push(gym_id, staff_id, key_hash, endpoint, p256dh, auth)
    values (g, s_own, public._hash_key(k), 'https://fcm.googleapis.com/fcm/send/t178-browser', repeat('A', 87), repeat('B', 22)) returning * into w;
  update public.gym_sessions set used_at = now() - interval '40 days' where key_hash = public._hash_key(k);
  fails := fails || pg_temp.t178_is('13unused', public._web_push_live(w)::text, 'true');
  update public.gym_sessions set ended_at = now() where key_hash = public._hash_key(k);
  fails := fails || pg_temp.t178_is('13signedout', public._web_push_live(w)::text, 'false');
  checks := checks + 2;

  -- 14. Signed out and removed win over unused.
  fails := fails || pg_temp.t178_is('14signedout', public.staff_key_status(k), 'signed_out');
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Gone Five', '9000178005', 'staff') returning staff_id into s_gone;
  insert into public.gym_sessions(staff_id, key_hash, used_at) values (s_gone, public._hash_key('t178-gone'), now() - interval '40 days');
  fails := fails || pg_temp.t178_is('14idle', public.staff_key_status('t178-gone'), 'idle');
  update public.gym_staff set removed_at = now() where staff_id = s_gone;
  fails := fails || pg_temp.t178_is('14removed', public.staff_key_status('t178-gone'), 'removed');
  fails := fails || pg_temp.t178_is('14unknown', public.staff_key_status('t178-no-such-key'), 'unknown');
  checks := checks + 4;

  -- 15. Ten devices: 9 unused sign-ins and the one in daily use (the oldest of all). Two new sign-ins push out two
  --     unused ones, never the one in daily use.
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Ten Three', ph_ten, 'staff') returning staff_id into s_ten;
  insert into public.gym_sessions(staff_id, key_hash, created_at, used_at) values (s_ten, public._hash_key('t178-daily'), now() - interval '100 days', now() - interval '30 minutes');
  insert into public.gym_sessions(staff_id, key_hash, created_at, used_at)
    select s_ten, public._hash_key('t178-unused-' || x), now() - interval '50 days', now() - interval '40 days' - x * interval '1 hour' from generate_series(1, 9) x;
  k1 := public._new_session(s_ten, 't178 new 1');
  k2 := public._new_session(s_ten, 't178 new 2');
  fails := fails || pg_temp.t178_is('15daily', public.staff_key_status('t178-daily'), 'live');
  fails := fails || pg_temp.t178_is('15new', public.staff_key_status(k1) || '|' || public.staff_key_status(k2), 'live|live');
  fails := fails || pg_temp.t178_is('15ten', (select count(*) from public.gym_sessions where staff_id = s_ten and ended_at is null)::text, '10');
  fails := fails || pg_temp.t178_is('15out', public.staff_key_status('t178-unused-9') || '|' || public.staff_key_status('t178-unused-8') || '|' || public.staff_key_status('t178-unused-7'), 'signed_out|signed_out|idle');
  checks := checks + 4;

  -- 16. Forgot PIN: a person who worked each day (only crm_pull, as the panel does) for 100 days, then stopped for 31.
  insert into public.gym_staff(gym_id, name, phone, role, created_at) values (g, 'Day Four', ph_day, 'staff', now() - interval '400 days') returning staff_id into s_day;
  insert into public.gym_staff_pins(staff_id, pin_hash, set_at) values (s_day, extensions.crypt('271828', extensions.gen_salt('bf', 4)), now() - interval '300 days');
  insert into public.gym_sessions(staff_id, key_hash, created_at, last_seen_at, used_at)
    values (s_day, public._hash_key('t178-day'), now() - interval '131 days', now() - interval '131 days', now() - interval '2 hours');
  perform public.crm_pull('t178-day', 1);
  update public.gym_sessions set used_at = used_at - interval '31 days', last_seen_at = last_seen_at - interval '31 days' where key_hash = public._hash_key('t178-day');
  fails := fails || pg_temp.t178_is('16ended', public.staff_key_status('t178-day'), 'idle');
  r := public.staff_ask_new_pin(pg_temp.t178_proof(ph_day, 'b'), '314160');
  fails := fails || pg_temp.t178_is('16forgot', coalesce(r->>'error', r->>'ok'), 'true');
  checks := checks + 2;

  -- ================================================================ C. planned plan changes
  -- 17. Due: Starter, the same paid-until date, no record lost. A lifetime gym keeps its plan. Not due yet: nothing.
  due := (select count(*) from public.gym_plan_changes pc join public.gyms x on x.gym_id = pc.gym_id
           where pc.from_at <= now() and x.billing in ('monthly', 'yearly'));
  pu := now() + interval '40 days';
  perform set_config('forgeai.hq', 'on', true);
  insert into public.gyms(name, join_code) values ('T178 Due', 'T178GD') returning gym_id into g_due;
  insert into public.gyms(name, join_code) values ('T178 Life', 'T178GL') returning gym_id into g_life;
  insert into public.gyms(name, join_code) values ('T178 Later', 'T178GE') returning gym_id into g_later;
  insert into public.gyms(name, join_code) values ('T178 Remind', 'T178GR') returning gym_id into g_rem;
  update public.gyms set plan = 'pro', billing = 'monthly', paid_until = pu where gym_id in (g_due, g_later);
  update public.gyms set plan = 'pro', billing = 'lifetime', paid_until = null where gym_id = g_life;
  update public.gyms set plan = 'pro', billing = 'monthly', paid_until = now() + interval '3 days' where gym_id = g_rem;
  insert into public.crm_records(gym_id, kind, id, data, version) values (g_due, 'member', 't178-m2', '{"fullName":"Member Two"}', 1);
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_plan_changes(gym_id, plan, from_at) values
    (g_due, 'starter', now() - interval '1 hour'), (g_life, 'starter', now() - interval '1 hour'), (g_later, 'starter', now() + interval '1 hour');
  r := public.hq_plan_changes_due();
  fails := fails || pg_temp.t178_is('17moved', r->>'moved', (due + 1)::text);
  fails := fails || pg_temp.t178_is('17due', (select plan || '|' || billing || '|' || (paid_until = pu) from public.gyms where gym_id = g_due), 'starter|monthly|true');
  fails := fails || pg_temp.t178_is('17records', (select count(*) from public.crm_records where gym_id = g_due)::text, '1');
  fails := fails || pg_temp.t178_is('17life', (select plan || '|' || billing from public.gyms where gym_id = g_life), 'pro|lifetime');
  fails := fails || pg_temp.t178_is('17later', (select x.plan || '|' || count(pc.gym_id) from public.gyms x left join public.gym_plan_changes pc on pc.gym_id = x.gym_id
    where x.gym_id = g_later group by x.plan), 'pro|1');
  fails := fails || pg_temp.t178_is('17again', public.hq_plan_changes_due()->>'moved', '0');
  checks := checks + 6;

  -- 17a. HQ's own later choice wins. Starter is planned and due for three gyms: HQ takes the plan away from the first
  --      and sets Pro for the second; the third moves to Starter.
  perform set_config('forgeai.hq', 'on', true);
  insert into public.gyms(name, join_code) values ('T178 None', 'T178GN') returning gym_id into g_none;
  insert into public.gyms(name, join_code) values ('T178 Two', 'T178GT') returning gym_id into g_two;
  insert into public.gyms(name, join_code) values ('T178 Pro', 'T178GP') returning gym_id into g_pro;
  insert into public.gyms(name, join_code) values ('T178 Odd', 'T178GO') returning gym_id into g_odd;
  update public.gyms set plan = 'pro', billing = 'monthly', paid_until = pu where gym_id in (g_none, g_two, g_pro);
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_plan_changes(gym_id, plan, from_at)
    select x, 'starter', now() - interval '1 hour' from unnest(array[g_none, g_two, g_pro]) x;
  perform public.hq_set_plan(hq, g_none, null, null, null, 'T178 entered by mistake');
  perform public.hq_set_plan(hq, g_pro, 'pro', 'monthly', pu, 'T178 stays on Pro');
  fails := fails || pg_temp.t178_is('17aplanned', (select count(*) from public.gym_plan_changes where gym_id in (g_none, g_pro))::text, '0');
  fails := fails || pg_temp.t178_is('17acall', pg_temp.t178_try('select public.hq_plan_changes_due()'), 'ok');
  fails := fails || pg_temp.t178_is('17anone', (select coalesce(plan, 'none') || '|' || coalesce(billing, 'none') from public.gyms where gym_id = g_none), 'none|none');
  fails := fails || pg_temp.t178_is('17apro', (select plan || '|' || billing || '|' || (paid_until = pu) from public.gyms where gym_id = g_pro), 'pro|monthly|true');
  fails := fails || pg_temp.t178_is('17atwo', (select plan from public.gyms where gym_id = g_two), 'starter');
  checks := checks + 5;

  -- 17b. One odd gym does not stop the others: a due row, put in by hand, for a gym that has no plan.
  --      (The delete: on a server where 17a fails its rows stay, and the next insert would stop the test with no name.)
  delete from public.gym_plan_changes where gym_id in (g_none, g_two, g_pro, g_odd);
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set plan = 'pro' where gym_id = g_two;
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_plan_changes(gym_id, plan, from_at)
    values (g_odd, 'starter', now() - interval '1 hour'), (g_two, 'starter', now() - interval '1 hour');
  fails := fails || pg_temp.t178_is('17bcall', pg_temp.t178_try('select public.hq_plan_changes_due()'), 'ok');
  fails := fails || pg_temp.t178_is('17bodd', (select coalesce(plan, 'none') from public.gyms where gym_id = g_odd), 'none');
  fails := fails || pg_temp.t178_is('17btwo', (select plan from public.gyms where gym_id = g_two), 'starter');
  checks := checks + 3;

  -- 18. The reminders come as before, each once; the old job finds no plan change left.
  r := public.hq_billing_daily();
  fails := fails || pg_temp.t178_is('18left', r->>'downgraded', '0');
  fails := fails || pg_temp.t178_is('18remind', (select x->>'daysBefore' from jsonb_array_elements(r->'reminders') x where x->>'gymId' = g_rem::text), '3');
  fails := fails || pg_temp.t178_is('18once', (select count(*) from jsonb_array_elements(public.hq_billing_daily()->'reminders') x where x->>'gymId' = g_rem::text)::text, '0');
  checks := checks + 3;

  -- 19. Who may call what.
  select string_agg(p.role || ' ' || p.fn, ', ') into c
    from (select x.role, f.fn from unnest(array['anon', 'authenticated']) x(role),
                 unnest(array['public._caller_ip()', 'public._ip_form(text)', 'public._session_live(public.gym_sessions)', 'public._staff(text)',
                              'public._owner_gym(text)', 'public._new_session(uuid,text)', 'public.hq_plan_changes_due(timestamptz)',
                              'public.hq_set_plan(text,uuid,text,text,timestamptz,text)']) f(fn)) p
   where has_function_privilege(p.role, p.fn, 'execute');
  fails := fails || pg_temp.t178_is('19nobody', coalesce(c, 'none'), 'none');
  fails := fails || pg_temp.t178_is('19hq', (has_function_privilege('service_role', 'public.hq_plan_changes_due(timestamptz)', 'execute')
    and has_function_privilege('service_role', 'public.hq_set_plan(text,uuid,text,text,timestamptz,text)', 'execute'))::text, 'true');
  fails := fails || pg_temp.t178_is('19panel', (has_function_privilege('anon', 'public.crm_pull(text,bigint)', 'execute')
    and has_function_privilege('anon', 'public.staff_me(text)', 'execute') and has_function_privilege('anon', 'public.staff_key_status(text)', 'execute')
    and has_function_privilege('anon', 'public.owner_people(text)', 'execute'))::text, 'true');
  checks := checks + 3;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
