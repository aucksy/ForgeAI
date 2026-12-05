-- R-917 test (0133): after the gym-first join the app hands the WhatsApp proof to member_claim_phone. It links the
-- gym's list member with a running, future or recently ended plan (12 months), a pass, or a person added in the last
-- 90 days with no plan. An old record (recycled number), an archived member and a number not on the list are refused
-- with NOT_ON_ROSTER, and the proof is kept for another try.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0133 this test fails (the 13-months-ago and the old no-plan records link). Fake numbers only (90009 17xxx);
-- the secret is a test value.

create or replace function pg_temp.t917_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t917_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-r917-0123456789abcdef0123456789ab', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

-- Claim with a fresh app member at the gym; returns "ok", or the error code.
create or replace function pg_temp.t917_claim(p_gym uuid, p_label text, p_phone text) returns text
  language plpgsql as $$
declare k text := 't917-key-' || p_label; r jsonb;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, 'Tester', public._hash_key(k));
  r := public.member_claim_phone(k, pg_temp.t917_proof(p_phone, rpad(md5(p_label), 32, '0')));
  return coalesce(case when r->>'ok' = 'true' then 'ok' end, r->>'error', r::text);
end $$;

do $$
declare
  g uuid;
  d date := (now() at time zone 'Asia/Kolkata')::date;
  ms_now bigint := (extract(epoch from now()) * 1000)::bigint;
  fails text := ''; checks int := 0;
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-r917-0123456789abcdef0123456789ab');
  insert into public.gyms(name, join_code, crm_version) values ('T917 Gym', 'T917GY', 1) returning gym_id into g;

  insert into public.crm_records(gym_id, kind, id, data, version) values
    -- Linked: a running plan; a plan that ended 2 months ago; a plan that starts in 10 days; a pass; added 10 days
    -- ago with no plan; a record with no createdAt and no plan (its row was saved just now).
    (g, 'member', 't917-active', jsonb_build_object('fullName', 'Asha', 'phone', '9000917001', 'createdAt', ms_now - 400::bigint * 86400000), 1),
    (g, 'membership', 't917-active-m', jsonb_build_object('memberId', 't917-active', 'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 10, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't917-ended2', jsonb_build_object('fullName', 'Bina', 'phone', '9000917002', 'createdAt', ms_now - 400::bigint * 86400000), 1),
    (g, 'membership', 't917-ended2-m', jsonb_build_object('memberId', 't917-ended2', 'startsOn', to_char(d - 150, 'YYYY-MM-DD'), 'endsOn', to_char(d - 60, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't917-future', jsonb_build_object('fullName', 'Chetan', 'phone', '9000917003', 'createdAt', ms_now - 400::bigint * 86400000), 1),
    (g, 'membership', 't917-future-m', jsonb_build_object('memberId', 't917-future', 'startsOn', to_char(d + 10, 'YYYY-MM-DD'), 'endsOn', to_char(d + 40, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't917-pass', jsonb_build_object('fullName', 'Divya', 'phone', '9000917004', 'passCompany', 'FITPASS', 'createdAt', ms_now - 400::bigint * 86400000), 1),
    (g, 'member', 't917-new', jsonb_build_object('fullName', 'Esha', 'phone', '9000917005', 'createdAt', ms_now - 10::bigint * 86400000), 1),
    (g, 'member', 't917-nodate', jsonb_build_object('fullName', 'Farhan', 'phone', '9000917006'), 1),
    -- Refused: the last plan ended 13 months ago (a recycled number); added 200 days ago with no plan; archived with a
    -- running plan; only a cancelled plan, added 400 days ago.
    (g, 'member', 't917-ended13', jsonb_build_object('fullName', 'Gita', 'phone', '9000917011', 'createdAt', ms_now - 800::bigint * 86400000), 1),
    (g, 'membership', 't917-ended13-m', jsonb_build_object('memberId', 't917-ended13', 'startsOn', to_char((d - interval '14 months')::date, 'YYYY-MM-DD'), 'endsOn', to_char((d - interval '13 months')::date, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't917-oldnoplan', jsonb_build_object('fullName', 'Hari', 'phone', '9000917012', 'createdAt', ms_now - 200::bigint * 86400000), 1),
    (g, 'member', 't917-archived', jsonb_build_object('fullName', 'Isha', 'phone', '9000917013', 'archived', true, 'createdAt', ms_now - 10::bigint * 86400000), 1),
    (g, 'membership', 't917-archived-m', jsonb_build_object('memberId', 't917-archived', 'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 10, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't917-cancelled', jsonb_build_object('fullName', 'Jai', 'phone', '9000917014', 'createdAt', ms_now - 400::bigint * 86400000), 1),
    (g, 'membership', 't917-cancelled-m', jsonb_build_object('memberId', 't917-cancelled', 'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 10, 'YYYY-MM-DD'), 'cancelled', true), 1),
    -- A recycled number shared by an old record and a new one: the new one is linked.
    (g, 'member', 't917-shared-old', jsonb_build_object('fullName', 'Kiran', 'phone', '9000917021', 'createdAt', ms_now - 900::bigint * 86400000), 1),
    (g, 'membership', 't917-shared-old-m', jsonb_build_object('memberId', 't917-shared-old', 'startsOn', to_char(d - 800, 'YYYY-MM-DD'), 'endsOn', to_char(d - 700, 'YYYY-MM-DD'), 'cancelled', false), 1),
    (g, 'member', 't917-shared-new', jsonb_build_object('fullName', 'Lata', 'phone', '9000917021', 'createdAt', ms_now - 5::bigint * 86400000), 1);
  -- The no-createdAt record's row was saved long ago in the other case: refused.
  insert into public.crm_records(gym_id, kind, id, data, version, updated_at) values
    (g, 'member', 't917-nodate-old', jsonb_build_object('fullName', 'Mohan', 'phone', '9000917015'), 1, now() - interval '200 days');

  checks := checks + 1; fails := fails || pg_temp.t917_is('1active',   pg_temp.t917_claim(g, 'active',   '9000917001'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('2ended2',   pg_temp.t917_claim(g, 'ended2',   '9000917002'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('3future',   pg_temp.t917_claim(g, 'future',   '9000917003'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('4pass',     pg_temp.t917_claim(g, 'pass',     '9000917004'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('5new',      pg_temp.t917_claim(g, 'new',      '9000917005'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('6nodate',   pg_temp.t917_claim(g, 'nodate',   '9000917006'), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('7ended13',  pg_temp.t917_claim(g, 'ended13',  '9000917011'), 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t917_is('8oldnoplan',pg_temp.t917_claim(g, 'oldnoplan','9000917012'), 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t917_is('9archived', pg_temp.t917_claim(g, 'archived', '9000917013'), 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t917_is('10cancel',  pg_temp.t917_claim(g, 'cancelled','9000917014'), 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t917_is('11nodateold', pg_temp.t917_claim(g, 'nodateold','9000917015'), 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t917_is('12notlisted', pg_temp.t917_claim(g, 'notlisted','9000917099'), 'NOT_ON_ROSTER');
  checks := checks + 1; fails := fails || pg_temp.t917_is('13shared',  pg_temp.t917_claim(g, 'shared',   '9000917021'), 'ok');

  -- A linked member has the number saved and proven; a refused one has nothing saved.
  checks := checks + 1; fails := fails || pg_temp.t917_is('14saved',
    (select checkin_phone || '/' || (phone_checked_at is not null)::text from public.gym_members
      where key_hash = public._hash_key('t917-key-ended2')), '+919000917002/true');
  checks := checks + 1; fails := fails || pg_temp.t917_is('15notsaved',
    (select coalesce(checkin_phone, 'none') from public.gym_members where key_hash = public._hash_key('t917-key-ended13')), 'none');
  -- The refused proof is kept for another try; the linked one is used up.
  checks := checks + 1; fails := fails || pg_temp.t917_is('16kept',
    (select count(*) from public.phone_proofs_used where nonce = rpad(md5('ended13'), 32, '0'))::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t917_is('17used',
    (select count(*) from public.phone_proofs_used where nonce = rpad(md5('ended2'), 32, '0'))::text, '1');
  -- The shared number remembers the new person, never the old record.
  checks := checks + 1; fails := fails || pg_temp.t917_is('18sharedwho',
    (select coalesce(roster_id, 'none') from public.gym_members where key_hash = public._hash_key('t917-key-shared')), 't917-shared-new');
  -- The helper is not callable from the app.
  checks := checks + 1; fails := fails || pg_temp.t917_is('19helper',
    has_function_privilege('anon', 'public._claim_recent_ok(public.crm_records)', 'execute')::text, 'false');

  -- 20-23: the Gym tab. Before the claim "My membership" (member_membership) answers NO_PHONE; after a found verify
  -- the SAME app key gets the running plan, so a real member sees their plan, not "Verify your membership".
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't917-plan', jsonb_build_object('fullName', 'Neha Rao', 'phone', '9000917031', 'createdAt', ms_now - 400::bigint * 86400000), 1),
    (g, 'membership', 't917-plan-m', jsonb_build_object('memberId', 't917-plan', 'planName', 'Gold 3 months',
       'startsOn', to_char(d - 20, 'YYYY-MM-DD'), 'endsOn', to_char(d + 70, 'YYYY-MM-DD'), 'cancelled', false), 1);
  -- The app member's own name differs from the list name: a proven number needs no name match.
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'N', public._hash_key('t917-key-plan'));
  checks := checks + 1; fails := fails || pg_temp.t917_is('20before',
    public.member_membership('t917-key-plan')->>'error', 'NO_PHONE');
  checks := checks + 1; fails := fails || pg_temp.t917_is('21claim',
    (select coalesce(case when r->>'ok' = 'true' then 'ok' end, r->>'error', r::text)
       from (select public.member_claim_phone('t917-key-plan', pg_temp.t917_proof('9000917031', rpad(md5('plan'), 32, '0'))) as r) x),
    'ok');
  checks := checks + 1; fails := fails || pg_temp.t917_is('22after',
    (select coalesce(a->>'error', 'none') || '/' || coalesce(a->>'ok', 'null') || '/' || coalesce(a->'current'->>'planName', 'null')
            || '/' || coalesce(a->'current'->>'endsOn', 'null')
       from (select public.member_membership('t917-key-plan') as a) x),
    'none/true/Gold 3 months/' || to_char(d + 70, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t917_is('23name',
    public.member_membership('t917-key-plan')->>'memberName', 'Neha');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
