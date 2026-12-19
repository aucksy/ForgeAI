-- A member's first push waits for the phone's address (0168, R-1082 1b, notes R1103 #14). Runs in CI after every
-- migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).

create or replace function pg_temp.t168_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  gid uuid; mn uuid; mo uuid;
  kn text := 't168-member-new'; ko text := 't168-member-old';
  tn text := 't168-token-nnnnnnnnnnnnnnnnnnnn';
  fails text := ''; checks int := 0; r jsonb;
begin
  -- Real notes (live SQL Editor) never get in the way: closed for this test only (undone at the end).
  update public.member_push_notes set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T168 Gym', 'T168GA', 1) returning gym_id into gid;
  insert into public.gym_members(gym_id, name, key_hash) values (gid, 'New Member', public._hash_key(kn)) returning member_id into mn;
  insert into public.gym_members(gym_id, name, key_hash) values (gid, 'Old Member', public._hash_key(ko)) returning member_id into mo;

  -- 1. The 19 Dec case: "you are on the list" made just now, the phone has no address yet.
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route)
    values (gid, mn, 'order', gen_random_uuid(), 't168-fresh', 'Fresh line', '/shop');
  -- 2. A note 11 minutes old, still no address: closed as no-phone, as before 0168.
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route, created_at)
    values (gid, mo, 'order', gen_random_uuid(), 't168-old', 'Old line', '/shop', now() - interval '11 minutes');

  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.hq_push_direct_next(40);
  checks := checks + 1; fails := fails || pg_temp.t168_is('1none', jsonb_array_length(r->'notes')::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t168_is('1waits', (select coalesce(why_done, 'open') from public.member_push_notes where tag = 't168-fresh'), 'open');
  checks := checks + 1; fails := fails || pg_temp.t168_is('2nophone', (select why_done from public.member_push_notes where tag = 't168-old'), 'no-phone');

  -- 3. The phone saves its address 46 seconds later: the next run (one minute) sends the waiting note, once.
  perform set_config('request.jwt.claims', '', true);
  perform public.member_save_push_token(kn, tn);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.hq_push_direct_next(40);
  checks := checks + 1; fails := fails || pg_temp.t168_is('3sent', jsonb_array_length(r->'notes')::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t168_is('3line', r->'notes'->0->>'line', 'Fresh line');
  checks := checks + 1; fails := fails || pg_temp.t168_is('3token', r->'notes'->0->'tokens'->>0, tn);
  checks := checks + 1; fails := fails || pg_temp.t168_is('3done', (select why_done from public.member_push_notes where tag = 't168-fresh'), 'sent');
  checks := checks + 1; fails := fails || pg_temp.t168_is('3again', jsonb_array_length(public.hq_push_direct_next(40)->'notes')::text, '0');

  -- 4. A waiting note that reaches 10 minutes with still no address is closed as no-phone (never left open forever).
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route, created_at)
    values (gid, mo, 'order', gen_random_uuid(), 't168-ten', 'Ten line', '/shop', now() - interval '10 minutes 5 seconds');
  r := public.hq_push_direct_next(40);
  checks := checks + 1; fails := fails || pg_temp.t168_is('4nophone', (select why_done from public.member_push_notes where tag = 't168-ten'), 'no-phone');

  -- 5. Who may call it: unchanged (only the HQ key).
  checks := checks + 1;
  if has_function_privilege('anon', 'public.hq_push_direct_next(int)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_push_direct_next(int)', 'execute')
     or not has_function_privilege('service_role', 'public.hq_push_direct_next(int)', 'execute') then fails := fails || ' 5grants'; end if;
  perform set_config('request.jwt.claims', '', true);

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
