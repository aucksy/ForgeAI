-- (NOT APPLIED) - needs the owner's "release" (R-659); apply after 0058, which IS live (checked 29 Nov 2026: its
-- tables and gate_save_punches exist; 0 machines, 0 punches, 0 machine visits, so the first nightly run deletes 0 rows).
-- 0111: R-631 D7 (owner "Yes to all your views", 27 Nov 2026): door punches are kept 13 months, then deleted.
-- ADDITIVE and re-runnable. Test: supabase/tests/0111_door_punch_keep.sql (CI runs it after every migration).
--
-- Before: entry_machine_punches (0058) kept every punch for ever, and so did the visits the punches write into
-- crm_records (kind 'visit', source 'machine'). The privacy notice must say how long each thing is kept.
-- Now:
--   1. gate_save_punches (0058, same inputs and answer) refuses a punch older than 13 months and its visit, so a
--      machine that re-sends its old memory cannot bring deleted punches back.
--   2. hq_door_punch_purge(): the HQ Worker's nightly clean-up (deploy/hq/worker.js) deletes punches older than 13
--      months, and turns machine visits older than 13 months (India day) into deleted markers: no data, a new
--      version, so the desk's own copy drops them on its next sync (crm_pull sends x=true). Visits the desk typed
--      and the app's check-ins are never touched. One gym at a time: a busy gym is skipped and named (skippedGyms),
--      the others' deletes stay. It answers the counts and the age of the oldest punch left, so HQ can warn when
--      punches past 13 months are still kept (overLimit: a skipped gym, or the clean-up stopped working).
--   3. R-631 G5 code review (3 Dec 2026): a deleted marker is named "<memberId>:<day>", so it still told who came in on
--      which day. A visit marker (no data) for a day past 13 months is removed once it is 30 days old (every desk has
--      synced it away by then; a desk that comes back later and sends the visit again gets it marked again next night).
-- Undo: drop function public.hq_door_punch_purge(); then paste 0058's gate_save_punches again.

create or replace function public.gate_save_punches(p_machine uuid, p_punches jsonb, p_visits jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.entry_machines;
  g public.gyms;
  x jsonb;
  v bigint;
  vid text;
  n_p int := 0;
  n_v int := 0;
  -- 0111: the oldest punch and the oldest India day still kept.
  cut_at timestamptz := now() - interval '13 months';
  cut_day text := to_char((now() at time zone 'Asia/Kolkata') - interval '13 months', 'YYYY-MM-DD');
begin
  perform public._gate_guard();
  select * into m from public.entry_machines where machine_id = p_machine;
  if m.machine_id is null then raise exception 'NO_MACHINE'; end if;
  if jsonb_typeof(p_punches) is distinct from 'array' or jsonb_typeof(p_visits) is distinct from 'array' then
    raise exception 'BAD_INPUT';
  end if;
  if jsonb_array_length(p_punches) > 5000 or jsonb_array_length(p_visits) > 5000 then raise exception 'TOO_MANY'; end if;

  insert into public.entry_machine_punches(machine_id, gym_id, member_no, member_id, at, local_time, kind, verify, reason)
  select m.machine_id, m.gym_id, e->>'memberNo',
         case when e->>'kind' = 'unknown-member' then null else left(nullif(e->>'memberId', ''), 64) end,
         to_timestamp((e->>'at')::bigint / 1000.0), left(coalesce(e->>'localTime', ''), 19), e->>'kind',
         left(coalesce(nullif(e->>'verify', ''), 'other'), 12), left(e->>'reason', 40)
    from jsonb_array_elements(p_punches) e
   where e->>'kind' in ('visit', 'unknown-member', 'refused')
     and e->>'memberNo' ~ '^[1-9][0-9]{0,8}$'
     and e->>'at' ~ '^[0-9]{1,15}$'
     and to_timestamp((e->>'at')::bigint / 1000.0) >= cut_at
  on conflict (machine_id, member_no, at) do nothing;
  get diagnostics n_p = row_count;

  if jsonb_array_length(p_visits) = 0 then return jsonb_build_object('punches', n_p, 'visits', 0); end if;

  -- The gym's row lock (the one crm_push and member_check_in take): versions never collide.
  select * into g from public.gyms where gym_id = m.gym_id for update;
  v := coalesce(g.crm_version, 0);
  for x in select e from jsonb_array_elements(p_visits) e loop
    continue when coalesce(x->>'visitedOn', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
               or coalesce(x->>'checkedInAt', '') !~ '^[0-9]{1,15}$';
    continue when x->>'visitedOn' < cut_day;
    continue when not exists (select 1 from public.entry_machine_members k
                               where k.gym_id = m.gym_id and k.member_id = x->>'memberId');
    continue when exists (select 1 from public.crm_records r
                           where r.gym_id = m.gym_id and r.kind = 'visit' and not r.deleted
                             and r.data->>'memberId' = x->>'memberId' and r.data->>'visitedOn' = x->>'visitedOn');
    vid := (x->>'memberId') || ':' || (x->>'visitedOn');
    continue when length(vid) > 64;
    v := v + 1;
    insert into public.crm_records(gym_id, kind, id, data, version)
      values (m.gym_id, 'visit', vid,
              jsonb_build_object('id', vid, 'gymId', m.gym_id::text, 'memberId', x->>'memberId',
                                 'visitedOn', x->>'visitedOn', 'checkedInAt', (x->>'checkedInAt')::bigint,
                                 'source', 'machine', 'machineId', m.machine_id::text),
              v)
      on conflict (gym_id, kind, id) do update
        set data = excluded.data, version = excluded.version, deleted = false, updated_at = now();
    n_v := n_v + 1;
  end loop;
  if v <> coalesce(g.crm_version, 0) then update public.gyms set crm_version = v where gym_id = m.gym_id; end if;
  return jsonb_build_object('punches', n_p, 'visits', n_v);
end $$;

-- The nightly clean-up (HQ Worker, service_role only).
--   -> {ok, punches, visits, markers, gyms, skipped, skippedGyms, oldestDays, overLimit}
create or replace function public.hq_door_punch_purge()
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  cut_at timestamptz := now() - interval '13 months';
  cut_day text := to_char((now() at time zone 'Asia/Kolkata') - interval '13 months', 'YYYY-MM-DD');
  n_p int := 0; n_v int := 0; n_g int := 0; k int; gid uuid; v bigint; oldest timestamptz;
  p int; mk int; n_m int := 0; skipped uuid[] := '{}';
begin
  perform public._hq_guard();
  perform set_config('lock_timeout', '3s', true);
  -- R-630 G5 code review point 9 (29 Nov 2026): one gym at a time, each in its own block (a savepoint). A gym that is
  -- busy (its row lock not free in 3 s: a desk sync or a check-in holds it) is skipped and named; only that gym's part
  -- is undone, every other gym's delete stays, and the next night tries it again. Before, one busy gym undid the whole
  -- night, and overLimit was measured after a delete that always finished, so it could never be true.
  for gid in select e.gym_id from public.entry_machine_punches e where e.at < cut_at
             union
             select r.gym_id from public.crm_records r
              where r.kind = 'visit' and not r.deleted and r.data->>'source' = 'machine'
                and coalesce(r.data->>'visitedOn', '') < cut_day
             union
             select r.gym_id from public.crm_records r
              where r.kind = 'visit' and r.deleted and r.data = '{}'::jsonb
                and r.id ~ ':[0-9]{4}-[0-9]{2}-[0-9]{2}$' and right(r.id, 10) < cut_day
                and r.updated_at < now() - interval '30 days' loop
    begin
      -- The gym's row lock first (as crm_push and gate_save_punches): one new version per gym, never colliding.
      select coalesce(crm_version, 0) + 1 into v from public.gyms where gym_id = gid for update;
      delete from public.entry_machine_punches where gym_id = gid and at < cut_at;
      get diagnostics p = row_count;
      update public.crm_records r set deleted = true, data = '{}'::jsonb, version = v, updated_at = now()
       where r.gym_id = gid and r.kind = 'visit' and not r.deleted and r.data->>'source' = 'machine'
         and coalesce(r.data->>'visitedOn', '') < cut_day;
      get diagnostics k = row_count;
      if k > 0 then update public.gyms set crm_version = v where gym_id = gid; end if;
      -- 3. Old visit markers go once the desks have had 30 days to drop the visit (no new version: nothing to send).
      delete from public.crm_records r
       where r.gym_id = gid and r.kind = 'visit' and r.deleted and r.data = '{}'::jsonb
         and r.id ~ ':[0-9]{4}-[0-9]{2}-[0-9]{2}$' and right(r.id, 10) < cut_day
         and r.updated_at < now() - interval '30 days';
      get diagnostics mk = row_count;
      -- Counted only once the gym's part is done (a rolled-back block does not roll back these counters).
      n_p := n_p + p;
      n_v := n_v + k;
      n_m := n_m + mk;
      if p > 0 or k > 0 or mk > 0 then n_g := n_g + 1; end if;
    exception when lock_not_available then
      skipped := skipped || gid;
      raise warning 'hq_door_punch_purge: gym % was busy, skipped tonight', gid;
    end;
  end loop;
  -- Measured AFTER the clean-up: punches older than 13 months are left only when a gym was skipped (or the clean-up
  -- stopped). HQ logs overLimit as an error, so a gym skipped night after night shows, with oldestDays growing.
  select min(at) into oldest from public.entry_machine_punches;
  return jsonb_build_object('ok', true, 'punches', n_p, 'visits', n_v, 'markers', n_m, 'gyms', n_g,
    'skipped', cardinality(skipped), 'skippedGyms', to_jsonb(skipped),
    'oldestDays', case when oldest is null then null else floor(extract(epoch from now() - oldest) / 86400)::int end,
    'overLimit', coalesce(oldest < cut_at, false));
end $$;

revoke all on function public.gate_save_punches(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.gate_save_punches(uuid, jsonb, jsonb) to service_role;
revoke all on function public.hq_door_punch_purge() from public, anon, authenticated;
grant execute on function public.hq_door_punch_purge() to service_role;

notify pgrst, 'reload schema';
