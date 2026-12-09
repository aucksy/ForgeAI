-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-945 part 1b). The live apply waits for the owner's yes, with 0135-0137.
-- SQL Editor -> paste this file -> Run. Additive and re-runnable. Test: supabase/tests/0138_billing_link_seen.sql.
-- Billing is OFF live, so nothing changes for anyone until he switches online buying on.
--
-- 0138: the nightly billing check (deploy/hq/billing.js runBillingReconcile) now looks back 7 days (was 48 hours),
-- asks about the least recently asked links first, and remembers the company's final "no".
-- WHY: a gym that paid while our webhook was down for more than 2 days stayed unpaid; and with a per-night limit of
-- 20 asks, the same oldest links were asked every night while newer ones waited.
-- WHAT:
--   gym_checkouts.link_checked_at       when the nightly check last had an answer from the company for this link.
--   hq_billing_open_links(p, now, hrs)  same arguments as 0064 (an old Worker keeps working); least recently asked
--                                       first (never asked first), then oldest.
--   hq_billing_link_seen(p, link, gone) marks the link asked; gone = the company says expired or cancelled -> the
--                                       open checkout becomes 'expired'. A paid checkout is never changed.
-- Undo: drop function public.hq_billing_link_seen(text, text, boolean); re-run 0064's hq_billing_open_links;
--   alter table public.gym_checkouts drop column link_checked_at.

set lock_timeout = '3s';

alter table public.gym_checkouts add column if not exists link_checked_at timestamptz;

create or replace function public.hq_billing_open_links(p_provider text, p_now timestamptz default now(), p_hours int default 48)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare hrs int := least(greatest(coalesce(p_hours, 48), 1), 168);
begin
  perform public._hq_guard();
  if p_provider is null or p_provider not in ('razorpay', 'cashfree') then raise exception 'BAD_PROVIDER'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('checkoutId', c.checkout_id, 'linkId', c.link_id, 'ref', c.our_ref,
                                                       'amountPaise', c.amount_paise, 'currency', c.currency,
                                                       'createdAt', c.created_at) order by c.n)
                     from (select x.*, row_number() over (order by x.link_checked_at nulls first, x.created_at) as n
                             from public.gym_checkouts x
                            where x.provider = p_provider and x.status = 'open' and x.link_id is not null
                              and x.created_at > p_now - make_interval(hours => hrs)
                            order by x.link_checked_at nulls first, x.created_at limit 100) c), '[]'::jsonb);
end $$;

create or replace function public.hq_billing_link_seen(p_provider text, p_link_id text, p_gone boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public._hq_guard();
  if p_provider is null or p_provider not in ('razorpay', 'cashfree') then raise exception 'BAD_PROVIDER'; end if;
  update public.gym_checkouts
     set link_checked_at = now(),
         status = case when coalesce(p_gone, false) and status = 'open' then 'expired' else status end
   where provider = p_provider and link_id = p_link_id;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'found', n > 0);
end $$;

revoke all on function public.hq_billing_open_links(text, timestamptz, int)   from public, anon, authenticated;
revoke all on function public.hq_billing_link_seen(text, text, boolean)       from public, anon, authenticated;
grant execute on function public.hq_billing_open_links(text, timestamptz, int) to service_role;
grant execute on function public.hq_billing_link_seen(text, text, boolean)     to service_role;

notify pgrst, 'reload schema';
