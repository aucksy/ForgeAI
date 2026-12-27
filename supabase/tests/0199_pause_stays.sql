-- A paused plan stays visible (0199, F403). Runs in CI after every migration (scripts/ci/db_checks.sh); can also be
-- pasted into the live SQL Editor. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  or  "RESULT FAIL: ..." (label:what came back).
-- Before 0199 it fails: the answer has no 'pause'. Made-up people and gyms only; every day is counted from today.

-- '' when got = want, else ' label:got'.
create or replace function pg_temp.t199_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- One person on the gym's list (Tess, list entry p_id) with a plan 'ms-<p_id>', and her app with the key 't199-<p_key>'.
create or replace function pg_temp.t199_member(p_gym uuid, p_id text, p_n int, p_key text) returns void
  language plpgsql as $$
declare
  ph text := '+9198290199' || lpad(p_n::text, 2, '0');
  td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'member', p_id, jsonb_build_object('fullName', 'Tess Rao', 'phone', ph), 1),
    (p_gym, 'membership', 'ms-' || p_id, jsonb_build_object('memberId', p_id, 'planId', 'pl-gold', 'planName', 'Gold 3 months',
       'startsOn', to_char(td - 30, 'YYYY-MM-DD'), 'endsOn', to_char(td + 60, 'YYYY-MM-DD'), 'cancelled', false), 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at)
    values (p_gym, 'Tess', ph, public._hash_key('t199-' || p_key), now());
end $$;

-- Her pause request from p_from to p_to days from today, already answered (or 'pending').
create or replace function pg_temp.t199_pause(p_gym uuid, p_id text, p_from int, p_to int, p_status text default 'approved')
  returns uuid language plpgsql as $$
declare
  td date := (now() at time zone 'Asia/Kolkata')::date;
  am uuid; rid uuid;
begin
  select m.member_id into am from public.gym_members m
    join public.crm_records c on c.gym_id = m.gym_id and c.kind = 'member' and c.id = p_id and c.data->>'phone' = m.checkin_phone
   where m.gym_id = p_gym;
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, freeze_from, freeze_to, status, decided_at, membership_id)
    values (p_gym, am, p_id, 'freeze', td + p_from, td + p_to, p_status,
            case when p_status = 'pending' then null else now() - interval '1 hour' end,
            case when p_status = 'approved' then 'ms-' || p_id end) returning request_id into rid;
  return rid;
end $$;

-- What her app reads: 'first..last' as days from today, 'none' (null), or 'no key' (before 0199).
create or replace function pg_temp.t199_reads(p_key text) returns text
  language plpgsql as $$
declare
  r jsonb := public.member_plan_requests('t199-' || p_key);
  td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if r->>'ok' is distinct from 'true' then return 'error ' || coalesce(r->>'error', '?'); end if;
  if not r ? 'pause' then return 'no key'; end if;
  if r->'pause' = 'null'::jsonb then return 'none'; end if;
  return ((r->'pause'->>'from')::date - td) || '..' || ((r->'pause'->>'to')::date - td);
end $$;

-- The answer of 0154, word for word: 'plans', 'requests' and 'day' must stay what app versions in the shops read.
create or replace function pg_temp.t199_before(p_key text)
  returns jsonb language plpgsql stable as $$
declare
  link jsonb := public._member_roster_link(p_key);
  g uuid;
  roster text;
begin
  if link ? 'error' then return link; end if;
  g := (link->>'gymId')::uuid;
  roster := link->>'rosterId';
  return jsonb_build_object(
    'ok', true,
    'day', to_char(public._ist_today(), 'YYYY-MM-DD'),
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', left(btrim(p.data->>'name'), 120),
               'durationUnit', p.data->>'durationUnit',
               'durationCount', case when p.data->>'durationCount' ~ '^[0-9]{1,4}$' then (p.data->>'durationCount')::int end,
               'priceP', case when p.data->>'priceP' ~ '^[0-9]{1,9}$' then (p.data->>'priceP')::bigint end)
             order by p.sort, p.data->>'name', p.id)
        -- 0154: sorted BEFORE the cut (0149 took any 40, then sorted them), and the shared ceiling of 100.
        from (select r.*, case when r.data->>'sortOrder' ~ '^-?[0-9]{1,6}$' then (r.data->>'sortOrder')::int else 0 end as sort
                from public.crm_records r
               where r.gym_id = g and r.kind = 'plan' and not r.deleted
                 and coalesce(r.data->>'active', 'true') <> 'false'
                 and coalesce(btrim(r.data->>'name'), '') <> ''
                 and coalesce(nullif(r.data->>'ptSessions', ''), '0') in ('0', 'null')
               order by sort, r.data->>'name', r.id
               limit 100) p), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(public._plan_request_json(r) order by r.created_at desc)
        from (select * from public.gym_plan_requests
               where gym_id = g and roster_id = roster
                 and (status = 'pending'
                      or (seen_at is null and decided_at > now() - interval '30 days'))
               order by created_at desc limit 10) r), '[]'::jsonb));
end $$;

do $$
declare
  gid uuid; gb uuid; q uuid; am uuid; fn regprocedure; r jsonb; k text;
  fails text := ''; checks int := 0;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T199 Gym', 'T199GA', 1) returning gym_id into gid;
  insert into public.gyms(name, join_code, crm_version) values ('T199 Other', 'T199GB', 1) returning gym_id into gb;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl-gold', '{"name":"Gold 3 months","durationUnit":"month","durationCount":3,"priceP":300000,"active":true,"sortOrder":1}', 1),
    (gid, 'plan', 'pl-silver', '{"name":"Silver 1 month","durationUnit":"month","durationCount":1,"priceP":100000,"active":true,"sortOrder":2}', 1);

  -- 1. A pause that runs. Before it, the same member has none.
  perform pg_temp.t199_member(gid, 'm-run', 1, 'run');
  checks := checks + 1; fails := fails || pg_temp.t199_is('1before', pg_temp.t199_reads('run'), 'none');
  q := pg_temp.t199_pause(gid, 'm-run', -2, 4);
  checks := checks + 1; fails := fails || pg_temp.t199_is('1runs', pg_temp.t199_reads('run'), '-2..4');
  -- 2. "Got it" was tapped: the one-time message is gone from the list, the pause is still there (also for a second phone,
  --    which reads the same answer).
  checks := checks + 1; fails := fails || pg_temp.t199_is('2told',
    jsonb_array_length(public.member_plan_requests('t199-run')->'requests')::text, '1');
  perform public.member_saw_plan_requests('t199-run', array[q]);
  checks := checks + 1; fails := fails || pg_temp.t199_is('2seen',
    (select (x.seen_at is not null)::text from public.gym_plan_requests x where x.request_id = q), 'true');
  checks := checks + 1; fails := fails || pg_temp.t199_is('2gone',
    jsonb_array_length(public.member_plan_requests('t199-run')->'requests')::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t199_is('2stays', pg_temp.t199_reads('run'), '-2..4');

  -- 3. It starts later. 4. Its last day is today. 5. Its last day was yesterday.
  perform pg_temp.t199_member(gid, 'm-later', 2, 'later');
  perform pg_temp.t199_pause(gid, 'm-later', 3, 9);
  checks := checks + 1; fails := fails || pg_temp.t199_is('3later', pg_temp.t199_reads('later'), '3..9');
  perform pg_temp.t199_member(gid, 'm-today', 3, 'today');
  perform pg_temp.t199_pause(gid, 'm-today', -5, 0);
  checks := checks + 1; fails := fails || pg_temp.t199_is('4today', pg_temp.t199_reads('today'), '-5..0');
  perform pg_temp.t199_member(gid, 'm-over', 4, 'over');
  perform pg_temp.t199_pause(gid, 'm-over', -6, -1);
  checks := checks + 1; fails := fails || pg_temp.t199_is('5over', pg_temp.t199_reads('over'), 'none');

  -- 6. Declined. 7. Still waiting.
  perform pg_temp.t199_member(gid, 'm-no', 5, 'no');
  perform pg_temp.t199_pause(gid, 'm-no', -2, 4, 'declined');
  checks := checks + 1; fails := fails || pg_temp.t199_is('6declined', pg_temp.t199_reads('no'), 'none');
  perform pg_temp.t199_member(gid, 'm-waits', 6, 'waits');
  perform pg_temp.t199_pause(gid, 'm-waits', 1, 7, 'pending');
  checks := checks + 1; fails := fails || pg_temp.t199_is('7waits', pg_temp.t199_reads('waits'), 'none');

  -- 8. The paused plan is cancelled. 9. It is removed. Each was a pause a moment before.
  perform pg_temp.t199_member(gid, 'm-cancel', 7, 'cancel');
  perform pg_temp.t199_pause(gid, 'm-cancel', -2, 4);
  checks := checks + 1; fails := fails || pg_temp.t199_is('8before', pg_temp.t199_reads('cancel'), '-2..4');
  update public.crm_records set data = data || '{"cancelled":true}' where gym_id = gid and kind = 'membership' and id = 'ms-m-cancel';
  checks := checks + 1; fails := fails || pg_temp.t199_is('8cancelled', pg_temp.t199_reads('cancel'), 'none');
  perform pg_temp.t199_member(gid, 'm-removed', 8, 'removed');
  perform pg_temp.t199_pause(gid, 'm-removed', -2, 4);
  checks := checks + 1; fails := fails || pg_temp.t199_is('9before', pg_temp.t199_reads('removed'), '-2..4');
  update public.crm_records set deleted = true where gym_id = gid and kind = 'membership' and id = 'ms-m-removed';
  checks := checks + 1; fails := fails || pg_temp.t199_is('9removed', pg_temp.t199_reads('removed'), 'none');

  -- 10. Two pauses, the later one asked first: the first to start.
  perform pg_temp.t199_member(gid, 'm-two', 9, 'two');
  perform pg_temp.t199_pause(gid, 'm-two', 20, 26);
  perform pg_temp.t199_pause(gid, 'm-two', 2, 4);
  checks := checks + 1; fails := fails || pg_temp.t199_is('10two', pg_temp.t199_reads('two'), '2..4');

  -- 11. The same list entry and the same plan id in another gym: no pause there.
  perform pg_temp.t199_member(gb, 'm-run', 1, 'other');
  checks := checks + 1; fails := fails || pg_temp.t199_is('11other', pg_temp.t199_reads('other'), 'none');

  -- 12. An approved renewal is no pause.
  perform pg_temp.t199_member(gid, 'm-renew', 10, 'renew');
  select m.member_id into am from public.gym_members m where m.key_hash = public._hash_key('t199-renew');
  insert into public.gym_plan_requests(gym_id, app_member, roster_id, kind, plan_id, plan_name, status, decided_at, membership_id)
    values (gid, am, 'm-renew', 'renew', 'pl-gold', 'Gold 3 months', 'approved', now(), 'ms-m-renew');
  checks := checks + 1; fails := fails || pg_temp.t199_is('12renew', pg_temp.t199_reads('renew'), 'none');

  -- 13. Nobody outside can call the helper; the app can call the list as before.
  fn := to_regprocedure('public._plan_pause(uuid, text)');
  checks := checks + 1; fails := fails || pg_temp.t199_is('13anon',
    case when fn is null then 'missing' else has_function_privilege('anon', fn, 'execute')::text end, 'false');
  checks := checks + 1; fails := fails || pg_temp.t199_is('13signed-in',
    case when fn is null then 'missing' else has_function_privilege('authenticated', fn, 'execute')::text end, 'false');
  checks := checks + 1; fails := fails || pg_temp.t199_is('13list',
    has_function_privilege('anon', 'public.member_plan_requests(text)', 'execute')::text, 'true');

  -- 14. Everything else is the answer of 0154: a waiting pause, an approved renewal, a paused member and a gym with no plans.
  foreach k in array array['run', 'waits', 'renew', 'other'] loop
    r := public.member_plan_requests('t199-' || k) - 'pause';
    checks := checks + 1; fails := fails || pg_temp.t199_is('14same-' || k, (r = pg_temp.t199_before('t199-' || k))::text, 'true');
  end loop;
  r := public.member_plan_requests('t199-waits');
  checks := checks + 1; fails := fails || pg_temp.t199_is('14plans',
    (select string_agg(x->>'id', ',') from jsonb_array_elements(r->'plans') x), 'pl-gold,pl-silver');
  checks := checks + 1; fails := fails || pg_temp.t199_is('14asked', r->'requests'->0->>'status', 'pending');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
