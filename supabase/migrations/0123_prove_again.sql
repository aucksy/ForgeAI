-- 0123 R-653 A-02 part 3 (owner, 29 Nov 2026, his words: "A for both"; Q2 = A and Q3 = A decided by the main chat).
-- NOT APPLIED until it says so here. Re-runnable. Needs 0122 (it replaces 0122's staff_reset_pin_with_proof; run 0123
-- again after re-running 0121 or 0122). Test: supabase/tests/0123_prove_again.sql (and 0100 check 17, 0080 check 9,
-- 0085 checks 1-4, 0094 check 8).
--
-- Why: a mobile number is not the person. Phone companies give an unused number to someone new.
--   1. Recycled number in the member app (card R-648 escapes): the OLD holder's phone account stays the newest one
--      until the new holder signs in, so "a gym added you" (phone_account_gyms / phone_account_claim) showed the old
--      holder the gym and role of the new holder. Now an account whose number was proven 90+ days ago (made, or last
--      signed in with a WhatsApp code) gets PROVE_AGAIN from _phone_account_code: both calls find and link nothing
--      until the number is proven again.
--   2. Forgot PIN on a login nobody used for 90+ days (Q1 = A): the WhatsApp code alone is no longer enough (the
--      number may be someone new's). IDLE_LOGIN, the proof is not used up; the panel says to get a sign-in code from
--      another owner of the gym, or to email MettleUp help (who checks with the gym's own records, never by calling
--      that number).
--   3. Web forms (Q2 = A): "Ask the gym", "Bring a friend" and the web page chat keep the typed number, mark the
--      enquiry numberNotChecked = true (the panel shows "Number not checked"), and never add to an existing enquiry
--      (before, a question or a friend invite with someone's number landed on THAT person's enquiry and moved its
--      follow-up). Join online is unchanged (its number is checked by WhatsApp) and never carries the mark.
-- Undo: re-run _phone_account_code from 0100, staff_reset_pin_with_proof from 0122, gym_page_ask_send from 0080,
-- friend_invite_send from 0085, page_chat_contact from 0094. Enquiries already marked keep the mark (harmless).

set lock_timeout = '3s';

-- ------------------------------------------------------------------ 1. recycled number: prove it again
create or replace function public._phone_account_code() returns text
  language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_email text; code text; newest text;
begin
  if me is null then return 'NOT_PHONE_ACCOUNT'; end if;
  select au.email into my_email from auth.users au where au.id = me and au.raw_app_meta_data->>'via' = 'phone';
  if my_email is null or my_email !~ '^m-[0-9a-f]{40}(-[0-9]+)?@phone\.mettleup\.fit$' then return 'NOT_PHONE_ACCOUNT'; end if;
  code := substr(my_email, 3, 40);
  select au.email into newest from auth.users au
   where au.raw_app_meta_data->>'via' = 'phone'
     and (au.email = 'm-' || code || '@phone.mettleup.fit'
          or au.email ~ ('^m-' || code || '-[0-9]+@phone\.mettleup\.fit$'))
   order by au.created_at desc
   limit 1;
  if newest is distinct from my_email then return 'NOT_YOUR_NUMBER'; end if;
  -- 0123: proven 90+ days ago (made, or last signed in with a WhatsApp code): the number may have gone to someone
  -- new who has not signed in yet. Prove it again first.
  if (select greatest(au.created_at, coalesce(au.last_sign_in_at, au.created_at)) from auth.users au where au.id = me)
       < now() - interval '90 days' then
    return 'PROVE_AGAIN';
  end if;
  return code;
end $$;
revoke all on function public._phone_account_code() from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. Forgot PIN on an idle login
create or replace function public.staff_reset_pin_with_proof(p_proof text, p_pin text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare ph text; bad text; h text; n int; at_ timestamptz := now(); v_biz int; ids uuid[]; r record;
  v_pick uuid := nullif(current_setting('mettleup.signin_gym', true), '')::uuid;
begin
  ph := public._phone_proof(p_proof, 'pin', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  perform pg_advisory_xact_lock(hashtext('signin:' || ph));
  bad := public._pin_problem(p_pin, ph);
  if bad is not null then return jsonb_build_object('error', bad); end if;
  -- 0122: the WhatsApp code proves the owner holds his waiting number: it becomes his number on every branch.
  -- Not where someone else got that number on that gym's list meanwhile, nor on a paused gym (nothing changes there).
  update public.gym_staff s set phone = ph, phone_waiting = null, phone_waiting_until = null
    from public.gyms g
   where g.gym_id = s.gym_id and g.status is distinct from 'suspended'
     and s.phone_waiting = ph and s.phone_waiting_until > at_ and s.removed_at is null
     and not exists (select 1 from public.gym_staff o where o.gym_id = s.gym_id and o.phone = ph and o.removed_at is null)
     -- Never while that number is a live login at another business (a mistyped number is someone else's).
     and not exists (select 1 from public.gym_staff o join public.gyms og on og.gym_id = o.gym_id
                      where o.phone = ph and o.removed_at is null
                        and coalesce(og.group_id, og.gym_id) is distinct from coalesce(g.group_id, g.gym_id));
  select array_agg(s.staff_id), count(distinct coalesce(g.group_id, g.gym_id)) into ids, v_biz
    from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
   where s.phone = ph and s.removed_at is null
     and (v_pick is null or coalesce(g.group_id, g.gym_id) = v_pick);
  if coalesce(v_biz, 0) = 0 then return jsonb_build_object('error', 'NO_PERSON'); end if;
  -- Two or more businesses: the person picks one first. The proof is NOT used up (an old tab loses nothing).
  if v_biz > 1 then
    return jsonb_build_object('error', 'PICK_GYM', 'gyms', public._staff_pick_list(ph, null));
  end if;
  -- 0123 (Q1 = A): a login nobody used for 90+ days (no sign-in, no new PIN, not added since) is not reset by a
  -- WhatsApp code alone: the number may have gone to someone new. The proof is NOT used up.
  if (select greatest(max(s.created_at), max(p.set_at), max(x.last_seen_at))
        from public.gym_staff s
        left join public.gym_staff_pins p on p.staff_id = s.staff_id
        left join public.gym_sessions x on x.staff_id = s.staff_id
       where s.staff_id = any(ids)) < at_ - interval '90 days' then
    return jsonb_build_object('error', 'IDLE_LOGIN');
  end if;
  if public._phone_proof(p_proof, 'pin', true) is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  h := crypt(p_pin, gen_salt('bf', 10));
  insert into public.gym_staff_pins(staff_id, pin_hash, set_at)
    select x, h, at_ from unnest(ids) as x
  on conflict (staff_id) do update
    set pin_hash = excluded.pin_hash, set_at = excluded.set_at, wrong_tries = 0, locked_until = null, lock_streak = 0;
  get diagnostics n = row_count;
  delete from public.gym_signin_fails where phone = ph;
  -- Every open sign-in of these logins ends, and the gym's owners are told at once.
  update public.gym_sessions set ended_at = at_ where staff_id = any(ids) and ended_at is null;
  for r in select s.staff_id, s.gym_id, s.name from public.gym_staff s where s.staff_id = any(ids) loop
    perform public._alert(r.gym_id, 'pin_reset', r.staff_id::text,
      'pin_reset:' || r.staff_id || ':' || extract(epoch from at_)::bigint, 'owner', true,
      left(btrim(r.name), 40) || '''s PIN was reset with a WhatsApp code. They are now signed out on every phone '
        || 'and computer. If you did not expect this, call them, or remove them in Staff & sign-in.',
      '/settings/people');
  end loop;
  return jsonb_build_object('ok', true, 'people', n);
end $$;
revoke all on function public.staff_reset_pin_with_proof(text, text) from public;
grant execute on function public.staff_reset_pin_with_proof(text, text) to anon, authenticated;

-- ------------------------------------------------------------------ 3. web forms: marked, never merged
create or replace function public.gym_page_ask_send(p_slug text, p_name text, p_phone text, p_question text, p_consent boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.gym_pages; g public.gyms; nm text; ph text; q text; v bigint; eid text; prior public.crm_records;
  now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint; today date := public._ist_today(); block jsonb;
begin
  select * into r from public.gym_pages where slug = lower(btrim(coalesce(p_slug, '')));
  if r.gym_id is null or not r.published or r.hidden_by_hq or r.terms_at is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  nm := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
  if length(nm) < 2 or nm !~ '[[:alpha:]]' then return jsonb_build_object('error', 'BAD_NAME'); end if;
  ph := public._norm_phone(p_phone);
  if ph is null then return jsonb_build_object('error', 'BAD_PHONE'); end if;
  q := btrim(coalesce(p_question, ''));
  if length(q) < 3 or length(q) > 500 or public._gym_page_has_link(q) then return jsonb_build_object('error', 'BAD_QUESTION'); end if;
  if p_consent is not true then return jsonb_build_object('error', 'NO_CONSENT'); end if;

  -- The gym's row lock first (the order crm_push, check-in, 0056 and 0077 use).
  select * into g from public.gyms where gym_id = r.gym_id for update;
  -- Paused by MettleUp, or 0062 basic / read-only (where a new enquiry could not be saved): CLOSED.
  if g.gym_id is null or public._self_join_closed(g) then return jsonb_build_object('error', 'CLOSED'); end if;
  if (select count(*) from public.gym_page_asks where gym_id = g.gym_id and created_at > now() - interval '1 day') >= 40
     or (select count(*) from public.gym_page_asks where phone = ph and created_at > now() - interval '1 day') >= 3 then
    return jsonb_build_object('error', 'TOO_MANY');
  end if;

  block := jsonb_build_object('v', 1, 'name', nm, 'question', q, 'consentAt', now_ms, 'wording', '2026-11-14', 'at', now_ms);
  v := coalesce(g.crm_version, 0) + 1;
  -- 0123 (Q2 = A): always a new enquiry, marked "Number not checked": a typed number is not the person, so a
  -- question never lands on someone else's enquiry.
  eid := 'page-' || replace(gen_random_uuid()::text, '-', '');
  -- What an older admin app shows on the row (it does not read pageAsk).
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (g.gym_id, 'enquiry', eid, jsonb_build_object(
              'id', eid, 'gymId', g.gym_id::text, 'name', nm, 'phone', '+91' || ph,
              'interest', left('Asked on your web page: ' || q, 200), 'followUpOn', to_char(today, 'YYYY-MM-DD'),
              'status', 'open', 'memberId', null, 'source', null, 'pageAsk', block, 'numberNotChecked', true,
              'createdAt', now_ms, 'updatedAt', now_ms), v);
  update public.gyms set crm_version = v where gym_id = g.gym_id;
  insert into public.gym_page_asks(gym_id, phone) values (g.gym_id, ph);

  -- 0075: an instant alert for everyone at the gym (the first name only: never the number or the question).
  perform public._alert(g.gym_id, 'page_question', eid, 'page_question:' || eid || ':' || now_ms, 'all', true,
    format('%s asked a question on your web page. Reply from Enquiries.', public._alert_first_name(nm)), '/enquiries');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.friend_invite_send(p_code text, p_name text, p_phone text, p_time text,
                                                     p_website text default null)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  inv public.gym_friend_invites; m public.gym_members; g public.gyms; who record;
  prior public.crm_records; roster public.crm_records;
  nm text; ph text; t text; label text; by_name text; eid text; v bigint; now_ms bigint; today_d date; a_tag text;
  follow text;
begin
  -- A bot filled the hidden box: answered as sent, nothing kept.
  if btrim(coalesce(p_website, '')) <> '' then return jsonb_build_object('ok', true); end if;
  select * into inv from public.gym_friend_invites where code = upper(btrim(coalesce(p_code, '')));
  if inv.code is null then return jsonb_build_object('error', 'NO_INVITE'); end if;
  select * into m from public.gym_members where member_id = inv.member_id;
  if m.member_id is null or m.left_at is not null then return jsonb_build_object('error', 'NO_INVITE'); end if;
  nm := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
  if length(nm) < 2 or nm !~ '[[:alpha:]]' then return jsonb_build_object('error', 'BAD_NAME'); end if;
  ph := public._norm_phone(p_phone);
  if ph is null then return jsonb_build_object('error', 'BAD_PHONE'); end if;
  t := case when p_time in ('morning', 'afternoon', 'evening', 'any') then p_time else 'any' end;

  -- The gym's row lock first (the order crm_push, check-in and 0047 use).
  select * into g from public.gyms where gym_id = inv.gym_id for update;
  if g.gym_id is null or g.status = 'suspended' then return jsonb_build_object('error', 'NO_INVITE'); end if;
  -- 5 a day from one link (new friends, and notes on numbers the gym already knows), 30 new friends a day per gym.
  if (select count(*) from public.gym_friend_referrals
       where code = inv.code and created_at > now() - interval '1 day')
     + (select count(*) from public.gym_alerts
         where gym_id = g.gym_id and kind = 'friend_referred' and tag like 'friend-again:' || inv.code || ':%'
           and created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.gym_friend_referrals
          where gym_id = g.gym_id and created_at > now() - interval '1 day') >= 30 then
    return jsonb_build_object('error', 'TOO_MANY');
  end if;
  -- The member's own number: answered as sent, nothing made.
  if ph = public._norm_phone(m.checkin_phone) then return jsonb_build_object('ok', true); end if;

  -- Who shared it, as the gym knows them (0025's matching: same check-in number and first name).
  select * into who from public._offer_identity(m);
  if who.roster_id is not null then
    select left(regexp_replace(btrim(data->>'fullName'), '\s+', ' ', 'g'), 80) into by_name
      from public.crm_records where gym_id = g.gym_id and kind = 'member' and id = who.roster_id;
  end if;
  by_name := coalesce(nullif(by_name, ''), left(btrim(m.name), 60));
  label := case t when 'morning' then 'Morning' when 'afternoon' then 'Afternoon'
                  when 'evening' then 'Evening' else 'Any time' end;
  today_d := public._ist_today();
  now_ms := floor(extract(epoch from now()) * 1000)::bigint;

  -- 0123 (Q2 = A): a typed number is not the person: nothing is added to an open enquiry with this number (a new
  -- friend below, marked "Number not checked"). The same link and number again within a day: "sent", nothing more.
  if exists (select 1 from public.gym_friend_referrals fr join public.crm_records c
               on c.gym_id = fr.gym_id and c.kind = 'enquiry' and c.id = fr.enquiry_id
              where fr.code = inv.code and fr.created_at > now() - interval '1 day'
                and public._norm_phone(c.data->>'phone') = ph) then
    return jsonb_build_object('ok', true);
  end if;

  -- Already a member on the gym's list: nothing added to them; the gym hears it once. Still "sent" on the page.
  select * into roster from public.crm_records
   where gym_id = g.gym_id and kind = 'member' and not deleted
     and public._norm_phone(data->>'phone') = ph
   order by updated_at desc limit 1;
  if roster.id is not null then
    a_tag := 'friend-again:' || inv.code || ':' || to_char(today_d, 'YYYYMMDD') || ':' || roster.id;
    perform public._alert(g.gym_id, 'friend_referred', roster.id, a_tag, 'all', true,
      format('%s invited %s, who is already your member.',
             public._alert_first_name(by_name), public._alert_first_name(coalesce(nullif(btrim(roster.data->>'fullName'), ''), nm))),
      case when roster.id ~ '^[A-Za-z0-9_-]{1,64}$' then '/members/' || roster.id else '/members' end);
    return jsonb_build_object('ok', true);
  end if;

  -- A new friend: as 0056, marked "Number not checked" (0123).
  v := coalesce(g.crm_version, 0) + 1;
  eid := 'friend-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (g.gym_id, 'enquiry', eid, jsonb_build_object(
              'id', eid, 'gymId', g.gym_id::text, 'name', nm, 'phone', '+91' || ph,
              'interest', 'Best time to train: ' || label,
              'followUpOn', to_char(today_d, 'YYYY-MM-DD'),
              'status', 'open', 'memberId', null, 'source', 'friend',
              'referral', jsonb_build_object('by', by_name, 'memberId', who.roster_id, 'time', t),
              'numberNotChecked', true,
              'createdAt', now_ms, 'updatedAt', now_ms), v);
  update public.gyms set crm_version = v where gym_id = g.gym_id;
  insert into public.gym_friend_referrals(enquiry_id, gym_id, member_id, code)
    values (eid, g.gym_id, m.member_id, inv.code);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.page_chat_contact(p_slug text, p_visitor text, p_name text, p_phone text, p_consent boolean,
                                                    p_wants text, p_at bigint, p_sig text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  r public.gym_pages; g public.gyms; c public.gym_page_chats; rec public.crm_records;
  now_s bigint := extract(epoch from now())::bigint; now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
  nm text := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80); ph text := public._norm_phone(p_phone);
  block jsonb; st text; v bigint; d jsonb; wants text;
begin
  if coalesce(p_visitor, '') !~ '^[A-Za-z0-9_-]{8,80}$' then raise exception 'INVALID'; end if;
  if p_at is null or abs(now_s - p_at) > 300
     or not public._phone_sig_ok('pchat.contact.' || coalesce(p_slug, '') || '.' || p_visitor || '.' || p_at, p_sig) then
    raise exception 'BAD_SIG';
  end if;
  r := public._page_chat_gym(p_slug);
  if r.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  if not r.ai_helper then return jsonb_build_object('error', 'OFF'); end if;
  if length(nm) < 2 or nm !~ '[[:alpha:]]' then return jsonb_build_object('error', 'BAD_NAME'); end if;
  if ph is null then return jsonb_build_object('error', 'BAD_PHONE'); end if;
  if p_consent is not true then return jsonb_build_object('error', 'NO_CONSENT'); end if;
  if p_wants not in ('call', 'join') then raise exception 'INVALID'; end if;

  select * into g from public.gyms where gym_id = r.gym_id for update;
  if g.gym_id is null or public._self_join_closed(g) then return jsonb_build_object('error', 'CLOSED'); end if;
  select * into c from public.gym_page_chats where gym_id = g.gym_id and visitor = p_visitor for update;
  if c.chat_id is null then return jsonb_build_object('error', 'NO_CHAT'); end if;
  select * into rec from public.crm_records where gym_id = g.gym_id and kind = 'enquiry' and id = c.enquiry_id and not deleted;
  if rec.id is null then return jsonb_build_object('error', 'NO_CHAT'); end if;
  -- The same daily limits as "Ask the gym" (0080): 3 a day per number.
  if (select count(*) from public.gym_page_asks where phone = ph and created_at > now() - interval '1 day') >= 3 then
    return jsonb_build_object('error', 'TOO_MANY');
  end if;

  block := rec.data->'pageChat';
  wants := case when block->>'wants' = 'join' or p_wants = 'join' then 'join' else 'call' end;
  block := block || jsonb_build_object('wants', wants, 'contactAt', now_ms, 'contactWording', '2026-11-15', 'lastAt', now_ms);
  st := public._page_chat_status(block);
  block := block || jsonb_build_object('status', st, 'needAt', now_ms);
  v := coalesce(g.crm_version, 0) + 1;
  d := rec.data || jsonb_build_object('name', nm, 'phone', '+91' || ph, 'pageChat', block, 'numberNotChecked', true,
                                         'followUpOn', to_char(public._ist_today(), 'YYYY-MM-DD'), 'updatedAt', now_ms);
  update public.crm_records set data = d, version = v, updated_at = now()
   where gym_id = g.gym_id and kind = 'enquiry' and id = rec.id;
  update public.gyms set crm_version = v where gym_id = g.gym_id;
  update public.gym_page_chats set last_at = now() where chat_id = c.chat_id;
  insert into public.gym_page_asks(gym_id, phone) values (g.gym_id, ph);
  perform public._page_chat_alert(g.gym_id, rec.id, d, st);
  return jsonb_build_object('ok', true, 'status', st);
end $$;
