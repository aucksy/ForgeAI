-- R-1254 (0201): a deleted gym's payments to MettleUp stay for tax.
-- Plan: openspec/changes/web-rows-go-with-the-gym.
-- It checks 0136's rule for the new table too. Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." with the checks that failed (label:what came back).
-- Without 0201 it stops at the first look at the table. Every name and payment detail here is a fake test value.

create or replace function pg_temp.t201_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The same rows for each gym: people, sign-ins, records, a shop, an order, a message, a bell line.
create or replace function pg_temp.t201_fill(g uuid, tag text) returns void language plpgsql as $$
declare st uuid; mem uuid;
begin
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t201-owner-' || tag));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'T201 Owner ' || tag, '9811200011', 'owner') returning staff_id into st;
  insert into public.gym_sessions(staff_id, key_hash) values (st, public._hash_key('t201-staff-' || tag));
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'T201 App ' || tag, public._hash_key('t201-app-' || tag)) returning member_id into mem;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'gym', 'gym', jsonb_build_object('name', 'T201 Gym ' || tag), 1),
    (g, 'member', 't201-m', '{"fullName":"Bina","phone":"9811200041"}', 1),
    (g, 'plan', 't201-p', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":100000,"joiningFeeP":0}', 1),
    (g, 'payment', 't201-pay', '{"memberId":"t201-m","amountP":50000,"method":"cash","paidOn":"2026-05-01","receiptNo":"2026-27/0001","voided":false}', 1),
    (g, 'visit', 't201-v', '{"memberId":"t201-m","visitedOn":"2026-05-02","checkedInAt":1,"source":"desk"}', 1);
  perform public._seed_shop(g);
  insert into public.shop_orders(gym_id, member_id, member_name, order_no, lines, total_p) values (g, mem, 'T201 App ' || tag, 1, '[]', 39900);
  insert into public.gym_messages(gym_id, kind, title, body, recipients) values (g, 'announcement', 'T201 hello', '', 1);
  insert into public.gym_access_log(gym_id, person, action, device) values (g, 'T201 Owner ' || tag, 'sign_in', 'T201 phone');
  perform public._alert(g, 'test_alert', 't201-t', 't201:test', 'all', false, 'This is a test.', '/');
end $$;

-- Every row of one gym in every table that names a gym, as "table:rows:fingerprint"; its sign-ins too.
create or replace function pg_temp.t201_rows(g uuid) returns text language plpgsql as $$
declare t record; one text; res text := '';
begin
  for t in select c.relname from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'gym_id' and not a.attisdropped
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') order by 1 loop
    execute format('select count(*) || '':'' || md5(string_agg(md5(x::text), '','' order by md5(x::text))) from public.%I x where x.gym_id = $1', t.relname) into one using g;
    if one is not null then res := res || t.relname || ':' || one || ' '; end if;
  end loop;
  return res || 'sign-ins:' || (select count(*) from public.gym_sessions x join public.gym_staff f using (staff_id) where f.gym_id = g);
end $$;

do $$
declare
  hq text := 'hq-test@example.com';
  ga uuid; gb uuid; gc uuid; req uuid; p_one uuid; r jsonb; err text; b_rows text;
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.gyms(name, join_code) values ('T201 Gym A', 'T201GA') returning gym_id into ga;
  insert into public.gyms(name, join_code) values ('T201 Gym B', 'T201GB') returning gym_id into gb;
  insert into public.gyms(name, join_code) values ('T201 Gym C', 'T201GC') returning gym_id into gc;

  perform pg_temp.t201_fill(ga, 'A');
  perform pg_temp.t201_fill(gb, 'B');
  perform pg_temp.t201_fill(gc, 'C');

  -- Gym A: a payment that HQ confirmed (a plan payment with its receipt; it must stay one time, not two), a sent one without an answer, a refused one, an online payment with a wrong
  -- amount, a link that nobody paid, a pack of credits and free credits.
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method, reported_by, reported_at)
    values (ga, 'pro', 'monthly', 149900, 149900, 'T201PAID001', 'bank', 'T201 Payer', '2026-03-31 20:00+05:30') returning payment_id into p_one;
  perform public.hq_confirm_mettleup_payment(hq, p_one, null);
  -- Sent on 31 March, confirmed on 2 April: two tax years, so both days must stay.
  update public.gym_payment_ledger set applied_at = '2026-04-02 10:00+05:30' where gym_id = ga and reference = 'T201PAID001';
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method, status, reported_by, reported_at)
    values (ga, 'pro', 'monthly', 149900, 149900, 'T201SENT001', 'upi', 'pending', 'T201 Payer', '2026-05-10 09:00+05:30'),
           (ga, 'pro', 'monthly', 149900, 149900, 'T201REFUSED1', 'upi', 'rejected', 'T201 Payer', '2026-05-09 09:00+05:30');
  insert into public.gym_checkouts(our_ref, gym_id, kind, plan, billing, amount_paise, provider, expires_at, status, created_by,
      paid_at, payment_id, paid_amount_paise, paid_currency)
    values ('mu_t201checkouta', ga, 'renew', 'pro', 'monthly', 149900, 'razorpay', now(), 'mismatch', 'T201 Payer', '2026-06-01 09:00+05:30', 'pay_T201BAD', 100, 'INR'),
           ('mu_t201checkoutb', ga, 'renew', 'pro', 'monthly', 149900, 'razorpay', now(), 'expired', 'T201 Payer', null, null, null, null);
  insert into public.gym_checkouts(our_ref, gym_id, kind, plan, billing, amount_paise, provider, expires_at, status, created_by,
      paid_at, payment_id, paid_amount_paise, paid_currency, checked_at, checked_by, checked_how, checked_note)
    values ('mu_t201checkoutc', ga, 'renew', 'pro', 'monthly', 149900, 'razorpay', now(), 'failed', 'T201 Payer', '2026-06-02 09:00+05:30',
      'pay_T201GIVEN', 149900, 'INR', now(), hq, 'refunded', 'given back in the dashboard');
  -- A plan that HQ set by hand: only the Log knows it.
  insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail, at) values (hq, 'set_plan', ga, 'T201 Gym A', 'paid by cheque',
    '{"from": {"plan": null}, "to": {"plan": "pro", "billing": "yearly"}}', '2026-02-01 09:00+05:30');
  perform public.hq_ai_grant(hq, ga, 150, 'paid Rs 399 by UPI', 'purchase');
  update public.gym_ai_credit_ledger set created_at = '2026-03-30 21:00+05:30' where gym_id = ga and reason = 'purchase';
  perform public.hq_ai_grant(hq, ga, 20, 'a present', 'grant');
  -- Gym B paid too and stays. Gym C never paid.
  perform public.apply_gym_payment(gb, 'starter', 'monthly', 'manual', 'T201PAID002', 99900, hq);

  b_rows := pg_temp.t201_rows(gb);

  -- 1. A refused delete (a wrong code) keeps nothing and takes nothing.
  r := public.hq_delete_request_add(hq, ga, 'gym', now(), 'email');
  req := (r->>'requestId')::uuid;
  perform public.hq_delete_request_step(hq, req, 'called');
  perform public.hq_delete_request_step(hq, req, 'reminded');
  begin perform public.hq_delete_gym(hq, req, 'T201GB'); err := 'none';
  exception when others then err := sqlerrm; end;
  checks := checks + 3;
  fails := fails || pg_temp.t201_is('1refused', err, 'WRONG_CODE');
  fails := fails || pg_temp.t201_is('1kept', (select count(*) from public.hq_deleted_gym_payments where gym_id in (ga, gb, gc))::text, '0');
  fails := fails || pg_temp.t201_is('1ledger', (select count(*) from public.gym_payment_ledger where gym_id = ga)::text, '1');

  -- 1b. A caller that says "do not keep the payments" is refused.
  begin perform public.hq_delete_gym(hq, req, 'T201GA', false); err := 'none';
  exception when others then err := sqlerrm; end;
  checks := checks + 1;
  fails := fails || pg_temp.t201_is('1keepnot', err, 'INVALID');

  -- 2. The delete with the fourth value: the payments stay, each with its amount and reference. The refused one, the link that nobody paid and
  --    the free credits do not.
  r := public.hq_delete_gym(hq, req, 't201ga', true);
  checks := checks + 7;
  fails := fails || pg_temp.t201_is('2answer', concat_ws(' ', r->>'deleted', (r->>'gymId')::uuid = ga, r->'paymentsKept'->>'paid', r->'paymentsKept'->>'notChecked', r->'paymentsKept'->>'givenBack'), 'true t 2 2 1');
  fails := fails || pg_temp.t201_is('2gone', (select count(*) from public.gym_payment_ledger where gym_id = ga)::text, '0');
  fails := fails || pg_temp.t201_is('2plans', (select string_agg(concat_ws(' ', gym_name, state, plan, billing, amount_paise, currency, method, source, reference), ', ' order by reference collate "C")
      from public.hq_deleted_gym_payments where gym_id = ga and kind = 'plan'),
    'T201 Gym A paid pro monthly 149900 INR bank manual T201PAID001, T201 Gym A pending pro monthly 149900 INR upi manual T201SENT001, T201 Gym A mismatch pro monthly 100 INR online razorpay pay_T201BAD, T201 Gym A refunded pro monthly 149900 INR online razorpay pay_T201GIVEN');
  fails := fails || pg_temp.t201_is('2days', (select string_agg(concat_ws(' ', reference,
        coalesce(to_char(reported_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), '-'), coalesce(to_char(paid_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), '-')), ', ' order by reference collate "C")
      from public.hq_deleted_gym_payments where gym_id = ga and kind = 'plan'),
    'T201PAID001 2026-03-31 2026-04-02, T201SENT001 2026-05-10 -, pay_T201BAD - 2026-06-01, pay_T201GIVEN - 2026-06-02');
  fails := fails || pg_temp.t201_is('2note', (select note from public.hq_deleted_gym_payments where gym_id = ga and reference = 'pay_T201GIVEN'), 'given back in the dashboard');
  fails := fails || pg_temp.t201_is('2byhand', (select concat_ws(' ', state, plan, billing, coalesce(amount_paise::text, '-'), note, to_char(paid_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'))
      from public.hq_deleted_gym_payments where gym_id = ga and kind = 'plan_by_hand'), 'set pro yearly - paid by cheque 2026-02-01');
  fails := fails || pg_temp.t201_is('2credits', (select string_agg(concat_ws(' ', gym_name, credits, coalesce(amount_paise::text, '-'), note, to_char(paid_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD')), ', ')
      from public.hq_deleted_gym_payments where gym_id = ga and kind = 'ai_credits'), 'T201 Gym A 150 - paid Rs 399 by UPI 2026-03-30');

  -- 3. The receipt stays as it was given, and nobody's name is in the record.
  checks := checks + 2;
  fails := fails || pg_temp.t201_is('3receipt', (select (receipt_no ~ '^MU-')::text || ' ' || (receipt->>'receiptNo' = receipt_no)::text || ' ' || (receipt->>'gymName')
      from public.hq_deleted_gym_payments where gym_id = ga and reference = 'T201PAID001'), 'true true T201 Gym A');
  fails := fails || pg_temp.t201_is('3names', (select count(*) from public.hq_deleted_gym_payments k where k.gym_id = ga and to_jsonb(k)::text like '%T201 Payer%')::text, '0');

  -- 4. Another gym: its payment and its receipt are where they were.
  checks := checks + 2;
  fails := fails || pg_temp.t201_is('4live', (select count(*) from public.gym_receipts where gym_id = gb)::text, '1');
  fails := fails || pg_temp.t201_is('4copy', (select count(*) from public.hq_deleted_gym_payments where gym_id = gb)::text, '0');

  -- 4b. A gym that is not deleted keeps every row in every table, letter for letter; gym A has none left but what is kept on purpose.
  checks := checks + 3;
  fails := fails || pg_temp.t201_is('4tables', (array_length(string_to_array(b_rows, ' '), 1) >= 12)::text, 'true');
  fails := fails || pg_temp.t201_is('4rows', pg_temp.t201_rows(gb), b_rows);
  fails := fails || pg_temp.t201_is('4gone', (select string_agg(split_part(w, ':', 1), ',' order by w collate "C")
      from unnest(string_to_array(pg_temp.t201_rows(ga), ' ')) w where split_part(w, ':', 1) <> 'sign-ins'),
    'gym_access_log,hq_audit,hq_delete_requests,hq_deleted_gym_payments');

  -- 5. A gym that never paid: deleted, nothing kept. The call has three values, as an older Worker sends it.
  r := public.hq_delete_request_add(hq, gc, 'gym', now(), 'email');
  req := (r->>'requestId')::uuid;
  perform public.hq_delete_request_step(hq, req, 'called');
  perform public.hq_delete_request_step(hq, req, 'reminded');
  r := public.hq_delete_gym(hq, req, 'T201GC');
  checks := checks + 1;
  fails := fails || pg_temp.t201_is('5never', concat_ws(' ', r->>'deleted', r->'paymentsKept'->>'paid', r->'paymentsKept'->>'notChecked', r->'paymentsKept'->>'givenBack'), 'true 0 0 0');

  checks := checks + 1;
  fails := fails || pg_temp.t201_is('5rows', pg_temp.t201_rows(gb), b_rows);

  -- 6. Only HQ's server key: no app reads or writes the table, and no app calls the delete.
  checks := checks + 5;
  fails := fails || pg_temp.t201_is('6table', (has_table_privilege('anon', 'public.hq_deleted_gym_payments', 'select, insert, update, delete')
      or has_table_privilege('authenticated', 'public.hq_deleted_gym_payments', 'select, insert, update, delete'))::text, 'false');
  fails := fails || pg_temp.t201_is('6rls', (select relrowsecurity from pg_class where oid = 'public.hq_deleted_gym_payments'::regclass)::text, 'true');
  fails := fails || pg_temp.t201_is('6call', (has_function_privilege('anon', 'public.hq_delete_gym(text, uuid, text, boolean)', 'execute')
      or has_function_privilege('authenticated', 'public.hq_delete_gym(text, uuid, text, boolean)', 'execute'))::text, 'false');

  fails := fails || pg_temp.t201_is('6oneform', (select count(*) from pg_proc where proname = 'hq_delete_gym' and pronamespace = 'public'::regnamespace)::text, '1');
  fails := fails || pg_temp.t201_is('6rule', (select kind || ' ' || notice_line from public.keep_rules where table_name = 'hq_deleted_gym_payments'), 'config payments to MettleUp: as long as tax law requires');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
