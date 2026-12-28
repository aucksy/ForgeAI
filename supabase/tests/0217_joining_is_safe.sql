-- Test of 0217. In the live SQL Editor it ALWAYS ends in an error, so it changes nothing. Fake addresses and names only.
-- Before 0217 it fails (02, 05, 06, 09, 14, 16). "RESULT PASS (17 checks)" = good.
create or replace function pg_temp.tjs_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end $$;
create or replace function pg_temp.tjs_from(p_ip text) returns void language sql as $$
  select set_config('request.headers', case when p_ip = '' then '' else json_build_object('cf-connecting-ip', p_ip)::text end, true) $$;
create or replace function pg_temp.tjs_join(p_code text, p_name text, p_id uuid default null) returns text language plpgsql as $$
begin perform public.member_join(p_code, p_name, null, p_id); return 'ok'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.tjs_who(p_gym uuid) returns text language sql as $$ select p_gym::text || '|' || public._caller_ip() $$;

do $t$
declare a uuid; b uuid; ca text := 'TJSAF2'; cb text := 'TJSAF3'; fails text := ''; j uuid := gen_random_uuid(); jb uuid := gen_random_uuid(); n int;
  u uuid := gen_random_uuid(); m1 jsonb; m2 jsonb; hour_ timestamptz := date_trunc('hour', now());
begin
  insert into public.gyms(name, join_code, crm_version) values ('TJS Gym', ca, 1) returning gym_id into a;
  insert into public.gyms(name, join_code, crm_version) values ('TJS Two', cb, 1) returning gym_id into b;
  perform pg_temp.tjs_from('203.0.113.9');
  fails := fails || pg_temp.tjs_is('01 first', pg_temp.tjs_join(ca, 'One', j), 'ok');
  select sum(c.n) into n from public.try_out_counts c where c.what = 'join' and c.who = pg_temp.tjs_who(a);
  fails := fails || pg_temp.tjs_is('02 counted', n::text, '1');
  fails := fails || pg_temp.tjs_is('03 same join again', pg_temp.tjs_join(ca, 'One', j), 'ok');
  select sum(c.n) into n from public.try_out_counts c where c.what = 'join' and c.who = pg_temp.tjs_who(a);
  fails := fails || pg_temp.tjs_is('04 not counted twice', n::text, '1');
  update public.try_out_counts c set n = 250 where c.what = 'join' and c.who = pg_temp.tjs_who(a);
  fails := fails || pg_temp.tjs_is('05 the 251st', pg_temp.tjs_join(ca, 'Two'), 'BUSY');
  fails := fails || pg_temp.tjs_is('11 same join in a full hour', pg_temp.tjs_join(ca, 'One', j), 'ok');
  fails := fails || pg_temp.tjs_is('10 other gym', pg_temp.tjs_join(cb, 'Five', jb), 'ok');
  perform pg_temp.tjs_from('');
  fails := fails || pg_temp.tjs_is('07 no address', pg_temp.tjs_join(ca, 'Three'), 'ok');
  perform pg_temp.tjs_from('203.0.113.10');
  fails := fails || pg_temp.tjs_is('08 other address', pg_temp.tjs_join(ca, 'Four'), 'ok');
  -- two hours, one address: 250 before the full hour, then 200 (a busy gym Wi-Fi: goes in), then the 451st
  perform pg_temp.tjs_from('203.0.113.11');
  insert into public.try_out_counts(what, who, slot, n) values ('join', pg_temp.tjs_who(a), hour_ - interval '1 hour', 250), ('join', pg_temp.tjs_who(a), hour_, 199);
  fails := fails || pg_temp.tjs_is('13 the 450th in two hours', pg_temp.tjs_join(ca, 'Six'), 'ok');
  fails := fails || pg_temp.tjs_is('14 the 451st in two hours', pg_temp.tjs_join(ca, 'Seven'), 'BUSY');
  -- our own server's shared address: more than 250 in an hour, but never the whole gym
  perform pg_temp.tjs_from('2a06:98c0:3600::103');
  insert into public.try_out_counts(what, who, slot, n) values ('join', pg_temp.tjs_who(a), hour_, 449);
  fails := fails || pg_temp.tjs_is('12 shared 450th', pg_temp.tjs_join(ca, 'Eight'), 'ok');
  fails := fails || pg_temp.tjs_is('06 shared 451st', pg_temp.tjs_join(ca, 'Nine'), 'BUSY');
  -- paused by MettleUp. A signed-in person of this gym with the name on the leaderboard was there before.
  perform pg_temp.tjs_from('203.0.113.12');
  insert into auth.users(id, instance_id, aud, role, email) values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tjs@example.invalid');
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  m1 := public.member_join(cb, 'Asha', null, gen_random_uuid());
  insert into public.gym_member_board(member_id, gym_id, show_name) values ((m1->>'memberId')::uuid, b, true)
    on conflict (gym_id, member_id) do update set show_name = true;
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = b;
  perform set_config('forgeai.hq', '', true);
  begin m2 := public.member_join(cb, 'Asha', null, gen_random_uuid()); exception when others then m2 := jsonb_build_object('memberId', sqlerrm); end;
  fails := fails || pg_temp.tjs_is('16 paused, signed in, new phone', (m2->>'memberId' = m1->>'memberId')::text || ' ' || coalesce(current_setting('forgeai.hq', true), ''), 'true ');
  perform set_config('request.jwt.claims', '', true);
  fails := fails || pg_temp.tjs_is('09 paused', pg_temp.tjs_join(cb, 'Ten'), 'SUSPENDED');
  fails := fails || pg_temp.tjs_is('15 paused, same join again', pg_temp.tjs_join(cb, 'Five', jb), 'ok');
  fails := fails || pg_temp.tjs_is('17 wrong code', pg_temp.tjs_join('ZZZZZ9', 'Nine'), 'INVALID_CODE');
  raise exception 'RESULT %', case when fails = '' then 'PASS (17 checks)' else 'FAIL:' || fails end;
end $t$;
