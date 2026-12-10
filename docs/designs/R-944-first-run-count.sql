-- R-944: how many rows the nightly keep-rules job (public.hq_keep_rules_run, migration 0136) would delete on its
-- FIRST run, one line per keep rule. READ ONLY: it only counts (no delete, no update, no audit row).
-- Written 10 Dec 2026 for the main chat, NOT run by its writer. Run it in the Supabase SQL editor before the first
-- HQ deploy that calls the job, and again right before, if days pass (the counts grow with time).
--
-- How it matches the job:
--   'age' rules: read from the LIVE public.keep_rules (so rows added by later migrations, e.g. 0139 once_keys,
--     0147 join_tickets, are counted if they are live). Same cut-off as the job: a date column is compared with
--     today in India minus keep_days; a timestamptz column with now() minus keep_days. Any other column type is
--     a rule the job would FAIL on (it logs NO_DATE_COLUMN and deletes nothing there): shown as status 'would fail'.
--   'gym_fn' rules: the job runs _mate_cleanup and _offer_tidy for every gym. Their deletes are copied below as
--     counts (same conditions as the functions in the repo; check them against the live definitions with
--     select pg_get_functiondef('public._mate_cleanup(uuid)'::regprocedure); and the same for _offer_tidy).
--     _offer_tidy also STOPS offers whose last join window is over (an update, not a delete): counted separately,
--     and the offer_* counts below include the offers that update would stop first.
--   'job', 'linked', 'account', 'config' rules: the job does not touch them (not listed).
-- statement_timeout keeps a slow count from holding the database; run in a quiet hour.
set statement_timeout = '60s';

with
age_rules as (
  select k.table_name, k.age_column, k.keep_days, k.notice_line, c.data_type
    from public.keep_rules k
    left join information_schema.columns c
      on c.table_schema = 'public' and c.table_name = k.table_name and c.column_name = k.age_column
   where k.kind = 'age'
),
age_counts as (
  select a.table_name                                   as rule,
         'age: ' || a.age_column || ' older than ' || a.keep_days || ' days' as keep_rule,
         a.notice_line,
         case when a.data_type in ('date', 'timestamp with time zone') then 'counted' else 'would fail (column ' ||
              coalesce(a.data_type, 'missing') || ')' end as status,
         case
           when a.data_type = 'date' then
             (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I where %I < %L::date',
               a.table_name, a.age_column, (now() at time zone 'Asia/Kolkata')::date - a.keep_days), false, true, '')))[1]::text::bigint
           when a.data_type = 'timestamp with time zone' then
             (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I where %I < %L::timestamptz',
               a.table_name, a.age_column, now() - make_interval(days => a.keep_days)), false, true, '')))[1]::text::bigint
         end as would_delete
    from age_rules a
),
today as (select (now() at time zone 'Asia/Kolkata')::date as d),
-- _offer_tidy, step 1 (an update): offers it would stop tonight.
offers_after_stop as (
  select o.offer_id,
         case when o.stopped_at is null and o.join_until + o.window_days < (select d from today)
              then now() else o.stopped_at end as stopped_at,
         o.join_until, o.window_days,
         (o.stopped_at is null and o.join_until + o.window_days < (select d from today)) as stopped_tonight
    from public.gym_offers o
),
ended as (
  select offer_id, least((stopped_at at time zone 'Asia/Kolkata')::date, join_until) + window_days as last_day
    from offers_after_stop where stopped_at is not null
),
fn_counts as (
  select 'gym_mate_workouts' as rule, 'gym_fn _mate_cleanup: day older than 59 days' as keep_rule, null::text as notice_line,
         'counted' as status,
         (select count(*) from public.gym_mate_workouts where day < (select d from today) - 59) as would_delete
  union all
  select 'gym_mate_profiles', 'gym_fn _mate_cleanup: not updated for 60 days, or the member left the gym', null, 'counted',
         (select count(*) from public.gym_mate_profiles p
           where p.updated_at < now() - interval '60 days'
              or exists (select 1 from public.gym_members x
                          where x.gym_id = p.gym_id and x.member_id = p.member_id and x.left_at is not null))
  union all
  select 'gym_offers (update, not a delete)', 'gym_fn _offer_tidy: offers stopped because their last window is over', null,
         'counted', (select count(*) from offers_after_stop where stopped_tonight)
  union all
  select 'offer_days', 'gym_fn _offer_tidy: offer ended over 90 days ago', null, 'counted',
         (select count(*) from public.offer_days od join ended e using (offer_id) where e.last_day < (select d from today) - 90)
  union all
  select 'offer_members', 'gym_fn _offer_tidy: offer ended over 365 days ago', null, 'counted',
         (select count(*) from public.offer_members m join ended e using (offer_id) where e.last_day < (select d from today) - 365)
  union all
  select 'offer_log', 'gym_fn _offer_tidy: offer ended over 365 days ago', null, 'counted',
         (select count(*) from public.offer_log l join ended e using (offer_id) where e.last_day < (select d from today) - 365)
)
select rule, keep_rule, status, would_delete, notice_line from age_counts
union all
select rule, keep_rule, status, would_delete, notice_line from fn_counts
order by would_delete desc nulls first, rule;
