-- R-1375 (audit B-29): each action of a person at HQ leaves one line in HQ's log, and the line holds no full number and no
-- code. Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the SQL Editor of a test
-- database. It ALWAYS ends in an error, so it changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came".
--   1 to 6  the lines of a pause, a new gym, a new owner code, a sign-out everywhere, and support access.
--   7       the rules of the sign-in history: the last 4 digits only, one sign-out for each device, no line for the app.
--   8       THE GUARD: a function that takes p_actor (a person at HQ) and does not write the log fails here by its name.

create or replace function pg_temp.lr_try(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.lr_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The newest line of one action on one gym: who | reason | detail.
create or replace function pg_temp.lr_line(p_gym uuid, p_action text) returns text
  language sql as $$
  select actor || '|' || coalesce(reason, '-') || '|' || detail::text
    from public.hq_audit where gym_id = p_gym and action = p_action order by audit_id desc limit 1
$$;

create or replace function pg_temp.lr_count(p_gym uuid, p_action text) returns text
  language sql as $$ select count(*)::text from public.hq_audit where gym_id = p_gym and action = p_action $$;

do $$
declare
  g uuid; g2 uuid; s_o uuid; s_d uuid; r jsonb; t text; mark bigint; code text;
  ko text := 'tlr-owner'; kd text := 'tlr-desk'; hq text := 'owner@example.com';
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.gyms(name, join_code, crm_version) values ('TLR Gym', 'TLRGYM', 1) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner L', '9876529101', 'owner') returning staff_id into s_o;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk L', '9876529102', 'staff') returning staff_id into s_d;
  insert into public.gym_sessions(staff_id, key_hash) values (s_o, public._hash_key(ko)), (s_d, public._hash_key(kd));

  -- 1. A pause: who, why, from and to. A refused pause and "back to trial" change nothing and write nothing.
  perform public.hq_set_gym_status(hq, g, 'active', null);
  fails := fails || pg_temp.lr_is('1 no reason', pg_temp.lr_try(format('select public.hq_set_gym_status(%L, %L, %L, %L)', hq, g, 'suspended', ' ')), 'NEED_REASON');
  fails := fails || pg_temp.lr_is('1 still active', (select status from public.gyms where gym_id = g), 'active');
  fails := fails || pg_temp.lr_is('1 no line yet', pg_temp.lr_count(g, 'suspend_gym'), '0');
  fails := fails || pg_temp.lr_is('1 back to trial', pg_temp.lr_try(format('select public.hq_set_gym_status(%L, %L, %L, %L)', hq, g, 'trial', 'A good reason')), 'INVALID');
  perform public.hq_set_gym_status(hq, g, 'suspended', 'Unpaid for 3 months');
  fails := fails || pg_temp.lr_is('1 line', pg_temp.lr_line(g, 'suspend_gym'), hq || '|Unpaid for 3 months|{"to": "suspended", "from": "active"}');
  perform public.hq_set_gym_status(hq, g, 'active', null);
  checks := checks + 5;

  -- 2. A new gym: the last 4 digits of the owner's number, never the number and never the code.
  r := public.hq_create_gym(hq, 'TLR Lead Gym', 'Lead L', '+91 98765 29103', 'lead-9');
  g2 := (r->>'gymId')::uuid;
  t := pg_temp.lr_line(g2, 'create_gym');
  fails := fails || pg_temp.lr_is('2 line', t, hq || '|-|{"lead": "lead-9", "ownerPhoneEnds": "9103"}');
  fails := fails || pg_temp.lr_is('2 one line', pg_temp.lr_count(g2, 'create_gym'), '1');
  checks := checks + 2;

  -- 3. A new code for the owner: how HQ knew it was the owner, the last 4 digits, never the code.
  r := public.hq_reset_owner_signin(hq, g, null, true);
  t := pg_temp.lr_line(g, 'reset_owner_signin');
  fails := fails || pg_temp.lr_is('3 who and why', split_part(t, '|', 1) || '|' || split_part(t, '|', 2), hq || '|called the saved number and the owner confirmed');
  fails := fails || pg_temp.lr_is('3 last 4', (split_part(t, '|', 3)::jsonb)->>'ownerPhoneEnds', '9101');
  fails := fails || pg_temp.lr_is('3 no number, no code', (position('9876529101' in t) + position(r->>'code' in t))::text, '0');
  checks := checks + 3;

  -- 4. Signed out everywhere: the reason and how many devices. No reason, no line.
  fails := fails || pg_temp.lr_is('4 no reason', pg_temp.lr_try(format('select public.hq_sign_out_gym(%L, %L, %L)', hq, g, '')), 'NEED_REASON');
  fails := fails || pg_temp.lr_is('4 no line yet', pg_temp.lr_count(g, 'sign_out_gym'), '0');
  r := public.hq_sign_out_gym(hq, g, 'The owner lost a phone');
  t := pg_temp.lr_line(g, 'sign_out_gym');
  fails := fails || pg_temp.lr_is('4 who and why', split_part(t, '|', 1) || '|' || split_part(t, '|', 2), hq || '|The owner lost a phone');
  fails := fails || pg_temp.lr_is('4 devices', (split_part(t, '|', 3)::jsonb)->>'devices', r->>'devices');
  checks := checks + 4;

  -- 5. Support access: each look says how many rows went out (200 at most, newest first), and the end has its own line.
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at)
    select g, 'visit', 'tlr-v' || i, jsonb_build_object('n', i), 1, now() - make_interval(mins => i) from generate_series(1, 205) i;
  perform public.hq_open_emergency(hq, g, 'locked_out', 'The owner lost the phone and asked by call', 15);
  r := public.hq_gym_records(hq, g, 'visit');
  fails := fails || pg_temp.lr_is('5 200 rows', jsonb_array_length(r->'rows')::text, '200');
  fails := fails || pg_temp.lr_is('5 newest first', (r->'rows'->0->>'id') || ',' || (r->'rows'->199->>'id'), 'tlr-v1,tlr-v200');
  fails := fails || pg_temp.lr_is('5 the line counts them', (select (detail->>'kind') || ' ' || (detail->>'rows') || ' ' || (detail->>'offset')
    from public.hq_audit where gym_id = g and action = 'support_view' order by audit_id desc limit 1), 'visit 200 0');
  r := public.hq_gym_records(hq, g, 'visit', 200);
  fails := fails || pg_temp.lr_is('5 the rest', (select (detail->>'rows') || ' ' || (detail->>'offset')
    from public.hq_audit where gym_id = g and action = 'support_view' order by audit_id desc limit 1), '5 200');
  -- While the window is open HQ reads names in the sign-in history. After it, times only.
  fails := fails || pg_temp.lr_is('5 names while open', (position('Desk L' in public.hq_access_log(hq, g, null)::text) > 0)::text, 'true');
  perform public.hq_end_access(hq, g);
  fails := fails || pg_temp.lr_is('5 end', pg_temp.lr_line(g, 'support_close'), hq || '|-|{"closed": 1}');
  fails := fails || pg_temp.lr_is('5 no names after', (position('Desk L' in public.hq_access_log(hq, g, null)::text) > 0)::text, 'false');
  checks := checks + 7;

  -- 6. No line of this test holds a full mobile number.
  fails := fails || pg_temp.lr_is('6 no full number', (select count(*) from public.hq_audit
    where gym_id in (g, g2) and (detail::text || coalesce(reason, '')) ~ '98765291[0-9]{2}')::text, '0');
  checks := checks + 1;

  -- 7. The sign-in history. A number that nobody has: the last 4 digits only.
  select coalesce(max(log_id), 0) into mark from public.gym_access_log;
  perform pg_temp.lr_try('select public.staff_sign_in(''9876529199'', ''123456'', null)');
  fails := fails || pg_temp.lr_is('7 last 4', (select string_agg(person || '/' || action, ',') from public.gym_access_log where log_id > mark), 'mobile ending 9199/sign_in_failed');
  -- A long device name is cut to 80 letters. A person who is removed is signed out on each device that was open.
  insert into public.gym_sessions(staff_id, key_hash, device) values
    (s_o, public._hash_key('tlr-owner-2'), null), (s_d, public._hash_key('tlr-desk-2'), repeat('x', 200)), (s_d, public._hash_key('tlr-desk-3'), 'desk pc');
  fails := fails || pg_temp.lr_is('7 device', (select max(length(device))::text from public.gym_access_log where log_id > mark and staff_id = s_d), '80');
  perform public.owner_remove_person('tlr-owner-2', s_d);
  fails := fails || pg_temp.lr_is('7 one sign-out for each device', (select count(*)::text from public.gym_access_log
    where log_id > mark and staff_id = s_d and action = 'sign_out'), '2');
  -- A save by a member's app has no person of the gym behind it: no line. A save by the desk has one.
  perform set_config('forgeai.actor_name', '', true);
  update public.gyms set crm_version = crm_version + 1 where gym_id = g;
  fails := fails || pg_temp.lr_is('7 app save', (select count(*)::text from public.gym_access_log where log_id > mark and action = 'push'), '0');
  fails := fails || pg_temp.lr_is('7 closed table', (select string_agg(who || ' ' || what, ',') from unnest(array['anon', 'authenticated']) who,
    unnest(array['select', 'insert', 'update', 'delete']) what where has_table_privilege(who, 'public.gym_access_log', what)), null);
  checks := checks + 5;

  -- 8. THE GUARD. These read totals or the gym's own page and open no member and no message, so they write no line.
  select string_agg(p.proname, ',' order by p.proname) into t
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and left(p.proname, 3) = 'hq_' and 'p_actor' = any(p.proargnames)
     and regexp_replace(p.prosrc, '--[^\n]*', '', 'g') !~ '_hq_log\s*\(|into\s+public\.hq_audit'
     and p.proname not in ('hq_ai_wallet', 'hq_billing_checks_waiting', 'hq_mettleup_payments_waiting', 'hq_web_page');
  fails := fails || pg_temp.lr_is('8 writes no line', t, null);
  -- The guard sees a function that forgets the line, and one whose line is only a comment.
  create function public.hq_tlr_forgot(p_actor text) returns void language sql as 'select 1';
  create function public.hq_tlr_switched_off(p_actor text) returns void language sql as E'-- perform public._hq_log(p_actor)\nselect 1';
  select string_agg(p.proname, ',' order by p.proname) into t
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and left(p.proname, 3) = 'hq_' and 'p_actor' = any(p.proargnames)
     and regexp_replace(p.prosrc, '--[^\n]*', '', 'g') !~ '_hq_log\s*\(|into\s+public\.hq_audit' and p.proname like 'hq\_tlr%';
  fails := fails || pg_temp.lr_is('8 the guard sees it', t, 'hq_tlr_forgot,hq_tlr_switched_off');
  checks := checks + 2;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
