-- 0154 R-999 (F332): no list of a gym's plans is cut silently. Design: docs/designs/R-999.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0149.
-- Test: supabase/tests/0154_plan_lists_no_silent_cap.sql.
--
-- Found 11 Dec 2026: a gym's public page showed at most 12 plans (_gym_page_plans 'limit 12') and its AI helper,
-- which answers only from the page, never knew the rest. The same family: the online join form took at most 40
-- (_self_join_plans), and "Renew my plan" (member_plan_requests) took ANY 40 plans (cut before sorting), so a
-- renewal could miss the member's own plan in a big gym.
-- One ceiling now, PLANS_MAX = 100 (deploy/panel/gymPage.js), cut only after the gym's own order (sortOrder, name, id):
--   _gym_page_plans (0080)       -> up to 101: the page shows 100 and, when a 101st exists, says there are more.
--   _self_join_plans (0077)      -> up to 101: the join form shows 100 and says there are more. Payment checks read
--                                   this list too; a plan found here is a real plan at its real price.
--   member_plan_requests (0149)  -> sorted first, then up to 100. Everything else is 0149's answer, unchanged
--                                   (priceP included; 0149 is live since 10 Dec 2026).
-- No table change. Undo: re-run 0080's _gym_page_plans, 0077's _self_join_plans and 0149's member_plan_requests.

set lock_timeout = '3s';

create or replace function public._gym_page_plans(p_gym uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'durationUnit', p.unit, 'durationCount', p.cnt,
                                               'priceP', p.price, 'joiningFeeP', p.fee) order by p.sort, p.name, p.id), '[]'::jsonb)
    from (select r.id, left(btrim(r.data->>'name'), 60) as name, r.data->>'durationUnit' as unit,
                 (r.data->>'durationCount')::int as cnt, (r.data->>'priceP')::bigint as price,
                 case when coalesce(r.data->>'joiningFeeP', '') ~ '^[0-9]{1,9}$' then (r.data->>'joiningFeeP')::bigint else 0 end as fee,
                 case when r.data->>'sortOrder' ~ '^-?[0-9]{1,6}$' then (r.data->>'sortOrder')::int else 0 end as sort
            from public.crm_records r
           where r.gym_id = p_gym and r.kind = 'plan' and not r.deleted
             and coalesce(r.data->>'active', 'true') <> 'false'
             and coalesce(btrim(r.data->>'name'), '') <> ''
             and r.data->>'durationUnit' in ('day', 'month')
             and coalesce(r.data->>'durationCount', '') ~ '^[1-9][0-9]{0,3}$'
             and coalesce(r.data->>'priceP', '') ~ '^[0-9]{1,9}$'
           order by 7, 2, 1
           limit 101) p
$$;

create or replace function public._self_join_plans(p_gym uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'name', p.name, 'durationUnit', p.unit, 'durationCount', p.cnt,
           'priceP', p.price, 'joiningFeeP', p.fee, 'totalP', p.price + p.fee)
         order by p.sort, p.name, p.id), '[]'::jsonb)
    from (select r.id, left(btrim(r.data->>'name'), 80) as name, r.data->>'durationUnit' as unit,
                 (r.data->>'durationCount')::int as cnt, (r.data->>'priceP')::bigint as price,
                 case when coalesce(r.data->>'joiningFeeP', '') ~ '^[0-9]{1,9}$' then (r.data->>'joiningFeeP')::bigint else 0 end as fee,
                 case when r.data->>'sortOrder' ~ '^-?[0-9]{1,6}$' then (r.data->>'sortOrder')::int else 0 end as sort
            from public.crm_records r
           where r.gym_id = p_gym and r.kind = 'plan' and not r.deleted
             and coalesce(r.data->>'active', 'true') <> 'false'
             and coalesce(btrim(r.data->>'name'), '') <> ''
             and coalesce(nullif(r.data->>'ptSessions', ''), '0') in ('0', 'null')
             and r.data->>'durationUnit' in ('day', 'month')
             and coalesce(r.data->>'durationCount', '') ~ '^[1-9][0-9]{0,3}$'
             and coalesce(r.data->>'priceP', '') ~ '^[0-9]{1,9}$'
           order by 7, 2, 1
           limit 101) p
$$;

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

revoke all on function public._gym_page_plans(uuid) from public, anon, authenticated;
revoke all on function public._self_join_plans(uuid) from public, anon, authenticated;
revoke all on function public.member_plan_requests(text) from public;
grant execute on function public.member_plan_requests(text) to anon, authenticated;

notify pgrst, 'reload schema';
