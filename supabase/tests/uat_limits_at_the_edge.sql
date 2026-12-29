-- UAT (R-1418, audit B-05 and B-26): limits that no test filled to the edge.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" = everything worked; "RESULT FAIL: ..." = the checks that failed (label:what came back).
-- 1. A sign-in code of a team member works one time, for 30 minutes, and a new code ends the one before (0018, 0048, 0193).
-- 2. 20 codes an hour for one gym (0010).
-- 3. 15 shop orders an hour for one member (0003, 0020). Another member still orders, and an hour later so does the first.
-- 4. 30 friends a day for one gym (0056): the next one is refused and nothing of it stays.

create or replace function pg_temp.ue_try(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.ue_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- Sign in from an address of its own, so the limit of one address never answers first.
create or replace function pg_temp.ue_in(p_phone text, p_code text, p_ip text) returns jsonb
  language plpgsql as $$
begin
  perform set_config('request.headers', format('{"cf-connecting-ip":"%s"}', p_ip), true);
  return public.staff_sign_in(p_phone, p_code, 'ue device');
end $$;

do $ue$
declare
  gid uuid; s_owner uuid; s_desk uuid; pid uuid; m1 uuid; m2 uuid; r jsonb; c text; c2 text; i int; before int; code text;
  ko text := 'uat-edge-owner'; k1 text := 'uat-edge-m1'; k2 text := 'uat-edge-m2'; ph text := '9811400912'; one jsonb;
  fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code) values ('UAT Edge Gym', 'UQEDGE') returning gym_id into gid;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner', '9811400911', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk', ph, 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(ko));
  insert into public.gym_members(gym_id, name, key_hash) values (gid, 'Asha app', public._hash_key(k1)) returning member_id into m1;
  insert into public.gym_members(gym_id, name, key_hash) values (gid, 'Bilal app', public._hash_key(k2)) returning member_id into m2;
  insert into public.shop_products(gym_id, name, category, price_p, options, stock, active)
    values (gid, 'Shaker', 'gear', 39900, '[]', 100, true) returning product_id into pid;
  one := jsonb_build_array(jsonb_build_object('productId', pid, 'optionId', null, 'qty', 1));

  -- 1. One time only.
  r := public.owner_make_signin_code(ko, s_desk);
  c := r->>'code';
  fails := fails || pg_temp.ue_is('1a it says 30 minutes', ((r->>'expiresAt')::timestamptz = now() + interval '30 minutes')::text, 'true');
  r := pg_temp.ue_in(ph, c, '10.91.1.1');
  fails := fails || pg_temp.ue_is('1b the first time', (r->'person'->>'staffId') || '|' || (r->>'via'), s_desk::text || '|code');
  r := pg_temp.ue_in(ph, c, '10.91.1.2');
  fails := fails || pg_temp.ue_is('1c the second time', (r->>'error') || '|' || coalesce(r->>'sessionKey', 'no key'), 'WRONG_CODE|no key');
  fails := fails || pg_temp.ue_is('1d one sign-in only', (select count(*) from public.gym_sessions where staff_id = s_desk)::text, '1');
  -- 29 minutes old: it works. 30 minutes old: it does not.
  c := public.owner_make_signin_code(ko, s_desk)->>'code';
  update public.gym_signin_codes set created_at = created_at - interval '29 minutes', expires_at = expires_at - interval '29 minutes'
   where staff_id = s_desk and used_at is null;
  fails := fails || pg_temp.ue_is('1e after 29 minutes', pg_temp.ue_in(ph, c, '10.91.1.3')->>'via', 'code');
  c := public.owner_make_signin_code(ko, s_desk)->>'code';
  update public.gym_signin_codes set created_at = created_at - interval '30 minutes', expires_at = expires_at - interval '30 minutes'
   where staff_id = s_desk and used_at is null;
  r := pg_temp.ue_in(ph, c, '10.91.1.4');
  fails := fails || pg_temp.ue_is('1f after 30 minutes', (r->>'error') || '|' || coalesce(r->>'sessionKey', 'no key'), 'WRONG_CODE|no key');
  -- A new code ends the one before (two different codes, or the test could prove nothing).
  c := public.owner_make_signin_code(ko, s_desk)->>'code';
  c2 := c;
  while c2 = c loop c2 := public.owner_make_signin_code(ko, s_desk)->>'code'; end loop;
  fails := fails || pg_temp.ue_is('1g the older code', pg_temp.ue_in(ph, c, '10.91.1.5')->>'error', 'WRONG_CODE');
  fails := fails || pg_temp.ue_is('1h the newer code', pg_temp.ue_in(ph, c2, '10.91.1.6')->>'via', 'code');
  checks := checks + 8;

  -- 2. 20 codes an hour for the gym: fill it to 20, the next one is refused.
  select count(*) into before from public.gym_signin_codes where staff_id in (s_owner, s_desk) and created_at > now() - interval '1 hour';
  for i in before + 1 .. 20 loop perform public.owner_make_signin_code(ko, s_desk); end loop;
  fails := fails || pg_temp.ue_is('2a twenty are there', (select count(*) from public.gym_signin_codes where staff_id = s_desk)::text, '20');
  fails := fails || pg_temp.ue_is('2b the next one', pg_temp.ue_try(format('select public.owner_make_signin_code(%L, %L::uuid)', ko, s_desk)), 'TOO_MANY');
  update public.gym_signin_codes set created_at = created_at - interval '61 minutes' where staff_id = s_desk;
  fails := fails || pg_temp.ue_is('2c an hour later', pg_temp.ue_try(format('select public.owner_make_signin_code(%L, %L::uuid)', ko, s_desk)), 'ok');
  checks := checks + 3;

  -- 3. 15 orders an hour for one member.
  for i in 1..15 loop perform public.member_place_order(k1, one); end loop;
  fails := fails || pg_temp.ue_is('3a fifteen went', (select count(*) from public.shop_orders where member_id = m1)::text, '15');
  fails := fails || pg_temp.ue_is('3b the sixteenth', pg_temp.ue_try(format('select public.member_place_order(%L, %L::jsonb)', k1, one)), 'TOO_MANY');
  fails := fails || pg_temp.ue_is('3c it took no stock', (select stock from public.shop_products where product_id = pid)::text, '85');
  fails := fails || pg_temp.ue_is('3d another member', (public.member_place_order(k2, one)).status, 'ordered');
  update public.shop_orders set created_at = created_at - interval '61 minutes' where member_id = m1;
  fails := fails || pg_temp.ue_is('3e an hour later', (public.member_place_order(k1, one)).status, 'ordered');
  checks := checks + 5;

  -- 4. 30 friends a day for one gym: six members bring five each; the seventh member's friend is refused.
  for i in 1..7 loop
    insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone_checked_at)
      values (gid, 'Edge ' || i, public._hash_key('uat-edge-f' || i), '981140092' || i, now());
    code := public.member_friend_invite('uat-edge-f' || i)->>'code';
    exit when i = 7;
    for n in 1..5 loop
      r := public.friend_invite_send(code, 'Friend ' || chr(64 + i) || chr(64 + n), '98114010' || i || n, 'any');
      if r->>'ok' is distinct from 'true' then fails := fails || ' 4a-' || i || n || ':' || r::text; end if;
    end loop;
  end loop;
  fails := fails || pg_temp.ue_is('4b thirty are kept', (select count(*) from public.gym_friend_referrals where gym_id = gid)::text, '30');
  fails := fails || pg_temp.ue_is('4c the next one', public.friend_invite_send(code, 'Friend GA', '9811401071', 'any')->>'error', 'TOO_MANY');
  fails := fails || pg_temp.ue_is('4d nothing of it stays',
    (select count(*) from public.gym_friend_referrals where gym_id = gid) || '/' ||
    (select count(*) from public.crm_records where gym_id = gid and kind = 'enquiry' and data::text like '%9811401071%'), '30/0');
  update public.gym_friend_referrals set created_at = created_at - interval '25 hours' where gym_id = gid;
  fails := fails || pg_temp.ue_is('4e the next day', public.friend_invite_send(code, 'Friend GA', '9811401071', 'any')->>'ok', 'true');
  checks := checks + 5;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $ue$;
