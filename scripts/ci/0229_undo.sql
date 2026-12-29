-- Way back of 0229_plus_buyers.sql. First put the older function plus-check back, then run this file in one go.
begin;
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
  return null;
end $$;

drop function public.plus_purchase_save(text,text,text,text,text,timestamptz,boolean,boolean,uuid,text,text,text,timestamptz,uuid,uuid,timestamptz);
drop function public.plus_check_start(uuid);
drop function public.plus_account_waits(uuid);
drop table public.plus_buyers;
alter table public.plus_purchases drop column moved_at;
delete from public.keep_rules where table_name = 'plus_buyers';
commit;
