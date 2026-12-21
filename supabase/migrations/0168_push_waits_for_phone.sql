-- 0168: a member's first push waits for the phone's address (R-1082 1b, notes R1103 #14; owner yes "Yes",
-- 19 Dec 2026, to the main chat's question "Change the live database so a member's first alerts are not lost? ...
-- A. Yes (my pick). The server keeps the alert and tries again for a few minutes, until the phone's address is saved.")
--
-- Why: on 19 Dec 2026 the desk added a member who had asked from the app. The server queued "you are on the list"
-- at 09:03:33 IST; the sender (every minute) found no push address and closed it as 'no-phone' at 09:03:59. The
-- phone saved its address at 09:04:45, 46 seconds later, so the member never heard. A member's first minutes
-- (joining, verifying, being added at the desk) are exactly when the address is not saved yet.
--
-- What changes: ONLY public.hq_push_direct_next, the one sender of every member note (public.member_push_notes:
-- orders, plan and report requests, the desk's answers, messages, trainer plans, measurements, challenges, fee
-- requests, the desk request answer). A note whose member has no push address yet stays open for up to 10 minutes
-- after it was made; the sender looks again each minute and sends it as soon as an address is saved. After
-- 10 minutes with no address it is closed as 'no-phone', as before. Everything else is the 0054 body unchanged.
-- Gym-wide broadcasts (public.push_jobs) are not member notes: they go to the addresses saved at send time.
--
-- Additive and re-runnable: one create or replace, the same grants. Undo: run the 0054 body of
-- public.hq_push_direct_next again (supabase/migrations/0054_member_alerts.sql).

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
