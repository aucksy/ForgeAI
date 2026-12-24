-- 0177 F484 / R-1181: the real receipt on WhatsApp, by one private link (owner's yes to the plan, Dec 2026).
-- Plan: openspec/changes/receipt-link-on-whatsapp (design.md D1 to D3, D13; specs/receipt-link/spec.md).
-- NOT APPLIED LIVE until the owner says yes (a live server change). CI only until then. Re-runnable. It only adds.
-- Apply after 0136 (keep_rules) and 0147 (whose ticket pattern it copies). It goes live BEFORE the panel deploy.
-- Test: supabase/tests/0177_receipt_links.sql (CI runs it after every migration; pasted into the SQL Editor it always
-- ends in an error and so changes nothing).
--
-- NEW
--   receipt_links            one row per link: the SHA-256 of its secret, the gym, the payment, and the SHA-256 of the
--                            secret with the member's number. No secret, name, number or amount is ever kept, so a lost
--                            link cannot be read back. RLS on, no grants. Deleted after 90 days by the nightly
--                            keep-rules job (0136), and with the gym.
--   owner_receipt_link(key, payment, phone) -> {ok, ticket, endsOn} | {error: NOT_SAVED | CANCELLED | NO_MEMBER |
--                            PHONE_CHANGED | TOO_MANY}; raises BAD_KEY. The desk makes a link: any live key of the gym
--                            (_owner_gym, as crm_pull, which gives the same rows). `phone` is the number the message
--                            goes to: when it is not the member's own number now, there is no link. 1000 links a day a gym.
--   receipt_link_open(ticket) -> {ok, receipt} | {error: ENDED}
--                            The page (app.mettleup.fit/r) asks, through the panel's Worker. No key: the secret has 192
--                            random bits. ENDED is the one answer to every refusal, so nobody can tell a wrong link from
--                            an ended one. It answers one receipt, only the fields listed in the design (D3), as they are now.
-- Undo (the links already sent then stop): delete from public.keep_rules where table_name = 'receipt_links';
--   drop function public.owner_receipt_link(text, text, text); drop function public.receipt_link_open(text);
--   drop table public.receipt_links; notify pgrst, 'reload schema';
-- Way back that keeps the links already sent: drop only owner_receipt_link; every desk is back on the text message.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ table (RLS on, no grants)
create table if not exists public.receipt_links (
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  gym_id      uuid not null references public.gyms(gym_id) on delete cascade,
  payment_id  text not null,
  phone_hash  text not null check (phone_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now()
);
create index if not exists receipt_links_gym on public.receipt_links(gym_id, created_at desc);
alter table public.receipt_links enable row level security;
revoke all on public.receipt_links from public, anon, authenticated;

-- ------------------------------------------------------------------ the desk makes a link
-- The form of a number is the same here and in receipt_link_open: an Indian mobile as its 10 digits, any other number as
-- its digits. So the same number typed in another way does not end a link.
create or replace function public.owner_receipt_link(p_key text, p_payment text, p_phone text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  g uuid := public._owner_gym(p_key);
  pay jsonb; mem jsonb; ph text; sent_to text; t text; n int;
begin
  select r.data into pay from public.crm_records r
   where r.gym_id = g and r.kind = 'payment' and r.id = p_payment and not r.deleted;
  if pay is null then return jsonb_build_object('error', 'NOT_SAVED'); end if;
  if pay->>'voided' = 'true' then return jsonb_build_object('error', 'CANCELLED'); end if;

  select r.data into mem from public.crm_records r
   where r.gym_id = g and r.kind = 'member' and r.id = pay->>'memberId' and not r.deleted;
  ph := coalesce(public._norm_phone(mem->>'phone'), regexp_replace(mem->>'phone', '\D', '', 'g'), '');
  if ph = '' then return jsonb_build_object('error', 'NO_MEMBER'); end if;
  sent_to := coalesce(public._norm_phone(p_phone), regexp_replace(p_phone, '\D', '', 'g'), '');
  if sent_to <> ph then return jsonb_build_object('error', 'PHONE_CHANGED'); end if;

  select count(*) into n from public.receipt_links l where l.gym_id = g and l.created_at > now() - interval '1 day';
  if n >= 1000 then return jsonb_build_object('error', 'TOO_MANY'); end if;

  t := encode(gen_random_bytes(24), 'hex');
  insert into public.receipt_links(ticket_hash, gym_id, payment_id, phone_hash)
    values (encode(digest(t, 'sha256'), 'hex'), g, p_payment, encode(digest(t || ':' || ph, 'sha256'), 'hex'));
  return jsonb_build_object('ok', true, 'ticket', t, 'endsOn', to_char(public._ist_today() + 89, 'YYYY-MM-DD'));
end $$;

-- ------------------------------------------------------------------ the page asks
-- Every field is named here one by one: a new field of a record never reaches the page by itself. Never sent: any id,
-- voidReason, upiTo, discountReason, soldBy*, collectedBy, the raw notes, the join code, other payments one by one.
create or replace function public.receipt_link_open(p_ticket text)
  returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  ended constant jsonb := jsonb_build_object('error', 'ENDED');
  today date := public._ist_today();
  l public.receipt_links; gy public.gyms; gd jsonb; brand jsonb;
  pay jsonb; mem jsonb; pl jsonb; ph text; last_day date;
  other_p numeric := 0; due_p numeric := 0; ext jsonb; gym_out jsonb; plan_out jsonb;
begin
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{48}$' then return ended; end if;
  select * into l from public.receipt_links k where k.ticket_hash = encode(digest(p_ticket, 'sha256'), 'hex');
  if l.ticket_hash is null then return ended; end if;
  last_day := (l.created_at at time zone 'Asia/Kolkata')::date + 89;
  if today > last_day then return ended; end if;

  select r.data into pay from public.crm_records r
   where r.gym_id = l.gym_id and r.kind = 'payment' and r.id = l.payment_id and not r.deleted;
  if pay is null then return ended; end if;
  select r.data into mem from public.crm_records r
   where r.gym_id = l.gym_id and r.kind = 'member' and r.id = pay->>'memberId' and not r.deleted;
  ph := coalesce(public._norm_phone(mem->>'phone'), regexp_replace(mem->>'phone', '\D', '', 'g'), '');
  if ph = '' then return ended; end if;
  if l.phone_hash is distinct from encode(digest(p_ticket || ':' || ph, 'sha256'), 'hex') then return ended; end if;

  select * into gy from public.gyms x where x.gym_id = l.gym_id;
  gd := public._gym_details(l.gym_id);
  brand := public._brand_json(gy);

  select r.data into pl from public.crm_records r
   where r.gym_id = l.gym_id and r.kind = 'membership' and r.id = pay->>'membershipId' and not r.deleted;
  if pl is not null then
    -- What counts on this plan from its other receipts, and what is due on it now.
    select coalesce(sum(case when jsonb_typeof(r.data->'amountP') = 'number' then (r.data->>'amountP')::numeric else 0 end), 0)
      into other_p from public.crm_records r
     where r.gym_id = l.gym_id and r.kind = 'payment' and not r.deleted and r.id <> l.payment_id
       and r.data->>'membershipId' = pay->>'membershipId' and (r.data->>'voided') is distinct from 'true';
    due_p := (case when jsonb_typeof(pl->'priceP') = 'number' then (pl->>'priceP')::numeric else 0 end)
           + (case when jsonb_typeof(pl->'joiningFeeP') = 'number' then (pl->>'joiningFeeP')::numeric else 0 end)
           - (case when jsonb_typeof(pay->'amountP') = 'number' then (pay->>'amountP')::numeric else 0 end)
           - other_p;
    -- The free days, written again from their parts: the reason keeps only the panel's own first word ("Reward - Rahul
    -- joined" -> "Reward"); any other text is the desk's ("dengue fever") and becomes "extra days". Every other line of the notes is the staff's and stays out.
    select coalesce(jsonb_agg(q.line order by q.n), '[]'::jsonb) into ext
      from (select u.n,
                   case when m.e is not null
                          then '+' || m.e[1] || ' days (' || case when split_part(m.e[2], ' - ', 1) in ('Freeze', 'Gift', 'Reward')
                                 then split_part(m.e[2], ' - ', 1) else 'extra days' end || '): ' || m.e[3] || ' -> ' || m.e[4]
                        when btrim(u.txt, E' \t\r') ~ '^Reward taken back: [0-9]{4}-[0-9]{2}-[0-9]{2} -> [0-9]{4}-[0-9]{2}-[0-9]{2}$'
                          then btrim(u.txt, E' \t\r') end as line
              from unnest(string_to_array(coalesce(pl->>'notes', ''), E'\n')) with ordinality as u(txt, n)
              cross join lateral (select regexp_match(btrim(u.txt, E' \t\r'),
                '^\+([0-9]+) days \((.*)\): ([0-9]{4}-[0-9]{2}-[0-9]{2}) -> ([0-9]{4}-[0-9]{2}-[0-9]{2})$') as e) m) q
     where q.line is not null;
    plan_out := jsonb_build_object(
      'planName', pl->'planName', 'priceP', pl->'priceP', 'joiningFeeP', pl->'joiningFeeP',
      -- An import's list price is only the first price its sheet had for that name: no discount was given.
      'listPriceP', case when coalesce(pl->>'importId', '') <> '' then pl->'priceP' else pl->'listPriceP' end,
      'startsOn', pl->'startsOn', 'endsOn', pl->'endsOn', 'cancelled', coalesce(pl->>'cancelled', '') = 'true',
      'ptSessions', pl->'ptSessions', 'trainer', pl->'trainer', 'dueOn', pl->'dueOn', 'extensionLines', ext);
  end if;

  gym_out := jsonb_build_object(
    'name', coalesce(nullif(btrim(gd->>'name'), ''), gy.name), 'address', gd->'address', 'phone', gd->'phone',
    'logoUrl', brand->'logoUrl', 'bg', brand->'bg');
  -- The GST number of today only for a payment that never recorded one (the paper's own rule, receiptDoc.ts).
  if not (pay ? 'gstinAtSale') then gym_out := gym_out || jsonb_build_object('gstin', gd->'gstin'); end if;
  -- The UPI ID only while there is something to pay on this plan.
  if pl is not null and due_p > 0 and (pl->>'cancelled') is distinct from 'true' and (pay->>'voided') is distinct from 'true'
     and btrim(coalesce(gd->>'upiId', '')) <> '' then
    gym_out := gym_out || jsonb_build_object('upiId', btrim(gd->>'upiId'));
  end if;

  return jsonb_build_object('ok', true, 'receipt', jsonb_build_object(
    'today', to_char(today, 'YYYY-MM-DD'), 'endsOn', to_char(last_day, 'YYYY-MM-DD'), 'otherPaidP', other_p,
    'gym', gym_out,
    'member', jsonb_build_object('fullName', mem->'fullName', 'phone', mem->'phone'),
    'payment', jsonb_build_object(
      'receiptNo', pay->'receiptNo', 'amountP', pay->'amountP', 'method', pay->'method', 'paidOn', pay->'paidOn',
      'reference', pay->'reference', 'note', pay->'note', 'voided', coalesce(pay->>'voided', '') = 'true',
      'collectedByName', pay->'collectedByName')
      || case when pay ? 'gstinAtSale' then jsonb_build_object('gstinAtSale', pay->'gstinAtSale') else '{}'::jsonb end,
    'plan', plan_out));
end $$;

-- ------------------------------------------------------------------ how long it is kept (0136)
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('receipt_links', 'age', 'created_at', 90, null, $n$A receipt your gym sent you on WhatsApp: a scrambled copy of the link's secret: 90 days$n$)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- ------------------------------------------------------------------ who may call
revoke all on function public.owner_receipt_link(text, text, text) from public;
revoke all on function public.receipt_link_open(text) from public;
grant execute on function public.owner_receipt_link(text, text, text) to anon, authenticated;
grant execute on function public.receipt_link_open(text) to anon, authenticated;

notify pgrst, 'reload schema';
