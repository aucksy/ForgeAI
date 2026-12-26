-- R-1313 (0211): an extra branch pays half price. Runs in CI after every migration.
-- It ALWAYS ends in an error, so it changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Red without 0211: an extra branch is asked for the full price. Every name, key and payment detail is made up.
create or replace function pg_temp.t211_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- One gym of a business (p_grp null = alone) with an owner's key and a front desk. Its free trial is over.
create or replace function pg_temp.t211_gym(p_code text, p_grp uuid, p_no int) returns uuid
  language plpgsql as $$
declare g uuid; d uuid;
begin
  insert into public.gyms(name, join_code, group_id, branch_no, receipt_prefix)
    values ('T211 ' || p_code, p_code, p_grp, p_no, case when p_no > 1 then 'B' || p_no end) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t211-' || p_code));
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk', '98765211' || right(p_code, 2), 'staff') returning staff_id into d;
  insert into public.gym_sessions(staff_id, key_hash) values (d, public._hash_key('t211-desk-' || p_code));
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'active', trial_starts_at = now() - interval '100 days', trial_ends_at = now() - interval '1 day' where gym_id = g;
  perform set_config('forgeai.hq', 'off', true);
  return g;
end $$;

-- The 4 prices that a gym is asked for, in rupees.
create or replace function pg_temp.t211_prices(p_gym uuid) returns text
  language sql as $$
  select concat_ws('/', public._mettleup_price_of(p_gym, 'starter', 'monthly') / 100, public._mettleup_price_of(p_gym, 'starter', 'yearly') / 100,
                   public._mettleup_price_of(p_gym, 'pro', 'monthly') / 100, public._mettleup_price_of(p_gym, 'pro', 'yearly') / 100)
$$;

-- What a call answers: its text, or its error.
create or replace function pg_temp.t211_err(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'none';
exception when others then return sqlerrm;
end $$;

do $$
declare
  grp uuid; one uuid; a uuid; b uuid; c uuid; n uuid; r jsonb; p_half uuid; actor text := 'hq-test@example.com';
  today date := (now() at time zone 'Asia/Kolkata')::date;
  fails text := ''; checks int := 0;
begin
  delete from public.platform_payment_details;
  perform public.hq_set_payment_details(actor, 'test@upi', 'Test Payee', 'Test Account', '000000000000', 'TEST0000000', 'Test Bank');
  insert into public.gym_groups(name) values ('T211 Business') returning group_id into grp;
  one := pg_temp.t211_gym('T21101', null, null);
  a := pg_temp.t211_gym('T21102', grp, 1);
  b := pg_temp.t211_gym('T21103', grp, 2);
  c := pg_temp.t211_gym('T21104', grp, 3);

  -- 1. The prices: a gym alone, the first of three, the two extra ones. Not on sale stays null.
  fails := fails || pg_temp.t211_is('1 alone', pg_temp.t211_prices(one), '999/9990/1499/14990');
  fails := fails || pg_temp.t211_is('1 first', pg_temp.t211_prices(a), '999/9990/1499/14990');
  fails := fails || pg_temp.t211_is('1 second', pg_temp.t211_prices(b), '499/4995/749/7495');
  fails := fails || pg_temp.t211_is('1 third', pg_temp.t211_prices(c), '499/4995/749/7495');
  fails := fails || pg_temp.t211_is('1 not on sale', public._mettleup_price_of(b, 'ai', 'monthly')::text, null);
  checks := checks + 5;

  -- 2. The owner's page says it for each branch.
  fails := fails || pg_temp.t211_is('2 page', concat_ws('/', public.owner_pay_mettleup('t211-T21101')->>'halfPrice', public.owner_pay_mettleup('t211-T21102')->>'halfPrice',
    public.owner_pay_mettleup('t211-T21103')->>'halfPrice'), 'false/false/true');
  fails := fails || pg_temp.t211_is('2 online page', concat_ws('/', public.owner_billing('t211-T21102')->>'halfPrice', public.owner_billing('t211-T21104')->>'halfPrice'), 'false/true');
  checks := checks + 2;

  -- 3. Payments by hand: right half, more than the price, less than half, the full price of the first branch.
  r := public.owner_report_mettleup_payment('t211-T21103', 'pro', 'monthly', 74900, 'T211HALF01', 'upi');
  p_half := (r->>'id')::uuid;
  fails := fails || pg_temp.t211_is('3 half', concat_ws('/', r->>'pricePaise', r->>'halfPrice'), '74900/true');
  r := public.owner_report_mettleup_payment('t211-T21103', 'pro', 'monthly', 149900, 'T211OVER01', 'upi');
  fails := fails || pg_temp.t211_is('3 more', concat_ws('/', r->>'pricePaise', r->>'amountPaise'), '74900/149900');
  r := public.owner_report_mettleup_payment('t211-T21104', 'pro', 'monthly', 50000, 'T211LESS01', 'bank');
  fails := fails || pg_temp.t211_is('3 less', concat_ws('/', r->>'pricePaise', r->>'amountPaise'), '74900/50000');
  r := public.owner_report_mettleup_payment('t211-T21102', 'pro', 'monthly', 149900, 'T211FULL01', 'upi');
  fails := fails || pg_temp.t211_is('3 first', concat_ws('/', r->>'pricePaise', r->>'halfPrice'), '149900/false');
  -- One transfer for two branches: the second branch is refused.
  fails := fails || pg_temp.t211_is('3 one transfer', pg_temp.t211_err($q$select public.owner_report_mettleup_payment('t211-T21104', 'pro', 'monthly', 74900, 'T211HALF01', 'upi')$q$), 'DUPLICATE_REFERENCE');
  checks := checks + 5;

  -- 4. HQ sees it, confirms it, and the branch has one month and a receipt for the half price.
  r := public.hq_mettleup_payments(actor, 'pending');
  fails := fails || pg_temp.t211_is('4 list', (select string_agg(x->>'reference' || '=' || (x->>'halfPrice'), ',' order by x->>'reference') from jsonb_array_elements(r) x),
    'T211FULL01=false,T211HALF01=true,T211LESS01=true,T211OVER01=true');
  perform public.hq_confirm_mettleup_payment(actor, p_half, null);
  fails := fails || pg_temp.t211_is('4 plan', (select plan || '/' || billing || '/' || ((paid_until at time zone 'Asia/Kolkata')::date = (today + interval '1 month')::date) from public.gyms where gym_id = b), 'pro/monthly/true');
  fails := fails || pg_temp.t211_is('4 receipt', (select string_agg(details->>'amountPaise', ',') from public.gym_receipts where gym_id = b), '74900');
  checks := checks + 3;

  -- 5. Pay online with the switch on: half for an extra branch, full for the first, Pro for life the same for both.
  update public.app_config set value = '{"on": true}'::jsonb where key = 'billing_checkout';
  r := public.hq_billing_checkout_start('t211-T21104', 'pro', 'monthly', 'razorpay');
  fails := fails || pg_temp.t211_is('5 half', concat_ws('/', r->>'amountPaise', r->>'description'), '74900/MettleUp Pro, 1 month, extra branch at half price');
  r := public.hq_billing_checkout_start('t211-T21102', 'pro', 'yearly', 'razorpay');
  fails := fails || pg_temp.t211_is('5 first', concat_ws('/', r->>'amountPaise', r->>'description'), '1499000/MettleUp Pro, 12 months');
  r := public.hq_billing_checkout_start('t211-T21102', 'pro', 'monthly', 'razorpay');
  fails := fails || pg_temp.t211_is('5 first, a month', concat_ws('/', r->>'amountPaise', r->>'description'), '149900/MettleUp Pro, 1 month');
  r := public.hq_billing_checkout_start('t211-T21104', 'pro', 'lifetime', 'razorpay', timestamptz '2027-01-05 12:00:00+05:30');
  fails := fails || pg_temp.t211_is('5 for life', concat_ws('/', r->>'amountPaise', r->>'description'), '2999900/MettleUp founding gym: Pro for life, one branch');
  checks := checks + 4;

  -- 6. Starter to Pro: the difference of the half prices, for the days left (1, 15, 30 days; a year).
  fails := fails || pg_temp.t211_is('6 half', (select string_agg((public._upgrade_paise_of(c, 'monthly', ((today + d - 1) + time '23:59:59') at time zone 'Asia/Kolkata', now()) / 100)::text, '/' order by d)
    from unnest(array[1, 15, 30]) d), '9/125/250');
  fails := fails || pg_temp.t211_is('6 half, a year', (public._upgrade_paise_of(c, 'yearly', ((today + 364) + time '23:59:59') at time zone 'Asia/Kolkata', now()) / 100)::text, '2500');
  fails := fails || pg_temp.t211_is('6 first', (public._upgrade_paise_of(a, 'monthly', ((today + 14) + time '23:59:59') at time zone 'Asia/Kolkata', now()) / 100)::text, '250');
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set plan = 'starter', billing = 'monthly', paid_until = ((today + 14) + time '23:59:59') at time zone 'Asia/Kolkata' where gym_id = c;
  perform set_config('forgeai.hq', 'off', true);
  fails := fails || pg_temp.t211_is('6 page', public.owner_billing('t211-T21104')->'upgrade'->>'amountPaise', '12500');
  r := public.hq_billing_checkout_start('t211-T21104', 'pro', 'monthly', 'razorpay');
  fails := fails || pg_temp.t211_is('6 link', concat_ws('/', r->>'amountPaise', r->>'description'), '12500/MettleUp Pro from Starter for 15 days left, extra branch at half price');
  checks := checks + 5;

  -- 7. The first branch stays the first when it is paused, on trial or has Pro for life.
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = a;
  fails := fails || pg_temp.t211_is('7 paused', concat_ws('/', public._extra_branch(a), public._extra_branch(b)), 'f/t');
  update public.gyms set status = 'trial', trial_ends_at = now() + interval '30 days' where gym_id = a;
  fails := fails || pg_temp.t211_is('7 on trial', concat_ws('/', public._extra_branch(a), public._extra_branch(b)), 'f/t');
  update public.gyms set status = 'active', plan = 'pro', billing = 'lifetime', paid_until = null where gym_id = a;
  fails := fails || pg_temp.t211_is('7 for life', concat_ws('/', public._extra_branch(a), public._extra_branch(b)), 'f/t');

  -- 8. Branch 2 is deleted and one is added: it gets number 4, behind branch 3.
  delete from public.gyms where gym_id = b;
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Owner', '9876521150', 'owner') returning staff_id into n;
  insert into public.gym_sessions(staff_id, key_hash) values (n, public._hash_key('t211-owner'));
  r := public.owner_add_branch('t211-owner', 'T211 New branch', false);
  n := (r->>'gymId')::uuid;
  fails := fails || pg_temp.t211_is('8 number', concat_ws('/', r->>'receiptPrefix', (select branch_no from public.gyms where gym_id = n)), 'B4/4');
  checks := checks + 4;

  -- 9. The first branch is deleted: branch 3 pays the full price from now on, the new one still half.
  perform set_config('forgeai.hq', 'on', true);
  delete from public.gyms where gym_id = a;
  perform set_config('forgeai.hq', 'off', true);
  fails := fails || pg_temp.t211_is('9 the next one', pg_temp.t211_prices(c), '999/9990/1499/14990');
  fails := fails || pg_temp.t211_is('9 the new one', pg_temp.t211_prices(n), '499/4995/749/7495');
  -- It bought Starter at half price; its move to Pro now has the full difference. Its old payment keeps "half price".
  fails := fails || pg_temp.t211_is('9 move to Pro', public.owner_billing('t211-T21104')->'upgrade'->>'amountPaise', '25000');
  fails := fails || pg_temp.t211_is('9 old payment', (select x->>'halfPrice' from jsonb_array_elements(public.owner_pay_mettleup('t211-T21104')->'payments') x where x->>'reference' = 'T211LESS01'), 'true');
  checks := checks + 4;

  -- 10. The front desk and a trainer may not ask; nobody outside calls the private functions.
  insert into public.gym_staff(gym_id, name, phone, role) values (c, 'Trainer', '9876521160', 'staff') returning staff_id into p_half;
  insert into public.gym_trainers(staff_id, gym_id) values (p_half, c);
  insert into public.gym_sessions(staff_id, key_hash) values (p_half, public._hash_key('t211-trainer'));
  fails := fails || pg_temp.t211_is('10 trainer page', pg_temp.t211_err($q$select public.owner_pay_mettleup('t211-trainer')$q$), 'OWNER_ONLY');
  checks := checks + 1;
  fails := fails || pg_temp.t211_is('10 desk page', pg_temp.t211_err($q$select public.owner_pay_mettleup('t211-desk-T21104')$q$), 'OWNER_ONLY');
  fails := fails || pg_temp.t211_is('10 desk pays', pg_temp.t211_err($q$select public.owner_report_mettleup_payment('t211-desk-T21104', 'pro', 'monthly', 74900, 'T211DESK01', 'upi')$q$), 'OWNER_ONLY');
  fails := fails || pg_temp.t211_is('10 private', (select string_agg(f, ',') from unnest(array['public._extra_branch(uuid)', 'public._mettleup_price_of(uuid, text, text)',
    'public._upgrade_paise_of(uuid, text, timestamptz, timestamptz)']) f where has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute')), null);
  checks := checks + 3;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
