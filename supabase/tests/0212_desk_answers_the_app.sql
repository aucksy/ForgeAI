-- R-1317 test (0212): the desk's answer always reaches the member's phone. An app member waits with a proven number that
-- is not on the list. The desk lets them in (no plan, an old plan, a plan on an old record, a longer plan, an archived
-- record back, the number put right): linked at the end of the save, ONE pop-up. The desk declines a "Become a member"
-- request that came from the app: ONE pop-up for the person who sent it, never the reason.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an error,
-- so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0212 it fails (01, 03 to 07, 12, 15 to 17, 20 to 25, 28 and 31). Fake numbers only (90012 12xxx).

create or replace function pg_temp.t212_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- An app member at the gym whose proven number waits (as "not on the list" leaves it for an adult, 0147).
create or replace function pg_temp.t212_app(p_gym uuid, p_name text, p_phone text) returns uuid
  language plpgsql as $$
declare mid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, p_name, public._hash_key('t212-' || p_name || p_phone)) returning member_id into mid;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (mid, p_gym, p_phone);
  return mid;
end $$;

-- A list record / a plan, written as the panel writes them.
create or replace function pg_temp.t212_rec(p_gym uuid, p_id text, p_name text, p_phone text, p_days_ago int) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'member', p_id, jsonb_build_object(
    'fullName', p_name, 'phone', p_phone, 'createdAt', (extract(epoch from now()) * 1000)::bigint - p_days_ago::bigint * 86400000), 1)
$$;
create or replace function pg_temp.t212_plan(p_gym uuid, p_id text, p_member text, p_from int, p_to int) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'membership', p_id, jsonb_build_object(
    'memberId', p_member, 'planName', 'Monthly', 'startsOn', to_char(public._ist_today() + p_from, 'YYYY-MM-DD'),
    'endsOn', to_char(public._ist_today() + p_to, 'YYYY-MM-DD'), 'cancelled', false), 1)
$$;

-- The end of a save: what is deferred to the commit runs now.
create or replace function pg_temp.t212_saved() returns void
  language plpgsql as $$
begin
  set constraints all immediate;
  set constraints all deferred;
end $$;

-- linked number | how many pop-ups | kind: words | still waiting
create or replace function pg_temp.t212_sees(p_member uuid) returns text
  language sql as $$
  select coalesce((select checkin_phone from public.gym_members where member_id = p_member), 'none')
      || '|' || (select count(*) from public.member_push_notes where member_id = p_member)
      || '|' || coalesce((select string_agg(kind || ': ' || line, ' + ' order by line) from public.member_push_notes where member_id = p_member), '-')
      || '|' || (select count(*) from public.member_pending_phones where member_id = p_member)
$$;

-- A join form's request, and the desk's Decline (the panel's declinePatch).
create or replace function pg_temp.t212_form(p_gym uuid, p_id text, p_name text, p_phone text, p_more jsonb default '{}'::jsonb) returns void
  language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values (p_gym, 'enquiry', p_id, jsonb_build_object(
    'name', p_name, 'phone', '+91' || p_phone, 'status', 'open',
    'selfJoin', jsonb_build_object('planName', 'Monthly', 'startsOn', to_char(public._ist_today(), 'YYYY-MM-DD'), 'pay', 'desk', 'paid', false)) || p_more, 1)
$$;
create or replace function pg_temp.t212_no(p_gym uuid, p_id text) returns void
  language sql as $$
  update public.crm_records set data = data || jsonb_build_object('status', 'lost', 'lostReason', null, 'declined',
           jsonb_build_object('reason', 'Not a real request', 'note', 'secret desk note', 'at', 1, 'byName', 'Desk Vikas')), updated_at = now()
   where gym_id = p_gym and kind = 'enquiry' and id = p_id
$$;

do $$
declare
  g uuid; g2 uuid; a uuid; b uuid; n int; v bigint; r jsonb;
  fails text := ''; checks int := 0;
  added constant text := 'desk_added: T212 Gym added your number to their member list. Your membership is verified.';
  no_line constant text := 'desk_ask: T212 Gym could not accept your request. Talk to the front desk if this is a mistake.';
  welcome text := 'joined: Welcome! You are a member now. Your Monthly plan starts on ' || public._note_day(public._ist_today()) || '.';
begin
  insert into public.gyms(name, join_code, crm_version) values ('T212 Gym', 'T212G1', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T212 Two', 'T212G2', 1) returning gym_id into g2;

  -- 00-01. The desk adds the person and sells nothing now. In the middle of the save: nothing yet. At its end: linked, one
  -- pop-up, and the request in the app is closed with the record.
  a := pg_temp.t212_app(g, 'Asha Rao', '9001212001');
  r := public.member_ask_desk('t212-Asha Rao9001212001');
  perform pg_temp.t212_rec(g, 'r01', 'Asha Rao', '9001212001', 0);
  checks := checks + 1; fails := fails || pg_temp.t212_is('00middle', pg_temp.t212_sees(a), 'none|0|-|1');
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('01noplan', pg_temp.t212_sees(a), '+919001212001|1|' || added || '|0');
  checks := checks + 1; fails := fails || pg_temp.t212_is('01request',
    (select (e.data->>'status') || '/' || (e.data->>'memberId') from public.crm_records e
      where e.gym_id = g and e.kind = 'enquiry' and e.data->'deskAsk'->>'appMember' = a::text), 'joined/r01');
  checks := checks + 1; fails := fails || pg_temp.t212_is('01route', (select min(route) from public.member_push_notes where member_id = a), '/shop');
  -- The line waits 30 seconds for a plan; the sender leaves it alone until then.
  checks := checks + 1; fails := fails || pg_temp.t212_is('01waits',
    (select (created_at = now() + interval '30 seconds')::text from public.member_push_notes where member_id = a), 'true');
  -- It is sent. A plan sold the next day to a person who is in: no second pop-up, and the sent one keeps its words.
  update public.member_push_notes set done_at = now(), why_done = 'sent' where member_id = a;
  perform pg_temp.t212_plan(g, 'p01', 'r01', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('01later', pg_temp.t212_sees(a), '+919001212001|1|' || added || '|0');

  -- 02. As the panel does it: the person in one save, a plan from now in the NEXT save. One pop-up, "Welcome!" as today, and
  -- it goes at once.
  a := pg_temp.t212_app(g, 'Bina Shah', '9001212002');
  perform pg_temp.t212_rec(g, 'r02', 'Bina Shah', '9001212002', 0);
  perform pg_temp.t212_saved();
  perform pg_temp.t212_plan(g, 'p02', 'r02', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('02twosaves', pg_temp.t212_sees(a), '+919001212002|1|' || welcome || '|0');
  checks := checks + 1; fails := fails || pg_temp.t212_is('02now',
    (select (created_at = now())::text from public.member_push_notes where member_id = a), 'true');
  -- The person and the plan in ONE save: 0147's pop-up, and only that one.
  a := pg_temp.t212_app(g, 'Bala Rao', '9001212102');
  perform pg_temp.t212_rec(g, 'r02b', 'Bala Rao', '9001212102', 0);
  perform pg_temp.t212_plan(g, 'p02b', 'r02b', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('02onesave', pg_temp.t212_sees(a), '+919001212102|1|' || welcome || '|0');
  -- A plan of another person does not change a line that waits.
  a := pg_temp.t212_app(g, 'Bharat Vyas', '9001212202');
  perform pg_temp.t212_rec(g, 'r02c', 'Bharat Vyas', '9001212202', 0);
  perform pg_temp.t212_saved();
  perform pg_temp.t212_plan(g, 'p02c', 'r02b', 31, 60);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('02other', pg_temp.t212_sees(a), '+919001212202|1|' || added || '|0');

  -- 03. The person and the plan they have had for 40 days: linked and told, with no start day.
  a := pg_temp.t212_app(g, 'Chetan Das', '9001212003');
  perform pg_temp.t212_rec(g, 'r03', 'Chetan Das', '9001212003', 0);
  perform pg_temp.t212_plan(g, 'p03', 'r03', -40, 50);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('03oldplan', pg_temp.t212_sees(a), '+919001212003|1|' || added || '|0');

  -- 04. An OLD record (its plan ended 2 years ago). A change of its name lets nobody in. A plan from now does.
  perform pg_temp.t212_rec(g, 'r04', 'Deepa Nair', '9001212004', 900);
  perform pg_temp.t212_plan(g, 'p04a', 'r04', -800, -770);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Deepa Nair', '9001212004');
  update public.crm_records set data = data || '{"fullName":"Deepa  Nair"}' where gym_id = g and kind = 'member' and id = 'r04';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('04before', pg_temp.t212_sees(a), 'none|0|-|1');
  perform pg_temp.t212_plan(g, 'p04b', 'r04', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('04oldrecord', pg_temp.t212_sees(a), '+919001212004|1|' || welcome || '|0');

  -- 05. An old record whose last plan the desk makes longer.
  perform pg_temp.t212_rec(g, 'r05', 'Esha Jain', '9001212005', 900);
  perform pg_temp.t212_plan(g, 'p05', 'r05', -800, -770);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Esha Jain', '9001212005');
  update public.crm_records set data = data || jsonb_build_object('endsOn', to_char(public._ist_today() + 10, 'YYYY-MM-DD'))
   where gym_id = g and kind = 'membership' and id = 'p05';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('05longer', pg_temp.t212_sees(a), '+919001212005|1|' || added || '|0');

  -- 06. An archived record comes back.
  perform pg_temp.t212_rec(g, 'r06', 'Farah Khan', '9001212006', 10);
  update public.crm_records set data = data || '{"archived":true}' where gym_id = g and kind = 'member' and id = 'r06';
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Farah Khan', '9001212006');
  update public.crm_records set data = data || '{"archived":false}' where gym_id = g and kind = 'member' and id = 'r06';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('06back', pg_temp.t212_sees(a), '+919001212006|1|' || added || '|0');

  -- 07. The desk puts the number right, and nobody asked in the app (they went to the desk).
  perform pg_temp.t212_rec(g, 'r07', 'Gita Pai', '9001212907', 10);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Gita Pai', '9001212007');
  update public.crm_records set data = data || '{"phone":"9001212007"}' where gym_id = g and kind = 'member' and id = 'r07';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('07number', pg_temp.t212_sees(a), '+919001212007|1|' || added || '|0');

  -- 08. The same after a request in the app: 0167 answers, ONE pop-up in all.
  perform pg_temp.t212_rec(g, 'r08', 'Hema Iyer', '9001212908', 10);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Hema Iyer', '9001212008');
  r := public.member_ask_desk('t212-Hema Iyer9001212008');
  update public.crm_records set data = data || '{"phone":"9001212008"}' where gym_id = g and kind = 'member' and id = 'r08';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('08asked', pg_temp.t212_sees(a), '+919001212008|1|' || added || '|0');

  -- 09. Another app member checks in with the old number of that record: the desk decides, nobody is linked.
  perform pg_temp.t212_rec(g, 'r09', 'Indu Bose', '9001212909', 10);
  perform pg_temp.t212_saved();
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'Jatin Old', public._hash_key('t212-indu-old'), '+919001212909');
  a := pg_temp.t212_app(g, 'Indu Bose', '9001212009');
  update public.crm_records set data = data || '{"phone":"9001212009"}' where gym_id = g and kind = 'member' and id = 'r09';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('09inuse', pg_temp.t212_sees(a), 'none|0|-|1');

  -- 10. Another app member is already this person, and the desk renews their plan: the family member who waits with the
  -- same number is not "a member now".
  perform pg_temp.t212_rec(g, 'r10', 'Jay Mehta', '9001212010', 60);
  perform pg_temp.t212_plan(g, 'p10a', 'r10', -60, -30);
  perform pg_temp.t212_saved();
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, roster_id) values (g, 'Jay Mehta', public._hash_key('t212-jay'), '+919001212010', 'r10');
  a := pg_temp.t212_app(g, 'Kavya Mehta', '9001212010');
  perform pg_temp.t212_plan(g, 'p10b', 'r10', 0, 60);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('10family', pg_temp.t212_sees(a), 'none|0|-|1');

  -- 11. Two people on the list with one number and the app name fits neither: nobody can say who it is.
  a := pg_temp.t212_app(g, 'Lata Roy', '9001212011');
  perform pg_temp.t212_rec(g, 'r11a', 'Mohan Roy', '9001212011', 0);
  perform pg_temp.t212_rec(g, 'r11b', 'Nita Roy', '9001212011', 0);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('11two', pg_temp.t212_sees(a), 'none|0|-|1');

  -- 12. Two people wait with one number and the desk adds one of them: only that one, also when the other one came first.
  b := pg_temp.t212_app(g, 'Pia Puri', '9001212012');
  a := pg_temp.t212_app(g, 'Om Puri', '9001212012');
  perform pg_temp.t212_rec(g, 'r12a', 'Om Puri', '9001212012', 0);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12named', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    '+919001212012|1|' || added || '|0 none|0|-|1');
  -- Two wait and the added name fits neither: nobody.
  b := pg_temp.t212_app(g, 'Qadir Khan', '9001212112');
  a := pg_temp.t212_app(g, 'Rubina Khan', '9001212112');
  perform pg_temp.t212_rec(g, 'r12b', 'Salim Khan', '9001212112', 0);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12neither', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b), 'none|0|-|1 none|0|-|1');
  -- The desk puts the name right: now it fits one of them.
  update public.crm_records set data = data || '{"fullName":"Rubina Khan"}' where gym_id = g and kind = 'member' and id = 'r12b';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12rename', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    '+919001212112|1|' || added || '|0 none|0|-|1');

  -- 12b. As the panel does it, WITH a plan from now: the person in one save, the plan in the next. Only that person.
  b := pg_temp.t212_app(g, 'Pari Sood', '9001212212');
  a := pg_temp.t212_app(g, 'Omkar Sood', '9001212212');
  perform pg_temp.t212_rec(g, 'r12c', 'Omkar Sood', '9001212212', 0);
  perform pg_temp.t212_saved();
  perform pg_temp.t212_plan(g, 'p12c', 'r12c', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12plan', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    '+919001212212|1|' || welcome || '|0 none|0|-|1');
  -- The same in ONE save.
  b := pg_temp.t212_app(g, 'Pari Gill', '9001212312');
  a := pg_temp.t212_app(g, 'Omkar Gill', '9001212312');
  perform pg_temp.t212_rec(g, 'r12d', 'Omkar Gill', '9001212312', 0);
  perform pg_temp.t212_plan(g, 'p12d', 'r12d', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12planone', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    '+919001212312|1|' || welcome || '|0 none|0|-|1');
  -- 12e. The mother asked the desk in the app; the desk puts the number of the son's record right: the son, not she.
  perform pg_temp.t212_rec(g, 'r12e', 'Aman Bedi', '9001212913', 10);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Aman Bedi', '9001212412');
  b := pg_temp.t212_app(g, 'Rupa Bedi', '9001212412');
  r := public.member_ask_desk('t212-Rupa Bedi9001212412');
  update public.crm_records set data = data || '{"phone":"9001212412"}' where gym_id = g and kind = 'member' and id = 'r12e';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12asked', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    '+919001212412|1|' || added || '|0 none|0|-|1');

  -- 12f. ONE person waits with two installs, and the desk writes another form of the name: the newest install is told.
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (g, 'Sam Paul', public._hash_key('t212-sam-old'), now() - interval '9 days', now() - interval '9 days') returning member_id into b;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (b, g, '9001212512');
  a := pg_temp.t212_app(g, 'Sam Paul', '9001212512');
  perform pg_temp.t212_rec(g, 'r12f', 'Samuel Paul', '9001212512', 0);
  perform pg_temp.t212_saved();
  perform pg_temp.t212_plan(g, 'p12f', 'r12f', 0, 30);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('12twice', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    '+919001212512|1|' || welcome || '|0 none|0|-|1');

  -- 13. Added and taken away in the same save; added as archived; another gym; a person who left; a number proved over 30
  -- days ago: nothing.
  a := pg_temp.t212_app(g, 'Ravi Sen', '9001212013');
  perform pg_temp.t212_rec(g, 'r13', 'Ravi Sen', '9001212013', 0);
  update public.crm_records set deleted = true where gym_id = g and kind = 'member' and id = 'r13';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('13gone', pg_temp.t212_sees(a), 'none|0|-|1');
  perform pg_temp.t212_rec(g2, 'r13', 'Ravi Sen', '9001212013', 0);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('13othergym', pg_temp.t212_sees(a), 'none|0|-|1');
  update public.member_pending_phones set at = now() - interval '31 days' where member_id = a;
  update public.crm_records set deleted = false where gym_id = g and kind = 'member' and id = 'r13';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('13longago', pg_temp.t212_sees(a), 'none|0|-|1');
  a := pg_temp.t212_app(g, 'Sana Ali', '9001212014');
  update public.gym_members set left_at = now() where member_id = a;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (a, g, '9001212014') on conflict do nothing;
  perform pg_temp.t212_rec(g, 'r14', 'Sana Ali', '9001212014', 0);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('14left', split_part(pg_temp.t212_sees(a), '|', 2), '0');

  -- 15. A cancelled plan on an old record lets nobody in.
  perform pg_temp.t212_rec(g, 'r15', 'Tina Dey', '9001212015', 900);
  perform pg_temp.t212_plan(g, 'p15a', 'r15', -800, -770);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Tina Dey', '9001212015');
  perform pg_temp.t212_plan(g, 'p15b', 'r15', 0, 30);
  update public.crm_records set data = data || '{"cancelled":true}' where gym_id = g and kind = 'membership' and id = 'p15b';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('15cancelled', pg_temp.t212_sees(a), 'none|0|-|1');

  -- 15b. An old record becomes a member through a pass company.
  perform pg_temp.t212_rec(g, 'r15p', 'Tara Bose', '9001212115', 900);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Tara Bose', '9001212115');
  update public.crm_records set data = data || '{"passCompany":"Cult"}' where gym_id = g and kind = 'member' and id = 'r15p';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('15pass', pg_temp.t212_sees(a), '+919001212115|1|' || added || '|0');

  -- 15c. A member with a running plan and a renewal that is sold already: the number is put right, and no "Welcome!".
  perform pg_temp.t212_rec(g, 'r15c', 'Tejas Rao', '9001212915', 60);
  perform pg_temp.t212_plan(g, 'p15c', 'r15c', -20, 10);
  perform pg_temp.t212_plan(g, 'p15d', 'r15c', 11, 40);
  perform pg_temp.t212_saved();
  a := pg_temp.t212_app(g, 'Tejas Rao', '9001212215');
  update public.crm_records set data = data || '{"phone":"9001212215"}' where gym_id = g and kind = 'member' and id = 'r15c';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('15renewed', pg_temp.t212_sees(a), '+919001212215|1|' || added || '|0');

  -- 15d. The same person installed the app again: the old entry still has the record and went quiet. They are told.
  perform pg_temp.t212_rec(g, 'r15e', 'Usha Pal', '9001212916', 60);
  perform pg_temp.t212_saved();
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone_checked_at, roster_id, joined_at, last_seen)
    values (g, 'Usha Pal', public._hash_key('t212-usha-old'), '+919001212916', now() - interval '60 days', 'r15e', now() - interval '60 days', now() - interval '9 days');
  a := pg_temp.t212_app(g, 'Usha Pal', '9001212216');
  update public.crm_records set data = data || '{"phone":"9001212216"}' where gym_id = g and kind = 'member' and id = 'r15e';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('15again', pg_temp.t212_sees(a), '+919001212216|1|' || added || '|0');

  -- 16. Through the panel's own save (crm_push): saved, one pop-up, and the desk's next read (from the version its save
  -- gave back) brings the closed request.
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t212-owner'));
  a := pg_temp.t212_app(g, 'Uma Lal', '9001212016');
  r := public.member_ask_desk('t212-Uma Lal9001212016');
  select crm_version into v from public.gyms where gym_id = g;
  v := public.crm_push('t212-owner', v, jsonb_build_array(jsonb_build_object('k', 'member', 'id', 'r16', 'd',
         jsonb_build_object('fullName', 'Uma Lal', 'phone', '9001212016', 'createdAt', (extract(epoch from now()) * 1000)::bigint))));
  perform pg_temp.t212_saved();
  perform set_config('forgeai.actor_name', '', true);
  checks := checks + 1; fails := fails || pg_temp.t212_is('16push', pg_temp.t212_sees(a), '+919001212016|1|' || added || '|0');
  checks := checks + 1; fails := fails || pg_temp.t212_is('16read',
    (select string_agg(x->'d'->>'status', ',') from jsonb_array_elements(public.crm_pull('t212-owner', v)->'records') x
      where x->>'k' = 'enquiry' and x->'d'->'deskAsk'->>'appMember' = a::text), 'joined');

  -- 17. A fault in here never stops the save, and is written down (0191).
  a := pg_temp.t212_app(g, 'Veer Rana', '9001212017');
  delete from public.server_faults;
  alter table public.member_push_notes add constraint t212_no_note check (kind <> 'desk_added') not valid;
  perform pg_temp.t212_rec(g, 'r17', 'Veer Rana', '9001212017', 0);
  perform pg_temp.t212_saved();
  alter table public.member_push_notes drop constraint t212_no_note;
  checks := checks + 1; fails := fails || pg_temp.t212_is('17written',
    (select string_agg(fn || ' ' || state, ',') from public.server_faults), '_push_note 23514');
  checks := checks + 1; fails := fails || pg_temp.t212_is('17fault',
    (select count(*)::text from public.crm_records where gym_id = g and id = 'r17') || '/' || pg_temp.t212_sees(a), '1/+919001212017|0|-|0');

  -- 20-21. Decline of "Become a member" from the app: one pop-up with the kind line, never the reason, the note or who.
  -- Reopened and declined again: no second one.
  a := pg_temp.t212_app(g, 'Wasim Beg', '9001212020');
  perform pg_temp.t212_form(g, 'e20', 'Wasim Beg', '9001212020');
  perform pg_temp.t212_no(g, 'e20');
  checks := checks + 1; fails := fails || pg_temp.t212_is('20declined', pg_temp.t212_sees(a), 'none|1|' || no_line || '|1');
  update public.crm_records set data = data || '{"status":"open","declined":null}' where gym_id = g and id = 'e20';
  perform pg_temp.t212_no(g, 'e20');
  checks := checks + 1; fails := fails || pg_temp.t212_is('21again', split_part(pg_temp.t212_sees(a), '|', 2), '1');

  -- 22. Two people wait with one number: the person on the form is told, the other one is not.
  a := pg_temp.t212_app(g, 'Xena Roy', '9001212022');
  b := pg_temp.t212_app(g, 'Yash Roy', '9001212022');
  perform pg_temp.t212_form(g, 'e22', 'Xena Roy', '9001212022');
  perform pg_temp.t212_no(g, 'e22');
  checks := checks + 1; fails := fails || pg_temp.t212_is('22named', split_part(pg_temp.t212_sees(a), '|', 2) || '/' || split_part(pg_temp.t212_sees(b), '|', 2), '1/0');

  -- 23. The name on the form is written in another way, and only one person waits with the number: told. Two wait and the
  -- name fits neither: nobody.
  a := pg_temp.t212_app(g, 'Zoya', '9001212023');
  perform pg_temp.t212_form(g, 'e23', 'Mrs Zoya Khan', '9001212023');
  perform pg_temp.t212_no(g, 'e23');
  checks := checks + 1; fails := fails || pg_temp.t212_is('23othername', split_part(pg_temp.t212_sees(a), '|', 2), '1');
  b := pg_temp.t212_app(g, 'Aman', '9001212023');
  perform pg_temp.t212_form(g, 'e23b', 'Rohit Khan', '9001212023');
  perform pg_temp.t212_no(g, 'e23b');
  checks := checks + 1; fails := fails || pg_temp.t212_is('23neither', split_part(pg_temp.t212_sees(a), '|', 2) || '/' || split_part(pg_temp.t212_sees(b), '|', 2), '1/0');

  -- 24. A request that is both. The same person asked the desk, then sent the form: told once. The mother asked and the
  -- daughter sent the form with the same number: the daughter is told, the mother is not.
  a := pg_temp.t212_app(g, 'Bela Sen', '9001212024');
  perform pg_temp.t212_form(g, 'e24', 'Bela Sen', '9001212024', jsonb_build_object('deskAsk', jsonb_build_object('at', 1, 'appMember', a::text)));
  perform pg_temp.t212_no(g, 'e24');
  checks := checks + 1; fails := fails || pg_temp.t212_is('24both', pg_temp.t212_sees(a), 'none|1|' || no_line || '|1');

  a := pg_temp.t212_app(g, 'Champa Sen', '9001212124');
  b := pg_temp.t212_app(g, 'Diya Sen', '9001212124');
  perform pg_temp.t212_form(g, 'e24b', 'Diya Sen', '9001212124', jsonb_build_object('deskAsk', jsonb_build_object('at', 1, 'appMember', a::text)));
  perform pg_temp.t212_no(g, 'e24b');
  checks := checks + 1; fails := fails || pg_temp.t212_is('24daughter', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    'none|0|-|1 none|1|' || no_line || '|1');

  -- 25. "Already a member here" and the list would let them in: no refusal on the phone.
  a := pg_temp.t212_app(g, 'Dev Anand', '9001212025');
  perform pg_temp.t212_form(g, 'e25', 'Dev Anand', '9001212025');
  perform pg_temp.t212_rec(g, 'r25', 'Dev Anand', '9001212025', 0);
  perform pg_temp.t212_no(g, 'e25');
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('25onlist', pg_temp.t212_sees(a), '+919001212025|1|' || added || '|0');

  -- 26. A form from the web page only (nobody in the app): nothing. "Not interested" (no declined block): nothing.
  select count(*) into n from public.member_push_notes;
  perform pg_temp.t212_form(g, 'e26', 'Web Person', '9001212026');
  perform pg_temp.t212_no(g, 'e26');
  a := pg_temp.t212_app(g, 'Eva Das', '9001212027');
  perform pg_temp.t212_form(g, 'e27', 'Eva Das', '9001212027');
  update public.crm_records set data = data || '{"status":"lost","lostReason":"price"}' where gym_id = g and id = 'e27';
  checks := checks + 1; fails := fails || pg_temp.t212_is('26web', ((select count(*) from public.member_push_notes) - n)::text, '0');

  -- 28. Their number is their own check-in number and is no longer on the list: the same pop-up.
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'Gopal Nath', public._hash_key('t212-gopal'), '+919001212028') returning member_id into a;
  perform pg_temp.t212_form(g, 'e28', 'Gopal Nath', '9001212028');
  perform pg_temp.t212_no(g, 'e28');
  checks := checks + 1; fails := fails || pg_temp.t212_is('28linked', split_part(pg_temp.t212_sees(a), '|', 3), no_line);

  -- 29. "Close as not a member" of a plain request keeps its own words (0167).
  a := pg_temp.t212_app(g, 'Hari Om', '9001212029');
  r := public.member_ask_desk('t212-Hari Om9001212029');
  update public.crm_records set data = data || jsonb_build_object('status', 'lost', 'declined', jsonb_build_object('reason', null, 'at', 1))
   where gym_id = g and kind = 'enquiry' and data->'deskAsk'->>'appMember' = a::text;
  checks := checks + 1; fails := fails || pg_temp.t212_is('29plain', split_part(pg_temp.t212_sees(a), '|', 3),
    'desk_ask: T212 Gym could not find your membership. Open the app to see what to do next.');

  -- 30. A big import with nobody waiting for these numbers: no pop-up, nobody linked.
  select count(*) into n from public.member_push_notes;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'member', 'imp-' || i, jsonb_build_object('fullName', 'Import ' || i, 'phone', '90013' || lpad(i::text, 5, '0'),
           'createdAt', (extract(epoch from now()) * 1000)::bigint, 'importId', 'x'), 1 from generate_series(1, 500) i;
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('30import', ((select count(*) from public.member_push_notes) - n)::text, '0');

  -- 30b. An import in two saves, the people first. An old member of 2 years ago has the number that a stranger has today:
  -- not linked, not told, also after the plan came. A member of this year on the same import: told when the plan came.
  a := pg_temp.t212_app(g, 'Ravi Nath', '9001212030');
  b := pg_temp.t212_app(g, 'Sima Nath', '9001212130');
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'member', x.id, jsonb_build_object('fullName', x.nm, 'phone', x.ph, 'createdAt', (extract(epoch from now()) * 1000)::bigint,
           'importId', 'import-1'), 1 from (values ('r30a', 'Mohan Lal', '9001212030'), ('r30b', 'Sima Nath', '9001212130')) x(id, nm, ph);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('30people', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b), 'none|0|-|1 none|0|-|1');
  perform pg_temp.t212_plan(g, 'p30a', 'r30a', -760, -730);
  perform pg_temp.t212_plan(g, 'p30b', 'r30b', -100, -10);
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('30plans', pg_temp.t212_sees(a) || ' ' || pg_temp.t212_sees(b),
    'none|0|-|1 +919001212130|1|' || added || '|0');
  -- 30c. Taken away again in the 30 seconds (the undo of an import): the line does not go out.
  update public.crm_records set deleted = true where gym_id = g and kind = 'member' and id = 'r30b';
  perform pg_temp.t212_saved();
  checks := checks + 1; fails := fails || pg_temp.t212_is('30undo', (select count(*) from public.member_push_notes where member_id = b)::text, '0');

  -- 31. Nobody outside may call the new functions.
  checks := checks + 1; fails := fails || pg_temp.t212_is('31rights',
    (select string_agg(coalesce(has_function_privilege(w, to_regprocedure(f)::oid, 'execute')::text, 'none'), ',')
       from unnest(array['anon', 'authenticated']) w,
            unnest(array['public._r1317_let_in(uuid, text, text)', 'public._r1317_saved()', 'public._r1317_plan_came(uuid, text)',
                         'public._r1317_welcome(uuid, text)', 'public._r1317_not_theirs(uuid, text, text, uuid, text)']) f),
    'false,false,false,false,false,false,false,false,false,false');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
