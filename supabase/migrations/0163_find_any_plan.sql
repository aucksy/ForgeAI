-- 0163 R-1060 Find my gym finds a member whose plan ended lately or starts later (approved onboarding prototype,
-- owner 15 Dec 2026; decision D23 of the night build). NOT APPLIED LIVE. CI only until the owner's yes at release.
--
-- Seen: Find my gym (member_find_gyms, 0068) and phone sign-in (phone_sign_in_find, 0093) list a gym only when the
-- member's plan runs TODAY (or she comes on a pass). A member whose plan ended last month, or whose new plan starts
-- next week, proves her number and hears "not on MettleUp", although the join that follows (member_claim_phone, 0133)
-- would link her.
--
-- Rule now (both searches): a list member with this proven number is found when
--   1. her plan runs today or she comes on a pass (as before; the number alone, 0103), OR
--   2. the widening: 0133's _claim_recent_ok (a plan that ended within 12 months or starts later, or no plan and
--      added within 90 days) AND her first name on the gym's list matches the first name sent by the app. The name
--      guards a recycled number: an ex-member's old number now held by someone else never shows that gym.
-- A row found only through 2 sends no end date (endsOn stays the running plan's last day, so it is null there).
-- member_find_gyms only: when no gym is found but such a widened row exists with ANOTHER first name (or no name was
-- sent), the answer is {ok, gyms: [], nameCheck: true}: the app asks once "Your first name, as your gym has it" and
-- searches again (review fix G3). nameCheck carries no gym name, no date, nothing else.
-- A gym with both kinds of row for the number picks the running one first (its end date shows).
--
-- How: both functions are rewritten from their LIVE definitions (0068/0093 as 0103/0104 left them) with exact text
-- swaps; a swap that does not hit exactly as expected stops the whole migration. Re-runnable (skips when done).
-- Needs 0133 (_claim_recent_ok): stops when it is missing.
-- Grants: unchanged (both functions stay callable by anon and authenticated, already on security.sql's lists).
-- Test: supabase/tests/1060_find_any_plan.sql (CI runs it after every migration).
-- Undo: re-run 0068's member_find_gyms and 0093's phone_sign_in_find, then 0103's and 0104's swaps for them.

set lock_timeout = '3s';

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0163: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  if to_regprocedure('public._claim_recent_ok(public.crm_records)') is null then
    raise exception '0163: apply 0133 first (_claim_recent_ok is missing)';
  end if;

  -- ---------------------------------------------------------------- member_find_gyms (Find my gym)
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_find_gyms';
  if position('_claim_recent_ok' in d) = 0 then
    d := pg_temp.swap(d, 'and public._checkin_plan_ok(g.gym_id, r.id, day)',
         'and (public._checkin_plan_ok(g.gym_id, r.id, day) or (fk is not null'
         || ' and public._first_name_key(r.data->>''fullName'') = fk and public._claim_recent_ok(r)))', 1, 'find widen');
    d := pg_temp.swap(d, 'order by g.gym_id,', 'order by g.gym_id, public._checkin_plan_ok(g.gym_id, r.id, day) desc,',
         1, 'find order');
    d := pg_temp.swap(d, 'return jsonb_build_object(''ok'', true, ''gyms'', found_gyms);',
         'return jsonb_build_object(''ok'', true, ''gyms'', found_gyms, ''nameCheck'', found_gyms = ''[]''::jsonb and exists ('
         || 'select 1 from public.crm_records r join public.gyms g on g.gym_id = r.gym_id'
         || ' where r.kind = ''member'' and not r.deleted and public._norm_phone(r.data->>''phone'') = ph'
         || ' and coalesce(r.data->>''archived'', ''false'') <> ''true'' and coalesce(g.status, ''trial'') <> ''suspended'''
         || ' and (fk is null or public._first_name_key(r.data->>''fullName'') is distinct from fk)'
         || ' and public._claim_recent_ok(r)));', 1, 'find nameCheck');
    execute d;
  end if;

  -- ---------------------------------------------------------------- phone_sign_in_find (phone sign-in)
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'phone_sign_in_find';
  if position('_claim_recent_ok' in d) = 0 then
    d := pg_temp.swap(d, 'and public._checkin_plan_ok(r.gym_id, r.id, day)',
         'and (public._checkin_plan_ok(r.gym_id, r.id, day) or (fk is not null'
         || ' and public._first_name_key(r.data->>''fullName'') = fk and public._claim_recent_ok(r)))', 1, 'sign_in widen');
    execute d;
  end if;
end $mig$;

notify pgrst, 'reload schema';
