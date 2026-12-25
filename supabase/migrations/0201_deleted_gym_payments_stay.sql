-- 0201 R-1254 (24 Dec 2026): a deleted gym's payments to MettleUp stay for tax.
-- Plan: openspec/changes/web-rows-go-with-the-gym.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable, additive only. Apply after 0192.
-- Test: supabase/tests/0201_deleted_gym_payments_stay.sql.
--
-- WHY: the privacy notice keeps payments to MettleUp "as long as tax law requires". They live in tables that go with the gym.
--
-- WHAT:
--   1. hq_deleted_gym_payments: HQ's own record. The gym's name, what was bought, the amount, the date, the reference and the
--      receipt. Never the payer's name field; a note that HQ typed is kept as it is. Only the server key of HQ reaches it. The name starts with hq_, so
--      the proof inside hq_delete_gym ("no gym table holds a row") passes over it, as for HQ's other records.
--   2. hq_delete_gym: the text of 0027 with the lines marked 0201. They fill that table before the delete, in the same
--      transaction: a delete that is refused or undone keeps nothing. The answer also has gymId and paymentsKept.
--      It has a fourth value, p_keep_payments. The HQ Worker always sends it, so a database without 0201 answers "no such
--      function" and nothing is deleted. A Worker of before sends three values and still works.
--
-- After a second run of 0027, run 0201 again: 0027 makes the three-value form anew.
-- For the tax adviser: select * from public.hq_deleted_gym_payments order by coalesce(reported_at, paid_at);
-- Undo: drop function public.hq_delete_gym(text, uuid, text, boolean); then hq_delete_gym of 0027 with its rights. The
--   table and its keep_rules row stay (tax records); 0136's test needs that row as long as the table is there.

set lock_timeout = '3s';

do $$
begin
  if to_regclass('public.gym_payment_ledger') is null or to_regclass('public.gym_receipts') is null
     or to_regclass('public.keep_rules') is null or to_regclass('public.mettleup_payments') is null or to_regclass('public.gym_ai_credit_ledger') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'gym_checkouts' and column_name = 'checked_how') then
    raise exception '0201 needs 0060, 0063, 0064, 0071 and 0136 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the kept payments
create table if not exists public.hq_deleted_gym_payments (
  entry_id     bigint generated always as identity primary key,
  gym_id       uuid not null,              -- no foreign key: the record outlives the gym
  gym_name     text not null,
  kind         text not null check (kind in ('plan', 'ai_credits', 'plan_by_hand')),
  state        text not null,              -- paid | pending | mismatch | failed | refunded | applied_by_hand | set
  plan         text,
  billing      text,
  credits      int,                        -- ai_credits: how many
  amount_paise int,                        -- ai_credits: null, the price stands in the note
  currency     text not null default 'INR',
  method       text,                       -- upi | bank | online; null = not known
  source       text,                       -- manual | the payment company
  reference    text,                       -- the UPI, bank or company reference
  receipt_no   text,
  receipt      jsonb,                      -- the receipt as it was given (0063)
  note         text,                       -- HQ's own words, as they are: a credit pack, a check, a plan set by hand
  reported_at  timestamptz,                -- the day the owner said he paid
  paid_at      timestamptz,                -- the day it counted: HQ's yes, or the payment company's answer
  kept_at      timestamptz not null default now()
);
create index if not exists hq_deleted_gym_payments_gym on public.hq_deleted_gym_payments(gym_id);
alter table public.hq_deleted_gym_payments enable row level security;
revoke all on public.hq_deleted_gym_payments from public, anon, authenticated;

-- 0136: each table says how long it lives. No machine deletes these rows.
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('hq_deleted_gym_payments', 'config', null, null, null, $n$payments to MettleUp: as long as tax law requires$n$)
  on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
    keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- ------------------------------------------------------------------ 2. hq_delete_gym (0027's, with the lines marked 0201)
-- The three-value form goes: two forms at the same time would make a call with three values ambiguous.
drop function if exists public.hq_delete_gym(text, uuid, text);
create or replace function public.hq_delete_gym(p_actor text, p_request uuid, p_typed_code text, p_keep_payments boolean default true)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  r public.hq_delete_requests; g public.gyms; a text := public._hq_actor(p_actor); files jsonb; t record; n bigint; tables int := 0;
  kept jsonb;  -- 0201
begin
  perform public._hq_guard();
  select * into r from public.hq_delete_requests where request_id = p_request for update;
  if r.request_id is null then raise exception 'GONE'; end if;
  if r.kind <> 'gym' then raise exception 'INVALID'; end if;
  if r.done_at is not null or r.cancelled_at is not null then raise exception 'CLOSED'; end if;
  if r.called_at is null then raise exception 'NOT_CALLED'; end if;
  if r.reminded_at is null then raise exception 'NOT_REMINDED'; end if;
  select * into g from public.gyms where gym_id = r.gym_id for update;
  if g.gym_id is null then raise exception 'GONE'; end if;
  if upper(btrim(coalesce(p_typed_code, ''))) <> upper(g.join_code) then raise exception 'WRONG_CODE'; end if;

  select coalesce(jsonb_agg(distinct jsonb_build_object('bucket', m[1], 'path', m[2])), '[]'::jsonb) into files
    from (select regexp_match(u, '/storage/v1/object/public/(gym-logos|product-photos)/([0-9a-f]{48}/[A-Za-z0-9._-]{1,80})$') m
            from (select g.brand_logo_url u
                  union all select image_url from public.shop_products where gym_id = g.gym_id) x
           where u is not null) y
   where m is not null;
  -- Only exact files (never a folder), and never one another gym still shows: the picture buckets'
  -- folders are upload tickets, not gym ids, so a link copied into another gym keeps its file.
  select coalesce(jsonb_agg(f), '[]'::jsonb) into files
    from jsonb_array_elements(files) f
   where not exists (select 1 from public.shop_products p
                      where p.gym_id <> g.gym_id
                        and right(p.image_url, length('/storage/v1/object/public/' || (f->>'bucket') || '/' || (f->>'path')))
                            = '/storage/v1/object/public/' || (f->>'bucket') || '/' || (f->>'path'))
     and not exists (select 1 from public.gyms o
                      where o.gym_id <> g.gym_id
                        and right(o.brand_logo_url, length('/storage/v1/object/public/' || (f->>'bucket') || '/' || (f->>'path')))
                            = '/storage/v1/object/public/' || (f->>'bucket') || '/' || (f->>'path'));

  -- 0201: the caller must know this version: an older database has no such value, so nothing is deleted there.
  if p_keep_payments is not true then raise exception 'INVALID'; end if;
  -- 0201: the gym's payments to MettleUp stay for tax. This stands before the delete, in the same transaction.
  insert into public.hq_deleted_gym_payments(gym_id, gym_name, kind, state, plan, billing, credits, amount_paise, currency,
      method, source, reference, receipt_no, receipt, note, reported_at, paid_at)
    -- each payment that became a plan, with its receipt
    select g.gym_id, g.name, 'plan', 'paid', l.plan, l.billing, null::int, l.amount_paise, 'INR',
           coalesce(sent.method, case when l.source <> 'manual' then 'online' end), l.source, l.reference,
           rc.receipt_no, rc.details, null::text, sent.reported_at, l.applied_at
      from public.gym_payment_ledger l
      left join public.gym_receipts rc on rc.ledger_id = l.ledger_id
      left join lateral (select mp.method, mp.reported_at from public.mettleup_payments mp
                          where mp.ledger_id = l.ledger_id order by mp.reported_at limit 1) sent on true
     where l.gym_id = g.gym_id
    union all
    -- what an owner sent and HQ did not answer yet: the money may be in the bank
    select g.gym_id, g.name, 'plan', mp.status, mp.plan, mp.billing, null, mp.amount_paise, 'INR',
           mp.method, 'manual', mp.reference, null, null, null, mp.reported_at, null
      from public.mettleup_payments mp
     where mp.gym_id = g.gym_id and mp.ledger_id is null and mp.status <> 'rejected'
    union all
    -- an online payment that arrived and did not become a plan by itself (given back, or added by hand), with HQ's note
    select g.gym_id, g.name, 'plan', coalesce(co.checked_how, co.status), co.plan, co.billing, null,
           coalesce(co.paid_amount_paise, co.amount_paise), coalesce(co.paid_currency, co.currency),
           'online', co.provider, co.payment_id, null, null, co.checked_note, null, coalesce(co.paid_at, co.created_at)
      from public.gym_checkouts co
     where co.gym_id = g.gym_id and co.payment_id is not null and co.ledger_id is null
    union all
    -- a pack of AI credits: its price stands only in the note that HQ wrote
    select g.gym_id, g.name, 'ai_credits', 'paid', null, null, cl.delta, null, 'INR',
           null, 'manual', null, null, null, cl.note, null, cl.created_at
      from public.gym_ai_credit_ledger cl
     where cl.gym_id = g.gym_id and cl.reason = 'purchase'
    union all
    -- a plan that HQ set by hand: no amount, but the reason can name a payment (hq_audit itself is kept 2 years)
    select g.gym_id, g.name, 'plan_by_hand', 'set', au.detail->'to'->>'plan', au.detail->'to'->>'billing', null, null, 'INR',
           null, 'manual', null, null, null, au.reason, null, au.at
      from public.hq_audit au
     where au.gym_id = g.gym_id and au.action = 'set_plan';
  select jsonb_build_object(
           'paid', count(*) filter (where k.state in ('paid', 'applied_by_hand')),
           'notChecked', count(*) filter (where k.state not in ('paid', 'applied_by_hand', 'refunded')),
           'givenBack', count(*) filter (where k.state = 'refunded')) into kept
    from public.hq_deleted_gym_payments k where k.gym_id = g.gym_id and k.kind <> 'plan_by_hand';

  perform set_config('forgeai.hq', 'on', true);
  -- 0021's private creator address: its cascade is deferred to the commit, so it goes first.
  delete from public.gym_creator_ips where gym_id = g.gym_id;
  delete from public.gyms where gym_id = g.gym_id;
  -- Proof: no gym table holds a row for that gym id. HQ's own records (the audit log, requests,
  -- support-access list, access log) keep the id on purpose: they are ForgeAI's legal records.
  for t in select c.table_name from information_schema.columns c
            join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
           where c.table_schema = 'public' and c.column_name = 'gym_id' and tb.table_type = 'BASE TABLE'
             and c.table_name not like 'hq\_%' and c.table_name <> 'gym_access_log' loop
    execute format('select count(*) from public.%I where gym_id = $1', t.table_name) into n using g.gym_id;
    tables := tables + 1;
    if n > 0 then raise exception 'STILL_ROWS % in %', n, t.table_name; end if;
  end loop;
  perform set_config('forgeai.hq', 'off', true);
  -- 0028's access log keeps the gym's sign-in times (ForgeAI's own security record), but not who or
  -- on which device: those were the gym's staff.
  update public.gym_access_log set person = null, device = null where gym_id = g.gym_id;
  update public.hq_delete_requests set done_at = now(), done_by = a where request_id = p_request;
  -- The gym row is gone, so its name is written in by hand (_hq_log looks it up from gyms).
  insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail, ip)
    values (a, 'delete_gym', g.gym_id, g.name, 'delete request ' || p_request::text,
            jsonb_build_object('joinCode', g.join_code, 'tablesChecked', tables, 'files', jsonb_array_length(files)),
            public._hq_ip());
  return jsonb_build_object('deleted', true, 'gymName', g.name, 'joinCode', g.join_code, 'tablesChecked', tables, 'files', files)
         || jsonb_build_object('gymId', g.gym_id, 'paymentsKept', kept);  -- 0201
end $$;

revoke all on function public.hq_delete_gym(text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.hq_delete_gym(text, uuid, text, boolean) to service_role;

notify pgrst, 'reload schema';
