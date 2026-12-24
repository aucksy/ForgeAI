-- 0191 R-1234 F567 (24 Dec 2026): an alert that the database could not make is written down, so HQ can tell the owner.
-- Plan: openspec/changes/failed-alerts-are-seen.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0175, 0178 and 0179.
-- Test: supabase/tests/0191_failed_alerts.sql.
--
-- WHY: every function that makes a bell alert or a phone pop-up catches its own error, so that a payment, an order or a
--   message is never lost because of an alert. It then wrote only a "warning" in the database log. Nobody reads that log,
--   and it is gone after a day.
--
-- WHAT:
--   1. public.server_faults: one row for each time. Only the name of the function and the 5-letter error code: no gym, no
--      person, no text of the error (that text can hold what somebody typed). 30 days (keep_rules).
--   2. public._fault(name, code) writes that row. It never raises, and it stops at 200 rows an hour for each function, so a
--      fault in a big import cannot fill the database. A plain new row each time: no two savers ever wait for each other.
--   3. Every function that says "raise warning" in an error handler now calls _fault first. The file does it by itself, from
--      what each function is on that day, so it brings no old body back. One is left out: hq_door_punch_purge
--      says "busy, next time", which is no fault.
--   4. hq_system answers `faults`: how many in 24 hours, the last time, and the names of 7 days.
--
-- A LATER FILE that replaces one of these functions must keep the _fault line: the test goes red without it.
-- AFTER EACH LATER LIVE FILE (also one with a lower number) run check 1 of the test on the live database. When it names a
--   function, run ONLY the block "the functions that caught an error in silence" again, never this whole file: it would
--   bring back this version of hq_system.
--
-- Undo: the functions may stay as they are. To stop the rows: create or replace function public._fault(text, text) with an
--   empty body.

set lock_timeout = '3s';

create table if not exists public.server_faults (
  fault_id bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  fn       text not null check (length(fn) between 1 and 80),
  state    text not null check (state ~ '^[0-9A-Z]{5}$')
);
create index if not exists server_faults_at on public.server_faults(at desc);
alter table public.server_faults enable row level security;
revoke all on public.server_faults from public, anon, authenticated;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('server_faults', 'age', 'at', 30, null, null)
  on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
    keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

create or replace function public._fault(p_fn text, p_state text) returns void
  language plpgsql volatile security definer set search_path = public as $$
begin
  -- 0175 lets this one give up after 1 second when a gym is busy; the next save does it. No fault.
  if p_fn = '_alert_joined_words' and p_state = '55P03' then return; end if;
  if (select count(*) from (select 1 from public.server_faults where at > now() - interval '1 hour' and fn = p_fn limit 200) x) >= 200 then
    return;
  end if;
  insert into public.server_faults(fn, state) values (left(p_fn, 80), p_state);
exception when others then
  null; -- the caller already saves somebody's payment or message; nothing here may stop that
end $$;
revoke all on function public._fault(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ the functions that caught an error in silence
do $$
declare f record; def text;
begin
  for f in
    select p.oid, p.proname::text as name
      from pg_proc p join pg_language l on l.oid = p.prolang
     where p.pronamespace = 'public'::regnamespace and l.lanname = 'plpgsql' and p.prokind = 'f'
       and p.prosrc ~ 'raise warning ''' and p.prosrc !~ '_fault\('
       and p.proname <> 'hq_door_punch_purge'
     order by p.proname
  loop
    def := regexp_replace(pg_get_functiondef(f.oid), 'raise warning ''',
                          format('perform public._fault(%L, sqlstate); raise warning ''', left(f.name, 80)), 'g');
    execute def;
  end loop;
end $$;

-- ------------------------------------------------------------------ HQ reads it once an hour (0026's; new: faults)
create or replace function public.hq_system(p_actor text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  perform public._hq_guard();
  out := jsonb_build_object(
    'dbBytes', pg_database_size(current_database()),
    'dbLimitBytes', 500 * 1024 * 1024,
    'gyms', (select count(*) from public.gyms),
    'gymsNew7', (select count(*) from public.gyms where created_at > now() - interval '7 days'),
    'membersRegister', (select count(*) from public.crm_records where kind = 'member' and not deleted),
    'membersApp', (select count(*) from public.gym_members where left_at is null),
    'liveDevices', (select count(*) from public.gym_sessions where ended_at is null and last_seen_at > now() - interval '30 days'),
    'auditRows', (select count(*) from public.hq_audit),
    'faults', jsonb_build_object(
      'day', (select count(*) from public.server_faults where at > now() - interval '24 hours'),
      'last', (select max(at) from public.server_faults),
      'week', (select coalesce(jsonb_agg(jsonb_build_object('fn', x.fn, 'state', x.state, 'n', x.n) order by x.n desc, x.fn, x.state), '[]'::jsonb)
                 from (select fn, state, count(*) as n from public.server_faults
                        where at > now() - interval '7 days' group by fn, state order by count(*) desc, fn, state limit 10) x)));
  perform public._hq_log(p_actor, 'view_system', null, null, '{}'::jsonb);
  return out;
end $$;
revoke all on function public.hq_system(text) from public, anon, authenticated;
grant execute on function public.hq_system(text) to service_role;

notify pgrst, 'reload schema';
