-- 0103 R-648 (owner, 29 Nov 2026): a proven phone number alone finds and links a member. No first-name match.
--
-- His words: "we cannot verify with the combination of the first name. That does not make sense. If the phone
-- number is there, that should be enough. The name, spelling may match, may not match. Sometimes people may type
-- the full name, sometimes they type something else ... It has to be just the phone number."
-- Seen: a member added by number at a test gym was "not found" when she signed in on her phone with that number.
--
-- What changes (the whole family: every function that asked for the first name to match):
--  A. A number proven by WhatsApp (0068/0093) or by the phone account (0099/0100): found and linked by the number
--     only. Where two list members share the number in one gym, the one whose first name matches is picked first,
--     then the earliest made (the name only breaks a tie; it never refuses).
--       phone_sign_in_find, member_find_gyms, member_claim_phone, phone_account_claim, _phone_for_code, _phone_gym_find
--  B. The links that use the app member's saved number (plans, membership, pay, alerts, push): a member whose
--     number was proven (gym_members.phone_checked_at) needs no name match. A number only typed, never proven,
--     keeps the name check (else anyone typing a stranger's number would see that person's plan and payments).
--       _member_roster_link, _offer_identity, member_gym_plans, member_membership, member_pay_me,
--       _roster_app_members, _push_note_report_request
--  C. New guard: when a member's saved number changes WITHOUT a new proof, the proven mark is cleared, so a typed
--     number is never trusted as proven.
--
-- How: each function is rewritten from its LIVE definition with exact text swaps; every swap must hit exactly the
-- expected number of times or the whole migration stops (nothing half-done).
-- Undo: re-run the CREATE OR REPLACE blocks of 0024, 0025, 0035, 0054, 0055, 0057, 0068, 0073, 0093 and 0100 for
-- these functions, and drop trigger gym_members_phone_proof_guard + function _gym_members_phone_proof_guard.

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0103: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare
  d text;
  nl text;
  fn text;
begin
  -- ---------------------------------------------------------------- A. proven numbers: the number alone
  -- phone_sign_in_find (0093)
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'phone_sign_in_find';
  d := pg_temp.swap(d, 'where fk is not null and r.kind = ''member''', 'where r.kind = ''member''', 1, 'sign_in fk');
  d := pg_temp.swap(d, E'       and public._first_name_key(r.data->>''fullName'') = fk\n', '', 1, 'sign_in name');
  execute d;

  -- member_find_gyms (0068)
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_find_gyms';
  d := pg_temp.swap(d, E'  if fk is null then return jsonb_build_object(''error'', ''NAME_NEEDED''); end if;\n', '', 1, 'find NAME_NEEDED');
  d := pg_temp.swap(d, E'           and public._first_name_key(r.data->>''fullName'') = fk\n', '', 1, 'find name');
  d := pg_temp.swap(d, E'order by g.gym_id,\n',
       E'order by g.gym_id, (fk is not null and public._first_name_key(r.data->>''fullName'') = fk) desc,\n', 1, 'find order');
  execute d;

  -- member_claim_phone (0068) and phone_account_claim (0100): link the list row by the number; name breaks a tie
  foreach fn in array array['member_claim_phone', 'phone_account_claim'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = fn;
    d := pg_temp.swap(d,
         E'     and public._first_name_key(r.data->>''fullName'') = public._first_name_key(m.name)\n   order by case',
         E'   order by (public._first_name_key(r.data->>''fullName'') = public._first_name_key(m.name)) desc nulls last, case',
         1, fn || ' name');
    execute d;
  end loop;

  -- _phone_for_code (0100): which number this phone account holds; searched over every list number, not by name
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = '_phone_for_code';
  d := pg_temp.swap(d,
       E'where fk is not null and s.removed_at is null and p_gym is null\n             and public._first_name_key(s.name) = fk',
       'where s.removed_at is null and p_gym is null', 1, 'code staff');
  d := pg_temp.swap(d, 'where fk is not null and r.kind = ''member''', 'where r.kind = ''member''', 1, 'code fk');
  d := pg_temp.swap(d, E'\n             and public._first_name_key(r.data->>''fullName'') = fk) c', ') c', 1, 'code name');
  execute d;

  -- _phone_gym_find (0100)
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = '_phone_gym_find';
  d := pg_temp.swap(d,
       E'where fk is not null and s.phone = ph and s.removed_at is null\n       and public._first_name_key(s.name) = fk',
       'where s.phone = ph and s.removed_at is null', 1, 'gym_find staff');
  d := pg_temp.swap(d, 'where fk is not null and r.kind = ''member''', 'where r.kind = ''member''', 1, 'gym_find fk');
  d := pg_temp.swap(d, E'       and public._first_name_key(r.data->>''fullName'') = fk\n', '', 1, 'gym_find name');
  execute d;

  -- ---------------------------------------------------------------- B. saved number: proven = no name check
  foreach fn in array array['_member_roster_link', 'member_gym_plans', 'member_membership'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = fn;
    nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
    d := pg_temp.swap(d,
         'if public._first_name_key(roster.data->>''fullName'') is null' || nl ||
         '     or public._first_name_key(roster.data->>''fullName'') is distinct from public._first_name_key(m.name) then',
         'if m.phone_checked_at is null and (public._first_name_key(roster.data->>''fullName'') is null' || nl ||
         '     or public._first_name_key(roster.data->>''fullName'') is distinct from public._first_name_key(m.name)) then',
         1, fn || ' name');
    execute d;
  end loop;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = '_offer_identity';
  nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
  d := pg_temp.swap(d,
       'if public._first_name_key(roster.data->>''fullName'') is null' || nl ||
       '     or public._first_name_key(roster.data->>''fullName'') is distinct from public._first_name_key(p_m.name) then',
       'if p_m.phone_checked_at is null and (public._first_name_key(roster.data->>''fullName'') is null' || nl ||
       '     or public._first_name_key(roster.data->>''fullName'') is distinct from public._first_name_key(p_m.name)) then',
       1, '_offer_identity name');
  execute d;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_pay_me';
  nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
  d := pg_temp.swap(d,
       'if sharing = 1 and public._first_name_key(roster.data->>''fullName'') is not null' || nl ||
       '         and public._first_name_key(roster.data->>''fullName'') = public._first_name_key(m.name) then',
       'if sharing = 1 and (m.phone_checked_at is not null or (public._first_name_key(roster.data->>''fullName'') is not null' || nl ||
       '         and public._first_name_key(roster.data->>''fullName'') = public._first_name_key(m.name))) then',
       1, 'member_pay_me name');
  execute d;

  foreach fn in array array['_roster_app_members', '_push_note_report_request'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = fn;
    d := pg_temp.swap(d,
         'and public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName'')',
         'and (gm.phone_checked_at is not null or public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName''))',
         1, fn || ' name');
    execute d;
  end loop;
end $mig$;

-- ---------------------------------------------------------------- C. a typed number is never "proven"
create or replace function public._gym_members_phone_proof_guard()
  returns trigger language plpgsql set search_path = public as $$
begin
  if new.checkin_phone is distinct from old.checkin_phone
     and new.phone_checked_at is not distinct from old.phone_checked_at then
    new.phone_checked_at := null;
  end if;
  return new;
end $$;
revoke all on function public._gym_members_phone_proof_guard() from public, anon, authenticated;

drop trigger if exists gym_members_phone_proof_guard on public.gym_members;
create trigger gym_members_phone_proof_guard
  before update of checkin_phone on public.gym_members
  for each row execute function public._gym_members_phone_proof_guard();
