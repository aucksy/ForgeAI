-- 0227 (R-1403): the front desk verifies a number with the code on the member's own phone. Runs in CI after every
-- migration; it ALWAYS ends in an error, so nothing stays: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- A part that stops is named, and the next parts still run. Fake numbers only (90000 227xx); the secret here is a test value.
create or replace function pg_temp.t227_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
create or replace function pg_temp.t227_mac(p text) returns text language sql as $$
  select encode(extensions.hmac(p, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
$$;
create or replace function pg_temp.t227_proof(p_purpose text, p_phone text, p_nonce text) returns text language sql as $$
  select b || '.' || pg_temp.t227_mac(b)
    from (select 'v1.' || p_purpose || '.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;
-- What one call answers: its error word, the word of the exception, or 'ok'.
create or replace function pg_temp.t227_word(p_sql text) returns text language plpgsql as $$
declare r jsonb;
begin
  execute 'select to_jsonb(x) from (select ' || p_sql || ' as x) q' into r;
  if jsonb_typeof(r) = 'object' and r ? 'error' then return r->>'error'; end if;
  return 'ok';
exception when others then return sqlerrm;
end $$;
-- The two questions of our server, signed as deploy/panel/deskCode.js signs them.
create or replace function pg_temp.t227_who(p_key text, p_ago int default 0) returns jsonb language plpgsql as $$
declare v_at bigint := extract(epoch from now())::bigint - p_ago;
begin
  return public.desk_code_who(p_key, v_at, pg_temp.t227_mac('desk.who.' || v_at || '.' || p_key));
exception when others then return jsonb_build_object('error', sqlerrm);
end $$;
create or replace function pg_temp.t227_yes(p_key text, p_phone text, p_person text, p_nonce text, p_ago int default 0) returns jsonb language plpgsql as $$
declare v_at bigint := extract(epoch from now())::bigint - p_ago;
begin
  return public.desk_confirm_number(p_key, p_phone, p_person, p_nonce, v_at,
    pg_temp.t227_mac('desk.yes.' || v_at || '.' || p_nonce || '.' || p_phone || '.' || coalesce(p_person, '') || '.' || p_key));
exception when others then return jsonb_build_object('error', sqlerrm);
end $$;

do $$
declare
  ga uuid; gb uuid; gp uuid; gd uuid; s uuid; sm uuid; stt uuid; sb uuid; sp uuid;
  a1 uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid; b1 uuid; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); req uuid;
  ms_now text := ((extract(epoch from now()) * 1000)::bigint)::text;
  day0 date := (now() at time zone 'Asia/Kolkata')::date;
  past text := to_char(day0 - 60, 'YYYY-MM-DD'); later text := to_char(day0 + 25, 'YYYY-MM-DD');
  old1 text := to_char(day0 - 500, 'YYYY-MM-DD'); old2 text := to_char(day0 - 400, 'YYYY-MM-DD');
  n1 text := repeat('a1', 16); n2 text := repeat('a2', 16); n3 text := repeat('a3', 16); n4 text := repeat('a4', 16);
  p text; w text; r jsonb; r2 jsonb; t record; i int; fails text := ''; checks int := 0; err text;
begin
  if to_regprocedure('public.desk_confirm_number(text, text, text, text, bigint, text)') is null then
    raise exception 'RESULT FAIL: desk_confirm_number is missing (0227 not there)';
  end if;
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  insert into public.gyms(name, join_code, crm_version) values ('T227 Alpha', 'T227AA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T227 Beta', 'T227BB', 1) returning gym_id into gb;
  insert into public.gyms(name, join_code, crm_version) values ('T227 Paused', 'T227PP', 1) returning gym_id into gp;
  insert into public.gyms(name, join_code, crm_version) values ('T227 Day', 'T227DD', 1) returning gym_id into gd;
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set owner_test_gym = true where gym_id = ga;
  perform set_config('mettleup.gym_mark', 'off', true);
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Olga', '9876522701', 'owner') returning staff_id into s;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Meera', '9876522702', 'staff') returning staff_id into sm;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Tarun', '9876522703', 'staff') returning staff_id into stt;
  insert into public.gym_staff(gym_id, name, phone, role) values (gb, 'Bina', '9876522704', 'owner') returning staff_id into sb;
  insert into public.gym_staff(gym_id, name, phone, role) values (gp, 'Pia', '9876522705', 'owner') returning staff_id into sp;
  insert into public.gym_trainers(staff_id, gym_id) values (stt, ga);
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t227-owner')), (sm, public._hash_key('t227-meera')),
    (stt, public._hash_key('t227-tarun')), (sb, public._hash_key('t227-bina')), (sp, public._hash_key('t227-pia'));
  insert into public.gym_sessions(staff_id, key_hash, ended_at) values (sm, public._hash_key('t227-ended'), now());
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key('t227-oldkey'));
  insert into public.gym_staff(gym_id, name, phone, role) values (gd, 'Dev', '9876522706', 'owner') returning staff_id into sp;
  insert into public.gym_sessions(staff_id, key_hash) values (sp, public._hash_key('t227-dev'));

  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'member', 'p-priya', '{"fullName":"Priya Nair","phone":"+919000022701"}', 1),
    (ga, 'membership', 'm-priya', jsonb_build_object('memberId', 'p-priya', 'startsOn', past, 'endsOn', later), 1),
    (gb, 'member', 'p-priya-b', '{"fullName":"Priya Nair","phone":"9000022701"}', 1),
    (gb, 'membership', 'm-priya-b', jsonb_build_object('memberId', 'p-priya-b', 'startsOn', past, 'endsOn', later), 1),
    (ga, 'member', 'p-mum', '{"fullName":"Sunita Rao","phone":"9000022702","createdAt":"1600000000000"}', 1),
    (ga, 'membership', 'm-mum', jsonb_build_object('memberId', 'p-mum', 'startsOn', past, 'endsOn', later), 1),
    (ga, 'member', 'p-son', '{"fullName":"Kabir Rao","phone":"9000022702","createdAt":"1700000000000"}', 1),
    (ga, 'membership', 'm-son', jsonb_build_object('memberId', 'p-son', 'startsOn', past, 'endsOn', later), 1),
    (ga, 'member', 'p-old', '{"fullName":"Omkar Joshi","phone":"9000022703","createdAt":"1600000000000"}', 1),
    (ga, 'membership', 'm-old', jsonb_build_object('memberId', 'p-old', 'startsOn', old1, 'endsOn', old2), 1),
    (ga, 'member', 'p-wa', '{"fullName":"Wasim Khan","phone":"9000022704"}', 1),
    (ga, 'member', 'p-acc', '{"fullName":"Anita Das","phone":"9000022705"}', 1),
    (ga, 'member', 'p-new', jsonb_build_object('fullName', 'Neha Shah', 'phone', '9000022706', 'createdAt', ms_now), 1),
    (ga, 'member', 'p-arch', '{"fullName":"Arjun Sen","phone":"9000022707","archived":true}', 1),
    (ga, 'member', 'p-now', jsonb_build_object('fullName', 'Rahul Now', 'phone', '9000022708', 'createdAt', ms_now), 1),
    (ga, 'member', 'p-then', '{"fullName":"Vikas Then","phone":"9000022708","createdAt":"1600000000000"}', 1),
    (ga, 'membership', 'm-then', jsonb_build_object('memberId', 'p-then', 'startsOn', old1, 'endsOn', old2), 1),
    (ga, 'member', 'p-goes', jsonb_build_object('fullName', 'Gita Goes', 'phone', '9000022709', 'createdAt', ms_now), 1),
    (ga, 'member', 'p-hour', jsonb_build_object('fullName', 'Hari Hour', 'phone', '9000022710', 'createdAt', ms_now), 1),
    (gp, 'member', 'p-paused', '{"fullName":"Paused Person","phone":"9000022711"}', 1);
  insert into public.crm_records(gym_id, kind, id, data, version)
    select gd, 'member', 'd-' || i2, jsonb_build_object('fullName', 'Day ' || i2, 'phone', '90000228' || to_char(i2, 'FM00'), 'createdAt', ms_now), 1 from generate_series(1, 41) i2;
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = gp;
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'Priya', public._hash_key('t227-app-priya')) returning member_id into a1;
  insert into public.gym_members(gym_id, name, key_hash) values (gb, 'Priya', public._hash_key('t227-app-priya-b')) returning member_id into b1;
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'K', public._hash_key('t227-app-son')) returning member_id into a2;
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'Gita', public._hash_key('t227-app-gita')) returning member_id into a3;
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone, roster_id, phone_checked_at)
    values (ga, 'Wasim', public._hash_key('t227-app-wasim'), '+919000022704', '+919000022704', 'p-wa', now()) returning member_id into a4;
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at)
    values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm-' || substr(pg_temp.t227_mac('account:9000022705'), 1, 40) || '@phone.mettleup.fit', '{"via":"phone","name_key":"x"}', now(), now()),
           (u2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 't227-me@example.com', '{}', now(), now());

  -- ---------------------------------------------------------------- 1. who asks
  begin
  checks := checks + 10;
  fails := fails || pg_temp.t227_is('1owner', pg_temp.t227_who('t227-owner')->>'gymId', ga::text);
  fails := fails || pg_temp.t227_is('1staff', pg_temp.t227_who('t227-meera')->>'gymId', ga::text);
  fails := fails || pg_temp.t227_is('1trainer tick', pg_temp.t227_who('t227-tarun')->>'gymId', ga::text);
  fails := fails || pg_temp.t227_is('1nobody', pg_temp.t227_who('t227-nobody')->>'error', 'SIGN_IN');
  fails := fails || pg_temp.t227_is('1ended', pg_temp.t227_who('t227-ended')->>'error', 'SIGN_IN');
  fails := fails || pg_temp.t227_is('1old key', pg_temp.t227_who('t227-oldkey')->>'error', 'SIGN_IN');
  fails := fails || pg_temp.t227_is('1paused', pg_temp.t227_who('t227-pia')->>'error', 'PAUSED');
  fails := fails || pg_temp.t227_is('1late', pg_temp.t227_who('t227-owner', 400)->>'error', 'BAD_SIG');
  fails := fails || pg_temp.t227_is('1unsigned', pg_temp.t227_word(format('public.desk_code_who(%L, %s, %L)', 't227-owner', extract(epoch from now())::bigint, repeat('0', 64))), 'BAD_SIG');
  fails := fails || pg_temp.t227_is('1unsigned yes', pg_temp.t227_word(format('public.desk_confirm_number(%L, %L, null, %L, %s, %L)', 't227-owner', '9000022701', n1, extract(epoch from now())::bigint, repeat('0', 64))), 'BAD_SIG');
  exception when others then fails := fails || ' part 1 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 2. every answer
  begin
  checks := checks + 14;
  fails := fails || pg_temp.t227_is('2nobody', pg_temp.t227_yes('t227-nobody', '9000022701', null, n1)->>'error', 'SIGN_IN');
  fails := fails || pg_temp.t227_is('2old key', pg_temp.t227_yes('t227-oldkey', '9000022701', null, n1)->>'error', 'SIGN_IN');
  fails := fails || pg_temp.t227_is('2paused', pg_temp.t227_yes('t227-pia', '9000022711', null, n1)->>'error', 'PAUSED');
  fails := fails || pg_temp.t227_is('2late', pg_temp.t227_yes('t227-meera', '9000022701', null, n1, 400)->>'error', 'BAD_SIG');
  fails := fails || pg_temp.t227_is('2not on the list', pg_temp.t227_yes('t227-meera', '9000022799', null, n1)->>'error', 'NOT_ON_LIST');
  fails := fails || pg_temp.t227_is('2archived', pg_temp.t227_yes('t227-meera', '9000022707', null, n1)->>'error', 'NOT_ON_LIST');
  r := pg_temp.t227_yes('t227-meera', '9000022703', null, n1);
  fails := fails || pg_temp.t227_is('2old', concat_ws(' ', r->>'error', r->>'id'), 'OLD p-old');
  fails := fails || pg_temp.t227_is('2in use, list', pg_temp.t227_yes('t227-meera', '9000022704', null, n1)->>'error', 'IN_USE');
  fails := fails || pg_temp.t227_is('2in use, account', pg_temp.t227_yes('t227-meera', '9000022705', null, n1)->>'error', 'IN_USE');
  r := pg_temp.t227_yes('t227-meera', '9000022702', null, n2);
  fails := fails || pg_temp.t227_is('2two people', (r->>'error') || ' ' || (r->'people')::text, 'WHO [{"id": "p-mum", "name": "Sunita Rao"}, {"id": "p-son", "name": "Kabir Rao"}]');
  fails := fails || pg_temp.t227_is('2somebody else', pg_temp.t227_yes('t227-meera', '9000022702', 'p-priya', n2)->>'error', 'WHO');
  fails := fails || pg_temp.t227_is('2nothing kept', (select count(*) from public.desk_numbers)::text, '0');
  fails := fails || pg_temp.t227_is('2one of two has a plan', pg_temp.t227_yes('t227-meera', '9000022708', null, repeat('a8', 16))->>'name', 'Rahul Now');
  fails := fails || pg_temp.t227_is('2new on the list', pg_temp.t227_yes('t227-tarun', '9000022706', null, repeat('a6', 16))->>'name', 'Neha Shah');
  exception when others then fails := fails || ' part 2 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 3. the yes, and the same question again
  begin
  r := pg_temp.t227_yes('t227-meera', '9000022701', null, n1);
  r2 := pg_temp.t227_yes('t227-owner', '9000022701', null, n1);
  checks := checks + 7;
  fails := fails || pg_temp.t227_is('3yes', (r->>'ok') || ' ' || (r->>'name'), 'true Priya Nair');
  fails := fails || pg_temp.t227_is('3again', r2::text, r::text);
  fails := fails || pg_temp.t227_is('3one row', (select count(*) || ' ' || min(roster_id) || ' ' || min(staff_name) from public.desk_numbers where nonce = n1), '1 p-priya Meera');
  fails := fails || pg_temp.t227_is('3other number', (pg_temp.t227_yes('t227-meera', '9000022706', null, n1)->>'ok'), null);
  fails := fails || pg_temp.t227_is('3other gym', (pg_temp.t227_yes('t227-bina', '9000022701', null, n1)->>'ok'), null);
  r := pg_temp.t227_yes('t227-meera', '9000022702', 'p-son', n2);
  fails := fails || pg_temp.t227_is('3person', (r->>'ok') || ' ' || (r->>'name'), 'true Kabir Rao');
  fails := fails || pg_temp.t227_is('3person again', pg_temp.t227_yes('t227-owner', '9000022702', null, n2)->>'name', 'Kabir Rao');
  exception when others then fails := fails || ' part 3 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 4. the desk's yes counts for that gym only
  begin
  p := pg_temp.t227_proof('desk', '9000022701', n1);
  checks := checks + 22;
  for t in select * from (values
    ('find', format('public.member_find_gyms(%L, %L)', p, 'Priya')),
    ('sign in', format('public.phone_sign_in_find(%L, %L)', p, 'Priya')),
    ('account pick', format('public.phone_account_pick(%L, %L)', p, 'Priya')),
    ('account open', format('public.phone_account_open(%L, %L)', p, 'Priya')),
    ('not on list', format('public.member_not_on_list(%L, %L, true)', 't227-app-priya', p)),
    ('ticket', format('public.member_join_ticket(%L, %L, true, %L, %L)', 't227-app-priya', p, 'Priya', 'Nair')),
    ('new pin', format('public.staff_reset_pin_with_proof(%L, %L)', p, '739182')),
    ('new pin, gym', format('public.staff_reset_pin_with_proof_gym(%L, %L, %L)', p, '739182', ga)),
    ('new pin, ask', format('public.staff_ask_new_pin(%L, %L)', p, '739182')),
    ('web join', format('public.self_join_send(%L, %L, %L, %L, %L, %L, true, true, %L, %L)', 'T227AA', 'Priya Nair', p, 'female', null, past, 'en', null))
  ) v(label, call) loop
    fails := fails || pg_temp.t227_is('4' || t.label, pg_temp.t227_word(t.call), 'BAD_PROOF');
  end loop;
  fails := fails || pg_temp.t227_is('4new gym', pg_temp.t227_word(format('public.gym_create_online(%L, %L, %L, null, null, null, %L)', 'T227 New', 'Priya', '9000022701', p)), 'PHONE_CHECK');
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u2), true);
  fails := fails || pg_temp.t227_is('4account link', pg_temp.t227_word(format('public.phone_account_link(%L, %L)', p, 'Priya')), 'BAD_PROOF');
  r := public.member_number_taken(p);
  fails := fails || pg_temp.t227_is('4number question', (r->>'ok') || ' ' || (r->>'taken'), 'true false');
  fails := fails || pg_temp.t227_is('4number question, no row', pg_temp.t227_word(format('public.member_number_taken(%L)', pg_temp.t227_proof('desk', '9000022701', n4))), 'BAD_PROOF');
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  fails := fails || pg_temp.t227_is('4relink', public.member_relink('t227-app-priya')->>'linked', 'false');
  fails := fails || pg_temp.t227_is('4ask the desk', (pg_temp.t227_word(format('public.member_ask_desk(%L)', 't227-app-priya')) <> 'ok')::text, 'true');
  -- Only these functions know this kind of yes; a new one shows here.
  fails := fails || pg_temp.t227_is('4who knows it', (select string_agg(p2.proname, ' ' order by p2.proname) from pg_proc p2 join pg_namespace n on n.oid = p2.pronamespace
     where n.nspname = 'public' and p2.prosrc ~ '_phone_proof\([^)]*''desk''|_desk_proof|_member_claim_desk'), '_desk_proof _member_claim_desk member_claim_phone member_number_taken');
  fails := fails || pg_temp.t227_is('4proof text', (select md5(p2.prosrc) from pg_proc p2 join pg_namespace n on n.oid = p2.pronamespace where n.nspname = 'public' and p2.proname = '_phone_proof'), 'ac1e25e89fb2a01e5b19d122d0518138');
  fails := fails || pg_temp.t227_is('4other gym', public.member_claim_phone('t227-app-priya-b', p)->>'error', 'BAD_PROOF');
  fails := fails || pg_temp.t227_is('4no row', public.member_claim_phone('t227-app-priya', pg_temp.t227_proof('desk', '9000022701', n4))->>'error', 'BAD_PROOF');
  fails := fails || pg_temp.t227_is('4other number', public.member_claim_phone('t227-app-priya', pg_temp.t227_proof('desk', '9000022706', n1))->>'error', 'BAD_PROOF');
  fails := fails || pg_temp.t227_is('4still nobody', (select count(*) from public.gym_members where member_id in (a1, b1) and (roster_id is not null or checkin_phone is not null))::text, '0');
  exception when others then fails := fails || ' part 4 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 5. her app goes on
  begin
  -- A request from the poster waits: it closes with this yes.
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (ga, a1, 'p-priya', '+919000022701');
  w := 'v1.desk.9000022701.' || (extract(epoch from now())::bigint - 5) || '.' || split_part(p, '.', 5);
  fails := fails || pg_temp.t227_is('5too late', public.member_claim_phone('t227-app-priya', w || '.' || pg_temp.t227_mac(w))->>'error', 'BAD_PROOF');
  r := public.member_claim_phone('t227-app-priya', p);
  checks := checks + 17;
  fails := fails || pg_temp.t227_is('5linked', r::text, '{"ok": true, "gymName": "T227 Alpha"}');
  fails := fails || pg_temp.t227_is('5row', (select concat_ws(' ', checkin_phone, phone, roster_id, coalesce(phone_checked_at::text, 'empty')) from public.gym_members where member_id = a1), '+919000022701 +919000022701 p-priya empty');
  fails := fails || pg_temp.t227_is('5who', (select string_agg(concat_ws(' ', status, decided_by_name, decided_by = sm), ',') from public.gym_phone_links where app_member = a1), 'approved Meera t');
  fails := fails || pg_temp.t227_is('5twice', public.member_claim_phone('t227-app-priya', p)->>'error', 'BAD_PROOF');
  fails := fails || pg_temp.t227_is('5owner reads', (select confirmed_by from public.owner_app_members('t227-owner') x where x.member_id = a1), 'Meera');
  fails := fails || pg_temp.t227_is('5owner reads, whatsapp', (select coalesce(confirmed_by, 'empty') from public.owner_app_members('t227-owner') x where x.member_id = a4), 'empty');
  fails := fails || pg_temp.t227_is('5plan opens', (pg_temp.t227_word(format('public.member_gym_plans(%L)', 't227-app-priya'))), 'ok');
  fails := fails || pg_temp.t227_is('5no poster alert', (select count(*) from public.gym_alerts a where a.gym_id = ga and a.kind = 'phone_link' and a.handled_at is null)::text, '0');
  -- Two people on one number: the person that the desk tapped, also when her app has another first name.
  r := public.member_claim_phone('t227-app-son', pg_temp.t227_proof('desk', '9000022702', n2));
  fails := fails || pg_temp.t227_is('5tapped person', (r->>'ok') || ' ' || (select roster_id from public.gym_members where member_id = a2), 'true p-son');
  fails := fails || pg_temp.t227_is('5new link row', (select concat_ws(' ', status, roster_id, decided_by_name) from public.gym_phone_links where app_member = a2), 'approved p-son Meera');
  -- "Joined your gym in the MettleUp app": the desk still hears it one time, and with no second alert.
  fails := fails || pg_temp.t227_is('5joined alert', (select count(*) || ' ' || min(kind) from public.gym_alerts where gym_id = ga and tag = 'joined:' || a2), '1 member_joined');
  -- The list names the staff person only for a yes with the code, not for a yes to a typed number.
  fails := fails || pg_temp.t227_is('5owner reads, code', (select coalesce(confirmed_by, 'empty') from public.owner_app_members('t227-owner') x where x.member_id = a2), 'Meera');
  update public.gym_phone_links set by_code = false where app_member = a2;
  fails := fails || pg_temp.t227_is('5owner reads, typed number', (select coalesce(confirmed_by, 'empty') from public.owner_app_members('t227-owner') x where x.member_id = a2), 'empty');
  -- The desk takes her off the list before her app goes on.
  perform pg_temp.t227_yes('t227-meera', '9000022709', null, n3);
  update public.crm_records set deleted = true where gym_id = ga and id = 'p-goes';
  fails := fails || pg_temp.t227_is('5off the list', public.member_claim_phone('t227-app-gita', pg_temp.t227_proof('desk', '9000022709', n3))->>'error', 'NOT_ON_ROSTER');
  -- After that answer the yes opens nothing else.
  fails := fails || pg_temp.t227_is('5off the list, find', pg_temp.t227_word(format('public.member_find_gyms(%L, %L)', pg_temp.t227_proof('desk', '9000022709', n3), 'Gita')), 'BAD_PROOF');
  fails := fails || pg_temp.t227_is('5off the list, still nobody', (select concat_ws(' ', roster_id, checkin_phone, phone_checked_at) from public.gym_members where member_id = a3), '');

  -- An older app record of the same person: it stays by itself.
  insert into public.gym_members(gym_id, name, key_hash, joined_at) values (ga, 'Neha', public._hash_key('t227-app-neha-new'), now()) returning member_id into a5;
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone, joined_at) values (ga, 'Neha', public._hash_key('t227-app-neha-old'), '+919000022706', '+919000022706', now() - interval '90 days');
  r := public.member_claim_phone('t227-app-neha-new', pg_temp.t227_proof('desk', '9000022706', repeat('a6', 16)));
  checks := checks + 3;
  fails := fails || pg_temp.t227_is('5both records', (r->>'ok') || ' ' || (select count(*) from public.gym_members where gym_id = ga and name = 'Neha' and left_at is null), 'true 2');
  -- Her number moves and she stays the same person of the list: the person is not forgotten.
  update public.crm_records set data = data || '{"phone":"9000022712"}' where gym_id = ga and id = 'p-new';
  perform pg_temp.t227_yes('t227-meera', '9000022712', null, repeat('b2', 16));
  r := public.member_claim_phone('t227-app-neha-new', pg_temp.t227_proof('desk', '9000022712', repeat('b2', 16)));
  fails := fails || pg_temp.t227_is('5new number', (r->>'ok') || ' ' || (select concat_ws(' ', checkin_phone, roster_id) from public.gym_members where member_id = a5), 'true +919000022712 p-new');
  -- The number gets in use between the desk's yes and the app.
  perform pg_temp.t227_yes('t227-meera', '9000022712', null, repeat('b3', 16));
  update public.gym_members set phone_checked_at = now() where member_id = a5;
  fails := fails || pg_temp.t227_is('5in use now', public.member_claim_phone('t227-app-gita', pg_temp.t227_proof('desk', '9000022712', repeat('b3', 16)))->>'error', 'BAD_PROOF');
  exception when others then fails := fails || ' part 5 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 6. as before: a number verified with WhatsApp
  begin
  w := pg_temp.t227_proof('member', '9000022701', repeat('c1', 16));
  checks := checks + 8;
  fails := fails || pg_temp.t227_is('6find', jsonb_array_length(public.member_find_gyms(w, 'Priya')->'gyms')::text, '2');
  fails := fails || pg_temp.t227_is('6claimable', public.member_not_on_list('t227-app-priya', w, true)->>'error', 'CLAIMABLE');
  fails := fails || pg_temp.t227_is('6account', (pg_temp.t227_word(format('public.phone_account_pick(%L, %L)', w, 'Priya')) = 'BAD_PROOF')::text, 'false');
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u2), true);
  fails := fails || pg_temp.t227_is('6number question', public.member_number_taken(w)::text, '{"ok": true, "taken": false}');
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.member_claim_phone('t227-app-priya', w);
  fails := fails || pg_temp.t227_is('6claim', r::text, '{"ok": true, "gymName": "T227 Alpha"}');
  fails := fails || pg_temp.t227_is('6row', (select concat_ws(' ', roster_id, phone_checked_at is not null) from public.gym_members where member_id = a1), 'p-priya t');
  fails := fails || pg_temp.t227_is('6owner reads', (select coalesce(confirmed_by, 'empty') from public.owner_app_members('t227-owner') x where x.member_id = a1), 'empty');
  fails := fails || pg_temp.t227_is('6claim twice', public.member_claim_phone('t227-app-priya', w)::text, '{"error": "BAD_PROOF", "gymName": "T227 Alpha"}');
  exception when others then fails := fails || ' part 6 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 7. how often
  begin
  checks := checks + 4;
  for i in 1..3 loop r := pg_temp.t227_yes('t227-meera', '9000022710', null, repeat('d' || i, 16)); end loop;
  fails := fails || pg_temp.t227_is('7third in the hour', r->>'ok', 'true');
  fails := fails || pg_temp.t227_is('7fourth in the hour', pg_temp.t227_yes('t227-meera', '9000022710', null, repeat('d4', 16))->>'error', 'LATER');
  for i in 1..40 loop r := pg_temp.t227_yes('t227-dev', '90000228' || to_char(i, 'FM00'), null, md5('t227-' || i)); end loop;
  fails := fails || pg_temp.t227_is('7fortieth of the day', r->>'ok', 'true');
  fails := fails || pg_temp.t227_is('7next of the day', pg_temp.t227_yes('t227-dev', '9000022841', null, md5('t227-41'))->>'error', 'LATER');
  exception when others then fails := fails || ' part 7 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 8. how long, and the deletes
  begin
  checks := checks + 7;
  update public.desk_numbers set at = now() - interval '49 hours' where nonce = md5('t227-1');
  update public.desk_numbers set at = now() - interval '47 hours' where nonce = md5('t227-2');
  perform public.hq_keep_rules_run(now());
  fails := fails || pg_temp.t227_is('8kept', (select string_agg(nonce, ',') from public.desk_numbers where nonce in (md5('t227-1'), md5('t227-2'))), md5('t227-2'));
  -- Her own delete (under 18) takes the row that her app used.
  perform public.gym_member_under18_delete('t227-app-son');
  fails := fails || pg_temp.t227_is('8her delete', (select count(*) from public.desk_numbers where nonce = n2)::text, '0');
  -- "Remove test member" takes it with the person.
  perform public.owner_remove_test_member('t227-owner', 'p-hour', null, null, true);
  fails := fails || pg_temp.t227_is('8test member', (select count(*) from public.desk_numbers where phone = '9000022710')::text, '0');
  fails := fails || pg_temp.t227_is('8others stay', (select count(*) from public.desk_numbers where nonce = n1)::text, '1');
  -- A number that only this table still knows counts for the lock of the test buttons.
  update public.crm_records set data = data - 'phone' where gym_id = ga and id = 'p-now';
  fails := fails || pg_temp.t227_is('8test person', public._test_person(ga, 'p-now', '{}', null), 'other');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.hq_delete_request_add('t227@mettleup.fit', gd, 'gym', now(), 'email');
  req := (r->>'requestId')::uuid;
  perform public.hq_delete_request_step('t227@mettleup.fit', req, 'called');
  perform public.hq_delete_request_step('t227@mettleup.fit', req, 'reminded');
  begin r := public.hq_delete_gym('t227@mettleup.fit', req, 'T227DD', true); err := r->>'deleted'; exception when others then err := sqlerrm; end;
  fails := fails || pg_temp.t227_is('8gym', err, 'true');
  fails := fails || pg_temp.t227_is('8gym rows', (select count(*) from public.desk_numbers where gym_id = gd)::text, '0');
  exception when others then fails := fails || ' part 8 stopped:' || sqlerrm;
  end;

  -- ---------------------------------------------------------------- 9. rights
  begin
  checks := checks + 4;
  fails := fails || pg_temp.t227_is('9table', (select relrowsecurity from pg_class where oid = 'public.desk_numbers'::regclass)::text, 'true');
  fails := fails || pg_temp.t227_is('9table read', (has_table_privilege('anon', 'public.desk_numbers', 'select') or has_table_privilege('authenticated', 'public.desk_numbers', 'select'))::text, 'false');
  fails := fails || pg_temp.t227_is('9inner', (select string_agg(p2.proname, ' ' order by p2.proname) from pg_proc p2 join pg_namespace n on n.oid = p2.pronamespace
     where n.nspname = 'public' and p2.proname in ('_desk_proof', '_desk_in_use', '_member_claim_desk') and has_function_privilege('anon', p2.oid, 'execute')), null);
  fails := fails || pg_temp.t227_is('9list', (has_function_privilege('anon', 'public.owner_app_members(text)', 'execute') and has_function_privilege('authenticated', 'public.owner_app_members(text)', 'execute'))::text, 'true');
  exception when others then fails := fails || ' part 9 stopped:' || sqlerrm;
  end;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
