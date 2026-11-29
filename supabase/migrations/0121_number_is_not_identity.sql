-- 0121 R-653 A-02 (owner, 29 Nov 2026: "start fixing the most dangerous issues found ... let's start with that plan").
-- NOT APPLIED until it says so here. Re-runnable (run 0122 again after it: 0122 replaces staff_reset_pin_with_proof). Test: supabase/tests/0121_number_is_not_identity.sql.
-- Builds on 0103 / 0104 / 0105 (a proven number finds a member; the remembered list person); undoes none of them.
--
-- Seen in the audit: a phone number someone TYPED was trusted as that person.
--  - Forgot PIN reset the PIN of EVERY login with that number, in every gym. A gym could list a stranger's (or a
--    recycled) number, and one WhatsApp code then opened all of that number's logins everywhere.
--  - Sign-in with a number and PIN on logins of two gyms opened the one "seen last", not the one the person meant.
--  - The admin panel got the number a member TYPED when joining, and matched it to the gym's list (messages, shop,
--    birthday wish), so typing someone else's number made you "them".
--  - Plans, membership, pay and alerts (0103's "B list") still opened for a typed number when the FIRST NAME matched.
--
-- Fix (the whole family):
--  1. Forgot PIN: the WhatsApp code first. A number on logins of two or more BUSINESSES (branches of one business
--     count as one) gets PICK_GYM with the list (gym name, role, date made) and the proof is NOT used up; the
--     panel then calls staff_reset_pin_with_proof_gym with the picked gym. Only that business's logins are reset.
--  2. Every reset ends all open sign-ins of the reset logins, and the owners of that gym get a bell notice
--     ('pin_reset', owners only, urgent). A recycled SIM resetting a PIN therefore signs the real person out and
--     tells the owner at once.
--  3. Sign-in: number + PIN matching logins of two or more businesses gets PICK_GYM (nothing opens, no wrong try);
--     staff_sign_in_gym opens the picked one. Inside one business it works as before.
--  4. owner_app_members sends a member's number only when it is proven (WhatsApp / phone account) or the desk said
--     yes, plus the remembered list person (roster_id). A number only typed is never sent.
--  5. The B list: a typed number never opens a list person's plans, membership, pay or alerts, whatever the name.
--     Members whose list person was remembered only by a name match on a typed number are forgotten (0 live today).
-- Not here (they wait for the owner's answers, R-653 Q1-Q3): logins idle 90+ days, the web-page forms, the desk's
-- confirm words. Change number is 0122.
-- Undo: re-run 0061's staff_reset_pin_with_proof, 0048's staff_sign_in, 0008's owner_app_members and 0103/0104/0105's
-- swaps for the B list; drop staff_sign_in_gym, staff_reset_pin_with_proof_gym, _staff_pick_list.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ 0075's alert kinds + 'pin_reset' (0095 pattern)
do $$
declare c record; done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%trainer_question%' loop
    if position('''pin_reset''' in c.def) = 0 then
      execute format('alter table public.gym_alerts drop constraint %I', c.conname);
      execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                     regexp_replace(c.def, '\](\)+)\s*$', ', ''pin_reset''::text]\1'));
    end if;
    done := true;
  end loop;
  if not done then raise exception '0121: the gym_alerts kind check was not found'; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
                  and pg_get_constraintdef(oid) like '%''pin_reset''%') then
    raise exception '0121: pin_reset could not be added to the gym_alerts kind check';
  end if;
end $$;

-- ------------------------------------------------------------------ "Which gym?": one line per business
-- p_pin null: every live login of the number (Forgot PIN, after the WhatsApp code). p_pin set: only logins whose PIN
-- matches (sign-in). One entry per business: its branch seen last. Shows only gym name, role and date made.
create or replace function public._staff_pick_list(p_phone text, p_pin text) returns jsonb
  language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object('gymId', x.gym_id, 'gymName', x.name, 'role', x.role, 'madeAt', x.created_at)
                            order by x.name, x.created_at), '[]'::jsonb)
    from (select distinct on (coalesce(g.group_id, g.gym_id)) g.gym_id, g.name, s.role, g.created_at
            from public.gym_staff s
            join public.gyms g on g.gym_id = s.gym_id
            left join public.gym_staff_pins p on p.staff_id = s.staff_id
           where s.phone = p_phone and s.removed_at is null
             and (p_pin is null
                  or ((p.locked_until is null or p.locked_until <= now()) and p.pin_hash = crypt(p_pin, p.pin_hash)))
           order by coalesce(g.group_id, g.gym_id),
                    (select max(x.last_seen_at) from public.gym_sessions x where x.staff_id = s.staff_id) desc nulls last,
                    s.created_at) x
$$;
revoke all on function public._staff_pick_list(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ Forgot PIN (0061, changed as 1 and 2 above)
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

-- The picked gym's business only (the gym id comes from the PICK_GYM list).
create or replace function public.staff_reset_pin_with_proof_gym(p_proof text, p_pin text, p_gym uuid)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare b uuid; r jsonb;
begin
  select coalesce(g.group_id, g.gym_id) into b from public.gyms g where g.gym_id = p_gym;
  -- An unknown gym matches nothing (NO_PERSON; the proof stays unused).
  perform set_config('mettleup.signin_gym', coalesce(b, gen_random_uuid())::text, true);
  r := public.staff_reset_pin_with_proof(p_proof, p_pin);
  perform set_config('mettleup.signin_gym', '', true);
  return r;
end $$;
revoke all on function public.staff_reset_pin_with_proof_gym(text, text, uuid) from public;
grant execute on function public.staff_reset_pin_with_proof_gym(text, text, uuid) to anon, authenticated;

-- ------------------------------------------------------------------ swaps on the LIVE text (exact hit counts)
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0121: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

create or replace function pg_temp.def(p_name text) returns text language sql as $$
  select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = p_name
$$;

do $mig$
declare d text; fn text; nl text;
  pin_where text := E'     where s.phone = ph and s.removed_at is null\n'
                 || E'       and (p.locked_until is null or p.locked_until <= now())\n'
                 || E'       and p.pin_hash = crypt(digits, p.pin_hash)\n';
begin
  -- ---------------------------------------------------------------- 3. sign-in: "Which gym?" across businesses
  d := pg_temp.def('staff_sign_in');
  if position('mettleup.signin_gym' in d) = 0 then
    nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
    d := pg_temp.swap(d, 'sid uuid; v_via text; k text; locked_before int; pin_left int; v_until timestamptz;',
         'sid uuid; v_via text; k text; locked_before int; pin_left int; v_until timestamptz;' || nl
      || '  v_biz int; v_pick uuid := nullif(current_setting(''mettleup.signin_gym'', true), '''')::uuid;',
         1, 'sign_in declare');
    d := pg_temp.swap(d, replace(
            E'    select s.staff_id into sid\n'
         || E'      from public.gym_staff_pins p join public.gym_staff s on s.staff_id = p.staff_id\n'
         || pin_where
         || E'     order by', E'\n', nl),
         replace(
            E'    -- 0121 R-653: this number and PIN on logins of two or more BUSINESSES (branches of one count as one):\n'
         || E'    -- "Which gym?" first (staff_sign_in_gym), never the one seen last. Nothing opens, no wrong try counts.\n'
         || E'    select count(distinct coalesce(gg.group_id, gg.gym_id)) into v_biz\n'
         || E'      from public.gym_staff_pins p join public.gym_staff s on s.staff_id = p.staff_id\n'
         || E'      join public.gyms gg on gg.gym_id = s.gym_id\n'
         || pin_where
         || E'       and (v_pick is null or coalesce(gg.group_id, gg.gym_id) = v_pick);\n'
         || E'    if v_biz > 1 then\n'
         || E'      return jsonb_build_object(''error'', ''PICK_GYM'', ''gyms'', public._staff_pick_list(ph, digits));\n'
         || E'    end if;\n'
         || E'    select s.staff_id into sid\n'
         || E'      from public.gym_staff_pins p join public.gym_staff s on s.staff_id = p.staff_id\n'
         || E'      join public.gyms gg on gg.gym_id = s.gym_id\n'
         || pin_where
         || E'       and (v_pick is null or coalesce(gg.group_id, gg.gym_id) = v_pick)\n'
         || E'     order by', E'\n', nl),
         1, 'sign_in pick');
    execute d;
  end if;

  -- ---------------------------------------------------------------- 5. the B list: a typed number opens nothing
  -- A member's number counts only when proven (phone_checked_at) or when the proof or the desk remembered the list
  -- person (roster_id, 0104/0105). The first name no longer stands in for a proof.
  foreach fn in array array['_member_roster_link', 'member_gym_plans', 'member_membership'] loop
    d := pg_temp.def(fn);
    nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
    if position('m.phone_checked_at is null and m.roster_id is null then' in d) = 0 then
      d := pg_temp.swap(d,
           'if m.phone_checked_at is null and (public._first_name_key(roster.data->>''fullName'') is null' || nl ||
           '     or public._first_name_key(roster.data->>''fullName'') is distinct from public._first_name_key(m.name)) then',
           'if m.phone_checked_at is null and m.roster_id is null then',
           1, fn || ' typed');
      execute d;
    end if;
  end loop;

  d := pg_temp.def('_offer_identity');
  nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
  if position('p_m.phone_checked_at is null and p_m.roster_id is null then' in d) = 0 then
    d := pg_temp.swap(d,
         'if p_m.phone_checked_at is null and (public._first_name_key(roster.data->>''fullName'') is null' || nl ||
         '     or public._first_name_key(roster.data->>''fullName'') is distinct from public._first_name_key(p_m.name)) then',
         'if p_m.phone_checked_at is null and p_m.roster_id is null then',
         1, '_offer_identity typed');
    execute d;
  end if;

  d := pg_temp.def('member_pay_me');
  nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
  if position('(m.phone_checked_at is not null or m.roster_id is not null) then' in d) = 0 then
    d := pg_temp.swap(d,
         '(m.phone_checked_at is not null or (public._first_name_key(roster.data->>''fullName'') is not null' || nl ||
         '         and public._first_name_key(roster.data->>''fullName'') = public._first_name_key(m.name))) then',
         '(m.phone_checked_at is not null or m.roster_id is not null) then',
         1, 'member_pay_me typed');
    execute d;
  end if;

  foreach fn in array array['_roster_app_members', '_push_note_report_request'] loop
    d := pg_temp.def(fn);
    if position('(gm.phone_checked_at is not null))' in d) = 0 then
      d := pg_temp.swap(d,
           '(gm.phone_checked_at is not null or (public._first_name_key(roster.data->>''fullName'') is not null'
           || ' and public._first_name_key(gm.name) = public._first_name_key(roster.data->>''fullName'')))',
           '(gm.phone_checked_at is not null)',
           1, fn || ' typed');
      execute d;
    end if;
  end loop;
end $mig$;

-- A list person remembered only by a first-name match on a typed number is forgotten (0105's backfill could do
-- that). 0 such members live on 29 Nov 2026; the dry-run prints the count. Any approved link keeps it: a desk yes
-- given with an old owner key has decided_by = null (0048), and so has a link the member proved (0068 / 0100).
update public.gym_members gm set roster_id = null
 where gm.roster_id is not null and gm.phone_checked_at is null
   and not exists (select 1 from public.gym_phone_links l
                    where l.app_member = gm.member_id and l.status = 'approved'
                      and public._norm_phone(l.phone) = public._norm_phone(gm.checkin_phone));

-- The picked gym's business only, for sign-in (the gym id comes from the PICK_GYM list).
create or replace function public.staff_sign_in_gym(p_phone text, p_code text, p_gym uuid, p_device text default null)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare b uuid; r jsonb;
begin
  select coalesce(g.group_id, g.gym_id) into b from public.gyms g where g.gym_id = p_gym;
  perform set_config('mettleup.signin_gym', coalesce(b, gen_random_uuid())::text, true);
  r := public.staff_sign_in(p_phone, p_code, p_device);
  perform set_config('mettleup.signin_gym', '', true);
  return r;
end $$;
revoke all on function public.staff_sign_in_gym(text, text, uuid, text) from public;
grant execute on function public.staff_sign_in_gym(text, text, uuid, text) to anon, authenticated;

-- ------------------------------------------------------------------ 4. App members: never the typed number
drop function if exists public.owner_app_members(text);
create function public.owner_app_members(p_key text)
  returns table(member_id uuid, name text, phone text, joined_at timestamptz, last_seen timestamptz,
                orders bigint, spent_p bigint, roster_id text)
  language sql security definer set search_path = public as $$
  select m.member_id, m.name,
         -- 0121: only a proven number, or one the desk said yes to (roster_id); never the number typed at join.
         case when m.phone_checked_at is not null or m.roster_id is not null then m.checkin_phone end,
         m.joined_at, m.last_seen,
         count(o.order_id) filter (where o.status <> 'cancelled'),
         coalesce(sum(o.total_p) filter (where o.status = 'collected'), 0),
         m.roster_id
  from public.gym_members m
  left join public.shop_orders o on o.member_id = m.member_id
  where m.gym_id = public._owner_gym(p_key) and m.left_at is null
  group by m.member_id
  order by m.joined_at desc
$$;
revoke all on function public.owner_app_members(text) from public;
grant execute on function public.owner_app_members(text) to anon, authenticated;
