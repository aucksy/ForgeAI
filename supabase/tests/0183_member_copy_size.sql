-- 0183 test: one member's saved copy has a top size of 25,000,000 bytes, the 7-day bin included. Real copies are far
-- under it. At the top the answer is COPY_FULL, which the app shows; a smaller item, a delete and an old edit always go.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0183 this test fails (hq_copies_near and the top size are not there).

create or replace function pg_temp.t183_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || left(coalesce(p_got, 'null'), 80) end
$$;

-- One item as the signed-in member p_sub: "saved/older", or the error.
create or replace function pg_temp.t183_put(p_sub uuid, p_items jsonb) returns text
  language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_sub)::text, true);
  set local role authenticated;
  v := public.member_copy_put(p_items);
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return (v->>'saved') || '/' || (v->>'older');
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return sqlerrm;
end $$;

create or replace function pg_temp.t183_item(p_id text, p_len int, p_e bigint) returns jsonb
  language sql as $$ select jsonb_build_object('k', 'w', 'i', p_id, 'd', case when p_len is null then null else repeat('7', p_len) end, 'e', p_e) $$;

-- Four items that together count as one item of 131,072 characters: 4 x (32,393 + 500) = 131,572. So the sums below are the
-- same with the item size of today (32,768) and with the one of 0141 (131,072).
create or replace function pg_temp.t183_four(p_id text, p_len int, p_e bigint) returns jsonb
  language sql as $$ select jsonb_agg(pg_temp.t183_item(p_id || '-' || g, p_len, p_e)) from generate_series(1, 4) g $$;

-- Does this transaction hold the lock on this member's copy?
create or replace function pg_temp.t183_locked(p_member uuid) returns text
  language sql as $$
  select exists (select 1 from pg_locks l where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
                    and (l.classid::bigint << 32) + l.objid::bigint = hashtextextended('member_copy:' || p_member::text, 0))::text
$$;

do $$
declare
  m uuid := gen_random_uuid(); other uuid := gen_random_uuid(); again uuid := gen_random_uuid(); third uuid := gen_random_uuid(); lone uuid := gen_random_uuid();
  mail text; now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  near0 int; r text; fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  mail := 't183-' || m || '@example.invalid';
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', m, 'authenticated', 'authenticated', mail),
    ('00000000-0000-0000-0000-000000000000', other, 'authenticated', 'authenticated', 't183-' || other || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', again, 'authenticated', 'authenticated', 't183-' || again || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', third, 'authenticated', 'authenticated', 't183-' || third || '@example.invalid'),
    ('00000000-0000-0000-0000-000000000000', lone, 'authenticated', 'authenticated', 't183-' || lone || '@example.invalid');
  near0 := public.hq_copies_near();

  -- 1. 19.7 MB (150 x 131,572): a save goes on, and HQ counts nobody new.
  insert into public.member_items(member_id, kind, item_id, data, edited_at)
    select m, 'w', 'big-' || g, repeat('7', 32393), 1000 from generate_series(1, 600) g;
  fails := fails || pg_temp.t183_is('1 under 80', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('a', 100, now_ms))), '1/0');
  fails := fails || pg_temp.t183_is('1 not near', public.hq_copies_near()::text, near0::text);

  -- 2. Over 80%: the save still goes on, and HQ counts one more. The answer of HQ holds a number, no name.
  insert into public.member_items(member_id, kind, item_id, data, edited_at)
    select m, 'w', 'big-' || g, repeat('7', 32393), 1000 from generate_series(601, 756) g;
  fails := fails || pg_temp.t183_is('2 over 80', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('b', 100, now_ms))), '1/0');
  fails := fails || pg_temp.t183_is('2 near', public.hq_copies_near()::text, (near0 + 1)::text);

  -- 3. 189 x (131,072 + 500) + 2 x (100 + 500) = 24,868,308. Four more and a small one (24,868,308 + 131,572 + 510
  -- = 25,000,390) go over the top: COPY_FULL, and nothing of the call is written.
  fails := fails || pg_temp.t183_is('3 over the top', pg_temp.t183_put(m,
    jsonb_build_array(pg_temp.t183_item('small', 10, now_ms)) || pg_temp.t183_four('over', 32393, now_ms)), 'COPY_FULL');
  fails := fails || pg_temp.t183_is('3 nothing written', (select count(*)::text from public.member_items where member_id = m and (item_id = 'small' or item_id like 'over%')), '0');
  fails := fails || pg_temp.t183_is('3 a small one fits', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('small', 10, now_ms))), '1/0');

  -- 4. The same items twice in one call count once (120,000 fits, 240,000 does not).
  fails := fails || pg_temp.t183_is('4 twice', pg_temp.t183_put(m,
    pg_temp.t183_four('twice', 29500, now_ms) || pg_temp.t183_four('twice', 29500, now_ms + 1)), '4/0');

  -- 6. Full now (about 11,200 left). An edit that makes an item smaller, a delete, an old edit (not written) and a swap in one call go.
  fails := fails || pg_temp.t183_is('6 bigger', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('a', 30000, now_ms + 1))), 'COPY_FULL');
  fails := fails || pg_temp.t183_is('6 same size', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('big-1', 32393, now_ms))), '1/0');
  fails := fails || pg_temp.t183_is('6 old edit', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('small', 30000, 5))), '0/1');
  fails := fails || pg_temp.t183_is('6 swap', pg_temp.t183_put(m,
    jsonb_build_array(pg_temp.t183_item('big-2', null, now_ms), pg_temp.t183_item('new-2', 32393, now_ms))), '2/0');
  fails := fails || pg_temp.t183_is('6 smaller', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('big-3', 10, now_ms))), '1/0');
  fails := fails || pg_temp.t183_is('6 delete', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('big-4', null, now_ms))), '1/0');
  fails := fails || pg_temp.t183_is('6 room again', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('over', 30000, now_ms))), '1/0');

  -- 7. Another member is not touched by it.
  fails := fails || pg_temp.t183_is('7 other', pg_temp.t183_put(other, jsonb_build_array(pg_temp.t183_item('x', 32393, now_ms))), '1/0');

  -- 8. Start fresh moves the copy to the bin, which still counts: fill, start fresh, fill again gives no more space.
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', m)::text, true);
  perform public.member_copy_start_fresh(now_ms + 1000);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  fails := fails || pg_temp.t183_is('8 small', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('f1', 1000, now_ms + 2000))), '1/0');
  fails := fails || pg_temp.t183_is('8 large', pg_temp.t183_put(m,
    pg_temp.t183_four('f', 32393, now_ms + 2000)), 'COPY_FULL');

  -- 9. The bin of an account that the same person deleted counts for the new account.
  insert into public.member_copy_trash(member_id, who, kind, item_id, data, edited_at)
    select gen_random_uuid(), public._copy_trash_who((select email from auth.users where id = again)), 'w', 'old-' || g, repeat('7', 32393), 1000
      from generate_series(1, 760) g;
  fails := fails || pg_temp.t183_is('9 old account', pg_temp.t183_put(again, jsonb_build_array(pg_temp.t183_item('y', 32393, now_ms))), 'COPY_FULL');

  -- 10. After the bin is emptied there is space again, and HQ counts the member no more.
  delete from public.member_copy_trash where member_id = m;
  fails := fails || pg_temp.t183_is('10 room', pg_temp.t183_put(m, jsonb_build_array(pg_temp.t183_item('f2', 32393, now_ms + 2000))), '1/0');
  fails := fails || pg_temp.t183_is('10 not near', (select count(*)::text from public.member_copy_near where member_id = m), '0');

  -- 11. Empty texts take space too: 30,000 empty items, start fresh, and the same again, comes to an end.
  insert into public.member_items(member_id, kind, item_id, data, edited_at) select third, 'w', 'e-' || g, '', 1000 from generate_series(1, 30000) g;
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', third)::text, true);
  perform public.member_copy_start_fresh(now_ms + 1000);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  fails := fails || pg_temp.t183_is('11 counted', public._copy_bytes(third)::text, '15000000');
  update public.member_items set data = '' where member_id = third and substr(item_id, 3)::int <= 19999;
  fails := fails || pg_temp.t183_is('11 last one', pg_temp.t183_put(third, jsonb_build_array(pg_temp.t183_item('e-20000', 0, now_ms + 5000))), '1/0');
  fails := fails || pg_temp.t183_is('11 one more', pg_temp.t183_put(third, jsonb_build_array(pg_temp.t183_item('e-20001', 0, now_ms + 5000))), 'COPY_FULL');

  -- 12. HQ counts again when it asks: the hourly job empties the bin, no phone calls, and the member leaves the list.
  fails := fails || pg_temp.t183_is('12 near', (select count(*)::text from public.member_copy_near where member_id = third), '1');
  delete from public.member_copy_trash where member_id = third;
  perform public.hq_copies_near();
  fails := fails || pg_temp.t183_is('12 gone', (select count(*)::text from public.member_copy_near where member_id = third), '0');

  -- 13. The helpers are closed; the member's calls are open to members only.
  fails := fails || pg_temp.t183_is('13 helper', has_function_privilege('authenticated', 'public._copy_max_bytes()', 'execute')::text, 'false');
  fails := fails || pg_temp.t183_is('13 table', has_table_privilege('authenticated', 'public.member_copy_near', 'select')::text, 'false');
  fails := fails || pg_temp.t183_is('13 put open', has_function_privilege('authenticated', 'public.member_copy_put(jsonb)', 'execute')::text, 'true');
  fails := fails || pg_temp.t183_is('13 put closed', has_function_privilege('anon', 'public.member_copy_put(jsonb)', 'execute')::text, 'false');
  fails := fails || pg_temp.t183_is('13 hq closed', has_function_privilege('authenticated', 'public.hq_copies_near()', 'execute')::text, 'false');

  -- 14. "Delete my account" and "Start fresh" hold the same lock as a save, so a save at that moment waits for them.
  foreach r in array array['member_account_delete', 'member_copy_start_fresh', 'member_copy_put'] loop
    fails := fails || pg_temp.t183_is('14 ' || r, (pg_get_functiondef(('public.' || r)::regproc) like '%pg_advisory_xact_lock(hashtextextended(''member_copy:''%')::text, 'true');
  end loop;
  fails := fails || pg_temp.t183_is('14 before', pg_temp.t183_locked(lone), 'false');
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', lone)::text, true);
  perform public.member_account_delete();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  fails := fails || pg_temp.t183_is('14 delete', pg_temp.t183_locked(lone), 'true');
  fails := fails || pg_temp.t183_is('14 gone', (select count(*)::text from auth.users where id = lone), '0');

  -- 15. The largest size of one item is the one of the table's own check, with and without 0141: this file does not change it.
  fails := fails || pg_temp.t183_is('15 same as the table', (select (pg_get_constraintdef(oid) like '%<= ' || public._copy_item_max() || ')%')::text
    from pg_constraint where conrelid = 'public.member_items'::regclass and conname = 'member_items_data_check'), 'true');
  fails := fails || pg_temp.t183_is('15 largest', pg_temp.t183_put(other, jsonb_build_array(pg_temp.t183_item('max', public._copy_item_max(), now_ms))), '1/0');
  fails := fails || pg_temp.t183_is('15 too big', pg_temp.t183_put(other, jsonb_build_array(pg_temp.t183_item('max1', public._copy_item_max() + 1, now_ms))), 'TOO_BIG');
  fails := fails || pg_temp.t183_is('15 closed', has_function_privilege('authenticated', 'public._copy_item_max()', 'execute')::text, 'false');

  checks := 41;
  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
