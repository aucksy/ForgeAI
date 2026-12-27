-- 0223 (visit challenges). Runs in CI after every migration; it ALWAYS ends in an error, so nothing stays:
-- "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back". The rules of a visits challenge: 0091's test.
create or replace function pg_temp.t223_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;
do $$
declare
  g uuid; s uuid; a uuid; f uuid; k uuid; r jsonb; fails text := ''; checks int := 0; ms numeric; t0 timestamptz; today date := (now() at time zone 'Asia/Kolkata')::date;
  d0 text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'); d1 text := to_char((now() at time zone 'Asia/Kolkata')::date - 1, 'YYYY-MM-DD');
  before text := to_char((now() at time zone 'Asia/Kolkata')::date - 9, 'YYYY-MM-DD');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T223 Gym', 'T223GA', 1) returning gym_id into g;
  insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Olga', '9876522301', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t223-owner'));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'p-asha', '{"fullName":"Asha Verma","phone":"+919829022301"}', 1),
    (g, 'member', 'p-dad', '{"fullName":"Ramesh Rao","phone":"+919829022302"}', 1),
    (g, 'member', 'p-kid', '{"fullName":"Kabir Rao","phone":"+919829022302"}', 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, roster_id) values (g, 'Asha Verma', '+919829022301', public._hash_key('t223-asha'), 'p-asha') returning member_id into a;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, roster_id) values (g, 'Ramesh Rao', '+919829022302', public._hash_key('t223-dad'), 'p-dad') returning member_id into f;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, roster_id) values (g, 'Kabir Rao', '+919829022302', public._hash_key('t223-kid'), 'p-kid') returning member_id into k;
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days) values (g, 'T223', 'checkins', 2, today - 5, today + 5, 0);
  -- Yesterday four ways (location, QR code, desk, door), today one way, one day before the challenge, one that the desk took back.
  insert into public.crm_records(gym_id, kind, id, data, version, deleted) values
    (g, 'visit', 'p-asha:near:' || d1, jsonb_build_object('memberId', 'p-asha', 'visitedOn', d1, 'source', 'app', 'how', 'near'), 1, false),
    (g, 'visit', 'v-qr', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d1, 'source', 'app'), 1, false),
    (g, 'visit', 'v-desk', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d1, 'source', 'desk'), 1, false),
    (g, 'visit', 'v-door', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d1, 'source', 'machine'), 1, false),
    (g, 'visit', 'v-old', jsonb_build_object('memberId', 'p-asha', 'visitedOn', before, 'source', 'desk'), 1, false),
    (g, 'visit', 'v-gone', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d0, 'source', 'desk'), 1, true),
    (g, 'visit', 'v-kid', jsonb_build_object('memberId', 'p-kid', 'visitedOn', d0, 'source', 'desk'), 1, false);

  r := public.member_board('t223-asha')->'challenge';
  checks := checks + 1; fails := fails || pg_temp.t223_is('1oneday', r->>'myValue', '1');
  checks := checks + 1; fails := fails || pg_temp.t223_is('1hit', r->>'hit', 'false');
  -- A family on one number, each known for sure (0105): the visit counts for the one who came. The old text of 0091 gave neither.
  checks := checks + 1; fails := fails || pg_temp.t223_is('2kid', public.member_board('t223-kid')->'challenge'->>'myValue', '1');
  checks := checks + 1; fails := fails || pg_temp.t223_is('2dad', public.member_board('t223-dad')->'challenge'->>'myValue', '0');
  insert into public.crm_records(gym_id, kind, id, data, version) values (g, 'visit', 'v-now', jsonb_build_object('memberId', 'p-asha', 'visitedOn', d0, 'source', 'app'), 1);
  checks := checks + 1; fails := fails || pg_temp.t223_is('3hit', public.member_board('t223-asha')->'challenge'->>'hit', 'true');
  r := public.owner_challenges('t223-owner');
  checks := checks + 1; fails := fails || pg_temp.t223_is('4says', r->>'checkins', 'true');
  checks := checks + 1; fails := fails || pg_temp.t223_is('4entrants', r->'challenges'->0->>'entrants', '2');
  checks := checks + 1; fails := fails || pg_temp.t223_is('4hitters', (select string_agg(x->>'name', ',') from jsonb_array_elements(r->'challenges'->0->'hitters') x), 'Asha Verma');

  -- One person with an old and a new phone (one number, one name): the newest counts, the old one does not. Not two prizes.
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, roster_id, joined_at) values (g, 'Asha Verma', '+919829022301', public._hash_key('t223-asha2'), 'p-asha', now() + interval '1 minute');
  checks := checks + 1; fails := fails || pg_temp.t223_is('5new', public.member_board('t223-asha2')->'challenge'->>'myValue', '2');
  checks := checks + 1; fails := fails || pg_temp.t223_is('5old', public.member_board('t223-asha')->'challenge'->>'myValue', '0');
  checks := checks + 1; fails := fails || pg_temp.t223_is('5one', jsonb_array_length(public.owner_challenges('t223-owner')->'challenges'->0->'hitters')::text, '1');

  -- A cancelled visits challenge counts nothing.
  update public.gym_challenges set cancelled_at = now() where gym_id = g;
  checks := checks + 1; fails := fails || pg_temp.t223_is('6cancelled', public.owner_challenges('t223-owner')->'challenges'->0->>'entrants', '0');
  update public.gym_challenges set cancelled_at = null where gym_id = g;

  -- A gym of 1,000 app members with 12,000 visits: one look of one member. The bound is wide: it only stops a full count.
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'member', 'b-' || i, jsonb_build_object('fullName', 'Big ' || i, 'phone', '+9198291' || to_char(i, 'FM00000')), 1 from generate_series(1, 1000) i;
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, roster_id)
    select g, 'Big ' || i, '+9198291' || to_char(i, 'FM00000'), public._hash_key('t223-big-' || i), 'b-' || i from generate_series(1, 1000) i;
  insert into public.crm_records(gym_id, kind, id, data, version)
    select g, 'visit', 'bv-' || i || '-' || k2, jsonb_build_object('memberId', 'b-' || i, 'visitedOn', to_char(today - (k2 % 6), 'YYYY-MM-DD'), 'source', 'desk'), 1
      from generate_series(1, 1000) i, generate_series(1, 12) k2;
  t0 := clock_timestamp(); r := public.member_board('t223-big-500')->'challenge'; ms := extract(milliseconds from clock_timestamp() - t0);
  checks := checks + 2; fails := fails || pg_temp.t223_is('7big', r->>'myValue', '6') || pg_temp.t223_is('7slow', (ms < 1500)::text, 'true');

  if fails = '' then raise exception 'RESULT PASS (% checks; one look in a gym of 1,000: % ms)', checks, round(ms);
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
