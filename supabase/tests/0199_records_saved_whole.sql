-- Each kind is saved whole (0018, 0035, 0036, 0049, 0051, 0065, 0076, 0091): a second save with fewer details is the
-- whole record, and the member app reads just that. Runs in CI after every migration (scripts/ci/db_checks.sh); can
-- also be pasted into the live SQL Editor.
-- It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Made-up people only.

-- '' when got = want, else ' label:got'. As jsonb: 70 and 70.0 are the same number, and a missing key is not a null.
create or replace function pg_temp.t199r_is(p_label text, p_got jsonb, p_want jsonb) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got::text, 'null') end
$$;

-- A list of records without what the server makes itself (id and times); every other detail stays, in the same order.
create or replace function pg_temp.t199r_list(p_list jsonb) returns jsonb
  language sql as $$
  select coalesce(jsonb_agg(value - array['id', 'createdAt', 'updatedAt'] order by ordinality), '[]'::jsonb)
    from jsonb_array_elements(p_list) with ordinality
$$;

do $$
declare
  gid uuid; sper uuid; sdesk uuid;
  kper text := 't199r-owner-key'; kdesk text := 't199r-desk-key';
  kn text := 't199r-member-neha'; kb text := 't199r-member-bilal';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  d0 text := to_char(td, 'YYYY-MM-DD'); d1 text := to_char(td + 1, 'YYYY-MM-DD'); d5 text := to_char(td + 5, 'YYYY-MM-DD');
  d6 text := to_char(td + 6, 'YYYY-MM-DD'); d20 text := to_char(td + 20, 'YYYY-MM-DD'); dm text := to_char(td - 30, 'YYYY-MM-DD');
  logo text := 'https://hdxzqbdiokjklnypfisq.supabase.co/storage/v1/object/public/gym-logos/' || repeat('ab', 24) || '/logo.png';
  open_day jsonb := '{"kind":"hours","ranges":[{"open":"06:00","close":"11:00"},{"open":"17:00","close":"22:00"}]}';
  short_day jsonb := '{"kind":"hours","ranges":[{"open":"07:00","close":"12:00"}]}';
  shut_day jsonb := '{"kind":"closed","ranges":[]}';
  week1 jsonb; week2 jsonb; r jsonb; rid text;
  fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T199R Gym', 'T199RA', 1) returning gym_id into gid;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Owner Asha', '9876519931', 'owner') returning staff_id into sper;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Desk Ravi', '9876519932', 'staff') returning staff_id into sdesk;
  insert into public.gym_sessions(staff_id, key_hash) values (sper, public._hash_key(kper)), (sdesk, public._hash_key(kdesk));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'm-neha', '{"fullName":"Neha Verma","phone":"9829019931"}', 1),
    (gid, 'member', 'm-bilal', '{"fullName":"Bilal Khan","phone":"9829019932"}', 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values
    (gid, 'Neha', '+919829019931', public._hash_key(kn)),
    (gid, 'Bilal', '+919829019932', public._hash_key(kb));
  -- Both members confirmed their number in the app (0121).
  update public.gym_members set phone_checked_at = now() where gym_id = gid;

  -- 1. Diet plan. The desk writes it with every detail, for two members and a gym plan.
  r := public.owner_save_diet_plan(kdesk, '{"title":"Full plan","goal":"Lose 4 kg","kcal":1800,"proteinG":110,"notes":"Drink water",
    "meals":[{"name":"Breakfast","time":"8:00 am","items":["2 besan chilla","1 glass milk"]},{"name":"Lunch","time":"1:00 pm","items":["2 roti, dal"]}],
    "assign":{"memberIds":["m-bilal","m-neha"],"planIds":["pl-gold"]}}');
  rid := r->>'id';
  checks := checks + 1; fails := fails || pg_temp.t199r_is('1full', pg_temp.t199r_list(public.owner_diet_plans(kdesk)),
    '[{"title":"Full plan","goal":"Lose 4 kg","kcal":1800,"proteinG":110,"notes":"Drink water",
       "meals":[{"name":"Breakfast","time":"8:00 am","items":["2 besan chilla","1 glass milk"]},{"name":"Lunch","time":"1:00 pm","items":["2 roti, dal"]}],
       "assign":{"memberIds":["m-bilal","m-neha"],"planIds":["pl-gold"]},"withdrawn":false,"byName":"Desk Ravi"}]');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('1bilalhas',
    to_jsonb(jsonb_array_length(public.member_diet_plans(kb)->'plans')), '1');
  -- Again: texts emptied, one number null and one not sent, one meal with no time, one member.
  perform public.owner_save_diet_plan(kdesk, jsonb_build_object('id', rid) || '{"title":"Short plan","goal":"","kcal":null,"notes":"",
    "meals":[{"name":"Breakfast","items":["1 bowl poha"]}],"assign":{"memberIds":["m-neha"],"planIds":[]}}');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('1again', pg_temp.t199r_list(public.owner_diet_plans(kdesk)),
    '[{"title":"Short plan","goal":null,"kcal":null,"proteinG":null,"notes":null,
       "meals":[{"name":"Breakfast","time":null,"items":["1 bowl poha"]}],
       "assign":{"memberIds":["m-neha"],"planIds":[]},"withdrawn":false,"byName":"Desk Ravi"}]');
  -- The member app: Neha reads the short plan only; Bilal, no longer on it, reads none.
  checks := checks + 1; fails := fails || pg_temp.t199r_is('1neha', pg_temp.t199r_list(public.member_diet_plans(kn)->'plans'),
    '[{"title":"Short plan","goal":null,"kcal":null,"proteinG":null,"notes":null,
       "meals":[{"name":"Breakfast","time":null,"items":["1 bowl poha"]}],"byName":"Desk Ravi"}]');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('1bilal', public.member_diet_plans(kb)->'plans', '[]');

  -- 2. Challenge: a kg one from tomorrow, then (before it starts) a workouts one from today with no prize.
  r := public.owner_save_challenge(kper, jsonb_build_object('title', 'Big lift', 'measure', 'kg', 'goal', 5000.5,
    'startsOn', d1, 'endsOn', d20, 'prizeDays', 7));
  rid := r->>'id';
  checks := checks + 1; fails := fails || pg_temp.t199r_is('2full', pg_temp.t199r_list(public.owner_challenges(kper)->'challenges'),
    jsonb_build_array(jsonb_build_object('title', 'Big lift', 'measure', 'kg', 'goal', 5000.5, 'startsOn', d1, 'endsOn', d20,
      'prizeDays', 7, 'createdByName', 'Owner Asha', 'cancelledAt', null, 'status', 'upcoming', 'entrants', 0, 'hitters', '[]'::jsonb)));
  perform public.owner_save_challenge(kper, jsonb_build_object('id', rid, 'title', 'Eight days', 'measure', 'workouts', 'goal', 8,
    'startsOn', d0, 'endsOn', d6, 'prizeDays', 0));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('2again', pg_temp.t199r_list(public.owner_challenges(kper)->'challenges'),
    jsonb_build_array(jsonb_build_object('title', 'Eight days', 'measure', 'workouts', 'goal', 8, 'startsOn', d0, 'endsOn', d6,
      'prizeDays', 0, 'createdByName', 'Owner Asha', 'cancelledAt', null, 'status', 'running', 'entrants', 0, 'hitters', '[]'::jsonb)));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('2neha', public.member_board(kn)->'challenge',
    jsonb_build_object('id', rid, 'title', 'Eight days', 'measure', 'workouts', 'goal', 8, 'startsOn', d0, 'endsOn', d6,
      'prizeDays', 0, 'myValue', 0, 'hit', false, 'hitters', 0));

  -- 3. Look of the app: colours, logo and heading, then only a background.
  perform public.owner_set_brand(kper, '#FF5500', '#202020', logo, 'bold-italic');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('3full', (public.owner_gym(kper)->'brand') - 'updatedAt',
    jsonb_build_object('accent', '#FF5500', 'bg', '#202020', 'logoUrl', logo, 'heading', 'bold-italic'));
  perform public.owner_set_brand(kper, null, '#101010', null, 'normal');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('3again', (public.owner_gym(kper)->'brand') - 'updatedAt',
    '{"accent":null,"bg":"#101010","logoUrl":null,"heading":"normal"}');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('3neha', (public.member_me(kn)->'brand') - 'updatedAt',
    '{"accent":null,"bg":"#101010","logoUrl":null,"heading":"normal"}');

  -- 4. Busy machines: two machines and on, then one of them with fewer details and off.
  r := public.owner_save_machine_setup(kper, true, '[{"id":"leg_press","name":"Leg press","units":2,"ex":["leg_press","calf_press"],"own":true},
    {"id":"lat_pulldown","name":"Lat pulldown","units":1,"ex":["lat_pulldown"],"own":false}]');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('4full', r - 'updatedAt',
    '{"enabled":true,"canEdit":true,"membersSending":null,"updatedByName":"Owner Asha","machines":[
      {"id":"leg_press","name":"Leg press","units":2,"ex":["leg_press","calf_press"],"own":true,"counted":true,"check":{"weeksChecked":0,"weeksRight":0,"proven":false}},
      {"id":"lat_pulldown","name":"Lat pulldown","units":1,"ex":["lat_pulldown"],"own":false,"counted":true,"check":{"weeksChecked":0,"weeksRight":0,"proven":false}}]}');
  perform public.owner_save_machine_setup(kper, false, '[{"id":"leg_press","name":"Leg press","units":3,"ex":[]}]');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('4again', public.owner_machine_setup(kper) - 'updatedAt',
    '{"enabled":false,"canEdit":true,"membersSending":null,"updatedByName":"Owner Asha","machines":[
      {"id":"leg_press","name":"Leg press","units":3,"ex":[],"own":false,"counted":false,"check":null}]}');

  -- 5. Trainer page: what he teaches, two days and a photo, then one other day only ('' = the photo is removed).
  perform public.owner_set_trainer(kper, sdesk, true);
  perform public.owner_save_trainer_profile(kper, sdesk, 'Yoga, boxing', '{"1":[[360,600],[1020,1260]],"3":[[600,720]]}', '/9j/AAAA');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('5full', pg_temp.t199r_list(public.owner_trainer_schedule(kper, td)->'trainers'),
    '[{"name":"Desk Ravi","teaches":"Yoga, boxing","hours":{"1":[[360,600],[1020,1260]],"3":[[600,720]]},"photo":"/9j/AAAA"}]');
  perform public.owner_save_trainer_profile(kper, sdesk, '', '{"1":[],"2":[[600,660]]}', '');
  checks := checks + 1; fails := fails || pg_temp.t199r_is('5again', pg_temp.t199r_list(public.owner_trainer_schedule(kper, td)->'trainers'),
    '[{"name":"Desk Ravi","teaches":null,"hours":{"2":[[600,660]]},"photo":null}]');

  -- 6. Body measurement: everything measured, then the weight and the waist only.
  r := public.owner_save_measurement(kdesk, 'm-neha', jsonb_build_object('date', dm, 'weightKg', 71.5, 'bodyFat', 24,
    'tape', '{"waist":84,"arm":31}'::jsonb, 'note', 'Before the plan'));
  rid := r->>'id';
  checks := checks + 1; fails := fails || pg_temp.t199r_is('6full', pg_temp.t199r_list(public.owner_member_measurements(kdesk, 'm-neha')),
    jsonb_build_array(jsonb_build_object('memberId', 'm-neha', 'date', dm, 'weightKg', 71.5, 'bodyFat', 24,
      'tape', '{"waist":84,"arm":31}'::jsonb, 'note', 'Before the plan', 'byName', 'Desk Ravi')));
  perform public.owner_save_measurement(kdesk, 'm-neha', jsonb_build_object('id', rid, 'date', dm, 'weightKg', 70, 'bodyFat', null,
    'tape', '{"waist":82}'::jsonb, 'note', ''));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('6again', pg_temp.t199r_list(public.owner_member_measurements(kdesk, 'm-neha')),
    jsonb_build_array(jsonb_build_object('memberId', 'm-neha', 'date', dm, 'weightKg', 70, 'bodyFat', null,
      'tape', '{"waist":82}'::jsonb, 'note', null, 'byName', 'Desk Ravi')));

  -- 7. Workout of a day: the desk's with two exercises, then the owner's for the same day with one ("full" = no kind picked).
  perform public.owner_save_gym_wod(kdesk, jsonb_build_object('day', d0, 'name', 'Leg day', 'dayType', 'legs', 'note', 'Go slow',
    'exercises', '[{"name":"Squat","catalogKey":"squat","sets":4,"videoUrl":"https://youtu.be/t199rdemo01"},{"name":"Lunge","sets":3}]'::jsonb));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('7full', pg_temp.t199r_list(public.owner_gym_wods(kdesk)->'wods'),
    jsonb_build_array(jsonb_build_object('day', d0, 'name', 'Leg day', 'dayType', 'legs', 'note', 'Go slow', 'byName', 'Desk Ravi',
      'exercises', '[{"name":"Squat","catalogKey":"squat","sets":4,"videoUrl":"https://youtu.be/t199rdemo01"},{"name":"Lunge","sets":3}]'::jsonb)));
  perform public.owner_save_gym_wod(kper, jsonb_build_object('day', d0, 'name', 'Easy day', 'note', '',
    'exercises', '[{"name":"Squat","sets":2}]'::jsonb));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('7again', pg_temp.t199r_list(public.owner_gym_wods(kdesk)->'wods'),
    jsonb_build_array(jsonb_build_object('day', d0, 'name', 'Easy day', 'dayType', 'full', 'note', null, 'byName', 'Owner Asha',
      'exercises', '[{"name":"Squat","sets":2}]'::jsonb)));

  -- 8. Alert times: Friday 8 pm each week, then midnight each day (0 is a real minute and a real weekday).
  perform public.owner_save_alert_settings(kper, 'weekly', 1200, 5);
  checks := checks + 1; fails := fails || pg_temp.t199r_is('8full', public.owner_alert_settings(kper),
    '{"ok":true,"mode":"weekly","minute":1200,"weekday":5,"canEdit":true,"devices":0,"mine":0}');
  perform public.owner_save_alert_settings(kper, 'daily', 0, 0);
  checks := checks + 1; fails := fails || pg_temp.t199r_is('8again', public.owner_alert_settings(kper),
    '{"ok":true,"mode":"daily","minute":0,"weekday":0,"canEdit":true,"devices":0,"mine":0}');

  -- 9. Gym timings, as the member app reads them: a special day and a note, then neither, and Sunday closed.
  select jsonb_object_agg(k, open_day), jsonb_object_agg(k, case when k = 'sun' then shut_day else short_day end)
    into week1, week2 from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) k;
  perform public.owner_save_gym_timings(kper, jsonb_build_object('week', week1, 'note', 'Ladies 4 to 5 pm',
    'special', jsonb_build_array(shut_day || jsonb_build_object('date', d5, 'note', 'Festival'))));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('9nehafull', public.member_gym_timings(kn) - 'updatedAt',
    jsonb_build_object('ok', true, 'gymId', gid::text, 'gymName', 'T199R Gym', 'hours', jsonb_build_object('week', week1,
      'note', 'Ladies 4 to 5 pm', 'special', jsonb_build_array(shut_day || jsonb_build_object('date', d5, 'note', 'Festival')))));
  perform public.owner_save_gym_timings(kper, jsonb_build_object('week', week2, 'note', ''));
  checks := checks + 1; fails := fails || pg_temp.t199r_is('9neha', public.member_gym_timings(kn) - 'updatedAt',
    jsonb_build_object('ok', true, 'gymId', gid::text, 'gymName', 'T199R Gym',
      'hours', jsonb_build_object('week', week2, 'note', null, 'special', '[]'::jsonb)));

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
