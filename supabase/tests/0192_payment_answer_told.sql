-- R-1235 F569 (0192): the owner is told when MettleUp confirms or refuses the payment he sent.
-- Plan: openspec/changes/payment-answer-is-told.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" or "RESULT FAIL: ..." with the checks that failed (label:what came back).
-- Before 0192 checks 2 to 8 fail: no alert is made. Every payment detail here is a fake test value.

create or replace function pg_temp.t192_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- What a person's bell holds, as 'kind:needs' or, in History, 'kind:left'.
create or replace function pg_temp.t192_bell(p_key text, p_part text) returns text
  language sql as $$
  select coalesce(string_agg((x->>'kind') || ':' || coalesce(x->>'left', x->>'needs'), ',' order by x->>'kind', x->>'left'), '')
    from jsonb_array_elements(public.owner_alert_list(p_key)->p_part) x
$$;

do $$
declare
  hq text := 'hq-test@example.com';
  g uuid; s_o uuid; s_d uuid; p1 uuid; p2 uuid; p3 uuid; r jsonb;
  ko text := 't192-owner-key'; kd text := 't192-desk-key';
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  delete from public.platform_payment_details;
  perform public.hq_set_payment_details(hq, 'test@upi', 'Test Payee', null, null, null, null);
  insert into public.gyms(name, join_code) values ('T192 Gym', 'T192G1') returning gym_id into g;
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set trial_starts_at = now() - interval '100 days', trial_ends_at = now() - interval '1 day' where gym_id = g;
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner One', '9876519201', 'owner') returning staff_id into s_o;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk Dev', '9876519202', 'staff') returning staff_id into s_d;
  insert into public.gym_sessions(staff_id, key_hash) values (s_o, public._hash_key(ko)), (s_d, public._hash_key(kd));

  -- 1. Sending a payment makes no alert: the owner did it himself.
  r := public.owner_report_mettleup_payment(ko, 'pro', 'monthly', 149900, 'T192PAY0001', 'upi');
  select payment_id into p1 from public.mettleup_payments where gym_id = g and reference = 'T192PAY0001';
  checks := checks + 1;
  fails := fails || pg_temp.t192_is('1sent', pg_temp.t192_bell(ko, 'open'), '');

  -- 2. HQ refuses it: a job for the owner, at once, with the page where the reason is. The reason itself is not in it.
  perform public.hq_reject_mettleup_payment(hq, p1, 'We did not find this reference in the bank');
  checks := checks + 2;
  fails := fails || pg_temp.t192_is('2bell', pg_temp.t192_bell(ko, 'open'), 'plan_payment_refused:action');
  fails := fails || pg_temp.t192_is('2line', (select line || ' ' || route || ' ' || urgent || ' ' || audience from public.gym_alerts where gym_id = g and kind = 'plan_payment_refused'),
    'MettleUp could not confirm your payment of ₹1,499. Your plan has not changed. Open Pay MettleUp to see the reason and send the details again. /settings/mettleup true owner');

  -- 3. The desk does not see it.
  checks := checks + 1;
  fails := fails || pg_temp.t192_is('3desk', pg_temp.t192_bell(kd, 'open') || pg_temp.t192_bell(kd, 'history'), '');

  -- 3b. It waits for 30 days at most (the bell keeps 30 days): on day 29 it is there, on day 31 it is gone.
  update public.gym_alerts set created_at = now() - interval '29 days' where gym_id = g and kind = 'plan_payment_refused';
  checks := checks + 2;
  fails := fails || pg_temp.t192_is('3day29', pg_temp.t192_bell(ko, 'open'), 'plan_payment_refused:action');
  update public.gym_alerts set created_at = now() - interval '31 days' where gym_id = g and kind = 'plan_payment_refused';
  fails := fails || pg_temp.t192_is('3day31', pg_temp.t192_bell(ko, 'open') || pg_temp.t192_bell(ko, 'history'), '');
  update public.gym_alerts set created_at = now() where gym_id = g and kind = 'plan_payment_refused';

  -- 4. The owner sends it again: the job is over.
  r := public.owner_report_mettleup_payment(ko, 'pro', 'monthly', 149900, 'T192PAY0002', 'upi');
  select payment_id into p2 from public.mettleup_payments where gym_id = g and reference = 'T192PAY0002';
  checks := checks + 1;
  fails := fails || pg_temp.t192_is('4again', pg_temp.t192_bell(ko, 'open') || '/' || pg_temp.t192_bell(ko, 'history'), '/plan_payment_refused:done');

  -- 5. HQ confirms it: news, with the plan and its last day (India).
  perform public.hq_confirm_mettleup_payment(hq, p2, null);
  checks := checks + 2;
  fails := fails || pg_temp.t192_is('5bell', pg_temp.t192_bell(ko, 'open'), 'plan_paid:info');
  fails := fails || pg_temp.t192_is('5line', (select line from public.gym_alerts where gym_id = g and kind = 'plan_paid'),
    'MettleUp confirmed your payment of ₹1,499 for Pro. Your plan is paid until '
      || (select to_char(paid_until at time zone 'Asia/Kolkata', 'FMDD Mon YYYY') from public.gyms where gym_id = g) || '.');

  -- 5b. The desk sees nothing of the good answer either, and the line is for the owner only (so no trainer and no pop-up of theirs).
  checks := checks + 2;
  fails := fails || pg_temp.t192_is('5desk', pg_temp.t192_bell(kd, 'open') || pg_temp.t192_bell(kd, 'history'), '');
  fails := fails || pg_temp.t192_is('5audience', (select audience from public.gym_alerts where gym_id = g and kind = 'plan_paid'), 'owner');

  -- 6. A yearly amount with paise is written the Indian way, and the same answer never comes two times.
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method)
    values (g, 'starter', 'yearly', 999000, 9990050, 'T192PAY0003', 'bank') returning payment_id into p3;
  update public.mettleup_payments set status = 'rejected' where payment_id = p3;
  update public.mettleup_payments set status = 'rejected', reject_reason = 'later' where payment_id = p3;
  checks := checks + 1;
  fails := fails || pg_temp.t192_is('6money', (select string_agg(substring(line from 'payment of ([^ ]+)\. Your'), ',') from public.gym_alerts where ref_id = p3::text), '₹99,900.50');

  -- 7. The alert cannot be made: HQ's answer is saved all the same, and the fault is written down (0191).
  delete from public.server_faults;
  update public.mettleup_payments set status = 'pending' where payment_id = p3;
  delete from public.gym_alerts where ref_id = p3::text;
  alter table public.gym_alerts add constraint t192_no_alert check (kind <> 'plan_payment_refused') not valid;
  perform public.hq_reject_mettleup_payment(hq, p3, 'We did not find this reference in the bank');
  checks := checks + 2;
  fails := fails || pg_temp.t192_is('7saved', (select status from public.mettleup_payments where payment_id = p3), 'rejected');
  fails := fails || pg_temp.t192_is('7fault', (select string_agg(fn || ' ' || state, ',') from public.server_faults), '_alert 23514');

  -- 8. A wrong reference that the owner corrected already: no line, also when the right payment was confirmed first.
  alter table public.gym_alerts drop constraint t192_no_alert;
  delete from public.gym_alerts where gym_id = g;
  delete from public.mettleup_payments where gym_id = g;
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method, reported_at)
    values (g, 'pro', 'monthly', 149900, 149900, 'T192PAY0004', 'upi', now() - interval '2 hours') returning payment_id into p1;
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method, reported_at)
    values (g, 'pro', 'monthly', 149900, 149900, 'T192PAY0005', 'upi', now() - interval '1 hour') returning payment_id into p2;
  update public.mettleup_payments set status = 'rejected' where payment_id = p1;
  checks := checks + 1;
  fails := fails || pg_temp.t192_is('8waits', pg_temp.t192_bell(ko, 'open'), '');
  update public.mettleup_payments set status = 'pending' where payment_id = p1;
  perform public.hq_confirm_mettleup_payment(hq, p2, null);
  perform public.hq_reject_mettleup_payment(hq, p1, 'A wrong reference');
  checks := checks + 1;
  fails := fails || pg_temp.t192_is('8confirmed', pg_temp.t192_bell(ko, 'open'), 'plan_paid:info');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
