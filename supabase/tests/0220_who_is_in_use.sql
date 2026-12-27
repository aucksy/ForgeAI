-- R-1367 test (0220): who on the gym's list is in use on the server. Runs in CI after every migration (scripts/ci/db_checks.sh).
-- It ALWAYS ends in an error, so nothing stays: "RESULT PASS (n checks)" or "RESULT FAIL: <labels>".
-- Before 0220 it stops: the function is not there.
create or replace function pg_temp.t220_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
create or replace function pg_temp.t220_try(p_sql text) returns text language plpgsql as $$
declare x text;
begin
  execute p_sql into x; return coalesce(x, 'null');
exception when others then return sqlerrm;
end $$;

do $$
declare
  g uuid; h uuid; so uuid; ss uuid; a uuid; fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code) values ('T220 Gym', 'T220GA') returning gym_id into g;
  insert into public.gyms(name, join_code) values ('T220 Other', 'T220GB') returning gym_id into h;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner', '9876502201', 'owner') returning staff_id into so;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Desk', '9876502202', 'staff') returning staff_id into ss;
  insert into public.gym_sessions(staff_id, key_hash) values (so, public._hash_key('t220-owner')), (ss, public._hash_key('t220-desk'));
  checks := checks + 1; fails := fails || pg_temp.t220_is('0empty', public.owner_people_in_use('t220-owner')::text, '{"ids": []}');

  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'm-app',   '{"fullName":"In The App","phone":"+919800002201"}', 1),
    (g, 'member', 'm-link',  '{"fullName":"Linked","phone":"+919800002202"}', 1),
    (g, 'member', 'm-left',  '{"fullName":"Left The App","phone":"+919800002203"}', 1),
    (g, 'member', 'm-tape',  '{"fullName":"Measured","phone":"+919800002204"}', 1),
    (g, 'member', 'm-diet',  '{"fullName":"Diet","phone":"+919800002205"}', 1),
    (g, 'member', 'm-asked', '{"fullName":"Asked For A Report","phone":"+919800002207"}', 1),
    (g, 'member', 'm-talk',  '{"fullName":"Wrote, Then Left","phone":"+919800002208"}', 1),
    (g, 'member', 'm-none',  '{"fullName":"Nobody Used","phone":"+919800002206"}', 1),
    (h, 'member', 'm-other', '{"fullName":"Other Gym","phone":"+919800002201"}', 1);
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'In The App', public._hash_key('t220-a'), '9800002201');
  insert into public.gym_members(gym_id, name, key_hash, roster_id) values (g, 'Linked', public._hash_key('t220-b'), 'm-link');
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone, left_at) values (g, 'Left The App', public._hash_key('t220-c'), '9800002203', now());
  insert into public.gym_body_measurements(gym_id, member_id, measured_on, weight_kg) values (g, 'm-tape', current_date, 70), (h, 'm-other', current_date, 70);
  insert into public.gym_report_requests(gym_id, roster_id, from_day) values (g, 'm-asked', current_date);
  insert into public.gym_talk_threads(gym_id, member_id, roster_id, kind)
    select g, member_id, 'm-talk', 'question' from public.gym_members where gym_id = g and name = 'Left The App';
  insert into public.gym_diet_plans(gym_id, title, meals, assign) values (g, 'T220', '[]', '{"memberIds":["m-diet"],"planIds":[]}');

  checks := checks + 1; fails := fails || pg_temp.t220_is('1owner', public.owner_people_in_use('t220-owner')::text, '{"ids": ["m-app", "m-asked", "m-diet", "m-link", "m-talk", "m-tape"]}');
  checks := checks + 1; fails := fails || pg_temp.t220_is('2desk', pg_temp.t220_try('select public.owner_people_in_use(''t220-desk'')::text'), 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t220_is('3nobody', pg_temp.t220_try('select public.owner_people_in_use(''t220-nobody'')::text'), 'BAD_KEY');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
