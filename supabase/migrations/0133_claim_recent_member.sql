-- 0133 R-917 recycled numbers (owner, Sat 5 Dec 2026 ~19:10 IST, "Yes, your picks": LIMIT).
-- NOT APPLIED LIVE. CI only until the owner applies it in the browser.
--
-- Seen in the R-917 review: after the gym-first join, the app hands the WhatsApp proof straight to member_claim_phone,
-- which links the gym's list member with that number whatever the plan. A recycled number (an ex-member's old number,
-- now held by someone else) would then link the new holder to the old person's record at the same gym.
--
-- Rule (the claim links a list member only if ONE of these is true):
--   1. a running or future plan, or a plan that ended within the last 12 months (India date);
--   2. a pass member (FITPASS, cultpass...: 0055 _pass_company);
--   3. no plan at all, and added to the gym's list within the last 90 days (data.createdAt; a record without it uses
--      the row's updated_at).
-- A plan here = a membership record that is not deleted and not cancelled. Anyone else gets the existing NOT_ON_ROSTER
-- answer, and the proof is kept for another try (as today). Such a person goes through the desk (the desk's approve
-- path, owner_decide_phone_link, is unchanged).
-- The person remembered for the app (0104/0105 roster_id): 0105's sure person as before; when 0105 finds nobody (a
-- number on two records) and only ONE of them passes the rule, that one (never the old record of a recycled number).
--
-- How: member_claim_phone is rewritten from its LIVE definition (0068, as 0103/0104/0105 left it) with exact text
-- swaps; a swap that does not hit exactly as expected stops the whole migration. Re-runnable (skips when done).
-- Not changed: phone_account_claim (0100, the signed-in phone account's "A gym added you"), the plan-today searches
-- (member_find_gyms, phone_sign_in_find), the desk's yes.
-- Test: supabase/tests/0917_claim_any_plan.sql (CI runs it after every migration).
-- Undo: re-run 0068's member_claim_phone, then 0103, 0104 and 0105's member_claim_phone swaps;
--       drop function public._claim_recent_ok(public.crm_records).

set lock_timeout = '3s';

-- May a proven number link this list member? (rule above). No grants: only member_claim_phone calls it.
create or replace function public._claim_recent_ok(p_r public.crm_records)
  returns boolean language sql stable security definer set search_path = public as $$
  with plans as (
    select max(m.data->>'endsOn') as last_end, count(*) as n
      from public.crm_records m
     where m.gym_id = p_r.gym_id and m.kind = 'membership' and not m.deleted
       and m.data->>'memberId' = p_r.id
       and coalesce(m.data->>'cancelled', 'false') <> 'true'
  )
  select public._pass_company(p_r.data) is not null
      or coalesce(p.last_end >= to_char((now() at time zone 'Asia/Kolkata')::date - interval '12 months', 'YYYY-MM-DD'), false)
      or (p.n = 0 and coalesce(case when p_r.data->>'createdAt' ~ '^[0-9]{1,15}$'
                                    then to_timestamp((p_r.data->>'createdAt')::bigint / 1000.0) end,
                               p_r.updated_at) >= now() - interval '90 days')
    from plans p
$$;
revoke all on function public._claim_recent_ok(public.crm_records) from public, anon, authenticated;

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0133: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_claim_phone';
  if position('_claim_recent_ok' in d) > 0 then return; end if;
  -- Both look-ups of the list member by number: the pick, and the "number on the list at all" check after it, so a
  -- number held only by old records answers NOT_ON_ROSTER (never NAME_MISMATCH).
  d := pg_temp.swap(d, 'and public._norm_phone(r.data->>''phone'') = ph',
                       'and public._norm_phone(r.data->>''phone'') = ph and public._claim_recent_ok(r)', 2, 'claim recent');
  -- The remembered person (0105's sure rule), else the linked person when it is the ONLY one on this number that the
  -- rule above allows (a recycled number: the old record never becomes the person whose plan the app shows).
  d := pg_temp.swap(d, 'roster_id = public._sure_roster(g.gym_id, ph, m.name, true)',
                       'roster_id = coalesce(public._sure_roster(g.gym_id, ph, m.name, true),'
                    || ' case when (select count(*) from public.crm_records r2 where r2.gym_id = g.gym_id and r2.kind = ''member'''
                    || ' and not r2.deleted and coalesce(r2.data->>''archived'', ''false'') <> ''true'''
                    || ' and public._norm_phone(r2.data->>''phone'') = ph and public._claim_recent_ok(r2)) = 1 then roster.id end)',
                    1, 'claim remember');
  execute d;
end $mig$;

notify pgrst, 'reload schema';
