-- 0210 R-1312 (26 Dec 2026): the fee alert and the fee reminder count money that was paid online and has no receipt yet.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0175 and 0191; it does not need 0194 to 0209.
-- Apply it BEFORE the HQ of R-1312 is deployed: that HQ marks a payment as handed, and it goes only one time.
-- Test: supabase/tests/0210_paid_online_not_asked.sql (and 0075, 0126, 0132, 0136, 0191, security.sql).
-- Online payments are switched off, so nobody is affected on the day this file is made.
--
-- WHY: a receipt is made by the gym's own app, when it is open. Until then the gym's records do not hold the money, so the
--   alert of 9:30 and the reminder on the member's phone can count a fee that is paid.
-- WHAT:
--   1. gym_paid_waiting: one row for each fee paid online: the plan's id, the amount in paise and the time. No name, no
--      number. 90 days (keep_rules), and it goes with the gym.
--   2. _paid_waiting_p(gym, plan): the money that waits, in paise. A row counts until its receipt is in the records (also a
--      cancelled one: the desk decided), until HQ says "done", and never longer than 3 days.
--   3. hq_paid_alerts writes that row beside its alert and answers rowsFailed: the ids whose row was not written. HQ hands
--      them again. An HQ of before sends no plan id: no row, the alert as before.
--   4. hq_paid_done: HQ says which payments have their receipt.
--   5. _fee_due_members and _fee_due_on have one more line: minus the money that waits. All else is as it was.
--   6. owner_remove_test_member deletes these rows too.
-- TEXTS COPIED: hq_paid_alerts from 0075 with the _fault line of 0191; _fee_due_members from 0126; _fee_due_on from 0127;
--   owner_remove_test_member from 0175. After a second run of one of these files, run 0210 again.
-- Undo: run ONLY these four functions again from the files named above (hq_paid_alerts with its _fault line); then drop
--   function public._paid_waiting_p(uuid, text), public.hq_paid_done(jsonb); drop table public.gym_paid_waiting; delete from
--   public.keep_rules where table_name = 'gym_paid_waiting'.

set lock_timeout = '3s';

do $$
begin
  if to_regclass('public.keep_rules') is null or to_regprocedure('public._fault(text, text)') is null
     or to_regprocedure('public.hq_paid_alerts(jsonb)') is null or to_regprocedure('public._fee_due_members(uuid, date)') is null
     or to_regprocedure('public._fee_due_on(uuid, text)') is null
     or to_regprocedure('public.owner_remove_test_member(text, text, uuid, text, boolean)') is null then
    raise exception '0210 needs 0075, 0127, 0136, 0175 and 0191 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. money paid online that has no receipt yet
create table if not exists public.gym_paid_waiting (
  gym_id        uuid not null references public.gyms(gym_id) on delete cascade,
  request_id    text primary key,          -- the payment request; its receipt has requestId 'pay-<request_id>'
  membership_id text not null,             -- the plan it was paid for (crm_records, kind 'membership')
  amount_p      bigint not null check (amount_p > 0),  -- paise
  paid_at       timestamptz not null,
  done_at       timestamptz                -- HQ said: the receipt is saved
);
create index if not exists gym_paid_waiting_plan on public.gym_paid_waiting(gym_id, membership_id);
alter table public.gym_paid_waiting enable row level security;
revoke all on table public.gym_paid_waiting from public, anon, authenticated;
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_paid_waiting', 'age', 'paid_at', 90, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

-- ------------------------------------------------------------------ 2. how much waits for one plan, in paise
create or replace function public._paid_waiting_p(p_gym uuid, p_membership text) returns numeric
  language sql stable security definer set search_path = public as $$
  select coalesce(sum(w.amount_p), 0)
    from public.gym_paid_waiting w
   where w.gym_id = p_gym and w.membership_id = p_membership and w.done_at is null
     and w.paid_at > now() - interval '3 days'
     and not exists (select 1 from public.crm_records p
                      where p.gym_id = w.gym_id and p.kind = 'payment' and not p.deleted
                        and p.data->>'requestId' = 'pay-' || w.request_id)
$$;
revoke all on function public._paid_waiting_p(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. HQ hands what was paid online (0075's; new: the row)
create or replace function public.hq_paid_alerts(p_items jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare it jsonb; g uuid; app uuid; lbl text; who text; n int := 0; bad jsonb := '[]'::jsonb;
begin
  perform public._hq_guard();
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'INVALID'; end if;
  for it in select value from jsonb_array_elements(p_items) limit 100 loop
    -- 0210: the waiting money of a fee, in a block of its own: a bad row never stops the alert below, nor the other way round.
    begin
      if jsonb_typeof(it) = 'object' and coalesce(it->>'id', '') ~ '^pr_[A-Za-z0-9_-]{4,60}$' and it->>'kind' = 'fee'
         and coalesce(it->>'membershipId', '') <> '' then
        g := (it->>'gymId')::uuid;
        if exists (select 1 from public.gyms where gym_id = g) then
          insert into public.gym_paid_waiting(gym_id, request_id, membership_id, amount_p, paid_at)
            values (g, it->>'id', it->>'membershipId', (it->>'paidP')::bigint, (it->>'paidAt')::timestamptz)
            on conflict (request_id) do nothing;
        end if;
      end if;
    exception when others then
      bad := bad || to_jsonb(it->>'id');
      perform public._fault('hq_paid_alerts', sqlstate); raise warning 'waiting payment % not written: %', it->>'id', sqlerrm;
    end;
    begin
      if jsonb_typeof(it) is distinct from 'object' or coalesce(it->>'id', '') !~ '^pr_[A-Za-z0-9_-]{4,60}$' then continue; end if;
      g := (it->>'gymId')::uuid;
      if not exists (select 1 from public.gyms where gym_id = g) then continue; end if;
      app := case when coalesce(it->>'appMember', '') ~ '^[0-9a-f-]{36}$' then (it->>'appMember')::uuid end;
      lbl := left(regexp_replace(btrim(coalesce(it->>'label', '')), '\s+', ' ', 'g'), 60);
      who := public._alert_member_name(g, nullif(it->>'rosterId', ''), app);
      perform public._alert(g, 'paid_online', it->>'id', 'paid:' || (it->>'id'), 'all', false,
        case when lbl = '' then format('%s paid online. See it on Money.', who)
             else format('%s paid online for %s. See it on Money.', who, lbl) end,
        '/money');
      n := n + 1;
    exception when others then
      perform public._fault('hq_paid_alerts', sqlstate); raise warning 'paid alert % not made: %', it->>'id', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('ok', true, 'alerts', n, 'rowsFailed', bad);
end $$;
revoke all on function public.hq_paid_alerts(jsonb) from public, anon, authenticated;
grant execute on function public.hq_paid_alerts(jsonb) to service_role;

-- ------------------------------------------------------------------ 4. HQ says which payments have their receipt
-- p_ids: ["pr_...", ...]. An id with no row, or one that is done already, changes nothing. -> {ok, done}
create or replace function public.hq_paid_done(p_ids jsonb)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  perform public._hq_guard();
  if jsonb_typeof(p_ids) is distinct from 'array' then raise exception 'INVALID'; end if;
  update public.gym_paid_waiting set done_at = now()
   where done_at is null and request_id in (select x.id from jsonb_array_elements_text(p_ids) as x(id));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'done', n);
end $$;
revoke all on function public.hq_paid_done(jsonb) from public, anon, authenticated;
grant execute on function public.hq_paid_done(jsonb) to service_role;

-- ------------------------------------------------------------------ 5. who is due (0126's and 0127's; new: one line each)
create or replace function public._fee_due_members(p_gym uuid, p_day date) returns setof text
  language sql stable security definer set search_path = public as $$
  select distinct ms.data->>'memberId'
    from public.crm_records ms
    join public.crm_records mem on mem.gym_id = ms.gym_id and mem.kind = 'member' and mem.id = ms.data->>'memberId'
                               and not mem.deleted and coalesce(mem.data->>'archived', 'false') <> 'true'
   where ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
     and coalesce(ms.data->>'cancelled', 'false') <> 'true'
     and public._iso_day(ms.data->>'dueOn') is not null
     and (
       (public._iso_day(ms.data->>'dueOn') = p_day
         and coalesce(public._iso_day(ms.data->>'dueSnoozeUntil'), p_day) <= p_day)
       or (public._iso_day(ms.data->>'dueSnoozeUntil') = p_day and public._iso_day(ms.data->>'dueOn') <= p_day)
     )
     and coalesce(case when jsonb_typeof(ms.data->'priceP') = 'number' then (ms.data->>'priceP')::numeric end, 0)
       + coalesce(case when jsonb_typeof(ms.data->'joiningFeeP') = 'number' then (ms.data->>'joiningFeeP')::numeric end, 0)
       - public._paid_waiting_p(ms.gym_id, ms.id)
       - coalesce((select sum((p.data->>'amountP')::numeric) from public.crm_records p
                    where p.gym_id = ms.gym_id and p.kind = 'payment' and not p.deleted
                      and p.data->>'membershipId' = ms.id and coalesce(p.data->>'voided', 'false') <> 'true'
                      and jsonb_typeof(p.data->'amountP') = 'number'), 0) > 0
$$;
revoke all on function public._fee_due_members(uuid, date) from public, anon, authenticated;

create or replace function public._fee_due_on(p_gym uuid, p_roster text) returns text
  language sql stable security definer set search_path = public as $$
  select to_char(min(public._iso_day(ms.data->>'dueOn')), 'YYYY-MM-DD')
    from public.crm_records ms
   where p_roster is not null and ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
     and ms.data->>'memberId' = p_roster and coalesce(ms.data->>'cancelled', 'false') <> 'true'
     and public._iso_day(ms.data->>'dueOn') >= (now() at time zone 'Asia/Kolkata')::date - 30
     and coalesce(case when jsonb_typeof(ms.data->'priceP') = 'number' then (ms.data->>'priceP')::numeric end, 0)
       + coalesce(case when jsonb_typeof(ms.data->'joiningFeeP') = 'number' then (ms.data->>'joiningFeeP')::numeric end, 0)
       - public._paid_waiting_p(ms.gym_id, ms.id)
       - coalesce((select sum((p.data->>'amountP')::numeric) from public.crm_records p
                    where p.gym_id = ms.gym_id and p.kind = 'payment' and not p.deleted
                      and p.data->>'membershipId' = ms.id and coalesce(p.data->>'voided', 'false') <> 'true'
                      and jsonb_typeof(p.data->'amountP') = 'number'), 0) > 0
$$;
revoke all on function public._fee_due_on(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ 6. "Remove test member" (0175's; new: the lines marked 0210)
create or replace function public.owner_remove_test_member(p_key text, p_member text default null,
                                                           p_app_member uuid default null, p_enquiry text default null,
                                                           p_sure boolean default false)
  returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  gr public.gyms;
  l public.crm_records;     -- the list person (none for someone only in the app or only an enquiry)
  a0 public.gym_members;    -- the app member named (app member id given)
  e0 public.crm_records;    -- the enquiry named (enquiry id given)
  n text;                   -- their number, 10 digits
  shared boolean := false;  -- another person here (list or app) has the same number: never match by number
  apps uuid[];              -- their app rows: ONLY the one named or those linked to the list person, never by number
  orders uuid[];
  kinds text[]; ids text[]; enq text[]; pays text[];
  refs text[];
  v bigint;
  c_alerts int := 0;
  psecret text; code text;
  td date := (now() at time zone 'Asia/Kolkata')::date;
  due int;
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'OWNER_ONLY'; end if;
  if num_nonnulls(p_member, p_app_member, p_enquiry) <> 1 then raise exception 'INVALID'; end if;
  select * into gr from public.gyms where gym_id = g for update;
  if gr.status = 'suspended' then raise exception 'SUSPENDED'; end if;
  if not coalesce(gr.owner_test_gym, false) then raise exception 'NOT_TEST_GYM'; end if;

  -- Who: a list id, an app member id or an enquiry id. An app member or enquiry that points at a list person removes
  -- that whole list person.
  if p_member is not null then
    select * into l from public.crm_records where gym_id = g and kind = 'member' and id = p_member and not deleted;
    if l.id is null then raise exception 'NOT_FOUND'; end if;
  elsif p_app_member is not null then
    select * into a0 from public.gym_members where gym_id = g and member_id = p_app_member;
    if a0.member_id is null then raise exception 'NOT_FOUND'; end if;
    if a0.roster_id is not null then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = a0.roster_id and not deleted;
    end if;
  else
    select * into e0 from public.crm_records where gym_id = g and kind = 'enquiry' and id = p_enquiry and not deleted;
    if e0.id is null then raise exception 'NOT_FOUND'; end if;
    if coalesce(e0.data->>'memberId', '') <> '' then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = e0.data->>'memberId' and not deleted;
    end if;
  end if;

  -- 0134: their app rows are ONLY the one named and those remembered for the list person (roster id, its app user id,
  -- a phone link the desk APPROVED: 0175, a waiting or declined one may be another member who typed this number at the
  -- poster). Never by number: two accounts can share one number, and a number typed at join proves nothing (0121).
  select coalesce(array_agg(m.member_id), '{}') into apps
    from public.gym_members m
   where m.gym_id = g
     and (m.member_id = a0.member_id
          or (l.id is not null and (m.roster_id = l.id
                                    or m.member_id::text = l.data->>'appUserId'
                                    or exists (select 1 from public.gym_phone_links pl
                                                where pl.gym_id = g and pl.app_member = m.member_id and pl.roster_id = l.id
                                                  and pl.status = 'approved'))));

  -- 0175: anybody who is not proven a test person goes only with p_sure (the owner typed REMOVE). Nothing is deleted yet.
  if not coalesce(p_sure, false) and public._test_person(g, l.id, apps, e0.id) is distinct from 'test' then
    raise exception 'NEEDS_SURE';
  end if;

  -- Their number: the list entry's; else the named app row's ONLY when proven (WhatsApp / phone account); else the
  -- enquiry's. It is used only when nobody else here has it: no other list person, and no app row outside theirs.
  n := public._norm_phone(coalesce(l.data->>'phone',
                                   case when a0.phone_checked_at is not null then a0.checkin_phone end,
                                   e0.data->>'phone'));
  if n is not null then
    select exists (select 1 from public.crm_records r
                    where r.gym_id = g and r.kind = 'member' and not r.deleted
                      and r.id is distinct from l.id and public._norm_phone(r.data->>'phone') = n)
        or exists (select 1 from public.gym_members m
                    where m.gym_id = g and not (m.member_id = any(apps))
                      and (public._norm_phone(m.checkin_phone) = n or public._norm_phone(m.phone) = n))
      into shared;
  end if;

  -- Their records: the list entry and everything with its memberId; the enquiry named; and, when nobody else here has
  -- the number, every enquiry of that number not turned into someone else.
  -- 0175: and their own "Ask the desk to add me" requests (0167), unless joined to another list person.
  select coalesce(array_agg(r.kind), '{}'), coalesce(array_agg(r.id), '{}'),
         coalesce(array_agg(r.id) filter (where r.kind = 'enquiry'), '{}'),
         coalesce(array_agg(r.id) filter (where r.kind = 'payment'), '{}')
    into kinds, ids, enq, pays
    from public.crm_records r
   where r.gym_id = g and not r.deleted
     and ((l.id is not null and ((r.kind = 'member' and r.id = l.id) or r.data->>'memberId' = l.id))
          or (e0.id is not null and r.kind = 'enquiry' and r.id = e0.id)
          or (r.kind = 'enquiry' and jsonb_typeof(r.data->'deskAsk') = 'object'
              and r.data->'deskAsk'->>'appMember' = any(apps::text[])
              and coalesce(r.data->>'memberId', '') in ('', coalesce(l.id, '')))
          or (n is not null and not shared and r.kind = 'enquiry'
              and coalesce(r.data->>'memberId', '') in ('', coalesce(l.id, ''))
              and public._norm_phone(r.data->>'phone') = n));

  select coalesce(array_agg(o.order_id), '{}') into orders from public.shop_orders o where o.gym_id = g and o.member_id = any(apps);

  -- Every id a gym alert about them can carry (0075 and later: member, list entry, enquiry, payment, order, thread,
  -- question, plan or report request, phone link). Collected before the rows go.
  refs := ids
    || array(select x::text from unnest(apps) x)
    || array(select x::text from unnest(orders) x)
    || array(select t.thread_id::text from public.gym_talk_threads t where t.gym_id = g and (t.member_id = any(apps) or t.roster_id = l.id))
    || array(select q.question_id::text from public.trainer_questions q where q.gym_id = g and (q.member_id = any(apps) or q.roster_id = l.id))
    || array(select pr.request_id::text from public.gym_plan_requests pr where pr.gym_id = g and (pr.app_member = any(apps) or pr.roster_id = l.id))
    || array(select rr.request_id::text from public.gym_report_requests rr where rr.gym_id = g and (rr.app_member = any(apps) or rr.roster_id = l.id))
    || array(select pl.link_id::text from public.gym_phone_links pl where pl.gym_id = g and (pl.app_member = any(apps) or pl.roster_id = l.id));

  if cardinality(ids) = 0 and cardinality(apps) = 0 then raise exception 'NOT_FOUND'; end if;

  -- 1. The records: scrubbed tombstones at one new version. The plan gate (0062) does not stop a test gym removing its
  --    own test data, so this one write passes it (forgeai.hq, as HQ's own writes do); a SUSPENDED gym was refused above.
  v := gr.crm_version;
  if cardinality(ids) > 0 then
    v := coalesce(gr.crm_version, 0) + 1;
    perform set_config('forgeai.hq', 'on', true);
    update public.crm_records r
       set deleted = true, data = '{"removedTestMember": true}'::jsonb, version = v, updated_at = now()
      from unnest(kinds, ids) as t(k, i)
     where r.gym_id = g and r.kind = t.k and r.id = t.i;
    perform set_config('forgeai.hq', 'off', true);
    update public.gyms set crm_version = v where gym_id = g;
  end if;

  -- 2. Alerts about them (after the tombstones: the enquiry trigger of 0098 marks its alerts handled first).
  delete from public.gym_alerts where gym_id = g and kind <> 'fee_due' and ref_id = any(refs);
  get diagnostics c_alerts = row_count;

  -- 3. Everything else of theirs at this gym.
  delete from public.shop_orders where gym_id = g and order_id = any(orders);
  delete from public.offer_members where gym_id = g and (roster_id = l.id or member_id = any(apps));
  delete from public.offer_log where gym_id = g and roster_id = l.id;
  delete from public.gym_report_requests where gym_id = g and (roster_id = l.id or app_member = any(apps));
  delete from public.gym_friend_referrals where gym_id = g and enquiry_id = any(enq);
  delete from public.gym_trainer_members where gym_id = g and roster_id = l.id;
  delete from public.gym_pt_bookings where gym_id = g and roster_id = l.id;
  delete from public.gym_member_photos where gym_id = g and member_id = l.id;
  delete from public.gym_plan_requests where gym_id = g and (roster_id = l.id or app_member = any(apps));
  delete from public.trainer_questions where gym_id = g and (roster_id = l.id or member_id = any(apps));
  delete from public.gym_progress_summaries where gym_id = g and (roster_id = l.id or member_id = any(apps));
  delete from public.gym_talk_threads where gym_id = g and (roster_id = l.id or member_id = any(apps));
  delete from public.gym_challenge_hits h using public.gym_challenges c
   where c.id = h.challenge_id and c.gym_id = g and h.member_id = any(apps);
  delete from public.gym_self_joins where gym_id = g and (enquiry_id = any(enq) or (n is not null and not shared and phone = n));
  delete from public.gym_page_asks where gym_id = g and n is not null and not shared and phone = n;
  delete from public.gym_page_chats where gym_id = g and enquiry_id = any(enq);
  delete from public.entry_machine_punches where gym_id = g and member_id = l.id;
  delete from public.entry_machine_members where gym_id = g and member_id = l.id;
  delete from public.gym_phone_links where gym_id = g and (roster_id = l.id or app_member = any(apps));
  delete from public.gym_members where gym_id = g and member_id = any(apps);
  delete from public.receipt_history where gym_id = g and receipt_id = any(pays);

  -- 4. G2 A6 (0134: only when the number is not shared): the "A gym added you" checks of the number's phone account(s) (0100), so the next test run is not TOO_MANY.
  if n is not null and not shared then
    select s.secret into psecret from public.phone_code_settings s where s.id;
    if psecret is not null then
      code := substr(encode(hmac('account:' || n, psecret, 'sha256'), 'hex'), 1, 40);
      delete from public.phone_gym_checks c
       using auth.users au
       where c.user_id = au.id and au.raw_app_meta_data->>'via' = 'phone'
         and (au.email = 'm-' || code || '@phone.mettleup.fit'
              or au.email ~ ('^m-' || code || '-[0-9]+@phone\.mettleup\.fit$'));
    end if;
  end if;

  -- 0210: what they paid online and has no receipt yet (before step 5, which counts the fees again).
  delete from public.gym_paid_waiting where gym_id = g and membership_id = any(ids);

  -- 5. G2 B: today's count-only fee-due alert says the new count (or goes).
  select count(*) into due from public._fee_due_members(g, td);
  if due = 0 then
    delete from public.gym_alerts where gym_id = g and kind = 'fee_due' and ref_id = to_char(td, 'YYYY-MM-DD');
  else
    update public.gym_alerts
       set line = case when due = 1 then '1 member has a fee due today.' else due || ' members have fees due today.' end
     where gym_id = g and kind = 'fee_due' and ref_id = to_char(td, 'YYYY-MM-DD');
  end if;

  -- 6. Remembered, so nothing brings them back (G2 A2), and the panel Worker can clear their payment rows (G2 A5).
  insert into public.removed_test_records(gym_id, kind, id)
    select g, t.k, t.i from unnest(kinds, ids) as t(k, i)
    union all select g, 'app_member', x::text from unnest(apps) x
    union all select g, 'order', x::text from unnest(orders) x
  on conflict do nothing;

  -- 7. One audit row: who, which list id, counts. Never a name or number of the person removed.
  insert into public.hq_audit(actor, action, gym_id, gym_name, detail)
  values (left(coalesce(st.name, 'Owner (old owner key)'), 200), 'remove_test_member', g, gr.name,
          jsonb_build_object('listId', l.id, 'appLinks', cardinality(apps), 'records', cardinality(ids),
                             'alerts', c_alerts, 'orders', cardinality(orders)));

  return jsonb_build_object('ok', true, 'version', v,
    'removed', jsonb_build_object('appLinks', cardinality(apps), 'records', cardinality(ids), 'alerts', c_alerts,
                                  'orders', cardinality(orders)));
end $$;
revoke all on function public.owner_remove_test_member(text, text, uuid, text, boolean) from public;
grant execute on function public.owner_remove_test_member(text, text, uuid, text, boolean) to anon, authenticated;

reset lock_timeout;
notify pgrst, 'reload schema';
