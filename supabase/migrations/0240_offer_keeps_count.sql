-- 0240 (1 Jan 2027, F673 find B3). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Needs 0025, 0189, 0217, 0236. Test: supabase/tests/0240_offer_keeps_count.sql. Plan: openspec/changes/offer-keeps-count.
--
-- A NEW PHONE KEEPS THE COUNT OF A WORKOUT OFFER.
-- Before: a member with 6 of 10 workouts gets a new phone. The server keeps the row and says "you are in", but the permission to
-- send dates is only on the old phone. So the new phone sends nothing, and the member reads "6 of 10" until the offer ends.
-- 1. A MARK (D1, D2): offer_members.new_phone_at. It is set when an entry gets a new install (_member_fresh_install), and when an old
--    entry joins into a new one (_member_join_into). Only while the days still count: not left, not earned, last day not over.
-- 2. member_offers (D3): with the mark the answer is canJoin 'yes', the offer is open, and `me` has the days. The app of today then
--    shows "Join the offer".
-- 3. member_join_offer (D4): a member who is in this offer already gets the offer, also after the last day to join and after the
--    gym stopped it. The tap takes the mark away and writes down the new consent. The days and the last day stay as they were.
-- No number, day or reward changes here. The dates that the gym already has are never deleted by a new phone.
--
-- NEVER RUN 0025, 0189, 0217 OR 0236 AGAIN AFTER THIS FILE without this file after them.
-- TAKE THIS FILE BACK BEFORE 0236: the undo of 0236 writes two of these functions as they were before it.
-- UNDO, the exact way: openspec/changes/offer-keeps-count/undo/make-undo.sql, run before this file. The column may stay.

begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public.member_join_offer(text, uuid, text)') is null
     or to_regprocedure('public._member_join_into(uuid, uuid)') is null
     or position('0236 new phone' in coalesce((select prosrc from pg_proc where oid = to_regprocedure('public._member_fresh_install(uuid)')), '')) = 0 then
    raise exception '0240 needs 0025, 0189, 0217 and 0236 first. Nothing was changed.';
  end if;
end $$;

alter table public.offer_members add column if not exists new_phone_at timestamptz;

do $mig$
declare r record; d text; n int;
begin
  for r in select * from (values
    -- D2: the two moments when the permission stays behind on the old phone.
    (1, 'public._member_fresh_install(uuid)', '-- 0240 new phone',
$a$  perform set_config('forgeai.hq', prev, true);$a$,
$b$  update public.offer_members set new_phone_at = now()  -- 0240 new phone
   where member_id = p_member and left_at is null and earned_at is null and window_ends_on >= public._ist_today();
  perform set_config('forgeai.hq', prev, true);$b$),
    -- Before the rows move to the new entry: a row that the new phone made itself has its permission.
    (2, 'public._member_join_into(uuid, uuid)', '-- 0240 new phone',
$a$  for t in$a$,
$b$  update public.offer_members set new_phone_at = now()  -- 0240 new phone
   where member_id = p_old and left_at is null and earned_at is null and window_ends_on >= public._ist_today();
  for t in$b$),
    -- D3.
    (3, 'public.member_offers(text)', '-- 0240 again',
$a$    return jsonb_build_object('ok', true, 'gymName', gname, 'offer', public._offer_member_offer_json(o),
      'me', public._offer_me_json(om), 'canJoin', 'JOINED');$a$,
$b$    if om.new_phone_at is not null and om.earned_at is null and om.window_ends_on >= today then  -- 0240 again
      return jsonb_build_object('ok', true, 'gymName', gname, 'offer', public._offer_member_offer_json(o) || '{"open": true}'::jsonb,
        'me', public._offer_me_json(om), 'canJoin', 'yes');
    end if;
    return jsonb_build_object('ok', true, 'gymName', gname, 'offer', public._offer_member_offer_json(o),
      'me', public._offer_me_json(om), 'canJoin', 'JOINED');$b$),
    -- D4. The order of the locks: the member, the gym, the row (a join of two entries and a send of dates use the same order).
    (4, 'public.member_join_offer(text, uuid, text)', '-- 0240 already in',
$a$  if o.offer_id is null or o.stopped_at is not null or o.starts_on > today or o.join_until < today then$a$,
$b$  if exists (select 1 from public.offer_members x where x.offer_id = o.offer_id and x.member_id = m.member_id and x.left_at is null) then  -- 0240 already in
    perform 1 from public.gym_members x
     where x.member_id = m.member_id and x.key_hash = public._hash_key(p_key) and x.left_at is null for key share;
    if not found then raise exception 'BAD_KEY'; end if;  -- a newer phone took over at this moment
    perform 1 from public.gyms where gym_id = m.gym_id for update;
    update public.offer_members x set new_phone_at = null, notice_version = nv
     where x.offer_id = o.offer_id and x.member_id = m.member_id and x.left_at is null and x.new_phone_at is not null
     returning x.* into om;
    if om.offer_id is not null then
      insert into public.offer_log(gym_id, offer_id, roster_id, event, notice_version, detail)
        values (m.gym_id, o.offer_id, om.roster_id, 'joined again', nv, '{"why":"new phone"}'::jsonb);
    end if;
    return public.member_offers(p_key);
  end if;
  if o.offer_id is null or o.stopped_at is not null or o.starts_on > today or o.join_until < today then$b$),
    -- A row that a normal join takes over has the permission of this phone.
    (5, 'public.member_join_offer(text, uuid, text)', '/* 0240 */',
$a$set left_at = null, member_id = m.member_id, notice_version = nv$a$,
$b$set left_at = null, member_id = m.member_id, notice_version = nv, new_phone_at = null /* 0240 */$b$)
  ) v(part, fn, mark, had, put) order by part loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
    if position(r.mark in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n <> 1 then raise exception '0240: part % expected 1 hit, found %. Nothing was changed.', r.part, n; end if;
    execute replace(d, r.had, r.put);
  end loop;
end $mig$;

commit;
