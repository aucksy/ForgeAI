-- R-946 slice 1c test (0140): each write sent twice with the same once-only id (the answer to the first was lost) saves
-- ONCE and the retry gets the first answer: a new product, "Add 10", a message to members, "Ask the gym", Join online.
-- A refusal is never stored; old callers (no id) work as before.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." (the error undoes the test rows).
-- Fake numbers only (90000 14xxx); the secret here is a test value. Proof nonces must be 32 hex characters.

create or replace function pg_temp.t140_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t140_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.join.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

do $$
declare
  ga uuid; ko text := 't140-owner-key'; sl text := 't140-fitness';
  d_today text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  ravi text := '9000014001'; asha text := '9000014002';
  p1 public.shop_products; p2 public.shop_products; m1 jsonb; m2 jsonb; r1 jsonb; r2 jsonb; n int;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  update public.member_push_notes set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T140 Gym', 'T140AA', 1) returning gym_id into ga;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(ko));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'gym', ga::text, '{"name":"T140 Gym"}', 1),
    (ga, 'plan', 't140-month', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":150000,"joiningFeeP":50000,"active":true}', 1);
  insert into public.gym_pages(gym_id, slug, published, terms_at) values (ga, sl, true, now());

  -- 1. A new product, sent twice with the same id: one product; both answers are that product.
  p1 := public.owner_save_product(ko, '{"name":"T140 shaker","priceP":50000}'::jsonb, 'act1400001-0a1b2c3d');
  p2 := public.owner_save_product(ko, '{"name":"T140 shaker","priceP":50000}'::jsonb, 'act1400001-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('1one', (select count(*)::text from public.shop_products where gym_id = ga), '1');
  checks := checks + 1; fails := fails || pg_temp.t140_is('1same', p2.product_id::text, p1.product_id::text);
  -- Old dashboards (no id) still make a new product each time.
  perform public.owner_save_product(ko, '{"name":"T140 bar","priceP":10000}'::jsonb);
  checks := checks + 1; fails := fails || pg_temp.t140_is('1old', (select count(*)::text from public.shop_products where gym_id = ga), '2');

  -- 2. "Add 10" sent twice with the same id adds 10 once; a new id (a new tap) adds again.
  perform public.owner_add_stock(ko, p1.product_id, null, 10, 'act1400002-0a1b2c3d');
  p2 := public.owner_add_stock(ko, p1.product_id, null, 10, 'act1400002-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('2once', p2.stock::text, (p1.stock + 10)::text);
  p2 := public.owner_add_stock(ko, p1.product_id, null, 10, 'act1400003-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('2new', p2.stock::text, (p1.stock + 20)::text);

  -- 3. A message to members twice with the same id: one message, the same id in both answers.
  m1 := public.owner_send_message(ko, 'announcement', 'T140 hello', 'Open at 7', null, null, 'act1400004-0a1b2c3d');
  m2 := public.owner_send_message(ko, 'announcement', 'T140 hello', 'Open at 7', null, null, 'act1400004-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('3one', (select count(*)::text from public.gym_messages where gym_id = ga), '1');
  checks := checks + 1; fails := fails || pg_temp.t140_is('3same', m2->>'id', m1->>'id');
  checks := checks + 1; fails := fails || pg_temp.t140_is('3again', m2->>'again', 'true');

  -- 4. "Ask the gym" twice with the same id: one alert, one ask counted.
  r1 := public.gym_page_ask_send(sl, 'Ravi Kumar', ravi, 'Is there a ladies batch?', true, 'act1400005-0a1b2c3d');
  r2 := public.gym_page_ask_send(sl, 'Ravi Kumar', ravi, 'Is there a ladies batch?', true, 'act1400005-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('4ok', (r1->>'ok') || '/' || (r2->>'ok'), 'true/true');
  checks := checks + 1; fails := fails || pg_temp.t140_is('4asks', (select count(*)::text from public.gym_page_asks where gym_id = ga), '1');
  checks := checks + 1; fails := fails || pg_temp.t140_is('4alerts', (select count(*)::text from public.gym_alerts where gym_id = ga and kind = 'page_question'), '1');
  -- A refusal (no consent) is never stored: the same id then saves once the box is ticked.
  r1 := public.gym_page_ask_send(sl, 'Asha Rao', asha, 'Do you have parking?', false, 'act1400006-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('4refused', r1->>'error', 'NO_CONSENT');
  checks := checks + 1; fails := fails || pg_temp.t140_is('4nostore', (select count(*)::text from public.once_keys where key = 'act1400006-0a1b2c3d'), '0');
  r1 := public.gym_page_ask_send(sl, 'Asha Rao', asha, 'Do you have parking?', true, 'act1400006-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('4after', r1->>'ok', 'true');

  -- 5. Join online twice with the same id: the first try used the number proof up; the retry gets the FIRST answer
  --    (same enquiry, same amount), never BAD_PROOF, and the gym's Enquiries hold one request.
  r1 := public.self_join_send('T140AA', 'Ravi Kumar', pg_temp.t140_proof(ravi, repeat('a', 32)), 'male', 't140-month', d_today,
                              true, true, 'en', null, 'act1400007-0a1b2c3d');
  r2 := public.self_join_send('T140AA', 'Ravi Kumar', pg_temp.t140_proof(ravi, repeat('a', 32)), 'male', 't140-month', d_today,
                              true, true, 'en', null, 'act1400007-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t140_is('5ok', (r1->>'ok') || '/' || (r2->>'ok'), 'true/true');
  checks := checks + 1; fails := fails || pg_temp.t140_is('5same', (r2->>'enquiryId') || '/' || (r2->>'totalP'), (r1->>'enquiryId') || '/' || (r1->>'totalP'));
  checks := checks + 1; fails := fails || pg_temp.t140_is('5again', r2->>'again', 'true');
  -- The stored answer holds no person's name or number.
  select count(*) into n from public.once_keys where gym_id = ga and (answer::text like '%Ravi%' or answer::text like '%' || ravi || '%');
  checks := checks + 1; fails := fails || pg_temp.t140_is('5small', n::text, '0');
  -- Without the id (an old page), the same proof a second time is refused as before.
  r2 := public.self_join_send('T140AA', 'Ravi Kumar', pg_temp.t140_proof(ravi, repeat('a', 32)), 'male', 't140-month', d_today,
                              true, true, 'en');
  checks := checks + 1; fails := fails || pg_temp.t140_is('5old', coalesce(r2->>'error', 'ok'), 'BAD_PROOF');

  -- 6. Locked down: the drop helper is the server's own; the twins are callable as their old ones are.
  checks := checks + 1; fails := fails || pg_temp.t140_is('6drop',
    has_function_privilege('anon', 'public._once_drop(text, text, uuid, text)', 'execute')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t140_is('6join',
    has_function_privilege('anon', 'public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text)', 'execute')::text, 'true');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
