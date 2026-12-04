-- 0128 R-899 (No Gaps, Full lane; design note docs/designs/R-899.md sections 6, 9 and 12): MettleUp Plus bought on
-- iPhone with Apple. NOT APPLIED until it says so here. Re-runnable. Additive only: three new columns on
-- plus_purchases (0124); a 13-argument plus_purchase_save that also knows Apple (0124's 10-argument form now calls
-- it for Google); plus_account_best also returns the store. Google Play rows behave exactly as before.
-- Test: supabase/tests/0128_plus_purchases_apple.sql.
--
--   store      'google' (every row before this migration, and every Play row) or 'apple'.
--   store_ref  Apple's originalTransactionId: ONE row per Apple purchase, however many renewals it has. The row's
--              key (token_hash) is the SHA-256 of 'apple:' || store_ref, so a renewal or a notice updates the same row.
--              (Google tokens never contain ':', so the two kinds of key cannot meet.)
--   signed_at  when Apple signed the transaction the row was last saved from. An OLDER signed transaction (a phone
--              sending a stale copy after a refund notice) never overwrites a newer one: the refund cheat.
--   token      for Apple rows: the last signed transaction (JWS), up to 16,000 characters. Google rows stay at 400.
--   test       (0124) Apple's Sandbox (its reviewer, TestFlight): gives Plus to that account only, never money.
-- Undo: drop function public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text,text,text,timestamptz);
-- drop function public.plus_account_best(uuid); re-run 0124's plus_purchase_save and plus_account_best; alter table public.plus_purchases
-- drop column signed_at, drop column store_ref, drop column store.

set lock_timeout = '3s';

alter table public.plus_purchases add column if not exists store text not null default 'google';
alter table public.plus_purchases add column if not exists store_ref text;
alter table public.plus_purchases add column if not exists signed_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plus_purchases_store_check') then
    alter table public.plus_purchases add constraint plus_purchases_store_check check (store in ('google', 'apple'));
  end if;
end $$;
create index if not exists plus_purchases_apple_ref on public.plus_purchases(store_ref) where store = 'apple';

-- ------------------------------------------------------------------ save one purchase (the Edge Function only)
-- Google rows: exactly 0124's rules. Apple rows (p_store 'apple'): keyed by p_store_ref; the token is Apple's signed
-- transaction (at most 16,000 characters); an older p_signed_at than the kept one changes nothing but last_checked
-- (and ties the row to an account if it had none yet).
-- Two forms with the same name and NO defaults, so a call by argument names always matches exactly one: the 13-argument
-- form (both stores), and 0124's 10-argument form, kept for the function as it is deployed today (Google only).
create or replace function public.plus_purchase_save(p_token text, p_kind text, p_product text, p_base_plan text,
  p_state text, p_expires_at timestamptz, p_acknowledged boolean, p_test boolean, p_user uuid, p_replaces text,
  p_store text, p_store_ref text, p_signed_at timestamptz)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare h text; v_user uuid; v_state text; v_signed timestamptz; st text := coalesce(p_store, 'google');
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
  insert into public.plus_purchases as p
         (token_hash, token, kind, product, base_plan, state, expires_at, acknowledged, test, user_id, store, store_ref, signed_at)
  values (h, p_token, p_kind, left(p_product, 100), left(p_base_plan, 100), p_state, p_expires_at,
          coalesce(p_acknowledged, false), coalesce(p_test, false), p_user, st,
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
    signed_at = coalesce(greatest(p.signed_at, excluded.signed_at), p.signed_at, excluded.signed_at),
    last_checked = now()
  where p.store = 'google'
     or p.signed_at is null or excluded.signed_at is null or excluded.signed_at >= p.signed_at;
  -- An older Apple copy changed nothing above: still note the check and tie the row to its first account.
  update public.plus_purchases set user_id = coalesce(user_id, p_user), last_checked = now() where token_hash = h;
  select user_id, state, signed_at into v_user, v_state, v_signed from public.plus_purchases where token_hash = h;
  if st = 'google' and p_replaces is not null and length(p_replaces) between 1 and 400 and p_replaces <> p_token then
    update public.plus_purchases set state = 'replaced', last_checked = now()
     where token_hash = encode(extensions.digest(p_replaces, 'sha256'), 'hex') and state <> 'refunded';
  end if;
  -- newer = the kept row came from a LATER signed transaction than this one (its state stands, not this one's).
  return jsonb_build_object('ok', true, 'user_id', v_user, 'state', v_state,
                            'newer', st = 'apple' and p_signed_at is not null and v_signed > p_signed_at);
end $$;

create or replace function public.plus_purchase_save(p_token text, p_kind text, p_product text, p_base_plan text,
  p_state text, p_expires_at timestamptz, p_acknowledged boolean, p_test boolean, p_user uuid, p_replaces text)
  returns jsonb language sql volatile security definer set search_path = public as $$
  select public.plus_purchase_save(p_token, p_kind, p_product, p_base_plan, p_state, p_expires_at, p_acknowledged,
                                   p_test, p_user, p_replaces, 'google', null::text, null::timestamptz);
$$;

-- ------------------------------------------------------------------ the account's own purchases (A13), with the store
-- Same rows and order as 0124; also says which store sold each row (so it is re-checked there) and Apple's
-- originalTransactionId.
drop function if exists public.plus_account_best(uuid);
create or replace function public.plus_account_best(p_user uuid)
  returns table (token text, kind text, product text, base_plan text, state text, expires_at timestamptz,
                 last_checked timestamptz, test boolean, store text, store_ref text)
  language sql stable security definer set search_path = public as $$
  select p.token, p.kind, p.product, p.base_plan, p.state, p.expires_at, p.last_checked, p.test, p.store, p.store_ref
    from public.plus_purchases p
   where p_user is not null and p.user_id = p_user and p.state = 'active'
     and (p.kind = 'lifetime' or p.expires_at is null or p.expires_at > now() - interval '60 days')
   order by (p.kind = 'lifetime') desc, p.expires_at desc nulls last
   limit 5;
$$;

-- ------------------------------------------------------------------ who may call what
revoke all on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text, text, text, timestamptz)
  to service_role;
revoke all on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text)
  from public, anon, authenticated;
grant execute on function public.plus_purchase_save(text, text, text, text, text, timestamptz, boolean, boolean, uuid, text)
  to service_role;
revoke all on function public.plus_account_best(uuid) from public, anon, authenticated;
grant execute on function public.plus_account_best(uuid) to service_role;
