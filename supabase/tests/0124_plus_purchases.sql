-- R-633 test (0124): MettleUp Plus purchases are kept by the server, tied to one account, and the free month's
-- first day is kept with the account. Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the
-- live SQL Editor it ALWAYS ends in an error, so it changes nothing:  "RESULT PASS (n checks)" or "RESULT FAIL: ...".
-- Fake purchase tokens and made-up accounts only.
-- G3 (expected to fail): until 0124 exists this test ends "RESULT PASS (EXPECTED TO FAIL: 0124 not built yet)"
-- so shared main stays green; the G4 server part deletes that branch (lesson tests-first-must-not-turn-main-red).

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  r jsonb; n int; fails text := ''; checks int := 0; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if to_regclass('public.plus_purchases') is null then
    raise exception 'RESULT PASS (EXPECTED TO FAIL: 0124 not built yet)';
  end if;

  insert into auth.users(id, email) values (u1, 'r633-a@example.test'), (u2, 'r633-b@example.test');

  -- 1. Saving the same purchase twice is one row; the first account that checks it keeps it.
  r := public.plus_purchase_save('r633-tok-1', 'subscription', 'mettleup_plus', 'yearly', 'active', now() + interval '300 days', true, false, u1, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from u1 then fails := fails || ' 1first:' || coalesce(r::text, 'null'); end if;
  r := public.plus_purchase_save('r633-tok-1', 'subscription', 'mettleup_plus', 'yearly', 'active', now() + interval '301 days', true, false, u2, null);
  select count(*) into n from public.plus_purchases where token_hash = encode(extensions.digest('r633-tok-1', 'sha256'), 'hex');
  checks := checks + 1; if n <> 1 then fails := fails || ' 1rows:' || n; end if;
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from u1 then fails := fails || ' 1keep:' || coalesce(r::text, 'null'); end if;
  -- A purchase first checked with nobody signed in is tied to the first account that checks it later.
  r := public.plus_purchase_save('r633-tok-2', 'lifetime', 'mettleup_plus_lifetime', null, 'active', null, true, false, null, null);
  r := public.plus_purchase_save('r633-tok-2', 'lifetime', 'mettleup_plus_lifetime', null, 'active', null, true, false, u2, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from u2 then fails := fails || ' 1late:' || coalesce(r::text, 'null'); end if;

  -- 2. A plan change marks the purchase it replaces.
  r := public.plus_purchase_save('r633-tok-3', 'subscription', 'mettleup_plus', 'monthly', 'active', now() + interval '20 days', true, false, u1, 'r633-tok-1');
  checks := checks + 1;
  if (select state from public.plus_purchases where token_hash = encode(extensions.digest('r633-tok-1', 'sha256'), 'hex')) is distinct from 'replaced' then
    fails := fails || ' 2replaced';
  end if;

  -- 3. The free month's first day: the earliest one is kept for the account, never a future day.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u1), true);
  r := public.member_plan_day((today - 10)::date);
  checks := checks + 1; if r->>'trialStartedOn' is distinct from (today - 10)::text then fails := fails || ' 3first:' || coalesce(r::text, 'null'); end if;
  r := public.member_plan_day((today - 2)::date); -- a reinstall: the account keeps its first day
  checks := checks + 1; if r->>'trialStartedOn' is distinct from (today - 10)::text then fails := fails || ' 3kept:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1; if r->>'today' is distinct from today::text then fails := fails || ' 3today:' || coalesce(r::text, 'null'); end if;
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u2), true);
  r := public.member_plan_day((today + 40)::date);
  checks := checks + 1; if r->>'trialStartedOn' is distinct from today::text then fails := fails || ' 3future:' || coalesce(r::text, 'null'); end if;
  -- Nobody signed in: only the India day, nothing kept.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.member_plan_day((today - 5)::date);
  checks := checks + 1; if r->>'today' is distinct from today::text or r->>'trialStartedOn' is not null then fails := fails || ' 3anon:' || coalesce(r::text, 'null'); end if;
  perform set_config('request.jwt.claims', '', true);

  -- 4. Nobody reads the purchases or saves one from the app: only the server function (service role).
  checks := checks + 1;
  if has_table_privilege('anon', 'public.plus_purchases', 'select') or has_table_privilege('authenticated', 'public.plus_purchases', 'select') then
    fails := fails || ' 4read';
  end if;
  checks := checks + 1;
  if has_function_privilege('anon', 'public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text)', 'execute')
     or has_function_privilege('authenticated', 'public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text)', 'execute') then
    fails := fails || ' 4save';
  end if;
  checks := checks + 1;
  if has_table_privilege('authenticated', 'public.member_plus_trials', 'select') then fails := fails || ' 4trials'; end if;

  -- 5. Deleting the account deletes its purchases and its free-month row at once (the privacy notice).
  delete from auth.users where id = u1;
  select count(*) into n from public.plus_purchases where user_id = u1;
  checks := checks + 1; if n <> 0 then fails := fails || ' 5purchases:' || n; end if;
  select count(*) into n from public.member_plus_trials where user_id = u1;
  checks := checks + 1; if n <> 0 then fails := fails || ' 5trial:' || n; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
