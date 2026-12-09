-- 0147 R-950: "Not on the gym's list" is never a dead end (owner, 9 Dec 2026 ~23:35 IST, prototype ef9e5b51 approved:
-- "now you can get to building it"). Design: docs/designs/R-950.md (build decisions B1-B12, G2 round 3 folded in).
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0133 (it uses
-- _claim_recent_ok), 0105 (_sure_roster), 0077/0089 (join online), 0054/0073 (member pop-ups), 0061 (proofs), 0080
-- (_gym_details, gym_pages).
-- Test: supabase/tests/0950_front_desk.sql (CI runs it after every migration; pasted into the SQL Editor it always ends
-- in an error and so changes nothing).
--
-- NOTHING THAT EXISTS CHANGES what it answers to an older app: member_claim_phone is untouched; member_membership only
-- gains keys (joinWaiting; the desk when no plan runs today).
--
-- NEW, for the app (anon, with the member key):
--   member_not_on_list(key, proof, adult) -> {ok, gymName, onList, joinOpen, deskPhone?, deskWhatsApp?, deskLimited?}
--       Asked right after member_claim_phone answered NOT_ON_ROSTER. The proof is only looked at. It is refused with
--       CLAIMABLE when the claim would link the number after all. onList: the number is on the gym's list (an old
--       record the 0133 rule does not link, or archived): the app shows no "Become a member" (the join page would say
--       "already a member here"). The desk: the gym's number ('+91' + 10 digits, mobile or a landline typed with its
--       0 and STD code); deskWhatsApp when the owner says it is on WhatsApp (gym details phoneWhatsApp; unset = the
--       web page's own WhatsApp switch) and it starts 6-9. Daily limit: at most 5 different proofs a day for one
--       number get the desk (a repeat with the same proof is free); then deskLimited.
--       adult true: the proven number is kept as PENDING (member_pending_phones, 30 days), never on her app link,
--       so nothing shows to the gym and no list record is linked until member_relink finds one the claim rule allows.
--       adult false (under 18): nothing is kept.
--   member_relink(key) -> {ok, linked} | {error}
--       The Gym tab, while she waits: her pending proven number is linked once the gym's list has a record with it
--       that the 0133 rule allows (the desk made her a member from her online request, or added this number to her
--       record). Exactly the found claim's effect (number on her link, the remembered person by 0105's sure rule, a
--       waiting desk request closed). No second WhatsApp check.
--   member_join_ticket(key, proof, adult, first, last) -> {ok, ticket, joinCode} | {error: BAD_PROOF | ADULT | CLOSED |
--       MEMBER | TOO_MANY | NO_GYM}
--       "Become a member": an opaque one-use ticket (48 hex, 15 minutes, only its SHA-256 kept, at most 5 a day per
--       app member). The app opens the join page with it after # (never sent to a server, never the number).
--   self_join_ticket(code, ticket) -> {ok, phone, proof, expiresAt, adult, firstName, lastName} | {error: BAD_TICKET}
--       The join page, once (a repeat within 2 minutes gives the same answer again, for a reload): a fresh 'join' proof
--       of the same number (0061's format and secret), 19 minutes.
-- NEW, inside:
--   member_desk_reveals (SHA-256 of the number, the proof's nonce, gym, time; 2 days), member_pending_phones (30 days),
--   join_tickets (15 minutes, kept 1 day): RLS on, no grants. Cleared by the nightly keep-rules job (0136 keep_rules).
--   member_membership: NOT_ON_ROSTER + joinWaiting {planName, startsOn} while an open "Joined online" enquiry with her
--     number waits (30 days); the answer + the desk when no plan runs today ("Your plan has ended": Contact the desk).
--   D2 trigger: the desk sells the FIRST plan (starting no earlier than 7 days ago) to a list member; every app member at
--     the gym with a PENDING proven number equal to that member's, and whose name 0105's sure rule picks for it, is
--     linked and gets one pop-up "Welcome! You are a member now. Your <plan> plan starts on <day>." (0054's sender, only
--     while "Messages from my gym" is on).
--   member_push_notes kind 'joined' (the check rebuilt from what it is now).
-- Undo: delete the 3 keep_rules rows; drop trigger crm_records_r950_joined on public.crm_records; drop
--   the functions above and _r950_*; drop the 3 tables; re-run 0055 then 0103's member_membership swaps; put the kind
--   check back without 'joined'.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ tables (RLS on, no grants)
create table if not exists public.member_desk_reveals (
  phone_hash text not null check (phone_hash ~ '^[0-9a-f]{64}$'),
  nonce      text not null,
  gym_id     uuid not null references public.gyms(gym_id) on delete cascade,
  at         timestamptz not null default now(),
  primary key (phone_hash, nonce)
);
alter table public.member_desk_reveals enable row level security;
revoke all on public.member_desk_reveals from public, anon, authenticated;

create table if not exists public.member_pending_phones (
  member_id uuid primary key references public.gym_members(member_id) on delete cascade,
  gym_id    uuid not null references public.gyms(gym_id) on delete cascade,
  phone     text not null check (phone ~ '^[6-9][0-9]{9}$'),
  at        timestamptz not null default now()
);
create index if not exists member_pending_phones_gym on public.member_pending_phones(gym_id, phone);
alter table public.member_pending_phones enable row level security;
revoke all on public.member_pending_phones from public, anon, authenticated;

create table if not exists public.join_tickets (
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  gym_id      uuid not null references public.gyms(gym_id) on delete cascade,
  member_id   uuid references public.gym_members(member_id) on delete cascade,
  phone       text not null check (phone ~ '^[6-9][0-9]{9}$'),
  first_name  text not null default '' check (length(first_name) <= 40),
  last_name   text not null default '' check (length(last_name) <= 40),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  answer      jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists join_tickets_member on public.join_tickets(member_id, created_at desc);
alter table public.join_tickets enable row level security;
revoke all on public.join_tickets from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers (no grants)
-- The gym's number as a dialable '+91' + 10 digits, or null. A mobile: 10 digits starting 6-9 (with +91, 91 or 0).
-- A landline: typed with its 0 and STD code ("022 2345 6789", "080-12345678"). PURE.
create or replace function public._desk_phone(p text) returns text
  language plpgsql immutable set search_path = public as $$
declare d text := regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g');
begin
  if length(d) = 12 and left(d, 2) = '91' then d := substr(d, 3);
  elsif length(d) = 13 and left(d, 3) = '091' then d := substr(d, 4);
  end if;
  if d ~ '^[6-9][0-9]{9}$' then return '+91' || d; end if;
  if d ~ '^0[1-9][0-9]{9}$' then return '+91' || substr(d, 2); end if;  -- a mobile with a 0, or a landline + STD
  return null;
end $$;

-- The gym's front desk: {deskPhone, deskWhatsApp} or {} when no usable number is saved. WhatsApp: the owner's own
-- switch (gym details phoneWhatsApp; never set = the web page's WhatsApp switch), and only a number starting 6-9 (a
-- number starting 1-5 is a landline; "0 80..." could be either, so the owner's switch decides).
create or replace function public._desk_contact(p_gym uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare d jsonb := public._gym_details(p_gym); ph text; wa boolean;
begin
  ph := public._desk_phone(d->>'phone');
  if ph is null then return '{}'::jsonb; end if;
  wa := case when d->>'phoneWhatsApp' in ('true', 'false') then (d->>'phoneWhatsApp')::boolean
             else coalesce((select p.whatsapp from public.gym_pages p where p.gym_id = p_gym), false) end;
  return jsonb_build_object('deskPhone', ph, 'deskWhatsApp', wa and substr(ph, 4, 1) ~ '[6-9]');
end $$;
revoke all on function public._desk_contact(uuid) from public, anon, authenticated;

-- Is this number on the gym's list at all (not archived)? Then the join page would answer MEMBER.
create or replace function public._r950_on_list(p_gym uuid, p_phone10 text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.crm_records r
                  where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
                    and coalesce(r.data->>'archived', 'false') <> 'true'
                    and public._norm_phone(r.data->>'phone') = p_phone10)
$$;
revoke all on function public._r950_on_list(uuid, text) from public, anon, authenticated;

-- The list record the claim would link (0133's rule), or null.
create or replace function public._r950_claimable(p_gym uuid, p_phone10 text) returns text
  language sql stable security definer set search_path = public as $$
  select r.id from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
     and coalesce(r.data->>'archived', 'false') <> 'true'
     and public._norm_phone(r.data->>'phone') = p_phone10 and public._claim_recent_ok(r)
   order by case when r.data->>'createdAt' ~ '^[0-9]{1,15}$' then (r.data->>'createdAt')::bigint end nulls last, r.id
   limit 1
$$;
revoke all on function public._r950_claimable(uuid, text) from public, anon, authenticated;

-- The found claim's effect (0068 + 0105): the number on her link, the sure person remembered, a desk request closed.
create or replace function public._r950_link(p_member uuid, p_gym uuid, p_phone10 text) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare nm text;
begin
  select name into nm from public.gym_members where member_id = p_member;
  update public.gym_members
     set checkin_phone = '+91' || p_phone10, phone = '+91' || p_phone10, phone_checked_at = now()
   where member_id = p_member;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'gym_members' and column_name = 'roster_id') then
    execute 'update public.gym_members set roster_id = coalesce(public._sure_roster($1, $2, $3, true), roster_id)'
         || ' where member_id = $4' using p_gym, p_phone10, nm, p_member;
  end if;
  update public.gym_phone_links
     set status = 'approved', decided_at = now(), decided_by = null, decided_by_name = 'Number checked'
   where app_member = p_member and status = 'pending';
  delete from public.member_pending_phones where member_id = p_member;
end $$;
revoke all on function public._r950_link(uuid, uuid, text) from public, anon, authenticated;

-- Her "Joined online" request waiting at the desk (an open enquiry with her number and a selfJoin block, 30 days).
-- No paid state: online payments are known to the panel Worker, not here (G2 promises 9).
create or replace function public._join_waiting(p_gym uuid, p_phone10 text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object('joinWaiting', jsonb_build_object(
             'planName', e.data->'selfJoin'->>'planName', 'startsOn', e.data->'selfJoin'->>'startsOn'))
      from public.crm_records e
     where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
       and coalesce(e.data->>'status', 'open') = 'open'
       and jsonb_typeof(e.data->'selfJoin') = 'object'
       and public._norm_phone(e.data->>'phone') = p_phone10
       and e.updated_at > now() - interval '30 days'
     order by e.updated_at desc limit 1), '{}'::jsonb)
$$;
revoke all on function public._join_waiting(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ the app: not on the list
create or replace function public.member_not_on_list(p_key text, p_proof text, p_adult boolean)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  m public.gym_members := public._member(p_key);
  g public.gyms; ph text; c jsonb; n int; h text;
  v_nonce text := split_part(coalesce(p_proof, ''), '.', 5);
begin
  select * into g from public.gyms where gym_id = m.gym_id;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  ph := public._phone_proof(p_proof, 'member', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF', 'gymName', g.name); end if;
  if public._r950_claimable(g.gym_id, ph) is not null then
    return jsonb_build_object('error', 'CLAIMABLE', 'gymName', g.name);
  end if;
  c := public._desk_contact(g.gym_id);
  if c ? 'deskPhone' then
    h := encode(digest(ph, 'sha256'), 'hex');
    perform pg_advisory_xact_lock(hashtext('r950-desk:' || h));
    if not exists (select 1 from public.member_desk_reveals where phone_hash = h and nonce = v_nonce) then
      select count(*) into n from public.member_desk_reveals where phone_hash = h and at > now() - interval '1 day';
      if n >= 5 then
        c := jsonb_build_object('deskLimited', true);
      else
        insert into public.member_desk_reveals(phone_hash, nonce, gym_id) values (h, v_nonce, g.gym_id);
      end if;
    end if;
  end if;
  if p_adult is true then
    insert into public.member_pending_phones(member_id, gym_id, phone) values (m.member_id, g.gym_id, ph)
      on conflict (member_id) do update set gym_id = excluded.gym_id, phone = excluded.phone, at = now();
  else
    delete from public.member_pending_phones where member_id = m.member_id;
  end if;
  return c || jsonb_build_object('ok', true, 'gymName', g.name,
                                 'onList', public._r950_on_list(g.gym_id, ph),
                                 'joinOpen', not public._self_join_closed(g));
end $$;

create or replace function public.member_relink(p_key text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare m public.gym_members := public._member(p_key); pp public.member_pending_phones;
begin
  if m.member_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  select * into pp from public.member_pending_phones
   where member_id = m.member_id and gym_id = m.gym_id and at > now() - interval '30 days';
  if pp.member_id is null then return jsonb_build_object('ok', true, 'linked', false); end if;
  if public._r950_claimable(m.gym_id, pp.phone) is null then return jsonb_build_object('ok', true, 'linked', false); end if;
  perform public._r950_link(m.member_id, m.gym_id, pp.phone);
  return jsonb_build_object('ok', true, 'linked', true);
end $$;

-- ------------------------------------------------------------------ "Become a member": the ticket
create or replace function public.member_join_ticket(p_key text, p_proof text, p_adult boolean,
                                                     p_first text default '', p_last text default '')
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  m public.gym_members := public._member(p_key);
  g public.gyms; ph text; t text; n int;
begin
  select * into g from public.gyms where gym_id = m.gym_id;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  ph := public._phone_proof(p_proof, 'member', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  if p_adult is not true then return jsonb_build_object('error', 'ADULT'); end if;
  if public._self_join_closed(g) then return jsonb_build_object('error', 'CLOSED'); end if;
  if public._r950_on_list(g.gym_id, ph) then return jsonb_build_object('error', 'MEMBER'); end if;
  select count(*) into n from public.join_tickets where member_id = m.member_id and created_at > now() - interval '1 day';
  if n >= 5 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  t := encode(gen_random_bytes(24), 'hex');
  insert into public.join_tickets(ticket_hash, gym_id, member_id, phone, first_name, last_name, expires_at)
    values (encode(digest(t, 'sha256'), 'hex'), g.gym_id, m.member_id, ph,
            left(btrim(regexp_replace(coalesce(p_first, ''), '\s+', ' ', 'g')), 40),
            left(btrim(regexp_replace(coalesce(p_last, ''), '\s+', ' ', 'g')), 40),
            now() + interval '15 minutes');
  insert into public.member_pending_phones(member_id, gym_id, phone) values (m.member_id, g.gym_id, ph)
    on conflict (member_id) do update set gym_id = excluded.gym_id, phone = excluded.phone, at = now();
  return jsonb_build_object('ok', true, 'ticket', t, 'joinCode', g.join_code);
end $$;

create or replace function public.self_join_ticket(p_code text, p_ticket text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  tk public.join_tickets; g public.gyms; k text; exp bigint; nonce text; body text; a jsonb;
begin
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('error', 'BAD_TICKET'); end if;
  select * into g from public.gyms where join_code = upper(btrim(coalesce(p_code, '')));
  if g.gym_id is null then return jsonb_build_object('error', 'BAD_TICKET'); end if;
  select * into tk from public.join_tickets
   where ticket_hash = encode(digest(p_ticket, 'sha256'), 'hex') and gym_id = g.gym_id for update;
  if tk.ticket_hash is null then return jsonb_build_object('error', 'BAD_TICKET'); end if;
  -- A reload within 2 minutes of the swap gets the same answer; after that, or unused past 15 minutes: refused.
  if tk.used_at is not null then
    if tk.used_at > now() - interval '2 minutes' and tk.answer is not null then return tk.answer; end if;
    return jsonb_build_object('error', 'BAD_TICKET');
  end if;
  if tk.expires_at <= now() then return jsonb_build_object('error', 'BAD_TICKET'); end if;
  select secret into k from public.phone_code_settings where id;
  if k is null then return jsonb_build_object('error', 'BAD_TICKET'); end if;
  exp := extract(epoch from now())::bigint + 1140;
  nonce := encode(gen_random_bytes(16), 'hex');
  body := 'v1.join.' || tk.phone || '.' || exp || '.' || nonce;
  a := jsonb_build_object('ok', true, 'phone', tk.phone,
                          'proof', body || '.' || encode(hmac(body, k, 'sha256'), 'hex'),
                          'expiresAt', exp * 1000, 'adult', true,
                          'firstName', tk.first_name, 'lastName', tk.last_name);
  update public.join_tickets set used_at = now(), answer = a where ticket_hash = tk.ticket_hash;
  return a;
end $$;

-- ------------------------------------------------------------------ member_membership: waiting, and the desk
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0147: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_membership';
  if position('_join_waiting' in d) = 0 then
    d := pg_temp.swap(d, 'return jsonb_build_object(''error'', ''NOT_ON_ROSTER'', ''gymName'', g.name);',
                         'return jsonb_build_object(''error'', ''NOT_ON_ROSTER'', ''gymName'', g.name)'
                      || ' || public._join_waiting(g.gym_id, ph);', 1, 'membership not on list');
    d := pg_temp.swap(d, '''pass'', pass);',
                         '''pass'', pass) || case when cur is null then public._desk_contact(g.gym_id) else ''{}''::jsonb end;',
                      1, 'membership desk');
    execute d;
  end if;
end $mig$;

-- ------------------------------------------------------------------ D2: "You are a member now"
do $$
declare def text; kinds text[];
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c
   where c.conrelid = 'public.member_push_notes'::regclass and c.conname = 'member_push_notes_kind_check';
  if def is null or position('''joined''' in def) > 0 then return; end if;
  select array_agg(m[1]) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') m;
  execute 'alter table public.member_push_notes drop constraint member_push_notes_kind_check';
  execute format('alter table public.member_push_notes add constraint member_push_notes_kind_check check (kind in (%s))',
                 (select string_agg(quote_literal(k), ', ') from unnest(kinds || array['joined']) k));
end $$;

-- Never stands in the gym's way: any failure is a warning only.
create or replace function public._r950_joined() returns trigger
  language plpgsql security definer set search_path = public as $$
declare r public.crm_records; ph text; am record; plan text; starts date;
begin
  if new.deleted or coalesce(new.data->>'cancelled', 'false') = 'true' then return new; end if;
  starts := public._iso_day(new.data->>'startsOn');
  -- An old plan typed in later (an import, a back-dated sale) is not "you are a member now".
  if starts is null or starts < public._ist_today() - 7 then return new; end if;
  select * into r from public.crm_records
   where gym_id = new.gym_id and kind = 'member' and id = new.data->>'memberId' and not deleted;
  if r.id is null then return new; end if;
  -- Only her first plan here (a renewal has its own "Approved" pop-up, 0054).
  if exists (select 1 from public.crm_records x
              where x.gym_id = new.gym_id and x.kind = 'membership' and not x.deleted and x.id <> new.id
                and x.data->>'memberId' = r.id) then
    return new;
  end if;
  ph := public._norm_phone(r.data->>'phone');
  if ph is null then return new; end if;
  plan := nullif(left(btrim(coalesce(new.data->>'planName', '')), 60), '');
  -- Only app members who proved this number on "not on the list" / "Become a member", and whom the sure rule picks
  -- for THIS record (name, or the only person on the number): never a family member sharing the number.
  for am in select gm.member_id, gm.name from public.member_pending_phones pp
              join public.gym_members gm on gm.member_id = pp.member_id
             where pp.gym_id = new.gym_id and pp.phone = ph and gm.left_at is null
               and pp.at > now() - interval '30 days' loop
    if public._sure_roster(new.gym_id, ph, am.name, true) is distinct from r.id then continue; end if;
    perform public._r950_link(am.member_id, new.gym_id, ph);
    perform public._push_note(new.gym_id, am.member_id, 'joined', am.member_id, 'joined:' || am.member_id::text,
      case when plan is not null
           then format('Welcome! You are a member now. Your %s plan starts on %s.', plan, public._note_day(starts))
           else 'Welcome! You are a member now. Open the app to see your plan.' end,
      '/shop');
  end loop;
  return new;
exception when others then
  raise warning 'R-950 joined note not made: %', sqlerrm;
  return new;
end $$;
revoke all on function public._r950_joined() from public, anon, authenticated;

drop trigger if exists crm_records_r950_joined on public.crm_records;
create trigger crm_records_r950_joined after insert on public.crm_records
  for each row when (new.kind = 'membership') execute function public._r950_joined();

-- ------------------------------------------------------------------ how long each new table keeps rows (0136)
-- The nightly keep-rules job (HQ, after a good backup) deletes past these limits. The notice lines are DRAFTS for the
-- owner's yes (privacy notice change in the same release).
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('member_desk_reveals', 'age', 'at', 2, null, $n$Contact the front desk: a coded record of how often a gym's number was shown for your number, to stop misuse 2 days$n$),
  ('member_pending_phones', 'age', 'at', 30, null, $n$Not on your gym's list: the number you proved, until your gym adds you 30 days$n$),
  ('join_tickets', 'age', 'created_at', 1, null, $n$Become a member: a one-use code with your number and name for the join page 1 day$n$)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- ------------------------------------------------------------------ grants
revoke all on function public._desk_phone(text) from public, anon, authenticated;
revoke all on function public.member_not_on_list(text, text, boolean) from public;
revoke all on function public.member_relink(text) from public;
revoke all on function public.member_join_ticket(text, text, boolean, text, text) from public;
revoke all on function public.self_join_ticket(text, text) from public;
grant execute on function public.member_not_on_list(text, text, boolean) to anon, authenticated;
grant execute on function public.member_relink(text) to anon, authenticated;
grant execute on function public.member_join_ticket(text, text, boolean, text, text) to anon, authenticated;
grant execute on function public.self_join_ticket(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
