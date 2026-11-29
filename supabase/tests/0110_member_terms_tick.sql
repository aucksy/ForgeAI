-- R-630 slice B (No Gaps G3): the member's terms tick kept on the server (0110). Runs in CI after every migration
-- (scripts/ci/db_checks.sh) and can be pasted into the SQL Editor. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).

create or replace function pg_temp.t110_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- Run p_sql (one text value) as p_role with the signed-in id p_sub (null = not signed in). The value, or the error.
create or replace function pg_temp.t110_as(p_role text, p_sub uuid, p_sql text) returns text
  language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims',
    case when p_sub is null then json_build_object('role', p_role)::text
         else json_build_object('role', p_role, 'sub', p_sub)::text end, true);
  execute format('set local role %I', p_role);
  execute p_sql into v;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return v;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return sqlerrm;
end $$;

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  ga uuid; m1 uuid; m2 uuid; k1 text := 't110-member-1'; k2 text := 't110-member-2';
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.gyms(name, join_code) values ('T110 Gym', 'T110GY') returning gym_id into ga;
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated', 't110-1-' || u1 || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', u2, 'authenticated', 'authenticated', 't110-2-' || u2 || '@example.invalid');
  insert into public.profiles(id, gym_id, role) values (u1, null, 'member'), (u2, null, 'member');
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'One', public._hash_key(k1)) returning member_id into m1;
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'Two', public._hash_key(k2)) returning member_id into m2;

  -- 1. The gym-member tick, by the member's own key; bad inputs are refused.
  fails := fails || pg_temp.t110_is('1 bad key', pg_temp.t110_as('anon', null, format('select public.member_terms_tick(%L, %L, %L)::text', 'nope', '2026-11-29', 'join')), 'BAD_KEY');
  fails := fails || pg_temp.t110_is('1 bad version', pg_temp.t110_as('anon', null, format('select public.member_terms_tick(%L, %L, %L)::text', k1, 'latest', 'join')), 'BAD_VERSION');
  fails := fails || pg_temp.t110_is('1 bad how', pg_temp.t110_as('anon', null, format('select public.member_terms_tick(%L, %L, %L)::text', k1, '2026-11-29', 'shouted')), 'BAD_HOW');
  fails := fails || pg_temp.t110_is('1 saved', (pg_temp.t110_as('anon', null, format('select public.member_terms_tick(%L, %L, %L)::text', k1, '2026-11-29', 'join')))::jsonb->>'saved', 'true');
  fails := fails || pg_temp.t110_is('1 row', (select string_agg(version || '/' || how, ',') from public.member_terms_ticks where member_id = m1), '2026-11-29/join');
  checks := checks + 5;

  -- 2. The same version again keeps one row (a resend after a lost answer); a new version adds one.
  perform pg_temp.t110_as('anon', null, format('select public.member_terms_tick(%L, %L, %L)::text', k1, '2026-11-29', 'reask'));
  fails := fails || pg_temp.t110_is('2 once per version', (select count(*)::text from public.member_terms_ticks where member_id = m1), '1');
  perform pg_temp.t110_as('anon', null, format('select public.member_terms_tick(%L, %L, %L)::text', k1, '2027-01-05', 'reask'));
  fails := fails || pg_temp.t110_is('2 new version', (select count(*)::text from public.member_terms_ticks where member_id = m1), '2');
  fails := fails || pg_temp.t110_is('2 other member untouched', (select count(*)::text from public.member_terms_ticks where member_id = m2), '0');
  checks := checks + 3;

  -- 3. The account tick: signed in only; a second phone reads the newest version back.
  fails := fails || pg_temp.t110_is('3 anon refused', pg_temp.t110_as('anon', null, format('select public.member_account_terms_tick(%L, %L)::text', '2026-11-29', 'google')),
    'permission denied for function member_account_terms_tick');
  fails := fails || pg_temp.t110_is('3 none yet', (pg_temp.t110_as('authenticated', u1, 'select public.member_account_terms()::text'))::jsonb->>'version', null);
  fails := fails || pg_temp.t110_is('3 saved', (pg_temp.t110_as('authenticated', u1, format('select public.member_account_terms_tick(%L, %L)::text', '2026-11-29', 'google')))::jsonb->>'saved', 'true');
  fails := fails || pg_temp.t110_is('3 read back', (pg_temp.t110_as('authenticated', u1, 'select public.member_account_terms()::text'))::jsonb->>'version', '2026-11-29');
  fails := fails || pg_temp.t110_is('3 not another account', (pg_temp.t110_as('authenticated', u2, 'select public.member_account_terms()::text'))::jsonb->>'version', null);
  checks := checks + 5;

  -- 4. Nobody reads the table directly.
  fails := fails || pg_temp.t110_is('4 anon read', pg_temp.t110_as('anon', null, 'select count(*)::text from public.member_terms_ticks'), 'permission denied for table member_terms_ticks');
  fails := fails || pg_temp.t110_is('4 member read', pg_temp.t110_as('authenticated', u1, 'select count(*)::text from public.member_terms_ticks'), 'permission denied for table member_terms_ticks');
  checks := checks + 2;

  -- 5. Deletes: the under-18 gym delete removes the member's ticks; a deleted account takes its ticks with it.
  perform pg_temp.t110_as('anon', null, format('select public.gym_member_under18_delete(%L)::text', k1));
  fails := fails || pg_temp.t110_is('5 under-18 gym delete', (select count(*)::text from public.member_terms_ticks where member_id = m1), '0');
  fails := fails || pg_temp.t110_is('5 gym record kept', (select count(*)::text from public.gym_members where member_id = m1), '1');
  delete from auth.users where id = u1;
  fails := fails || pg_temp.t110_is('5 account gone', (select count(*)::text from public.member_terms_ticks where user_id = u1), '0');
  checks := checks + 3;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
