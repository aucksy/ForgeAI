-- 0189 one alert for a new person (R-1189 slice 2, openspec/changes/desk-side-of-joining/design.md D8 to D12).
-- Owner yes needed: NOT APPLIED LIVE. CI only until the owner's yes naming it (a live server change). Re-runnable.
-- Apply after 0175 (live) and 0179 (hq_panel_push_instant below is the text of 0179), then the admin panel deploy in the same hour (the help and settings words).
-- Tests: supabase/tests/0189_one_alert_for_a_new_person.sql, and 0075, 0076 (part 14), 0098, 0132, 0151, 0165, 0167.
--
-- WHAT: a person who joins in the app and then asks the desk (or sends the "Become a member" form, or types their number
--   at the check-in poster) gave the gym two alerts. Now:
--   1. The number is on the member list: the "joined" alert goes after 40 seconds, as before.
--   2. It is not, or there is no number yet: it goes after 5 minutes. When the person opened the form, 15 minutes after
--      that. Never later than 30 minutes after the join. Only the clock is needed, nothing from the app.
--   3. A request of the same person takes the "joined" row away, sent or not: the request says the same and more.
--      "The same person" is the app member of the request, or the same proven number AND the same first name.
--   4. The bell and the open panel leave a waiting row out, so they speak at the same time as the phones.
--   5. A person who installs again in the wait keeps the first join's row and its time.
--   6. The words for a number that is not on the list end with "Tap to add them."
--
-- Undo: drop trigger gym_alerts_request_says_it on public.gym_alerts; drop function public._alert_request_says_it();
--   then run again ONLY these functions (never whole files): _alert_joined_line and _alert_joined_wanted,
--   those two of 0175, hq_panel_push_instant of 0179, owner_alert_list of 0098, owner_alerts of 0095, _member_join_into of 0151; then drop
--   function public._alert_joined_shown(public.gym_alerts), public._alert_joined_heard(public.gym_alerts),
--   public._alert_request_people(public.gym_alerts, uuid), public._alert_joined_due(public.gym_alerts),
--   public._alert_joined_phone(uuid). Rows that were deleted do not come back; the request's row stands in their place.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ 1. the rule
-- The number this app member proved: the one that waits as "not linked" (0147), else the one the gym holds as proven.
-- 10 digits, or null.
create or replace function public._alert_joined_phone(p_member uuid) returns text
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select pp.phone from public.member_pending_phones pp where pp.member_id = p_member),
    (select public._norm_phone(m.checkin_phone) from public.gym_members m
      where m.member_id = p_member and m.phone_checked_at is not null))
$$;

-- Is it time for this "joined" alert? The times stand only here. At least 40 seconds after the join, and one of these:
--   the proven number is on the member list;
--   5 minutes, and no "Become a member" form that was opened after the join, less than 15 minutes ago;
--   30 minutes: the end of every wait.
-- A ref_id that is no app member (or no id at all) has no number and no form: 5 minutes. Never raises.
create or replace function public._alert_joined_due(a public.gym_alerts) returns boolean
  language sql stable security definer set search_path = public as $$
  select a.created_at <= now() - interval '40 seconds'
     and (a.created_at <= now() - interval '30 minutes'
          or exists (select 1 from public.gym_members m
                      where m.gym_id = a.gym_id and m.member_id::text = a.ref_id
                        and (public._r950_on_list(a.gym_id, public._alert_joined_phone(m.member_id))
                             or (m.phone_checked_at is not null
                                 and public._r950_on_list(a.gym_id, public._norm_phone(m.checkin_phone)))))
          or (a.created_at <= now() - interval '5 minutes'
              and not exists (select 1 from public.join_tickets t
                               where t.gym_id = a.gym_id and t.member_id::text = a.ref_id
                                 and t.created_at >= a.created_at and t.created_at > now() - interval '15 minutes')))
$$;

-- The app members that a request's alert is about, all in the same gym and still in it. Never by a name alone, and never
-- by a number alone (a mother and her child can share one). Another kind, or a ref_id that names nothing: nobody. Never
-- raises (the ids are compared as text).
--   phone_link   the app member at the check-in poster
--   desk_ask     the app member who asked, and each member with the same proven number and first name
--   online_join  the member whose app sent this form (the newest used ticket for the same number, in the 30 minutes
--                before the alert), and each member with the same proven number and first name
-- p_only: look at this one member only (the push asks it for each join).
create or replace function public._alert_request_people(a public.gym_alerts, p_only uuid default null) returns setof uuid
  language sql stable security definer set search_path = public as $$
  with r as (
    select public._norm_phone(e.data->>'phone') as ph,
           public._alert_first_name(case when a.kind = 'online_join' then coalesce(e.data->'selfJoin'->>'name', e.data->>'name')
                                         else e.data->>'name' end) as fname,
           case when a.kind = 'desk_ask' then e.data->'deskAsk'->>'appMember' end as asker
      from public.crm_records e
     where a.kind in ('desk_ask', 'online_join') and e.gym_id = a.gym_id and e.kind = 'enquiry' and e.id = a.ref_id
  )
  select m.member_id
    from public.gym_members m
   where m.gym_id = a.gym_id and m.left_at is null and (p_only is null or m.member_id = p_only)
     and ((a.kind = 'phone_link'
           and exists (select 1 from public.gym_phone_links l
                        where l.gym_id = a.gym_id and l.link_id::text = a.ref_id and l.app_member = m.member_id))
          or exists (select 1 from r
                      where r.asker = m.member_id::text
                         or (a.kind = 'online_join'
                             and m.member_id = (select t.member_id from public.join_tickets t
                                                 where t.gym_id = a.gym_id and t.phone = r.ph
                                                   and t.used_at <= a.created_at
                                                   and t.used_at > a.created_at - interval '30 minutes'
                                                 order by t.used_at desc, t.created_at desc limit 1))
                         or (r.fname <> 'A member'
                             and lower(public._alert_first_name(m.name)) = lower(r.fname)
                             and public._alert_joined_phone(m.member_id) = r.ph)))
$$;

-- Did the desk hear of the person of this "joined" row in a request's alert? One that is newer than the join, or one of
-- the 24 hours before it that is still open (the web form first, the app after it).
create or replace function public._alert_joined_heard(a public.gym_alerts) returns boolean
  language sql stable security definer set search_path = public as $$
  select case when a.ref_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then exists (
    select 1 from public.gym_alerts d
     where d.gym_id = a.gym_id and d.kind in ('desk_ask', 'online_join', 'phone_link')
       and (d.created_at >= a.created_at
            or (d.created_at >= a.created_at - interval '24 hours' and d.handled_at is null))
       and exists (select 1 from public._alert_request_people(d, a.ref_id::uuid))) else false end
$$;

-- 0175's; changed: "a job about the same person came" is now _alert_joined_heard. Must this join still ring? Not when the
-- person left, and not when the desk heard of them.
create or replace function public._alert_joined_wanted(a public.gym_alerts) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gym_members m
                  where m.gym_id = a.gym_id and m.member_id::text = a.ref_id and m.left_at is null)
     and not public._alert_joined_heard(a)
$$;

-- Is this row in the bell and on the open panel? Every other alert: yes. A "joined" row that is not sent and younger than
-- 30 minutes: only when its push would go too. One that was sent to nobody because the person had left: no.
create or replace function public._alert_joined_shown(a public.gym_alerts) returns boolean
  language sql stable security definer set search_path = public as $$
  select case
    when a.tag not like 'joined:%' then true
    when a.sent_at is null and a.created_at > now() - interval '30 minutes'
      then public._alert_joined_due(a) and public._alert_joined_wanted(a)
    when a.sent_how = 'none'
      then not exists (select 1 from public.gym_members m
                        where m.gym_id = a.gym_id and m.member_id::text = a.ref_id and m.left_at <= a.sent_at)
    else true end
$$;

-- 0175's; changed: the end "Tap to add them." for a number that is not on the list. The start stays: the panel finds the
-- person by it.
create or replace function public._alert_joined_line(p_name text, p_on boolean) returns text
  language sql immutable set search_path = public as $$
  select p_name || ' joined your gym in the MettleUp app. '
      || case when p_on then 'Their phone number is on your member list.'
              when not p_on then 'Their phone number is not on your member list. Tap to add them.'
              else 'See them in Members using the app.' end
$$;

-- ------------------------------------------------------------------ 2. a request takes the "joined" row away
-- Sent or not: the request's row says the same and more. It waits 1 second at most and never raises: a member's request
-- never fails because of an alert.
create or replace function public._alert_request_says_it() returns trigger
  language plpgsql volatile security definer set search_path = public set lock_timeout = '1s' as $$
begin
  delete from public.gym_alerts g
   where g.gym_id = new.gym_id
     and g.tag in (select 'joined:' || p.member_id from public._alert_request_people(new) as p(member_id));
  return null;
exception when others then
  raise warning 'join alert not taken away for alert %: %', new.alert_id, sqlerrm;
  return null;
end $$;
drop trigger if exists gym_alerts_request_says_it on public.gym_alerts;
create trigger gym_alerts_request_says_it after insert on public.gym_alerts
  for each row when (new.kind in ('desk_ask', 'online_join', 'phone_link')) execute function public._alert_request_says_it();

revoke all on function public._alert_joined_phone(uuid) from public, anon, authenticated;
revoke all on function public._alert_joined_due(public.gym_alerts) from public, anon, authenticated;
revoke all on function public._alert_request_people(public.gym_alerts, uuid) from public, anon, authenticated;
revoke all on function public._alert_joined_heard(public.gym_alerts) from public, anon, authenticated;
revoke all on function public._alert_joined_wanted(public.gym_alerts) from public, anon, authenticated;
revoke all on function public._alert_joined_shown(public.gym_alerts) from public, anon, authenticated;
revoke all on function public._alert_joined_line(text, boolean) from public, anon, authenticated;
revoke all on function public._alert_request_says_it() from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. the push, the bell and the open panel
-- 0179's; changed (three places, each marked 0189 or _alert_joined_due): the time of a join, and what goes when the desk
-- heard already.
create or replace function public.hq_panel_push_instant(p_max int default 40)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  cap int := least(greatest(coalesce(p_max, 40), 1), 200);
  a public.gym_alerts;
  s public.gym_web_push;
  res jsonb := '[]'::jsonb;
  mine jsonb;
  n int := 0;
  k int;
  skip uuid[] := '{}';  -- F482: joins that already went together with an earlier one
  ids uuid[];
  b int;
begin
  perform public._hq_guard();
  delete from public.gym_web_push w where not public._web_push_live(w);
  update public.gym_alerts x set sent_at = now(), sent_how = 'late'
   where x.sent_at is null and x.created_at < now() - interval '6 hours'
     and (x.urgent or exists (select 1 from public.gym_alert_settings z where z.gym_id = x.gym_id and z.mode = 'instant'));
  for a in
    select x.* from public.gym_alerts x
     where x.sent_at is null and x.created_at >= now() - interval '6 hours'
       and (x.urgent or exists (select 1 from public.gym_alert_settings z where z.gym_id = x.gym_id and z.mode = 'instant'))
       -- F482: a join waits for its time (0189: _alert_joined_due), and longer in a busy hour.
       and (x.tag not like 'joined:%'
            or (public._alert_joined_due(x) and not public._alert_joined_hold(x.gym_id)))
     order by x.created_at, x.alert_id
     limit 200
     for update of x skip locked
  loop
    if a.alert_id = any(skip) then continue; end if;
    -- 0098: already done before its turn came: nobody needs to hear of it.
    if a.kind <> 'test_alert' and a.handled_at is not null then
      update public.gym_alerts set sent_at = now(), sent_how = 'none' where alert_id = a.alert_id;
      continue;
    end if;
    -- F482: a person joined.
    if a.tag like 'joined:%' then
      if not public._alert_joined_wanted(a) then
        -- 0189: the desk heard of this person in a request's alert: the row goes. The person left: sent to nobody.
        if public._alert_joined_heard(a) then
          delete from public.gym_alerts where alert_id = a.alert_id;
        else
          update public.gym_alerts set sent_at = now(), sent_how = 'none' where alert_id = a.alert_id;
        end if;
        continue;
      end if;
      -- Every join of this gym that is ready now, locked, so a second run at the same time cannot take one of them.
      select coalesce(array_agg(y.alert_id order by y.created_at, y.alert_id)
                        filter (where public._alert_joined_wanted(y.al)), '{}'::uuid[])
        into ids
        from (select x.alert_id, x.created_at, x as al from public.gym_alerts x
               where x.gym_id = a.gym_id and x.tag like 'joined:%' and x.urgent and x.sent_at is null
                 and x.handled_at is null and x.created_at >= now() - interval '6 hours'
                 and public._alert_joined_due(x)
                 for update of x skip locked) y;
      select count(*) into b from public.gym_web_push w where w.gym_id = a.gym_id;
      if cardinality(ids) > 3 or (cardinality(ids) > 1 and cardinality(ids) * b > cap) then
        -- One push with the count, to each browser whose person may see one of them and has not read it.
        mine := '[]'::jsonb;
        k := 0;
        for s in select w.* from public.gym_web_push w
                  where w.gym_id = a.gym_id
                    and exists (select 1 from public.gym_alerts x
                                 where x.alert_id = any(ids)
                                   and public._alert_visible(public._alert_viewer(w.gym_id, w.staff_id), x)
                                   and public._alert_pending_for(x, w.staff_id))
                  order by w.created_at loop
          mine := mine || jsonb_build_array(public._web_push_item(s, 'MettleUp: news from your members',
            format('%s people joined your gym in the MettleUp app.', cardinality(ids)), '/members/app',
            'mettleup-joined-' || ids[1]));
          k := k + 1;
        end loop;
        exit when k > 0 and n > 0 and n + k > cap;
        update public.gym_alerts set sent_at = now(), sent_how = case when k > 0 then 'instant' else 'none' end
         where alert_id = any(ids);
        res := res || mine;
        n := n + k;
        skip := skip || ids;
        exit when n >= cap;
        continue;
      end if;
      -- One push for this person, with the words that are true now (a new list record alone changes no row).
      perform public._alert_joined_words(a.ref_id::uuid);
      a.line := coalesce((select x.line from public.gym_alerts x where x.alert_id = a.alert_id), a.line);
    end if;
    mine := '[]'::jsonb;
    k := 0;
    for s in select w.* from public.gym_web_push w
              where w.gym_id = a.gym_id and (a.sub_id is null or w.sub_id = a.sub_id) order by w.created_at loop
      if a.kind = 'test_alert' then
        mine := mine || jsonb_build_array(public._web_push_item(s, 'MettleUp: test alert', a.line, a.route,
                                                               'mettleup-test-' || a.alert_id));
        k := k + 1;
      elsif public._alert_visible(public._alert_viewer(a.gym_id, s.staff_id), a) and public._alert_pending_for(a, s.staff_id) then
        -- 0179: opened records are not news from members, so they have their own title.
        mine := mine || jsonb_build_array(public._web_push_item(s,
          case when a.kind = 'support_open' then 'MettleUp: your records were opened' else 'MettleUp: news from your members' end,
          a.line, a.route, 'mettleup-alert-' || a.alert_id));
        k := k + 1;
      end if;
    end loop;
    exit when k > 0 and n > 0 and n + k > cap;
    update public.gym_alerts set sent_at = now(), sent_how = case when k > 0 then 'instant' else 'none' end
     where alert_id = a.alert_id;
    res := res || mine;
    n := n + k;
    exit when n >= cap;
  end loop;
  return jsonb_build_object('ok', true, 'sends', res);
end $$;
revoke all on function public.hq_panel_push_instant(int) from public, anon, authenticated;
grant execute on function public.hq_panel_push_instant(int) to service_role;

-- 0098's; one condition added (0189).
create or replace function public.owner_alert_list(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  v jsonb := public._alert_viewer(g, st.staff_id);
  rd text := public._alert_reader(st.staff_id);
  res jsonb;
begin
  with mine as (
    select a, r.read_at, r.opened_at, r.removed_at, public._alert_needs(a.kind, a.route) as needs
      from public.gym_alerts a
      left join public.gym_alert_reads r on r.alert_id = a.alert_id and r.reader = rd
     where a.gym_id = g and a.kind <> 'test_alert' and a.created_at > now() - interval '30 days'
       and public._alert_visible(v, a)
       and public._alert_joined_shown(a)  -- 0189: a join that still waits is not in the list
  ), placed as (
    select m.*,
      case when m.needs = 'action' then
             case when (m.a).handled_at is not null then 'done' when m.removed_at is not null then 'removed' end
           else
             case when m.opened_at is not null then 'opened' when m.removed_at is not null then 'removed'
                  when (m.a).created_at <= now() - interval '7 days' then 'old' end
      end as left_how,
      (m.a).read_by_all or m.read_at is not null as is_read
      from mine m
  ), timed as (
    select p.*,
      case p.left_how when 'done' then (p.a).handled_at when 'opened' then p.opened_at when 'removed' then p.removed_at
                      when 'old' then (p.a).created_at + interval '7 days' end as left_at
      from placed p
  )
  select jsonb_build_object('ok', true, 'now', floor(extract(epoch from now()) * 1000)::bigint,
    'count', (select count(*) from timed t where t.left_how is null and (t.needs = 'action' or not t.is_read)),
    'newCount', (select count(*) from timed t where t.left_how is null and not t.is_read),
    'open', coalesce((select jsonb_agg(x.j order by x.at desc, x.id) from (
        select public._alert_json(t.a) || jsonb_build_object('needs', t.needs, 'read', t.is_read) as j,
               (t.a).created_at as at, (t.a).alert_id as id
          from timed t where t.left_how is null order by (t.a).created_at desc, (t.a).alert_id limit 100) x), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(x.j order by x.at desc, x.id) from (
        select public._alert_json(t.a) || jsonb_build_object('needs', t.needs, 'read', true, 'left', t.left_how,
                 'leftAt', floor(extract(epoch from t.left_at) * 1000)::bigint,
                 'done', t.needs = 'info' or (t.a).handled_at is not null,
                 'doneHow', (t.a).handled_how, 'doneBy', (t.a).handled_by) as j,
               t.left_at as at, (t.a).alert_id as id
          from timed t where t.left_how is not null and t.left_at > now() - interval '7 days'
         order by t.left_at desc, (t.a).alert_id limit 60) x), '[]'::jsonb))
    into res;
  return res;
end $$;
revoke all on function public.owner_alert_list(text) from public;
grant execute on function public.owner_alert_list(text) to anon, authenticated;

-- 0095's; one condition added (0189).
create or replace function public.owner_alerts(p_key text, p_after bigint default null)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  v jsonb := public._alert_viewer(g, st.staff_id);
  since timestamptz := greatest(now() - interval '3 days',
                                to_timestamp(least(greatest(coalesce(p_after, 0), 0), 32503680000000)::double precision / 1000));
begin
  return jsonb_build_object('ok', true, 'alerts', coalesce((
    select jsonb_agg(public._alert_json(x) order by x.created_at desc, x.alert_id)
      from (select a.* from public.gym_alerts a
             where a.gym_id = g and a.created_at > since and a.kind <> 'test_alert' and public._alert_visible(v, a)
               and public._alert_joined_shown(a)  -- 0189: a join that still waits is not in the list
             order by a.created_at desc, a.alert_id limit 50) x), '[]'::jsonb));
end $$;
revoke all on function public.owner_alerts(text, bigint) from public;
grant execute on function public.owner_alerts(text, bigint) to anon, authenticated;

-- ------------------------------------------------------------------ 4. the person who installs again
-- 0151's; changed: the last delete, and the update after it (0189).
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
  -- One person, one join alert: the new install's row goes. 0189: when the old entry's row was not sent yet, it moves to
  -- the new entry with its old time, so the wait does not start again.
  delete from public.gym_alerts where gym_id = n.gym_id and tag = 'joined:' || n.member_id;
  update public.gym_alerts set tag = 'joined:' || n.member_id, ref_id = n.member_id::text
   where gym_id = n.gym_id and tag = 'joined:' || o.member_id and sent_at is null;
  return true;
end $$;
revoke all on function public._member_join_into(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
