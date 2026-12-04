-- R-899 test (0128): MettleUp Plus bought on iPhone with Apple is kept by the server next to Google Play purchases.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)" or "RESULT FAIL: ...".
-- Fake signed transactions, fake transaction ids and made-up accounts only.

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  r jsonb; n int; fails text := ''; checks int := 0; v text; big text := repeat('a', 12000);
  h_apple text := encode(extensions.digest('apple:2000000899000001', 'sha256'), 'hex');
begin
  insert into auth.users(id, email) values (u1, 'r899-a@example.test'), (u2, 'r899-b@example.test');

  -- 1. Older rows and Google Play rows: store 'google' by default; the old 10-argument call still works unchanged.
  r := public.plus_purchase_save('r899-play-1', 'subscription', 'mettleup_plus', 'monthly', 'active', now() + interval '20 days', true, false, u1, null);
  select store into v from public.plus_purchases where token_hash = encode(extensions.digest('r899-play-1', 'sha256'), 'hex');
  checks := checks + 1; if v is distinct from 'google' then fails := fails || ' 1store:' || coalesce(v, 'null'); end if;
  -- A Google token over 400 characters is still refused.
  checks := checks + 1;
  begin
    perform public.plus_purchase_save(repeat('g', 401), 'subscription', 'mettleup_plus', 'monthly', 'active', now(), true, false, u1, null, 'google', null, null);
    fails := fails || ' 1long';
  exception when others then null; end;

  -- 2. An Apple purchase: a signed transaction of several thousand characters is kept, as a test (Sandbox).
  r := public.plus_purchase_save(big, 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', now() + interval '25 days', true, true, u1, null,
                                 'apple', '2000000899000001', now() - interval '1 hour');
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from u1 then fails := fails || ' 2user:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.plus_purchases where token_hash = h_apple and store = 'apple' and test and length(token) = 12000;
  checks := checks + 1; if n <> 1 then fails := fails || ' 2row:' || n; end if;
  checks := checks + 1;
  begin
    perform public.plus_purchase_save(repeat('a', 16001), 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', now(), true, false, u1, null, 'apple', '2000000899000009', now());
    fails := fails || ' 2toolong';
  exception when others then null; end;
  checks := checks + 1;
  begin
    perform public.plus_purchase_save('x.y.z', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', now(), true, false, u1, null, 'apple', null, now());
    fails := fails || ' 2noref';
  exception when others then null; end;

  -- 3. A renewal (a new signed transaction, same original transaction id) updates the same row; another account
  --    cannot take it.
  r := public.plus_purchase_save('renewed.j.ws', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', now() + interval '55 days', true, true, u2, null,
                                 'apple', '2000000899000001', now());
  select count(*) into n from public.plus_purchases where store_ref = '2000000899000001';
  checks := checks + 1; if n <> 1 then fails := fails || ' 3rows:' || n; end if;
  checks := checks + 1; if (r->>'user_id')::uuid is distinct from u1 then fails := fails || ' 3keep:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1;
  if (select expires_at from public.plus_purchases where token_hash = h_apple) < now() + interval '50 days' then fails := fails || ' 3renewed'; end if;

  -- 4. A refund, then a phone sending its OLDER copy: the refund stands (the refund cheat).
  r := public.plus_purchase_save('refund.j.ws', 'subscription', 'mettleup_plus_monthly', 'monthly', 'refunded', now() + interval '55 days', true, true, null, null,
                                 'apple', '2000000899000001', now() + interval '1 minute');
  r := public.plus_purchase_save(big, 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', now() + interval '25 days', true, true, u1, null,
                                 'apple', '2000000899000001', now() - interval '1 hour');
  select state into v from public.plus_purchases where token_hash = h_apple;
  checks := checks + 1; if v is distinct from 'refunded' then fails := fails || ' 4cheat:' || coalesce(v, 'null'); end if;
  -- ...and the server is told the kept row is newer, so it answers "refunded", not the phone's old "active".
  checks := checks + 1;
  if r->>'state' is distinct from 'refunded' or (r->>'newer')::boolean is distinct from true then fails := fails || ' 4told:' || coalesce(r::text, 'null'); end if;
  -- A refund reversed (signed later) opens it again.
  r := public.plus_purchase_save('reversed.j.ws', 'subscription', 'mettleup_plus_monthly', 'monthly', 'active', now() + interval '55 days', true, true, null, null,
                                 'apple', '2000000899000001', now() + interval '2 minutes');
  select state into v from public.plus_purchases where token_hash = h_apple;
  checks := checks + 1; if v is distinct from 'active' then fails := fails || ' 4reversed:' || coalesce(v, 'null'); end if;

  -- 5. The account's own purchases say which store sold each row (so Apple rows are re-checked with Apple).
  select count(*) into n from public.plus_account_best(u1) b where b.store = 'apple' and b.store_ref = '2000000899000001';
  checks := checks + 1; if n <> 1 then fails := fails || ' 5apple:' || n; end if;
  select count(*) into n from public.plus_account_best(u1) b where b.store = 'google';
  checks := checks + 1; if n <> 1 then fails := fails || ' 5google:' || n; end if;

  -- 6. Nobody but the server may save or read.
  checks := checks + 1;
  if has_function_privilege('anon', 'public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text,text,text,timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text,text,text,timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.plus_account_best(uuid)', 'execute') then
    fails := fails || ' 6grants';
  end if;

  -- 7. Deleting the account deletes its Apple rows too.
  delete from auth.users where id = u1;
  select count(*) into n from public.plus_purchases where store_ref = '2000000899000001';
  checks := checks + 1; if n <> 0 then fails := fails || ' 7gone:' || n; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
