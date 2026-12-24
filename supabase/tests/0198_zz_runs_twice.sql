-- Only on the branch red/server-batch-3: the file 0198 runs twice here, then its own test. Never on main.
-- 0198 R-1251 D-75 (24 Dec 2026): praise and prize messages stop using the gym's 10 messages of the day.
-- Plan: openspec/changes/praise-has-its-own-limit.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0140; deploy the panel first (it knows the mark).
-- Test: supabase/tests/0198_praise_own_limit.sql (red before this file, green after it).
--
-- WHY: a gym may send 10 in-app messages a day, and from the 3rd one the phones show no pop-up (0042). "Well done" to one
--   member and the message to each challenge winner (0047, one for each Give since 0048) used the same count. So after 10 of
--   them "The gym is closed today" was refused, after 2 of them it came without a pop-up, and the 3rd winner's phone
--   stayed silent.
--
-- WHAT:
--   1. gym_messages.apart: null = counts as before; 'person' = an announcement sent now to exactly one app member;
--      'prize' = the message to a challenge winner. Rows of before this file stay null.
--   2. Rows with a mark are not in the 10 a day and not in the "quiet from the 3rd" count, and always pop up.
--   3. The first 2 personal messages of an India day to one member, and the first 50 of the gym, get the mark. Any further
--      one is an ordinary message: it counts in the 10 and follows the quiet rule, as before. Nothing is refused that was
--      not refused before. A message that was taken back keeps its place, as in the 10. 'prize' needs no number: a
--      winner's line is given once only (0047).
--   4. A personal message that reaches nobody (the member left) answers NO_ONE, also after the gym's 10.
--   5. The owner's answers name the mark ('apart', also when null), so the panel counts as the server does. The Sent list
--      holds the newest 100 without a mark and the newest 100 with one, so praise pushes no other message out of it. The
--      member app gets no new key.
--   Not changed: the 10 a day and the quiet rule for all other messages, 1 offer a day and 3 a week, timed messages, a
--   message to one member that is not an announcement, who may send, the member's own switches, the 6 hours of hq_push_next.
--
-- HOW: the lines are swapped inside the functions as they are now (0173's way), so no other line of them can change. Each
--   swap must find its old text the expected number of times, or the whole file stops and names the function.
--   _message_quiet: 0196 (R-1199) writes this function again as a whole. The two swaps here fit 0042's text and 0196's.
--   Run 0196 first, then this file. If 0196 is ever run after it (or again), run this file again.
--
-- Undo: run again _message_quiet of 0196 (of 0042 when 0196 is not live), owner_send_message of 0042, _challenge_rewards of 0047, owner_messages of 0025 and the
--   p_once form of owner_send_message of 0140; drop function public._message_apart(uuid, text, uuid[], timestamptz).
--   The column may stay.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public.owner_send_message(text, text, text, text, uuid[], timestamptz, text)') is null
     or to_regprocedure('public._challenge_rewards(uuid)') is null then
    raise exception '0198 needs 0047 and 0140 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ the mark
alter table public.gym_messages add column if not exists apart text;
alter table public.gym_messages drop constraint if exists gym_messages_apart_check;
alter table public.gym_messages add constraint gym_messages_apart_check check (apart is null or apart in ('person', 'prize'));

-- 'person' when this send is a personal message with a free place left, else null. NO_ONE when it reaches nobody. owner_send_message calls it
-- while it holds the gym's row lock, so two sends never miss each other.
create or replace function public._message_apart(p_gym uuid, p_kind text, p_to uuid[], p_at timestamptz) returns text
  language plpgsql security definer set search_path = public as $$
declare
  who uuid[];
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if p_kind is distinct from 'announcement' or p_to is null or p_at is not null then return null; end if;
  select array_agg(distinct gm.member_id) into who from public.gym_members gm
   where gm.gym_id = p_gym and gm.left_at is null and gm.member_id = any(p_to);
  if who is null then raise exception 'NO_ONE'; end if;  -- nobody of the list is here any more: say so before TOO_MANY
  if array_length(who, 1) <> 1 then return null; end if;
  -- The free places are used up: an ordinary message of the gym's 10.
  if (select count(*) from public.gym_messages m join public.gym_message_to t on t.message_id = m.message_id
       where m.gym_id = p_gym and m.apart = 'person' and m.created_at >= day_start and t.member_id = who[1]) >= 2 then
    return null;
  end if;
  if (select count(*) from public.gym_messages m
       where m.gym_id = p_gym and m.apart = 'person' and m.created_at >= day_start) >= 50 then
    return null;
  end if;
  return 'person';
end $$;
revoke all on function public._message_apart(uuid, text, uuid[], timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------------ the swaps
do $mig$
declare
  s record; f oid; d text; n int;
begin
  for s in
    select * from (values
      -- 0042 or 0196: the quiet rule
      (1, 'public._message_quiet()',
       'where gym_id = new.gym_id and withdrawn_at is null',
       'where gym_id = new.gym_id and apart is null and withdrawn_at is null', 1),
      (2, 'public._message_quiet()',
       'return new;',
       'if new.apart is not null then new.quiet := false; end if; return new;', 1),
      -- 0042: the send
      (3, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'm public.gym_messages;',
       'm public.gym_messages; way text;', 1),
      (4, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'select count(*) into n from public.gym_messages where gym_id = g and created_at >= today_start;',
       'way := public._message_apart(g, p_kind, p_to, at_time); select count(*) into n from public.gym_messages where gym_id = g and apart is null and created_at >= today_start;', 1),
      (5, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'if n >= 10 then raise exception ''TOO_MANY''; end if;',
       'if way is null and n >= 10 then raise exception ''TOO_MANY''; end if;', 1),
      (6, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, send_at, to_group)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, send_at, to_group, apart)', 2),
      (7, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'values (g, p_kind, t, b, n, at_time, false)',
       'values (g, p_kind, t, b, n, at_time, false, null)', 1),
      (8, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'values (g, p_kind, t, b, n, at_time, true)',
       'values (g, p_kind, t, b, n, at_time, true, way)', 1),
      (9, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       '''toGroup'', m.to_group);',
       '''toGroup'', m.to_group, ''apart'', m.apart);', 1),
      -- 0140: the answer to a second try of the same send
      (10, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz, text)',
       '''toGroup'', m.to_group, ''again'', true);',
       '''toGroup'', m.to_group, ''apart'', m.apart, ''again'', true);', 1),
      -- 0025: the Sent list
      (11, 'public.owner_messages(text)',
       '''toGroup'', m.to_group) as j',
       '''toGroup'', m.to_group, ''apart'', m.apart) as j', 1),
      (15, 'public.owner_messages(text)',
       'where m.gym_id = public._owner_gym(p_key)',
       'where m.gym_id = public._owner_gym(p_key) and m.message_id in (select k.message_id from (select z.message_id, row_number() over (partition by z.apart is null order by z.created_at desc, z.message_id) as nr from public.gym_messages z where z.gym_id = (select public._owner_gym(p_key))) k where k.nr <= 100)', 1),
      (16, 'public.owner_messages(text)',
       'limit 100) x',
       'limit 200) x', 1),
      -- 0047: the winners' messages
      (12, 'public._challenge_rewards(uuid)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart)', 2),
      (13, 'public._challenge_rewards(uuid)',
       'array_length(added, 1), true)',
       'array_length(added, 1), true, ''prize'')', 1),
      (14, 'public._challenge_rewards(uuid)',
       'array_length(by_hand, 1), true)',
       'array_length(by_hand, 1), true, ''prize'')', 1)
    ) as x(step, fn, was, becomes, times) order by step
  loop
    f := s.fn::regprocedure;
    d := pg_get_functiondef(f);
    n := (length(d) - length(replace(d, s.becomes, ''))) / length(s.becomes);
    if n = s.times then continue; end if;  -- this file ran before
    if n <> 0 then raise exception '0198: swap % in % is half done (% of %). Nothing was swapped.', s.step, s.fn, n, s.times; end if;
    n := (length(d) - length(replace(d, s.was, ''))) / length(s.was);
    if n <> s.times then raise exception '0198: swap % in %: its old text was expected % times and found % times. Nothing was swapped.', s.step, s.fn, s.times, n; end if;
    execute replace(d, s.was, s.becomes);
  end loop;
end $mig$;

notify pgrst, 'reload schema';

-- 0198 R-1251 D-75 (24 Dec 2026): praise and prize messages stop using the gym's 10 messages of the day.
-- Plan: openspec/changes/praise-has-its-own-limit.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0140; deploy the panel first (it knows the mark).
-- Test: supabase/tests/0198_praise_own_limit.sql (red before this file, green after it).
--
-- WHY: a gym may send 10 in-app messages a day, and from the 3rd one the phones show no pop-up (0042). "Well done" to one
--   member and the message to each challenge winner (0047, one for each Give since 0048) used the same count. So after 10 of
--   them "The gym is closed today" was refused, after 2 of them it came without a pop-up, and the 3rd winner's phone
--   stayed silent.
--
-- WHAT:
--   1. gym_messages.apart: null = counts as before; 'person' = an announcement sent now to exactly one app member;
--      'prize' = the message to a challenge winner. Rows of before this file stay null.
--   2. Rows with a mark are not in the 10 a day and not in the "quiet from the 3rd" count, and always pop up.
--   3. The first 2 personal messages of an India day to one member, and the first 50 of the gym, get the mark. Any further
--      one is an ordinary message: it counts in the 10 and follows the quiet rule, as before. Nothing is refused that was
--      not refused before. A message that was taken back keeps its place, as in the 10. 'prize' needs no number: a
--      winner's line is given once only (0047).
--   4. A personal message that reaches nobody (the member left) answers NO_ONE, also after the gym's 10.
--   5. The owner's answers name the mark ('apart', also when null), so the panel counts as the server does. The Sent list
--      holds the newest 100 without a mark and the newest 100 with one, so praise pushes no other message out of it. The
--      member app gets no new key.
--   Not changed: the 10 a day and the quiet rule for all other messages, 1 offer a day and 3 a week, timed messages, a
--   message to one member that is not an announcement, who may send, the member's own switches, the 6 hours of hq_push_next.
--
-- HOW: the lines are swapped inside the functions as they are now (0173's way), so no other line of them can change. Each
--   swap must find its old text the expected number of times, or the whole file stops and names the function.
--   _message_quiet: 0196 (R-1199) writes this function again as a whole. The two swaps here fit 0042's text and 0196's.
--   Run 0196 first, then this file. If 0196 is ever run after it (or again), run this file again.
--
-- Undo: run again _message_quiet of 0196 (of 0042 when 0196 is not live), owner_send_message of 0042, _challenge_rewards of 0047, owner_messages of 0025 and the
--   p_once form of owner_send_message of 0140; drop function public._message_apart(uuid, text, uuid[], timestamptz).
--   The column may stay.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public.owner_send_message(text, text, text, text, uuid[], timestamptz, text)') is null
     or to_regprocedure('public._challenge_rewards(uuid)') is null then
    raise exception '0198 needs 0047 and 0140 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ the mark
alter table public.gym_messages add column if not exists apart text;
alter table public.gym_messages drop constraint if exists gym_messages_apart_check;
alter table public.gym_messages add constraint gym_messages_apart_check check (apart is null or apart in ('person', 'prize'));

-- 'person' when this send is a personal message with a free place left, else null. NO_ONE when it reaches nobody. owner_send_message calls it
-- while it holds the gym's row lock, so two sends never miss each other.
create or replace function public._message_apart(p_gym uuid, p_kind text, p_to uuid[], p_at timestamptz) returns text
  language plpgsql security definer set search_path = public as $$
declare
  who uuid[];
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if p_kind is distinct from 'announcement' or p_to is null or p_at is not null then return null; end if;
  select array_agg(distinct gm.member_id) into who from public.gym_members gm
   where gm.gym_id = p_gym and gm.left_at is null and gm.member_id = any(p_to);
  if who is null then raise exception 'NO_ONE'; end if;  -- nobody of the list is here any more: say so before TOO_MANY
  if array_length(who, 1) <> 1 then return null; end if;
  -- The free places are used up: an ordinary message of the gym's 10.
  if (select count(*) from public.gym_messages m join public.gym_message_to t on t.message_id = m.message_id
       where m.gym_id = p_gym and m.apart = 'person' and m.created_at >= day_start and t.member_id = who[1]) >= 2 then
    return null;
  end if;
  if (select count(*) from public.gym_messages m
       where m.gym_id = p_gym and m.apart = 'person' and m.created_at >= day_start) >= 50 then
    return null;
  end if;
  return 'person';
end $$;
revoke all on function public._message_apart(uuid, text, uuid[], timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------------ the swaps
do $mig$
declare
  s record; f oid; d text; n int;
begin
  for s in
    select * from (values
      -- 0042 or 0196: the quiet rule
      (1, 'public._message_quiet()',
       'where gym_id = new.gym_id and withdrawn_at is null',
       'where gym_id = new.gym_id and apart is null and withdrawn_at is null', 1),
      (2, 'public._message_quiet()',
       'return new;',
       'if new.apart is not null then new.quiet := false; end if; return new;', 1),
      -- 0042: the send
      (3, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'm public.gym_messages;',
       'm public.gym_messages; way text;', 1),
      (4, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'select count(*) into n from public.gym_messages where gym_id = g and created_at >= today_start;',
       'way := public._message_apart(g, p_kind, p_to, at_time); select count(*) into n from public.gym_messages where gym_id = g and apart is null and created_at >= today_start;', 1),
      (5, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'if n >= 10 then raise exception ''TOO_MANY''; end if;',
       'if way is null and n >= 10 then raise exception ''TOO_MANY''; end if;', 1),
      (6, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, send_at, to_group)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, send_at, to_group, apart)', 2),
      (7, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'values (g, p_kind, t, b, n, at_time, false)',
       'values (g, p_kind, t, b, n, at_time, false, null)', 1),
      (8, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       'values (g, p_kind, t, b, n, at_time, true)',
       'values (g, p_kind, t, b, n, at_time, true, way)', 1),
      (9, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)',
       '''toGroup'', m.to_group);',
       '''toGroup'', m.to_group, ''apart'', m.apart);', 1),
      -- 0140: the answer to a second try of the same send
      (10, 'public.owner_send_message(text, text, text, text, uuid[], timestamptz, text)',
       '''toGroup'', m.to_group, ''again'', true);',
       '''toGroup'', m.to_group, ''apart'', m.apart, ''again'', true);', 1),
      -- 0025: the Sent list
      (11, 'public.owner_messages(text)',
       '''toGroup'', m.to_group) as j',
       '''toGroup'', m.to_group, ''apart'', m.apart) as j', 1),
      (15, 'public.owner_messages(text)',
       'where m.gym_id = public._owner_gym(p_key)',
       'where m.gym_id = public._owner_gym(p_key) and m.message_id in (select k.message_id from (select z.message_id, row_number() over (partition by z.apart is null order by z.created_at desc, z.message_id) as nr from public.gym_messages z where z.gym_id = (select public._owner_gym(p_key))) k where k.nr <= 100)', 1),
      (16, 'public.owner_messages(text)',
       'limit 100) x',
       'limit 200) x', 1),
      -- 0047: the winners' messages
      (12, 'public._challenge_rewards(uuid)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group)',
       'insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart)', 2),
      (13, 'public._challenge_rewards(uuid)',
       'array_length(added, 1), true)',
       'array_length(added, 1), true, ''prize'')', 1),
      (14, 'public._challenge_rewards(uuid)',
       'array_length(by_hand, 1), true)',
       'array_length(by_hand, 1), true, ''prize'')', 1)
    ) as x(step, fn, was, becomes, times) order by step
  loop
    f := s.fn::regprocedure;
    d := pg_get_functiondef(f);
    n := (length(d) - length(replace(d, s.becomes, ''))) / length(s.becomes);
    if n = s.times then continue; end if;  -- this file ran before
    if n <> 0 then raise exception '0198: swap % in % is half done (% of %). Nothing was swapped.', s.step, s.fn, n, s.times; end if;
    n := (length(d) - length(replace(d, s.was, ''))) / length(s.was);
    if n <> s.times then raise exception '0198: swap % in %: its old text was expected % times and found % times. Nothing was swapped.', s.step, s.fn, s.times, n; end if;
    execute replace(d, s.was, s.becomes);
  end loop;
end $mig$;

notify pgrst, 'reload schema';

-- 0198 (R-1251, D-75): the first 2 "Well done" a day to one member (50 for the gym) and the message to a challenge winner
-- take no place of the gym's 10 messages of a day and always pop up; any further one is an ordinary message.
-- Runs in CI after every migration (scripts/ci/db_checks.sh); pasted into the SQL Editor it always ends in an error and so
-- changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: ..." (label:what came back).
-- Red before 0198: RESULT FAIL with 1praised, 1closed, ... and "no column" just before part 6. Made-up gyms only.
-- The checks hold with 0042's quiet rule and with 0196's.

create or replace function pg_temp.t198_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- One send now or later: 'ok <quiet>/<push job>/<mark>', or the error it raised.
create or replace function pg_temp.t198_send(p_key text, p_kind text, p_title text, p_to uuid[] default null, p_at timestamptz default null)
  returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.owner_send_message(p_key, p_kind, p_title, '', p_to, p_at);
  return 'ok ' || (r->>'quiet') || '/'
    || coalesce((select coalesce(why_done, 'due') from public.push_jobs where kind = 'message' and ref_id = (r->>'id')::uuid), 'no job')
    || '/' || coalesce(r->>'apart', '-');
exception when others then
  return sqlerrm;
end $$;

do $t198$
declare
  ga uuid; gb uuid; gc uuid; gd uuid; ge uuid; cid uuid; x uuid;
  ka text := 't198-owner-a'; kb text := 't198-owner-b'; kc text := 't198-owner-c'; kd text := 't198-owner-d'; ke text := 't198-owner-e';
  m uuid[] := '{}'; w uuid[] := '{}'; b1 uuid; b2 uuid; d1 uuid; e1 uuid;
  td date := (now() at time zone 'Asia/Kolkata')::date;
  noon timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day 12 hours') at time zone 'Asia/Kolkata';
  midnight timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  d2 uuid; r1 jsonb; r2 jsonb; got text; i int; fails text := ''; checks int := 0;
begin
  -- Real jobs (live SQL Editor) never get in the way: finished for this test only (undone at the end).
  update public.push_jobs set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T198 A', 'T198GA', 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('T198 B', 'T198GB', 1) returning gym_id into gb;
  insert into public.gyms(name, join_code, crm_version) values ('T198 C', 'T198GC', 1) returning gym_id into gc;
  insert into public.gyms(name, join_code, crm_version) values ('T198 D', 'T198GD', 1) returning gym_id into gd;
  insert into public.gyms(name, join_code, crm_version) values ('T198 E', 'T198GE', 1) returning gym_id into ge;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key(ka)), (gb, public._hash_key(kb)),
    (gc, public._hash_key(kc)), (gd, public._hash_key(kd)), (ge, public._hash_key(ke));
  for i in 1..12 loop
    insert into public.gym_members(gym_id, name, key_hash) values (ga, 'Member ' || i, public._hash_key('t198-m-' || i)) returning member_id into x;
    m := m || x;
  end loop;
  insert into public.gym_members(gym_id, name, key_hash) values (gb, 'Asha', public._hash_key('t198-b-1')) returning member_id into b1;
  insert into public.gym_members(gym_id, name, key_hash) values (gb, 'Bilal', public._hash_key('t198-b-2')) returning member_id into b2;
  insert into public.gym_members(gym_id, name, key_hash) values (gd, 'Dev', public._hash_key('t198-d-1')) returning member_id into d1;
  insert into public.gym_members(gym_id, name, key_hash) values (ge, 'Esha', public._hash_key('t198-e-1')) returning member_id into e1;

  -- 1. His case: "Well done" to 10 members, each with a pop-up; then "The gym is closed today" goes, with a pop-up.
  got := '';
  for i in 1..10 loop
    got := got || case when pg_temp.t198_send(ka, 'announcement', 'Well done!', array[m[i]]) = 'ok false/due/person' then '.' else 'x' end;
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t198_is('1praised', got, '..........');
  checks := checks + 1; fails := fails || pg_temp.t198_is('1closed', pg_temp.t198_send(ka, 'closed', 'The gym is closed today'), 'ok false/due/-');

  -- 2. The 10 to everyone stay 10, quiet from the 3rd; praise still goes after them, with a pop-up.
  checks := checks + 1; fails := fails || pg_temp.t198_is('2second', pg_temp.t198_send(ka, 'announcement', 'Note 2'), 'ok false/due/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('2third', pg_temp.t198_send(ka, 'announcement', 'Note 3'), 'ok true/quiet/-');
  for i in 4..9 loop perform pg_temp.t198_send(ka, 'announcement', 'Note ' || i); end loop;
  checks := checks + 1; fails := fails || pg_temp.t198_is('2full', pg_temp.t198_send(ka, 'announcement', 'Note 10'), 'ok true/quiet/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('2eleventh', pg_temp.t198_send(ka, 'announcement', 'Note 11'), 'TOO_MANY');
  checks := checks + 1; fails := fails || pg_temp.t198_is('2praiseAfter', pg_temp.t198_send(ka, 'announcement', 'Well done!', array[m[11]]), 'ok false/due/person');

  -- After the 10: the 2nd to the same member still stands apart, the 3rd is ordinary and gets the ordinary refusal; a member
  -- who left is named as such, not hidden behind the 10.
  checks := checks + 1; fails := fails || pg_temp.t198_is('2sameSecond', pg_temp.t198_send(ka, 'announcement', 'How is it going?', array[m[11]]), 'ok false/due/person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('2sameThird', pg_temp.t198_send(ka, 'announcement', 'Again', array[m[11]]), 'TOO_MANY');
  update public.gym_members set left_at = now() where member_id = m[12];
  checks := checks + 1; fails := fails || pg_temp.t198_is('2left', pg_temp.t198_send(ka, 'announcement', 'Well done!', array[m[12]]), 'NO_ONE');

  -- 3. One member: 2 a day, the 3rd is an ordinary message; one taken back keeps its place; another member is free; another day is free.
  checks := checks + 1; fails := fails || pg_temp.t198_is('3first', pg_temp.t198_send(kb, 'announcement', 'Well done!', array[b1]), 'ok false/due/person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('3second', pg_temp.t198_send(kb, 'announcement', 'How is it going?', array[b1]), 'ok false/due/person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('3third', pg_temp.t198_send(kb, 'announcement', 'Third', array[b1]), 'ok false/due/-');
  perform public.owner_withdraw_message(kb, (select message_id from public.gym_messages where gym_id = gb and title = 'Well done!'));
  checks := checks + 1; fails := fails || pg_temp.t198_is('3takenBack', pg_temp.t198_send(kb, 'announcement', 'Fourth', array[b1]), 'ok false/due/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('3other', pg_temp.t198_send(kb, 'announcement', 'Well done!', array[b2]), 'ok false/due/person');
  update public.gym_messages set created_at = created_at - interval '1 day' where gym_id = gb;
  checks := checks + 1; fails := fails || pg_temp.t198_is('3nextDay', pg_temp.t198_send(kb, 'announcement', 'Again', array[b1]), 'ok false/due/person');

  -- 4. What is not praise keeps the old count: a group of two, a timed message, an offer, a reminder to one member.
  update public.gym_messages set created_at = created_at - interval '1 day' where gym_id = gb;
  checks := checks + 1; fails := fails || pg_temp.t198_is('4group', pg_temp.t198_send(kb, 'announcement', 'Two', array[b1, b2]), 'ok false/due/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('4timed', pg_temp.t198_send(kb, 'announcement', 'Later', array[b1], noon), 'ok false/due/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('4offer', pg_temp.t198_send(kb, 'offer', 'Offer', array[b1]), 'ok false/due/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('4reminder', pg_temp.t198_send(kb, 'reminder', 'Reminder', array[b1]), 'ok true/quiet/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('4offerTwo', pg_temp.t198_send(kb, 'offer', 'Offer 2', array[b1]), 'OFFER_TODAY');
  checks := checks + 1; fails := fails || pg_temp.t198_is('4twice', pg_temp.t198_send(kb, 'announcement', 'Same person twice', array[b1, b1]), 'ok false/due/person');
  update public.gym_members set left_at = now() where member_id = b2;
  checks := checks + 1; fails := fails || pg_temp.t198_is('4left', pg_temp.t198_send(kb, 'announcement', 'Well done!', array[b2]), 'NO_ONE');

  -- 5. A second try of the same send (0140) is one message, takes one place, and carries the mark.
  r1 := public.owner_send_message(kd, 'announcement', 'Well done!', '', array[d1], null, 'act1980001-0a1b2c3d');
  r2 := public.owner_send_message(kd, 'announcement', 'Well done!', '', array[d1], null, 'act1980001-0a1b2c3d');
  checks := checks + 1; fails := fails || pg_temp.t198_is('5again', (r2->>'id' = r1->>'id')::text || '/' || (r2->>'again') || '/' || coalesce(r2->>'apart', '-'), 'true/true/person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('5onePlace', pg_temp.t198_send(kd, 'announcement', 'How is it going?', array[d1]), 'ok false/due/person');
  -- The owner's list names the mark; the member's inbox shows the messages and has no such key.
  checks := checks + 1; fails := fails || pg_temp.t198_is('5sentList',
    (select string_agg(coalesce(e->>'apart', '-'), ',') from jsonb_array_elements(public.owner_messages(kd)) e), 'person,person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('5inbox',
    (select count(*) || '/' || count(*) filter (where e ? 'apart') from jsonb_array_elements(public.member_messages('t198-d-1')) e), '2/0');

  -- Without the column the rest cannot run: say what failed so far.
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gym_messages' and column_name = 'apart') then
    raise exception 'RESULT FAIL:% no column gym_messages.apart (0198 is not applied)', fails;
  end if;

  -- 6. The first 50 personal messages of a gym stand apart; the next is ordinary; a message to all still goes.
  insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart)
    select ge, 'announcement', 'Praise ' || n, '', 1, true, 'person' from generate_series(1, 49) n;
  checks := checks + 1; fails := fails || pg_temp.t198_is('6fiftieth', pg_temp.t198_send(ke, 'announcement', 'Well done!', array[e1]), 'ok false/due/person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('6next', pg_temp.t198_send(ke, 'announcement', 'How is it going?', array[e1]), 'ok false/due/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('6toAll', pg_temp.t198_send(ke, 'closed', 'Closed'), 'ok false/due/-');
  -- The Sent list: 100 later rows with a mark do not push out a timed message; at most 100 marked rows are listed.
  perform pg_temp.t198_send(ke, 'announcement', 'Timed one', null, noon);
  insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart, created_at)
    select ge, 'announcement', 'Later ' || n, '', 1, true, 'prize', now() + interval '1 second' from generate_series(1, 100) n;
  checks := checks + 1; fails := fails || pg_temp.t198_is('6list',
    (select count(*) filter (where e->>'title' = 'Timed one') || '/' || count(*) filter (where e->>'apart' is not null) || '/' || count(*)
       from jsonb_array_elements(public.owner_messages(ke)) e), '1/100/103');
  checks := checks + 1; fails := fails || pg_temp.t198_is('6newestFirst', public.owner_messages(ke)->0->>'apart', 'prize');

  -- 6b. The India midnight: one second before it is yesterday (its place is free again), midnight itself is this day.
  insert into public.gym_members(gym_id, name, key_hash) values (gd, 'Diya', public._hash_key('t198-d-2')) returning member_id into d2;
  insert into public.gym_messages(gym_id, kind, title, body, recipients, to_group, apart, created_at) values
    (gd, 'announcement', 'Before midnight', '', 1, true, 'person', midnight - interval '1 second'),
    (gd, 'announcement', 'At midnight', '', 1, true, 'person', midnight);
  insert into public.gym_message_to(message_id, member_id)
    select message_id, d2 from public.gym_messages where gym_id = gd and title in ('Before midnight', 'At midnight');
  checks := checks + 1; fails := fails || pg_temp.t198_is('6bBefore', pg_temp.t198_send(kd, 'announcement', 'Well done!', array[d2]), 'ok false/due/person');
  checks := checks + 1; fails := fails || pg_temp.t198_is('6bAt', pg_temp.t198_send(kd, 'announcement', 'How is it going?', array[d2]), 'ok false/due/-');

  -- 7. Four winners after 2 messages to all: each winner gets a pop-up, no place is used, nobody's personal 2 is used.
  insert into public.gym_challenges(gym_id, title, measure, goal, starts_on, ends_on, prize_days)
    values (gc, 'T198 push', 'workouts', 2, td - 14, td - 1, 7) returning id into cid;
  for i in 1..4 loop
    insert into public.gym_members(gym_id, name, key_hash, joined_at) values (gc, 'Winner ' || i, public._hash_key('t198-w-' || i), now() - interval '30 days') returning member_id into x;
    w := w || x;
    if i = 1 then  -- as 0047's Asha: a verified number, a line on the gym's list and a running plan, so the days are added
      update public.gym_members set name = 'Asha Verma', checkin_phone = '+919829019801', phone_checked_at = now() where member_id = x;
      insert into public.crm_records(gym_id, kind, id, data, version) values
        (gc, 'member', 't198-m-asha', '{"fullName":"Asha Verma","phone":"9829019801","archived":false,"createdAt":1}', 1),
        (gc, 'membership', 't198-ms-asha', jsonb_build_object('memberId','t198-m-asha','planName','Monthly','startsOn', to_char(td - 20, 'YYYY-MM-DD'),
          'endsOn', to_char(td + 10, 'YYYY-MM-DD'), 'cancelled', false), 1);
    end if;
    insert into public.gym_member_days(gym_id, member_id, day, workouts, kg) values (gc, x, td - 3, 3, 100);
  end loop;
  perform pg_temp.t198_send(kc, 'announcement', 'Note 1');
  perform pg_temp.t198_send(kc, 'announcement', 'Note 2');
  perform public.owner_challenges(kc);
  for i in 1..4 loop perform public.owner_confirm_challenge_reward(kc, cid, w[i], true); end loop;
  checks := checks + 1; fails := fails || pg_temp.t198_is('7winners',
    (select string_agg(g.quiet::text || '/' || coalesce(j.why_done, 'due'), ',') from public.gym_messages g
       join public.push_jobs j on j.kind = 'message' and j.ref_id = g.message_id
      where g.gym_id = gc and g.title = 'You won the gym challenge'), 'false/due,false/due,false/due,false/due');
  checks := checks + 1; fails := fails || pg_temp.t198_is('7bothWords',
    (select count(*) filter (where body like '%7 free days were added to your membership.') || '/' || count(*) filter (where body like '%Ask at the front desk%')
            || '/' || count(*) filter (where apart = 'prize')
       from public.gym_messages where gym_id = gc and title = 'You won the gym challenge'), '1/3/4');
  perform public.owner_confirm_challenge_reward(kc, cid, w[1], true);
  checks := checks + 1; fails := fails || pg_temp.t198_is('7once',
    (select count(*)::text from public.gym_messages where gym_id = gc and title = 'You won the gym challenge'), '4');
  for i in 3..9 loop perform pg_temp.t198_send(kc, 'announcement', 'Note ' || i); end loop;
  checks := checks + 1; fails := fails || pg_temp.t198_is('7tenth', pg_temp.t198_send(kc, 'announcement', 'Note 10'), 'ok true/quiet/-');
  checks := checks + 1; fails := fails || pg_temp.t198_is('7praise', pg_temp.t198_send(kc, 'announcement', 'Well done!', array[w[1]]), 'ok false/due/person');

  -- 8. The rights stay as they were; the new helper is closed; every changed function keeps a fixed search_path.
  checks := checks + 1;
  if coalesce(has_function_privilege('anon', to_regprocedure('public._message_apart(uuid, text, uuid[], timestamptz)')::oid, 'execute'), true)
     or coalesce(has_function_privilege('authenticated', to_regprocedure('public._message_apart(uuid, text, uuid[], timestamptz)')::oid, 'execute'), true)
     or has_function_privilege('anon', 'public._challenge_rewards(uuid)', 'execute')
     or has_function_privilege('anon', 'public._message_quiet()', 'execute')
     or has_table_privilege('anon', 'public.gym_messages', 'select')
     or not has_function_privilege('anon', 'public.owner_messages(text)', 'execute')
     or not has_function_privilege('anon', 'public.owner_send_message(text, text, text, text, uuid[], timestamptz)', 'execute')
     or not has_function_privilege('anon', 'public.owner_send_message(text, text, text, text, uuid[], timestamptz, text)', 'execute')
  then fails := fails || ' 8grants'; end if;
  checks := checks + 1; fails := fails || pg_temp.t198_is('8searchPath',
    (select string_agg(p.proname, ',' order by p.proname) from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname in ('_message_apart', '_message_quiet', '_challenge_rewards', 'owner_messages', 'owner_send_message')
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), null);

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $t198$;
