-- R-1438 (F687, 0242): the front desk sends the personal messages (fees, plan ending, birthday, ...) in the app.
-- Runs in CI after every migration (scripts/ci/db_checks.sh); pasted into the SQL Editor it always ends in an error and so
-- changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: ..." (label:what came back). Made-up gyms only.
-- Each part names its requirement in openspec/changes/app-first-messages/specs. now() stands still in one run, so time
-- passes by making a message older, or by giving the server another day (t242_today; undone at the end).
-- Not here: two desks at the same moment (scripts/ci/app_first_race.sh), the undo (scripts/ci/gym_feed_undo.sh).

drop table if exists pg_temp.t242_log;
create temp table t242_log(nr serial, label text, bad text);

create or replace function pg_temp.t242_ck(p_label text, p_got text, p_want text) returns void
  language sql as $$
  insert into t242_log(label, bad) values (p_label, case when p_got is distinct from p_want then coalesce(p_got, 'null') end)
$$;

create or replace function pg_temp.t242_run(q text) returns text
  language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- The server's "today" is this day from now on.
create or replace function pg_temp.t242_today(p_day date) returns void
  language plpgsql as $$
begin
  execute format('create or replace function public._ist_today() returns date language sql stable set search_path = public as %L',
                 format('select date %L', p_day));
end $$;

create or replace function pg_temp.t242_gym(p_name text, p_code text) returns uuid
  language plpgsql as $$
declare g uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values (p_name, p_code, 1) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t242-own-' || p_code));
  return g;
end $$;

-- The key of this person's app (the 2nd phone has p_nr 2).
create or replace function pg_temp.t242_key(p_gym uuid, p_id text, p_nr int default 1) returns text
  language sql as $$ select 't242-' || p_gym || '-' || p_id || '-' || p_nr $$;

create or replace function pg_temp.t242_phone(p_gym uuid, p_id text, p_name text, p_phone text, p_nr int default 1,
                                              p_rings boolean default true, p_checked boolean default true, p_roster text default null)
  returns uuid language plpgsql as $$
declare m uuid; k text := pg_temp.t242_key(p_gym, p_id, p_nr);
begin
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone_checked_at, roster_id, joined_at, last_seen)
    values (p_gym, p_name, public._hash_key(k), p_phone, case when p_checked then now() end, p_roster, now() - interval '200 days', now())
    returning member_id into m;
  if p_rings then perform public.member_save_push_token(k, 't242-token-' || replace(m::text, '-', '')); end if;
  return m;
end $$;

create or replace function pg_temp.t242_person(p_gym uuid, p_id text, p_name text, p_phone text, p_more jsonb default '{}', p_app boolean default true)
  returns uuid language plpgsql as $$
begin
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'member', p_id,
    jsonb_build_object('fullName', p_name, 'phone', p_phone, 'joinedOn', '2024-01-10') || p_more, 1);
  if p_app then return pg_temp.t242_phone(p_gym, p_id, p_name, p_phone); end if;
  return null;
end $$;

-- A plan: p_from and p_to in days from today, the price in rupees.
create or replace function pg_temp.t242_plan(p_gym uuid, p_id text, p_person text, p_rupees numeric, p_from int, p_to int, p_more jsonb default '{}')
  returns void language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'membership', p_id,
    jsonb_build_object('memberId', p_person, 'planName', 'Gold', 'priceP', p_rupees * 100, 'joiningFeeP', 0, 'cancelled', false,
      'startsOn', to_char((now() at time zone 'Asia/Kolkata')::date + p_from, 'YYYY-MM-DD'),
      'endsOn', to_char((now() at time zone 'Asia/Kolkata')::date + p_to, 'YYYY-MM-DD')) || p_more, 1)
$$;

create or replace function pg_temp.t242_pay(p_gym uuid, p_id text, p_person text, p_plan text, p_rupees numeric, p_voided boolean default false)
  returns void language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'payment', p_id,
    jsonb_build_object('memberId', p_person, 'membershipId', p_plan, 'amountP', p_rupees * 100, 'voided', p_voided,
      'paidOn', to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD')), 1)
$$;

create or replace function pg_temp.t242_set(p_gym uuid, p_kind text, p_id text, p_more jsonb) returns void
  language sql as $$
  update public.crm_records set data = data || p_more where gym_id = p_gym and kind = p_kind and id = p_id
$$;

-- "due:app later:later@2027-01-15 ..." in the order that was asked.
create or replace function pg_temp.t242_states(p_gym uuid, p_kind text, p_people text[]) returns text
  language plpgsql as $$
begin
  return (select string_agg(w.id || ':' || w.state || coalesce('@' || w.pay_by, ''), ' ' order by w.nr)
            from public._notice_who(p_gym, p_kind, p_people) w);
end $$;

create or replace function pg_temp.t242_look(p_key text, p_kind text, p_lang text, p_people text[]) returns jsonb
  language plpgsql as $$
begin
  return public.desk_notice_look(p_key, p_kind, p_lang, p_people);
exception when others then
  return jsonb_build_object('err', sqlerrm);
end $$;

-- The words that one person would read.
create or replace function pg_temp.t242_words(p_key text, p_kind text, p_lang text, p_person text) returns text
  language sql as $$
  select coalesce(x->>'err', x->'people'->0->>'body', x->'people'->0->>'state')
    from pg_temp.t242_look(p_key, p_kind, p_lang, array[p_person]) x
$$;

create or replace function pg_temp.t242_send(p_key text, p_kind text, p_lang text, p_people text[], p_once text default null, p_text text default null)
  returns jsonb language plpgsql as $$
begin
  return public.desk_notice_send(p_key, p_kind, p_lang, p_people, coalesce(p_once, 't242-' || gen_random_uuid()), p_text);
exception when others then
  return jsonb_build_object('err', sqlerrm);
end $$;

-- "3 son:no_app paid:paid", or the error.
create or replace function pg_temp.t242_say(r jsonb) returns text
  language sql as $$
  select coalesce(r->>'err', r->>'sent' || coalesce((select string_agg(' ' || (x->>'id') || ':' || (x->>'state'), '' order by n)
                                                       from jsonb_array_elements(r->'notSent') with ordinality e(x, n)), ''))
$$;

-- What stands in the inbox of this app for this message: words | seen | quiet; "gone" when it is not there.
create or replace function pg_temp.t242_inbox(p_key text, p_message text) returns text
  language sql as $$
  select coalesce((select (x->>'body') || ' | ' || (x->>'seen') || ' | ' || (x->>'quiet')
                     from jsonb_array_elements(public.member_messages(p_key)) x where x->>'id' = p_message), 'gone')
$$;

-- "ring" = the phones get it at once; what stands in the job when not.
create or replace function pg_temp.t242_rings(p_message text) returns text
  language sql as $$
  select case when m.quiet then 'quiet' else 'ring' end || '/' || coalesce((select coalesce(j.why_done, 'due') from public.push_jobs j
           where j.kind = 'message' and j.ref_id = m.message_id), 'no job')
    from public.gym_messages m where m.message_id = p_message::uuid
$$;

-- An ordinary message of the owner: "ring/due" and so on, or the error.
create or replace function pg_temp.t242_owner(p_key text, p_kind text, p_title text, p_to uuid[] default null) returns text
  language plpgsql as $$
declare r jsonb;
begin
  r := public.owner_send_message(p_key, p_kind, p_title, '', p_to, null);
  return pg_temp.t242_rings(r->>'id') || '/' || coalesce(r->>'apart', '-');
exception when others then
  return sqlerrm;
end $$;

-- "2 of 2 lines empty": the lines of this message with no words, no key and no person; the numbers stay.
create or replace function pg_temp.t242_empty(p_message text) returns text
  language sql as $$
  select count(*) filter (where t.body is null and t.due_key is null and t.roster_id is null) || ' of ' || count(*)
         || case when count(*) = count(t.person_no) then '' else ' (a number is lost)' end
    from public.gym_message_to t where t.message_id = p_message::uuid
$$;

-- The line of the owner's list: seen of recipients, kind, who sent it.
create or replace function pg_temp.t242_sent(p_key text, p_message text) returns text
  language sql as $$
  select coalesce((select (x->>'seen') || ' of ' || (x->>'recipients') || ' ' || coalesce(x->>'notice', '-') || ' ' || coalesce(x->>'byName', '-')
                     from jsonb_array_elements(public.owner_messages(p_key)) x where x->>'id' = p_message), 'not in the list')
$$;

create or replace function pg_temp.t242_day(p_day date, p_lang text default 'en') returns text
  language sql as $$
  select extract(day from p_day)::int || ' ' || (case when p_lang = 'hi'
           then array['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']
           else array['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] end)[extract(month from p_day)::int]
         || case when extract(year from p_day) = extract(year from (now() at time zone 'Asia/Kolkata')) then '' else ' ' || extract(year from p_day)::int end
$$;

do $t242$
declare
  td date := (now() at time zone 'Asia/Kolkata')::date;
  midnight timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  ga uuid; gb uuid; gc uuid; gf uuid; gg uuid; gh uuid; gl uuid; gm uuid; gp uuid; gs uuid; gt uuid; gu uuid;
  oa text := 't242-own-T242GA'; kd text := 't242-desk'; kt text := 't242-trainer';
  s_desk uuid; s_train uuid; m1 uuid; m2 uuid; m3 uuid;
  r jsonb; r2 jsonb; x text; y text; mid text; i int; t0 timestamptz;
  iso5 text := to_char(td + 5, 'YYYY-MM-DD'); iso10 text := to_char(td + 10, 'YYYY-MM-DD');
  fails text; checks int;
  no_fee text := 'No fee is due now. Thank you.';
  old_fee text := 'This message is out of date. Ask at the front desk what is due now.';
begin
  update public.push_jobs set done_at = now() where done_at is null;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  ga := pg_temp.t242_gym('Iron Temple', 'T242GA');
  gb := pg_temp.t242_gym('Other Gym', 'T242GB');
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Meena Rao', '9876524001', 'staff') returning staff_id into s_desk;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Tarun', '9876524002', 'staff') returning staff_id into s_train;
  insert into public.gym_sessions(staff_id, key_hash) values (s_desk, public._hash_key(kd)), (s_train, public._hash_key(kt));
  insert into public.gym_trainers(staff_id, gym_id) values (s_train, ga);

  -- ---------------------------------------------------------------- 1. "Gets it in the app" is true; who needs no fee message
  perform pg_temp.t242_person(ga, 'due', 'Mr. Rahul Sharma', '9876524101');
  perform pg_temp.t242_plan(ga, 'due-1', 'due', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'paid', 'Paid One', '9876524102');
  perform pg_temp.t242_plan(ga, 'paid-1', 'paid', 1500, -3, 27);
  perform pg_temp.t242_pay(ga, 'paid-p', 'paid', 'paid-1', 1500);
  perform pg_temp.t242_person(ga, 'later', 'Lata Devi', '9876524103');
  perform pg_temp.t242_plan(ga, 'later-1', 'later', 1500, -1, 29, jsonb_build_object('dueOn', iso5));
  perform pg_temp.t242_person(ga, 'booked', 'Booked One', '9876524104');
  perform pg_temp.t242_plan(ga, 'booked-1', 'booked', 3000, 20, 50);
  perform pg_temp.t242_person(ga, 'mix', 'Mixed One', '9876524105');
  perform pg_temp.t242_plan(ga, 'mix-1', 'mix', 1500, -3, 19);
  perform pg_temp.t242_plan(ga, 'mix-2', 'mix', 3000, 20, 50);
  perform pg_temp.t242_person(ga, 'two', 'Tina Two', '9876524106');
  perform pg_temp.t242_plan(ga, 'two-1', 'two', 1500, -3, 27);
  perform pg_temp.t242_plan(ga, 'two-2', 'two', 2000, -1, 29, jsonb_build_object('dueOn', iso10));
  perform pg_temp.t242_person(ga, 'twolater', 'Tara Later', '9876524107');
  perform pg_temp.t242_plan(ga, 'twolater-1', 'twolater', 1000, -1, 29, jsonb_build_object('dueOn', iso10));
  perform pg_temp.t242_plan(ga, 'twolater-2', 'twolater', 2000, -1, 29, jsonb_build_object('dueOn', iso5));
  perform pg_temp.t242_person(ga, 'snooze', 'Sonu Note', '9876524108');
  perform pg_temp.t242_plan(ga, 'snooze-1', 'snooze', 1500, -3, 27, jsonb_build_object('dueSnoozeUntil', to_char(td + 2, 'YYYY-MM-DD')));
  perform pg_temp.t242_person(ga, 'snooze1', 'Sita Note', '9876524109');
  perform pg_temp.t242_plan(ga, 'snooze1-1', 'snooze1', 1500, -3, 27, jsonb_build_object('dueSnoozeUntil', to_char(td + 2, 'YYYY-MM-DD')));
  perform pg_temp.t242_plan(ga, 'snooze1-2', 'snooze1', 500, -3, 27);
  perform pg_temp.t242_person(ga, 'snooze2', 'Suraj Note', '9876524110');
  perform pg_temp.t242_plan(ga, 'snooze2-1', 'snooze2', 1500, -3, 27, jsonb_build_object('dueSnoozeUntil', iso5));
  perform pg_temp.t242_plan(ga, 'snooze2-2', 'snooze2', 500, -3, 27, jsonb_build_object('dueSnoozeUntil', to_char(td + 2, 'YYYY-MM-DD')));
  perform pg_temp.t242_person(ga, 'online', 'Online One', '9876524111');
  perform pg_temp.t242_plan(ga, 'online-1', 'online', 1500, -3, 27);
  insert into public.gym_paid_waiting(gym_id, request_id, membership_id, amount_p, paid_at) values (ga, 't242-online', 'online-1', 150000, now());
  perform pg_temp.t242_person(ga, 'cancel', 'Cancel One', '9876524112');
  perform pg_temp.t242_plan(ga, 'cancel-1', 'cancel', 1500, -3, 27, '{"cancelled":true}');
  perform pg_temp.t242_person(ga, 'arch', 'Archived One', '9876524113', '{"archived":true}');
  perform pg_temp.t242_plan(ga, 'arch-1', 'arch', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'noapp', 'No App', '9876524114', '{}', false);
  perform pg_temp.t242_plan(ga, 'noapp-1', 'noapp', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'typed', 'Typed One', '9876524115', '{}', false);
  perform pg_temp.t242_phone(ga, 'typed', 'Typed One', '9876524115', 1, true, false);
  perform pg_temp.t242_plan(ga, 'typed-1', 'typed', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'share1', 'Farah Ali', '9876524116', '{}', false);
  perform pg_temp.t242_person(ga, 'share2', 'Imran Ali', '9876524116', '{}', false);
  perform pg_temp.t242_phone(ga, 'share', 'Somebody', '9876524116');
  perform pg_temp.t242_plan(ga, 'share1-1', 'share1', 1500, -3, 27);
  perform pg_temp.t242_plan(ga, 'share2-1', 'share2', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'dad', 'Dev Nath', '9876524117', '{}', false);
  perform pg_temp.t242_person(ga, 'son', 'Esh Nath', '9876524117', '{}', false);
  perform pg_temp.t242_phone(ga, 'dad', 'Dev Nath', '9876524117', 1, true, true, 'dad');
  perform pg_temp.t242_plan(ga, 'dad-1', 'dad', 1500, -3, 27);
  perform pg_temp.t242_plan(ga, 'son-1', 'son', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'nopush', 'Nora Quiet', '9876524118', '{}', false);
  perform pg_temp.t242_phone(ga, 'nopush', 'Nora Quiet', '9876524118', 1, false);
  perform pg_temp.t242_plan(ga, 'nopush-1', 'nopush', 1500, -3, 27);
  m1 := pg_temp.t242_person(ga, 'old', 'Omar Old', '9876524119');
  update public.gym_members set last_seen = now() - interval '8 days' where member_id = m1;
  perform pg_temp.t242_plan(ga, 'old-1', 'old', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'twoph', 'Uma Two', '9876524120');
  perform pg_temp.t242_phone(ga, 'twoph', 'Uma Two', '9876524120', 2);
  perform pg_temp.t242_plan(ga, 'twoph-1', 'twoph', 1500, -3, 27);
  m1 := pg_temp.t242_person(ga, 'left', 'Left One', '9876524121');
  update public.gym_members set left_at = now() where member_id = m1;
  perform pg_temp.t242_plan(ga, 'left-1', 'left', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'void', 'Vidya Void', '9876524122');
  perform pg_temp.t242_plan(ga, 'void-1', 'void', 1500, -3, 27);
  perform pg_temp.t242_pay(ga, 'void-p', 'void', 'void-1', 1500, true);
  perform pg_temp.t242_person(gb, 'theirs', 'Other Member', '9876524123');
  perform pg_temp.t242_plan(gb, 'theirs-1', 'theirs', 1500, -3, 27);
  -- An app entry that remembers a person, one whose person is gone (the same number and first name stands in), and one more
  -- of these on a number of two people.
  perform pg_temp.t242_person(ga, 'memo', 'Mona Memo', '9876524124', '{}', false);
  perform pg_temp.t242_phone(ga, 'memo', 'Other Name', '9876524124', 1, true, false, 'memo');
  perform pg_temp.t242_person(ga, 'stand', 'Stan In', '9876524125', '{}', false);
  perform pg_temp.t242_phone(ga, 'stand', 'Stan In', '9876524125', 1, true, true, 'no-such-person');
  perform pg_temp.t242_person(ga, 'pair1', 'Asha Pair', '9876524126', '{}', false);
  perform pg_temp.t242_person(ga, 'pair2', 'Bina Pair', '9876524126', '{}', false);
  perform pg_temp.t242_phone(ga, 'pair1', 'Asha Pair', '9876524126', 1, true, true, 'no-such-person');
  perform pg_temp.t242_person(ga, 'short', 'Short Number', '98765', '{}', false);

  perform pg_temp.t242_ck('1states', pg_temp.t242_states(ga, 'fees', array['due', 'paid', 'later', 'booked', 'mix', 'two', 'twolater', 'snooze',
      'snooze1', 'snooze2', 'online', 'cancel', 'arch', 'noapp', 'typed', 'share1', 'share2', 'dad', 'son', 'nopush', 'old', 'twoph', 'left', 'void', 'ghost', 'theirs']),
    'due:app paid:paid later:later@' || iso5 || ' booked:paid mix:app two:app twolater:later@' || iso5 || ' snooze:snoozed@' || to_char(td + 2, 'YYYY-MM-DD')
    || ' snooze1:app snooze2:snoozed@' || to_char(td + 2, 'YYYY-MM-DD') || ' online:paid cancel:paid arch:archived noapp:no_app typed:no_app share1:no_app'
    || ' share2:no_app dad:app son:no_app nopush:no_popup old:not_seen twoph:app left:no_app void:app ghost:gone theirs:gone');
  -- One person: "later" and "snoozed" are not used.
  perform pg_temp.t242_ck('1oneLater', pg_temp.t242_states(ga, 'fees', array['later']), 'later:app');
  perform pg_temp.t242_ck('1oneSnoozed', pg_temp.t242_states(ga, 'fees', array['snooze']), 'snooze:app');
  perform pg_temp.t242_ck('1onePaid', pg_temp.t242_states(ga, 'fees', array['paid']), 'paid:paid');
  -- The same answer as the two live functions, for each person, and the same phones.
  select string_agg(p.id || ':' || w.state, ' ' order by p.id) into x
    from public.crm_records p join public._notice_who(ga, 'welcome', (select array_agg(q.id) from public.crm_records q
           where q.gym_id = ga and q.kind = 'member')) w on w.id = p.id
   where p.gym_id = ga and p.kind = 'member' and coalesce(p.data->>'archived', 'false') <> 'true'
     and (case when w.state in ('app', 'not_seen') then 'app' else w.state end
            is distinct from case when public._report_reach(ga, p.id) <> 'ok' then 'no_app'
                                  when not exists (select 1 from public._roster_app_members(ga, p.id)) then 'no_popup' else 'app' end
          or (w.state in ('app', 'not_seen') and (select array_agg(a order by a) from unnest(w.apps) a)
                is distinct from (select array_agg(a order by a) from public._roster_app_members(ga, p.id) a)));
  perform pg_temp.t242_ck('1sameAsLive', x, null);
  perform pg_temp.t242_ck('1sureOnes', pg_temp.t242_states(ga, 'welcome', array['memo', 'stand', 'pair1', 'pair2', 'short']),
    'memo:app stand:app pair1:no_app pair2:no_app short:no_app');

  -- ---------------------------------------------------------------- 2. the amount and the words (the table of D6)
  perform pg_temp.t242_ck('2inr', public._notice_inr(12345600) || ' ' || public._notice_inr(150050) || ' ' || public._notice_inr(99900) || ' '
    || public._notice_inr(1234567800) || ' ' || public._notice_inr(100005), '₹1,23,456 ₹1,500.50 ₹999 ₹1,23,45,678 ₹1,000.05');
  perform pg_temp.t242_ck('2duePaise', (select string_agg(p || '=' || public._notice_due_p(ga, p)::bigint, ' ' order by n)
      from unnest(array['due', 'mix', 'two', 'later', 'online', 'cancel', 'snooze1']) with ordinality u(p, n)),
    'due=150000 mix=150000 two=150000 later=0 online=0 cancel=0 snooze1=200000');
  perform pg_temp.t242_ck('2fees', pg_temp.t242_words(oa, 'fees', 'en', 'due'),
    'Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk. If you have already paid, thank you.');
  perform pg_temp.t242_ck('2feesHi', pg_temp.t242_words(oa, 'fees', 'hi', 'due'),
    'नमस्ते Rahul जी, आपकी ₹1,500 फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें। अगर जमा कर दी है, तो धन्यवाद।');
  perform pg_temp.t242_ck('2feesBoth', pg_temp.t242_words(oa, 'fees', 'both', 'due'),
    'Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk. If you have already paid, thank you.' || E'\n\n'
    || 'नमस्ते Rahul जी, आपकी ₹1,500 फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें। अगर जमा कर दी है, तो धन्यवाद।');
  insert into public.crm_records(gym_id, kind, id, data, version) values (ga, 'gym', 'gym', '{"name":"Iron Temple","upiId":"irontemple@okhdfc"}', 1);
  perform pg_temp.t242_ck('2feesUpi', pg_temp.t242_words(oa, 'fees', 'en', 'due'),
    'Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk or on UPI. If you have already paid, thank you.' || E'\n' || 'UPI ID: irontemple@okhdfc');
  perform pg_temp.t242_ck('2feesUpiHi', pg_temp.t242_words(oa, 'fees', 'hi', 'due'),
    'नमस्ते Rahul जी, आपकी ₹1,500 फ़ीस बाक़ी है। कृपया डेस्क पर या UPI से जमा करें। अगर जमा कर दी है, तो धन्यवाद।' || E'\n' || 'UPI ID: irontemple@okhdfc');
  perform pg_temp.t242_ck('2feesLater', pg_temp.t242_words(oa, 'fees', 'en', 'later'),
    'Hi Lata, please pay ₹1,500 of your fees by ' || pg_temp.t242_day(td + 5) || '.' || E'\n' || 'UPI ID: irontemple@okhdfc');
  perform pg_temp.t242_ck('2feesLaterHi', pg_temp.t242_words(oa, 'fees', 'hi', 'later'),
    'नमस्ते Lata जी, कृपया अपनी ₹1,500 फ़ीस ' || pg_temp.t242_day(td + 5, 'hi') || ' तक जमा करें।' || E'\n' || 'UPI ID: irontemple@okhdfc');
  perform pg_temp.t242_ck('2twoLater', pg_temp.t242_words(oa, 'fees', 'en', 'twolater'),
    'Hi Tara, please pay ₹2,000 of your fees by ' || pg_temp.t242_day(td + 5) || '.' || E'\n' || 'UPI ID: irontemple@okhdfc');
  -- "Remind later" is a note of the desk: no day in the words, and with one of two notes all that is due now.
  perform pg_temp.t242_ck('2snoozed', pg_temp.t242_words(oa, 'fees', 'en', 'snooze'),
    'Hi Sonu, ₹1,500 of your fees is due. Please pay at the front desk or on UPI. If you have already paid, thank you.' || E'\n' || 'UPI ID: irontemple@okhdfc');
  perform pg_temp.t242_ck('2oneNote', split_part(pg_temp.t242_words(oa, 'fees', 'en', 'snooze1'), '.', 1), 'Hi Sita, ₹2,000 of your fees is due');
  perform pg_temp.t242_ck('2nowAndLater', split_part(pg_temp.t242_words(oa, 'fees', 'en', 'two'), '.', 1), 'Hi Tina, ₹1,500 of your fees is due');
  perform pg_temp.t242_ck('2mix', split_part(pg_temp.t242_words(oa, 'fees', 'en', 'mix'), '.', 1), 'Hi Mixed, ₹1,500 of your fees is due');

  -- The last day: all gym plans that are not cancelled; only training packs = the last day of those.
  for i in select unnest(array[3, 0, 15, 16, -1, 1]) loop
    perform pg_temp.t242_person(ga, 'e' || i, 'Ela Ends', '98765242' || lpad((30 + i)::text, 2, '0'));
    perform pg_temp.t242_plan(ga, 'e' || i || '-1', 'e' || i, 0, -40, i);
  end loop;
  perform pg_temp.t242_person(ga, 'enone', 'No Plan', '9876524250');
  perform pg_temp.t242_person(ga, 'ept', 'Pia Pack', '9876524251');
  perform pg_temp.t242_plan(ga, 'ept-1', 'ept', 0, -10, 3, '{"ptSessions":10}');
  perform pg_temp.t242_person(ga, 'eboth', 'Bea Both', '9876524252');
  perform pg_temp.t242_plan(ga, 'eboth-1', 'eboth', 0, -10, 3);
  perform pg_temp.t242_plan(ga, 'eboth-2', 'eboth', 0, -10, 40, '{"ptSessions":10}');
  perform pg_temp.t242_person(ga, 'ecan', 'Cara Can', '9876524253');
  perform pg_temp.t242_plan(ga, 'ecan-1', 'ecan', 0, -10, 40, '{"cancelled":true}');
  perform pg_temp.t242_plan(ga, 'ecan-2', 'ecan', 0, -10, 3, '{"ptSessions":10}');
  perform pg_temp.t242_ck('2endingStates', pg_temp.t242_states(ga, 'ending', array['e3', 'e0', 'e15', 'e16', 'e-1', 'e1', 'enone', 'ept', 'eboth', 'ecan']),
    'e3:app e0:app e15:app e16:renewed e-1:not_now e1:app enone:not_now ept:app eboth:app ecan:app');
  perform pg_temp.t242_ck('2endedStates', pg_temp.t242_states(ga, 'ended', array['e3', 'e0', 'e-1', 'e1', 'enone']),
    'e3:renewed e0:not_now e-1:app e1:renewed enone:not_now');
  perform pg_temp.t242_ck('2ending', pg_temp.t242_words(oa, 'ending', 'en', 'e3'),
    'Hi Ela, your plan ends on ' || pg_temp.t242_day(td + 3) || '. Renew at the front desk to keep training without a break.');
  perform pg_temp.t242_ck('2endingHi', pg_temp.t242_words(oa, 'ending', 'hi', 'e3'),
    'नमस्ते Ela जी, आपका प्लान ' || pg_temp.t242_day(td + 3, 'hi') || ' को ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।');
  perform pg_temp.t242_ck('2today', pg_temp.t242_words(oa, 'ending', 'en', 'e0'),
    'Hi Ela, your plan ends today. Renew at the front desk to keep training without a break.');
  perform pg_temp.t242_ck('2todayHi', pg_temp.t242_words(oa, 'ending', 'hi', 'e0'),
    'नमस्ते Ela जी, आपका प्लान आज ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।');
  perform pg_temp.t242_ck('2ended', pg_temp.t242_words(oa, 'ended', 'en', 'e-1'),
    'Hi Ela, your plan ended on ' || pg_temp.t242_day(td - 1) || '. We miss you at the gym. Renew and come back any day.');
  perform pg_temp.t242_ck('2endedHi', pg_temp.t242_words(oa, 'ended', 'hi', 'e-1'),
    'नमस्ते Ela जी, आपका प्लान ' || pg_temp.t242_day(td - 1, 'hi') || ' को ख़त्म हो गया। जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए।');
  perform pg_temp.t242_ck('2onlyPack', split_part(pg_temp.t242_words(oa, 'ending', 'en', 'ept'), '.', 1), 'Hi Pia, your plan ends on ' || pg_temp.t242_day(td + 3));
  perform pg_temp.t242_ck('2planNotPack', split_part(pg_temp.t242_words(oa, 'ending', 'en', 'eboth'), '.', 1), 'Hi Bea, your plan ends on ' || pg_temp.t242_day(td + 3));
  perform pg_temp.t242_ck('2otherYear', public._notice_day(date '2024-03-05', 'en') || ', ' || public._notice_day(date '2024-03-05', 'hi'), '5 Mar 2024, 5 मार्च 2024');

  -- Birthday and years with the gym. 1992 has a 29 February.
  perform pg_temp.t242_person(ga, 'bday', 'Smt Kavita Iyer', '9876524260', jsonb_build_object('dateOfBirth', '1992-' || to_char(td, 'MM-DD')));
  perform pg_temp.t242_person(ga, 'notbday', 'Kiran Das', '9876524261', jsonb_build_object('dateOfBirth', '1992-' || to_char(td + 40, 'MM-DD')));
  perform pg_temp.t242_person(ga, 'joined4', 'Jaya Four', '9876524262', jsonb_build_object('joinedOn', to_char(td - interval '4 years', 'YYYY-MM-DD')));
  perform pg_temp.t242_person(ga, 'joined0', 'Jiya New', '9876524263', jsonb_build_object('joinedOn', to_char(td, 'YYYY-MM-DD')));
  perform pg_temp.t242_person(ga, 'nojoin', 'Nil Date', '9876524264', '{"joinedOn":null}');
  perform pg_temp.t242_ck('2bdayStates', pg_temp.t242_states(ga, 'birthday', array['bday', 'notbday', 'due']), 'bday:app notbday:not_now due:not_now');
  perform pg_temp.t242_ck('2yearStates', pg_temp.t242_states(ga, 'anniversary', array['joined4', 'joined0', 'nojoin']), 'joined4:app joined0:not_now nojoin:not_now');
  perform pg_temp.t242_ck('2bday', pg_temp.t242_words(oa, 'birthday', 'en', 'bday'), 'Happy birthday, Kavita! Wishing you a great year and great workouts.');
  perform pg_temp.t242_ck('2bdayHi', pg_temp.t242_words(oa, 'birthday', 'hi', 'bday'), 'जन्मदिन की बहुत-बहुत शुभकामनाएँ, Kavita जी! आपका साल शानदार रहे।');
  perform pg_temp.t242_ck('2years', pg_temp.t242_words(oa, 'anniversary', 'en', 'joined4'), 'Hi Jaya, today you complete 4 years with Iron Temple. Thank you for training with us!');
  perform pg_temp.t242_ck('2yearsHi', pg_temp.t242_words(oa, 'anniversary', 'hi', 'joined4'), 'नमस्ते Jaya जी, आज Iron Temple के साथ आपके 4 साल पूरे हुए। हमारे साथ ट्रेनिंग के लिए शुक्रिया!');
  perform pg_temp.t242_ck('2welcome', pg_temp.t242_words(oa, 'welcome', 'en', 'due'), 'Hi Rahul, welcome to Iron Temple! See you at the gym.');
  perform pg_temp.t242_ck('2welcomeHi', pg_temp.t242_words(oa, 'welcome', 'hi', 'due'), 'नमस्ते Rahul जी, Iron Temple में आपका स्वागत है! जिम में मिलते हैं।');
  perform pg_temp.t242_person(ga, 'new30', 'Nina New', '9876524265', jsonb_build_object('joinedOn', to_char(td - 30, 'YYYY-MM-DD')));
  perform pg_temp.t242_person(ga, 'new31', 'Nora Old', '9876524266', jsonb_build_object('joinedOn', to_char(td - 31, 'YYYY-MM-DD')));
  perform pg_temp.t242_ck('2away', pg_temp.t242_words(oa, 'away', 'en', 'new31'), 'Hi Nora, we haven’t seen you at the gym for some time. All well? See you soon.');
  perform pg_temp.t242_ck('2awayHi', pg_temp.t242_words(oa, 'away', 'hi', 'new31'), 'नमस्ते Nora जी, आप कुछ दिनों से जिम नहीं आए। सब ठीक है? जल्द मिलते हैं।');
  perform pg_temp.t242_ck('2awayNew', pg_temp.t242_words(oa, 'away', 'en', 'new30'), 'Hi Nina, how is your training going? If you need help to start, ask us at the gym.');
  perform pg_temp.t242_ck('2awayNewHi', pg_temp.t242_words(oa, 'away', 'hi', 'new30'), 'नमस्ते Nina जी, आपकी ट्रेनिंग कैसी चल रही है? शुरू करने में मदद चाहिए तो जिम में हमसे पूछिए।');

  -- The titles: one for everybody in the send.
  select string_agg(pg_temp.t242_look(oa, k, 'en', array['due'])->>'title', ' / ' order by n),
         string_agg(pg_temp.t242_look(oa, k, 'hi', array['due'])->>'title', ' / ' order by n) into x, y
    from unnest(array['fees', 'ending', 'ended', 'birthday', 'welcome', 'away', 'anniversary']) with ordinality u(k, n);
  perform pg_temp.t242_ck('2titles', x, 'Your gym fee is due / Time to renew your gym plan / Your plan has ended / Happy birthday! / Welcome to the gym! / We miss you at the gym / Thank you for training with us');
  perform pg_temp.t242_ck('2titlesHi', y, 'आपकी जिम फ़ीस बाक़ी है / जिम प्लान रिन्यू करने का समय / आपका प्लान ख़त्म हो गया है / जन्मदिन की शुभकामनाएँ! / जिम में आपका स्वागत है! / जिम में आपकी कमी महसूस हो रही है / हमारे साथ ट्रेनिंग के लिए शुक्रिया');
  perform pg_temp.t242_ck('2titleNew', pg_temp.t242_look(oa, 'away', 'en', array['new30'])->>'title' || ' / ' || (pg_temp.t242_look(oa, 'away', 'hi', array['new30'])->>'title'),
    'How is your training going? / आपकी ट्रेनिंग कैसी चल रही है?');
  perform pg_temp.t242_ck('2titleList', pg_temp.t242_look(oa, 'away', 'en', array['new30', 'new31'])->>'title', 'We miss you at the gym');
  perform pg_temp.t242_ck('2titleBoth', pg_temp.t242_look(oa, 'fees', 'both', array['due'])->>'title', 'Your gym fee is due');

  -- A gym and a member with no name.
  gm := pg_temp.t242_gym('My gym', 'T242GM');
  perform pg_temp.t242_person(gm, 'nn', 'Dr.', '9876524270', jsonb_build_object('joinedOn', to_char(td - interval '4 years', 'YYYY-MM-DD'), 'dateOfBirth', '1992-' || to_char(td, 'MM-DD')));
  perform pg_temp.t242_ck('2noName', pg_temp.t242_words('t242-own-T242GM', 'welcome', 'en', 'nn'), 'Hi, welcome to the gym! See you at the gym.');
  perform pg_temp.t242_ck('2noNameHi', pg_temp.t242_words('t242-own-T242GM', 'welcome', 'hi', 'nn'), 'नमस्ते जी, जिम में आपका स्वागत है! जिम में मिलते हैं।');
  perform pg_temp.t242_ck('2noNameBday', pg_temp.t242_words('t242-own-T242GM', 'birthday', 'en', 'nn') || ' ' || pg_temp.t242_words('t242-own-T242GM', 'birthday', 'hi', 'nn'),
    'Happy birthday! Wishing you a great year and great workouts. जन्मदिन की बहुत-बहुत शुभकामनाएँ! आपका साल शानदार रहे।');
  perform pg_temp.t242_ck('2noNameYears', pg_temp.t242_words('t242-own-T242GM', 'anniversary', 'en', 'nn') || ' ' || pg_temp.t242_words('t242-own-T242GM', 'anniversary', 'hi', 'nn'),
    'Hi, today you complete 4 years at the gym. Thank you for training with us! नमस्ते जी, आज जिम में आपके 4 साल पूरे हुए। हमारे साथ ट्रेनिंग के लिए शुक्रिया!');

  -- 29 February: wished on 28 February in a year without one. And "1 year".
  perform pg_temp.t242_person(ga, 'leap', 'Leela Leap', '9876524271', '{"dateOfBirth":"1992-02-29","joinedOn":"2028-02-29"}');
  perform pg_temp.t242_today(date '2029-02-28');
  perform pg_temp.t242_ck('2leap28', pg_temp.t242_states(ga, 'birthday', array['leap']) || ' ' || pg_temp.t242_states(ga, 'anniversary', array['leap']), 'leap:app leap:app');
  perform pg_temp.t242_ck('2oneYear', pg_temp.t242_words(oa, 'anniversary', 'en', 'leap') || ' ' || pg_temp.t242_words(oa, 'anniversary', 'hi', 'leap'),
    'Hi Leela, today you complete 1 year with Iron Temple. Thank you for training with us! नमस्ते Leela जी, आज Iron Temple के साथ आपका 1 साल पूरा हुआ। हमारे साथ ट्रेनिंग के लिए शुक्रिया!');
  perform pg_temp.t242_today(date '2032-02-28');
  perform pg_temp.t242_ck('2leapYear28', pg_temp.t242_states(ga, 'birthday', array['leap']) || ' ' || pg_temp.t242_states(ga, 'anniversary', array['leap']), 'leap:not_now leap:not_now');
  perform pg_temp.t242_today(date '2032-02-29');
  perform pg_temp.t242_ck('2leapYear29', pg_temp.t242_states(ga, 'birthday', array['leap']), 'leap:app');
  perform pg_temp.t242_today(td);

  -- ---------------------------------------------------------------- 3. the send; nobody is told twice; the locked phone
  r := pg_temp.t242_send(kd, 'fees', 'en', array['due', 'twoph', 'mix', 'son', 'paid', 'later', 'snooze'], 't242-once-fees-1');
  mid := r->>'messageId';
  perform pg_temp.t242_ck('3sent', pg_temp.t242_say(r) || ' ' || (r->>'ok') || ' ' || (r->>'again'), '3 son:no_app paid:paid later:later snooze:snoozed true false');
  perform pg_temp.t242_ck('3row', (select concat_ws('|', m.kind, m.title, m.body, m.recipients, m.to_group, m.apart, m.notice, m.by_name) from public.gym_messages m where m.message_id = mid::uuid),
    'reminder|Your gym fee is due|Ask at the front desk for the details.|3|t|notice|fees|Meena Rao');
  perform pg_temp.t242_ck('3lines', (select string_agg(t.roster_id || t.person_no, ' ' order by t.person_no) from public.gym_message_to t where t.message_id = mid::uuid), 'due1 twoph2 twoph2 mix3');
  perform pg_temp.t242_ck('3rings', pg_temp.t242_rings(mid), 'ring/due');
  r2 := public.hq_push_next(500);
  perform pg_temp.t242_ck('3lockedPhone', (r2->>'refId' = mid) || ' ' || (r2->>'title') || ' ' || jsonb_array_length(r2->'tokens') || ' ' || (r2->>'body' ~ '[0-9]|₹'), 'true Your gym fee is due 4 false');
  perform pg_temp.t242_ck('3inbox', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'due'), mid),
    'Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk or on UPI. If you have already paid, thank you.' || E'\n' || 'UPI ID: irontemple@okhdfc | false | false');
  perform pg_temp.t242_ck('3notForSon', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'dad'), mid), 'gone');
  -- The same key again: the first answer, one message.
  r2 := pg_temp.t242_send(kd, 'fees', 'en', array['due', 'twoph', 'mix', 'son', 'paid', 'later', 'snooze'], 't242-once-fees-1');
  perform pg_temp.t242_ck('3again', (r2 - 'again' = r - 'again') || ' ' || (r2->>'again') || ' ' || (select count(*) from public.gym_messages where gym_id = ga), 'true true 1');
  -- Another desk, and a new phone of the same member: told.
  perform pg_temp.t242_ck('3told', pg_temp.t242_say(pg_temp.t242_send(oa, 'fees', 'hi', array['due', 'twoph'])), '0 due:told twoph:told');
  m1 := pg_temp.t242_phone(ga, 'due', 'Rahul Sharma', '9876524101', 2);
  perform pg_temp.t242_ck('3toldNewPhone', pg_temp.t242_states(ga, 'fees', array['due']) || ' ' || pg_temp.t242_states(ga, 'welcome', array['due']), 'due:told due:app');
  perform pg_temp.t242_ck('3noRow', (select count(*)::text from public.gym_messages where gym_id = ga), '1');
  select string_agg((e->>'memberId') || ' ' || (e->>'kind') || ' ' || (e->>'byName') || ' ' || ((e->>'at')::bigint = floor(extract(epoch from now()) * 1000)::bigint), ', ' order by e->>'memberId')
    into x from jsonb_array_elements(public.desk_notice_marks(kd)) e;
  perform pg_temp.t242_ck('3marks', x, 'due fees Meena Rao true, mix fees Meena Rao true, twoph fees Meena Rao true');
  perform pg_temp.t242_ck('3marksOther', public.desk_notice_marks('t242-own-T242GB')::text, '[]');
  -- The member app sees the shape of before.
  insert into public.gym_messages(gym_id, kind, title, body, recipients) values (ga, 'announcement', 'Hello', 'All', 5) returning message_id::text into y;
  select string_agg(distinct (select string_agg(k, ',' order by k) from jsonb_object_keys(e) k), ' / ') into x
    from jsonb_array_elements(public.member_messages(pg_temp.t242_key(ga, 'twoph'))) e;
  perform pg_temp.t242_ck('3shape', x, 'body,createdAt,id,kind,quiet,seen,title');
  perform pg_temp.t242_ck('3oldMessage', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'twoph'), y), 'All | false | false');
  perform pg_temp.t242_ck('3ownerOld', pg_temp.t242_sent(oa, y), '0 of 5 - -');
  -- Two phones read it: one person.
  r := pg_temp.t242_send(kd, 'welcome', 'both', array['twoph']);
  perform public.member_saw_messages(pg_temp.t242_key(ga, 'twoph', 1), array[(r->>'messageId')::uuid]);
  perform public.member_saw_messages(pg_temp.t242_key(ga, 'twoph', 2), array[(r->>'messageId')::uuid]);
  perform pg_temp.t242_ck('3seen', pg_temp.t242_sent(oa, r->>'messageId'), '1 of 1 welcome Meena Rao');
  perform pg_temp.t242_ck('3kindBoth', (select m.kind || ' ' || m.title || ' ' || m.body from public.gym_messages m where m.message_id = (r->>'messageId')::uuid),
    'announcement Welcome to the gym! Ask at the front desk for the details.' || E'\n\n' || 'ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।');
  perform public.owner_withdraw_message(oa, (r->>'messageId')::uuid);
  perform pg_temp.t242_ck('3seenEmptied', pg_temp.t242_sent(oa, r->>'messageId') || ' ' || pg_temp.t242_empty(r->>'messageId') || ' '
    || pg_temp.t242_inbox(pg_temp.t242_key(ga, 'twoph'), r->>'messageId'), '1 of 1 welcome Meena Rao 2 of 2 gone');
  perform pg_temp.t242_ck('3takenBackNotTold', pg_temp.t242_states(ga, 'welcome', array['twoph']), 'twoph:app');

  -- ---------------------------------------------------------------- 4. the amount is right at each reading
  perform pg_temp.t242_person(ga, 'part', 'Param Part', '9876524280');
  perform pg_temp.t242_plan(ga, 'part-1', 'part', 1500, -3, 27);
  x := split_part(pg_temp.t242_words(kd, 'fees', 'en', 'part'), '.', 1);
  perform pg_temp.t242_pay(ga, 'part-p1', 'part', 'part-1', 500);
  r := pg_temp.t242_send(kd, 'fees', 'en', array['part']);
  perform pg_temp.t242_ck('4changedBetween', x || ' / ' || split_part(pg_temp.t242_inbox(pg_temp.t242_key(ga, 'part'), r->>'messageId'), '.', 1),
    'Hi Param, ₹1,500 of your fees is due / Hi Param, ₹1,000 of your fees is due');
  perform pg_temp.t242_pay(ga, 'part-p2', 'part', 'part-1', 300);
  perform pg_temp.t242_ck('4partPaid', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'part'), r->>'messageId'), old_fee || ' | true | true');
  perform pg_temp.t242_pay(ga, 'due-p', 'due', 'due-1', 1500);
  perform pg_temp.t242_ck('4paid', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'due'), mid), no_fee || ' | true | true');
  perform pg_temp.t242_set(ga, 'membership', 'mix-1', '{"cancelled":true}');
  perform pg_temp.t242_ck('4cancelled', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'mix'), mid), no_fee || ' | true | true');
  -- The new plan has the same amount: the words of the old one never come back.
  perform pg_temp.t242_plan(ga, 'due-2', 'due', 1500, 0, 30);
  perform pg_temp.t242_ck('4newPlan', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'due'), mid), old_fee || ' | true | true');
  -- "Please pay by" has nothing due today, and still rings. A note of the desk changes nothing.
  r := pg_temp.t242_send(kd, 'fees', 'en', array['later']);
  x := 'Hi Lata, please pay ₹1,500 of your fees by ' || pg_temp.t242_day(td + 5) || '.' || E'\n' || 'UPI ID: irontemple@okhdfc | false | false';
  perform pg_temp.t242_ck('4laterRings', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'later'), r->>'messageId') || ' ' || pg_temp.t242_rings(r->>'messageId'), x || ' ring/due');
  perform pg_temp.t242_set(ga, 'membership', 'later-1', jsonb_build_object('dueSnoozeUntil', iso10));
  perform pg_temp.t242_ck('4noteAfter', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'later'), r->>'messageId'), x);
  perform pg_temp.t242_today(td + 5);  -- the day comes, nothing changed
  perform pg_temp.t242_ck('4dayComes', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'later'), r->>'messageId'),
    'Hi Lata, please pay ₹1,500 of your fees by ' || pg_temp.t242_day(td + 5) || '.' || E'\n' || 'UPI ID: irontemple@okhdfc | false | false');
  perform pg_temp.t242_today(td);
  perform pg_temp.t242_set(ga, 'membership', 'later-1', jsonb_build_object('dueOn', iso10));
  perform pg_temp.t242_ck('4dayMoved', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'later'), r->>'messageId'), no_fee || ' | true | true');
  r := pg_temp.t242_send(kd, 'fees', 'en', array['two']);
  perform pg_temp.t242_set(ga, 'membership', 'two-2', jsonb_build_object('dueOn', to_char(td + 15, 'YYYY-MM-DD')));
  perform pg_temp.t242_ck('4dayMovedOneDue', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'two'), r->>'messageId'), old_fee || ' | true | true');
  -- A phone that was off for 25 hours: no pop-up, still not read.
  r := pg_temp.t242_send(kd, 'birthday', 'en', array['bday']);
  r2 := pg_temp.t242_send(kd, 'fees', 'en', array['void']);
  perform pg_temp.t242_ck('4fresh', right(pg_temp.t242_inbox(pg_temp.t242_key(ga, 'bday'), r->>'messageId'), 15), '| false | false');
  update public.gym_messages set created_at = now() - interval '25 hours' where message_id in ((r->>'messageId')::uuid, (r2->>'messageId')::uuid);
  perform pg_temp.t242_ck('4dayOld', right(pg_temp.t242_inbox(pg_temp.t242_key(ga, 'bday'), r->>'messageId'), 14) || ' '
    || right(pg_temp.t242_inbox(pg_temp.t242_key(ga, 'void'), r2->>'messageId'), 14), '| false | true | false | true');
  -- Another UPI ID, the same amount. In Hindi and in both languages.
  perform pg_temp.t242_person(ga, 'upi1', 'Usha Upi', '9876524281');
  perform pg_temp.t242_plan(ga, 'upi1-1', 'upi1', 1500, -3, 27);
  perform pg_temp.t242_person(ga, 'upi2', 'Ujwal Upi', '9876524282');
  perform pg_temp.t242_plan(ga, 'upi2-1', 'upi2', 1500, -3, 27);
  r := pg_temp.t242_send(kd, 'fees', 'hi', array['upi1']);
  r2 := pg_temp.t242_send(kd, 'fees', 'both', array['upi2']);
  perform pg_temp.t242_ck('4titleHi', (select title || ' ' || body from public.gym_messages where message_id = (r->>'messageId')::uuid), 'आपकी जिम फ़ीस बाक़ी है ज़्यादा जानकारी के लिए फ्रंट डेस्क पर पूछें।');
  perform pg_temp.t242_set(ga, 'gym', 'gym', '{"upiId":"newtemple@okaxis"}');
  perform pg_temp.t242_ck('4upi', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'upi1'), r->>'messageId'), 'यह मैसेज पुराना हो गया है। अभी कितनी फ़ीस बाक़ी है, फ्रंट डेस्क पर पूछें। | true | true');
  perform pg_temp.t242_ck('4upiBoth', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'upi2'), r2->>'messageId'),
    old_fee || E'\n\n' || 'यह मैसेज पुराना हो गया है। अभी कितनी फ़ीस बाक़ी है, फ्रंट डेस्क पर पूछें। | true | true');
  perform pg_temp.t242_pay(ga, 'upi1-p', 'upi1', 'upi1-1', 1500);
  perform pg_temp.t242_ck('4paidHi', pg_temp.t242_inbox(pg_temp.t242_key(ga, 'upi1'), r->>'messageId'), 'अभी कोई फ़ीस बाक़ी नहीं है। धन्यवाद। | true | true');
  -- Both languages, a long name and a long UPI ID: the list goes out.
  perform pg_temp.t242_set(ga, 'gym', 'gym', jsonb_build_object('upiId', repeat('irontemple', 11) || '@okhdfcbank'));
  perform pg_temp.t242_person(ga, 'long', repeat('Abhimanyu', 5) || ' Rao', '9876524283');
  perform pg_temp.t242_plan(ga, 'long-1', 'long', 123456.5, -3, 27);
  r := pg_temp.t242_send(kd, 'fees', 'both', array['long', 'dad']);
  perform pg_temp.t242_ck('4long', pg_temp.t242_say(r) || ' ' || (select (length(t.body) > 400)::text from public.gym_message_to t where t.message_id = (r->>'messageId')::uuid and t.roster_id = 'long'), '2 true');

  -- ---------------------------------------------------------------- 5. the desk's own words, and what is refused
  perform pg_temp.t242_ck('5ownWords', pg_temp.t242_say(pg_temp.t242_send(kd, 'welcome', 'en', array['upi1'], 't242-own-words', '  Your locker is ready.  ')), '1');
  select b into x from (select e->>'body' as b, e->>'title' as t from jsonb_array_elements(public.member_messages(pg_temp.t242_key(ga, 'upi1'))) e) q where q.t = 'Welcome to the gym!';
  perform pg_temp.t242_ck('5ownWordsRead', x, 'Your locker is ready.');
  perform pg_temp.t242_ck('5ownWordsList', pg_temp.t242_say(pg_temp.t242_send(kd, 'welcome', 'en', array['upi2', 'void'], null, 'Hello')), 'INVALID');
  perform pg_temp.t242_ck('5ownWordsLong', pg_temp.t242_say(pg_temp.t242_send(kd, 'welcome', 'en', array['upi2'], null, repeat('a', 401))) || ' '
    || pg_temp.t242_say(pg_temp.t242_send(kd, 'welcome', 'en', array['upi2'], null, ' ')), 'INVALID INVALID');
  perform pg_temp.t242_ck('5ownWords400', pg_temp.t242_say(pg_temp.t242_send(kd, 'welcome', 'en', array['upi2'], null, repeat('a', 400))), '1');
  perform pg_temp.t242_ck('5bad', concat_ws(' ', pg_temp.t242_say(pg_temp.t242_send(kd, 'other', 'en', array['void'])), pg_temp.t242_say(pg_temp.t242_send(kd, 'fees', 'fr', array['void'])),
    pg_temp.t242_say(pg_temp.t242_send(kd, 'fees', 'en', '{}')), pg_temp.t242_say(pg_temp.t242_send(kd, 'fees', 'en', null)), pg_temp.t242_say(pg_temp.t242_send(kd, 'fees', 'en', array['void'], ' ')),
    pg_temp.t242_look(kd, 'fees', 'en', (select array_agg('p' || n) from generate_series(1, 1001) n))->>'err'), 'INVALID INVALID INVALID INVALID INVALID INVALID');
  perform pg_temp.t242_ck('5trainer', concat_ws(' ', pg_temp.t242_look(kt, 'fees', 'en', array['void'])->>'err', pg_temp.t242_say(pg_temp.t242_send(kt, 'fees', 'en', array['void'])),
    pg_temp.t242_run(format('select public.desk_notice_marks(%L)', kt))), 'NOT_ALLOWED NOT_ALLOWED NOT_ALLOWED');
  perform pg_temp.t242_ck('5badKey', pg_temp.t242_say(pg_temp.t242_send('t242-nobody', 'fees', 'en', array['void'])), 'BAD_KEY');
  perform pg_temp.t242_ck('5otherGym', pg_temp.t242_say(pg_temp.t242_send('t242-own-T242GB', 'welcome', 'en', array['void', 'theirs'])), '1 void:gone');
  select string_agg(p.proname, ' ' order by p.proname) into x from pg_proc p
   where p.pronamespace = 'public'::regnamespace and (p.proname like '\_notice%' or p.proname like 'desk\_notice%')
     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  perform pg_temp.t242_ck('5rights', x, 'desk_notice_look desk_notice_marks desk_notice_send');
  select string_agg(p.proname, ' ' order by p.proname) into x from pg_proc p
   where p.pronamespace = 'public'::regnamespace and (p.proname like '\_notice%' or p.proname like 'desk\_notice%')
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  perform pg_temp.t242_ck('5searchPath', x, null);

  -- ---------------------------------------------------------------- 6. a gym is warned, not stopped
  gl := pg_temp.t242_gym('Limit Gym', 'T242GL');
  for i in 1..8 loop
    m1 := pg_temp.t242_person(gl, 'l' || i, 'Lina L' || i, '987652430' || i);
    if i = 1 then m2 := m1; end if;
    perform pg_temp.t242_plan(gl, 'l' || i || '-1', 'l' || i, 1500, -3, 27);
  end loop;
  for i in 1..4 loop perform pg_temp.t242_owner('t242-own-T242GL', 'announcement', 'Note ' || i); end loop;
  x := '';
  for i in 1..4 loop  -- 12 lists: fees, welcome and "we miss you" to 4 pairs
    foreach y in array array['fees', 'welcome', 'away'] loop
      r := pg_temp.t242_send('t242-own-T242GL', y, 'en', array['l' || (2 * i - 1), 'l' || (2 * i)]);
      x := x || case when pg_temp.t242_say(r) = '2' and pg_temp.t242_rings(r->>'messageId') = 'ring/due' then '.' else pg_temp.t242_say(r) end;
    end loop;
  end loop;
  perform pg_temp.t242_ck('6twelveLists', x, '............');
  perform pg_temp.t242_ck('6closed', pg_temp.t242_owner('t242-own-T242GL', 'closed', 'Gym closed'), 'ring/due/-');
  -- The owner's own personal messages keep their 2 for a member: three notices took no place.
  perform pg_temp.t242_ck('6personal', pg_temp.t242_owner('t242-own-T242GL', 'announcement', 'One', array[m2]) || ' ' || pg_temp.t242_owner('t242-own-T242GL', 'announcement', 'Two', array[m2]), 'ring/due/person ring/due/person');
  -- The calm rule of other messages does not count a list.
  gc := pg_temp.t242_gym('Calm Gym', 'T242GC');
  perform pg_temp.t242_person(gc, 'c1', 'Chitra C', '9876524311');
  perform pg_temp.t242_ck('6calm', pg_temp.t242_say(pg_temp.t242_send('t242-own-T242GC', 'welcome', 'en', array['c1'])) || ' ' || pg_temp.t242_owner('t242-own-T242GC', 'announcement', 'A') || ' '
    || pg_temp.t242_owner('t242-own-T242GC', 'announcement', 'B') || ' ' || pg_temp.t242_owner('t242-own-T242GC', 'announcement', 'C'), '1 ring/due/- ring/due/- quiet/quiet/-');
  -- 50 personal messages of the owner, 2 to one member: the 51st and the 3rd are notices, and ring.
  gp := pg_temp.t242_gym('Personal Gym', 'T242GP');
  m1 := pg_temp.t242_person(gp, 'p1', 'Priya P', '9876524321');
  m2 := pg_temp.t242_person(gp, 'p2', 'Puja P', '9876524322');
  for i in 1..50 loop
    insert into public.gym_messages(gym_id, kind, title, recipients, to_group, apart) values (gp, 'announcement', 'Well done', 1, true, 'person') returning message_id::text into y;
    insert into public.gym_message_to(message_id, member_id) values (y::uuid, case when i <= 2 then m1 else m2 end);
  end loop;
  r := pg_temp.t242_send('t242-own-T242GP', 'welcome', 'en', array['p1']);
  perform pg_temp.t242_ck('6thirdSingle', pg_temp.t242_say(r) || ' ' || pg_temp.t242_rings(r->>'messageId'), '1 ring/due');
  perform pg_temp.t242_ck('6placesStay', (select count(*) from public.gym_messages where gym_id = gp and apart = 'person') || ' ' || coalesce(public._message_apart(gp, 'announcement', array[m2], null), 'none left'), '50 none left');

  -- What the warning counts: 2 for the person with two phones, 1, and 0 for one who joined after it.
  gg := pg_temp.t242_gym('Got Gym', 'T242GG');
  m1 := pg_temp.t242_person(gg, 'g1', 'Gita Got', '9876524331');
  m2 := pg_temp.t242_phone(gg, 'g1', 'Gita Got', '9876524331', 2);
  perform pg_temp.t242_person(gg, 'g2', 'Gopal Got', '9876524332');
  m3 := pg_temp.t242_person(gg, 'g3', 'Gauri Got', '9876524333');
  insert into public.gym_messages(gym_id, kind, title, recipients, created_at) values (gg, 'closed', 'Gym closed', 3, midnight);
  insert into public.gym_messages(gym_id, kind, title, recipients, to_group) values (gg, 'announcement', 'Batch', 1, true) returning message_id::text into y;
  insert into public.gym_message_to(message_id, member_id) values (y::uuid, m1), (y::uuid, m2);
  insert into public.gym_messages(gym_id, kind, title, recipients, withdrawn_at) values (gg, 'announcement', 'Taken back', 3, now());
  insert into public.gym_messages(gym_id, kind, title, recipients, send_at) values (gg, 'announcement', 'This evening', 3, now() + interval '1 minute');
  insert into public.gym_messages(gym_id, kind, title, recipients, created_at) values (gg, 'announcement', 'Yesterday', 3, midnight - interval '1 hour');
  update public.gym_members set joined_at = midnight + interval '1 microsecond' where member_id = m3;
  select string_agg((e->>'id') || '=' || (e->>'got'), ' ' order by n) into x
    from jsonb_array_elements(public.desk_notice_look('t242-own-T242GG', 'welcome', 'en', array['g1', 'g2', 'g3'])->'people') with ordinality q(e, n);
  perform pg_temp.t242_ck('6got', x, 'g1=2 g2=1 g3=0');
  for i in 1..3 loop insert into public.gym_messages(gym_id, kind, title, recipients) values (gg, 'announcement', 'More ' || i, 3); end loop;
  r := pg_temp.t242_look('t242-own-T242GG', 'welcome', 'en', array['g1']);
  r2 := pg_temp.t242_send('t242-own-T242GG', 'welcome', 'en', array['g1']);
  perform pg_temp.t242_ck('6gotFive', (r->'people'->0->>'got') || ' ' || pg_temp.t242_say(r2) || ' ' || pg_temp.t242_rings(r2->>'messageId'), '5 1 ring/due');
  perform pg_temp.t242_ck('6gotOnlyApp', (pg_temp.t242_look('t242-own-T242GG', 'birthday', 'en', array['g1'])->'people'->0->>'got'), null);

  -- The safety stop at 300 a day, taken-back ones too; the owner's list keeps his older lines.
  gf := pg_temp.t242_gym('Full Gym', 'T242GF');
  m1 := pg_temp.t242_person(gf, 'f1', 'Fiza F', '9876524341');
  perform pg_temp.t242_person(gf, 'f2', 'Faiz F', '9876524342');
  insert into public.gym_messages(gym_id, kind, title, recipients, to_group, apart, created_at) values
    (gf, 'announcement', 'Prize', 1, true, 'prize', midnight - interval '2 days'), (gf, 'announcement', 'Well done', 1, true, 'person', midnight - interval '2 days');
  insert into public.gym_messages(gym_id, kind, title, recipients, created_at) values (gf, 'announcement', 'Older', 2, midnight - interval '2 days');
  insert into public.gym_messages(gym_id, kind, title, recipients, to_group, apart, notice, withdrawn_at)
    select gf, 'announcement', 'Welcome to the gym!', 1, true, 'notice', 'welcome', case when n <= 10 then now() end from generate_series(1, 299) n;
  perform pg_temp.t242_ck('6at299', pg_temp.t242_look('t242-own-T242GF', 'away', 'en', array['f1'])->>'full', 'false');
  r := pg_temp.t242_send('t242-own-T242GF', 'away', 'en', array['f1'], 't242-the-300th');
  perform pg_temp.t242_ck('6the300th', pg_temp.t242_say(r) || ' ' || pg_temp.t242_rings(r->>'messageId') || ' ' || (pg_temp.t242_look('t242-own-T242GF', 'away', 'en', array['f2'])->>'full'), '1 ring/due true');
  perform pg_temp.t242_ck('6stop', pg_temp.t242_say(pg_temp.t242_send('t242-own-T242GF', 'welcome', 'en', array['f1', 'f2'])) || ' ' || pg_temp.t242_say(pg_temp.t242_send('t242-own-T242GF', 'away', 'en', array['f2'])), 'TOO_MANY TOO_MANY');
  r2 := pg_temp.t242_send('t242-own-T242GF', 'away', 'en', array['f1'], 't242-the-300th');
  perform pg_temp.t242_ck('6stopAgain', (r2->>'messageId' = r->>'messageId') || ' ' || (r2->>'again'), 'true true');
  perform pg_temp.t242_today(td + 1);
  perform pg_temp.t242_ck('6nextDay', pg_temp.t242_look('t242-own-T242GF', 'away', 'en', array['f2'])->>'full', 'false');
  perform pg_temp.t242_today(td);
  select count(*) || ' ' || count(*) filter (where e->>'title' in ('Prize', 'Well done', 'Older')) || ' ' || count(*) filter (where e->>'apart' = 'notice') into x
    from jsonb_array_elements(public.owner_messages('t242-own-T242GF')) e;
  perform pg_temp.t242_ck('6ownersList', x, '103 3 100');

  -- ---------------------------------------------------------------- 7. old words go away
  gh := pg_temp.t242_gym('Hold Gym', 'T242GH');
  for i in 1..5 loop
    perform pg_temp.t242_person(gh, 'h' || i, 'Hari H' || i, '987652435' || i);
    perform pg_temp.t242_plan(gh, 'h' || i || '-1', 'h' || i, 1500, -3, 27);
  end loop;
  r := pg_temp.t242_send('t242-own-T242GH', 'fees', 'en', array['h1']);
  r2 := pg_temp.t242_send('t242-own-T242GH', 'fees', 'en', array['h2', 'h3']);
  update public.gym_messages set created_at = now() - interval '91 days' where message_id = (r2->>'messageId')::uuid;
  mid := pg_temp.t242_send('t242-own-T242GH', 'fees', 'en', array['h4'])->>'messageId';
  update public.gym_messages set created_at = now() - interval '89 days' where message_id = mid::uuid;
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = gh;
  perform set_config('forgeai.hq', 'off', true);
  perform pg_temp.t242_ck('7hold', coalesce(pg_temp.t242_look('t242-own-T242GH', 'welcome', 'en', array['h5'])->'people'->0->>'state', 'refused') || ' '
    || pg_temp.t242_say(pg_temp.t242_send('t242-own-T242GH', 'welcome', 'en', array['h5'])) || ' ' || pg_temp.t242_run($q$select public.desk_notice_marks('t242-own-T242GH')$q$), 'app SUSPENDED ok');
  perform pg_temp.t242_ck('7leavesHold', pg_temp.t242_run(format('select public.member_leave(%L)', pg_temp.t242_key(gh, 'h1'))) || ' ' || pg_temp.t242_empty(r->>'messageId'), 'ok 1 of 1');
  perform pg_temp.t242_ck('7holdStays', pg_temp.t242_run(format('update public.gym_message_to set body = body where message_id = %L', mid)), 'SUSPENDED');
  r := public.hq_keep_rules_run(now());
  perform pg_temp.t242_ck('7nightly', pg_temp.t242_empty(r2->>'messageId') || ', ' || pg_temp.t242_empty(mid) || ' ' || (position('_notice_words_forget' in r->>'errors') > 0), '2 of 2, 0 of 1 false');
  perform pg_temp.t242_ck('7nightlyInbox', pg_temp.t242_inbox(pg_temp.t242_key(gh, 'h2'), r2->>'messageId'), 'gone');
  perform pg_temp.t242_ck('7rule', (select kind || ' ' || run_fn from public.keep_rules where table_name = 'gym_message_to'), 'gym_fn _notice_words_forget');
  -- Under 18, and the person deleted from the list.
  gu := pg_temp.t242_gym('Under Gym', 'T242GU');
  m1 := pg_temp.t242_person(gu, 'u1', 'Urvi U', '9876524361');
  perform pg_temp.t242_person(gu, 'u2', 'Uday U', '9876524362');
  perform pg_temp.t242_person(gu, 'u3', 'Umesh U', '9876524363');
  r := pg_temp.t242_send('t242-own-T242GU', 'welcome', 'en', array['u1', 'u2', 'u3']);
  perform pg_temp.t242_ck('7under18', pg_temp.t242_run(format('select public.gym_member_under18_delete(%L)', pg_temp.t242_key(gu, 'u1'))) || ' ' || pg_temp.t242_empty(r->>'messageId') || ' '
    || pg_temp.t242_inbox(pg_temp.t242_key(gu, 'u1'), r->>'messageId'), 'ok 1 of 3 gone');
  update public.crm_records set deleted = true where gym_id = gu and kind = 'member' and id = 'u2';
  perform pg_temp.t242_ck('7deleted', pg_temp.t242_empty(r->>'messageId') || ' ' || pg_temp.t242_inbox(pg_temp.t242_key(gu, 'u2'), r->>'messageId') || ' '
    || right(pg_temp.t242_inbox(pg_temp.t242_key(gu, 'u3'), r->>'messageId'), 15), '2 of 3 gone | false | false');
  perform pg_temp.t242_ck('7takenBack', pg_temp.t242_run(format('select public.owner_withdraw_message(%L, %L)', 't242-own-T242GU', r->>'messageId')) || ' ' || pg_temp.t242_empty(r->>'messageId'), 'ok 3 of 3');
  -- "Remove test member" leaves no line with this person.
  gt := pg_temp.t242_gym('Test Gym', 'T242GT');
  perform pg_temp.t242_person(gt, 't1', 'Testa T', '9876524371');
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set owner_test_gym = true where gym_id = gt;
  perform set_config('mettleup.gym_mark', 'off', true);
  r := pg_temp.t242_send('t242-own-T242GT', 'welcome', 'en', array['t1']);
  x := pg_temp.t242_run(format('select public.owner_remove_test_member(%L, %L, null, null, true)', 't242-own-T242GT', 't1'));  -- on its own: a count in the same statement sees the time before it
  perform pg_temp.t242_ck('7testMember', pg_temp.t242_say(r) || ' ' || x || ' '
    || (select count(*) from public.gym_message_to t where t.message_id = (r->>'messageId')::uuid and (t.body is not null or t.roster_id is not null)), '1 ok 0');

  -- Who did not get it, with the day for "Pays by {date}".
  perform pg_temp.t242_person(gt, 't2', 'Wait One', '9876524372');
  perform pg_temp.t242_plan(gt, 't2-1', 't2', 1500, -1, 29, jsonb_build_object('dueOn', iso5));
  perform pg_temp.t242_person(gt, 't3', 'Due One', '9876524373');
  perform pg_temp.t242_plan(gt, 't3-1', 't3', 1500, -3, 27);
  r := pg_temp.t242_send('t242-own-T242GT', 'fees', 'en', array['t2', 't3']);
  perform pg_temp.t242_ck('7notSentDay', pg_temp.t242_say(r) || ' ' || coalesce(r->'notSent'->0->>'payBy', 'no day'), '1 t2:later ' || iso5);

  -- ---------------------------------------------------------------- 8. a long list: 1,000 people in less than 3 seconds
  gs := pg_temp.t242_gym('Speed Gym', 'T242GS');
  insert into public.crm_records(gym_id, kind, id, data, version)
    select gs, 'member', 's' || n, jsonb_build_object('fullName', 'Speed Member' || n, 'phone', '97' || lpad(n::text, 8, '0'), 'joinedOn', '2024-01-10'), 1 from generate_series(1, 1000) n;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select gs, 'membership', 's' || n || '-' || k, jsonb_build_object('memberId', 's' || n, 'planName', 'Gold', 'priceP', 150000, 'joiningFeeP', 0, 'cancelled', false,
      'startsOn', to_char(td - 30 * k, 'YYYY-MM-DD'), 'endsOn', to_char(td - 30 * k + 29, 'YYYY-MM-DD')), 1 from generate_series(1, 1000) n, generate_series(1, 4) k;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select gs, 'payment', 's' || n || '-' || k, jsonb_build_object('memberId', 's' || n, 'membershipId', 's' || n || '-' || k, 'amountP', 150000, 'voided', false, 'paidOn', to_char(td - 30 * k, 'YYYY-MM-DD')), 1
      from generate_series(1, 1000) n, generate_series(2, 4) k;
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone_checked_at, joined_at, last_seen)
    select gs, 'Speed Member' || n, public._hash_key('t242-speed-' || n), '97' || lpad(n::text, 8, '0'), now(), now() - interval '200 days', now() from generate_series(1, 1000) n;
  insert into public.member_push_tokens(token, gym_id, member_id, platform, updated_at)
    select 't242-speed-' || replace(m.member_id::text, '-', ''), gs, m.member_id, 'android', now() from public.gym_members m where m.gym_id = gs;
  insert into public.gym_messages(gym_id, kind, title, recipients) select gs, 'announcement', 'Note ' || n, 1000 from generate_series(1, 5) n;
  analyze public.crm_records, public.gym_members, public.member_push_tokens, public.gym_messages, public.gym_message_to;  -- as the live server does by itself
  t0 := clock_timestamp();
  perform count(*) from public._notice_who(gs, 'fees', (select array_agg('s' || n) from generate_series(1, 1000) n));
  raise notice '0242: who gets it, for 1,000 people, took %', clock_timestamp() - t0;
  t0 := clock_timestamp();
  r := pg_temp.t242_look('t242-own-T242GS', 'fees', 'both', (select array_agg('s' || n) from generate_series(1, 1000) n));
  x := case when clock_timestamp() - t0 < interval '3 seconds' then 'fast' else 'slow ' || (clock_timestamp() - t0) end;
  raise notice '0242: the look for 1,000 people took %', clock_timestamp() - t0;
  perform pg_temp.t242_ck('8look', x || ' ' || coalesce(r->>'err', (select count(*) filter (where e->>'state' = 'app' and e->>'got' = '5' and e->>'body' like 'Hi Speed, ₹1,500 of%')::text from jsonb_array_elements(r->'people') e)), 'fast 1000');
  t0 := clock_timestamp();
  r := pg_temp.t242_send('t242-own-T242GS', 'fees', 'both', (select array_agg('s' || n) from generate_series(1, 1000) n));
  x := case when clock_timestamp() - t0 < interval '3 seconds' then 'fast' else 'slow ' || (clock_timestamp() - t0) end;
  raise notice '0242: the send to 1,000 people took %', clock_timestamp() - t0;
  perform pg_temp.t242_ck('8send', x || ' ' || pg_temp.t242_say(r), 'fast 1000');

  select count(*), string_agg(' ' || l.label || ':' || l.bad, '' order by l.nr) into checks, fails from t242_log l;
  if fails is null then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $t242$;
