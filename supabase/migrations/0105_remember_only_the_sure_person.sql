-- 0105 R-649 G5 fixes (independent review of 0104, 29 Nov 2026). 0104 lets plans, membership, pay and alerts flow to
-- the REMEMBERED list person, so remembering the wrong one now costs more than before. This change remembers a person
-- only when it is sure, and never falls back to "the oldest on the number" once someone was remembered.
--
--  1. _sure_roster(gym, number, name, allow_single): the one list person with this number (when the number is proven
--     or the desk said yes), else the ONE person on it whose first name matches, else nobody. Used by the number
--     proof (member_claim_phone, phone_account_claim) and the desk's yes (owner_decide_phone_link). Review 1 and 4.
--  2. The desk's yes sets the person in a second step, after the number changed, so the 0104 guard no longer forgets
--     it (review 9).
--  3. _member_roster_pick: a remembered person who left the list is replaced only by the one person on the number
--     with the member's first name; otherwise nobody ("not on the gym's list"), never the oldest (review 3).
--  4. Alerts use the same pick, so a person deleted and re-added keeps the alerts (review 7).
--  5. Challenge check-in days use the remembered person; a shared number counts only for a remembered member, and
--     two app members are left out only when they resolve to the same person (review 8).
--  6. Backfill again: every member's person is worked out with rule 1 (this also undoes 0104's fallback to the desk
--     request's oldest person, review 2, and fills members alone on their proven number, review 6).
-- Not here (needs the app and the admin panel): letting the member or the desk pick the person on a shared number
-- (review 5). Until then such a member checks in at the desk.
-- Undo: re-run 0104 and 0091's _challenge_checkin_days; drop function _sure_roster.

create or replace function public._sure_roster(p_gym uuid, p_phone10 text, p_name text, p_allow_single boolean)
  returns text language plpgsql stable security definer set search_path = public as $$
declare
  fk text := public._first_name_key(p_name);
  n int; only_id text; named int; named_id text;
begin
  if p_phone10 is null then return null; end if;
  select count(*), min(r.id),
         count(*) filter (where fk is not null and public._first_name_key(r.data->>'fullName') = fk),
         min(r.id) filter (where fk is not null and public._first_name_key(r.data->>'fullName') = fk)
    into n, only_id, named, named_id
    from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
     and coalesce(r.data->>'archived', 'false') <> 'true'
     and public._norm_phone(r.data->>'phone') = p_phone10;
  if named = 1 then return named_id; end if;
  if n = 1 and p_allow_single then return only_id; end if;
  return null;
end $$;
revoke all on function public._sure_roster(uuid, text, text, boolean) from public, anon, authenticated;

create or replace function public._member_roster_pick(p_member uuid, p_gym uuid, p_phone10 text)
  returns public.crm_records language plpgsql stable security definer set search_path = public as $$
declare rid text; nm text; r public.crm_records;
begin
  select gm.roster_id, gm.name into rid, nm from public.gym_members gm where gm.member_id = p_member and gm.gym_id = p_gym;
  if rid is null then
    return public._checkin_roster_member(p_gym, p_phone10);
  end if;
  if p_phone10 is null then return r; end if;
  select * into r from public.crm_records x
   where x.gym_id = p_gym and x.kind = 'member' and x.id = rid and not x.deleted
     and coalesce(x.data->>'archived', 'false') <> 'true'
     and public._norm_phone(x.data->>'phone') = p_phone10;
  if r.id is not null then return r; end if;
  -- The remembered person is gone: only the one person on this number with the member's first name stands in.
  rid := public._sure_roster(p_gym, p_phone10, nm, false);
  if rid is null then return r; end if;
  select * into r from public.crm_records x where x.gym_id = p_gym and x.kind = 'member' and x.id = rid;
  return r;
end $$;
revoke all on function public._member_roster_pick(uuid, uuid, text) from public, anon, authenticated;

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0105: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

create or replace function pg_temp.def(p_name text) returns text language sql as $$
  select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = p_name
$$;

do $mig$
declare d text; fn text;
begin
  foreach fn in array array['member_claim_phone', 'phone_account_claim'] loop
    d := pg_temp.def(fn);
    d := pg_temp.swap(d, 'roster_id = roster.id', 'roster_id = public._sure_roster(g.gym_id, ph, m.name, true)', 1, fn || ' sure');
    execute d;
  end loop;

  d := pg_temp.def('owner_decide_phone_link');
  d := pg_temp.swap(d,
       E', roster_id = q.roster_id\n     where member_id = q.app_member and gym_id = g and left_at is null;',
       E'\n     where member_id = q.app_member and gym_id = g and left_at is null;\n'
    || E'    update public.gym_members gm set roster_id = public._sure_roster(g, public._norm_phone(q.phone), gm.name, true)\n'
    || E'     where gm.member_id = q.app_member and gm.gym_id = g and gm.left_at is null;',
       1, 'desk sure');
  execute d;

  d := pg_temp.def('_roster_app_members');
  d := pg_temp.swap(d, 'and (gm.roster_id = roster.id or (gm.roster_id is null',
       'and ((gm.roster_id is not null and (public._member_roster_pick(gm.member_id, p_gym, ph)).id = roster.id) or (gm.roster_id is null',
       1, 'roster_app pick');
  execute d;

  d := pg_temp.def('_push_note_report_request');
  d := pg_temp.swap(d, 'and (gm.roster_id = roster.id or (gm.roster_id is null',
       'and ((gm.roster_id is not null and (public._member_roster_pick(gm.member_id, new.gym_id, ph)).id = roster.id) or (gm.roster_id is null',
       1, 'report pick');
  execute d;
end $mig$;

create or replace function public._challenge_checkin_days(p_gym uuid, p_from date, p_to date, p_member uuid)
  returns table(member_id uuid, total numeric)
  language sql stable security definer set search_path = public as $$
  with who as (
    select m.member_id, m.roster_id as remembered, public._norm_phone(m.checkin_phone) as ph,
           (public._member_roster_pick(m.member_id, p_gym, public._norm_phone(m.checkin_phone))).id as roster_id
      from public.gym_members m
     where m.gym_id = p_gym and m.left_at is null and m.checkin_phone is not null
  ), sure as (
    -- A shared number counts only for a member whose person is remembered (0105).
    select w.member_id, w.roster_id from who w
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
     -- Two app members who resolve to the same person count for neither (the visits cannot tell them apart).
     and not exists (select 1 from sure o where o.member_id <> s.member_id and o.roster_id = s.roster_id)
   group by s.member_id
$$;

-- 6: every member's person again, by rule 1 (no checkin_phone change, so the guard trigger does not fire).
update public.gym_members gm
   set roster_id = public._sure_roster(gm.gym_id, public._norm_phone(gm.checkin_phone), gm.name,
         gm.phone_checked_at is not null
         or exists (select 1 from public.gym_phone_links l
                     where l.app_member = gm.member_id and l.status = 'approved' and l.decided_by is not null
                       and public._norm_phone(l.phone) = public._norm_phone(gm.checkin_phone)))
 where gm.left_at is null and gm.checkin_phone is not null;
