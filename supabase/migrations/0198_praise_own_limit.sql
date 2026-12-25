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
