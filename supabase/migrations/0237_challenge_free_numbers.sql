-- 0237 (31 Dec 2026, F673). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Needs 0236. Test: supabase/tests/0237_challenge_free_numbers.sql. Plan: openspec/changes/challenge-days-right (D14, D17, D18, D20).
--
-- THE OWNER TYPES THE NUMBERS, STARTS IN THE PAST, REPLACES A RUNNING CHALLENGE.
-- 1. Free days 0 to 365 (60 before). A workouts goal of at most 3 for each day of the challenge: more can not be reached.
-- 2. The first day up to 21 days back; the last day is today or later. The phones send 31 days, so the workouts are there.
-- 3. The apps of today can show at most 60 free days. For more, member_board sends them 0 (they say "You hit the goal" with no
--    number) and the true number in the new key `prize`, for the next app version. 0 in both for a pass member.
-- 4. owner_replace_challenge: the running one ends and the new one starts in one step; a later one in the way is moved or cancelled.
--
-- UNDO, the exact way: openspec/changes/challenge-days-right/undo/make-undo.sql, run before this file. By hand:
-- UNDO: cancel each challenge with more than 60 free days that is not over; run again 0037's owner_save_challenge with the swaps of
--   0223; take the swaps below back; drop function public.owner_replace_challenge(text, uuid, jsonb, jsonb). The wider check may stay.

begin;
set local lock_timeout = '3s';

do $$
declare c record;
begin
  if to_regprocedure('public._challenge_line(public.gym_challenges, public.gym_challenge_hits)') is null then
    raise exception '0237 needs 0236 first. Nothing was changed.';
  end if;
  for c in select conname from pg_constraint
            where conrelid = 'public.gym_challenges'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%prize_days%' loop
    execute format('alter table public.gym_challenges drop constraint %I', c.conname);
  end loop;
  alter table public.gym_challenges add constraint gym_challenges_prize_days_check check (prize_days between 0 and 365);
end $$;

-- ------------------------------------------------------------------ saving a challenge
-- 0037's text with 0223's swaps. Changed: the free days, the goal that can be reached, the first day in the past, and a first day
-- that did not change is taken also when it is more than 60 days ahead (a replace moved it there).
create or replace function public.owner_save_challenge(p_key text, p_challenge jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  p jsonb := p_challenge; prev public.gym_challenges; cid uuid;
  ttl text; ms text; gl numeric; s date; en date; pz numeric; reach numeric;
begin
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 2000 then raise exception 'INVALID'; end if;
  if exists (select 1 from jsonb_object_keys(p) x where x not in ('id', 'title', 'measure', 'goal', 'startsOn', 'endsOn', 'prizeDays')) then
    raise exception 'INVALID';
  end if;
  if jsonb_typeof(p->'title') is distinct from 'string' or jsonb_typeof(p->'measure') is distinct from 'string'
     or jsonb_typeof(p->'goal') is distinct from 'number' or jsonb_typeof(p->'prizeDays') is distinct from 'number'
     or jsonb_typeof(p->'startsOn') is distinct from 'string' or jsonb_typeof(p->'endsOn') is distinct from 'string' then
    raise exception 'INVALID';
  end if;
  ttl := btrim(p->>'title');
  if length(ttl) not between 1 and 60 then raise exception 'INVALID'; end if;
  ms := p->>'measure';
  if ms not in ('workouts', 'kg', 'checkins') then raise exception 'INVALID'; end if;
  gl := (p->>'goal')::numeric;
  if gl <= 0 or (ms <> 'kg' and gl <> trunc(gl)) then raise exception 'INVALID'; end if;
  gl := trim_scale(round(gl, 1));
  pz := (p->>'prizeDays')::numeric;
  if pz <> trunc(pz) or pz not between 0 and 365 then raise exception 'INVALID'; end if;
  if (p->>'startsOn') !~ '^\d{4}-\d{2}-\d{2}$' or (p->>'endsOn') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'INVALID'; end if;
  begin
    s := (p->>'startsOn')::date;
    en := (p->>'endsOn')::date;
  exception when others then
    raise exception 'INVALID';
  end;
  if to_char(s, 'YYYY-MM-DD') <> p->>'startsOn' or to_char(en, 'YYYY-MM-DD') <> p->>'endsOn' then raise exception 'INVALID'; end if;
  if s < today - 21 or en < today or en - s not between 6 and 30 then raise exception 'INVALID'; end if;
  -- A goal nobody can reach is a typing slip: at most 3 workouts, 60000 kg and 1 visit a day.
  reach := (en - s + 1) * case ms when 'kg' then 60000 when 'checkins' then 1 else 3 end;
  if gl > reach then raise exception 'INVALID'; end if;

  -- One at a time per gym while the overlap is checked.
  perform pg_advisory_xact_lock(hashtext('gym_challenges:' || g::text));

  if p ? 'id' and jsonb_typeof(p->'id') <> 'null' then
    if jsonb_typeof(p->'id') <> 'string' or (p->>'id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception 'INVALID'; end if;
    cid := (p->>'id')::uuid;
    select * into prev from public.gym_challenges where id = cid and gym_id = g;
    if prev.id is null or prev.cancelled_at is not null or prev.starts_on <= today then raise exception 'INVALID'; end if;
  end if;
  if s > today + 60 and s is distinct from prev.starts_on then raise exception 'INVALID'; end if;

  if exists (select 1 from public.gym_challenges o
              where o.gym_id = g and o.cancelled_at is null and o.id is distinct from cid
                and o.starts_on <= en and o.ends_on >= s) then
    raise exception 'OVERLAP';
  end if;

  if cid is not null then
    update public.gym_challenges
       set title = ttl, measure = ms, goal = gl, starts_on = s, ends_on = en, prize_days = pz::int
     where id = cid;
    return jsonb_build_object('id', cid::text);
  end if;
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days, created_by, created_by_name)
    values (g, ttl, ms, gl, s, en, pz::int, st.staff_id, case when st.staff_id is null then null else st.name end)
  returning id into cid;
  return jsonb_build_object('id', cid::text);
end $$;

-- ------------------------------------------------------------------ the replace
-- p_old null: a new challenge with only a later one in the way. p_later null: nothing later may be in the way (else OVERLAP), or
-- {do: 'move' | 'cancel', seen: [{id, startsOn, endsOn}]}: the later ones that the owner saw. "In the way" = it shares a day with the
-- new one or with one that was just moved. Any refusal takes everything back (one transaction).
-- Raises BAD_KEY, OWNER_ONLY, INVALID, GONE, CHANGED, OVERLAP. -> {id, moved: [{id, startsOn, endsOn}], cancelled: [id]}
create or replace function public.owner_replace_challenge(p_key text, p_old uuid, p_challenge jsonb, p_later jsonb default null)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  o public.gym_challenges; x public.gym_challenges;
  s date; en date; upto date; way text := p_later->>'do'; seen jsonb := '[]'::jsonb; moved jsonb := '[]'::jsonb; gone jsonb := '[]'::jsonb;
  had uuid[] := '{}'; saved jsonb; msg public.gym_messages; n int;
begin
  if jsonb_typeof(p_challenge) is distinct from 'object' or p_challenge ? 'id' then raise exception 'INVALID'; end if;
  if p_later is not null and jsonb_typeof(p_later) <> 'null'
     and (jsonb_typeof(p_later) <> 'object' or octet_length(p_later::text) > 8000 or way is null or way not in ('move', 'cancel')
          or jsonb_typeof(p_later->'seen') is distinct from 'array') then
    raise exception 'INVALID';
  end if;
  if coalesce(p_challenge->>'startsOn', '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_challenge->>'endsOn', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'INVALID';
  end if;
  begin
    s := (p_challenge->>'startsOn')::date;
    en := (p_challenge->>'endsOn')::date;
  exception when others then
    raise exception 'INVALID';
  end;
  -- The same lock as owner_save_challenge: one change of the challenges of a gym at a time.
  perform pg_advisory_xact_lock(hashtext('gym_challenges:' || g::text));

  if p_old is not null then
    select * into o from public.gym_challenges where id = p_old and gym_id = g for update;
    if o.id is null or o.cancelled_at is not null or o.starts_on > today or o.ends_on < today then raise exception 'GONE'; end if;
    if s > today then raise exception 'INVALID'; end if;
    select coalesce(array_agg(h.m_id), '{}') into had from public._challenge_hitters(o) h;
    update public.gym_challenges set cancelled_at = now() where id = o.id;
  end if;

  if way is not null then
    upto := en;
    for x in select * from public.gym_challenges c
              where c.gym_id = g and c.cancelled_at is null and c.starts_on > today
              order by c.starts_on, c.created_at, c.id for update loop
      -- Shares a day with the new one, or with one that was moved before it (those stand up to upto). A moved one starts after 7 free
      -- days: the app shows a finished challenge for 7 days, and only while no other one runs (0037's member_board).
      if not (x.starts_on <= upto and x.ends_on >= s) then continue; end if;
      seen := seen || jsonb_build_object('id', x.id::text, 'startsOn', to_char(x.starts_on, 'YYYY-MM-DD'), 'endsOn', to_char(x.ends_on, 'YYYY-MM-DD'));
      if way = 'cancel' then
        update public.gym_challenges set cancelled_at = now() where id = x.id;
        gone := gone || to_jsonb(x.id::text);
      else
        update public.gym_challenges set starts_on = upto + 8, ends_on = upto + 8 + (x.ends_on - x.starts_on) where id = x.id;
        moved := moved || jsonb_build_object('id', x.id::text, 'startsOn', to_char(upto + 8, 'YYYY-MM-DD'),
                                             'endsOn', to_char(upto + 8 + (x.ends_on - x.starts_on), 'YYYY-MM-DD'));
        upto := upto + 8 + (x.ends_on - x.starts_on);
      end if;
    end loop;
    if (select coalesce(jsonb_agg(jsonb_build_object('id', v->>'id', 'startsOn', v->>'startsOn', 'endsOn', v->>'endsOn') order by v->>'id'), '[]'::jsonb)
          from jsonb_array_elements(p_later->'seen') v)
       is distinct from (select coalesce(jsonb_agg(v order by v->>'id'), '[]'::jsonb) from jsonb_array_elements(seen) v) then
      raise exception 'CHANGED';
    end if;
  end if;

  saved := public.owner_save_challenge(p_key, p_challenge);

  -- Whoever had reached the goal of the old one reads that it was ended. All others get only "New challenge at your gym" (0073).
  n := coalesce(array_length(had, 1), 0);
  if n > 0 then
    insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart)
      values (g, 'announcement', 'The gym challenge has changed',
              'Your gym ended the challenge "' || o.title || '" and started "' || btrim(p_challenge->>'title') || '" in its place. Your '
                || case when p_challenge->>'measure' = 'checkins' then 'visits' else 'workouts' end || ' since ' || public._note_day(s)
                || ' count in the new one. You can see your progress on the Gym tab.', n, true, 'prize')
      returning * into msg;
    insert into public.gym_message_to(message_id, member_id) select msg.message_id, m from unnest(had) m on conflict do nothing;
  end if;
  return jsonb_build_object('id', saved->>'id', 'moved', moved, 'cancelled', gone);
end $$;
revoke all on function public.owner_replace_challenge(text, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.owner_replace_challenge(text, uuid, jsonb, jsonb) to anon, authenticated;

-- ------------------------------------------------------------------ swaps on the live text of two functions (0223's way)
do $mig$
declare
  d text; n int; r record;
begin
  for r in select * from (values
    (1, 'public.member_board(text)', '/* 0237 prize */',
$a$'prizeDays', case when c.prize_days > 0 and (public._challenge_can_add(c, m.member_id)).can = 'pass' then 0 else c.prize_days end, /* 0236 pass */$a$,
$b$'prizeDays', case when c.prize_days > 60 or (c.prize_days > 0 and (public._challenge_can_add(c, m.member_id)).can = 'pass') then 0 else c.prize_days end, /* 0236 pass */
      'prize', case when c.prize_days > 0 and (public._challenge_can_add(c, m.member_id)).can = 'pass' then 0 else c.prize_days end, /* 0237 prize */$b$),
    (2, 'public.owner_challenges(text)', $m$'canReplace', true$m$,
$a$'autoRewards', true, 'checkins', true,$a$,
$b$'autoRewards', true, 'checkins', true, 'canReplace', true, 'limits', jsonb_build_object('pastDays', 21, 'prizeMax', 365, 'goalMax', 366),$b$)
  ) v(part, fn, mark, had, put) order by part loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
    if position(r.mark in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n <> 1 then raise exception '0237: part % expected 1 hit, found %. Nothing was changed.', r.part, n; end if;
    execute replace(d, r.had, r.put);
  end loop;
end $mig$;

notify pgrst, 'reload schema';
commit;
