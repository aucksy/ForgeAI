-- 0150 R-950 app slice: the Gym tab's "Waiting for <gym> to confirm" also for a member whose number is only PENDING.
-- Owner approved the design on 9 Dec 2026 (~23:35 IST: "now you can get to building it"). Design: docs/designs/R-950.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0147.
-- Test: supabase/tests/0950_front_desk.sql (checks 31-33).
--
-- Why: after "Your number is not on the list" her proven number waits in member_pending_phones (0147) and is NOT her
-- check-in number yet (a recycled number must never link an old record). member_membership read only the check-in
-- number, so the Gym tab said "Verify your membership" (NO_PHONE) while her join request waited at the desk. Now:
-- NO_PHONE with a pending number that has an open "Joined online" request (0147 _join_waiting) answers NOT_ON_ROSTER
-- plus joinWaiting, exactly as a linked number does. Without such a request NO_PHONE stays as before.
-- CHANGED: member_membership (one exact text swap, checked by its hit count). Nothing else.
-- Undo: re-run 0055's member_membership, then 0147's swap block.

set lock_timeout = '3s';

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0150: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_membership';
  if position('member_pending_phones' in d) = 0 then
    d := pg_temp.swap(d,
      'if ph is null then return jsonb_build_object(''error'', ''NO_PHONE'', ''gymName'', g.name); end if;',
      'if ph is null then return jsonb_build_object(''error'', ''NO_PHONE'', ''gymName'', g.name)'
      || ' || coalesce((select case when w ? ''joinWaiting'' then jsonb_build_object(''error'', ''NOT_ON_ROSTER'') || w end'
      || ' from (select public._join_waiting(g.gym_id, pp.phone) as w from public.member_pending_phones pp'
      || ' where pp.member_id = m.member_id and pp.gym_id = g.gym_id and pp.at > now() - interval ''30 days'') q),'
      || ' ''{}''::jsonb); end if;',
      1, 'membership pending');
    execute d;
  end if;
end $mig$;

notify pgrst, 'reload schema';
