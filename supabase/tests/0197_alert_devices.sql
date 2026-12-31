-- How many phones and computers of the gym get alerts (0197). Runs in CI after every migration (scripts/ci/db_checks.sh);
-- can also be pasted into the live SQL Editor. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- One transaction, so now() stands still: last_seen_at is set by hand. Made-up people only.

create or replace function pg_temp.t197_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- "devices/mine" as this sign-in reads them.
create or replace function pg_temp.t197_counts(p_key text) returns text
  language sql as $$
  select coalesce(r->>'devices', 'none') || '/' || coalesce(r->>'mine', 'none')
    from public.owner_alert_settings(p_key) r
$$;

do $$
declare
  gid uuid; gb uuid; sper uuid; sdesk uuid; strain uuid;
  ko text := 't197-owner-key'; kb text := 't197-other-key';
  kper text := 't197-person-owner-key'; kper2 text := 't197-person-owner-key-2';
  kdesk text := 't197-desk-key'; ktrain text := 't197-trainer-key';
  ep text := 'https://fcm.googleapis.com/fcm/send/t197-browser-';
  pk text := repeat('B', 87); au text := repeat('A', 22);
  fails text := ''; checks int := 0; r jsonb;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T197 Gym', 'T97GYA', 1) returning gym_id into gid;
  insert into public.gyms(name, join_code, crm_version) values ('T197 Other', 'T97GYB', 1) returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (gid, public._hash_key(ko)), (gb, public._hash_key(kb));
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Asha', '9876519701', 'owner') returning staff_id into sper;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Ravi', '9876519702', 'staff') returning staff_id into sdesk;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Trainer Tara', '9876519703', 'staff') returning staff_id into strain;
  insert into public.gym_sessions(staff_id, key_hash) values
    (sper, public._hash_key(kper)), (sper, public._hash_key(kper2)), (sdesk, public._hash_key(kdesk)), (strain, public._hash_key(ktrain));

  -- 1. Nobody turned alerts on: 0. The other fields are as before.
  checks := checks + 1; fails := fails || pg_temp.t197_is('1none', pg_temp.t197_counts(kper), '0/0');
  checks := checks + 1; fails := fails || pg_temp.t197_is('1shape', (public.owner_alert_settings(kdesk) - 'devices' - 'mine' - 'stopped')::text,
    '{"ok": true, "mode": "daily", "minute": 660, "canEdit": false, "weekday": 1}');

  -- 2. Another gym's browser is not counted here; it counts there.
  perform public.owner_save_web_push(kb, ep || 'other01', pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197_is('2other', pg_temp.t197_counts(kper) || ' ' || pg_temp.t197_counts(kb), '0/0 1/1');

  -- 3. Only a trainer's browser: the gym has one, the owner has none of his own.
  perform public.owner_save_web_push(ktrain, ep || 'train01', pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197_is('3trainer',
    pg_temp.t197_counts(kper) || ' ' || pg_temp.t197_counts(ktrain) || ' ' || pg_temp.t197_counts(ko), '1/0 1/1 1/0');
  perform public.owner_clear_web_push(ktrain, ep || 'train01');
  checks := checks + 1; fails := fails || pg_temp.t197_is('3off', pg_temp.t197_counts(kper), '0/0');

  -- 4. The old owner key (no person) has its own browser, which is not the owner-person's.
  perform public.owner_save_web_push(ko, ep || 'owner01', pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197_is('4ownerkey', pg_temp.t197_counts(ko) || ' ' || pg_temp.t197_counts(kper), '1/1 1/0');

  -- 5. The front desk's browser too: 2. The desk reads the number as the owner does.
  perform public.owner_save_web_push(kdesk, ep || 'desk001', pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197_is('5desk', pg_temp.t197_counts(kdesk) || ' ' || pg_temp.t197_counts(ko), '2/1 2/1');

  -- 6. The desk's sign-in ended (signed out from another device): its browser gets nothing, so it is not counted.
  update public.gym_sessions set ended_at = now() where key_hash = public._hash_key(kdesk);
  checks := checks + 1; fails := fails || pg_temp.t197_is('6ended', pg_temp.t197_counts(ko), '1/1');
  update public.gym_sessions set ended_at = null where key_hash = public._hash_key(kdesk);
  checks := checks + 1; fails := fails || pg_temp.t197_is('6again', pg_temp.t197_counts(ko), '2/1');

  -- 7. A removed person's browser is not counted.
  update public.gym_staff set removed_at = now() where staff_id = sdesk;
  checks := checks + 1; fails := fails || pg_temp.t197_is('7removed', pg_temp.t197_counts(ko), '1/1');

  -- 8. One person with two browsers: both are his, on both.
  perform public.owner_save_web_push(kper, ep || 'person1', pk, au);
  perform public.owner_save_web_push(kper2, ep || 'person2', pk, au);
  checks := checks + 1; fails := fails || pg_temp.t197_is('8two', pg_temp.t197_counts(kper) || ' ' || pg_temp.t197_counts(kper2), '3/2 3/2');

  -- 9. One of the two was last used 31 days ago: it still gets alerts (devices), but it is not one he uses (mine).
  update public.gym_sessions set last_seen_at = now() - interval '31 days' where key_hash = public._hash_key(kper2);
  checks := checks + 1; fails := fails || pg_temp.t197_is('9old', pg_temp.t197_counts(kper), '3/1');
  update public.gym_sessions set last_seen_at = now() - interval '29 days' where key_hash = public._hash_key(kper2);
  checks := checks + 1; fails := fails || pg_temp.t197_is('9young', pg_temp.t197_counts(kper), '3/2');

  -- 10. Saving the choice gives the numbers back too, and the numbers are numbers.
  r := public.owner_save_alert_settings(kper, 'weekly', 1200, 5);
  checks := checks + 1; fails := fails || pg_temp.t197_is('10saved',
    concat_ws(' ', r->>'mode', r->>'minute', r->>'weekday', r->>'devices', r->>'mine', jsonb_typeof(r->'devices'), jsonb_typeof(r->'mine')),
    'weekly 1200 5 3 2 number number');

  -- 11. Who may call it: as before.
  checks := checks + 1; fails := fails || pg_temp.t197_is('11rights',
    has_function_privilege('anon', 'public.owner_alert_settings(text)', 'execute')::text
    || has_function_privilege('authenticated', 'public.owner_alert_settings(text)', 'execute')::text, 'truetrue');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
