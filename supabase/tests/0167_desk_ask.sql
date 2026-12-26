-- R-1082 test (0167, change 1b desk-adds-missing-member): "Ask the desk to add me". The request becomes ONE enquiry
-- per app member with a deskAsk block and one alert (a repeat tap: no new alert; 3 asks a day); a join page request
-- already waiting is never doubled; an old record is named. The Gym tab (the real member_membership) says waiting or
-- declined. The desk's answer reaches her: a first plan or a claim closes her request; a number fix on the sure
-- same-name record links her and tells her (W8 words), never when another app member uses that record; "Close as not
-- a member" sends one kind note (E25). Leaving, the 30-day keep rule and the under-18 delete remove the link to her app.
-- Every old alert and note kind still inserts.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0167 this test fails (member_ask_desk does not exist). Fake numbers only (90011 67xxx); the secret is a test
-- value.

create or replace function pg_temp.t167_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t167_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-r1082-0123456789abcdef0123456789ab', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

-- An app member at the gym; with a number, it waits as PENDING (as "not on the list" leaves it for an adult, 0147).
create or replace function pg_temp.t167_member(p_gym uuid, p_key text, p_name text, p_phone text) returns uuid
  language plpgsql as $$
declare mid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, p_name, public._hash_key(p_key)) returning member_id into mid;
  if p_phone is not null then
    insert into public.member_pending_phones(member_id, gym_id, phone) values (mid, p_gym, p_phone);
  end if;
  return mid;
end $$;

-- Her desk request (the enquiry whose deskAsk.appMember is her id), newest first.
create or replace function pg_temp.t167_req(p_gym uuid, p_member uuid) returns public.crm_records
  language sql as $$
  select * from public.crm_records e
   where e.gym_id = p_gym and e.kind = 'enquiry' and e.data->'deskAsk'->>'appMember' = p_member::text
   order by e.updated_at desc, e.id limit 1
$$;

do $$
declare
  g uuid; gb uuid;
  d date := (now() at time zone 'Asia/Kolkata')::date;
  ms bigint := (extract(epoch from now()) * 1000)::bigint;
  fails text := ''; checks int := 0;
  r jsonb; x jsonb; e public.crm_records; e2 public.crm_records; gate jsonb; n int; v bigint; k text; bad text; kinds text[];
  m0 uuid; mb uuid; m3 uuid; m1 uuid; m2a uuid; m2b uuid; m9 uuid; m10 uuid; m12 uuid; m13 uuid; m14 uuid;
  m17 uuid; m19 uuid; m20 uuid; m21 uuid; m22 uuid; m23 uuid; m24 uuid; m25 uuid;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r1082-0123456789abcdef0123456789ab');
  insert into public.gyms(name, join_code, crm_version) values ('T167 Gym', 'T167GY', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T167 Basic', 'T167BA', 1) returning gym_id into gb;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'gym', g::text, jsonb_build_object('name', 'T167 Gym', 'phone', '+91 90011 67999', 'phoneWhatsApp', true), 1),
    (g, 'member', 't167-other', jsonb_build_object('fullName', 'Other Person', 'phone', '9001167900', 'createdAt', ms), 1);

  -- 1. No pending number (never proved, or an under-18): NO_PROOF.
  m0 := pg_temp.t167_member(g, 't167-k0', 'Nobody Here', null);
  checks := checks + 1; fails := fails || pg_temp.t167_is('1noproof', public.member_ask_desk('t167-k0')->>'error', 'NO_PROOF');

  -- 2. A gym on the basic plan takes no new members: GYM_CLOSED, nothing kept (the plan switch is put back after).
  perform set_config('forgeai.hq', 'on', true);  -- the plan columns move only as HQ (0030), as 0062's test does
  update public.gyms set trial_starts_at = now() - interval '200 days', trial_ends_at = now() - interval '110 days',
                         plan = 'pro', billing = 'monthly', paid_until = now() - interval '20 days'
   where gym_id = gb;
  perform set_config('forgeai.hq', 'off', true);
  mb := pg_temp.t167_member(gb, 't167-kb', 'Basic Member', '9001167002');
  select value into gate from public.app_config where key = 'plan_gate';
  update public.app_config set value = '{"on": true}'::jsonb where key = 'plan_gate';
  r := public.member_ask_desk('t167-kb');
  update public.app_config set value = gate where key = 'plan_gate';
  checks := checks + 1; fails := fails || pg_temp.t167_is('2closed',
    (r->>'error') || '/' || (select count(*)::text from public.crm_records where gym_id = gb and kind = 'enquiry'), 'GYM_CLOSED/0');

  -- 3. The desk added her meanwhile (a claimable record): linked at once, the pending number gone, no request.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-ravi', jsonb_build_object('fullName', 'Ravi Kumar', 'phone', '9001167003', 'createdAt', ms), 1);
  m3 := pg_temp.t167_member(g, 't167-k3', 'Ravi Kumar', '9001167003');
  r := public.member_ask_desk('t167-k3');
  checks := checks + 1; fails := fails || pg_temp.t167_is('3linked',
    (r->>'linked') || '/' || (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = m3)
    || '/' || (select count(*)::text from public.member_pending_phones where member_id = m3)
    || '/' || ((pg_temp.t167_req(g, m3)).id is null)::text, 'true/+919001167003/0/true');

  -- 4-7. The first ask: ONE enquiry with the deskAsk block, the version moved, and ONE instant alert (first name only).
  m1 := pg_temp.t167_member(g, 't167-k1', 'Priya Sharma', '9001167001');
  r := public.member_ask_desk('t167-k1');
  e := pg_temp.t167_req(g, m1);
  checks := checks + 1; fails := fails || pg_temp.t167_is('4answer',
    concat_ws('/', r->>'ok', r->>'linked', r->>'sent', r->>'gymName'), 'true/false/true/T167 Gym');
  checks := checks + 1; fails := fails || pg_temp.t167_is('5enquiry',
    concat_ws('/', (e.id like 'ask-%')::text, e.data->>'phone', e.data->>'status', e.data->>'name', e.data->>'interest',
              e.data->'deskAsk'->>'name', coalesce(e.data->'deskAsk'->>'oldRecord', 'none'),
              (jsonb_typeof(e.data->'deskAsk'->'at') = 'number')::text,
              (e.version = (select crm_version from public.gyms where gym_id = g))::text),
    'true/+919001167001/open/Priya Sharma/Says they are a member. Their number is not on your list./Priya Sharma/none/true/true');
  checks := checks + 1; fails := fails || pg_temp.t167_is('6alert',
    (select count(*)::text || '/' || min(audience) || '/' || bool_and(urgent)::text || '/' || min(line)
       from public.gym_alerts where gym_id = g and kind = 'desk_ask' and ref_id = e.id),
    '1/all/true/Priya asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.');
  checks := checks + 1; fails := fails || pg_temp.t167_is('7nonumber',
    (select (position('9001167001' in string_agg(line, ' ')) = 0)::text from public.gym_alerts where gym_id = g and kind = 'desk_ask'), 'true');

  -- 8. The Gym tab, through the real member_membership (review S1): NOT_ON_ROSTER + deskAsk (waiting).
  x := public.member_membership('t167-k1');
  checks := checks + 1; fails := fails || pg_temp.t167_is('8membership',
    (x->>'error') || '/' || (jsonb_typeof(x->'deskAsk'->'at'))::text || '/' || (x ? 'joinWaiting')::text, 'NOT_ON_ROSTER/number/false');

  -- 9-10. A second ask within 24 hours: the same enquiry, no new alert. The 4th ask in a day: TOO_MANY.
  r := public.member_ask_desk('t167-k1');
  checks := checks + 1; fails := fails || pg_temp.t167_is('9again',
    (r->>'sent') || '/' || (select count(*)::text from public.crm_records where gym_id = g and kind = 'enquiry'
                              and data->'deskAsk'->>'appMember' = m1::text)
    || '/' || (select count(*)::text from public.gym_alerts where gym_id = g and kind = 'desk_ask' and ref_id = e.id),
    'true/1/1');
  r := public.member_ask_desk('t167-k1');
  r := public.member_ask_desk('t167-k1');
  checks := checks + 1; fails := fails || pg_temp.t167_is('10toomany', r->>'error', 'TOO_MANY');

  -- 11. A family member with the same number asks: a second enquiry; the first is untouched.
  m2a := pg_temp.t167_member(g, 't167-k2a', 'Kiran Das', '9001167022');
  r := public.member_ask_desk('t167-k2a');
  e := pg_temp.t167_req(g, m2a);
  m2b := pg_temp.t167_member(g, 't167-k2b', 'Kavya Das', '9001167022');
  r := public.member_ask_desk('t167-k2b');
  e2 := pg_temp.t167_req(g, m2b);
  checks := checks + 1; fails := fails || pg_temp.t167_is('11family',
    concat_ws('/', (e2.id is not null and e2.id <> e.id)::text,
              (select (x2.version = e.version and x2.data = e.data)::text from public.crm_records x2
                where x2.gym_id = g and x2.kind = 'enquiry' and x2.id = e.id),
              (select count(*)::text from public.crm_records where gym_id = g and kind = 'enquiry'
                 and public._norm_phone(data->>'phone') = '9001167022')),
    'true/true/2');

  -- 12. Her "Become a member" request (selfJoin) is already waiting: answered as waiting, nothing added, no alert.
  m9 := pg_temp.t167_member(g, 't167-k9', 'Neha Jain', '9001167009');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 'join-t167', jsonb_build_object('name', 'Neha Jain', 'phone', '+919001167009', 'status', 'open',
      'selfJoin', jsonb_build_object('planName', 'Monthly', 'startsOn', to_char(d + 1, 'YYYY-MM-DD'), 'pay', 'desk', 'paid', false)), 1);
  select count(*) into n from public.gym_alerts where gym_id = g and kind = 'desk_ask';
  r := public.member_ask_desk('t167-k9');
  checks := checks + 1; fails := fails || pg_temp.t167_is('12joinwaiting',
    concat_ws('/', r->>'joinWaiting', r->>'sent', r->>'linked',
              (select (data ? 'deskAsk')::text from public.crm_records where gym_id = g and kind = 'enquiry' and id = 'join-t167'),
              ((pg_temp.t167_req(g, m9)).id is null)::text,
              (select (count(*) = n)::text from public.gym_alerts where gym_id = g and kind = 'desk_ask')),
    'true/true/false/false/true/true');

  -- 13. Her number is on an OLD record (no plan, added 800 days ago: the claim rule does not link it): oldRecord set
  -- and the old-record alert line.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-old', jsonb_build_object('fullName', 'Meera Old', 'phone', '9001167010', 'createdAt', ms - 800::bigint * 86400000), 1);
  m10 := pg_temp.t167_member(g, 't167-k10', 'Meera Shah', '9001167010');
  r := public.member_ask_desk('t167-k10');
  e := pg_temp.t167_req(g, m10);
  checks := checks + 1; fails := fails || pg_temp.t167_is('13old',
    concat_ws('/', r->>'linked', e.data->'deskAsk'->>'oldRecord',
              (select min(line) from public.gym_alerts where gym_id = g and kind = 'desk_ask' and ref_id = e.id)),
    'false/t167-old/Meera asked your gym to add them as a member. Their phone number is on an old record. You can update the record or close the request.');

  -- 14. The desk sells her first plan: linked by itself, her request 'joined' with her record, one "joined" note, the
  -- pending number gone (0147's trigger, then E3).
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-priya', jsonb_build_object('fullName', 'Priya Sharma', 'phone', '9001167001', 'createdAt', ms), 1);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'membership', 't167-priya-m', jsonb_build_object('memberId', 't167-priya', 'planName', 'Monthly',
       'startsOn', to_char(d + 1, 'YYYY-MM-DD'), 'endsOn', to_char(d + 31, 'YYYY-MM-DD'), 'cancelled', false), 1);
  e := pg_temp.t167_req(g, m1);
  checks := checks + 1; fails := fails || pg_temp.t167_is('14plan',
    concat_ws('/', (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = m1),
              e.data->>'status', e.data->>'memberId',
              (select count(*)::text from public.member_push_notes where member_id = m1 and kind = 'joined'),
              (select count(*)::text from public.member_pending_phones where member_id = m1)),
    '+919001167001/joined/t167-priya/1/0');
  -- The bell line is done with its enquiry (0098's list + 'desk_ask').
  checks := checks + 1; fails := fails || pg_temp.t167_is('14bell',
    (select string_agg(coalesce(handled_how, 'waiting'), ',') from public.gym_alerts where gym_id = g and kind = 'desk_ask' and ref_id = e.id),
    'joined');

  -- 15. She proves ANOTHER number that is on the list (review A2): her request 'joined', the pending number gone.
  m12 := pg_temp.t167_member(g, 't167-k12', 'Sunil Rao', '9001167012');
  r := public.member_ask_desk('t167-k12');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-sunil', jsonb_build_object('fullName', 'Sunil Rao', 'phone', '9001167112', 'createdAt', ms), 1);
  r := public.member_claim_phone('t167-k12', pg_temp.t167_proof('9001167112', rpad(md5('c12'), 32, '0')));
  e := pg_temp.t167_req(g, m12);
  checks := checks + 1; fails := fails || pg_temp.t167_is('15claim',
    concat_ws('/', r->>'ok', e.data->>'status', e.data->>'memberId',
              (select count(*)::text from public.member_pending_phones where member_id = m12)),
    'true/joined/t167-sunil/0');

  -- 16-18. The desk changes the number on her same-name record ("Update number on this record"): linked, ONE
  -- 'desk_added' note in the W8 words (E25), ONE owner news line, her request 'joined'.
  m13 := pg_temp.t167_member(g, 't167-k13', 'Asha Rao', '9001167013');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-asha', jsonb_build_object('fullName', 'Asha Rao', 'phone', '9001167913', 'createdAt', ms), 1);
  r := public.member_ask_desk('t167-k13');
  update public.crm_records set data = data || jsonb_build_object('phone', '9001167013'), updated_at = now()
   where gym_id = g and kind = 'member' and id = 't167-asha';
  e := pg_temp.t167_req(g, m13);
  checks := checks + 1; fails := fails || pg_temp.t167_is('16fixlinked',
    concat_ws('/', (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = m13),
              e.data->>'status', e.data->>'memberId',
              (select count(*)::text from public.member_pending_phones where member_id = m13)),
    '+919001167013/joined/t167-asha/0');
  checks := checks + 1; fails := fails || pg_temp.t167_is('17added',
    (select count(*)::text || '|' || min(line) || '|' || min(route) from public.member_push_notes where member_id = m13 and kind = 'desk_added'),
    '1|T167 Gym added your number to their member list. Your membership is verified.|/shop');
  checks := checks + 1; fails := fails || pg_temp.t167_is('18news',
    (select count(*)::text || '|' || min(kind) || '|' || min(audience) || '|' || min(line)
       from public.gym_alerts where gym_id = g and tag like 'desk_number:t167-asha:%'),
    '1|member_joined|owner|Asha Rao''s number was changed after a request from the member app. They can now use the app as your member.');

  -- 19. The same, but another app member already uses that record (reviews P5, S2): nothing.
  m14 := pg_temp.t167_member(g, 't167-k14', 'Vikas Jain', '9001167014');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-vikas', jsonb_build_object('fullName', 'Vikas Jain', 'phone', '9001167914', 'createdAt', ms), 1);
  insert into public.gym_members(gym_id, name, key_hash, roster_id) values (g, 'Vikas Jain', public._hash_key('t167-k14b'), 't167-vikas');
  r := public.member_ask_desk('t167-k14');
  update public.crm_records set data = data || jsonb_build_object('phone', '9001167014'), updated_at = now()
   where gym_id = g and kind = 'member' and id = 't167-vikas';
  checks := checks + 1; fails := fails || pg_temp.t167_is('19inuse',
    concat_ws('/', (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = m14),
              (pg_temp.t167_req(g, m14)).data->>'status',
              (select count(*)::text from public.member_push_notes where member_id = m14),
              (select count(*)::text from public.gym_alerts where gym_id = g and tag like 'desk_number:t167-vikas:%')),
    'none/open/0/0');

  -- 20. A number change with no app member waiting for it: nothing new.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-nobody', jsonb_build_object('fullName', 'Nobody Waiting', 'phone', '9001167915', 'createdAt', ms), 1);
  select count(*) into n from public.member_push_notes where gym_id = g;
  update public.crm_records set data = data || jsonb_build_object('phone', '9001167016'), updated_at = now()
   where gym_id = g and kind = 'member' and id = 't167-nobody';
  checks := checks + 1; fails := fails || pg_temp.t167_is('20nopending',
    (select (count(*) = n)::text from public.member_push_notes where gym_id = g)
    || '/' || (select count(*)::text from public.gym_alerts where gym_id = g and tag like 'desk_number:t167-nobody:%'),
    'true/0');

  -- 21-23. "Close as not a member" (the panel's declinePatch): ONE kind note (E25), never the reason or the note; the
  -- Gym tab says NOT_ON_ROSTER + deskAskDeclined with the desk; asking again within 7 days: DECLINED.
  m17 := pg_temp.t167_member(g, 't167-k17', 'Deepa Nair', '9001167017');
  r := public.member_ask_desk('t167-k17');
  e := pg_temp.t167_req(g, m17);
  update public.crm_records
     set data = data || jsonb_build_object('status', 'lost', 'lostReason', null,
                                          'declined', jsonb_build_object('reason', 'Not a real member', 'note', 'secret desk note', 'at', ms, 'byName', 'Desk Vikas')),
         updated_at = now()
   where gym_id = g and kind = 'enquiry' and id = e.id;
  checks := checks + 1; fails := fails || pg_temp.t167_is('21declinednote',
    (select count(*)::text || '|' || min(line) || '|' || min(route) from public.member_push_notes where member_id = m17 and kind = 'desk_ask'),
    '1|T167 Gym could not find your membership. Open the app to see what to do next.|/shop');
  x := public.member_membership('t167-k17');
  checks := checks + 1; fails := fails || pg_temp.t167_is('22declined',
    concat_ws('/', x->>'error', x->>'deskAskDeclined', x->>'deskPhone',
              (position('Not a real' in x::text) > 0 or position('secret' in x::text) > 0 or position('Vikas' in x::text) > 0)::text),
    'NOT_ON_ROSTER/true/+919001167999/false');
  -- 1b E11 (build): the closed answer says whether the gym takes members online (the Gym tab's "Become a member").
  checks := checks + 1; fails := fails || pg_temp.t167_is('22joinOpen', coalesce(x->>'joinOpen', 'missing'),
    (select (not public._self_join_closed(gy))::text from public.gyms gy where gy.gym_id = g));
  checks := checks + 1; fails := fails || pg_temp.t167_is('23again', public.member_ask_desk('t167-k17')->>'error', 'DECLINED');

  -- 24. Declining her "Become a member" request (no deskAsk block): ONE pop-up since 0212 (R-1317), the kind line only.
  update public.crm_records
     set data = data || jsonb_build_object('status', 'lost', 'declined', jsonb_build_object('reason', null, 'at', ms)), updated_at = now()
   where gym_id = g and kind = 'enquiry' and id = 'join-t167';
  checks := checks + 1; fails := fails || pg_temp.t167_is('24joindecline',
    (select count(*)::text || '|' || min(line) from public.member_push_notes where member_id = m9 and kind = 'desk_ask'),
    '1|T167 Gym could not accept your request. Talk to the front desk if this is a mistake.');

  -- 25. She leaves the gym: her request closes (lost, no decline, no note), the pending number goes.
  m19 := pg_temp.t167_member(g, 't167-k19', 'Leela Iyer', '9001167019');
  r := public.member_ask_desk('t167-k19');
  update public.gym_members set left_at = now() where member_id = m19;
  e := pg_temp.t167_req(g, m19);
  checks := checks + 1; fails := fails || pg_temp.t167_is('25left',
    concat_ws('/', e.data->>'status', (e.data ? 'declined')::text, coalesce(e.data->>'memberId', 'null'),
              (select count(*)::text from public.member_pending_phones where member_id = m19),
              (select count(*)::text from public.member_push_notes where member_id = m19)),
    'lost/false/null/0/0');

  -- 26-27. The keep rule: a request asked 31 days ago loses the link to her app and closes, with no note; the nightly
  -- hq_keep_rules_run calls it (build answer C).
  m20 := pg_temp.t167_member(g, 't167-k20', 'Tara Bose', '9001167020');
  r := public.member_ask_desk('t167-k20');
  e := pg_temp.t167_req(g, m20);
  update public.crm_records set data = jsonb_set(data, '{deskAsk,at}', to_jsonb(ms - 31::bigint * 86400000))
   where gym_id = g and kind = 'enquiry' and id = e.id;
  v := (select crm_version from public.gyms where gym_id = g);
  perform public._desk_ask_tidy();
  select * into e from public.crm_records where gym_id = g and kind = 'enquiry' and id = e.id;
  checks := checks + 1; fails := fails || pg_temp.t167_is('26tidy',
    concat_ws('/', (e.data->'deskAsk' ? 'appMember')::text, (e.data->'deskAsk' ? 'name')::text, e.data->>'status',
              (e.data ? 'declined')::text, (select count(*)::text from public.member_push_notes where member_id = m20),
              (e.version > v)::text),
    'false/false/lost/false/0/true');
  checks := checks + 1; fails := fails || pg_temp.t167_is('27keeprun',
    (position('_desk_ask_tidy' in pg_get_functiondef('public.hq_keep_rules_run(timestamptz)'::regprocedure)) > 0)::text, 'true');

  -- 28. The under-18 delete: her pending number and her requests' link to her app go at once.
  m21 := pg_temp.t167_member(g, 't167-k21', 'Young Member', '9001167021');
  r := public.member_ask_desk('t167-k21');
  e := pg_temp.t167_req(g, m21);
  r := public.gym_member_under18_delete('t167-k21');
  select * into e from public.crm_records where gym_id = g and kind = 'enquiry' and id = e.id;
  checks := checks + 1; fails := fails || pg_temp.t167_is('28under18',
    concat_ws('/', r->>'deleted', (select count(*)::text from public.member_pending_phones where member_id = m21),
              (e.data->'deskAsk' ? 'appMember')::text, (e.data->'deskAsk' ? 'name')::text, e.data->>'status'),
    'true/0/false/false/lost');
  -- 28b. Review (18 Dec): the rebuild keeps 0151's lines (the sign-in link and the merged entries go too).
  checks := checks + 1; fails := fails || pg_temp.t167_is('28b0151',
    concat_ws('/', position('gym_member_signins' in pg_get_functiondef('public.gym_member_under18_delete(text)'::regprocedure)) > 0,
              position('_member_merged_forget' in pg_get_functiondef('public.gym_member_under18_delete(text)'::regprocedure)) > 0),
    't/t');  -- concat_ws writes a boolean as t or f

  -- 28c. Review (18 Dec): asking again after proving a different number shows the desk the number proved now.
  m22 := pg_temp.t167_member(g, 't167-k22', 'Neha Joshi', '9001167022');
  r := public.member_ask_desk('t167-k22');
  update public.member_pending_phones set phone = '9001167023' where member_id = m22;
  r := public.member_ask_desk('t167-k22');
  e := pg_temp.t167_req(g, m22);
  checks := checks + 1; fails := fails || pg_temp.t167_is('28cnewnumber',
    concat_ws('/', r->>'sent', e.data->>'phone', e.data->>'name',
              (select count(*)::text from public.crm_records where gym_id = g and kind = 'enquiry'
                 and data->'deskAsk'->>'appMember' = m22::text)),
    'true/+919001167023/Neha Joshi/1');

  -- 28d. Review (18 Dec): a reinstall joins her entry into a newer one (0151): the request stays open for the new one.
  m23 := pg_temp.t167_member(g, 't167-k23', 'Kiran Rao', '9001167024');
  r := public.member_ask_desk('t167-k23');
  e := pg_temp.t167_req(g, m23);
  m24 := pg_temp.t167_member(g, 't167-k24', 'Kiran Rao', null);
  update public.gym_members set left_at = now(), left_reason = 'merged', merged_into = m24 where member_id = m23;
  select * into e from public.crm_records where gym_id = g and kind = 'enquiry' and id = e.id;
  checks := checks + 1; fails := fails || pg_temp.t167_is('28dmerged',
    concat_ws('/', e.data->>'status', e.data->'deskAsk'->>'appMember' = m24::text), 'open/t');

  -- 29-30. Every alert kind and every note kind (old and new) still inserts, and none was dropped by the rebuild.
  select array_agg(m[1]) into kinds from regexp_matches(
    (select pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid = 'public.gym_alerts'::regclass and c.contype = 'c'
        and pg_get_constraintdef(c.oid) like '%trainer_question%'), '''([a-z_]+)''', 'g') m;
  bad := '';
  foreach k in array array['trainer_question', 'member_question', 'member_feedback', 'member_complaint', 'plan_request',
                           'phone_link', 'shop_order', 'paid_online', 'report_sent', 'member_joined', 'friend_referred',
                           'online_join', 'desk_ask'] loop
    if not (k = any(kinds)) then bad := bad || ' missing-' || k; end if;
  end loop;
  foreach k in array kinds loop
    begin
      insert into public.gym_alerts(gym_id, kind, ref_id, tag, audience, line, route)
        values (g, k, 't167-kind', 't167-alert-kind:' || k, 'all', 'A test line', '/');
    exception when others then bad := bad || ' ' || k || ':' || left(sqlerrm, 40);
    end;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t167_is('29alertkinds', bad, '');
  select array_agg(m[1]) into kinds from regexp_matches(
    (select pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid = 'public.member_push_notes'::regclass
        and c.conname = 'member_push_notes_kind_check'), '''([a-z_]+)''', 'g') m;
  bad := '';
  foreach k in array array['plan_request', 'report_request', 'order', 'joined', 'desk_added', 'desk_ask'] loop
    if not (k = any(kinds)) then bad := bad || ' missing-' || k; end if;
  end loop;
  foreach k in array kinds loop
    begin
      insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route)
        values (g, m0, k, m0, 't167-note-kind:' || k, 'A test line', '/shop');
    exception when others then bad := bad || ' ' || k || ':' || left(sqlerrm, 40);
    end;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t167_is('30notekinds', bad, '');

  -- 31. F482 (0175): her join alert went out an hour ago with "not on your member list". The desk adds the list record:
  -- the record alone changes nothing. Then the first plan is sold: the bell line says the number is on the list, and
  -- the alert is not sent again.
  m25 := pg_temp.t167_member(g, 't167-k25', 'Rekha Pillai', '9001167025');
  update public.gym_alerts set created_at = now() - interval '61 minutes', sent_at = now() - interval '1 hour', sent_how = 'instant'
   where tag = 'joined:' || m25;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't167-rekha', jsonb_build_object('fullName', 'Rekha Pillai', 'phone', '9001167025', 'createdAt', ms), 1);
  checks := checks + 1; fails := fails || pg_temp.t167_is('31record', (select line from public.gym_alerts where tag = 'joined:' || m25),
    'Rekha joined your gym in the MettleUp app. Their phone number is not on your member list. Tap to add them.');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'membership', 't167-rekha-m', jsonb_build_object('memberId', 't167-rekha', 'planName', 'Monthly',
       'startsOn', to_char(d + 1, 'YYYY-MM-DD'), 'endsOn', to_char(d + 31, 'YYYY-MM-DD'), 'cancelled', false), 1);
  checks := checks + 1; fails := fails || pg_temp.t167_is('31plan',
    (select line || '|' || sent_how || '|' || (sent_at = now() - interval '1 hour')::text from public.gym_alerts where tag = 'joined:' || m25),
    'Rekha joined your gym in the MettleUp app. Their phone number is on your member list.|instant|true');
  -- 32. The owner's news about a number the desk changed (16-18) is another row: its words stay, and it stays in the summary.
  checks := checks + 1; fails := fails || pg_temp.t167_is('32desknumber',
    (select urgent::text || '|' || line from public.gym_alerts where gym_id = g and tag like 'desk_number:t167-asha:%'),
    'false|Asha Rao''s number was changed after a request from the member app. They can now use the app as your member.');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
