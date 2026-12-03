-- R-631 D7 (No Gaps G3, owner "Yes to all your views", 27 Nov 2026): door punches and the visits they make are kept
-- 13 months, then deleted (0111). Runs in CI after every migration (scripts/ci/db_checks.sh) and can be pasted into
-- the SQL Editor. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
do $$
declare
  gid uuid; mid uuid; r jsonb; v0 bigint; v1 bigint; gid2 uuid; mid2 uuid; v2 bigint;
  now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
  old_ms bigint := floor(extract(epoch from now() - interval '14 months') * 1000)::bigint;
  today text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD');
  old_day text := to_char((now() at time zone 'Asia/Kolkata') - interval '14 months', 'YYYY-MM-DD');
  near_day text := to_char((now() at time zone 'Asia/Kolkata') - interval '12 months', 'YYYY-MM-DD');
  fails text := ''; checks int := 0; raised boolean;
begin
  insert into public.gyms(name, join_code) values ('T111 Gym', 'T111GY') returning gym_id into gid;
  insert into public.entry_machines(gym_id, serial, name) values (gid, 'T111SERIAL1', 'Front door') returning machine_id into mid;
  insert into public.entry_machine_members(gym_id, member_no, member_id) values (gid, '1001', 't111-ravi'), (gid, '1002', 't111-priya');

  -- 1. A machine that re-sends its memory: a punch older than 13 months is refused, and so is its visit.
  r := public.gate_save_punches(mid,
    jsonb_build_array(
      jsonb_build_object('memberNo', '1001', 'memberId', 't111-ravi', 'at', old_ms, 'localTime', old_day || ' 07:00:00', 'kind', 'visit'),
      jsonb_build_object('memberNo', '1001', 'memberId', 't111-ravi', 'at', now_ms, 'localTime', today || ' 07:00:00', 'kind', 'visit')),
    jsonb_build_array(
      jsonb_build_object('memberId', 't111-ravi', 'visitedOn', old_day, 'checkedInAt', old_ms),
      jsonb_build_object('memberId', 't111-ravi', 'visitedOn', today, 'checkedInAt', now_ms)));
  checks := checks + 1;
  if r <> '{"punches": 1, "visits": 1}'::jsonb then fails := fails || ' 1 saved:' || r::text; end if;
  checks := checks + 1;
  if exists (select 1 from public.entry_machine_punches where gym_id = gid and at < now() - interval '13 months') then
    fails := fails || ' 1 old punch kept';
  end if;
  checks := checks + 1;
  if exists (select 1 from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-ravi:' || old_day) then
    fails := fails || ' 1 old visit written';
  end if;

  -- 2. The nightly clean-up: punches and MACHINE visits past 13 months go; a 12-month-old punch and visit stay; a
  -- visit the desk typed is never touched. The deleted visit leaves only a marker (no data), with a new version,
  -- so the desk's own copy drops it on its next sync.
  insert into public.entry_machine_punches(machine_id, gym_id, member_no, member_id, at, local_time, kind)
    values (mid, gid, '1002', 't111-priya', now() - interval '14 months', old_day || ' 08:00:00', 'visit'),
           (mid, gid, '1002', 't111-priya', now() - interval '12 months', near_day || ' 08:00:00', 'visit');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'visit', 't111-priya:' || old_day, jsonb_build_object('id', 't111-priya:' || old_day, 'memberId', 't111-priya', 'visitedOn', old_day, 'source', 'machine'), 1),
    (gid, 'visit', 't111-priya:' || near_day, jsonb_build_object('id', 't111-priya:' || near_day, 'memberId', 't111-priya', 'visitedOn', near_day, 'source', 'machine'), 1),
    (gid, 'visit', 't111-desk:' || old_day, jsonb_build_object('id', 't111-desk:' || old_day, 'memberId', 't111-desk', 'visitedOn', old_day, 'source', 'desk'), 1);
  select crm_version into v0 from public.gyms where gym_id = gid;

  r := public.hq_door_punch_purge();
  checks := checks + 1;
  if coalesce((r->>'punches')::int, -1) < 1 or coalesce((r->>'visits')::int, -1) < 1 then fails := fails || ' 2 counts:' || r::text; end if;
  checks := checks + 1;
  if exists (select 1 from public.entry_machine_punches where gym_id = gid and at < now() - interval '13 months') then
    fails := fails || ' 2 old punch left';
  end if;
  checks := checks + 1;
  if (select count(*) from public.entry_machine_punches where gym_id = gid) <> 2 then
    fails := fails || ' 2 punches left:' || (select count(*) from public.entry_machine_punches where gym_id = gid);
  end if;
  select crm_version into v1 from public.gyms where gym_id = gid;
  checks := checks + 1;
  if (select deleted::text || '/' || data::text || '/' || (version > v0)::text from public.crm_records
       where gym_id = gid and kind = 'visit' and id = 't111-priya:' || old_day) is distinct from 'true/{}/true' then
    fails := fails || ' 2 old visit:' || coalesce((select deleted::text || '/' || data::text || '/' || version from public.crm_records
       where gym_id = gid and kind = 'visit' and id = 't111-priya:' || old_day), 'gone');
  end if;
  checks := checks + 1;
  if v1 <= v0 or v1 <> (select max(version) from public.crm_records where gym_id = gid) then
    fails := fails || ' 2 gym version:' || v0 || '->' || v1;
  end if;
  checks := checks + 1;
  if (select deleted from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-priya:' || near_day) then
    fails := fails || ' 2 near visit deleted';
  end if;
  checks := checks + 1;
  if (select deleted::text || '/' || (data->>'source') from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-desk:' || old_day)
     is distinct from 'false/desk' then
    fails := fails || ' 2 desk visit touched';
  end if;
  -- The age of the oldest punch left (for HQ), and no warning when it is inside the limit.
  checks := checks + 1;
  if coalesce((r->>'oldestDays')::int, -1) not between 300 and 400 or (r->>'overLimit')::boolean then
    fails := fails || ' 2 oldest:' || r::text;
  end if;

  -- 3. A second run finds nothing more (and does not bump the version again).
  r := public.hq_door_punch_purge();
  checks := checks + 1;
  if coalesce((r->>'punches')::int, -1) <> 0 or (select crm_version from public.gyms where gym_id = gid) <> v1 then
    fails := fails || ' 3 second run:' || r::text;
  end if;

  -- 5. R-630 G5 code review point 9: a busy gym is skipped and named, only its part is undone, the other gym's
  -- delete stays, and overLimit really fires (punches past 13 months are still kept). The test makes gym 2 "busy"
  -- with a trigger that raises the same error a 3 s lock wait raises (lock_not_available); all of it is undone at
  -- the end, like every test row.
  insert into public.gyms(name, join_code) values ('T111 Busy Gym', 'T111BY') returning gym_id into gid2;
  insert into public.entry_machines(gym_id, serial, name) values (gid2, 'T111SERIAL2', 'Side door') returning machine_id into mid2;
  insert into public.entry_machine_punches(machine_id, gym_id, member_no, member_id, at, local_time, kind)
    values (mid, gid, '1001', 't111-ravi', now() - interval '15 months', old_day || ' 09:00:00', 'visit'),
           (mid2, gid2, '2001', 't111-asha', now() - interval '15 months', old_day || ' 09:00:00', 'visit');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid2, 'visit', 't111-asha:' || old_day, jsonb_build_object('id', 't111-asha:' || old_day, 'memberId', 't111-asha', 'visitedOn', old_day, 'source', 'machine'), 1);
  select crm_version into v2 from public.gyms where gym_id = gid2;
  create function public._t111_busy() returns trigger language plpgsql as $t$
  begin
    if old.gym_id::text = current_setting('t111.busy', true) then
      raise exception 'T111 gym busy' using errcode = 'lock_not_available';
    end if;
    return old;
  end $t$;
  create trigger t111_busy before delete on public.entry_machine_punches for each row execute function public._t111_busy();
  perform set_config('t111.busy', gid2::text, true);

  r := public.hq_door_punch_purge();
  checks := checks + 1;
  if coalesce((r->>'skipped')::int, -1) <> 1 or r->'skippedGyms' is distinct from jsonb_build_array(gid2::text) then
    fails := fails || ' 5 skipped:' || r::text;
  end if;
  checks := checks + 1;
  if not coalesce((r->>'overLimit')::boolean, false) or coalesce((r->>'oldestDays')::int, -1) < 420 then
    fails := fails || ' 5 alarm did not fire:' || r::text;
  end if;
  checks := checks + 1;
  if coalesce((r->>'punches')::int, -1) <> 1
     or exists (select 1 from public.entry_machine_punches where gym_id = gid and at < now() - interval '13 months') then
    fails := fails || ' 5 other gym not cleaned:' || r::text;
  end if;
  checks := checks + 1;
  if (select count(*) from public.entry_machine_punches where gym_id = gid2) <> 1
     or coalesce((select deleted from public.crm_records where gym_id = gid2 and kind = 'visit' and id = 't111-asha:' || old_day), true)
     or (select crm_version from public.gyms where gym_id = gid2) is distinct from v2 then
    fails := fails || ' 5 busy gym half-cleaned';
  end if;

  -- 6. The next night the gym is free again: its old punch and visit go, and the alarm stops.
  perform set_config('t111.busy', '', true);
  r := public.hq_door_punch_purge();
  checks := checks + 1;
  if coalesce((r->>'skipped')::int, -1) <> 0 or coalesce((r->>'overLimit')::boolean, true)
     or coalesce((r->>'punches')::int, -1) <> 1 or coalesce((r->>'visits')::int, -1) <> 1 then
    fails := fails || ' 6 next night:' || r::text;
  end if;
  checks := checks + 1;
  if exists (select 1 from public.entry_machine_punches where gym_id = gid2)
     or not coalesce((select deleted from public.crm_records where gym_id = gid2 and kind = 'visit' and id = 't111-asha:' || old_day), false) then
    fails := fails || ' 6 busy gym still not cleaned';
  end if;

  -- 7. R-631 G5 code review (3 Dec 2026, finding 1): the deleted marker of a machine visit is named
  -- "<memberId>:<day>", so it still said "this member came in on that day" for ever. Once the desks have had 30 days
  -- to sync it away, a marker for a day past 13 months is removed too. A fresh marker stays (desks still need it), and
  -- so does an old marker for a day inside 13 months, and every live visit.
  insert into public.crm_records(gym_id, kind, id, data, version, deleted, updated_at) values
    (gid, 'visit', 't111-gone:' || old_day, '{}'::jsonb, 1, true, now() - interval '40 days'),
    (gid, 'visit', 't111-fresh:' || old_day, '{}'::jsonb, 1, true, now() - interval '2 days'),
    (gid, 'visit', 't111-near:' || near_day, '{}'::jsonb, 1, true, now() - interval '40 days');
  select crm_version into v1 from public.gyms where gym_id = gid;
  r := public.hq_door_punch_purge();
  checks := checks + 1;
  if coalesce((r->>'markers')::int, -1) <> 1
     or exists (select 1 from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-gone:' || old_day) then
    fails := fails || ' 7 old marker kept:' || r::text;
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-fresh:' || old_day)
     or not exists (select 1 from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-near:' || near_day)
     or not exists (select 1 from public.crm_records where gym_id = gid and kind = 'visit' and id = 't111-desk:' || old_day and not deleted)
     or (select crm_version from public.gyms where gym_id = gid) <> v1 then
    fails := fails || ' 7 removed too much:' || r::text;
  end if;

  -- 4. Only the HQ Worker (service_role) can run it.
  checks := checks + 1;
  if has_function_privilege('anon', 'public.hq_door_punch_purge()', 'execute')
     or has_function_privilege('authenticated', 'public.hq_door_punch_purge()', 'execute') then
    fails := fails || ' 4 callable by apps';
  end if;
  raised := false;
  begin
    set local role authenticated;
    perform public.hq_door_punch_purge();
  exception when insufficient_privilege then raised := true;
  end;
  reset role;
  checks := checks + 1;
  if not raised then fails := fails || ' 4 authenticated ran it'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
