-- 0242 R-1438 (F687, 2 Jan 2027): the front desk tells members in the app first, WhatsApp second.
-- Plan: openspec/changes/app-first-messages (design.md, D1 to D6 and D9).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable: when it stops at the 3 seconds, nothing was changed. Run it again.
-- Apply after 0198, 0205, 0210 and 0239. Deploy the panel first (it hides the app part until these calls are there).
-- Never run 0198, 0196, 0167, 0106 or 0018 again after this file without running this file again.
-- Test: supabase/tests/0242_app_first_messages.sql (red before this file, green after it); two desks at the same moment:
--   scripts/ci/app_first_race.sh; the undo and the file again: scripts/ci/gym_feed_undo.sh.
--
-- WHAT:
--   1. gym_messages.notice (which of the 7 personal messages) and .by_name (who sent it); gym_message_to.body (the words of
--      this one member), .due_key (fees: what was due), .person_no and .roster_id. apart = 'notice': never in the owner's 10
--      a day, never in the 2 and 50 of 0198, always rings.
--   2. desk_notice_look (who gets it in the app, with the words), desk_notice_send, desk_notice_marks (who was told).
--      Owner and front desk; not a trainer.
--   3. member_messages gives the member's own words. A fee message whose amount, pay-by day or UPI ID changed since never
--      shows the old words. owner_messages names the kind and the sender and keeps the owner's older lines.
--   4. The own words go after 90 days (the nightly keep rules), and at once when the message is taken back, the person is
--      deleted, the member leaves the gym, or a member under 18 deletes the shared data. "Seen by x of y" stays right.
--   Not changed: owner_send_message, _message_quiet, _message_apart, hq_push_next, the member app.
--
-- HOW: functions that exist are changed by counted text swaps (0198's way): each old text must be there the expected number
--   of times, or the whole file stops and nothing is changed.
--
-- Undo: the block between UNDO BEGIN and UNDO END, without the "-- " at the start of each line. It empties the own words.
--   The columns and the value 'notice' stay: the messages that went out keep them, and nothing reads them any more.
-- UNDO BEGIN
-- begin;
-- set local lock_timeout = '3s';
-- drop trigger if exists gym_members_notice_left on public.gym_members;
-- do $undo$
-- declare s record; d text; n int;
-- begin
--   for s in select * from public._notice_swaps() order by step desc loop
--     d := pg_get_functiondef(s.fn::regprocedure);
--     n := (length(d) - length(replace(d, s.becomes, ''))) / length(s.becomes);
--     if n <> 1 then raise exception '0242 undo: swap % in % was found % times. Nothing was changed.', s.step, s.fn, n; end if;
--     execute replace(d, s.becomes, s.was);
--   end loop;
--   perform set_config('forgeai.hq', 'on', true);
--   update public.gym_message_to set body = null, due_key = null, roster_id = null
--    where body is not null or due_key is not null or roster_id is not null;
--   perform set_config('forgeai.hq', 'off', true);
-- end $undo$;
-- update public.keep_rules set kind = 'linked', run_fn = null where table_name = 'gym_message_to';
-- drop function if exists public.desk_notice_look(text, text, text, text[]), public.desk_notice_send(text, text, text, text[], text, text),
--   public.desk_notice_marks(text), public._notice_member_left(), public._notice_words_forget(uuid),
--   public._notice_words_gone(uuid, uuid, uuid, text), public._notice_mine(uuid, uuid), public._notice_desk(text),
--   public._notice_ask_ok(text, text, text[]), public._notice_who(uuid, text, text[]), public._notice_full(uuid),
--   public._notice_words(uuid, text[], text, text), public._notice_title(text, text, boolean), public._notice_fixed(text),
--   public._notice_text(text, text, text, text, text, numeric, numeric, date, date, boolean, date), public._notice_is_new(uuid, text),
--   public._notice_due_key(uuid, text), public._notice_due_p(uuid, text), public._notice_fees(uuid, text[]), public._notice_upi(uuid),
--   public._notice_plans(uuid, text[]), public._notice_last_days(uuid, text[]), public._notice_same_day(date, date),
--   public._notice_day(date, text), public._notice_inr(numeric), public._notice_swaps();
-- drop index if exists public.gym_message_to_person;
-- notify pgrst, 'reload schema';
-- commit;
-- UNDO END

begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._message_apart(uuid, text, uuid[], timestamptz)') is null
     or to_regprocedure('public._report_reach(uuid, text)') is null
     or to_regprocedure('public._paid_waiting_p(uuid, text)') is null
     or to_regprocedure('public._message_marks_member_gone()') is null then
    raise exception '0242 needs 0196, 0198, 0205 and 0210 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the columns
-- The same order as the app reads them (the member, the message, its lines), so this file never waits crosswise.
lock table public.gym_members in share row exclusive mode;

alter table public.gym_messages add column if not exists notice text;
alter table public.gym_messages add column if not exists by_name text;
alter table public.gym_messages drop constraint if exists gym_messages_notice_check;
alter table public.gym_messages add constraint gym_messages_notice_check
  check (notice is null or notice in ('fees', 'ending', 'ended', 'birthday', 'welcome', 'away', 'anniversary'));
alter table public.gym_messages drop constraint if exists gym_messages_by_name_check;
alter table public.gym_messages add constraint gym_messages_by_name_check check (length(by_name) <= 40);
alter table public.gym_messages drop constraint if exists gym_messages_apart_check;
alter table public.gym_messages add constraint gym_messages_apart_check check (apart is null or apart in ('person', 'prize', 'notice'));

alter table public.gym_message_to add column if not exists body text;
alter table public.gym_message_to add column if not exists due_key text;
alter table public.gym_message_to add column if not exists person_no int;
alter table public.gym_message_to add column if not exists roster_id text;
alter table public.gym_message_to drop constraint if exists gym_message_to_body_check;
-- 1,000: two languages with a long name and a long UPI ID. The desk's own words stop at 400 (desk_notice_send).
alter table public.gym_message_to add constraint gym_message_to_body_check check (length(body) <= 1000);
create index if not exists gym_message_to_person on public.gym_message_to(roster_id) where roster_id is not null;

-- ------------------------------------------------------------------ 2. small helpers (no grants)
-- ₹1,23,456, with paise only when there are some.
create or replace function public._notice_inr(p_paise numeric) returns text
  language sql immutable set search_path = public as $$
  select '₹' || case when length(q.r) > 3
                     then regexp_replace(left(q.r, length(q.r) - 3), '([0-9])(?=([0-9][0-9])+$)', '\1,', 'g') || ',' || right(q.r, 3)
                     else q.r end
         || case when q.p > 0 then '.' || lpad(q.p::text, 2, '0') else '' end
    from (select trunc(round(p_paise) / 100)::bigint::text as r, mod(round(p_paise), 100)::int as p) q
$$;

-- "5 Jan", "5 जनवरी"; with the year when it is not this year.
create or replace function public._notice_day(p_day date, p_lang text) returns text
  language sql stable set search_path = public as $$
  select extract(day from p_day)::int || ' '
         || (case when p_lang = 'hi'
                  then array['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']
                  else array['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] end)[extract(month from p_day)::int]
         || case when extract(year from p_day) = extract(year from public._ist_today()) then '' else ' ' || extract(year from p_day)::int end
$$;

-- The same day and month; 29 February counts on 28 February in a year without one (isBirthdayToday of the panel).
create or replace function public._notice_same_day(p_day date, p_today date) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(to_char(p_day, 'MMDD') = to_char(p_today, 'MMDD')
                  or (to_char(p_day, 'MMDD') = '0229' and to_char(p_today, 'MMDD') = '0228' and to_char(p_today + 1, 'MMDD') = '0301'), false)
$$;

-- The unpaid plans of these people that are not cancelled. rest_p: price + joining fee - payments that count - money paid
-- online without a receipt (0210). due_now: not booked, and no pay-by day after today. later: a pay-by day after today.
create or replace function public._notice_plans(p_gym uuid, p_people text[])
  returns table(person text, plan_id text, rest_p numeric, due_on date, snooze date, due_now boolean, later boolean)
  language sql stable security definer set search_path = public as $$
  with x as materialized (  -- materialized: each rest is worked out one time
         select ms.data->>'memberId' as person, ms.id as plan_id, public._ist_today() as td,
                 public._iso_day(ms.data->>'startsOn') as starts, public._iso_day(ms.data->>'dueOn') as due_on,
                 public._iso_day(ms.data->>'dueSnoozeUntil') as snooze,
                 coalesce(case when jsonb_typeof(ms.data->'priceP') = 'number' then (ms.data->>'priceP')::numeric end, 0)
                 + coalesce(case when jsonb_typeof(ms.data->'joiningFeeP') = 'number' then (ms.data->>'joiningFeeP')::numeric end, 0)
                 - case when exists (select 1 from public.gym_paid_waiting w where w.gym_id = ms.gym_id and w.membership_id = ms.id)
                        then public._paid_waiting_p(ms.gym_id, ms.id) else 0 end
                 - coalesce((select sum((p.data->>'amountP')::numeric) from public.crm_records p
                              where p.gym_id = ms.gym_id and p.kind = 'payment' and not p.deleted
                                and p.data->>'membershipId' = ms.id and coalesce(p.data->>'voided', 'false') <> 'true'
                                and jsonb_typeof(p.data->'amountP') = 'number'), 0) as rest_p
            from public.crm_records ms
           where ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
             and ms.data->>'memberId' = any(p_people)
             and coalesce(ms.data->>'cancelled', 'false') <> 'true')
  select x.person, x.plan_id, x.rest_p, x.due_on, x.snooze,
         case when x.due_on is not null then x.due_on <= x.td else coalesce(x.starts <= x.td, true) end,
         coalesce(x.due_on > x.td, false)
    from x where x.rest_p > 0
$$;

-- The gym's UPI ID, or null while it has none that works (validUpiId of the panel).
create or replace function public._notice_upi(p_gym uuid) returns text
  language sql stable security definer set search_path = public as $$
  select q.u from (select lower(regexp_replace(coalesce(r.data->>'upiId', ''), '\s', '', 'g')) as u
                     from public.crm_records r where r.gym_id = p_gym and r.kind = 'gym' and not r.deleted) q
   where q.u ~ '^[a-z0-9._-]{2,255}@[a-z][a-z0-9.-]{1,63}$' limit 1
$$;

-- The fees of these people, one line for each, in paise. due_p: due today. later_p: of the plan or plans with the earliest
-- pay-by day after today (later_day). due_key: what a fee message speaks about, the UPI ID and each unpaid plan with its open
-- rest and its pay-by day. The day itself, so the key stays the same when only a day passes. "Remind later" is a note of the
-- desk and not in it.
create or replace function public._notice_fees(p_gym uuid, p_people text[])
  returns table(person text, due_p numeric, later_day date, later_p numeric, due_key text)
  language sql stable security definer set search_path = public as $$
  with upi as materialized (select coalesce(public._notice_upi(p_gym), '') as id),
       plan as materialized (
         select q.*, min(q.due_on) filter (where q.later) over (partition by q.person) as first_later from public._notice_plans(p_gym, p_people) q)
  select a.person, coalesce(sum(q.rest_p) filter (where q.due_now), 0), min(q.first_later),
         coalesce(sum(q.rest_p) filter (where q.later and q.due_on = q.first_later), 0),
         md5((select upi.id from upi) || '|'
             || coalesce(string_agg(q.plan_id || '=' || trim_scale(q.rest_p) || '@' || coalesce(to_char(q.due_on, 'YYYY-MM-DD'), ''), ',' order by q.plan_id), ''))
    from (select distinct u as person from unnest(p_people) u) a left join plan q on q.person = a.person
   group by a.person
$$;
create or replace function public._notice_due_p(p_gym uuid, p_person text) returns numeric
  language sql stable security definer set search_path = public as $$
  select f.due_p from public._notice_fees(p_gym, array[p_person]) f
$$;
create or replace function public._notice_due_key(p_gym uuid, p_person text) returns text
  language sql stable security definer set search_path = public as $$
  select f.due_key from public._notice_fees(p_gym, array[p_person]) f
$$;

-- The last day of these people: of all gym plans that are not cancelled; with none, of the training packs (gymTerms).
create or replace function public._notice_last_days(p_gym uuid, p_people text[]) returns table(person text, last_day date)
  language sql stable security definer set search_path = public as $$
  select x.person, case when bool_or(not x.pack) then max(x.ends) filter (where not x.pack) else max(x.ends) end
    from (select ms.data->>'memberId' as person, public._iso_day(ms.data->>'endsOn') as ends,
                 case when jsonb_typeof(ms.data->'ptSessions') = 'number' then (ms.data->>'ptSessions')::numeric > 0 else false end as pack
            from public.crm_records ms
           where ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
             and ms.data->>'memberId' = any(p_people)
             and coalesce(ms.data->>'cancelled', 'false') <> 'true') x
   group by x.person
$$;

-- Joined in the past 30 days (SETTLING_IN_DAYS of the panel).
create or replace function public._notice_is_new(p_gym uuid, p_person text) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select public._ist_today() - public._iso_day(r.data->>'joinedOn') <= 30 from public.crm_records r
                    where r.gym_id = p_gym and r.kind = 'member' and r.id = p_person and not r.deleted), false)
$$;

-- The same title for everybody in the send; never an amount. Language "both": the English one.
create or replace function public._notice_title(p_kind text, p_lang text, p_new boolean) returns text
  language sql immutable set search_path = public as $$
  select case when p_lang = 'hi' then
      case p_kind when 'fees' then 'आपकी जिम फ़ीस बाक़ी है'
                  when 'ending' then 'जिम प्लान रिन्यू करने का समय'
                  when 'ended' then 'आपका प्लान ख़त्म हो गया है'
                  when 'birthday' then 'जन्मदिन की शुभकामनाएँ!'
                  when 'welcome' then 'जिम में आपका स्वागत है!'
                  when 'away' then case when p_new then 'आपकी ट्रेनिंग कैसी चल रही है?' else 'जिम में आपकी कमी महसूस हो रही है' end
                  when 'anniversary' then 'हमारे साथ ट्रेनिंग के लिए शुक्रिया' end
    else
      case p_kind when 'fees' then 'Your gym fee is due'
                  when 'ending' then 'Time to renew your gym plan'
                  when 'ended' then 'Your plan has ended'
                  when 'birthday' then 'Happy birthday!'
                  when 'welcome' then 'Welcome to the gym!'
                  when 'away' then case when p_new then 'How is your training going?' else 'We miss you at the gym' end
                  when 'anniversary' then 'Thank you for training with us' end
    end
$$;

-- The body of the message row. It names nobody; only the owner's list and the pop-up sender have it.
create or replace function public._notice_fixed(p_lang text) returns text
  language sql immutable set search_path = public as $$
  select case p_lang when 'en' then 'Ask at the front desk for the details.'
                     when 'hi' then 'ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।'
                     else 'Ask at the front desk for the details.' || E'\n\n' || 'ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।' end
$$;

-- The words that one person reads (design D6), from what is known about them.
create or replace function public._notice_text(p_kind text, p_lang text, p_name text, p_gym_name text, p_upi text, p_due numeric, p_later numeric, p_later_day date,
                                               p_last_day date, p_new boolean, p_joined date) returns text
  language plpgsql stable set search_path = public as $$
declare
  hi boolean := p_lang = 'hi';
  td date := public._ist_today();
  n text; hello text; gym text; upi text := p_upi; amount numeric; day date; years int;
begin
  if p_lang = 'both' then
    return public._notice_text(p_kind, 'en', p_name, p_gym_name, p_upi, p_due, p_later, p_later_day, p_last_day, p_new, p_joined) || E'\n\n'
      || public._notice_text(p_kind, 'hi', p_name, p_gym_name, p_upi, p_due, p_later, p_later_day, p_last_day, p_new, p_joined);
  end if;
  -- The first word of the name that is not a title.
  select w.word into n from regexp_split_to_table(btrim(coalesce(p_name, '')), '\s+') with ordinality w(word, nr)
   where w.word <> '' and w.word !~* '^(mr|mrs|ms|dr|shri|smt|sri)\.?$' order by w.nr limit 1;
  hello := case when hi then 'नमस्ते ' || coalesce(n || ' ', '') || 'जी,' else 'Hi' || coalesce(' ' || n, '') || ',' end;

  if p_kind = 'fees' then
    amount := p_due;
    if amount > 0 then
      return case when hi then hello || ' आपकी ' || public._notice_inr(amount) || ' फ़ीस बाक़ी है। कृपया डेस्क पर ' || case when upi is null then '' else 'या UPI से ' end
                               || 'जमा करें। अगर जमा कर दी है, तो धन्यवाद।'
                  else hello || ' ' || public._notice_inr(amount) || ' of your fees is due. Please pay at the front desk' || case when upi is null then '' else ' or on UPI' end
                       || '. If you have already paid, thank you.' end || coalesce(E'\n' || 'UPI ID: ' || upi, '');
    end if;
    -- Nothing is due now: the plan or plans with the earliest pay-by day.
    day := p_later_day; amount := p_later;
    return case when hi then hello || ' कृपया अपनी ' || public._notice_inr(amount) || ' फ़ीस ' || public._notice_day(day, 'hi') || ' तक जमा करें।'
                else hello || ' please pay ' || public._notice_inr(amount) || ' of your fees by ' || public._notice_day(day, 'en') || '.' end || coalesce(E'\n' || 'UPI ID: ' || upi, '');
  end if;

  if p_kind in ('ending', 'ended') then
    day := p_last_day;
    if p_kind = 'ended' then
      return case when hi then hello || ' आपका प्लान ' || public._notice_day(day, 'hi') || ' को ख़त्म हो गया। जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए।'
                  else hello || ' your plan ended on ' || public._notice_day(day, 'en') || '. We miss you at the gym. Renew and come back any day.' end;
    end if;
    return case when hi then hello || ' आपका प्लान ' || case when day = td then 'आज' else public._notice_day(day, 'hi') || ' को' end
                             || ' ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।'
                else hello || ' your plan ends ' || case when day = td then 'today' else 'on ' || public._notice_day(day, 'en') end
                     || '. Renew at the front desk to keep training without a break.' end;
  end if;

  if p_kind = 'birthday' then
    return case when hi then 'जन्मदिन की बहुत-बहुत शुभकामनाएँ' || coalesce(', ' || n || ' जी', '') || '! आपका साल शानदार रहे।'
                else 'Happy birthday' || coalesce(', ' || n, '') || '! Wishing you a great year and great workouts.' end;
  end if;

  if p_kind = 'away' then
    if p_new then
      return case when hi then hello || ' आपकी ट्रेनिंग कैसी चल रही है? शुरू करने में मदद चाहिए तो जिम में हमसे पूछिए।'
                  else hello || ' how is your training going? If you need help to start, ask us at the gym.' end;
    end if;
    return case when hi then hello || ' आप कुछ दिनों से जिम नहीं आए। सब ठीक है? जल्द मिलते हैं।'
                else hello || ' we haven’t seen you at the gym for some time. All well? See you soon.' end;
  end if;

  -- The gym's name; null while it is empty or still the name that the panel starts with.
  gym := nullif(btrim(p_gym_name), '');
  if lower(gym) = 'my gym' then gym := null; end if;
  if p_kind = 'welcome' then
    return case when hi then hello || ' ' || coalesce(gym, 'जिम') || ' में आपका स्वागत है! जिम में मिलते हैं।'
                else hello || ' welcome to ' || coalesce(gym, 'the gym') || '! See you at the gym.' end;
  end if;
  if p_kind = 'anniversary' then
    years := extract(year from td)::int - extract(year from p_joined)::int;
    return case when hi then hello || ' आज ' || coalesce(gym || ' के साथ', 'जिम में') || case when years = 1 then ' आपका 1 साल पूरा हुआ' else ' आपके ' || years || ' साल पूरे हुए' end
                             || '। हमारे साथ ट्रेनिंग के लिए शुक्रिया!'
                else hello || ' today you complete ' || case when years = 1 then '1 year' else years || ' years' end || ' ' || coalesce('with ' || gym, 'at the gym')
                     || '. Thank you for training with us!' end;
  end if;
  raise exception 'INVALID';
end $$;

-- The words of each of these people, and for fees the key of what is due. Everything is read one time for the whole list.
create or replace function public._notice_words(p_gym uuid, p_people text[], p_kind text, p_lang text) returns table(person text, words text, due_key text)
  language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  td date := public._ist_today();
  upi text := case when p_kind = 'fees' then public._notice_upi(p_gym) end;
  gym text := (select g.name from public.gyms g where g.gym_id = p_gym);
begin
  return query
  with fees as materialized (select * from public._notice_fees(p_gym, case when p_kind = 'fees' then p_people else '{}' end)),
       ends as materialized (select * from public._notice_last_days(p_gym, case when p_kind in ('ending', 'ended') then p_people else '{}' end)),
       who as materialized (select r.id, r.data->>'fullName' as full_name, public._iso_day(r.data->>'joinedOn') as joined
                              from public.crm_records r where r.gym_id = p_gym and r.kind = 'member' and not r.deleted and r.id = any(p_people))
  select w.id, public._notice_text(p_kind, p_lang, w.full_name, gym, upi, f.due_p, f.later_p, f.later_day, e.last_day, coalesce(td - w.joined <= 30, false), w.joined), f.due_key
    from who w left join fees f on f.person = w.id left join ends e on e.person = w.id;
end $$;

-- ------------------------------------------------------------------ 3. who gets it (design D2)
-- One line for each person, in the order that was asked; the first state that fits. For one person alone "later" and
-- "snoozed" are not used. apps = the app entries that get it: the same as _roster_app_members (0073, 0105, 0121), and
-- no_app = the same as _report_reach (0205), worked out one time for the whole list. got = how many messages of this gym
-- reached this person today.
create or replace function public._notice_who(p_gym uuid, p_kind text, p_people text[])
  returns table(nr int, id text, state text, pay_by date, got int, apps uuid[])
  language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  td date := public._ist_today();
  day_start timestamptz := public._ist_today()::timestamp at time zone 'Asia/Kolkata';
  one boolean := (select count(distinct u) from unnest(p_people) u) = 1;
  fee boolean := p_kind = 'fees';
  plan boolean := p_kind in ('ending', 'ended');
begin
  return query
  with ask as materialized (
    select min(u.n)::int as nr, u.id from unnest(p_people) with ordinality u(id, n) where u.id is not null group by u.id
  ), person as materialized (
    select r.id, coalesce(r.data->>'archived', 'false') = 'true' as arch, public._norm_phone(r.data->>'phone') as ph, r.data->>'fullName' as full_name,
           r.data->>'dateOfBirth' as born, r.data->>'joinedOn' as joined
      from public.crm_records r where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
  ), num as materialized (  -- how many people share a number
    select p.ph, count(*) as n, min(p.id) as only_id from person p where p.ph is not null and not p.arch group by p.ph
  ), entry as materialized (
    select gm.member_id, gm.roster_id, gm.name, gm.phone_checked_at, gm.joined_at, gm.last_seen, public._norm_phone(gm.checkin_phone) as ph,
           exists (select 1 from public.member_push_tokens t where t.member_id = gm.member_id and t.gym_id = p_gym) as rings
      from public.gym_members gm where gm.gym_id = p_gym and gm.left_at is null and gm.checkin_phone is not null
  ), known as materialized (  -- the person that the app entry remembers, while the number is still theirs
    select e.member_id, p.id from entry e join person p on p.id = e.roster_id and p.ph = e.ph and not p.arch
  ), stand_in as materialized (  -- the remembered person is gone: the only one on the number with the same first name
    select e.member_id, min(p.id) as id
      from entry e join person p on p.ph = e.ph and not p.arch
     where e.roster_id is not null and not exists (select 1 from known k where k.member_id = e.member_id)
       and public._first_name_key(p.full_name) = public._first_name_key(e.name)
     group by e.member_id having count(*) = 1
  ), pick as materialized (
    select e.member_id, e.roster_id, e.joined_at, e.last_seen, e.rings, s.n as sharing,
           case when e.roster_id is not null then coalesce(k.id, i.id)
                when s.n = 1 and e.phone_checked_at is not null then s.only_id end as who
      from entry e join num s on s.ph = e.ph left join known k on k.member_id = e.member_id left join stand_in i on i.member_id = e.member_id
  ), mine as materialized (
    select k.who, bool_or(k.roster_id is null or k.sharing <= 1 or k.roster_id = k.who) as reach,
           array_agg(k.member_id) filter (where k.rings) as apps, max(k.last_seen) filter (where k.rings) as seen_at
      from pick k where k.who = any(p_people) group by k.who
  ), fees as materialized (
    select q.person, bool_or(q.due_now) as due, min(q.due_on) filter (where q.later) as later_day,
           coalesce(bool_and(coalesce(q.snooze > td, false)) filter (where q.due_now), false) as noted, min(q.snooze) filter (where q.due_now) as note_day
      from public._notice_plans(p_gym, case when fee then p_people else '{}' end) q group by q.person
  ), ends as materialized (
    select l.person, l.last_day from public._notice_last_days(p_gym, case when plan then p_people else '{}' end) l
  ), told as materialized (
    select distinct t.roster_id from public.gym_messages m join public.gym_message_to t on t.message_id = m.message_id
     where m.gym_id = p_gym and m.notice = p_kind and m.withdrawn_at is null and m.created_at >= day_start and t.roster_id is not null
  ), today as materialized (
    select m.message_id, m.to_group, coalesce(m.send_at, m.created_at) as at from public.gym_messages m
     where m.gym_id = p_gym and m.withdrawn_at is null and coalesce(m.send_at, m.created_at) >= day_start and coalesce(m.send_at, m.created_at) <= now()
  ), hits as materialized (
    select h.who, count(*)::int as n from (
      select k.who, m.message_id from pick k join today m on not m.to_group and m.at >= k.joined_at where k.who = any(p_people)
      union
      select k.who, m.message_id from today m join public.gym_message_to t on t.message_id = m.message_id
        join pick k on k.member_id = t.member_id and m.at >= k.joined_at where m.to_group and k.who = any(p_people)) h
     group by h.who
  ), line as (
    select a.nr, a.id, mine.apps, coalesce(hits.n, 0) as got, fees.later_day, fees.note_day,
           case when p.id is null then 'gone'
                when fee and not coalesce(fees.due, false) and fees.later_day is null then 'paid'
                when fee and not coalesce(fees.due, false) and not one then 'later'
                when fee and fees.due and fees.noted and not one then 'snoozed'
                when p_kind = 'ending' and ends.last_day > td + 15 then 'renewed'
                when p_kind = 'ended' and ends.last_day > td then 'renewed'
                when p_kind = 'ending' and coalesce(ends.last_day < td, true) then 'not_now'
                when p_kind = 'ended' and coalesce(ends.last_day = td, true) then 'not_now'
                when p_kind = 'birthday' and not public._notice_same_day(public._iso_day(p.born), td) then 'not_now'
                when p_kind = 'anniversary' and (not public._notice_same_day(public._iso_day(p.joined), td)
                  or extract(year from public._iso_day(p.joined)) >= extract(year from td)) then 'not_now'
                when told.roster_id is not null then 'told'
                when p.arch then 'archived'
                when not coalesce(mine.reach, false) then 'no_app'
                when mine.apps is null then 'no_popup'
                when mine.seen_at < now() - interval '7 days' then 'not_seen'
                else 'app' end as state
      from ask a left join person p on p.id = a.id left join mine on mine.who = a.id left join fees on fees.person = a.id
           left join ends on ends.person = a.id left join told on told.roster_id = a.id left join hits on hits.who = a.id
  )
  select l.nr, l.id, l.state, case l.state when 'later' then l.later_day when 'snoozed' then l.note_day end,
         case when l.state = 'app' then l.got end, case when l.state in ('app', 'not_seen') then l.apps end
    from line l order by l.nr;
end $$;

-- The safety stop: 300 sends of a gym on one India day, taken-back ones too. Only against a fault or a stolen sign-in.
create or replace function public._notice_full(p_gym uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select count(*) >= 300 from public.gym_messages m
   where m.gym_id = p_gym and m.apart = 'notice' and m.created_at >= public._ist_today()::timestamp at time zone 'Asia/Kolkata'
$$;

-- ------------------------------------------------------------------ 4. the three calls of the panel
-- The gym of this key: owner or front desk. A trainer is refused.
create or replace function public._notice_desk(p_key text) returns uuid
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key);
begin
  if st.staff_id is not null and st.role <> 'owner' and exists (select 1 from public.gym_trainers t where t.staff_id = st.staff_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  return g;
end $$;

create or replace function public._notice_ask_ok(p_kind text, p_lang text, p_people text[]) returns void
  language plpgsql immutable set search_path = public as $$
begin
  if p_kind is null or p_kind not in ('fees', 'ending', 'ended', 'birthday', 'welcome', 'away', 'anniversary')
     or p_lang is null or p_lang not in ('en', 'hi', 'both')
     or coalesce(cardinality(p_people), 0) not between 1 and 1000 or array_position(p_people, null) is not null then
    raise exception 'INVALID';
  end if;
end $$;

-- {ok, title, full, people: [{id, state, body, payBy, got}]}; body and got only for state 'app', payBy for later and snoozed.
create or replace function public.desk_notice_look(p_key text, p_kind text, p_lang text, p_people text[]) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._notice_desk(p_key); people jsonb;
begin
  perform public._notice_ask_ok(p_kind, p_lang, p_people);
  with who as materialized (select * from public._notice_who(g, p_kind, p_people)),
       said as materialized (select * from public._notice_words(g, array(select w.id from who w where w.state = 'app'), p_kind, p_lang))
  select jsonb_agg(jsonb_build_object('id', w.id, 'state', w.state, 'body', s.words, 'payBy', w.pay_by, 'got', w.got) order by w.nr)
    into people from who w left join said s on s.person = w.id;
  return jsonb_build_object('ok', true, 'full', public._notice_full(g), 'people', people,
    'title', public._notice_title(p_kind, p_lang, jsonb_array_length(people) = 1 and public._notice_is_new(g, p_people[1])));
end $$;

-- {ok, messageId, sent, notSent: [{id, state, payBy}], again}. The states and the words are worked out again here, under the gym's
-- row lock: the amount is the one of this second, and two desks never tell the same person twice.
create or replace function public.desk_notice_send(p_key text, p_kind text, p_lang text, p_people text[], p_once text, p_text text default null)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  g uuid := public._notice_desk(p_key);
  st public.gym_staff := public._staff(p_key);
  who text := coalesce(st.staff_id::text, 'owner');
  own text := btrim(p_text, E' \t\r\n');
  single boolean := (select count(distinct u) from unnest(p_people) u) = 1;
  prev jsonb; answer jsonb; seen jsonb; n int; hold text; mid uuid;
begin
  perform public._notice_ask_ok(p_kind, p_lang, p_people);
  if coalesce(btrim(p_once), '') = '' then raise exception 'INVALID'; end if;
  -- Own words: for exactly one person, so nobody can send free text to a list.
  if p_text is not null and (not single or length(own) not between 1 and 400) then raise exception 'INVALID'; end if;
  -- The gym's row BEFORE the once key: a new key holds the gym's row a little (its foreign key), so two desks with two new keys
  -- would each wait for the other one, and one of them would fail (deadlock; found by app_first_race.sh).
  select x.status into hold from public.gyms x where x.gym_id = g for update;
  prev := public._once_begin('desk_notice_send', p_once, g, who);
  if prev is not null then return prev || jsonb_build_object('again', true); end if;

  if hold = 'suspended' then raise exception 'SUSPENDED'; end if;
  if public._notice_full(g) then raise exception 'TOO_MANY'; end if;

  select jsonb_agg(jsonb_build_object('nr', w.nr, 'id', w.id, 'state', w.state, 'payBy', w.pay_by, 'apps', w.apps) order by w.nr), count(*) filter (where w.state = 'app')
    into seen, n from public._notice_who(g, p_kind, p_people) w;
  if n > 0 then
    insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart, notice, by_name)
      values (g, case when p_kind in ('fees', 'ending', 'ended') then 'reminder' else 'announcement' end,
              public._notice_title(p_kind, p_lang, single and public._notice_is_new(g, p_people[1])), public._notice_fixed(p_lang), n, true, 'notice', p_kind,
              left(btrim(st.name), 40))
      returning message_id into mid;
    with gets as materialized (
      select e->>'id' as id, e->'apps' as apps, row_number() over (order by (e->>'nr')::int)::int as no
        from jsonb_array_elements(seen) e where e->>'state' = 'app'
    ), said as materialized (
      select * from public._notice_words(g, array(select x.id from gets x), p_kind, p_lang)
    ), person as materialized (
      select x.id, x.apps, x.no, coalesce(own, s.words) as words, s.due_key from gets x left join said s on s.person = x.id)
    insert into public.gym_message_to(message_id, member_id, body, due_key, person_no, roster_id)
      select mid, a::uuid, p.words, p.due_key, p.no, p.id from person p, jsonb_array_elements_text(p.apps) a;
  end if;
  answer := jsonb_build_object('ok', true, 'messageId', mid, 'sent', n, 'again', false,
    'notSent', coalesce((select jsonb_agg(jsonb_build_object('id', e->>'id', 'state', e->>'state', 'payBy', e->'payBy') order by (e->>'nr')::int)
                           from jsonb_array_elements(seen) e where e->>'state' <> 'app'), '[]'::jsonb));
  perform public._once_done('desk_notice_send', p_once, g, who, answer);
  return answer;
end $$;

-- The newest of these messages for each person in the last 3 days (the shape of desk_message_marks, 0196).
create or replace function public.desk_notice_marks(p_key text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._notice_desk(p_key);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('memberId', x.roster_id, 'kind', x.notice, 'at', floor(extract(epoch from x.created_at) * 1000)::bigint, 'byName', x.by_name)
                     order by x.created_at desc, x.roster_id)
      from (select distinct on (t.roster_id) t.roster_id, m.notice, m.created_at, m.by_name
              from public.gym_messages m join public.gym_message_to t on t.message_id = m.message_id
             where m.gym_id = g and m.notice is not null and m.withdrawn_at is null and m.created_at > now() - interval '3 days' and t.roster_id is not null
             order by t.roster_id, m.created_at desc, m.message_id) x), '[]'::jsonb);
end $$;

-- ------------------------------------------------------------------ 5. what the member reads
-- The member's own words of one message. quiet: older than 24 hours, or a fee message whose key is another one now (never
-- because nothing is due today: "please pay by 15 Jan" must ring). With another key the old words never show again.
create or replace function public._notice_mine(p_message uuid, p_member uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare m public.gym_messages; t public.gym_message_to; en text; hi text;
begin
  select * into m from public.gym_messages x where x.message_id = p_message;
  select * into t from public.gym_message_to x where x.message_id = p_message and x.member_id = p_member;
  if m.notice = 'fees' and t.due_key is distinct from public._notice_due_key(m.gym_id, t.roster_id) then
    if public._notice_due_p(m.gym_id, t.roster_id) > 0 then
      en := 'This message is out of date. Ask at the front desk what is due now.';
      hi := 'यह मैसेज पुराना हो गया है। अभी कितनी फ़ीस बाक़ी है, फ्रंट डेस्क पर पूछें।';
    else
      en := 'No fee is due now. Thank you.';
      hi := 'अभी कोई फ़ीस बाक़ी नहीं है। धन्यवाद।';
    end if;
    return jsonb_build_object('seen', true, 'quiet', true,
      'body', case m.body when public._notice_fixed('en') then en when public._notice_fixed('hi') then hi else en || E'\n\n' || hi end);
  end if;
  return jsonb_build_object('body', t.body) || case when m.created_at < now() - interval '24 hours' then '{"quiet": true}'::jsonb else '{}'::jsonb end;
end $$;

-- ------------------------------------------------------------------ 6. the own words go away (design D9)
-- Empties the lines of one message, of one app member, or of one person of a gym. Also in a gym on hold (0027), else a
-- member could not leave it. person_no stays: "Seen by x of y" counts it.
create or replace function public._notice_words_gone(p_gym uuid, p_message uuid, p_member uuid, p_person text) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare had text := coalesce(nullif(current_setting('forgeai.hq', true), ''), 'off');
begin
  perform set_config('forgeai.hq', 'on', true);
  if p_message is not null then
    update public.gym_message_to set body = null, due_key = null, roster_id = null
     where message_id = p_message and (body is not null or due_key is not null or roster_id is not null);
  elsif p_member is not null then
    update public.gym_message_to set body = null, due_key = null, roster_id = null
     where member_id = p_member and (body is not null or due_key is not null or roster_id is not null);
  elsif p_person is not null then
    update public.gym_message_to t set body = null, due_key = null, roster_id = null
      from public.gym_messages m where t.roster_id = p_person and m.message_id = t.message_id and m.gym_id = p_gym;
  end if;
  perform set_config('forgeai.hq', had, true);
end $$;

-- The nightly keep rule (0136) calls it for every gym: the own words stay for 90 days after the send.
create or replace function public._notice_words_forget(p_gym uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare had text := coalesce(nullif(current_setting('forgeai.hq', true), ''), 'off');
begin
  perform set_config('forgeai.hq', 'on', true);
  update public.gym_message_to t set body = null, due_key = null, roster_id = null
    from public.gym_messages m
   where m.gym_id = p_gym and m.notice is not null and m.created_at < now() - interval '90 days' and t.message_id = m.message_id
     and (t.body is not null or t.due_key is not null or t.roster_id is not null);
  perform set_config('forgeai.hq', had, true);
end $$;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_message_to', 'gym_fn', null, null, '_notice_words_forget', null)
  on conflict (table_name) do update set kind = excluded.kind, age_column = null, keep_days = null, run_fn = excluded.run_fn;

-- A member leaves the gym in the app, by any way. A new install that joins up with the old one (0151) moved its lines first.
create or replace function public._notice_member_left() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._notice_words_gone(null, null, new.member_id, null);
  return null;
end $$;
create or replace trigger gym_members_notice_left after update of left_at on public.gym_members
  for each row when (new.left_at is not null and old.left_at is null)
  execute function public._notice_member_left();

-- ------------------------------------------------------------------ 7. the swaps in functions that exist
create or replace function public._notice_swaps() returns table(step int, fn text, was text, becomes text)
  language sql immutable set search_path = public as $sw$
  values
    -- 0106: the member's own words; a message whose words were emptied is not in the inbox any more
    (1, 'public.member_messages(text)',
     'where s.message_id = m.message_id and s.member_id = mem.member_id)) as j',
     'where s.message_id = m.message_id and s.member_id = mem.member_id)) || case when m.notice is null then ''{}''::jsonb else public._notice_mine(m.message_id, mem.member_id) end as j'),
    (2, 'public.member_messages(text)',
     'and (not m.to_group or exists (select 1 from public.gym_message_to t where t.message_id = m.message_id and t.member_id = mem.member_id))',
     'and (not m.to_group or exists (select 1 from public.gym_message_to t where t.message_id = m.message_id and t.member_id = mem.member_id and (m.notice is null or t.body is not null)))'),
    -- 0025 and 0198: the owner's list. Two phones of one person are one; three groups of 100
    (3, 'public.owner_messages(text)',
     'case when m.to_group then',
     'case when m.notice is not null then (select count(distinct coalesce(t.person_no::text, t.member_id::text)) from public.gym_message_seen s join public.gym_message_to t on t.message_id = s.message_id and t.member_id = s.member_id where s.message_id = m.message_id) when m.to_group then'),
    (4, 'public.owner_messages(text)',
     '''apart'', m.apart) as j',
     '''apart'', m.apart, ''notice'', m.notice, ''byName'', m.by_name) as j'),
    (5, 'public.owner_messages(text)',
     'partition by z.apart is null order by',
     'partition by z.apart is null, z.apart = ''notice'' order by'),
    (6, 'public.owner_messages(text)', 'limit 200) x', 'limit 300) x'),
    -- 0018: taking a message back empties the own words
    (7, 'public.owner_withdraw_message(text, uuid)',
     'if not found then raise exception ''GONE''; end if;',
     'if not found then raise exception ''GONE''; end if; perform public._notice_words_gone(null, p_message, null, null);'),
    -- 0196: a person deleted from the list
    (8, 'public._message_marks_member_gone()',
     'return null;',
     'perform public._notice_words_gone(old.gym_id, null, null, old.id); return null;'),
    -- 0167: a member under 18 deletes the shared data
    (9, 'public.gym_member_under18_delete(text)',
     'delete from public.member_push_tokens where member_id = m.member_id;',
     'delete from public.member_push_tokens where member_id = m.member_id; perform public._notice_words_gone(null, null, m.member_id, null);')
$sw$;

do $mig$
declare s record; d text; n int;
begin
  for s in select * from public._notice_swaps() order by step loop
    d := pg_get_functiondef(s.fn::regprocedure);
    n := (length(d) - length(replace(d, s.becomes, ''))) / length(s.becomes);
    if n = 1 then continue; end if;  -- this file ran before
    if n <> 0 then raise exception '0242: swap % in % was found % times. Nothing was changed.', s.step, s.fn, n; end if;
    n := (length(d) - length(replace(d, s.was, ''))) / length(s.was);
    if n <> 1 then raise exception '0242: swap % in %: its old text was expected 1 time and found % times. Nothing was changed.', s.step, s.fn, n; end if;
    execute replace(d, s.was, s.becomes);
  end loop;
end $mig$;

-- ------------------------------------------------------------------ 8. grants: only the three calls
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_notice\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
revoke all on function public.desk_notice_look(text, text, text, text[]) from public;
revoke all on function public.desk_notice_send(text, text, text, text[], text, text) from public;
revoke all on function public.desk_notice_marks(text) from public;
grant execute on function public.desk_notice_look(text, text, text, text[]) to anon, authenticated;
grant execute on function public.desk_notice_send(text, text, text, text[], text, text) to anon, authenticated;
grant execute on function public.desk_notice_marks(text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
