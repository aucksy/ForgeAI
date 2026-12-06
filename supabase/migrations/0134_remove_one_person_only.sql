-- 0134 R-915 fix (6 Dec 2026, code review): "Remove test member" must remove ONE person, never another.
-- APPLIED LIVE 6 Dec 2026 (owner: "Yes apply the database fix"), main chat via Supabase SQL editor; checked by obj_description.
-- Re-runnable. Apply after 0132. Test: supabase/tests/0132_remove_test_member.sql section 9 (and every earlier check).
-- Design: docs/designs/R-915.md section 15. Undo: re-run 0132's owner_remove_test_member.
--
-- SEEN: on a test gym two app accounts on one phone number, neither on the list; removing one removed both, and the
-- pop-up named only one. CAUSE: 0132 asked "is this number someone else's?" of the LIST only, then took app rows,
-- enquiries, online-join requests and page questions by number. Siblings fixed here (design note S1-S5):
--   S1 two app-only accounts on one number; S2 a list person with no app and app rows on the number; S3 a list person
--   with a linked app and another app row on the number; S4 a number only typed at join counted as identity (0121);
--   S5 enquiries, online-join requests, page questions and the "A gym added you" reset taken by a shared number.
-- FIX: app rows are taken only by id or by their link to the list person, never by number. The number is used for
-- enquiries / online-join requests / page questions / the reset only when nobody else here has it (no other list
-- person and no other app row), and an app row's number only when proven. Everything else is 0132 unchanged.

set lock_timeout = '3s';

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
  -- a phone link). Never by number: two accounts can share one number, and a number typed at join proves nothing (0121).
  select coalesce(array_agg(m.member_id), '{}') into apps
    from public.gym_members m
   where m.gym_id = g
     and (m.member_id = a0.member_id
          or (l.id is not null and (m.roster_id = l.id
                                    or m.member_id::text = l.data->>'appUserId'
                                    or exists (select 1 from public.gym_phone_links pl
                                                where pl.gym_id = g and pl.app_member = m.member_id and pl.roster_id = l.id))));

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

comment on function public.owner_remove_test_member(text, text, uuid, text) is
  'R-915 0134: removes one person on an owner test gym; app rows by id or list link only, never by a phone number.';
revoke all on function public.owner_remove_test_member(text, text, uuid, text) from public;
grant execute on function public.owner_remove_test_member(text, text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
