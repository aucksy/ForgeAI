-- 0104 R-649 (owner, 29 Nov 2026: "Yes, fix it now"): one app member = one person on the gym's list, remembered.
--
-- Seen in the 0103 review: a dad (added first) and his son share one number. The son proves the number; check-in
-- then marked the DAD present and let the son in on the dad's plan, and plans, membership and pay stopped with
-- "shared number". Cause: every screen picked "the oldest list member with this number".
--
-- Fix (the whole family: every place that picks the list person from the number):
--  1. gym_members.roster_id: the list person this app member is. Set when the number is proven (member_claim_phone,
--     phone_account_claim: the person whose first name matches, else the oldest) and when the desk approves a typed
--     number (owner_decide_phone_link: the person on that request).
--  2. _member_roster_pick(member, gym, number): the remembered person while it is still on the list with that
--     number; else the old pick (oldest). Used by member_check_in, member_membership, member_gym_plans,
--     member_pay_me, member_auto_reminders, _member_roster_link, _offer_identity.
--  3. A shared number no longer stops plans, membership and pay when the person is remembered.
--  4. Check-in on a shared number with NO remembered person goes to the desk (never the wrong person).
--  5. Alerts reach the remembered person's app, also on a shared number and for a list name with no letters.
--  6. The 0104 guard: a saved number changed without a proof or a desk yes forgets the person too.
--  7. Gym search: a list person with no usable name sorts after the one whose name matches.
--  8. Backfill: members linked before today get their person where it is certain (one name match among the
--     people on that number, else the desk's approved request).
-- Undo: re-run the CREATE OR REPLACE blocks of 0103's targets and 0016/0048/0068/0100 for the functions below,
-- drop function _member_roster_pick, alter table gym_members drop column roster_id.

alter table public.gym_members add column if not exists roster_id text;

create or replace function public._member_roster_pick(p_member uuid, p_gym uuid, p_phone10 text)
  returns public.crm_records language plpgsql stable security definer set search_path = public as $$
declare rid text; r public.crm_records;
begin
  select gm.roster_id into rid from public.gym_members gm where gm.member_id = p_member and gm.gym_id = p_gym;
  if rid is not null and p_phone10 is not null then
    select * into r from public.crm_records x
     where x.gym_id = p_gym and x.kind = 'member' and x.id = rid and not x.deleted
       and coalesce(x.data->>'archived', 'false') <> 'true'
       and public._norm_phone(x.data->>'phone') = p_phone10;
    if r.id is not null then return r; end if;
  end if;
  return public._checkin_roster_member(p_gym, p_phone10);
end $$;
revoke all on function public._member_roster_pick(uuid, uuid, text) from public, anon, authenticated;

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0104: % expected % hit(s), found %', p_what, p_times, n;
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
  -- 2 + 3: the remembered person, and no "shared number" stop for them
  foreach fn in array array['_member_roster_link', 'member_gym_plans', 'member_membership'] loop
    d := pg_temp.def(fn);
    d := pg_temp.swap(d, 'roster := public._checkin_roster_member(g.gym_id, ph);',
                         'roster := public._member_roster_pick(m.member_id, g.gym_id, ph);', 1, fn || ' pick');
    d := pg_temp.swap(d, 'if sharing > 1 then', 'if sharing > 1 and roster.id is distinct from m.roster_id then', 1, fn || ' sharing');
    execute d;
  end loop;

  d := pg_temp.def('_offer_identity');
  d := pg_temp.swap(d, 'roster := public._checkin_roster_member(g.gym_id, ph);',
                       'roster := public._member_roster_pick(p_m.member_id, g.gym_id, ph);', 1, '_offer_identity pick');
  d := pg_temp.swap(d, 'if sharing > 1 then', 'if sharing > 1 and roster.id is distinct from p_m.roster_id then', 1, '_offer_identity sharing');
  execute d;

  d := pg_temp.def('member_pay_me');
  d := pg_temp.swap(d, 'roster := public._checkin_roster_member(m.gym_id, ph);',
                       'roster := public._member_roster_pick(m.member_id, m.gym_id, ph);', 1, 'pay pick');
  d := pg_temp.swap(d, 'if sharing = 1 and (', 'if (sharing = 1 or (m.roster_id is not null and roster.id = m.roster_id)) and (', 1, 'pay sharing');
  execute d;

  d := pg_temp.def('member_auto_reminders');
  d := pg_temp.swap(d, 'roster := public._checkin_roster_member(m.gym_id, public._norm_phone(m.checkin_phone));',
                       'roster := public._member_roster_pick(m.member_id, m.gym_id, public._norm_phone(m.checkin_phone));', 1, 'reminders pick');
  execute d;

  -- 2 + 4: check-in uses the remembered person; a shared number with none goes to the desk
  d := pg_temp.def('member_check_in');
  d := pg_temp.swap(d, 'roster := public._checkin_roster_member(g.gym_id, ph);',
                       'roster := public._member_roster_pick(m.member_id, g.gym_id, ph);', 1, 'check_in pick');
  d := pg_temp.swap(d, E'  if typed then\n',
       E'  -- 0104: the number is shared on the gym''s list and this app member''s person is not known: the desk\n'
    || E'  -- checks them in (never the wrong person''s visit or plan).\n'
    || E'  if not typed and roster.id is distinct from m.roster_id\n'
    || E'     and (select count(*) from public.crm_records r2\n'
    || E'           where r2.gym_id = g.gym_id and r2.kind = ''member'' and not r2.deleted\n'
    || E'             and coalesce(r2.data->>''archived'', ''false'') <> ''true''\n'
    || E'             and public._norm_phone(r2.data->>''phone'') = ph) > 1 then\n'
    || E'    return jsonb_build_object(''error'', ''TOO_MANY_NUMBERS'', ''deskCheck'', true, ''gymName'', g.name);\n'
    || E'  end if;\n\n'
    || E'  if typed then\n', 1, 'check_in desk');
  execute d;

  -- 1: remember the person when the number is proven, or the desk says yes
  foreach fn in array array['member_claim_phone', 'phone_account_claim'] loop
    d := pg_temp.def(fn);
    d := pg_temp.swap(d, 'phone_checked_at = now()', 'phone_checked_at = now(), roster_id = roster.id', 1, fn || ' remember');
    execute d;
  end loop;

  d := pg_temp.def('owner_decide_phone_link');
  d := pg_temp.swap(d, 'set checkin_phone = q.phone, phone = q.phone',
                       'set checkin_phone = q.phone, phone = q.phone, roster_id = q.roster_id', 1, 'desk remember');
  execute d;

  -- 5: alerts reach the remembered person's app
  d := pg_temp.def('_roster_app_members');
  d := pg_temp.swap(d, 'if ph is null or public._first_name_key(roster.data->>''fullName'') is null then return; end if;',
                       'if ph is null then return; end if;', 1, 'roster_app name');
  d := pg_temp.swap(d, E'  if sharing > 1 then return; end if;\n', '', 1, 'roster_app sharing');
  d := pg_temp.swap(d,
       'and (gm.phone_checked_at is not null or public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName''))',
       'and (gm.roster_id = roster.id or (gm.roster_id is null and sharing <= 1 and (gm.phone_checked_at is not null'
       || ' or (public._first_name_key(roster.data->>''fullName'') is not null'
       || ' and public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName'')))))', 1, 'roster_app who');
  execute d;

  d := pg_temp.def('_push_note_report_request');
  d := pg_temp.swap(d, 'and ph is not null and public._first_name_key(roster.data->>''fullName'') is not null then',
                       'and ph is not null then', 1, 'report name');
  d := pg_temp.swap(d, 'if sharing <= 1 then', 'if true then', 1, 'report sharing');
  d := pg_temp.swap(d,
       'and (gm.phone_checked_at is not null or public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName''))',
       'and (gm.roster_id = roster.id or (gm.roster_id is null and sharing <= 1 and (gm.phone_checked_at is not null'
       || ' or (public._first_name_key(roster.data->>''fullName'') is not null'
       || ' and public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName'')))))', 1, 'report who');
  execute d;

  -- 7: gym search sorts a no-name list person last
  d := pg_temp.def('member_find_gyms');
  d := pg_temp.swap(d, '= fk) desc,', '= fk) desc nulls last,', 1, 'find sort');
  execute d;
end $mig$;

-- 6: a typed number forgets the proof AND the person
create or replace function public._gym_members_phone_proof_guard()
  returns trigger language plpgsql set search_path = public as $$
begin
  -- A new number with no fresh proof (phone_checked_at unchanged) and no person named in the same update (a proof
  -- or the desk's yes names one) forgets both.
  if new.checkin_phone is distinct from old.checkin_phone then
    if new.phone_checked_at is not distinct from old.phone_checked_at then
      new.phone_checked_at := null;
      if new.roster_id is not distinct from old.roster_id then
        new.roster_id := null;
      end if;
    end if;
  end if;
  return new;
end $$;

-- 8: backfill, only where certain
update public.gym_members gm set roster_id = x.rid
  from (
    select gm2.member_id,
           coalesce(
             (select min(r.id) from public.crm_records r
               where r.gym_id = gm2.gym_id and r.kind = 'member' and not r.deleted
                 and coalesce(r.data->>'archived', 'false') <> 'true'
                 and public._norm_phone(r.data->>'phone') = public._norm_phone(gm2.checkin_phone)
                 and public._first_name_key(r.data->>'fullName') = public._first_name_key(gm2.name)
              having count(*) = 1),
             (select l.roster_id from public.gym_phone_links l
               where l.app_member = gm2.member_id and l.status = 'approved'
                 and public._norm_phone(l.phone) = public._norm_phone(gm2.checkin_phone)
               order by l.decided_at desc nulls last limit 1)) as rid
      from public.gym_members gm2
     where gm2.roster_id is null and gm2.left_at is null and gm2.checkin_phone is not null
  ) x
 where gm.member_id = x.member_id and x.rid is not null;
