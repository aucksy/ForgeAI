-- A reinstall joins up with the old gym entry by itself (0151, R-914 slice 2). Runs in CI after every migration
-- (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error, so it changes
-- nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Tests first (R-914 G3): until 0151 is built the file passes with no checks.
-- The rule (docs/designs/R-914.md, "Slice 2"): an older live entry in the same gym is the same person when (a) both
-- numbers are checked and equal, or (b) both entries are linked to the same MettleUp sign-in; AND the first names
-- match; AND they are not two different list people; AND the owner did not keep the pair apart; AND (at a number
-- proof) the old install went quiet by the time the new one joined. Signed in at the join: the old entry is reused.
-- At a number proof: the old entry joins into the phone's entry. Fake numbers only (90001 51xxx); test secret.

create or replace function pg_temp.t151_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A signed proof for the test secret: v1.<purpose>.<phone>.<expires>.<nonce>.<hmac> (as tests/0068).
create or replace function pg_temp.t151_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

create or replace function pg_temp.t151_as(p_user uuid) returns void
  language sql as $$
  select set_config('request.jwt.claims',
                    case when p_user is null then '{"role":"anon"}'
                         else format('{"role":"authenticated","sub":"%s"}', p_user) end, true)::text
$$;

-- Does this member key still open the gym?
create or replace function pg_temp.t151_key_ok(p_key text) returns text
  language plpgsql as $$
begin
  perform public._member(p_key);
  return 'yes';
exception when others then
  return 'no';
end $$;

-- How many live entries with this first name the gym has.
create or replace function pg_temp.t151_live(p_gym uuid, p_first text) returns text
  language sql as $$
  select count(*)::text from public.gym_members
   where gym_id = p_gym and left_at is null and public._first_name_key(name) = lower(p_first)
$$;

do $$
declare
  g uuid; g2 uuid;
  ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); uc uuid := gen_random_uuid();
  r jsonb; r2 jsonb; k1 text; k2 text;
  m1 uuid; m2 uuid; o uuid; nw uuid; j0 timestamptz;
  fails text := ''; checks int := 0; n int; x text;
begin
  if to_regclass('public.gym_member_signins') is null then
    raise exception 'RESULT PASS (0 checks: 0151 not built yet)';
  end if;

  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');
  insert into public.gyms(name, join_code, crm_version) values ('T151 Gym', 'T151GG', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T151 Other', 'T151OT', 1) returning gym_id into g2;
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', ua, 'authenticated', 'authenticated', 't151-a-' || ua || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', ub, 'authenticated', 'authenticated', 't151-b-' || ub || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', uc, 'authenticated', 'authenticated', 't151-c-' || uc || '@example.invalid');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't151-asha', '{"fullName":"Asha Rao","phone":"+919000151001"}', 1);

  -- 1. Signed in, same first name, joins twice: the old entry is reused (same id, first join date, one bell line),
  --    the old install's key stops, and the old phone's consent rows are cleared.
  perform pg_temp.t151_as(ua);
  r := public.member_join('T151GG', 'Ravi Kumar', null, gen_random_uuid());
  m1 := (r->>'memberId')::uuid; k1 := r->>'memberKey';
  update public.gym_members set joined_at = now() - interval '10 days', last_seen = now() - interval '9 days' where member_id = m1;
  select joined_at into j0 from public.gym_members where member_id = m1;
  insert into public.gym_member_board(gym_id, member_id, show_name) values (g, m1, true);
  insert into public.member_push_tokens(token, gym_id, member_id) values ('t151-token-ravi-old-phone-0001', g, m1);
  insert into public.gym_progress_summaries(member_id, gym_id, summary) values (m1, g, '{}');
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g, m1, current_date - 9, 1, 80);
  r2 := public.member_join('T151GG', ' ravi  kumar ', null, gen_random_uuid());
  checks := checks + 1; fails := fails || pg_temp.t151_is('1same', r2->>'memberId', m1::text);
  checks := checks + 1; fails := fails || pg_temp.t151_is('1live', pg_temp.t151_live(g, 'ravi'), '1');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1joined',
    ((select joined_at from public.gym_members where member_id = m1) = j0)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1alerts',
    ((select count(*) from public.gym_alerts where gym_id = g and kind = 'member_joined') <= 1)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1oldkey', pg_temp.t151_key_ok(k1), 'no');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1newkey', pg_temp.t151_key_ok(r2->>'memberKey'), 'yes');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1shown',
    (select show_name from public.gym_member_board where member_id = m1)::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1push',
    (select count(*) from public.member_push_tokens where member_id = m1)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1summary',
    (select count(*) from public.gym_progress_summaries where member_id = m1)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1days',
    (select count(*) from public.gym_member_days where member_id = m1)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t151_is('1nolink',
    (position(ua::text in r2::text) = 0 and position(ua::text in r::text) = 0)::text, 'true');

  -- 2. The same sign-in with a different first name (a family's shared phone account): a new entry.
  r := public.member_join('T151GG', 'Sunita Kumar', null, gen_random_uuid());
  checks := checks + 1; fails := fails || pg_temp.t151_is('2new', ((r->>'memberId')::uuid <> m1)::text, 'true');
  -- 8. The same sign-in at another gym: a new entry there.
  r := public.member_join('T151OT', 'Ravi Kumar', null, gen_random_uuid());
  checks := checks + 1; fails := fails || pg_temp.t151_is('8gym', ((r->>'memberId')::uuid <> m1)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t151_is('8live', pg_temp.t151_live(g2, 'ravi'), '1');

  -- 3. Join, prove the number; reinstall signed out, join, prove it again: one entry (the phone's), first join date,
  --    the old entry left as 'merged'; its leaderboard day, desk thread and terms tick move; a same-day clash keeps
  --    the larger numbers; the new entry's bell line goes; the old phone's push code does not move.
  perform pg_temp.t151_as(null);
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone, phone_checked_at, roster_id)
    values (g, 'Asha Rao', public._hash_key('t151-asha-old'), now() - interval '20 days', now() - interval '15 days',
            '+919000151001', '+919000151001', now() - interval '20 days', 't151-asha')
    returning member_id, joined_at into o, j0;
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values
    (g, o, current_date - 16, 1, 100), (g, o, current_date - 17, 1, 60);
  insert into public.gym_talk_threads(gym_id, member_id, kind) values (g, o, 'question');
  insert into public.member_terms_ticks(member_id, version, how) values (o, '2026-11-01', 'join');
  insert into public.member_push_tokens(token, gym_id, member_id) values ('t151-token-asha-old-phone-0001', g, o);
  update public.gym_members set last_seen = now() - interval '15 days' where member_id = o;
  r := public.member_join('T151GG', 'Asha', null, gen_random_uuid());
  nw := (r->>'memberId')::uuid; k2 := r->>'memberKey';
  insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (g, nw, current_date - 16, 2, 50);
  r := public.member_claim_phone(k2, pg_temp.t151_proof('9000151001', repeat('3', 32)));
  checks := checks + 1; fails := fails || pg_temp.t151_is('3ok', r->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3live', pg_temp.t151_live(g, 'asha'), '1');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3old',
    (select left_reason || ':' || (merged_into = nw)::text || ':' || (left_at is not null)::text
       from public.gym_members where member_id = o), 'merged:true:true');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3joined',
    ((select joined_at from public.gym_members where member_id = nw) = j0)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3newkey', pg_temp.t151_key_ok(k2), 'yes');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3days',
    (select string_agg(workouts || '/' || kg, ',' order by day) from public.gym_member_days where member_id = nw), '1/60,2/100');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3thread',
    (select count(*) from public.gym_talk_threads where member_id = nw)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3tick',
    (select count(*) from public.member_terms_ticks where member_id = nw)::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3push',
    (select count(*) from public.member_push_tokens where member_id = nw)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3bell',
    (select count(*) from public.gym_alerts where tag = 'joined:' || nw)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t151_is('3oldnum',
    (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = o), 'none');

  -- 4. Dad and son: the same checked number, different first names: two entries.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at)
    values (g, 'Ramesh Shah', public._hash_key('t151-ramesh'), now() - interval '9 days', now() - interval '8 days', '+919000151002', now() - interval '9 days');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Rohan Shah', public._hash_key('t151-rohan')) returning member_id into m2;
  update public.gym_members set checkin_phone = '+919000151002', phone_checked_at = now() where member_id = m2;
  checks := checks + 1; fails := fails || pg_temp.t151_is('4ramesh', pg_temp.t151_live(g, 'ramesh'), '1');
  checks := checks + 1; fails := fails || pg_temp.t151_is('4rohan', pg_temp.t151_live(g, 'rohan'), '1');

  -- 5. A typed number only (never proof), same name: two entries.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, phone, checkin_phone)
    values (g, 'Meera Das', public._hash_key('t151-meera-old'), now() - interval '9 days', now() - interval '8 days', '+919000151003', '+919000151003');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Meera Das', public._hash_key('t151-meera-new')) returning member_id into m2;
  update public.gym_members set checkin_phone = '+919000151003', phone_checked_at = now() where member_id = m2;
  checks := checks + 1; fails := fails || pg_temp.t151_is('5typed', pg_temp.t151_live(g, 'meera'), '2');

  -- 6. The owner kept the pair apart ("Keep both"): the proof does not join them.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at)
    values (g, 'Vikas Jain', public._hash_key('t151-vikas-old'), now() - interval '9 days', now() - interval '8 days', '+919000151004', now() - interval '9 days')
    returning member_id into o;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Vikas Jain', public._hash_key('t151-vikas-new')) returning member_id into m2;
  insert into public.gym_member_not_twins(gym_id, older_id, newer_id) values (g, o, m2);
  update public.gym_members set checkin_phone = '+919000151004', phone_checked_at = now() where member_id = m2;
  checks := checks + 1; fails := fails || pg_temp.t151_is('6kept', pg_temp.t151_live(g, 'vikas'), '2');

  -- 7. Two different list people with one number and one first name: two entries.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at, roster_id)
    values (g, 'Pooja Rao', public._hash_key('t151-pooja-old'), now() - interval '9 days', now() - interval '8 days', '+919000151005', now() - interval '9 days', 't151-pooja-1');
  insert into public.gym_members(gym_id, name, key_hash, roster_id) values (g, 'Pooja Rao', public._hash_key('t151-pooja-new'), 't151-pooja-2') returning member_id into m2;
  update public.gym_members set checkin_phone = '+919000151005', phone_checked_at = now() where member_id = m2;
  checks := checks + 1; fails := fails || pg_temp.t151_is('7people', pg_temp.t151_live(g, 'pooja'), '2');

  -- 12. The old install is still in use (opened the app after the new one joined): two phones, two entries.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at)
    values (g, 'Kiran Pal', public._hash_key('t151-kiran-old'), now() - interval '9 days', now(), '+919000151006', now() - interval '9 days');
  insert into public.gym_members(gym_id, name, key_hash, joined_at) values (g, 'Kiran Pal', public._hash_key('t151-kiran-new'), now() - interval '3 days') returning member_id into m2;
  update public.gym_members set checkin_phone = '+919000151006', phone_checked_at = now() where member_id = m2;
  checks := checks + 1; fails := fails || pg_temp.t151_is('12inuse', pg_temp.t151_live(g, 'kiran'), '2');

  -- 10. Signed in only at the proof: the sign-in is linked then, and a later signed-in reinstall reuses the entry.
  perform pg_temp.t151_as(null);
  r := public.member_join('T151GG', 'Neha Gupta', null, gen_random_uuid());
  m2 := (r->>'memberId')::uuid;
  checks := checks + 1; fails := fails || pg_temp.t151_is('10nolink',
    (select count(*) from public.gym_member_signins where member_id = m2)::text, '0');
  perform pg_temp.t151_as(ub);
  update public.gym_members set checkin_phone = '+919000151007', phone_checked_at = now() where member_id = m2;
  checks := checks + 1; fails := fails || pg_temp.t151_is('10link',
    (select count(*) from public.gym_member_signins where member_id = m2 and user_id = ub)::text, '1');
  r := public.member_join('T151GG', 'Neha', null, gen_random_uuid());
  checks := checks + 1; fails := fails || pg_temp.t151_is('10reuse', r->>'memberId', m2::text);

  -- 11. The front desk link (R-950 _r950_link) joins up the same way.
  perform pg_temp.t151_as(null);
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at)
    values (g, 'Arjun Rai', public._hash_key('t151-arjun-old'), now() - interval '6 days', now() - interval '5 days', '+919000151008', now() - interval '6 days');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Arjun Rai', public._hash_key('t151-arjun-new')) returning member_id into m2;
  perform public._r950_link(m2, g, '9000151008');
  checks := checks + 1; fails := fails || pg_temp.t151_is('11desk', pg_temp.t151_live(g, 'arjun'), '1');

  -- 9. The link is never readable from outside, goes when the entry leaves, and goes with the MettleUp account.
  checks := checks + 1; fails := fails || pg_temp.t151_is('9private',
    (has_table_privilege('anon', 'public.gym_member_signins', 'select')
     or has_table_privilege('authenticated', 'public.gym_member_signins', 'select'))::text, 'false');
  perform public.member_leave(r->>'memberKey');
  checks := checks + 1; fails := fails || pg_temp.t151_is('9leave',
    (select count(*) from public.gym_member_signins where member_id = (r->>'memberId')::uuid)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t151_is('9leftnolink',
    (select count(*) from public.gym_member_signins s join public.gym_members m on m.member_id = s.member_id
      where m.left_at is not null)::text, '0');
  delete from auth.users where id = ua;
  checks := checks + 1; fails := fails || pg_temp.t151_is('9account',
    (select count(*) from public.gym_member_signins where user_id = ua)::text, '0');

  -- 13. The under-18 delete by the member's key also clears the link and the rows left on entries joined into it.
  perform pg_temp.t151_as(uc);
  r := public.member_join('T151GG', 'Tara Singh', null, gen_random_uuid());
  m2 := (r->>'memberId')::uuid;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, left_at, left_reason, merged_into)
    values (g, 'Tara Singh', public._hash_key('t151-tara-old'), now() - interval '9 days', now(), 'merged', m2)
    returning member_id into o;
  insert into public.member_terms_ticks(member_id, version, how) values (o, '2026-11-01', 'join');
  perform public.gym_member_under18_delete(r->>'memberKey');
  checks := checks + 1; fails := fails || pg_temp.t151_is('13link',
    (select count(*) from public.gym_member_signins where member_id = m2)::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t151_is('13merged',
    (select count(*) from public.member_terms_ticks where member_id = o)::text, '0');

  perform set_config('request.jwt.claims', '', true);
  if fails = '' then
    raise exception 'RESULT PASS (% checks)', checks;
  end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
