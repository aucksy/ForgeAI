-- 0219 R-1366 (27 Dec 2026, find C-56): the gym's order list always holds every open order.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Needs 0002.
-- Test: supabase/tests/0219_every_open_order.sql.
--
-- WHY. The list was the newest 300 orders. In a gym with a busy shop, an older order that nobody handed over dropped off
--   the list: the desk could not see it, hand it over or cancel it, and its stock stayed taken. "Disconnect the shop"
--   (R-1365) reads this list too, to say which orders are still open.
-- WHAT. 0002's owner_orders. Now: each order that is still open (ordered or ready), and the newest 300 of all.
-- SAFE. It reads only. The same rows, the same order (newest first), the same rights. No table changes.
-- UNDO: run create or replace function public.owner_orders of 0002 again.

create or replace function public.owner_orders(p_key text)
  returns setof public.shop_orders language sql security definer set search_path = public as $$
  with g as materialized (select public._owner_gym(p_key) as id)
  select o.* from public.shop_orders o
   where o.gym_id = (select id from g)
     and (o.status in ('ordered', 'ready')
       or o.order_id in (select x.order_id from public.shop_orders x
                          where x.gym_id = (select id from g)
                          order by x.created_at desc limit 300))
   order by o.created_at desc
$$;

notify pgrst, 'reload schema';
