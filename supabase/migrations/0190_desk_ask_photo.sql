-- 0190 R-1135 F584 (24 Dec 2026): a photo of the face with "Ask the desk to add me".
-- Plan: openspec/changes/desk-ask-photo (design.md, "Database step N").
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Apply after 0175 (it changes 0175's member_ask_desk).
-- Test: supabase/tests/0190_desk_ask_photo.sql.
--
-- WHY: the desk gets a name and a number of somebody who says "I am a member". With a photo the desk knows the person.
--
-- WHAT:
--   1. member_desk_photo(key, photo): she sends one small JPEG with her OPEN request. It is kept in join_photos (0148),
--      which has no web address. A new one takes the place of the old one; 5 different ones a day.
--   2. member_desk_photo_remove(key): she removes it while the request waits, also when the gym's plan has ended.
--   3. The gym adds her: a member with no photo gets this one (gym_member_photos, 0043; by_name 'MettleUp app'); a photo
--      that the desk took stays. Then the copy with the request goes.
--   4. It goes at once when the request is closed or deleted, when the desk marks "no photo" (deskAsk.noPhoto), when she
--      leaves the gym, deletes her account, or is found to be under 18 (then also the member photo that came from the
--      app). At the latest after 30 days (keep_rules, 0136).
--   5. member_ask_desk also answers `photo` and `askedAt`; the Gym tab's deskAsk has `photo`. Older apps do not read them.
--      A "Become a member" request (selfJoin) and its photo are never touched.
--
-- LATER FILES: running 0125, 0167 or 0175 again brings back a function without its line of today; then run this file again.
--
-- Undo: drop trigger gym_members_desk_photo_left on public.gym_members; drop trigger crm_records_desk_photo on
--   public.crm_records; re-run ONLY these functions: member_ask_desk of 0175, _join_waiting(uuid, text, uuid) of 0167,
--   member_account_delete of 0125, gym_member_under18_delete of 0167; the keep_rules line of 0148; then drop function
--   public.member_desk_photo(text, text), public.member_desk_photo_remove(text), public._desk_photo_on_left(),
--   public._desk_photo_on_request(), public._desk_photo_settle(public.crm_records), public._desk_photo_drop(uuid, uuid),
--   public._desk_photo_state(uuid, text), public._desk_photo_req(public.gym_members). To delete the photos too, first:
--   delete from public.join_photos where enquiry_id like 'ask-%'.

set lock_timeout = '3s';

do $$
begin
  if to_regclass('public.join_photos') is null or to_regclass('public.gym_member_photos') is null
     or to_regclass('public.gym_member_signins') is null
     or to_regprocedure('public._r1082_version(uuid)') is null
     or to_regprocedure('public.member_account_state(uuid)') is null then
    raise exception '0190 needs 0043, 0148, 0151, 0167 and 0175 first. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ helpers (no grants)
-- Her newest open desk request, locked. A "Become a member" request (selfJoin) is never one.
create or replace function public._desk_photo_req(m public.gym_members) returns public.crm_records
  language plpgsql volatile security definer set search_path = public as $$
declare e public.crm_records;
begin
  select * into e from public.crm_records x
   where x.gym_id = m.gym_id and x.kind = 'enquiry' and not x.deleted
     and coalesce(x.data->>'status', 'open') = 'open'
     and jsonb_typeof(x.data->'deskAsk') = 'object'
     and x.data->'deskAsk'->>'appMember' = m.member_id::text
     and jsonb_typeof(x.data->'selfJoin') is distinct from 'object'
   order by x.updated_at desc, x.id limit 1
   for update;
  return e;
end $$;
revoke all on function public._desk_photo_req(public.gym_members) from public, anon, authenticated;

-- What the app may know: null = this request takes no photo (the desk said so), else true or false.
create or replace function public._desk_photo_state(p_gym uuid, p_enquiry text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select case when e.data->'deskAsk'->'noPhoto' = 'true'::jsonb then null
              else to_jsonb(exists (select 1 from public.join_photos p where p.gym_id = e.gym_id and p.enquiry_id = e.id)) end
    from public.crm_records e
   where e.gym_id = p_gym and e.kind = 'enquiry' and e.id = p_enquiry
$$;
revoke all on function public._desk_photo_state(uuid, text) from public, anon, authenticated;

-- Deletes the photos of all her desk requests, in any status. Then it tells the panel (photoAt goes, a new version). The
-- second part passes the plan and suspended checks for its own statement only (_r1082_forget's way, 0167), and when it
-- fails the photos stay deleted. Returns how many photos it deleted. Nobody waits for the gym's lock without a request.
create or replace function public._desk_photo_drop(p_gym uuid, p_member uuid) returns int
  language plpgsql volatile security definer set search_path = public as $$
declare
  n int := 0; v bigint;
  ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
  prev text := coalesce(current_setting('forgeai.hq', true), 'off');
begin
  if p_gym is null or p_member is null
     or not exists (select 1 from public.crm_records e
                     where e.gym_id = p_gym and e.kind = 'enquiry' and jsonb_typeof(e.data->'deskAsk') = 'object'
                       and e.data->'deskAsk'->>'appMember' = p_member::text) then
    return 0;
  end if;
  perform 1 from public.gyms where gym_id = p_gym for update;
  delete from public.join_photos p using public.crm_records e
   where p.gym_id = p_gym and e.gym_id = p_gym and e.kind = 'enquiry' and e.id = p.enquiry_id
     and jsonb_typeof(e.data->'deskAsk') = 'object'
     and e.data->'deskAsk'->>'appMember' = p_member::text
     and jsonb_typeof(e.data->'selfJoin') is distinct from 'object';
  get diagnostics n = row_count;
  begin
    if exists (select 1 from public.crm_records e
                where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
                  and coalesce(e.data->>'status', 'open') = 'open'
                  and jsonb_typeof(e.data->'deskAsk'->'photoAt') = 'number'
                  and e.data->'deskAsk'->>'appMember' = p_member::text
                  and jsonb_typeof(e.data->'selfJoin') is distinct from 'object') then
      perform set_config('forgeai.hq', 'on', true);
      v := public._r1082_version(p_gym);
      update public.crm_records e
         set data = jsonb_set(e.data, '{deskAsk,photoAt}', 'null'::jsonb) || jsonb_build_object('updatedAt', ms),
             version = v, updated_at = now()
       where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
         and coalesce(e.data->>'status', 'open') = 'open'
         and jsonb_typeof(e.data->'deskAsk'->'photoAt') = 'number'
         and e.data->'deskAsk'->>'appMember' = p_member::text
         and jsonb_typeof(e.data->'selfJoin') is distinct from 'object';
      perform set_config('forgeai.hq', prev, true);
    end if;
  exception when others then
    raise warning 'R-1135 the request does not say that its photo is gone: %', sqlerrm;
  end;
  return n;
end $$;
revoke all on function public._desk_photo_drop(uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ the member sends one
-- {ok, photo: true} or {error}: NO_GYM, BAD_PHOTO, GYM_CLOSED, NO_PHOTO, TOO_MANY, JOINED, DECLINED, NO_REQUEST.
-- A key that nobody has: BAD_KEY, as in every member call (_member).
create or replace function public.member_desk_photo(p_key text, p_photo text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  g public.gyms; e public.crm_records;
  n int; v bigint;
  day text := to_char(public._ist_today(), 'YYYY-MM-DD');
  ms bigint;
begin
  if m.member_id is null or m.left_at is not null then return jsonb_build_object('error', 'NO_GYM'); end if;
  -- Whole base64 groups only (length in fours): the copy for the member record is decoded later, and must never fail.
  if not public._join_photo_ok(p_photo) or length(p_photo) % 4 <> 0 then
    return jsonb_build_object('error', 'BAD_PHOTO');
  end if;

  -- The gym's row lock first (0175's order): two photos at the same time, or a photo and the desk's save, wait here.
  select * into g from public.gyms where gym_id = m.gym_id for update;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  -- She may have left while this call waited.
  if not exists (select 1 from public.gym_members x where x.member_id = m.member_id and x.left_at is null) then
    return jsonb_build_object('error', 'NO_GYM');
  end if;
  if public._self_join_closed(g) then return jsonb_build_object('error', 'GYM_CLOSED'); end if;

  e := public._desk_photo_req(m);
  if e.id is null then
    select * into e from public.crm_records x
     where x.gym_id = m.gym_id and x.kind = 'enquiry' and not x.deleted
       and jsonb_typeof(x.data->'deskAsk') = 'object'
       and x.data->'deskAsk'->>'appMember' = m.member_id::text
       and jsonb_typeof(x.data->'selfJoin') is distinct from 'object'
     order by x.updated_at desc, x.id limit 1;
    return jsonb_build_object('error', case
      when e.data->>'status' = 'joined' then 'JOINED'
      when jsonb_typeof(e.data->'declined') = 'object' then 'DECLINED'
      else 'NO_REQUEST' end);
  end if;

  if e.data->'deskAsk'->'noPhoto' = 'true'::jsonb then return jsonb_build_object('error', 'NO_PHOTO'); end if;
  -- "Try again" after an answer that got lost: the same picture is there already, and is not counted.
  if exists (select 1 from public.join_photos p where p.gym_id = g.gym_id and p.enquiry_id = e.id and p.photo = p_photo) then
    return jsonb_build_object('ok', true, 'photo', true);
  end if;
  n := case when e.data->'deskAsk'->>'photosOn' = day and coalesce(e.data->'deskAsk'->>'photos', '') ~ '^[0-9]{1,6}$'
            then (e.data->'deskAsk'->>'photos')::int else 0 end;
  if n >= 5 then return jsonb_build_object('error', 'TOO_MANY'); end if;

  insert into public.join_photos(gym_id, enquiry_id, photo) values (g.gym_id, e.id, p_photo)
    on conflict (gym_id, enquiry_id) do update set photo = excluded.photo, created_at = now();
  -- The clock, not the start of this call: photoAt is always another value than the last one, so the panel reads again.
  ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  v := public._r1082_version(g.gym_id);
  update public.crm_records
     set data = data || jsonb_build_object('updatedAt', ms, 'deskAsk',
                  (data->'deskAsk') || jsonb_build_object('photoAt', ms, 'photos', n + 1, 'photosOn', day)),
         version = v, updated_at = now()
   where gym_id = g.gym_id and kind = 'enquiry' and id = e.id;
  return jsonb_build_object('ok', true, 'photo', true);
end $$;
revoke all on function public.member_desk_photo(text, text) from public;
grant execute on function public.member_desk_photo(text, text) to anon, authenticated;

-- ------------------------------------------------------------------ the member removes it
-- While the request waits, whatever the gym's plan is. After the join the photo is the gym's record: JOINED.
create or replace function public.member_desk_photo_remove(p_key text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  e public.crm_records; st text;
begin
  if m.member_id is null or m.left_at is not null then return jsonb_build_object('error', 'NO_GYM'); end if;
  perform 1 from public.gyms where gym_id = m.gym_id for update;
  e := public._desk_photo_req(m);
  if e.id is not null then
    return jsonb_build_object('ok', true, 'removed', public._desk_photo_drop(m.gym_id, m.member_id) > 0);
  end if;
  select x.data->>'status' into st from public.crm_records x
   where x.gym_id = m.gym_id and x.kind = 'enquiry' and not x.deleted
     and jsonb_typeof(x.data->'deskAsk') = 'object'
     and x.data->'deskAsk'->>'appMember' = m.member_id::text
     and jsonb_typeof(x.data->'selfJoin') is distinct from 'object'
   order by x.updated_at desc, x.id limit 1;
  if st = 'joined' then return jsonb_build_object('error', 'JOINED'); end if;
  return jsonb_build_object('ok', true, 'removed', false);
end $$;
revoke all on function public.member_desk_photo_remove(text) from public;
grant execute on function public.member_desk_photo_remove(text) to anon, authenticated;

-- ------------------------------------------------------------------ she leaves the gym
-- A reinstall ('merged', 0151) keeps the request, and 0167 gives it to her new entry: the photo stays with it.
create or replace function public._desk_photo_on_left() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  perform public._desk_photo_drop(new.gym_id, new.member_id);
  return null;
exception when others then
  raise warning 'R-1135 photo of a member who left not deleted: %', sqlerrm;
  return null;
end $$;
revoke all on function public._desk_photo_on_left() from public, anon, authenticated;

drop trigger if exists gym_members_desk_photo_left on public.gym_members;
create trigger gym_members_desk_photo_left after update of left_at on public.gym_members
  for each row when (new.left_at is not null and old.left_at is null and new.left_reason is distinct from 'merged')
  execute function public._desk_photo_on_left();

-- ------------------------------------------------------------------ the request changed
-- First match wins: (1) no photo any more: deleted, not a desk request now, "no photo", closed, or her app is gone;
-- (2) she is on the list: her record gets the photo when it has none, then the request's copy goes; (3) nothing yet.
create or replace function public._desk_photo_settle(e public.crm_records) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare pic text; rid text := e.data->>'memberId';
begin
  select p.photo into pic from public.join_photos p where p.gym_id = e.gym_id and p.enquiry_id = e.id;
  if pic is null then return; end if;
  if e.deleted or jsonb_typeof(e.data->'deskAsk') is distinct from 'object'
     or e.data->'deskAsk'->'noPhoto' = 'true'::jsonb
     or e.data->>'status' = 'lost'
     or e.data->'deskAsk'->>'appMember' is null then
    delete from public.join_photos where gym_id = e.gym_id and enquiry_id = e.id;
    return;
  end if;
  if e.data->>'status' = 'joined'
     and exists (select 1 from public.crm_records r
                  where r.gym_id = e.gym_id and r.kind = 'member' and r.id = rid and not r.deleted) then
    insert into public.gym_member_photos(gym_id, member_id, jpeg, by_staff, by_name, updated_at)
      values (e.gym_id, rid, decode(pic, 'base64'), null, 'MettleUp app', now())
      on conflict (gym_id, member_id) do nothing;
    if not exists (select 1 from public.gym_member_photos x where x.gym_id = e.gym_id and x.member_id = rid) then
      raise exception 'the member photo was not saved';
    end if;
    delete from public.join_photos where gym_id = e.gym_id and enquiry_id = e.id;
  end if;
end $$;
revoke all on function public._desk_photo_settle(public.crm_records) from public, anon, authenticated;

-- Never stops the desk's save: when a step fails, the photo stays with the request until its 30 days end.
create or replace function public._desk_photo_on_request() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  perform public._desk_photo_settle(new);
  return null;
exception when others then
  raise warning 'R-1135 photo of a request not settled: %', sqlerrm;
  return null;
end $$;
revoke all on function public._desk_photo_on_request() from public, anon, authenticated;

drop trigger if exists crm_records_desk_photo on public.crm_records;
create trigger crm_records_desk_photo after update on public.crm_records
  for each row when (new.kind = 'enquiry'
                 and (jsonb_typeof(old.data->'deskAsk') = 'object' or jsonb_typeof(new.data->'deskAsk') = 'object')
                 and jsonb_typeof(old.data->'selfJoin') is distinct from 'object'
                 and jsonb_typeof(new.data->'selfJoin') is distinct from 'object')
  execute function public._desk_photo_on_request();

-- ------------------------------------------------------------------ 0191's rule: an error that is caught is written down
-- 0191 did this for every function of its day. When 0191 is there already (this file runs later, or again), the same for
-- the three functions of this file; when it is not, 0191 does it itself.
do $$
declare f text;
begin
  if to_regprocedure('public._fault(text, text)') is null then return; end if;
  foreach f in array array['_desk_photo_drop(uuid, uuid)', '_desk_photo_on_left()', '_desk_photo_on_request()'] loop
    execute regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure), 'raise warning ''',
                           format('perform public._fault(%L, sqlstate); raise warning ''', split_part(f, '(', 1)), 'g');
  end loop;
end $$;

-- ------------------------------------------------------------------ four functions get one line more (0173's way)
-- Each old text must be there exactly once, or the whole file stops. Skipped when the new text is there already.
create or replace function pg_temp.swap0190(p_fn text, p_old text, p_new text) returns void
  language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regprocedure); n int;
begin
  if position(p_new in d) > 0 then return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception '0190: % expected 1 match of the old text, found %', p_fn, n; end if;
  execute replace(d, p_old, p_new);
end $$;

-- The answer to "Ask the desk to add me": does this request have a photo, and when did she first ask.
select pg_temp.swap0190('public.member_ask_desk(text)',
  $t$'sent', true, 'gymName', g.name)$t$,
  $t$'sent', true, 'gymName', g.name, 'photo', public._desk_photo_state(g.gym_id, eid), 'askedAt', case when mine.data->>'createdAt' ~ '^[0-9]{1,15}$' then (mine.data->>'createdAt')::bigint else now_ms end)$t$);

-- The Gym tab's waiting card.
select pg_temp.swap0190('public._join_waiting(uuid, text, uuid)',
  $t$jsonb_build_object('at', e.data->'deskAsk'->'at')$t$,
  $t$jsonb_build_object('at', e.data->'deskAsk'->'at', 'photo', public._desk_photo_state(e.gym_id, e.id))$t$);

-- Delete account: before the login goes (its sign-in links go with it).
select pg_temp.swap0190('public.member_account_delete()',
  $t$delete from public.member_items where member_id = uid;$t$,
  $t$perform public._desk_photo_drop(s.gym_id, s.member_id) from (select x.gym_id, x.member_id from public.gym_member_signins x where x.user_id = uid order by x.gym_id, x.member_id) s; delete from public.member_items where member_id = uid;$t$);

-- Found to be under 18: the member photo that came from the app goes too (the request's own photo goes with the next line,
-- which takes her app off the request). A photo that the desk took stays the gym's record.
select pg_temp.swap0190('public.gym_member_under18_delete(text)',
  $t$perform public._r1082_forget(m.gym_id, m.member_id, null);$t$,
  $t$delete from public.gym_member_photos gp where gp.gym_id = m.gym_id and gp.by_staff is null and gp.by_name = 'MettleUp app' and gp.member_id = coalesce(m.roster_id, public._sure_roster(m.gym_id, public._norm_phone(m.checkin_phone), m.name, true)); perform public._r1082_forget(m.gym_id, m.member_id, null);$t$);

-- ------------------------------------------------------------------ how long it is kept (0136): 30 days, as before
update public.keep_rules
   set notice_line = $n$Join photo (from the join page or from the app): 30 days after you send it, whether or not you join. A photo from the app goes earlier when you remove it, when the gym closes your request, or when you leave the gym while your request waits. If the gym adds you as a member, it stays as your member photo until the gym removes it or we find out that you are under 18.$n$
 where table_name = 'join_photos';

notify pgrst, 'reload schema';
