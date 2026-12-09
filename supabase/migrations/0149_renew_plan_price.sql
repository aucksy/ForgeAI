-- 0149 R-950 slice 3: "Renew my plan" shows each plan's price and can be paid online (owner approved the design on
-- 9 Dec 2026, ~23:35 IST: "now you can get to building it"; prototype ef9e5b51, renewSheet). Design: docs/designs/R-950.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0044.
-- Test: supabase/tests/0149_renew_plan_price.sql (CI runs it after every migration; pasted into the SQL Editor it always
-- ends in an error and so changes nothing).
--
-- CHANGED (one function, one new key; nothing else):
--   member_plan_requests(key): each plan in `plans` also carries priceP (paise, the gym's own plan price; null when the
--   plan has none). The member app shows it only when the gym can take the money online; the panel Worker
--   (deploy/panel/pay.js /api/pay/renew) reads it as the ONLY amount it charges for a renewal (never a number from the
--   app, never a joining fee). The price is the same one the gym's public join page already shows (0077
--   _self_join_plans), so nothing private is shown. An older app ignores the new key.
-- Why not a new function: the Worker already proves the member with the member key here (0023 identity checks inside
--   _member_roster_link), and reads the member's own waiting request (its planId) in the same answer.
-- Undo: re-run 0044's member_plan_requests (the answer then has no priceP; online renewal payments say NO_PRICE and the
--   sheet is as before: pay at the desk).

set lock_timeout = '3s';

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
               -- 0149: the plan's own price (paise); null when it has none or it is not a whole number.
               'priceP', case when p.data->>'priceP' ~ '^[0-9]{1,9}$' then (p.data->>'priceP')::bigint end)
             order by case when p.data->>'sortOrder' ~ '^-?[0-9]{1,6}$' then (p.data->>'sortOrder')::int else 0 end,
                      p.data->>'name')
        from (select * from public.crm_records
               where gym_id = g and kind = 'plan' and not deleted
                 and coalesce(data->>'active', 'true') <> 'false'
                 and coalesce(btrim(data->>'name'), '') <> ''
                 and coalesce(nullif(data->>'ptSessions', ''), '0') in ('0', 'null')
               limit 40) p), '[]'::jsonb),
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
