-- 0236 (31 Dec 2026, F673). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Needs 0189, 0198, 0208, 0217, 0222, 0223, 0225, 0230. Test: supabase/tests/0236_challenge_days_right.sql.
-- Plan: openspec/changes/challenge-days-right (D1 to D13). The admin app first, then this file, then 0237.
--
-- THE FREE DAYS OF A CHALLENGE ARE GIVEN RIGHT.
-- 1. ONE PERSON, ONE LINE (D1). Two phones of one person (the same sure record, the same first name) are one line. For each day
--    the higher number of the phones counts, never the sum.
-- 2. NEVER TWO TIMES (D2). Before the days go on a plan: did another line of this challenge give them to this person already?
-- 3. A NEW PHONE KEEPS THE COUNT (D3, D4). At a new install, or when two entries become one, the numbers of the old phone are kept
--    beside each day. A day is then never lower than its kept number, until the phone sends that day with as many workouts. All
--    other days follow the phone, as before: a deleted workout leaves at once. A second look within 15 seconds is skipped only when it
--    brings the same days. And the look on the day after a challenge of 31 days
--    (it wiped the first day) deletes nothing.
-- 4. THE WINNERS ARE FIXED AT 12 NOON of the next day, India time (D5). A phone that was offline sends its workouts before that.
-- 5. PASS MEMBERS (D6) take part, but the app never names free days to them, and no message goes out.
-- 6. THE OWNER IS TOLD (D7, D8, D12): one alert after noon, and a number for the Today page, by one rule: _challenge_line.
-- 7. "GIVE" COMES BACK (D9) after a renewal or a verification. "It was the reward" (D11) marks a line, no plan changes.
--
-- NEVER RUN 0189 OR 0217 AGAIN AFTER THIS FILE without this file after them: they write the two functions of point 3 without its line.
--
-- UNDO, the exact way: openspec/changes/challenge-days-right/undo/make-undo.sql, run before this file. By hand:
-- UNDO: select cron.unschedule('mettleup-challenge-winners'); run again: 0037's member_board_push, then 0037's member_board with the swaps
--   of 0223 and 0225; 0047's owner_challenges and _challenge_rewards with the swaps of 0223 and 0198; 0048's _challenge_results
--   (swap of 0223) and owner_confirm_challenge_reward; 0222's owner_challenge_prize_by_hand; 0208's owner_offers. For _challenge_hitters
--   drop it first, then 0223's text. _member_fresh_install and _member_join_into: take out the line with _board_new_phone (and kept_ in the join). The columns, the reasons and the kind may stay.

begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._challenge_value(public.gym_challenges, uuid)') is null
     or to_regprocedure('public.owner_challenge_prize_by_hand(text, uuid, uuid, boolean)') is null
     or to_regprocedure('public._member_join_into(uuid, uuid)') is null
     or to_regprocedure('public._near_only_days(uuid, text)') is null
     or position('0217' in coalesce((select prosrc from pg_proc where oid = to_regprocedure('public._member_fresh_install(uuid)')), '')) = 0
     or to_regprocedure('public.stopped_alerts_run(timestamptz)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gym_messages' and column_name = 'apart') then
    raise exception '0236 needs 0189, 0198, 0208, 0217, 0222, 0223 and 0230 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ columns, reasons, the kind of alert
alter table public.gym_challenges add column if not exists told_at timestamptz;
alter table public.gym_challenge_hits add column if not exists active_days int;
alter table public.gym_member_days add column if not exists kept_workouts int;
alter table public.gym_member_days add column if not exists kept_kg numeric;
alter table public.gym_member_board add column if not exists sent text;
alter table public.gym_challenge_hits drop constraint if exists gym_challenge_hits_reward_reason_check;
alter table public.gym_challenge_hits add constraint gym_challenge_hits_reward_reason_check
  check (reward_reason is null or reward_reason in ('no_plan', 'no_match', 'left', 'skipped', 'same_person', 'by_hand'));

do $$
declare c record; kind_done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c' loop
    if c.def like '%trainer_question%' then
      if position('''challenge_winners''' in c.def) = 0 then
        execute format('alter table public.gym_alerts drop constraint %I', c.conname);
        execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                       regexp_replace(c.def, '\](\)+)\s*$', ', ''challenge_winners''::text]\1'));
      end if;
      kind_done := true;
    end if;
  end loop;
  if not kind_done then raise exception '0236: the gym_alerts kind check was not found'; end if;
end $$;

-- ------------------------------------------------------------------ D1. who is one person
-- One row for each person with a workout day in the dates: the newest app member (of those with a day), and the numbers of the
-- person. `roster_id` only when the record is sure (0223's rule). With p_member: the row of that member's person, also when
-- p_member is the older phone; only the app members with the same number are read.
-- `list` + `known` say the same as _challenge_sure_roster (0105's _member_roster_pick), for all members at once: asking it 1,000
-- times took 3 seconds. The test holds the two equal.
create index if not exists gym_members_checkin_phone on public.gym_members (gym_id, (public._norm_phone(checkin_phone))) where left_at is null;
create or replace function public._challenge_people(p_gym uuid, p_from date, p_to date, p_member uuid default null)
  returns table(member_id uuid, roster_id text, workouts numeric, kg numeric, days int)
  language sql stable security definer set search_path = public as $$
  with mine as (
    select public._norm_phone(o.checkin_phone) as ph from public.gym_members o where o.member_id = p_member
  ), picked as (
    select m.member_id, m.joined_at, m.roster_id, m.name, m.checkin_phone
      from public.gym_members m where p_member is null and m.gym_id = p_gym and m.left_at is null
    union
    select m.member_id, m.joined_at, m.roster_id, m.name, m.checkin_phone
      from public.gym_members m where m.member_id = p_member and m.gym_id = p_gym and m.left_at is null
    union
    select m.member_id, m.joined_at, m.roster_id, m.name, m.checkin_phone
      from public.gym_members m
     where p_member is not null and m.gym_id = p_gym and m.left_at is null and public._norm_phone(m.checkin_phone) = (select ph from mine)
  ), who as materialized (
    select m.member_id, m.joined_at, m.roster_id as remembered, public._first_name_key(m.name) as first,
           public._norm_phone(m.checkin_phone) as ph,
           exists (select 1 from public.gym_member_days d
                    where d.gym_id = p_gym and d.member_id = m.member_id and d.day between p_from and p_to) as counts
      from picked m
  ), list as materialized (
    select r.id, public._norm_phone(r.data->>'phone') as ph, public._first_name_key(r.data->>'fullName') as first
      from public.crm_records r
     where p_member is null and r.gym_id = p_gym and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
    union all
    select r.id, public._norm_phone(r.data->>'phone'), public._first_name_key(r.data->>'fullName')
      from public.crm_records r
     where p_member is not null and r.gym_id = p_gym and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
       and public._norm_phone(r.data->>'phone') = (select ph from mine)
  ), known as (
    -- Remembered and still on the list with this number: that one. Remembered and gone: the one with the same first name. Never
    -- remembered: the only one on this number.
    select w.member_id, w.joined_at, w.counts, w.first,
           case when bool_or(l.id = w.remembered) then w.remembered
                when w.remembered is not null then case when count(l.id) filter (where l.first = w.first) = 1 then min(l.id) filter (where l.first = w.first) end
                when count(l.id) = 1 then min(l.id) end as rid
      from who w left join list l on l.ph = w.ph
     where w.counts or p_member is not null
     group by w.member_id, w.joined_at, w.counts, w.first, w.remembered
  ), sure as materialized (
    select k.member_id, k.joined_at, k.counts, k.rid,
           case when k.rid is not null then k.rid || E'\n' || coalesce(k.first, '') else k.member_id::text end as person
      from known k
  ), asked as (
    select * from sure s where p_member is null or s.person = (select x.person from sure x where x.member_id = p_member)
  ), by_day as (
    -- The same workout can be on both phones: the higher number of a day, never the sum.
    select a.person, d.day, max(d.workouts) as workouts, max(d.kg) as kg
      from asked a
      join public.gym_member_days d on d.gym_id = p_gym and d.member_id = a.member_id and d.day between p_from and p_to
     group by a.person, d.day
  ), newest as (
    select distinct on (a.person) a.person, a.member_id, a.rid from asked a
     order by a.person, a.counts desc, a.joined_at desc, a.member_id desc
  )
  select n.member_id, n.rid, coalesce(sum(b.workouts), 0)::numeric, coalesce(sum(b.kg), 0)::numeric,
         (count(*) filter (where b.workouts > 0))::int
    from newest n left join by_day b on b.person = n.person
   group by n.member_id, n.rid
$$;

-- Every app member of the person that p_member is (itself too).
create or replace function public._challenge_entries(p_gym uuid, p_member uuid) returns setof uuid
  language plpgsql stable security definer set search_path = public as $$
declare me public.gym_members; rid text; ph text;
begin
  return next p_member;
  select * into me from public.gym_members where member_id = p_member and gym_id = p_gym;
  ph := public._norm_phone(me.checkin_phone);
  if ph is null then return; end if;
  rid := public._challenge_sure_roster(me);
  if rid is null then return; end if;
  return query
    select o.member_id from public.gym_members o
     where o.gym_id = p_gym and o.left_at is null and o.member_id <> p_member and public._norm_phone(o.checkin_phone) = ph
       and public._first_name_key(o.name) is not distinct from public._first_name_key(me.name)
       and public._challenge_sure_roster(o) = rid;
end $$;

-- The record of one app member when it is sure (the rule of _challenge_people), else null.
create or replace function public._challenge_sure_roster(m public.gym_members) returns text
  language plpgsql stable security definer set search_path = public as $$
declare ph text := public._norm_phone(m.checkin_phone); rid text;
begin
  if m.member_id is null or ph is null then return null; end if;
  rid := (public._member_roster_pick(m.member_id, m.gym_id, ph)).id;
  if rid is null then return null; end if;
  if m.roster_id is null and (select count(*) from public.crm_records r
                               where r.gym_id = m.gym_id and r.kind = 'member' and not r.deleted
                                 and coalesce(r.data->>'archived', 'false') <> 'true'
                                 and public._norm_phone(r.data->>'phone') = ph) > 1 then
    return null;
  end if;
  return rid;
end $$;

-- 0223's _challenge_value: workouts and kg of the PERSON. Visits as before.
create or replace function public._challenge_value(c public.gym_challenges, p_member uuid) returns numeric
  language plpgsql stable security definer set search_path = public as $$
declare v numeric;
begin
  if c.measure = 'checkins' then
    select x.total into v from public._challenge_checkin_days(c.gym_id, c.starts_on, c.ends_on, p_member) x;
  else
    select case when c.measure = 'kg' then p.kg else p.workouts end into v
      from public._challenge_people(c.gym_id, c.starts_on, c.ends_on, p_member) p;
  end if;
  return coalesce(v, 0);
end $$;

-- 0223's _challenge_entrants: persons, and nothing is counted for a cancelled or a coming one of any kind.
create or replace function public._challenge_entrants(c public.gym_challenges) returns int
  language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  if c.cancelled_at is not null or c.starts_on > (now() at time zone 'Asia/Kolkata')::date then return 0; end if;
  if c.measure = 'checkins' then
    select count(*) into n from public._challenge_checkin_days(c.gym_id, c.starts_on, c.ends_on, null);
  else
    select count(*) into n from public._challenge_people(c.gym_id, c.starts_on, c.ends_on, null);
  end if;
  return coalesce(n, 0);
end $$;

-- 0223's _challenge_hitters: persons, and the number of days with a workout. A new column needs a new function.
drop function if exists public._challenge_hitters(public.gym_challenges);
create function public._challenge_hitters(c public.gym_challenges)
  returns table(m_id uuid, m_name text, m_phone text, total numeric, active_days int)
  language plpgsql stable security definer set search_path = public as $$
begin
  if c.measure = 'checkins' then
    return query
      select m.member_id, m.name, m.phone, x.total, null::int
        from public._challenge_checkin_days(c.gym_id, c.starts_on, c.ends_on, null) x
        join public.gym_members m on m.member_id = x.member_id
       where x.total >= c.goal;
    return;
  end if;
  return query
    select m.member_id, m.name, m.phone, case when c.measure = 'kg' then p.kg else p.workouts end, p.days
      from public._challenge_people(c.gym_id, c.starts_on, c.ends_on, null) p
      join public.gym_members m on m.member_id = p.member_id
     where case when c.measure = 'kg' then p.kg else p.workouts end >= c.goal;
end $$;

-- ------------------------------------------------------------------ D3. a new phone takes over
-- Called at a new install of the same entry (0151, 0217), and for the old entry when two become one (0189): from now on the phone can
-- have fewer workouts than the gym has. The number of each day is kept beside the day.
create or replace function public._board_new_phone(p_member uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare prev text := coalesce(current_setting('forgeai.hq', true), 'off');
begin
  perform set_config('forgeai.hq', 'on', true);  -- as 0217: the check of a paused gym lets this one line through
  update public.gym_member_days set kept_workouts = workouts, kept_kg = kg where member_id = p_member;
  -- The first push of the new phone is not skipped by the 15 seconds rule.
  update public.gym_member_board set updated_at = now() - interval '1 minute' where member_id = p_member;
  perform set_config('forgeai.hq', prev, true);
end $$;

-- ------------------------------------------------------------------ D3, D4. what a phone sends
-- 0037's text. What the phone sends replaces its last 31 days, as before. Changed: a day with a kept number (a new phone took over)
-- never goes under it. When the phone sends as many workouts for that day, it has them: the kept number goes, and from then on that
-- day follows the phone too. The phone sends today-30 to today, so nothing older is deleted (it wiped the first day of a challenge
-- of 31 days on the day after its end).
create or replace function public.member_board_push(p_key text, p_days jsonb, p_show_name boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  b public.gym_member_board;
  e jsonb; dt date; w numeric; k numeric; mark text := md5(p_days::text);
begin
  if p_show_name is null or p_days is null then raise exception 'INVALID'; end if;
  if jsonb_typeof(p_days) is distinct from 'array' then raise exception 'INVALID'; end if;
  if jsonb_array_length(p_days) > 40 then raise exception 'INVALID'; end if;
  if exists (select 1 from public.gyms where gym_id = m.gym_id and status = 'suspended') then raise exception 'SUSPENDED'; end if;

  -- Throttle: the same days and the same name switch again within 15 seconds change nothing. Other days count at once: a member opens
  -- the app, taps Finish 10 seconds later, and the workout is there (0037 skipped it, and the phone thought that it was sent).
  select * into b from public.gym_member_board where gym_id = m.gym_id and member_id = m.member_id;
  if b.member_id is not null and b.show_name = p_show_name and b.sent = mark and b.updated_at > now() - interval '15 seconds' then
    return jsonb_build_object('ok', true);
  end if;

  -- The member's row first, as a join does (0151, 0189 lock it for themselves). So a join and a push run one after the other, and a late
  -- push of the old phone stops here: its key is no longer the key of the entry.
  perform 1 from public.gym_members x
   where x.member_id = m.member_id and x.key_hash = public._hash_key(p_key) and x.left_at is null for key share;
  if not found then raise exception 'BAD_KEY'; end if;
  -- Two looks of one phone at the same moment: one after the other.
  perform pg_advisory_xact_lock(hashtext('gym_member_days:' || m.member_id::text));

  delete from public.gym_member_days
   where gym_id = m.gym_id and member_id = m.member_id and day >= today - 30 and kept_workouts is null;
  update public.gym_member_days set workouts = kept_workouts, kg = kept_kg
   where gym_id = m.gym_id and member_id = m.member_id and day >= today - 30 and kept_workouts is not null;
  for e in select value from jsonb_array_elements(p_days) loop
    if jsonb_typeof(e) is distinct from 'object'
       or jsonb_typeof(e->'d') is distinct from 'string' or (e->>'d') !~ '^\d{4}-\d{2}-\d{2}$'
       or jsonb_typeof(e->'w') is distinct from 'number' or jsonb_typeof(e->'kg') is distinct from 'number' then
      raise exception 'INVALID';
    end if;
    begin
      dt := (e->>'d')::date;
    exception when others then
      raise exception 'INVALID';
    end;
    if to_char(dt, 'YYYY-MM-DD') <> e->>'d' then raise exception 'INVALID'; end if;
    continue when dt < today - 31 or dt > today + 1;
    w := (e->>'w')::numeric;
    k := (e->>'kg')::numeric;
    continue when w > 3 or k > 60000;
    w := trunc(greatest(w, 0));
    k := round(greatest(k, 0), 1);
    continue when w = 0 and k = 0;
    insert into public.gym_member_days as had (gym_id, member_id, day, workouts, kg)
      values (m.gym_id, m.member_id, dt, w::int, k)
    on conflict (gym_id, member_id, day) do update set
      workouts = greatest(had.kept_workouts, excluded.workouts),
      kg = case when had.kept_workouts > excluded.workouts then greatest(had.kept_kg, excluded.kg) else excluded.kg end,
      kept_workouts = case when had.kept_workouts > excluded.workouts then had.kept_workouts end,
      kept_kg = case when had.kept_workouts > excluded.workouts then had.kept_kg end;
  end loop;

  insert into public.gym_member_board(gym_id, member_id, show_name, updated_at, sent)
    values (m.gym_id, m.member_id, p_show_name, now(), mark)
  on conflict (gym_id, member_id) do update set show_name = excluded.show_name, updated_at = now(), sent = excluded.sent;

  perform public._board_cleanup(m.gym_id);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ D5. noon of the next day
-- The only place that knows the hour. A test puts another body here inside its own transaction.
create or replace function public._challenge_settles_at(p_ends_on date) returns timestamptz
  language sql stable set search_path = public as $$
  select ((p_ends_on + 1)::timestamp + interval '12 hours') at time zone 'Asia/Kolkata'
$$;

-- 0048's _challenge_results with 0223's swap. Changed: not before noon; the days with a workout stay on the line.
create or replace function public._challenge_results(p_challenge uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare
  c public.gym_challenges;
  prev text := coalesce(current_setting('forgeai.hq', true), 'off');
begin
  select * into c from public.gym_challenges where id = p_challenge for update;
  if c.id is null or c.cancelled_at is not null or now() < public._challenge_settles_at(c.ends_on) then return; end if;
  if c.results_at is not null then
    perform public._challenge_rewards(c.id);  -- 0047: a paused gym's rewards, given once it is back on
    return;
  end if;
  perform set_config('forgeai.hq', 'on', true);
  insert into public.gym_challenge_hits(challenge_id, member_id, name, phone, value, reward_state, active_days)
    select c.id, h.m_id, regexp_replace(btrim(h.m_name), '\s+', ' ', 'g'), h.m_phone, h.total,
           case when c.prize_days > 0 then 'confirm' else 'none' end,  -- 0048: the owner confirms first
           h.active_days
      from public._challenge_hitters(c) h
  on conflict do nothing;
  update public.gym_challenges set results_at = now(), entrants = public._challenge_entrants(c) where id = c.id;
  perform set_config('forgeai.hq', prev, true);
  perform public._challenge_rewards(c.id);  -- 0047
end $$;

-- ------------------------------------------------------------------ D2, D6, D8. what "Give" would do now
-- can: ok | pass | no_plan | no_match | left. roster: the record that would get the days, or that decided about the pass.
create or replace function public._challenge_can_add(c public.gym_challenges, p_member uuid, out can text, out roster text)
  language plpgsql stable security definer set search_path = public as $$
declare m public.gym_members; who record; ms public.crm_records; r public.crm_records; matched boolean;
begin
  select * into m from public.gym_members where member_id = p_member and gym_id = c.gym_id;
  if m.member_id is null or m.left_at is not null then can := 'left'; return; end if;
  select * into who from public._offer_identity(m);
  matched := who.roster_id is not null;
  roster := coalesce(who.roster_id, public._challenge_sure_roster(m));
  if matched then
    ms := public._offer_plan(c.gym_id, roster, public._ist_today(), false);
    if ms.id is not null then can := 'ok'; return; end if;
  end if;
  if roster is not null then
    select * into r from public.crm_records x where x.gym_id = c.gym_id and x.kind = 'member' and x.id = roster and not x.deleted;
    -- A pass, and no gym plan on any day of the challenge: an old pass mark on a paying member is no pass.
    if coalesce(jsonb_typeof(r.data->'passCompany'), '') = 'string' and r.data->>'passCompany' ~ '\S'
       and not exists (select 1 from public.crm_records x
                        where x.gym_id = c.gym_id and x.kind = 'membership' and not x.deleted and x.data->>'memberId' = roster
                          and coalesce(x.data->>'cancelled', 'false') <> 'true'
                          and coalesce(case when x.data->>'ptSessions' ~ '^[0-9]{1,4}$' then (x.data->>'ptSessions')::int end, 0) = 0
                          and public._iso_day(x.data->>'startsOn') <= c.ends_on and public._iso_day(x.data->>'endsOn') >= c.starts_on) then
      can := 'pass';
      return;
    end if;
  end if;
  can := case when matched then 'no_plan' else 'no_match' end;
end $$;

-- True when another line of this challenge gave the days to the same person: by the plan that got them, by an app member that was
-- joined into this one (0151: its number and record are cleared, so only merged_into tells), or by the record of now.
create or replace function public._challenge_same_person(p_challenge uuid, p_member uuid, p_roster text) returns boolean
  language sql stable security definer set search_path = public as $$
  with recursive old(member_id) as (
    select g.member_id from public.gym_members g where g.merged_into = p_member
    union
    select g.member_id from public.gym_members g join old o on g.merged_into = o.member_id
  )
  select exists (
    select 1 from public.gym_challenge_hits h
     where h.challenge_id = p_challenge and h.member_id <> p_member and h.reward_state = 'added'
       and (h.member_id in (select member_id from old)
            or (p_roster is not null and h.given_membership_id is not null
                and exists (select 1 from public.gym_challenges c join public.crm_records x
                                on x.gym_id = c.gym_id and x.kind = 'membership' and x.id = h.given_membership_id
                             where c.id = p_challenge and x.data->>'memberId' = p_roster))
            or (p_roster is not null and h.given_membership_id is null
                and exists (select 1 from public.gym_members me join public.gym_members o on o.member_id = h.member_id
                             where me.member_id = p_member and o.left_at is null
                               and public._first_name_key(o.name) is not distinct from public._first_name_key(me.name)
                               and public._challenge_sure_roster(o) = p_roster))))
$$;

-- One line that is still open: what Give would do ('same' = that person has the days), and whether it waits for the owner. The alert,
-- the Today page and the Challenges page all use this one.
create or replace function public._challenge_line(c public.gym_challenges, h public.gym_challenge_hits, out can text, out waits boolean, out roster text)
  language plpgsql stable security definer set search_path = public as $$
begin
  waits := false;
  if c.prize_days <= 0 or c.cancelled_at is not null or h.reward_state is null or h.reward_state not in ('confirm', 'by_hand') then return; end if;
  select x.can, x.roster into can, roster from public._challenge_can_add(c, h.member_id) x;
  if can <> 'left' and public._challenge_same_person(c.id, h.member_id, roster) then can := 'same'; end if;
  waits := (h.reward_state = 'confirm' and can in ('ok', 'no_plan', 'no_match'))
        or (h.reward_state = 'by_hand' and h.reward_reason in ('no_plan', 'no_match') and can = 'ok');
end $$;

create or replace function public._challenge_waiting(p_challenge uuid) returns int
  language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.gym_challenges c
    join public.gym_challenge_hits h on h.challenge_id = c.id and h.reward_state in ('confirm', 'by_hand')
    cross join lateral public._challenge_line(c, h) l
   where c.id = p_challenge and l.waits
$$;

-- ------------------------------------------------------------------ the days and the messages
-- 0047's _challenge_rewards with 0198's own limit for prize messages. Changed: the same person never gets them two times, and a
-- winner who cannot get them yet no longer reads "You won 7 free days".
create or replace function public._challenge_rewards(p_challenge uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare
  c public.gym_challenges; g public.gyms; h public.gym_challenge_hits; m public.gym_members;
  who record; ms public.crm_records; today date := public._ist_today();
  v_old date; v_new date; v bigint; line text; prize text; head text; msg public.gym_messages;
  added uuid[] := '{}'; by_hand uuid[] := '{}';
begin
  if not exists (select 1 from public.gym_challenge_hits where challenge_id = p_challenge and reward_state = 'pending') then return; end if;
  select * into c from public.gym_challenges where id = p_challenge;
  if c.id is null then return; end if;
  -- The gym's row lock first (the order crm_push and 0025's _offer_give use), then the lines.
  select * into g from public.gyms where gym_id = c.gym_id for update;
  if g.status = 'suspended' then return; end if;
  v := coalesce(g.crm_version, 0) + 1;

  for h in select * from public.gym_challenge_hits where challenge_id = c.id and reward_state = 'pending' order by member_id for update loop
    if c.prize_days <= 0 or c.cancelled_at is not null then
      update public.gym_challenge_hits set reward_state = 'none' where challenge_id = c.id and member_id = h.member_id;
      continue;
    end if;
    select * into m from public.gym_members where member_id = h.member_id and gym_id = c.gym_id;
    if m.member_id is null or m.left_at is not null then
      update public.gym_challenge_hits set reward_state = 'by_hand', reward_reason = 'left', reward_days = c.prize_days
       where challenge_id = c.id and member_id = h.member_id;
      continue;
    end if;
    select * into who from public._offer_identity(m);
    if public._challenge_same_person(c.id, h.member_id, coalesce(who.roster_id, public._challenge_sure_roster(m))) then
      update public.gym_challenge_hits set reward_state = 'none', reward_reason = 'same_person', reward_days = c.prize_days
       where challenge_id = c.id and member_id = h.member_id;
      continue;
    end if;
    if who.roster_id is null then
      update public.gym_challenge_hits set reward_state = 'by_hand', reward_reason = 'no_match', reward_days = c.prize_days
       where challenge_id = c.id and member_id = h.member_id;
      by_hand := by_hand || m.member_id;
      continue;
    end if;
    ms := public._offer_plan(c.gym_id, who.roster_id, today, false);
    if ms.id is null then
      update public.gym_challenge_hits set reward_state = 'by_hand', reward_reason = 'no_plan', reward_days = c.prize_days
       where challenge_id = c.id and member_id = h.member_id;
      by_hand := by_hand || m.member_id;
      continue;
    end if;
    -- 0025 _offer_give's write, with this reason.
    v_old := public._iso_day(ms.data->>'endsOn');
    v_new := v_old + c.prize_days;
    line := '+' || c.prize_days || ' days (Reward - Gym challenge): ' || to_char(v_old, 'YYYY-MM-DD') || ' -> ' || to_char(v_new, 'YYYY-MM-DD');
    update public.crm_records
       set data = data || jsonb_build_object(
                    'endsOn', to_char(v_new, 'YYYY-MM-DD'),
                    'notes', case when coalesce(btrim(data->>'notes'), '') = '' then line else (data->>'notes') || E'\n' || line end,
                    'updatedAt', floor(extract(epoch from now()) * 1000)::bigint),
           version = v, updated_at = now()
     where gym_id = c.gym_id and kind = 'membership' and id = ms.id;
    update public.gym_challenge_hits
       set reward_state = 'added', reward_reason = null, reward_days = c.prize_days, given_at = now(),
           given_membership_id = ms.id, old_end = v_old, new_end = v_new
     where challenge_id = c.id and member_id = h.member_id;
    added := added || m.member_id;
  end loop;

  if coalesce(array_length(added, 1), 0) > 0 then
    update public.gyms set crm_version = v where gym_id = c.gym_id;
  end if;

  -- The messages: one to those whose days were added, one to those who cannot get them yet.
  prize := case when c.prize_days = 1 then '1 free day' else c.prize_days || ' free days' end;
  head := 'You reached the goal in the gym challenge "' || c.title || '". ';
  if coalesce(array_length(added, 1), 0) > 0 then
    insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart)
      values (c.gym_id, 'announcement', 'You won the gym challenge',
              head || prize || case when c.prize_days = 1 then ' was' else ' were' end || ' added to your membership.',
              array_length(added, 1), true, 'prize')
      returning * into msg;
    insert into public.gym_message_to(message_id, member_id) select msg.message_id, x from unnest(added) x on conflict do nothing;
  end if;
  if coalesce(array_length(by_hand, 1), 0) > 0 then
    insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart)
      values (c.gym_id, 'announcement', 'You reached the goal of the gym challenge',
              head || 'The prize is ' || prize || ' on a gym membership. The gym can add ' || case when c.prize_days = 1 then 'it' else 'them' end
                || ' when your membership is active and your number is verified. Please ask at the front desk.',
              array_length(by_hand, 1), true, 'prize')
      returning * into msg;
    insert into public.gym_message_to(message_id, member_id) select msg.message_id, x from unnest(by_hand) x on conflict do nothing;
  end if;
end $$;

-- No line waits any more: the alert about this challenge is done.
create or replace function public._challenge_alert_done(p_gym uuid, p_challenge uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if public._challenge_waiting(p_challenge) = 0 then
    perform public._alert_handle(p_gym, array['challenge_winners'], p_challenge::text, null, 'done');
  end if;
end $$;

-- 0048's owner_confirm_challenge_reward. Changed: Give also takes a line that could not be given before (D9), and Give for a pass
-- member changes nothing (D6). Raises BAD_KEY, NOT_OWNER, GONE.
create or replace function public.owner_confirm_challenge_reward(p_key text, p_challenge uuid, p_member uuid, p_give boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  c public.gym_challenges;
  h public.gym_challenge_hits;
  l record;
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'NOT_OWNER'; end if;
  select * into c from public.gym_challenges where id = p_challenge and gym_id = g;
  if c.id is null then raise exception 'GONE'; end if;
  -- The gym row first, then the line: the same order as _challenge_rewards (no deadlock, review 2 Nov).
  perform 1 from public.gyms where gym_id = g for update;
  select * into h from public.gym_challenge_hits where challenge_id = c.id and member_id = p_member for update;
  if h.challenge_id is null then raise exception 'GONE'; end if;
  if h.reward_state = 'confirm' or (h.reward_state = 'by_hand' and h.reward_reason in ('no_plan', 'no_match')) then
    if not coalesce(p_give, false) then
      update public.gym_challenge_hits set reward_state = 'none', reward_reason = 'skipped', reward_days = c.prize_days
       where challenge_id = c.id and member_id = p_member;
    else
      select * into l from public._challenge_line(c, h);
      if l.can = 'pass' then
        null;  -- nothing to give now; after a purchase "Give" works
      elsif h.reward_state = 'confirm' or l.can in ('ok', 'same') then
        update public.gym_challenge_hits set reward_state = 'pending' where challenge_id = c.id and member_id = p_member;
        perform public._challenge_rewards(c.id);
      elsif l.can in ('no_plan', 'no_match', 'left') then
        -- Asked again and still not possible: the reason of now, and no second message.
        update public.gym_challenge_hits set reward_reason = l.can where challenge_id = c.id and member_id = p_member;
      end if;
    end if;
    select * into h from public.gym_challenge_hits where challenge_id = c.id and member_id = p_member;
    perform public._challenge_alert_done(g, c.id);
  end if;
  return jsonb_build_object('state', h.reward_state, 'reason', h.reward_reason,
    'days', coalesce(h.reward_days, c.prize_days), 'newEnd', to_char(h.new_end, 'YYYY-MM-DD'));
end $$;

-- 0222's owner_challenge_prize_by_hand. Changed: it also takes a line that waits ("these days were the reward", D11): reason 'by_hand'.
create or replace function public.owner_challenge_prize_by_hand(p_key text, p_challenge uuid, p_member uuid, p_undo boolean default false)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key); c public.gym_challenges; h public.gym_challenge_hits;
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'NOT_OWNER'; end if;
  select * into c from public.gym_challenges where id = p_challenge and gym_id = g;
  if c.id is null then raise exception 'GONE'; end if;
  perform 1 from public.gyms where gym_id = g for update;
  select * into h from public.gym_challenge_hits where challenge_id = c.id and member_id = p_member for update;
  if h.challenge_id is null then raise exception 'GONE'; end if;
  if coalesce(p_undo, false) then
    if h.reward_state = 'added' and h.given_membership_id is null and h.reward_reason in ('no_plan', 'no_match', 'left') then
      update public.gym_challenge_hits set reward_state = 'by_hand', given_at = null where challenge_id = c.id and member_id = p_member returning * into h;
    elsif h.reward_state = 'added' and h.given_membership_id is null and h.reward_reason = 'by_hand' then
      update public.gym_challenge_hits set reward_state = 'confirm', reward_reason = null, reward_days = null, given_at = null
       where challenge_id = c.id and member_id = p_member returning * into h;
    end if;
  elsif h.reward_state = 'by_hand' then
    update public.gym_challenge_hits set reward_state = 'added', given_at = now() where challenge_id = c.id and member_id = p_member returning * into h;
  elsif h.reward_state = 'confirm' and c.prize_days > 0 then
    update public.gym_challenge_hits set reward_state = 'added', reward_reason = 'by_hand', reward_days = c.prize_days, given_at = now()
     where challenge_id = c.id and member_id = p_member returning * into h;
  end if;
  perform public._challenge_alert_done(g, c.id);
  return jsonb_build_object('state', h.reward_state, 'reason', h.reward_reason,
    'days', coalesce(h.reward_days, c.prize_days), 'newEnd', to_char(h.new_end, 'YYYY-MM-DD'));
end $$;

-- ------------------------------------------------------------------ what the owner reads
-- 0047's owner_challenges with 0223's swaps. Changed: an ended one stays 'running' with settling = true until noon (an older admin
-- app then shows no Give); each winner has days, and each open line can / waits / rosterId; offerRuns (D13).
create or replace function public.owner_challenges(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  out jsonb; cx uuid;
begin
  perform public._board_cleanup(g);
  for cx in select id from public.gym_challenges c
            where c.gym_id = g and c.cancelled_at is null and c.ends_on < today and c.ends_on >= today - 365
              and (c.results_at is null
                   or exists (select 1 from public.gym_challenge_hits h where h.challenge_id = c.id and h.reward_state = 'pending')) loop
    perform public._challenge_results(cx);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id::text, 'title', c.title, 'measure', c.measure, 'goal', c.goal,
      'startsOn', to_char(c.starts_on, 'YYYY-MM-DD'), 'endsOn', to_char(c.ends_on, 'YYYY-MM-DD'),
      'prizeDays', c.prize_days, 'createdByName', c.created_by_name,
      'createdAt', floor(extract(epoch from c.created_at) * 1000)::bigint,
      'cancelledAt', case when c.cancelled_at is null then null else floor(extract(epoch from c.cancelled_at) * 1000)::bigint end,
      'status', case when c.cancelled_at is not null then 'cancelled' when today < c.starts_on then 'upcoming'
                     when today <= c.ends_on or s.settling then 'running' else 'ended' end,
      'settling', s.settling,
      'entrants', case when c.ends_on < today and c.results_at is not null then coalesce(c.entrants, 0) else public._challenge_entrants(c) end,
      'hitters', case
        when c.cancelled_at is not null or today < c.starts_on then '[]'::jsonb
        when c.ends_on < today and not s.settling then coalesce((
          select jsonb_agg(jsonb_build_object('memberId', h.member_id::text, 'name', h.name, 'phone', h.phone, 'value', h.value,
                             'days', h.active_days, 'rosterId', l.roster,
                             'reward', case when h.reward_state is null then null else jsonb_build_object(
                               'state', h.reward_state, 'reason', h.reward_reason, 'days', coalesce(h.reward_days, c.prize_days),
                               'newEnd', to_char(h.new_end, 'YYYY-MM-DD'), 'can', l.can, 'waits', l.waits) end)
                           order by h.value desc, h.name, h.member_id)
            from public.gym_challenge_hits h cross join lateral public._challenge_line(c, h) l
           where h.challenge_id = c.id), '[]'::jsonb)
        else coalesce((
          select jsonb_agg(jsonb_build_object('memberId', h.m_id::text, 'name', regexp_replace(btrim(h.m_name), '\s+', ' ', 'g'), 'phone', h.m_phone,
                             'value', h.total, 'days', h.active_days)
                           order by h.total desc, h.m_name, h.m_id)
            from public._challenge_hitters(c) h), '[]'::jsonb) end
    ) order by c.starts_on desc, c.created_at desc), '[]'::jsonb)
    into out
    from public.gym_challenges c
    cross join lateral (select c.cancelled_at is null and c.ends_on < today and now() < public._challenge_settles_at(c.ends_on) as settling) s
   where c.gym_id = g and c.ends_on >= today - 365;
  return jsonb_build_object('canEdit', st.staff_id is null or st.role = 'owner', 'autoRewards', true, 'checkins', true,
    'offerRuns', exists (select 1 from public.gym_offers o
                          where o.gym_id = g and ((o.stopped_at is null and o.join_until >= today)
                             or exists (select 1 from public.offer_members x where x.offer_id = o.offer_id and x.left_at is null
                                          and x.earned_at is null and x.window_ends_on >= today))),
    'challenges', out);
end $$;

-- ------------------------------------------------------------------ swaps on the live text of four functions (0223's way)
do $mig$
declare
  d text; n int; r record;
begin
  for r in select * from (values
    -- Until noon the ended one, so that a late member still sees the count; then the running one.
    (1, 'public.member_board(text)', '-- 0236 until noon',
$a$  select * into c from public.gym_challenges
   where gym_id = m.gym_id and cancelled_at is null and starts_on <= today and ends_on >= today;$a$,
$b$  select * into c from public.gym_challenges  -- 0236 until noon
   where gym_id = m.gym_id and cancelled_at is null and ends_on = today - 1 and now() < public._challenge_settles_at(ends_on)
   order by starts_on desc limit 1;
  if c.id is null then
    select * into c from public.gym_challenges
     where gym_id = m.gym_id and cancelled_at is null and starts_on <= today and ends_on >= today;
  end if;$b$),
    (2, 'public.member_board(text)', '-- 0236 noon',
$a$    if c.ends_on < today then$a$,
$b$    if c.ends_on < today and now() >= public._challenge_settles_at(c.ends_on) then  -- 0236 noon$b$),
    -- The second phone of a winner is a winner too.
    (3, 'public.member_board(text)', '-- 0236 person',
$a$      select value into mine from public.gym_challenge_hits where challenge_id = c.id and member_id = m.member_id;$a$,
$b$      select max(value) into mine from public.gym_challenge_hits  -- 0236 person
       where challenge_id = c.id and member_id in (select public._challenge_entries(m.gym_id, m.member_id));$b$),
    -- No app reads this number, and it would count the whole gym at each look.
    (4, 'public.member_board(text)', '-- 0236 no count',
$a$if c.measure <> 'checkins' then select count(*) into hits from public._challenge_hitters(c); end if;  -- 0223 no count$a$,
$b$hits := null;  -- 0236 no count$b$),
    (5, 'public.member_board(text)', '/* 0236 pass */',
$a$'prizeDays', c.prize_days,$a$,
$b$'prizeDays', case when c.prize_days > 0 and (public._challenge_can_add(c, m.member_id)).can = 'pass' then 0 else c.prize_days end, /* 0236 pass */$b$),
    (6, 'public.owner_offers(text)', '-- 0236 challenge',
$a$'today', to_char(today, 'YYYY-MM-DD'));$a$,
$b$'today', to_char(today, 'YYYY-MM-DD'),
    'challengeWinners', public._challenge_waiting_all(g, public._staff(p_key)),
    'challengePrize', (select c.title from public.gym_challenges c where c.gym_id = g and c.cancelled_at is null and c.prize_days > 0
                          and c.ends_on >= today order by c.starts_on limit 1));  -- 0236 challenge$b$),
    -- D3: the two moments when a phone can have fewer workouts than the gym has.
    (7, 'public._member_fresh_install(uuid)', '-- 0236 new phone',
$a$  perform set_config('forgeai.hq', prev, true);$a$,
$b$  perform set_config('forgeai.hq', prev, true);
  perform public._board_new_phone(p_member);  -- 0236 new phone$b$),
    (8, 'public._member_join_into(uuid, uuid)', '-- 0236 new phone',
$a$  update public.gym_member_days d set workouts = greatest(d.workouts, x.workouts), kg = greatest(d.kg, x.kg)$a$,
$b$  perform public._board_new_phone(p_old);  -- 0236 new phone
  update public.gym_member_days d set workouts = greatest(d.workouts, x.workouts), kg = greatest(d.kg, x.kg),
         kept_workouts = case when x.workouts > d.workouts then x.workouts else d.kept_workouts end,
         kept_kg = case when x.workouts > d.workouts then greatest(d.kept_kg, x.kg) else d.kept_kg end$b$)
  ) v(part, fn, mark, had, put) order by part loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
    if position(r.mark in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n <> 1 then raise exception '0236: part % expected 1 hit, found %. Nothing was changed.', r.part, n; end if;
    execute replace(d, r.had, r.put);
  end loop;
end $mig$;

-- For the Today page: every line that waits, of the challenges that the page shows (365 days). 0 for everybody but the owner.
create or replace function public._challenge_waiting_all(p_gym uuid, p_staff public.gym_staff) returns int
  language sql stable security definer set search_path = public as $$
  select case when p_staff.staff_id is not null and p_staff.role <> 'owner' then 0 else coalesce((
    select sum(public._challenge_waiting(c.id))::int from public.gym_challenges c
     where c.gym_id = p_gym and c.cancelled_at is null and c.prize_days > 0 and c.results_at is not null
       and c.ends_on >= public._ist_today() - 365
       and exists (select 1 from public.gym_challenge_hits h where h.challenge_id = c.id and h.reward_state in ('confirm', 'by_hand'))), 0) end
$$;

-- ------------------------------------------------------------------ D7. the owner is told
-- Each 10 minutes from 11:30 to 20:20 India time. A challenge that is past its noon: its winners are fixed, also in a paused gym; the
-- alert of a paused gym waits until the gym is on again.
create or replace function public.challenge_winners_run() returns int
  language plpgsql security definer set search_path = public as $$
declare x record; a record; n int; made int := 0; v_tag text; today date := public._ist_today();
begin
  for x in select c.id, c.gym_id, c.title, g.status from public.gym_challenges c join public.gyms g on g.gym_id = c.gym_id
            where c.cancelled_at is null and c.told_at is null and c.ends_on < today and c.ends_on >= today - 60
              and now() >= public._challenge_settles_at(c.ends_on)
              and (g.status is distinct from 'suspended' or c.results_at is null)
            order by c.ends_on, c.id limit 5 loop
    begin
      perform public._challenge_results(x.id);
      if x.status is distinct from 'suspended' then
        n := public._challenge_waiting(x.id);
        if n > 0 then
          v_tag := 'challenge-winners:' || x.id;
          perform public._alert(x.gym_id, 'challenge_winners', x.id::text, v_tag, 'owner', true,
            case when n = 1 then '1 winner of “' || x.title || '” waits for the free days. Open Challenges, check the member and tap Give.'
                 else n || ' winners of “' || x.title || '” wait for their free days. Open Challenges, check each one and tap Give.' end, '/challenges');
          -- _alert says nothing when it fails. No row: the next run tries again.
          if not exists (select 1 from public.gym_alerts where tag = v_tag) then raise exception 'ALERT_NOT_MADE'; end if;
          made := made + 1;
        end if;
        update public.gym_challenges set told_at = now() where id = x.id;
      end if;
    exception when query_canceled or others then
      perform public._fault('challenge_winners_run', sqlstate); raise warning 'winners of challenge % not told: %', x.id, sqlerrm;
    end;
  end loop;
  -- A winner who waited can be gone (left, or joined into a winner that has the days): then the alert is done too.
  for a in select distinct z.gym_id, z.ref_id from public.gym_alerts z where z.kind = 'challenge_winners' and z.handled_at is null
            order by z.ref_id limit 20 loop
    begin
      perform public._challenge_alert_done(a.gym_id, a.ref_id::uuid);
    exception when query_canceled or others then
      perform public._fault('challenge_winners_run', sqlstate); raise warning 'alert about challenge % not looked at: %', a.ref_id, sqlerrm;
    end;
  end loop;
  return made;
end $$;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-challenge-winners';
  perform cron.schedule('mettleup-challenge-winners', '*/10 6-14 * * *', 'select public.challenge_winners_run()');
end $$;

-- ------------------------------------------------------------------ rights: only the functions of the apps stay open
revoke all on function public._board_new_phone(uuid) from public, anon, authenticated;
revoke all on function public._challenge_people(uuid, date, date, uuid) from public, anon, authenticated;
revoke all on function public._challenge_entries(uuid, uuid) from public, anon, authenticated;
revoke all on function public._challenge_sure_roster(public.gym_members) from public, anon, authenticated;
revoke all on function public._challenge_value(public.gym_challenges, uuid) from public, anon, authenticated;
revoke all on function public._challenge_entrants(public.gym_challenges) from public, anon, authenticated;
revoke all on function public._challenge_hitters(public.gym_challenges) from public, anon, authenticated;
revoke all on function public._challenge_settles_at(date) from public, anon, authenticated;
revoke all on function public._challenge_results(uuid) from public, anon, authenticated;
revoke all on function public._challenge_can_add(public.gym_challenges, uuid) from public, anon, authenticated;
revoke all on function public._challenge_same_person(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public._challenge_line(public.gym_challenges, public.gym_challenge_hits) from public, anon, authenticated;
revoke all on function public._challenge_waiting(uuid) from public, anon, authenticated;
revoke all on function public._challenge_waiting_all(uuid, public.gym_staff) from public, anon, authenticated;
revoke all on function public._challenge_rewards(uuid) from public, anon, authenticated;
revoke all on function public._challenge_alert_done(uuid, uuid) from public, anon, authenticated;
revoke all on function public.challenge_winners_run() from public, anon, authenticated;
grant execute on function public.challenge_winners_run() to service_role;

notify pgrst, 'reload schema';
commit;
