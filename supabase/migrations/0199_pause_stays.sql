-- 0199 F403 (24 Dec 2026): the member's app can ask until which day a plan is paused.
-- Plan: openspec change pause-request-told.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0154. It touches no function of 0196, 0197 or 0198.
-- BEFORE the live apply: compare the live text of member_plan_requests with 0154. When they differ, stop.
-- Test: supabase/tests/0199_pause_stays.sql.
--
-- WHY: the desk approves a pause, the member taps "Got it", and the app then has no way to ask until which day the plan
--   is paused. "Pause my plan" comes back, and a second phone never knew about the pause.
--
-- WHAT:
--   1. public._plan_pause(gym, list entry): the first and the last day of the approved pause that runs now or is still to
--      start, as {"from","to"}, or null. "Got it" (seen_at) does not matter. A plan that was cancelled or removed has no
--      pause. Of several, the one that starts first. A pause that the desk gave by hand has no request, so it is not one.
--   2. member_plan_requests: the body of 0154, word for word, with one more key: 'pause'. An app that does not know the
--      key does not read it.
--   No table, no column and no saved data changes.
--
-- Undo: run the member_plan_requests of 0154 again, then: drop function public._plan_pause(uuid, text);

set lock_timeout = '3s';

create or replace function public._plan_pause(p_gym uuid, p_roster text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object('from', to_char(q.freeze_from, 'YYYY-MM-DD'), 'to', to_char(q.freeze_to, 'YYYY-MM-DD'))
    from public.gym_plan_requests q
    join public.crm_records m on m.gym_id = q.gym_id and m.kind = 'membership' and m.id = q.membership_id
     and not m.deleted and coalesce(m.data->>'cancelled', 'false') <> 'true'
   where q.gym_id = p_gym and q.roster_id = p_roster and q.kind = 'freeze' and q.status = 'approved'
     and q.freeze_to >= public._ist_today()
   order by q.freeze_from, q.decided_at limit 1
$$;
revoke all on function public._plan_pause(uuid, text) from public, anon, authenticated;

create or replace function public.member_plan_requests(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  link jsonb := public._member_roster_link(p_key);
  g uuid;
  roster text;
begin
  if link ? 'error' then return link; end if;
  g := (link->>'gymId')::uuid;
  roster := link->>'rosterId';
  return jsonb_build_object(
    'ok', true,
    'day', to_char(public._ist_today(), 'YYYY-MM-DD'),
    'pause', public._plan_pause(g, roster),
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', left(btrim(p.data->>'name'), 120),
               'durationUnit', p.data->>'durationUnit',
               'durationCount', case when p.data->>'durationCount' ~ '^[0-9]{1,4}$' then (p.data->>'durationCount')::int end,
               'priceP', case when p.data->>'priceP' ~ '^[0-9]{1,9}$' then (p.data->>'priceP')::bigint end)
             order by p.sort, p.data->>'name', p.id)
        -- 0154: sorted BEFORE the cut (0149 took any 40, then sorted them), and the shared ceiling of 100.
        from (select r.*, case when r.data->>'sortOrder' ~ '^-?[0-9]{1,6}$' then (r.data->>'sortOrder')::int else 0 end as sort
                from public.crm_records r
               where r.gym_id = g and r.kind = 'plan' and not r.deleted
                 and coalesce(r.data->>'active', 'true') <> 'false'
                 and coalesce(btrim(r.data->>'name'), '') <> ''
                 and coalesce(nullif(r.data->>'ptSessions', ''), '0') in ('0', 'null')
               order by sort, r.data->>'name', r.id
               limit 100) p), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(public._plan_request_json(r) order by r.created_at desc)
        from (select * from public.gym_plan_requests
               where gym_id = g and roster_id = roster
                 and (status = 'pending'
                      or (seen_at is null and decided_at > now() - interval '30 days'))
               order by created_at desc limit 10) r), '[]'::jsonb));
end $$;

revoke all on function public.member_plan_requests(text) from public;
grant execute on function public.member_plan_requests(text) to anon, authenticated;

notify pgrst, 'reload schema';
