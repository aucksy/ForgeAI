-- NOT APPLIED. Needs the owner's yes before it goes live (R-870, openspec/changes/plus-buying-safe). Re-runnable. Apply after
-- 0124 (plus_purchases), 0128 (Apple) and 0228 (member_plus_life, _plus_rows_go_with_copy), and BEFORE the function plus-check
-- that uses it. Additive: one new table, one new column (plus_purchases.moved_at) and three new functions. Three present functions are replaced: the 13- and the
-- 10-argument plus_purchase_save (they now call the 16-argument form) and _plus_rows_go_with_copy (0228's body, one delete more).
-- NEVER run 0228 or its undo after this file: the delete of plus_buyers would be gone again.
-- Test: supabase/tests/0229_plus_buyers.sql (CI runs it after every migration; pasted into the SQL Editor it always ends in an
-- error and so changes nothing).
-- Undo: run _plus_rows_go_with_copy from 0228 and both forms of plus_purchase_save from 0128 again; drop function
-- public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text,text,text,timestamptz,uuid,uuid,timestamptz);
-- drop function public.plus_check_start(uuid); drop function public.plus_account_waits(uuid); drop table public.plus_buyers;
-- alter table public.plus_purchases drop column moved_at;
-- delete from public.keep_rules where table_name = 'plus_buyers'. (Put the older function plus-check back first.)
--
-- Plus goes to the account that paid. The server gives each account a random code; the app hands it to the store with a
-- purchase, and the store sends it back in its answers.
--
-- plus_buyers: one row for each account that asked: its code, and how often it asked in this clock hour.
--   plus_check_start(account or null)  service role only  ->  {allowed, tag}; at most 60 checks in one clock hour.
--   plus_account_waits(account)        service role only  ->  true while a payment of this account waits (at most 4 days).
-- plus_purchases.moved_at: set by the MettleUp team when it moves a purchase to another account by hand (design D4).
--
-- Whose purchase it is, in this order (design D3):
--   1. the account already on the row;  2. the account of the purchase's own code (p_buyer_tag);  3. the account that owns
--   the purchase it replaces (p_replaces);  4. the account of the code of the plan before (p_old_tag);  5. the account that asks.
--   One exception to 1, only for Apple, which keeps one number when somebody subscribes again: when the kept row is over and a
--   later signed, active transaction comes. Bought after the kept row was signed = a person paid again: the row goes to the
--   account of that transaction's code, or to the account that asks. Else Apple renewed it, gave extra days or took a refund
--   back: nobody paid anew, so the account that asks gets nothing and a row that was moved by hand stays.
-- Apple's word about an older month (its refund, or a phone's copy that says "ended") never closes the plan that runs now.
-- A notice (nobody asks) with the code of a deleted account saves nothing: a deleted account stays deleted.

set lock_timeout = '3s';

do $$ begin
  if to_regclass('public.member_plus_life') is null then raise exception 'RUN 0228 FIRST'; end if;
end $$;

create table if not exists public.plus_buyers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tag     uuid not null default gen_random_uuid() unique,
  hour    timestamptz not null default date_trunc('hour', now()),
  asked   integer not null default 1
);
alter table public.plus_buyers enable row level security;
revoke all on public.plus_buyers from public, anon, authenticated;

alter table public.plus_purchases add column if not exists moved_at timestamptz;

create or replace function public.plus_check_start(p_user uuid) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare v_tag uuid; v_asked integer;
begin
  if p_user is null then return jsonb_build_object('allowed', true, 'tag', null); end if;
  insert into public.plus_buyers as b (user_id) values (p_user)
  on conflict (user_id) do update set
    asked = case when b.hour = date_trunc('hour', now()) then least(b.asked, 60) + 1 else 1 end,
    hour = date_trunc('hour', now())
  returning b.tag, b.asked into v_tag, v_asked;
  return jsonb_build_object('allowed', v_asked <= 60, 'tag', v_tag);
end $$;

-- Google gives a slow payment up to 3 days, then says it was cancelled; a day more for a late notice.
create or replace function public.plus_account_waits(p_user uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plus_purchases p
                  where p_user is not null and p.user_id = p_user and p.state = 'pending'
                    and p.first_seen > now() - interval '4 days');
$$;

-- ------------------------------------------------------------------ save one purchase (the Edge Function only)
-- 0128's rules, and: who paid (above), and a purchase that is not paid (yet) never closes the one it would replace.
-- Three forms with the same name and NO defaults, so a call by argument names always matches exactly one.
create or replace function public.plus_purchase_save(p_token text, p_kind text, p_product text, p_base_plan text,
  p_state text, p_expires_at timestamptz, p_acknowledged boolean, p_test boolean, p_user uuid, p_replaces text,
  p_store text, p_store_ref text, p_signed_at timestamptz, p_buyer_tag uuid, p_old_tag uuid, p_bought_at timestamptz)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare h text; h_old text; v_user uuid; v_state text; v_signed timestamptz; st text := coalesce(p_store, 'google');
        v_buyer uuid; v_owner uuid; v_paid uuid; v_until timestamptz; kept public.plus_purchases;
begin
  if st not in ('google', 'apple') then raise exception 'BAD_STORE'; end if;
  if st = 'google' then
    if p_token is null or length(p_token) not between 1 and 400 then raise exception 'BAD_TOKEN'; end if;
  else
    if p_token is null or length(p_token) not between 1 and 16000 then raise exception 'BAD_TOKEN'; end if;
    if p_store_ref is null or p_store_ref !~ '^[0-9]{1,40}$' then raise exception 'BAD_REF'; end if;
  end if;
  if p_kind is null or p_kind not in ('subscription', 'lifetime') then raise exception 'BAD_KIND'; end if;
  if p_state is null or p_state not in ('active', 'pending', 'ended', 'refunded', 'unknown') then raise exception 'BAD_STATE'; end if;
  h := case when st = 'apple' then encode(extensions.digest('apple:' || p_store_ref, 'sha256'), 'hex')
            else encode(extensions.digest(p_token, 'sha256'), 'hex') end;
  if st = 'google' and p_replaces is not null and length(p_replaces) between 1 and 400 and p_replaces <> p_token then
    h_old := encode(extensions.digest(p_replaces, 'sha256'), 'hex');
  end if;

  select b.user_id into v_buyer from public.plus_buyers b where b.tag = p_buyer_tag;
  v_owner := coalesce(v_buyer,
                      (select o.user_id from public.plus_purchases o where o.token_hash = h_old),
                      (select b.user_id from public.plus_buyers b where b.tag = p_old_tag),
                      p_user);

  select * into kept from public.plus_purchases p where p.token_hash = h for update;
  if not found then
    if p_user is null and v_owner is null and p_buyer_tag is not null then
      return jsonb_build_object('ok', true, 'user_id', null, 'state', p_state, 'newer', false);
    end if;
  -- A refund of an older month, or a copy that does not know Apple's extra days (its end is before the kept end): the kept
  -- row stands. "Ended" counts again when the kept end is past.
  elsif st = 'apple' and p_kind = 'subscription' and kept.state = 'active' and p_expires_at < kept.expires_at
     and (p_state = 'refunded' or (p_state = 'ended' and kept.expires_at > now())) then
    update public.plus_purchases set user_id = coalesce(user_id, v_owner), last_checked = now() where token_hash = h
      returning user_id into v_user;
    return jsonb_build_object('ok', true, 'user_id', v_user, 'state', kept.state, 'newer', true, 'runs', kept.expires_at > now());
  -- Apple keeps one number for good. A plan that was over and is paid again belongs to the account that pays now.
  -- p_bought_at = the moment a person bought (null = Apple renewed it by itself). Apple sends the first month again, signed
  -- later, for extra days or a refund that was taken back: bought BEFORE the kept row was signed = nobody paid anew.
  elsif st = 'apple' and p_state = 'active' and kept.user_id is not null
     and p_signed_at is not null and (kept.signed_at is null or p_signed_at > kept.signed_at)
     and (kept.state in ('ended', 'refunded') or kept.expires_at <= now()) then
    v_paid := case when p_bought_at > coalesce(kept.signed_at, kept.first_seen) then coalesce(v_buyer, p_user)
                   when kept.moved_at is not null then kept.user_id
                   else coalesce(v_buyer, kept.user_id) end;
    -- Bought, and nobody knows by whom (Apple's notice came first, with no code): the next account that asks gets it.
    if v_paid is distinct from kept.user_id then
      update public.plus_purchases set user_id = v_paid, moved_at = null where token_hash = h;
    end if;
  end if;

  insert into public.plus_purchases as p
         (token_hash, token, kind, product, base_plan, state, expires_at, acknowledged, test, user_id, store, store_ref, signed_at)
  values (h, p_token, p_kind, left(p_product, 100), left(p_base_plan, 100), p_state, p_expires_at,
          coalesce(p_acknowledged, false), coalesce(p_test, false), v_owner, st,
          case when st = 'apple' then p_store_ref end, case when st = 'apple' then p_signed_at end)
  on conflict (token_hash) do update set
    token = excluded.token,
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
    -- The refund of a month that is over never makes a payment that was signed before it look old.
    signed_at = case when excluded.state = 'refunded' and excluded.kind = 'subscription' and excluded.expires_at <= now() and p.signed_at is not null
                     then p.signed_at
                     else coalesce(greatest(p.signed_at, excluded.signed_at), p.signed_at, excluded.signed_at) end,
    last_checked = now()
  where p.store = 'google'
     or p.signed_at is null or excluded.signed_at is null or excluded.signed_at >= p.signed_at;
  -- An older Apple copy changed nothing above: still note the check and tie the row to its account if it had none.
  update public.plus_purchases set user_id = coalesce(user_id, v_owner), last_checked = now() where token_hash = h;
  select user_id, state, signed_at, expires_at into v_user, v_state, v_signed, v_until from public.plus_purchases where token_hash = h;
  -- Only a paid purchase closes the one it replaces: a change of plan that waits or was cancelled leaves the old plan alone.
  if h_old is not null and p_state = 'active' then
    update public.plus_purchases set state = 'replaced', last_checked = now()
     where token_hash = h_old and state <> 'refunded';
  end if;
  -- newer = the kept row came from a LATER signed transaction than this one (its state stands, not this one's).
  -- runs = the kept row opens Plus now.
  return jsonb_build_object('ok', true, 'user_id', v_user, 'state', v_state,
                            'runs', v_state = 'active' and (p_kind = 'lifetime' or coalesce(v_until > now(), false)),
                            'newer', st = 'apple' and p_signed_at is not null and v_signed > p_signed_at);
end $$;

create or replace function public.plus_purchase_save(p_token text, p_kind text, p_product text, p_base_plan text,
  p_state text, p_expires_at timestamptz, p_acknowledged boolean, p_test boolean, p_user uuid, p_replaces text,
  p_store text, p_store_ref text, p_signed_at timestamptz)
  returns jsonb language sql volatile security definer set search_path = public as $$
  select public.plus_purchase_save(p_token, p_kind, p_product, p_base_plan, p_state, p_expires_at, p_acknowledged,
                                   p_test, p_user, p_replaces, p_store, p_store_ref, p_signed_at, null::uuid, null::uuid, null::timestamptz);
$$;

create or replace function public.plus_purchase_save(p_token text, p_kind text, p_product text, p_base_plan text,
  p_state text, p_expires_at timestamptz, p_acknowledged boolean, p_test boolean, p_user uuid, p_replaces text)
  returns jsonb language sql volatile security definer set search_path = public as $$
  select public.plus_purchase_save(p_token, p_kind, p_product, p_base_plan, p_state, p_expires_at, p_acknowledged,
                                   p_test, p_user, p_replaces, 'google', null::text, null::timestamptz, null::uuid, null::uuid, null::timestamptz);
$$;

-- "Delete my account" that keeps the sign-in (0228's body, one delete more).
create or replace function public._plus_rows_go_with_copy() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); mine boolean;
begin
  mine := me is not null and pg_trigger_depth() = 1 and not exists (select 1 from gone g where g.member_id <> me);
  delete from public.plus_purchases
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_trials
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_life
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.plus_buyers
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  return null;
end $$;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('plus_buyers', 'linked', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, notice_line = excluded.notice_line;

revoke all on function public.plus_check_start(uuid) from public, anon, authenticated;
grant execute on function public.plus_check_start(uuid) to service_role;
revoke all on function public.plus_account_waits(uuid) from public, anon, authenticated;
grant execute on function public.plus_account_waits(uuid) to service_role;
revoke all on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text, text, text, timestamptz, uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text, text, text, timestamptz, uuid, uuid, timestamptz)
  to service_role;
revoke all on function public._plus_rows_go_with_copy() from public, anon, authenticated;

notify pgrst, 'reload schema';
