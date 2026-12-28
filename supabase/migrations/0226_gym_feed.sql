-- 0226 F153 (28 Dec 2026): the Gym feed. Members of 18 or older who share see each other's workouts.
-- Plan: openspec/changes/gym-feed (design.md, D1.1 to D1.6). This file holds tasks 1.1 to 1.6; 1.7 to 1.12 are added below.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run, at a quiet hour (it waits at most 3 seconds for the lock, then stops and nothing is
-- changed). Safe to run twice. Needs 0189, 0191, 0202, 0205, 0207 and 0223: it stops with NEEDS_<number> when one is missing.
-- Test: supabase/tests/0226_gym_feed.sql, and scripts/ci/gym_feed_undo.sh (this file, its undo, this file again).
--
-- WHAT:
--   1. Seven tables. No app and no browser reads them; only the functions of this file do.
--   2. gym_feed_people has one row for each member who shares. No row = the feed is off for them. The gym's list decides who
--      is in: four triggers keep the row true. A fault in a trigger closes the person; it never stops the desk's save.
--   3. Who sees whom stands in _feed_sees; which posts show stands in _feed_page and _feed_sees_post, side by side.
--   4. Ids that leave the server are random. A post shows at 10:00, 15:00 or 22:00, at least 1 hour after it was saved, so
--      neither the id, nor the order, nor the moment tells the hour of a workout.
--   5. The app's calls: member_feed, member_feed_on, member_feed_off, member_feed_me, member_feed_send, member_feed_person.
--      A dead key, a member who left and a made-up key get the same BAD_KEY.
-- SWITCH FOR ALL GYMS, one line:
--   create or replace function public._feed_live() returns boolean language sql stable set search_path = public as 'select false';
-- UNDO: the block at the end of this file. It deletes every post.

begin;
set local lock_timeout = '3s';

-- ================================================================== [1.1] stop-check: the files that must be there first
do $need$
begin
  if to_regprocedure('public._alert_joined_phone(uuid)') is null then raise exception 'NEEDS_0189'; end if;
  if to_regprocedure('public._fault(text,text)') is null then raise exception 'NEEDS_0191'; end if;
  if to_regprocedure('public._try_out_used(uuid,text)') is null then raise exception 'NEEDS_0202'; end if;
  if to_regprocedure('public.hq_push_direct_next(int)') is null
     or position('created_at <= now()' in pg_get_functiondef(to_regprocedure('public.hq_push_direct_next(int)'))) = 0 then
    raise exception 'NEEDS_0205';
  end if;
  if to_regclass('public.crm_records_member_plans') is null then raise exception 'NEEDS_0207'; end if;
  if to_regprocedure('public._challenge_value(public.gym_challenges,uuid)') is null then raise exception 'NEEDS_0223'; end if;
end $need$;

-- A desk save takes crm_records before gyms, so this file does too (the way of 0196).
lock table public.crm_records in share row exclusive mode;

-- ================================================================== [1.1] tables
-- A random id that a phone can hold (below 2^53). Two equal ones hit the unique key and the insert runs once more.
create or replace function public._feed_id() returns bigint
  language sql volatile set search_path = public as $$
  select floor(random() * 9007199254740990)::bigint + 1
$$;

-- A row only for a gym whose feed is off.
create table if not exists public.gym_feed_gyms (
  gym_id uuid primary key references public.gyms(gym_id) on delete cascade,
  off_at timestamptz not null default now(),
  off_by text check (char_length(off_by) <= 40)
);

create table if not exists public.gym_feed_people (
  member_id     uuid primary key references public.gym_members(member_id) on delete cascade,
  person_id     bigint not null unique default public._feed_id(),
  gym_id        uuid not null references public.gyms(gym_id) on delete cascade,
  roster_id     text not null check (length(roster_id) between 1 and 64),
  name          text not null check (char_length(name) between 1 and 40),
  phone         text,                                   -- the number on the gym's list; never in an answer
  minor         boolean not null default false,
  on_list       boolean not null default false,
  off_list_at   timestamptz,
  starts_on     date,
  ends_on       date,
  stopped       boolean not null default false,
  hidden_at     timestamptz,
  on_at         timestamptz not null default now(),
  terms_version text not null check (char_length(terms_version) between 1 and 40),
  line          text check (char_length(line) between 1 and 160),
  photo         bytea check (octet_length(photo) <= 12288 and substring(photo from 1 for 3) = '\xffd8ff'::bytea),
  photo_v       int not null default 0,
  likes_push    boolean not null default true,
  likes_seen_at timestamptz not null default now(),
  notice        jsonb check (octet_length(notice::text) <= 1000),
  asked_from    timestamptz,
  asked_n       int not null default 0
);
create index if not exists gym_feed_people_roster on public.gym_feed_people (gym_id, roster_id);

create table if not exists public.gym_feed_posts (
  post_id      bigint primary key default public._feed_id(),
  gym_id       uuid not null references public.gyms(gym_id) on delete cascade,
  -- To gym_members, not to gym_feed_people: the join-up of two installs moves rows by this link.
  member_id    uuid not null references public.gym_members(member_id) on delete cascade,
  workout_id   text not null check (workout_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  v            int not null default 1,
  day          date not null,
  minutes      int not null default 0 check (minutes between 0 and 1440),
  kg           numeric(8,1) not null default 0 check (kg between 0 and 60000),
  records      int not null default 0 check (records between 0 and 99),
  name         text not null default '' check (char_length(name) <= 60),
  muscles      text not null default '' check (char_length(muscles) <= 120),
  body         text not null default '' check (octet_length(body) <= 6000),
  made_at      timestamptz not null default now(),      -- never in an answer
  show_at      timestamptz not null,                    -- only in an answer to the one who posted
  kept_at      timestamptz,
  hidden_at    timestamptz,
  removed_at   timestamptz,
  removed_by   text check (removed_by in ('gym', 'hq')),
  removed_name text check (char_length(removed_name) <= 40),
  unique (member_id, workout_id),
  check (kept_at is null or (name = '' and muscles = '' and body = ''))
);
create index if not exists gym_feed_posts_page on public.gym_feed_posts (gym_id, day desc, post_id desc)
  where kept_at is null and removed_at is null and hidden_at is null;

create table if not exists public.gym_feed_likes (
  post_id   bigint not null references public.gym_feed_posts(post_id) on delete cascade,
  member_id uuid not null references public.gym_members(member_id) on delete cascade,
  at        timestamptz not null default now(),
  primary key (post_id, member_id)
);
create index if not exists gym_feed_likes_member on public.gym_feed_likes (member_id, at);

-- A block names the person on the gym's list, not the app entry: who leaves and joins again stays blocked. It holds by list
-- entry or by number, so also in another branch.
create table if not exists public.gym_feed_blocks (
  block_id  bigint generated always as identity unique,
  by_gym    uuid not null references public.gyms(gym_id) on delete cascade,
  by_roster text not null check (length(by_roster) between 1 and 64),
  of_gym    uuid not null references public.gyms(gym_id) on delete cascade,
  of_roster text not null check (length(of_roster) between 1 and 64),
  by_phone  text,
  of_phone  text,
  at        timestamptz not null default now(),
  primary key (by_gym, by_roster, of_gym, of_roster)
);
create index if not exists gym_feed_blocks_of on public.gym_feed_blocks (of_gym, of_roster);
create index if not exists gym_feed_blocks_by_phone on public.gym_feed_blocks (by_phone) where by_phone is not null;
create index if not exists gym_feed_blocks_of_phone on public.gym_feed_blocks (of_phone) where of_phone is not null;

create table if not exists public.gym_feed_stops (
  gym_id    uuid not null references public.gyms(gym_id) on delete cascade,
  roster_id text not null check (length(roster_id) between 1 and 64),
  by_side   text not null check (by_side in ('gym', 'hq')),
  by_name   text check (char_length(by_name) <= 40),
  reason    text not null check (char_length(reason) between 3 and 200),
  phone     text,
  at        timestamptz not null default now(),
  primary key (gym_id, roster_id)
);

create table if not exists public.gym_feed_reports (
  report_id     bigint generated always as identity primary key,
  gym_id        uuid not null references public.gyms(gym_id) on delete cascade,
  kind          text not null check (kind in ('post', 'person')),
  post_id       bigint,                                 -- no link: the report outlives the post
  target_roster text not null check (length(target_roster) between 1 and 64),
  target_member uuid references public.gym_members(member_id) on delete set null,
  reporter      uuid references public.gym_members(member_id) on delete set null,
  reporter_ref  text not null check (length(reporter_ref) between 3 and 110),
  reason        text not null check (reason in ('rude', 'photo', 'pretend', 'other')),
  copy          jsonb check (octet_length(copy::text) <= 8000),
  copy_photo    bytea check (octet_length(copy_photo) <= 12288),
  target_v      text check (length(target_v) <= 80),
  only_hq       boolean not null default false,
  made_at       timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    text check (decided_by in ('gym', 'hq')),
  decision      text check (decision in ('removed', 'kept')),
  decided_name  text check (char_length(decided_name) <= 40),
  check ((kind = 'post') = (post_id is not null))
);
create unique index if not exists gym_feed_reports_once
  on public.gym_feed_reports (reporter_ref, kind, coalesce(post_id, 0), target_roster);
create index if not exists gym_feed_reports_gym on public.gym_feed_reports (gym_id, made_at desc);
create index if not exists gym_feed_reports_open on public.gym_feed_reports (made_at) where decided_at is null;
create index if not exists gym_feed_reports_reporter on public.gym_feed_reports (reporter) where reporter is not null;
create index if not exists gym_feed_reports_target on public.gym_feed_reports (target_member) where target_member is not null;

do $lock$
declare t text;
begin
  foreach t in array array['gym_feed_gyms', 'gym_feed_people', 'gym_feed_posts', 'gym_feed_likes', 'gym_feed_blocks',
                           'gym_feed_stops', 'gym_feed_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $lock$;

-- A gym on hold takes no post. An emptied row ("keep") may be written: it only takes away.
create or replace trigger gym_feed_posts_not_suspended before insert or update on public.gym_feed_posts
  for each row when (new.kept_at is null) execute function public._gym_not_suspended();

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('gym_feed_posts', 'age', 'made_at', 90, null, null),
  ('gym_feed_reports', 'age', 'made_at', 180, null, null),
  ('gym_feed_people', 'gym_fn', null, null, '_feed_tidy', null),
  ('gym_feed_gyms', 'linked', null, null, null, null),
  ('gym_feed_likes', 'linked', null, null, null, null),
  ('gym_feed_blocks', 'linked', null, null, null, null),
  ('gym_feed_stops', 'linked', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column, keep_days = excluded.keep_days,
  run_fn = excluded.run_fn;

-- ================================================================== [1.2] times, words
create or replace function public._feed_live() returns boolean
  language sql stable set search_path = public as 'select true';

create or replace function public._feed_today() returns date
  language sql stable set search_path = public as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- The first of 10:00, 15:00 and 22:00 in India that is at least 1 hour after the save.
create or replace function public._feed_show_at(p_made timestamptz) returns timestamptz
  language sql immutable set search_path = public as $$
  select min(d.day + h.hour) at time zone 'Asia/Kolkata'
    from (select (p_made + interval '1 hour') at time zone 'Asia/Kolkata' as t) x,
         lateral (values (date_trunc('day', x.t)), (date_trunc('day', x.t) + interval '1 day')) d(day),
         (values (interval '10 hours'), (interval '15 hours'), (interval '22 hours')) h(hour)
   where d.day + h.hour >= x.t
$$;

-- False when a WHOLE word is on the list, or a mobile number, a link or an @name stands in the text. Not on the list,
-- because workouts use them: ass, butt, snatch, jerk, clean, dead, kill, killer, hell, screw, balls, breast, chest, thrust,
-- hump, pump, stripper, dumbbell.
create or replace function public._feed_word_ok(p text) returns boolean
  language plpgsql immutable set search_path = public as $$
declare
  s text; run text; form text; w text;
  -- Source: the public "List of Dirty, Naughty, Obscene, and Otherwise Bad Words" (English, Hindi), single words only.
  bad constant text[] := string_to_array(replace(normalize(
    'anal anus arsehole asshole assholes bastard bastards bitch bitches blowjob blowjobs boner boob boobs bullshit clit cock cocks '
    || 'cocksucker cunt cunts dick dicks dildo ejaculate faggot faggots fuck fucked fucker fuckers fuckin fucking handjob hentai horny '
    || 'jizz masturbate masturbation milf motherfucker motherfucking nigga nigger niggers nude nudes orgasm orgy penis piss porn porno '
    || 'pornography pussies pussy rape rapist retard semen sex sexy shit shitty slut sluts tits titties tranny vagina vibrator wank '
    || 'whore whores '
    || 'balatkar balatkari behenchod benchod bhadva bhadve bhadwa bhadwe bhenchod bhosad bhosada bhosadi bhosadike bhosdi bhosdike '
    || 'chinaal chinal chod chodna chodu choochi choot chootia chootiya chuchi chudai chudam chutad chut chutia chutiya chutiye gaand '
    || 'gaandfat gaandu gaandufad gand gandu gashti haramkhor harami haramzada haramzade hijda hijra jhaant jhant jhantu kamina kamine '
    || 'kaminey kutiya kutta kutte kuttiya lauda lawda loda lodu lund maderchod madarchod mutth mutthal raand randi saala saale suar '
    || 'tatti tharki '
    || 'आंड आंडू बलात्कार बलात्कारी बहनचोद बेहनचोद बेटीचोद भड़वा भड़वे भोसड़ा भोसड़ी भोसड़ीके चोद चोदू चोदना चूत चूतिया चूतिये चुतिया चुदाई चूची '
    || 'चूतड़ छिनाल गांड गांडू गाण्ड गाण्डू हरामी हरामज़ादा हरामज़ादे हरामखोर हिजड़ा झांट झांटू कमीना कमीने कुत्ता कुत्ते कुतिया लौड़ा लौड़े लोड़ा लंड '
    || 'लण्ड मादरचोद रंडी रण्डी साला साले सूअर टट्टी ठरकी', NFKC), U&'\093C', ''), ' ');
begin
  if p is null then return true; end if;
  s := translate(lower(normalize(p, NFKC)), '०१२३४५६७८९', '0123456789');
  -- Signs that nobody sees, and the dot under a Hindi letter, which people write or leave out.
  s := regexp_replace(s, '[\u00AD\u093C\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]', '', 'g');
  if s ~ 'https?:|www\.|wa\.me|[a-z0-9-]+\.(com|in|net|org|me|app|link|co)\M|@[a-z0-9_.]{3,}' then return false; end if;
  if s ~ '(^|[^0-9])(\+?91[ .-]?|0)?([6-9][0-9]{9}|[6-9][0-9]{4}[ .-][0-9]{5}|[6-9][0-9]{2}[ .-][0-9]{3}[ .-][0-9]{4}|[6-9][0-9]{3}[ .-][0-9]{3}[ .-][0-9]{3})([^0-9]|$)' then
    return false;
  end if;
  for run in select x from regexp_split_to_table(s, '[^a-z0-9@$\u00DF-\u024F\u0900-\u0963\u0971-\u097F]+') x
              where x ~ '[a-z\u00DF-\u024F\u0900-\u0963\u0971-\u097F]' loop
    -- As typed, and with 0 1 3 4 5 7 @ $ read as letters; a letter that stands three times or more is read as one and as two.
    foreach form in array array[run, translate(run, '013457@$', 'oieastas')] loop
      for w in select regexp_split_to_table(regexp_replace(form, '(.)\1{2,}', '\1', 'g'), '[0-9@$]+')
               union select regexp_split_to_table(regexp_replace(form, '(.)\1{2,}', '\1\1', 'g'), '[0-9@$]+') loop
        if w = any (bad) then return false; end if;
      end loop;
    end loop;
  end loop;
  return true;
end $$;

-- A typed name on one line. Empty or caught = the word that stands in for it.
create or replace function public._feed_clean(p text, p_else text) returns text
  language sql immutable set search_path = public as $$
  select case when x.t = '' or not public._feed_word_ok(x.t) then p_else else x.t end
    from (select btrim(left(btrim(regexp_replace(coalesce(p, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 60)) as t) x
$$;

-- "Evening workout" is a name that the app gives by the time of day; it would tell the hour.
create or replace function public._feed_time_name(p text) returns boolean
  language sql immutable set search_path = public as $$
  select btrim(regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[^a-z]+', ' ', 'g'))
         ~ '^((early|late|mid) )?(morning|afternoon|evening|night|midnight|midday|noon|lunch|lunchtime)( (workout|session|training|gym))?$'
$$;

-- ================================================================== [1.2] who is the caller, who sees whom, which posts show
create or replace function public._feed_member(p_key text) returns public.gym_members
  language plpgsql stable security definer set search_path = public as $$
declare m public.gym_members;
begin
  m := public._member(p_key);
  if m.left_at is not null then raise exception 'BAD_KEY'; end if;
  return m;
end $$;

-- The member proved the number with WhatsApp, or the desk approved this phone's number.
create or replace function public._feed_verified(m public.gym_members) returns boolean
  language sql stable security definer set search_path = public as $$
  select public._norm_phone(m.checkin_phone) is not null
     and (m.phone_checked_at is not null
          or exists (select 1 from public.gym_phone_links l
                      where l.gym_id = m.gym_id and l.status = 'approved' and l.app_member = m.member_id and l.decided_by is not null
                        and public._norm_phone(l.phone) = public._norm_phone(m.checkin_phone)))
$$;

create or replace function public._feed_on_number(p_gym uuid, p_phone10 text) returns int
  language sql stable security definer set search_path = public as $$
  select count(*)::int from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'member' and not r.deleted and coalesce(r.data->>'archived', 'false') <> 'true'
     and public._norm_phone(r.data->>'phone') = p_phone10
$$;

-- What the gym's list says about this member now, as a row that is not saved. on_list = false: no person, or not sure who.
create or replace function public._feed_person_now(m public.gym_members) returns public.gym_feed_people
  language plpgsql stable security definer set search_path = public as $$
declare f public.gym_feed_people; r public.crm_records; ph text := public._norm_phone(m.checkin_phone); today date := public._feed_today();
begin
  f.member_id := m.member_id; f.gym_id := m.gym_id; f.on_list := false; f.minor := false; f.stopped := false;
  if m.left_at is not null or ph is null then return f; end if;
  if m.roster_id is null and public._feed_on_number(m.gym_id, ph) > 1 then
    -- Two people share the number: only the one with the member's first name, else nobody.
    select * into r from public.crm_records x
     where x.gym_id = m.gym_id and x.kind = 'member' and x.id = public._sure_roster(m.gym_id, ph, m.name, false);
  else
    select * into r from public._member_roster_pick(m.member_id, m.gym_id, ph);
  end if;
  if r.id is null then return f; end if;
  f.on_list := true;
  f.roster_id := r.id;
  f.phone := public._norm_phone(r.data->>'phone');
  f.name := left(public._board_name(r.data->>'fullName', true), 40);
  if not public._feed_word_ok(f.name) then f.name := 'A member'; end if;
  f.minor := coalesce(public._iso_day(r.data->>'dateOfBirth') > (today - interval '18 years')::date, false);
  select min(p.a), max(p.b) into f.starts_on, f.ends_on
    from (select public._iso_day(x.data->>'startsOn') as a, public._iso_day(x.data->>'endsOn') as b
            from public.crm_records x
           where x.gym_id = m.gym_id and x.kind = 'membership' and not x.deleted and x.data->>'memberId' = r.id
             and coalesce(x.data->>'cancelled', 'false') <> 'true') p
   where p.a is not null and p.b is not null;
  if public._pass_company(r.data) is not null then
    f.starts_on := least(f.starts_on, today); f.ends_on := 'infinity';
  end if;
  f.stopped := exists (select 1 from public.gym_feed_stops s
                        where s.gym_id = any (public._branch_ids(m.gym_id))
                          and ((s.gym_id = m.gym_id and s.roster_id = r.id) or s.phone = f.phone));
  return f;
end $$;

-- THE RULE: whom this reader sees. Every read and every call that names a person or a post goes through it. Never the reader.
create or replace function public._feed_sees(p_me public.gym_feed_people) returns setof public.gym_feed_people
  language sql stable security definer set search_path = public as $$
  with blocked as materialized (
    select b.of_gym as g, b.of_roster as r, b.of_phone as ph from public.gym_feed_blocks b
     where (b.by_gym = p_me.gym_id and b.by_roster = p_me.roster_id) or b.by_phone = p_me.phone
    union all
    select b.by_gym, b.by_roster, b.by_phone from public.gym_feed_blocks b
     where (b.of_gym = p_me.gym_id and b.of_roster = p_me.roster_id) or b.of_phone = p_me.phone
  )
  select p.* from public.gym_feed_people p
   where public._feed_live()
     and p.gym_id = any (public._branch_ids(p_me.gym_id))
     and p.member_id <> p_me.member_id
     and p.on_list and not p.stopped and not p.minor and p.hidden_at is null
     and p.starts_on <= public._feed_today() and p.ends_on >= public._feed_today() - 15
     and not exists (select 1 from public.gym_feed_gyms g where g.gym_id = p.gym_id)
     and not exists (select 1 from blocked b where (b.g = p.gym_id and b.r = p.roster_id) or b.ph = p.phone)
$$;

-- THE RULE for posts, in two forms that say the same: one post (like, report), and a page of posts.
create or replace function public._feed_sees_post(p_me public.gym_feed_people, p_post bigint) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.gym_feed_posts q join public._feed_sees(p_me) s on s.member_id = q.member_id
     where q.post_id = p_post and q.kept_at is null and q.removed_at is null and q.hidden_at is null
       and q.show_at <= now() and q.day > public._feed_today() - 90
       and not exists (select 1 from public.gym_feed_reports r
                        where r.kind = 'post' and r.post_id = q.post_id
                          and (r.reporter_ref = p_me.gym_id || ':' || p_me.roster_id or r.reporter = p_me.member_id)))
$$;

-- The newest posts first; own posts at once, posts of others from their time. p_day and p_id: only older than this post.
-- p_only: of one person. p_max null: all.
create or replace function public._feed_page(p_me public.gym_feed_people, p_day date, p_id bigint, p_only uuid, p_max int)
  returns setof public.gym_feed_posts language sql stable security definer set search_path = public as $$
  with s as materialized (select x.member_id from public._feed_sees(p_me) x),
       told as materialized (
         select r.post_id from public.gym_feed_reports r
          where r.kind = 'post' and (r.reporter_ref = p_me.gym_id || ':' || p_me.roster_id or r.reporter = p_me.member_id))
  select q.* from public.gym_feed_posts q
   where q.gym_id = any (public._branch_ids(p_me.gym_id))
     and q.kept_at is null and q.removed_at is null and q.hidden_at is null
     and q.day > public._feed_today() - 90
     and (p_only is null or q.member_id = p_only)
     and (p_day is null or (q.day, q.post_id) < (p_day, p_id))
     and (q.member_id = p_me.member_id
          or (q.show_at <= now() and q.member_id in (select member_id from s) and q.post_id not in (select post_id from told)))
   order by q.day desc, q.post_id desc
   limit p_max
$$;

-- ================================================================== [1.3] keeping gym_feed_people true
-- Everything this member shared goes. Blocks, stops and reports stay.
create or replace function public._feed_forget(p_member uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  delete from public.gym_feed_people where member_id = p_member;
  delete from public.gym_feed_likes where member_id = p_member;
  delete from public.gym_feed_posts where member_id = p_member;
  delete from public.member_push_notes where member_id = p_member and kind = 'feed_like' and done_at is null;
end $$;

-- One person of the gym's list, read again. Writes only when something is different.
create or replace function public._feed_refresh(p_gym uuid, p_roster text) returns void
  language plpgsql security definer set search_path = public as $$
declare f public.gym_feed_people; n public.gym_feed_people; ph text;
begin
  select public._norm_phone(r.data->>'phone') into ph from public.crm_records r
   where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster and not r.deleted;
  if ph is not null then
    update public.gym_feed_blocks set by_phone = ph where by_gym = p_gym and by_roster = p_roster and by_phone is distinct from ph;
    update public.gym_feed_blocks set of_phone = ph where of_gym = p_gym and of_roster = p_roster and of_phone is distinct from ph;
    update public.gym_feed_stops set phone = ph where gym_id = p_gym and roster_id = p_roster and phone is distinct from ph;
  end if;
  for f in select * from public.gym_feed_people where gym_id = p_gym and roster_id = p_roster for update loop
    select x.* into n from public.gym_members m cross join lateral public._feed_person_now(m) x where m.member_id = f.member_id;
    if not coalesce(n.on_list, false) or n.roster_id <> p_roster then
      update public.gym_feed_people set on_list = false, off_list_at = coalesce(off_list_at, now())
       where member_id = f.member_id and (on_list or off_list_at is null);
    else
      -- A pass has no first day of its own: the day of the first look stays.
      if n.ends_on = 'infinity' then n.starts_on := least(n.starts_on, f.starts_on); end if;
      update public.gym_feed_people p
         set on_list = true, off_list_at = null, name = n.name, phone = n.phone, minor = n.minor,
             starts_on = n.starts_on, ends_on = n.ends_on, stopped = n.stopped
       where p.member_id = f.member_id
         and (p.on_list, p.name, p.phone, p.minor, p.starts_on, p.ends_on, p.stopped)
             is distinct from (true, n.name, n.phone, n.minor, n.starts_on, n.ends_on, n.stopped);
    end if;
  end loop;
end $$;

-- One member, asked anew: also finds a new entry that the desk made for the same person.
create or replace function public._feed_again(p_member uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare f public.gym_feed_people; n public.gym_feed_people;
begin
  select * into f from public.gym_feed_people where member_id = p_member;
  if f.member_id is null then return; end if;
  select x.* into n from public.gym_members m cross join lateral public._feed_person_now(m) x where m.member_id = p_member;
  if n.roster_id is not null and n.roster_id <> f.roster_id then
    update public.gym_feed_people set roster_id = n.roster_id where member_id = p_member;
  end if;
  perform public._feed_refresh(f.gym_id, coalesce(n.roster_id, f.roster_id));
end $$;

-- The desk saved a person or a plan. A fault closes the person, is counted for HQ, and never stops the desk's save.
create or replace function public._feed_list_changed() returns trigger
  language plpgsql security definer set search_path = public as $$
declare g uuid; r text; st text; ids text[];
begin
  if tg_op <> 'INSERT' then
    g := old.gym_id; ids := array[case when old.kind = 'member' then old.id else old.data->>'memberId' end];
  end if;
  if tg_op <> 'DELETE' then
    g := new.gym_id; ids := array_append(ids, case when new.kind = 'member' then new.id else new.data->>'memberId' end);
  end if;
  for r in select distinct x from unnest(ids) x where x is not null loop
    continue when not exists (select 1 from public.gym_feed_people where gym_id = g and roster_id = r);
    begin
      perform public._feed_refresh(g, r);
    exception when others then
      st := sqlstate;
      begin
        update public.gym_feed_people set on_list = false, off_list_at = coalesce(off_list_at, now()) where gym_id = g and roster_id = r;
      exception when others then
        null;
      end;
      perform public._fault('_feed_list_changed', st);
    end;
  end loop;
  return null;
end $$;

create or replace trigger crm_records_feed_ins after insert on public.crm_records
  for each row when (new.kind = 'membership') execute function public._feed_list_changed();
create or replace trigger crm_records_feed_upd after update on public.crm_records
  for each row when (new.kind in ('member', 'membership') and (new.data is distinct from old.data or new.deleted is distinct from old.deleted))
  execute function public._feed_list_changed();
create or replace trigger crm_records_feed_del after delete on public.crm_records
  for each row when (old.kind in ('member', 'membership')) execute function public._feed_list_changed();

-- The member left, or the number or the person behind the app entry changed.
create or replace function public._feed_member_changed() returns trigger
  language plpgsql security definer set search_path = public as $$
declare st text;
begin
  begin
    if new.left_at is not null then
      if old.left_at is null then perform public._feed_forget(new.member_id); end if;
    else
      perform public._feed_again(new.member_id);
    end if;
  exception when others then
    st := sqlstate;
    begin
      update public.gym_feed_people set on_list = false, off_list_at = coalesce(off_list_at, now()) where member_id = new.member_id;
    exception when others then
      null;
    end;
    perform public._fault('_feed_member_changed', st);
  end;
  return null;
end $$;
create or replace trigger gym_members_feed after update of left_at, checkin_phone, roster_id, phone_checked_at on public.gym_members
  for each row execute function public._feed_member_changed();

-- Each night, for each gym (keep_rules). Task 1.10 adds the deletes of D1.6 where marked.
create or replace function public._feed_tidy(p_gym uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare x record;
begin
  for x in select p.member_id, m.left_at from public.gym_feed_people p join public.gym_members m on m.member_id = p.member_id
            where p.gym_id = p_gym loop
    begin
      if x.left_at is not null then perform public._feed_forget(x.member_id); else perform public._feed_again(x.member_id); end if;
    exception when others then
      perform public._fault('_feed_tidy', sqlstate);
    end;
  end loop;
  -- [1.10 the deletes go here]
end $$;

-- ================================================================== [1.4] the state of the caller, the switch
create or replace function public._feed_state(m public.gym_members) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare f public.gym_feed_people; shares boolean; today date := public._feed_today();
begin
  if exists (select 1 from public.gyms g where g.gym_id = m.gym_id and g.status = 'suspended') then return 'hold'; end if;
  if not public._feed_live() or exists (select 1 from public.gym_feed_gyms g where g.gym_id = m.gym_id) then return 'gym_off'; end if;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  shares := f.member_id is not null;
  if not shares then
    f := public._feed_person_now(m);
  elsif not coalesce(f.on_list and not f.minor and not f.stopped and f.starts_on <= today and f.ends_on >= today - 15, false) then
    -- Closed in our row: ask the list once more, so what the desk put right counts at the next opening.
    perform public._feed_again(m.member_id);
    select * into f from public.gym_feed_people where member_id = m.member_id;
  end if;
  if not f.on_list and not exists (select 1 from public.crm_records r where r.gym_id = m.gym_id and r.kind = 'member' and not r.deleted) then
    return 'no_list';
  end if;
  if not public._feed_verified(m) then return 'verify'; end if;
  if not f.on_list then
    return case when public._feed_on_number(m.gym_id, public._norm_phone(m.checkin_phone)) > 1 then 'shared' else 'not_on_list' end;
  end if;
  if f.minor then return 'minor'; end if;
  if f.stopped then return 'stopped'; end if;
  if f.starts_on is null or f.ends_on is null or f.starts_on > today then return 'no_plan'; end if;
  if f.ends_on < today - 15 then return 'ended'; end if;
  return case when shares then 'on' else 'off' end;
end $$;

-- 60 reads in 10 minutes.
create or replace function public._feed_read_limit(p_me public.gym_feed_people) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if p_me.asked_from > now() - interval '10 minutes' then
    if p_me.asked_n >= 60 then raise exception 'SLOW_DOWN'; end if;
    update public.gym_feed_people set asked_n = asked_n + 1 where member_id = p_me.member_id;
  else
    update public.gym_feed_people set asked_from = now(), asked_n = 1 where member_id = p_me.member_id;
  end if;
end $$;

-- The name of the branch; null when the business has one gym.
create or replace function public._feed_branch(p_gym uuid) returns text
  language sql stable security definer set search_path = public as $$
  select case when cardinality(public._branch_ids(p_gym)) > 1 then (select g.name from public.gyms g where g.gym_id = p_gym) end
$$;

create or replace function public._feed_me(p_me public.gym_feed_people) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object('person', p_me.person_id, 'name', p_me.name, 'branch', public._feed_branch(p_me.gym_id),
    'photoV', case when p_me.photo is not null then p_me.photo_v end, 'line', p_me.line, 'likesPush', p_me.likes_push)
$$;

create or replace function public._feed_photo(p jsonb) returns bytea
  language plpgsql immutable set search_path = public as $$
declare b bytea;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  if jsonb_typeof(p) <> 'string' or length(p #>> '{}') > 17000 then raise exception 'PHOTO'; end if;
  begin
    b := decode(p #>> '{}', 'base64');
  exception when others then
    raise exception 'PHOTO';
  end;
  if octet_length(b) not between 4 and 12288 or substring(b from 1 for 3) <> '\xffd8ff'::bytea then raise exception 'PHOTO'; end if;
  return b;
end $$;

create or replace function public._feed_line(p jsonb) returns text
  language plpgsql immutable set search_path = public as $$
declare t text;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  if jsonb_typeof(p) <> 'string' then raise exception 'LINE'; end if;
  t := btrim(regexp_replace(p #>> '{}', '[[:cntrl:][:space:]]+', ' ', 'g'));
  if t = '' then return null; end if;
  if char_length(t) > 160 or not public._feed_word_ok(t) then raise exception 'LINE'; end if;
  return t;
end $$;

create or replace function public.member_feed_on(p_key text, p_me jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; ph bytea; ln text; tv text; it public.gym_feed_posts; hid timestamptz;
begin
  m := public._feed_member(p_key);
  -- Two taps at the same moment: the second one waits here, then finds the feed on.
  select * into m from public.gym_members where member_id = m.member_id for no key update;
  if m.left_at is not null then raise exception 'BAD_KEY'; end if;
  if public._feed_state(m) <> 'off' then raise exception 'CLOSED'; end if;
  tv := btrim(coalesce(p_me->>'terms', ''));
  if jsonb_typeof(p_me) is distinct from 'object' or char_length(tv) not between 1 and 40 then raise exception 'INVALID'; end if;
  ph := public._feed_photo(p_me->'photo');
  ln := public._feed_line(p_me->'line');
  f := public._feed_person_now(m);
  -- Two open reports about this person hold also after off and on.
  if (select count(distinct r.reporter_ref) from public.gym_feed_reports r
       where r.gym_id = f.gym_id and r.kind = 'person' and r.target_roster = f.roster_id and r.decided_at is null) >= 2 then
    hid := now();
  end if;
  for i in 1 .. 3 loop
    begin
      insert into public.gym_feed_people(member_id, gym_id, roster_id, name, phone, minor, on_list, starts_on, ends_on, stopped,
                                         hidden_at, terms_version, line, photo, photo_v)
        values (m.member_id, m.gym_id, f.roster_id, f.name, f.phone, f.minor, true, f.starts_on, f.ends_on, f.stopped,
                hid, tv, ln, ph, case when ph is null then 0 else 1 end);
      exit;
    exception when unique_violation then
      if i = 3 then raise; end if;   -- two equal random ids
    end;
  end loop;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if jsonb_typeof(p_me->'post') = 'object' then
    it := public._feed_item(p_me->'post');
    -- The workout of the preview. When it cannot be posted, the feed is on all the same.
    if it.workout_id is not null then perform public._feed_put(f, it, true); end if;
  end if;
  return public.member_feed(p_key, '{}'::jsonb);
end $$;

-- Works in every state, also for a gym on hold and with the feed off for all gyms.
create or replace function public.member_feed_off(p_key text) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members;
begin
  m := public._feed_member(p_key);
  perform 1 from public.gym_members where member_id = m.member_id for no key update;
  perform public._feed_forget(m.member_id);
  return jsonb_build_object('off', true);
end $$;

create or replace function public.member_feed_me(p_key text, p_me jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; ph bytea; ln text;
begin
  m := public._feed_member(p_key);
  if jsonb_typeof(p_me) is distinct from 'object' or (p_me ? 'likesPush' and jsonb_typeof(p_me->'likesPush') <> 'boolean') then
    raise exception 'INVALID';
  end if;
  ph := public._feed_photo(p_me->'photo');
  ln := public._feed_line(p_me->'line');
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is null then raise exception 'CLOSED'; end if;
  -- To take something away always works; to show something needs an open feed.
  if (ph is not null or ln is not null) and public._feed_state(m) <> 'on' then raise exception 'CLOSED'; end if;
  update public.gym_feed_people p
     set photo = case when p_me ? 'photo' then ph else p.photo end,
         photo_v = p.photo_v + case when p_me ? 'photo' and p.photo is distinct from ph then 1 else 0 end,
         line = case when p_me ? 'line' then ln else p.line end,
         likes_push = coalesce((p_me->>'likesPush')::boolean, p.likes_push)
   where p.member_id = m.member_id
   returning * into f;
  if f.member_id is null then raise exception 'CLOSED'; end if;
  return jsonb_build_object('me', public._feed_me(f));
end $$;

-- ================================================================== [1.5] posts
-- One item of the phone, read with care. workout_id null = refused. A caught name is replaced, and nobody is told.
create or replace function public._feed_item(p jsonb) returns public.gym_feed_posts
  language plpgsql immutable set search_path = public as $$
declare o public.gym_feed_posts; empty_ public.gym_feed_posts; ln text; c text[]; one text; sets text[]; body_ text := ''; n int := 0; t text;
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id', '') !~ '^[A-Za-z0-9_-]{1,64}$' then return empty_; end if;
  o.day := public._iso_day(p->>'day');
  if o.day is null then return empty_; end if;
  if coalesce(jsonb_typeof(p->'min'), '') <> 'number' or coalesce(jsonb_typeof(p->'kg'), '') <> 'number'
     or coalesce(jsonb_typeof(p->'rec'), '') <> 'number' then return empty_; end if;
  if (p->>'min')::numeric not between 0 and 1440 or (p->>'kg')::numeric not between 0 and 60000
     or (p->>'rec')::numeric not between 0 and 99 then return empty_; end if;
  o.minutes := round((p->>'min')::numeric); o.kg := round((p->>'kg')::numeric, 1); o.records := trunc((p->>'rec')::numeric);

  if coalesce(jsonb_typeof(p->'name'), 'null') not in ('string', 'null') or coalesce(jsonb_typeof(p->'mus'), 'null') not in ('string', 'null')
     or coalesce(jsonb_typeof(p->'ex'), 'null') not in ('string', 'null') then return empty_; end if;
  o.name := public._feed_clean(p->>'name', 'Workout');
  if public._feed_time_name(o.name) then o.name := 'Workout'; end if;
  o.muscles := coalesce(p->>'mus', '');
  if o.muscles <> '' and (char_length(o.muscles) > 120 or o.muscles !~ '^[a-z_]{1,20}:[12](,[a-z_]{1,20}:[12])*$'
                          or not public._feed_word_ok(translate(o.muscles, '_:,12', '     '))) then return empty_; end if;

  t := coalesce(p->>'ex', '');
  if octet_length(t) > 6000 then return empty_; end if;
  if t <> '' then
    foreach ln in array string_to_array(t, chr(10)) loop
      n := n + 1;
      c := string_to_array(ln, chr(9));
      if n > 40 or cardinality(c) <> 4 or char_length(c[1]) not between 1 and 60 or c[2] !~ '^[A-Za-z0-9_.-]{0,64}$'
         or c[3] !~ '^[wrtd]$' then return empty_; end if;
      sets := string_to_array(c[4], ',');
      if cardinality(sets) not between 1 and 30 then return empty_; end if;
      foreach one in array sets loop
        if one !~ '^[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?$' then return empty_; end if;
      end loop;
      body_ := body_ || case when n > 1 then chr(10) else '' end
        || array_to_string(array[public._feed_clean(c[1], 'Exercise'), c[2], c[3], c[4]], chr(9));
    end loop;
    if octet_length(body_) > 6000 then return empty_; end if;
  end if;
  o.body := body_;
  o.workout_id := p->>'id';
  return o;
end $$;

-- Writes or changes one post; the answer is [result, post, v]. p_first: the workout of the preview.
create or replace function public._feed_put(p_me public.gym_feed_people, p_it public.gym_feed_posts, p_first boolean, p_only_edit boolean default false)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_posts; today date := public._feed_today();
begin
  select * into r from public.gym_feed_posts where member_id = p_me.member_id and workout_id = p_it.workout_id for update;
  if r.post_id is not null then
    if r.kept_at is not null then return jsonb_build_array('kept', r.post_id, r.v); end if;
    -- The day, the time and the likes stay. The same text again changes nothing.
    if (r.name, r.minutes, r.kg, r.records, r.muscles, r.body)
       is distinct from (p_it.name, p_it.minutes, p_it.kg, p_it.records, p_it.muscles, p_it.body) then
      update public.gym_feed_posts q
         set v = q.v + 1, name = p_it.name, minutes = p_it.minutes, kg = p_it.kg, records = p_it.records, muscles = p_it.muscles, body = p_it.body
       where q.post_id = r.post_id returning * into r;
    end if;
    return jsonb_build_array('ok', r.post_id, r.v);
  end if;
  if p_only_edit then return jsonb_build_array('none', null, null); end if;
  if p_it.day > today then return jsonb_build_array('refused', null, null); end if;
  if p_it.day < today - 7 or (not p_first and p_it.day < (p_me.on_at at time zone 'Asia/Kolkata')::date) then
    return jsonb_build_array('old', null, null);
  end if;
  if (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.day = p_it.day and q.kept_at is null) >= 3
     or (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.made_at > now() - interval '24 hours') >= 10 then
    return jsonb_build_array('many', null, null);
  end if;
  for i in 1 .. 3 loop
    begin
      insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, kg, records, name, muscles, body, show_at)
        values (p_me.gym_id, p_me.member_id, p_it.workout_id, p_it.day, p_it.minutes, p_it.kg, p_it.records, p_it.name, p_it.muscles,
                p_it.body, public._feed_show_at(now()))
        returning * into r;
      exit;
    exception when unique_violation then
      if i = 3 then raise; end if;   -- two equal random ids
    end;
  end loop;
  return jsonb_build_array('ok', r.post_id, r.v);
end $$;

-- "Hide from the Gym feed": the row stays empty, so no edit and no second phone brings the workout back.
create or replace function public._feed_keep(p_me public.gym_feed_people, p_workout text, p_day date) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_posts;
begin
  update public.gym_feed_posts q set kept_at = coalesce(q.kept_at, now()), name = '', muscles = '', body = '', minutes = 0, kg = 0, records = 0,
         v = q.v + case when q.kept_at is null then 1 else 0 end
   where q.member_id = p_me.member_id and q.workout_id = p_workout returning * into r;
  if r.post_id is not null then
    delete from public.gym_feed_likes where post_id = r.post_id;
    return jsonb_build_array('ok', r.post_id, r.v);
  end if;
  if (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.made_at > now() - interval '24 hours') >= 40 then
    return jsonb_build_array('many', null, null);
  end if;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, show_at, kept_at)
    values (p_me.gym_id, p_me.member_id, p_workout, least(coalesce(p_day, public._feed_today()), public._feed_today()), public._feed_show_at(now()), now())
    returning * into r;
  return jsonb_build_array('ok', r.post_id, r.v);
end $$;

-- "Show in the Gym feed": the text comes again, the time starts again, the day stays.
create or replace function public._feed_show(p_me public.gym_feed_people, p_it public.gym_feed_posts) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_posts;
begin
  select * into r from public.gym_feed_posts where member_id = p_me.member_id and workout_id = p_it.workout_id for update;
  if r.post_id is null then return jsonb_build_array('none', null, null); end if;
  if r.kept_at is null then return jsonb_build_array('ok', r.post_id, r.v); end if;
  -- A workout that never could be posted (older than the 7 days when it was hidden) does not come in by this way.
  if r.day < (r.made_at at time zone 'Asia/Kolkata')::date - 7 then return jsonb_build_array('old', null, null); end if;
  if (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.day = r.day and q.kept_at is null) >= 3 then
    return jsonb_build_array('many', null, null);
  end if;
  update public.gym_feed_posts q
     set kept_at = null, v = q.v + 1, show_at = public._feed_show_at(now()), name = p_it.name, minutes = p_it.minutes, kg = p_it.kg,
         records = p_it.records, muscles = p_it.muscles, body = p_it.body
   where q.post_id = r.post_id returning * into r;
  return jsonb_build_array('ok', r.post_id, r.v);
end $$;

-- {done: [[id, result, post, v]]}. When the feed is closed, drop and keep are done all the same. The others get CLOSED; when
-- they stand in one call with a drop or keep, they have no line in "done", so the phone keeps them.
create or replace function public.member_feed_send(p_key text, p_items jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; st text; e jsonb; op text; wid text; it public.gym_feed_posts; res jsonb; done jsonb := '[]'; n int;
begin
  m := public._feed_member(p_key);
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'INVALID'; end if;
  if jsonb_array_length(p_items) not between 1 and 10
     or exists (select 1 from jsonb_array_elements(p_items) x
                 where jsonb_typeof(x) <> 'object' or coalesce(x->>'op', '') not in ('put', 'edit', 'drop', 'keep', 'show')) then
    raise exception 'INVALID';
  end if;
  st := public._feed_state(m);
  if st <> 'on' and not exists (select 1 from jsonb_array_elements(p_items) x where x->>'op' in ('drop', 'keep')) then
    raise exception 'CLOSED';
  end if;
  -- One phone after the other; gym_members first, as the join-up of two installs does.
  perform 1 from public.gym_members where member_id = m.member_id for key share;
  select * into f from public.gym_feed_people where member_id = m.member_id for update;
  for e in select value from jsonb_array_elements(p_items) loop
    op := e->>'op'; wid := e->>'id';
    continue when st <> 'on' and op not in ('drop', 'keep');
    if coalesce(wid, '') !~ '^[A-Za-z0-9_-]{1,64}$' then
      res := jsonb_build_array('refused', null, null);
    elsif op = 'drop' then
      delete from public.gym_feed_posts where member_id = m.member_id and workout_id = wid;
      get diagnostics n = row_count;
      res := jsonb_build_array(case when n > 0 then 'ok' else 'none' end, null, null);
    elsif op = 'keep' then
      -- Who does not share has nothing to keep away.
      res := case when f.member_id is null then jsonb_build_array('none', null, null)
                  else public._feed_keep(f, wid, public._iso_day(e->>'day')) end;
    else
      it := public._feed_item(e);
      res := case when it.workout_id is null then jsonb_build_array('refused', null, null)
                  when op = 'show' then public._feed_show(f, it)
                  else public._feed_put(f, it, false, op = 'edit') end;
    end if;
    done := done || jsonb_build_array(jsonb_build_array(left(wid, 64)) || res);
  end loop;
  return jsonb_build_object('done', done);
end $$;

-- ================================================================== [1.6] reading
-- What the phone says it holds: {before: [day, id], posts: [[id, v]] up to 40, faces: [[person, v]] up to 200}.
create or replace function public._feed_ask_ok(p_ask jsonb) returns void
  language plpgsql immutable set search_path = public as $$
declare k text; x jsonb;
begin
  if jsonb_typeof(p_ask) is distinct from 'object' then raise exception 'INVALID'; end if;
  foreach k in array array['posts', 'faces'] loop
    x := p_ask->k;
    continue when x is null or jsonb_typeof(x) = 'null';
    if jsonb_typeof(x) <> 'array' then raise exception 'INVALID'; end if;
    if jsonb_array_length(x) > case k when 'posts' then 40 else 200 end
       or exists (select 1 from jsonb_array_elements(x) e
                   where jsonb_typeof(e) <> 'array' or coalesce(e->>0, '') !~ '^[0-9]{1,16}$' or coalesce(e->>1, '') !~ '^[0-9]{1,9}$') then
      raise exception 'INVALID';
    end if;
  end loop;
  x := p_ask->'before';
  if x is not null and jsonb_typeof(x) <> 'null'
     and (jsonb_typeof(x) <> 'array' or public._iso_day(x->>0) is null or coalesce(x->>1, '') !~ '^[0-9]{1,16}$') then
    raise exception 'INVALID';
  end if;
end $$;

-- The posts that this reader may see now, as {list, posts, people, photos, morePhotos, more}. Text and photos only when the
-- phone does not hold them. Only columns named here leave the server. p_only: the posts of one person.
create or replace function public._feed_list(p_me public.gym_feed_people, p_ask jsonb, p_only uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  with page as materialized (
    select q.*, row_number() over (order by q.day desc, q.post_id desc) as rn
      from public._feed_page(p_me, public._iso_day(p_ask->'before'->>0), (p_ask->'before'->>1)::bigint, p_only, 41) q
  ), top as materialized (
    select * from page where rn <= 40
  ), sees as materialized (
    select s.member_id, s.person_id, s.gym_id, s.name, s.on_at, s.photo, s.photo_v from public._feed_sees(p_me) s
    union all
    select p_me.member_id, p_me.person_id, p_me.gym_id, p_me.name, p_me.on_at, p_me.photo, p_me.photo_v
  ), liked as materialized (
    -- Only likes of people whom the reader sees; the reader's own like stands first.
    select l.post_id, s.member_id, s.person_id,
           row_number() over (partition by l.post_id order by (s.member_id = p_me.member_id) desc, l.at desc, s.person_id) as n
      from top t join public.gym_feed_likes l on l.post_id = t.post_id join sees s on s.member_id = l.member_id
  ), likes as (
    select post_id, count(*) as c, jsonb_agg(person_id order by n) filter (where n <= 50) as who from liked group by post_id
  ), shown as materialized (
    -- Whose face stands on this page: authors first, then likers.
    select x.member_id, min(x.rk) as rk from (
      select p_only as member_id, 0::bigint as rk where p_only is not null
      union all select member_id, rn from top
      union all select member_id, 100 + n from liked where n <= 50) x
     group by x.member_id
  ), faces as materialized (
    select s.person_id, s.photo_v, s.photo, row_number() over (order by w.rk, s.person_id) as n
      from shown w join sees s on s.member_id = w.member_id
     where s.photo is not null
       and not exists (select 1 from jsonb_array_elements(coalesce(nullif(p_ask->'faces', 'null'), '[]')) h
                        where (h->>0)::bigint = s.person_id and (h->>1)::int = s.photo_v)
  )
  select jsonb_build_object(
    'list', coalesce((select jsonb_agg(jsonb_build_array(t.post_id, t.v, coalesce(k.c, 0), coalesce(k.who, '[]')) order by t.rn)
                        from top t left join likes k on k.post_id = t.post_id), '[]'),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', t.post_id, 'p', s.person_id, 'v', t.v, 'day', to_char(t.day, 'YYYY-MM-DD'),
                                'n', t.name, 'm', t.minutes, 'k', t.kg, 'r', t.records, 'u', t.muscles, 'b', t.body)
                                || case when t.member_id = p_me.member_id and t.show_at > now()
                                     then jsonb_build_object('w', to_char(t.show_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI'))
                                     else '{}' end order by t.rn)
                         from top t join sees s on s.member_id = t.member_id
                        where not exists (select 1 from jsonb_array_elements(coalesce(nullif(p_ask->'posts', 'null'), '[]')) h
                                           where (h->>0)::bigint = t.post_id and (h->>1)::int = t.v)), '[]'),
    'people', coalesce((select jsonb_agg(jsonb_build_array(s.person_id, s.name, public._feed_branch(s.gym_id),
                                 case when s.photo is not null then s.photo_v end,
                                 to_char(s.on_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD')) order by w.rk, s.person_id)
                          from shown w join sees s on s.member_id = w.member_id), '[]'),
    'photos', coalesce((select jsonb_agg(jsonb_build_array(f.person_id, f.photo_v, translate(encode(f.photo, 'base64'), chr(10), '')) order by f.n)
                          from faces f where f.n <= 20), '[]'),
    'morePhotos', exists (select 1 from faces f where f.n > 20),
    'more', exists (select 1 from page where rn > 40))
$$;

create or replace function public.member_feed(p_key text, p_ask jsonb default '{}') returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; st text; gname text; note jsonb; ask jsonb := coalesce(p_ask, '{}');
begin
  m := public._feed_member(p_key);
  perform public._feed_ask_ok(ask);
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is not null then perform public._feed_read_limit(f); end if;
  st := public._feed_state(m);
  select g.name into gname from public.gyms g where g.gym_id = m.gym_id;
  if st not in ('on', 'off') then return jsonb_build_object('state', st, 'gym', gname); end if;
  if st = 'off' then
    f := public._feed_person_now(m);
    return jsonb_build_object('state', st, 'gym', gname, 'count', (select count(*) from public._feed_sees(f)),
                              'name', f.name, 'branch', public._feed_branch(m.gym_id));
  end if;
  select * into f from public.gym_feed_people where member_id = m.member_id for update;
  if f.member_id is null then raise exception 'CLOSED'; end if;   -- switched off on another phone at this moment
  note := f.notice;
  if note is not null then update public.gym_feed_people set notice = null where member_id = m.member_id; end if;
  if coalesce(jsonb_typeof(ask->'before'), 'null') = 'null' then
    -- The first page: the member has seen the likes, so the pop-up about them does not come.
    update public.gym_feed_people set likes_seen_at = now() where member_id = m.member_id;
    delete from public.member_push_notes where member_id = m.member_id and kind = 'feed_like' and done_at is null;
  end if;
  return jsonb_build_object('state', st, 'gym', gname, 'me', public._feed_me(f),
      'branches', cardinality(public._branch_ids(m.gym_id)),
      'count', 1 + (select count(*) from public._feed_sees(f)),
      'notice', coalesce(note, '[]'))
    || public._feed_list(f, ask, null);
end $$;

-- The profile of one gym mate, or of the caller. A person whom the caller does not see and an id that does not exist get the
-- same answer.
create or replace function public.member_feed_person(p_key text, p_person bigint, p_ask jsonb default '{}') returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; o public.gym_feed_people; ask jsonb := coalesce(p_ask, '{}'); r jsonb;
begin
  m := public._feed_member(p_key);
  perform public._feed_ask_ok(ask);
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is null then raise exception 'CLOSED'; end if;
  perform public._feed_read_limit(f);
  if public._feed_state(m) <> 'on' then raise exception 'CLOSED'; end if;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.person_id = p_person then o := f; else select * into o from public._feed_sees(f) s where s.person_id = p_person; end if;
  if o.member_id is null then return jsonb_build_object('state', 'closed'); end if;
  r := jsonb_build_object('state', 'on',
      'person', jsonb_build_object('person', o.person_id, 'name', o.name, 'branch', public._feed_branch(o.gym_id),
        'photoV', case when o.photo is not null then o.photo_v end, 'since', to_char(o.on_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
        'line', o.line))
    || public._feed_list(f, ask, o.member_id);
  if coalesce(jsonb_typeof(ask->'before'), 'null') = 'null' then
    r := r || jsonb_build_object('weeks', coalesce((
      select jsonb_agg(jsonb_build_array(to_char(q.day, 'YYYY-MM-DD'), q.minutes) order by q.day desc, q.post_id desc)
        from public._feed_page(f, null, null, o.member_id, null) q where q.day > public._feed_today() - 84), '[]'));
  end if;
  return r;
end $$;

-- ================================================================== [1.7] likes: next helper, add here
-- ================================================================== [1.8] report, block: next helper, add here
-- ================================================================== [1.9] gym and HQ: next helper, add here
-- ================================================================== [1.10] deletes: next helper, add here
-- ================================================================== [1.11] challenge: next helper, add here

-- ================================================================== rights: nobody calls a feed function but the app's own calls
do $rights$
declare
  f text;
  -- Each checks the member's key itself. Tasks 1.7 to 1.11 add their names here (and to supabase/tests/security.sql).
  app constant text[] := array['member_feed', 'member_feed_on', 'member_feed_off', 'member_feed_me', 'member_feed_send', 'member_feed_person'];
begin
  for f in select p.oid::regprocedure::text from pg_proc p
            where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^_feed_' or p.proname = any (app)) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (app) loop
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $rights$;

commit;
notify pgrst, 'reload schema';

-- ================================================================== the way back
-- Take away "-- " at the start of each line between the two marks and run them (scripts/ci/gym_feed_undo.sh does this in CI).
-- After the panel and the app use the feed, dropping the tables deletes posts: then drop only the four triggers and take the
-- rights of the six app functions away.
-- UNDO BEGIN
-- begin;
-- set local lock_timeout = '3s';
-- lock table public.crm_records in share row exclusive mode;
-- -- [1.7 to 1.10: first the old texts of the changed functions and the two kind checks]
-- drop trigger if exists crm_records_feed_ins on public.crm_records;
-- drop trigger if exists crm_records_feed_upd on public.crm_records;
-- drop trigger if exists crm_records_feed_del on public.crm_records;
-- drop trigger if exists gym_members_feed on public.gym_members;
-- delete from public.keep_rules where table_name in ('gym_feed_gyms', 'gym_feed_people', 'gym_feed_posts', 'gym_feed_likes', 'gym_feed_blocks', 'gym_feed_stops', 'gym_feed_reports');
-- do $undo$
-- declare f text;
-- begin
--   for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname <> '_feed_id'
--       and (p.proname ~ '^_feed_' or p.proname in ('member_feed', 'member_feed_on', 'member_feed_off', 'member_feed_me', 'member_feed_send', 'member_feed_person')) loop
--     execute 'drop function ' || f;
--   end loop;
-- end $undo$;
-- drop table if exists public.gym_feed_likes, public.gym_feed_posts, public.gym_feed_people, public.gym_feed_gyms, public.gym_feed_blocks, public.gym_feed_stops, public.gym_feed_reports;
-- drop function if exists public._feed_id();
-- commit;
-- notify pgrst, 'reload schema';
-- UNDO END
