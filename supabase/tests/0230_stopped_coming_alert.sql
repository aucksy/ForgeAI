\set cases `cat supabase/tests/stopped-coming-cases.json`
-- F658 test (0230): the daily alert "a member stopped coming". Runs in CI after every migration (scripts/ci/db_checks.sh).
-- The first line reads the made-up gyms with the answer of the admin app's own rule (apps/dashboard/test/crm/stoppedCases.ts
-- makes that file; stoppedCases.test.ts holds it equal to the rule). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
create temp table t230_cases(j jsonb);
insert into t230_cases select x from jsonb_array_elements(:'cases'::jsonb) as x;

create or replace function pg_temp.t230_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- 10:00 (or another time) in India on a day.
create or replace function pg_temp.t230_at(p_day date, p_time text default '10:00') returns timestamptz
  language sql as $$ select (p_day + p_time::time) at time zone 'Asia/Kolkata' $$;

create or replace function pg_temp.t230_visits(p_gym uuid, p_member text, p_from date, p_to date, p_step int default 1) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version)
  select p_gym, 'visit', p_member || '-' || k, jsonb_build_object('memberId', p_member, 'visitedOn', to_char(p_to - k * p_step, 'YYYY-MM-DD')), 1
    from generate_series(0, (p_to - p_from) / p_step) as k
  on conflict do nothing
$$;

create or replace function pg_temp.t230_member(p_gym uuid, p_member text, p_day date) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'member', p_member, jsonb_build_object('fullName', p_member, 'joinedOn', to_char(p_day - 100, 'YYYY-MM-DD')), 1),
    (p_gym, 'membership', p_member || '-p', jsonb_build_object('memberId', p_member, 'planId', 'pl', 'startsOn', to_char(p_day - 100, 'YYYY-MM-DD'),
       'endsOn', to_char(p_day + 200, 'YYYY-MM-DD'), 'cancelled', false), 1)
$$;

-- A gym with one member who comes each day, and Asha who came each 3 days and was last seen 10 days before p_day.
create or replace function pg_temp.t230_gym(p_code text, p_day date) returns uuid
  language plpgsql as $$
declare g uuid;
begin
  insert into public.gyms(name, join_code) values ('T230 ' || p_code, p_code) returning gym_id into g;
  perform pg_temp.t230_member(g, 'reg', p_day);
  perform pg_temp.t230_visits(g, 'reg', p_day - 70, p_day + 40);
  perform pg_temp.t230_member(g, 'asha', p_day);
  perform pg_temp.t230_visits(g, 'asha', p_day - 40, p_day - 10, 3);
  return g;
end $$;

-- The alerts of this kind of a gym: "n line".
create or replace function pg_temp.t230_line(p_gym uuid) returns text
  language sql as $$
  select count(*) || ' ' || coalesce(max(split_part(line, ' your', 1)), '') from public.gym_alerts where gym_id = p_gym and kind = 'stopped_coming'
$$;

create or replace function pg_temp.t230_stop() returns trigger
  language plpgsql as $$
begin
  if new.kind = 'stopped_coming' and new.gym_id::text = current_setting('t230.stop', true) then
    if current_setting('t230.how', true) = 'cancel' then raise exception 'T230 TIME' using errcode = '57014'; end if;
    raise exception 'T230 STOP';
  end if;
  return new;
end $$;

-- The job at 10:00 on each day: "0001" = an alert on the 4th day.
create or replace function pg_temp.t230_days(p_from date, p_to date) returns text
  language plpgsql as $$
declare v text := '';
begin
  for k in 0 .. p_to - p_from loop v := v || public.stopped_alerts_run(pg_temp.t230_at(p_from + k)); end loop;
  update public.gym_stopped_runs set last_on = date '9999-01-01';
  return v;
end $$;

create or replace function pg_temp.t230_visit(p_gym uuid, p_member text, p_on date) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (p_gym, 'visit', p_member || '-on-' || p_on, jsonb_build_object('memberId', p_member, 'visitedOn', to_char(p_on, 'YYYY-MM-DD')), 1)
$$;

create or replace function pg_temp.t230_save(p_key text, p_when text) returns text
  language plpgsql as $$
begin
  return public.owner_save_stopped_alert(p_key, p_when)->>'stopped';
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  fails text := ''; checks int := 0; c jsonb; gid uuid; n int := 0; got jsonb; bad int := 0;
  ga uuid; gb uuid; gc uuid; gd uuid; ge uuid; gf uuid; big uuid; s_owner uuid; s_desk uuid;
  ko text := 't230-owner-session'; kd text := 't230-desk-session';
  mon date := date '2026-12-28'; d date; t0 timestamptz; took numeric; took2 numeric; took4 numeric; quarter uuid; r public.gym_stopped_runs; a public.gym_alerts;
  td date := (now() at time zone 'Asia/Kolkata')::date; v_from date;
begin
  -- 1. ONE RULE: the database names the same members as the admin app, gym by gym.
  for c in select j from t230_cases loop
    n := n + 1;
    insert into public.gyms(name, join_code) values ('T230 case', 'Y' || lpad(n::text, 5, '0')) returning gym_id into gid;
    insert into public.crm_records(gym_id, kind, id, data, version)
      select gid, 'member', m->>'id', m->'data', 1 from jsonb_array_elements(c->'members') m;
    insert into public.crm_records(gym_id, kind, id, data, version)
      select gid, 'membership', (m->>'id') || '-p' || p.i, p.v || jsonb_build_object('memberId', m->>'id'), 1
        from jsonb_array_elements(c->'members') m cross join lateral jsonb_array_elements(m->'plans') with ordinality as p(v, i);
    insert into public.crm_records(gym_id, kind, id, data, version)
      select gid, 'visit', (m->>'id') || '-h' || v.ago, jsonb_build_object('memberId', m->>'id', 'visitedOn', to_char((c->>'today')::date - v.ago::int, 'YYYY-MM-DD')), 1
        from jsonb_array_elements(c->'members') m cross join lateral jsonb_array_elements_text(m->'here') as v(ago);
    insert into public.crm_records(gym_id, kind, id, data, version)
      select gid, 'visit', (m->>'id') || '-a' || v.ago, jsonb_build_object('memberId', m->>'id', 'atGymId', 'gym_2',
             'visitedOn', to_char((c->>'today')::date - v.ago::int, 'YYYY-MM-DD')), 1
        from jsonb_array_elements(c->'members') m cross join lateral jsonb_array_elements_text(coalesce(m->'away', '[]')) as v(ago);
    select coalesce(jsonb_agg(x.id order by x.id collate "C"), '[]') into got from public._stopped_members(gid, (c->>'today')::date) as x(id);
    checks := checks + 1;
    if got <> c->'stopped' then
      bad := bad + 1;
      if bad <= 12 then fails := fails || format(' 1[%s] want %s got %s;', c->>'name', c->'stopped', got); end if;
    end if;
  end loop;
  checks := checks + 1;
  if n < 240 then fails := fails || ' 1:only ' || n || ' gyms in the file'; end if;
  if bad > 12 then fails := fails || ' 1:' || bad || ' gyms differ'; end if;

  -- From here only the gyms below are looked at.
  insert into public.gym_stopped_runs(gym_id, last_on) select gym_id, date '9999-01-01' from public.gyms;

  -- 2. ONE ALERT. Only from 10:00 to 12:00, one time a day, with a number and no name.
  ga := pg_temp.t230_gym('T230GA', mon);
  perform pg_temp.t230_member(ga, 'ravi', mon);
  perform pg_temp.t230_visits(ga, 'ravi', mon - 39, mon - 9, 3);
  checks := checks + 1; fails := fails || pg_temp.t230_is('2early', public.stopped_alerts_run(pg_temp.t230_at(mon, '09:59'))::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t230_is('2late', public.stopped_alerts_run(pg_temp.t230_at(mon, '12:00'))::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t230_is('2none', pg_temp.t230_line(ga), '0 ');
  checks := checks + 1; fails := fails || pg_temp.t230_is('2first', public.stopped_alerts_run(pg_temp.t230_at(mon))::text, '1');
  select * into a from public.gym_alerts where gym_id = ga and kind = 'stopped_coming';
  checks := checks + 4;
  fails := fails || pg_temp.t230_is('2words', a.line, '1 member is on your “Stopped coming” list. Open it to see who, and send them a message.');
  fails := fails || pg_temp.t230_is('2row', a.audience || ' ' || a.urgent || ' ' || a.route || ' ' || coalesce(a.sent_how, 'waits'), 'all true /attendance/risk waits');
  fails := fails || pg_temp.t230_is('2needs', public._alert_needs(a.kind, a.route), 'info');
  fails := fails || pg_temp.t230_is('2noname', (a::text ~* 'asha')::text, 'false');
  checks := checks + 2;
  fails := fails || pg_temp.t230_is('2again', public.stopped_alerts_run(pg_temp.t230_at(mon, '10:05'))::text, '0');
  fails := fails || pg_temp.t230_is('2one', pg_temp.t230_line(ga), '1 1 member is on');
  -- The next day Ravi is new; the older line goes away. The day after nobody is new.
  checks := checks + 4;
  fails := fails || pg_temp.t230_is('2next', public.stopped_alerts_run(pg_temp.t230_at(mon + 1))::text, '1');
  fails := fails || pg_temp.t230_is('2more', pg_temp.t230_line(ga), '1 1 more member is on');
  fails := fails || pg_temp.t230_is('2quiet', public.stopped_alerts_run(pg_temp.t230_at(mon + 2))::text, '0');
  fails := fails || pg_temp.t230_is('2stays', pg_temp.t230_line(ga), '1 1 more member is on');
  -- Asha comes one time on day 3 and stops again: she counts again. Ravi never came: he does not.
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (ga, 'visit', 'asha-back', jsonb_build_object('memberId', 'asha', 'visitedOn', to_char(mon + 3, 'YYYY-MM-DD')), 1);
  for d in select mon + k from generate_series(3, 12) as k loop
    checks := checks + 1; fails := fails || pg_temp.t230_is('2back' || d, public.stopped_alerts_run(pg_temp.t230_at(d))::text, '0');
  end loop;
  checks := checks + 2;
  fails := fails || pg_temp.t230_is('2stopsagain', public.stopped_alerts_run(pg_temp.t230_at(mon + 13))::text, '1');
  fails := fails || pg_temp.t230_is('2told', (select string_agg(member_key || (told_on - mon), ' ' order by member_key) from public.gym_stopped_told where gym_id = ga), 'asha13 ravi1');
  update public.gym_stopped_runs set last_on = date '9999-01-01' where gym_id = ga;

  -- 3. THE OWNER'S CHOICE: never; once a week from Monday.
  gb := pg_temp.t230_gym('T230GB', mon);
  insert into public.gym_alert_settings(gym_id, stopped, stopped_from) values (gb, 'off', mon);
  checks := checks + 2;
  fails := fails || pg_temp.t230_is('3off', public.stopped_alerts_run(pg_temp.t230_at(mon))::text, '0');
  fails := fails || pg_temp.t230_is('3offnone', (select count(*) from public.gym_stopped_told where gym_id = gb)::text, '0');
  update public.gym_alert_settings set stopped = 'weekly', stopped_from = mon + 7 where gym_id = gb;
  perform pg_temp.t230_member(gb, 'ravi', mon);
  perform pg_temp.t230_visits(gb, 'ravi', mon - 39, mon - 9, 3);
  perform pg_temp.t230_member(gb, 'tina', mon);
  perform pg_temp.t230_visits(gb, 'tina', mon - 34, mon - 1, 3);
  checks := checks + 6;
  fails := fails || pg_temp.t230_is('3before', public.stopped_alerts_run(pg_temp.t230_at(mon + 1))::text, '0');
  fails := fails || pg_temp.t230_is('3monday', public.stopped_alerts_run(pg_temp.t230_at(mon + 7))::text, '1');
  fails := fails || pg_temp.t230_is('3two', pg_temp.t230_line(gb), '1 2 members are on');
  fails := fails || pg_temp.t230_is('3thursday', public.stopped_alerts_run(pg_temp.t230_at(mon + 10))::text, '0');
  fails := fails || pg_temp.t230_is('3nextmonday', public.stopped_alerts_run(pg_temp.t230_at(mon + 14))::text, '1');
  fails := fails || pg_temp.t230_is('3tina', pg_temp.t230_line(gb), '1 1 more member is on');
  -- A Monday with too few check-ins: Tuesday does it.
  delete from public.crm_records where gym_id = gb and kind = 'visit' and data->>'memberId' = 'reg'
     and data->>'visitedOn' in (to_char(mon + 19, 'YYYY-MM-DD'), to_char(mon + 20, 'YYYY-MM-DD'));
  perform pg_temp.t230_visits(gb, 'xen', mon + 14, mon + 18);
  perform pg_temp.t230_member(gb, 'uma', mon);
  perform pg_temp.t230_visits(gb, 'uma', mon - 30, mon + 6, 3);
  checks := checks + 2;
  fails := fails || pg_temp.t230_is('3shutmonday', public.stopped_alerts_run(pg_temp.t230_at(mon + 21))::text, '0');
  fails := fails || pg_temp.t230_is('3tuesday', public.stopped_alerts_run(pg_temp.t230_at(mon + 22))::text, '1');
  update public.gym_stopped_runs set last_on = date '9999-01-01' where gym_id = gb;

  -- 4. TOO FEW CHECK-INS: the gym waits, and is not finished.
  gc := pg_temp.t230_gym('T230GC', mon);
  delete from public.crm_records where gym_id = gc and kind = 'visit' and data->>'memberId' = 'reg'
     and data->>'visitedOn' in (to_char(mon - 1, 'YYYY-MM-DD'), to_char(mon - 2, 'YYYY-MM-DD'));
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (gc, 'visit', 'reg-other', jsonb_build_object('memberId', 'reg', 'atGymId', 'other', 'visitedOn', to_char(mon - 1, 'YYYY-MM-DD')), 1);
  gd := pg_temp.t230_gym('T230GD', mon);
  for n in 1 .. 3 loop
    perform pg_temp.t230_member(gd, 'r' || n, mon);
    perform pg_temp.t230_visits(gd, 'r' || n, mon - 70, mon - 8);
  end loop;
  checks := checks + 4;
  fails := fails || pg_temp.t230_is('4waits', public.stopped_alerts_run(pg_temp.t230_at(mon))::text, '0');
  select * into r from public.gym_stopped_runs where gym_id = gc;
  fails := fails || pg_temp.t230_is('4shut', coalesce(r.last_on::text, 'open') || ' ' || (r.tried_at is not null)::text, 'open true');
  select * into r from public.gym_stopped_runs where gym_id = gd;
  fails := fails || pg_temp.t230_is('4half', coalesce(r.last_on::text, 'open') || ' ' || (r.tried_at is not null)::text, 'open true');
  -- Two more people came each day of this week: more than half of a usual week is enough. The three of them are on the list too.
  perform pg_temp.t230_visits(gd, 'x1', mon - 7, mon - 1);
  perform pg_temp.t230_visits(gd, 'x2', mon - 7, mon - 1);
  fails := fails || pg_temp.t230_is('4enough', public.stopped_alerts_run(pg_temp.t230_at(mon, '10:05'))::text || pg_temp.t230_line(gd), '11 4 members are on');
  update public.gym_stopped_runs set last_on = date '9999-01-01' where gym_id in (gc, gd);

  -- 5. A FAULT in one gym: nothing of it is kept, and the next gym goes on.
  ge := pg_temp.t230_gym('T230GE', mon);
  gf := pg_temp.t230_gym('T230GF', mon);
  perform set_config('t230.stop', ge::text, true);
  execute 'create trigger t230_stop before insert on public.gym_alerts for each row execute function pg_temp.t230_stop()';
  checks := checks + 4;
  fails := fails || pg_temp.t230_is('5run', public.stopped_alerts_run(pg_temp.t230_at(mon))::text, '1');
  fails := fails || pg_temp.t230_is('5other', pg_temp.t230_line(gf), '1 1 member is on');
  select * into r from public.gym_stopped_runs where gym_id = ge;
  fails := fails || pg_temp.t230_is('5fault', coalesce(r.fault, 'none') || ' ' || coalesce(r.last_on::text, 'open') || ' ' ||
    (select count(*) from public.gym_stopped_told where gym_id = ge), 'ALERT_NOT_MADE open 0');
  perform set_config('t230.stop', '', true);
  fails := fails || pg_temp.t230_is('5repaired', public.stopped_alerts_run(pg_temp.t230_at(mon, '10:05'))::text || pg_temp.t230_line(ge), '11 1 member is on');
  update public.gym_stopped_runs set last_on = date '9999-01-01' where gym_id in (ge, gf);

  -- 6. SEVEN GYMS need two runs.
  for n in 1 .. 7 loop perform pg_temp.t230_gym('T230H' || n, mon); end loop;
  checks := checks + 3;
  fails := fails || pg_temp.t230_is('6five', public.stopped_alerts_run(pg_temp.t230_at(mon))::text, '5');
  fails := fails || pg_temp.t230_is('6two', public.stopped_alerts_run(pg_temp.t230_at(mon, '10:05'))::text, '2');
  fails := fails || pg_temp.t230_is('6done', public.stopped_alerts_run(pg_temp.t230_at(mon, '10:10'))::text, '0');

  -- 7. THE SETTING: the owner sets it, the desk reads it, the summary of the other alerts stays.
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner Om', '9876523001', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Desk Dev', '9876523002', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(ko)), (s_desk, public._hash_key(kd));
  perform public.owner_save_alert_settings(ko, 'weekly', 600, 3);
  checks := checks + 8;
  fails := fails || pg_temp.t230_is('7default', public.owner_alert_settings(kd)->>'stopped', 'daily');
  fails := fails || pg_temp.t230_is('7off', pg_temp.t230_save(ko, 'off'), 'off');
  fails := fails || pg_temp.t230_is('7desk', (pg_temp.t230_save(kd, 'daily') = 'daily')::text, 'false');
  fails := fails || pg_temp.t230_is('7wrong', pg_temp.t230_save(ko, 'monthly'), 'INVALID');
  fails := fails || pg_temp.t230_is('7kept', public.owner_alert_settings(kd)->>'stopped', 'off');
  fails := fails || pg_temp.t230_is('7weekly', pg_temp.t230_save(ko, 'weekly'), 'weekly');
  select stopped_from into v_from from public.gym_alert_settings where gym_id = ga;
  fails := fails || pg_temp.t230_is('7monday', extract(isodow from v_from)::text || (v_from between td and td + 7)::text, '1true');
  fails := fails || pg_temp.t230_is('7summary', (select mode || ' ' || minute || ' ' || weekday from public.gym_alert_settings where gym_id = ga), 'weekly 600 3');
  perform public.owner_save_alert_settings(ko, 'daily', 660, 1);
  checks := checks + 1; fails := fails || pg_temp.t230_is('7stays', public.owner_alert_settings(ko)->>'stopped', 'weekly');

  -- 8. "Just added": told in the last 7 days.
  update public.gym_stopped_told set told_on = td - 6 where gym_id = ga and member_key = 'asha';
  update public.gym_stopped_told set told_on = td - 7 where gym_id = ga and member_key = 'ravi';
  checks := checks + 1; fails := fails || pg_temp.t230_is('8new', public.owner_stopped_new(kd)::text, '{"ok": true, "ids": ["asha"]}');

  -- 9. HOW LONG IT LIVES: a deleted member and a deleted gym leave nothing.
  update public.crm_records set deleted = true where gym_id = ga and kind = 'member' and id = 'asha';
  perform public._stopped_tidy(ga);
  checks := checks + 1; fails := fails || pg_temp.t230_is('9member', (select string_agg(member_key, ' ') from public.gym_stopped_told where gym_id = ga), 'ravi');
  delete from public.gyms where gym_id = gf;
  checks := checks + 1; fails := fails || pg_temp.t230_is('9gym', ((select count(*) from public.gym_stopped_told where gym_id = gf)
    + (select count(*) from public.gym_stopped_runs where gym_id = gf))::text, '0');

  -- 10. RIGHTS, the other alerts and the time.
  checks := checks + 4;
  fails := fails || pg_temp.t230_is('10closed', (has_function_privilege('anon', 'public.stopped_alerts_run(timestamptz)', 'execute')
    or has_function_privilege('authenticated', 'public.stopped_alerts_run(timestamptz)', 'execute')
    or has_function_privilege('anon', 'public._stopped_members(uuid, date)', 'execute')
    or has_function_privilege('authenticated', 'public._stopped_members(uuid, date)', 'execute')
    or has_table_privilege('anon', 'public.gym_stopped_told', 'select') or has_table_privilege('authenticated', 'public.gym_stopped_told', 'select')
    or has_table_privilege('anon', 'public.gym_stopped_runs', 'select') or has_table_privilege('authenticated', 'public.gym_stopped_runs', 'select'))::text, 'false');
  fails := fails || pg_temp.t230_is('10open', (has_function_privilege('anon', 'public.owner_stopped_new(text)', 'execute')
    and has_function_privilege('anon', 'public.owner_save_stopped_alert(text, text)', 'execute')
    and has_function_privilege('anon', 'public.owner_alert_settings(text)', 'execute'))::text, 'true');
  perform public._alert(ga, 'fee_due', 'x', 'fee_due:t230', 'dues', true, '1 member has a fee due today.', '/money/dues');
  perform public._alert(ga, 'shop_order', 'y', 'order:t230', 'all', true, 'A shop order waits.', '/shop/orders');
  fails := fails || pg_temp.t230_is('10others', (select count(*) from public.gym_alerts where tag in ('fee_due:t230', 'order:t230'))::text, '2');
  fails := fails || pg_temp.t230_is('10time', (select string_agg(schedule || ' ' || command, ';') from cron.job where jobname = 'mettleup-stopped-coming'),
    '*/5 4-6 * * * select public.stopped_alerts_run(now())');

  -- 12. WHO COUNTS AS NEW, day by day. Asha was last seen 10 days before `mon`; she is on the list 10 days after a visit.
  update public.gym_stopped_runs set last_on = date '9999-01-01';
  -- She comes in the evening of the alert, and stops again.
  gid := pg_temp.t230_gym('T230IA', mon);
  got := to_jsonb(public.stopped_alerts_run(pg_temp.t230_at(mon)));
  perform pg_temp.t230_visit(gid, 'asha', mon);
  checks := checks + 1; fails := fails || pg_temp.t230_is('12sameday', got || pg_temp.t230_days(mon + 1, mon + 11), '100000000010');
  -- She came yesterday, and the desk was offline: the visit is saved after the alert.
  gid := pg_temp.t230_gym('T230IB', mon);
  got := to_jsonb(public.stopped_alerts_run(pg_temp.t230_at(mon)));
  perform pg_temp.t230_visit(gid, 'asha', mon - 1);
  checks := checks + 1; fails := fails || pg_temp.t230_is('12late', got || pg_temp.t230_days(mon + 1, mon + 11), '100000000100');
  -- Nova joined 20 days ago and came one time. She comes the day after the alert, and is on the list again 2 days later:
  -- she counts again only when 7 days are over.
  gid := pg_temp.t230_gym('T230IC', mon);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'nova', jsonb_build_object('fullName', 'nova', 'joinedOn', to_char(mon - 20, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'nova-p', jsonb_build_object('memberId', 'nova', 'startsOn', to_char(mon - 20, 'YYYY-MM-DD'), 'endsOn', to_char(mon + 200, 'YYYY-MM-DD')), 1);
  perform pg_temp.t230_visit(gid, 'nova', mon - 16);
  got := to_jsonb(public.stopped_alerts_run(pg_temp.t230_at(mon)));
  perform pg_temp.t230_visit(gid, 'nova', mon + 1);
  checks := checks + 3;
  fails := fails || pg_temp.t230_is('12two', pg_temp.t230_line(gid), '1 2 members are on');
  fails := fails || pg_temp.t230_is('12onagain', (select string_agg(x.id, ' ' order by x.id) from public._stopped_members(gid, mon + 3) as x(id)), 'asha nova');
  fails := fails || pg_temp.t230_is('12sevendays', got || pg_temp.t230_days(mon + 1, mon + 7), '10000001');
  -- Her plan ends and she renews, with no visit: on the list again, and told one time only.
  gid := pg_temp.t230_gym('T230ID', mon);
  got := to_jsonb(public.stopped_alerts_run(pg_temp.t230_at(mon)));
  update public.crm_records set data = data || jsonb_build_object('endsOn', to_char(mon + 2, 'YYYY-MM-DD')) where gym_id = gid and id = 'asha-p';
  insert into public.crm_records(gym_id, kind, id, data, version) values (gid, 'membership', 'asha-p2',
    jsonb_build_object('memberId', 'asha', 'startsOn', to_char(mon + 5, 'YYYY-MM-DD'), 'endsOn', to_char(mon + 200, 'YYYY-MM-DD')), 1);
  checks := checks + 3;
  fails := fails || pg_temp.t230_is('12noplan', (select count(*) from public._stopped_members(gid, mon + 4))::text, '0');
  fails := fails || pg_temp.t230_is('12renewed', (select string_agg(x.id, ' ') from public._stopped_members(gid, mon + 20) as x(id)), 'asha');
  fails := fails || pg_temp.t230_is('12oneonly', got || pg_temp.t230_days(mon + 1, mon + 25), '1' || repeat('0', 25));
  -- From "Never" back to "Every day": she came in during "Never" and stopped again.
  gid := pg_temp.t230_gym('T230IE', mon);
  got := to_jsonb(public.stopped_alerts_run(pg_temp.t230_at(mon)));
  insert into public.gym_alert_settings(gym_id, stopped, stopped_from) values (gid, 'off', mon);
  perform pg_temp.t230_visit(gid, 'asha', mon + 2);
  for k in 1 .. 19 loop got := to_jsonb(got::text::int + public.stopped_alerts_run(pg_temp.t230_at(mon + k))); end loop;
  update public.gym_alert_settings set stopped = 'daily', stopped_from = mon + 20 where gym_id = gid;
  checks := checks + 1; fails := fails || pg_temp.t230_is('12back', got || pg_temp.t230_days(mon + 20, mon + 21), '110');
  -- A plan and a visit with an odd date: only they are left out.
  gid := pg_temp.t230_gym('T230IF', mon);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'odd', jsonb_build_object('fullName', 'odd', 'joinedOn', '2026-02-30'), 1),
    (gid, 'membership', 'odd-p', jsonb_build_object('memberId', 'odd', 'startsOn', '2026-02-30', 'endsOn', to_char(mon + 200, 'YYYY-MM-DD')), 1),
    (gid, 'visit', 'odd-v', jsonb_build_object('memberId', 'odd', 'visitedOn', '2026-13-01'), 1);
  checks := checks + 1; fails := fails || pg_temp.t230_is('12odd', pg_temp.t230_days(mon, mon) || pg_temp.t230_line(gid), '11 1 member is on');
  -- The first 14 days of a gym's check-ins: the list may have a name, no alert goes out.
  gid := pg_temp.t230_gym('T230IG', mon);
  delete from public.crm_records where gym_id = gid and kind = 'visit' and (data->>'memberId' = 'asha' or data->>'visitedOn' < to_char(mon - 11, 'YYYY-MM-DD'));
  perform pg_temp.t230_visit(gid, 'asha', mon - 11);
  checks := checks + 2;
  fails := fails || pg_temp.t230_is('12listed', (select string_agg(x.id, ' ') from public._stopped_members(gid, mon + 1) as x(id)), 'asha');
  fails := fails || pg_temp.t230_is('12twoweeks', pg_temp.t230_days(mon - 1, mon + 4), '000010');
  -- A time limit stops one gym: the alert of the other gym stays or comes 5 minutes later.
  gid := pg_temp.t230_gym('T230IH', mon);
  gf := pg_temp.t230_gym('T230II', mon);
  perform set_config('t230.how', 'cancel', true);
  perform set_config('t230.stop', gid::text, true);
  n := public.stopped_alerts_run(pg_temp.t230_at(mon)) + public.stopped_alerts_run(pg_temp.t230_at(mon, '10:05'));
  checks := checks + 2;
  fails := fails || pg_temp.t230_is('12other', n || pg_temp.t230_line(gf), '11 1 member is on');
  select * into r from public.gym_stopped_runs where gym_id = gid;
  fails := fails || pg_temp.t230_is('12limit', coalesce(r.fault, 'none') || ' ' || coalesce(r.last_on::text, 'open'), '57014 open');
  perform set_config('t230.stop', '', true);
  -- Two runs at the same time: the lock is the first thing after the time.
  checks := checks + 1;
  fails := fails || pg_temp.t230_is('12lock', (select (position('pg_try_advisory_xact_lock' in prosrc) between 1 and position('for g in' in prosrc))::text
    from pg_proc where proname = 'stopped_alerts_run'), 'true');

  -- 13. THE SUMMARY of the other alerts never counts this alert: the urgent push of the same minute takes it first.
  update public.gym_alerts set created_at = now() - interval '10 minutes' where gym_id = gf and kind = 'stopped_coming';
  insert into public.gym_alert_settings(gym_id, mode) values (gf, 'daily') on conflict (gym_id) do update set mode = 'daily', last_digest_at = null;
  perform public.hq_panel_push_instant(40);
  perform public.hq_panel_digest_claim(gf, floor(extract(epoch from now()) * 1000)::bigint, 40);
  checks := checks + 1;
  fails := fails || pg_temp.t230_is('13summary', (select string_agg((sent_at is not null)::text || ' ' || (sent_how = 'digest')::text, ', ')
    from public.gym_alerts where gym_id = gf and kind = 'stopped_coming'), 'true false');

  -- 11. A BIG GYM: 2,000 members with 60 visits each. The cloud machines are not equally fast: the same work took 2.7 to 8.7
  -- seconds, so a limit in seconds went red with no fault (runs 52664110961 and 52678583714). The test measures the same machine
  -- at the same time: 4 times the members may take at most 8 times as long (a list that reads everything for each member takes
  -- 16 times as long), and the alert at most 2.5 times as long as its list alone (it was 1.6 in each of 3 runs).
  update public.gym_stopped_runs set last_on = date '9999-01-01';
  insert into public.gyms(name, join_code) values ('T230 quarter', 'T230BQ') returning gym_id into quarter;
  insert into public.gym_stopped_runs(gym_id, last_on) values (quarter, date '9999-01-01');
  insert into public.gyms(name, join_code) values ('T230 big', 'T230BG') returning gym_id into big;
  set constraints all immediate; -- the rows above still wait for their late triggers
  alter table public.crm_records disable trigger user;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select x.g, 'member', 'b' || k, jsonb_build_object('fullName', 'b' || k, 'joinedOn', to_char(mon - 200, 'YYYY-MM-DD')), 1
      from (values (big, 2000), (quarter, 500)) x(g, members), generate_series(1, x.members) k;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select x.g, 'membership', 'b' || k || '-p', jsonb_build_object('memberId', 'b' || k, 'startsOn', to_char(mon - 200, 'YYYY-MM-DD'), 'endsOn', to_char(mon + 100, 'YYYY-MM-DD')), 1
      from (values (big, 2000), (quarter, 500)) x(g, members), generate_series(1, x.members) k;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select x.g, 'visit', 'b' || k || '-' || v, jsonb_build_object('memberId', 'b' || k, 'visitedOn', to_char(mon - (k % 10) - v * 2, 'YYYY-MM-DD')), 1
      from (values (big, 2000), (quarter, 500)) x(g, members), generate_series(1, x.members) k, generate_series(0, 59) v;
  alter table public.crm_records enable trigger user;
  -- The live database counts its rows by itself (autovacuum); this one transaction is over before that.
  analyze public.crm_records;
  perform count(*) from public._stopped_members(quarter, mon); -- the first call also loads the function
  t0 := clock_timestamp();
  perform count(*) from public._stopped_members(quarter, mon);
  took4 := extract(epoch from clock_timestamp() - t0);
  t0 := clock_timestamp();
  perform count(*) from public._stopped_members(big, mon);
  took2 := extract(epoch from clock_timestamp() - t0);
  t0 := clock_timestamp();
  n := public.stopped_alerts_run(pg_temp.t230_at(mon));
  took := extract(epoch from clock_timestamp() - t0);
  checks := checks + 3;
  fails := fails || pg_temp.t230_is('11alert', n || pg_temp.t230_line(big), '11 600 members are on');
  if took2 > 8 * took4 then fails := fails || format(' 11:the list took %s seconds, for a quarter of the members %s', round(took2, 1), round(took4, 2)); end if;
  if took > 2.5 * took2 then fails := fails || format(' 11:the alert took %s seconds, its list alone %s', round(took, 1), round(took2, 1)); end if;

  if fails = '' then raise exception 'RESULT PASS (% checks, the big gym in % s, its list in % s, a quarter of it in % s)', checks, round(took, 1), round(took2, 1), round(took4, 2);
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
