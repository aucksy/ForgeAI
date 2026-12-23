-- F474 test (0175): member_account_state tells an app whose sign-in is lost if its account is here, was reset by the
-- owner of a test gym ("Start as a new member"), or is gone. Runs in CI after every migration (scripts/ci/db_checks.sh).
-- It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- The lock before a reset is tested in 0132_remove_test_member.sql and 0165_start_test_member_fresh.sql; the grants in
-- security.sql. Made-up accounts only.

create or replace function pg_temp.t175_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t175_user(p_email text) returns uuid
  language plpgsql as $$
declare u uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at)
  values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email, '{"provider":"google"}', now(), now());
  return u;
end $$;

do $$
declare
  fails text := ''; checks int := 0;
  u1 uuid; u2 uuid; u3 uuid;
  now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
begin
  if to_regprocedure('public.member_account_state(uuid)') is null then
    raise exception 'RESULT FAIL: member_account_state is missing (0175 not built)';
  end if;
  u1 := pg_temp.t175_user('here.t175@example.com');
  u2 := pg_temp.t175_user('reset.t175@example.com');
  u3 := pg_temp.t175_user('gone.t175@example.com');

  -- 1. The account exists: "here" and nothing else.
  checks := checks + 1; fails := fails || pg_temp.t175_is('1here', public.member_account_state(u1)::text, '{"state": "here"}');

  -- 2. Reset by "Start as a new member": "reset" with its time in milliseconds, and nothing else.
  perform public._test_account_reset(u2);
  checks := checks + 1; fails := fails || pg_temp.t175_is('2reset', public.member_account_state(u2)::text,
    jsonb_build_object('state', 'reset', 'at', now_ms)::text);
  checks := checks + 1; fails := fails || pg_temp.t175_is('2account', (select count(*)::text from auth.users where id = u2), '0');
  -- The other account is not touched.
  checks := checks + 1; fails := fails || pg_temp.t175_is('2other', public.member_account_state(u1)->>'state', 'here');

  -- 3. Deleted in any other way: "gone", never "reset" (the app erases nothing then).
  delete from auth.users where id = u3;
  checks := checks + 1; fails := fails || pg_temp.t175_is('3gone', public.member_account_state(u3)::text, '{"state": "gone"}');
  checks := checks + 1; fails := fails || pg_temp.t175_is('3random', public.member_account_state(gen_random_uuid())::text, '{"state": "gone"}');
  checks := checks + 1; fails := fails || pg_temp.t175_is('3null', public.member_account_state(null)::text, '{"state": "gone"}');

  -- 4. Kept 1 year: a day inside the limit stays, a day past it goes, and the app then hears "gone".
  update public.test_account_resets set at = now() - interval '364 days' where user_id = u2;
  perform public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t175_is('4inside', public.member_account_state(u2)->>'state', 'reset');
  update public.test_account_resets set at = now() - interval '366 days' where user_id = u2;
  perform public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t175_is('4past', public.member_account_state(u2)->>'state', 'gone');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
