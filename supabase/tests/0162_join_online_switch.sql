-- R-1022 test (0162): the owner's "Join online" switch. Default on; the owner turns it off and on; a desk key reads but
-- cannot change it; a bad key is refused; another gym is untouched. Off closes every JOIN path (join page, free trial,
-- web page Join button, the app's joinOpen) but never the QUESTION paths (web page "Ask a question", the chat).
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0162 this test fails (the functions do not exist). Fake numbers only (90001 62xxx); the secret is a test value.

create or replace function pg_temp.t162_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t162_err(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'no error';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t162_sig(p_msg text) returns text
  language sql as $$
  select encode(extensions.hmac(p_msg, 'test-secret-r1022-0123456789abcdef0123456789', 'sha256'), 'hex')
$$;

do $$
declare
  ga uuid; gb uuid; s_owner uuid; s_desk uuid;
  ka text := 't162-owner-key-a'; kb text := 't162-owner-key-b'; kop text := 't162-owner-session'; kd text := 't162-desk-session';
  sla text := 't162-fitness-hub';
  page jsonb := '{"about":"Big gym near the market.","area":"Sector 62","city":"Testpur","highlights":["ac"],"photos":[],
                  "mapsUrl":"","showPhone":false,"whatsapp":false,"indexable":false,"published":true,"termsAgreed":true}';
  at bigint := extract(epoch from now())::bigint;
  v1 text := 'visitor-hash-t162-0001';
  r jsonb; g public.gyms;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r1022-0123456789abcdef0123456789');
  insert into public.gyms(name, join_code, crm_version) values ('T162 Gym', 'T162GA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T162 Other', 'T162GB', 1) returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(ka)), (gb, public._hash_key(kb));
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner', '9000162001', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Desk', '9000162002', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_desk, public._hash_key(kd));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'plan', 't162-month', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":150000,"joiningFeeP":0,"active":true,"sortOrder":1}', 1),
    (gb, 'plan', 't162-month-b', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":150000,"joiningFeeP":0,"active":true,"sortOrder":1}', 1);
  checks := checks + 1; fails := fails || pg_temp.t162_is('0page', public.owner_save_gym_page(ka, page || jsonb_build_object('slug', sla))->>'ok', 'true');

  -- 1. Default on: the owner, the desk and the old key all read it; only owners may edit; open with a plan.
  r := public.owner_join_online(ka);
  checks := checks + 1; fails := fails || pg_temp.t162_is('1default', (r->>'joinOnline') || '/' || (r->>'canEdit') || '/' || (r->>'blocked') || '/' || (r->>'hasOnlinePlan'), 'true/true/false/true');
  checks := checks + 1; fails := fails || pg_temp.t162_is('1desk', (public.owner_join_online(kd)->>'canEdit'), 'false');
  checks := checks + 1; fails := fails || pg_temp.t162_is('1session', (public.owner_join_online(kop)->>'canEdit'), 'true');
  checks := checks + 1; fails := fails || pg_temp.t162_is('1preview', public.self_join_preview('T162GA')->>'closed', 'false');

  -- 2. The desk cannot change it; a bad key is refused; nothing changed.
  checks := checks + 1; fails := fails || pg_temp.t162_is('2desk', pg_temp.t162_err(format('select public.owner_set_join_online(%L, false)', kd)), 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t162_is('2bad', pg_temp.t162_err('select public.owner_set_join_online(''no-such-key'', false)'), 'BAD_KEY');
  checks := checks + 1; fails := fails || pg_temp.t162_is('2null', pg_temp.t162_err(format('select public.owner_set_join_online(%L, null)', ka)), 'BAD_VALUE');
  checks := checks + 1; fails := fails || pg_temp.t162_is('2kept', (select join_online::text from public.gyms where gym_id = ga), 'true');

  -- 3. The owner (a session) turns it off: every join path closes.
  r := public.owner_set_join_online(kop, false);
  checks := checks + 1; fails := fails || pg_temp.t162_is('3set', (r->>'ok') || '/' || (r->>'joinOnline'), 'true/false');
  checks := checks + 1; fails := fails || pg_temp.t162_is('3read', public.owner_join_online(ka)->>'joinOnline', 'false');
  select * into g from public.gyms where gym_id = ga;
  checks := checks + 1; fails := fails || pg_temp.t162_is('3closed', public._self_join_closed(g)::text || '/' || public._self_join_blocked(g)::text, 'true/false');
  checks := checks + 1; fails := fails || pg_temp.t162_is('3preview', public.self_join_preview('T162GA')->>'closed', 'true');
  checks := checks + 1; fails := fails || pg_temp.t162_is('3nojoincode',
    coalesce(public.gym_page_public(sla)->>'joinCode', 'none') || '/' || coalesce(public.gym_page_public(sla)->>'joinOnline', 'none'), 'none/false');

  -- 4. The question paths stay open while joining is off: "Ask a question" and the chat's first message.
  r := public.gym_page_ask_send(sla, 'Ravi Kumar', '9000162010', 'Are you open on Sunday?', true);
  checks := checks + 1; fails := fails || pg_temp.t162_is('4ask', coalesce(r->>'error', 'ok'), 'ok');
  r := public.page_chat_ask(sla, v1, 'Is there parking?', at, pg_temp.t162_sig('pchat.ask.' || sla || '.' || v1 || '.' || at));
  checks := checks + 1; fails := fails || pg_temp.t162_is('4chat', coalesce(r->>'error', 'ok'), 'ok');

  -- 5. The other gym is untouched.
  checks := checks + 1; fails := fails || pg_temp.t162_is('5other', public.owner_join_online(kb)->>'joinOnline', 'true');
  checks := checks + 1; fails := fails || pg_temp.t162_is('5otherpreview', public.self_join_preview('T162GB')->>'closed', 'false');

  -- 6. On again: the join page opens again.
  r := public.owner_set_join_online(ka, true);
  checks := checks + 1; fails := fails || pg_temp.t162_is('6on', (r->>'joinOnline') || '/' || (public.self_join_preview('T162GA')->>'closed'), 'true/false');

  -- 7. Suspended: closed whatever the switch says; the read says blocked.
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = ga;
  perform set_config('forgeai.hq', 'off', true);
  checks := checks + 1; fails := fails || pg_temp.t162_is('7blocked', (public.owner_join_online(ka)->>'blocked') || '/' || (public.self_join_preview('T162GA')->>'closed'), 'true/true');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
