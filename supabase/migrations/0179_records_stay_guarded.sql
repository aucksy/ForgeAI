-- 0179 R-1224 F552 (23 Dec 2026): the owner is told when MettleUp opens the gym's records, and the nightly backup holds
-- no PIN and no sign-in code. Plan: openspec/changes/records-stay-guarded.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0175 and 0178: hq_panel_push_instant below is 0175's
-- body and calls 0175's helpers (_alert_joined_hold, _alert_joined_wanted, _alert_joined_words). Without them no pop-up
-- would go out at all, so this file stops at its top when 0175 is not there.
-- NEVER RUN 0175 AGAIN AFTER THIS FILE: it would put back its own hq_panel_push_instant, and the pop-up "your records
-- were opened" would lose its title.
-- Test: supabase/tests/0179_records_stay_guarded.sql. Round trip of the copy: scripts/backup/ci_drill.sh.
--
-- WHAT:
--   1. A new alert kind, support_open. It is a job like pin_reset (_alert_needs is not changed), so it never leaves the
--      bell unseen. owner_alert_opened: once a person opened it, it goes to that person's History.
--   2. hq_open_emergency writes one urgent alert, owners only, for each branch of the business. If it cannot be written,
--      the records do not open. The reason is in the opened gym's own list, so the other branches' line says to open
--      that gym.
--   3. hq_panel_push_instant: the pop-up of this kind has its own title. Every other kind keeps its title.
--   4. _hq_backup_build: gym_staff_pins and gym_signin_codes are not in the copy; the new field leftOut names them. The
--      format name stays. hq_backup_snapshot is not touched (it keeps 0170's 8 s).
--
-- Undo: run again ONLY these functions, never the whole files: _hq_backup_build of 0169 (that file's 55 s limit is
--   linked to the crash of 22 Dec 2026; after this undo the old way of the copy holds PINs and codes again), hq_open_emergency of 0028, owner_alert_opened of 0098, hq_panel_push_instant of
--   0175. The alert kind may stay.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._alert_joined_hold(uuid)') is null
     or to_regprocedure('public._alert_joined_wanted(public.gym_alerts)') is null
     or to_regprocedure('public._alert_joined_words(uuid)') is null then
    raise exception '0179 needs 0175 first (its _alert_joined_ helpers): without them no pop-up is sent. Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ 0075's alert kinds + 'support_open' (0121 pattern)
do $$
declare c record; done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%trainer_question%' loop
    if position('''support_open''' in c.def) = 0 then
      execute format('alter table public.gym_alerts drop constraint %I', c.conname);
      execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                     regexp_replace(c.def, '\](\)+)\s*$', ', ''support_open''::text]\1'));
    end if;
    done := true;
  end loop;
  if not done then raise exception '0179: the gym_alerts kind check was not found'; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
                  and pg_get_constraintdef(oid) like '%''support_open''%') then
    raise exception '0179: support_open could not be added to the gym_alerts kind check';
  end if;
end $$;

-- ------------------------------------------------------------------ opened once: off this person's list
-- 0098's; changed: the insert.
create or replace function public.owner_alert_opened(p_key text, p_alert uuid)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  v jsonb := public._alert_viewer(g, st.staff_id);
  rd text := public._alert_reader(st.staff_id);
  a public.gym_alerts;
begin
  select x.* into a from public.gym_alerts x where x.alert_id = p_alert and x.gym_id = g and x.kind <> 'test_alert';
  if a.alert_id is null or not public._alert_visible(v, a) then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  -- 0179: "MettleUp opened your records" has nothing to finish, so opening it also takes it off this person's list.
  insert into public.gym_alert_reads(alert_id, reader, opened_at, removed_at)
    values (a.alert_id, rd, now(), case when a.kind = 'support_open' then now() end)
  on conflict (alert_id, reader) do update set opened_at = coalesce(gym_alert_reads.opened_at, now()),
    removed_at = coalesce(gym_alert_reads.removed_at, excluded.removed_at);
  return jsonb_build_object('ok', true, 'opened', true);
end $$;

-- ------------------------------------------------------------------ HQ opens the records: the owners are told
-- 0028's; added: the alert.
create or replace function public.hq_open_emergency(p_actor text, p_gym uuid, p_reason_kind text, p_reason text, p_minutes int)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a text := public._hq_actor(p_actor); x public.hq_grants;
begin
  perform public._hq_guard();
  if not exists (select 1 from public.gyms where gym_id = p_gym) then raise exception 'GONE'; end if;
  if p_reason_kind not in ('leak', 'legal', 'erase', 'locked_out', 'other') or p_minutes not in (15, 30, 60) then raise exception 'INVALID'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'NEED_REASON'; end if;
  update public.hq_grants set ended_early_at = now()
   where gym_id = p_gym and opened_by = 'hq' and ended_early_at is null and ends_at > now();
  insert into public.hq_grants(gym_id, opened_by, opened_by_name, reason_kind, reason, starts_at, ends_at)
    values (p_gym, 'hq', 'ForgeAI support', p_reason_kind, left(btrim(p_reason), 500), now(), now() + make_interval(mins => p_minutes))
    returning * into x;
  -- 0179: the owners are told at once, in every branch. Not through _alert, which hides a fault: if this row cannot be
  -- written, the records do not open.
  insert into public.gym_alerts(gym_id, kind, ref_id, tag, audience, urgent, line, route)
    select b.id, 'support_open', x.grant_id::text, 'support_open:' || x.grant_id || ':' || b.id, 'owner', true,
           'MettleUp opened the records of ' || (select left(btrim(g.name), 80) from public.gyms g where g.gym_id = p_gym)
             || ' for ' || p_minutes || ' minutes in an emergency, only to read them. '
             || case when b.id = p_gym then 'See why under MettleUp access.'
                     else 'Open that gym to see why, under MettleUp access.' end, '/feedback'
      from unnest(public._branch_ids(p_gym)) as b(id);
  perform public._hq_log(a, 'support_open', p_gym, left(btrim(p_reason), 500),
    jsonb_build_object('reasonKind', p_reason_kind, 'minutes', p_minutes, 'grantId', x.grant_id));
  return public._hq_grant_json(x);
end $$;

-- ------------------------------------------------------------------ the pop-up's own title
-- 0175's; changed: the title of this one kind.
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
       -- F482: a join waits 40 seconds for its number, and longer in a busy hour.
       and (x.tag not like 'joined:%'
            or (x.created_at <= now() - interval '40 seconds' and not public._alert_joined_hold(x.gym_id)))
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
        update public.gym_alerts set sent_at = now(), sent_how = 'none' where alert_id = a.alert_id;
        continue;
      end if;
      -- Every join of this gym that is ready now, locked, so a second run at the same time cannot take one of them.
      select coalesce(array_agg(y.alert_id order by y.created_at, y.alert_id)
                        filter (where public._alert_joined_wanted(y.al)), '{}'::uuid[])
        into ids
        from (select x.alert_id, x.created_at, x as al from public.gym_alerts x
               where x.gym_id = a.gym_id and x.tag like 'joined:%' and x.urgent and x.sent_at is null
                 and x.handled_at is null and x.created_at >= now() - interval '6 hours'
                 and x.created_at <= now() - interval '40 seconds'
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

-- ------------------------------------------------------------------ the nightly copy, without PINs and codes
-- 0169's; added: left_out.
create or replace function public._hq_backup_build()
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  t      record;
  cols   text;
  b64    text[];
  rows_j jsonb;
  names  text[]  := '{}';
  vals   jsonb[] := '{}';
  bnames text[]  := '{}';
  bvals  jsonb[] := '{}';
  users  jsonb;
  idents jsonb;
  -- 0179: The copy holds no PIN and no sign-in code. The key that proves a phone number is still in it, until its own
  -- change. Keep the order: the tests and scripts/backup read this list.
  left_out text[] := array['gym_signin_codes', 'gym_staff_pins'];
  drop_cols text[] := array['encrypted_password', 'confirmation_token', 'recovery_token', 'email_change_token_new',
    'email_change_token_current', 'reauthentication_token', 'phone_change_token'];
begin
  for t in
    select c.oid, c.relname as name
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
       and c.relname::text <> all(left_out)
     order by c.relname
  loop
    select array_agg(a.attname::text order by a.attnum) into b64
      from pg_attribute a
     where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and a.atttypid = 'bytea'::regtype;
    if b64 is null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t.name) into rows_j;
    else
      -- Each bytea column replaced by its base64 text (null stays null), as 0135.
      select string_agg(format('%L, replace(encode(x.%I, ''base64''), E''\n'', '''')', c, c), ', ') into cols from unnest(b64) c;
      execute format('select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(%s)), ''[]''::jsonb) from public.%I x', cols, t.name)
        into rows_j;
      bnames := array_append(bnames, t.name::text);
      bvals  := array_append(bvals, to_jsonb(b64));
    end if;
    -- 0169: kept in a list (no rewrite of the copy so far); joined once below.
    names := array_append(names, t.name::text);
    vals  := array_append(vals, rows_j);
  end loop;

  select coalesce(jsonb_agg(to_jsonb(u) - drop_cols), '[]'::jsonb) into users from auth.users u;
  select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) into idents from auth.identities i;

  return jsonb_build_object('format', 'mettleup-backup-2', 'takenAt', now(), 'leftOut', to_jsonb(left_out),
    'counts', (select coalesce(jsonb_object_agg(n, jsonb_array_length(v)), '{}'::jsonb) from unnest(names, vals) as u(n, v)),
    'b64', (select coalesce(jsonb_object_agg(n, v), '{}'::jsonb) from unnest(bnames, bvals) as u(n, v)),
    'authUsers', users, 'authIdentities', idents,
    'tables', (select coalesce(jsonb_object_agg(n, v), '{}'::jsonb) from unnest(names, vals) as u(n, v)));
end $$;

revoke all on function public.owner_alert_opened(text, uuid) from public;
grant execute on function public.owner_alert_opened(text, uuid) to anon, authenticated;
revoke all on function public.hq_open_emergency(text, uuid, text, text, int) from public, anon, authenticated;
grant execute on function public.hq_open_emergency(text, uuid, text, text, int) to service_role;
revoke all on function public.hq_panel_push_instant(int) from public, anon, authenticated;
grant execute on function public.hq_panel_push_instant(int) to service_role;
revoke all on function public._hq_backup_build() from public, anon, authenticated;

notify pgrst, 'reload schema';
