-- 0230 (29 Dec 2026, F658). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Needs 0075, 0076, 0136, 0193, 0197. Test: supabase/tests/0230_stopped_coming_alert.sql.
--
-- THE DAILY ALERT "a member stopped coming". Between 10:00 and 12:00 India time a job looks at each gym one time. When a member
-- is new on the list "Stopped coming", the owner and the desk get ONE alert with a number, never a name.
--
-- 1. WHO IS ON THE LIST. _stopped_members(gym, day) is the same rule as atRiskList in the admin app
--    (apps/dashboard/src/crm/logic/attendance.ts). It gives the record ids only. supabase/tests/stopped-coming-cases.json holds
--    made-up gyms with the answer of the admin app; the test of this file must give the same members. A change of the rule goes
--    into both.
-- 2. WHO IS NEW. No row in gym_stopped_told; or a visit since told_on, and told_on is 7 days or more ago. Whoever is told had
--    no visit on that day and the day before, so a visit with one of these two dates came in later (the desk was offline).
-- 3. TOO FEW CHECK-INS. No visit at this branch yesterday and the day before, or the last 7 days have less than half of the
--    visits of a usual week: the gym's records are not complete, so nobody is named and the gym waits. The same in the first
--    14 days of its check-ins: a member who joined before them looks as if they came too little.
-- 4. THE OWNER'S CHOICE. gym_alert_settings.stopped: 'daily' (default), 'weekly' (from Monday), 'off'.
-- 5. FAULTS. Each gym is its own block. When its alert cannot be made, nothing of this gym is kept and the next gym goes on;
--    gym_stopped_runs.fault holds the code of the error. A time limit that stops one gym ends the run, and keeps the others.
-- 6. ORDER OF THE LIVE STEPS. The admin app first (it knows the new kind), then this file.
--
-- UNDO: select cron.unschedule('mettleup-stopped-coming'); delete from public.gym_alerts where kind = 'stopped_coming';
--   Then 0197's owner_alert_settings MUST be run again: without it Settings still promises the alert. The tables, the two
--   columns, the kind and 0193's _alert_needs may stay. Whoever drops the tables deletes their two rows in keep_rules first.

begin;
set local lock_timeout = '3s';

-- ------------------------------------------------------------------ tables
-- One row for each member who was counted in an alert. The key is the record id of the gym's own list; no name, no number.
create table if not exists public.gym_stopped_told (
  gym_id     uuid not null references public.gyms(gym_id) on delete cascade,
  member_key text not null check (length(member_key) between 1 and 64),
  told_on    date not null,
  primary key (gym_id, member_key)
);
alter table public.gym_stopped_told enable row level security;
revoke all on public.gym_stopped_told from public, anon, authenticated;

create table if not exists public.gym_stopped_runs (
  gym_id    uuid primary key references public.gyms(gym_id) on delete cascade,
  -- The last day this gym was finished, the last day its list was really read, the last try, the last alert.
  last_on   date,
  looked_on date,
  tried_at  timestamptz,
  told_on   date,
  fault     text,
  fault_at  timestamptz
);
alter table public.gym_stopped_runs enable row level security;
revoke all on public.gym_stopped_runs from public, anon, authenticated;

alter table public.gym_alert_settings add column if not exists stopped text not null default 'daily';
alter table public.gym_alert_settings add column if not exists stopped_from date;
alter table public.gym_alert_settings drop constraint if exists gym_alert_settings_stopped_check;
alter table public.gym_alert_settings add constraint gym_alert_settings_stopped_check check (stopped in ('daily', 'weekly', 'off'));

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('gym_stopped_told', 'gym_fn', null, null, '_stopped_tidy', null),
  ('gym_stopped_runs', 'linked', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, run_fn = excluded.run_fn;

-- Each night (hq_keep_rules_run): the rows of members whose record is deleted or gone.
create or replace function public._stopped_tidy(p_gym uuid) returns void
  language sql volatile security definer set search_path = public as $$
  delete from public.gym_stopped_told t
   where t.gym_id = p_gym
     and not exists (select 1 from public.crm_records r
                      where r.gym_id = t.gym_id and r.kind = 'member' and r.id = t.member_key and not r.deleted)
$$;

-- ------------------------------------------------------------------ the new kind of alert
do $$
declare c record; kind_done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c' loop
    if c.def like '%trainer_question%' then
      if position('''stopped_coming''' in c.def) = 0 then
        execute format('alter table public.gym_alerts drop constraint %I', c.conname);
        execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                       regexp_replace(c.def, '\](\)+)\s*$', ', ''stopped_coming''::text]\1'));
      end if;
      kind_done := true;
    end if;
  end loop;
  if not kind_done then raise exception '0230: the gym_alerts kind check was not found'; end if;
end $$;

-- 0193's text plus 'stopped_coming': it leaves the number of the bell when it was seen.
create or replace function public._alert_needs(p_kind text, p_route text) returns text
  language sql immutable set search_path = public as $$
  select case when p_kind in ('paid_online', 'report_sent', 'member_joined', 'ai_credits_low', 'ai_members_limit', 'test_alert',
                              'fee_due', 'new_pin_ask', 'owner_back', 'plan_paid', 'stopped_coming')
                or (p_kind = 'friend_referred' and coalesce(p_route, '') <> '/enquiries')
              then 'info' else 'action' end
$$;
revoke all on function public._alert_needs(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ who is on the list (attendance.ts, membership.ts, pt.ts)
-- coverageEndsOn: the last day of the plans that follow each other from p_day on; null when no plan covers p_day.
create or replace function public._stopped_cover_end(p_st date[], p_en date[], p_day date) returns date
  language plpgsql immutable set search_path = public as $$
declare v_end date; v_next date;
begin
  select max(x.e) into v_end from unnest(p_st, p_en) as x(s, e) where x.s <= p_day and x.e >= p_day;
  while v_end is not null loop
    select max(x.e) into v_next from unnest(p_st, p_en) as x(s, e) where x.s <= v_end + 1 and x.e > v_end;
    exit when v_next is null;
    v_end := v_next;
  end loop;
  return v_end;
end $$;

-- coverageStartsOn: the first day of the same run of plans.
create or replace function public._stopped_cover_start(p_st date[], p_en date[], p_day date) returns date
  language plpgsql immutable set search_path = public as $$
declare v_start date; v_prev date;
begin
  select min(x.s) into v_start from unnest(p_st, p_en) as x(s, e) where x.s <= p_day and x.e >= p_day;
  while v_start is not null loop
    select min(x.s) into v_prev from unnest(p_st, p_en) as x(s, e) where x.e >= v_start - 1 and x.s < v_start;
    exit when v_prev is null;
    v_start := v_prev;
  end loop;
  return v_start;
end $$;

-- freezesOf: the saved freezes of a plan, and the one that stands only in extraDaysAt and in a line of the notes.
-- p = {f: freezes, at: extraDaysAt, x: extraDays, n: notes}. Times are epoch ms.
create or replace function public._stopped_freezes(p jsonb) returns table(at_ms numeric, fr date, too date, app boolean)
  language plpgsql stable set search_path = public as $$
declare v_at numeric; r record; v_line text; m text[]; v_days numeric; v_reason text; v_newest boolean := false;
begin
  if jsonb_typeof(p->'at') = 'number' then v_at := (p->>'at')::numeric; end if;
  if jsonb_typeof(p->'f') = 'array' then
    for r in select case when jsonb_typeof(x->'at') = 'number' then (x->>'at')::numeric end as a, public._iso_day(x->>'from') as b,
                    public._iso_day(x->>'to') as c, coalesce(x->>'app', 'false') = 'true' as d
               from jsonb_array_elements(p->'f') x loop
      if r.a >= v_at then v_newest := true; end if;
      if r.a is not null and r.b is not null and r.c is not null then
        at_ms := r.a; fr := r.b; too := r.c; app := r.d;
        return next;
      end if;
    end loop;
  end if;
  if v_at is null or v_newest then return; end if;
  foreach v_line in array string_to_array(coalesce(p->>'n', ''), E'\n') loop
    m := regexp_match(btrim(v_line, E' \t\r'), '^\+(\d{1,5}) days \((.*)\): (\d{4}-\d{2}-\d{2}) -> (\d{4}-\d{2}-\d{2})$');
    if m is not null and m[2] !~ '^Reward - (Workout offer|Gym challenge)' then v_days := m[1]::numeric; v_reason := m[2]; end if;
  end loop;
  if v_reason is null or btrim(v_reason) ~* '^(Gift|Reward)\M' then return; end if;
  if jsonb_typeof(p->'x') = 'number' then v_days := (p->>'x')::numeric; end if;
  at_ms := v_at;
  fr := (to_timestamp(v_at / 1000.0) at time zone 'Asia/Kolkata')::date;
  too := fr + v_days::int;
  app := false;
  return next;
end $$;

-- atRiskList: the record ids of the members on the list "Stopped coming" of this gym on this day.
-- nestloop off: the database guesses how long the lists are, and after a wrong guess it compares each member with each member
-- (2,000 members: 7 seconds, not 2). jit off belongs to it: the switch makes small steps look dear, and jit would start for them.
create or replace function public._stopped_members(p_gym uuid, p_day date) returns setof text
  language plpgsql stable security definer set search_path = public set enable_nestloop = off set jit = off as $$
declare
  w0 date := p_day - 55;                                   -- RHYTHM_WINDOW_DAYS 56
  v_mid text[]; v_on date[]; v_away boolean[];             -- every visit
  v_days date[]; v_quiet date[] := '{}';                   -- days the gym was open; days it was closed
  s_st date[] := '{}'; s_en date[] := '{}';
  v_first date; v_began boolean; v_few boolean;
  a date; b date; i int; n1 int; n2 int; n3 int;
  m record; f record;
  g_st date[]; g_en date[]; g_fz jsonb[]; vd date[];
  r_from date[]; r_end date[]; r_over boolean[];
  v_until date; v_run date; v_covered int; v_total int; v_since int; v_tenure int; v_freeze int; v_gone int;
  v_hand date; v_to date; v_count date; v_back date; v_second date; v_last date; v_by boolean;
  v_running boolean; v_sample date[]; v_mid_gap numeric; v_usual numeric; v_limit int; v_expect int;
begin
  -- "materialized" here and below: each date is read one time and each list is made one time. A big gym needs this.
  with x as materialized (
    select r.data->>'memberId' as mid, public._iso_day(r.data->>'visitedOn') as d, coalesce(r.data->>'atGymId', '') <> '' as away
      from public.crm_records r where r.gym_id = p_gym and r.kind = 'visit' and not r.deleted)
  select array_agg(x.mid), array_agg(x.d), array_agg(x.away) into v_mid, v_on, v_away
    from x
   where x.d is not null and x.mid is not null;

  -- isRegisterInUse: 5 days with a visit in the 56 days.
  select count(distinct x.d) into n1 from unnest(v_on) as x(d) where x.d between w0 and p_day;
  if n1 < 5 then return; end if;
  select min(x.d) into v_first from unnest(v_on) as x(d);
  v_began := p_day - v_first < 14;

  -- quietDays: 3 or more days in a row with no visit at this branch, when the gym was open on most days before.
  select array_agg(x.d order by x.d) into v_days
    from (select distinct y.d from unnest(v_on, v_away) as y(d, away) where y.d <= p_day and not y.away) x;
  if coalesce(cardinality(v_days), 0) >= 5 then
    for i in 1 .. cardinality(v_days) loop
      a := v_days[i] + 1;
      b := coalesce(v_days[i + 1], p_day) - 1;
      if b - a + 1 >= 3 then s_st := s_st || a; s_en := s_en || b; end if;
    end loop;
    for i in 1 .. cardinality(s_st) loop
      continue when s_en[i] < p_day - 366;
      a := greatest(v_days[1], s_st[i] - 56);
      select count(*) into n1 from unnest(v_days) as x(d) where x.d >= a and x.d < s_st[i];
      select count(*) into n2 from unnest(s_st) as x(d) where x.d >= a and x.d < s_st[i];
      select count(*) into n3 from unnest(v_quiet) as x(d) where x.d >= a and x.d < s_st[i];
      continue when n1 < 5 or n1 * 2 < (s_st[i] - a) - n3 or n2 > 1;
      v_quiet := v_quiet || array(select s_st[i] + k from generate_series(0, s_en[i] - s_st[i]) as k);
    end loop;
  end if;

  -- fewAreCheckedIn: 10 or more paying members, and fewer than half of them were seen in the 56 days.
  with cov as materialized (
    select distinct p.data->>'memberId' as mid from public.crm_records p
     where p.gym_id = p_gym and p.kind = 'membership' and not p.deleted and coalesce(p.data->>'cancelled', 'false') <> 'true'
       and public._iso_day(p.data->>'startsOn') <= p_day and public._iso_day(p.data->>'endsOn') >= p_day),
  seen as materialized (select distinct x.mid from unnest(v_mid, v_on) as x(mid, d) where x.d between w0 and p_day)
  select count(*) >= 10 and count(seen.mid) * 2 < count(*) into v_few
    from public.crm_records r
    join cov on cov.mid = r.id
    left join seen on seen.mid = r.id
   where r.gym_id = p_gym and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
     and not (coalesce(jsonb_typeof(r.data->'passCompany'), '') = 'string' and r.data->>'passCompany' ~ '\S');

  for m in
    with p as materialized (
            select q.mid, array_agg(q.s order by q.s, q.id) as st, array_agg(q.e order by q.s, q.id) as en,
                   array_agg(q.pt order by q.s, q.id) as pt, array_agg(q.fz order by q.s, q.id) as fz
              from (select x.data->>'memberId' as mid, x.id, public._iso_day(x.data->>'startsOn') as s, public._iso_day(x.data->>'endsOn') as e,
                           case when jsonb_typeof(x.data->'ptSessions') = 'number' then (x.data->>'ptSessions')::numeric > 0 else false end as pt,
                           case when jsonb_typeof(x.data->'freezes') = 'array' or jsonb_typeof(x.data->'extraDaysAt') = 'number'
                                then jsonb_build_object('f', x.data->'freezes', 'at', x.data->'extraDaysAt', 'x', x.data->'extraDays', 'n', x.data->'notes') end as fz
                      from public.crm_records x
                     where x.gym_id = p_gym and x.kind = 'membership' and not x.deleted and coalesce(x.data->>'cancelled', 'false') <> 'true') q
             where q.s is not null and q.e is not null
             group by q.mid
            having bool_or(q.s <= p_day and q.e >= p_day)),
    v as materialized (select x.mid, array_agg(distinct x.d order by x.d desc) as vd from unnest(v_mid, v_on) as x(mid, d) group by x.mid)
    select r.id, public._iso_day(r.data->>'joinedOn') as joined, coalesce(v.vd, '{}') as vd, p.st, p.en, p.pt, p.fz
      from public.crm_records r
      join p on p.mid = r.id
      left join v on v.mid = r.id
     where r.gym_id = p_gym and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
       and not (coalesce(jsonb_typeof(r.data->'passCompany'), '') = 'string' and r.data->>'passCompany' ~ '\S')
  loop
    vd := m.vd;
    v_total := cardinality(vd);
    v_since := p_day - vd[1];
    continue when v_since <= 1;                            -- RECENT_VISIT_GRACE_DAYS

    -- gymTerms: the gym plans; the PT packs only when there is no gym plan.
    if false = any(m.pt) then
      select array_agg(x.s order by x.n), array_agg(x.e order by x.n), array_agg(x.fz order by x.n) into g_st, g_en, g_fz
        from unnest(m.st, m.en, m.pt, m.fz) with ordinality as x(s, e, pt, fz, n) where not x.pt;
    else
      g_st := m.st; g_en := m.en; g_fz := m.fz;
    end if;
    v_until := public._stopped_cover_end(g_st, g_en, p_day);
    continue when v_until is null;
    -- EXPIRING_WINDOW_DAYS: a plan that ends in 7 days or less, with no next plan booked, is on the renewal list.
    continue when v_until - p_day <= 7 and not exists (select 1 from unnest(g_st) as x(s) where x.s > v_until);

    select count(*) into v_covered from generate_series(0, 55) as k
     where exists (select 1 from unnest(m.st, m.en) as x(s, e) where p_day - k between x.s and x.e);
    continue when v_covered < 7;                           -- MIN_COVERED_DAYS

    v_tenure := greatest(0, p_day - coalesce(m.joined, p_day));
    v_run := public._stopped_cover_start(g_st, g_en, p_day);

    -- freezeRuns: a freeze ends at the second visit after the member came back, else on its last day.
    r_from := '{}'; r_end := '{}'; r_over := '{}'; v_hand := null;
    if exists (select 1 from unnest(g_fz) as x(j) where x.j is not null) then
      for f in
        select x.e as plan_end, y.at_ms, y.fr, y.too, y.app
          from unnest(g_en, g_fz) with ordinality as x(e, fz, n)
          cross join lateral public._stopped_freezes(x.fz) y
         where x.fz is not null and x.e >= v_run and y.fr <= p_day
           and (to_timestamp(y.at_ms / 1000.0) at time zone 'Asia/Kolkata')::date <= p_day
         order by y.fr, y.at_ms, x.n
      loop
        v_to := case when not f.app and v_hand is not null and f.fr < v_hand then f.too + (v_hand - f.fr) else f.too end;
        v_count := f.fr + 1;
        if not f.app then
          select min(z.d) into v_back
            from (select x.d, lag(x.d) over (order by x.d) as before from unnest(vd) as x(d)) z
           where z.before is not null and z.d - z.before >= 8 and z.d >= f.fr - (v_to - f.fr);      -- BACK_AFTER_DAYS
          v_count := case when v_back is null then null else greatest(v_back, v_count) end;
        end if;
        v_second := null;
        if v_count is not null then
          select x.d into v_second from unnest(vd) as x(d) where x.d >= v_count order by x.d offset 1 limit 1;
        end if;
        v_last := least(v_to, coalesce(public._stopped_cover_end(g_st, g_en, f.fr), f.plan_end));
        v_by := v_second is not null and v_second <= v_last;
        if v_by then v_last := v_second; end if;
        continue when v_last < f.fr;
        r_from := r_from || f.fr; r_end := r_end || v_last;
        r_over := r_over || (case when v_by then p_day >= v_last else p_day > v_last end);
        if not f.app then v_hand := greatest(v_hand, v_last); end if;
      end loop;
    end if;

    -- awayFacts: days away since the last visit, the start of the plans or the end of a freeze; closed days do not count.
    v_running := false = any(r_over);
    v_count := greatest(coalesce(vd[1], m.joined, p_day), v_run);
    for i in 1 .. cardinality(r_end) loop
      if r_over[i] then v_count := greatest(v_count, r_end[i]); end if;
    end loop;
    select count(*) into n1 from unnest(v_quiet) as x(d) where x.d > v_count and x.d <= p_day;
    v_gone := case when v_running then 0 else greatest(0, p_day - v_count - n1) end;
    continue when v_gone < coalesce(v_since, v_tenure) and v_gone + 1 < 7;

    -- riskBandFor. A new member with few visits: 1 visit for each week of the plan, at most 4.
    v_expect := 0;
    if v_tenure <= 30 and v_total < 4 then
      select count(*) into v_freeze from generate_series(0, 55) as k
       where (p_day - k = any(v_quiet) or exists (select 1 from unnest(r_from, r_end) as x(s, e) where p_day - k between x.s and x.e))
         and exists (select 1 from unnest(m.st, m.en) as x(s, e) where p_day - k between x.s and x.e);
      n2 := v_covered - v_freeze;
      if n2 >= 7 then v_expect := greatest(1, least(4, round(n2 / 7.0)::int)); end if;
    end if;
    if v_total >= v_expect then
      if v_since is null then
        continue when v_tenure > 30 and v_began;           -- the register is new: nobody is "never seen" yet
      else
        -- absenceThreshold: 2.5 times the usual gap; at least 10 days, 7 for a member who comes often, 12 when not known.
        v_sample := array(select x.d from unnest(vd) with ordinality as x(d, n) where p_day - x.d <= 180 order by x.n limit 8);
        if cardinality(v_sample) < 4 then
          v_limit := 12;
        else
          select percentile_cont(0.5) within group (order by v_sample[k] - v_sample[k + 1]) into v_mid_gap
            from generate_series(1, cardinality(v_sample) - 1) as k;
          select avg(x.gap) into v_usual
            from (select v_sample[k] - v_sample[k + 1] as gap from generate_series(1, cardinality(v_sample) - 1) as k) x
           where x.gap <= greatest(10, v_mid_gap * 2.5);
          v_limit := greatest(case when coalesce(v_usual, v_mid_gap) <= 2.5 then 7 else 10 end, ceil(v_mid_gap * 2.5)::int);
        end if;
        continue when v_gone < v_limit;
      end if;
    end if;
    continue when v_few and v_total < 4;
    return next m.id;
  end loop;
end $$;

-- ------------------------------------------------------------------ the job
-- Each run takes at most 5 gyms that are not finished today, the one that waits longest first. Gives the number of alerts.
create or replace function public.stopped_alerts_run(p_now timestamptz default now()) returns int
  language plpgsql security definer set search_path = public as $$
declare
  d date := (p_now at time zone 'Asia/Kolkata')::date;
  t time := (p_now at time zone 'Asia/Kolkata')::time;
  g record; n1 int; n2 int; n3 int; v_first date; v_new text[]; v_tag text; v_line text; made int := 0;
begin
  if t < time '10:00' or t >= time '12:00' then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('mettleup-stopped-coming')) then return 0; end if;

  for g in
    select y.gym_id, coalesce(s.stopped, 'daily') as how, s.stopped_from, r.looked_on, r.told_on
      from public.gyms y
      left join public.gym_alert_settings s on s.gym_id = y.gym_id
      left join public.gym_stopped_runs r on r.gym_id = y.gym_id
     where r.last_on is null or r.last_on < d
     order by r.tried_at nulls first, y.gym_id
     limit 5
  loop
    begin
      insert into public.gym_stopped_runs(gym_id, tried_at) values (g.gym_id, p_now)
        on conflict (gym_id) do update set tried_at = excluded.tried_at;

      -- The owner's choice. 'weekly': one look in each week, from Monday on.
      if g.how = 'off' or g.stopped_from > d or (g.how = 'weekly' and g.looked_on >= d - (extract(isodow from d)::int - 1)) then
        update public.gym_stopped_runs set last_on = d where gym_id = g.gym_id;
        continue;
      end if;

      -- Too few check-ins at this branch: wait. A usual week = the 28 days before the last 7 (a register of 21 days or more).
      with x as materialized (
        select public._iso_day(r.data->>'visitedOn') as v from public.crm_records r
         where r.gym_id = g.gym_id and r.kind = 'visit' and not r.deleted and coalesce(r.data->>'atGymId', '') = '')
      select count(*) filter (where x.v >= d - 2), count(*) filter (where x.v >= d - 7), count(*) filter (where x.v between d - 35 and d - 8), min(x.v)
        into n1, n2, n3, v_first
        from x
       where x.v < d;
      continue when n1 = 0 or d - v_first < 14 or (d - v_first >= 21 and n2 * 8 < n3);

      select array_agg(x.id) into v_new
        from public._stopped_members(g.gym_id, d) as x(id)
        left join public.gym_stopped_told o on o.gym_id = g.gym_id and o.member_key = x.id
       where o.member_key is null
          or (o.told_on <= d - 7 and exists (
               select 1 from public.crm_records r
                where r.gym_id = g.gym_id and r.kind = 'visit' and not r.deleted and r.data->>'memberId' = x.id
                  and public._iso_day(r.data->>'visitedOn') >= o.told_on - 1 and public._iso_day(r.data->>'visitedOn') <= d));
      n1 := coalesce(cardinality(v_new), 0);

      if n1 > 0 then
        insert into public.gym_stopped_told(gym_id, member_key, told_on) select g.gym_id, x.id, d from unnest(v_new) as x(id)
          on conflict (gym_id, member_key) do update set told_on = excluded.told_on;
        v_line := n1 || case when g.told_on is null then '' else ' more' end || case when n1 = 1 then ' member is' else ' members are' end
          || ' on your “Stopped coming” list. Open it to see who, and send them a message.';
        v_tag := 'stopped:' || g.gym_id || ':' || to_char(d, 'YYYY-MM-DD');
        perform public._alert(g.gym_id, 'stopped_coming', to_char(d, 'YYYY-MM-DD'), v_tag, 'all', true, v_line, '/attendance/risk');
        -- _alert says nothing when it fails. No row: take everything of this gym back.
        if not exists (select 1 from public.gym_alerts where tag = v_tag) then raise exception 'ALERT_NOT_MADE'; end if;
        delete from public.gym_alerts where gym_id = g.gym_id and kind = 'stopped_coming' and tag <> v_tag;
        update public.gym_stopped_runs set told_on = d where gym_id = g.gym_id;
      end if;
      update public.gym_stopped_runs set last_on = d, looked_on = d where gym_id = g.gym_id;
      if n1 > 0 then made := made + 1; end if;
    exception when query_canceled or others then
      perform public._fault('stopped_alerts_run', sqlstate); raise warning 'stopped_coming alert for % not made: %', g.gym_id, sqlerrm;
      insert into public.gym_stopped_runs(gym_id, tried_at, fault, fault_at)
        values (g.gym_id, p_now, case when sqlerrm = 'ALERT_NOT_MADE' then sqlerrm else sqlstate end, p_now)
        on conflict (gym_id) do update set tried_at = excluded.tried_at, fault = excluded.fault, fault_at = excluded.fault_at;
      -- "others" does not hold a time limit (57014). This gym stands last now; the next run goes on with the others.
      if sqlstate = '57014' then exit; end if;
    end;
  end loop;
  return made;
end $$;

-- ------------------------------------------------------------------ the admin app
-- The members who were in an alert of the last 7 days: "Just added" on the list. Record ids only.
create or replace function public.owner_stopped_new(p_key text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  return jsonb_build_object('ok', true, 'ids', coalesce(
    (select jsonb_agg(t.member_key order by t.member_key) from public.gym_stopped_told t where t.gym_id = g and t.told_on > d - 7), '[]'::jsonb));
end $$;

-- 0197's text plus 'stopped'.
create or replace function public.owner_alert_settings(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  s public.gym_alert_settings;
begin
  select * into s from public.gym_alert_settings where gym_id = g;
  return jsonb_build_object('ok', true, 'mode', coalesce(s.mode, 'daily'), 'minute', coalesce(s.minute, 660),
    'weekday', coalesce(s.weekday, 1), 'canEdit', st.staff_id is null or st.role = 'owner',
    'stopped', coalesce(s.stopped, 'daily'),
    'devices', (select count(*) from public.gym_web_push w where w.gym_id = g and public._web_push_live(w)),
    'mine', (select count(*) from public.gym_web_push w where w.gym_id = g and public._web_push_live(w)
              and w.staff_id is not distinct from st.staff_id
              and (w.staff_id is null or exists (select 1 from public.gym_sessions x
                    where x.key_hash = w.key_hash and x.last_seen_at > now() - interval '30 days'))));
end $$;

-- The owner's choice. 'weekly' begins on the next Monday (today, on a Monday before 10:00).
create or replace function public.owner_save_stopped_alert(p_key text, p_when text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  g uuid := public._people_admin(p_key);
  d date := (now() at time zone 'Asia/Kolkata')::date;
  dow int := extract(isodow from (now() at time zone 'Asia/Kolkata'))::int;
  v_from date;
begin
  if coalesce(p_when, '') not in ('daily', 'weekly', 'off') then raise exception 'INVALID'; end if;
  v_from := case when p_when <> 'weekly' or (dow = 1 and (now() at time zone 'Asia/Kolkata')::time < time '10:00') then d else d + (8 - dow) end;
  insert into public.gym_alert_settings(gym_id, stopped, stopped_from) values (g, p_when, v_from)
  on conflict (gym_id) do update set stopped = excluded.stopped, stopped_from = excluded.stopped_from, updated_at = now();
  return public.owner_alert_settings(p_key);
end $$;

-- ------------------------------------------------------------------ rights
revoke all on function public._stopped_tidy(uuid) from public, anon, authenticated;
revoke all on function public._stopped_cover_end(date[], date[], date) from public, anon, authenticated;
revoke all on function public._stopped_cover_start(date[], date[], date) from public, anon, authenticated;
revoke all on function public._stopped_freezes(jsonb) from public, anon, authenticated;
revoke all on function public._stopped_members(uuid, date) from public, anon, authenticated;
revoke all on function public.stopped_alerts_run(timestamptz) from public, anon, authenticated;
grant execute on function public.stopped_alerts_run(timestamptz) to service_role;
revoke all on function public.owner_stopped_new(text) from public;
revoke all on function public.owner_alert_settings(text) from public;
revoke all on function public.owner_save_stopped_alert(text, text) from public;
grant execute on function public.owner_stopped_new(text) to anon, authenticated;
grant execute on function public.owner_alert_settings(text) to anon, authenticated;
grant execute on function public.owner_save_stopped_alert(text, text) to anon, authenticated;

-- ------------------------------------------------------------------ the time: each 5 minutes, 04:00 to 06:59 UTC. The job itself
-- works only from 10:00 to 12:00 India time.
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-stopped-coming';
  perform cron.schedule('mettleup-stopped-coming', '*/5 4-6 * * *', 'select public.stopped_alerts_run(now())');
end $$;

notify pgrst, 'reload schema';
commit;
