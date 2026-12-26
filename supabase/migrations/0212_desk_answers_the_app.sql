-- 0212 R-1317 (26 Dec 2026): the desk's answer always reaches the member's phone.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Apply after 0147, 0167, 0189, 0191 and 0205: it stops
-- at once when one is missing.
-- Test: supabase/tests/0212_desk_answers_the_app.sql.
--
-- WHY. A person in the member app proved a number that is not on the gym's list, so the app waits for the desk.
--   1. The desk added them, and the phone stayed quiet when: no plan was sold, the plan began more than 7 days ago, the
--      plan was sold on an old record, an archived record came back, or only the number was put right without a request
--      in the app. The pop-up came only with the first plan of a record (0147) or with a number change after a request
--      (0167). The app was right when they opened it again.
--   2. The desk declined a "Become a member" request that was sent from the app: no pop-up (0167 left it out).
--
-- WHAT.
--   _r1317_let_in(gym, record, old number)  Links the app member who waits with this record's number and whom the sure
--     rule (0105) picks for it, never more than the app does by itself when it is opened (0147 member_relink), and sends
--     one pop-up. The words are the two that the app has today: "Welcome! You are a member now. ..." when a plan starts
--     now, else "... added your number to their member list. Your membership is verified."
--   _r1317_plan_came  The panel saves the person first and the plan in the next save. The second line waits 30 seconds, and
--     a plan that comes in that time turns it into the "Welcome!" line: one pop-up, the same words as before this file.
--   triggers crm_records_r1317_added and crm_records_r1317_changed  Run when the desk's save is complete (deferred to the
--     commit), so 0147 and 0167 answer first: they take the waiting number away, and nothing is left to do here.
--   _r1082_ask_closed (0167, with 0191's fault line)  Copied; added: a declined request with a join form tells the app member who sent it, with
--     the line of the app's own card and of the desk's WhatsApp message. Never the reason or the note.
--
-- SAFE. No table, column, right or old answer changes. A failure is a warning only: it never stops the desk's save. A gym
--   with nobody waiting does one small look-up for each saved member or plan.
--
-- UNDO: drop trigger crm_records_r1317_added on public.crm_records; drop trigger crm_records_r1317_changed on
--   public.crm_records; drop function public._r1317_saved(); drop function public._r1317_let_in(uuid, text, text);
--   drop function public._r1317_plan_came(uuid, text); drop function public._r1317_welcome(uuid, text);
--   then run 0167's _r1082_ask_closed again, with 0191's fault line in it.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._r1082_ask_closed()') is null or to_regprocedure('public._fault(text, text)') is null
     or to_regprocedure('public._alert_request_people(public.gym_alerts, uuid)') is null
     or not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'hq_push_direct_next'
                     and position('created_at <= now()' in p.prosrc) > 0) then
    raise exception '0212: apply 0167, 0189, 0191 and 0205 first';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the desk let somebody in
-- The "Welcome!" line of a list record whose plan starts now (0147's 7 days: the first one that does), or null: no such
-- plan, or another plan runs already, so the person is no new member.
create or replace function public._r1317_welcome(p_gym uuid, p_record text) returns text
  language plpgsql stable security definer set search_path = public as $$
declare plan text; starts date;
begin
  select nullif(left(btrim(coalesce(m.data->>'planName', '')), 60), ''), public._iso_day(m.data->>'startsOn')
    into plan, starts
    from public.crm_records m
   where m.gym_id = p_gym and m.kind = 'membership' and not m.deleted and m.data->>'memberId' = p_record
     and coalesce(m.data->>'cancelled', 'false') <> 'true'
     and public._iso_day(m.data->>'startsOn') >= public._ist_today() - 7
   order by public._iso_day(m.data->>'startsOn'), m.id limit 1;
  if starts is null or exists (
       select 1 from public.crm_records m
        where m.gym_id = p_gym and m.kind = 'membership' and not m.deleted and m.data->>'memberId' = p_record
          and coalesce(m.data->>'cancelled', 'false') <> 'true'
          and public._iso_day(m.data->>'startsOn') < public._ist_today() - 7
          and public._iso_day(m.data->>'endsOn') >= public._ist_today()) then
    return null;
  end if;
  return case when plan is null then 'Welcome! You are a member now. Open the app to see your plan.'
              else format('Welcome! You are a member now. Your %s plan starts on %s.', plan, public._note_day(starts)) end;
end $$;
revoke all on function public._r1317_welcome(uuid, text) from public, anon, authenticated;

create or replace function public._r1317_let_in(p_gym uuid, p_record text, p_old_phone text) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare
  r public.crm_records; ph text; fk text; am record; gname text; hello text; note_tag text;
  many int; named int;
  ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  -- The record as it stands at the end of the save.
  select * into r from public.crm_records
   where gym_id = p_gym and kind = 'member' and id = p_record and not deleted
     and coalesce(data->>'archived', 'false') <> 'true';
  if r.id is null then return; end if;
  ph := public._norm_phone(r.data->>'phone');
  if ph is null then return; end if;
  fk := public._first_name_key(r.data->>'fullName');
  select count(*), count(*) filter (where public._first_name_key(gm.name) = fk) into many, named
    from public.member_pending_phones pp join public.gym_members gm on gm.member_id = pp.member_id
   where pp.gym_id = p_gym and pp.phone = ph and gm.gym_id = p_gym and gm.left_at is null
     and pp.at > now() - interval '30 days';
  -- Nobody waits with this number; or several do and the name fits none of them: nobody can say who it is.
  if many = 0 or (many > 1 and named = 0) then return; end if;
  -- The claim rule (0133): an old record without a new plan lets nobody in.
  if not coalesce(public._claim_recent_ok(r), false) then return; end if;
  select coalesce(nullif(btrim(name), ''), 'Your gym') into gname from public.gyms where gym_id = p_gym;
  hello := case when p_old_phone is null then public._r1317_welcome(p_gym, r.id) end;

  for am in select gm.member_id, gm.name, gm.joined_at from public.member_pending_phones pp
              join public.gym_members gm on gm.member_id = pp.member_id
             where pp.gym_id = p_gym and pp.phone = ph and gm.gym_id = p_gym and gm.left_at is null
               and pp.at > now() - interval '30 days'
               and (named = 0 or public._first_name_key(gm.name) = fk)
             order by gm.joined_at desc, gm.member_id loop
    begin
      if public._sure_roster(p_gym, ph, am.name, true) is distinct from r.id then continue; end if;
      -- Another app member already uses this record, or checks in with its old number (0167's rule): the desk decides.
      -- Not counted: the same person's older install that went quiet (0151's rule; the link joins the two).
      if exists (select 1 from public.gym_members o
                  where o.gym_id = p_gym and o.left_at is null and o.member_id <> am.member_id
                    and (o.roster_id = r.id
                         or (p_old_phone is not null and public._norm_phone(o.checkin_phone) = p_old_phone))
                    and not (o.joined_at < am.joined_at
                             and coalesce(o.last_seen, o.joined_at) <= am.joined_at + interval '1 day'
                             and public._first_name_key(o.name) = public._first_name_key(am.name)
                             and not coalesce(r.data->'notSameAppMembers', '[]'::jsonb) ?| array[o.member_id::text, am.member_id::text]
                             and not exists (select 1 from public.gym_member_not_twins t
                                              where (t.older_id = o.member_id and t.newer_id = am.member_id)
                                                 or (t.older_id = am.member_id and t.newer_id = o.member_id)))) then
        continue;
      end if;
      perform public._r950_link(am.member_id, p_gym, ph);
      note_tag := 'let_in:' || am.member_id::text || ':' || ms;
      perform public._push_note(p_gym, am.member_id, case when hello is null then 'desk_added' else 'joined' end,
        am.member_id, note_tag,
        coalesce(hello, format('%s added your number to their member list. Your membership is verified.', gname)), '/shop');
      -- The panel saves the member first and the plan a moment later, in a save of its own. So this line waits 30 seconds
      -- (0205's sender leaves a note of the future alone), and the plan turns it into "Welcome!" (_r1317_saved).
      if hello is null and p_old_phone is null then
        update public.member_push_notes set created_at = now() + interval '30 seconds' where tag = note_tag and done_at is null;
      end if;
    exception when others then
      perform public._fault('_r1317_let_in', sqlstate); raise warning 'R-1317 let in not made: %', sqlerrm;
    end;
  end loop;
exception when others then
  perform public._fault('_r1317_let_in', sqlstate); raise warning 'R-1317 let in: %', sqlerrm;
end $$;
revoke all on function public._r1317_let_in(uuid, text, text) from public, anon, authenticated;

-- A plan was sold to somebody whom the save before let in: the line that still waits becomes "Welcome!".
create or replace function public._r1317_plan_came(p_gym uuid, p_record text) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare hello text;
begin
  hello := public._r1317_welcome(p_gym, p_record);
  if hello is null then return; end if;
  update public.member_push_notes n set kind = 'joined', line = left(hello, 200), created_at = now()
    from public.gym_members gm
   where n.gym_id = p_gym and n.done_at is null and n.kind = 'desk_added' and n.tag like 'let_in:%'
     and gm.member_id = n.member_id and gm.gym_id = p_gym and gm.left_at is null and gm.roster_id = p_record;
exception when others then
  perform public._fault('_r1317_plan_came', sqlstate); raise warning 'R-1317 plan came: %', sqlerrm;
end $$;
revoke all on function public._r1317_plan_came(uuid, text) from public, anon, authenticated;

-- One save of a member or a plan. The look-ups first, outside any exception block: an import of 1,000 members into a gym
-- where nobody waits opens no sub-transaction.
create or replace function public._r1317_saved() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
declare was text; is_now text;
begin
  if new.deleted then return null; end if;
  if new.kind = 'membership' and coalesce(new.data->>'memberId', '') <> ''
     and exists (select 1 from public.member_push_notes n
                  where n.done_at is null and n.gym_id = new.gym_id and n.kind = 'desk_added' and n.tag like 'let_in:%') then
    perform public._r1317_plan_came(new.gym_id, new.data->>'memberId');
  end if;
  if not exists (select 1 from public.member_pending_phones pp
                  where pp.gym_id = new.gym_id and pp.at > now() - interval '30 days') then
    return null;
  end if;
  if new.kind = 'membership' then
    if coalesce(new.data->>'memberId', '') <> '' then
      perform public._r1317_let_in(new.gym_id, new.data->>'memberId', null);
    end if;
    return null;
  end if;
  if tg_op = 'UPDATE' then
    was := public._norm_phone(old.data->>'phone');
    is_now := public._norm_phone(new.data->>'phone');
    if was is not distinct from is_now then was := null; end if;
  end if;
  perform public._r1317_let_in(new.gym_id, new.id, was);
  return null;
end $$;
revoke all on function public._r1317_saved() from public, anon, authenticated;

drop trigger if exists crm_records_r1317_added on public.crm_records;
create constraint trigger crm_records_r1317_added after insert on public.crm_records
  deferrable initially deferred
  for each row when (new.kind in ('member', 'membership')) execute function public._r1317_saved();

-- What can let somebody in: the number, the name (two people on one number), a pass company, an archived or removed
-- record back; a longer plan, a plan that is no longer cancelled or removed.
drop trigger if exists crm_records_r1317_changed on public.crm_records;
create constraint trigger crm_records_r1317_changed after update on public.crm_records
  deferrable initially deferred
  for each row when (
    (new.kind = 'member' and ((new.data->>'phone') is distinct from (old.data->>'phone')
                           or (new.data->>'fullName') is distinct from (old.data->>'fullName')
                           or (new.data->>'passCompany') is distinct from (old.data->>'passCompany')
                           or (new.data->>'archived') is distinct from (old.data->>'archived')
                           or new.deleted is distinct from old.deleted))
    or (new.kind = 'membership' and ((new.data->>'endsOn') is distinct from (old.data->>'endsOn')
                                  or (new.data->>'cancelled') is distinct from (old.data->>'cancelled')
                                  or new.deleted is distinct from old.deleted)))
  execute function public._r1317_saved();

-- ------------------------------------------------------------------ 2. the desk said no
-- 0167's _r1082_ask_closed, copied; added: the request with a join form. Who sent it from the app: an app member at this
-- gym who waits with this number (or has it as their own number while it is not on the list) and has the first name on
-- the form; else the member who asked the desk on the same request (0089 puts a form on an open request with the same
-- number, so the form can be of somebody else); else the only one with this number. Nobody whom the list would let in.
create or replace function public._r1082_ask_closed() returns trigger
  language plpgsql security definer set search_path = public as $$
declare am text; gname text; ph text; fname text; who uuid[]; named uuid[]; m uuid;
begin
  if new.deleted or coalesce(old.data->>'status', 'open') <> 'open' or new.data->>'status' is distinct from 'lost' then
    return null;
  end if;
  if jsonb_typeof(new.data->'declined') is distinct from 'object' then return null; end if;
  select name into gname from public.gyms where gym_id = new.gym_id;
  gname := coalesce(nullif(btrim(gname), ''), 'Your gym');
  am := new.data->'deskAsk'->>'appMember';
  if am is not null and am !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then am := null; end if;

  if jsonb_typeof(new.data->'selfJoin') = 'object' then
    ph := public._norm_phone(new.data->>'phone');
    if ph is null or public._r950_claimable(new.gym_id, ph) is not null then return null; end if;
    fname := lower(public._alert_first_name(coalesce(new.data->'selfJoin'->>'name', new.data->>'name')));
    select array_agg(x.member_id), array_agg(x.member_id) filter (where lower(public._alert_first_name(x.name)) = fname)
      into who, named
      from public.gym_members x
     where x.gym_id = new.gym_id and x.left_at is null
       and (exists (select 1 from public.member_pending_phones pp
                     where pp.member_id = x.member_id and pp.gym_id = new.gym_id and pp.phone = ph
                       and pp.at > now() - interval '30 days')
            or (public._norm_phone(x.checkin_phone) = ph and not public._r950_on_list(new.gym_id, ph)));
    if named is not null then who := named;
    elsif am is not null then who := array[am::uuid];
    elsif coalesce(cardinality(who), 0) <> 1 then return null; end if;
    foreach m in array who loop
      perform public._push_note(new.gym_id, m, 'desk_ask', m, 'desk_ask:' || new.id || ':' || m::text,
        format('%s could not accept your request. Talk to the front desk if this is a mistake.', gname), '/shop');
    end loop;
    return null;
  end if;

  if jsonb_typeof(new.data->'deskAsk') is distinct from 'object' or am is null then return null; end if;
  -- _push_note: nothing for a member who left (0054); never raises.
  perform public._push_note(new.gym_id, am::uuid, 'desk_ask', am::uuid, 'desk_ask:' || new.id,
    format('%s could not find your membership. Open the app to see what to do next.', gname), '/shop');
  return null;
exception when others then
  perform public._fault('_r1082_ask_closed', sqlstate); raise warning 'R-1082 declined note: %', sqlerrm;
  return null;
end $$;
revoke all on function public._r1082_ask_closed() from public, anon, authenticated;

notify pgrst, 'reload schema';
