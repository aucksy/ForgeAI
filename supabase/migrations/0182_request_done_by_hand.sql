-- NOT APPLIED LIVE until the owner says yes (a live server change). CI only until then.
-- 0182 R-1182: a renewal by hand at the desk answers the member's open request. Design:
-- openspec/changes/request-done-by-hand/design.md (D0 to D3). Test: supabase/tests/0182_request_done_by_hand.sql.
--
-- THE PROBLEM. A member asks in the app to renew (0044). The desk sells the plan on the member's page, and the
-- request stays open. Later somebody taps Approve: the plan is sold a second time, with a due that is not real.
--
-- WHAT CHANGES. No table and no column changes.
--  D0 _plan_answers_request: the ONE rule for "this plan answers a renewal request" (the panel has the same rule,
--     answersRequest in planRequests.ts): a gym plan, not cancelled, not imported, that starts at most 7 days before
--     the India day of the request and ends today or later. A value that is missing or cannot be read: no.
--     It is wide: it only says that the desk may answer "Yes, close the request" (D2).
--     _plan_closes_request: the narrow rule for D1 and D3, where the server closes a request BY ITSELF (planClosing in
--     planRequests.ts): it answers the request, and it is the plan that was asked for (same plan id) or it runs 15 days
--     or more (first and last day count). So a day pass never closes a request for 3 months.
--  D1 A trigger on a NEW plan row closes the member's pending renewal as approved, with the plan that was sold. The
--     triggers of 0054 (the member's note) and 0098 (the desk's bell) do the rest. THE SALE IS ALWAYS SAVED: any
--     failure in here is only a warning. The pending request is read first; an imported plan of a member with none
--     costs that one index read and stops.
--  D2 owner_decide_plan_request accepts such a plan too for a renewal, so the panel can answer "Yes, close the
--     request". Same name, same answers, a pause as before. The server must have saved the plan AFTER the request (its
--     own clock, never the desk's): a plan that was there before is no answer to it, and gives NOT_DONE as today.
--  D3 One clean-up of the renewals that were done by hand before this file. Suspended gyms are left alone. A request
--     older than 7 days closes with no note and no line in the member's app.
--
-- APPLY after 0098 and 0154, between 10:00 and 19:00 India time (members with a request of the last 7 days get a note). Run
-- this count before and after; it gives a number only. After must be 0: when it is not, a sale came in during the
-- change, so run  select public._plan_requests_clean_up();  one more time.
--   select count(*) from public.gym_plan_requests q join public.gyms g on g.gym_id = q.gym_id
--    where q.kind = 'renew' and q.status = 'pending' and g.status is distinct from 'suspended'
--      and exists (select 1 from public.crm_records x
--                   where x.gym_id = q.gym_id and x.kind = 'membership' and not x.deleted
--                     and x.data->>'memberId' = q.roster_id
--                     and coalesce(x.data->>'cancelled', 'false') <> 'true' and coalesce(x.data->>'importId', '') = ''
--                     and coalesce(nullif(x.data->>'ptSessions', ''), '0') in ('0', 'null')
--                     and public._iso_day(x.data->>'startsOn') >= (q.created_at at time zone 'Asia/Kolkata')::date - 7
--                     and public._iso_day(x.data->>'endsOn') >= public._ist_today()
--                     and (x.data->>'planId' = q.plan_id
--                          or public._iso_day(x.data->>'endsOn') - public._iso_day(x.data->>'startsOn') + 1 >= 15)
--                     and case when jsonb_typeof(x.data->'createdAt') = 'number' then (x.data->>'createdAt')::numeric end
--                         > extract(epoch from q.created_at) * 1000);
--
-- UNDO: drop trigger crm_records_plan_request_done on public.crm_records;
-- drop function public._plan_request_done_by_sale(); run owner_decide_plan_request of 0044 again; then
-- drop function public._plan_requests_clean_up();
-- drop function public._plan_request_sold(public.gym_plan_requests, text, jsonb);
-- drop function public._plan_closes_request(jsonb, timestamptz, text);
-- drop function public._plan_answers_request(jsonb, timestamptz). Closed requests stay closed.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ helpers (no grants)
-- D0. Does this plan (a membership row's data; the caller looks at `deleted`, the gym and the member) answer a renewal
-- asked at p_asked? Never an error: _iso_day (0018) gives null for a text that is not a day.
create or replace function public._plan_answers_request(p_data jsonb, p_asked timestamptz) returns boolean
  language sql stable set search_path = public as $$
  select coalesce(
    coalesce(p_data->>'cancelled', 'false') <> 'true'
    and coalesce(p_data->>'importId', '') = ''
    and coalesce(nullif(p_data->>'ptSessions', ''), '0') in ('0', 'null')
    and public._iso_day(p_data->>'startsOn') >= (p_asked at time zone 'Asia/Kolkata')::date - 7
    and public._iso_day(p_data->>'endsOn') >= public._ist_today(), false)
$$;

-- D0, narrow. May this plan close a renewal asked at p_asked for the plan p_plan with no question to the desk?
create or replace function public._plan_closes_request(p_data jsonb, p_asked timestamptz, p_plan text) returns boolean
  language sql stable set search_path = public as $$
  select coalesce(
    public._plan_answers_request(p_data, p_asked)
    and (p_data->>'planId' = p_plan
         or public._iso_day(p_data->>'endsOn') - public._iso_day(p_data->>'startsOn') + 1 >= 15), false)
$$;

-- The request with the plan that was sold written on it (nothing is saved here): its id and days and, for a renewal,
-- its plan id and name, so the member's app and the panel name what was sold.
create or replace function public._plan_request_sold(r public.gym_plan_requests, p_membership text, p_data jsonb)
  returns public.gym_plan_requests language plpgsql stable set search_path = public as $$
declare pid text := p_data->>'planId';
begin
  r.membership_id := p_membership;
  r.new_starts_on := public._iso_day(p_data->>'startsOn');
  r.new_ends_on := public._iso_day(p_data->>'endsOn');
  if r.kind = 'renew' then
    -- A plan row with no name keeps the asked name only when it is the same plan.
    r.plan_name := coalesce(nullif(left(btrim(p_data->>'planName'), 120), ''), case when pid = r.plan_id then r.plan_name end);
    if length(pid) between 1 and 64 then r.plan_id := pid; end if;
  end if;
  return r;
end $$;

-- ------------------------------------------------------------------ D1: a new plan closes the renewal
-- Locks: crm_push holds the gym's row here, and an Approve at another desk holds the request and may wait for the gym's
-- row. So a request is never waited for (skip locked): that desk's own answer closes it.
create or replace function public._plan_request_done_by_sale() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  roster text := new.data->>'memberId';
  r public.gym_plan_requests;
  s public.gym_plan_requests;
  later boolean;
begin
  if new.deleted or roster is null then return new; end if;
  select * into r from public.gym_plan_requests q
   where q.gym_id = new.gym_id and q.roster_id = roster and q.kind = 'renew' and q.status = 'pending'
     for update skip locked;
  if r.request_id is null then
    if coalesce(new.data->>'importId', '') <> '' then return new; end if;
    -- None waits: the newest approved one, when the member has not seen the answer yet (see below).
    select * into r from public.gym_plan_requests q
     where q.request_id = (select n.request_id from public.gym_plan_requests n
                            where n.gym_id = new.gym_id and n.roster_id = roster and n.kind = 'renew' and n.status = 'approved'
                            order by n.created_at desc limit 1)
       and q.status = 'approved' and q.seen_at is null
       for update skip locked;
    if r.request_id is null then return new; end if;
  end if;
  if not public._plan_closes_request(new.data, r.created_at, r.plan_id) then return new; end if;

  -- Another gym plan of hers that ends on the same day or later: this one is not her renewal.
  later := exists (select 1 from public.crm_records x
                    where x.gym_id = new.gym_id and x.kind = 'membership' and x.id <> new.id and not x.deleted
                      and x.data->>'memberId' = roster
                      and coalesce(x.data->>'cancelled', 'false') <> 'true'
                      and coalesce(nullif(x.data->>'ptSessions', ''), '0') in ('0', 'null')
                      and public._iso_day(x.data->>'endsOn') >= public._iso_day(new.data->>'endsOn'));
  s := public._plan_request_sold(r, new.id, new.data);

  if r.status = 'pending' then
    if later then return new; end if;
    update public.gym_plan_requests
       set status = 'approved', decided_at = now(),
           decided_by = (select st.staff_id from public.gym_staff st
                          where st.gym_id = new.gym_id and st.staff_id::text = new.data->>'soldBy'),
           decided_by_name = coalesce(nullif(left(btrim(new.data->>'soldByName'), 80), ''), 'Owner'),
           membership_id = s.membership_id, new_starts_on = s.new_starts_on, new_ends_on = s.new_ends_on,
           plan_id = s.plan_id, plan_name = s.plan_name
     where request_id = r.request_id;
    return new;
  end if;

  -- The answer moves to this plan when the one it names was cancelled (a wrong hand sale, sold again), or when both
  -- came in ONE save (decided_at = now() is this same transaction) and this one ends later. The status stays, so no
  -- second note goes out; a note that is still waiting to be sent gets the right day.
  if (r.decided_at = now() and not later)
     or exists (select 1 from public.crm_records x
                 where x.gym_id = new.gym_id and x.kind = 'membership' and x.id = r.membership_id
                   and (x.deleted or x.data->>'cancelled' = 'true')) then
    update public.gym_plan_requests
       set membership_id = s.membership_id, new_starts_on = s.new_starts_on, new_ends_on = s.new_ends_on,
           plan_id = s.plan_id, plan_name = s.plan_name
     where request_id = r.request_id;
    update public.member_push_notes
       set line = format('Approved: your plan is renewed till %s.', public._note_day(s.new_ends_on))
     where tag = format('plan_request:%s:approved', r.request_id) and done_at is null;
  end if;
  return new;
exception when others then
  raise warning 'R-1182 the request of a sold plan was not closed: %', sqlerrm;
  return new;
end $$;

-- ------------------------------------------------------------------ D2: the desk's answer (0044, plus the plan sold by hand)
create or replace function public.owner_decide_plan_request(p_key text, p_request uuid, p_decision text, p_membership text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  r public.gym_plan_requests;
  s public.gym_plan_requests;
  ms public.crm_records;
begin
  if p_decision is null or p_decision not in ('approved', 'declined') then raise exception 'INVALID'; end if;
  select * into r from public.gym_plan_requests where request_id = p_request and gym_id = g for update;
  if r.request_id is null then raise exception 'GONE'; end if;
  if r.status <> 'pending' then
    if r.status = p_decision then
      return public._plan_request_json(r) || jsonb_build_object('rosterId', r.roster_id, 'decidedBy', r.decided_by_name,
        'membershipId', r.membership_id);
    end if;
    raise exception 'ALREADY_DECIDED';
  end if;

  s := r;
  if p_decision = 'approved' then
    select * into ms from public.crm_records x
     where x.gym_id = g and x.kind = 'membership' and x.id = p_membership and not x.deleted
       and x.data->>'memberId' = r.roster_id
       and coalesce(x.data->>'cancelled', 'false') <> 'true'
       and case r.kind
             when 'freeze' then position(public._plan_request_mark(r.request_id) in coalesce(x.data->>'notes', '')) > 0
             else x.data->>'requestId' = r.request_id::text
                  -- 0182: or a plan sold by hand that the server saved after the request (updated_at: the server's clock).
                  or (x.updated_at > r.created_at and public._plan_answers_request(x.data, r.created_at))
           end;
    if ms.id is null then raise exception 'NOT_DONE'; end if;
    s := public._plan_request_sold(r, ms.id, ms.data);
  end if;

  update public.gym_plan_requests
     set status = p_decision, decided_at = now(), decided_by = st.staff_id,
         decided_by_name = coalesce(st.name, 'Owner'),
         membership_id = s.membership_id,
         new_starts_on = s.new_starts_on,
         new_ends_on = s.new_ends_on,
         plan_id = s.plan_id,
         plan_name = s.plan_name
   where request_id = r.request_id
   returning * into r;
  return public._plan_request_json(r) || jsonb_build_object('rosterId', r.roster_id, 'decidedBy', r.decided_by_name,
    'membershipId', r.membership_id);
end $$;

-- ------------------------------------------------------------------ D3: the renewals that were done by hand before today
-- Closes each one with the plan that was sold after it and ends last. How many it closed. One request that fails is a
-- warning and stays open; the others go on.
create or replace function public._plan_requests_clean_up() returns int
  language plpgsql security definer set search_path = public as $$
declare
  r public.gym_plan_requests;
  s public.gym_plan_requests;
  ms public.crm_records;
  old boolean;
  n int := 0;
begin
  for r in select q.* from public.gym_plan_requests q join public.gyms g on g.gym_id = q.gym_id
            where q.kind = 'renew' and q.status = 'pending' and g.status is distinct from 'suspended'
            order by q.created_at, q.request_id
              for update of q skip locked loop
    begin
      select x.* into ms from public.crm_records x
       where x.gym_id = r.gym_id and x.kind = 'membership' and not x.deleted and x.data->>'memberId' = r.roster_id
         and public._plan_closes_request(x.data, r.created_at, r.plan_id)
         and case when jsonb_typeof(x.data->'createdAt') = 'number' then (x.data->>'createdAt')::numeric end
             > extract(epoch from r.created_at) * 1000
       order by public._iso_day(x.data->>'endsOn') desc, x.id limit 1;
      if ms.id is null then continue; end if;
      s := public._plan_request_sold(r, ms.id, ms.data);
      old := r.created_at < now() - interval '7 days';
      update public.gym_plan_requests
         set status = 'approved',
             -- An old one: the time of the sale (never later than now: a desk's clock can be wrong), and seen already.
             decided_at = case when old then to_timestamp(least((ms.data->>'createdAt')::numeric,
                                                                extract(epoch from now()) * 1000) / 1000) else now() end,
             seen_at = case when old then now() end,
             decided_by = (select st.staff_id from public.gym_staff st
                            where st.gym_id = r.gym_id and st.staff_id::text = ms.data->>'soldBy'),
             decided_by_name = coalesce(nullif(left(btrim(ms.data->>'soldByName'), 80), ''), 'Owner'),
             membership_id = s.membership_id, new_starts_on = s.new_starts_on, new_ends_on = s.new_ends_on,
             plan_id = s.plan_id, plan_name = s.plan_name
       where request_id = r.request_id;
      -- The trigger of 0054 has just written the note: for an old request it goes before anybody can send it.
      if old then
        delete from public.member_push_notes
         where tag = format('plan_request:%s:approved', r.request_id) and done_at is null;
      end if;
      n := n + 1;
    exception when others then
      raise warning 'R-1182 the request % was not cleaned up: %', r.request_id, sqlerrm;
    end;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ grants
revoke all on function public._plan_answers_request(jsonb, timestamptz)                       from public, anon, authenticated;
revoke all on function public._plan_closes_request(jsonb, timestamptz, text)                  from public, anon, authenticated;
revoke all on function public._plan_request_sold(public.gym_plan_requests, text, jsonb)       from public, anon, authenticated;
revoke all on function public._plan_request_done_by_sale()                                    from public, anon, authenticated;
revoke all on function public._plan_requests_clean_up()                                       from public, anon, authenticated;
revoke all on function public.owner_decide_plan_request(text, uuid, text, text)               from public;
grant execute on function public.owner_decide_plan_request(text, uuid, text, text)            to anon, authenticated;

-- ------------------------------------------------------------------ run the clean-up once, then switch the trigger on
-- In this order on purpose: the trigger locks crm_records until this file is saved, and the clean-up's notes need the
-- gyms' rows, which a sale holds while it waits for crm_records. The other order could stop a sale at a desk.
do $$ begin
  raise notice 'R-1182: % open renewals were done by hand and are closed now', public._plan_requests_clean_up();
end $$;

drop trigger if exists crm_records_plan_request_done on public.crm_records;
create trigger crm_records_plan_request_done after insert on public.crm_records
  for each row when (new.kind = 'membership') execute function public._plan_request_done_by_sale();

notify pgrst, 'reload schema';
