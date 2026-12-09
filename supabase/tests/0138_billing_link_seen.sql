-- R-945 part 1b test (0138): the nightly billing check reads open links up to 7 days old, least recently asked first,
-- and a link the payment company says expired is stored as expired (never asked about again).
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing.
-- Every name, key and link id here is a made-up test value.
do $$
declare
  g_one uuid; g_two uuid; k_one text := 't138-one-key'; k_two text := 't138-two-key';
  c_a uuid; c_b uuid; r jsonb; ids text; err text;
  fails text := ''; checks int := 0;
begin
  perform set_config('forgeai.hq', 'on', true);
  insert into public.gyms(name, join_code, trial_starts_at, trial_ends_at)
    values ('T138 One', 'T138O1', now() - interval '100 days', now() - interval '1 day') returning gym_id into g_one;
  insert into public.gyms(name, join_code, trial_starts_at, trial_ends_at)
    values ('T138 Two', 'T138T1', now() - interval '100 days', now() - interval '1 day') returning gym_id into g_two;
  perform set_config('forgeai.hq', 'off', true);
  insert into public.gym_owner_keys(gym_id, key_hash) values (g_one, public._hash_key(k_one)), (g_two, public._hash_key(k_two));
  update public.app_config set value = '{"on": true}'::jsonb where key = 'billing_checkout';

  c_a := (public.hq_billing_checkout_start(k_one, 'pro', 'monthly', 'razorpay')->>'checkoutId')::uuid;
  perform public.hq_billing_checkout_link(c_a, 'plink_T138A', 'https://rzp.io/i/t138a');
  c_b := (public.hq_billing_checkout_start(k_two, 'pro', 'monthly', 'razorpay')->>'checkoutId')::uuid;
  perform public.hq_billing_checkout_link(c_b, 'plink_T138B', 'https://rzp.io/i/t138b');
  update public.gym_checkouts set created_at = now() - interval '3 days' where checkout_id = c_a;
  update public.gym_checkouts set created_at = now() - interval '1 day' where checkout_id = c_b;

  -- 1. Both are read (3 days old is inside 7 days), oldest first while neither was asked.
  select string_agg(e->>'linkId', ',' order by n) into ids
    from jsonb_array_elements(public.hq_billing_open_links('razorpay', now(), 168)) with ordinality as a(e, n)
   where e->>'linkId' like 'plink_T138%';
  checks := checks + 1; if ids is distinct from 'plink_T138A,plink_T138B' then fails := fails || ' 1order:' || coalesce(ids, 'null'); end if;

  -- 2. A is asked (still waiting): B, never asked, now comes first.
  r := public.hq_billing_link_seen('razorpay', 'plink_T138A', false);
  select string_agg(e->>'linkId', ',' order by n) into ids
    from jsonb_array_elements(public.hq_billing_open_links('razorpay', now(), 168)) with ordinality as a(e, n)
   where e->>'linkId' like 'plink_T138%';
  checks := checks + 1; if ids is distinct from 'plink_T138B,plink_T138A' then fails := fails || ' 2order:' || coalesce(ids, 'null'); end if;
  checks := checks + 1; if (select status from public.gym_checkouts where checkout_id = c_a) <> 'open' then fails := fails || ' 2open'; end if;

  -- 3. The company says B expired: stored as expired and never read again.
  r := public.hq_billing_link_seen('razorpay', 'plink_T138B', true);
  checks := checks + 1; if (select status from public.gym_checkouts where checkout_id = c_b) <> 'expired' then fails := fails || ' 3expired'; end if;
  checks := checks + 1;
  if exists (select 1 from jsonb_array_elements(public.hq_billing_open_links('razorpay', now(), 168)) e where e->>'linkId' = 'plink_T138B') then
    fails := fails || ' 3listed'; end if;

  -- 4. A paid checkout is never turned into expired.
  update public.gym_checkouts set status = 'paid' where checkout_id = c_a;
  r := public.hq_billing_link_seen('razorpay', 'plink_T138A', true);
  checks := checks + 1; if (select status from public.gym_checkouts where checkout_id = c_a) <> 'paid' then fails := fails || ' 4paid'; end if;

  -- 5. A bad company name is refused; only the HQ Worker may call it.
  begin perform public.hq_billing_link_seen('payu', 'x', true); err := 'none'; exception when others then err := sqlerrm; end;
  checks := checks + 1; if err <> 'BAD_PROVIDER' then fails := fails || ' 5provider:' || err; end if;
  checks := checks + 1;
  if has_function_privilege('anon', 'public.hq_billing_link_seen(text, text, boolean)', 'execute')
     or not has_function_privilege('service_role', 'public.hq_billing_link_seen(text, text, boolean)', 'execute') then
    fails := fails || ' 5grant'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
