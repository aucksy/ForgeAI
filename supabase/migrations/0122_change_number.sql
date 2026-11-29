-- R-653 (A-02 part 2, docs/designs/R-653.md 2c-4, 2d-1, 2d-7): an owner can change a mobile number on Staff & sign-in.
-- NOT APPLIED until it says so here. Needs 0121 (it replaces 0121's staff_reset_pin_with_proof).
--
-- Why: a number on a login is the person. A gym that typed a wrong number, or a person who got a new SIM, had no way to
-- move the login, only Remove and Add again (losing the row's history). And an old number that a phone company gives
-- to someone new keeps opening the gym with Forgot PIN until the owner acts.
--
-- NEW
--   gym_staff.phone_waiting, phone_waiting_until   the owner's OWN new number, kept next to the old one for 7 days.
--   owner_change_person_phone(key, staff, phone) -> {ok, waiting, until?}
--       Only an owner (OWNER_ONLY otherwise, from _people_admin).
--       - A desk person's row: the number changes at once; their PIN is cleared, every sign-in of theirs ends and an
--         unused sign-in code is cancelled. They set a new PIN with Forgot PIN (WhatsApp code) on the new number, or
--         the owner makes them a sign-in code.
--       - His OWN row: the new number WAITS (waiting = true). The old number keeps signing in. When he does Forgot PIN
--         on the new number within 7 days, the WhatsApp code proves he holds it: the number switches on every branch,
--         and the old one is gone. A typo or WhatsApp being down therefore never locks him out. Changing it back to
--         the current number cancels the wait.
--       - ANOTHER owner's row: refused (OTHER_OWNER); that owner changes his own.
--       - A number already on this gym's list (any branch of the business for an owner): PHONE_TAKEN.
--       - The same number: SAME_PHONE (nothing to do). A bad number: BAD_PHONE. Not on the list: GONE.
-- CHANGED
--   owner_people: each row gains phoneWaiting / phoneWaitingUntil (only while the wait is open).
--   phone_code_has_account: a waiting number counts, so the Worker sends its Forgot-PIN code.
--   staff_reset_pin_with_proof (0121's, plus one step): after the proof and the PIN rule, a number waiting on a live
--       owner row becomes that row's number (unless someone else got it on that gym's list meanwhile, or the gym is
--       paused: a paused gym's list never changes). Then the reset runs as in 0121 (it ends every sign-in and posts the owner bell notice).
--   Code review 29 Nov: a paused branch is skipped when the owner sets or cancels his own new number (its list never
--   changes; before, the whole change was refused with "paused" for a gym he was not looking at). And the switch
--   never happens while the waiting number is a live login at ANOTHER business: an owner who mistyped a number
--   that belongs to someone at another gym must never hand his login to that person's Forgot PIN.

set lock_timeout = '3s';

alter table public.gym_staff add column if not exists phone_waiting text check (phone_waiting ~ '^[6-9][0-9]{9}$');
alter table public.gym_staff add column if not exists phone_waiting_until timestamptz;
create index if not exists gym_staff_by_waiting on public.gym_staff(phone_waiting)
  where phone_waiting is not null and removed_at is null;

-- ------------------------------------------------------------------ change a number
create or replace function public.owner_change_person_phone(p_key text, p_staff uuid, p_phone text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._people_admin(p_key); me public.gym_staff; st public.gym_staff;
  ph text := public._norm_phone(p_phone); ids uuid[]; until_ timestamptz := now() + interval '7 days';
begin
  if ph is null then raise exception 'BAD_PHONE'; end if;
  perform public._branch_lock(g);
  perform 1 from public.gyms where gym_id = g for update;
  me := public._staff(p_key);
  select * into st from public.gym_staff where staff_id = p_staff and gym_id = g and removed_at is null;
  if st.staff_id is null then raise exception 'GONE'; end if;

  if st.role = 'owner' then
    -- Only his own row (an old owner key has no person: no owner row is his).
    if me.staff_id is null or me.phone is distinct from st.phone then raise exception 'OTHER_OWNER'; end if;
    ids := public._pin_people(st);
    if ph = st.phone then
      -- Back to the current number: the wait (if any) is cancelled.
      if not exists (select 1 from public.gym_staff where staff_id = any(ids) and phone_waiting is not null) then
        raise exception 'SAME_PHONE';
      end if;
      update public.gym_staff s set phone_waiting = null, phone_waiting_until = null
        from public.gyms gg
       where s.staff_id = any(ids) and gg.gym_id = s.gym_id and gg.status is distinct from 'suspended';
      return jsonb_build_object('ok', true, 'waiting', false);
    end if;
    if exists (select 1 from public.gym_staff s
                where s.gym_id = any(public._branch_ids(g)) and s.removed_at is null
                  and (s.phone = ph or (s.phone_waiting = ph and s.phone_waiting_until > now() and s.phone <> st.phone))) then
      raise exception 'PHONE_TAKEN';
    end if;
    -- A paused branch's list never changes (its trigger refuses it): that branch is skipped.
    update public.gym_staff s set phone_waiting = ph, phone_waiting_until = until_
      from public.gyms gg
     where s.staff_id = any(ids) and gg.gym_id = s.gym_id and gg.status is distinct from 'suspended';
    return jsonb_build_object('ok', true, 'waiting', true, 'until', until_);
  end if;

  -- A desk person: the number changes now; the old number stops working at once.
  if ph = st.phone then raise exception 'SAME_PHONE'; end if;
  if exists (select 1 from public.gym_staff s where s.gym_id = g and s.removed_at is null
               and (s.phone = ph or (s.phone_waiting = ph and s.phone_waiting_until > now()))) then
    raise exception 'PHONE_TAKEN';
  end if;
  update public.gym_staff set phone = ph, phone_waiting = null, phone_waiting_until = null where staff_id = st.staff_id;
  delete from public.gym_staff_pins where staff_id = st.staff_id;
  update public.gym_sessions set ended_at = now() where staff_id = st.staff_id and ended_at is null;
  delete from public.gym_signin_codes where staff_id = st.staff_id and used_at is null;
  return jsonb_build_object('ok', true, 'waiting', false);
end $$;
revoke all on function public.owner_change_person_phone(text, uuid, text) from public;
grant execute on function public.owner_change_person_phone(text, uuid, text) to anon, authenticated;

-- ------------------------------------------------------------------ 0079's list, plus the waiting number
create or replace function public.owner_people(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._people_admin(p_key); me uuid := (public._staff(p_key)).staff_id;
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'staffId', s.staff_id, 'name', s.name, 'phone', s.phone, 'role', s.role,
             'createdAt', s.created_at, 'me', s.staff_id = me,
             'devices', (select count(*) from public.gym_sessions x where x.staff_id = s.staff_id and x.ended_at is null),
             'lastSeenAt', (select max(x.last_seen_at) from public.gym_sessions x where x.staff_id = s.staff_id),
             'codeUntil', (select max(c.expires_at) from public.gym_signin_codes c
                            where c.staff_id = s.staff_id and c.used_at is null and c.expires_at > now()
                              and c.wrong_tries < 10),
             'hasPin', exists (select 1 from public.gym_staff_pins p where p.staff_id = s.staff_id),
             'pinLockedUntil', (select p.locked_until from public.gym_staff_pins p
                                 where p.staff_id = s.staff_id and p.locked_until > now()),
             'job', case when s.role = 'staff' then s.job_title end,
             'phoneWaiting', case when s.phone_waiting_until > now() then s.phone_waiting end,
             'phoneWaitingUntil', case when s.phone_waiting_until > now() then s.phone_waiting_until end)
           order by (s.role = 'owner') desc, s.created_at)
      from public.gym_staff s where s.gym_id = g and s.removed_at is null), '[]'::jsonb);
end $$;
revoke all on function public.owner_people(text) from public;
grant execute on function public.owner_people(text) to anon, authenticated;

-- ------------------------------------------------------------------ 0061's check, plus a waiting number
create or replace function public.phone_code_has_account(p_phone text, p_at bigint, p_sig text) returns boolean
  language plpgsql stable security definer set search_path = public, extensions as $$
declare ph text := public._norm_phone(p_phone); now_s bigint := extract(epoch from now())::bigint;
begin
  if not exists (select 1 from public.phone_code_settings where id) then raise exception 'NOT_READY'; end if;
  if ph is null or p_at is null or abs(now_s - p_at) > 300
     or not public._phone_sig_ok('exists.' || ph || '.' || p_at, p_sig) then
    raise exception 'BAD_SIG';
  end if;
  return exists (select 1 from public.gym_staff s where s.removed_at is null
                  and (s.phone = ph or (s.phone_waiting = ph and s.phone_waiting_until > now())));
end $$;

-- ------------------------------------------------------------------ Forgot PIN: 0121's, plus the switch
create or replace function public.staff_reset_pin_with_proof(p_proof text, p_pin text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare ph text; bad text; h text; n int; at_ timestamptz := now(); v_biz int; ids uuid[]; r record;
  v_pick uuid := nullif(current_setting('mettleup.signin_gym', true), '')::uuid;
begin
  ph := public._phone_proof(p_proof, 'pin', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  perform pg_advisory_xact_lock(hashtext('signin:' || ph));
  bad := public._pin_problem(p_pin, ph);
  if bad is not null then return jsonb_build_object('error', bad); end if;
  -- 0122: the WhatsApp code proves the owner holds his waiting number: it becomes his number on every branch.
  -- Not where someone else got that number on that gym's list meanwhile, nor on a paused gym (nothing changes there).
  update public.gym_staff s set phone = ph, phone_waiting = null, phone_waiting_until = null
    from public.gyms g
   where g.gym_id = s.gym_id and g.status is distinct from 'suspended'
     and s.phone_waiting = ph and s.phone_waiting_until > at_ and s.removed_at is null
     and not exists (select 1 from public.gym_staff o where o.gym_id = s.gym_id and o.phone = ph and o.removed_at is null)
     -- Never while that number is a live login at another business (a mistyped number is someone else's).
     and not exists (select 1 from public.gym_staff o join public.gyms og on og.gym_id = o.gym_id
                      where o.phone = ph and o.removed_at is null
                        and coalesce(og.group_id, og.gym_id) is distinct from coalesce(g.group_id, g.gym_id));
  select array_agg(s.staff_id), count(distinct coalesce(g.group_id, g.gym_id)) into ids, v_biz
    from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
   where s.phone = ph and s.removed_at is null
     and (v_pick is null or coalesce(g.group_id, g.gym_id) = v_pick);
  if coalesce(v_biz, 0) = 0 then return jsonb_build_object('error', 'NO_PERSON'); end if;
  -- Two or more businesses: the person picks one first. The proof is NOT used up (an old tab loses nothing).
  if v_biz > 1 then
    return jsonb_build_object('error', 'PICK_GYM', 'gyms', public._staff_pick_list(ph, null));
  end if;
  if public._phone_proof(p_proof, 'pin', true) is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  h := crypt(p_pin, gen_salt('bf', 10));
  insert into public.gym_staff_pins(staff_id, pin_hash, set_at)
    select x, h, at_ from unnest(ids) as x
  on conflict (staff_id) do update
    set pin_hash = excluded.pin_hash, set_at = excluded.set_at, wrong_tries = 0, locked_until = null, lock_streak = 0;
  get diagnostics n = row_count;
  delete from public.gym_signin_fails where phone = ph;
  -- Every open sign-in of these logins ends, and the gym's owners are told at once.
  update public.gym_sessions set ended_at = at_ where staff_id = any(ids) and ended_at is null;
  for r in select s.staff_id, s.gym_id, s.name from public.gym_staff s where s.staff_id = any(ids) loop
    perform public._alert(r.gym_id, 'pin_reset', r.staff_id::text,
      'pin_reset:' || r.staff_id || ':' || extract(epoch from at_)::bigint, 'owner', true,
      left(btrim(r.name), 40) || '''s PIN was reset with a WhatsApp code. They are now signed out on every phone '
        || 'and computer. If you did not expect this, call them, or remove them in Staff & sign-in.',
      '/settings/people');
  end loop;
  return jsonb_build_object('ok', true, 'people', n);
end $$;
revoke all on function public.staff_reset_pin_with_proof(text, text) from public;
grant execute on function public.staff_reset_pin_with_proof(text, text) to anon, authenticated;
