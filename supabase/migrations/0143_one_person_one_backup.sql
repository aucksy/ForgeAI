-- NOT APPLIED. Needs the owner's yes before it goes live (R-808 slice 1; the Edge Function and app versions that call it
-- ship only after). Re-runnable. Apply after 0099 (phone_account_pick), 0101 (member_under18_delete) and 0124
-- (member_plus_trials, plus_purchases). Additive: two new tables, two new callable functions, helpers and two triggers;
-- no existing function is changed (0099's phone_account_pick stays for the live Edge Function until it moves over).
-- Test: supabase/tests/0143_one_person_one_backup.sql (CI runs it after every migration; pasted into the SQL Editor it
-- always ends in an error and so changes nothing).
-- Undo: drop trigger plus_trial_per_number on public.member_plus_trials; drop function public._plus_trial_per_number();
-- drop function public.phone_account_link(text, text); drop function public.phone_account_open(text, text, text);
-- drop function public._phone_backup_new(text, text); drop function public._phone_backup_opened(bigint);
-- drop function public._phone_backup_has_data(uuid); drop function public._phone_backups_tidy(text);
-- drop table public.phone_name_tries; drop table public.phone_backups (its trigger and function go with it:
-- drop function public._phone_tries_go_with_number()); drop function public._person_name_clean(text);
-- delete from public.keep_rules where table_name in ('phone_backups', 'phone_name_tries').
--
-- R-808 slice 1 (design note docs/designs/R-808.md, "Owner answers", "G2 critic", "G2 promises" and "Slice 1 server
-- plan (9 Dec 2026)"): one person keeps one backup, and a recycled phone number never opens the old owner's workouts.
--
-- phone_backups: one row per backup a number ever opened (the number only as its HMAC code, as in 0099): a made-up
--   number account (email m-<code>[-n]@phone.mettleup.fit) or a signed-in Google account the number was added to
--   (via 'link'). last_proved_at is the 90-day clock: ONLY a call that carries a valid number proof moves it. A Google
--   sign-in or a saved copy never does (critic 1), so a number added to a Google backup still locks after 90 days.
-- phone_name_tries: wrong first-name answers per coded number per India day (3 a day), kept 30 days.
--
--   phone_account_open(proof, first name, choice 'open'|'new'|'old')   service role only (the Edge Function)
--     -> {ok, email, create, name_key, fresh, linked}
--      | {error: NAME_CHECK, tries_left} | {error: TOO_MANY | BAD_PROOF | NO_NAME | NO_SECRET | BAD_CHOICE}
--     The newest backup of the number used (proved) within 90 days opens, whatever the name. Otherwise the cleaned
--     first name must match EXACTLY the coded name of one of the number's backups, newest first (owner Q3: typo
--     tolerance is still his open question; exact is built). 'new' ("Start a new backup", only when stale) makes a new
--     backup and leaves every old one reachable by name. 'old' runs the same counted name check while the newest is
--     recent (to reach an older backup after a 'new').
--   phone_account_link(proof, first name)   signed in only: adds the proven number to the caller's own (Google) account
--     -> {ok, linked, other_backup} | {error: SIGN_IN | PHONE_ACCOUNT | STAFF_LOGIN | BAD_PROOF | NO_NAME | NO_SECRET
--        | NUMBER_TAKEN}
--     Owner Q1. A second number replaces the first. Number backups with nothing in them are retired (never deleted);
--     one with a saved copy, a Plus purchase or a used free month stays (counted in other_backup for the Restore
--     question). Nothing is deleted.
-- Free month (G2 promises): a new backup of the same number never starts a second free month (trigger below).
-- Under 18: the app never calls either function for a child; deleting the account (member_under18_delete) removes its
--   rows (on delete cascade) and the number's try rows once no row of that number is left.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ name cleaning
-- Lower case; every space kind (tab, new line, non-breaking, thin, zero-width, ideographic) and dots and commas become
-- one space; leading titles dropped (a title alone is kept); the first word. For a plain name this is exactly the word
-- 0099 coded, so 0099's name codes still match.
create or replace function public._person_name_clean(p_name text) returns text
  language plpgsql immutable set search_path = public as $$
declare
  s text; w text;
  titles text[] := array['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'sri', 'smt', 'shrimati', 'kumari'];
begin
  s := lower(coalesce(p_name, ''));
  s := regexp_replace(s, '[' || chr(9) || chr(10) || chr(13) || chr(160) || chr(8192) || '-' || chr(8203) || chr(8239)
                         || chr(8287) || chr(12288) || chr(65279) || '.,]', ' ', 'g');
  s := btrim(regexp_replace(s, ' +', ' ', 'g'));
  loop
    w := split_part(s, ' ', 1);
    exit when not (w = any(titles)) or position(' ' in s) = 0;
    s := substr(s, length(w) + 2);
  end loop;
  return split_part(s, ' ', 1);
end $$;

-- ------------------------------------------------------------------ the tables
create table if not exists public.phone_backups (
  id             bigserial primary key,
  code           text not null,
  email          text,
  user_id        uuid references auth.users(id) on delete cascade,
  name_key       text not null,
  via            text not null check (via in ('number', 'link')),
  first_at       timestamptz not null default now(),
  last_proved_at timestamptz not null default now(),
  retired_at     timestamptz,
  constraint phone_backups_kind check ((via = 'number') = (email is not null) and (via = 'number' or user_id is not null))
);
create unique index if not exists phone_backups_email on public.phone_backups(email) where email is not null;
create unique index if not exists phone_backups_link on public.phone_backups(code, user_id) where via = 'link';
create index if not exists phone_backups_code on public.phone_backups(code, last_proved_at desc);
create index if not exists phone_backups_user on public.phone_backups(user_id) where user_id is not null;
alter table public.phone_backups enable row level security;
revoke all on public.phone_backups from public, anon, authenticated;

create table if not exists public.phone_name_tries (
  code  text not null,
  day   date not null,
  tries int not null default 0,
  primary key (code, day)
);
alter table public.phone_name_tries enable row level security;
revoke all on public.phone_name_tries from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers
-- Accounts 0099 made for this number get their row (so 'create' is never sent for an e-mail that exists); rows of
-- accounts made since get their user id; a row whose account was never made is dropped after a day.
create or replace function public._phone_backups_tidy(p_code text) returns void
  language plpgsql volatile security definer set search_path = public as $$
begin
  insert into public.phone_backups(code, email, user_id, name_key, via, first_at, last_proved_at)
  select p_code, au.email, au.id, coalesce(au.raw_app_meta_data->>'name_key', ''), 'number', au.created_at,
         greatest(au.created_at, coalesce(au.last_sign_in_at, au.created_at))
    from auth.users au
   where (au.email = 'm-' || p_code || '@phone.mettleup.fit'
          or au.email ~ ('^m-' || p_code || '-[0-9]+@phone\.mettleup\.fit$'))
     and not exists (select 1 from public.phone_backups b where b.email = au.email);
  update public.phone_backups b set user_id = au.id
    from auth.users au
   where b.code = p_code and b.user_id is null and b.email = au.email;
  delete from public.phone_backups b
   where b.code = p_code and b.via = 'number' and b.user_id is null and b.first_at < now() - interval '1 day'
     and not exists (select 1 from auth.users au where au.email = b.email);
end $$;

create or replace function public._phone_backup_has_data(p_user uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select p_user is not null and (
    exists (select 1 from public.member_items mi where mi.member_id = p_user)
    or exists (select 1 from public.plus_purchases pp where pp.user_id = p_user)
    or exists (select 1 from public.member_plus_trials t where t.user_id = p_user))
$$;

-- The number has just been proved for this backup: its clock moves, and the answer says how to sign in to it.
create or replace function public._phone_backup_opened(p_id bigint) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare b public.phone_backups; em text; made boolean;
begin
  update public.phone_backups set last_proved_at = now() where id = p_id returning * into b;
  em := coalesce(b.email, (select au.email from auth.users au where au.id = b.user_id));
  made := exists (select 1 from auth.users au where au.email = em);
  return jsonb_build_object('ok', true, 'email', em, 'create', not made, 'name_key', b.name_key,
                            'fresh', not made, 'linked', b.via = 'link');
end $$;

-- A new number backup: m-<code>@ for the first, then m-<code>-<n>@ (n one more than any this number ever had).
create or replace function public._phone_backup_new(p_code text, p_name_key text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare top int; em text;
begin
  select max(case when b.email = 'm-' || p_code || '@phone.mettleup.fit' then 0
                  else nullif(substring(b.email from '^m-[0-9a-f]+-([0-9]+)@'), '')::int end)
    into top
    from public.phone_backups b where b.code = p_code and b.email is not null;
  em := case when top is null then 'm-' || p_code || '@phone.mettleup.fit'
             else 'm-' || p_code || '-' || (top + 1) || '@phone.mettleup.fit' end;
  insert into public.phone_backups(code, email, name_key, via) values (p_code, em, p_name_key, 'number');
  return jsonb_build_object('ok', true, 'email', em, 'create', true, 'name_key', p_name_key, 'fresh', true,
                            'linked', false);
end $$;

-- ------------------------------------------------------------------ sign in with the number
create or replace function public.phone_account_open(p_proof text, p_name text, p_choice text default 'open')
  returns jsonb
  language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  ph text; k text; v_code text; cl text; nk text; ch text := coalesce(p_choice, 'open');
  newest public.phone_backups; hit public.phone_backups;
  today date := (now() at time zone 'Asia/Kolkata')::date; used int;
begin
  if ch not in ('open', 'new', 'old') then return jsonb_build_object('error', 'BAD_CHOICE'); end if;
  ph := public._phone_proof(p_proof, 'member', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  cl := public._person_name_clean(p_name);
  if cl = '' then return jsonb_build_object('error', 'NO_NAME'); end if;
  select secret into k from public.phone_code_settings where id;
  if k is null then return jsonb_build_object('error', 'NO_SECRET'); end if;

  v_code := substr(encode(hmac('account:' || ph, k, 'sha256'), 'hex'), 1, 40);
  nk := substr(encode(hmac('name:' || cl, k, 'sha256'), 'hex'), 1, 16);
  perform public._phone_backups_tidy(v_code);
  delete from public.phone_name_tries t where t.day < today - 30;

  select * into newest from public.phone_backups b
   where b.code = v_code and b.retired_at is null
   order by b.last_proved_at desc, b.id desc limit 1;
  if newest.id is null then
    return public._phone_backup_new(v_code, nk);
  end if;

  if newest.last_proved_at > now() - interval '90 days' and ch <> 'old' then
    return public._phone_backup_opened(newest.id);          -- in use: 'new' never makes a second backup here
  end if;
  if ch = 'new' then
    return public._phone_backup_new(v_code, nk);            -- every old backup stays, reachable by its name
  end if;

  -- The name check: 3 wrong answers a day per number, then nothing more today (not even the right name).
  select t.tries into used from public.phone_name_tries t where t.code = v_code and t.day = today;
  used := coalesce(used, 0);
  if used >= 3 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  select * into hit from public.phone_backups b
   where b.code = v_code and b.retired_at is null and b.name_key = nk
   order by b.last_proved_at desc, b.id desc limit 1;
  if hit.id is not null then
    return public._phone_backup_opened(hit.id);
  end if;
  insert into public.phone_name_tries as t (code, day, tries) values (v_code, today, 1)
    on conflict (code, day) do update set tries = t.tries + 1;
  return jsonb_build_object('error', 'NAME_CHECK', 'tries_left', 2 - used);
end $$;

-- ------------------------------------------------------------------ add the number to my (Google) backup
create or replace function public.phone_account_link(p_proof text, p_name text) returns jsonb
  language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid(); me text; ph text; k text; v_code text; cl text; nk text; others int;
begin
  if uid is null then return jsonb_build_object('error', 'SIGN_IN'); end if;
  select au.email into me from auth.users au where au.id = uid;
  if me is null then return jsonb_build_object('error', 'SIGN_IN'); end if;
  if me like '%@phone.mettleup.fit' then return jsonb_build_object('error', 'PHONE_ACCOUNT'); end if;
  -- An owner's or trainer's login opens the desk: a number must never open it.
  if exists (select 1 from public.profiles p where p.id = uid and p.role in ('owner', 'trainer')) then
    return jsonb_build_object('error', 'STAFF_LOGIN');
  end if;
  ph := public._phone_proof(p_proof, 'member', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  cl := public._person_name_clean(p_name);
  if cl = '' then return jsonb_build_object('error', 'NO_NAME'); end if;
  select secret into k from public.phone_code_settings where id;
  if k is null then return jsonb_build_object('error', 'NO_SECRET'); end if;

  v_code := substr(encode(hmac('account:' || ph, k, 'sha256'), 'hex'), 1, 40);
  nk := substr(encode(hmac('name:' || cl, k, 'sha256'), 'hex'), 1, 16);
  perform public._phone_backups_tidy(v_code);

  if exists (select 1 from public.phone_backups b
              where b.code = v_code and b.via = 'link' and b.user_id <> uid and b.retired_at is null
                and b.last_proved_at > now() - interval '90 days') then
    return jsonb_build_object('error', 'NUMBER_TAKEN');
  end if;

  -- One number per account: a new number replaces the old one.
  update public.phone_backups b set retired_at = now()
   where b.via = 'link' and b.user_id = uid and b.code <> v_code and b.retired_at is null;
  update public.phone_backups b set last_proved_at = now(), name_key = nk, retired_at = null
   where b.via = 'link' and b.user_id = uid and b.code = v_code;
  if not found then
    insert into public.phone_backups(code, user_id, name_key, via) values (v_code, uid, nk, 'link');
  end if;

  -- Number backups with nothing in them are retired (never deleted); the others stay for the Restore question.
  update public.phone_backups b set retired_at = now()
   where b.code = v_code and b.via = 'number' and b.retired_at is null
     and not public._phone_backup_has_data(b.user_id);
  select count(*) into others from public.phone_backups b
   where b.code = v_code and b.via = 'number' and b.retired_at is null;
  return jsonb_build_object('ok', true, 'linked', true, 'other_backup', others);
end $$;

-- ------------------------------------------------------------------ one free month per number
-- A backup's free-month first day is never later than the earliest one of any backup the same number opened.
create or replace function public._plus_trial_per_number() returns trigger
  language plpgsql security definer set search_path = public as $$
declare me text; earliest date;
begin
  select au.email into me from auth.users au where au.id = new.user_id;
  select min(t.started_on) into earliest
    from public.member_plus_trials t
    join auth.users tu on tu.id = t.user_id
    join public.phone_backups o on (o.user_id = t.user_id or o.email = tu.email)
   where t.user_id <> new.user_id
     and o.code in (select b.code from public.phone_backups b
                     where b.user_id = new.user_id or (me is not null and b.email = me));
  if earliest is not null and earliest < new.started_on then new.started_on := earliest; end if;
  return new;
end $$;
drop trigger if exists plus_trial_per_number on public.member_plus_trials;
create trigger plus_trial_per_number before insert or update on public.member_plus_trials
  for each row execute function public._plus_trial_per_number();

-- ------------------------------------------------------------------ nothing left behind
-- When the last row of a number goes (its accounts deleted, e.g. the under-18 delete), its try rows go too.
create or replace function public._phone_tries_go_with_number() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.phone_backups b where b.code = old.code) then
    delete from public.phone_name_tries t where t.code = old.code;
  end if;
  return null;
end $$;
drop trigger if exists phone_tries_go_with_number on public.phone_backups;
create trigger phone_tries_go_with_number after delete on public.phone_backups
  for each row execute function public._phone_tries_go_with_number();

-- ------------------------------------------------------------------ how long each table is kept (0136)
-- notice_line stays null until the owner approves the privacy-notice words (G2 promises; R-808 card).
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('phone_backups', 'account', null, null, null, null),
  ('phone_name_tries', 'age', 'day', 30, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

-- ------------------------------------------------------------------ who may call what
revoke all on function public._person_name_clean(text) from public, anon, authenticated;
revoke all on function public._phone_backups_tidy(text) from public, anon, authenticated;
revoke all on function public._phone_backup_has_data(uuid) from public, anon, authenticated;
revoke all on function public._phone_backup_opened(bigint) from public, anon, authenticated;
revoke all on function public._phone_backup_new(text, text) from public, anon, authenticated;
revoke all on function public._plus_trial_per_number() from public, anon, authenticated;
revoke all on function public._phone_tries_go_with_number() from public, anon, authenticated;
revoke all on function public.phone_account_open(text, text, text) from public, anon, authenticated;
revoke all on function public.phone_account_link(text, text) from public, anon;
grant execute on function public.phone_account_open(text, text, text) to service_role;
grant execute on function public.phone_account_link(text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
