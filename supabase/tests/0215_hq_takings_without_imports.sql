-- R-1065 test (0215): HQ's "Gym takings" of a month count only the money that the gym took in MettleUp.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so nothing stays:
--   "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0215 it fails (1this, 2last).

create or replace function pg_temp.t215_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  g uuid; r jsonb; fails text := ''; checks int := 0;
  td date := (now() at time zone 'Asia/Kolkata')::date;
  this_m text := to_char(td, 'YYYY-MM-DD');
  last_m text := to_char(date_trunc('month', td) - interval '1 day', 'YYYY-MM-DD');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T215 Gym', 'T215GA', 1) returning gym_id into g;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'payment', 'desk-now',    jsonb_build_object('memberId', 'm1', 'amountP', 5000,   'paidOn', this_m, 'voided', false, 'importId', null), 1),
    (g, 'payment', 'desk-old',    jsonb_build_object('memberId', 'm1', 'amountP', 700,    'paidOn', this_m, 'voided', false), 1),
    (g, 'payment', 'import-now',  jsonb_build_object('memberId', 'm2', 'amountP', 150000, 'paidOn', this_m, 'voided', false, 'importId', 'imp-1'), 1),
    (g, 'payment', 'cancelled',   jsonb_build_object('memberId', 'm1', 'amountP', 9000,   'paidOn', this_m, 'voided', true), 1),
    (g, 'payment', 'desk-last',   jsonb_build_object('memberId', 'm1', 'amountP', 3000,   'paidOn', last_m, 'voided', false), 1),
    (g, 'payment', 'import-last', jsonb_build_object('memberId', 'm2', 'amountP', 250000, 'paidOn', last_m, 'voided', false, 'importId', 'imp-1'), 1),
    (g, 'member', 'm1', '{"fullName":"T215 One"}', 1),
    (g, 'member', 'm2', '{"fullName":"T215 Two","importId":"imp-1"}', 1);
  r := public._hq_gym_counts(g);
  checks := checks + 1; fails := fails || pg_temp.t215_is('1this', r->>'moneyThisMonthP', '5700');
  checks := checks + 1; fails := fails || pg_temp.t215_is('2last', r->>'moneyLastMonthP', '3000');
  -- The rest of the row is as before: an imported member is a member.
  checks := checks + 1; fails := fails || pg_temp.t215_is('3members', r->>'membersRegister', '2');
  checks := checks + 1; fails := fails || pg_temp.t215_is('4cancelled', r->>'receiptsCancelledThisMonth', '1');
  -- Nobody outside HQ may call it.
  checks := checks + 1; fails := fails || pg_temp.t215_is('5rights',
    has_function_privilege('anon', 'public._hq_gym_counts(uuid)', 'execute')::text || ',' ||
    has_function_privilege('authenticated', 'public._hq_gym_counts(uuid)', 'execute')::text, 'false,false');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
