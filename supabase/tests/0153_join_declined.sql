-- R-978 test (0153): the member app can learn that the gym declined their membership request, with no reason, note
-- or name; an open request still answers "waiting"; a request the desk marked lost without Decline says nothing.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0153 this test fails (no joinDeclined). Fake numbers only (90009 78xxx).

create or replace function pg_temp.t978_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  g uuid;
  ms bigint := (extract(epoch from now()) * 1000)::bigint;
  fails text := ''; checks int := 0;
  r jsonb;
  sj jsonb := jsonb_build_object('planName', 'Monthly', 'startsOn', to_char(now(), 'YYYY-MM-DD'), 'priceP', 150000, 'totalP', 150000);
begin
  insert into public.gyms(name, join_code, crm_version) values ('T978 Gym', 'T978GY', 1) returning gym_id into g;

  -- 1. An open request: waiting, as before.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't978-open', jsonb_build_object('name', 'Open Person', 'phone', '+919000978001', 'status', 'open', 'selfJoin', sj), 1);
  r := public._join_waiting(g, '9000978001');
  fails := fails || pg_temp.t978_is('open waits', (r ? 'joinWaiting')::text, 'true'); checks := checks + 1;
  fails := fails || pg_temp.t978_is('open not declined', (r ? 'joinDeclined')::text, 'false'); checks := checks + 1;

  -- 2. Declined: joinDeclined with the time only; never the reason, the note or who declined.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't978-dec', jsonb_build_object('name', 'Declined Person', 'phone', '+919000978002', 'status', 'lost',
       'selfJoin', sj, 'declined', jsonb_build_object('reason', 'Not a real request', 'note', 'secret desk note', 'at', ms, 'byName', 'Desk Vikas')), 1);
  r := public._join_waiting(g, '9000978002');
  fails := fails || pg_temp.t978_is('declined told', (r ? 'joinDeclined')::text, 'true'); checks := checks + 1;
  fails := fails || pg_temp.t978_is('declined at', r->'joinDeclined'->>'at', ms::text); checks := checks + 1;
  fails := fails || pg_temp.t978_is('no reason', (position('Not a real' in r::text) > 0)::text, 'false'); checks := checks + 1;
  fails := fails || pg_temp.t978_is('no note', (position('secret' in r::text) > 0)::text, 'false'); checks := checks + 1;
  fails := fails || pg_temp.t978_is('no name', (position('Vikas' in r::text) > 0)::text, 'false'); checks := checks + 1;
  fails := fails || pg_temp.t978_is('declined not waiting', (r ? 'joinWaiting')::text, 'false'); checks := checks + 1;

  -- 3. Reopened by the desk (status open, block cleared): waiting again, never declined.
  update public.crm_records set data = data || jsonb_build_object('status', 'open', 'declined', null), updated_at = now()
   where gym_id = g and id = 't978-dec';
  r := public._join_waiting(g, '9000978002');
  fails := fails || pg_temp.t978_is('reopened waits', (r ? 'joinWaiting')::text, 'true'); checks := checks + 1;
  fails := fails || pg_temp.t978_is('reopened not declined', (r ? 'joinDeclined')::text, 'false'); checks := checks + 1;

  -- 4. An older decline and a newer request that is open: waiting wins.
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at) values
    (g, 'enquiry', 't978-old', jsonb_build_object('name', 'Again Person', 'phone', '+919000978003', 'status', 'lost',
       'selfJoin', sj, 'declined', jsonb_build_object('reason', null, 'note', null, 'at', ms - 86400000)), 1, now() - interval '2 days'),
    (g, 'enquiry', 't978-new', jsonb_build_object('name', 'Again Person', 'phone', '+919000978003', 'status', 'open', 'selfJoin', sj), 1, now());
  r := public._join_waiting(g, '9000978003');
  fails := fails || pg_temp.t978_is('newer open wins', (r ? 'joinWaiting')::text, 'true'); checks := checks + 1;

  -- 5. Marked lost by the desk WITHOUT Decline (Enquiries -> Mark lost): nothing to tell.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't978-lost', jsonb_build_object('name', 'Lost Person', 'phone', '+919000978004', 'status', 'lost', 'lostReason', 'price', 'selfJoin', sj), 1);
  r := public._join_waiting(g, '9000978004');
  fails := fails || pg_temp.t978_is('plain lost silent', r::text, '{}'); checks := checks + 1;

  -- 6. A decline older than 30 days: nothing.
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at) values
    (g, 'enquiry', 't978-stale', jsonb_build_object('name', 'Stale Person', 'phone', '+919000978005', 'status', 'lost',
       'selfJoin', sj, 'declined', jsonb_build_object('at', ms)), 1, now() - interval '31 days');
  r := public._join_waiting(g, '9000978005');
  fails := fails || pg_temp.t978_is('stale silent', r::text, '{}'); checks := checks + 1;

  -- 7. Another number: nothing.
  r := public._join_waiting(g, '9000978099');
  fails := fails || pg_temp.t978_is('other number', r::text, '{}'); checks := checks + 1;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
