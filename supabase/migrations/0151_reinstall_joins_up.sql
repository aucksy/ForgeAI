-- 0151 R-914 slice 2 (10 Dec 2026): a member who reinstalls the app and joins their gym again joins up with their
-- old gym entry by itself. NOT APPLIED LIVE: CI only until the owner says yes, together with the privacy line
-- (draft: docs/designs/R-914-privacy-line.md), because this keeps one new item (the sign-in link below).
--
-- Owner's pick, 10 Dec 2026 ~13:30 IST (Release approval card 95): "A: phone or sign-in". The same checked phone
-- number OR the same MettleUp sign-in = the same entry: no second entry, no message to the owner, the first join date
-- stays. "Possible duplicate" (0146, slice 1) is left for same-name pairs with no such proof. No backfill (MettleUp
-- has no real members yet). Design: docs/designs/R-914.md, "Slice 2" and its G2 round.
--
-- THE MATCH (an older live entry OLD and the caller's entry NEW, same gym), ALL of:
--   1. the same checked number (phone_checked_at on both, the same 10 digits) OR the same MettleUp sign-in
--      (gym_member_signins);
--   2. the same first name (_first_name_key): a family shares one number and one phone sign-in (0104);
--   3. not two different list people, not kept apart by the owner ("Keep both", 0146), no "Not the same person" mark;
--   4. at a number proof only: OLD went quiet by the time NEW joined (last opened no later than 1 day after), so a
--      second phone still in use is never closed.
-- WHEN:
--   member_join, signed in: OLD is REUSED as today's retry path does (new key, newest typed name, last_seen now); no
--     insert, so no "joined" bell line. The old install's key stops; the old phone's consent rows are cleared so only
--     the new phone's choices count. Gym messages from before the new install come already read (no pop-up pile).
--   any number proof (member_claim_phone, phone_account_claim, _r950_link: all set phone_checked_at), one trigger:
--     every matching OLD joins INTO the phone's entry (_member_join_into): its history moves, consent rows do not,
--     NEW takes the first join date, OLD is closed as a leave with left_reason 'merged' and merged_into, and NEW's
--     "joined" bell line is deleted. A failure never blocks the proof itself (it only logs a warning).
-- THE KEPT ITEM: gym_member_signins (member_id -> the caller's auth user), set when a signed-in (not anonymous) member
--   joins or proves a number. Never returned by any function, never shown to the gym, deleted when the entry leaves
--   (any reason), with the MettleUp account (on delete cascade from auth.users: app delete, web delete, under-18
--   delete), and by the under-18 delete by the member's key.
-- CHANGED: member_join (one checked text swap), gym_member_under18_delete (one checked text swap). Nothing else
--   that exists changes its answers. Re-runnable.
-- Test: supabase/tests/0151_reinstall_joins_up.sql (CI runs it after every migration).
-- UNDO: drop trigger gym_members_proof_joins_up, gym_members_signin_on_join, gym_members_signin_goes on
--   public.gym_members; re-run 0020's member_join and 0144's gym_member_under18_delete; drop table
--   public.gym_member_signins; drop the functions below; the two columns can stay.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ 1. columns and the sign-in link
alter table public.gym_members add column if not exists left_reason text
  check (left_reason is null or left_reason in ('merged'));
alter table public.gym_members add column if not exists merged_into uuid;
create index if not exists gym_members_merged_into on public.gym_members(merged_into) where merged_into is not null;

create table if not exists public.gym_member_signins (
  member_id uuid primary key references public.gym_members(member_id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  gym_id    uuid not null references public.gyms(gym_id) on delete cascade,
  at        timestamptz not null default now()
);
create index if not exists gym_member_signins_user on public.gym_member_signins(user_id, gym_id);
alter table public.gym_member_signins enable row level security;
revoke all on table public.gym_member_signins from public, anon, authenticated;
-- How long it is kept (0136): it goes with the gym entry and with the account (cascades), and on leaving (trigger).
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_member_signins', 'linked', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

-- The caller's MettleUp sign-in, or null (signed out, anonymous, a server call, or no such account).
create or replace function public._member_signin() returns uuid
  language plpgsql stable security definer set search_path = public as $$
declare c jsonb; u uuid;
begin
  begin
    c := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
    u := auth.uid();
  exception when others then
    return null;
  end;
  if u is null or coalesce(c->>'is_anonymous', 'false') = 'true' or coalesce(c->>'role', '') = 'service_role' then
    return null;
  end if;
  select au.id into u from auth.users au where au.id = u;
  return u;
end $$;

-- Link the caller's sign-in to this live entry (the newest sign-in on the phone wins).
create or replace function public._member_signin_keep(p_member uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare u uuid := public._member_signin(); g uuid;
begin
  if u is null then return; end if;
  select gym_id into g from public.gym_members where member_id = p_member and left_at is null;
  if g is null then return; end if;
  insert into public.gym_member_signins(member_id, user_id, gym_id) values (p_member, u, g)
  on conflict (member_id) do update set user_id = excluded.user_id, at = now();
end $$;

create or replace function public._member_signin_on_join() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  perform public._member_signin_keep(new.member_id);
  return null;
exception when others then
  raise warning 'R-914: sign-in link for member % not kept: %', new.member_id, sqlerrm;
  return null;
end $$;
drop trigger if exists gym_members_signin_on_join on public.gym_members;
create trigger gym_members_signin_on_join after insert on public.gym_members
  for each row when (new.left_at is null) execute function public._member_signin_on_join();

-- Leaving for any reason (member_leave, the owner's remove, a join-up) deletes the link.
create or replace function public._member_signin_goes() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  delete from public.gym_member_signins where member_id = new.member_id;
  return null;
end $$;
drop trigger if exists gym_members_signin_goes on public.gym_members;
create trigger gym_members_signin_goes after update of left_at on public.gym_members
  for each row when (new.left_at is not null and old.left_at is null) execute function public._member_signin_goes();

-- ------------------------------------------------------------------ 2. helpers for a reused or joined entry
-- A new install on this entry: the old phone's consent-bound rows go, so only choices made on the new phone count.
create or replace function public._member_fresh_install(p_member uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.member_push_tokens where member_id = p_member;
  delete from public.member_push_notes where member_id = p_member;
  delete from public.gym_mate_profiles where member_id = p_member;
  delete from public.gym_progress_summaries where member_id = p_member;
  update public.gym_member_board set show_name = false, updated_at = now() where member_id = p_member and show_name;
end $$;

-- Gym messages that appeared before p_before come already read on this entry (no red dot, no pop-up pile on a new
-- install), only those the member's inbox would list (0106: from 7 days before the join).
create or replace function public._member_messages_caught_up(p_member uuid, p_before timestamptz) returns void
  language sql volatile security definer set search_path = public as $$
  insert into public.gym_message_seen(message_id, member_id)
  select m.message_id, gm.member_id
    from public.gym_members gm
    join public.gym_messages m on m.gym_id = gm.gym_id
   where gm.member_id = p_member and m.withdrawn_at is null
     and coalesce(m.send_at, m.created_at) < p_before
     and coalesce(m.send_at, m.created_at) >= gm.joined_at - interval '7 days'
  on conflict do nothing
$$;

-- ------------------------------------------------------------------ 3. join OLD into NEW (proven the same person)
-- Returns true when done. Moves every row that points at OLD (any table with a key to gym_members, found from the
-- catalogue, so a future table is covered too) EXCEPT the consent-bound and pending ones below, which the existing
-- leave triggers delete. A moved row that would clash with NEW's own row stays behind (NEW's wins); the two kinds
-- where a clash means the same thing twice are merged first (a leaderboard day: the larger numbers; a terms tick of
-- the same version: kept once).
create or replace function public._member_join_into(p_old uuid, p_new uuid) returns boolean
  language plpgsql volatile security definer set search_path = public as $$
declare
  o public.gym_members; n public.gym_members; t record; rid tid; ofr public.offer_members;
  skip text[] := array['member_push_tokens', 'member_push_notes', 'gym_mate_profiles', 'gym_progress_summaries',
                       'gym_exercise_starts', 'member_checkin_tries', 'gym_member_board', 'member_pending_phones',
                       'gym_member_signins', 'gym_phone_links'];
begin
  perform 1 from public.gym_members where member_id in (p_old, p_new) order by member_id for update;
  select * into o from public.gym_members where member_id = p_old;
  select * into n from public.gym_members where member_id = p_new;
  if o.member_id is null or n.member_id is null or o.member_id = n.member_id or o.gym_id <> n.gym_id
     or o.left_at is not null or n.left_at is not null then
    return false;
  end if;

  update public.gym_member_days d set workouts = greatest(d.workouts, x.workouts), kg = greatest(d.kg, x.kg)
    from public.gym_member_days x
   where x.member_id = p_old and d.member_id = p_new and d.gym_id = x.gym_id and d.day = x.day;
  delete from public.gym_member_days x
   where x.member_id = p_old
     and exists (select 1 from public.gym_member_days d where d.member_id = p_new and d.gym_id = x.gym_id and d.day = x.day);
  delete from public.member_terms_ticks x
   where x.member_id = p_old
     and exists (select 1 from public.member_terms_ticks y where y.member_id = p_new and y.version = x.version);
  -- The owner's "hide from the leaderboard" carries over; the member's own "show my name" does not.
  insert into public.gym_member_board(gym_id, member_id, hidden, hidden_by)
    select b.gym_id, p_new, true, b.hidden_by from public.gym_member_board b where b.member_id = p_old and b.hidden
  on conflict (gym_id, member_id) do update set hidden = true, hidden_by = excluded.hidden_by, updated_at = now();

  for t in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_class k on k.oid = c.conrelid
     where c.contype = 'f' and c.confrelid = 'public.gym_members'::regclass and cardinality(c.conkey) = 1
       and k.relname::text <> all (skip)
  loop
    for rid in execute format('select ctid from %s where %I = $1', t.tbl, t.col) using p_old loop
      begin
        execute format('update %s set %I = $1 where ctid = $2', t.tbl, t.col) using p_new, rid;
      exception when unique_violation then
        null;  -- NEW already has its own one; it wins.
      end;
    end loop;
  end loop;
  -- Challenge hits carry a member id without a key (0037).
  if to_regclass('public.gym_challenge_hits') is not null then
    for rid in select h.ctid from public.gym_challenge_hits h where h.member_id = p_old loop
      begin
        update public.gym_challenge_hits set member_id = p_new where ctid = rid;
      exception when unique_violation then
        null;
      end;
    end loop;
  end if;

  -- OLD leaves, as member_leave (0025) does: offers left, key replaced, numbers cleared; the leave triggers delete
  -- its consent-bound rows and its sign-in link.
  for ofr in select * from public.offer_members where member_id = o.member_id and left_at is null for update loop
    delete from public.offer_days where offer_id = ofr.offer_id and roster_id = ofr.roster_id;
    update public.offer_members set left_at = now(), member_id = null where offer_id = ofr.offer_id and roster_id = ofr.roster_id;
    insert into public.offer_log(gym_id, offer_id, roster_id, event, detail)
      values (ofr.gym_id, ofr.offer_id, ofr.roster_id, 'left', '{"why":"joined up with a newer install"}'::jsonb);
  end loop;
  update public.gym_members
     set key_hash = public._hash_key(public._new_key()), left_at = now(), phone = null, checkin_phone = null,
         left_reason = 'merged', merged_into = p_new
   where member_id = o.member_id;

  -- NEW: the first join date; OLD's list person and checked number when NEW has none.
  update public.gym_members
     set joined_at = least(joined_at, o.joined_at),
         roster_id = coalesce(roster_id, o.roster_id),
         checkin_phone = case when phone_checked_at is null and o.phone_checked_at is not null then o.checkin_phone else checkin_phone end,
         phone = case when phone_checked_at is null and o.phone_checked_at is not null then o.phone else phone end,
         phone_checked_at = coalesce(phone_checked_at, o.phone_checked_at)
   where member_id = p_new;
  perform public._member_messages_caught_up(p_new, n.joined_at);
  -- The owner was told "X joined your gym" for the new install: the same person, so that bell line goes.
  delete from public.gym_alerts where gym_id = n.gym_id and tag = 'joined:' || n.member_id;
  return true;
end $$;

-- Every older live entry that matches NEW (the rule at the top); p_quiet = the number-proof "went quiet" rule.
create or replace function public._member_join_up(p_new uuid) returns int
  language plpgsql volatile security definer set search_path = public as $$
declare n public.gym_members; o public.gym_members; ph text; ros text; done int := 0;
begin
  select * into n from public.gym_members where member_id = p_new;
  if n.member_id is null or n.left_at is not null or public._first_name_key(n.name) is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('join-up:' || n.gym_id::text, 0));
  ph := case when n.phone_checked_at is not null then right(regexp_replace(coalesce(n.checkin_phone, ''), '\D', '', 'g'), 10) end;
  if length(coalesce(ph, '')) <> 10 then ph := null; end if;
  -- The list person NEW is (or is about to be: _r950_link sets it right after the number).
  ros := coalesce(n.roster_id, case when ph is not null then public._sure_roster(n.gym_id, ph, n.name, true) end);
  for o in
    select x.* from public.gym_members x
     where x.gym_id = n.gym_id and x.member_id <> n.member_id and x.left_at is null
       and x.joined_at < n.joined_at
       and public._first_name_key(x.name) = public._first_name_key(n.name)
       and ((ph is not null and x.phone_checked_at is not null
             and coalesce(x.last_seen, x.joined_at) <= n.joined_at + interval '1 day'
             and right(regexp_replace(coalesce(x.checkin_phone, ''), '\D', '', 'g'), 10) = ph)
            or exists (select 1 from public.gym_member_signins a
                         join public.gym_member_signins b on b.user_id = a.user_id
                        where a.member_id = x.member_id and b.member_id = n.member_id))
       and not (x.roster_id is not null and ros is not null and x.roster_id <> ros)
       and not exists (select 1 from public.gym_member_not_twins t
                        where (t.older_id = x.member_id and t.newer_id = n.member_id)
                           or (t.older_id = n.member_id and t.newer_id = x.member_id))
       and not exists (select 1 from public.crm_records c
                        where c.gym_id = n.gym_id and c.kind = 'member' and not c.deleted
                          and ((c.id = x.roster_id or c.data->>'appMemberId' = x.member_id::text)
                                 and coalesce(c.data->'notSameAppMembers', '[]'::jsonb) ? n.member_id::text
                               or (c.id = ros or c.data->>'appMemberId' = n.member_id::text)
                                 and coalesce(c.data->'notSameAppMembers', '[]'::jsonb) ? x.member_id::text))
     order by x.joined_at
  loop
    if public._member_join_into(o.member_id, n.member_id) then done := done + 1; end if;
  end loop;
  return done;
end $$;

-- Any number proof (every path sets phone_checked_at): link the sign-in, then join up. Never blocks the proof.
create or replace function public._member_proof_joins_up() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public._member_signin_keep(new.member_id);
    perform public._member_join_up(new.member_id);
  exception when others then
    raise warning 'R-914: join-up for member % not done: %', new.member_id, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists gym_members_proof_joins_up on public.gym_members;
create trigger gym_members_proof_joins_up after update of phone_checked_at on public.gym_members
  for each row when (new.phone_checked_at is not null and new.left_at is null
                     and new.phone_checked_at is distinct from old.phone_checked_at)
  execute function public._member_proof_joins_up();

-- ------------------------------------------------------------------ 4. the join, signed in: reuse the entry
-- The live entry of this sign-in at this gym with the same first name, given the new install's key; or null.
create or replace function public._member_reuse(p_gym uuid, p_name text, p_key text, p_join_hash bytea)
  returns public.gym_members language plpgsql volatile security definer set search_path = public as $$
declare u uuid := public._member_signin(); m public.gym_members;
begin
  if u is null or public._first_name_key(p_name) is null then return null; end if;
  begin
    perform pg_advisory_xact_lock(hashtextextended('join-up:' || p_gym::text, 0));
    select x.* into m from public.gym_members x
      join public.gym_member_signins s on s.member_id = x.member_id
     where s.user_id = u and x.gym_id = p_gym and x.left_at is null
       and public._first_name_key(x.name) = public._first_name_key(p_name)
     order by coalesce(x.last_seen, x.joined_at) desc
     limit 1
     for update of x;
    if m.member_id is null then return null; end if;
    update public.gym_members
       set key_hash = public._hash_key(p_key), name = left(btrim(p_name), 60), last_seen = now(),
           join_hash = coalesce(p_join_hash, join_hash)
     where member_id = m.member_id and left_at is null
     returning * into m;
    if m.member_id is null then return null; end if;
    perform public._member_fresh_install(m.member_id);
    perform public._member_messages_caught_up(m.member_id, now());
    return m;
  exception when others then
    raise warning 'R-914: reuse at join not done: %', sqlerrm;
    return null;
  end;
end $$;

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0151: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  -- member_join (0020): after the same-join retry, before a new row, the signed-in reuse.
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_join' and pg_get_function_identity_arguments(p.oid) like '%uuid%';
  d := replace(d, chr(13), '');  -- the same, for a body pasted with Windows line ends
  if position('_member_reuse' in d) = 0 then
    d := pg_temp.swap(d,
      E'  select count(*) into n from public.gym_members where gym_id = g.gym_id and joined_at > now() - interval ''1 hour'';\n',
      E'  -- 0151 (R-914 slice 2): signed in and already in this gym under the same first name = the same entry.\n'
   || E'  m := public._member_reuse(g.gym_id, p_name, k, jh);\n'
   || E'  if m.member_id is not null then\n'
   || E'    return jsonb_build_object(''memberId'', m.member_id, ''memberKey'', k, ''gymId'', g.gym_id,\n'
   || E'                              ''gymName'', g.name, ''joinCode'', g.join_code, ''name'', m.name,\n'
   || E'                              ''brand'', public._brand_json(g));\n'
   || E'  end if;\n'
   || E'  select count(*) into n from public.gym_members where gym_id = g.gym_id and joined_at > now() - interval ''1 hour'';\n',
      1, 'member_join reuse');
    execute d;
  end if;

  -- gym_member_under18_delete (0144): also the sign-in link, and the rows left on entries joined into this one.
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'gym_member_under18_delete';
  -- Live (11 Dec 2026): 0144 was pasted with Windows line ends, so its body holds CR characters and the checked swap
  -- below found 0 hits. Line ends are only whitespace to PL/pgSQL; drop the CRs so the swap can match.
  d := replace(d, chr(13), '');
  if position('_member_merged_forget' in d) = 0 then
    d := pg_temp.swap(d,
      E'  delete from public.gym_mate_profiles where member_id = m.member_id;\n',
      E'  delete from public.gym_mate_profiles where member_id = m.member_id;\n'
   || E'  -- 0151 (R-914): the sign-in link, and what stayed on older entries joined into this one.\n'
   || E'  delete from public.gym_member_signins where member_id = m.member_id;\n'
   || E'  perform public._member_merged_forget(m.member_id);\n',
      1, 'under18 forget');
    -- the helper must exist before the function that calls it is checked
    execute $f$
      create or replace function public._member_merged_forget(p_member uuid) returns void
        language plpgsql volatile security definer set search_path = public as $b$
      declare ids uuid[];
      begin
        with recursive t(id) as (
          select g.member_id from public.gym_members g where g.merged_into = p_member
          union
          select g.member_id from public.gym_members g join t on g.merged_into = t.id
        ) select coalesce(array_agg(id), '{}') into ids from t;
        if cardinality(ids) = 0 then return; end if;
        delete from public.gym_progress_summaries where member_id = any(ids);
        delete from public.gym_member_days where member_id = any(ids);
        delete from public.gym_member_board where member_id = any(ids);
        delete from public.member_push_tokens where member_id = any(ids);
        delete from public.member_terms_ticks where member_id = any(ids);
        delete from public.gym_exercise_starts where member_id = any(ids);
        delete from public.trainer_questions where member_id = any(ids);
        delete from public.gym_mate_profiles where member_id = any(ids);
        delete from public.gym_member_signins where member_id = any(ids);
        if to_regclass('public.once_keys') is not null then
          delete from public.once_keys k using public.gym_members g
           where g.member_id = any(ids) and k.gym_id = g.gym_id and k.actor = g.member_id::text;
        end if;
      end $b$
    $f$;
    execute d;
  end if;
end $mig$;

-- ------------------------------------------------------------------ 5. who may call
revoke all on function public._member_signin() from public, anon, authenticated;
revoke all on function public._member_signin_keep(uuid) from public, anon, authenticated;
revoke all on function public._member_signin_on_join() from public, anon, authenticated;
revoke all on function public._member_signin_goes() from public, anon, authenticated;
revoke all on function public._member_fresh_install(uuid) from public, anon, authenticated;
revoke all on function public._member_messages_caught_up(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public._member_join_into(uuid, uuid) from public, anon, authenticated;
revoke all on function public._member_join_up(uuid) from public, anon, authenticated;
revoke all on function public._member_proof_joins_up() from public, anon, authenticated;
revoke all on function public._member_reuse(uuid, text, text, bytea) from public, anon, authenticated;
revoke all on function public._member_merged_forget(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
