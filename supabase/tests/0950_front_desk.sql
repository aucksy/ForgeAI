-- R-950 test (0147): after "not on the list" the app gets the front desk (WhatsApp, a landline to call, or nothing),
-- whether to offer "Become a member", and her proven number waits as PENDING (never linked to an old record). "Become
-- a member" hands the number to the join page by a one-use ticket (never in the address). The Gym tab learns "waiting"
-- and the desk; the desk's first plan links her and sends one "You are a member now"; D2 links by member_relink.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0147 this test fails (the functions do not exist). Fake numbers only (90009 50xxx); the secret is a test value.

create or replace function pg_temp.t950_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t950_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-r950-0123456789abcdef0123456789ab', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

do $$
declare
  g uuid; g2 uuid; g3 uuid;
  d date := (now() at time zone 'Asia/Kolkata')::date;
  ms_now bigint := (extract(epoch from now()) * 1000)::bigint;
  fails text := ''; checks int := 0;
  r jsonb; t jsonb; t2 jsonb; x jsonb; p text; i int; mid uuid; mid2 uuid; mid3 uuid;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r950-0123456789abcdef0123456789ab');
  insert into public.gyms(name, join_code, crm_version) values ('T950 Gym', 'T950GY', 1) returning gym_id into g;
  insert into public.gyms(name, join_code, crm_version) values ('T950 Landline', 'T950LL', 1) returning gym_id into g2;
  insert into public.gyms(name, join_code, crm_version) values ('T950 None', 'T950NO', 1) returning gym_id into g3;
  -- The gym details record (kind 'gym'): a WhatsApp mobile; a landline marked WhatsApp by mistake; no number.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g,  'gym', g::text,  jsonb_build_object('name', 'T950 Gym', 'phone', '+91 90009 50999', 'phoneWhatsApp', true), 1),
    (g2, 'gym', g2::text, jsonb_build_object('name', 'T950 Landline', 'phone', '022 2345 6789', 'phoneWhatsApp', true), 1),
    (g3, 'gym', g3::text, jsonb_build_object('name', 'T950 None'), 1);
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g,  'member', 't950-other', jsonb_build_object('fullName', 'Other Person', 'phone', '9000950900', 'createdAt', ms_now), 1),
    -- An OLD record of a recycled number (no plan, added 2 years ago): the 0133 rule does not link it.
    (g,  'member', 't950-old', jsonb_build_object('fullName', 'Priya Old', 'phone', '9000950005', 'createdAt', ms_now - 800::bigint * 86400000), 1),
    (g2, 'member', 't950-other2', jsonb_build_object('fullName', 'Other Person', 'phone', '9000950901', 'createdAt', ms_now), 1),
    (g3, 'member', 't950-other3', jsonb_build_object('fullName', 'Other Person', 'phone', '9000950902', 'createdAt', ms_now), 1);

  -- 1-6: not on the list -> the desk (WhatsApp mobile), joinOpen, not onList, PENDING kept, her link untouched.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Priya Sharma', public._hash_key('t950-k1')) returning member_id into mid;
  p := pg_temp.t950_proof('9000950001', rpad(md5('a1'), 32, '0'));
  checks := checks + 1; fails := fails || pg_temp.t950_is('1claim', public.member_claim_phone('t950-k1', p)->>'error', 'NOT_ON_ROSTER');
  r := public.member_not_on_list('t950-k1', p, true);
  checks := checks + 1; fails := fails || pg_temp.t950_is('2desk', (r->>'deskPhone') || '/' || (r->>'deskWhatsApp'), '+919000950999/true');
  checks := checks + 1; fails := fails || pg_temp.t950_is('3open', (r->>'joinOpen') || '/' || (r->>'onList'), 'true/false');
  checks := checks + 1; fails := fails || pg_temp.t950_is('4pending', (select phone from public.member_pending_phones where member_id = mid), '9000950001');
  checks := checks + 1; fails := fails || pg_temp.t950_is('5nolink',
    (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = mid), 'none');
  checks := checks + 1; fails := fails || pg_temp.t950_is('6preview',
    (coalesce(public.self_join_preview('T950GY')::text, '') like '%9000950999%')::text, 'false');

  -- 7-9: a landline: callable, never WhatsApp. No number saved: no desk. Under 18: nothing kept.
  insert into public.gym_members(gym_id, name, key_hash) values (g2, 'Priya', public._hash_key('t950-k2')) returning member_id into mid2;
  r := public.member_not_on_list('t950-k2', pg_temp.t950_proof('9000950002', rpad(md5('a2'), 32, '0')), false);
  checks := checks + 1; fails := fails || pg_temp.t950_is('7land', (r->>'deskPhone') || '/' || (r->>'deskWhatsApp'), '+912223456789/false');
  checks := checks + 1; fails := fails || pg_temp.t950_is('8kid', (select count(*)::text from public.member_pending_phones where member_id = mid2), '0');
  insert into public.gym_members(gym_id, name, key_hash) values (g3, 'Priya', public._hash_key('t950-k3'));
  r := public.member_not_on_list('t950-k3', pg_temp.t950_proof('9000950003', rpad(md5('a3'), 32, '0')), true);
  checks := checks + 1; fails := fails || pg_temp.t950_is('9none', coalesce(r->>'deskPhone', 'none') || '/' || (r->>'ok'), 'none/true');

  -- 10-11: the daily limit counts PROOFS: the same proof again is free; the 6th new proof in a day is limited.
  r := public.member_not_on_list('t950-k1', p, true);
  checks := checks + 1; fails := fails || pg_temp.t950_is('10same', coalesce(r->>'deskPhone', 'none'), '+919000950999');
  for i in 2..6 loop
    r := public.member_not_on_list('t950-k1', pg_temp.t950_proof('9000950001', rpad(md5('lim' || i), 32, '0')), true);
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t950_is('11limit', coalesce(r->>'deskPhone', 'none') || '/' || coalesce(r->>'deskLimited', 'null'), 'none/true');
  checks := checks + 1; fails := fails || pg_temp.t950_is('11hash',
    (select count(*)::text from public.member_desk_reveals where phone_hash = '9000950001'), '0');

  -- 12-13: a recycled number on an OLD record: not claimable, but onList, so no "Become a member" and no ticket; the
  -- pending number never links the old record, and relink finds nothing.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Priya', public._hash_key('t950-k5')) returning member_id into mid3;
  p := pg_temp.t950_proof('9000950005', rpad(md5('a5'), 32, '0'));
  r := public.member_not_on_list('t950-k5', p, true);
  checks := checks + 1; fails := fails || pg_temp.t950_is('12onlist', (r->>'onList') || '/' || (public.member_join_ticket('t950-k5', p, true, 'P', 'S')->>'error'), 'true/MEMBER');
  checks := checks + 1; fails := fails || pg_temp.t950_is('13norelink',
    (public.member_relink('t950-k5')->>'linked') || '/' || (select coalesce(checkin_phone, 'none') from public.gym_members where member_id = mid3), 'false/none');

  -- 14-20: the ticket. Under 18: none. A ticket carries no number; the page swaps it for a 'join' proof; a reload
  -- within 2 minutes gets the same answer; another gym's code: refused; only the hash is kept.
  p := pg_temp.t950_proof('9000950001', rpad(md5('a1'), 32, '0'));
  checks := checks + 1; fails := fails || pg_temp.t950_is('14adult', public.member_join_ticket('t950-k1', p, false, 'Priya', 'Sharma')->>'error', 'ADULT');
  r := public.member_join_ticket('t950-k1', p, true, 'Priya', 'Sharma');
  checks := checks + 1; fails := fails || pg_temp.t950_is('15ticket', (r->>'ok') || '/' || (r->>'ticket' ~ '^[0-9a-f]{48}$')::text || '/' || (position('9000950001' in r::text) = 0)::text, 'true/true/true');
  checks := checks + 1; fails := fails || pg_temp.t950_is('16othergym', public.self_join_ticket('T950LL', r->>'ticket')->>'error', 'BAD_TICKET');
  t := public.self_join_ticket('T950GY', r->>'ticket');
  checks := checks + 1; fails := fails || pg_temp.t950_is('17swap', (t->>'phone') || '/' || (t->>'adult') || '/' || (t->>'firstName') || ' ' || (t->>'lastName'), '9000950001/true/Priya Sharma');
  checks := checks + 1; fails := fails || pg_temp.t950_is('18proof', public._phone_proof(t->>'proof', 'join', false), '9000950001');
  t2 := public.self_join_ticket('T950GY', r->>'ticket');
  checks := checks + 1; fails := fails || pg_temp.t950_is('19reload', (t2->>'proof' = t->>'proof')::text, 'true');
  update public.join_tickets set used_at = now() - interval '5 minutes' where ticket_hash = encode(extensions.digest(r->>'ticket', 'sha256'), 'hex');
  checks := checks + 1; fails := fails || pg_temp.t950_is('20late', public.self_join_ticket('T950GY', r->>'ticket')->>'error', 'BAD_TICKET');

  -- 21: her "Joined online" request (as self_join_send leaves it) waits at the desk: the Gym tab says waiting.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'X', public._hash_key('t950-k9'));
  perform public.member_claim_phone('t950-k9', pg_temp.t950_proof('9000950009', rpad(md5('a9'), 32, '0')));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't950-enq', jsonb_build_object('name', 'Priya Sharma', 'phone', '+919000950001', 'status', 'open',
      'selfJoin', jsonb_build_object('planName', 'Monthly', 'startsOn', to_char(d + 1, 'YYYY-MM-DD'), 'pay', 'desk', 'paid', false)), 1);
  update public.gym_members set checkin_phone = '+919000950001' where member_id = mid;  -- as the Gym tab reads it
  x := public.member_membership('t950-k1');
  checks := checks + 1; fails := fails || pg_temp.t950_is('21wait', (x->>'error') || '/' || (x->'joinWaiting'->>'planName'), 'NOT_ON_ROSTER/Monthly');
  update public.gym_members set checkin_phone = null where member_id = mid;

  -- 22-25: the desk makes her a member and sells the first plan: she is linked by itself (no second WhatsApp), one
  -- "You are a member now" waits for her, and a renewal sends no second one.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't950-priya', jsonb_build_object('fullName', 'Priya Sharma', 'phone', '9000950001', 'createdAt', ms_now), 1),
    (g, 'membership', 't950-priya-m', jsonb_build_object('memberId', 't950-priya', 'planName', 'Monthly',
       'startsOn', to_char(d + 1, 'YYYY-MM-DD'), 'endsOn', to_char(d + 31, 'YYYY-MM-DD'), 'cancelled', false), 1);
  x := public.member_membership('t950-k1');
  checks := checks + 1; fails := fails || pg_temp.t950_is('22found', coalesce(x->>'ok', x->>'error') || '/' || coalesce(x->'next'->>'planName', 'null'), 'true/Monthly');
  checks := checks + 1; fails := fails || pg_temp.t950_is('23note',
    (select count(*)::text || '/' || min(line) from public.member_push_notes where member_id = mid and kind = 'joined'),
    '1/Welcome! You are a member now. Your Monthly plan starts on ' || public._note_day(d + 1) || '.');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'membership', 't950-priya-m2', jsonb_build_object('memberId', 't950-priya', 'planName', 'Quarterly',
       'startsOn', to_char(d + 32, 'YYYY-MM-DD'), 'endsOn', to_char(d + 120, 'YYYY-MM-DD'), 'cancelled', false), 1);
  checks := checks + 1; fails := fails || pg_temp.t950_is('24once',
    (select count(*)::text from public.member_push_notes where member_id = mid and kind = 'joined'), '1');
  -- No plan running today (hers starts tomorrow): the Gym tab gets the desk for "Contact the front desk".
  checks := checks + 1; fails := fails || pg_temp.t950_is('25desk', x->>'deskPhone', '+919000950999');

  -- 26: a running plan: no desk in the answer.
  update public.crm_records set data = data || jsonb_build_object('startsOn', to_char(d - 1, 'YYYY-MM-DD'))
   where gym_id = g and id = 't950-priya-m';
  checks := checks + 1; fails := fails || pg_temp.t950_is('26nodesk', coalesce(public.member_membership('t950-k1')->>'deskPhone', 'none'), 'none');

  -- 27-28: D2: a member whose record has another number; the desk adds this one; relink links her, no WhatsApp again.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't950-asha', jsonb_build_object('fullName', 'Asha Rao', 'phone', '9000950777', 'createdAt', ms_now), 1);
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha Rao', public._hash_key('t950-k6'));
  r := public.member_not_on_list('t950-k6', pg_temp.t950_proof('9000950006', rpad(md5('a6'), 32, '0')), true);
  checks := checks + 1; fails := fails || pg_temp.t950_is('27before', public.member_relink('t950-k6')->>'linked', 'false');
  update public.crm_records set data = data || jsonb_build_object('phone', '9000950006') where gym_id = g and id = 't950-asha';
  -- (two statements: a stable read in the same statement would not see the relink's write)
  r := public.member_relink('t950-k6');
  x := public.member_membership('t950-k6');
  checks := checks + 1; fails := fails || pg_temp.t950_is('28relink',
    (r->>'linked') || '/' || coalesce(x->>'memberName', x->>'error'), 'true/Asha');

  -- 29: a claimable number is not "not on the list".
  checks := checks + 1; fails := fails || pg_temp.t950_is('29claimable',
    public.member_not_on_list('t950-k6', pg_temp.t950_proof('9000950006', rpad(md5('a7'), 32, '0')), true)->>'error', 'CLAIMABLE');

  -- 30: phone parsing.
  checks := checks + 1; fails := fails || pg_temp.t950_is('30parse',
    concat_ws(',', public._desk_phone('98200 12345'), public._desk_phone('+91-98200-12345'), public._desk_phone('080-12345678'),
              coalesce(public._desk_phone('12345'), 'null'), coalesce(public._desk_phone(''), 'null')),
    '+919820012345,+919820012345,+918012345678,null,null');

  -- 31-33 (0150): a PENDING number (never her check-in number) with an open "Joined online" request: the Gym tab says
  -- waiting. Without a request it stays "Verify your membership" (NO_PHONE); an under-18 keeps nothing, so NO_PHONE.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Neha Jain', public._hash_key('t950-k10'));
  r := public.member_not_on_list('t950-k10', pg_temp.t950_proof('9000950010', rpad(md5('a10'), 32, '0')), true);
  checks := checks + 1; fails := fails || pg_temp.t950_is('31norequest', public.member_membership('t950-k10')->>'error', 'NO_PHONE');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'enquiry', 't950-enq10', jsonb_build_object('name', 'Neha Jain', 'phone', '+919000950010', 'status', 'open',
      'selfJoin', jsonb_build_object('planName', 'Quarterly', 'startsOn', to_char(d + 2, 'YYYY-MM-DD'), 'pay', 'desk', 'paid', false)), 1);
  x := public.member_membership('t950-k10');
  checks := checks + 1; fails := fails || pg_temp.t950_is('32pendingwait',
    (x->>'error') || '/' || (x->'joinWaiting'->>'planName') || '/' || (x->>'gymName'), 'NOT_ON_ROSTER/Quarterly/T950 Gym');
  r := public.member_not_on_list('t950-k10', pg_temp.t950_proof('9000950010', rpad(md5('a11'), 32, '0')), false);
  checks := checks + 1; fails := fails || pg_temp.t950_is('33kid', public.member_membership('t950-k10')->>'error', 'NO_PHONE');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
