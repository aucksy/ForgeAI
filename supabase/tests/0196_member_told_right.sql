-- The member and the desk are told the right thing (0196, R-1199: openspec/changes/member-told-right). Runs in CI after
-- every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an error, so
-- it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- "Red before" (task 1.5), on a database without 0196: take out the is_pack check and all from "marks: who opened WhatsApp"
-- to the line before "if fails =". The parts "plan" and "calm" run without 0196 and end in RESULT FAIL with the wrong rows.
-- One transaction, so now() stands still. Fake numbers only (90001 960xx).

create or replace function pg_temp.t196_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A statement's answer: 'ok', or the error it raised.
create or replace function pg_temp.t196_run(q text) returns text
  language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- A day as the records keep it: today and p_n days.
create or replace function pg_temp.t196_day(p_n int) returns text
  language sql as $$ select to_char((now() at time zone 'Asia/Kolkata')::date + p_n, 'YYYY-MM-DD') $$;

-- A person on the list whose app proved the number. The app key is 't196-row-<n>', the list id 't196-m<n>'.
create or replace function pg_temp.t196_person(p_gym uuid, p_n int) returns void
  language plpgsql as $$
begin
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash)
    values (p_gym, 'Asha', '+91' || (9000196000 + p_n), now(), public._hash_key('t196-row-' || p_n));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'member', 't196-m' || p_n, jsonb_build_object('fullName', 'Asha Verma', 'phone', '+91' || (9000196000 + p_n),
      'archived', false, 'createdAt', 1, 'dateOfBirth', '1994-03-09'), 1);
end $$;

-- A sale. p_total null: a gym plan. Else a pack with p_used of p_total sessions, trainer Ravi.
create or replace function pg_temp.t196_sale(p_gym uuid, p_n int, p_name text, p_from int, p_to int,
                                              p_total int default null, p_used int default 0, p_cancelled boolean default false)
  returns void language sql as $$
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'membership', 't196-s' || p_n || '-' || replace(p_name, ' ', ''),
     jsonb_build_object('memberId', 't196-m' || p_n, 'planName', p_name, 'startsOn', pg_temp.t196_day(p_from),
       'endsOn', pg_temp.t196_day(p_to), 'cancelled', p_cancelled, 'priceP', 150000)
     || case when p_total is null then '{}'::jsonb else jsonb_build_object('ptSessions', p_total, 'trainer', 'Ravi',
       'ptLog', (select coalesce(jsonb_agg('2026-01-01'::text), '[]'::jsonb) from generate_series(1, p_used))) end, 1)
$$;

-- The answer in one line, days counted from today: 'current:its last day | next:its first day | lastEndedOn | sessions'.
create or replace function pg_temp.t196_read(p_n int) returns text
  language plpgsql as $$
declare
  r jsonb := public.member_membership('t196-row-' || p_n);
  td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if r->>'ok' is distinct from 'true' then return r::text; end if;
  return coalesce((r->'current'->>'planName') || ':' || ((r->'current'->>'endsOn')::date - td), '-')
    || ' | ' || coalesce((r->'next'->>'planName') || ':' || ((r->'next'->>'startsOn')::date - td), '-')
    || ' | ' || coalesce(((r->>'lastEndedOn')::date - td)::text, '-')
    || ' | ' || case when coalesce((r->'current'->>'ptSessions')::int, 0) = 0 then '-'
                     else (r->'current'->>'ptUsed') || ' of ' || (r->'current'->>'ptSessions') || ' ' || coalesce(r->'current'->>'trainer', 'nobody') end;
end $$;

-- A message's quiet mark and its push job: 'false/due', 'true/quiet', ...
create or replace function pg_temp.t196_state(p_msg jsonb) returns text
  language sql as $$
  select (select quiet::text from public.gym_messages where message_id = (p_msg->>'id')::uuid) || '/' ||
         coalesce((select coalesce(why_done, 'due') from public.push_jobs where kind = 'message' and ref_id = (p_msg->>'id')::uuid), 'no job')
$$;

-- A gym with an owner. The owner's key is 't196-owner-<code>'.
create or replace function pg_temp.t196_gym(p_code text, p_phone text) returns uuid
  language plpgsql as $$
declare g uuid; s uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T196 ' || p_code, 'T196' || p_code, 1) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Olga', p_phone, 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t196-owner-' || p_code));
  return g;
end $$;

do $t196$
declare
  ga uuid; gb uuid; g uuid; s uuid; m1 uuid; m2 uuid; w record; x text;
  r jsonb; a jsonb; b jsonb; c jsonb; d jsonb;
  noon timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day 12 hours') at time zone 'Asia/Kolkata';
  eve timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day 18 hours') at time zone 'Asia/Kolkata';
  fails text := ''; checks int := 0; i int;
begin
  -- Real jobs (live SQL Editor) never get in the way: finished for this test only (undone at the end).
  update public.push_jobs set done_at = now() where done_at is null;

  -- ================================================================ plan: the table of tasks.md 1.1
  ga := pg_temp.t196_gym('PA', '9000196901');
  for i in 1..28 loop perform pg_temp.t196_person(ga, i); end loop;

  perform pg_temp.t196_sale(ga, 1, 'Monthly', -20, 10);
  perform pg_temp.t196_sale(ga, 1, 'PT 12', -5, 30, 12, 3);
  perform pg_temp.t196_sale(ga, 2, 'Monthly', -20, 30);
  perform pg_temp.t196_sale(ga, 2, 'PT 12', -5, 10, 12, 3);
  perform pg_temp.t196_sale(ga, 3, 'Monthly', -20, 7);
  perform pg_temp.t196_sale(ga, 3, 'PT 12', 3, 7, 12, 0);
  perform pg_temp.t196_sale(ga, 4, 'Monthly', -20, 7);
  perform pg_temp.t196_sale(ga, 4, 'Later', 8, 38);
  perform pg_temp.t196_sale(ga, 5, 'Monthly', -50, -20);
  perform pg_temp.t196_sale(ga, 5, 'PT 12', -30, -2, 12, 3);
  perform pg_temp.t196_sale(ga, 6, 'Monthly', -50, -20);
  perform pg_temp.t196_sale(ga, 6, 'PT 12', -5, 30, 12, 3);
  perform pg_temp.t196_sale(ga, 7, 'Monthly', -20, 10, null, 0, true);
  perform pg_temp.t196_sale(ga, 7, 'PT 12', -5, 30, 12, 3);
  perform pg_temp.t196_sale(ga, 8, 'Monthly', -20, 60);
  perform pg_temp.t196_sale(ga, 8, 'PT 12', -20, 30, 12, 12);
  perform pg_temp.t196_sale(ga, 8, 'PT 10', -2, 30, 10, 1);
  perform pg_temp.t196_sale(ga, 9, 'Monthly', -20, 10);
  perform pg_temp.t196_sale(ga, 9, 'PT 12', -5, 30, 12, 3, true);
  perform pg_temp.t196_sale(ga, 10, 'PT 12', -30, -5, 12, 3);
  perform pg_temp.t196_sale(ga, 11, 'Monthly', -395, -365);
  perform pg_temp.t196_sale(ga, 11, 'PT 12', -20, 10, 12, 3);
  perform pg_temp.t196_sale(ga, 11, 'PT next', 11, 40, 12, 0);
  perform pg_temp.t196_sale(ga, 12, 'Monthly', -50, -20);
  perform pg_temp.t196_sale(ga, 12, 'PT 12', -20, 10, 12, 3);
  perform pg_temp.t196_sale(ga, 12, 'PT next', 11, 40, 12, 0);
  perform pg_temp.t196_sale(ga, 13, 'Monthly', -39, -9);
  perform pg_temp.t196_sale(ga, 13, 'PT next', 3, 33, 12, 0);
  perform pg_temp.t196_sale(ga, 14, 'Monthly', -20, 7);
  perform pg_temp.t196_sale(ga, 14, 'PT next', 8, 38, 12, 0);
  perform pg_temp.t196_sale(ga, 15, 'Monthly', -395, -365);
  perform pg_temp.t196_sale(ga, 15, 'PT 12', -30, -2, 12, 3);
  perform pg_temp.t196_sale(ga, 16, 'Monthly', -20, 7);
  perform pg_temp.t196_sale(ga, 16, 'PT next', 3, 33, 12, 0);
  perform pg_temp.t196_sale(ga, 17, 'Monthly', -20, 10);
  perform pg_temp.t196_sale(ga, 17, 'PT 10', -10, 20, 10, 4);
  perform pg_temp.t196_sale(ga, 17, 'PT 20', -5, 60, 20, 1);
  perform pg_temp.t196_sale(ga, 18, 'Monthly', -20, 10);
  perform pg_temp.t196_sale(ga, 18, 'Later', 11, 40);
  perform pg_temp.t196_sale(ga, 18, 'PT 12', -5, 30, 12, 3);
  perform pg_temp.t196_sale(ga, 19, 'PT next', 3, 33, 12, 0);
  perform pg_temp.t196_sale(ga, 19, 'Later', 20, 50);
  perform pg_temp.t196_sale(ga, 20, 'Monthly', -20, 0);
  perform pg_temp.t196_sale(ga, 20, 'PT 12', -5, 30, 12, 3);
  -- 21: two packs beside a gym plan, no session left in either: those of the newest pack.
  perform pg_temp.t196_sale(ga, 21, 'Monthly', -20, 60);
  perform pg_temp.t196_sale(ga, 21, 'PT 12', -20, 30, 12, 12);
  perform pg_temp.t196_sale(ga, 21, 'PT 10', -2, 30, 10, 10);
  -- 22: only gym plans, two of them run (as before: the one that ends last).
  perform pg_temp.t196_sale(ga, 22, 'Monthly', -20, 5);
  perform pg_temp.t196_sale(ga, 22, 'Yearly', -10, 90);
  -- 23: the only running plan has training in it (as before).
  perform pg_temp.t196_sale(ga, 23, 'Quarterly + PT', -20, 70, 12, 3);
  -- 25: a small gym plan sold on top of a long plan with training in it: the long one stays the plan, as before.
  perform pg_temp.t196_sale(ga, 25, 'Annual + PT 48', -165, 200, 48, 10);
  perform pg_temp.t196_sale(ga, 25, 'Zumba monthly', -5, 30);
  -- 26: the pack runs on over a renewal of the gym plan: it was sold on top of the plan before, so it stays an extra.
  perform pg_temp.t196_sale(ga, 26, 'Monthly', -41, -11);
  perform pg_temp.t196_sale(ga, 26, 'Monthly new', -10, 20);
  perform pg_temp.t196_sale(ga, 26, 'PT 12', -20, 40, 12, 3);
  -- 27: no gym plan runs; of two packs the one that ends last, also when only that one was sold on top of the old plan.
  perform pg_temp.t196_sale(ga, 27, 'Monthly', -40, -10);
  perform pg_temp.t196_sale(ga, 27, 'PT A', -15, 30, 12, 3);
  perform pg_temp.t196_sale(ga, 27, 'PT B', -5, 20, 10, 1);
  -- 28: accepted (design.md D1a): a renewal with training started before the old gym plan ended, then a small gym plan was
  -- sold. The small one is the plan until it ends, then the renewal. Its last day and its sessions stay in the answer.
  perform pg_temp.t196_sale(ga, 28, 'Monthly', -45, -15);
  perform pg_temp.t196_sale(ga, 28, 'Quarterly + PT', -20, 70, 12, 3);
  perform pg_temp.t196_sale(ga, 28, 'Zumba monthly', -5, 25);
  -- 24: a last day that is no real day must not take the whole answer away.
  perform pg_temp.t196_sale(ga, 24, 'Monthly', -20, 10);
  perform pg_temp.t196_sale(ga, 24, 'PT 12', -5, 30, 12, 3);
  update public.crm_records set data = data || '{"endsOn":"2098-02-30"}' where gym_id = ga and id = 't196-s24-Monthly';
  update public.crm_records set data = data || '{"endsOn":"2099-01-31"}' where gym_id = ga and id = 't196-s24-PT12';

  for w in select * from (values
    (1,  'Monthly:10 | PT 12:11 | - | 3 of 12 Ravi'),
    (2,  'Monthly:30 | - | - | 3 of 12 Ravi'),
    (3,  'Monthly:7 | - | - | -'),
    (4,  'Monthly:7 | Later:8 | - | -'),
    (5,  '- | - | -2 | -'),
    (6,  'PT 12:30 | - | -20 | 3 of 12 Ravi'),
    (7,  'PT 12:30 | - | - | 3 of 12 Ravi'),
    (8,  'Monthly:60 | - | - | 1 of 10 Ravi'),
    (9,  'Monthly:10 | - | - | -'),
    (10, '- | - | -5 | -'),
    (11, 'PT 12:10 | PT next:11 | -365 | 3 of 12 Ravi'),
    (12, 'PT 12:10 | PT next:11 | -20 | 3 of 12 Ravi'),
    (13, '- | PT next:3 | -9 | -'),
    (14, 'Monthly:7 | PT next:8 | - | -'),
    (15, '- | - | -2 | -'),
    (16, 'Monthly:7 | PT next:3 | - | -'),
    (17, 'Monthly:10 | PT 20:11 | - | 4 of 10 Ravi'),
    (18, 'Monthly:10 | Later:11 | - | 3 of 12 Ravi'),
    (19, '- | PT next:3 | - | -'),
    (20, 'Monthly:0 | PT 12:1 | - | 3 of 12 Ravi'),
    (21, 'Monthly:60 | - | - | 10 of 10 Ravi'),
    (22, 'Yearly:90 | - | - | -'),
    (23, 'Quarterly + PT:70 | - | - | 3 of 12 Ravi'),
    (25, 'Annual + PT 48:200 | - | - | 10 of 48 Ravi'),
    (26, 'Monthly new:20 | PT 12:21 | -11 | 3 of 12 Ravi'),
    (27, 'PT A:30 | - | -10 | 3 of 12 Ravi'),
    (28, 'Zumba monthly:25 | Quarterly + PT:26 | -15 | 3 of 12 Ravi')) as v(n, want) order by n loop
    checks := checks + 1; fails := fails || pg_temp.t196_is('plan' || w.n, pg_temp.t196_read(w.n), w.want);
    -- reminder: the automatic reminders still get this member's own answer (its dates are null when the plan answer fails).
    r := public.member_auto_reminders('t196-row-' || w.n);
    checks := checks + 1; fails := fails || pg_temp.t196_is('reminder' || w.n, (r->>'ok') || '/' || (r->>'birthday'), 'true/03-09');
  end loop;

  r := public.member_membership('t196-row-24');
  checks := checks + 1; fails := fails || pg_temp.t196_is('plan24 no real day', (r->>'ok') || '/' || (r->'current'->>'planName') || '/' || (r->'next'->>'startsOn'),
    'true/Monthly/' || pg_temp.t196_day(-5));
  -- The answer keeps its shape: a member with no pack has exactly the old fields; packStartsOn stands only beside a pack.
  r := public.member_membership('t196-row-4');
  checks := checks + 1; fails := fails || pg_temp.t196_is('plan fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(r->'current') k),
    'endsOn,planName,ptSessions,ptUsed,startsOn,trainer');
  checks := checks + 1; fails := fails || pg_temp.t196_is('plan next fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(r->'next') k), 'endsOn,planName,startsOn');
  checks := checks + 1; fails := fails || pg_temp.t196_is('plan packStartsOn', public.member_membership('t196-row-1')->'current'->>'packStartsOn', pg_temp.t196_day(-5));
  checks := checks + 1; fails := fails || pg_temp.t196_is('plan next ends', public.member_membership('t196-row-17')->'next'->>'endsOn', pg_temp.t196_day(60));
  checks := checks + 1;
  if public.member_membership('t196-row-1')::text ~* 'price|amount|paise|payment' then fails := fails || ' plan:money in the answer'; end if;
  -- What counts as a pack: as the panel (a whole number above 0).
  checks := checks + 1; fails := fails || pg_temp.t196_is('is_pack', (select string_agg(public._is_pack(j)::text, ',' order by n) from (values
    (1, '{"ptSessions":12}'::jsonb), (2, '{"ptSessions":"012"}'), (3, '{"ptSessions":0}'), (4, '{"ptSessions":null}'), (5, '{}'), (6, '{"ptSessions":-3}'), (7, '{"ptSessions":1.5}')) as v(n, j)),
    'true,true,false,false,false,false,false');
  -- Still works: ask a trainer and check in with a plan and a pack (1) and with only a running pack (6); not when the pack ended (10).
  for w in select * from (values (1, 'ok', 'true/true'), (6, 'ok', 'true/true'), (10, 'NO_PLAN', 'true/false')) as v(n, ask, came) order by n loop
    checks := checks + 1; fails := fails || pg_temp.t196_is('ask trainer' || w.n,
      pg_temp.t196_run(format('select public.member_ask_trainer(%L, null, %L)', 't196-row-' || w.n, 'How do I fix my squat?')), w.ask);
    r := public.member_check_in('t196-row-' || w.n, 'T196PA', null);
    checks := checks + 1; fails := fails || pg_temp.t196_is('check in' || w.n, coalesce(r->>'error', (r->>'ok') || '/' || (r->>'planOk')), w.came);
  end loop;

  -- ================================================================ calm: who rings
  -- 1. Two announcements, then "Gym closed": it rings. A gym each, because the count is a day's.
  perform pg_temp.t196_gym('CA', '9000196902');
  perform public.owner_send_message('t196-owner-CA', 'announcement', 'One', '');
  perform public.owner_send_message('t196-owner-CA', 'announcement', 'Two', '');
  a := public.owner_send_message('t196-owner-CA', 'closed', 'Closed', '');
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm closed 3rd', pg_temp.t196_state(a), 'false/due');
  -- 2. ... and a timing change, a reminder, an offer after it stay quiet.
  b := public.owner_send_message('t196-owner-CA', 'timing', 'Timing', '');
  c := public.owner_send_message('t196-owner-CA', 'reminder', 'Reminder', '');
  d := public.owner_send_message('t196-owner-CA', 'offer', 'Offer', '');
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm others quiet', pg_temp.t196_state(b) || ',' || pg_temp.t196_state(c) || ',' || pg_temp.t196_state(d), 'true/quiet,true/quiet,true/quiet');

  -- 3. Two notes to one member each, then an announcement: it rings.
  g := pg_temp.t196_gym('CB', '9000196903');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha', public._hash_key('t196-cb-1')) returning member_id into m1;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Ravi', public._hash_key('t196-cb-2')) returning member_id into m2;
  perform public.owner_send_message('t196-owner-CB', 'announcement', 'Well done', '', array[m1]);
  perform public.owner_send_message('t196-owner-CB', 'announcement', 'Well done', '', array[m2]);
  a := public.owner_send_message('t196-owner-CB', 'announcement', 'For all', '');
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm after two notes', pg_temp.t196_state(a), 'false/due');
  -- 4. A second note to the same member stands outside the count since 0198 (R-1251): it rings.
  b := public.owner_send_message('t196-owner-CB', 'announcement', 'Well done', '', array[m1]);
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm note after three', pg_temp.t196_state(b), 'false/due');

  -- 5. Two messages to groups of 2 count: the next announcement is quiet.
  g := pg_temp.t196_gym('CC', '9000196904');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha', public._hash_key('t196-cc-1')) returning member_id into m1;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Ravi', public._hash_key('t196-cc-2')) returning member_id into m2;
  perform public.owner_send_message('t196-owner-CC', 'announcement', 'Group 1', '', array[m1, m2]);
  perform public.owner_send_message('t196-owner-CC', 'announcement', 'Group 2', '', array[m1, m2]);
  a := public.owner_send_message('t196-owner-CC', 'announcement', 'For all', '');
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm after two groups', pg_temp.t196_state(a), 'true/quiet');

  -- 6. Three notes to the same one member: the first two stand outside the count (0198), so the third is the day's first: it rings.
  g := pg_temp.t196_gym('CD', '9000196905');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha', public._hash_key('t196-cd-1')) returning member_id into m1;
  a := public.owner_send_message('t196-owner-CD', 'announcement', 'One', '', array[m1]);
  b := public.owner_send_message('t196-owner-CD', 'announcement', 'Two', '', array[m1]);
  c := public.owner_send_message('t196-owner-CD', 'announcement', 'Three', '', array[m1]);
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm three notes', pg_temp.t196_state(a) || ',' || pg_temp.t196_state(b) || ',' || pg_temp.t196_state(c), 'false/due,false/due,false/due');

  -- 7. Two announcements, then a note to one member: it rings (0198). A third and later note to that member goes by the count: quiet.
  g := pg_temp.t196_gym('CE', '9000196906');
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha', public._hash_key('t196-ce-1')) returning member_id into m1;
  perform public.owner_send_message('t196-owner-CE', 'announcement', 'One', '');
  perform public.owner_send_message('t196-owner-CE', 'announcement', 'Two', '');
  a := public.owner_send_message('t196-owner-CE', 'announcement', 'Well done', '', array[m1]);
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm note as 3rd', pg_temp.t196_state(a), 'false/due');
  perform public.owner_send_message('t196-owner-CE', 'announcement', 'Well done again', '', array[m1]);
  b := public.owner_send_message('t196-owner-CE', 'announcement', 'And again', '', array[m1]);
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm third note, 3rd', pg_temp.t196_state(b), 'true/quiet');

  -- 8. A timed "Gym closed" for tomorrow, after two for tomorrow: it rings at its time; an announcement stays quiet.
  perform pg_temp.t196_gym('CF', '9000196907');
  perform public.owner_send_message('t196-owner-CF', 'announcement', 'Tomorrow 1', '', null, noon);
  perform public.owner_send_message('t196-owner-CF', 'announcement', 'Tomorrow 2', '', null, noon);
  a := public.owner_send_message('t196-owner-CF', 'closed', 'Closed', '', null, eve);
  b := public.owner_send_message('t196-owner-CF', 'announcement', 'Tomorrow 3', '', null, eve);
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm timed', pg_temp.t196_state(a) || ',' || pg_temp.t196_state(b), 'false/due,true/quiet');
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm timed due', (select (due_at = eve)::text from public.push_jobs where kind = 'message' and ref_id = (a->>'id')::uuid), 'true');

  -- 9. Ten a day: the 11th is refused, also "Gym closed".
  perform pg_temp.t196_gym('CG', '9000196908');
  for i in 1..10 loop perform public.owner_send_message('t196-owner-CG', 'closed', 'Closed ' || i, ''); end loop;
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm 11th', pg_temp.t196_run($q$select public.owner_send_message('t196-owner-CG', 'closed', 'Closed 11', '')$q$), 'TOO_MANY');

  -- 9b. Timed messages of earlier days can add up on one day: "Gym closed" rings as the 10th, not as the 11th.
  g := pg_temp.t196_gym('CI', '9000196913');
  for i in 1..9 loop perform public.owner_send_message('t196-owner-CI', 'announcement', 'Tomorrow ' || i, '', null, noon); end loop;
  update public.gym_messages set created_at = created_at - interval '2 days' where gym_id = g;
  a := public.owner_send_message('t196-owner-CI', 'closed', 'Closed', '', null, eve);
  b := public.owner_send_message('t196-owner-CI', 'closed', 'Closed again', '', null, eve);
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm closed 10th and 11th', pg_temp.t196_state(a) || ',' || pg_temp.t196_state(b), 'false/due,true/quiet');

  -- 10. A message taken back does not count.
  perform pg_temp.t196_gym('CH', '9000196909');
  a := public.owner_send_message('t196-owner-CH', 'announcement', 'One', '');
  perform public.owner_withdraw_message('t196-owner-CH', (a->>'id')::uuid);
  perform public.owner_send_message('t196-owner-CH', 'announcement', 'Two', '');
  b := public.owner_send_message('t196-owner-CH', 'announcement', 'Three', '');
  c := public.owner_send_message('t196-owner-CH', 'announcement', 'Four', '');
  checks := checks + 1; fails := fails || pg_temp.t196_is('calm taken back', pg_temp.t196_state(b) || ',' || pg_temp.t196_state(c), 'false/due,true/quiet');

  -- ================================================================ marks: who opened WhatsApp
  ga := pg_temp.t196_gym('MA', '9000196910');
  gb := pg_temp.t196_gym('MB', '9000196911');
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, '  Meena  ', '9000196912', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t196-desk'));
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key('t196-old-key'));
  insert into public.gym_members(gym_id, name, key_hash) values (ga, 'Asha', public._hash_key('t196-app'));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'member', 't196-asha', '{"fullName":"Asha Verma"}', 1), (ga, 'member', 't196-ravi', '{"fullName":"Ravi Rao"}', 1),
    (ga, 'member', 't196-zoya', '{"fullName":"Zoya Khan"}', 1), (ga, 'member', 't196-omar', '{"fullName":"Omar Ali"}', 1),
    (gb, 'member', 't196-bilal', '{"fullName":"Bilal Khan"}', 1);

  checks := checks + 1; fails := fails || pg_temp.t196_is('marks none', public.desk_message_marks('t196-desk')::text, '[]');
  -- Write and read: the kind, the person, the time; nothing else in the answer.
  r := public.desk_mark_message('t196-desk', 't196-asha', 'ending', 'once-0001');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks write', r::text, '{"ok": true}');
  r := public.desk_message_marks('t196-owner-MA');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks read', (r->0->>'memberId') || '/' || (r->0->>'kind') || '/' || (r->0->>'byName') || '/' || (r->0->>'at'),
    't196-asha/ending/Meena/' || floor(extract(epoch from now()) * 1000)::bigint);
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks fields', (select string_agg(k, ',' order by k) from jsonb_object_keys(r->0) k), 'at,byName,kind,memberId');
  -- The same once id twice is one row, also when the second try says another age.
  r := public.desk_mark_message('t196-desk', 't196-asha', 'ending', 'once-0001', 60);
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks once', (r->>'ok') || '/' || (select count(*) from public.gym_message_marks where gym_id = ga), 'true/1');
  -- The newest line of each member: an older one that comes later does not win. The age: 2 hours; never below now.
  perform public.desk_mark_message('t196-owner-MA', 't196-asha', 'fees', 'once-0002', 7200);
  perform public.desk_mark_message('t196-owner-MA', 't196-ravi', 'birthday', 'once-0003', 7200);
  perform public.desk_mark_message('t196-owner-MA', 't196-ravi', 'other', 'once-0004', -500);
  r := public.desk_message_marks('t196-desk');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks newest', (select string_agg((e->>'memberId') || ':' || (e->>'kind') || ':' || (e->>'byName'), ',' order by e->>'memberId') from jsonb_array_elements(r) e),
    't196-asha:ending:Meena,t196-ravi:other:Olga');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks age', (select string_agg(extract(epoch from now() - at)::int::text, ',' order by once) from public.gym_message_marks where gym_id = ga and once in ('once-0003', 'once-0004')), '7200,0');
  -- 10 days is cut to 3 days, and a line that old does not show. made_at is always now.
  perform public.desk_mark_message('t196-desk', 't196-zoya', 'away', 'once-0005', 864000);
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks cut', (select extract(epoch from now() - at)::int || '/' || extract(epoch from now() - made_at)::int from public.gym_message_marks where gym_id = ga and once = 'once-0005'), '259200/0');
  insert into public.gym_message_marks(gym_id, member_id, kind, once, at, made_at) values (ga, 't196-omar', 'fees', 'once-0006', now() - interval '4 days', now() - interval '4 days');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks old', (select count(*) from jsonb_array_elements(public.desk_message_marks('t196-desk')) e where e->>'memberId' in ('t196-zoya', 't196-omar'))::text, '0');
  -- The old owner key has no person: no name.
  r := public.desk_mark_message('t196-old-key', 't196-omar', 'welcome', 'once-0007');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks old key', (r->>'ok') || '/' || (select jsonb_typeof(e->'byName') from jsonb_array_elements(public.desk_message_marks('t196-desk')) e where e->>'memberId' = 't196-omar'), 'true/null');
  -- What is refused.
  foreach x in array array['''nonsense'', ''once-0008''', 'null, ''once-0008''', '''fees'', ''short''', '''fees'', ''with space 1''', '''fees'', null'] loop
    checks := checks + 1; fails := fails || pg_temp.t196_is('marks refuse ' || x, pg_temp.t196_run('select public.desk_mark_message(''t196-desk'', ''t196-asha'', ' || x || ')'), 'INVALID');
  end loop;
  foreach x in array array['t196-app', 'no-such-key', ''] loop
    checks := checks + 1; fails := fails || pg_temp.t196_is('marks key write "' || x || '"', pg_temp.t196_run(format('select public.desk_mark_message(%L, %L, %L, %L)', x, 't196-asha', 'fees', 'once-0009')), 'BAD_KEY');
    checks := checks + 1; fails := fails || pg_temp.t196_is('marks key read "' || x || '"', pg_temp.t196_run(format('select public.desk_message_marks(%L)', x)), 'BAD_KEY');
  end loop;
  -- Another gym: its member is not on this list, and its lines are its own. The same once id is free there.
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks other member', public.desk_mark_message('t196-desk', 't196-bilal', 'fees', 'once-0010')::text || public.desk_mark_message('t196-desk', null, 'fees', 'once-0010')::text, '{"ok": false}{"ok": false}');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks other gym', public.desk_message_marks('t196-owner-MB')::text, '[]');
  perform public.desk_mark_message('t196-owner-MB', 't196-bilal', 'fees', 'once-0001');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks own gym', (select count(*) from public.gym_message_marks where gym_id = gb)::text || '/' ||
    (select count(*) from jsonb_array_elements(public.desk_message_marks('t196-desk')) e where e->>'memberId' = 't196-bilal'), '1/0');

  -- A deleted member takes the lines too: marked as deleted, and really deleted. The others stay.
  perform public.desk_mark_message('t196-desk', 't196-zoya', 'fees', 'once-0011');
  update public.crm_records set deleted = true where gym_id = ga and kind = 'member' and id = 't196-ravi';
  delete from public.crm_records where gym_id = ga and kind = 'member' and id = 't196-omar';
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks member gone', (select string_agg(distinct member_id, ',' order by member_id) from public.gym_message_marks where gym_id = ga), 't196-asha,t196-zoya');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks deleted member', public.desk_mark_message('t196-desk', 't196-ravi', 'fees', 'once-0012')::text, '{"ok": false}');
  -- An ordinary save of a member keeps them.
  update public.crm_records set data = data || '{"fullName":"Asha V"}' where gym_id = ga and kind = 'member' and id = 't196-asha';
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks after a save', (select count(*) from public.gym_message_marks where gym_id = ga and member_id = 't196-asha')::text, '2');

  -- The limit: 3000 lines written in 24 hours, whatever age each one says. Yesterday's do not count.
  insert into public.gym_message_marks(gym_id, member_id, kind, once, at, made_at)
    select gb, 't196-bilal', 'other', 'lim-old-' || n, now() - interval '25 hours', now() - interval '25 hours' from generate_series(1, 50) n;
  insert into public.gym_message_marks(gym_id, member_id, kind, once, at)
    select gb, 't196-bilal', 'other', 'lim-new-' || n, now() - interval '3 days' from generate_series(1, 2998) n;
  r := public.desk_mark_message('t196-owner-MB', 't196-bilal', 'fees', 'once-3000', 259200);
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks 3000th', r::text, '{"ok": true}');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks 3001st', public.desk_mark_message('t196-owner-MB', 't196-bilal', 'fees', 'once-3001')::text
    || public.desk_mark_message('t196-owner-MB', 't196-bilal', 'fees', 'once-3002', 259200)::text, '{"ok": false}{"ok": false}');
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks limit per gym', public.desk_mark_message('t196-desk', 't196-asha', 'fees', 'once-0013')::text, '{"ok": true}');

  -- The clean-up: 7 days after the line was written.
  checks := checks + 1; fails := fails || pg_temp.t196_is('marks keep rule', (select kind || '/' || age_column || '/' || keep_days from public.keep_rules where table_name = 'gym_message_marks'), 'age/made_at/7');

  -- ================================================================ who may call what
  checks := checks + 1;
  if has_table_privilege('anon', 'public.gym_message_marks', 'select, insert, update, delete')
     or has_table_privilege('authenticated', 'public.gym_message_marks', 'select, insert, update, delete') then fails := fails || ' rights:table'; end if;
  foreach x in array array['anon', 'authenticated'] loop
    checks := checks + 1;
    if has_function_privilege(x, 'public._is_pack(jsonb)', 'execute')
       or has_function_privilege(x, 'public._is_extra_pack(uuid, text, text, jsonb)', 'execute')
       or has_function_privilege(x, 'public._with_running_pack(uuid, text, text, jsonb)', 'execute')
       or has_function_privilege(x, 'public._message_marks_member_gone()', 'execute')
       or has_function_privilege(x, 'public._message_quiet()', 'execute') then fails := fails || ' rights:' || x || ' can call a helper'; end if;
    checks := checks + 1;
    if not has_function_privilege(x, 'public.desk_mark_message(text, text, text, text, int)', 'execute')
       or not has_function_privilege(x, 'public.desk_message_marks(text)', 'execute')
       or not has_function_privilege(x, 'public.member_membership(text)', 'execute') then fails := fails || ' rights:' || x || ' cannot call the panel functions'; end if;
  end loop;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $t196$;
