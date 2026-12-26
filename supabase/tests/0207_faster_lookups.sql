-- The twelve indexes of 0207. In the repo this file is supabase/tests/0207_faster_lookups.sql.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, which undoes everything:
--   "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- CI only, never on the live database: it drops and makes indexes, and counts rows (analyze), before it undoes itself.
-- Red without 0207: the file below is not there.
begin;

create function pg_temp.t207_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The plan Postgres picks for a query, as one text.
create function pg_temp.t207_plan(p_sql text) returns text
  language plpgsql as $$
declare l text; out text := '';
begin
  for l in execute 'explain (costs off) ' || p_sql loop out := out || l || ' / '; end loop;
  return out;
end $$;

-- How often an index was read in this transaction.
create function pg_temp.t207_reads(p_index text) returns bigint
  language sql volatile as $$
  select coalesce(pg_stat_get_xact_numscans(to_regclass('public.' || p_index)), 0)
$$;

create temp table t207_want(name text primary key, def text not null) on commit drop;
insert into t207_want values
  ('crm_records_member_plans',       $i$crm_records USING btree (gym_id, ((data ->> 'memberId'::text))) WHERE ((kind = 'membership'::text) AND (NOT deleted))$i$),
  ('crm_records_plan_payments',      $i$crm_records USING btree (gym_id, ((data ->> 'membershipId'::text))) WHERE ((kind = 'payment'::text) AND (NOT deleted))$i$),
  ('crm_records_paid_month',         $i$crm_records USING btree (gym_id, "left"((data ->> 'paidOn'::text), 7)) WHERE ((kind = 'payment'::text) AND (NOT deleted))$i$),
  ('gym_member_days_member',         'gym_member_days USING btree (member_id)'),
  ('gym_member_board_member',        'gym_member_board USING btree (member_id)'),
  ('gym_challenge_hits_member',      'gym_challenge_hits USING btree (member_id)'),
  ('gym_exercise_starts_member',     'gym_exercise_starts USING btree (member_id)'),
  ('gym_message_seen_member',        'gym_message_seen USING btree (member_id)'),
  ('gym_plan_requests_app_member',   'gym_plan_requests USING btree (app_member)'),
  ('gym_plan_requests_decided',      'gym_plan_requests USING btree (gym_id, decided_at) WHERE (decided_at IS NOT NULL)'),
  ('gym_report_requests_app_member', 'gym_report_requests USING btree (app_member) WHERE (app_member IS NOT NULL)'),
  ('offer_log_gym',                  'offer_log USING btree (gym_id)');

-- A small gym, so that the file runs over real rows. What must stay the same at each step: every column, and these records.
do $$
declare g uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T207 Kept', 'T207KP', 1) returning gym_id into g;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'k1', '{"fullName":"Asha Rao"}', 1),
    (g, 'membership', 'k2', '{"memberId":"k1","planName":"Monthly","priceP":1000,"joiningFeeP":0,"startsOn":"2026-12-01","endsOn":"2026-12-31"}', 1),
    (g, 'payment', 'k3', '{"memberId":"k1","membershipId":"k2","amountP":100,"receiptNo":"T207K-1","paidOn":"2026-12-01"}', 1);
end $$;
-- The rules that look at the end of a save (0021, 0212) run now: Postgres makes no index on a table while one of them waits.
set constraints all immediate;
set constraints all deferred;
create temp table t207_kept(step int, cols text, recs text) on commit drop;
create function pg_temp.t207_keep(p_step int) returns void
  language sql as $$
  insert into t207_kept select p_step,
    (select count(*) || ' ' || md5(string_agg(table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, ''), ','
       order by table_name, ordinal_position)) from information_schema.columns where table_schema = 'public'),
    (select count(*) || ' ' || md5(string_agg(to_jsonb(r)::text, ',' order by r.gym_id, r.kind, r.id)) from public.crm_records r)
$$;
select pg_temp.t207_keep(1);

-- Every index of public at each step: 1 as CI made it, 2 after the file ran again, 3 after the undo, 4 after the file again.
create temp table t207_seen(step int, name text, def text) on commit drop;
insert into t207_seen select 1, indexname, indexdef from pg_indexes where schemaname = 'public';
\ir ../migrations/0207_faster_lookups.sql
insert into t207_seen select 2, indexname, indexdef from pg_indexes where schemaname = 'public';
select pg_temp.t207_keep(2);

-- The undo lines of 0207.
drop index if exists public.crm_records_member_plans;
drop index if exists public.crm_records_plan_payments;
drop index if exists public.crm_records_paid_month;
drop index if exists public.gym_member_days_member;
drop index if exists public.gym_member_board_member;
drop index if exists public.gym_challenge_hits_member;
drop index if exists public.gym_exercise_starts_member;
drop index if exists public.gym_message_seen_member;
drop index if exists public.gym_plan_requests_app_member;
drop index if exists public.gym_plan_requests_decided;
drop index if exists public.gym_report_requests_app_member;
drop index if exists public.offer_log_gym;
insert into t207_seen select 3, indexname, indexdef from pg_indexes where schemaname = 'public';
select pg_temp.t207_keep(3);
\ir ../migrations/0207_faster_lookups.sql
insert into t207_seen select 4, indexname, indexdef from pg_indexes where schemaname = 'public';
select pg_temp.t207_keep(4);

do $$
declare
  g uuid; app uuid; w record; before bigint; p text; got text;
  fails text := ''; checks int := 0;
  d date := (now() at time zone 'Asia/Kolkata')::date;
  receipt jsonb;
begin
  -- 1. Each index is there, on the right columns, and whole.
  for w in select t.name, t.def, i.indexdef,
                  (select x.indisvalid from pg_index x where x.indexrelid = to_regclass('public.' || t.name)) as ok
             from t207_want t left join pg_indexes i on i.schemaname = 'public' and i.indexname = t.name order by t.name loop
    checks := checks + 1;
    fails := fails || pg_temp.t207_is(w.name, w.indexdef || ' ' || w.ok, 'CREATE INDEX ' || w.name || ' ON public.' || w.def || ' true');
  end loop;

  -- 2. The file run again changes no index; the undo takes away these twelve only; the file puts the same twelve back.
  for w in select * from (values ('again', 1, 2), ('back', 1, 4)) v(label, a, b) loop
    checks := checks + 1;
    select string_agg(x.name, ',') into got from (
      (select name, def from t207_seen where step = w.a except select name, def from t207_seen where step = w.b) union all
      (select name, def from t207_seen where step = w.b except select name, def from t207_seen where step = w.a)) x;
    fails := fails || pg_temp.t207_is(w.label, got, null);
  end loop;
  checks := checks + 1;
  select string_agg(x.name, ',') into got from (
    ((select name from t207_seen where step = 2 except select name from t207_seen where step = 3)
       except select name from t207_want) union all
    (select name from t207_want intersect select name from t207_seen where step = 3) union all
    (select name from t207_seen where step = 3 except select name from t207_seen where step = 2)) x;
  fails := fails || pg_temp.t207_is('undo', got, null);

  -- No table and no record changes: the file again, the undo, the file once more.
  checks := checks + 1; fails := fails || pg_temp.t207_is('kept-columns', (select count(distinct cols) || ' of ' || count(cols) from t207_kept), '1 of 4');
  checks := checks + 1; fails := fails || pg_temp.t207_is('kept-records', (select count(distinct recs) || ' of ' || count(recs) from t207_kept), '1 of 4');

  -- 3. A gym with 300 members, 600 plans (one old, one running each) and 600 receipts of Rs 1 over 12 months.
  insert into public.gyms(name, join_code, crm_version) values ('T207 Gym', 'T207GY', 1) returning gym_id into g;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'member', 'm' || i, jsonb_build_object('fullName', 'Person ' || i), 1 from generate_series(1, 300) i;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'membership', 's' || i || '-' || k,
           jsonb_build_object('memberId', 'm' || i, 'planName', 'Monthly', 'priceP', 1000, 'joiningFeeP', 0,
             'startsOn', to_char(d - case k when 1 then 400 else 30 end, 'YYYY-MM-DD'),
             'endsOn', to_char(d + case k when 1 then -310 else 60 end, 'YYYY-MM-DD')), 1
      from generate_series(1, 300) i, generate_series(1, 2) k;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'payment', 'p' || n,
           jsonb_build_object('memberId', 'm' || ((n + 1) / 2), 'membershipId', 's' || ((n + 1) / 2) || '-' || (2 - n % 2),
             'amountP', 100, 'receiptNo', 'T207-' || n,
             'paidOn', to_char(date_trunc('month', d) - make_interval(months => n % 12), 'YYYY-MM-DD')), 1
      from generate_series(1, 600) n;
  execute 'analyze public.crm_records';

  -- 4. A check-in reads one member's plans, a receipt one plan's receipts: the plan names the new index...
  p := pg_temp.t207_plan(format($q$select 1 from public.crm_records r
     where r.gym_id = %L and r.kind = 'membership' and not r.deleted and r.data->>'memberId' = 'm5'
       and coalesce(r.data->>'cancelled', 'false') <> 'true'
       and r.data->>'startsOn' <= %L and r.data->>'endsOn' >= %L$q$, g, d::text, d::text));
  checks := checks + 1; if p not like '%crm_records_member_plans%' then fails := fails || ' checkin-plan:' || p; end if;
  p := pg_temp.t207_plan(format($q$select sum(public._num(data->'amountP')) from public.crm_records
     where gym_id = %L and kind = 'payment' and not deleted and id <> 'new' and data->>'membershipId' = 's5-2'
       and coalesce(data->>'voided', 'false') <> 'true'$q$, g));
  checks := checks + 1; if p not like '%crm_records_plan_payments%' then fails := fails || ' receipt-plan:' || p; end if;

  -- ...and the real functions read it, with the right answers.
  before := pg_temp.t207_reads('crm_records_member_plans');
  checks := checks + 1; fails := fails || pg_temp.t207_is('checkin', public._checkin_plan_ok(g, 'm5', d::text)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t207_is('checkin-nobody', public._checkin_plan_ok(g, 'nobody', d::text)::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t207_is('checkin-reads', (pg_temp.t207_reads('crm_records_member_plans') > before)::text, 'true');

  before := pg_temp.t207_reads('crm_records_plan_payments');
  receipt := jsonb_build_object('memberId', 'm5', 'membershipId', 's5-2', 'amountP', 900, 'receiptNo', 'T207-NEW', 'paidOn', d::text);
  begin perform public._receipt_ok(g, 'new', receipt, false); got := 'ok'; exception when others then got := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t207_is('receipt', got, 'ok');
  checks := checks + 1; fails := fails || pg_temp.t207_is('receipt-reads', (pg_temp.t207_reads('crm_records_plan_payments') > before)::text, 'true');
  begin perform public._receipt_ok(g, 'new', receipt || '{"amountP":901}', false); got := 'ok'; exception when others then got := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t207_is('receipt-over', got, 'OVER_DUE');

  -- 5. HQ's counts: this month's takings, by the month index.
  before := pg_temp.t207_reads('crm_records_paid_month');
  checks := checks + 1; fails := fails || pg_temp.t207_is('month', public._hq_gym_counts(g)->>'moneyThisMonthP', '5000');
  checks := checks + 1; fails := fails || pg_temp.t207_is('month-reads', (pg_temp.t207_reads('crm_records_paid_month') > before)::text, 'true');

  -- 6. The desk's request list: 3,000 old answers, 3 of this week, 3 that wait. Only the last six are read.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Person 1', public._hash_key('t207-' || gen_random_uuid()))
    returning member_id into app;
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, plan_id, status, created_at, decided_at)
    select g, app, 'm' || (1 + i % 300), 'renew', 'monthly', 'declined', now() - make_interval(days => 21 + i % 700),
           now() - make_interval(days => 20 + i % 700) from generate_series(1, 3000) i;
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, plan_id, status, created_at, decided_at)
    select g, app, 'm' || i, 'renew', 'monthly', 'declined', now() - interval '3 days', now() - interval '2 days' from generate_series(1, 3) i;
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, plan_id)
    select g, app, 'm' || i, 'renew', 'monthly' from generate_series(4, 6) i;
  execute 'analyze public.gym_plan_requests';
  p := pg_temp.t207_plan(format($q$select x from public.gym_plan_requests x
     where x.gym_id = %L and (x.status = 'pending' or x.decided_at > now() - interval '14 days')
     order by (x.status <> 'pending'), x.created_at limit 150$q$, g));
  checks := checks + 1; if p not like '%gym_plan_requests_decided%' then fails := fails || ' requests-plan:' || p; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
rollback;
