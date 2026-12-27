-- 0223 (27 Dec 2026). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Needs 0048, 0105. Test: supabase/tests/0091_challenge_checkins.sql and supabase/tests/0223_visit_challenges.sql.
--
-- Challenges that count VISITS (measure 'checkins'), so the ready-made "Check-in habit" can be turned on. This file takes the
-- place of 0091, which was never live and does nothing now: 0091 would have put an old text of _challenge_checkin_days back.
--
-- WHAT COUNTS. The number of different days inside the challenge on which the gym's register shows the member. It does not
-- matter how the visit came: location, QR code, the desk or the door. Many visits on one day are one visit. The person comes
-- from 0105 (_member_roster_pick): two app members on one number count only when each of them is known for sure. A visit that
-- reaches the register after the challenge ended and its winners were kept does not count (the owner can give days by hand).
-- THE RULES: a whole number from 1 to 31, and not more than the days of the challenge. All other rules as for workouts.
-- The owner still says Give or Skip for each winner (0048).
--
-- FIVE LIVE FUNCTIONS CHANGE. _challenge_hitters is written new; the other four get exact swaps on the live text. When an old
-- text is not found one time, everything stops and nothing is changed. Workouts and kg count as before.
--   member_board, owner_challenges, _challenge_results, owner_save_challenge, _challenge_hitters.
-- An app that does not know 'checkins' shows no challenge card: nothing wrong is shown.
-- UNDO: cancel a visits challenge first (owner_cancel_challenge). Then run again: 0037's member_board, owner_save_challenge and
-- _challenge_hitters, 0047's owner_challenges, 0048's _challenge_results; drop _challenge_value and _challenge_entrants,
-- and the index crm_records_visit_member; run 0105's _challenge_checkin_days again.

begin;
set local lock_timeout = '3s';

alter table public.gym_challenges drop constraint if exists gym_challenges_measure_check;
alter table public.gym_challenges add constraint gym_challenges_measure_check check (measure in ('workouts', 'kg', 'checkins'));

-- One member's visits by day (member_board is read often). Small today; 0207 made its indexes the same way.
create index if not exists crm_records_visit_member on public.crm_records (gym_id, (data->>'memberId'), (data->>'visitedOn'))
  where kind = 'visit' and not deleted;

-- 0105's text with two changes: it reads only one number's app members when one member is asked for, and a person with two
-- phones counts on the newest one (0105: on neither).
create or replace function public._challenge_checkin_days(p_gym uuid, p_from date, p_to date, p_member uuid)
  returns table(member_id uuid, total numeric)
  language sql stable security definer set search_path = public as $$
  with who as (
    select m.member_id, m.roster_id as remembered, public._norm_phone(m.checkin_phone) as ph, m.joined_at,
           public._first_name_key(m.name) as first,
           (public._member_roster_pick(m.member_id, p_gym, public._norm_phone(m.checkin_phone))).id as roster_id
      from public.gym_members m
     where m.gym_id = p_gym and m.left_at is null and m.checkin_phone is not null
       -- One member asked: only the app members with the same number can be the same person (0105 picks by number).
       and (p_member is null or public._norm_phone(m.checkin_phone) = (
             select public._norm_phone(o.checkin_phone) from public.gym_members o where o.member_id = p_member))
  ), sure as (
    -- A shared number counts only for a member whose person is remembered (0105).
    select w.member_id, w.roster_id, w.joined_at, w.first from who w
     where w.roster_id is not null
       and (w.remembered is not null
            or (select count(*) from public.crm_records r
                 where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
                   and coalesce(r.data->>'archived', 'false') <> 'true'
                   and public._norm_phone(r.data->>'phone') = w.ph) <= 1)
  )
  select s.member_id, count(distinct v.data->>'visitedOn')::numeric
    from sure s
    join public.crm_records v
      on v.gym_id = p_gym and v.kind = 'visit' and not v.deleted
     and v.data->>'memberId' = s.roster_id
     and (v.data->>'visitedOn') ~ '^\d{4}-\d{2}-\d{2}$'
     and (v.data->>'visitedOn') between to_char(p_from, 'YYYY-MM-DD') and to_char(p_to, 'YYYY-MM-DD')
   where (p_member is null or s.member_id = p_member)
     -- Two app members who resolve to the same person: one person with two phones (the same first name) counts on the
     -- newest one only; two names count for neither (the visits cannot tell them apart). Never two prizes for one visit.
     and not exists (select 1 from sure o where o.member_id <> s.member_id and o.roster_id = s.roster_id
                       and (o.first is distinct from s.first or (o.joined_at, o.member_id) > (s.joined_at, s.member_id)))
   group by s.member_id
$$;

-- One member's number for a challenge: workouts or kg from the phone's days (0037's sums), or visit days.
create or replace function public._challenge_value(c public.gym_challenges, p_member uuid) returns numeric
  language plpgsql stable security definer set search_path = public as $$
declare v numeric;
begin
  if c.measure = 'checkins' then
    select x.total into v from public._challenge_checkin_days(c.gym_id, c.starts_on, c.ends_on, p_member) x;
  else
    select sum(case when c.measure = 'kg' then d.kg else d.workouts end) into v
      from public.gym_member_days d
     where d.gym_id = c.gym_id and d.member_id = p_member and d.day between c.starts_on and c.ends_on;
  end if;
  return coalesce(v, 0);
end $$;

-- How many members took part: any workout day inside its dates (0037), or any visit day.
create or replace function public._challenge_entrants(c public.gym_challenges) returns int
  language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  if c.measure = 'checkins' then
    -- Cancelled or not started: nothing to count (owner_challenges asks this for each challenge of the year).
    if c.cancelled_at is not null or c.starts_on > (now() at time zone 'Asia/Kolkata')::date then return 0; end if;
    select count(*) into n from public._challenge_checkin_days(c.gym_id, c.starts_on, c.ends_on, null);
  else
    select count(distinct d.member_id) into n
      from public.gym_member_days d join public.gym_members x on x.member_id = d.member_id
     where d.gym_id = c.gym_id and x.left_at is null and d.day between c.starts_on and c.ends_on;
  end if;
  return coalesce(n, 0);
end $$;

-- 0037's _challenge_hitters, with visit days.
create or replace function public._challenge_hitters(c public.gym_challenges)
  returns table(m_id uuid, m_name text, m_phone text, total numeric)
  language plpgsql stable set search_path = public as $$
begin
  if c.measure = 'checkins' then
    return query
      select m.member_id, m.name, m.phone, x.total
        from public._challenge_checkin_days(c.gym_id, c.starts_on, c.ends_on, null) x
        join public.gym_members m on m.member_id = x.member_id
       where x.total >= c.goal;
    return;
  end if;
  return query
    select m.member_id, m.name, m.phone, sum(case when c.measure = 'kg' then d.kg else d.workouts end)
      from public.gym_member_days d
      join public.gym_members m on m.member_id = d.member_id and m.gym_id = d.gym_id
     where d.gym_id = c.gym_id and m.left_at is null and d.day between c.starts_on and c.ends_on
     group by m.member_id, m.name, m.phone
    having sum(case when c.measure = 'kg' then d.kg else d.workouts end) >= c.goal;
end $$;

-- ------------------------------------------------------------------ nine swaps on the live text of four functions
do $mig$
declare
  d text; n int; r record;
begin
  -- "mark": this part is in place already and is left alone.
  for r in select * from (values
    (1, 'public.member_board(text)', '-- 0223 now',
$a$    select coalesce(sum(case when c.measure = 'kg' then d.kg else d.workouts end), 0) into mine
      from public.gym_member_days d
     where d.gym_id = m.gym_id and d.member_id = m.member_id and d.day between c.starts_on and c.ends_on;
    if c.ends_on < today then$a$,
$b$    mine := public._challenge_value(c, m.member_id);  -- 0223 now
    if c.ends_on < today then$b$),
    (2, 'public.member_board(text)', '-- 0223 late',
$a$        select coalesce(sum(case when c.measure = 'kg' then d.kg else d.workouts end), 0) into mine
          from public.gym_member_days d
         where d.gym_id = m.gym_id and d.member_id = m.member_id and d.day between c.starts_on and c.ends_on;
        -- A late push$a$,
$b$        mine := public._challenge_value(c, m.member_id);  -- 0223 late
        -- A late push$b$),
    (3, 'public._challenge_results(uuid)', 'public._challenge_entrants(c)',
$a$(select count(distinct d.member_id) from public.gym_member_days d
                       join public.gym_members x on x.member_id = d.member_id
                      where d.gym_id = c.gym_id and x.left_at is null and d.day between c.starts_on and c.ends_on)$a$,
$b$public._challenge_entrants(c)$b$),
    (4, 'public.owner_challenges(text)', 'public._challenge_entrants(c)',
$a$(
                   select count(distinct d.member_id) from public.gym_member_days d
                     join public.gym_members x on x.member_id = d.member_id
                    where d.gym_id = g and x.left_at is null and d.day between c.starts_on and c.ends_on)$a$,
$b$public._challenge_entrants(c)$b$),
    (5, 'public.owner_challenges(text)', $m$'checkins', true$m$, $a$'autoRewards', true,$a$, $b$'autoRewards', true, 'checkins', true,$b$),
    (6, 'public.owner_save_challenge(text, jsonb)', $m$('workouts', 'kg', 'checkins')$m$, $a$if ms not in ('workouts', 'kg') then$a$, $b$if ms not in ('workouts', 'kg', 'checkins') then$b$),
    (7, 'public.owner_save_challenge(text, jsonb)', 'gl > 31', $a$or (ms = 'kg' and gl > 1860000) then$a$,
$b$or (ms = 'kg' and gl > 1860000)
     or (ms = 'checkins' and (gl <> trunc(gl) or gl > 31)) then$b$),
    (8, 'public.owner_save_challenge(text, jsonb)', 'gl > en - s + 1', $a$or en - s not between 6 and 30 then raise exception 'INVALID'; end if;$a$,
$b$or en - s not between 6 and 30 then raise exception 'INVALID'; end if;
  if ms = 'checkins' and gl > en - s + 1 then raise exception 'INVALID'; end if;  -- 0223: more visits than days$b$),
    -- The app does not read this number, and for visits it would count the whole gym at each look.
    (9, 'public.member_board(text)', '-- 0223 no count',
$a$select count(*) into hits from public._challenge_hitters(c);$a$,
$b$if c.measure <> 'checkins' then select count(*) into hits from public._challenge_hitters(c); end if;  -- 0223 no count$b$)
  ) v(part, fn, mark, had, put) order by part loop
    -- A function that was pasted with Windows line ends holds a CR on each line (0151 met one): compared without them.
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
    if position(r.mark in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n <> 1 then raise exception '0223: part % expected 1 hit, found %. Nothing was changed.', r.part, n; end if;
    execute replace(d, r.had, r.put);
  end loop;
end $mig$;

revoke all on function public._challenge_checkin_days(uuid, date, date, uuid) from public, anon, authenticated;
revoke all on function public._challenge_value(public.gym_challenges, uuid) from public, anon, authenticated;
revoke all on function public._challenge_entrants(public.gym_challenges) from public, anon, authenticated;

commit;
notify pgrst, 'reload schema';
