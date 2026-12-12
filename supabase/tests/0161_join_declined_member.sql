-- R-1014 test (0161): after the desk declines a join request, the Gym tab's answer (member_membership) says
-- joinDeclined with the gym's front desk, for a linked number AND for a number that is only pending; never the reason,
-- the note or who declined. An open request still answers joinWaiting without the desk; no request: NO_PHONE as before.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0161 this test fails (pending + declined answers NO_PHONE; no desk on the declined answer). Fake numbers only
-- (90010 14xxx).

create or replace function pg_temp.t1014_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  g uuid; g2 uuid;
  m1 uuid; m2 uuid; m3 uuid; m4 uuid; m5 uuid;
  ms bigint := (extract(epoch from now()) * 1000)::bigint;
  fails text := ''; checks int := 0;
  r jsonb;
  sj jsonb := jsonb_build_object('planName', 'Monthly', 'startsOn', to_char(now(), 'YYYY-MM-DD'), 'priceP', 150000, 'totalP', 150000);
  dec jsonb := jsonb_build_object('reason', 'Not a real request', 'note', 'secret desk note', 'at', ms, 'byName', 'Desk Vikas');
begin
  insert into public.gyms(name, join_code, crm_version) values ('T1014 Gym', 'T1014G', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T1014 None', 'T1014N', 1) returning gym_id into g2;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'gym', g::text, jsonb_build_object('name', 'T1014 Gym', 'phone', '+91 90010 14999', 'phoneWhatsApp', true), 1),
    (g, 'member', 't1014-other', jsonb_build_object('fullName', 'Other Person', 'phone', '9001014900', 'createdAt', ms), 1),
    (g2, 'member', 't1014-other2', jsonb_build_object('fullName', 'Other Person', 'phone', '9001014901', 'createdAt', ms), 1);

  -- 1-6. PENDING number (the "not on the list" path), request declined: NOT_ON_ROSTER + joinDeclined + the desk.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Priya', public._hash_key('t1014-k1')) returning member_id into m1;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m1, g, '9001014001');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't1014-e1', jsonb_build_object('name', 'Priya', 'phone', '+919001014001', 'status', 'lost', 'selfJoin', sj, 'declined', dec), 1);
  r := public.member_membership('t1014-k1');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('1pending error', r->>'error', 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('2pending declined', r->'joinDeclined'->>'at', ms::text);
  checks := checks + 1; fails := fails || pg_temp.t1014_is('3pending desk', r->>'deskPhone', '+919001014999');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('4pending wa', r->>'deskWhatsApp', 'true');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('5no reason/note/name',
    (position('Not a real' in r::text) > 0 or position('secret' in r::text) > 0 or position('Vikas' in r::text) > 0)::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('6not waiting', (r ? 'joinWaiting')::text, 'false');

  -- 7-8. The desk reopens it: waiting again, and no desk on the waiting answer (unchanged).
  update public.crm_records set data = data || jsonb_build_object('status', 'open', 'declined', null), updated_at = now()
   where gym_id = g and id = 't1014-e1';
  r := public.member_membership('t1014-k1');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('7reopened waits', (r ? 'joinWaiting')::text || '/' || (r ? 'joinDeclined')::text, 'true/false');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('8waiting no desk', coalesce(r->>'deskPhone', 'none'), 'none');

  -- 9. A pending number with no request at all: NO_PHONE, as before (0150).
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha', public._hash_key('t1014-k2')) returning member_id into m2;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m2, g, '9001014002');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('9pending none', public.member_membership('t1014-k2')::text,
    jsonb_build_object('error', 'NO_PHONE', 'gymName', 'T1014 Gym')::text);

  -- 10-11. A LINKED check-in number not on the list, request declined: joinDeclined + the desk.
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (g, 'Neha', public._hash_key('t1014-k3'), '+919001014003') returning member_id into m3;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't1014-e3', jsonb_build_object('name', 'Neha', 'phone', '+919001014003', 'status', 'lost', 'selfJoin', sj, 'declined', dec), 1);
  r := public.member_membership('t1014-k3');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('10linked declined', (r->>'error') || '/' || (r ? 'joinDeclined')::text, 'NOT_ON_ROSTER/true');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('11linked desk', r->>'deskPhone', '+919001014999');

  -- 12. A gym with no number saved: declined, no desk.
  insert into public.gym_members(gym_id, name, key_hash) values (g2, 'Ravi', public._hash_key('t1014-k4')) returning member_id into m4;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m4, g2, '9001014004');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g2, 'enquiry', 't1014-e4', jsonb_build_object('name', 'Ravi', 'phone', '+919001014004', 'status', 'lost', 'selfJoin', sj, 'declined', dec), 1);
  r := public.member_membership('t1014-k4');
  checks := checks + 1; fails := fails || pg_temp.t1014_is('12no desk', (r ? 'joinDeclined')::text || '/' || coalesce(r->>'deskPhone', 'none'), 'true/none');

  -- 13. Plain "Mark lost" (no Decline) on a pending number: NO_PHONE, nothing said.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Lost', public._hash_key('t1014-k5')) returning member_id into m5;
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m5, g, '9001014005');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't1014-e5', jsonb_build_object('name', 'Lost', 'phone', '+919001014005', 'status', 'lost', 'lostReason', 'price', 'selfJoin', sj), 1);
  checks := checks + 1; fails := fails || pg_temp.t1014_is('13plain lost', public.member_membership('t1014-k5')->>'error', 'NO_PHONE');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
