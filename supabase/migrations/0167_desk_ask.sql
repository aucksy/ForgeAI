-- 0167 R-1082 (change 1b, desk-adds-missing-member; design E1-E6, E18, E25, W8, build answers B and C): a member whose
-- verified number is not on the gym's list taps "Ask the desk to add me" in the app. The request reaches the desk as an
-- ordinary enquiry with a `deskAsk` block (Today: "Members not on your list") and one instant alert; the app's Gym tab
-- says "waiting" or "declined"; the desk's answer reaches the member (a number fix links her and tells her; "Close as
-- not a member" tells her kindly, never the reason).
-- Owner yes needed: NOT APPLIED LIVE. CI only until the owner's yes naming it (a live server change). Re-runnable.
-- Apply after 0161 (the member_membership swap below only matches after 0161 and stops with an error otherwise).
-- Test: supabase/tests/0167_desk_ask.sql.
--
-- NEW:
--   member_ask_desk(key)               E1. The request (anon, authenticated; checks the member key itself).
--   _join_waiting(gym, phone, member)  E2. 0161's answer plus her own desk request: {deskAsk:{at}} while open,
--                                      {deskAskDeclined:true, joinOpen} + the desk after "Close as not a member" (30 days).
--                                      The 2-argument _join_waiting stays, as a wrapper, for any other caller.
--   trigger gym_members_r1082_closed   E3. She is in (claim, relink, the plan trigger, a number fix) or she left: her
--                                      open requests close ('joined' / 'lost' without a decline), her pending number goes.
--   trigger crm_records_r1082_number_set  E4. The desk changes a list record's number to hers: linked, told, owner news.
--   trigger crm_records_r1082_ask_closed  E5. "Close as not a member": one kind note to her app.
--   _desk_ask_tidy(now)                E18. After 30 days a request loses the link to her app (nightly keep rules).
-- CHANGED:
--   member_membership: three counted text swaps (both _join_waiting calls pass her member id; the pending branch
--     answers NOT_ON_ROSTER for deskAsk / deskAskDeclined too).
--   gym_alerts kind check + 'desk_ask'; member_push_notes kind check + 'desk_added', 'desk_ask' (E6).
--   _alert_done_enquiry (0098): 'desk_ask' alerts are done with their enquiry.
--   hq_keep_rules_run (0136): runs _desk_ask_tidy in its own sub-block (build answer C).
--   gym_member_under18_delete (0144): her pending number and her requests' link to her app go at once.
-- Build answer B: an enquiry with BOTH deskAsk and selfJoin is a "Become a member" request: the join request wins.
--   _join_waiting's desk branches skip it, no declined desk note for it, it is not closed on leave or on link.
--
-- Undo: drop trigger gym_members_r1082_closed on public.gym_members; drop trigger crm_records_r1082_number_set and
--   crm_records_r1082_ask_closed on public.crm_records; re-run 0098's _alert_done_enquiry, 0136's hq_keep_rules_run,
--   0144's gym_member_under18_delete followed by 0151's swap of it (or 0167's body without its two 0167 lines), and 0161's _join_waiting (2 arguments); run the three member_membership swaps
--   below backwards (new text -> old text); then drop function public.member_ask_desk(text),
--   public._join_waiting(uuid, text, uuid), public._desk_ask_tidy(timestamptz), public._r1082_forget(uuid, uuid, bigint),
--   public._r1082_version(uuid), public._r1082_closed(), public._r1082_number_set(), public._r1082_ask_closed().
--   The new alert and note kinds may stay (harmless).

set lock_timeout = '3s';

-- ------------------------------------------------------------------ E6: the kind checks
-- gym_alerts: rebuilt from the check as it stands (0077's way), so a kind another migration added is kept.
do $$
declare c record; done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%trainer_question%' loop
    if position('''desk_ask''' in c.def) = 0 then
      execute format('alter table public.gym_alerts drop constraint %I', c.conname);
      execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                     regexp_replace(c.def, '\](\)+)\s*$', ', ''desk_ask''::text]\1'));
    end if;
    done := true;
  end loop;
  if not done then raise exception '0167: the gym_alerts kind check was not found'; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
                  and pg_get_constraintdef(oid) like '%''desk_ask''%') then
    raise exception '0167: desk_ask could not be added to the gym_alerts kind check';
  end if;
end $$;

-- member_push_notes: rebuilt from the check as it stands (0147's way).
do $$
declare def text; kinds text[]; more text[] := '{}';
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c
   where c.conrelid = 'public.member_push_notes'::regclass and c.conname = 'member_push_notes_kind_check';
  if def is null then raise exception '0167: the member_push_notes kind check was not found'; end if;
  if position('''desk_added''' in def) = 0 then more := more || 'desk_added'::text; end if;
  if position('''desk_ask''' in def) = 0 then more := more || 'desk_ask'::text; end if;
  if cardinality(more) = 0 then return; end if;
  select array_agg(m[1]) into kinds from regexp_matches(def, '''([a-z_]+)''', 'g') m;
  execute 'alter table public.member_push_notes drop constraint member_push_notes_kind_check';
  execute format('alter table public.member_push_notes add constraint member_push_notes_kind_check check (kind in (%s))',
                 (select string_agg(quote_literal(k), ', ') from unnest(kinds || more) k));
end $$;

-- ------------------------------------------------------------------ helpers (no grants)
-- The gym's next records version for a server-made change, taken under the gym row lock. Inside a panel save (crm_push
-- sets forgeai.actor_name, and sets crm_version = its own base + 1 when it ends) the record gets base + 2, so the desk
-- that saved still reads it at its next pull (it takes base + 1 as already known); crm_pull answers the gym's
-- crm_version, so a record above it is only read once more, never missed.
create or replace function public._r1082_version(p_gym uuid) returns bigint
  language plpgsql volatile security definer set search_path = public as $$
declare cur bigint; v bigint;
begin
  select coalesce(crm_version, 0) into cur from public.gyms where gym_id = p_gym for update;
  v := cur + case when coalesce(current_setting('forgeai.actor_name', true), '') <> '' then 2 else 1 end;
  update public.gyms set crm_version = v where gym_id = p_gym;
  return v;
end $$;
revoke all on function public._r1082_version(uuid) from public, anon, authenticated;

-- E18: a request's link to her app goes (deskAsk.appMember and deskAsk.name); a request still open is closed as lost
-- with NO declined block, so no note goes out (E5). A "Become a member" request (selfJoin, build answer B) only loses
-- the link: the join request stays the desk's. Her requests (p_member), or every request asked before p_before_ms.
-- A privacy removal: it passes the plan and suspended checks for its own statement only (0037's way).
create or replace function public._r1082_forget(p_gym uuid, p_member uuid, p_before_ms bigint) returns int
  language plpgsql volatile security definer set search_path = public as $$
declare
  v bigint; n int := 0;
  ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
  prev text := coalesce(current_setting('forgeai.hq', true), 'off');
begin
  if p_member is null and p_before_ms is null then return 0; end if;
  if not exists (select 1 from public.crm_records e
                  where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
                    and jsonb_typeof(e.data->'deskAsk') = 'object'
                    and (e.data->'deskAsk' ? 'appMember' or e.data->'deskAsk' ? 'name')
                    and ((p_member is not null and e.data->'deskAsk'->>'appMember' = p_member::text)
                      or (p_before_ms is not null and jsonb_typeof(e.data->'deskAsk'->'at') = 'number'
                          and (e.data->'deskAsk'->>'at')::numeric < p_before_ms))) then
    return 0;
  end if;
  perform set_config('forgeai.hq', 'on', true);
  v := public._r1082_version(p_gym);
  update public.crm_records e
     set data = jsonb_set(e.data, '{deskAsk}', (e.data->'deskAsk') - 'appMember' - 'name')
             || case when coalesce(e.data->>'status', 'open') = 'open'
                          and jsonb_typeof(e.data->'selfJoin') is distinct from 'object'
                     then jsonb_build_object('status', 'lost', 'updatedAt', ms)
                     else jsonb_build_object('updatedAt', ms) end,
         version = v, updated_at = now()
   where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
     and jsonb_typeof(e.data->'deskAsk') = 'object'
     and (e.data->'deskAsk' ? 'appMember' or e.data->'deskAsk' ? 'name')
     and ((p_member is not null and e.data->'deskAsk'->>'appMember' = p_member::text)
       or (p_before_ms is not null and jsonb_typeof(e.data->'deskAsk'->'at') = 'number'
           and (e.data->'deskAsk'->>'at')::numeric < p_before_ms));
  get diagnostics n = row_count;
  perform set_config('forgeai.hq', prev, true);
  return n;
end $$;
revoke all on function public._r1082_forget(uuid, uuid, bigint) from public, anon, authenticated;

-- ------------------------------------------------------------------ E2: the app's waiting state
-- Order: (1) her own open desk request; (2) 0161's open "Joined online" request, exactly; (3) her desk request closed
-- with "Close as not a member" (30 days) + the front desk; (4) 0161's declined join request, exactly; (5) nothing.
-- (3) comes before (4): (4) answers '{}' (not null) whenever a join request exists. Never the reason, the note or who.
create or replace function public._join_waiting(p_gym uuid, p_phone10 text, p_member uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('deskAsk', jsonb_build_object('at', e.data->'deskAsk'->'at'))
       from public.crm_records e
      where p_member is not null and e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
        and coalesce(e.data->>'status', 'open') = 'open'
        and jsonb_typeof(e.data->'deskAsk') = 'object'
        and e.data->'deskAsk'->>'appMember' = p_member::text
        and jsonb_typeof(e.data->'selfJoin') is distinct from 'object'
        and e.updated_at > now() - interval '30 days'
      order by e.updated_at desc limit 1),
    (select jsonb_build_object('joinWaiting', jsonb_build_object(
              'planName', e.data->'selfJoin'->>'planName', 'startsOn', e.data->'selfJoin'->>'startsOn'))
       from public.crm_records e
      where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
        and coalesce(e.data->>'status', 'open') = 'open'
        and jsonb_typeof(e.data->'selfJoin') = 'object'
        and public._norm_phone(e.data->>'phone') = p_phone10
        and e.updated_at > now() - interval '30 days'
      order by e.updated_at desc limit 1),
    -- joinOpen (1b E11, build 18 Dec 2026): the Gym tab's closed card offers "Become a member" only when it is true.
    (select jsonb_build_object('deskAskDeclined', true,
              'joinOpen', coalesce((select not public._self_join_closed(gy) from public.gyms gy where gy.gym_id = p_gym), false))
            || public._desk_contact(p_gym)
       from public.crm_records e
      where p_member is not null and e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
        and e.data->>'status' = 'lost'
        and jsonb_typeof(e.data->'declined') = 'object'
        and jsonb_typeof(e.data->'deskAsk') = 'object'
        and e.data->'deskAsk'->>'appMember' = p_member::text
        and jsonb_typeof(e.data->'selfJoin') is distinct from 'object'
        and e.updated_at > now() - interval '30 days'
      order by e.updated_at desc limit 1),
    (select case when coalesce(e.data->>'status', 'open') = 'lost' and jsonb_typeof(e.data->'declined') = 'object'
                 then jsonb_build_object('joinDeclined', jsonb_build_object(
                        'at', case when jsonb_typeof(e.data->'declined'->'at') = 'number'
                                   then (e.data->'declined'->>'at')::bigint else null end))
                      || public._desk_contact(p_gym)
                 else '{}'::jsonb end
       from public.crm_records e
      where e.gym_id = p_gym and e.kind = 'enquiry' and not e.deleted
        and jsonb_typeof(e.data->'selfJoin') = 'object'
        and public._norm_phone(e.data->>'phone') = p_phone10
        and e.updated_at > now() - interval '30 days'
      order by e.updated_at desc limit 1),
    '{}'::jsonb)
$$;
revoke all on function public._join_waiting(uuid, text, uuid) from public, anon, authenticated;

-- The 2-argument form (0147, 0153, 0161) for any other caller: no member, so no desk request branches.
create or replace function public._join_waiting(p_gym uuid, p_phone10 text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select public._join_waiting(p_gym, p_phone10, null::uuid)
$$;
revoke all on function public._join_waiting(uuid, text) from public, anon, authenticated;

-- member_membership: three exact text swaps, each counted (review S1). Skipped when already done.
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0167: % expected % match(es) of the old text, found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_membership';
  if position('deskAsk' in d) = 0 then
    -- 0147's call (her linked number, not on the list).
    d := pg_temp.swap(d,
      'public._join_waiting(g.gym_id, ph)',
      'public._join_waiting(g.gym_id, ph, m.member_id)',
      1, 'membership linked call');
    -- 0150's call (her pending number).
    d := pg_temp.swap(d,
      'public._join_waiting(g.gym_id, pp.phone)',
      'public._join_waiting(g.gym_id, pp.phone, m.member_id)',
      1, 'membership pending call');
    -- 0161's pending test (only there after 0161: "Apply after 0161").
    d := pg_temp.swap(d,
      'case when w ? ''joinWaiting'' or w ? ''joinDeclined'' then',
      'case when w ? ''joinWaiting'' or w ? ''joinDeclined'' or w ? ''deskAsk'' or w ? ''deskAskDeclined'' then',
      1, 'membership pending desk request');
    execute d;
  end if;
end $mig$;

-- ------------------------------------------------------------------ E1: the request
create or replace function public.member_ask_desk(p_key text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  g public.gyms; pp public.member_pending_phones; mine public.crm_records;
  ph text; eid text; v bigint; old_id text; nm text; asks int; block jsonb; fname text;
  day text := to_char(public._ist_today(), 'YYYY-MM-DD');
  now_ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
begin
  if m.member_id is null or m.left_at is not null then return jsonb_build_object('error', 'NO_GYM'); end if;
  select * into g from public.gyms where gym_id = m.gym_id;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  -- Her number, proved on "not on the list" in the last 30 days (an under-18 never has one: 0147).
  select * into pp from public.member_pending_phones
   where member_id = m.member_id and gym_id = g.gym_id and at > now() - interval '30 days';
  if pp.member_id is null then return jsonb_build_object('error', 'NO_PROOF', 'gymName', g.name); end if;
  ph := pp.phone;
  -- Paused or suspended by MettleUp, or the basic / read-only plan (0077's test: no new members allowed).
  if public._self_join_closed(g) then return jsonb_build_object('error', 'GYM_CLOSED', 'gymName', g.name); end if;

  -- The gym's row lock first (the order crm_push, check-in and 0077 use).
  select * into g from public.gyms where gym_id = g.gym_id for update;
  if public._self_join_closed(g) then return jsonb_build_object('error', 'GYM_CLOSED', 'gymName', g.name); end if;

  -- The desk added her meanwhile: link now (0147's claim effect).
  if public._r950_claimable(g.gym_id, ph) is not null then
    perform public._r950_link(m.member_id, g.gym_id, ph);
    return jsonb_build_object('ok', true, 'linked', true, 'gymName', g.name);
  end if;

  -- She already sent the join page ("Become a member"): never two requests, never a second sale (review P4).
  if exists (select 1 from public.crm_records e
              where e.gym_id = g.gym_id and e.kind = 'enquiry' and not e.deleted
                and coalesce(e.data->>'status', 'open') = 'open'
                and jsonb_typeof(e.data->'selfJoin') = 'object'
                and public._norm_phone(e.data->>'phone') = ph) then
    return jsonb_build_object('ok', true, 'linked', false, 'sent', true, 'joinWaiting', true, 'gymName', g.name);
  end if;

  -- A request of hers closed with "Close as not a member" in the last 7 days.
  if exists (select 1 from public.crm_records e
              where e.gym_id = g.gym_id and e.kind = 'enquiry' and not e.deleted
                and e.data->>'status' = 'lost'
                and jsonb_typeof(e.data->'declined') = 'object'
                and jsonb_typeof(e.data->'deskAsk') = 'object'
                and e.data->'deskAsk'->>'appMember' = m.member_id::text
                and coalesce(case when jsonb_typeof(e.data->'declined'->'at') = 'number'
                                  then (e.data->'declined'->>'at')::numeric end,
                             floor(extract(epoch from e.updated_at) * 1000)) > now_ms - 7::bigint * 86400000) then
    return jsonb_build_object('error', 'DECLINED', 'gymName', g.name);
  end if;

  -- ONE enquiry per app member, never anyone else's (review A3): her own open request, newest first.
  select * into mine from public.crm_records e
   where e.gym_id = g.gym_id and e.kind = 'enquiry' and not e.deleted
     and coalesce(e.data->>'status', 'open') = 'open'
     and jsonb_typeof(e.data->'deskAsk') = 'object'
     and e.data->'deskAsk'->>'appMember' = m.member_id::text
   order by e.updated_at desc limit 1;

  -- Limits (0077's): 3 asks a day per app member (counted on her request: asks / asksOn, an IST day), 30 new requests a
  -- day per gym.
  asks := case when mine.id is not null and mine.data->'deskAsk'->>'asksOn' = day
                    and coalesce(mine.data->'deskAsk'->>'asks', '') ~ '^[0-9]{1,6}$'
               then (mine.data->'deskAsk'->>'asks')::int else 0 end;
  if asks >= 3 then return jsonb_build_object('error', 'TOO_MANY', 'gymName', g.name); end if;
  if mine.id is null and (select count(*) from public.crm_records e
                           where e.gym_id = g.gym_id and e.kind = 'enquiry' and e.id like 'ask-%'
                             and e.data->>'createdAt' ~ '^[0-9]{1,15}$'
                             and (e.data->>'createdAt')::bigint > now_ms - 86400000) >= 30 then
    return jsonb_build_object('error', 'TOO_MANY', 'gymName', g.name);
  end if;

  -- An old list record with her number that the claim rule does not link (a plan that ended over 12 months ago).
  select r.id into old_id from public.crm_records r
   where r.gym_id = g.gym_id and r.kind = 'member' and not r.deleted
     and coalesce(r.data->>'archived', 'false') <> 'true'
     and public._norm_phone(r.data->>'phone') = ph
   order by case when r.data->>'createdAt' ~ '^[0-9]{1,15}$' then (r.data->>'createdAt')::bigint end nulls last, r.id
   limit 1;

  nm := nullif(left(regexp_replace(btrim(coalesce(m.name, '')), '\s+', ' ', 'g'), 80), '');
  block := coalesce(case when jsonb_typeof(mine.data->'deskAsk') = 'object' then mine.data->'deskAsk' end, '{}'::jsonb)
        || jsonb_build_object('at', now_ms, 'appMember', m.member_id::text, 'name', nm, 'oldRecord', old_id,
                              'asks', asks + 1, 'asksOn', day);
  v := coalesce(g.crm_version, 0) + 1;
  if mine.id is not null then
    eid := mine.id;
    update public.crm_records
       -- Review (18 Dec): she may have proved a different number since the first ask; the desk sees the one proved now.
       set data = mine.data || jsonb_build_object('deskAsk', block, 'updatedAt', now_ms, 'phone', '+91' || ph,
                                                  'name', coalesce(nm, mine.data->>'name', 'App member')),
           version = v, updated_at = now()
     where gym_id = g.gym_id and kind = 'enquiry' and id = eid;
  else
    eid := 'ask-' || replace(gen_random_uuid()::text, '-', '');
    insert into public.crm_records(gym_id, kind, id, data, version)
      values (g.gym_id, 'enquiry', eid, jsonb_build_object(
                'id', eid, 'gymId', g.gym_id::text, 'name', coalesce(nm, 'App member'), 'phone', '+91' || ph,
                'interest', 'Says they are a member. Their number is not on your list.',
                'followUpOn', day, 'status', 'open', 'memberId', null, 'source', null, 'deskAsk', block,
                'createdAt', now_ms, 'updatedAt', now_ms), v);
  end if;
  update public.gyms set crm_version = v where gym_id = g.gym_id;

  -- One instant alert for everyone at the gym (0075; her first name, never the number); a repeat tap within 24 hours
  -- sends none.
  if not exists (select 1 from public.gym_alerts a
                  where a.gym_id = g.gym_id and a.kind = 'desk_ask' and a.ref_id = eid
                    and a.created_at > now() - interval '24 hours') then
    fname := public._alert_first_name(m.name);
    perform public._alert(g.gym_id, 'desk_ask', eid, 'desk_ask:' || eid || ':' || day, 'all', true,
      case when old_id is null
           then format('%s says they are a member, but their number is not on your list. Open "Today" to see the request.', fname)
           else format('%s says they are a member. Their number is on an old record. Open "Today" to see the request.', fname) end,
      '/');
  end if;

  return jsonb_build_object('ok', true, 'linked', false, 'sent', true, 'gymName', g.name);
end $$;
revoke all on function public.member_ask_desk(text) from public;
grant execute on function public.member_ask_desk(text) to anon, authenticated;

-- ------------------------------------------------------------------ E3: she is in, or she left
-- Her open desk requests close: 'joined' with her list record (memberId), or 'lost' with no declined block when she
-- left (no note: E5). Her pending number goes when a request closed or she left. Each request write in its own
-- exception block: a basic, read-only or suspended gym never breaks her link. A "Become a member" request (selfJoin)
-- is left to the desk (build answer B).
create or replace function public._r1082_closed() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  e record; v bigint; rid text; closed int := 0;
  leaving boolean := new.left_at is not null and old.left_at is null;
  ms bigint := floor(extract(epoch from now()) * 1000)::bigint;
begin
  if not leaving then
    if new.roster_id is not null and new.roster_id is distinct from old.roster_id then
      rid := new.roster_id;
    else
      -- _r950_link sets the check-in number before the list person: the same pick it makes next.
      rid := coalesce(public._sure_roster(new.gym_id, public._norm_phone(new.checkin_phone), new.name, true), new.roster_id);
    end if;
  end if;
  for e in select x.id from public.crm_records x
            where x.gym_id = new.gym_id and x.kind = 'enquiry' and not x.deleted
              and coalesce(x.data->>'status', 'open') = 'open'
              and jsonb_typeof(x.data->'deskAsk') = 'object'
              and x.data->'deskAsk'->>'appMember' = new.member_id::text
              and jsonb_typeof(x.data->'selfJoin') is distinct from 'object' loop
    begin
      v := public._r1082_version(new.gym_id);
      if leaving and new.left_reason = 'merged' and new.merged_into is not null then
        -- Review (18 Dec): a reinstall joined this entry into her newer one (0151); the request stays open for it.
        update public.crm_records
           set data = data || jsonb_build_object('deskAsk', (data->'deskAsk')
                                 || jsonb_build_object('appMember', new.merged_into::text), 'updatedAt', ms),
               version = v, updated_at = now()
         where gym_id = new.gym_id and kind = 'enquiry' and id = e.id;
        continue;
      end if;
      update public.crm_records
         set data = data || jsonb_build_object('status', case when leaving then 'lost' else 'joined' end,
                                               'memberId', case when leaving then null else rid end,
                                               'updatedAt', ms),
             version = v, updated_at = now()
       where gym_id = new.gym_id and kind = 'enquiry' and id = e.id;
      closed := closed + 1;
    exception when others then
      raise warning 'R-1082 request % not closed: %', e.id, sqlerrm;
    end;
  end loop;
  if leaving or closed > 0 then
    begin
      delete from public.member_pending_phones where member_id = new.member_id;
    exception when others then
      raise warning 'R-1082 pending number not removed: %', sqlerrm;
    end;
  end if;
  return null;
exception when others then
  raise warning 'R-1082 close on link or leave: %', sqlerrm;
  return null;
end $$;
revoke all on function public._r1082_closed() from public, anon, authenticated;

drop trigger if exists gym_members_r1082_closed on public.gym_members;
create trigger gym_members_r1082_closed after update of checkin_phone, roster_id, left_at on public.gym_members
  for each row when ((new.checkin_phone is not null and new.checkin_phone is distinct from old.checkin_phone)
                  or (new.roster_id is not null and new.roster_id is distinct from old.roster_id)
                  or (new.left_at is not null and old.left_at is null))
  execute function public._r1082_closed();

-- ------------------------------------------------------------------ E4: the desk changes a list record's number
-- For each app member with a pending row for the NEW number (30 days, still at the gym) AND an open desk request: when
-- the sure rule picks THIS record for her, the claim rule would link it, and NO other app member at the gym is linked to
-- it or checks in with its OLD number (reviews P5, S2): linked, told (W8 words), and the owner's news line. A new record
-- does nothing here (0147's plan trigger handles a first sale). Never blocks the desk's save.
create or replace function public._r1082_number_set() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  ph text; oldph text; am record; gname text; rname text; ms bigint;
begin
  if new.deleted or coalesce(new.data->>'archived', 'false') = 'true' then return null; end if;
  ph := public._norm_phone(new.data->>'phone');
  oldph := public._norm_phone(old.data->>'phone');
  if ph is null or ph is not distinct from oldph then return null; end if;
  if not coalesce(public._claim_recent_ok(new), false) then return null; end if;
  select name into gname from public.gyms where gym_id = new.gym_id;
  gname := coalesce(nullif(btrim(gname), ''), 'Your gym');
  rname := coalesce(nullif(left(regexp_replace(btrim(coalesce(new.data->>'fullName', '')), '\s+', ' ', 'g'), 60), ''), 'A member');
  for am in select gm.member_id, gm.name from public.member_pending_phones pp
              join public.gym_members gm on gm.member_id = pp.member_id
             where pp.gym_id = new.gym_id and pp.phone = ph and gm.gym_id = new.gym_id and gm.left_at is null
               and pp.at > now() - interval '30 days'
               and exists (select 1 from public.crm_records e
                            where e.gym_id = new.gym_id and e.kind = 'enquiry' and not e.deleted
                              and coalesce(e.data->>'status', 'open') = 'open'
                              and jsonb_typeof(e.data->'deskAsk') = 'object'
                              and e.data->'deskAsk'->>'appMember' = gm.member_id::text
                              and jsonb_typeof(e.data->'selfJoin') is distinct from 'object') loop
    begin
      if public._sure_roster(new.gym_id, ph, am.name, true) is distinct from new.id then continue; end if;
      if exists (select 1 from public.gym_members o
                  where o.gym_id = new.gym_id and o.left_at is null and o.member_id <> am.member_id
                    and (o.roster_id = new.id
                         or (oldph is not null and public._norm_phone(o.checkin_phone) = oldph))) then
        continue;
      end if;
      ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
      perform public._r950_link(am.member_id, new.gym_id, ph);
      perform public._push_note(new.gym_id, am.member_id, 'desk_added', am.member_id,
        'desk_added:' || am.member_id::text || ':' || ms,
        format('%s added your number to their member list. Your membership is verified.', gname),
        '/shop');
      perform public._alert(new.gym_id, 'member_joined', new.id, 'desk_number:' || new.id || ':' || ms, 'owner', false,
        format('%s''s number was changed after a request from the member app. They can now use the app as your member.', rname),
        '/');
    exception when others then
      raise warning 'R-1082 number fix link not made: %', sqlerrm;
    end;
  end loop;
  return null;
exception when others then
  raise warning 'R-1082 number fix: %', sqlerrm;
  return null;
end $$;
revoke all on function public._r1082_number_set() from public, anon, authenticated;

drop trigger if exists crm_records_r1082_number_set on public.crm_records;
create trigger crm_records_r1082_number_set after update on public.crm_records
  -- Review (18 Dec): fires only when the phone text changed, so an import of 1,000 records opens no sub-transactions.
  for each row when (new.kind = 'member' and (new.data->>'phone') is distinct from (old.data->>'phone'))
  execute function public._r1082_number_set();

-- ------------------------------------------------------------------ E5: "Close as not a member"
-- The panel's decline (logic/decline.ts declinePatch): open -> 'lost' with a declined block. One kind note to her app;
-- never the reason or the note. Closed by the keep rule, on leave or by under-18: no declined block, so no note. A
-- "Become a member" request (selfJoin) keeps today's WhatsApp words only (build answer B).
create or replace function public._r1082_ask_closed() returns trigger
  language plpgsql security definer set search_path = public as $$
declare am text; gname text;
begin
  if new.deleted or coalesce(old.data->>'status', 'open') <> 'open' or new.data->>'status' is distinct from 'lost' then
    return null;
  end if;
  if jsonb_typeof(new.data->'deskAsk') is distinct from 'object' or jsonb_typeof(new.data->'declined') is distinct from 'object'
     or jsonb_typeof(new.data->'selfJoin') = 'object' then
    return null;
  end if;
  am := new.data->'deskAsk'->>'appMember';
  if am is null or am !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  select name into gname from public.gyms where gym_id = new.gym_id;
  -- _push_note: nothing for a member who left (0054); never raises.
  perform public._push_note(new.gym_id, am::uuid, 'desk_ask', am::uuid, 'desk_ask:' || new.id,
    format('%s could not find your membership. Open the app to see what to do next.', coalesce(nullif(btrim(gname), ''), 'Your gym')),
    '/shop');
  return null;
exception when others then
  raise warning 'R-1082 declined note: %', sqlerrm;
  return null;
end $$;
revoke all on function public._r1082_ask_closed() from public, anon, authenticated;

drop trigger if exists crm_records_r1082_ask_closed on public.crm_records;
create trigger crm_records_r1082_ask_closed after update on public.crm_records
  for each row when (new.kind = 'enquiry') execute function public._r1082_ask_closed();

-- ------------------------------------------------------------------ 0098's done rule + 'desk_ask'
-- Copied from 0098 exactly; the only changes: 'desk_ask' in the list (made a member, closed or deleted: the bell
-- line is done) and `called_kinds` (the "next call moved later" rule leaves 'desk_ask' waiting: the panel's bell and
-- "Needs you" keep a desk request open until it is added or closed; build chat, 18 Dec 2026).
create or replace function public._alert_done_enquiry() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  kinds constant text[] := array['friend_referred', 'online_join', 'page_question', 'desk_ask'];
  called_kinds constant text[] := array['friend_referred', 'online_join', 'page_question'];
  st text;
  fu text;
  later boolean;
  was_later boolean;
begin
  if tg_op = 'DELETE' then
    perform public._alert_handle(old.gym_id, kinds, old.id, null, 'gone');
    return old;
  end if;
  if new.deleted and not old.deleted then
    perform public._alert_handle(new.gym_id, kinds, new.id, null, 'gone');
    return new;
  end if;
  st := new.data->>'status';
  fu := new.data->>'followUpOn';
  later := coalesce(fu ~ '^\d{4}-\d{2}-\d{2}$' and fu > to_char(public._ist_today(), 'YYYY-MM-DD'), false);
  was_later := coalesce((old.data->>'followUpOn') ~ '^\d{4}-\d{2}-\d{2}$'
                        and (old.data->>'followUpOn') > to_char(public._ist_today(), 'YYYY-MM-DD'), false);
  -- Open again (Undo of "Not interested", or Reopen; review R-606): what only that status handled waits again.
  if coalesce(old.data->>'status', '') in ('joined', 'lost') and coalesce(st, '') not in ('joined', 'lost') then
    update public.gym_alerts set handled_at = null, handled_how = null, handled_by = null
     where gym_id = new.gym_id and ref_id = new.id and kind = any(kinds) and handled_how in ('joined', 'not_interested');
    if later then perform public._alert_handle(new.gym_id, called_kinds, new.id, null, 'called'); end if;
  end if;
  if st in ('joined', 'lost') and st is distinct from old.data->>'status' then
    perform public._alert_handle(new.gym_id, kinds, new.id, null, case st when 'joined' then 'joined' else 'not_interested' end);
    return new;
  end if;
  if later and fu is distinct from old.data->>'followUpOn' then
    perform public._alert_handle(new.gym_id, called_kinds, new.id, null, 'called');
  elsif was_later and not later then
    -- The next call moved back to today or earlier (a slip, put right): it waits again, as the admin app showed it.
    update public.gym_alerts set handled_at = null, handled_how = null, handled_by = null
     where gym_id = new.gym_id and ref_id = new.id and kind = any(kinds) and handled_how = 'called';
  end if;
  if new.data->'pageChat'->>'doneAt' is not null
     and (new.data->'pageChat'->>'doneAt') is distinct from (old.data->'pageChat'->>'doneAt') then
    perform public._alert_handle(new.gym_id, array['page_question'], new.id, null, 'chat_done');
  end if;
  return new;
exception when others then
  raise warning '%: %', tg_name, sqlerrm;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public._alert_done_enquiry() from public, anon, authenticated;

-- ------------------------------------------------------------------ E18: the keep rule
-- Every request asked over 30 days ago loses the link to her app (deskAsk.appMember, deskAsk.name); one still open is
-- closed as lost with no declined block (no note). crm_records has its own keep row (kind 'job'): no new row. Each gym
-- in its own sub-block. Returns how many requests changed.
create or replace function public._desk_ask_tidy(p_now timestamptz default now()) returns int
  language plpgsql volatile security definer set search_path = public as $$
declare
  g uuid; n int := 0;
  cut bigint := floor(extract(epoch from p_now - interval '30 days') * 1000)::bigint;
begin
  for g in select distinct e.gym_id from public.crm_records e
            where e.kind = 'enquiry' and not e.deleted
              and jsonb_typeof(e.data->'deskAsk') = 'object'
              and (e.data->'deskAsk' ? 'appMember' or e.data->'deskAsk' ? 'name')
              and jsonb_typeof(e.data->'deskAsk'->'at') = 'number'
              and (e.data->'deskAsk'->>'at')::numeric < cut loop
    begin
      n := n + public._r1082_forget(g, null, cut);
    exception when others then
      raise warning 'R-1082 tidy gym %: %', g, sqlerrm;
    end;
  end loop;
  return n;
end $$;
revoke all on function public._desk_ask_tidy(timestamptz) from public, anon, authenticated;

-- 0136's hq_keep_rules_run, copied exactly; added: the desk request tidy in its own sub-block (build answer C).
create or replace function public.hq_keep_rules_run(p_now timestamptz default now())
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  r      record;
  g      uuid;
  n      bigint;
  typ    text;
  today  date := (p_now at time zone 'Asia/Kolkata')::date;
  done   jsonb := '{}'::jsonb;
  errs   jsonb := '[]'::jsonb;
  fns    text[] := '{}';
begin
  perform set_config('lock_timeout', '3s', true);
  perform set_config('statement_timeout', '120s', true);
  for r in select * from public.keep_rules where kind = 'age' order by table_name loop
    begin
      select data_type into typ from information_schema.columns
       where table_schema = 'public' and table_name = r.table_name and column_name = r.age_column;
      if typ = 'date' then
        execute format('delete from public.%I where %I < $1', r.table_name, r.age_column) using today - r.keep_days;
      elsif typ = 'timestamp with time zone' then
        execute format('delete from public.%I where %I < $1', r.table_name, r.age_column) using p_now - make_interval(days => r.keep_days);
      else
        raise exception 'NO_DATE_COLUMN %.%', r.table_name, r.age_column;
      end if;
      get diagnostics n = row_count;
      if n > 0 then done := done || jsonb_build_object(r.table_name, n); end if;
    exception when others then
      errs := errs || jsonb_build_object('rule', r.table_name, 'error', left(sqlerrm, 120));
    end;
  end loop;

  select coalesce(array_agg(distinct run_fn), '{}') into fns from public.keep_rules where kind = 'gym_fn';
  for g in select gym_id from public.gyms loop
    for i in 1 .. coalesce(array_length(fns, 1), 0) loop
      begin
        execute format('select public.%I($1)', fns[i]) using g;
      exception when others then
        errs := errs || jsonb_build_object('rule', fns[i], 'gym', g, 'error', left(sqlerrm, 120));
      end;
    end loop;
  end loop;

  -- 0167 (R-1082, E18): a desk request's link to the member's app, 30 days.
  begin
    n := public._desk_ask_tidy(p_now);
    if n > 0 then done := done || jsonb_build_object('desk_ask', n); end if;
  exception when others then
    errs := errs || jsonb_build_object('rule', '_desk_ask_tidy', 'error', left(sqlerrm, 120));
  end;

  insert into public.hq_audit(actor, action, detail)
    values ('keep-rules', 'cleanup', jsonb_build_object('deleted', done, 'gymFns', to_jsonb(fns), 'errors', errs));
  return jsonb_build_object('ok', jsonb_array_length(errs) = 0, 'deleted', done, 'errors', errs);
end $$;

revoke all on function public.hq_keep_rules_run(timestamptz) from public, anon, authenticated;
grant execute on function public.hq_keep_rules_run(timestamptz) to service_role;

-- ------------------------------------------------------------------ E18: under-18 delete
-- 0144's gym_member_under18_delete as 0151 left it (0151's swap added the sign-in link and the merged entries),
-- copied exactly; added: her pending number and her requests' link to her app.
create or replace function public.gym_member_under18_delete(p_key text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare m public.gym_members;
begin
  m := public._member(p_key);
  delete from public.gym_progress_summaries where member_id = m.member_id;
  delete from public.gym_member_days where member_id = m.member_id;
  delete from public.gym_member_board where member_id = m.member_id;
  delete from public.member_push_tokens where member_id = m.member_id;
  delete from public.member_terms_ticks where member_id = m.member_id;
  delete from public.gym_exercise_starts where member_id = m.member_id;
  delete from public.trainer_questions where member_id = m.member_id;
  delete from public.gym_mate_workouts where member_id = m.member_id;
  delete from public.gym_mate_profiles where member_id = m.member_id;
  -- 0151 (R-914): the sign-in link, and what stayed on older entries joined into this one.
  delete from public.gym_member_signins where member_id = m.member_id;
  perform public._member_merged_forget(m.member_id);
  -- 0144 (R-946): the member's once-only save ids.
  delete from public.once_keys where gym_id = m.gym_id and actor = m.member_id::text;
  -- 0167 (R-1082, E18): her number waiting for the desk, and the link from her desk requests to her app.
  delete from public.member_pending_phones where member_id = m.member_id;
  perform public._r1082_forget(m.gym_id, m.member_id, null);
  return jsonb_build_object('deleted', true);
end $$;
revoke all on function public.gym_member_under18_delete(text) from public;
grant execute on function public.gym_member_under18_delete(text) to anon, authenticated;

notify pgrst, 'reload schema';
