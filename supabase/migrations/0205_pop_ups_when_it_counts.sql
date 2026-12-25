-- 0205 R-1211 (25 Dec 2026): a member's phone gets a pop-up when it counts, and the desk reads who can see its question.
-- NOT APPLIED LIVE. CI only until the owner says yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Additive and re-runnable: no table and no signature changes.
-- Apply after 0191 (it calls _fault), 0168, 0121 and 0073; 0204 comes before it. Then the panel deploy.
-- Test: supabase/tests/0205_pop_ups_when_it_counts.sql (it always ends in an error and so changes nothing).
--
-- WHAT:
--   1. A changed diet or workout plan: the pop-up goes at once. When the member had one about this plan in the 30 minutes
--      before, the change waits, and one "changed" pop-up tells all of them at the end of the 30 minutes. A new name or
--      goal alone sends none. Taken back: a pop-up that still waits is deleted. This member taken off: it does not go
--      out; put back, the member is told of the change then.
--      `created_at` of a waiting note is the time when it is due (hq_push_direct_next hands nothing out before it), so
--      0168's 10 minutes for the phone's address and the 6 hours of "too late" count from that time.
--      The 30 minutes run from `done_at` of the last note that was really sent.
--   2. A shop order: a pop-up each time it gets ready, but not twice within 2 minutes.
--   3. A workout report that waits for the member's yes: the desk's answer has `reach`: 'ok', 'none', 'shared', 'no_number'
--      or 'archived' (_report_reach). It is worked out at each read, so it becomes right by itself when the member joins.
--
-- The three trigger functions keep the _fault line of 0191 (its test goes red without it).
-- Undo: run again _push_note_diet_plan, _push_note_workout_plan (0073) and _push_note_order (0054), each with its _fault
--   line of 0191; _push_note_rosters (0073), hq_push_direct_next (0168) and _report_desk_json (0045); then drop function
--   public._report_reach(uuid, text). Before it: update public.member_push_notes set created_at = now()
--   where done_at is null and created_at > now();

set lock_timeout = '3s';

do $$ begin
  if to_regprocedure('public._fault(text,text)') is null then
    raise exception '0205 needs 0191 (public._fault) first';
  end if;
end $$;

-- ------------------------------------------------------------------ plans
-- One note per app member for an assignment (0073). A note that waits is told once for all changes in its 30 minutes.
create or replace function public._push_note_rosters(p_gym uuid, p_assign jsonb, p_before text[], p_changed boolean,
                                                     p_kind text, p_ref uuid, p_version text,
                                                     p_line_new text, p_line_changed text, p_route text) returns int
  language plpgsql security definer set search_path = public as $$
declare r text; m uuid; n int := 0; tg text; due timestamptz; was boolean;
begin
  -- 0205: a pop-up about this plan waits. Only then: a big plan would else cost up to 2,000 look-ups at each save.
  if exists (select 1 from public.member_push_notes q
              where q.gym_id = p_gym and q.kind = p_kind and q.ref_id = p_ref and q.done_at is null) then
    -- Taken off the plan: a "new" one goes; a "changed" one is closed and told when the member is put back.
    for r in select x from unnest(coalesce(p_before, '{}')) x
              where x not in (select a from public._assigned_rosters(p_gym, p_assign) a where a is not null) limit 2000 loop
      delete from public.member_push_notes q
       where q.gym_id = p_gym and q.kind = p_kind and q.ref_id = p_ref and q.done_at is null and q.tag like '%:new:%'
         and q.member_id in (select public._roster_app_members(p_gym, r));
      update public.member_push_notes q set done_at = now(), why_done = 'taken-off'
       where q.gym_id = p_gym and q.kind = p_kind and q.ref_id = p_ref and q.done_at is null
         and q.member_id in (select public._roster_app_members(p_gym, r));
    end loop;
    -- The ones that still wait say the plan's name of now.
    update public.member_push_notes q
       set line = left(case when q.tag like '%:new:%' then p_line_new else p_line_changed end, 200)
     where q.gym_id = p_gym and q.kind = p_kind and q.ref_id = p_ref and q.done_at is null;
  end if;
  for r in select x from public._assigned_rosters(p_gym, p_assign) x limit 2000 loop
    was := r = any(coalesce(p_before, '{}'));
    if was and not p_changed then continue; end if;
    for m in select * from public._roster_app_members(p_gym, r) loop
      -- 0205: one pop-up about this plan waits already: it tells this change too.
      perform 1 from public.member_push_notes q
       where q.gym_id = p_gym and q.member_id = m and q.kind = p_kind and q.ref_id = p_ref and q.done_at is null;
      if found then continue; end if;
      if not was then
        -- 0205: put back, and a change was not told when the member was taken off: it is told now, once.
        update public.member_push_notes q set why_done = 'taken-off-told'
         where q.gym_id = p_gym and q.member_id = m and q.kind = p_kind and q.ref_id = p_ref and q.why_done = 'taken-off';
        if not found then
          perform public._push_note(p_gym, m, p_kind, p_ref, format('%s:%s:new:%s', p_kind, p_ref, m), p_line_new, p_route);
          n := n + 1;
          continue;
        end if;
      end if;
      tg := format('%s:%s:%s:%s:%s', p_kind, p_ref, p_version, (extract(epoch from clock_timestamp()) * 1000)::bigint, m);
      perform public._push_note(p_gym, m, p_kind, p_ref, tg, p_line_changed, p_route);
      -- 0205: the one before went out less than 30 minutes ago: this one goes when the 30 minutes are over.
      select max(q.done_at) + interval '30 minutes' into due from public.member_push_notes q
       where q.gym_id = p_gym and q.member_id = m and q.kind = p_kind and q.ref_id = p_ref and q.why_done = 'sent';
      if due > now() then
        update public.member_push_notes q set created_at = due where q.tag = tg;
      end if;
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- A workout plan (crm_records kind 'workout_plan'): new to a member, or its routines changed.
create or replace function public._push_note_workout_plan() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  live_before boolean;
  nm text;
  h text;
  before_set text[] := '{}';
begin
  begin
    if new.kind = 'workout_plan' and not new.deleted and coalesce(new.data->>'withdrawn', 'false') <> 'true' then
      live_before := tg_op = 'UPDATE' and not old.deleted and coalesce(old.data->>'withdrawn', 'false') <> 'true';
      nm := left(regexp_replace(btrim(coalesce(new.data->>'name', '')), '\s+', ' ', 'g'), 60);
      if nm = '' then nm := 'Workout plan'; end if;
      h := left(md5(coalesce(new.data->'routines', '[]'::jsonb)::text), 12);
      if live_before then
        before_set := array(select public._assigned_rosters(new.gym_id, old.data->'assign'));
      end if;
      perform public._push_note_rosters(new.gym_id, new.data->'assign', before_set,
        live_before and h <> left(md5(coalesce(old.data->'routines', '[]'::jsonb)::text), 12),
        'workout_plan', md5(new.gym_id::text || ':workout_plan:' || new.id)::uuid, h,
        format('New workout plan from your gym: %s. Tap to see it on the Workout tab.', nm),
        format('Your gym changed your workout plan: %s. Tap to see it on the Workout tab.', nm),
        '/workout');
    elsif new.kind = 'workout_plan' then
      -- 0205: taken back: a pop-up that still waits about it goes too.
      delete from public.member_push_notes q
       where q.gym_id = new.gym_id and q.kind = 'workout_plan'
         and q.ref_id = md5(new.gym_id::text || ':workout_plan:' || new.id)::uuid and q.done_at is null;
    end if;
  exception when others then
    perform public._fault('_push_note_workout_plan', sqlstate); raise warning 'push notes for workout plan % not made: %', new.id, sqlerrm;
  end;
  return new;
end $$;

-- A diet plan: new to a member, or its meals, calories, protein or notes changed.
create or replace function public._push_note_diet_plan() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  live_before boolean;
  nm text;
  h text;
  before_set text[] := '{}';
begin
  begin
    if not new.withdrawn then
      live_before := tg_op = 'UPDATE' and not old.withdrawn;
      nm := left(regexp_replace(btrim(coalesce(new.title, '')), '\s+', ' ', 'g'), 60);
      if nm = '' then nm := 'Diet plan'; end if;
      -- 0205: a new name or goal alone is no change of what the member eats.
      h := left(md5(concat_ws('|', new.kcal, new.protein_g, new.meals::text, new.notes)), 12);
      if live_before then
        before_set := array(select public._assigned_rosters(new.gym_id, old.assign));
      end if;
      perform public._push_note_rosters(new.gym_id, new.assign, before_set,
        live_before and h <> left(md5(concat_ws('|', old.kcal, old.protein_g, old.meals::text, old.notes)), 12),
        'diet_plan', new.plan_id, h,
        format('New diet plan from your gym: %s. Tap to see your meals.', nm),
        format('Your gym changed your diet plan: %s. Tap to see your meals.', nm),
        '/shop/diet');
    else
      -- 0205: taken back: a pop-up that still waits about it goes too.
      delete from public.member_push_notes q
       where q.gym_id = new.gym_id and q.kind = 'diet_plan' and q.ref_id = new.plan_id and q.done_at is null;
    end if;
  exception when others then
    perform public._fault('_push_note_diet_plan', sqlstate); raise warning 'push notes for diet plan % not made: %', new.plan_id, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------ shop orders
-- Ready, or cancelled by the gym. (Collected: the member is at the desk; a member's own cancel: they know.)
create or replace function public._push_note_order() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.status is distinct from old.status and new.member_id is not null then
      if new.status = 'ready' then
        -- 0205: each time it gets ready, but not twice within 2 minutes. A pop-up that reached no phone does not count.
        if not exists (select 1 from public.member_push_notes q
                        where q.gym_id = new.gym_id and q.member_id = new.member_id and q.kind = 'order' and q.ref_id = new.order_id
                          and (q.done_at is null
                               or (q.created_at > now() - interval '2 minutes' and coalesce(q.why_done, '') not in ('late', 'no-phone')))) then
          perform public._push_note(new.gym_id, new.member_id, 'order', new.order_id,
            format('order:%s:ready:%s', new.order_id, (extract(epoch from clock_timestamp()) * 1000)::bigint),
            format('Your order %s is ready. Collect it at the desk.', new.order_no), '/shop/orders');
        end if;
      elsif new.status = 'cancelled' and new.cancelled_by = 'gym' then
        perform public._push_note(new.gym_id, new.member_id, 'order', new.order_id,
          format('order:%s:cancelled', new.order_id),
          format('Your gym cancelled your order %s. Ask at the desk to know why.', new.order_no), '/shop/orders');
      end if;
    end if;
  exception when others then
    perform public._fault('_push_note_order', sqlstate); raise warning 'push note for order % not made: %', new.order_id, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------ the sender (HQ key only)
create or replace function public.hq_push_direct_next(p_max int default 40)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  lim int := least(greatest(coalesce(p_max, 40), 1), 500);
  used int := 0;
  n public.member_push_notes;
  toks text[];
  gname text;
  res jsonb := '[]'::jsonb;
begin
  perform public._hq_guard();
  if random() < 0.02 then
    delete from public.member_push_notes where done_at < now() - interval '30 days';
  end if;
  for n in select * from public.member_push_notes
            where done_at is null
              and created_at <= now()   -- 0205: a note that waits for its time
            order by created_at, note_id
            limit 200
            for update skip locked loop
    if n.created_at < now() - interval '6 hours' then
      update public.member_push_notes set done_at = now(), why_done = 'late' where note_id = n.note_id;
      continue;
    end if;
    select array_agg(t.token order by t.token) into toks
      from public.member_push_tokens t
      join public.gym_members gm on gm.member_id = t.member_id
     where t.member_id = n.member_id and t.gym_id = n.gym_id and gm.left_at is null;
    if toks is null or array_length(toks, 1) is null then
      -- 0168: the phone may save its address in the next minutes (a member's first minutes); look again.
      if n.created_at > now() - interval '10 minutes' then continue; end if;
      update public.member_push_notes set done_at = now(), why_done = 'no-phone' where note_id = n.note_id;
      continue;
    end if;
    -- The first note always goes (at most 5 addresses per member); later ones only while they fit.
    if used > 0 and used + array_length(toks, 1) > lim then exit; end if;
    used := used + array_length(toks, 1);
    update public.member_push_notes set done_at = now(), why_done = 'sent' where note_id = n.note_id;
    select name into gname from public.gyms where gym_id = n.gym_id;
    res := res || jsonb_build_array(jsonb_build_object(
      'noteId', n.note_id, 'kind', n.kind, 'refId', n.ref_id, 'gymId', n.gym_id, 'gymName', coalesce(gname, ''),
      'line', n.line, 'route', n.route, 'tokens', to_jsonb(toks)));
    if used >= lim then exit; end if;
  end loop;
  return jsonb_build_object('notes', res);
end $$;

revoke all on function public.hq_push_direct_next(int) from public, anon, authenticated;
grant execute on function public.hq_push_direct_next(int) to service_role;

-- ------------------------------------------------------------------ workout reports
-- Can this list person see the question in the app? 'ok', 'none' (not found in the app), 'shared' (the number is on more
-- than one person and the app does not know which), 'no_number', 'archived' (the app's link refuses an archived member).
-- The app's own link rule (0104, 0105, 0121).
create or replace function public._report_reach(p_gym uuid, p_roster text) returns text
  language plpgsql stable security definer set search_path = public as $$
declare ph text; gone boolean; sharing int; seen boolean;
begin
  select public._norm_phone(r.data->>'phone'), coalesce(r.data->>'archived', 'false') = 'true' into ph, gone from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster and not r.deleted;
  if gone then return 'archived'; end if;
  if ph is null then return 'no_number'; end if;
  select count(*) into sharing from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
     and coalesce(r.data->>'archived', 'false') <> 'true' and public._norm_phone(r.data->>'phone') = ph;
  select exists (select 1 from public.gym_members gm
     where gm.gym_id = p_gym and gm.left_at is null and public._norm_phone(gm.checkin_phone) = ph
       and ((gm.roster_id is not null and (public._member_roster_pick(gm.member_id, p_gym, ph)).id = p_roster
             and (sharing <= 1 or gm.roster_id = p_roster))
            or (gm.roster_id is null and sharing <= 1 and gm.phone_checked_at is not null))) into seen;
  return case when seen then 'ok' when sharing > 1 then 'shared' else 'none' end;
end $$;
revoke all on function public._report_reach(uuid, text) from public, anon, authenticated;

-- The desk's view of one request (0045), and whether anybody in the app can see it while it waits.
create or replace function public._report_desk_json(p_gym uuid, r public.gym_report_requests) returns jsonb
  language sql stable security definer set search_path = public as $$
  select public._report_request_json(r) || jsonb_build_object(
    'rosterId', r.roster_id,
    'memberName', coalesce((select nullif(btrim(m.data->>'fullName'), '') from public.crm_records m
                             where m.gym_id = p_gym and m.kind = 'member' and m.id = r.roster_id), 'A member'),
    'requestedBy', r.requested_by_name,
    'workouts', f.workouts,
    'sets', f.sets,
    'firstDay', to_char(f.first_day, 'YYYY-MM-DD'),
    'lastDay', to_char(f.last_day, 'YYYY-MM-DD'),
    'reach', case when r.status = 'pending' and r.agreed_at is null then public._report_reach(p_gym, r.roster_id) end)
    from (select 1) one
    left join public.gym_report_files f on f.request_id = r.request_id and r.status = 'sent'
$$;

notify pgrst, 'reload schema';
