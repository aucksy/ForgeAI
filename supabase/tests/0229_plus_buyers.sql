-- R-870 test (0229): MettleUp Plus goes to the account that paid; an unpaid change of plan closes nothing; the limit.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)" or "RESULT FAIL: ...".
-- Made-up purchase tokens and made-up accounts only.

do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  ta uuid; tb uuid; tc uuid; gone uuid := gen_random_uuid();
  r jsonb; n int; i int; v text; fails text := ''; checks int := 0;
  soon timestamptz := now() + interval '20 days'; past timestamptz := now() - interval '2 days';
  f15 text := 'public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text,text,text,timestamptz,uuid,uuid,timestamptz)';
  role_name text;
begin
  insert into auth.users(id, email) values (a, 'r870-a@example.test'), (b, 'r870-b@example.test'), (c, 'r870-c@example.test');

  -- 1. The code: one for each account, the same at each check, and none for a phone with no sign-in.
  r := public.plus_check_start(a); ta := (r->>'tag')::uuid;
  tb := (public.plus_check_start(b)->>'tag')::uuid;
  tc := (public.plus_check_start(c)->>'tag')::uuid;
  checks := checks + 1; if ta is null or tb is null or ta = tb or not (r->>'allowed')::boolean then fails := fails || ' 1code'; end if;
  checks := checks + 1; if (public.plus_check_start(a)->>'tag')::uuid is distinct from ta then fails := fails || ' 1same'; end if;
  r := public.plus_check_start(null);
  checks := checks + 1; if not (r->>'allowed')::boolean or r->>'tag' is not null then fails := fails || ' 1nobody:' || r::text; end if;
  select count(*) into n from public.plus_buyers where user_id in (a, b, c);
  checks := checks + 1; if n <> 3 then fails := fails || ' 1rows:' || n; end if;

  -- 2. The limit: 60 in one clock hour, the 61st is refused, the number stops, and a new hour allows again.
  for i in 1..58 loop perform public.plus_check_start(a); end loop; -- 60 with the two above
  r := public.plus_check_start(a);
  checks := checks + 1; if (r->>'allowed')::boolean or (r->>'tag')::uuid is distinct from ta then fails := fails || ' 2limit:' || r::text; end if;
  perform public.plus_check_start(a);
  select asked into n from public.plus_buyers where user_id = a;
  checks := checks + 1; if n <> 61 then fails := fails || ' 2stops:' || n; end if;
  checks := checks + 1; if not (public.plus_check_start(b)->>'allowed')::boolean then fails := fails || ' 2other'; end if;
  update public.plus_buyers set hour = hour - interval '1 hour' where user_id = a;
  checks := checks + 1; if not (public.plus_check_start(a)->>'allowed')::boolean then fails := fails || ' 2newhour'; end if;

  -- 3. A pays. Google's notice comes first (nobody asks), then B asks: A's.
  r := public.plus_purchase_save('r870-p1', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, false, false, null, null, 'google', null, null, ta, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 3notice:' || r::text; end if;
  r := public.plus_purchase_save('r870-p1', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, b, null, 'google', null, null, ta, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 3second:' || r::text; end if;
  -- The same with no notice: B asks first about a purchase with A's code.
  r := public.plus_purchase_save('r870-p2', 'lifetime', 'mettleup_plus_lifetime', null, 'active', null, true, false, b, null, 'google', null, null, ta, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 3first:' || r::text; end if;
  -- No code: the account that asks.
  r := public.plus_purchase_save('r870-p3', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, b, null, 'google', null, null, null, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 3nocode:' || r::text; end if;
  -- Nobody signed in paid, then A signs in: the row had no account, so it becomes A's.
  perform public.plus_purchase_save('r870-p4', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, null, null, 'google', null, null, null, null, null);
  r := public.plus_purchase_save('r870-p4', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, a, null, 'google', null, null, null, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 3later:' || r::text; end if;
  -- A code that no account has (a deleted one): the account that asks.
  r := public.plus_purchase_save('r870-p5', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, b, null, 'google', null, null, gone, gone, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 3gonecode:' || r::text; end if;

  -- 4. A plan started again in the Play Store: a new token, the old code, B asks first: A's.
  r := public.plus_purchase_save('r870-p6', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, false, false, b, null, 'google', null, null, null, ta, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 4again:' || r::text; end if;
  -- The team moved the old purchase from A to C: started again, it is C's, although the old code says A.
  perform public.plus_purchase_save('r870-p7', 'subscription', 'mettleup_plus', 'monthly', 'ended', past, true, false, a, null, 'google', null, null, ta, null, null);
  update public.plus_purchases set user_id = c where token = 'r870-p7';
  r := public.plus_purchase_save('r870-p8', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, false, false, b, 'r870-p7', 'google', null, null, null, ta, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from c then fails := fails || ' 4moved:' || r::text; end if;
  -- A purchase's own code beats the account of the purchase it replaces.
  perform public.plus_purchase_save('r870-p9', 'subscription', 'mettleup_plus', 'monthly', 'ended', past, true, false, a, null, 'google', null, null, null, null, null);
  r := public.plus_purchase_save('r870-p10', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, c, 'r870-p9', 'google', null, null, tb, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 4own:' || r::text; end if;
  -- A changed plan with no code stays with the account of the plan before.
  perform public.plus_purchase_save('r870-p11', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, c, null, 'google', null, null, null, null, null);
  r := public.plus_purchase_save('r870-p12', 'subscription', 'mettleup_plus', 'yearly', 'active', soon, true, false, b, 'r870-p11', 'google', null, null, null, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from c then fails := fails || ' 4changed:' || r::text; end if;
  select state into v from public.plus_purchases where token = 'r870-p11';
  checks := checks + 1; if v is distinct from 'replaced' then fails := fails || ' 4paidchange:' || coalesce(v, 'null'); end if;

  -- 5. A change of plan that waits, then is cancelled: the paid plan stays, and it still opens Plus.
  delete from public.plus_purchases where user_id = c;
  perform public.plus_purchase_save('r870-q1', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, c, null, 'google', null, null, tc, null, null);
  perform public.plus_purchase_save('r870-q2', 'subscription', 'mettleup_plus', 'yearly', 'pending', null, false, false, c, 'r870-q1', 'google', null, null, tc, null, null);
  select state into v from public.plus_purchases where token = 'r870-q1';
  checks := checks + 1; if v is distinct from 'active' then fails := fails || ' 5waits:' || coalesce(v, 'null'); end if;
  perform public.plus_purchase_save('r870-q2', 'subscription', 'mettleup_plus', 'yearly', 'ended', null, false, false, c, 'r870-q1', 'google', null, null, tc, null, null);
  select state into v from public.plus_purchases where token = 'r870-q1';
  checks := checks + 1; if v is distinct from 'active' then fails := fails || ' 5cancelled:' || coalesce(v, 'null'); end if;
  select count(*) into n from public.plus_account_best(c) x where x.token = 'r870-q1';
  checks := checks + 1; if n <> 1 then fails := fails || ' 5best:' || n; end if;
  -- A payment that waits: the other phones of the account are told, for 4 days, and nobody else.
  perform public.plus_purchase_save('r870-w1', 'subscription', 'mettleup_plus', 'monthly', 'pending', null, false, false, b, null, 'google', null, null, tb, null, null);
  checks := checks + 1; if not public.plus_account_waits(b) or public.plus_account_waits(a) or public.plus_account_waits(c) or public.plus_account_waits(null) then fails := fails || ' 5told'; end if;
  update public.plus_purchases set first_seen = now() - interval '5 days' where token = 'r870-w1';
  checks := checks + 1; if public.plus_account_waits(b) then fails := fails || ' 5old'; end if;
  update public.plus_purchases set first_seen = now(), state = 'active' where token = 'r870-w1';
  checks := checks + 1; if public.plus_account_waits(b) then fails := fails || ' 5done'; end if;
  -- Paid after all: now the old one is closed. A refunded one stays refunded.
  perform public.plus_purchase_save('r870-q2', 'subscription', 'mettleup_plus', 'yearly', 'active', soon, false, false, c, 'r870-q1', 'google', null, null, tc, null, null);
  select state into v from public.plus_purchases where token = 'r870-q1';
  checks := checks + 1; if v is distinct from 'replaced' then fails := fails || ' 5paid:' || coalesce(v, 'null'); end if;
  update public.plus_purchases set state = 'refunded' where token = 'r870-q1';
  perform public.plus_purchase_save('r870-q2', 'subscription', 'mettleup_plus', 'yearly', 'active', soon, true, false, c, 'r870-q1', 'google', null, null, tc, null, null);
  select state into v from public.plus_purchases where token = 'r870-q1';
  checks := checks + 1; if v is distinct from 'refunded' then fails := fails || ' 5refund:' || coalesce(v, 'null'); end if;

  -- 6. Apple keeps one number when somebody subscribes again.
  -- A's plan runs: a later transaction with B's code changes nothing about the account.
  perform public.plus_purchase_save('a.1.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, a, null, 'apple', '2000000870000001', now() - interval '3 hours', ta, null, now() - interval '3 hours');
  r := public.plus_purchase_save('a.2.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, b, null, 'apple', '2000000870000001', now() - interval '2 hours', tb, null, now() - interval '2 hours');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 6runs:' || r::text; end if;
  -- It ended. An older copy with B's code, or Apple's notice with no code (nobody asks): still A's.
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.0.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, b, null, 'apple', '2000000870000001', now() - interval '5 hours', tb, null, now() - interval '5 hours');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 6older:' || r::text; end if;
  r := public.plus_purchase_save('a.3.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', past, true, true, null, null, 'apple', '2000000870000001', now() - interval '90 minutes', null, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 6notice:' || r::text; end if;
  -- B buys: a later, active transaction with B's code. B paid, so it is B's, and A has it no more.
  r := public.plus_purchase_save('a.4.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, b, null, 'apple', '2000000870000001', now() - interval '1 hour', tb, null, now() - interval '1 hour');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 6buys:' || r::text; end if;
  select count(*) into n from public.plus_account_best(a) x where x.store_ref = '2000000870000001';
  checks := checks + 1; if n <> 0 then fails := fails || ' 6left:' || n; end if;
  -- B's plan ended too, and somebody pays with no code: the account that asks has it.
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.5.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, c, null, 'apple', '2000000870000001', now() - interval '30 minutes', null, null, now() - interval '30 minutes');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from c then fails := fails || ' 6nocode:' || r::text; end if;
  -- The team moved it to A by hand. It ended, and renews late with B's code: it stays A's.
  update public.plus_purchases set user_id = a, moved_at = now(), expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.6.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, null, null, 'apple', '2000000870000001', now() - interval '10 minutes', tb, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 6moved:' || r::text; end if;
  -- That one ended, and C buys with C's code: C paid, so it is C's, and the mark of the move is gone.
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.7.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, null, null, 'apple', '2000000870000001', now() - interval '9 minutes', tc, null, now() - interval '9 minutes');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from c then fails := fails || ' 6movedbuys:' || r::text; end if;
  select count(*) into n from public.plus_purchases where store_ref = '2000000870000001' and moved_at is null;
  checks := checks + 1; if n <> 1 then fails := fails || ' 6mark:' || n; end if;
  -- It ended, and Apple renews it late by itself with no code, while B asks: still C's.
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.8.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, b, null, 'apple', '2000000870000001', now() - interval '8 minutes', null, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from c then fails := fails || ' 6renews:' || r::text; end if;
  -- It ended, and somebody buys with no code. Apple's notice comes first (nobody asks), then B asks: B's, not C's.
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.9.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, null, null, 'apple', '2000000870000001', now() - interval '7 minutes', null, null, now() - interval '7 minutes');
  checks := checks + 1; if r->>'user_id' is not null then fails := fails || ' 6bought:' || r::text; end if;
  r := public.plus_purchase_save('a.9.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, b, null, 'apple', '2000000870000001', now() - interval '7 minutes', null, null, now() - interval '7 minutes');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 6boughtasks:' || r::text; end if;
  -- It ended and could not be renewed. Apple gives extra days and sends the same first month again, signed later, with no code:
  -- nobody bought anything, so it stays B's, also when C asks.
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.10.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, null, null, 'apple', '2000000870000001', now() - interval '6 minutes', null, null, now() - interval '7 minutes');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 6grace:' || r::text; end if;
  update public.plus_purchases set expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.11.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, c, null, 'apple', '2000000870000001', now() - interval '5 minutes', null, null, now() - interval '7 minutes');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 6graceasks:' || r::text; end if;
  -- The same on a purchase that the team moved from B to A: it stays A's, and the mark of the move stays.
  update public.plus_purchases set user_id = a, moved_at = now(), expires_at = past where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.12.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, null, null, 'apple', '2000000870000001', now() - interval '4 minutes', tb, null, now() - interval '7 minutes');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from a then fails := fails || ' 6gracemoved:' || r::text; end if;
  select count(*) into n from public.plus_purchases where store_ref = '2000000870000001' and moved_at is not null;
  checks := checks + 1; if n <> 1 then fails := fails || ' 6gracemark:' || n; end if;
  -- Apple gives the money of an older month back: the plan that runs now goes on. Its own refund closes it.
  r := public.plus_purchase_save('a.13.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'refunded', past, true, true, null, null, 'apple', '2000000870000001', now() - interval '3 minutes', null, null, null);
  select count(*) into n from public.plus_account_best(a) x where x.store_ref = '2000000870000001';
  checks := checks + 1; if r->>'state' is distinct from 'active' or n <> 1 then fails := fails || ' 6oldrefund:' || r::text; end if;
  -- A phone's copy of that month says "ended" and knows nothing of the extra days: they stay. When they are over, it counts.
  r := public.plus_purchase_save('a.15.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'ended', past, true, true, a, null, 'apple', '2000000870000001', now() - interval '170 seconds', null, null, null);
  checks := checks + 1; if r->>'state' is distinct from 'active' or not (r->>'runs')::boolean or not (r->>'newer')::boolean then fails := fails || ' 6extra:' || r::text; end if;
  r := public.plus_purchase_save('a.14.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'refunded', soon, true, true, null, null, 'apple', '2000000870000001', now() - interval '2 minutes', null, null, null);
  checks := checks + 1; if r->>'state' is distinct from 'refunded' then fails := fails || ' 6refund:' || r::text; end if;
  -- The plan is over, and A gets the money of that month back. B paid just before that; that payment comes later: B's, and open.
  update public.plus_purchases set state = 'active', expires_at = past, moved_at = null, signed_at = now() - interval '100 seconds' where store_ref = '2000000870000001';
  r := public.plus_purchase_save('a.16.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'refunded', past, true, true, null, null, 'apple', '2000000870000001', now() - interval '60 seconds', null, null, null);
  checks := checks + 1; if r->>'state' is distinct from 'refunded' then fails := fails || ' 6lastrefund:' || r::text; end if;
  r := public.plus_purchase_save('a.17.x', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', soon, true, true, b, null, 'apple', '2000000870000001', now() - interval '80 seconds', tb, null, now() - interval '81 seconds');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b or r->>'state' is distinct from 'active' or not (r->>'runs')::boolean then fails := fails || ' 6latepay:' || r::text; end if;

  -- 7. The older calls (the function that is live today) go on.
  r := public.plus_purchase_save('r870-old10', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, b, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 7ten:' || r::text; end if;
  r := public.plus_purchase_save('r870-old13', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, b, null, 'google', null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from b then fails := fails || ' 7thirteen:' || r::text; end if;

  -- 8. Nobody but the server.
  foreach role_name in array array['anon', 'authenticated'] loop
    checks := checks + 1;
    if has_table_privilege(role_name, 'public.plus_buyers', 'select, insert, update, delete')
       or has_function_privilege(role_name, 'public.plus_check_start(uuid)', 'execute')
       or has_function_privilege(role_name, 'public.plus_account_waits(uuid)', 'execute')
       or has_function_privilege(role_name, f15, 'execute')
       or has_function_privilege(role_name, 'public._plus_rows_go_with_copy()', 'execute') then
      fails := fails || ' 8' || role_name;
    end if;
  end loop;
  checks := checks + 1;
  if not has_function_privilege('service_role', 'public.plus_check_start(uuid)', 'execute') or not has_function_privilege('service_role', f15, 'execute') then
    fails := fails || ' 8server';
  end if;

  -- 9. "Delete my account": the code goes, with the sign-in and also when the sign-in stays (the rule on member_items).
  checks := checks + 1;
  if position('delete from public.plus_buyers' in pg_get_functiondef('public._plus_rows_go_with_copy()'::regprocedure)) = 0
     or position('delete from public.member_plus_life' in pg_get_functiondef('public._plus_rows_go_with_copy()'::regprocedure)) = 0 then
    fails := fails || ' 9rule';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b, 'role', 'authenticated')::text, true);
  delete from public.member_items where member_id = b;
  perform set_config('request.jwt.claims', '', true);
  select (select count(*) from public.plus_buyers where user_id = b) + (select count(*) from public.plus_purchases where user_id = b) into n;
  checks := checks + 1; if n <> 0 then fails := fails || ' 9stays:' || n; end if;
  delete from auth.users where id = a;
  select (select count(*) from public.plus_buyers where user_id = a) + (select count(*) from public.plus_purchases where user_id = a) into n;
  checks := checks + 1; if n <> 0 then fails := fails || ' 9gone:' || n; end if;
  -- Google's notice of A's running plan comes after that: nothing is saved. The old calls still save (they give no code).
  r := public.plus_purchase_save('r870-p1', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, null, null, 'google', null, null, ta, null, null);
  select count(*) into n from public.plus_purchases where token = 'r870-p1';
  checks := checks + 1; if n <> 0 or r->>'user_id' is not null then fails := fails || ' 9notice:' || n; end if;
  -- An account that asks later can get A's purchase (A's code is unknown now).
  r := public.plus_purchase_save('r870-p1', 'subscription', 'mettleup_plus', 'monthly', 'active', soon, true, false, c, null, 'google', null, null, ta, null, null);
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from c then fails := fails || ' 9next:' || r::text; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
