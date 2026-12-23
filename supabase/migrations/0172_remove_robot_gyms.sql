-- 0172 F463 task 6.2 (22 Dec 2026): a one-off tool that removes the robot-test gyms, so the nightly copy is small again.
-- REPLACED BY 0174. Do not run this file again.
-- NOT APPLIED LIVE until docs/release/live-db.json says so. SQL Editor -> paste this file -> Run. Re-runnable.
-- Applying this file deletes NOTHING. Apply after 0171. Test: supabase/tests/0172_remove_robot_gyms.sql.
--
-- WHY: about 3,000 gyms made by the phone and iPhone test robots were never marked as tests (0120), so the night job
-- never deletes them and the nightly copy does not fit in its 8 s (0170). Plan: openspec/changes/f463-backup-in-time
-- design D8.
--
-- _robot_gym_ids(): the gyms that may go, oldest first. EVERY condition must hold:
--   one of the 12 exact names the robots use; never paid or started to pay; not a demo or owner test gym; not DAB8DE or 3A9DE2; not in a
--   group; made on or after 3 Dec 2026 and over 1 hour ago; every staff phone a robot number; every member phone empty
--   or a robot number; no app account tied to it; nothing in it touched later than a day after it was made.
-- hq_remove_robot_gyms(limit, dry): dry (the default) only counts. Real: deletes at most limit (1 to 500) of them and
--   their access-log rows, all or nothing. hq_audit, hq_grants and hq_delete_requests rows stay (kept 2 years).
--
-- Each real Run in the SQL Editor (a limit set inside a function does not count there):
--   set statement_timeout = '50s'; set lock_timeout = '3s'; select public.hq_remove_robot_gyms(100, false);
-- Undo: drop function public.hq_remove_robot_gyms(int, boolean); drop function public._robot_gym_ids();
-- (a deleted gym comes back only from a nightly copy that holds it: gyms made after 18 Dec 2026 cannot come back).
set lock_timeout = '3s';

create or replace function public._robot_gym_ids()
  returns uuid[] language sql volatile security definer set search_path = public as $$
  select coalesce(array_agg(g.gym_id order by g.created_at, g.gym_id), '{}')
    from public.gyms g
   where g.name in ('QA UAT Gym', 'QA Help Gym', 'QA Push Gym', 'QA Invite Gym', 'QA Second Gym', 'QA Check-in Gym',
                    'QA Journey Gym A', 'QA Journey Gym B', 'QA Conditions Gym', 'QA Test Gym', 'QA BRAND GYM', 'QA Inbox Gym')
     and g.join_code not in ('DAB8DE', '3A9DE2')
     and g.paid_until is null
     and not g.is_demo
     and not g.owner_test_gym
     and g.group_id is null
     and g.created_at >= timestamptz '2026-12-03 00:00+00'
     and g.created_at < now() - interval '1 hour'
     and not exists (select 1 from public.mettleup_payments p where p.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_checkouts c where c.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_payment_ledger l where l.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_member_signins x where x.gym_id = g.gym_id)
     and not exists (select 1 from public.profiles p where p.gym_id = g.gym_id)
     and not exists (select 1 from public.member_summary s where s.gym_id = g.gym_id)
     and not exists (select 1 from public.gym_staff s where s.gym_id = g.gym_id
           and right(regexp_replace(s.phone, '\D', '', 'g'), 10) not in
               ('9876500001', '9876500011', '9876500021', '9876500044', '9876500586', '9876500587'))
     and not exists (select 1 from public.gym_members m where m.gym_id = g.gym_id
           and (m.last_seen > g.created_at + interval '1 day'
                or (coalesce(m.phone, '') <> '' and right(regexp_replace(m.phone, '\D', '', 'g'), 10) not like '987650%')
                or (coalesce(m.checkin_phone, '') <> '' and right(regexp_replace(m.checkin_phone, '\D', '', 'g'), 10) not like '987650%')))
     and not exists (select 1 from public.crm_records r where r.gym_id = g.gym_id
           and r.updated_at > g.created_at + interval '1 day')
     and not exists (select 1 from public.gym_access_log a where a.gym_id = g.gym_id
           and a.at > g.created_at + interval '1 day')
$$;
revoke all on function public._robot_gym_ids() from public, anon, authenticated;

create or replace function public.hq_remove_robot_gyms(p_limit int default 100, p_dry boolean default true)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  matched  uuid[];
  list     uuid[];
  kept_ids uuid[];
  first_c  text;
  last_c   text;
  n_gyms   int;
  n_log    int;
begin
  perform public._hq_guard();
  if p_limit is null or p_limit < 1 or p_limit > 500 then raise exception 'LIMIT'; end if;
  matched := public._robot_gym_ids();
  if coalesce(p_dry, true) or cardinality(matched) = 0 then
    return jsonb_build_object('matched', cardinality(matched),
      'kept', (select count(*) from public.gyms) - cardinality(matched), 'deleted', 0, 'accessLogDeleted', 0);
  end if;

  list := matched[1:p_limit];
  -- The lock stops a payment or a new person reaching a listed gym; then every rule is checked once more.
  perform 1 from public.gyms where gym_id = any(list) order by gym_id for update;
  if not list <@ public._robot_gym_ids() then raise exception 'CHANGED'; end if;

  select coalesce(array_agg(gym_id), '{}') into kept_ids from public.gyms where gym_id <> all(list);
  select join_code into first_c from public.gyms where gym_id = list[1];
  select join_code into last_c from public.gyms where gym_id = list[cardinality(list)];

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

  insert into public.hq_audit(actor, action, detail) values ('f463-robot-gyms', 'remove_robot_gyms',
    jsonb_build_object('deleted', n_gyms, 'accessLogDeleted', n_log, 'firstCode', first_c, 'lastCode', last_c));
  return jsonb_build_object('matched', cardinality(matched), 'kept', cardinality(kept_ids) + n_gyms - cardinality(matched),
    'deleted', n_gyms, 'accessLogDeleted', n_log, 'firstCode', first_c, 'lastCode', last_c);
end $$;
revoke all on function public.hq_remove_robot_gyms(int, boolean) from public, anon, authenticated;
grant execute on function public.hq_remove_robot_gyms(int, boolean) to service_role;

notify pgrst, 'reload schema';
