-- R-1182, the parts of openspec request-done-by-hand/verify.md that 0182_request_done_by_hand.sql does not check: the
-- 14 days in the desk's list, an offline sale and a restored backup while the close fails, and what the member hears
-- after "Yes, close the request" on a pause. Runs in CI after every migration (scripts/ci/db_checks.sh).
-- It ALWAYS ends in an error, so nothing is kept: "RESULT PASS (n checks)" or "RESULT FAIL: ...".
-- Made-up people and gyms only.

create or replace function pg_temp.t182p_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- One gym plan as the panel saves it (p_more overwrites or adds fields).
create or replace function pg_temp.t182p_sale(p_id text, p_member text, p_start date, p_end date, p_more jsonb default '{}'::jsonb) returns jsonb
  language sql as $$
  select jsonb_build_object('k', 'membership', 'id', p_id, 'd', jsonb_build_object(
    'memberId', p_member, 'planId', 'pl-gold', 'planName', 'Gold 3 months', 'priceP', 300000, 'joiningFeeP', 0, 'listPriceP', 300000,
    'startsOn', to_char(p_start, 'YYYY-MM-DD'), 'endsOn', to_char(p_end, 'YYYY-MM-DD'), 'cancelled', false,
    'notes', null, 'soldBy', null, 'createdAt', floor(extract(epoch from now()) * 1000)::bigint) || p_more)
$$;

-- Save rows as the panel does: 'ok' or the error.
create or replace function pg_temp.t182p_push(p_key text, p_gym uuid, p_rows jsonb) returns text
  language plpgsql as $$
declare v bigint;
begin
  select g.crm_version into v from public.gyms g where g.gym_id = p_gym;
  perform public.crm_push(p_key, v, p_rows);
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- A pending request of this list entry, asked at p_at, from an app member of its own.
create or replace function pg_temp.t182p_ask(p_gym uuid, p_roster text, p_at timestamptz, p_kind text default 'renew') returns uuid
  language plpgsql as $$
declare am uuid; rid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash)
    values (p_gym, 'Tester', public._hash_key('t182p-' || gen_random_uuid()::text)) returning member_id into am;
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, freeze_from, freeze_to, plan_id, plan_name, created_at)
    values (p_gym, am, p_roster, p_kind,
            case when p_kind = 'freeze' then p_at::date + 3 end, case when p_kind = 'freeze' then p_at::date + 9 end,
            case when p_kind = 'renew' then 'pl-gold' end, case when p_kind = 'renew' then 'Gold 3 months' end, p_at)
    returning request_id into rid;
  return rid;
end $$;

-- What the desk's list says of this request: 'status plan', or null when it is not in the list.
create or replace function pg_temp.t182p_listed(p_key text, p_id uuid) returns text
  language sql as $$
  select concat_ws(' ', x->>'status', x->>'membershipId') from jsonb_array_elements(public.owner_plan_requests(p_key)) x
   where x->>'id' = p_id::text
$$;

do $$
declare
  gid uuid; ko text := 't182p-owner-key';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  asked timestamptz := now() - interval '1 hour';
  fails text := ''; checks int := 0; q uuid; q2 uuid; how text; r jsonb; f1 date; f2 date;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T182P Gym', 'T182PA', 1) returning gym_id into gid;
  insert into public.gym_owner_keys(gym_id, key_hash) values (gid, public._hash_key(ko));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl-gold', '{"name":"Gold 3 months","durationUnit":"month","durationCount":3,"priceP":300000,"active":true,"sortOrder":1}', 1),
    (gid, 'member', 'm-old', '{"fullName":"Asha Verma","phone":"+919829018211"}', 1),
    (gid, 'member', 'm-off', '{"fullName":"Bina Shah","phone":"+919829018212"}', 1),
    (gid, 'member', 'm-back', '{"fullName":"Chetan Rao","phone":"+919829018213"}', 1),
    (gid, 'member', 'm-pause', '{"fullName":"Divya Nair","phone":"+919829018214"}', 1),
    (gid, 'enquiry', 'deskseries-1', '{"id":"deskseries-1","deskSeries":1,"deviceId":"dev-a","claimedAt":1}', 1);

  -- 1. A request of 90 days ago, its plan sold 80 days ago: closed by the clean-up, and in the desk's list for 14 days
  --    from the day of the change. now() stands still in here, so the answer's time is moved back instead.
  checks := checks + 1; fails := fails || pg_temp.t182p_is('1saved', pg_temp.t182p_push(ko, gid, jsonb_build_array(
    pg_temp.t182p_sale('ms-old', 'm-old', td - 80, td + 10,
      jsonb_build_object('createdAt', floor(extract(epoch from now() - interval '80 days') * 1000)::bigint)))), 'ok');
  q := pg_temp.t182p_ask(gid, 'm-old', now() - interval '90 days');
  perform public._plan_requests_clean_up();
  checks := checks + 1; fails := fails || pg_temp.t182p_is('1day0', pg_temp.t182p_listed(ko, q), 'approved ms-old');
  update public.gym_plan_requests set decided_at = decided_at - interval '13 days 23 hours' where request_id = q;
  checks := checks + 1; fails := fails || pg_temp.t182p_is('1day13', pg_temp.t182p_listed(ko, q), 'approved ms-old');
  update public.gym_plan_requests set decided_at = decided_at - interval '2 hours' where request_id = q;
  checks := checks + 1; fails := fails || pg_temp.t182p_is('1day14', pg_temp.t182p_listed(ko, q), null);

  -- 2. The close fails (a column is gone): a sale made offline 9 hours ago is saved with its printed receipt, and the
  --    rows of a backup are put back. Both requests wait.
  q := pg_temp.t182p_ask(gid, 'm-off', asked);
  q2 := pg_temp.t182p_ask(gid, 'm-back', asked);
  alter table public.gym_plan_requests rename column plan_name to plan_name_x;
  how := pg_temp.t182p_push(ko, gid, jsonb_build_array(
    pg_temp.t182p_sale('ms-off', 'm-off', td, td + 90,
      jsonb_build_object('createdAt', floor(extract(epoch from now() - interval '9 hours') * 1000)::bigint)),
    jsonb_build_object('k', 'payment', 'id', 'p-off', 'd', jsonb_build_object('memberId', 'm-off', 'membershipId', 'ms-off',
      'amountP', 200000, 'method', 'cash', 'paidOn', to_char(td, 'YYYY-MM-DD'), 'receiptNo', '2026-27/D1-0001',
      'voided', false, 'offline', true))));
  checks := checks + 1; fails := fails || pg_temp.t182p_is('2offline', how, 'ok');
  -- As scripts/backup/restore.mjs writes them: this session's triggers are paused, rows from the copy's own json.
  begin
    execute 'set local session_replication_role = replica';
    insert into public.crm_records select x.* from jsonb_populate_recordset(null::public.crm_records, (
      select jsonb_agg(to_jsonb(c) || jsonb_build_object('id', 'ms-back', 'data', c.data || '{"memberId":"m-back"}'::jsonb))
        from public.crm_records c where c.gym_id = gid and c.id = 'ms-off')) x;
    how := 'ok';
  exception when others then
    how := sqlerrm;
  end;
  execute 'set local session_replication_role = origin';
  checks := checks + 1; fails := fails || pg_temp.t182p_is('2restore', how, 'ok');
  -- The same row put back with the triggers on (a copy pasted by hand): the failed close does not stop it either.
  begin
    insert into public.crm_records(gym_id, kind, id, data, version)
      values (gid, 'membership', 'ms-back2', pg_temp.t182p_sale('ms-back2', 'm-back', td, td + 91)->'d', 1);
    how := 'ok';
  exception when others then
    how := sqlerrm;
  end;
  checks := checks + 1; fails := fails || pg_temp.t182p_is('2by-hand', how, 'ok');
  alter table public.gym_plan_requests rename column plan_name_x to plan_name;
  checks := checks + 1; fails := fails || pg_temp.t182p_is('2rows',
    (select string_agg(c.id, ' ' order by c.id) from public.crm_records c
      where c.gym_id = gid and c.id in ('ms-off', 'p-off', 'ms-back', 'ms-back2')), 'ms-back ms-back2 ms-off p-off');
  checks := checks + 1; fails := fails || pg_temp.t182p_is('2open',
    (select string_agg(x.status, ' ') from public.gym_plan_requests x where x.request_id in (q, q2)), 'pending pending');

  -- 3. "Yes, close the request" on a pause that was given by hand: the panel writes the mark (local.ts markPauseByHand)
  --    and answers. The last day does not change, and the member hears "paused", one time.
  perform pg_temp.t182p_push(ko, gid, jsonb_build_array(pg_temp.t182p_sale('ms-pause', 'm-pause', td - 20, td + 47)));
  q := pg_temp.t182p_ask(gid, 'm-pause', asked, 'freeze');
  select x.freeze_from, x.freeze_to into f1, f2 from public.gym_plan_requests x where x.request_id = q;
  checks := checks + 1; fails := fails || pg_temp.t182p_is('3mark', pg_temp.t182p_push(ko, gid, jsonb_build_array(
    pg_temp.t182p_sale('ms-pause', 'm-pause', td - 20, td + 47, jsonb_build_object('notes',
      '+7 days (Travel): 2026-11-16 -> 2026-11-23' || chr(10) || 'Pause given by hand (app #' || left(q::text, 8) || ')')))), 'ok');
  r := public.owner_decide_plan_request(ko, q, 'approved', 'ms-pause');
  checks := checks + 1; fails := fails || pg_temp.t182p_is('3answer', concat_ws(' ', r->>'status', r->>'endsOn'),
    'approved ' || to_char(td + 47, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t182p_is('3plan-end',
    (select c.data->>'endsOn' from public.crm_records c where c.gym_id = gid and c.id = 'ms-pause'), to_char(td + 47, 'YYYY-MM-DD'));
  -- A second desk gives the same answer: still one message.
  perform public.owner_decide_plan_request(ko, q, 'approved', 'ms-pause');
  checks := checks + 1; fails := fails || pg_temp.t182p_is('3line',
    (select string_agg(n.line, ' + ') from public.member_push_notes n where n.ref_id = q),
    'Approved: your plan is paused from ' || public._note_day(f1) || ' to ' || public._note_day(f2) || '.');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
