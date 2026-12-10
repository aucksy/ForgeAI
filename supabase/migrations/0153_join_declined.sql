-- 0153 R-978 (admin onboarding v2, slice 1): the member app can learn that the gym declined their membership request.
-- Owner approved prototype v2 on 10 Dec 2026 ("Yes, all 3"): the declined person is NOT told the reason; they get one
-- kind standard line. The panel saves a decline as the request's enquiry with status 'lost' and a `declined` block
-- ({reason, note, at, byName}); reason and note stay with the gym and are NEVER returned here.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0150.
-- The member app reads `joinDeclined` in the version after 0.83 (feature freeze); until then nothing reads it.
-- Test: supabase/tests/0153_join_declined.sql.
--
-- CHANGED: _join_waiting (0147). An OPEN request still answers joinWaiting exactly as before. With none open, the
-- NEWEST join request for that number at this gym in the last 30 days that the desk declined answers
-- {"joinDeclined": {"at": <epoch ms>}} - no reason, no note, no name. A request the desk reopened (status open, the
-- block cleared) or later approved is newer or open, so it wins; an older decline never shows over a newer request.
-- Undo: re-run the _join_waiting block of 0147.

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

notify pgrst, 'reload schema';
