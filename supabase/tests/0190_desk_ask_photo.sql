-- RERUN: supabase/migrations/0190_desk_ask_photo.sql
-- R-1135 test (0190, change desk-ask-photo): a photo of the face with "Ask the desk to add me". She sends, changes and
-- removes it while her request waits; the gym's list gets it when the desk adds her; it goes when the request ends, when
-- she leaves, deletes her account or is under 18. A desk photo always stays. The desk's save never fails because of it.
-- Runs in CI after every migration (scripts/ci/db_checks.sh, which first runs the file named above a second time). Pasted
-- into the live SQL Editor it ALWAYS ends in an error, so it changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: ...".
-- Before 0190 this test fails (member_desk_photo does not exist). Fake numbers only (90011 90xxx).

create or replace function pg_temp.t190_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- Picture number n: 248 characters, the shape of a small JPEG in base64.
create or replace function pg_temp.t190_pic(n int) returns text
  language sql as $$ select '/9j/' || repeat('QUJD', 60) || lpad(n::text, 4, '0') $$;

-- Her desk request, the open one first.
create or replace function pg_temp.t190_req(p_gym uuid, p_member uuid) returns public.crm_records
  language sql as $$
  select * from public.crm_records e
   where e.gym_id = p_gym and e.kind = 'enquiry' and e.data->'deskAsk'->>'appMember' = p_member::text
   order by (e.data->>'status' = 'open') desc, e.updated_at desc, e.id limit 1
$$;

-- An app member with a proven number that is not on the list, who asked the desk; with a photo when p_pic is a number.
create or replace function pg_temp.t190_ask(p_gym uuid, p_key text, p_name text, p_phone text, p_pic int) returns uuid
  language plpgsql as $$
declare mid uuid; r jsonb;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, p_name, public._hash_key(p_key)) returning member_id into mid;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (mid, p_gym, p_phone);
  r := public.member_ask_desk(p_key);
  if r->>'sent' is distinct from 'true' then raise exception 'RESULT FAIL: setup % asked and got %', p_key, r; end if;
  if p_pic is not null then
    r := public.member_desk_photo(p_key, pg_temp.t190_pic(p_pic));
    if r->>'ok' is distinct from 'true' then raise exception 'RESULT FAIL: setup % sent a photo and got %', p_key, r; end if;
  end if;
  return mid;
end $$;

-- The request's photo: its number, or 'none'.
create or replace function pg_temp.t190_has(p_gym uuid, p_enquiry text) returns text
  language sql as $$
  select coalesce((select right(photo, 4)::int::text from public.join_photos where gym_id = p_gym and enquiry_id = p_enquiry), 'none')
$$;

-- The member record's photo: 'app <n>' (its bytes are the sent picture), 'desk', or 'none'.
create or replace function pg_temp.t190_rec(p_gym uuid, p_record text) returns text
  language sql as $$
  select coalesce((select case when by_name = 'MettleUp app' and by_staff is null
                               then 'app ' || right(translate(encode(jpeg, 'base64'), E'\n', ''), 4)::int else 'desk' end
                     from public.gym_member_photos where gym_id = p_gym and member_id = p_record), 'none')
$$;

-- What the panel saves on a request.
create or replace function pg_temp.t190_save(p_gym uuid, p_enquiry text, p_patch jsonb, p_no_photo boolean default false) returns void
  language sql as $$
  update public.crm_records
     set data = data || p_patch || case when p_no_photo then jsonb_build_object('deskAsk', (data->'deskAsk') || '{"noPhoto": true}'::jsonb)
                                        else '{}'::jsonb end,
         updated_at = now()
   where gym_id = p_gym and kind = 'enquiry' and id = p_enquiry
$$;

do $$
declare
  g uuid; gb uuid; gt uuid;
  ms bigint := (extract(epoch from now()) * 1000)::bigint;
  day text := to_char(public._ist_today(), 'YYYY-MM-DD');
  yday text := to_char(public._ist_today() - 1, 'YYYY-MM-DD');
  d date := (now() at time zone 'Asia/Kolkata')::date;
  fails text := ''; checks int := 0;
  r jsonb; x jsonb; e public.crm_records; gate jsonb; v bigint; i int; f text; role_ text;
  m uuid; m2 uuid; mb1 uuid; mb2 uuid; u uuid := gen_random_uuid(); eb1 text; eb2 text; ea text; big text;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T190 Gym', 'T190GY', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T190 Other', 'T190OT', 1) returning gym_id into gb;
  insert into public.gyms(name, join_code, crm_version) values ('T190 Test', 'T190TE', 1) returning gym_id into gt;
  insert into public.gym_owner_keys(gym_id, key_hash) values
    (g, public._hash_key('t190-owner')), (gb, public._hash_key('t190-owner-b')), (gt, public._hash_key('t190-owner-t'));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'gym', g::text, '{"name": "T190 Gym", "phone": "+91 90011 90999"}', 1),
    (g, 'member', 't190-r1', jsonb_build_object('fullName', 'Record One', 'phone', '9001190901', 'createdAt', ms), 1),
    (g, 'member', 't190-r2', jsonb_build_object('fullName', 'Record Two', 'phone', '9001190902', 'createdAt', ms), 1),
    (g, 'member', 't190-r3', jsonb_build_object('fullName', 'Record Three', 'phone', '9001190903', 'createdAt', ms), 1),
    (g, 'member', 't190-r4', jsonb_build_object('fullName', 'Record Four', 'phone', '9001190904', 'createdAt', ms), 1),
    (g, 'member', 't190-r5', jsonb_build_object('fullName', 'Record Five', 'phone', '9001190905', 'createdAt', ms), 1),
    (g, 'member', 't190-r6', jsonb_build_object('fullName', 'Record Six', 'phone', '9001190906', 'createdAt', ms), 1),
    (g, 'member', 't190-r7', jsonb_build_object('fullName', 'Record Seven', 'phone', '9001190907', 'createdAt', ms), 1),
    (g, 'member', 't190-r8', jsonb_build_object('fullName', 'Record Eight', 'phone', '9001190908', 'createdAt', ms), 1);
  insert into public.gym_member_photos(gym_id, member_id, jpeg, by_name) values (g, 't190-r2', '\xffd8ff00'::bytea, 'Desk Ramesh');

  -- ================================================================ the calls
  -- 1. No request yet: NO_REQUEST, nothing kept. The ask answers photo false and askedAt.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Priya Sharma', public._hash_key('t190-a')) returning member_id into m;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m, g, '9001190001');
  checks := checks + 1; fails := fails || pg_temp.t190_is('1norequest',
    concat_ws('/', public.member_desk_photo('t190-a', pg_temp.t190_pic(1))->>'error', public.member_desk_photo_remove('t190-a')::text),
    'NO_REQUEST/{"ok": true, "removed": false}');
  r := public.member_ask_desk('t190-a');
  e := pg_temp.t190_req(g, m); ea := e.id;
  checks := checks + 1; fails := fails || pg_temp.t190_is('1ask',
    concat_ws('/', r->>'ok', r->>'linked', r->>'sent', r->>'gymName', r->>'photo', jsonb_typeof(r->'askedAt'), (r->'askedAt' = e.data->'createdAt')::text),
    'true/false/true/T190 Gym/false/number/true');
  checks := checks + 1; fails := fails || pg_temp.t190_is('1remove none', public.member_desk_photo_remove('t190-a')::text, '{"ok": true, "removed": false}');
  x := public.member_membership('t190-a');
  checks := checks + 1; fails := fails || pg_temp.t190_is('1tab',
    concat_ws('/', x->>'error', jsonb_typeof(x->'deskAsk'->'at'), x->'deskAsk'->>'photo'), 'NOT_ON_ROSTER/number/false');

  -- 2. She sends one: kept, photoAt set, the gym's version moved; the desk reads it; no second alert; the tab says true.
  v := (select crm_version from public.gyms where gym_id = g);
  r := public.member_desk_photo('t190-a', pg_temp.t190_pic(1));
  e := pg_temp.t190_req(g, m);
  checks := checks + 1; fails := fails || pg_temp.t190_is('2sent',
    concat_ws('/', r::text, pg_temp.t190_has(g, ea), jsonb_typeof(e.data->'deskAsk'->'photoAt'), e.data->'deskAsk'->>'photos',
              (e.data->'deskAsk'->>'photosOn' = day)::text, (e.version > v)::text,
              (e.version = (select crm_version from public.gyms where gym_id = g))::text, e.data->>'status'),
    '{"ok": true, "photo": true}/1/number/1/true/true/true/open');
  checks := checks + 1; fails := fails || pg_temp.t190_is('2desk',
    (public.owner_join_photo('t190-owner', ea)->>'photo' = pg_temp.t190_pic(1))::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t190_is('2alerts',
    (select count(*)::text from public.gym_alerts where gym_id = g and ref_id = ea), '1');
  checks := checks + 1; fails := fails || pg_temp.t190_is('2tab', public.member_membership('t190-a')->'deskAsk'->>'photo', 'true');

  -- 3. A second ask of the same request: photo true, the photo stays, askedAt is the first tap.
  update public.crm_records set data = data || jsonb_build_object('createdAt', ms - 3600000) where gym_id = g and kind = 'enquiry' and id = ea;
  r := public.member_ask_desk('t190-a');
  checks := checks + 1; fails := fails || pg_temp.t190_is('3again',
    concat_ws('/', r->>'photo', (r->>'askedAt' = (ms - 3600000)::text)::text, pg_temp.t190_has(g, ea),
              (pg_temp.t190_req(g, m)).data->'deskAsk'->>'photos'), 'true/true/1/1');

  -- 4. The same picture again counts nothing; 5 different ones a day; the 6th is refused and the 5th stays; a new day.
  r := public.member_desk_photo('t190-a', pg_temp.t190_pic(1));
  checks := checks + 1; fails := fails || pg_temp.t190_is('4same',
    concat_ws('/', r->>'ok', (pg_temp.t190_req(g, m)).data->'deskAsk'->>'photos'), 'true/1');
  for i in 2..5 loop r := public.member_desk_photo('t190-a', pg_temp.t190_pic(i)); end loop;
  checks := checks + 1; fails := fails || pg_temp.t190_is('4five',
    concat_ws('/', r->>'ok', pg_temp.t190_has(g, ea), (select count(*)::text from public.join_photos where gym_id = g)), 'true/5/1');
  checks := checks + 1; fails := fails || pg_temp.t190_is('4toomany',
    concat_ws('/', public.member_desk_photo('t190-a', pg_temp.t190_pic(6))->>'error', pg_temp.t190_has(g, ea)), 'TOO_MANY/5');
  update public.crm_records set data = jsonb_set(data, '{deskAsk,photosOn}', to_jsonb(yday)) where gym_id = g and kind = 'enquiry' and id = ea;
  checks := checks + 1; fails := fails || pg_temp.t190_is('4newday',
    concat_ws('/', public.member_desk_photo('t190-a', pg_temp.t190_pic(6))->>'ok', pg_temp.t190_has(g, ea),
              (pg_temp.t190_req(g, m)).data->'deskAsk'->>'photos'), 'true/6/1');

  -- 5. Not a small JPEG: BAD_PHOTO, and the photo of before stays. Exactly 80,000 characters is allowed.
  foreach f in array array['/9j/' || repeat('A', 79997), 'iVBORw0KGgo' || repeat('A', 401), '', '/9j/' || repeat('A', 397),
                           'data:image/jpeg;base64,/9j/' || repeat('A', 400), '/9j/' || repeat('A', 395) || '<'] loop
    checks := checks + 1; fails := fails || pg_temp.t190_is('5bad ' || length(f), public.member_desk_photo('t190-a', f)->>'error', 'BAD_PHOTO');
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t190_is('5null', public.member_desk_photo('t190-a', null)->>'error', 'BAD_PHOTO');
  checks := checks + 1; fails := fails || pg_temp.t190_is('5stays', pg_temp.t190_has(g, ea), '6');
  big := '/9j/' || repeat('A', 79996);
  checks := checks + 1; fails := fails || pg_temp.t190_is('5limit', public.member_desk_photo('t190-a', big)->>'ok', 'true');
  r := public.member_desk_photo('t190-a', pg_temp.t190_pic(7));

  -- 6. Other people: another gym's key gets {}; another member's key changes nothing of hers; a made-up key is refused.
  checks := checks + 1; fails := fails || pg_temp.t190_is('6gymB', public.owner_join_photo('t190-owner-b', ea)::text, '{}');
  m2 := pg_temp.t190_ask(g, 't190-b', 'Kavya Das', '9001190002', null);
  checks := checks + 1; fails := fails || pg_temp.t190_is('6memberB',
    concat_ws('/', public.member_desk_photo_remove('t190-b')->>'removed', pg_temp.t190_has(g, ea),
              public.member_desk_photo('t190-b', pg_temp.t190_pic(20))->>'ok', pg_temp.t190_has(g, ea),
              pg_temp.t190_has(g, (pg_temp.t190_req(g, m2)).id)), 'false/7/true/7/20');
  begin
    r := public.member_desk_photo('t190-nobody', pg_temp.t190_pic(1)); f := r::text;
  exception when others then f := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t190_is('6nokey', f, 'BAD_KEY');
  begin
    r := public.member_desk_photo_remove('t190-owner'); f := r::text;
  exception when others then f := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t190_is('6ownerkey', f, 'BAD_KEY');

  -- 7. She removes it: gone, photoAt null, a new version, the request still waits; a second remove says false.
  v := (select crm_version from public.gyms where gym_id = g);
  r := public.member_desk_photo_remove('t190-a');
  e := pg_temp.t190_req(g, m);
  checks := checks + 1; fails := fails || pg_temp.t190_is('7removed',
    concat_ws('/', r::text, pg_temp.t190_has(g, ea), jsonb_typeof(e.data->'deskAsk'->'photoAt'), e.data->>'status', (e.version > v)::text,
              public.member_desk_photo_remove('t190-a')->>'removed', public.member_membership('t190-a')->'deskAsk'->>'photo'),
    '{"ok": true, "removed": true}/none/null/open/true/false/false');

  -- 8. The gym's plan has ended: no new photo, but remove works, and so does leaving. The switch is put back after.
  mb1 := pg_temp.t190_ask(gb, 't190-b1', 'Basic One', '9001190011', 30); eb1 := (pg_temp.t190_req(gb, mb1)).id;
  mb2 := pg_temp.t190_ask(gb, 't190-b2', 'Basic Two', '9001190012', 31); eb2 := (pg_temp.t190_req(gb, mb2)).id;
  perform set_config('forgeai.hq', 'on', true);  -- the plan columns move only as HQ (0030), as 0062's test does
  update public.gyms set trial_starts_at = now() - interval '200 days', trial_ends_at = now() - interval '110 days',
                         plan = 'pro', billing = 'monthly', paid_until = now() - interval '20 days'
   where gym_id = gb;
  perform set_config('forgeai.hq', 'off', true);
  select value into gate from public.app_config where key = 'plan_gate';
  update public.app_config set value = '{"on": true}'::jsonb where key = 'plan_gate';
  checks := checks + 1; fails := fails || pg_temp.t190_is('8send',
    concat_ws('/', public.member_desk_photo('t190-b1', pg_temp.t190_pic(32))->>'error', pg_temp.t190_has(gb, eb1)), 'GYM_CLOSED/30');
  r := public.member_desk_photo_remove('t190-b1');
  e := pg_temp.t190_req(gb, mb1);
  checks := checks + 1; fails := fails || pg_temp.t190_is('8remove',
    concat_ws('/', r->>'removed', pg_temp.t190_has(gb, eb1), jsonb_typeof(e.data->'deskAsk'->'photoAt'), current_setting('forgeai.hq', true)),
    'true/none/null/off');
  update public.gym_members set left_at = now() where member_id = mb2;
  checks := checks + 1; fails := fails || pg_temp.t190_is('8leave',
    concat_ws('/', pg_temp.t190_has(gb, eb2), current_setting('forgeai.hq', true)), 'none/off');
  update public.app_config set value = gate where key = 'plan_gate';

  -- ================================================================ the desk answers
  -- 9. Added (a live record with no photo): the record has her picture, the request's copy is gone. Then JOINED for both.
  m := pg_temp.t190_ask(g, 't190-c1', 'Asha Rao', '9001190021', 1); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, '{"status": "joined"}');  -- closed first, without the record: nothing yet
  checks := checks + 1; fails := fails || pg_temp.t190_is('9noid', pg_temp.t190_has(g, e.id), '1');
  perform pg_temp.t190_save(g, e.id, '{"memberId": "t190-gone"}');  -- a record that is not there: nothing yet
  checks := checks + 1; fails := fails || pg_temp.t190_is('9unknown', pg_temp.t190_has(g, e.id) || '/' || pg_temp.t190_rec(g, 't190-gone'), '1/none');
  perform pg_temp.t190_save(g, e.id, '{"memberId": "t190-r1"}');
  checks := checks + 1; fails := fails || pg_temp.t190_is('9copied', pg_temp.t190_has(g, e.id) || '/' || pg_temp.t190_rec(g, 't190-r1'), 'none/app 1');
  checks := checks + 1; fails := fails || pg_temp.t190_is('9joined',
    concat_ws('/', public.member_desk_photo('t190-c1', pg_temp.t190_pic(2))->>'error', public.member_desk_photo_remove('t190-c1')->>'error',
              pg_temp.t190_rec(g, 't190-r1'), pg_temp.t190_has(g, e.id)), 'JOINED/JOINED/app 1/none');
  checks := checks + 1; fails := fails || pg_temp.t190_is('9panel',
    (select count(*)::text || '/' || (min(p->>'jpeg') = pg_temp.t190_pic(1))::text
       from jsonb_array_elements(public.owner_member_photos('t190-owner', array['t190-r1'])) p), '1/true');

  -- 10. The record has a desk photo: it stays, and the request's photo goes.
  m := pg_temp.t190_ask(g, 't190-c2', 'Bina Shah', '9001190022', 2); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r2"}');
  checks := checks + 1; fails := fails || pg_temp.t190_is('10desk', pg_temp.t190_has(g, e.id) || '/' || pg_temp.t190_rec(g, 't190-r2'), 'none/desk');

  -- 11. The whole way: the desk adds her record and sells the first plan (0147, 0167). The record gets the photo by itself.
  m := pg_temp.t190_ask(g, 't190-c3', 'Chitra Iyer', '9001190023', 3); e := pg_temp.t190_req(g, m);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't190-chitra', jsonb_build_object('fullName', 'Chitra Iyer', 'phone', '9001190023', 'createdAt', ms), 1);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'membership', 't190-chitra-m', jsonb_build_object('memberId', 't190-chitra', 'planName', 'Monthly',
       'startsOn', to_char(d + 1, 'YYYY-MM-DD'), 'endsOn', to_char(d + 31, 'YYYY-MM-DD'), 'cancelled', false), 1);
  checks := checks + 1; fails := fails || pg_temp.t190_is('11plan',
    concat_ws('/', (pg_temp.t190_req(g, m)).data->>'status', pg_temp.t190_has(g, e.id), pg_temp.t190_rec(g, 't190-chitra')), 'joined/none/app 3');

  -- 12. "No photo" in the same save as 'joined', and before it: never copied, also after a second save.
  m := pg_temp.t190_ask(g, 't190-c4', 'Divya Nair', '9001190024', 4); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r3"}', true);
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r3"}');
  checks := checks + 1; fails := fails || pg_temp.t190_is('12same', pg_temp.t190_has(g, e.id) || '/' || pg_temp.t190_rec(g, 't190-r3'), 'none/none');
  m := pg_temp.t190_ask(g, 't190-c5', 'Esha Jain', '9001190025', 5); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, '{}', true);
  checks := checks + 1; fails := fails || pg_temp.t190_is('12before', pg_temp.t190_has(g, e.id), 'none');
  r := public.member_ask_desk('t190-c5');
  x := public.member_membership('t190-c5');
  checks := checks + 1; fails := fails || pg_temp.t190_is('12nophoto',
    concat_ws('/', public.member_desk_photo('t190-c5', pg_temp.t190_pic(6))->>'error', jsonb_typeof(r->'photo'), r->>'sent',
              jsonb_typeof(x->'deskAsk'->'photo'), pg_temp.t190_has(g, e.id)), 'NO_PHOTO/null/true/null/none');
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r4"}');
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r4"}');
  checks := checks + 1; fails := fails || pg_temp.t190_is('12later', pg_temp.t190_has(g, e.id) || '/' || pg_temp.t190_rec(g, 't190-r4'), 'none/none');

  -- 13. "Close as not a member": gone; DECLINED. Closed without a decline: gone; she asks again: a new request, a new
  -- askedAt, no photo. A deleted request: gone.
  m := pg_temp.t190_ask(g, 't190-c6', 'Farah Khan', '9001190026', 1); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, jsonb_build_object('status', 'lost', 'declined', jsonb_build_object('reason', 'x', 'at', ms)));
  checks := checks + 1; fails := fails || pg_temp.t190_is('13declined',
    concat_ws('/', pg_temp.t190_has(g, e.id), public.member_desk_photo('t190-c6', pg_temp.t190_pic(2))->>'error',
              public.member_desk_photo_remove('t190-c6')->>'removed', pg_temp.t190_has(g, e.id)), 'none/DECLINED/false/none');
  m := pg_temp.t190_ask(g, 't190-c7', 'Gita Bose', '9001190027', 1); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, jsonb_build_object('status', 'lost', 'createdAt', ms - 86400000));
  checks := checks + 1; fails := fails || pg_temp.t190_is('13lost', pg_temp.t190_has(g, e.id), 'none');
  r := public.member_ask_desk('t190-c7');
  checks := checks + 1; fails := fails || pg_temp.t190_is('13newask',
    concat_ws('/', r->>'photo', ((r->>'askedAt')::bigint > ms - 86400000)::text, ((pg_temp.t190_req(g, m)).id <> e.id)::text), 'false/true/true');
  r := public.member_desk_photo('t190-c7', pg_temp.t190_pic(2));
  e := pg_temp.t190_req(g, m);
  update public.crm_records set deleted = true where gym_id = g and kind = 'enquiry' and id = e.id;
  checks := checks + 1; fails := fails || pg_temp.t190_is('13deleted', r->>'ok' || '/' || pg_temp.t190_has(g, e.id), 'true/none');

  -- 14. The copy fails: the desk's save is kept AND the photo stays with the request; the fault is written down (0191).
  m := pg_temp.t190_ask(g, 't190-c8', 'Hema Rao', '9001190028', 8); e := pg_temp.t190_req(g, m);
  alter table public.gym_member_photos add constraint t190_no_copy check (by_name is distinct from 'MettleUp app') not valid;
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r5"}');
  alter table public.gym_member_photos drop constraint t190_no_copy;
  checks := checks + 1; fails := fails || pg_temp.t190_is('14kept',
    concat_ws('/', (pg_temp.t190_req(g, m)).data->>'status', pg_temp.t190_has(g, e.id), pg_temp.t190_rec(g, 't190-r5')), 'joined/8/none');
  if to_regclass('public.server_faults') is not null then
    checks := checks + 1; fails := fails || pg_temp.t190_is('14fault',
      (select string_agg(fn || ' ' || state, ',') from public.server_faults where fn like '\_desk\_photo%'), '_desk_photo_on_request 23514');
  end if;
  perform pg_temp.t190_save(g, e.id, '{}');
  checks := checks + 1; fails := fails || pg_temp.t190_is('14next', pg_temp.t190_has(g, e.id) || '/' || pg_temp.t190_rec(g, 't190-r5'), 'none/app 8');

  -- ================================================================ she goes
  -- 15. She leaves the gym: gone, and her key sends nothing more.
  m := pg_temp.t190_ask(g, 't190-d1', 'Indu Pal', '9001190031', 1); e := pg_temp.t190_req(g, m);
  update public.gym_members set left_at = now() where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t190_is('15left',
    concat_ws('/', pg_temp.t190_has(g, e.id), (pg_temp.t190_req(g, m)).data->>'status',
              public.member_desk_photo('t190-d1', pg_temp.t190_pic(2))->>'error', public.member_desk_photo_remove('t190-d1')->>'error',
              pg_temp.t190_has(g, e.id)), 'none/lost/NO_GYM/NO_GYM/none');

  -- 16. A reinstall ('merged', 0151) keeps the photo; her new entry can remove it.
  m := pg_temp.t190_ask(g, 't190-d2', 'Jaya Sen', '9001190032', 2); e := pg_temp.t190_req(g, m);
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Jaya Sen', public._hash_key('t190-d2b')) returning member_id into m2;
  update public.gym_members set left_at = now(), left_reason = 'merged', merged_into = m2 where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t190_is('16merged', pg_temp.t190_has(g, e.id) || '/' || ((pg_temp.t190_req(g, m2)).id = e.id)::text, '2/true');
  checks := checks + 1; fails := fails || pg_temp.t190_is('16remove',
    (public.member_desk_photo_remove('t190-d2b')->>'removed') || '/' || pg_temp.t190_has(g, e.id), 'true/none');

  -- 17. Found under 18 while the request waits: gone.
  m := pg_temp.t190_ask(g, 't190-d3', 'Young One', '9001190033', 3); e := pg_temp.t190_req(g, m);
  r := public.gym_member_under18_delete('t190-d3');
  checks := checks + 1; fails := fails || pg_temp.t190_is('17waiting', (r->>'deleted') || '/' || pg_temp.t190_has(g, e.id), 'true/none');
  -- After the join: the member photo from the app goes, by the list person she is; a desk photo stays; nobody else's goes.
  m := pg_temp.t190_ask(g, 't190-d4', 'Young Two', '9001190034', 4); e := pg_temp.t190_req(g, m);
  perform pg_temp.t190_save(g, e.id, '{"status": "joined", "memberId": "t190-r6"}');
  update public.gym_members set roster_id = 't190-r6' where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t190_is('17before', pg_temp.t190_rec(g, 't190-r6'), 'app 4');
  r := public.gym_member_under18_delete('t190-d4');
  checks := checks + 1; fails := fails || pg_temp.t190_is('17after',
    concat_ws('/', pg_temp.t190_rec(g, 't190-r6'), pg_temp.t190_rec(g, 't190-r1'), pg_temp.t190_rec(g, 't190-r2')), 'none/app 1/desk');
  insert into public.gym_members(gym_id, name, key_hash, roster_id) values (g, 'Record Two', public._hash_key('t190-d5'), 't190-r2');
  r := public.gym_member_under18_delete('t190-d5');
  checks := checks + 1; fails := fails || pg_temp.t190_is('17desk', pg_temp.t190_rec(g, 't190-r2'), 'desk');
  -- No list person is remembered: found by her proven number.
  insert into public.gym_member_photos(gym_id, member_id, jpeg, by_name) values (g, 't190-r7', '\xffd8ff00'::bytea, 'MettleUp app');
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'Record Seven', public._hash_key('t190-d6'), '+919001190907') returning member_id into m;
  update public.gym_members set roster_id = null where member_id = m;
  r := public.gym_member_under18_delete('t190-d6');
  checks := checks + 1; fails := fails || pg_temp.t190_is('17number',
    (select count(*)::text from public.gym_member_photos where gym_id = g and member_id = 't190-r7'), '0');

  -- 18. Delete account: the photo goes at every gym where this sign-in is linked.
  m := pg_temp.t190_ask(g, 't190-d7', 'Kiran Paul', '9001190037', 5); e := pg_temp.t190_req(g, m);
  insert into auth.users(id, email) values (u, 't190-' || u || '@example.test');
  insert into public.gym_member_signins(member_id, user_id, gym_id) values (m, u, g)
    on conflict (member_id) do update set user_id = excluded.user_id;
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u), true);
  r := public.member_account_delete();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t190_is('18account', (r->>'account') || '/' || pg_temp.t190_has(g, e.id), 'deleted/none');

  -- 19. The nightly rules: a request asked 31 days ago loses her app (0167): the photo goes. A photo of 31 days goes too.
  m := pg_temp.t190_ask(g, 't190-d8', 'Lata Dey', '9001190038', 6); e := pg_temp.t190_req(g, m);
  update public.crm_records set data = jsonb_set(data, '{deskAsk,at}', to_jsonb(ms - 31::bigint * 86400000)) where gym_id = g and kind = 'enquiry' and id = e.id;
  perform public._desk_ask_tidy();
  checks := checks + 1; fails := fails || pg_temp.t190_is('19tidy', pg_temp.t190_has(g, e.id), 'none');
  m := pg_temp.t190_ask(g, 't190-d9', 'Mala Roy', '9001190039', 7); e := pg_temp.t190_req(g, m);
  update public.join_photos set created_at = now() - interval '31 days' where gym_id = g and enquiry_id = e.id;
  perform public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t190_is('19rule',
    concat_ws('/', pg_temp.t190_has(g, e.id), (pg_temp.t190_req(g, m)).data->>'status',
              (select keep_days || '/' || (notice_line like '%from the app%')::text from public.keep_rules where table_name = 'join_photos')),
    'none/open/30/true');

  -- 20. "Remove test member" on the owner's test gym: gone.
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set owner_test_gym = true where gym_id = gt;
  perform set_config('mettleup.gym_mark', 'off', true);
  m := pg_temp.t190_ask(gt, 't190-e1', 'Nina Test', '9001190041', 9); e := pg_temp.t190_req(gt, m);
  perform public.owner_remove_test_member('t190-owner-t', null, m, null, true);
  checks := checks + 1; fails := fails || pg_temp.t190_is('20testmember',
    (select count(*)::text from public.join_photos where gym_id = gt) || '/' || (select deleted::text from public.crm_records where gym_id = gt and kind = 'enquiry' and id = e.id),
    '0/true');

  -- 21. A "Become a member" request with a photo is untouched: added or closed, also when it carries a deskAsk block.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 'join-t190a', '{"name": "Join A", "status": "open", "selfJoin": {"planName": "Monthly"}}', 1),
    (g, 'enquiry', 'join-t190b', '{"name": "Join B", "status": "open", "selfJoin": {"planName": "Monthly"}, "deskAsk": {"at": 1, "appMember": "x"}}', 1);
  insert into public.join_photos(gym_id, enquiry_id, photo) values (g, 'join-t190a', pg_temp.t190_pic(1)), (g, 'join-t190b', pg_temp.t190_pic(2));
  perform pg_temp.t190_save(g, 'join-t190a', '{"status": "joined", "memberId": "t190-r8"}');
  perform pg_temp.t190_save(g, 'join-t190b', '{"status": "lost"}');
  checks := checks + 1; fails := fails || pg_temp.t190_is('21selfjoin',
    concat_ws('/', pg_temp.t190_has(g, 'join-t190a'), pg_temp.t190_has(g, 'join-t190b'), pg_temp.t190_rec(g, 't190-r8')), '1/2/none');

  -- 22. An answer that is not "sent" has no new words: linked at once.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Record Eight', public._hash_key('t190-f1')) returning member_id into m;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m, g, '9001190908');
  r := public.member_ask_desk('t190-f1');
  checks := checks + 1; fails := fails || pg_temp.t190_is('22linked', r::text, '{"ok": true, "linked": true, "gymName": "T190 Gym"}');

  -- ================================================================ rights, and the file run two times
  foreach role_ in array array['anon', 'authenticated'] loop
    checks := checks + 1; fails := fails || pg_temp.t190_is('23 ' || role_,
      concat_ws('/', has_table_privilege(role_, 'public.join_photos', 'select, insert, update, delete')::text,
                has_table_privilege(role_, 'public.gym_member_photos', 'select, insert, update, delete')::text,
                has_function_privilege(role_, 'public.member_desk_photo(text, text)', 'execute')::text,
                has_function_privilege(role_, 'public.member_desk_photo_remove(text)', 'execute')::text,
                (select count(*)::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_desk\_photo%'
                    and has_function_privilege(role_, p.oid, 'execute'))), 'false/false/true/true/0');
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t190_is('23rls',
    (select string_agg(relrowsecurity::text, ',') from pg_class where oid in ('public.join_photos'::regclass, 'public.gym_member_photos'::regclass)), 'true,true');
  checks := checks + 1; fails := fails || pg_temp.t190_is('23account',
    has_function_privilege('anon', 'public.member_account_delete()', 'execute')::text || '/'
    || has_function_privilege('authenticated', 'public.member_account_delete()', 'execute')::text, 'false/true');
  checks := checks + 1; fails := fails || pg_temp.t190_is('24definer',
    (select count(*)::text || '/' || bool_and(p.prosecdef and 'search_path=public' = any(p.proconfig))::text
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^(_desk_photo|member_desk_photo)'), '8/true');
  checks := checks + 1; fails := fails || pg_temp.t190_is('24once',
    concat_ws('/', regexp_count(pg_get_functiondef('public.member_ask_desk(text)'::regprocedure), '_desk_photo_state'),
              regexp_count(pg_get_functiondef('public._join_waiting(uuid, text, uuid)'::regprocedure), '_desk_photo_state'),
              regexp_count(pg_get_functiondef('public.member_account_delete()'::regprocedure), '_desk_photo_drop'),
              regexp_count(pg_get_functiondef('public.gym_member_under18_delete(text)'::regprocedure), 'gym_member_photos'),
              (select count(*) from pg_trigger where tgname in ('gym_members_desk_photo_left', 'crm_records_desk_photo') and tgenabled = 'O')),
    '1/1/1/1/2');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
