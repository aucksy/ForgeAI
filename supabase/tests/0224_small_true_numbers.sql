-- R-1390 test (0224): HQ's member counts without archived members; an offer day goes with its check-in; the owner puts a
-- collected order back, with no second pop-up. Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so nothing
-- stays: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Before 0224 it fails (1members, 1group, 1system, 3gone, 4not earned, 7owner, 8takings, 10desk).
create or replace function pg_temp.t224_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;
create or replace function pg_temp.t224_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  a uuid; b uuid; s uuid; m uuid; o uuid; ord uuid; old_ord uuid; gone_ord uuid; fails text := ''; checks int := 0;
  td date := public._ist_today(); d0 text := to_char(public._ist_today(), 'YYYY-MM-DD');
  d1 text := to_char(public._ist_today() - 1, 'YYYY-MM-DD'); d2 text := to_char(public._ist_today() - 2, 'YYYY-MM-DD'); d3 text := to_char(public._ist_today() - 3, 'YYYY-MM-DD');
  days jsonb; put text; grp uuid; sys0 int; prod uuid;
begin
  sys0 := (public.hq_system('t224@example.com')->>'membersRegister')::int;
  insert into public.gyms(name, join_code, crm_version) values ('T224 Gym A', 'T224GA', 1) returning gym_id into a;
  insert into public.gyms(name, join_code, crm_version) values ('T224 Gym B', 'T224GB', 1) returning gym_id into b;
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Olga Owner', '9876522401', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t224-owner'));
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Dina Desk', '9876522402', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t224-desk'));
  insert into public.gym_staff(gym_id, name, phone, role) values (b, 'Other Owner', '9876522403', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t224-other'));
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (a, 'Asha Verma', '+919829022401', public._hash_key('t224-asha')) returning member_id into m;
  insert into public.crm_records(gym_id, kind, id, data, version, deleted) values
    (a, 'member', 'p-asha', '{"fullName":"Asha Verma","phone":"+919829022401"}', 1, false),
    (a, 'member', 'p-two', '{"fullName":"Second One","archived":false}', 1, false),
    (a, 'member', 'p-old', '{"fullName":"Old One","archived":true}', 1, false),
    (a, 'member', 'p-gone', '{"fullName":"Gone One"}', 1, true);

  -- ---------------------------------------------------------------- A. HQ's member count
  checks := checks + 1; fails := fails || pg_temp.t224_is('1members', public._hq_gym_counts(a)->>'membersRegister', '2');

  insert into public.gym_groups(name) values ('T224 Group') returning group_id into grp;
  update public.gyms set group_id = grp, branch_no = 1 where gym_id = a;
  checks := checks + 1; fails := fails || pg_temp.t224_is('1group', (select x->'branches'->0->>'membersRegister' from jsonb_array_elements(public.hq_groups('t224@example.com')) x where x->>'groupId' = grp::text), '2');
  checks := checks + 1; fails := fails || pg_temp.t224_is('1system', ((public.hq_system('t224@example.com')->>'membersRegister')::int - sys0)::text, '2');

  -- ---------------------------------------------------------------- B. the offer day goes with its check-in
  insert into public.gym_offers(gym_id, title, workouts, starts_on, join_until) values (a, 'T224 offer', 4, td - 5, td + 5) returning offer_id into o;
  insert into public.offer_members(offer_id, roster_id, member_id, gym_id, joined_on, window_ends_on, notice_version) values (o, 'p-asha', m, a, td - 3, td + 25, 'v1');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (a, 'visit', 'v-0', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d3, 'source', 'desk'), 1),
    (a, 'visit', 'v-1', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d2, 'source', 'desk'), 1),
    (a, 'visit', 'v-2', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d1, 'source', 'app'), 1),
    (a, 'visit', 'v-2b', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d1, 'source', 'desk'), 1);
  days := jsonb_build_array(d3, d2, d1, d0);
  perform public.member_offer_days('t224-asha', o, days);
  checks := checks + 1; fails := fails || pg_temp.t224_is('2three', (select count(*)::text from public.offer_days where offer_id = o and roster_id = 'p-asha'), '3');
  -- One of the two check-ins of yesterday goes: the day stays. The only one of the day before goes: the day goes.
  update public.crm_records set deleted = true where gym_id = a and id in ('v-1', 'v-2');
  -- The phone sends nothing here: the day goes with the check-in, so the desk and the member see it at once.
  checks := checks + 1; fails := fails || pg_temp.t224_is('3gone', (select string_agg(to_char(day, 'YYYY-MM-DD'), ',' order by day) from public.offer_days where offer_id = o and roster_id = 'p-asha'), d3 || ',' || d1);
  insert into public.crm_records(gym_id, kind, id, data, version) values (a, 'visit', 'v-3', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d0, 'source', 'desk'), 1);
  perform public.member_offer_days('t224-asha', o, days);
  checks := checks + 1; fails := fails || pg_temp.t224_is('3sent again', (select string_agg(to_char(day, 'YYYY-MM-DD'), ',' order by day) from public.offer_days where offer_id = o and roster_id = 'p-asha'), d3 || ',' || d1 || ',' || d0);
  checks := checks + 1; fails := fails || pg_temp.t224_is('4not earned', (select (earned_at is null)::text from public.offer_members where offer_id = o and roster_id = 'p-asha'), 'true');
  -- The check-in comes back: 4 days, earned. After that a check-in that goes takes nothing away.
  update public.crm_records set deleted = false where gym_id = a and id = 'v-1';
  perform public.member_offer_days('t224-asha', o, days);
  checks := checks + 1; fails := fails || pg_temp.t224_is('5earned', (select (earned_at is not null)::text from public.offer_members where offer_id = o and roster_id = 'p-asha'), 'true');
  update public.crm_records set deleted = true where gym_id = a and id = 'v-1';
  perform public.member_offer_days('t224-asha', o, days);
  checks := checks + 1; fails := fails || pg_temp.t224_is('6stays', (select (earned_at is not null)::text || ' ' || (select count(*) from public.offer_days where offer_id = o and roster_id = 'p-asha')::text
    from public.offer_members where offer_id = o and roster_id = 'p-asha'), 'true 4');

  -- ---------------------------------------------------------------- C. a collected order goes back
  insert into public.shop_products(gym_id, name, price_p, stock) values (a, 'T224 Bottle', 90000, 5) returning product_id into prod;
  insert into public.shop_orders(gym_id, member_id, order_no, lines, total_p, status, updated_at) values (a, m, 1, jsonb_build_array(jsonb_build_object('productId', prod, 'optionId', null, 'qty', 1)), 90000, 'ordered', now()) returning order_id into ord;
  insert into public.shop_orders(gym_id, member_id, order_no, lines, total_p, status, updated_at) values (a, m, 2, '[]', 100, 'collected', now() - interval '8 days') returning order_id into old_ord;
  insert into public.shop_orders(gym_id, member_id, order_no, lines, total_p, status, cancelled_by, updated_at) values (a, m, 3, '[]', 100, 'cancelled', 'gym', now()) returning order_id into gone_ord;
  put := 'select public.owner_set_order_status(%L, %L, %L)';
  perform public.owner_set_order_status('t224-desk', ord, 'ready');
  -- The pop-up of 'ready' went out 10 minutes ago, so the 2 minute rule of 0205 does not hide a second one.
  update public.member_push_notes set done_at = now(), created_at = now() - interval '10 minutes' where ref_id = ord;
  perform public.owner_set_order_status('t224-desk', ord, 'collected');
  checks := checks + 1; fails := fails || pg_temp.t224_is('10desk', pg_temp.t224_try(format(put, 't224-desk', ord, 'ready')), 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t224_is('11other gym', pg_temp.t224_try(format(put, 't224-other', ord, 'ready')), 'GONE');
  checks := checks + 1; fails := fails || pg_temp.t224_is('12not to new', pg_temp.t224_try(format(put, 't224-owner', ord, 'ordered')), 'BAD_STEP');
  checks := checks + 1; fails := fails || pg_temp.t224_is('12not to cancelled', pg_temp.t224_try(format(put, 't224-owner', ord, 'cancelled')), 'BAD_STEP');
  checks := checks + 1; fails := fails || pg_temp.t224_is('7owner', pg_temp.t224_try(format(put, 't224-owner', ord, 'ready')), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t224_is('8takings', (select status from public.shop_orders where order_id = ord), 'ready');
  -- The member's app reads the same word, and the shelf count does not move (the order still holds its item).
  checks := checks + 1; fails := fails || pg_temp.t224_is('8app', (select status from public.member_orders('t224-asha') where order_id = ord), 'ready');
  checks := checks + 1; fails := fails || pg_temp.t224_is('8stock', (select stock from public.shop_products where product_id = prod)::text, '5');
  checks := checks + 1; fails := fails || pg_temp.t224_is('9again', pg_temp.t224_try(format(put, 't224-desk', ord, 'collected')), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t224_is('9old', pg_temp.t224_try(format(put, 't224-owner', old_ord, 'ready')), 'BAD_STEP');
  checks := checks + 1; fails := fails || pg_temp.t224_is('9cancelled', pg_temp.t224_try(format(put, 't224-owner', gone_ord, 'ready')), 'BAD_STEP');
  -- Ready, collected, back to ready, collected: one pop-up.
  checks := checks + 1; fails := fails || pg_temp.t224_is('13push', (select count(*)::text from public.member_push_notes where ref_id = ord), '1');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
