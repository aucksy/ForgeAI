-- 0211 R-1313 (26 Dec 2026): an extra branch pays half price.
-- NOT APPLIED LIVE. CI only until the owner says yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Additive and re-runnable: one new empty column, no signature changes, no row changes.
-- Order: this file first, then the panel and HQ, then 0209, all on the same evening.
-- Test: supabase/tests/0211_branch_half_price.sql (it always ends in an error and so changes nothing).
--
-- WHAT: our website says "the first branch pays the full price, each extra branch pays half". The functions that ask for
-- money did not know it. Now they do:
--   1. owner_report_mettleup_payment (0060): the price kept with a payment is the price of that branch; half_price says so.
--   2. owner_pay_mettleup (0060) and owner_billing (0063): the owner's page also gets halfPrice.
--   3. owner_billing and hq_billing_checkout_start (0063): what "Pay online" and "Move to Pro now" ask.
--   4. _mettleup_payment_json (0060): HQ sees halfPrice at each payment.
-- "Pro for life" is the same price for each branch. The first branch is the oldest one that exists (_branch_ids, 0031);
-- a paused first branch stays the first.
--
-- RE-RUNNING 0060 or 0063 brings the full price back for each branch: always run this file again after them.
--
-- Undo: run again owner_report_mettleup_payment, owner_pay_mettleup and _mettleup_payment_json of 0060, and owner_billing
-- and hq_billing_checkout_start of 0063; then drop function public._upgrade_paise_of(uuid, text, timestamptz, timestamptz),
-- public._mettleup_price_of(uuid, text, text), public._extra_branch(uuid). The column stays: nothing reads it then.

set lock_timeout = '3s';

-- true/false as the payment was priced on the day it was sent; null = sent before this file.
alter table public.mettleup_payments add column if not exists half_price boolean;

-- Is this gym an extra branch: does its business have an older branch that still exists?
create or replace function public._extra_branch(p_gym uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((public._branch_ids(p_gym))[1] <> p_gym, false)
$$;

-- What THIS gym pays, in paise: the list price, or half of it down to a whole rupee. null for anything not on sale.
create or replace function public._mettleup_price_of(p_gym uuid, p_plan text, p_billing text) returns int
  language sql stable security definer set search_path = public as $$
  select case when public._extra_branch(p_gym) then (public._mettleup_price(p_plan, p_billing) / 200) * 100
              else public._mettleup_price(p_plan, p_billing) end
$$;

-- _upgrade_paise of 0063 with this gym's own prices.
create or replace function public._upgrade_paise_of(p_gym uuid, p_billing text, p_paid_until timestamptz, p_now timestamptz) returns int
  language sql stable security definer set search_path = public as $$
  select case when p_billing not in ('monthly', 'yearly') or public._days_left(p_paid_until, p_now) <= 0 then null
    else greatest(1, ceil(((public._mettleup_price_of(p_gym, 'pro', p_billing) - public._mettleup_price_of(p_gym, 'starter', p_billing))::numeric
                           * public._days_left(p_paid_until, p_now))
                          / ((case when p_billing = 'yearly' then 365 else 30 end) * 100)))::int * 100 end
$$;

revoke all on function public._extra_branch(uuid)                                            from public, anon, authenticated;
revoke all on function public._mettleup_price_of(uuid, text, text)                           from public, anon, authenticated;
revoke all on function public._upgrade_paise_of(uuid, text, timestamptz, timestamptz)        from public, anon, authenticated;

-- ------------------------------------------------------------------ the owner's page (from 0060)
create or replace function public._mettleup_payment_json(p public.mettleup_payments) returns jsonb
  language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', p.payment_id, 'plan', p.plan, 'billing', p.billing, 'pricePaise', p.price_paise,
    'amountPaise', p.amount_paise, 'reference', p.reference, 'method', p.method, 'status', p.status,
    'reportedAt', p.reported_at, 'decidedAt', p.decided_at, 'rejectReason', p.reject_reason, 'paidUntil', p.paid_until,
    'halfPrice', coalesce(p.half_price, false))
$$;

create or replace function public.owner_pay_mettleup(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  d public.platform_payment_details;
  x public.gyms;
begin
  select * into d from public.platform_payment_details where id = 1;
  select * into x from public.gyms where gym_id = g;
  return jsonb_build_object(
    'ok', true,
    'payTo', public._pay_details_json(d),
    'gymName', x.name, 'gymCode', x.join_code, 'halfPrice', public._extra_branch(g),
    'plan', x.plan, 'billing', x.billing, 'paidUntil', x.paid_until, 'trialEndsAt', x.trial_ends_at,
    'payments', coalesce((select jsonb_agg(public._mettleup_payment_json(p) order by p.reported_at desc)
                            from (select * from public.mettleup_payments where gym_id = g
                                   order by reported_at desc limit 20) p), '[]'::jsonb));
end $$;

create or replace function public.owner_report_mettleup_payment(p_key text, p_plan text, p_billing text,
    p_amount_paise int, p_reference text, p_method text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  ref text := upper(regexp_replace(coalesce(p_reference, ''), '[[:space:]-]', '', 'g'));
  price int := public._mettleup_price(p_plan, p_billing);
  r public.mettleup_payments;
begin
  if price is null then raise exception 'BAD_PLAN'; end if;
  if p_method is null or p_method not in ('upi', 'bank') then raise exception 'BAD_INPUT'; end if;
  if ref !~ '^[A-Z0-9]{6,30}$' then raise exception 'BAD_REFERENCE'; end if;
  if p_amount_paise is null or p_amount_paise < 100 or p_amount_paise > 10000000 then raise exception 'BAD_AMOUNT'; end if;
  if public._pay_details_json((select d from public.platform_payment_details d where d.id = 1)) is null then
    raise exception 'NOT_OPEN';
  end if;
  -- The gym's row lock: two tabs sending at once never pass the count together.
  perform 1 from public.gyms where gym_id = g for update;
  price := public._mettleup_price_of(g, p_plan, p_billing);
  if (select count(*) from public.mettleup_payments where gym_id = g and status = 'pending') >= 3 then
    raise exception 'TOO_MANY';
  end if;
  if exists (select 1 from public.mettleup_payments where reference = ref and status <> 'rejected') then
    raise exception 'DUPLICATE_REFERENCE';
  end if;
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method, reported_by, half_price)
    values (g, p_plan, p_billing, price, p_amount_paise, ref, p_method, left(st.name, 80), public._extra_branch(g))
    returning * into r;
  return public._mettleup_payment_json(r);
end $$;

-- ------------------------------------------------------------------ pay online (from 0063)
create or replace function public.owner_billing(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  gid uuid := public._owner_only_gym(p_key);
  g public.gyms; pc public.gym_plan_changes; left_days int; taken int;
begin
  select * into g from public.gyms where gym_id = gid;
  select * into pc from public.gym_plan_changes where gym_id = gid;
  left_days := case when g.billing in ('monthly', 'yearly') then public._days_left(g.paid_until, now()) end;
  taken := public._founding_taken(now(), gid);
  return jsonb_build_object(
    'checkoutOn', public._billing_on(), 'halfPrice', public._extra_branch(gid),
    'plan', g.plan, 'billing', g.billing, 'paidUntil', g.paid_until, 'trialEndsAt', g.trial_ends_at,
    -- India days left of the paid time (ending tonight = 1; 0 = over); null for lifetime or never paid.
    'daysLeft', left_days,
    'scheduled', case when pc.gym_id is null then null else jsonb_build_object('plan', pc.plan, 'from', pc.from_at) end,
    'upgrade', case when g.plan = 'starter' and g.billing in ('monthly', 'yearly') and left_days > 0
                    then jsonb_build_object('amountPaise', public._upgrade_paise_of(gid, g.billing, g.paid_until, now()), 'daysLeft', left_days) end,
    'founding', jsonb_build_object('open', public._founding_open(now()) and taken < 25 and g.billing is distinct from 'lifetime',
                                   'left', greatest(0, 25 - taken)),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('receiptNo', r.receipt_no, 'issuedAt', r.issued_at,
                                   'amountPaise', (r.details->>'amountPaise')::int, 'planName', r.details->>'planName',
                                   'billing', r.details->>'billing', 'kind', r.details->>'kind') order by r.issued_at desc)
                            from (select * from public.gym_receipts where gym_id = gid order by issued_at desc limit 50) r), '[]'::jsonb));
end $$;

create or replace function public.hq_billing_checkout_start(p_key text, p_plan text, p_billing text, p_provider text,
    p_now timestamptz default now())
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  gid uuid := public._owner_only_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  g public.gyms; c public.gym_checkouts;
  pay_kind text; pay_plan text := lower(btrim(coalesce(p_plan, ''))); pay_billing text := lower(btrim(coalesce(p_billing, '')));
  amt int; what text; phone_no text; who text;
  half text := case when public._extra_branch(gid) then ', extra branch at half price' else '' end;
begin
  perform public._hq_guard();
  if not public._billing_on() then raise exception 'NOT_OPEN'; end if;
  if p_provider is null or p_provider not in ('razorpay', 'cashfree') then raise exception 'BAD_PROVIDER'; end if;
  select * into g from public.gyms where gym_id = gid for update;
  if g.billing = 'lifetime' then raise exception 'LIFETIME'; end if;

  if pay_billing = 'lifetime' then
    if pay_plan <> 'pro' then raise exception 'BAD_PLAN'; end if;
    if not public._founding_open(p_now) then raise exception 'FOUNDING_CLOSED'; end if;
    -- One founding place at a time, for all gyms: two gyms can never take the 25th place together.
    perform pg_advisory_xact_lock(hashtext('mettleup_founding'));
    if public._founding_taken(p_now, gid) >= 25 then raise exception 'FOUNDING_FULL'; end if;
    pay_kind := 'founding'; amt := 2999900;
    what := 'MettleUp founding gym: Pro for life, one branch';
  elsif pay_plan not in ('starter', 'pro') or pay_billing not in ('monthly', 'yearly') then
    raise exception 'BAD_PLAN';  -- Pro + AI is not for sale
  elsif g.plan = 'starter' and pay_plan = 'pro' and g.billing in ('monthly', 'yearly') and public._days_left(g.paid_until, p_now) > 0 then
    -- Starter with paid days left: Pro now, for the difference for those days (the billing stays the gym's).
    pay_kind := 'upgrade'; pay_billing := g.billing;
    amt := public._upgrade_paise_of(gid, g.billing, g.paid_until, p_now);
    what := 'MettleUp Pro from Starter for ' || public._days_left(g.paid_until, p_now) || ' days left' || half;
  else
    pay_kind := 'renew';
    amt := public._mettleup_price_of(gid, pay_plan, pay_billing);
    if public._mettleup_extend(public._paid_from(g.paid_until, g.trial_ends_at, p_now), pay_billing, p_now) > p_now + interval '3 years' then
      raise exception 'BAD_DATE';
    end if;
    what := 'MettleUp ' || public._plan_word(pay_plan) || ', ' || case when pay_billing = 'yearly' then '12 months' else '1 month' end || half;
  end if;
  if amt is null or amt < 100 then raise exception 'BAD_PLAN'; end if;

  -- The same purchase with a live link is sent again (no second link for a double tap).
  select * into c from public.gym_checkouts x
   where x.gym_id = gid and x.kind = pay_kind and x.plan = pay_plan and x.billing = pay_billing and x.amount_paise = amt
     and x.provider = p_provider and x.status = 'open' and x.link_url is not null and x.expires_at > p_now + interval '15 minutes'
   order by x.created_at desc limit 1;
  if c.checkout_id is null then
    if (select count(*) from public.gym_checkouts x where x.gym_id = gid and x.created_at > p_now - interval '1 day') >= 20 then
      raise exception 'TOO_MANY';
    end if;
    insert into public.gym_checkouts(our_ref, gym_id, kind, plan, billing, amount_paise, provider, expires_at, created_by)
      values ('mu_' || replace(gen_random_uuid()::text, '-', ''), gid, pay_kind, pay_plan, pay_billing, amt, p_provider,
              p_now + interval '1 day', left(st.name, 80))
      returning * into c;
  end if;
  -- The payment page asks for a phone (Cashfree must have one): the owner's own.
  phone_no := coalesce(st.phone, (select s.phone from public.gym_staff s where s.gym_id = gid and s.role = 'owner'
                                   and s.removed_at is null order by s.created_at limit 1));
  who := coalesce(st.name, (select s.name from public.gym_staff s where s.gym_id = gid and s.role = 'owner'
                             and s.removed_at is null order by s.created_at limit 1), g.name);
  return jsonb_build_object('checkoutId', c.checkout_id, 'ref', c.our_ref, 'kind', c.kind, 'plan', c.plan, 'billing', c.billing,
    'amountPaise', c.amount_paise, 'currency', c.currency, 'provider', c.provider, 'expiresAt', c.expires_at,
    'description', what, 'gymName', g.name, 'gymCode', g.join_code, 'name', who, 'phone', phone_no,
    'linkUrl', c.link_url, 'reuse', c.link_url is not null);
end $$;

notify pgrst, 'reload schema';
