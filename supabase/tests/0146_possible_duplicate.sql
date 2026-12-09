-- "Possible duplicate" app members: remove the older one, or keep both (0146, R-914 slice 1). Runs in CI after every
-- migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error, so it
-- changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Tests first (R-914 G3): until 0146 is built the file passes with no checks.
-- The rule (docs/designs/R-914.md, "G2 round 1 and slice 1"): the owner may remove an OLDER app entry only when a
-- later entry in the same gym has the same written name, the older one went quiet no later than 1 day after the newer
-- one joined and has not opened the app for 3 days, and they are not proven different (two different numbers the
-- panel shows, two different list people, or a list person's "Not the same person" mark). Remove = the member
-- leaving (nothing moves to the newer entry). Keep both is saved for the PAIR. Fake numbers only (90001 46xxx).

create or replace function pg_temp.t146_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The refusal code of one call, or 'ok'.
create or replace function pg_temp.t146_try(p_key text, p_older uuid, p_newer uuid, p_action text) returns text
  language plpgsql as $$
begin
  perform public.owner_app_member_twin(p_key, p_older, p_newer, p_action);
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  g uuid; g2 uuid; s_owner uuid; s_desk uuid;
  ko text := 't146-owner-key'; kd text := 't146-desk-session'; ko2 text := 't146-other-owner';
  a_old uuid; a_new uuid; b_old uuid; b_new uuid; c_old uuid; c_new uuid; d_old uuid; d_new uuid;
  e_old uuid; e_new uuid; f_old uuid; h_old uuid; h_new uuid; p_old uuid; p_new uuid; q_old uuid; q_new uuid;
  t3_a uuid; t3_b uuid; t3_c uuid; old_hash bytea;
  fails text := ''; checks int := 0; n int; x text;
begin
  if to_regprocedure('public.owner_app_member_twin(text,uuid,uuid,text)') is null then
    raise exception 'RESULT PASS (0 checks: 0146 not built yet)';
  end if;

  insert into public.gyms(name, join_code) values ('T146 Gym', 'T146GG') returning gym_id into g;
  insert into public.gyms(name, join_code) values ('T146 Other', 'T146OT') returning gym_id into g2;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key(ko)), (g2, public._hash_key(ko2));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner Om', '9000146901', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk Ramesh', '9000146902', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_desk, public._hash_key(kd));

  -- A: the owner's case. The old install went quiet, the new one joined minutes later; 7 days ago.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Ravi Kumar', public._hash_key('t146-a-old'), now() - interval '8 days', now() - interval '7 days 1 hour')
    returning member_id, key_hash into a_old, old_hash;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, ' ravi   KUMAR ', public._hash_key('t146-a-new'), now() - interval '7 days', now()) returning member_id into a_new;
  -- B: the older one opened the app yesterday.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Sita Rao', public._hash_key('t146-b-old'), now() - interval '8 days', now() - interval '1 day') returning member_id into b_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Sita Rao', public._hash_key('t146-b-new'), now() - interval '7 days', now()) returning member_id into b_new;
  -- C: two proven numbers that differ (two people).
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at)
    values (g, 'Amit Shah', public._hash_key('t146-c-old'), now() - interval '9 days', now() - interval '8 days', '+919000146001', now() - interval '9 days')
    returning member_id into c_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, checkin_phone, phone_checked_at)
    values (g, 'Amit Shah', public._hash_key('t146-c-new'), now() - interval '8 days', now(), '+919000146002', now())
    returning member_id into c_new;
  -- D: two different list people.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't146-neha-1', '{"fullName":"Neha Jain","phone":"+919000146011"}', 1),
    (g, 'member', 't146-neha-2', '{"fullName":"Neha Jain","phone":"+919000146012"}', 1);
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, roster_id)
    values (g, 'Neha Jain', public._hash_key('t146-d-old'), now() - interval '9 days', now() - interval '8 days', 't146-neha-1') returning member_id into d_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen, roster_id)
    values (g, 'Neha Jain', public._hash_key('t146-d-new'), now() - interval '8 days', now(), 't146-neha-2') returning member_id into d_new;
  -- E: different names.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Kiran', public._hash_key('t146-e-old'), now() - interval '8 days', now() - interval '7 days') returning member_id into e_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Karan', public._hash_key('t146-e-new'), now() - interval '7 days', now()) returning member_id into e_new;
  -- F: another gym's member.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g2, 'Ravi Kumar', public._hash_key('t146-f-old'), now() - interval '8 days', now() - interval '7 days') returning member_id into f_old;
  -- H: keep both.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Mohan Lal', public._hash_key('t146-h-old'), now() - interval '10 days', now() - interval '9 days') returning member_id into h_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Mohan Lal', public._hash_key('t146-h-new'), now() - interval '9 days', now()) returning member_id into h_new;
  -- P: the older one kept using the app for days after the newer one joined (two phones, or two people).
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Om Prakash', public._hash_key('t146-p-old'), now() - interval '20 days', now() - interval '5 days') returning member_id into p_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Om Prakash', public._hash_key('t146-p-new'), now() - interval '15 days', now()) returning member_id into p_new;
  -- Q: the desk marked the older one's list person "Not the same person" for the newer entry.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Lata Devi', public._hash_key('t146-q-old'), now() - interval '9 days', now() - interval '8 days') returning member_id into q_old;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Lata Devi', public._hash_key('t146-q-new'), now() - interval '8 days', now()) returning member_id into q_new;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't146-lata', jsonb_build_object('fullName', 'Lata Devi', 'phone', '+919000146021',
       'appMemberId', q_old::text, 'notSameAppMembers', jsonb_build_array(q_new::text)), 1);
  -- Three with one name: each older one pairs with the newest.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Tara Singh', public._hash_key('t146-t-a'), now() - interval '12 days', now() - interval '11 days') returning member_id into t3_a;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Tara Singh', public._hash_key('t146-t-b'), now() - interval '11 days', now() - interval '10 days') returning member_id into t3_b;
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Tara Singh', public._hash_key('t146-t-c'), now() - interval '10 days', now()) returning member_id into t3_c;

  -- 1. Who: only the owner. The front desk and a bad key are refused; nothing changes.
  checks := checks + 1; fails := fails || pg_temp.t146_is('1desk', pg_temp.t146_try(kd, a_old, a_new, 'remove'), 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t146_is('1badkey', pg_temp.t146_try('t146-nobody', a_old, a_new, 'remove'), 'BAD_KEY');
  checks := checks + 1; fails := fails || pg_temp.t146_is('1still', (select (left_at is null)::text from public.gym_members where member_id = a_old), 'true');

  -- 2. The owner's case: removed as if the member left; the newer one stays; the list shows Ravi once.
  checks := checks + 1; fails := fails || pg_temp.t146_is('2remove', pg_temp.t146_try(ko, a_old, a_new, 'remove'), 'ok');
  select count(*) into n from public.gym_members where member_id = a_old and left_at is not null and phone is null
     and checkin_phone is null and key_hash <> old_hash;
  checks := checks + 1; fails := fails || pg_temp.t146_is('2left', n::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t146_is('2newer', (select (left_at is null)::text from public.gym_members where member_id = a_new), 'true');
  select count(*) into n from public.owner_app_members(ko) am where lower(btrim(am.name)) like 'ravi%';
  checks := checks + 1; fails := fails || pg_temp.t146_is('2once', n::text, '1');
  -- the old install's key no longer opens anything
  checks := checks + 1; fails := fails || pg_temp.t146_is('2key', (select count(*)::text from public.gym_members where key_hash = public._hash_key('t146-a-old')), '0');
  -- again: already gone
  checks := checks + 1; fails := fails || pg_temp.t146_is('2again', pg_temp.t146_try(ko, a_old, a_new, 'remove'), 'GONE');

  -- 3. Refusals, each with nothing changed.
  checks := checks + 1; fails := fails || pg_temp.t146_is('3quiet', pg_temp.t146_try(ko, b_old, b_new, 'remove'), 'NOT_QUIET');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3numbers', pg_temp.t146_try(ko, c_old, c_new, 'remove'), 'DIFFERENT');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3people', pg_temp.t146_try(ko, d_old, d_new, 'remove'), 'DIFFERENT');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3notsame', pg_temp.t146_try(ko, q_old, q_new, 'remove'), 'DIFFERENT');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3names', pg_temp.t146_try(ko, e_old, e_new, 'remove'), 'NOT_A_REPEAT');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3order', pg_temp.t146_try(ko, a_new, b_new, 'remove'), 'NOT_A_REPEAT');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3swapped', pg_temp.t146_try(ko, h_new, h_old, 'remove'), 'NOT_A_REPEAT');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3othergym', pg_temp.t146_try(ko, f_old, a_new, 'remove'), 'NOT_FOUND');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3stillused', pg_temp.t146_try(ko, p_old, p_new, 'remove'), 'NOT_QUIET');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3action', pg_temp.t146_try(ko, h_old, h_new, 'merge'), 'INVALID');
  checks := checks + 1; fails := fails || pg_temp.t146_is('3same', pg_temp.t146_try(ko, h_old, h_old, 'remove'), 'INVALID');
  select count(*) into n from public.gym_members where member_id in (b_old, c_old, d_old, q_old, e_old, f_old, p_old) and left_at is null;
  checks := checks + 1; fails := fails || pg_temp.t146_is('3unchanged', n::text, '7');

  -- 4. Keep both: saved for the pair, shown on the older row, said twice is fine; the desk cannot.
  checks := checks + 1; fails := fails || pg_temp.t146_is('4desk', pg_temp.t146_try(kd, h_old, h_new, 'keep'), 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t146_is('4keep', pg_temp.t146_try(ko, h_old, h_new, 'keep'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t146_is('4twice', pg_temp.t146_try(ko, h_old, h_new, 'keep'), 'ok');
  select array_to_string(am.not_twin_of, ',') into x from public.owner_app_members(ko) am where am.member_id = h_old;
  checks := checks + 1; fails := fails || pg_temp.t146_is('4shown', x, h_new::text);
  select array_to_string(am.not_twin_of, ',') into x from public.owner_app_members(ko) am where am.member_id = h_new;
  checks := checks + 1; fails := fails || pg_temp.t146_is('4newerempty', x, '');
  checks := checks + 1; fails := fails || pg_temp.t146_is('4bothlive',
    (select count(*)::text from public.gym_members where member_id in (h_old, h_new) and left_at is null), '2');

  -- 5. Three with one name: the oldest pairs with the newest and goes; the middle one too.
  checks := checks + 1; fails := fails || pg_temp.t146_is('5oldest', pg_temp.t146_try(ko, t3_a, t3_c, 'remove'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t146_is('5middle', pg_temp.t146_try(ko, t3_b, t3_c, 'remove'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t146_is('5newest',
    (select (left_at is null)::text from public.gym_members where member_id = t3_c), 'true');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
