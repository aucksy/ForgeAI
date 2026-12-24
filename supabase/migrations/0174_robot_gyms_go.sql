-- 0174 F467 (owner, 23 Dec 2026: "YES and YES"): fake gyms made by the test robots are hidden on HQ and clean themselves up.
-- NOT APPLIED LIVE until docs/release/live-db.json says so. SQL Editor -> paste this file -> Run. Re-runnable.
-- Applying this file deletes NOTHING at that moment; the first timed run does. Apply after 0172 (0173 is not needed).
-- Test: supabase/tests/0174_robot_gyms_go.sql.
--
-- WHY: the robots make about 160 gyms a day on the live server and never marked one (0120 needs a key nobody set). The nightly
-- copy grew past its 8 s and failed from 18 Dec (F463). Plan: openspec/changes/f467-robot-gyms-go/design.md, D1 to D4.
--
--  1. _robot_gym_ids(age): the 0172 rules, plus: no plan at all; made by a robot (a staff row or the tests' owner key); no
--     real phone number anywhere in the gym. It stays the only place that says what a robot gym is.
--  2. hq_remove_robot_gyms(limit, dry, age): never under 1 hour. The log row holds the code of every deleted gym.
--  3. pg_cron job mettleup-robot-gyms: robot gyms over 7 hours old, at most 300 a run, at 03:20, 09:20, 15:20 and 21:20 UTC.
--     The last one is 10 minutes before the nightly copy.
--  4. hq_gyms: isTest is also true for a robot gym under 14 hours old. An older one shows on HQ: the clean-up has stopped.
--
-- A new robot gym name or owner number goes into _robot_gym_ids first (scripts/ci/test_test_gym_mark.py reads them here).
--
-- Undo, in this order:
--   a. select cron.unschedule('mettleup-robot-gyms');      -- stops the deletes at once
--   b. HQ shows robot gyms again: run the hq_gyms block at the end of this file with its two texts exchanged, without
--      the "if position" line and its "end if;".
-- A real gym hidden by mistake: (a) first, then add its join code to the kept codes by a new migration. Another name for the
-- gym also takes it out of the rules at once. A deleted gym cannot be brought back; hq_audit says whether this job took it.

set lock_timeout = '3s';

-- Two versions with defaults would make a plain call ambiguous.
drop function if exists public.hq_remove_robot_gyms(int, boolean);
drop function if exists public._robot_gym_ids();

-- ------------------------------------------------------------------ 1. what a robot gym is
create or replace function public._robot_gym_ids(p_age interval default interval '1 hour')
  returns uuid[] language sql volatile security definer set search_path = public as $$
  select coalesce(array_agg(g.gym_id order by g.created_at, g.gym_id), '{}')
    from public.gyms g
   where g.name in ('QA UAT Gym', 'QA Help Gym', 'QA Push Gym', 'QA Invite Gym', 'QA Second Gym', 'QA Check-in Gym',
                    'QA Journey Gym A', 'QA Journey Gym B', 'QA Conditions Gym', 'QA Test Gym', 'QA BRAND GYM', 'QA Inbox Gym')
     and g.join_code not in ('DAB8DE', '3A9DE2')
     and g.paid_until is null
     and g.plan is null and g.billing is null
     and not g.is_demo
     and not g.owner_test_gym
     and g.group_id is null
     and g.created_at >= timestamptz '2026-12-03 00:00+00'
     and g.created_at < now() - p_age
     and (exists (select 1 from public.gym_staff s where s.gym_id = g.gym_id)
          or exists (select 1 from public.gym_owner_keys k where k.gym_id = g.gym_id))
     and not exists (select 1 from public.mettleup_payments p where p.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_checkouts c where c.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_payment_ledger l where l.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_member_signins x where x.gym_id = g.gym_id)
     and not exists (select 1 from public.profiles p where p.gym_id = g.gym_id)
     and not exists (select 1 from public.member_summary s where s.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_staff s where s.gym_id = g.gym_id
           and (right(regexp_replace(s.phone, '\D', '', 'g'), 10) not in
                  ('9876500001', '9876500011', '9876500021', '9876500044', '9876500586', '9876500587')
                or (s.phone_waiting is not null and s.phone_waiting not in
                  ('9876500001', '9876500011', '9876500021', '9876500044', '9876500586', '9876500587'))))
     -- People: only the two made-up ranges the tests use, 987650xxxx and 900000xxxx.
     and not exists (select 1 from public.gym_members m where m.gym_id = g.gym_id
           and (m.last_seen > g.created_at + interval '1 day'
                or (coalesce(m.phone, '') <> '' and right(regexp_replace(m.phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')
                or (coalesce(m.checkin_phone, '') <> '' and right(regexp_replace(m.checkin_phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')))
     and not exists (select 1 from public.crm_records r where r.gym_id = g.gym_id
           and (r.updated_at > g.created_at + interval '1 day'
                or (coalesce(r.data->>'phone', '') <> '' and right(regexp_replace(r.data->>'phone', '\D', '', 'g'), 10) !~ '^(987650|900000)')))
     and not exists (select 1 from public.member_pending_phones w where w.gym_id = g.gym_id
           and right(regexp_replace(w.phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')
     and not exists (select 1 from public.join_tickets t where t.gym_id = g.gym_id
           and right(regexp_replace(t.phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')
     and not exists (select 1 from public.gym_self_joins j where j.gym_id = g.gym_id
           and right(regexp_replace(j.phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')
     and not exists (select 1 from public.gym_phone_links n where n.gym_id = g.gym_id
           and right(regexp_replace(n.phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')
     and not exists (select 1 from public.gym_page_asks q where q.gym_id = g.gym_id
           and right(regexp_replace(q.phone, '\D', '', 'g'), 10) !~ '^(987650|900000)')
     and not exists (select 1 from public.gym_access_log a where a.gym_id = g.gym_id
           and a.at > g.created_at + interval '1 day')
$$;
revoke all on function public._robot_gym_ids(interval) from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. the tool
create or replace function public.hq_remove_robot_gyms(p_limit int default 100, p_dry boolean default true,
    p_age interval default interval '1 hour')
  returns jsonb language plpgsql volatile security definer set search_path = public set lock_timeout = '3s' as $$
declare
  matched  uuid[];
  list     uuid[];
  kept_ids uuid[];
  codes    text;
  first_c  text;
  last_c   text;
  n_gyms   int;
  n_log    int;
begin
  perform public._hq_guard();
  if p_limit is null or p_limit < 1 or p_limit > 500 then raise exception 'LIMIT'; end if;
  if p_age is null or p_age < interval '1 hour' then raise exception 'AGE'; end if;
  matched := public._robot_gym_ids(p_age);
  if coalesce(p_dry, true) or cardinality(matched) = 0 then
    return jsonb_build_object('matched', cardinality(matched),
      'kept', (select count(*) from public.gyms) - cardinality(matched), 'deleted', 0, 'accessLogDeleted', 0);
  end if;

  list := matched[1:p_limit];
  -- The lock stops a payment or a new person reaching a listed gym; then every rule is checked once more.
  perform 1 from public.gyms where gym_id = any(list) order by gym_id for update;
  if not list <@ public._robot_gym_ids(p_age) then raise exception 'CHANGED'; end if;

  select coalesce(array_agg(gym_id), '{}') into kept_ids from public.gyms where gym_id <> all(list);
  select string_agg(join_code, ',' order by array_position(list, gym_id)) into codes from public.gyms where gym_id = any(list);
  first_c := split_part(codes, ',', 1);
  last_c := split_part(codes, ',', cardinality(list));

  perform set_config('forgeai.hq', 'on', true);  -- a suspended gym's rows may go with it (0027)
  delete from public.gyms where gym_id = any(list);
  get diagnostics n_gyms = row_count;
  delete from public.gym_access_log where gym_id = any(list);
  get diagnostics n_log = row_count;
  perform set_config('forgeai.hq', 'off', true);

  -- Anything unexpected undoes the whole Run.
  if n_gyms <> cardinality(list)
     or (select count(*) from public.gyms where gym_id = any(kept_ids)) <> cardinality(kept_ids) then
    raise exception 'MISMATCH';
  end if;

  insert into public.hq_audit(actor, action, reason, detail) values ('f463-robot-gyms', 'remove_robot_gyms',
    'Deleted ' || n_gyms || case when n_gyms = 1 then ' fake gym' else ' fake gyms' end || ' made by our test robots',
    jsonb_build_object('deleted', n_gyms, 'accessLogDeleted', n_log, 'codes', codes));
  return jsonb_build_object('matched', cardinality(matched), 'kept', cardinality(kept_ids) + n_gyms - cardinality(matched),
    'deleted', n_gyms, 'accessLogDeleted', n_log, 'firstCode', first_c, 'lastCode', last_c);
end $$;
revoke all on function public.hq_remove_robot_gyms(int, boolean, interval) from public, anon, authenticated;
grant execute on function public.hq_remove_robot_gyms(int, boolean, interval) to service_role;

-- ------------------------------------------------------------------ 3. the timed job (pg_cron)
-- STRICT, as in 0125: without pg_cron nothing here is applied. A run that fails undoes itself and the next one tries again.
create extension if not exists pg_cron;
do $cron$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-robot-gyms';
  perform cron.schedule('mettleup-robot-gyms', '20 3,9,15,21 * * *',
    $job$select public.hq_remove_robot_gyms(300, false, interval '7 hours')$job$);
end $cron$;

-- ------------------------------------------------------------------ 4. HQ hides them (a swap on the LIVE text, 1 hit)
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0174: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'hq_gyms';
  if position('_robot_gym_ids' in d) = 0 then
    -- The inner select runs once for the whole list, not once per gym.
    d := pg_temp.swap(d, '''isTest'', g.is_test,',
         '''isTest'', (g.is_test or (g.created_at > now() - interval ''14 hours'' and g.gym_id = any((select public._robot_gym_ids(interval ''0''))::uuid[]))),',
         1, 'hq_gyms robot gyms');
    execute d;
  end if;
end $mig$;

notify pgrst, 'reload schema';
