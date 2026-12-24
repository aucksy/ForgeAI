-- 0193 (R-1188): sign-in to the gym panel, known devices. NOT APPLIED until the owner's yes. Safe to run twice.
-- Needs 0123, 0136, 0156, 0178, 0179, 0188 and 0192. Do not run 0010, 0018, 0030, 0031, 0034, 0097, 0121, 0122, 0123, 0156, 0179, 0188 or 0192 again after this file: they bring older
-- functions back (if one was run, run this file again). Test: supabase/tests/0193_known_devices.sql.
--
-- WHAT IT DOES
--  A. KNOWN DEVICES. After a sign-in the panel's browser gets a random mark (gym_known_browsers holds only its hash, with
--     the gym, the person and the time). A browser is known for a login when the person used it in the last 90 days and
--     no other person of the same gym business did.
--  B. A NEW PIN ("Forgot your PIN?"). On a known browser it starts at once, as before. On any other browser it waits at
--     least 24 hours and starts between 10:00 and 20:00 India time (gym_new_pin_waits). Until then the old PIN, every
--     sign-in and the old mobile number work as before. The person's own signed-in devices and the owners of the gym
--     may say yes (it starts now) or no (it ends). After its start time it works for 48 hours.
--  C. A CODE FROM HQ. hq_reset_owner_signin now also ends every sign-in, known browser, unused code, old owner key,
--     waiting PIN and waiting number of that owner. hq_gym shows the requests of the last 14 days and the owners who were removed in the
--     last 30 days; hq_restore_owner brings one back and tells the owners.
--  D. ONE ORDER OF LOCKS. _signin_locks takes the locks of all numbers that belong together, from the smallest up; then
--     _branch_lock; then the gyms row; then the other rows. A call that waited for a lock reads its sign-in again.
--
-- NEW:     tables gym_known_browsers, gym_new_pin_waits (two keep_rules rows); alert kinds 'new_pin_ask' and 'owner_back';
--          staff_remember_browser, staff_ask_new_pin, staff_new_pin_state, staff_new_pin_asks, staff_answer_new_pin
--          (called by the panel); hq_restore_owner (HQ); _signin_locks, _new_pin_people, _new_pin_has_old,
--          _browser_known, _new_pin_start, _new_pin_try, _new_pin_starts_at, _end_codes (internal); two triggers.
-- CHANGED: staff_reset_pin_with_proof (closed: staff_ask_new_pin takes its place), staff_sign_in,
--          owner_change_person_phone, owner_make_signin_code, owner_add_person, owner_remove_person and staff_set_pin
--          (swaps on the live text), owner_hq_access (one action more on its list, a swap), _make_code (0018),
--          owner_sign_out_person and hq_reset_owner_signin (0034),
--          hq_gym (0026), _alert_needs (0156); _hq_backup_build (0179) and _hq_backup_pieces (0188): the nightly copy leaves
--          gym_new_pin_waits out, as it does gym_staff_pins (a swap on the live text).
--
-- UNDO: see the private undo note of R-1188. Do not run an older file for it.

begin;
set lock_timeout = '3s';

-- ------------------------------------------------------------------ tables
create table if not exists public.gym_known_browsers (
  mark_hash bytea not null,
  gym_id    uuid not null references public.gyms(gym_id) on delete cascade,
  staff_id  uuid not null references public.gym_staff(staff_id) on delete cascade,
  key_hash  bytea,
  same_as   uuid references public.gym_staff(staff_id) on delete set null,  -- the same owner's login that has a new number
  made_at   timestamptz not null default now(),
  seen_at   timestamptz not null default now(),
  ended_at  timestamptz,
  primary key (mark_hash, gym_id, staff_id)
);
create index if not exists gym_known_browsers_staff on public.gym_known_browsers(staff_id);
create index if not exists gym_known_browsers_gym on public.gym_known_browsers(gym_id);
alter table public.gym_known_browsers enable row level security;
revoke all on public.gym_known_browsers from public, anon, authenticated;

create table if not exists public.gym_new_pin_waits (
  wait_id     uuid primary key default gen_random_uuid(),
  key_hash    bytea not null unique,
  staff_id    uuid not null references public.gym_staff(staff_id) on delete cascade,
  phone       text not null,
  pin_hash    text,
  device      text not null default 'Browser',
  new_number  boolean not null default false,
  state       text not null default 'waiting' check (state in ('waiting', 'started', 'stopped', 'replaced', 'over')),
  asked_at    timestamptz not null default now(),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  answered_at timestamptz,
  answered_by uuid,
  started_at  timestamptz,
  how         text check (how in ('known', 'yes', 'time', 'hq'))  -- 'hq': stopped by our call
);
create unique index if not exists gym_new_pin_waits_open on public.gym_new_pin_waits(staff_id) where state = 'waiting';
create index if not exists gym_new_pin_waits_staff on public.gym_new_pin_waits(staff_id);
create index if not exists gym_new_pin_waits_phone on public.gym_new_pin_waits(phone);
alter table public.gym_new_pin_waits enable row level security;
revoke all on public.gym_new_pin_waits from public, anon, authenticated;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('gym_known_browsers', 'age', 'seen_at', 90, null, 'Known browsers of staff: 90 days after the last use'),
  ('gym_new_pin_waits', 'age', 'asked_at', 14, null, 'Requests for a new PIN: 14 days')
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- ------------------------------------------------------------------ the nightly copy: a waiting PIN is a PIN, so it stays out
-- Both ways of the copy (0179 whole, 0188 in pieces) hold the same list. gym_known_browsers stays in the copy: it holds only
-- hashes of long random marks, and a restore ends each sign-in.
do $$
declare fn text; def text;
  old_list constant text := 'array[''gym_signin_codes'', ''gym_staff_pins'']';
  new_list constant text := 'array[''gym_new_pin_waits'', ''gym_signin_codes'', ''gym_staff_pins'']';
begin
  foreach fn in array array['_hq_backup_build', '_hq_backup_pieces'] loop
    select pg_get_functiondef(p.oid) into strict def from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = fn;
    if position(new_list in def) > 0 then continue; end if;
    if (length(def) - length(replace(def, old_list, ''))) / length(old_list) <> 1 then
      raise exception '0193: the list of tables that stay out of the nightly copy was not found in %', fn;
    end if;
    execute replace(def, old_list, new_list);
  end loop;
end $$;

-- ------------------------------------------------------------------ 0075's alert kinds + 'new_pin_ask', 'owner_back' (0121's pattern)
do $$
declare c record; kd text; done boolean := false;
begin
  foreach kd in array array['new_pin_ask', 'owner_back'] loop
  done := false;
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%trainer_question%' loop
    if position('''' || kd || '''' in c.def) = 0 then
      execute format('alter table public.gym_alerts drop constraint %I', c.conname);
      execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                     regexp_replace(c.def, '\](\)+)\s*$', ', ''' || kd || '''::text]\1'));
    end if;
    done := true;
  end loop;
  if not done then raise exception '0193: the gym_alerts kind check was not found'; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
                  and pg_get_constraintdef(oid) like '%''' || kd || '''%') then
    raise exception '0193: % could not be added to the gym_alerts kind check', kd;
  end if;
  end loop;
end $$;

-- 0192's _alert_needs (0156's and plan_paid). Changed: new_pin_ask (the card on the page asks the question) and owner_back are news. Keep in step with
-- apps/dashboard/src/crm/logic/alertHandled.ts.
create or replace function public._alert_needs(p_kind text, p_route text) returns text
  language sql immutable set search_path = public as $$
  select case when p_kind in ('paid_online', 'report_sent', 'member_joined', 'ai_credits_low', 'ai_members_limit', 'test_alert',
                              'fee_due', 'new_pin_ask', 'owner_back', 'plan_paid')
                or (p_kind = 'friend_referred' and coalesce(p_route, '') <> '/enquiries')
              then 'info' else 'action' end
$$;
revoke all on function public._alert_needs(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers
-- The locks of the numbers that belong together: the given ones, the number and the waiting number of each live login
-- that has one of them, and the login's number of each open request made with one of them. Always from the smallest up,
-- so two calls never wait for each other. A number that came in between: TRY_AGAIN (the caller tries again).
create or replace function public._signin_locks(p_phones text[]) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare v_set text[]; v_locked text[]; l bigint; pass int;
begin
  for pass in 1..2 loop
    select coalesce(array_agg(distinct x.n), '{}'::text[]) into v_set
      from (select u.n from unnest(p_phones) as u(n)
            union all
            select s.phone from public.gym_staff s
             where s.removed_at is null
               and (s.phone = any(p_phones) or (s.phone_waiting = any(p_phones) and s.phone_waiting_until > now()))
            union all
            select s.phone_waiting from public.gym_staff s
             where s.removed_at is null and s.phone_waiting_until > now()
               and (s.phone = any(p_phones) or s.phone_waiting = any(p_phones))
            union all
            select s.phone from public.gym_new_pin_waits w join public.gym_staff s on s.staff_id = w.staff_id
             where w.state = 'waiting' and w.phone = any(p_phones)) x
     where x.n is not null;
    if pass = 1 then
      v_locked := v_set;
      for l in select distinct hashtext('signin:' || u.n)::bigint from unnest(v_locked) as u(n) order by 1 loop
        perform pg_advisory_xact_lock(l);
      end loop;
    elsif not (v_set <@ v_locked) then
      raise exception 'TRY_AGAIN' using errcode = '40001';
    end if;
  end loop;
end $$;
revoke all on function public._signin_locks(text[]) from public, anon, authenticated;

-- The logins this number may set a PIN for: its live logins, and an owner's login whose waiting number it is, under the
-- conditions of 0122 and 0123 (not in a paused gym, not when somebody else has the number on that gym's list or at
-- another business). p_biz null = every business.
create or replace function public._new_pin_people(p_phone text, p_biz uuid)
  returns table(staff_id uuid, gym_id uuid, business uuid, role text, name text, created_at timestamptz)
  language sql stable security definer set search_path = public, extensions as $$
  select s.staff_id, s.gym_id, coalesce(g.group_id, g.gym_id), s.role, s.name, s.created_at
    from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
   where s.removed_at is null
     and (p_biz is null or coalesce(g.group_id, g.gym_id) = p_biz)
     and (s.phone = p_phone
          or (s.phone_waiting = p_phone and s.phone_waiting_until > now() and g.status is distinct from 'suspended'
              and not exists (select 1 from public.gym_staff o
                               where o.gym_id = s.gym_id and o.phone = p_phone and o.removed_at is null)
              and not exists (select 1 from public.gym_staff o join public.gyms og on og.gym_id = o.gym_id
                               where o.phone = p_phone and o.removed_at is null
                                 and coalesce(og.group_id, og.gym_id) is distinct from coalesce(g.group_id, g.gym_id))))
$$;
revoke all on function public._new_pin_people(text, uuid) from public, anon, authenticated;

-- Does this person have a PIN today, on any live login with the same number in the same business?
create or replace function public._new_pin_has_old(p_staff uuid) returns boolean
  language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1
      from public.gym_staff me join public.gyms mg on mg.gym_id = me.gym_id
      join public.gym_staff s on s.phone = me.phone and s.removed_at is null
      join public.gyms g on g.gym_id = s.gym_id and coalesce(g.group_id, g.gym_id) = coalesce(mg.group_id, mg.gym_id)
      join public.gym_staff_pins p on p.staff_id = s.staff_id
     where me.staff_id = p_staff)
$$;
revoke all on function public._new_pin_has_old(uuid) from public, anon, authenticated;

-- A browser is known for these logins: one of them was used in it in the last 90 days, and no other person (another
-- mobile number) of the same business was. An ended row, and a removed person's row, still count as "another person".
-- same_as: an owner's login in a paused branch keeps the old number when the owner moves to a new one. The two logins are
-- one person, in both directions.
create or replace function public._browser_known(p_mark text, p_ids uuid[]) returns boolean
  language sql stable security definer set search_path = public, extensions as $$
  select coalesce(p_mark ~ '^[0-9a-f]{64}$', false)
     and exists (select 1 from public.gym_known_browsers k
                  where k.mark_hash = public._hash_key(p_mark) and k.staff_id = any(p_ids)
                    and k.ended_at is null and k.seen_at > now() - interval '90 days')
     and not exists (select 1 from public.gym_known_browsers k
                       join public.gym_staff s on s.staff_id = k.staff_id
                       join public.gyms g on g.gym_id = k.gym_id
                      where k.mark_hash = public._hash_key(p_mark) and k.seen_at > now() - interval '90 days'
                        and coalesce(g.group_id, g.gym_id) in
                            (select coalesce(mg.group_id, mg.gym_id)
                               from public.gym_staff m join public.gyms mg on mg.gym_id = m.gym_id
                              where m.staff_id = any(p_ids))
                        and s.phone <> all (select m.phone from public.gym_staff m where m.staff_id = any(p_ids))
                        and not exists (select 1 from public.gym_staff o join public.gym_staff m on m.phone = o.phone
                                         where o.staff_id = k.same_as and m.staff_id = any(p_ids))
                        and not exists (select 1 from public.gym_known_browsers mine join public.gym_staff o on o.staff_id = mine.same_as
                                         where mine.staff_id = any(p_ids) and o.phone = s.phone))
$$;
revoke all on function public._browser_known(text, uuid[]) from public, anon, authenticated;

-- When a new PIN asked at this moment starts: 24 hours later, and only between 10:00 and 20:00 India time.
create or replace function public._new_pin_starts_at(p_asked timestamptz) returns timestamptz
  language plpgsql stable set search_path = public as $$
declare t timestamp := (p_asked + interval '24 hours') at time zone 'Asia/Kolkata';
begin
  if t::time < time '10:00' then
    t := date_trunc('day', t) + interval '10 hours';
  elsif t::time >= time '20:00' then
    t := date_trunc('day', t) + interval '1 day 10 hours';
  end if;
  return t at time zone 'Asia/Kolkata';
end $$;
revoke all on function public._new_pin_starts_at(timestamptz) from public, anon, authenticated;

-- The unused sign-in codes of these logins stop working now. A row of the last hour stays, because the limit of codes in
-- an hour (owner_make_signin_code) counts the rows.
create or replace function public._end_codes(p_ids uuid[]) returns void
  language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.gym_signin_codes where staff_id = any(p_ids) and used_at is null and created_at <= now() - interval '1 hour';
  update public.gym_signin_codes set expires_at = least(expires_at, now()) where staff_id = any(p_ids) and used_at is null;
end $$;
revoke all on function public._end_codes(uuid[]) from public, anon, authenticated;

-- 0018's _make_code. Changed (0193): the older unused code ends through _end_codes.
create or replace function public._make_code(p_staff uuid) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare c text := public._six_digits(); id uuid := gen_random_uuid(); until timestamptz := now() + interval '30 minutes';
begin
  perform public._end_codes(array[p_staff]);
  delete from public.gym_signin_fails where staff_id = p_staff;
  insert into public.gym_signin_codes(code_id, staff_id, code_hash, expires_at)
    values (id, p_staff, public._code_hash(id, c), until);
  return jsonb_build_object('staffId', p_staff, 'code', c, 'expiresAt', until);
end $$;
revoke all on function public._make_code(uuid) from public, anon, authenticated;

-- The new PIN starts (the body of 0123, with the number move of 0122 first). The caller holds the number locks and
-- _branch_lock. p_keep: the sign-in that stays. p_how: 'known' (asked on a known browser), 'yes' (a signed-in device
-- said yes), 'time' (nobody answered, and the person signed in with it). Returns the number of logins; 0 = none left,
-- and then nothing changed.
create or replace function public._new_pin_start(p_ids uuid[], p_phone text, p_hash text, p_keep bytea, p_mark_hash bytea, p_how text)
  returns int language plpgsql volatile security definer set search_path = public, extensions as $$
declare ids uuid[]; at_ timestamptz := now(); n int; r record; v_line text;
begin
  if p_hash is null or p_how is null or p_how not in ('known', 'yes', 'time') then raise exception 'INVALID'; end if;
  ids := array(select x.staff_id from public._new_pin_people(p_phone, null) x where x.staff_id = any(p_ids));
  if cardinality(ids) = 0 then return 0; end if;
  perform 1 from public.gyms g
    where g.gym_id in (select s.gym_id from public.gym_staff s where s.staff_id = any(ids)) order by g.gym_id for key share;

  -- An owner's login that stays on the old number (a paused branch) is still the same person: see _browser_known.
  update public.gym_known_browsers k set same_as = (
      select m.staff_id from public.gym_staff m
       where m.staff_id = any(ids) and m.role = 'owner' and m.phone = o.phone and m.phone <> p_phone
         and m.gym_id = any(public._branch_ids(o.gym_id))
       order by m.created_at, m.staff_id limit 1)
    from public.gym_staff o
   where k.staff_id = o.staff_id and o.role = 'owner' and o.removed_at is null and o.staff_id <> all(ids)
     and exists (select 1 from public.gym_staff m
                  where m.staff_id = any(ids) and m.role = 'owner' and m.phone = o.phone and m.phone <> p_phone
                    and m.gym_id = any(public._branch_ids(o.gym_id)));
  -- An owner's waiting number becomes the number of the login now (0122).
  update public.gym_staff s set phone = p_phone, phone_waiting = null, phone_waiting_until = null
   where s.staff_id = any(ids) and s.phone <> p_phone;

  -- The request that starts, and any other open one of these logins. Before the PIN row is written: see the trigger.
  update public.gym_new_pin_waits w
     set state = case when w.pin_hash = p_hash then 'started' else 'replaced' end,
         started_at = case when w.pin_hash = p_hash then at_ end,
         how = case when w.pin_hash = p_hash then p_how end,
         pin_hash = null
   where w.state = 'waiting' and (w.staff_id = any(ids) or w.pin_hash = p_hash);

  insert into public.gym_staff_pins(staff_id, pin_hash, set_at)
    select x, p_hash, at_ from unnest(ids) as x
  on conflict (staff_id) do update
    set pin_hash = excluded.pin_hash, set_at = excluded.set_at, wrong_tries = 0, locked_until = null, lock_streak = 0;
  get diagnostics n = row_count;
  delete from public.gym_signin_fails where phone = p_phone;

  -- Every other sign-in and every unused sign-in code of these logins ends.
  update public.gym_sessions set ended_at = at_
   where staff_id = any(ids) and ended_at is null and key_hash is distinct from p_keep;
  perform public._end_codes(ids);
  -- Known stay only the browser that asked and the one that said yes. A start by time ends none.
  if p_how in ('known', 'yes') then
    update public.gym_known_browsers set ended_at = at_
     where staff_id = any(ids) and ended_at is null
       and mark_hash is distinct from p_mark_hash and key_hash is distinct from p_keep;
  end if;

  for r in select s.staff_id, s.gym_id, left(btrim(s.name), 40) as nm from public.gym_staff s where s.staff_id = any(ids) loop
    v_line := case p_how
      when 'known' then r.nm || '''s PIN was reset with a WhatsApp code. They are now signed out on every phone '
        || 'and computer. If you did not expect this, call them, or remove them in Staff & sign-in.'
      when 'yes' then r.nm || '''s new PIN works now. They are signed out on every other phone and computer. '
        || 'If you did not expect this, call them, or remove them in Staff & sign-in.'
      else r.nm || '''s new PIN works now on a new phone or computer. If they did not ask for it, open Staff & sign-in, '
        || 'tap "Sign out everywhere" for them, then give them a sign-in code.' end;
    perform public._alert(r.gym_id, 'pin_reset', r.staff_id::text,
      'pin_reset:' || r.staff_id || ':' || extract(epoch from at_)::bigint, 'owner', true, v_line, '/settings/people');
  end loop;
  return n;
end $$;
revoke all on function public._new_pin_start(uuid[], text, text, bytea, bytea, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ the panel's calls
-- Remembers this browser for the signed-in person -> {mark}. Only a live sign-in can do it (BAD_KEY otherwise). An old
-- owner key has no person: {mark: null}, and so has a login with 30 new browsers in a day. The mark opens nothing by itself.
create or replace function public.staff_remember_browser(p_key text, p_mark text default null)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key); v_mark text;
begin
  if st.staff_id is null or st.gym_id is distinct from g then return jsonb_build_object('mark', null); end if;
  perform public._signin_locks(array[st.phone]);
  -- Read again: a sign-in that ended a moment ago is not remembered.
  g := public._owner_gym(p_key);
  st := public._staff(p_key);
  if st.staff_id is null or st.gym_id is distinct from g then raise exception 'BAD_KEY'; end if;
  if p_mark ~ '^[0-9a-f]{64}$'
     and exists (select 1 from public.gym_known_browsers where mark_hash = public._hash_key(p_mark)) then
    v_mark := p_mark;
  elsif (select count(*) from public.gym_known_browsers where staff_id = st.staff_id and made_at > now() - interval '24 hours') >= 30 then
    return jsonb_build_object('mark', null);  -- at most 30 new browsers for one login in a day
  else
    v_mark := encode(gen_random_bytes(32), 'hex');
  end if;
  insert into public.gym_known_browsers(mark_hash, gym_id, staff_id, key_hash, same_as)
    values (public._hash_key(v_mark), g, st.staff_id, public._hash_key(p_key),
            (select x.same_as from public.gym_known_browsers x where x.staff_id = st.staff_id and x.same_as is not null
              order by x.made_at desc, x.mark_hash limit 1))
  on conflict (mark_hash, gym_id, staff_id) do update
    set key_hash = excluded.key_hash, seen_at = now(), ended_at = null;
  -- The 20 newest browsers of a person stay known. An ended row stays 90 days (keep_rules): a computer that two people
  -- used stays shared, whoever comes later. The limit above counts made_at only.
  update public.gym_known_browsers k set ended_at = now()
   where k.staff_id = st.staff_id and k.ended_at is null
     and k.mark_hash in (select x.mark_hash from public.gym_known_browsers x
                          where x.staff_id = st.staff_id and x.ended_at is null
                          order by x.seen_at desc, (x.mark_hash = public._hash_key(v_mark)) desc offset 20);
  return jsonb_build_object('mark', v_mark);
end $$;
revoke all on function public.staff_remember_browser(text, text) from public;
grant execute on function public.staff_remember_browser(text, text) to anon, authenticated;

-- "Forgot your PIN?" with a fresh WhatsApp proof. Known browser: {ok, now: true, people}. Any other browser:
-- {ok, now: false, waitKey, startsAt, endsAt, hasOldPin, role}. Errors: BAD_PROOF; BAD_PIN, WEAK_PIN; NO_PERSON;
-- PICK_GYM + gyms (call again with p_gym); IDLE_LOGIN. Only an ok uses the proof up.
create or replace function public.staff_ask_new_pin(p_proof text, p_pin text, p_mark text default null, p_gym uuid default null,
                                                     p_device text default null)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare ph text; bad text; h text; n int; at_ timestamptz := now(); v_biz int; b uuid; ids uuid[]; r record;
  lead public.gym_staff; v_gym uuid; v_new boolean; v_wait uuid; v_key text; v_starts timestamptz; v_ends timestamptz;
begin
  ph := public._phone_proof(p_proof, 'pin', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  perform public._signin_locks(array[ph]);
  bad := public._pin_problem(p_pin, ph);
  if bad is not null then return jsonb_build_object('error', bad); end if;

  if p_gym is not null then
    select coalesce(g.group_id, g.gym_id) into b from public.gyms g where g.gym_id = p_gym;
    if b is null then return jsonb_build_object('error', 'NO_PERSON'); end if;
  end if;
  select count(distinct x.business) into v_biz from public._new_pin_people(ph, b) x;
  if v_biz = 0 then return jsonb_build_object('error', 'NO_PERSON'); end if;
  -- Two or more businesses: the person picks one first. The proof is not used up.
  if v_biz > 1 then
    return jsonb_build_object('error', 'PICK_GYM', 'gyms', (
      select jsonb_agg(jsonb_build_object('gymId', y.gym_id, 'gymName', y.gym_name, 'role', y.role, 'madeAt', y.made_at)
                       order by y.gym_name, y.made_at)
        from (select distinct on (x.business) x.gym_id, g.name as gym_name, x.role, g.created_at as made_at
                from public._new_pin_people(ph, b) x join public.gyms g on g.gym_id = x.gym_id
               order by x.business,
                        (select max(e.last_seen_at) from public.gym_sessions e where e.staff_id = x.staff_id) desc nulls last,
                        x.created_at) y));
  end if;

  -- One business: its people cannot change from here on. Read the logins again.
  select x.business, x.gym_id into b, v_gym from public._new_pin_people(ph, b) x limit 1;
  perform public._branch_lock(v_gym);
  ids := array(select x.staff_id from public._new_pin_people(ph, b) x);
  if cardinality(ids) = 0 then return jsonb_build_object('error', 'NO_PERSON'); end if;
  -- 0123: a login that nobody used for 90 days is not opened by a WhatsApp proof alone.
  if (select greatest(max(s.created_at), max(p.set_at), max(x.last_seen_at))
        from public.gym_staff s
        left join public.gym_staff_pins p on p.staff_id = s.staff_id
        left join public.gym_sessions x on x.staff_id = s.staff_id
       where s.staff_id = any(ids)) < at_ - interval '90 days' then
    return jsonb_build_object('error', 'IDLE_LOGIN');
  end if;
  if public._phone_proof(p_proof, 'pin', true) is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  h := crypt(p_pin, gen_salt('bf', 10));

  select s.* into lead from public.gym_staff s where s.staff_id = any(ids)
   order by (s.role = 'owner') desc, s.created_at, s.staff_id limit 1;
  v_new := exists (select 1 from public.gym_staff s where s.staff_id = any(ids) and s.phone <> ph);

  if public._browser_known(p_mark, ids) then
    -- A start that also moves the number leaves a row, so that HQ's page can warn about it.
    if v_new then
      update public.gym_new_pin_waits set state = 'replaced', pin_hash = null where staff_id = any(ids) and state = 'waiting';
      insert into public.gym_new_pin_waits(key_hash, staff_id, phone, pin_hash, device, new_number, asked_at, starts_at, ends_at)
        values (public._hash_key(encode(gen_random_bytes(32), 'hex')), lead.staff_id, ph, h,
                case when p_device in ('Android phone', 'iPhone', 'iPad', 'Windows computer', 'Mac', 'Linux computer')
                     then p_device else 'Browser' end,
                true, at_, at_, at_ + interval '48 hours');
    end if;
    n := public._new_pin_start(ids, ph, h, null, public._hash_key(p_mark), 'known');
    return jsonb_build_object('ok', true, 'now', true, 'people', n);
  end if;

  -- It waits. One open request for each login: the newer one takes the place of the older one.
  v_starts := public._new_pin_starts_at(at_);
  v_ends := v_starts + interval '48 hours';
  -- An owner's new number stays open until the end of the wait, one time only.
  if v_new and not exists (select 1 from public.gym_new_pin_waits w where w.staff_id = any(ids) and w.new_number
                                  and w.how is distinct from 'known') then
    update public.gym_staff s set phone_waiting_until = v_ends
      from public.gyms g
     where g.gym_id = s.gym_id and g.status is distinct from 'suspended'
       and s.staff_id = any(ids) and s.phone_waiting = ph and s.phone_waiting_until < v_ends;
  end if;
  update public.gym_new_pin_waits set state = 'replaced', pin_hash = null where staff_id = any(ids) and state = 'waiting';
  v_wait := gen_random_uuid();
  v_key := encode(gen_random_bytes(32), 'hex');
  insert into public.gym_new_pin_waits(wait_id, key_hash, staff_id, phone, pin_hash, device, new_number, asked_at, starts_at, ends_at)
    values (v_wait, public._hash_key(v_key), lead.staff_id, ph, h,
            case when p_device in ('Android phone', 'iPhone', 'iPad', 'Windows computer', 'Mac', 'Linux computer')
                 then p_device else 'Browser' end,
            v_new, at_, v_starts, v_ends);
  for r in select distinct on (s.gym_id) s.gym_id, left(btrim(s.name), 40) as nm
             from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
            where s.staff_id = any(ids) and g.status is distinct from 'suspended'
            order by s.gym_id, s.created_at loop
    perform public._alert(r.gym_id, 'new_pin_ask', v_wait::text, 'new_pin_ask:' || v_wait || ':' || r.gym_id, 'owner', true,
      'Someone asks for a new PIN for ' || r.nm || '. Is it really ' || r.nm
        || '? Open MettleUp and tap Yes or No. If you see no question, close MettleUp and open it again.', '/');
  end loop;
  return jsonb_build_object('ok', true, 'now', false, 'waitKey', v_key, 'startsAt', v_starts, 'endsAt', v_ends,
                            'hasOldPin', public._new_pin_has_old(lead.staff_id), 'role', lead.role);
end $$;
revoke all on function public.staff_ask_new_pin(text, text, text, uuid, text) from public;
grant execute on function public.staff_ask_new_pin(text, text, text, uuid, text) to anon, authenticated;

-- The page that asked: what happened to its request -> {state, startsAt, endsAt, hasOldPin, role}. 'ready': the start
-- time has come and nobody signed in with the new PIN yet. An unknown key, a replaced or an ended request: 'over'.
create or replace function public.staff_new_pin_state(p_wait_key text)
  returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare w public.gym_new_pin_waits; v_state text;
begin
  select * into w from public.gym_new_pin_waits where key_hash = public._hash_key(p_wait_key);
  if w.wait_id is null then return jsonb_build_object('state', 'over'); end if;
  -- Stopped by our call: 'over', because "stopped on a signed-in phone" is not true then.
  v_state := case when w.state = 'stopped' and w.how = 'hq' then 'over'
                  when w.state in ('started', 'stopped') then w.state
                  when w.state <> 'waiting' or w.ends_at <= now() then 'over'
                  when w.starts_at <= now() then 'ready'
                  else 'waiting' end;
  return jsonb_build_object('state', v_state, 'startsAt', w.starts_at, 'endsAt', w.ends_at,
    'hasOldPin', public._new_pin_has_old(w.staff_id),
    'role', (select s.role from public.gym_staff s where s.staff_id = w.staff_id));
end $$;
revoke all on function public.staff_new_pin_state(text) from public;
grant execute on function public.staff_new_pin_state(text) to anon, authenticated;

-- The open requests this sign-in may answer: its own login's, and for an owner every one of the business. Never a whole
-- number: newNumberEnds holds the last 2 digits when the login also moves to a new number.
create or replace function public.staff_new_pin_asks(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key); b uuid; v_owner boolean;
begin
  select coalesce(x.group_id, x.gym_id) into b from public.gyms x where x.gym_id = g;
  v_owner := st.staff_id is null or st.role = 'owner';  -- no person: an old owner key
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'waitId', q.wait_id, 'name', q.name, 'me', q.me, 'device', q.device,
             'askedAt', q.asked_at, 'startsAt', q.starts_at, 'endsAt', q.ends_at,
             'ready', q.starts_at <= now(),  -- the page never compares with its own clock
             'newNumberEnds', case when q.new_number then right(q.phone, 2) end,
             'role', q.role, 'hasOldPin', public._new_pin_has_old(q.staff_id)) order by q.asked_at desc)
      from (select w.*, s.name, s.role,
                   coalesce(st.staff_id = any(public._pin_people(s)), false) as me
              from public.gym_new_pin_waits w
              join public.gym_staff s on s.staff_id = w.staff_id and s.removed_at is null
              join public.gyms x on x.gym_id = s.gym_id
             where w.state = 'waiting' and w.ends_at > now() and coalesce(x.group_id, x.gym_id) = b) q
     where q.me or v_owner), '[]'::jsonb);
end $$;
revoke all on function public.staff_new_pin_asks(text) from public;
grant execute on function public.staff_new_pin_asks(text) to anon, authenticated;

-- Yes or No to a request -> {ok: true, state: 'started' | 'stopped'}. Answered before, or ended: {ok: false, state}.
-- No such request for this sign-in: {error: GONE}. The login changed meanwhile: {error: NO_PERSON}, and nothing starts.
create or replace function public.staff_answer_new_pin(p_key text, p_wait uuid, p_yes boolean)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff; w public.gym_new_pin_waits; s public.gym_staff; b uuid; ids uuid[]; h text;
begin
  if p_yes is null then raise exception 'INVALID'; end if;
  select * into w from public.gym_new_pin_waits where wait_id = p_wait;
  select * into s from public.gym_staff where staff_id = w.staff_id;
  if s.staff_id is null then return jsonb_build_object('error', 'GONE'); end if;
  perform public._signin_locks(array[w.phone, s.phone]);
  perform public._branch_lock(g);
  -- Read everything again: this sign-in, the request and its login.
  g := public._owner_gym(p_key);
  st := public._staff(p_key);
  select * into w from public.gym_new_pin_waits where wait_id = p_wait for update;
  select * into s from public.gym_staff where staff_id = w.staff_id;
  select coalesce(x.group_id, x.gym_id) into b from public.gyms x where x.gym_id = s.gym_id;
  if b is null or b is distinct from (select coalesce(x.group_id, x.gym_id) from public.gyms x where x.gym_id = g)
     or not (st.staff_id is null or st.role = 'owner' or st.staff_id = any(public._pin_people(s))) then
    return jsonb_build_object('error', 'GONE');
  end if;
  if w.state <> 'waiting' or w.ends_at <= now() then
    return jsonb_build_object('ok', false, 'state', case when w.state in ('started', 'stopped') then w.state else 'over' end);
  end if;

  if not p_yes then
    update public.gym_new_pin_waits set state = 'stopped', pin_hash = null, answered_at = now(), answered_by = st.staff_id
     where wait_id = w.wait_id;
    -- The new number goes too, on every login of this person (a paused gym's list never changes).
    if w.new_number then
      update public.gym_staff x set phone_waiting = null, phone_waiting_until = null
        from public.gyms gg
       where x.staff_id = any(public._pin_people(s)) and x.phone_waiting is not null
         and gg.gym_id = x.gym_id and gg.status is distinct from 'suspended';
    end if;
    return jsonb_build_object('ok', true, 'state', 'stopped');
  end if;

  ids := array(select x.staff_id from public._new_pin_people(w.phone, b) x);
  h := w.pin_hash;
  update public.gym_new_pin_waits set answered_at = now(), answered_by = st.staff_id where wait_id = w.wait_id;
  if public._new_pin_start(ids, w.phone, h, public._hash_key(p_key), null, 'yes') = 0 then
    update public.gym_new_pin_waits set state = 'over', pin_hash = null where wait_id = w.wait_id;
    return jsonb_build_object('error', 'NO_PERSON');
  end if;
  return jsonb_build_object('ok', true, 'state', 'started');
end $$;
revoke all on function public.staff_answer_new_pin(text, uuid, boolean) from public;
grant execute on function public.staff_answer_new_pin(text, uuid, boolean) to anon, authenticated;

-- ------------------------------------------------------------------ sign-in with a PIN that waits
-- staff_sign_in calls it when the live PIN and the codes did not match. null = nothing to say (today's wrong try).
-- {sid}: the new PIN started, sign this login in. {error}: PIN_WAITS, PIN_OVER, PICK_GYM (not a wrong try), or
-- TOO_MANY_TRIES (+lockedUntil; staff_sign_in counts the try first). From 20 wrong tries in the last hour on, the typed
-- digits are not looked at.
create or replace function public._new_pin_try(p_phone text, p_digits text, p_pick uuid)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare t20 timestamptz; w record; v_wait record; v_waits boolean := false; v_over_role text; v_ids uuid[]; v_started uuid[]; v_biz int; sid uuid; v public.gym_new_pin_waits;
begin
  if not exists (select 1 from public.gym_new_pin_waits x
                  where x.phone = p_phone and x.state = 'waiting' and x.pin_hash is not null
                    and x.ends_at > now() - interval '7 days') then
    return null;
  end if;
  select f.at into t20 from (select distinct x.at from public.gym_signin_fails x
                              where x.phone = p_phone and x.at > now() - interval '1 hour') f
   order by f.at desc offset 19 limit 1;
  if t20 is not null then
    return jsonb_build_object('error', 'TOO_MANY_TRIES', 'lockedUntil', t20 + interval '1 hour');
  end if;

  -- The requests whose new PIN is the typed one: started ones first, then those that wait, then those that ended.
  v_started := '{}'::uuid[];
  for w in select x.wait_id, x.starts_at, x.ends_at, s.staff_id, s.role, s.gym_id, coalesce(g.group_id, g.gym_id) as business
             from public.gym_new_pin_waits x
             join public.gym_staff s on s.staff_id = x.staff_id
             join public.gyms g on g.gym_id = s.gym_id
            where x.phone = p_phone and x.state = 'waiting' and x.pin_hash is not null
              and x.ends_at > now() - interval '7 days'
              and (p_pick is null or coalesce(g.group_id, g.gym_id) = p_pick)
              and x.pin_hash = crypt(p_digits, x.pin_hash)
            order by x.asked_at loop
    if w.ends_at <= now() then
      v_over_role := w.role;
    elsif not exists (select 1 from public._new_pin_people(p_phone, w.business)) then
      continue;  -- the login changed since (a cancelled new number): this PIN can never start
    elsif w.starts_at > now() then
      v_wait := w;
      v_waits := true;
    else
      v_started := v_started || w.wait_id;
    end if;
  end loop;

  if cardinality(v_started) > 0 then
    select count(distinct coalesce(g.group_id, g.gym_id)) into v_biz
      from public.gym_new_pin_waits x join public.gym_staff s on s.staff_id = x.staff_id join public.gyms g on g.gym_id = s.gym_id
     where x.wait_id = any(v_started);
    if v_biz > 1 then
      return jsonb_build_object('error', 'PICK_GYM', 'gyms', (
        select jsonb_agg(jsonb_build_object('gymId', g.gym_id, 'gymName', g.name, 'role', s.role, 'madeAt', g.created_at)
                         order by g.name, g.created_at)
          from public.gym_new_pin_waits x join public.gym_staff s on s.staff_id = x.staff_id join public.gyms g on g.gym_id = s.gym_id
         where x.wait_id = any(v_started)));
    end if;
    -- The people of this business cannot change from here on. Read the request again.
    perform public._branch_lock(s.gym_id) from public.gym_new_pin_waits x join public.gym_staff s on s.staff_id = x.staff_id
      where x.wait_id = v_started[1];
    select * into v from public.gym_new_pin_waits where wait_id = v_started[1] for update;
    if v.wait_id is null or v.state <> 'waiting' or v.pin_hash is null then return null; end if;
    v_ids := array(select p.staff_id
                     from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
                     cross join lateral public._new_pin_people(p_phone, coalesce(g.group_id, g.gym_id)) p
                    where s.staff_id = v.staff_id);
    if public._new_pin_start(v_ids, p_phone, v.pin_hash, null, null, 'time') = 0 then return null; end if;
    -- The login that was used last, as with the live PIN.
    select s.staff_id into sid from public.gym_staff s
     where s.staff_id = any(v_ids) and s.phone = p_phone and s.removed_at is null
     order by (select max(x.last_seen_at) from public.gym_sessions x where x.staff_id = s.staff_id) desc nulls last, s.created_at
     limit 1;
    return jsonb_build_object('sid', sid);
  end if;
  if v_waits then
    return jsonb_build_object('error', 'PIN_WAITS', 'startsAt', v_wait.starts_at, 'endsAt', v_wait.ends_at,
                              'hasOldPin', public._new_pin_has_old(v_wait.staff_id), 'role', v_wait.role);
  end if;
  if v_over_role is not null then return jsonb_build_object('error', 'PIN_OVER', 'role', v_over_role); end if;
  return null;
end $$;
revoke all on function public._new_pin_try(text, text, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ the older "Forgot your PIN?" call
-- Closed: staff_ask_new_pin takes its place. The raised text is one that an open older page turns into a finished line.
create or replace function public.staff_reset_pin_with_proof(p_proof text, p_pin text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if public._phone_proof(p_proof, 'pin', false) is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  raise exception 'could not find the function: staff_ask_new_pin takes its place';
end $$;
revoke all on function public.staff_reset_pin_with_proof(text, text) from public;
grant execute on function public.staff_reset_pin_with_proof(text, text) to anon, authenticated;

-- ------------------------------------------------------------------ swaps on the LIVE text (exact hit counts)
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0193: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

create or replace function pg_temp.def(p_name text) returns text language sql as $$
  select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = p_name
$$;

do $mig$
declare d text; nl text; fn text;
begin
  d := pg_temp.def('staff_sign_in');
  if position('_new_pin_try' in d) = 0 then
    nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
    d := pg_temp.swap(d, 'v_biz int; v_pick uuid :=', 'w jsonb; v_biz int; v_pick uuid :=', 1, 'sign_in declare');
    d := pg_temp.swap(d, 'perform pg_advisory_xact_lock(hashtext(''signin:'' || ph));',
         'perform public._signin_locks(array[ph]);  -- 0193', 1, 'sign_in locks');
    -- No row of another login is touched before _new_pin_try waits for _branch_lock. keep_rules deletes the old tries at night.
    d := pg_temp.swap(d, 'delete from public.gym_signin_fails where at < now() - interval ''1 day'';',
         '-- 0193: tries older than a day go at night (keep_rules)', 1, 'sign_in old tries');
    d := pg_temp.swap(d,
         '  if sid is null then' || nl || '    -- 0018: one wrong try is recorded',
         replace(
            E'  -- 0193: a new PIN that waits, has started or has ended. Too many tries: counted below first, like any wrong try.\n'
         || E'  if sid is null and length(digits) = 6 then\n'
         || E'    w := public._new_pin_try(ph, digits, v_pick);\n'
         || E'    if w->>''sid'' is not null then\n'
         || E'      sid := (w->>''sid'')::uuid;\n'
         || E'      v_via := ''pin'';\n'
         || E'    elsif w->>''error'' is not null and w->>''error'' <> ''TOO_MANY_TRIES'' then\n'
         || E'      return w;\n'
         || E'    end if;\n'
         || E'  end if;\n\n', E'\n', nl)
         || '  if sid is null then' || nl || '    -- 0018: one wrong try is recorded', 1, 'sign_in waiting PIN');
    d := pg_temp.swap(d, 'select min(left_tries) into pin_left from tried;',
         replace(
            E'select min(left_tries) into pin_left from tried;\n'
         || E'    if w->>''error'' = ''TOO_MANY_TRIES'' then  -- 0193\n'
         || E'      return jsonb_build_object(''error'', ''TOO_MANY_TRIES'', ''lockedUntil'', greatest((w->>''lockedUntil'')::timestamptz, v_until));\n'
         || E'    end if;', E'\n', nl), 1, 'sign_in too many');
    execute d;
  end if;

  d := pg_temp.def('owner_change_person_phone');
  if position('_signin_locks' in d) = 0 then
    nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
    d := pg_temp.swap(d, 'perform public._branch_lock(g);',
         'perform public._signin_locks(array[ph, (select phone from public.gym_staff where staff_id = p_staff and gym_id = g)]);  -- 0193'
         || nl || '  perform public._branch_lock(g);', 1, 'change_phone locks');
    if position('-- 0193: the sign-in may have ended' in d) = 0 then
      d := pg_temp.swap(d, 'me := public._staff(p_key);',
           'g := public._people_admin(p_key);  -- 0193: the sign-in may have ended while this call waited'
           || nl || '  me := public._staff(p_key);', 1, 'change_phone again');
    end if;
    execute d;
  end if;

  -- The same for the other calls that make a code, a PIN or a person: after the locks the sign-in is read again.
  foreach fn in array array['owner_make_signin_code', 'owner_add_person', 'owner_remove_person'] loop
    d := pg_temp.def(fn);
    if position('-- 0193' in d) = 0 then
      nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
      d := pg_temp.swap(d, 'perform 1 from public.gyms where gym_id = g for update;',
           case when fn = 'owner_make_signin_code' then 'perform public._branch_lock(g);' || nl || '  ' else '' end
           || 'perform 1 from public.gyms where gym_id = g for update;'
           || nl || '  g := public._people_admin(p_key);  -- 0193: the sign-in may have ended while this call waited', 1, fn || ' again');
      execute d;
    end if;
  end loop;

  -- "Set my PIN" keeps its one lock, on the login's own number: every start and every reset holds that lock too.
  d := pg_temp.def('staff_set_pin');
  if position('-- 0193' in d) = 0 then
    nl := case when position(E'\r\n' in d) > 0 then E'\r\n' else E'\n' end;
    d := pg_temp.swap(d, 'perform pg_advisory_xact_lock(hashtext(''signin:'' || st.phone));',
         'perform pg_advisory_xact_lock(hashtext(''signin:'' || st.phone));'
         || nl || '  g := public._owner_gym(p_key);  -- 0193: the sign-in may have ended while this call waited'
         || nl || '  if not exists (select 1 from public._staff(p_key) x where x.staff_id = st.staff_id and x.phone = st.phone) then'
         || nl || '    raise exception ''BAD_KEY'';'
         || nl || '  end if;', 1, 'set_pin again');
    execute d;
  end if;

  -- The gym's own list of what MettleUp did (0097) also shows that an owner was brought back.
  d := pg_temp.def('owner_hq_access');
  if position('''restore_owner''' in d) = 0 then
    d := pg_temp.swap(d, '''sign_out_gym'', ''create_gym'',', '''sign_out_gym'', ''restore_owner'', ''create_gym'',', 1, 'hq_access actions');
    execute d;
  end if;
end $mig$;

-- ------------------------------------------------------------------ "Sign out everywhere"
-- 0034's owner_sign_out_person. Changed (0193): the number locks first; the person's unused sign-in codes, known browsers
-- (not the one that taps) and open request for a new PIN end too.
create or replace function public.owner_sign_out_person(p_key text, p_staff uuid)
  returns void language plpgsql security definer set search_path = public as $$
declare g uuid := public._people_admin(p_key); st public.gym_staff; ids uuid[];
begin
  select * into st from public.gym_staff where staff_id = p_staff and gym_id = g and removed_at is null;
  perform public._signin_locks(array[st.phone, st.phone_waiting]);
  perform public._branch_lock(g);
  g := public._people_admin(p_key);
  select * into st from public.gym_staff where staff_id = p_staff and gym_id = g and removed_at is null;
  if st.staff_id is null then raise exception 'GONE'; end if;
  ids := public._pin_people(st);
  update public.gym_sessions x set ended_at = now()
    from public.gym_staff s
   where x.staff_id = s.staff_id and x.ended_at is null and x.key_hash <> public._hash_key(p_key)
     and (s.staff_id = st.staff_id
          or (st.role = 'owner' and s.role = 'owner' and s.phone = st.phone and s.removed_at is null
              and s.gym_id = any(public._branch_ids(g))));
  delete from public.gym_staff_pins where staff_id = any(ids);
  perform public._end_codes(ids);
  update public.gym_known_browsers set ended_at = now()
   where staff_id = any(ids) and ended_at is null and key_hash is distinct from public._hash_key(p_key);
  update public.gym_new_pin_waits set state = 'stopped', pin_hash = null, answered_at = now(), answered_by = (public._staff(p_key)).staff_id
   where state = 'waiting'
     -- One request can stand on this person's login in another branch: the same number in the same business.
     and (staff_id = any(ids)
          or ((phone = st.phone or phone = st.phone_waiting)
              and staff_id in (select s.staff_id from public.gym_staff s where s.gym_id = any(public._branch_ids(g)))));
end $$;
revoke all on function public.owner_sign_out_person(text, uuid) from public;
grant execute on function public.owner_sign_out_person(text, uuid) to anon, authenticated;

-- ------------------------------------------------------------------ HQ
-- 0034's hq_reset_owner_signin. Changed (0193): p_how says how HQ made sure ('call' or 'video'); for every login of this
-- owner all sign-ins, known browsers, unused codes, the old owner key of the gym, the open request for a new PIN and the waiting number end first.
-- Errors: CONFIRM_CALL, INVALID, GONE, PICK_OWNER, TOO_MANY (5 an hour).
drop function if exists public.hq_reset_owner_signin(text, uuid, uuid, boolean);
create or replace function public.hq_reset_owner_signin(p_actor text, p_gym uuid, p_staff uuid default null, p_called boolean default false,
                                                         p_how text default 'call')
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare st public.gym_staff; n int; code jsonb; ids uuid[]; v_devices int;
begin
  perform public._hq_guard();
  if p_called is not true then raise exception 'CONFIRM_CALL'; end if;
  if p_how is null or p_how not in ('call', 'video') then raise exception 'INVALID'; end if;
  select * into st from public.gym_staff
   where gym_id = p_gym and role = 'owner' and removed_at is null and (p_staff is null or staff_id = p_staff)
   order by created_at limit 1;
  perform public._signin_locks(array[st.phone, st.phone_waiting]);
  perform public._branch_lock(p_gym);
  perform 1 from public.gyms where gym_id = p_gym for update;
  if not found then raise exception 'GONE'; end if;
  select count(*) into n from public.gym_staff
   where gym_id = p_gym and role = 'owner' and removed_at is null and (p_staff is null or staff_id = p_staff);
  if n = 0 then raise exception 'GONE'; end if;
  if n > 1 then raise exception 'PICK_OWNER'; end if;
  select count(*) into n from public.hq_audit
   where gym_id = p_gym and action = 'reset_owner_signin' and at > now() - interval '1 hour';
  if n >= 5 then raise exception 'TOO_MANY'; end if;
  -- The number that was locked is still the number of the owner found now.
  if not exists (select 1 from public.gym_staff
                  where gym_id = p_gym and role = 'owner' and removed_at is null and (p_staff is null or staff_id = p_staff)
                    and phone = st.phone) then
    raise exception 'TRY_AGAIN' using errcode = '40001';
  end if;
  select * into st from public.gym_staff
   where gym_id = p_gym and role = 'owner' and removed_at is null and (p_staff is null or staff_id = p_staff);

  ids := public._pin_people(st);
  delete from public.gym_staff_pins where staff_id = any(ids);
  update public.gym_sessions set ended_at = now() where staff_id = any(ids) and ended_at is null;
  get diagnostics v_devices = row_count;
  update public.gym_known_browsers set ended_at = now() where staff_id = any(ids) and ended_at is null;
  perform public._end_codes(ids);
  -- The old owner key (0002) belongs to a gym and to no person, but it can do all that an owner can: it ends too.
  delete from public.gym_owner_keys where gym_id in (select gym_id from public.gym_staff where staff_id = any(ids) and role = 'owner');
  update public.gym_new_pin_waits set state = 'stopped', pin_hash = null, answered_at = now(), how = 'hq'
   where staff_id = any(ids) and state = 'waiting';
  update public.gym_staff s set phone_waiting = null, phone_waiting_until = null
    from public.gyms g
   where s.staff_id = any(ids) and s.phone_waiting is not null
     and g.gym_id = s.gym_id and g.status is distinct from 'suspended';

  code := public._make_code(st.staff_id);
  perform public._hq_log(p_actor, 'reset_owner_signin', p_gym,
    case p_how when 'video' then 'video call: the owner showed the gym and an ID, and knew 2 things about it'
               else 'called the saved number and the owner confirmed' end,
    jsonb_build_object('ownerPhoneEnds', right(st.phone, 4), 'devices', v_devices));
  return jsonb_build_object('name', st.name, 'phone', st.phone, 'code', code->>'code', 'expiresAt', code->'expiresAt');
end $$;
revoke all on function public.hq_reset_owner_signin(text, uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.hq_reset_owner_signin(text, uuid, uuid, boolean, text) to service_role;

-- Brings back an owner who was removed in the last 30 days, in every branch where he was removed at that moment. Every
-- other owner of the business is signed out and has no PIN, unused code or known browser left; front desk and trainers
-- keep their sign-in. Is his number on a branch's list as front desk or trainer now, that login is removed first and its
-- sign-ins end. -> {name, phone, branches, othersOut} | {error: ALREADY}. Raises CONFIRM_CALL, GONE, TOO_MANY.
create or replace function public.hq_restore_owner(p_actor text, p_gym uuid, p_staff uuid, p_how text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare st public.gym_staff; branches uuid[]; phones text[]; n int; v_back int; v_desk uuid[]; others uuid[]; v_out int; b uuid;
begin
  perform public._hq_guard();
  if p_how is null or p_how not in ('call', 'video') then raise exception 'CONFIRM_CALL'; end if;
  select * into st from public.gym_staff where staff_id = p_staff and gym_id = p_gym and role = 'owner';
  if st.staff_id is null then raise exception 'GONE'; end if;
  branches := public._branch_ids(p_gym);
  phones := array(select distinct s.phone from public.gym_staff s
                   where s.gym_id = any(branches) and s.role = 'owner' and s.removed_at is null) || st.phone;
  perform public._signin_locks(phones);
  perform public._branch_lock(p_gym);
  perform 1 from public.gyms where gym_id = p_gym for update;

  branches := public._branch_ids(p_gym);
  if exists (select 1 from public.gym_staff s where s.gym_id = any(branches) and s.role = 'owner' and s.removed_at is null
               and s.phone <> all (phones)) then
    raise exception 'TRY_AGAIN' using errcode = '40001';  -- another owner came in between: try again
  end if;
  select * into st from public.gym_staff where staff_id = p_staff and gym_id = p_gym and role = 'owner';
  if st.staff_id is null then raise exception 'GONE'; end if;
  if st.removed_at is null then return jsonb_build_object('error', 'ALREADY'); end if;
  if st.removed_at <= now() - interval '30 days' then raise exception 'GONE'; end if;
  select count(*) into n from public.hq_audit
   where gym_id = p_gym and action = 'restore_owner' and at > now() - interval '1 hour';
  if n >= 5 then raise exception 'TOO_MANY'; end if;

  -- An HQ write (0031's staff trigger lets it pass, also in a paused branch). A new number that waited before he was
  -- removed does not come back.
  perform set_config('forgeai.hq', 'on', true);
  -- One live row for each number in a gym (gym_staff_phone_live): his front desk login makes room for the owner login.
  -- The triggers end its PIN, known browsers and open request.
  v_desk := array(select o.staff_id from public.gym_staff o
                   where o.gym_id = any(branches) and o.phone = st.phone and o.role <> 'owner' and o.removed_at is null
                     and exists (select 1 from public.gym_staff s where s.gym_id = o.gym_id and s.role = 'owner'
                                  and s.phone = st.phone and s.removed_at = st.removed_at));
  update public.gym_staff set removed_at = now() where staff_id = any(v_desk);
  update public.gym_sessions set ended_at = now() where staff_id = any(v_desk) and ended_at is null;
  perform public._end_codes(v_desk);
  update public.gym_staff s set removed_at = null, phone_waiting = null, phone_waiting_until = null
   where s.gym_id = any(branches) and s.role = 'owner' and s.phone = st.phone and s.removed_at = st.removed_at
     and not exists (select 1 from public.gym_staff o
                      where o.gym_id = s.gym_id and o.phone = s.phone and o.role = 'owner' and o.removed_at is null);
  get diagnostics v_back = row_count;
  perform set_config('forgeai.hq', 'off', true);
  if v_back = 0 then return jsonb_build_object('error', 'ALREADY'); end if;

  select coalesce(array_agg(s.staff_id), '{}'::uuid[]), count(distinct s.phone) into others, v_out
    from public.gym_staff s
   where s.gym_id = any(branches) and s.role = 'owner' and s.removed_at is null and s.phone <> st.phone;
  update public.gym_sessions set ended_at = now() where staff_id = any(others) and ended_at is null;
  delete from public.gym_staff_pins where staff_id = any(others);
  perform public._end_codes(others);
  update public.gym_known_browsers set ended_at = now() where staff_id = any(others) and ended_at is null;
  update public.gym_new_pin_waits set state = 'stopped', pin_hash = null, answered_at = now(), how = 'hq'
   where staff_id = any(others) and state = 'waiting';

  perform public._hq_log(p_actor, 'restore_owner', p_gym,
    case p_how when 'video' then 'video call: the owner showed the gym and an ID, and knew 2 things about it'
               else 'called the saved number and the owner confirmed' end,
    jsonb_build_object('ownerPhoneEnds', right(st.phone, 4), 'branches', v_back, 'othersOut', v_out,
                       'deskLoginsEnded', cardinality(v_desk)));
  -- Every owner reads it in the bell, in each branch of the business.
  foreach b in array branches loop
    perform public._alert(b, 'owner_back', p_staff::text, 'owner_back:' || p_staff || ':' || b || ':' || extract(epoch from now())::bigint, 'owner', true,
      'MettleUp brought ' || left(btrim(st.name), 40) || ' back as an owner, after a call. The other owners need a new sign-in code. '
        || 'Not right? Email contact@mettleup.fit.', '/settings/people');
  end loop;
  return jsonb_build_object('name', st.name, 'phone', st.phone, 'branches', v_back, 'othersOut', v_out);
end $$;
revoke all on function public.hq_restore_owner(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.hq_restore_owner(text, uuid, uuid, text) to service_role;

-- 0026's hq_gym. Changed (0193): newPins (the 5 newest requests of the last 14 days of this gym's people, also when an
-- owner asked in another branch) and removedOwners (30 days, no live owner login with that number). Never a hash or a key.
create or replace function public.hq_gym(p_actor text, p_gym uuid)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  perform public._hq_guard();
  if not exists (select 1 from public.gyms where gym_id = p_gym) then raise exception 'GONE'; end if;
  out := public._hq_gym_counts(p_gym) || jsonb_build_object(
    'owners', coalesce((select jsonb_agg(jsonb_build_object('staffId', s.staff_id, 'name', s.name, 'phone', s.phone)
                                         order by s.created_at)
                          from public.gym_staff s where s.gym_id = p_gym and s.role = 'owner' and s.removed_at is null), '[]'::jsonb),
    'recentHq', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'actor', a.actor, 'action', a.action, 'reason', a.reason)
                                           order by a.at desc)
                            from (select * from public.hq_audit where gym_id = p_gym order by at desc limit 20) a), '[]'::jsonb),
    'newPins', coalesce((select jsonb_agg(jsonb_build_object('name', q.name, 'device', q.device, 'askedAt', q.asked_at,
                                            'startsAt', q.starts_at, 'endsAt', q.ends_at, 'startedAt', q.started_at,
                                            'state', case when q.state = 'waiting' and q.starts_at <= now() then 'ready' else q.state end,
                                            'how', q.how, 'newNumber', q.new_number) order by q.asked_at desc)
                           from (select w.*, l.name
                                   from public.gym_new_pin_waits w join public.gym_staff l on l.staff_id = w.staff_id
                                  where w.asked_at > now() - interval '14 days'
                                    and (w.state in ('started', 'stopped') or (w.state = 'waiting' and w.ends_at > now()))
                                    and (l.gym_id = p_gym
                                         or (l.role = 'owner' and l.gym_id = any(public._branch_ids(p_gym))
                                             and exists (select 1 from public.gym_staff s
                                                          where s.gym_id = p_gym and s.role = 'owner' and s.phone = l.phone)))
                                  -- A start that moved the number is never pushed off the list.
                                  order by (w.state = 'started' and w.new_number) desc, w.asked_at desc limit 5) q), '[]'::jsonb),
    'removedOwners', coalesce((select jsonb_agg(jsonb_build_object('staffId', q.staff_id, 'name', q.name, 'phone', q.phone,
                                                  'removedAt', q.removed_at) order by q.removed_at desc)
                                 from (select distinct on (s.phone) s.staff_id, s.name, s.phone, s.removed_at
                                         from public.gym_staff s
                                        where s.gym_id = p_gym and s.role = 'owner' and s.removed_at > now() - interval '30 days'
                                          and not exists (select 1 from public.gym_staff o
                                                           where o.gym_id = p_gym and o.phone = s.phone and o.role = 'owner' and o.removed_at is null)
                                        order by s.phone, s.removed_at desc) q), '[]'::jsonb));
  perform public._hq_log(p_actor, 'view_gym', p_gym, null, '{}'::jsonb);
  return out;
end $$;
revoke all on function public.hq_gym(text, uuid) from public, anon, authenticated;
grant execute on function public.hq_gym(text, uuid) to service_role;

-- ------------------------------------------------------------------ triggers
-- A PIN set in any other way ("Set my PIN", a new gym) ends the open request of that login. _new_pin_start closes its own
-- request before it writes the PIN, so this finds nothing then.
create or replace function public._new_pin_wait_ends() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  update public.gym_new_pin_waits set state = 'replaced', pin_hash = null where staff_id = new.staff_id and state = 'waiting';
  return new;
end $$;
revoke all on function public._new_pin_wait_ends() from public, anon, authenticated;
drop trigger if exists gym_staff_pins_ends_wait on public.gym_staff_pins;
create trigger gym_staff_pins_ends_wait after insert or update of pin_hash on public.gym_staff_pins
  for each row execute function public._new_pin_wait_ends();

-- A removed person, or a desk person whose number changed: the known browsers end (the rows stay, so a shared computer
-- stays shared) and so does the open request. An owner's own number move keeps both.
create or replace function public._known_browser_ends() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  update public.gym_known_browsers set ended_at = now() where staff_id = new.staff_id and ended_at is null;
  update public.gym_new_pin_waits set state = 'stopped', pin_hash = null where staff_id = new.staff_id and state = 'waiting';
  return new;
end $$;
revoke all on function public._known_browser_ends() from public, anon, authenticated;
drop trigger if exists gym_staff_ends_known on public.gym_staff;
create trigger gym_staff_ends_known after update of phone, removed_at on public.gym_staff
  for each row when ((old.removed_at is null and new.removed_at is not null)
                     or (new.role = 'staff' and old.phone is distinct from new.phone))
  execute function public._known_browser_ends();

notify pgrst, 'reload schema';

commit;
