-- R-1366 test (0219): the gym's order list holds every open order, also when 300 newer ones came after it.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so nothing stays:
--   "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0219 it fails (1ordered, 2ready, 3count).

create or replace function pg_temp.t219_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  g uuid; h uuid; fails text := ''; checks int := 0; bad text := 'none';
begin
  insert into public.gyms(name, join_code) values ('T219 Gym', 'T219GA') returning gym_id into g;
  insert into public.gyms(name, join_code) values ('T219 Other', 'T219GB') returning gym_id into h;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t219-owner-A'));
  -- Four old orders, one of each state, then 305 newer ones that are handed over; one open order of another gym.
  insert into public.shop_orders(gym_id, order_no, lines, total_p, status, cancelled_by, created_at) values
    (g, 1, '[]', 100, 'ordered',   null,  now() - interval '40 days'),
    (g, 2, '[]', 100, 'ready',     null,  now() - interval '39 days'),
    (g, 3, '[]', 100, 'collected', null,  now() - interval '38 days'),
    (g, 4, '[]', 100, 'cancelled', 'gym', now() - interval '37 days'),
    (h, 1, '[]', 100, 'ordered',   null,  now() - interval '1 day');
  insert into public.shop_orders(gym_id, order_no, lines, total_p, status, created_at)
    select g, 10 + i, '[]', 100, 'collected', now() - interval '30 days' + make_interval(mins => i) from generate_series(1, 305) i;

  checks := checks + 1; fails := fails || pg_temp.t219_is('1ordered', (select count(*)::text from public.owner_orders('t219-owner-A') where order_no = 1), '1');
  checks := checks + 1; fails := fails || pg_temp.t219_is('2ready', (select count(*)::text from public.owner_orders('t219-owner-A') where order_no = 2), '1');
  checks := checks + 1; fails := fails || pg_temp.t219_is('3count', (select count(*)::text from public.owner_orders('t219-owner-A')), '302');
  -- The closed old ones stay off the list, as before; so does the other gym.
  checks := checks + 1; fails := fails || pg_temp.t219_is('4closed', (select count(*)::text from public.owner_orders('t219-owner-A') where order_no in (3, 4)), '0');
  checks := checks + 1; fails := fails || pg_temp.t219_is('5gym', (select count(*)::text from public.owner_orders('t219-owner-A') where gym_id <> g), '0');
  -- Newest first, as before.
  checks := checks + 1; fails := fails || pg_temp.t219_is('6first', (select order_no::text from public.owner_orders('t219-owner-A') limit 1), '315');
  -- The desk finishes the two old open orders; then they are closed orders and leave the list.
  perform public.owner_set_order_status('t219-owner-A', (select order_id from public.shop_orders where gym_id = g and order_no = 1), 'collected');
  perform public.owner_set_order_status('t219-owner-A', (select order_id from public.shop_orders where gym_id = g and order_no = 2), 'cancelled');
  checks := checks + 1; fails := fails || pg_temp.t219_is('6finished', (select string_agg(status, ',' order by order_no) from public.shop_orders where gym_id = g and order_no in (1, 2)), 'collected,cancelled');
  checks := checks + 1; fails := fails || pg_temp.t219_is('6left', (select count(*)::text || '/' || count(*) filter (where order_no in (1, 2))::text from public.owner_orders('t219-owner-A')), '300/0');
  begin
    perform * from public.owner_orders('t219-nobody');
  exception when others then bad := sqlerrm;
  end;
  checks := checks + 1; fails := fails || pg_temp.t219_is('7badkey', bad, 'BAD_KEY');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
