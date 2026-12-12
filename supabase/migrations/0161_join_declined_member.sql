-- 0161 R-1014 (ledger ON-C): the member app's Gym tab can tell a person kindly that the gym declined her join request,
-- also when her number is still only PENDING, and offer the gym's front desk.
-- Owner approved: member prototype v2.6 (9 Dec 2026) and admin prototype v2 point 3 (10 Dec 2026, "Yes, all 3"): the
-- declined person is NOT told the reason; one kind standard message. Design: docs/designs/R-1014.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0153.
-- Test: supabase/tests/0161_join_declined_member.sql.
--
-- CHANGED:
-- 1. _join_waiting (0153): the declined answer also carries the gym's front desk ({deskPhone, deskWhatsApp}, the same
--    numbers member_membership already sends a member with no plan; 0147 _desk_contact). Never the reason, the note
--    or who declined. The open-request answer is unchanged.
-- 2. member_membership's pending-number branch (0150): it answered NOT_ON_ROSTER only for an OPEN request, so after a
--    decline a pending person fell back to NO_PHONE ("Verify your membership") and could ask again in a loop. Now a
--    declined request answers NOT_ON_ROSTER + joinDeclined too. One exact text swap, checked by its hit count.
-- Undo: re-run 0153 (the _join_waiting block), then 0150's swap on 0055's member_membership.

set lock_timeout = '3s';

create or replace function public._join_waiting(p_gym uuid, p_phone10 text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('joinWaiting', jsonb_build_object(
              'planName', e.data->'selfJoin'->>'planName', 'startsOn', e.data->'selfJoin'->>'startsOn'))
       from public.crm_records e
      where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
        and coalesce(e.data->>'status', 'open') = 'open'
        and jsonb_typeof(e.data->'selfJoin') = 'object'
        and public._norm_phone(e.data->>'phone') = p_phone10
        and e.updated_at > now() - interval '30 days'
      order by e.updated_at desc limit 1),
    (select case when coalesce(e.data->>'status', 'open') = 'lost' and jsonb_typeof(e.data->'declined') = 'object'
                 then jsonb_build_object('joinDeclined', jsonb_build_object(
                        'at', case when jsonb_typeof(e.data->'declined'->'at') = 'number'
                                   then (e.data->'declined'->>'at')::bigint else null end))
                      || public._desk_contact(p_gym)
                 else '{}'::jsonb end
       from public.crm_records e
      where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
        and jsonb_typeof(e.data->'selfJoin') = 'object'
        and public._norm_phone(e.data->>'phone') = p_phone10
        and e.updated_at > now() - interval '30 days'
      order by e.updated_at desc limit 1),
    '{}'::jsonb)
$$;
revoke all on function public._join_waiting(uuid, text) from public, anon, authenticated;

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0161: % expected % match(es) of the old text, found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_membership';
  if position('joinDeclined' in d) = 0 then
    d := pg_temp.swap(d,
      'case when w ? ''joinWaiting'' then',
      'case when w ? ''joinWaiting'' or w ? ''joinDeclined'' then',
      1, 'membership pending declined');
    execute d;
  end if;
end $mig$;

notify pgrst, 'reload schema';
