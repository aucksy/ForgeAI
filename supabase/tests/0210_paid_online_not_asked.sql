-- R-1312 test (0210): the fee alert (_fee_due_members, 9:30) and the fee reminder on the member's phone (_fee_due_on) count
-- money that was paid online and has no receipt yet. Runs in CI after every migration (scripts/ci/db_checks.sh).
-- It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."        - the checks that failed (label:what came back).
-- Made-up gyms and people only. "Remove test member" and these rows: 0132_remove_test_member.sql, check 1e.

create or replace function pg_temp.t210_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t210_run(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- A person and a plan of Rs 1,500 with this pay-by day. The ids: m-<name>, ms-<name>.
create or replace function pg_temp.t210_plan(p_gym uuid, p_name text, p_due date) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'member', 'm-' || p_name, jsonb_build_object('fullName', initcap(p_name) || ' Rao'), 1),
    (p_gym, 'membership', 'ms-' || p_name, jsonb_build_object('memberId', 'm-' || p_name, 'planId', 'pl', 'priceP', 140000,
       'joiningFeeP', 10000, 'startsOn', to_char(p_due - 7, 'YYYY-MM-DD'), 'endsOn', to_char(p_due + 23, 'YYYY-MM-DD'),
       'cancelled', false, 'dueOn', to_char(p_due, 'YYYY-MM-DD')), 1)
$$;

-- One payment as HQ hands it. p_plan null: as an HQ of before 0210 hands it.
create or replace function pg_temp.t210_item(p_gym uuid, p_id text, p_name text, p_paise bigint, p_at timestamptz default now()) returns jsonb
  language sql as $$
  select jsonb_build_object('id', p_id, 'gymId', p_gym, 'kind', 'fee', 'rosterId', 'm-' || p_name, 'appMember', '', 'label', 'Monthly plan')
      || case when p_paise is null then '{}'::jsonb
              else jsonb_build_object('membershipId', 'ms-' || p_name, 'paidP', p_paise, 'paidAt', p_at) end
$$;

-- A receipt (p_req: the id of the payment request it was made from).
create or replace function pg_temp.t210_receipt(p_gym uuid, p_id text, p_name text, p_paise bigint, p_req text default null) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'payment', p_id, jsonb_build_object('memberId', 'm-' || p_name, 'membershipId', 'ms-' || p_name, 'amountP', p_paise,
       'paidOn', to_char(now(), 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T210/' || p_id)
       || case when p_req is null then '{}'::jsonb else jsonb_build_object('requestId', 'pay-' || p_req) end, 1)
$$;

-- "<is counted at 9:30>/<the phone has a fee day>/<the money that waits, in paise>"
create or replace function pg_temp.t210_sees(p_gym uuid, p_name text, p_day date) returns text
  language sql as $$
  select (exists (select 1 from public._fee_due_members(p_gym, p_day) x where x = 'm-' || p_name))::text
      || '/' || (public._fee_due_on(p_gym, 'm-' || p_name) is not null)::text
      || '/' || public._paid_waiting_p(p_gym, 'ms-' || p_name)::text
$$;

do $$
declare
  g uuid; g2 uuid; r jsonb; t text; x text;
  day date := (now() at time zone 'Asia/Kolkata')::date + 1;  -- the pay-by day: tomorrow
  fails text := ''; checks int := 0;
  add_line constant text := E'       - public._paid_waiting_p(ms.gym_id, ms.id)\n';
begin
  if to_regprocedure('public._paid_waiting_p(uuid,text)') is null then
    raise exception 'RESULT FAIL: _paid_waiting_p is missing (0210 not built)';
  end if;
  insert into public.gyms(name, join_code) values ('T210 Gym', 'T210GY') returning gym_id into g;
  insert into public.gyms(name, join_code) values ('T210 Other Gym', 'T210OT') returning gym_id into g2;
  foreach x in array array['asha', 'bina', 'chitra', 'deepa', 'esha', 'farah', 'gita', 'hema', 'indu', 'jaya', 'kavya', 'other'] loop
    perform pg_temp.t210_plan(g, x, day);
  end loop;
  perform pg_temp.t210_plan(g2, 'asha', day);  -- the same plan id in another gym

  -- 1. Paid in full at night, no admin app open. Before: counted and reminded.
  fails := fails || pg_temp.t210_is('1before', pg_temp.t210_sees(g, 'asha', day), 'true/true/0');
  r := public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210asha01', 'asha', 150000)));
  fails := fails || pg_temp.t210_is('1answer', r::text, '{"ok": true, "alerts": 1, "rowsFailed": []}');
  fails := fails || pg_temp.t210_is('1full', pg_temp.t210_sees(g, 'asha', day), 'false/false/150000');
  fails := fails || pg_temp.t210_is('1alert', (select string_agg(line || ' ' || route, '|') from public.gym_alerts where tag = 'paid:pr_t210asha01'),
    'Asha paid online for Monthly plan. See it on Money. /money');
  -- Another gym has a plan with the same id: nothing changes there.
  fails := fails || pg_temp.t210_is('1othergym', pg_temp.t210_sees(g2, 'asha', day), 'true/true/0');
  -- Handed again (the mark on the web side was not written): one row, one alert, the same money.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210asha01', 'asha', 150000)));
  fails := fails || pg_temp.t210_is('1again', pg_temp.t210_sees(g, 'asha', day) || ' '
    || (select count(*) from public.gym_alerts where tag = 'paid:pr_t210asha01'), 'false/false/150000 1');
  checks := checks + 6;

  -- 2. A part is paid: still counted, still reminded. The rest at the desk: no more.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210bina01', 'bina', 50000)));
  fails := fails || pg_temp.t210_is('2part', pg_temp.t210_sees(g, 'bina', day), 'true/true/50000');
  perform pg_temp.t210_receipt(g, 'pay-bina-desk', 'bina', 100000);
  fails := fails || pg_temp.t210_is('2rest', pg_temp.t210_sees(g, 'bina', day), 'false/false/50000');
  checks := checks + 2;

  -- 3. The receipt is made: the money is taken off one time, not two. Rs 1,000 of Rs 1,500: Rs 500 is due before and after.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210chit01', 'chitra', 100000)));
  fails := fails || pg_temp.t210_is('3before', pg_temp.t210_sees(g, 'chitra', day), 'true/true/100000');
  perform pg_temp.t210_receipt(g, 'pay-chitra', 'chitra', 100000, 'pr_t210chit01');
  fails := fails || pg_temp.t210_is('3after', pg_temp.t210_sees(g, 'chitra', day), 'true/true/0');
  perform pg_temp.t210_receipt(g, 'pay-asha', 'asha', 150000, 'pr_t210asha01');
  fails := fails || pg_temp.t210_is('3full', pg_temp.t210_sees(g, 'asha', day), 'false/false/0');
  checks := checks + 3;

  -- 4. The desk puts the money on another plan: the waiting money ends, and the first plan is due again.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210deep01', 'deepa', 150000)));
  fails := fails || pg_temp.t210_is('4before', pg_temp.t210_sees(g, 'deepa', day), 'false/false/150000');
  perform pg_temp.t210_receipt(g, 'pay-deepa', 'other', 150000, 'pr_t210deep01');
  fails := fails || pg_temp.t210_is('4first', pg_temp.t210_sees(g, 'deepa', day), 'true/true/0');
  fails := fails || pg_temp.t210_is('4other', pg_temp.t210_sees(g, 'other', day), 'false/false/0');
  checks := checks + 3;

  -- 5. HQ says "done" for a payment that has no receipt with its id. A second time, or an unknown id: nothing.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210esha01', 'esha', 150000)));
  fails := fails || pg_temp.t210_is('5before', pg_temp.t210_sees(g, 'esha', day), 'false/false/150000');
  fails := fails || pg_temp.t210_is('5done', public.hq_paid_done('["pr_t210esha01", "pr_t210nobody"]')::text, '{"ok": true, "done": 1}');
  fails := fails || pg_temp.t210_is('5after', pg_temp.t210_sees(g, 'esha', day), 'true/true/0');
  fails := fails || pg_temp.t210_is('5twice', public.hq_paid_done('["pr_t210esha01"]')::text, '{"ok": true, "done": 0}');
  fails := fails || pg_temp.t210_is('5none', public.hq_paid_done('[]')::text, '{"ok": true, "done": 0}');
  fails := fails || pg_temp.t210_is('5invalid', pg_temp.t210_run('select public.hq_paid_done(''{}''::jsonb)'), 'INVALID');
  -- The payment is handed once more: it does not come back.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210esha01', 'esha', 150000)));
  fails := fails || pg_temp.t210_is('5stays', pg_temp.t210_sees(g, 'esha', day), 'true/true/0');
  checks := checks + 7;

  -- 6. The desk cancels the receipt that the app made: due again at once.
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210fara01', 'farah', 150000)));
  perform pg_temp.t210_receipt(g, 'pay-farah', 'farah', 150000, 'pr_t210fara01');
  fails := fails || pg_temp.t210_is('6before', pg_temp.t210_sees(g, 'farah', day), 'false/false/0');
  update public.crm_records set data = data || '{"voided": true}' where gym_id = g and kind = 'payment' and id = 'pay-farah';
  fails := fails || pg_temp.t210_is('6cancelled', pg_temp.t210_sees(g, 'farah', day), 'true/true/0');
  checks := checks + 2;

  -- 7. No receipt after 3 days: the fee counts again. 26 hours (HQ was off for a day): the money still counts.
  perform public.hq_paid_alerts(jsonb_build_array(
    pg_temp.t210_item(g, 'pr_t210gita01', 'gita', 150000, now() - interval '3 days 1 minute'),
    pg_temp.t210_item(g, 'pr_t210hema01', 'hema', 150000, now() - interval '26 hours'),
    pg_temp.t210_item(g, 'pr_t210indu01', 'indu', 150000, now() - interval '2 days 23 hours')));
  fails := fails || pg_temp.t210_is('7old', pg_temp.t210_sees(g, 'gita', day), 'true/true/0');
  fails := fails || pg_temp.t210_is('7day', pg_temp.t210_sees(g, 'hema', day), 'false/false/150000');
  fails := fails || pg_temp.t210_is('7limit', pg_temp.t210_sees(g, 'indu', day), 'false/false/150000');
  checks := checks + 3;

  -- 8. The row cannot be written: the alert is made, the id is named, the fault is written down. Then it goes again.
  alter table public.gym_paid_waiting add constraint t210_no_row check (membership_id <> 'ms-jaya') not valid;
  r := public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210jaya01', 'jaya', 150000), pg_temp.t210_item(g, 'pr_t210kavy01', 'kavya', 150000)));
  alter table public.gym_paid_waiting drop constraint t210_no_row;
  fails := fails || pg_temp.t210_is('8answer', r::text, '{"ok": true, "alerts": 2, "rowsFailed": ["pr_t210jaya01"]}');
  fails := fails || pg_temp.t210_is('8alert', (select count(*)::text from public.gym_alerts where tag in ('paid:pr_t210jaya01', 'paid:pr_t210kavy01')), '2');
  fails := fails || pg_temp.t210_is('8bad', pg_temp.t210_sees(g, 'jaya', day), 'true/true/0');
  fails := fails || pg_temp.t210_is('8good', pg_temp.t210_sees(g, 'kavya', day), 'false/false/150000');
  fails := fails || pg_temp.t210_is('8fault', (select string_agg(fn || ' ' || state, ',') from public.server_faults where fn = 'hq_paid_alerts'), 'hq_paid_alerts 23514');
  r := public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210jaya01', 'jaya', 150000)));
  fails := fails || pg_temp.t210_is('8next', r->>'rowsFailed' || ' ' || pg_temp.t210_sees(g, 'jaya', day) || ' '
    || (select count(*) from public.gym_alerts where tag = 'paid:pr_t210jaya01'), '[] false/false/150000 1');
  -- The alert cannot be made (a broken app id): the row is written.
  r := public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210othe01', 'other', 700) || jsonb_build_object('appMember', repeat('-', 36))));
  fails := fails || pg_temp.t210_is('8noalert', r::text || ' ' || public._paid_waiting_p(g, 'ms-other'), '{"ok": true, "alerts": 0, "rowsFailed": []} 700');
  checks := checks + 7;

  -- 9. No row: an HQ of before 0210 (no plan id), a shop order, a bad id, a gym that is not there. The alerts as before.
  delete from public.gym_paid_waiting where gym_id = g;
  r := public.hq_paid_alerts(jsonb_build_array(
    pg_temp.t210_item(g, 'pr_t210old001', 'esha', null),
    pg_temp.t210_item(g, 'pr_t210shop01', 'esha', 150000) || '{"kind": "shop"}',
    pg_temp.t210_item(g, 'nope', 'esha', 150000),
    pg_temp.t210_item(gen_random_uuid(), 'pr_t210gone01', 'esha', 150000),
    '"text"'::jsonb));
  fails := fails || pg_temp.t210_is('9answer', r::text, '{"ok": true, "alerts": 2, "rowsFailed": []}');
  fails := fails || pg_temp.t210_is('9rows', (select count(*)::text from public.gym_paid_waiting where gym_id = g), '0');
  fails := fails || pg_temp.t210_is('9sees', pg_temp.t210_sees(g, 'esha', day), 'true/true/0');
  checks := checks + 3;

  -- 10. The 9:30 job itself, on the pay-by day: the member who paid in full is not in the number.
  update public.crm_records set data = data || '{"cancelled": true}'
   where gym_id = g and kind = 'membership' and id not in ('ms-esha', 'ms-gita');
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210esha02', 'esha', 150000)));
  perform public.fee_due_alerts_run(now() + interval '1 day');
  fails := fails || pg_temp.t210_is('10one', (select string_agg(line, '|') from public.gym_alerts where gym_id = g and kind = 'fee_due'), '1 member has a fee due today.');
  delete from public.gym_alerts where gym_id = g and kind = 'fee_due';
  perform public.hq_paid_alerts(jsonb_build_array(pg_temp.t210_item(g, 'pr_t210gita02', 'gita', 150000)));
  perform public.fee_due_alerts_run(now() + interval '1 day');
  fails := fails || pg_temp.t210_is('10none', (select count(*)::text from public.gym_alerts where gym_id = g and kind = 'fee_due'), '0');
  checks := checks + 2;

  -- 11. The two count functions are the texts of 0126 and 0127 plus one line. (Line ends do not matter: a paste can bring CRLF.)
  select replace(prosrc, E'\r', '') into t from pg_proc where oid = 'public._fee_due_members(uuid,date)'::regprocedure;
  fails := fails || pg_temp.t210_is('11members', ((length(t) - length(replace(t, add_line, ''))) / length(add_line))::text || ' ' || md5(replace(t, add_line, '')),
    '1 856e4ab27e6777f3bfcb2e000536d045');
  select replace(prosrc, E'\r', '') into t from pg_proc where oid = 'public._fee_due_on(uuid,text)'::regprocedure;
  fails := fails || pg_temp.t210_is('11phone', ((length(t) - length(replace(t, add_line, ''))) / length(add_line))::text || ' ' || md5(replace(t, add_line, '')),
    '1 cf81058cf82dafebf0bbf7f22383892f');
  checks := checks + 2;

  -- 12. 90 days, then the nightly job deletes the row.
  insert into public.gym_paid_waiting(gym_id, request_id, membership_id, amount_p, paid_at) values
    (g, 'pr_t210late91', 'ms-esha', 100, now() - interval '91 days'), (g, 'pr_t210late89', 'ms-esha', 100, now() - interval '89 days');
  perform public.hq_keep_rules_run(now());
  fails := fails || pg_temp.t210_is('12kept', (select string_agg(request_id, ',') from public.gym_paid_waiting where request_id like 'pr_t210late%'), 'pr_t210late89');
  checks := checks + 1;

  -- 13. Nobody but the server reads the table or calls the functions.
  foreach x in array array['anon', 'authenticated'] loop
    fails := fails || pg_temp.t210_is('13' || x, (has_table_privilege(x, 'public.gym_paid_waiting', 'select, insert, update, delete')
      or has_function_privilege(x, 'public._paid_waiting_p(uuid, text)', 'execute')
      or has_function_privilege(x, 'public.hq_paid_done(jsonb)', 'execute')
      or has_function_privilege(x, 'public.hq_paid_alerts(jsonb)', 'execute')
      or has_function_privilege(x, 'public._fee_due_members(uuid, date)', 'execute')
      or has_function_privilege(x, 'public._fee_due_on(uuid, text)', 'execute'))::text, 'false');
  end loop;
  fails := fails || pg_temp.t210_is('13hq', (has_function_privilege('service_role', 'public.hq_paid_done(jsonb)', 'execute')
    and has_function_privilege('service_role', 'public.hq_paid_alerts(jsonb)', 'execute'))::text, 'true');
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  fails := fails || pg_temp.t210_is('13guard', pg_temp.t210_run('select public.hq_paid_done(''[]''::jsonb)'), 'HQ_ONLY');
  perform set_config('request.jwt.claims', '', true);
  checks := checks + 4;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
