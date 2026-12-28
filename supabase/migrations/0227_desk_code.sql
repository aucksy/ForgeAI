-- 0227 R-1403 (F647): the front desk verifies the number of a new member with the code on her phone, while WhatsApp is down.
-- NOT APPLIED LIVE. CI only until the owner's yes naming it. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Apply after 0221. Plan: openspec/changes/desk-types-the-code. Test: supabase/tests/0227_desk_code.sql.
--
-- The desk's yes writes what the desk's yes to a typed number writes today (0048, 0105): the person on the list, and the name
-- of the staff person in gym_phone_links. It never writes phone_checked_at ("verified with WhatsApp").
--
-- NEW
--   desk_numbers                 one row for each yes: gym, number, person on the list, staff person, time. 2 days.
--   desk_code_who(key, at, sig)  {ok, gymId} | {error: SIGN_IN | PAUSED}. Only our own server asks (signature, as 0061).
--   desk_confirm_number(key, phone, person, nonce, at, sig)
--        {ok, name} | {error: SIGN_IN | PAUSED | NOT_ON_LIST | OLD (+ id, name) | IN_USE | WHO (+ people [{id, name}]) | LATER
--        | NO_MATCH}. The same question again gives the same yes. 40 yes a day for a gym, 3 an hour for a number.
--   _desk_proof(proof), _desk_in_use(gym, number), _member_claim_desk(member, proof): inner, no rights.
-- CHANGED, each with an exact text swap on its live text that must hit as often as said, else nothing changes
--   member_claim_phone            a proof with purpose 'desk' goes to _member_claim_desk; all under it is as before.
--   member_number_taken           also takes the number of a live desk proof.
--   owner_app_members             one column more: confirmed_by.
--   _test_person, owner_remove_test_member, gym_member_under18_delete: they know desk_numbers.
--   gym_phone_links               one column more: by_code, true only for a yes with the code. confirmed_by reads only these.
-- An older panel and an older app read what they read before.
-- When 0146, 0167, 0175 or 0210 runs again later, run this file again after it.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._phone_sig_ok(text, text)') is null or to_regprocedure('public._claim_recent_ok(public.crm_records)') is null
     or to_regprocedure('public._session_live(public.gym_sessions)') is null or to_regclass('public.gym_paid_waiting') is null
     or to_regprocedure('public._r1082_forget(uuid, uuid, bigint)') is null then
    raise exception '0227: apply 0061, 0133, 0167, 0178 and 0210 first';
  end if;
end $$;

-- ------------------------------------------------------------------ the mark of a yes with the code
alter table public.gym_phone_links add column if not exists by_code boolean not null default false;

-- ------------------------------------------------------------------ the table (RLS on, no rights)
create table if not exists public.desk_numbers (
  nonce      text primary key check (nonce ~ '^[0-9a-f]{32}$'),
  gym_id     uuid not null references public.gyms(gym_id) on delete cascade,
  phone      text not null check (phone ~ '^[6-9][0-9]{9}$'),
  roster_id  text not null check (length(roster_id) between 1 and 64),
  staff_id   uuid not null,
  staff_name text not null,
  at         timestamptz not null default now(),
  used_at    timestamptz
);
create index if not exists desk_numbers_gym on public.desk_numbers(gym_id, at desc);
create index if not exists desk_numbers_phone on public.desk_numbers(phone, at desc);
alter table public.desk_numbers enable row level security;
revoke all on table public.desk_numbers from public, anon, authenticated;
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('desk_numbers', 'age', 'at', 2, null, $n$Your gym's front desk confirmed your number: 2 days$n$)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- ------------------------------------------------------------------ inner functions (no rights)
-- The unused row of a desk proof, or an empty row. The proof is only looked at.
create or replace function public._desk_proof(p_proof text) returns public.desk_numbers
  language plpgsql volatile security definer set search_path = public as $$
declare d public.desk_numbers; ph text := public._phone_proof(p_proof, 'desk', false);
begin
  if ph is null then return d; end if;
  select * into d from public.desk_numbers x
   where x.nonce = split_part(p_proof, '.', 5) and x.phone = ph and x.used_at is null for update;
  return d;
end $$;
revoke all on function public._desk_proof(text) from public, anon, authenticated;

-- Is this number in use in the app already?
create or replace function public._desk_in_use(p_gym uuid, p_phone10 text) returns boolean
  language plpgsql volatile security definer set search_path = public, extensions as $$
declare k text; v_code text;
begin
  if exists (select 1 from public.gym_members m
              where m.gym_id = p_gym and m.left_at is null and m.phone_checked_at is not null
                and public._norm_phone(m.checkin_phone) = p_phone10) then
    return true;
  end if;
  select secret into k from public.phone_code_settings where id;
  if k is null then return true; end if;
  v_code := substr(encode(hmac('account:' || p_phone10, k, 'sha256'), 'hex'), 1, 40);
  if exists (select 1 from public.phone_code_settings s where s.id and v_code = any(s.owner_test_codes)) then return false; end if;
  perform public._phone_backups_tidy(v_code);
  return exists (select 1 from public.phone_backups b
                  where b.code = v_code and b.via = 'number' and b.retired_at is null and b.user_id is not null
                    and b.last_proved_at > now() - interval '90 days');
end $$;
revoke all on function public._desk_in_use(uuid, text) from public, anon, authenticated;

-- Her app joined the gym and gives the desk's yes: the same link as the desk's yes to a typed number.
create or replace function public._member_claim_desk(m public.gym_members, p_proof text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare g public.gyms; d public.desk_numbers;
begin
  select * into g from public.gyms where gym_id = m.gym_id;
  d := public._desk_proof(p_proof);
  if d.nonce is null or d.gym_id is distinct from m.gym_id or public._desk_in_use(m.gym_id, d.phone) then
    return jsonb_build_object('error', 'BAD_PROOF', 'gymName', g.name);
  end if;
  if not exists (select 1 from public.crm_records r
                  where r.gym_id = d.gym_id and r.kind = 'member' and r.id = d.roster_id and not r.deleted
                    and coalesce(r.data->>'archived', 'false') <> 'true'
                    and public._norm_phone(r.data->>'phone') = d.phone and public._claim_recent_ok(r)) then
    return jsonb_build_object('error', 'NOT_ON_ROSTER', 'gymName', g.name);
  end if;
  if public._phone_proof(p_proof, 'desk', true) is null then
    return jsonb_build_object('error', 'BAD_PROOF', 'gymName', g.name);
  end if;
  update public.desk_numbers set used_at = now() where nonce = d.nonce;
  update public.gym_members set checkin_phone = '+91' || d.phone, phone = '+91' || d.phone, roster_id = d.roster_id
   where member_id = m.member_id;
  -- 0104's guard forgets the person when only the number is new. She is still this person (as 0105's second step).
  update public.gym_members set roster_id = d.roster_id
   where member_id = m.member_id and roster_id is distinct from d.roster_id;
  update public.gym_phone_links
     set status = 'approved', by_code = true, decided_at = now(), decided_by = d.staff_id, decided_by_name = d.staff_name,
         roster_id = d.roster_id, phone = '+91' || d.phone
   where app_member = m.member_id and status = 'pending';
  if not found then
    insert into public.gym_phone_links(gym_id, app_member, roster_id, phone, status, by_code, decided_at, decided_by, decided_by_name)
      values (d.gym_id, m.member_id, d.roster_id, '+91' || d.phone, 'approved', true, now(), d.staff_id, d.staff_name);
  end if;
  return jsonb_build_object('ok', true, 'gymName', g.name);
end $$;
revoke all on function public._member_claim_desk(public.gym_members, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ our server asks
create or replace function public.desk_code_who(p_key text, p_at bigint, p_sig text) returns jsonb
  language plpgsql stable security definer set search_path = public, extensions as $$
declare st public.gym_staff; now_s bigint := extract(epoch from now())::bigint;
begin
  if p_at is null or abs(now_s - p_at) > 300
     or not public._phone_sig_ok('desk.who.' || p_at || '.' || coalesce(p_key, ''), p_sig) then
    raise exception 'BAD_SIG';
  end if;
  st := public._staff(p_key);
  if st.staff_id is null then return jsonb_build_object('error', 'SIGN_IN'); end if;
  if exists (select 1 from public.gyms g where g.gym_id = st.gym_id and g.status = 'suspended') then
    return jsonb_build_object('error', 'PAUSED');
  end if;
  return jsonb_build_object('ok', true, 'gymId', st.gym_id);
end $$;

create or replace function public.desk_confirm_number(p_key text, p_phone text, p_person text, p_nonce text, p_at bigint, p_sig text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  st public.gym_staff; d public.desk_numbers; l public.crm_records;
  ph text := public._norm_phone(p_phone); now_s bigint := extract(epoch from now())::bigint;
  pick text := nullif(btrim(coalesce(p_person, '')), ''); people jsonb; n int; who text;
begin
  if ph is null or p_at is null or abs(now_s - p_at) > 300 or coalesce(p_nonce, '') !~ '^[0-9a-f]{32}$'
     or not public._phone_sig_ok('desk.yes.' || p_at || '.' || p_nonce || '.' || ph || '.' || coalesce(p_person, '') || '.' || coalesce(p_key, ''), p_sig) then
    raise exception 'BAD_SIG';
  end if;
  st := public._staff(p_key);
  if st.staff_id is null then return jsonb_build_object('error', 'SIGN_IN'); end if;
  if exists (select 1 from public.gyms g where g.gym_id = st.gym_id and g.status = 'suspended') then
    return jsonb_build_object('error', 'PAUSED');
  end if;
  -- One after the other for a gym and for a number: two desks at once get one row, and the counts below are right.
  perform pg_advisory_xact_lock(hashtext('desk-gym:' || st.gym_id));
  perform pg_advisory_xact_lock(hashtext('desk-phone:' || ph));

  -- The same question again (a lost answer, a second tap, a second desk): the same yes.
  select * into d from public.desk_numbers where nonce = p_nonce for update;
  if d.nonce is not null then
    if d.gym_id <> st.gym_id or d.phone <> ph then return jsonb_build_object('error', 'NO_MATCH'); end if;
    if d.used_at is not null or pick is null or pick = d.roster_id then
      return jsonb_build_object('ok', true, 'name', public._desk_person_name(d.gym_id, d.roster_id));
    end if;
  end if;

  -- The people on this number that the app may open (0133's rule, the order of _r950_claimable).
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', public._desk_person_name(r.gym_id, r.id))
                            order by case when r.data->>'createdAt' ~ '^[0-9]{1,15}$' then (r.data->>'createdAt')::bigint end nulls last, r.id), '[]'::jsonb),
         count(*), min(r.id)
    into people, n, who
    from public.crm_records r
   where r.gym_id = st.gym_id and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
     and public._norm_phone(r.data->>'phone') = ph and public._claim_recent_ok(r);
  if n = 0 then
    select r.* into l from public.crm_records r
     where r.gym_id = st.gym_id and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
       and public._norm_phone(r.data->>'phone') = ph
     order by case when r.data->>'createdAt' ~ '^[0-9]{1,15}$' then (r.data->>'createdAt')::bigint end desc nulls last, r.id
     limit 1;
    if l.id is null then return jsonb_build_object('error', 'NOT_ON_LIST'); end if;
    return jsonb_build_object('error', 'OLD', 'id', l.id, 'name', public._desk_person_name(l.gym_id, l.id));
  end if;
  if public._desk_in_use(st.gym_id, ph) then return jsonb_build_object('error', 'IN_USE'); end if;
  if pick is not null and exists (select 1 from jsonb_array_elements(people) x where x->>'id' = pick) then
    who := pick;
  elsif n > 1 then
    return jsonb_build_object('error', 'WHO', 'people', people);
  end if;

  if d.nonce is not null then
    -- The desk tapped the other person before her app went on.
    update public.desk_numbers set roster_id = who, staff_id = st.staff_id, staff_name = coalesce(nullif(btrim(st.name), ''), 'Front desk')
     where nonce = p_nonce;
  else
    if (select count(*) from public.desk_numbers x where x.gym_id = st.gym_id and x.at > now() - interval '1 day') >= 40
       or (select count(*) from public.desk_numbers x where x.phone = ph and x.at > now() - interval '1 hour') >= 3 then
      return jsonb_build_object('error', 'LATER');
    end if;
    insert into public.desk_numbers(nonce, gym_id, phone, roster_id, staff_id, staff_name)
      values (p_nonce, st.gym_id, ph, who, st.staff_id, coalesce(nullif(btrim(st.name), ''), 'Front desk'));
  end if;
  return jsonb_build_object('ok', true, 'name', public._desk_person_name(st.gym_id, who));
end $$;

-- The name on the gym's list, as the desk knows it.
create or replace function public._desk_person_name(p_gym uuid, p_id text) returns text
  language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(btrim(r.data->>'fullName'), '') from public.crm_records r
                    where r.gym_id = p_gym and r.kind = 'member' and r.id = p_id), 'This member')
$$;
revoke all on function public._desk_person_name(uuid, text) from public, anon, authenticated;

revoke all on function public.desk_code_who(text, bigint, text) from public;
revoke all on function public.desk_confirm_number(text, text, text, text, bigint, text) from public;
grant execute on function public.desk_code_who(text, bigint, text) to anon, authenticated;
grant execute on function public.desk_confirm_number(text, text, text, text, bigint, text) to anon, authenticated;

-- ------------------------------------------------------------------ the live functions, by exact text
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0227: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;
create or replace function pg_temp.def(p_name text) returns text language plpgsql as $$
declare d text; n int;
begin
  select min(pg_get_functiondef(p.oid)), count(*) into d, n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = p_name;
  if n <> 1 then raise exception '0227: % found % time(s)', p_name, n; end if;
  -- A file that was pasted with Windows line ends keeps them in its functions (seen live, 0151). They mean nothing here.
  return replace(d, chr(13), '');
end $$;

do $mig$
declare d text;
begin
  d := pg_temp.def('member_claim_phone');
  if position('_member_claim_desk' in d) = 0 then
    execute pg_temp.swap(d, 'select * into g from public.gyms where gym_id = m.gym_id;',
      E'if split_part(coalesce(p_proof, ''''), ''.'', 2) = ''desk'' then return public._member_claim_desk(m, p_proof); end if;  -- 0227\n'
      || '  select * into g from public.gyms where gym_id = m.gym_id;', 1, 'claim');
  end if;

  d := pg_temp.def('member_number_taken');
  if position('_desk_proof' in d) = 0 then
    execute pg_temp.swap(d, 'ph := public._phone_proof(p_proof, ''member'', false);',
      'ph := coalesce(public._phone_proof(p_proof, ''member'', false), (public._desk_proof(p_proof)).phone);  -- 0227', 1, 'number question');
  end if;

  -- 1.3: the test buttons and her own delete know the new table.
  d := pg_temp.def('_test_person');
  if position('desk_numbers' in d) = 0 then
    execute pg_temp.swap(d, E'      select pl.phone from public.gym_phone_links pl\n',
      E'      select dn.phone from public.desk_numbers dn where dn.gym_id = p_gym and dn.roster_id = p_list  -- 0227\n'
      || E'      union all\n      select pl.phone from public.gym_phone_links pl\n', 1, 'test person');
  end if;
  d := pg_temp.def('owner_remove_test_member');
  if position('desk_numbers' in d) = 0 then
    execute pg_temp.swap(d, 'delete from public.gym_phone_links where gym_id = g and (roster_id = l.id or app_member = any(apps));',
      E'delete from public.gym_phone_links where gym_id = g and (roster_id = l.id or app_member = any(apps));\n'
      || '  delete from public.desk_numbers where gym_id = g and (roster_id = l.id or (n is not null and not shared and phone = n));  -- 0227', 1, 'remove');
  end if;
  d := pg_temp.def('gym_member_under18_delete');
  if position('desk_numbers' in d) = 0 then
    execute pg_temp.swap(d, 'delete from public.member_pending_phones where member_id = m.member_id;',
      E'delete from public.member_pending_phones where member_id = m.member_id;\n'
      || '  delete from public.desk_numbers where gym_id = m.gym_id and phone = public._norm_phone(m.checkin_phone);  -- 0227', 1, 'her delete');
  end if;

  -- 1.4: who confirmed the number. A new column needs a new function; its text stays, with two swaps.
  d := pg_temp.def('owner_app_members');
  if position('confirmed_by' in d) = 0 then
    d := pg_temp.swap(d, 'not_twin_of uuid[])', 'not_twin_of uuid[], confirmed_by text)', 1, 'list column');
    d := pg_temp.swap(d, 'where t.older_id = m.member_id), ''{}''::uuid[])',
      E'where t.older_id = m.member_id), ''{}''::uuid[]),\n'
      || E'         -- 0227: the staff person who said yes to this number; empty once WhatsApp verified it.\n'
      || E'         case when m.phone_checked_at is null and m.roster_id is not null then\n'
      || E'           (select nullif(q.decided_by_name, ''Number checked'') from public.gym_phone_links q\n'
      || E'             where q.app_member = m.member_id and q.status = ''approved'' and q.by_code\n'
      || E'               and public._norm_phone(q.phone) = public._norm_phone(m.checkin_phone)\n'
      || E'             order by q.decided_at desc limit 1) end', 1, 'list value');
    drop function public.owner_app_members(text);
    execute d;
    revoke all on function public.owner_app_members(text) from public;
    grant execute on function public.owner_app_members(text) to anon, authenticated;
  end if;
end $mig$;

reset lock_timeout;
notify pgrst, 'reload schema';
