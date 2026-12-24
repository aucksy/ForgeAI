-- 0175 join-answer-fixes, group A (openspec/changes/join-answer-fixes/design.md D3, D4, D7, D8).
-- Owner yes needed: NOT APPLIED LIVE. CI only until the owner's yes naming it (a live server change). Re-runnable.
-- Apply after 0134, 0167, 0171 and 0173 (all live).
-- Tests: supabase/tests/0132_remove_test_member.sql (section 10), 0165_start_test_member_fresh.sql (c22 to c30),
-- 0167_desk_ask.sql, 0175_account_state.sql, 0136_keep_rules.sql, 0173_gym_day_limits.sql, security.sql; for F482
-- 0075_gym_alerts.sql (the speed of every alert kind), 0076_panel_web_push.sql (part 14), 0151_reinstall_joins_up.sql.
--
-- WHAT:
--   F476 "Remove test member" and "Start as a new member" also take the person's "Ask the desk to add me" request and
--     its alert. Before, the request of a person who was only in the app stayed on Today.
--   F476 a lock for real members, checked before anything is deleted (_test_person). The owner's test numbers are the
--     codes in phone_code_settings.owner_test_codes (0171).
--       Every known number is a test number: both buttons work as before.
--       Any other number: "Start as a new member" is refused, always (NOT_TEST_PERSON); "Remove test member" needs
--         p_sure (NEEDS_SURE).
--       No number at all: both need p_sure (NEEDS_SURE).
--     Both functions get a 5th value, p_sure (default false). A panel page from before this file still works: its call
--     without p_sure reaches the same function. The 4-value forms are dropped first, so a call is never unclear.
--   F474 test_account_resets: which MettleUp accounts "Start as a new member" deleted, and when (1 year, no name, number
--     or e-mail). member_account_state: an app whose sign-in is lost asks if its account is here, reset or gone.
--   F479 member_ask_desk: the two alert texts say who asks, for what, and what the desk can do.
--   F482 "X joined your gym in the MettleUp app" goes to the phones at once (40 to 110 seconds after the join), not in the
--     next day's summary, and says if the number is on the member list. The words follow the number (2 triggers), but
--     never send a second alert. More than 3 at one time: one push with the count. After 10 in an hour: one round each
--     10 minutes. Nothing goes when the person left, or asked the desk or stood at the poster after the join. Rows made
--     before this file (urgent = false) go in their summary as before.
--
-- Undo of F482: drop trigger gym_members_joined_words on public.gym_members; drop trigger
--   member_pending_phones_joined_words on public.member_pending_phones; then run again ONLY the function
--   _alert_member_joined of 0075, and ONLY the functions hq_panel_push_instant and hq_panel_digest_claim of 0098 (never
--   the whole files: later files replaced their other functions); then drop function public._alert_joined_on_member(),
--   public._alert_joined_on_pending(), public._alert_joined_words(uuid), public._alert_joined_line(text, boolean),
--   public._alert_joined_hold(uuid), public._alert_joined_wanted(public.gym_alerts).
-- Undo of the rest: drop function public.owner_remove_test_member(text, text, uuid, text, boolean);
--   drop function public.owner_start_test_member_fresh(text, text, uuid, text, boolean); then re-run 0134, and ONLY the
--   function owner_start_test_member_fresh of 0171 with its two grant lines, ONLY _test_account_reset of 0165, and ONLY
--   member_ask_desk of 0167 followed by 0173 (its limit of 100). Then drop function public._test_person(uuid, text,
--   uuid[], text), public.member_account_state(uuid); drop table public.test_account_resets; delete from
--   public.keep_rules where table_name = 'test_account_resets'.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ F474: the accounts reset by their test gym
-- No key to auth.users: the id belongs to an account that is deleted.
create table if not exists public.test_account_resets (
  user_id uuid primary key,
  at      timestamptz not null default now()
);
alter table public.test_account_resets enable row level security;
revoke all on table public.test_account_resets from public, anon, authenticated;
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('test_account_resets', 'age', 'at', 365, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

-- For an app that cannot sign in: is the account with this (random) id here, reset by its test gym, or gone? One word,
-- and for a reset its time in milliseconds. Nothing else about anybody.
create or replace function public.member_account_state(p_user uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from auth.users u where u.id = p_user) then jsonb_build_object('state', 'here')
    else coalesce((select jsonb_build_object('state', 'reset', 'at', floor(extract(epoch from r.at) * 1000)::bigint)
                     from public.test_account_resets r where r.user_id = p_user),
                  jsonb_build_object('state', 'gone')) end
$$;
revoke all on function public.member_account_state(uuid) from public, anon, authenticated;
grant execute on function public.member_account_state(uuid) to anon, authenticated;

-- 0165's, copied; added: the row in test_account_resets.
create or replace function public._test_account_reset(p_uid uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare
  -- Build (CI 49992301087, test c19): 0124's Plus clean-up fires at trigger depth 1 for the auth.users cascade too
  -- (foreign-key cascades fire their AFTER triggers when the outer statement ends). With an empty account it would
  -- take the signed-in caller's own Plus rows. Nobody is signed in while the test account goes; then it is put back.
  c_sub text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  c_all text := coalesce(current_setting('request.jwt.claims', true), '');
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  perform public.member_copy_trash_purge(now());
  insert into public.member_copy_trash (member_id, who, kind, item_id, v, data, edited_at, trashed_at)
  select m.member_id, (select public._copy_trash_who(au.email) from auth.users au where au.id = p_uid),
         m.kind, m.item_id, m.v, m.data, m.edited_at, now()
    from public.member_items m
   where m.member_id = p_uid and m.data is not null
  on conflict do nothing;
  perform set_config('mettleup.copy_trash_keep', '1', true);
  -- Only when there are rows: an empty delete would let 0124's Plus clean-up take a signed-in caller's own Plus rows.
  if exists (select 1 from public.member_items where member_id = p_uid) then
    delete from public.member_items where member_id = p_uid;
  end if;
  delete from public.member_summary where member_id = p_uid;
  delete from public.phone_gym_checks where user_id = p_uid;
  delete from public.profiles where id = p_uid;
  delete from auth.users where id = p_uid;
  -- 0175: so the phone that still holds this account learns that it was reset (member_account_state).
  insert into public.test_account_resets(user_id) values (p_uid)
  on conflict (user_id) do update set at = now();
  perform set_config('mettleup.copy_trash_keep', '', true);
  perform set_config('request.jwt.claim.sub', c_sub, true);
  perform set_config('request.jwt.claims', c_all, true);
end $$;
revoke all on function public._test_account_reset(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ F476: is this one of the owner's test people?
-- p_list: their list id; p_apps: their app rows; p_enquiry: the enquiry named (each may be null).
--   'test'   at least one number is known, and EVERY known number is one of the owner's test numbers (0171).
--   'other'  at least one known number is not: also when it cannot be read as an Indian mobile, when the list of test
--            numbers is empty, and when there is no secret. Possibly a real member.
--   'none'   no number is known.
-- Known numbers (more than the removal deletes, on purpose): on the list record, and on any list record that remembers
-- one of their app rows (appMemberId or appUserId: the desk added them by hand); on their app rows, proven or only
-- typed; waiting after "not on the list" (0147); typed at the check-in poster (0048, unless the desk said no); on the
-- enquiry named, on enquiries of the list person and on their own desk requests (0167), also one that was joined to a
-- list person. A phone sign-in account linked to an app row (0151) holds the same code in its e-mail: a code that is
-- not a test number means 'other' too.
create or replace function public._test_person(p_gym uuid, p_list text, p_apps uuid[], p_enquiry text) returns text
  language plpgsql stable security definer set search_path = public as $$
declare
  k text;
  codes text[];
  n_all int;
  n_other int;
begin
  select s.secret, s.owner_test_codes into k, codes from public.phone_code_settings s where s.id;
  codes := coalesce(codes, '{}');
  -- coalesce(..., false): a null anywhere (no secret, a number we cannot read, a null in the list) is never a match.
  select count(*),
         count(*) filter (where not coalesce(
           substr(encode(extensions.hmac('account:' || public._norm_phone(x.raw), k, 'sha256'), 'hex'), 1, 40) = any(codes), false))
    into n_all, n_other
    from (
      select r.data->>'phone' as raw from public.crm_records r
       where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
         and (r.id = p_list or r.data->>'appMemberId' = any(p_apps::text[]) or r.data->>'appUserId' = any(p_apps::text[]))
      union all
      select m.checkin_phone from public.gym_members m where m.gym_id = p_gym and m.member_id = any(p_apps)
      union all
      select m.phone from public.gym_members m where m.gym_id = p_gym and m.member_id = any(p_apps)
      union all
      select w.phone from public.member_pending_phones w where w.member_id = any(p_apps)
      union all
      select pl.phone from public.gym_phone_links pl
       where pl.gym_id = p_gym and pl.app_member = any(p_apps) and pl.status <> 'declined'
      union all
      select r.data->>'phone' from public.crm_records r
       where r.gym_id = p_gym and r.kind = 'enquiry' and not r.deleted
         and (r.id = p_enquiry
              or r.data->>'memberId' = p_list
              or (jsonb_typeof(r.data->'deskAsk') = 'object'
                  and r.data->'deskAsk'->>'appMember' = any(p_apps::text[])))
    ) x
   where x.raw ~ '[[:digit:]]';
  if n_other > 0 then return 'other'; end if;
  if exists (select 1 from public.gym_member_signins s join auth.users au on au.id = s.user_id
              where s.member_id = any(p_apps)
                and au.email ~ '^m-[0-9a-f]{40}(-[0-9]+)?@phone\.mettleup\.fit$'
                and not coalesce(substr(au.email, 3, 40) = any(codes), false)) then
    return 'other';
  end if;
  if n_all > 0 then return 'test'; end if;
  return 'none';
end $$;
revoke all on function public._test_person(uuid, text, uuid[], text) from public, anon, authenticated;

-- ------------------------------------------------------------------ F476: "Remove test member"
-- 0134's, copied; added: p_sure and the lock, and the person's own desk requests in the list of records.
drop function if exists public.owner_remove_test_member(text, text, uuid, text);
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

comment on function public.owner_remove_test_member(text, text, uuid, text, boolean) is
  'R-915 0134: removes one person on an owner test gym; app rows by id or list link only, never by a phone number. 0175: their desk request too, and p_sure for a possible real member.';
revoke all on function public.owner_remove_test_member(text, text, uuid, text, boolean) from public;
grant execute on function public.owner_remove_test_member(text, text, uuid, text, boolean) to anon, authenticated;

-- ------------------------------------------------------------------ F476: "Start as a new member"
-- 0171's, copied; added: p_sure and the lock, and p_sure in its own call of owner_remove_test_member.
drop function if exists public.owner_start_test_member_fresh(text, text, uuid, text);
create or replace function public.owner_start_test_member_fresh(p_key text, p_member text default null,
                                                                p_app_member uuid default null, p_enquiry text default null,
                                                                p_sure boolean default false)
  returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  gr public.gyms;
  l public.crm_records;
  a0 public.gym_members;
  e0 public.crm_records;
  target text := coalesce(p_member, p_app_member::text, p_enquiry);
  apps uuid[];
  nums text[];
  rnums text[];             -- 0171: the proven numbers that are NOT the owner's own test numbers
  isphone boolean;
  uids uuid[];
  psecret text;
  r jsonb;
  done jsonb;
  u uuid;
  why text;
  n_reset int := 0;
  kept text[] := '{}';
  person text;              -- 0175: test, other or none (_test_person)
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'OWNER_ONLY'; end if;
  if num_nonnulls(p_member, p_app_member, p_enquiry) <> 1 then raise exception 'INVALID'; end if;
  -- 0175: locked, so no other desk can save a real number on this person between the check below and the removal.
  select * into gr from public.gyms where gym_id = g for update;
  if gr.status = 'suspended' then raise exception 'SUSPENDED'; end if;
  if not coalesce(gr.owner_test_gym, false) then raise exception 'NOT_TEST_GYM'; end if;
  -- Second lock (owner, 17 Dec 2026: "ensure this is only crispy curves"): only the Crispy Curves gym, whatever flag
  -- any other gym ever gets.
  if g is distinct from '7990a942-57f3-4154-bbaf-935bab0aa342'::uuid then raise exception 'NOT_TEST_GYM'; end if;

  -- Who: as 0134 (an app member or enquiry that points at a list person means that whole list person).
  if p_member is not null then
    select * into l from public.crm_records where gym_id = g and kind = 'member' and id = p_member and not deleted;
  elsif p_app_member is not null then
    select * into a0 from public.gym_members where gym_id = g and member_id = p_app_member;
    if a0.roster_id is not null then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = a0.roster_id and not deleted;
    end if;
  else
    select * into e0 from public.crm_records where gym_id = g and kind = 'enquiry' and id = p_enquiry and not deleted;
    if coalesce(e0.data->>'memberId', '') <> '' then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = e0.data->>'memberId' and not deleted;
    end if;
  end if;

  -- Their app rows: the rule of owner_remove_test_member, copied (only the one named and those remembered for the list
  -- person; never by number).
  select coalesce(array_agg(m.member_id), '{}') into apps
    from public.gym_members m
   where m.gym_id = g
     and (m.member_id = a0.member_id
          or (l.id is not null and (m.roster_id = l.id
                                    or m.member_id::text = l.data->>'appUserId'
                                    or exists (select 1 from public.gym_phone_links pl
                                                where pl.gym_id = g and pl.app_member = m.member_id and pl.roster_id = l.id
                                                  and pl.status = 'approved'))));

  -- 0175: the lock, before anything is deleted. A person with any other number is refused, whatever p_sure says; a person
  -- with no number needs p_sure (the owner typed REMOVE). Nobody found: skipped, so a second tap gets its answer below.
  if l.id is not null or a0.member_id is not null or e0.id is not null then
    person := public._test_person(g, l.id, apps, e0.id);
    if person = 'other' then raise exception 'NOT_TEST_PERSON'; end if;
    if person is distinct from 'test' and not coalesce(p_sure, false) then raise exception 'NEEDS_SURE'; end if;
  end if;

  select coalesce(array_agg(distinct public._norm_phone(m.checkin_phone))
                    filter (where public._norm_phone(m.checkin_phone) is not null), '{}')
    into nums
    from public.gym_members m
   where m.gym_id = g and m.member_id = any(apps) and m.phone_checked_at is not null;

  -- 0171: the owner's own test numbers (codes in phone_code_settings.owner_test_codes) do not protect a Google or Apple
  -- account by NUMBER. A phone sign-in account of such a number keeps every number guard (it can be his real account).
  select coalesce(array_agg(x.num), '{}') into rnums
    from unnest(nums) as x(num)
   where not exists (select 1 from public.phone_code_settings s
                      where s.id and substr(encode(hmac('account:' || x.num, s.secret, 'sha256'), 'hex'), 1, 40) = any(s.owner_test_codes));

  -- 1. The accounts, found before the removal deletes the links: each app row's sign-in link ...
  select coalesce(array_agg(distinct s.user_id), '{}') into uids
    from public.gym_member_signins s where s.member_id = any(apps);
  -- ... and the NEWEST phone sign-in account of each proven number (never an older one).
  select s.secret into psecret from public.phone_code_settings s where s.id;
  if psecret is not null and cardinality(nums) > 0 then
    uids := uids || coalesce((
      select array_agg(z.id) from (
        select distinct on (c.code) au.id
          from unnest(nums) as x(num)
          cross join lateral (select substr(encode(hmac('account:' || x.num, psecret, 'sha256'), 'hex'), 1, 40) as code) c
          join auth.users au
            on au.raw_app_meta_data->>'via' = 'phone'
           and (au.email = 'm-' || c.code || '@phone.mettleup.fit'
                or au.email ~ ('^m-' || c.code || '-[0-9]+@phone\.mettleup\.fit$'))
         order by c.code, au.created_at desc) z), '{}');
  end if;
  select coalesce(array_agg(distinct x), '{}') into uids from unnest(uids) as x;

  -- 2. The gym side: exactly "Remove test member". A repeat tap after a finished reset gets the stored answer.
  begin
    r := public.owner_remove_test_member(p_key, p_member, p_app_member, p_enquiry, p_sure => true);  -- 0175: the lock above has answered
  exception when raise_exception then
    if sqlerrm <> 'NOT_FOUND' then raise; end if;
    select a.detail->'answer' into done
      from public.hq_audit a
     where a.action = 'start_test_member_fresh' and a.gym_id = g and a.detail->>'target' = target
       and a.at > now() - interval '30 minutes'
     order by a.at desc
     limit 1;
    if done is null then raise; end if;
    return done || jsonb_build_object('again', true);
  end;

  -- 3. Each account: kept (first reason that matches), or reset like "Delete my account".
  foreach u in array uids loop
    select coalesce(au.raw_app_meta_data->>'via', '') = 'phone' or au.email like '%@phone.mettleup.fit' into isphone
      from auth.users au where au.id = u;
    why := case
      when exists (select 1 from public.profiles p where p.id = u and p.role in ('owner', 'trainer'))
        or exists (select 1 from public.gym_staff s where s.removed_at is null and s.phone = any(case when coalesce(isphone, true) then nums else rnums end)) then 'STAFF'
      when exists (select 1 from public.plus_purchases pp where pp.user_id = u) then 'PLUS'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.profiles p join public.gyms x on x.gym_id = p.gym_id
                    where p.id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.gym_members m join public.gyms x on x.gym_id = m.gym_id
                    where not x.owner_test_gym and not x.is_demo and m.phone_checked_at is not null
                      and public._norm_phone(m.checkin_phone) = any(case when coalesce(isphone, true) then nums else rnums end)) then 'REAL_GYM'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not (s.member_id = any(apps)) and not x.is_demo) then 'OTHER_MEMBER'
      else null end;
    if why is null then
      perform public._test_account_reset(u);
      n_reset := n_reset + 1;
    elsif not (why = any(kept)) then
      kept := kept || why;
    end if;
  end loop;

  done := jsonb_build_object('ok', true, 'version', r->'version', 'removed', r->'removed',
                             'accounts', jsonb_build_object('reset', n_reset, 'kept', to_jsonb(kept)));

  -- 4. One audit row: the target id, the list id and the answer (counts and codes); never a name, number or e-mail.
  insert into public.hq_audit(actor, action, gym_id, gym_name, detail)
  values (left(coalesce(st.name, 'Owner (old owner key)'), 200), 'start_test_member_fresh', g, gr.name,
          jsonb_build_object('target', target, 'listId', l.id, 'answer', done));

  return done;
end $$;

revoke all on function public.owner_start_test_member_fresh(text, text, uuid, text, boolean) from public;
grant execute on function public.owner_start_test_member_fresh(text, text, uuid, text, boolean) to anon, authenticated;

-- ------------------------------------------------------------------ F479: the words of the desk alert
-- 0167's, copied with 0173's limit (100 new requests a day for one gym, not 30); changed: the two alert texts only.
create or replace function public.member_ask_desk(p_key text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  g public.gyms; pp public.member_pending_phones; mine public.crm_records;
  ph text; eid text; v bigint; old_id text; nm text; asks int; block jsonb; fname text;
  day text := to_char(public._ist_today(), 'YYYY-MM-DD');
  now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
begin
  if m.member_id is null or m.left_at is not null then return jsonb_build_object('error', 'NO_GYM'); end if;
  select * into g from public.gyms where gym_id = m.gym_id;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  -- Her number, proved on "not on the list" in the last 30 days (an under-18 never has one: 0147).
  select * into pp from public.member_pending_phones
   where member_id = m.member_id and gym_id = g.gym_id and at > now() - interval '30 days';
  if pp.member_id is null then return jsonb_build_object('error', 'NO_PROOF', 'gymName', g.name); end if;
  ph := pp.phone;
  -- Paused or suspended by MettleUp, or the basic / read-only plan (0077's test: no new members allowed).
  if public._self_join_closed(g) then return jsonb_build_object('error', 'GYM_CLOSED', 'gymName', g.name); end if;

  -- The gym's row lock first (the order crm_push, check-in and 0077 use).
  select * into g from public.gyms where gym_id = g.gym_id for update;
  if public._self_join_closed(g) then return jsonb_build_object('error', 'GYM_CLOSED', 'gymName', g.name); end if;

  -- The desk added her meanwhile: link now (0147's claim effect).
  if public._r950_claimable(g.gym_id, ph) is not null then
    perform public._r950_link(m.member_id, g.gym_id, ph);
    return jsonb_build_object('ok', true, 'linked', true, 'gymName', g.name);
  end if;

  -- She already sent the join page ("Become a member"): never two requests, never a second sale (review P4).
  if exists (select 1 from public.crm_records e
              where e.gym_id = g.gym_id and e.kind = 'enquiry' and not e.deleted
                and coalesce(e.data->>'status', 'open') = 'open'
                and jsonb_typeof(e.data->'selfJoin') = 'object'
                and public._norm_phone(e.data->>'phone') = ph) then
    return jsonb_build_object('ok', true, 'linked', false, 'sent', true, 'joinWaiting', true, 'gymName', g.name);
  end if;

  -- A request of hers closed with "Close as not a member" in the last 7 days.
  if exists (select 1 from public.crm_records e
              where e.gym_id = g.gym_id and e.kind = 'enquiry' and not e.deleted
                and e.data->>'status' = 'lost'
                and jsonb_typeof(e.data->'declined') = 'object'
                and jsonb_typeof(e.data->'deskAsk') = 'object'
                and e.data->'deskAsk'->>'appMember' = m.member_id::text
                and coalesce(case when jsonb_typeof(e.data->'declined'->'at') = 'number'
                                  then (e.data->'declined'->>'at')::numeric end,
                             floor(extract(epoch from e.updated_at) * 1000)) > now_ms - 7::bigint * 86400000) then
    return jsonb_build_object('error', 'DECLINED', 'gymName', g.name);
  end if;

  -- ONE enquiry per app member, never anyone else's (review A3): her own open request, newest first.
  select * into mine from public.crm_records e
   where e.gym_id = g.gym_id and e.kind = 'enquiry' and not e.deleted
     and coalesce(e.data->>'status', 'open') = 'open'
     and jsonb_typeof(e.data->'deskAsk') = 'object'
     and e.data->'deskAsk'->>'appMember' = m.member_id::text
   order by e.updated_at desc limit 1;

  -- Limits (0077's): 3 asks a day per app member (counted on her request: asks / asksOn, an IST day), 100 new requests a
  -- day per gym (0173).
  asks := case when mine.id is not null and mine.data->'deskAsk'->>'asksOn' = day
                    and coalesce(mine.data->'deskAsk'->>'asks', '') ~ '^[0-9]{1,6}$'
               then (mine.data->'deskAsk'->>'asks')::int else 0 end;
  if asks >= 3 then return jsonb_build_object('error', 'TOO_MANY', 'gymName', g.name); end if;
  if mine.id is null and (select count(*) from public.crm_records e
                           where e.gym_id = g.gym_id and e.kind = 'enquiry' and e.id like 'ask-%'
                             and e.data->>'createdAt' ~ '^[0-9]{1,15}$'
                             and (e.data->>'createdAt')::bigint > now_ms - 86400000) >= 100 then
    return jsonb_build_object('error', 'TOO_MANY', 'gymName', g.name);
  end if;

  -- An old list record with her number that the claim rule does not link (a plan that ended over 12 months ago).
  select r.id into old_id from public.crm_records r
   where r.gym_id = g.gym_id and r.kind = 'member' and not r.deleted
     and coalesce(r.data->>'archived', 'false') <> 'true'
     and public._norm_phone(r.data->>'phone') = ph
   order by case when r.data->>'createdAt' ~ '^[0-9]{1,15}$' then (r.data->>'createdAt')::bigint end nulls last, r.id
   limit 1;

  nm := nullif(left(regexp_replace(btrim(coalesce(m.name, '')), '\s+', ' ', 'g'), 80), '');
  block := coalesce(case when jsonb_typeof(mine.data->'deskAsk') = 'object' then mine.data->'deskAsk' end, '{}'::jsonb)
        || jsonb_build_object('at', now_ms, 'appMember', m.member_id::text, 'name', nm, 'oldRecord', old_id,
                              'asks', asks + 1, 'asksOn', day);
  v := coalesce(g.crm_version, 0) + 1;
  if mine.id is not null then
    eid := mine.id;
    update public.crm_records
       -- Review (18 Dec): she may have proved a different number since the first ask; the desk sees the one proved now.
       set data = mine.data || jsonb_build_object('deskAsk', block, 'updatedAt', now_ms, 'phone', '+91' || ph,
                                                  'name', coalesce(nm, mine.data->>'name', 'App member')),
           version = v, updated_at = now()
     where gym_id = g.gym_id and kind = 'enquiry' and id = eid;
  else
    eid := 'ask-' || replace(gen_random_uuid()::text, '-', '');
    insert into public.crm_records(gym_id, kind, id, data, version)
      values (g.gym_id, 'enquiry', eid, jsonb_build_object(
                'id', eid, 'gymId', g.gym_id::text, 'name', coalesce(nm, 'App member'), 'phone', '+91' || ph,
                'interest', 'Says they are a member. Their number is not on your list.',
                'followUpOn', day, 'status', 'open', 'memberId', null, 'source', null, 'deskAsk', block,
                'createdAt', now_ms, 'updatedAt', now_ms), v);
  end if;
  update public.gyms set crm_version = v where gym_id = g.gym_id;

  -- One instant alert for everyone at the gym (0075; her first name, never the number); a repeat tap within 24 hours
  -- sends none.
  if not exists (select 1 from public.gym_alerts a
                  where a.gym_id = g.gym_id and a.kind = 'desk_ask' and a.ref_id = eid
                    and a.created_at > now() - interval '24 hours') then
    fname := public._alert_first_name(m.name);
    perform public._alert(g.gym_id, 'desk_ask', eid, 'desk_ask:' || eid || ':' || day, 'all', true,
      case when old_id is null
           then format('%s asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.', fname)
           else format('%s asked your gym to add them as a member. Their phone number is on an old record. You can update the record or close the request.', fname) end,
      '/');
  end if;

  return jsonb_build_object('ok', true, 'linked', false, 'sent', true, 'gymName', g.name);
end $$;
revoke all on function public.member_ask_desk(text) from public;
grant execute on function public.member_ask_desk(text) to anon, authenticated;

-- ------------------------------------------------------------------ F482: "someone joined" comes at once
-- For the rows with tag 'joined:<member id>' only (the other use of kind member_joined, tag 'desk_number:', stays as it
-- is). The words, from the finished first name. p_on: true = the proven number is on the gym's list, false = it is not,
-- null = nobody can say. PURE.
create or replace function public._alert_joined_line(p_name text, p_on boolean) returns text
  language sql immutable set search_path = public as $$
  select p_name || ' joined your gym in the MettleUp app. '
      || case when p_on then 'Their phone number is on your member list.'
              when not p_on then 'Their phone number is not on your member list.'
              else 'See them in Members using the app.' end
$$;

-- 0075's; changed: urgent, so it goes at once whatever the gym's summary setting.
create or replace function public._alert_member_joined() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.left_at is not null then return new; end if;
  perform public._alert(new.gym_id, 'member_joined', new.member_id::text, 'joined:' || new.member_id, 'all', true,
    public._alert_joined_line(public._alert_first_name(new.name), null),
    '/members/app');
  return new;
exception when others then
  raise warning 'alert for member % joining not made: %', new.member_id, sqlerrm;
  return new;
end $$;

-- Writes the words that are true now into this person's join alert. It only changes a row that is there (0151 deletes
-- the row of a reinstall), and never sent_at, so no second alert. A person who is gone or has left: nothing. Never
-- raises, and waits 1 second at most: a member's verify or the desk's save never fails because of an alert.
create or replace function public._alert_joined_words(p_member uuid) returns void
  language plpgsql volatile security definer set search_path = public set lock_timeout = '1s' as $$
declare m public.gym_members; ph text; is_on boolean; words text;
begin
  select * into m from public.gym_members where member_id = p_member;
  if m.member_id is null or m.left_at is not null then return; end if;
  if m.phone_checked_at is not null and public._r950_on_list(m.gym_id, public._norm_phone(m.checkin_phone)) then
    is_on := true;
  else
    select pp.phone into ph from public.member_pending_phones pp where pp.member_id = p_member;
    if ph is not null and not public._r950_on_list(m.gym_id, ph) then is_on := false; end if;
  end if;
  words := public._alert_joined_line(public._alert_first_name(m.name), is_on);
  update public.gym_alerts set line = words where tag = 'joined:' || p_member and line is distinct from words;
exception when others then
  raise warning 'words of the join alert for member % not changed: %', p_member, sqlerrm;
end $$;

create or replace function public._alert_joined_on_member() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  perform public._alert_joined_words(new.member_id);
  return null;
end $$;
drop trigger if exists gym_members_joined_words on public.gym_members;
create trigger gym_members_joined_words after update of phone_checked_at, checkin_phone on public.gym_members
  for each row when (new.left_at is null) execute function public._alert_joined_on_member();

create or replace function public._alert_joined_on_pending() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public._alert_joined_words(old.member_id);
  else
    perform public._alert_joined_words(new.member_id);
  end if;
  return null;
end $$;
drop trigger if exists member_pending_phones_joined_words on public.member_pending_phones;
create trigger member_pending_phones_joined_words after insert or update or delete on public.member_pending_phones
  for each row execute function public._alert_joined_on_pending();

-- A busy hour at this gym: 10 or more join alerts went out in the last hour, the newest less than 10 minutes ago. Then
-- the next ones wait and come together (at most one round each 10 minutes).
create or replace function public._alert_joined_hold(p_gym uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select count(*) >= 10 and coalesce(max(x.sent_at) > now() - interval '10 minutes', false)
    from public.gym_alerts x
   where x.gym_id = p_gym and x.tag like 'joined:%' and x.sent_how = 'instant' and x.sent_at > now() - interval '1 hour'
$$;

-- Must this join still ring? Not when the person left, or when a job about the same person came after the join (a
-- request to the desk, or a number at the check-in poster): that alert rings, and the bell keeps both rows.
create or replace function public._alert_joined_wanted(a public.gym_alerts) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gym_members m
                  where m.gym_id = a.gym_id and m.member_id::text = a.ref_id and m.left_at is null)
     and not exists (select 1 from public.gym_alerts d
                       join public.crm_records e on e.gym_id = d.gym_id and e.kind = 'enquiry' and e.id = d.ref_id
                      where d.gym_id = a.gym_id and d.kind = 'desk_ask' and d.created_at >= a.created_at
                        and e.data->'deskAsk'->>'appMember' = a.ref_id)
     and not exists (select 1 from public.gym_alerts p
                       join public.gym_phone_links l on l.gym_id = p.gym_id and l.link_id::text = p.ref_id
                      where p.gym_id = a.gym_id and p.kind = 'phone_link' and p.created_at >= a.created_at
                        and l.app_member::text = a.ref_id)
$$;

revoke all on function public._alert_joined_line(text, boolean) from public, anon, authenticated;
revoke all on function public._alert_joined_words(uuid) from public, anon, authenticated;
revoke all on function public._alert_joined_on_member() from public, anon, authenticated;
revoke all on function public._alert_joined_on_pending() from public, anon, authenticated;
revoke all on function public._alert_joined_hold(uuid) from public, anon, authenticated;
revoke all on function public._alert_joined_wanted(public.gym_alerts) from public, anon, authenticated;
revoke all on function public._alert_member_joined() from public, anon, authenticated;

-- 0098's; the lines marked F482 are new. A join waits 40 seconds, so its words can name the number; more than 3 joins of
-- one gym (or more than one round can send) come as one push with the count.
create or replace function public.hq_panel_push_instant(p_max int default 40)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  cap int := least(greatest(coalesce(p_max, 40), 1), 200);
  a public.gym_alerts;
  s public.gym_web_push;
  res jsonb := '[]'::jsonb;
  mine jsonb;
  n int := 0;
  k int;
  skip uuid[] := '{}';  -- F482: joins that already went together with an earlier one
  ids uuid[];
  b int;
begin
  perform public._hq_guard();
  delete from public.gym_web_push w where not public._web_push_live(w);
  update public.gym_alerts x set sent_at = now(), sent_how = 'late'
   where x.sent_at is null and x.created_at < now() - interval '6 hours'
     and (x.urgent or exists (select 1 from public.gym_alert_settings z where z.gym_id = x.gym_id and z.mode = 'instant'));
  for a in
    select x.* from public.gym_alerts x
     where x.sent_at is null and x.created_at >= now() - interval '6 hours'
       and (x.urgent or exists (select 1 from public.gym_alert_settings z where z.gym_id = x.gym_id and z.mode = 'instant'))
       -- F482: a join waits 40 seconds for its number, and longer in a busy hour.
       and (x.tag not like 'joined:%'
            or (x.created_at <= now() - interval '40 seconds' and not public._alert_joined_hold(x.gym_id)))
     order by x.created_at, x.alert_id
     limit 200
     for update of x skip locked
  loop
    if a.alert_id = any(skip) then continue; end if;
    -- 0098: already done before its turn came: nobody needs to hear of it.
    if a.kind <> 'test_alert' and a.handled_at is not null then
      update public.gym_alerts set sent_at = now(), sent_how = 'none' where alert_id = a.alert_id;
      continue;
    end if;
    -- F482: a person joined.
    if a.tag like 'joined:%' then
      if not public._alert_joined_wanted(a) then
        update public.gym_alerts set sent_at = now(), sent_how = 'none' where alert_id = a.alert_id;
        continue;
      end if;
      -- Every join of this gym that is ready now, locked, so a second run at the same time cannot take one of them.
      select coalesce(array_agg(y.alert_id order by y.created_at, y.alert_id)
                        filter (where public._alert_joined_wanted(y.al)), '{}'::uuid[])
        into ids
        from (select x.alert_id, x.created_at, x as al from public.gym_alerts x
               where x.gym_id = a.gym_id and x.tag like 'joined:%' and x.urgent and x.sent_at is null
                 and x.handled_at is null and x.created_at >= now() - interval '6 hours'
                 and x.created_at <= now() - interval '40 seconds'
                 for update of x skip locked) y;
      select count(*) into b from public.gym_web_push w where w.gym_id = a.gym_id;
      if cardinality(ids) > 3 or (cardinality(ids) > 1 and cardinality(ids) * b > cap) then
        -- One push with the count, to each browser whose person may see one of them and has not read it.
        mine := '[]'::jsonb;
        k := 0;
        for s in select w.* from public.gym_web_push w
                  where w.gym_id = a.gym_id
                    and exists (select 1 from public.gym_alerts x
                                 where x.alert_id = any(ids)
                                   and public._alert_visible(public._alert_viewer(w.gym_id, w.staff_id), x)
                                   and public._alert_pending_for(x, w.staff_id))
                  order by w.created_at loop
          mine := mine || jsonb_build_array(public._web_push_item(s, 'MettleUp: news from your members',
            format('%s people joined your gym in the MettleUp app.', cardinality(ids)), '/members/app',
            'mettleup-joined-' || ids[1]));
          k := k + 1;
        end loop;
        exit when k > 0 and n > 0 and n + k > cap;
        update public.gym_alerts set sent_at = now(), sent_how = case when k > 0 then 'instant' else 'none' end
         where alert_id = any(ids);
        res := res || mine;
        n := n + k;
        skip := skip || ids;
        exit when n >= cap;
        continue;
      end if;
      -- One push for this person, with the words that are true now (a new list record alone changes no row).
      perform public._alert_joined_words(a.ref_id::uuid);
      a.line := coalesce((select x.line from public.gym_alerts x where x.alert_id = a.alert_id), a.line);
    end if;
    mine := '[]'::jsonb;
    k := 0;
    for s in select w.* from public.gym_web_push w
              where w.gym_id = a.gym_id and (a.sub_id is null or w.sub_id = a.sub_id) order by w.created_at loop
      if a.kind = 'test_alert' then
        mine := mine || jsonb_build_array(public._web_push_item(s, 'MettleUp: test alert', a.line, a.route,
                                                               'mettleup-test-' || a.alert_id));
        k := k + 1;
      elsif public._alert_visible(public._alert_viewer(a.gym_id, s.staff_id), a) and public._alert_pending_for(a, s.staff_id) then
        mine := mine || jsonb_build_array(public._web_push_item(s, 'MettleUp: news from your members', a.line, a.route,
                                                               'mettleup-alert-' || a.alert_id));
        k := k + 1;
      end if;
    end loop;
    exit when k > 0 and n > 0 and n + k > cap;
    update public.gym_alerts set sent_at = now(), sent_how = case when k > 0 then 'instant' else 'none' end
     where alert_id = a.alert_id;
    res := res || mine;
    n := n + k;
    exit when n >= cap;
  end loop;
  return jsonb_build_object('ok', true, 'sends', res);
end $$;

-- 0098's; changed (F482, two places): a join that waits for its own alert is never taken by the summary.
create or replace function public.hq_panel_digest_claim(p_gym uuid, p_slot bigint, p_max int default 40)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  cap int := least(greatest(coalesce(p_max, 40), 1), 200);
  slot timestamptz;
  ids uuid[];
  s public.gym_web_push;
  v jsonb;
  one public.gym_alerts;
  n int;
  res jsonb := '[]'::jsonb;
begin
  perform public._hq_guard();
  if p_gym is null or p_slot is null or p_slot < 0 or p_slot > 32503680000000 then raise exception 'INVALID'; end if;
  slot := to_timestamp(p_slot::double precision / 1000);
  if slot > now() + interval '1 minute' then raise exception 'INVALID'; end if;
  if not exists (select 1 from public.gyms where gym_id = p_gym) then raise exception 'INVALID'; end if;
  insert into public.gym_alert_settings(gym_id) values (p_gym) on conflict (gym_id) do nothing;
  update public.gym_alert_settings set last_digest_at = now()
   where gym_id = p_gym and mode <> 'instant' and (last_digest_at is null or last_digest_at < slot);
  if not found then return jsonb_build_object('ok', true, 'claimed', false, 'sends', '[]'::jsonb); end if;
  update public.gym_alerts set sent_at = now(), sent_how = 'late'
   where gym_id = p_gym and sent_at is null and created_at <= now() - interval '8 days';
  -- 0098: what was done before the summary went is sent to nobody.
  update public.gym_alerts set sent_at = now(), sent_how = 'none'
   where gym_id = p_gym and sent_at is null and created_at < slot and kind <> 'test_alert' and handled_at is not null
     and not (urgent and tag like 'joined:%');
  -- A test alert is never part of a summary (it goes at once, to its own browser).
  select array_agg(alert_id) into ids from public.gym_alerts
   where gym_id = p_gym and sent_at is null and created_at < slot and kind <> 'test_alert'
     and not (urgent and tag like 'joined:%');
  if ids is null then return jsonb_build_object('ok', true, 'claimed', true, 'sends', '[]'::jsonb); end if;
  update public.gym_alerts set sent_at = now(), sent_how = 'digest' where alert_id = any(ids);
  for s in select w.* from public.gym_web_push w where w.gym_id = p_gym order by w.created_at loop
    exit when jsonb_array_length(res) >= cap;
    continue when not public._web_push_live(s);
    v := public._alert_viewer(p_gym, s.staff_id);
    -- 0098: only what this browser's person has not read, opened or removed (and nobody has done).
    select count(*) into n from public.gym_alerts a
     where a.alert_id = any(ids) and public._alert_visible(v, a) and public._alert_pending_for(a, s.staff_id);
    continue when n = 0;
    if n = 1 then
      select a.* into one from public.gym_alerts a
       where a.alert_id = any(ids) and public._alert_visible(v, a) and public._alert_pending_for(a, s.staff_id) limit 1;
      res := res || jsonb_build_array(public._web_push_item(s, 'MettleUp: news from your members', one.line, one.route,
                                                           'mettleup-alert-' || one.alert_id));
    else
      res := res || jsonb_build_array(public._web_push_item(s, 'MettleUp: news from your members',
        format('%s new updates from your members. Open the admin app to see them.', n), '/', 'mettleup-digest'));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'claimed', true, 'sends', res);
end $$;

revoke all on function public.hq_panel_push_instant(int) from public, anon, authenticated;
revoke all on function public.hq_panel_digest_claim(uuid, bigint, int) from public, anon, authenticated;
grant execute on function public.hq_panel_push_instant(int) to service_role;
grant execute on function public.hq_panel_digest_claim(uuid, bigint, int) to service_role;

notify pgrst, 'reload schema';
