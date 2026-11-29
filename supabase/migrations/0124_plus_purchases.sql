-- 0124 R-633 (No Gaps, Full lane; design note docs/designs/R-633.md, "G2 round 1" A1, A13, A14, A17).
-- NOT APPLIED until it says so here. Re-runnable. Additive only: two new tables, four new functions and one new
-- trigger; no existing table or function is changed. Test: supabase/tests/0124_plus_purchases.sql.
--
-- Why: whether a member may use MettleUp Plus (the paid part of the member app) was known only from notes on the
-- phone, judged by the phone's own clock. Now the server keeps what Google Play says about each purchase, and the
-- first day of each account's free month, so Plus works on any phone the member signs in on and a phone clock set
-- back cannot reopen anything. Both app switches (MEMBER_PLAN_GATE_ON, MEMBER_PAYMENTS_LIVE) stay OFF: nothing
-- calls these until the owner says "payments live".
--
--   plus_purchases       one row per Google Play purchase (keyed by the SHA-256 of its purchase token, so the same
--                        purchase checked twice is one row). Written only by the Edge Function plus-check (service
--                        role), always from Google's own answer, never from what a phone says. Tied to the FIRST
--                        MettleUp account that checks it (A1). A plan change marks the old purchase 'replaced' (A17).
--   member_plus_trials   the first day of each signed-in account's free month (the earliest day ever told; never a
--                        future day). Nobody signed in: nothing is kept.
--   plus_purchase_save(...)       service role only (the Edge Function).
--   plus_account_best(user)       service role only: the account's own paid-up purchases, for "works on any
--                                 phone" (A13).
--   member_plan_day(trial_start)  anyone: the India day of now(); for a signed-in account also its kept free-month
--                                 first day. Reads or keeps nothing else.
--   Deleting the account (A14): both tables follow the sign-in (on delete cascade). Where "Delete my account" keeps
--   the login (a gym member or staff login, member_account_delete in 0032), a trigger on that delete's removal of the
--   member's cloud copy removes the plus rows too, without changing member_account_delete itself.
-- Undo: drop trigger plus_rows_go_with_copy on public.member_items; drop function public._plus_rows_go_with_copy();
-- drop function public.member_plan_day(date); drop function public.plus_account_best(uuid);
-- drop function public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text);
-- drop table public.member_plus_trials; drop table public.plus_purchases.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the purchases
create table if not exists public.plus_purchases (
  token_hash   text primary key,
  token        text not null,
  kind         text not null check (kind in ('subscription', 'lifetime')),
  product      text,
  base_plan    text,
  state        text not null check (state in ('active', 'pending', 'ended', 'refunded', 'replaced', 'unknown')),
  expires_at   timestamptz,
  acknowledged boolean not null default false,
  test         boolean not null default false,
  user_id      uuid references auth.users(id) on delete cascade,
  first_seen   timestamptz not null default now(),
  last_checked timestamptz not null default now()
);
create index if not exists plus_purchases_user on public.plus_purchases(user_id) where user_id is not null;

-- Nobody reads or writes the table directly: only the functions below (no policies on purpose).
alter table public.plus_purchases enable row level security;
revoke all on public.plus_purchases from anon, authenticated;

-- ------------------------------------------------------------------ the free month's first day
create table if not exists public.member_plus_trials (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  started_on date not null
);
alter table public.member_plus_trials enable row level security;
revoke all on public.member_plus_trials from anon, authenticated;

-- ------------------------------------------------------------------ save one purchase (the Edge Function only)
-- p_state is the server's verdict on Google's answer. The account is set ONLY when the row has none yet: the first
-- account that checks a purchase keeps it (A1). A row once 'replaced' stays replaced unless Google says refunded.
-- 'unknown' never overwrites a known state. p_replaces (Google's linkedPurchaseToken) marks that row 'replaced'.
create or replace function public.plus_purchase_save(p_token text, p_kind text, p_product text, p_base_plan text,
  p_state text, p_expires_at timestamptz, p_acknowledged boolean, p_test boolean, p_user uuid, p_replaces text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare h text; v_user uuid;
begin
  if p_token is null or length(p_token) not between 1 and 400 then raise exception 'BAD_TOKEN'; end if;
  if p_kind is null or p_kind not in ('subscription', 'lifetime') then raise exception 'BAD_KIND'; end if;
  if p_state is null or p_state not in ('active', 'pending', 'ended', 'refunded', 'unknown') then raise exception 'BAD_STATE'; end if;
  h := encode(extensions.digest(p_token, 'sha256'), 'hex');
  insert into public.plus_purchases as p
         (token_hash, token, kind, product, base_plan, state, expires_at, acknowledged, test, user_id)
  values (h, p_token, p_kind, left(p_product, 100), left(p_base_plan, 100), p_state, p_expires_at,
          coalesce(p_acknowledged, false), coalesce(p_test, false), p_user)
  on conflict (token_hash) do update set
    kind = excluded.kind,
    product = coalesce(excluded.product, p.product),
    base_plan = coalesce(excluded.base_plan, p.base_plan),
    state = case
              when excluded.state = 'unknown' then p.state
              when p.state = 'replaced' and excluded.state <> 'refunded' then 'replaced'
              else excluded.state
            end,
    expires_at = coalesce(excluded.expires_at, p.expires_at),
    acknowledged = p.acknowledged or excluded.acknowledged,
    test = excluded.test,
    user_id = coalesce(p.user_id, excluded.user_id),
    last_checked = now()
  returning user_id into v_user;
  if p_replaces is not null and length(p_replaces) between 1 and 400 and p_replaces <> p_token then
    update public.plus_purchases set state = 'replaced', last_checked = now()
     where token_hash = encode(extensions.digest(p_replaces, 'sha256'), 'hex') and state <> 'refunded';
  end if;
  return jsonb_build_object('ok', true, 'user_id', v_user);
end $$;

-- ------------------------------------------------------------------ the account's own purchases (A13)
-- Paid-up rows only (state 'active'), lifetime first, then the latest end; subscriptions that ended more than 60 days
-- ago are left out (Google forgets them then). The Edge Function asks Google again for any row checked over a day ago.
create or replace function public.plus_account_best(p_user uuid)
  returns table (token text, kind text, product text, base_plan text, state text, expires_at timestamptz,
                 last_checked timestamptz, test boolean)
  language sql stable security definer set search_path = public as $$
  select p.token, p.kind, p.product, p.base_plan, p.state, p.expires_at, p.last_checked, p.test
    from public.plus_purchases p
   where p_user is not null and p.user_id = p_user and p.state = 'active'
     and (p.kind = 'lifetime' or p.expires_at is null or p.expires_at > now() - interval '60 days')
   order by (p.kind = 'lifetime') desc, p.expires_at desc nulls last
   limit 5;
$$;

-- ------------------------------------------------------------------ the plan clock and the free month
-- Answers the India day of the server's clock. A signed-in account keeps the EARLIEST free-month first day it ever
-- told (a reinstall cannot start a new month), never later than today (a future day becomes today).
create or replace function public.member_plan_day(p_trial_start date) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); d date := (now() at time zone 'Asia/Kolkata')::date; kept date;
begin
  if me is null or not exists (select 1 from auth.users u where u.id = me) then
    return jsonb_build_object('ok', true, 'today', d, 'trialStartedOn', null);
  end if;
  if p_trial_start is not null then
    insert into public.member_plus_trials as t (user_id, started_on) values (me, least(p_trial_start, d))
    on conflict (user_id) do update set started_on = least(t.started_on, excluded.started_on);
  end if;
  select t.started_on into kept from public.member_plus_trials t where t.user_id = me;
  return jsonb_build_object('ok', true, 'today', d, 'trialStartedOn', kept);
end $$;

-- ------------------------------------------------------------------ A14: a delete that keeps the login
-- member_account_delete (0032) and member_under18_delete (0101) are the only code that deletes from member_items,
-- and both run it for the caller's own account (auth.uid()). When the login is kept (gym member or staff), the plus
-- rows must go too. Statement level, so it also fires when the member had no backed-up items. The caller's own rows
-- go only on a DIRECT delete (trigger depth 1) that touched nobody else's items: when a sign-in is removed, its items
-- go by cascade (depth 2) and that person's plus rows go by their own cascade, never the caller's.
create or replace function public._plus_rows_go_with_copy() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); mine boolean;
begin
  mine := me is not null and pg_trigger_depth() = 1 and not exists (select 1 from gone g where g.member_id <> me);
  delete from public.plus_purchases
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_trials
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  return null;
end $$;
drop trigger if exists plus_rows_go_with_copy on public.member_items;
create trigger plus_rows_go_with_copy after delete on public.member_items
  referencing old table as gone for each statement execute function public._plus_rows_go_with_copy();

-- ------------------------------------------------------------------ who may call what
revoke all on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text)
  from public, anon, authenticated;
grant execute on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text)
  to service_role;
revoke all on function public.plus_account_best(uuid) from public, anon, authenticated;
grant execute on function public.plus_account_best(uuid) to service_role;
revoke all on function public.member_plan_day(date) from public;
grant execute on function public.member_plan_day(date) to anon, authenticated;
revoke all on function public._plus_rows_go_with_copy() from public, anon, authenticated;
