-- 0132 R-915 "Remove test member" (owner, 5 Dec 2026: "I want to remove them completely"; board approved 5 Dec ~18:05 IST:
-- "Yes, I am good with remove test member design"). APPLIED LIVE 5 Dec 2026 ~19:50 IST (owner yes 'A'), recorded as 20261205150000.
-- Re-runnable. Apply after 0126 (fee_due alerts), 0120 (gyms.is_test and its mettleup.gym_mark switch), 0111 / 0058
-- (entry machines), 0100 (phone_gym_checks), 0075 / 0098 (gym alerts) and 0017 / 0024 (crm_push).
-- Test: supabase/tests/0132_remove_test_member.sql (CI runs it after every migration). Design: docs/designs/R-915.md.
-- Undo: drop function public.owner_remove_test_member(text, text, uuid, text); drop function public.owner_test_gym_status(text);
--       drop function public.owner_test_removed_ids(text); drop trigger crm_records_removed_guard on public.crm_records;
--       drop function public._crm_removed_guard(); drop trigger gyms_owner_test_guard on public.gyms;
--       drop function public._gyms_owner_test_guard(); drop table public.removed_test_records;
--       alter table public.gyms drop column owner_test_gym.
--
-- WHAT: the owner of a TEST gym removes one person completely, so the new-member journey can be tried again from a clean
-- start. Everything about that person at that gym goes: list entry, memberships, payments and receipts, visits,
-- enquiries, the app link (and its 16 cascade children), shop orders (stock is NOT put back: test data), offers, reports,
-- photos, trainer links, PT bookings, questions, messages, challenge scores, online-join requests, page questions and
-- chats, door machine numbers and punches, phone links, receipt history and every gym alert about them.
--   - crm_records become SCRUBBED TOMBSTONES (G2 A1): deleted = true, data = {"removedTestMember": true} (no name,
--     number or money left), one new version, so every panel drops them on its next pull. Every other row is deleted.
--   - Each removed (kind, id) is remembered in removed_test_records; a trigger on crm_records then refuses, with
--     MEMBER_REMOVED, any save that is not a delete for a removed id or for a record whose memberId is a removed list id
--     (G2 A2: another desk's queued sale, payment or check-in can never bring the person back). The same number joining
--     again gets new ids and is a brand-new member.
--   - Repeat tests (G2 A6): the person's phone account's "A gym added you" checks (6 a day, 0100) are deleted. The gym
--     search limit (0068 member_find_tries) is per one-use proof, so the next proof starts at 0: nothing to reset.
--   - Today's count-only fee-due bell alert (0126) is recounted (G2 B).
--
-- RECEIPTS AND THE "NEVER DELETE" RULE: crm_push (0017) never lets anything typed in by hand be deleted, and receipts are
-- money records. Deleting receipts here is allowed ONLY because the gym is the owner's TEST gym (gyms.owner_test_gym,
-- checked below on every call). On a test gym a removed receipt's number may be used again by a later receipt: that is
-- acceptable there. Real gyms can never remove a receipt, so their duplicate-number check (0041) is unchanged.
--
-- THE MARK: gyms.owner_test_gym, "a gym the owner keeps for trying the product". NOT gyms.is_test (0120): the night job
-- hq_purge_qa_gyms DELETES every is_test gym over a day old. Nothing deletes or hides an owner_test_gym gym. It is set
-- only by a migration (or MettleUp in the SQL Editor with mettleup.gym_mark = 'on'); a plain update or insert that turns
-- it on is refused (GYM_MARK); turning it off always works. This file marks Crispy Curves only, pinned by its gym id,
-- never by name, and never the client's gym (join code DAB8DE).
--
-- CALLS (each checks the key first; the front desk and trainers are never the owner):
--   owner_test_gym_status(key) -> boolean: true only for the owner (owner session or old owner key) of a test gym.
--   owner_remove_test_member(key, list id | app member id | enquiry id) ->
--     {ok, version, removed: {appLinks, records, alerts, orders}}
--     raises BAD_KEY | OWNER_ONLY | INVALID (not exactly one id) | SUSPENDED | NOT_TEST_GYM | NOT_FOUND.
--   owner_test_removed_ids(key) -> {ok, gymId, ids}: the ids removed at this test gym in the last 30 days, for the panel
--     Worker to delete the same person's online-payment rows (deploy/panel/removeTestMember.js). Owner of a test gym only.
--
-- FAMILY GUARD: a NEW table that keeps a row per member (by app member id, list id, number or enquiry id) must be added
-- to owner_remove_test_member below AND to supabase/tests/0132_remove_test_member.sql (check 1e).

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the mark
alter table public.gyms add column if not exists owner_test_gym boolean not null default false;

create or replace function public._gyms_owner_test_guard() returns trigger
  language plpgsql set search_path = public as $$
declare allowed boolean := coalesce(current_setting('mettleup.gym_mark', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    if new.owner_test_gym and not allowed then raise exception 'GYM_MARK'; end if;
  elsif new.owner_test_gym and not old.owner_test_gym and not allowed then
    raise exception 'GYM_MARK';
  end if;
  return new;
end $$;
revoke all on function public._gyms_owner_test_guard() from public, anon, authenticated;

drop trigger if exists gyms_owner_test_guard on public.gyms;
create trigger gyms_owner_test_guard before insert or update of owner_test_gym on public.gyms
  for each row execute function public._gyms_owner_test_guard();

-- Crispy Curves (the owner's test gym, owner 5 Dec 2026: "only Crispy Curves"), by id. Not found: nothing is marked.
do $$
declare n int;
begin
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set owner_test_gym = true
   where gym_id = '7990a942-57f3-4154-bbaf-935bab0aa342'
     and coalesce(join_code, '') <> 'DAB8DE'
     and not owner_test_gym;
  get diagnostics n = row_count;
  perform set_config('mettleup.gym_mark', 'off', true);
  if n = 0 and not exists (select 1 from public.gyms where gym_id = '7990a942-57f3-4154-bbaf-935bab0aa342' and owner_test_gym) then
    raise notice '0132: Crispy Curves (gym 7990a942-57f3-4154-bbaf-935bab0aa342) is not in this database; no gym marked.';
  end if;
end $$;

-- ------------------------------------------------------------------ G2 A2: removed ids never come back
create table if not exists public.removed_test_records (
  gym_id     uuid not null references public.gyms(gym_id) on delete cascade,
  kind       text not null check (length(kind) between 1 and 20),
  id         text not null check (length(id) between 1 and 64),
  removed_at timestamptz not null default now(),
  primary key (gym_id, kind, id)
);
create index if not exists removed_test_records_id on public.removed_test_records(gym_id, id);
alter table public.removed_test_records enable row level security;
revoke all on public.removed_test_records from public, anon, authenticated;

create or replace function public._crm_removed_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.deleted then return new; end if;
  -- Real gyms never have a row here: one index probe and out.
  if not exists (select 1 from public.removed_test_records x where x.gym_id = new.gym_id) then return new; end if;
  if exists (select 1 from public.removed_test_records x
              where x.gym_id = new.gym_id
                and ((x.kind = new.kind and x.id = new.id)
                     or (x.kind = 'member' and x.id = new.data->>'memberId'))) then
    raise exception 'MEMBER_REMOVED';
  end if;
  return new;
end $$;
revoke all on function public._crm_removed_guard() from public, anon, authenticated;

drop trigger if exists crm_records_removed_guard on public.crm_records;
create trigger crm_records_removed_guard before insert or update on public.crm_records
  for each row execute function public._crm_removed_guard();

-- The receipt check (0021/0041 _receipt_ok) runs inside crm_push BEFORE the row is written, so a waiting payment for a
-- removed person met "WRONG_PLAN" (their membership is gone) and sat on the desk as a refused receipt. The check is
-- kept as it is under a new name and called after one question first: is this payment, or its member, removed?
-- Then the desk gets MEMBER_REMOVED and drops it (data/cloud.ts). Re-runnable: renamed only once.
do $$
begin
  if to_regprocedure('public._receipt_ok_0041(uuid,text,jsonb,boolean)') is null then
    alter function public._receipt_ok(uuid, text, jsonb, boolean) rename to _receipt_ok_0041;
  end if;
end $$;

create or replace function public._receipt_ok(p_gym uuid, p_id text, p_new jsonb, p_is_staff boolean)
  returns void language plpgsql stable set search_path = public as $$
begin
  if exists (select 1 from public.removed_test_records r
              where r.gym_id = p_gym and (r.id = p_id or r.id = coalesce(p_new->>'memberId', ''))) then
    raise exception 'MEMBER_REMOVED';
  end if;
  perform public._receipt_ok_0041(p_gym, p_id, p_new, p_is_staff);
end $$;
revoke all on function public._receipt_ok(uuid, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public._receipt_ok_0041(uuid, text, jsonb, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------------ the button's question
create or replace function public.owner_test_gym_status(p_key text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key);
begin
  if st.staff_id is not null and st.role <> 'owner' then return false; end if;
  return coalesce((select x.owner_test_gym from public.gyms x where x.gym_id = g), false);
end $$;

-- ------------------------------------------------------------------ the remove
create or replace function public.owner_remove_test_member(p_key text, p_member text default null,
                                                           p_app_member uuid default null, p_enquiry text default null)
  returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  gr public.gyms;
  l public.crm_records;     -- the list person (none for someone only in the app or only an enquiry)
  a0 public.gym_members;    -- the app member named (app member id given)
  e0 public.crm_records;    -- the enquiry named (enquiry id given)
  n text;                   -- their number, 10 digits
  shared boolean := false;  -- another person on the list has the same number: never match by number
  apps uuid[];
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

  n := public._norm_phone(coalesce(l.data->>'phone', a0.checkin_phone, e0.data->>'phone'));
  if n is not null then
    select exists (select 1 from public.crm_records r
                    where r.gym_id = g and r.kind = 'member' and not r.deleted
                      and r.id is distinct from l.id and public._norm_phone(r.data->>'phone') = n) into shared;
  end if;

  -- Their app rows: the one named; those remembered for the list person (or its app user id, or a phone link); and, only
  -- when nobody else on the list has the number, rows of that number not remembered for anyone else.
  select coalesce(array_agg(m.member_id), '{}') into apps
    from public.gym_members m
   where m.gym_id = g
     and (m.member_id = a0.member_id
          or (l.id is not null and (m.roster_id = l.id
                                    or m.member_id::text = l.data->>'appUserId'
                                    or exists (select 1 from public.gym_phone_links pl
                                                where pl.gym_id = g and pl.app_member = m.member_id and pl.roster_id = l.id)))
          or (n is not null and not shared and (m.roster_id is null or m.roster_id = l.id)
              and (public._norm_phone(m.checkin_phone) = n or public._norm_phone(m.phone) = n)));

  -- Their records: the list entry and everything with its memberId; the enquiry named; and, when nobody else on the list
  -- has the number, every enquiry of that number not turned into someone else.
  select coalesce(array_agg(r.kind), '{}'), coalesce(array_agg(r.id), '{}'),
         coalesce(array_agg(r.id) filter (where r.kind = 'enquiry'), '{}'),
         coalesce(array_agg(r.id) filter (where r.kind = 'payment'), '{}')
    into kinds, ids, enq, pays
    from public.crm_records r
   where r.gym_id = g and not r.deleted
     and ((l.id is not null and ((r.kind = 'member' and r.id = l.id) or r.data->>'memberId' = l.id))
          or (e0.id is not null and r.kind = 'enquiry' and r.id = e0.id)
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

  -- 4. G2 A6: the "A gym added you" checks of the number's phone account(s) (0100), so the next test run is not TOO_MANY.
  if n is not null then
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

-- ------------------------------------------------------------------ for the panel Worker (G2 A5)
create or replace function public.owner_test_removed_ids(p_key text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key);
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'OWNER_ONLY'; end if;
  if not coalesce((select x.owner_test_gym from public.gyms x where x.gym_id = g), false) then raise exception 'NOT_TEST_GYM'; end if;
  return jsonb_build_object('ok', true, 'gymId', g::text,
    'ids', coalesce((select jsonb_agg(distinct r.id) from public.removed_test_records r
                      where r.gym_id = g and r.removed_at > now() - interval '30 days'), '[]'::jsonb));
end $$;

revoke all on function public.owner_test_gym_status(text) from public;
revoke all on function public.owner_remove_test_member(text, text, uuid, text) from public;
revoke all on function public.owner_test_removed_ids(text) from public;
grant execute on function public.owner_test_gym_status(text) to anon, authenticated;
grant execute on function public.owner_remove_test_member(text, text, uuid, text) to anon, authenticated;
grant execute on function public.owner_test_removed_ids(text) to anon, authenticated;

notify pgrst, 'reload schema';
