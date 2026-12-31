-- 0239 F153 (31 Dec 2026): the Gym feed with its ranking. Members of 18 or older who share see each other's workouts and numbers.
-- Plan: openspec/changes/gym-feed (design.md, D1.1 to D1.11).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run, at a quiet hour (it waits at most 3 seconds for the lock, then stops and nothing is
-- changed). Safe to run twice. Needs 0189, 0191, 0202, 0205, 0207, 0223, 0225 and 0238: it stops with NEEDS_<number> when one is missing.
-- NEVER run 0238 again after this file: it would put its own _board_order back. If somebody did: run this file again.
-- Test: supabase/tests/0239_gym_feed.sql, and scripts/ci/gym_feed_undo.sh (this file, its undo, this file again).
--
-- WHAT:
--   1. Seven tables. No app and no browser reads them; only the functions of this file do.
--   2. gym_feed_people has one row for each member who shares. No row = the feed is off for them. The gym's list decides who
--      is in: four triggers keep the row true. A fault in a trigger closes the person; it never stops the desk's save.
--   3. Who sees whom stands in _feed_sees; which posts show stands in _feed_page and _feed_sees_post, side by side.
--   4. Ids that leave the server are random. A post shows at 10:00, 15:00 or 22:00, at least 1 hour after it was saved, so
--      neither the id, nor the order, nor the moment tells the hour of a workout.
--   5. The app's calls: member_feed, member_feed_on, member_feed_off, member_feed_me, member_feed_send, member_feed_person.
--      A dead key, a member who left and a made-up key get the same BAD_KEY. Also member_feed_like, member_feed_report,
--      member_feed_block and member_feed_unblock.
--   6. The panel's calls (owner_feed, owner_feed_post, owner_feed_report, owner_feed_stop, owner_feed_switch) and HQ's
--      (hq_feed_reports, hq_feed_photo, hq_feed_decide, service_role only).
--   7. The ranking (member_ranking) has only people who share. The numbers of others are counted from the posts that show by
--      now, so a number never goes up while somebody is in the gym. The old list of old apps counts these people the same way.
-- FIVE OLDER FUNCTIONS CHANGE by one exact swap each, on the text in the database; when the old piece is not there exactly
--   once, the file stops and nothing is changed: gym_member_under18_delete (newest text: 0167), member_account_delete (0183),
--   _try_out_used (0202), _alert_visible (0127), _board_order (0238). Two kind checks get one kind more: gym_alerts 'feed_report', member_push_notes 'feed_like'.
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
  if to_regprocedure('public._board_for(public.gym_members,jsonb)') is null then raise exception 'NEEDS_0225'; end if;
  if to_regprocedure('public._board_order(uuid,text,boolean,uuid)') is null then raise exception 'NEEDS_0238'; end if;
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
  line          text check (char_length(line) between 1 and 150),
  photo         bytea check (octet_length(photo) <= 12288 and substring(photo from 1 for 3) = '\xffd8ff'::bytea),
  photo_v       int not null default 0,
  likes_push    boolean not null default true,
  likes_seen_at timestamptz not null default now(),
  notice        jsonb check (octet_length(notice::text) <= 1000),
  asked_from    timestamptz,
  asked_n       int not null default 0,
  base          text check (octet_length(base) between 1 and 600),   -- days with a workout that has no post; never in an answer
  sum           text check (octet_length(sum) between 1 and 500),    -- the numbers of the Profile that gym mates may know now
  sum_at        timestamptz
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
  sum          text check (octet_length(sum) between 1 and 500),   -- the numbers of the Profile that become true when this post shows
  made_at      timestamptz not null default now(),      -- never in an answer
  show_at      timestamptz not null,                    -- only in an answer to the one who posted
  kept_at      timestamptz,
  hidden_at    timestamptz,
  removed_at   timestamptz,
  removed_by   text check (removed_by in ('gym', 'hq')),
  removed_name text check (char_length(removed_name) <= 40),
  unique (member_id, workout_id),
  check (kept_at is null or (name = '' and muscles = '' and body = '' and sum is null))
);
create index if not exists gym_feed_posts_page on public.gym_feed_posts (gym_id, day desc, post_id desc)
  where kept_at is null and removed_at is null and hidden_at is null;
-- For the numbers of a person: also hidden and removed ones.
create index if not exists gym_feed_posts_days on public.gym_feed_posts (member_id, day) where kept_at is null;
-- For the panel, the nightly clean-up and the size of a try-out gym: also hidden and removed ones.
create index if not exists gym_feed_posts_gym on public.gym_feed_posts (gym_id, day desc, post_id desc);
create index if not exists gym_feed_posts_removed on public.gym_feed_posts (gym_id, removed_at) where removed_at is not null;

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
  block_id  bigint not null unique default public._feed_id(),   -- goes to the member: random, so it tells nobody how many blocks there are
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
create index if not exists gym_feed_blocks_at on public.gym_feed_blocks (at);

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
  reporter_who  text check (length(reporter_who) = 32),  -- the reporter's number as a hash: one person in two branches counts once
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

-- THE RULE, the person's part: who is in the feed of these gyms now, whoever asks. Nobody when the feed is off for all gyms.
create or replace function public._feed_open(p_gyms uuid[]) returns setof public.gym_feed_people
  language sql stable security definer set search_path = public as $$
  select p.* from public.gym_feed_people p
   where public._feed_live()
     and p.gym_id = any (p_gyms)
     and p.on_list and not p.stopped and not p.minor and p.hidden_at is null
     and p.starts_on <= public._feed_today() and p.ends_on >= public._feed_today() - 15
     and not exists (select 1 from public.gym_feed_gyms g where g.gym_id = p.gym_id)
$$;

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
  select p.* from public._feed_open(public._branch_ids(p_me.gym_id)) p
   where p.member_id <> p_me.member_id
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
-- Removed by the gym or MettleUp, hidden by two reports, or with a report that nobody answered yet.
create or replace function public._feed_taken(p_q public.gym_feed_posts) returns boolean
  language sql stable security definer set search_path = public as $$
  select p_q.removed_at is not null or p_q.hidden_at is not null
      or exists (select 1 from public.gym_feed_reports r where r.kind = 'post' and r.post_id = p_q.post_id and r.decided_at is null)
$$;

-- Such a post does not come back as a new one by "off and on" or by "delete and save again": while the workout could still be
-- posted (7 days), an empty row holds its place, as after "Hide from the Gym feed". p_workout null: all.
create or replace function public._feed_hold(p_member uuid, p_workout text) returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.gym_feed_likes l using public.gym_feed_posts q
   where q.post_id = l.post_id and q.member_id = p_member and (p_workout is null or q.workout_id = p_workout)
     and q.day >= public._feed_today() - 7 and public._feed_taken(q);
  update public.gym_feed_posts q
     set kept_at = coalesce(q.kept_at, now()), name = '', muscles = '', body = '', sum = null, minutes = 0, kg = 0, records = 0, v = q.v + 1
   where q.member_id = p_member and (p_workout is null or q.workout_id = p_workout)
     and q.day >= public._feed_today() - 7 and public._feed_taken(q);
  get diagnostics n = row_count;
  return n;
end $$;

-- Everything this member shared goes. Blocks, stops and reports stay. p_hold (only "off"): the empty rows of _feed_hold stay too.
create or replace function public._feed_forget(p_member uuid, p_hold boolean default false) returns void
  language plpgsql security definer set search_path = public as $$
declare told uuid[] := public._feed_told_of(p_member);
begin
  if p_hold then perform public._feed_hold(p_member, null); end if;
  delete from public.gym_feed_people where member_id = p_member;
  delete from public.gym_feed_likes where member_id = p_member;
  delete from public.gym_feed_posts q where q.member_id = p_member
     and not (p_hold and q.kept_at is not null and q.day >= public._feed_today() - 7 and public._feed_taken(q));
  delete from public.member_push_notes where member_id = p_member and kind = 'feed_like' and done_at is null;
  perform public._feed_like_notes(told);   -- a waiting pop-up of somebody else that names this member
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
         -- Without any plan: since when. The night clean-up needs it, because there is no end day to count from.
         set on_list = true, off_list_at = case when n.ends_on is null then coalesce(p.off_list_at, now()) end, name = n.name, phone = n.phone, minor = n.minor,
             starts_on = n.starts_on, ends_on = n.ends_on, stopped = n.stopped
       where p.member_id = f.member_id
         and (p.on_list, p.name, p.phone, p.minor, p.starts_on, p.ends_on, p.stopped, p.off_list_at is not null)
             is distinct from (true, n.name, n.phone, n.minor, n.starts_on, n.ends_on, n.stopped, n.ends_on is null);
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

-- This person of a block is on no list any more: the entry is deleted (not archived), and no entry of the business has the number.
create or replace function public._feed_unlisted(p_gym uuid, p_roster text, p_phone text) returns boolean
  language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.crm_records r where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster and not r.deleted)
     and not exists (select 1 from public.crm_records r where r.gym_id = any (public._branch_ids(p_gym)) and r.kind = 'member' and not r.deleted
                                                          and public._norm_phone(r.data->>'phone') = p_phone)
$$;

-- Each night, for each gym (keep_rules): every person is read again, then the deletes of D1.6.
create or replace function public._feed_tidy(p_gym uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare x record; today date := public._feed_today(); prev text := coalesce(current_setting('forgeai.hq', true), 'off');
begin
  for x in select p.member_id, m.left_at from public.gym_feed_people p join public.gym_members m on m.member_id = p.member_id
            where p.gym_id = p_gym loop
    begin
      if x.left_at is not null then perform public._feed_forget(x.member_id); else perform public._feed_again(x.member_id); end if;
    exception when others then
      perform public._fault('_feed_tidy', sqlstate);
    end;
  end loop;
  -- Under 18 on the list; off the list for 30 days; the plan over for 15 + 90 days (or no plan for 105); the feed off for 30 days.
  for x in select p.member_id from public.gym_feed_people p
            where p.gym_id = p_gym
              and (p.minor or (not p.on_list and p.off_list_at < now() - interval '30 days') or p.ends_on < today - 105
                   or (p.ends_on is null and p.off_list_at < now() - interval '105 days')
                   or exists (select 1 from public.gym_feed_gyms g where g.gym_id = p_gym and g.off_at < now() - interval '30 days')) loop
    begin
      perform public._feed_forget(x.member_id);
    exception when others then
      perform public._fault('_feed_tidy', sqlstate);
    end;
  end loop;
  begin
    -- A removed post can be put back for 30 days. A post whose person does not share any more should not be there at all, but
    -- for the empty rows of _feed_hold.
    delete from public.gym_feed_posts q where q.gym_id = p_gym
       and (q.removed_at < now() - interval '30 days'
            or (not exists (select 1 from public.gym_feed_people p where p.member_id = q.member_id)
                and not (q.kept_at is not null and q.day >= today - 7 and public._feed_taken(q))));
    delete from public.gym_feed_blocks b where (b.by_gym = p_gym and public._feed_unlisted(b.by_gym, b.by_roster, b.by_phone))
                                            or (b.of_gym = p_gym and public._feed_unlisted(b.of_gym, b.of_roster, b.of_phone));
    -- A stop by MettleUp stays: the desk could lift it by deleting the person and adding them again.
    delete from public.gym_feed_stops s where s.gym_id = p_gym and s.by_side = 'gym' and public._feed_unlisted(s.gym_id, s.roster_id, s.phone);
    -- Hidden by reports that are gone (180 days, or the person who reported deleted the account): nobody could show it again.
    perform set_config('forgeai.hq', 'on', true);
    update public.gym_feed_posts q set hidden_at = null where q.gym_id = p_gym and q.hidden_at is not null
       and not exists (select 1 from public.gym_feed_reports r where r.gym_id = q.gym_id and r.post_id = q.post_id and r.decided_at is null);
    update public.gym_feed_people p set hidden_at = null where p.gym_id = p_gym and p.hidden_at is not null
       and not exists (select 1 from public.gym_feed_reports r where r.gym_id = p.gym_id and r.kind = 'person' and r.target_roster = p.roster_id and r.decided_at is null);
  exception when others then
    perform public._fault('_feed_tidy', sqlstate);
  end;
  perform set_config('forgeai.hq', prev, true);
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
  if char_length(t) > 150 or not public._feed_word_ok(t) then raise exception 'LINE'; end if;
  return t;
end $$;

-- The numbers of a Profile, as the phone worked them out (design D1.10). Null = the text breaks its rule.
create or replace function public._feed_sum(p jsonb) returns text
  language plpgsql immutable set search_path = public as $$
declare t text;
begin
  if jsonb_typeof(p) is distinct from 'string' then return null; end if;
  t := p #>> '{}';
  if octet_length(t) > 500 or t !~ '^[0-9]{1,6},[0-9]{1,4},[0-9]{1,6};[0-9]{4}-[0-9]{2}-[0-9]{2}(;[0-9]{1,3},[0-9]{1,5},[0-9]{1,7},[0-9]{1,6}){1,14}$'
     or public._iso_day(split_part(t, ';', 2)) is null then return null; end if;
  return t;
end $$;

-- The days with workouts that have no post (design D1.11). '' = no such day; null = the text breaks its rule.
create or replace function public._feed_base(p jsonb) returns text
  language plpgsql immutable set search_path = public as $$
declare t text;
begin
  if jsonb_typeof(p) is distinct from 'string' then return null; end if;
  t := p #>> '{}';
  if t = '' then return t; end if;
  if octet_length(t) > 600 or t !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2},[1-3],[0-9]{1,5}(;[0-9]{4}-[0-9]{2}-[0-9]{2},[1-3],[0-9]{1,5}){0,29}$'
     or exists (select 1 from unnest(string_to_array(t, ';')) x where public._iso_day(split_part(x, ',', 1)) is null) then return null; end if;
  return t;
end $$;

-- Both on the person. A text that breaks its rule changes nothing: the old good one stays.
create or replace function public._feed_save_numbers(p_member uuid, p_sum jsonb, p_base jsonb) returns void
  language plpgsql security definer set search_path = public as $$
declare s text := public._feed_sum(p_sum); b text := public._feed_base(p_base);
begin
  if s is null and b is null then return; end if;
  update public.gym_feed_people p
     set sum = coalesce(s, p.sum), sum_at = case when s is null then p.sum_at else now() end,
         base = case when b is null then p.base else nullif(b, '') end
   where p.member_id = p_member;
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
  if (select count(distinct coalesce(r.reporter_who, r.reporter_ref)) from public.gym_feed_reports r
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
  perform public._feed_save_numbers(m.member_id, p_me->'sum', p_me->'base');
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
  perform public._feed_forget(m.member_id, true);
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
  if p_me ? 'likesPush' then perform public._feed_like_note(m.member_id); end if;   -- off: the waiting pop-up goes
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
  o.sum := public._feed_sum(p->'sum');   -- a broken one: the post is saved without it
  o.workout_id := p->>'id';
  return o;
end $$;

-- A time of the own post in India, as the phone reads it. Only for the one who posted.
create or replace function public._feed_clock(p timestamptz) returns text
  language sql stable set search_path = public as $$ select to_char(p at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI') $$;

-- The clock of the server, in each answer. The phone keeps the difference to its own clock.
create or replace function public._feed_now() returns text
  language sql stable set search_path = public as $$ select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;

-- Writes or changes one post; the answer is [result, post, v, show_at]. p_first: the workout of the preview.
create or replace function public._feed_put(p_me public.gym_feed_people, p_it public.gym_feed_posts, p_first boolean, p_only_edit boolean default false)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_posts; today date := public._feed_today();
begin
  select * into r from public.gym_feed_posts where member_id = p_me.member_id and workout_id = p_it.workout_id for update;
  if r.post_id is not null then
    if r.kept_at is not null then return jsonb_build_array('kept', r.post_id, r.v, null); end if;
    -- The day, the time and the likes stay. The same text again changes nothing.
    if (r.name, r.minutes, r.kg, r.records, r.muscles, r.body)
       is distinct from (p_it.name, p_it.minutes, p_it.kg, p_it.records, p_it.muscles, p_it.body) then
      update public.gym_feed_posts q
         set v = q.v + 1, name = p_it.name, minutes = p_it.minutes, kg = p_it.kg, records = p_it.records, muscles = p_it.muscles, body = p_it.body
       where q.post_id = r.post_id returning * into r;
    end if;
    -- The numbers of a post that waits. They are not a new version: no gym mate gets them with the post.
    if p_it.sum is not null and r.show_at > now() and r.sum is distinct from p_it.sum then
      update public.gym_feed_posts set sum = p_it.sum where post_id = r.post_id;
    end if;
    return jsonb_build_array('ok', r.post_id, r.v, public._feed_clock(r.show_at));
  end if;
  if p_only_edit then return jsonb_build_array('none', null, null, null); end if;
  if p_it.day > today then return jsonb_build_array('refused', null, null, null); end if;
  if p_it.day < today - 7 or (not p_first and p_it.day < (p_me.on_at at time zone 'Asia/Kolkata')::date) then
    return jsonb_build_array('old', null, null, null);
  end if;
  if (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.day = p_it.day and q.kept_at is null) >= 3
     or (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.made_at > now() - interval '24 hours') >= 10 then
    return jsonb_build_array('many', null, null, null);
  end if;
  for i in 1 .. 3 loop
    begin
      insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, minutes, kg, records, name, muscles, body, sum, show_at)
        values (p_me.gym_id, p_me.member_id, p_it.workout_id, p_it.day, p_it.minutes, p_it.kg, p_it.records, p_it.name, p_it.muscles,
                p_it.body, p_it.sum, public._feed_show_at(now()))
        returning * into r;
      exit;
    exception when unique_violation then
      if i = 3 then raise; end if;   -- two equal random ids
    end;
  end loop;
  return jsonb_build_array('ok', r.post_id, r.v, public._feed_clock(r.show_at));
end $$;

-- "Hide from the Gym feed": the row stays empty, so no edit and no second phone brings the workout back.
create or replace function public._feed_keep(p_me public.gym_feed_people, p_workout text, p_day date) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_posts;
begin
  update public.gym_feed_posts q set kept_at = coalesce(q.kept_at, now()), name = '', muscles = '', body = '', sum = null, minutes = 0, kg = 0, records = 0,
         v = q.v + case when q.kept_at is null then 1 else 0 end
   where q.member_id = p_me.member_id and q.workout_id = p_workout returning * into r;
  if r.post_id is not null then
    delete from public.gym_feed_likes where post_id = r.post_id;
    return jsonb_build_array('ok', r.post_id, r.v, null);
  end if;
  if (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.made_at > now() - interval '24 hours') >= 40 then
    return jsonb_build_array('many', null, null, null);
  end if;
  insert into public.gym_feed_posts(gym_id, member_id, workout_id, day, show_at, kept_at)
    values (p_me.gym_id, p_me.member_id, p_workout, least(coalesce(p_day, public._feed_today()), public._feed_today()), public._feed_show_at(now()), now())
    returning * into r;
  return jsonb_build_array('ok', r.post_id, r.v, null);
end $$;

-- "Show in the Gym feed": the text comes again, the time starts again, the day stays.
create or replace function public._feed_show(p_me public.gym_feed_people, p_it public.gym_feed_posts) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_posts;
begin
  select * into r from public.gym_feed_posts where member_id = p_me.member_id and workout_id = p_it.workout_id for update;
  if r.post_id is null then return jsonb_build_array('none', null, null, null); end if;
  if r.kept_at is null then return jsonb_build_array('ok', r.post_id, r.v, public._feed_clock(r.show_at)); end if;
  if r.removed_at is not null then return jsonb_build_array('kept', r.post_id, r.v, null); end if;   -- the gym or MettleUp took it away
  -- A workout that never could be posted (older than the 7 days when it was hidden) does not come in by this way.
  if r.day < (r.made_at at time zone 'Asia/Kolkata')::date - 7 then return jsonb_build_array('old', null, null, null); end if;
  if (select count(*) from public.gym_feed_posts q where q.member_id = p_me.member_id and q.day = r.day and q.kept_at is null) >= 3 then
    return jsonb_build_array('many', null, null, null);
  end if;
  update public.gym_feed_posts q
     set kept_at = null, v = q.v + 1, show_at = public._feed_show_at(now()), name = p_it.name, minutes = p_it.minutes, kg = p_it.kg,
         records = p_it.records, muscles = p_it.muscles, body = p_it.body, sum = p_it.sum
   where q.post_id = r.post_id returning * into r;
  return jsonb_build_array('ok', r.post_id, r.v, public._feed_clock(r.show_at));
end $$;

-- Whose numbers count now (design D1.10): the newest text whose time has come. The person's text from its save, a post's text
-- from the moment the post shows, also when the gym removed the post. Equal times: a post before the person's text.
-- post_id null = the person's text.
create or replace function public._feed_sum_now(p_member uuid) returns table(post_id bigint, sum text)
  language sql stable security definer set search_path = public as $$
  select x.post_id, x.sum
    from (select null::bigint as post_id, p.sum, p.sum_at as at, 0 as of_post, null::timestamptz as made_at
            from public.gym_feed_people p where p.member_id = p_member and p.sum is not null
          union all
          select q.post_id, q.sum, q.show_at, 1, q.made_at
            from public.gym_feed_posts q where q.member_id = p_member and q.kept_at is null and q.sum is not null and q.show_at <= now()) x
   order by x.at desc, x.of_post desc, x.made_at desc nulls last, x.post_id desc nulls last
   limit 1
$$;

-- {items: [0 to 10], sum, base} gives {done: [[id, result, post, v, show_at]], now}. When the feed is closed, drop and keep are
-- done all the same. The others get CLOSED; when they stand in one call with a drop or keep, they have no line in "done", so
-- the phone keeps them. sum and base are saved for everybody who has a people row.
create or replace function public.member_feed_send(p_key text, p_send jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; st text; items jsonb; e jsonb; op text; wid text; it public.gym_feed_posts; res jsonb; done jsonb := '[]'; n int; best bigint;
begin
  m := public._feed_member(p_key);
  if jsonb_typeof(p_send) is distinct from 'object' then raise exception 'INVALID'; end if;
  items := coalesce(nullif(p_send->'items', 'null'), '[]');
  if jsonb_typeof(items) <> 'array' then raise exception 'INVALID'; end if;
  if jsonb_array_length(items) > 10
     or exists (select 1 from jsonb_array_elements(items) x
                 where jsonb_typeof(x) <> 'object' or coalesce(x->>'op', '') not in ('put', 'edit', 'drop', 'keep', 'show')) then
    raise exception 'INVALID';
  end if;
  st := public._feed_state(m);
  if st <> 'on' and items <> '[]' and not exists (select 1 from jsonb_array_elements(items) x where x->>'op' in ('drop', 'keep')) then
    raise exception 'CLOSED';
  end if;
  -- One phone after the other; gym_members first, as the join-up of two installs does.
  perform 1 from public.gym_members where member_id = m.member_id for key share;
  select * into f from public.gym_feed_people where member_id = m.member_id for update;
  if f.member_id is null and items = '[]' then raise exception 'CLOSED'; end if;   -- nobody whose numbers these could be
  for e in select value from jsonb_array_elements(items) loop
    op := e->>'op'; wid := e->>'id';
    continue when st <> 'on' and op not in ('drop', 'keep');
    if coalesce(wid, '') !~ '^[A-Za-z0-9_-]{1,64}$' then
      res := jsonb_build_array('refused', null, null, null);
    elsif op = 'drop' then
      n := public._feed_hold(m.member_id, wid);
      if n = 0 then
        delete from public.gym_feed_posts where member_id = m.member_id and workout_id = wid;
        get diagnostics n = row_count;
      end if;
      res := jsonb_build_array(case when n > 0 then 'ok' else 'none' end, null, null, null);
    elsif op = 'keep' then
      -- Who does not share has nothing to keep away.
      res := case when f.member_id is null then jsonb_build_array('none', null, null, null)
                  else public._feed_keep(f, wid, public._iso_day(e->>'day')) end;
    else
      it := public._feed_item(e);
      res := case when it.workout_id is null then jsonb_build_array('refused', null, null, null)
                  when op = 'show' then public._feed_show(f, it)
                  else public._feed_put(f, it, false, op = 'edit') end;
    end if;
    done := done || jsonb_build_array(jsonb_build_array(left(wid, 64)) || res);
  end loop;
  if f.member_id is not null then
    perform public._feed_save_numbers(m.member_id, p_send->'sum', p_send->'base');
    if st = 'on' then
      -- Texts of shown posts that are not the answer any more can never be it again.
      select x.post_id into best from public._feed_sum_now(m.member_id) x;
      update public.gym_feed_posts q set sum = null
       where q.member_id = m.member_id and q.kept_at is null and q.sum is not null and q.show_at <= now() and q.post_id is distinct from best;
    end if;
  end if;
  return jsonb_build_object('done', done, 'now', public._feed_now());
end $$;

-- ================================================================== [1.6] reading
-- What the phone says it holds: {before: [day, id], posts: [[id, v]] up to 40, faces: [[person, v]] up to 200}, and what it
-- asks: own: {w, kg}, the own numbers of the past 30 days (used for this answer only, never saved), mine: true.
create or replace function public._feed_ask_ok(p_ask jsonb) returns void
  language plpgsql immutable set search_path = public as $$
declare k text; x jsonb;
begin
  if jsonb_typeof(p_ask) is distinct from 'object' then raise exception 'INVALID'; end if;
  foreach k in array array['posts', 'faces'] loop
    x := p_ask->k;
    continue when x is null or jsonb_typeof(x) = 'null';
    if jsonb_typeof(x) <> 'array' then raise exception 'INVALID'; end if;
    if jsonb_array_length(x) > (case k when 'posts' then 40 else 200 end)   -- in brackets: a bare THEN ends the IF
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
  if coalesce(jsonb_typeof(p_ask->'mine'), 'null') not in ('null', 'boolean') then raise exception 'INVALID'; end if;
  x := p_ask->'own';
  if x is not null and jsonb_typeof(x) <> 'null' then
    if jsonb_typeof(x) <> 'object' or coalesce(jsonb_typeof(x->'w'), '') <> 'number' or coalesce(jsonb_typeof(x->'kg'), '') <> 'number' then
      raise exception 'INVALID';
    end if;
    if (x->>'w')::numeric not between 0 and 93 or (x->>'w')::numeric <> trunc((x->>'w')::numeric) or (x->>'kg')::numeric not between 0 and 1860000 then
      raise exception 'INVALID';
    end if;
  end if;
end $$;

-- ------------------------------------------------------------------ [1.11] the numbers of the past 30 days, the ranking
-- What others see (design D1.11): each post that shows by now, also one that the gym removed, and the days of "base" before
-- today. Per day as the phone's boardDays: at most 3 workouts, kg rounded, a day over 60,000 kg left out.
create or replace function public._feed_numbers(p_members uuid[]) returns table(member_id uuid, w int, kg int)
  language sql stable security definer set search_path = public as $$
  with part as (
    select q.member_id, q.day, 1 as w, q.kg from public.gym_feed_posts q
     where q.member_id = any (p_members) and q.kept_at is null and q.show_at <= now()
       and q.day between public._feed_today() - 29 and public._feed_today()
    union all
    select b.member_id, b.day, b.w, b.kg
      from (select p.member_id, split_part(x, ',', 1)::date as day, split_part(x, ',', 2)::int as w, split_part(x, ',', 3)::numeric as kg
              from public.gym_feed_people p, unnest(string_to_array(p.base, ';')) x where p.member_id = any (p_members)) b
     where b.day between public._feed_today() - 29 and public._feed_today() - 1
  ), days as (
    select a.member_id, least(sum(a.w), 3) as w, round(sum(a.kg)) as kg from part a group by a.member_id, a.day having sum(a.kg) <= 60000
  )
  select d.member_id, sum(d.w)::int, sum(d.kg)::int from days d group by d.member_id
$$;

-- One list, one place for each row: whom this reader sees, without those whom the owner hid from the leaderboard, and the reader
-- with the own numbers of the phone. Equal: the other number, then who joined the gym first.
create or replace function public._feed_ranking(p_me public.gym_feed_people, p_own jsonb, p_measure text)
  returns table(member_id uuid, person_id bigint, value int, place bigint)
  language sql stable security definer set search_path = public as $$
  with s as materialized (
    select x.member_id, x.person_id from public._feed_sees(p_me) x
     where not exists (select 1 from public.gym_member_board b where b.member_id = x.member_id and b.gym_id = x.gym_id and b.hidden)
  ), n as (
    select s.member_id, s.person_id, c.w, c.kg from public._feed_numbers(array(select member_id from s)) c join s on s.member_id = c.member_id
    union all
    select p_me.member_id, p_me.person_id, (p_own->>'w')::numeric::int, round((p_own->>'kg')::numeric)::int where jsonb_typeof(p_own) = 'object'
  ), v as (
    select n.member_id, n.person_id, case when p_measure = 'kg' then n.kg else n.w end as value, case when p_measure = 'kg' then n.w else n.kg end as other from n
  )
  select v.member_id, v.person_id, v.value, row_number() over (order by v.value desc, v.other desc, m.joined_at, v.member_id)
    from v join public.gym_members m on m.member_id = v.member_id
   where v.value > 0
$$;

-- The people of the OLD list (0037's _board_rows, for old apps). Who shares counts there as in the new ranking, for everybody who
-- asks: else the same number in both lists would give the name away and tell who trains right now. The owner's list (p_all) keeps
-- the day totals of the save.
create or replace function public._feed_board_rows(p_gym uuid, p_measure text, p_all boolean)
  returns table(m_id uuid, m_name text, m_phone text, joined_at timestamptz, show_name boolean, hidden boolean, total numeric)
  language sql stable security definer set search_path = public as $$
  with s as materialized (select x.member_id from public._feed_open(array[p_gym]) x where not p_all)
  select r.m_id, r.m_name, r.m_phone, r.joined_at, r.show_name, r.hidden, r.total from public._board_rows(p_gym, p_measure) r
   where r.m_id not in (select member_id from s)
  union all
  select m.member_id, m.name, m.phone, m.joined_at, coalesce(b.show_name, false), coalesce(b.hidden, false),
         (case when p_measure = 'kg' then n.kg else n.w end)::numeric
    from public._feed_numbers(array(select member_id from s)) n
    join public.gym_members m on m.member_id = n.member_id
    left join public.gym_member_board b on b.gym_id = m.gym_id and b.member_id = m.member_id
   where m.left_at is null and case when p_measure = 'kg' then n.kg else n.w end > 0
$$;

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
    select s.member_id, s.person_id, s.gym_id, s.name, s.photo, s.photo_v from public._feed_sees(p_me) s
    union all
    select p_me.member_id, p_me.person_id, p_me.gym_id, p_me.name, p_me.photo, p_me.photo_v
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
                                     then jsonb_build_object('w', public._feed_clock(t.show_at))
                                     else '{}' end order by t.rn)
                         from top t join sees s on s.member_id = t.member_id
                        where not exists (select 1 from jsonb_array_elements(coalesce(nullif(p_ask->'posts', 'null'), '[]')) h
                                           where (h->>0)::bigint = t.post_id and (h->>1)::int = t.v)), '[]'),
    'people', coalesce((select jsonb_agg(jsonb_build_array(s.person_id, s.name, public._feed_branch(s.gym_id),
                                 case when s.photo is not null then s.photo_v end) order by w.rk, s.person_id)
                          from shown w join sees s on s.member_id = w.member_id), '[]'),
    'photos', coalesce((select jsonb_agg(jsonb_build_array(f.person_id, f.photo_v, translate(encode(f.photo, 'base64'), chr(10), '')) order by f.n)
                          from faces f where f.n <= 20), '[]'),
    'morePhotos', exists (select 1 from faces f where f.n > 20),
    'more', exists (select 1 from page where rn > 40))
$$;

-- The answer of each state but 'on', the same for the feed and for the ranking: no name of another person, no number, no place.
create or replace function public._feed_shut(m public.gym_members, p_state text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare f public.gym_feed_people; r jsonb := jsonb_build_object('state', p_state, 'gym', (select g.name from public.gyms g where g.gym_id = m.gym_id));
begin
  if p_state <> 'off' then return r; end if;
  f := public._feed_person_now(m);
  return r || jsonb_build_object('count', (select count(*) from public._feed_sees(f)), 'name', f.name, 'branch', public._feed_branch(m.gym_id));
end $$;

create or replace function public.member_feed(p_key text, p_ask jsonb default '{}') returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; st text; note jsonb; ask jsonb := coalesce(p_ask, '{}'); r jsonb;
begin
  m := public._feed_member(p_key);
  perform public._feed_ask_ok(ask);
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is not null then perform public._feed_read_limit(f); end if;
  st := public._feed_state(m);
  if st <> 'on' then return public._feed_shut(m, st); end if;
  select * into f from public.gym_feed_people where member_id = m.member_id for update;
  if f.member_id is null then raise exception 'CLOSED'; end if;   -- switched off on another phone at this moment
  note := f.notice;
  if note is not null then update public.gym_feed_people set notice = null where member_id = m.member_id; end if;
  if coalesce(jsonb_typeof(ask->'before'), 'null') = 'null' then
    -- The first page: the member has seen the likes, so the pop-up about them does not come.
    update public.gym_feed_people set likes_seen_at = now() where member_id = m.member_id;
    delete from public.member_push_notes where member_id = m.member_id and kind = 'feed_like' and done_at is null;
  end if;
  r := jsonb_build_object('state', st, 'now', public._feed_now(), 'gym', (select g.name from public.gyms g where g.gym_id = m.gym_id), 'me', public._feed_me(f),
      'branches', cardinality(public._branch_ids(m.gym_id)),
      'count', 1 + (select count(*) from public._feed_sees(f)),
      'notice', coalesce(note, '[]'))
    || public._feed_list(f, ask, null);
  if coalesce(jsonb_typeof(ask->'before'), 'null') = 'null' then
    r := r || jsonb_build_object('rank', case when (ask->'own'->>'w')::numeric > 0 then
      (select jsonb_build_array(x.place, x.n) from (select k.member_id, k.place, count(*) over () as n from public._feed_ranking(f, ask->'own', 'workouts') k) x
        where x.member_id = f.member_id) end);
  end if;
  if ask->'mine' = 'true' then
    -- The own workouts with a post in the past 30 days, and those that the member keeps private: a new phone asks once.
    r := r || jsonb_build_object('mine', jsonb_build_object(
      'posts', (select coalesce(jsonb_agg(q.workout_id order by q.day desc, q.workout_id), '[]') from public.gym_feed_posts q
                 where q.member_id = f.member_id and q.kept_at is null and q.day > public._feed_today() - 30),
      'kept', (select coalesce(jsonb_agg(x.workout_id order by x.kept_at desc, x.workout_id), '[]')
                 from (select q.workout_id, q.kept_at from public.gym_feed_posts q where q.member_id = f.member_id and q.kept_at is not null
                        order by q.kept_at desc, q.workout_id limit 300) x)));
  end if;
  return r;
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
  r := jsonb_build_object('state', 'on', 'now', public._feed_now(),
      'person', jsonb_build_object('person', o.person_id, 'name', o.name, 'branch', public._feed_branch(o.gym_id),
        'photoV', case when o.photo is not null then o.photo_v end, 'line', o.line))
    || public._feed_list(f, ask, o.member_id);
  if coalesce(jsonb_typeof(ask->'before'), 'null') = 'null' then
    -- The numbers of the Profile, and how many visible posts each month has, also those that are not in this answer.
    r := r || jsonb_build_object('sum', (select x.sum from public._feed_sum_now(o.member_id) x), 'months', coalesce((
      select jsonb_agg(jsonb_build_array(x.mon, x.n) order by x.mon desc)
        from (select to_char(q.day, 'YYYY-MM') as mon, count(*) as n from public._feed_page(f, null, null, o.member_id, null) q group by 1) x), '[]'));
  end if;
  return r;
end $$;

-- One list of the ranking: the first 10, the own place, how many people are in it.
create or replace function public._feed_rank_list(p_me public.gym_feed_people, p_own jsonb, p_measure text) returns jsonb
  language sql stable security definer set search_path = public as $$
  with r as materialized (select * from public._feed_ranking(p_me, p_own, p_measure))
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_array(r.place, r.person_id, r.value) order by r.place) from r where r.place <= 10), '[]'),
    'me', (select jsonb_build_array(r.place, r.value) from r where r.member_id = p_me.member_id),
    'of', (select count(*) from r))
$$;

-- The page behind the ranking row: {own: {w, kg}, faces: [[person, v]]}. Only for a member who shares; it counts for the same
-- 60 reads in 10 minutes. No answer has a day or a number of one day.
create or replace function public.member_ranking(p_key text, p_ask jsonb default '{}') returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; st text; ask jsonb := coalesce(p_ask, '{}'); ws jsonb; ks jsonb; who bigint[];
begin
  m := public._feed_member(p_key);
  perform public._feed_ask_ok(ask);
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is not null then perform public._feed_read_limit(f); end if;
  st := public._feed_state(m);
  if st <> 'on' then return public._feed_shut(m, st); end if;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is null then raise exception 'CLOSED'; end if;   -- switched off on another phone at this moment
  ws := public._feed_rank_list(f, ask->'own', 'workouts');
  ks := public._feed_rank_list(f, ask->'own', 'kg');
  select array_agg(distinct (e->>1)::bigint) into who from jsonb_array_elements((ws->'top') || (ks->'top')) e;
  return jsonb_build_object('state', st, 'now', public._feed_now(), 'gym', (select g.name from public.gyms g where g.gym_id = m.gym_id),
      'count', 1 + (select count(*) from public._feed_sees(f)), 'person', f.person_id, 'workouts', ws, 'kg', ks)
    || (with p as materialized (
          select s.person_id, s.gym_id, s.name, s.photo, s.photo_v from public._feed_sees(f) s where s.person_id = any (who)
          union all select f.person_id, f.gym_id, f.name, f.photo, f.photo_v where f.person_id = any (who)
        ), c as materialized (
          select p.person_id, p.photo, p.photo_v, row_number() over (order by p.person_id) as n from p
           where p.photo is not null
             and not exists (select 1 from jsonb_array_elements(coalesce(nullif(ask->'faces', 'null'), '[]')) h
                              where (h->>0)::bigint = p.person_id and (h->>1)::int = p.photo_v)
        )
        select jsonb_build_object(
          'people', coalesce((select jsonb_agg(jsonb_build_array(p.person_id, p.name, public._feed_branch(p.gym_id), case when p.photo is not null then p.photo_v end)
                                order by p.person_id) from p), '[]'),
          'photos', coalesce((select jsonb_agg(jsonb_build_array(c.person_id, c.photo_v, translate(encode(c.photo, 'base64'), chr(10), '')) order by c.n)
                                from c where c.n <= 20), '[]'),
          'morePhotos', exists (select 1 from c where c.n > 20)));
end $$;

-- ================================================================== [1.7] likes, and the pop-up about them
-- The kinds 'feed_report' (bell) and 'feed_like' (pop-up): each check is rebuilt from the check as it stands (0167's way).
do $kinds$
declare c record; n int; nm text; def text; kinds text[];
begin
  for c in select * from (values ('public.gym_alerts', 'trainer_question', 'feed_report'),
                                 ('public.member_push_notes', 'plan_request', 'feed_like')) v(tbl, old_kind, new_kind) loop
    select count(*), max(x.conname::text), max(pg_get_constraintdef(x.oid)) into n, nm, def from pg_constraint x
     where x.conrelid = c.tbl::regclass and x.contype = 'c' and position(quote_literal(c.old_kind) in pg_get_constraintdef(x.oid)) > 0;
    if n <> 1 then raise exception '0239: the kind check of % was found % times. Nothing was changed.', c.tbl, n; end if;
    continue when position(quote_literal(c.new_kind) in def) > 0;
    select array_agg(m[1]) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') m;
    execute format('alter table %s drop constraint %I', c.tbl, nm);
    execute format('alter table %s add constraint %I check (kind in (%s))', c.tbl, nm,
                   (select string_agg(quote_literal(k), ', ') from unnest(kinds || c.new_kind) k));
  end loop;
end $kinds$;

-- 19:00 in India: of the same day before 19:00, else of the next day.
create or replace function public._feed_note_at(p_now timestamptz) returns timestamptz
  language sql immutable set search_path = public as $$
  select (date_trunc('day', x.t) + case when x.t::time < time '19:00' then interval '19 hours' else interval '43 hours' end) at time zone 'Asia/Kolkata'
    from (select p_now at time zone 'Asia/Kolkata' as t) x
$$;

-- This person is on the list, with a plan that runs or ended at most 15 days ago, and not stopped.
create or replace function public._feed_in(p public.gym_feed_people) returns boolean
  language sql stable set search_path = public as $$
  select coalesce(p.on_list and not p.stopped and not p.minor and p.starts_on <= public._feed_today() and p.ends_on >= public._feed_today() - 15, false)
$$;

-- The one waiting pop-up of a member about new likes, made true again. New = since the member's look at the feed and since
-- the pop-up before. A pop-up whose hour has come goes on its way; a like after it makes the one of the next day.
create or replace function public._feed_like_note(p_member uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare f public.gym_feed_people; told timestamptz; at_ timestamptz := public._feed_note_at(now()); n int := 0; fresh int := 0; who text[]; words text;
begin
  select * into f from public.gym_feed_people where member_id = p_member;
  if f.member_id is not null and f.likes_push and f.hidden_at is null and public._feed_in(f) and public._feed_live()
     and not exists (select 1 from public.gym_feed_gyms g where g.gym_id = f.gym_id) then
    select coalesce(max(x.created_at), '-infinity') into told from public.member_push_notes x
     where x.member_id = p_member and x.kind = 'feed_like' and x.created_at <= now();
    select count(*), count(*) filter (where x.at > told), array_agg(x.name order by x.at desc, x.person_id) filter (where x.at > told)
      into n, fresh, who
      from (select s.person_id, s.name, max(l.at) as at
              from public.gym_feed_posts q join public.gym_feed_likes l on l.post_id = q.post_id
              join public._feed_sees(f) s on s.member_id = l.member_id
             where q.member_id = p_member and q.kept_at is null and q.removed_at is null and q.hidden_at is null and l.at > f.likes_seen_at
             group by s.person_id, s.name) x;
  end if;
  if fresh = 0 then
    delete from public.member_push_notes where member_id = p_member and kind = 'feed_like' and done_at is null and (n = 0 or created_at > now());
    return;
  end if;
  words := who[1] || case fresh when 1 then '' when 2 then ' and ' || who[2] else ' and ' || (fresh - 1) || ' others' end || ' liked your workout';
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route, created_at)
    values (f.gym_id, p_member, 'feed_like', p_member, 'feed_like:' || p_member || ':' || to_char(at_ at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
            left(words, 200), '/shop/feed', at_)
    on conflict (tag) do update set line = excluded.line where member_push_notes.done_at is null;
end $$;

-- Who has a waiting pop-up that may name this member.
create or replace function public._feed_told_of(p_member uuid) returns uuid[]
  language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct q.member_id), '{}')
    from public.gym_feed_likes l join public.gym_feed_posts q on q.post_id = l.post_id
    join public.member_push_notes n on n.member_id = q.member_id and n.kind = 'feed_like' and n.done_at is null
   where l.member_id = p_member
$$;

create or replace function public._feed_like_notes(p_members uuid[]) returns void
  language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  for a in select distinct x from unnest(p_members) x where x is not null order by x loop perform public._feed_like_note(a); end loop;
end $$;

-- [[post, true or false]] up to 40. "gone" = the posts that this member may not like (any more), the own ones too.
create or replace function public.member_feed_like(p_key text, p_likes jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; e jsonb; p bigint; sees boolean; n int; hit int; gone jsonb := '[]'; posters uuid[] := '{}';
begin
  m := public._feed_member(p_key);
  if jsonb_typeof(p_likes) is distinct from 'array' then raise exception 'INVALID'; end if;
  if jsonb_array_length(p_likes) not between 1 and 40
     or exists (select 1 from jsonb_array_elements(p_likes) x
                 where jsonb_typeof(x) <> 'array' or coalesce(x->>0, '') !~ '^[0-9]{1,16}$' or coalesce(jsonb_typeof(x->1), '') <> 'boolean') then
    raise exception 'INVALID';
  end if;
  if public._feed_state(m) <> 'on' then raise exception 'CLOSED'; end if;
  select * into f from public.gym_feed_people where member_id = m.member_id for update;
  if f.member_id is null then raise exception 'CLOSED'; end if;
  select count(*) into n from public.gym_feed_likes where member_id = m.member_id and at > now() - interval '1 hour';
  for e in select value from jsonb_array_elements(p_likes) loop
    p := (e->>0)::bigint;
    sees := public._feed_sees_post(f, p);
    hit := 0;
    if not (e->>1)::boolean then
      delete from public.gym_feed_likes where post_id = p and member_id = m.member_id;
      get diagnostics hit = row_count;
    elsif sees then
      begin
        insert into public.gym_feed_likes(post_id, member_id) values (p, m.member_id) on conflict do nothing;
        get diagnostics hit = row_count;
      exception when foreign_key_violation then
        sees := false;   -- deleted at this moment
      end;
      n := n + hit;
      if n > 300 then raise exception 'SLOW_DOWN'; end if;
    end if;
    if not sees then gone := gone || to_jsonb(p); end if;
    if hit > 0 then posters := posters || (select q.member_id from public.gym_feed_posts q where q.post_id = p); end if;
  end loop;
  perform public._feed_like_notes(posters);
  return jsonb_build_object('gone', gone);
end $$;

-- ================================================================== [1.8] report, block, take a block back
-- The short name that the feed shows, from the gym's list.
create or replace function public._feed_list_name(p_gym uuid, p_roster text) returns text
  language sql stable security definer set search_path = public as $$
  select case when coalesce(x.n, '') = '' or not public._feed_word_ok(x.n) then 'A member' else x.n end
    from (select (select left(public._board_name(r.data->>'fullName', true), 40) from public.crm_records r
                   where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster) as n) x
$$;

-- The blocks that this member made. By number only when nobody else on the list has the number: a family phone does not show
-- the blocks of another person.
create or replace function public._feed_own_blocks(p_me public.gym_feed_people) returns setof public.gym_feed_blocks
  language sql stable security definer set search_path = public as $$
  select b.* from public.gym_feed_blocks b
   where (b.by_gym = p_me.gym_id and b.by_roster = p_me.roster_id)
      or (b.by_phone = p_me.phone and public._feed_on_number(p_me.gym_id, p_me.phone) = 1)
$$;

create or replace function public._feed_blocked(p_me public.gym_feed_people) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object('blocked', coalesce(jsonb_agg(jsonb_build_array(b.block_id, public._feed_list_name(b.of_gym, b.of_roster))
           order by b.at desc, b.block_id desc), '[]')) from public._feed_own_blocks(p_me) b
$$;

-- Hides the target of a report, or shows it again. It also works when the other branch is on hold.
create or replace function public._feed_hide(p_r public.gym_feed_reports, p_on boolean) returns void
  language plpgsql security definer set search_path = public as $$
declare prev text := coalesce(current_setting('forgeai.hq', true), 'off');
begin
  perform set_config('forgeai.hq', 'on', true);
  if p_r.kind = 'post' then
    update public.gym_feed_posts set hidden_at = case when p_on then now() end where post_id = p_r.post_id and (hidden_at is not null) <> p_on;
  else
    update public.gym_feed_people set hidden_at = case when p_on then now() end
     where gym_id = p_r.gym_id and roster_id = p_r.target_roster and (hidden_at is not null) <> p_on;
  end if;
  perform set_config('forgeai.hq', prev, true);
end $$;

-- How many different people have an open report on the target of this one.
create or replace function public._feed_open_reports(p_r public.gym_feed_reports) returns int
  language sql stable security definer set search_path = public as $$
  select count(distinct coalesce(r.reporter_who, r.reporter_ref))::int from public.gym_feed_reports r
   where r.gym_id = p_r.gym_id and r.kind = p_r.kind and r.decided_at is null
     and case when p_r.kind = 'post' then r.post_id = p_r.post_id else r.target_roster = p_r.target_roster end
$$;

-- {post} or {person}, and reason. Nobody but HQ ever learns who reported.
create or replace function public.member_feed_report(p_key text, p_report jsonb) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare
  m public.gym_members; f public.gym_feed_people; o public.gym_feed_people; q public.gym_feed_posts; r public.gym_feed_reports;
  why text := p_report->>'reason'; pid text := coalesce(p_report->>'post', p_report->>'person'); ref text;
begin
  m := public._feed_member(p_key);
  if jsonb_typeof(p_report) is distinct from 'object' or coalesce(why, '') not in ('rude', 'photo', 'pretend', 'other')
     or (p_report->>'post' is null) = (p_report->>'person' is null) or pid !~ '^[0-9]{1,16}$' then raise exception 'INVALID'; end if;
  if public._feed_state(m) <> 'on' then raise exception 'CLOSED'; end if;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is null then raise exception 'CLOSED'; end if;
  ref := f.gym_id || ':' || f.roster_id;

  if p_report->>'post' is not null then
    if exists (select 1 from public.gym_feed_reports x where x.kind = 'post' and x.post_id = pid::bigint
                and (x.reporter_ref = ref or x.reporter = m.member_id)) then return jsonb_build_object('already', true); end if;
    if not public._feed_sees_post(f, pid::bigint) then return jsonb_build_object('gone', true); end if;
    select * into q from public.gym_feed_posts where post_id = pid::bigint for update;
    select * into o from public.gym_feed_people where member_id = q.member_id;
    r.kind := 'post'; r.post_id := q.post_id; r.target_v := q.v::text;
    r.copy := jsonb_build_object('name', o.name, 'workout', q.name, 'ex', coalesce((
      select jsonb_agg(split_part(x.ln, chr(9), 1) order by x.n) from unnest(string_to_array(q.body, chr(10))) with ordinality x(ln, n)
       where split_part(x.ln, chr(9), 2) = '' and x.ln <> ''), '[]'));
    if why in ('photo', 'pretend') then r.copy_photo := o.photo; end if;
  else
    select * into o from public.gym_feed_people where person_id = pid::bigint;
    if exists (select 1 from public.gym_feed_reports x where x.kind = 'person' and x.gym_id = o.gym_id and x.target_roster = o.roster_id
                and (x.reporter_ref = ref or x.reporter = m.member_id)) then return jsonb_build_object('already', true); end if;
    select * into o from public._feed_sees(f) s where s.person_id = pid::bigint;
    if o.member_id is null then return jsonb_build_object('gone', true); end if;
    perform 1 from public.gym_feed_people where member_id = o.member_id for update;
    r.kind := 'person'; r.target_v := o.photo_v || ':' || md5(coalesce(o.line, ''));
    r.copy := jsonb_build_object('name', o.name, 'line', o.line); r.copy_photo := o.photo;
  end if;
  if o.member_id is null then return jsonb_build_object('gone', true); end if;
  if (select count(*) from public.gym_feed_reports x where (x.reporter_ref = ref or x.reporter = m.member_id) and x.made_at > now() - interval '24 hours') >= 10 then
    return jsonb_build_object('already', true);
  end if;

  r.only_hq := exists (select 1 from public.gym_staff s where s.gym_id = any (public._branch_ids(o.gym_id)) and s.removed_at is null and s.phone = o.phone);
  insert into public.gym_feed_reports(gym_id, kind, post_id, target_roster, target_member, reporter, reporter_ref, reporter_who, reason, copy, copy_photo, target_v, only_hq)
    values (o.gym_id, r.kind, r.post_id, o.roster_id, o.member_id, m.member_id, ref, md5(f.phone), why, r.copy, r.copy_photo, r.target_v, r.only_hq)
    on conflict do nothing returning * into r;
  if r.report_id is null then return jsonb_build_object('already', true); end if;   -- the same report from a second phone
  if not r.only_hq then
    perform public._alert(o.gym_id, 'feed_report', r.report_id::text, 'feed_report:' || r.report_id, 'all', true,
                          'A member reported a ' || r.kind || ' in the Gym feed', '/feed');
  end if;
  -- Two people = hidden until it is answered; not when "Keep it" was said about the very same text or photo.
  if public._feed_open_reports(r) >= 2
     and not exists (select 1 from public.gym_feed_reports x where x.gym_id = r.gym_id and x.kind = r.kind and x.decision = 'kept' and x.target_v = r.target_v
                      and case when r.kind = 'post' then x.post_id = r.post_id else x.target_roster = r.target_roster end) then
    perform public._feed_hide(r, true);
    perform public._feed_like_note(o.member_id);
  end if;
  return jsonb_build_object('saved', true);
end $$;

create or replace function public.member_feed_block(p_key text, p_person bigint) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; o public.gym_feed_people;
begin
  m := public._feed_member(p_key);
  if public._feed_state(m) <> 'on' then raise exception 'CLOSED'; end if;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is null then raise exception 'CLOSED'; end if;
  -- The same block again (a second tap, a lost answer): the own list, nothing new.
  if exists (select 1 from public.gym_feed_people x join public._feed_own_blocks(f) b on b.of_gym = x.gym_id and b.of_roster = x.roster_id
              where x.person_id = p_person) then return public._feed_blocked(f); end if;
  select * into o from public._feed_sees(f) s where s.person_id = p_person;
  if o.member_id is null then return jsonb_build_object('gone', true); end if;
  if (select count(*) from public._feed_own_blocks(f)) >= 100 then raise exception 'FULL'; end if;
  insert into public.gym_feed_blocks(by_gym, by_roster, of_gym, of_roster, by_phone, of_phone)
    values (f.gym_id, f.roster_id, o.gym_id, o.roster_id, f.phone, o.phone) on conflict do nothing;
  perform public._feed_like_notes(array[m.member_id, o.member_id]);
  return public._feed_blocked(f);
end $$;

-- p_block null: only the list. Works in every state, but only for a proven number: the number says whose blocks they are.
create or replace function public.member_feed_unblock(p_key text, p_block bigint default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; f public.gym_feed_people; b public.gym_feed_blocks;
begin
  m := public._feed_member(p_key);
  if not public._feed_verified(m) then return jsonb_build_object('blocked', '[]'::jsonb); end if;
  select * into f from public.gym_feed_people where member_id = m.member_id;
  if f.member_id is null then f := public._feed_person_now(m); end if;
  if f.roster_id is null then return jsonb_build_object('blocked', '[]'::jsonb); end if;
  select * into b from public._feed_own_blocks(f) x where x.block_id = p_block;
  if b.block_id is not null then
    -- The same person can stand there two times: an old and a new entry of the list.
    delete from public.gym_feed_blocks d where d.block_id in (select x.block_id from public._feed_own_blocks(f) x where x.block_id = b.block_id or x.of_phone = b.of_phone);
    perform public._feed_like_notes(array(select x.member_id from public.gym_feed_people x where x.gym_id = b.of_gym and x.roster_id = b.of_roster) || m.member_id);
  end if;
  return public._feed_blocked(f);
end $$;

-- ================================================================== [1.9] the gym's team and HQ
-- Who asks: g = the gym of the key, ids = the gyms whose feed this person looks after. The desk: the own gym. A trainer: nothing.
create or replace function public._feed_team(p_key text, p_owner boolean, p_write boolean, out g uuid, out ids uuid[], out owner boolean, out who text)
  language plpgsql stable security definer set search_path = public as $$
declare st public.gym_staff := public._staff(p_key);
begin
  if st.staff_id is null then
    g := public._owner_gym(p_key);   -- an old owner key; BAD_KEY for any other
    owner := true; who := 'Owner';
  else
    g := st.gym_id; owner := st.role = 'owner'; who := left(btrim(st.name), 40);
    if not owner and exists (select 1 from public.gym_trainers t where t.staff_id = st.staff_id) then raise exception 'NOT_ALLOWED'; end if;
  end if;
  if p_owner and not owner then raise exception 'OWNER_ONLY'; end if;
  ids := case when owner then public._branch_ids(g) else array[g] end;
  if p_write and exists (select 1 from public.gyms x where x.gym_id = g and x.status = 'suspended') then raise exception 'SUSPENDED'; end if;
end $$;

create or replace function public._feed_full_name(p_gym uuid, p_roster text) returns text
  language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(btrim(r.data->>'fullName'), '') from public.crm_records r
                    where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster), 'A member')
$$;

-- One line for the member who posted. At most 10 lines and 1,000 bytes: the oldest goes.
create or replace function public._feed_notice(p_member uuid, p_by text, p_name text, p_day date) returns void
  language plpgsql security definer set search_path = public as $$
declare j jsonb;
begin
  select coalesce(p.notice, '[]') into j from public.gym_feed_people p where p.member_id = p_member for update;
  if not found then return; end if;
  j := j || jsonb_build_array(jsonb_build_object('k', 'removed', 'by', p_by, 'name', p_name, 'day', to_char(p_day, 'YYYY-MM-DD')));
  while jsonb_array_length(j) > 10 or octet_length(j::text) > 1000 loop j := j - 0; end loop;
  update public.gym_feed_people set notice = j where member_id = p_member;
end $$;

create or replace function public._feed_remove(p_q public.gym_feed_posts, p_side text, p_who text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  update public.gym_feed_posts set removed_at = coalesce(removed_at, now()), removed_by = p_side, removed_name = left(p_who, 40) where post_id = p_q.post_id;
  if p_q.removed_at is null and p_q.kept_at is null then perform public._feed_notice(p_q.member_id, p_side, p_q.name, p_q.day); end if;
end $$;

-- One answer for all open reports on the same thing. "Keep it" closes only those about the very same text or photo. The gym
-- never closes a report that only HQ has.
create or replace function public._feed_decide(p_report bigint, p_side text, p_who text, p_remove boolean) returns void
  language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_reports; q public.gym_feed_posts; x record; prev text := coalesce(current_setting('forgeai.hq', true), 'off'); owner_ uuid;
begin
  select * into r from public.gym_feed_reports where report_id = p_report for update;
  if r.report_id is null then return; end if;
  if p_side = 'hq' then perform set_config('forgeai.hq', 'on', true); end if;
  owner_ := r.target_member;
  if r.kind = 'post' then
    select * into q from public.gym_feed_posts where post_id = r.post_id for update;
    owner_ := coalesce(q.member_id, owner_);
    if q.post_id is not null and p_remove then
      perform public._feed_remove(q, p_side, p_who);
    elsif q.removed_by = 'hq' and p_side = 'hq' then
      update public.gym_feed_posts set removed_at = null, removed_by = null, removed_name = null where post_id = q.post_id;
    end if;
  elsif p_remove then
    update public.gym_feed_people set photo = null, line = null, photo_v = photo_v + 1 where gym_id = r.gym_id and roster_id = r.target_roster;
  end if;
  for x in update public.gym_feed_reports z
              set decided_at = now(), decided_by = p_side, decision = case when p_remove then 'removed' else 'kept' end, decided_name = left(p_who, 40)
            where z.gym_id = r.gym_id and z.kind = r.kind
              and case when r.kind = 'post' then z.post_id = r.post_id else z.target_roster = r.target_roster end
              and (z.report_id = r.report_id
                   or (z.decided_at is null and (p_side = 'hq' or not z.only_hq) and (p_remove or z.target_v is not distinct from r.target_v)))
            returning z.report_id, z.gym_id loop
    perform public._alert_handle(x.gym_id, array['feed_report'], x.report_id::text, null, 'done', p_who);
  end loop;
  if public._feed_open_reports(r) < 2 then perform public._feed_hide(r, false); end if;
  perform public._feed_like_note(owner_);
  perform set_config('forgeai.hq', prev, true);
end $$;

-- A stop was made or taken back: everybody whom it names is read again, in all branches.
create or replace function public._feed_stop_done(p_gym uuid, p_roster text, p_phone text) returns void
  language plpgsql security definer set search_path = public as $$
declare x record; told uuid[];
begin
  for x in select p.member_id, p.gym_id, p.roster_id from public.gym_feed_people p
            where p.gym_id = any (public._branch_ids(p_gym)) and ((p.gym_id = p_gym and p.roster_id = p_roster) or p.phone = p_phone) order by p.member_id loop
    told := public._feed_told_of(x.member_id);
    perform public._feed_refresh(x.gym_id, x.roster_id);
    perform public._feed_like_notes(told || x.member_id);
  end loop;
end $$;

create or replace function public._feed_list_phone(p_gym uuid, p_roster text) returns text
  language sql stable security definer set search_path = public as $$
  select public._norm_phone(r.data->>'phone') from public.crm_records r where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster
$$;

create or replace function public._feed_stopped(p_ids uuid[]) returns jsonb
  language sql stable security definer set search_path = public as $$
  -- A stop by HQ after a report about the gym's own team is not named: the gym does not learn of such a report.
  select coalesce(jsonb_agg(jsonb_build_object('gym', s.gym_id, 'roster', s.roster_id, 'name', public._feed_full_name(s.gym_id, s.roster_id),
           'branch', public._feed_branch(s.gym_id), 'reason', s.reason, 'by', s.by_side, 'who', case when s.by_side = 'gym' then s.by_name end,
           'on', to_char(s.at at time zone 'Asia/Kolkata', 'YYYY-MM-DD')) order by s.at desc), '[]')
    from public.gym_feed_stops s
   where s.gym_id = any (p_ids)
     and not (s.by_side = 'hq' and exists (select 1 from public.gym_feed_reports r where r.gym_id = s.gym_id and r.target_roster = s.roster_id and r.only_hq))
$$;

-- The page of the panel. Only posts that gym mates see by now, so the team does not learn the hour of a workout either.
-- "photos" holds each photo one time, by person. An open report that only HQ has is not in it, in no way.
create or replace function public.owner_feed(p_key text, p_before jsonb default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare t record; off_ timestamptz; page jsonb; gone jsonb; reps jsonb; bd date; bi bigint;
begin
  select * into t from public._feed_team(p_key, false, false);
  if p_before is not null and jsonb_typeof(p_before) <> 'null' then
    bd := public._iso_day(p_before->>0);
    if jsonb_typeof(p_before) <> 'array' or bd is null or coalesce(p_before->>1, '') !~ '^[0-9]{1,16}$' then raise exception 'INVALID'; end if;
    bi := (p_before->>1)::bigint;
  end if;
  select g.off_at into off_ from public.gym_feed_gyms g where g.gym_id = t.g;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.post_id, 'person', x.person_id, 'gym', x.gym_id, 'roster', x.roster_id,
           'name', public._feed_full_name(x.gym_id, x.roster_id), 'branch', public._feed_branch(x.gym_id), 'day', to_char(x.day, 'YYYY-MM-DD'),
           'workout', x.name, 'min', x.minutes, 'kg', x.kg,
           'likes', (select count(*) from public.gym_feed_likes l join public.gym_feed_people k on k.member_id = l.member_id
                      where l.post_id = x.post_id and public._feed_in(k))) order by x.day desc, x.post_id desc), '[]') into page
    from (select q.post_id, q.gym_id, q.day, q.name, q.minutes, q.kg, p.person_id, p.roster_id
            from public.gym_feed_posts q join public.gym_feed_people p on p.member_id = q.member_id
           where q.gym_id = any (t.ids) and q.kept_at is null and q.removed_at is null and q.show_at <= now() and q.day > public._feed_today() - 90
             and public._feed_in(p) and (bd is null or (q.day, q.post_id) < (bd, bi))
           order by q.day desc, q.post_id desc limit 31) x;
  select coalesce(jsonb_agg(jsonb_build_object('id', q.post_id, 'person', p.person_id, 'gym', q.gym_id, 'roster', p.roster_id,
           'name', public._feed_full_name(q.gym_id, p.roster_id), 'branch', public._feed_branch(q.gym_id), 'day', to_char(q.day, 'YYYY-MM-DD'),
           'workout', q.name, 'on', to_char(q.removed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), 'by', q.removed_by,
           'who', case when q.removed_by = 'gym' then q.removed_name end) order by q.removed_at desc, q.post_id), '[]') into gone
    from public.gym_feed_posts q join public.gym_feed_people p on p.member_id = q.member_id
   where q.gym_id = any (t.ids) and q.removed_at > now() - interval '30 days' and q.kept_at is null
     and not (q.removed_by = 'hq' and exists (select 1 from public.gym_feed_reports r where r.gym_id = q.gym_id and r.post_id = q.post_id and r.only_hq));
  select coalesce(jsonb_agg(jsonb_build_object('id', x.report_id, 'kind', x.kind, 'post', x.post_id, 'gym', x.gym_id, 'roster', x.target_roster,
           'name', public._feed_full_name(x.gym_id, x.target_roster), 'branch', public._feed_branch(x.gym_id), 'reason', x.reason, 'copy', x.copy,
           'photo', translate(encode(x.copy_photo, 'base64'), chr(10), ''), 'on', to_char(x.made_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
           'state', case when x.decided_at is null then 'open' else 'hq' end, 'decision', x.decision)
           order by (x.decided_at is null) desc, x.made_at desc), '[]') into reps
    from (select r.* from public.gym_feed_reports r
           where r.gym_id = any (t.ids) and not r.only_hq and (r.decided_at is null or (r.decided_by = 'hq' and r.decided_at > now() - interval '30 days'))
           order by (r.decided_at is null) desc, r.made_at desc limit 50) x;
  return jsonb_build_object('canStop', t.owner, 'on', off_ is null and public._feed_live(), 'offAt', to_char(off_ at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
    'sharing', (select count(*) from public.gym_feed_people p where p.gym_id = any (t.ids) and public._feed_in(p)),
    'members', (select count(*) from public.gym_members m where m.gym_id = any (t.ids) and m.left_at is null),
    'reports', reps, 'posts', page - 30, 'more', jsonb_array_length(page) > 30, 'removed', gone,
    'photos', coalesce((select jsonb_agg(jsonb_build_array(p.person_id, translate(encode(p.photo, 'base64'), chr(10), '')) order by p.person_id)
                          from public.gym_feed_people p
                         where p.gym_id = any (t.ids) and p.photo is not null
                           and p.person_id in (select (e->>'person')::bigint from jsonb_array_elements((page - 30) || gone) e)), '[]'),
    'stopped', case when t.owner then public._feed_stopped(t.ids) else '[]'::jsonb end);
end $$;

-- Remove a post, or put it back within 30 days. post null: there is no such post in the gyms of this key.
create or replace function public.owner_feed_post(p_key text, p_post bigint, p_show boolean) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare t record; q public.gym_feed_posts; x record; r public.gym_feed_reports;
begin
  select * into t from public._feed_team(p_key, false, true);
  if p_show is null then raise exception 'INVALID'; end if;
  select * into q from public.gym_feed_posts where post_id = p_post and gym_id = any (t.ids) and kept_at is null for update;
  if q.post_id is null then return jsonb_build_object('post', null); end if;
  if q.removed_by = 'hq' then raise exception 'BY_METTLEUP'; end if;
  if p_show then
    if q.removed_at < now() - interval '30 days' then raise exception 'TOO_LATE'; end if;
    update public.gym_feed_posts set removed_at = null, removed_by = null, removed_name = null where post_id = q.post_id;
    -- The line that says "removed" goes too, when the member has not read it yet.
    if q.removed_at is not null then
      update public.gym_feed_people p set notice = nullif((select coalesce(jsonb_agg(e order by n), '[]') from jsonb_array_elements(p.notice) with ordinality z(e, n)
                                                            where (e->>'day', e->>'name') is distinct from (to_char(q.day, 'YYYY-MM-DD'), q.name)), '[]')
       where p.member_id = q.member_id and p.notice is not null;
    end if;
  elsif q.removed_at is null then
    -- The open reports about it are answered by this.
    select z.* into r from public.gym_feed_reports z where z.gym_id = q.gym_id and z.post_id = q.post_id and z.decided_at is null and not z.only_hq limit 1;
    if r.report_id is not null then perform public._feed_decide(r.report_id, 'gym', t.who, true); else perform public._feed_remove(q, 'gym', t.who); end if;
  end if;
  perform public._feed_like_note(q.member_id);
  return jsonb_build_object('post', jsonb_build_object('id', q.post_id, 'removed', not p_show, 'by', case when not p_show then 'gym' end));
end $$;

create or replace function public.owner_feed_report(p_key text, p_report bigint, p_remove boolean) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare t record; r public.gym_feed_reports;
begin
  select * into t from public._feed_team(p_key, false, true);
  if p_remove is null then raise exception 'INVALID'; end if;
  select * into r from public.gym_feed_reports where report_id = p_report and gym_id = any (t.ids) and not only_hq for update;
  if r.report_id is null then return jsonb_build_object('report', null); end if;
  if r.decided_at is not null then raise exception 'DECIDED'; end if;
  perform public._feed_decide(p_report, 'gym', t.who, p_remove);
  return jsonb_build_object('report', jsonb_build_object('id', p_report, 'decision', case when p_remove then 'removed' else 'kept' end));
end $$;

create or replace function public.owner_feed_stop(p_key text, p_gym uuid, p_roster text, p_stop boolean, p_reason text) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare t record; ph text; why text := btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
begin
  select * into t from public._feed_team(p_key, true, true);
  if p_stop is null or (p_stop and char_length(why) not between 3 and 200) then raise exception 'INVALID'; end if;
  if not coalesce(p_gym = any (t.ids), false)
     or not (exists (select 1 from public.crm_records r where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster)
             or exists (select 1 from public.gym_feed_stops s where s.gym_id = p_gym and s.roster_id = p_roster)) then
    return jsonb_build_object('stopped', null);
  end if;
  ph := public._feed_list_phone(p_gym, p_roster);
  if exists (select 1 from public.gym_feed_stops s where s.gym_id = any (t.ids) and s.by_side = 'hq'
              and ((s.gym_id = p_gym and s.roster_id = p_roster) or s.phone = ph)) then raise exception 'BY_METTLEUP'; end if;
  if p_stop then
    insert into public.gym_feed_stops(gym_id, roster_id, by_side, by_name, reason, phone) values (p_gym, p_roster, 'gym', t.who, why, ph)
      on conflict (gym_id, roster_id) do update set by_name = excluded.by_name, reason = excluded.reason, phone = excluded.phone, at = now();
  else
    delete from public.gym_feed_stops s where s.gym_id = any (t.ids) and ((s.gym_id = p_gym and s.roster_id = p_roster) or s.phone = ph);
  end if;
  perform public._feed_stop_done(p_gym, p_roster, ph);
  return jsonb_build_object('stopped', public._feed_stopped(t.ids));
end $$;

-- For all branches. The first "off" counts: its 30 days do not start again.
create or replace function public.owner_feed_switch(p_key text, p_on boolean) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from public._feed_team(p_key, true, true);
  if p_on is null then raise exception 'INVALID'; end if;
  if p_on then
    delete from public.gym_feed_gyms where gym_id = any (t.ids);
  else
    insert into public.gym_feed_gyms(gym_id, off_by) select x, t.who from unnest(t.ids) x on conflict do nothing;
    delete from public.member_push_notes where kind = 'feed_like' and done_at is null
       and member_id in (select p.member_id from public.gym_feed_people p where p.gym_id = any (t.ids));
  end if;
  return jsonb_build_object('on', p_on);
end $$;

-- What one report looks like in HQ. Only here stands who reported.
create or replace function public._feed_hq_report(r public.gym_feed_reports) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.report_id, 'gymId', r.gym_id, 'gym', (select g.name from public.gyms g where g.gym_id = r.gym_id), 'kind', r.kind,
    'reason', r.reason, 'at', to_char(r.made_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'until', to_char((r.made_at + interval '24 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'name', coalesce(r.copy->>'name', 'A member'), 'copy', r.copy, 'hasPhoto', r.copy_photo is not null, 'onlyHq', r.only_hq,
    'reporter', public._feed_list_name(split_part(r.reporter_ref, ':', 1)::uuid, substr(r.reporter_ref, 38)),
    'blockedBy', (select count(*) from public.gym_feed_blocks b where b.of_gym = r.gym_id and b.of_roster = r.target_roster),
    'decidedBy', r.decided_by, 'decision', r.decision, 'decidedName', r.decided_name,
    'decidedAt', to_char(r.decided_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
$$;

-- Open ones first, the oldest on top, 50; p_all: then the answered ones. "many" = blocked by 3 or more people in 30 days.
create or replace function public.hq_feed_reports(p_all boolean default false) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return jsonb_build_object(
    'open', (select count(*) from public.gym_feed_reports where decided_at is null),
    'oldest', (select to_char(min(made_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from public.gym_feed_reports where decided_at is null),
    'reports', coalesce((select jsonb_agg(public._feed_hq_report(x.r) order by x.n)
                           from (select r, row_number() over (order by (r.decided_at is null) desc, case when r.decided_at is null then r.made_at end, r.decided_at desc) as n
                                   from public.gym_feed_reports r where r.decided_at is null or coalesce(p_all, false)
                                  order by n limit 50) x), '[]'),
    'many', coalesce((select jsonb_agg(jsonb_build_object('gymId', x.of_gym, 'gym', (select g.name from public.gyms g where g.gym_id = x.of_gym),
                                 'name', public._feed_list_name(x.of_gym, x.of_roster), 'count', x.n) order by x.n desc, x.of_gym, x.of_roster)
                        from (select b.of_gym, b.of_roster, count(*) as n from public.gym_feed_blocks b where b.at > now() - interval '30 days'
                               group by b.of_gym, b.of_roster having count(*) >= 3 order by n desc limit 50) x), '[]'));
end $$;

create or replace function public.hq_feed_photo(p_report bigint) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return jsonb_build_object('photo', (select translate(encode(r.copy_photo, 'base64'), chr(10), '') from public.gym_feed_reports r where r.report_id = p_report));
end $$;

-- HQ may answer again what the gym has answered; HQ's answer stands above it. Works for a gym on hold.
create or replace function public.hq_feed_decide(p_who text, p_report bigint, p_remove boolean, p_stop boolean default false) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare r public.gym_feed_reports; ph text;
begin
  perform public._hq_guard();
  if p_remove is null then raise exception 'INVALID'; end if;
  select * into r from public.gym_feed_reports where report_id = p_report for update;
  if r.report_id is null then return jsonb_build_object('report', null); end if;
  perform public._hq_log(p_who, 'feed_report', r.gym_id, null, jsonb_build_object('report', r.report_id, 'kind', r.kind, 'remove', p_remove, 'stop', coalesce(p_stop, false)));
  perform public._feed_decide(p_report, 'hq', 'MettleUp', p_remove);
  if p_stop then
    ph := public._feed_list_phone(r.gym_id, r.target_roster);
    insert into public.gym_feed_stops(gym_id, roster_id, by_side, by_name, reason, phone)
      values (r.gym_id, r.target_roster, 'hq', 'MettleUp', 'Stopped by MettleUp after a report', ph)
      on conflict (gym_id, roster_id) do update set by_side = 'hq', by_name = excluded.by_name, reason = excluded.reason, phone = excluded.phone, at = now();
    perform public._feed_stop_done(r.gym_id, r.target_roster, ph);
  end if;
  select * into r from public.gym_feed_reports where report_id = p_report;
  return jsonb_build_object('report', public._feed_hq_report(r));
end $$;

-- ================================================================== [1.10] under 18, account deleted, size of a try-out gym
-- The list person of an app entry, only when it is sure: an unproven number names nobody.
create or replace function public._feed_roster_of(m public.gym_members) returns text
  language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select p.roster_id from public.gym_feed_people p where p.member_id = m.member_id),
                  case when public._feed_verified(m) then (public._feed_person_now(m)).roster_id end);
end $$;

-- What the person shared, the blocks and reports that the person made, and the reports with a copy of the photo and the words.
-- The blocks that others made about this person stay: else "I am under 18" would be the way out of a block.
create or replace function public._feed_under18(m public.gym_members) returns void
  language plpgsql security definer set search_path = public as $$
declare rid text := public._feed_roster_of(m); x record;
begin
  perform public._feed_forget(m.member_id);
  delete from public.gym_feed_blocks where by_gym = m.gym_id and by_roster = rid;
  for x in delete from public.gym_feed_reports r
            where r.reporter = m.member_id or r.target_member = m.member_id or r.reporter_ref = m.gym_id || ':' || rid
               or (r.gym_id = m.gym_id and r.target_roster = rid)
            returning r.report_id, r.gym_id loop
    perform public._alert_handle(x.gym_id, array['feed_report'], x.report_id::text, null, 'done', null);
  end loop;
end $$;

create or replace function public._feed_account_gone(p_user uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare m public.gym_members; rid text;
begin
  for m in select g.* from public.gym_member_signins s join public.gym_members g on g.member_id = s.member_id where s.user_id = p_user order by g.member_id loop
    rid := public._feed_roster_of(m);
    perform public._feed_forget(m.member_id);
    delete from public.gym_feed_blocks where by_gym = m.gym_id and by_roster = rid;
  end loop;
end $$;

-- FIVE OLDER FUNCTIONS CHANGE, each by one exact swap on its text in the database (the way of 0223): the newest texts are those of
-- 0167 (gym_member_under18_delete), 0183 (member_account_delete), 0202 (_try_out_used), 0127 (_alert_visible) and 0238 (_board_order).
do $mig$
declare r record; d text; n int;
begin
  for r in select * from (values
    ('public.gym_member_under18_delete(text)', '_feed_under18',
$a$  return jsonb_build_object('deleted', true);$a$,
$b$  perform public._feed_under18(m);  -- 0239
  return jsonb_build_object('deleted', true);$b$),
    ('public.member_account_delete()', '_feed_account_gone',
$a$  delete from public.member_items where member_id = uid;$a$,
$b$  delete from public.member_items where member_id = uid;
  perform public._feed_account_gone(uid);  -- 0239$b$),
    ('public._try_out_used(uuid, text)', 'gym_feed_posts',
$a$         + coalesce((select sum(pg_column_size(w.exercises) + 200) from public.gym_mate_workouts w where w.gym_id = any(ids)), 0)$a$,
$b$         + coalesce((select sum(pg_column_size(w.exercises) + 200) from public.gym_mate_workouts w where w.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(q.body) + coalesce(pg_column_size(q.sum), 0) + 300) from public.gym_feed_posts q where q.gym_id = any(ids)), 0)  -- 0239
         + coalesce((select sum(coalesce(octet_length(f.photo), 0) + coalesce(pg_column_size(f.base), 0) + coalesce(pg_column_size(f.sum), 0) + 300) from public.gym_feed_people f where f.gym_id = any(ids)), 0)  -- 0239$b$),
    ('public._alert_visible(jsonb, public.gym_alerts)', 'feed_report',
$a$  if a.audience = 'all' then return true; end if;$a$,
$b$  if a.kind = 'feed_report' and not coalesce((v->>'owner')::boolean, false) and coalesce((v->>'trainer')::boolean, false) then return false; end if;  -- 0239
  if a.audience = 'all' then return true; end if;$b$),
    ('public._board_order(uuid, text, boolean, uuid)', '_feed_board_rows',
$a$    from public._board_rows(p_gym, p_measure) x
    left join public._board_rows(p_gym, case when p_measure = 'kg' then 'workouts' else 'kg' end) o on o.m_id = x.m_id$a$,
$b$    from public._feed_board_rows(p_gym, p_measure, p_all) x  -- 0239
    left join public._feed_board_rows(p_gym, case when p_measure = 'kg' then 'workouts' else 'kg' end, p_all) o on o.m_id = x.m_id$b$)
  ) v(fn, mark, had, put) loop
    -- Compared without the CR of a text that was pasted with Windows line ends.
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
    continue when position(r.mark in d) > 0;
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n <> 1 then raise exception '0239: % has the old piece % times, 1 is expected. Nothing was changed.', r.fn, n; end if;
    execute replace(d, r.had, r.put);
  end loop;
end $mig$;

-- ================================================================== rights: nobody calls a feed function but the app's own calls
do $rights$
declare
  f text;
  -- Each checks the key itself: the member's, or the one of the gym's team (the same list stands in supabase/tests/security.sql).
  app constant text[] := array['member_feed', 'member_feed_on', 'member_feed_off', 'member_feed_me', 'member_feed_send', 'member_feed_person', 'member_feed_like', 'member_feed_report',
                               'member_feed_block', 'member_feed_unblock', 'member_ranking',
                               'owner_feed', 'owner_feed_post', 'owner_feed_report', 'owner_feed_stop', 'owner_feed_switch'];
  hq constant text[] := array['hq_feed_reports', 'hq_feed_photo', 'hq_feed_decide'];
begin
  for f in select p.oid::regprocedure::text from pg_proc p
            where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^_feed_' or p.proname = any (app || hq)) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (app) loop
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (hq) loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $rights$;

commit;
notify pgrst, 'reload schema';

-- ================================================================== the way back
-- Take away "-- " at the start of each line between the two marks and run them (scripts/ci/gym_feed_undo.sh does this in CI).
-- After the panel and the app use the feed, dropping the tables deletes posts: then drop only the four triggers and take the
-- rights of the app functions away.
-- UNDO BEGIN
-- begin;
-- set local lock_timeout = '3s';
-- lock table public.crm_records in share row exclusive mode;
-- -- The five older functions get their old piece back (the swap of [1.10], backwards), then the two kind checks.
-- do $mig$
-- declare r record; d text; n int;
-- begin
--   for r in select * from (values
--     ('public.gym_member_under18_delete(text)', '_feed_under18',
-- $a$  return jsonb_build_object('deleted', true);$a$,
-- $b$  perform public._feed_under18(m);  -- 0239
--   return jsonb_build_object('deleted', true);$b$),
--     ('public.member_account_delete()', '_feed_account_gone',
-- $a$  delete from public.member_items where member_id = uid;$a$,
-- $b$  delete from public.member_items where member_id = uid;
--   perform public._feed_account_gone(uid);  -- 0239$b$),
--     ('public._try_out_used(uuid, text)', 'gym_feed_posts',
-- $a$         + coalesce((select sum(pg_column_size(w.exercises) + 200) from public.gym_mate_workouts w where w.gym_id = any(ids)), 0)$a$,
-- $b$         + coalesce((select sum(pg_column_size(w.exercises) + 200) from public.gym_mate_workouts w where w.gym_id = any(ids)), 0)
--          + coalesce((select sum(pg_column_size(q.body) + coalesce(pg_column_size(q.sum), 0) + 300) from public.gym_feed_posts q where q.gym_id = any(ids)), 0)  -- 0239
--          + coalesce((select sum(coalesce(octet_length(f.photo), 0) + coalesce(pg_column_size(f.base), 0) + coalesce(pg_column_size(f.sum), 0) + 300) from public.gym_feed_people f where f.gym_id = any(ids)), 0)  -- 0239$b$),
--     ('public._alert_visible(jsonb, public.gym_alerts)', 'feed_report',
-- $a$  if a.audience = 'all' then return true; end if;$a$,
-- $b$  if a.kind = 'feed_report' and not coalesce((v->>'owner')::boolean, false) and coalesce((v->>'trainer')::boolean, false) then return false; end if;  -- 0239
--   if a.audience = 'all' then return true; end if;$b$),
--     ('public._board_order(uuid, text, boolean, uuid)', '_feed_board_rows',
-- $a$    from public._board_rows(p_gym, p_measure) x
--     left join public._board_rows(p_gym, case when p_measure = 'kg' then 'workouts' else 'kg' end) o on o.m_id = x.m_id$a$,
-- $b$    from public._feed_board_rows(p_gym, p_measure, p_all) x  -- 0239
--     left join public._feed_board_rows(p_gym, case when p_measure = 'kg' then 'workouts' else 'kg' end, p_all) o on o.m_id = x.m_id$b$)
--   ) v(fn, mark, put, had) loop
--     -- Compared without the CR of a text that was pasted with Windows line ends.
--     d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
--     r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
--     continue when position(r.mark in d) = 0;
--     n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
--     if n <> 1 then raise exception '0239: % has the new piece % times, 1 is expected. Nothing was changed.', r.fn, n; end if;
--     execute replace(d, r.had, r.put);
--   end loop;
-- end $mig$;
-- delete from public.gym_alerts where kind = 'feed_report';
-- delete from public.member_push_notes where kind = 'feed_like';
-- do $kinds$
-- declare c record; nm text; def text;
-- begin
--   for c in select * from (values ('public.gym_alerts', 'feed_report'), ('public.member_push_notes', 'feed_like')) v(tbl, new_kind) loop
--     select x.conname::text, pg_get_constraintdef(x.oid) into nm, def from pg_constraint x
--      where x.conrelid = c.tbl::regclass and x.contype = 'c' and position(quote_literal(c.new_kind) in pg_get_constraintdef(x.oid)) > 0;
--     continue when nm is null;
--     execute format('alter table %s drop constraint %I', c.tbl, nm);
--     execute format('alter table %s add constraint %I check (kind in (%s))', c.tbl, nm,
--       (select string_agg(quote_literal(m[1]), ', ') from regexp_matches(def, '''([a-z_]+)''', 'g') m where m[1] <> c.new_kind));
--   end loop;
-- end $kinds$;
-- drop trigger if exists crm_records_feed_ins on public.crm_records;
-- drop trigger if exists crm_records_feed_upd on public.crm_records;
-- drop trigger if exists crm_records_feed_del on public.crm_records;
-- drop trigger if exists gym_members_feed on public.gym_members;
-- delete from public.keep_rules where table_name in ('gym_feed_gyms', 'gym_feed_people', 'gym_feed_posts', 'gym_feed_likes', 'gym_feed_blocks', 'gym_feed_stops', 'gym_feed_reports');
-- do $undo$
-- declare f text;
-- begin
--   for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname <> '_feed_id'
--       and (p.proname ~ '^_feed_' or p.proname in ('member_feed', 'member_feed_on', 'member_feed_off', 'member_feed_me', 'member_feed_send', 'member_feed_person', 'member_feed_like', 'member_feed_report',
--         'member_feed_block', 'member_feed_unblock', 'member_ranking',
--         'owner_feed', 'owner_feed_post', 'owner_feed_report', 'owner_feed_stop', 'owner_feed_switch',
--         'hq_feed_reports', 'hq_feed_photo', 'hq_feed_decide')) loop
--     execute 'drop function ' || f;
--   end loop;
-- end $undo$;
-- drop table if exists public.gym_feed_likes, public.gym_feed_posts, public.gym_feed_people, public.gym_feed_gyms, public.gym_feed_blocks, public.gym_feed_stops, public.gym_feed_reports;
-- drop function if exists public._feed_id();
-- commit;
-- notify pgrst, 'reload schema';
-- UNDO END
