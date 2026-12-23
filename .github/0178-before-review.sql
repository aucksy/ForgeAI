-- 0178 (R-1221, F550, OpenSpec change caller-address-is-real, 23 Dec 2026). NOT APPLIED until the owner's yes.
-- Safe to run twice. Test: supabase/tests/0178_caller_address_and_idle_sign_ins.sql.
--
-- A. THE CALLER'S TRUE ADDRESS. Every call of the panel and the member app comes through our own server (/sb), so this
--    server saw one address for every gym in India: 5 new gyms an hour for all of them together, and a stranger's wrong
--    codes counted as the owner's. Now our server signs the caller's address (deploy/panel/proxy.js, header x-mu-caller,
--    the secret of 0061) and _caller_ip() reads it. A call without our server counts by cf-connecting-ip, as before.
--    x-forwarded-for is no longer read: a caller can type it.
-- B. A SIGN-IN THAT NOBODY USES FOR 30 DAYS ENDS. gym_sessions.used_at moves when the panel loads records (crm_pull) or
--    asks who it is (staff_me), at most once an hour. Every sign-in of today starts with 30 full days. Old owner keys
--    and web alerts (_web_push_live, 0076) do not change.
-- C. A PLANNED PLAN CHANGE DOES NOT WAIT FOR ONLINE BUYING. hq_plan_changes_due() is the first part of 0063's
--    hq_billing_daily, on its own; HQ's nightly job calls it always (deploy/hq/billing.js).
--
-- NEW:     gym_sessions.used_at, _ip_form(text), _session_live(gym_sessions), hq_plan_changes_due(timestamptz).
-- CHANGED: (each body is whole, from the file named; the changed lines are marked 0178)
--          _caller_ip (0011), _staff, _owner_gym, _new_session (0010), owner_people (0122), crm_pull (0028),
--          staff_me (0048), staff_key_status (0022: new answer 'idle').
--
-- UNDO, in this order:
--   1. The unused sign-ins end for good (else the sign-in of a lost phone comes back):
--        update public.gym_sessions set ended_at = now()
--         where ended_at is null and used_at < now() - interval '30 days';
--   2. Run the old "create or replace function" of the 8 changed functions again, from these files:
--        0011_signin_fixes.sql: _caller_ip.   0010_signin_and_records.sql: _staff, _owner_gym, _new_session.
--        0122_change_number.sql: owner_people.   0028_hq_breakglass_and_logs.sql: crm_pull.
--        0048_security_fixes.sql: staff_me.   0022_key_status.sql: staff_key_status.
--   3. drop function if exists public._session_live(public.gym_sessions);
--      drop function if exists public._ip_form(text);
--      drop function if exists public.hq_plan_changes_due(timestamptz);
--      notify pgrst, 'reload schema';
--   The column used_at stays.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ A. the caller's true address
-- One form for one caller, or null when the text is not an address. IPv4: without a mask. An IPv4 inside IPv6
-- (::ffff:1.2.3.4): that IPv4. Any other IPv6: its first 64 bits, because one phone changes the other half itself.
create or replace function public._ip_form(p text) returns text
  language plpgsql immutable set search_path = public as $$
declare i inet;
begin
  i := btrim(p)::inet;
  if family(i) = 4 then return host(i); end if;
  if i << '::ffff:0:0/96'::inet then return host('0.0.0.0'::inet + (i - '::ffff:0.0.0.0'::inet)); end if;
  return network(set_masklen(i, 64))::text;
exception when others then
  return null;  -- quiet: not an address
end $$;

-- 0011's _caller_ip. Changed (0178): the address that our own server signed comes first; x-forwarded-for is not read;
-- one form for each address. Never an error, because a sign-in must not fail here. '' = no address at all.
create or replace function public._caller_ip() returns text
  language plpgsql stable set search_path = public as $$
declare h json; p text[]; ip text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    h := null;
  end;
  -- 0178: x-mu-caller = v1|<ip>|<unix seconds>|<signature>, at most 300 seconds old.
  begin
    p := string_to_array(h->>'x-mu-caller', '|');
    if array_length(p, 1) = 4 and p[1] = 'v1' and p[3] ~ '^[0-9]{10}$'
       and abs(extract(epoch from now()) - p[3]::bigint) <= 300
       and public._phone_sig_ok('caller|' || p[2] || '|' || p[3], p[4]) then
      ip := public._ip_form(p[2]);
    end if;
  exception when others then
    ip := null;  -- quiet: the address that Cloudflare saw counts
  end;
  if ip is not null then return ip; end if;
  -- 0178: set by the gym server's own Cloudflare; a caller cannot type it.
  begin
    return coalesce(public._ip_form(h->>'cf-connecting-ip'), '');
  exception when others then
    return '';
  end;
end $$;

-- ------------------------------------------------------------------ B. a sign-in ends after 30 days with no use
alter table public.gym_sessions add column if not exists used_at timestamptz not null default now();

-- Not signed out, and used in the last 30 days.
create or replace function public._session_live(x public.gym_sessions) returns boolean
  language sql stable set search_path = public as $$
  select x.ended_at is null and x.used_at > now() - interval '30 days'
$$;

-- 0010's _staff. Changed: _session_live.
create or replace function public._staff(p_key text) returns public.gym_staff
  language plpgsql stable security definer set search_path = public as $$
declare st public.gym_staff;
begin
  select s.* into st
    from public.gym_sessions x join public.gym_staff s on s.staff_id = x.staff_id
   where x.key_hash = public._hash_key(p_key) and public._session_live(x) and s.removed_at is null;  -- 0178
  return st;
end $$;

-- 0010's _owner_gym. Changed: _session_live.
create or replace function public._owner_gym(p_key text) returns uuid
  language plpgsql stable security definer set search_path = public as $$
declare g uuid;
begin
  select gym_id into g from public.gym_owner_keys where key_hash = public._hash_key(p_key);
  if g is null then
    select s.gym_id into g
      from public.gym_sessions x join public.gym_staff s on s.staff_id = x.staff_id
     where x.key_hash = public._hash_key(p_key) and public._session_live(x) and s.removed_at is null;  -- 0178
  end if;
  if g is null then raise exception 'BAD_KEY'; end if;
  return g;
end $$;

-- 0010's _new_session (10 live devices each). Changed: an unused sign-in goes first, never the desk in daily use.
create or replace function public._new_session(p_staff uuid, p_device text) returns text
  language plpgsql volatile security definer set search_path = public, extensions as $$
declare k text := public._new_key();
begin
  insert into public.gym_sessions(staff_id, key_hash, device)
    values (p_staff, public._hash_key(k), left(nullif(btrim(coalesce(p_device, '')), ''), 80));
  update public.gym_sessions set ended_at = now()
   where session_id in (select session_id from public.gym_sessions
                         where staff_id = p_staff and ended_at is null
                         order by public._session_live(gym_sessions) desc, used_at desc, created_at desc offset 10);  -- 0178
  return k;
end $$;

-- 0122's owner_people. Changed: 'devices' counts live sign-ins only.
create or replace function public.owner_people(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._people_admin(p_key); me uuid := (public._staff(p_key)).staff_id;
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'staffId', s.staff_id, 'name', s.name, 'phone', s.phone, 'role', s.role,
             'createdAt', s.created_at, 'me', s.staff_id = me,
             'devices', (select count(*) from public.gym_sessions x where x.staff_id = s.staff_id and public._session_live(x)),  -- 0178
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

-- 0028's crm_pull. Changed: it marks the sign-in as used (every open panel asks it, all roles).
create or replace function public.crm_pull(p_key text, p_since bigint)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); gr public.gyms; since bigint := greatest(coalesce(p_since, 0), 0);
begin
  -- 0178: this sign-in is in use (at most one write an hour). last_seen_at too: "Forgot PIN" (0123) and HQ read it.
  update public.gym_sessions set used_at = now(), last_seen_at = now()
   where key_hash = public._hash_key(p_key) and ended_at is null and used_at < now() - interval '1 hour';
  select * into gr from public.gyms where gym_id = g;
  -- 0028: who pulled the whole copy, from where (the access log, 1 year).
  if since = 0 then
    insert into public.gym_access_log(gym_id, staff_id, person, action, ip)
      select g, s.staff_id, coalesce(s.name, 'Owner (old owner key)'), 'pull_all', public._caller_ip()
        from public._staff(p_key) s;
  end if;
  return jsonb_build_object(
    'version', gr.crm_version,
    'gym', jsonb_build_object('gymId', gr.gym_id, 'name', gr.name, 'joinCode', gr.join_code, 'createdAt', gr.created_at),
    'records', coalesce((
      select jsonb_agg(jsonb_build_object('k', r.kind, 'id', r.id, 'd', case when r.deleted then null else r.data end, 'x', r.deleted)
                       order by r.version, r.kind, r.id)
        from public.crm_records r
       where r.gym_id = g and r.version > since and (since > 0 or not r.deleted)), '[]'::jsonb));
end $$;

-- 0048's staff_me. Changed: it marks the sign-in as used.
create or replace function public.staff_me(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key); gr public.gyms;
begin
  update public.gym_sessions set last_seen_at = now()
   where key_hash = public._hash_key(p_key) and ended_at is null and last_seen_at < now() - interval '5 minutes';
  -- 0178: this sign-in is in use (at most one write an hour). last_seen_at too: "Forgot PIN" (0123) and HQ read it.
  update public.gym_sessions set used_at = now(), last_seen_at = now()
   where key_hash = public._hash_key(p_key) and ended_at is null and used_at < now() - interval '1 hour';
  select * into gr from public.gyms where gym_id = g;
  return jsonb_build_object('gymId', gr.gym_id, 'name', gr.name, 'joinCode', gr.join_code,
    'person', case when st.staff_id is null then null else public._person_json(st) end,
    -- 0048: a gym with nobody signed up (a demo) has no people; the Worker gives it no AI matching.
    'hasPeople', exists (select 1 from public.gym_staff s where s.gym_id = gr.gym_id and s.removed_at is null));
end $$;

-- 0022's staff_key_status. Changed: 'idle' = this device was not used for 30 days ('removed' and 'signed_out' win).
create or replace function public.staff_key_status(p_key text)
  returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when s.removed_at is not null then 'removed'
                when x.ended_at is not null then 'signed_out'
                when not public._session_live(x) then 'idle'  -- 0178
                else 'live' end
      from public.gym_sessions x join public.gym_staff s on s.staff_id = x.staff_id
     where x.key_hash = public._hash_key(p_key)
     limit 1), 'unknown')
$$;

-- ------------------------------------------------------------------ C. planned plan changes, every night
-- The first part of 0063's hq_billing_daily, unchanged: a Starter bought while Pro was paid for starts when the Pro
-- days end. A lifetime gym keeps its plan. -> {"moved": n}
create or replace function public.hq_plan_changes_due(p_now timestamptz default now())
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare moved int := 0;
begin
  perform public._hq_guard();
  perform set_config('forgeai.hq', 'on', true);
  with d as (delete from public.gym_plan_changes pc where pc.from_at <= p_now returning pc.gym_id, pc.plan)
  update public.gyms x set plan = d.plan from d where x.gym_id = d.gym_id and x.billing is distinct from 'lifetime';
  get diagnostics moved = row_count;
  perform set_config('forgeai.hq', 'off', true);
  return jsonb_build_object('moved', moved);
end $$;

-- ------------------------------------------------------------------ grants
-- create or replace keeps the grants of the 8 changed functions; the internal ones are for nobody.
revoke all on function public._ip_form(text)                          from public, anon, authenticated;
revoke all on function public._session_live(public.gym_sessions)      from public, anon, authenticated;
revoke all on function public.hq_plan_changes_due(timestamptz)        from public, anon, authenticated;
grant execute on function public.hq_plan_changes_due(timestamptz)     to service_role;

-- PostgREST learns the new function at once (instead of on its next schema reload).
notify pgrst, 'reload schema';
