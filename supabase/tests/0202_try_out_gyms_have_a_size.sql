-- 0202: a try-out gym has a size. It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks, ...)" or "RESULT FAIL: ..." with the checks that failed (label:what came back).
-- TWO SIZES:
--   light (default, also for the live SQL Editor): part 0, 1, 2 and 3. It writes under 1 MB and locks only rows of its own
--     made-up gyms, so no other gym waits. It fills no gym: made-up counts stand in for a full one.
--   big: all parts. It writes about 110 MB, so ONLY on the throw-away database of the private run:
--     PGOPTIONS='-c room.big=on' psql ... -f this file      (the same setting works for scripts/ci/db_checks.sh)
-- Without 0202 it ends after part 0 with RESULT FAIL and these names: 0starts, 0ticket, 0total, 0options.
-- Run 0202 two times before this test (part 3 looks at what a second run could double).
-- Every name, number and address here is a fake test value (198.51.100.x, 203.0.113.x and 98201020xx).

create or replace function pg_temp.t202_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- From now on the caller has this address; null = a call that did not come over the internet.
create or replace function pg_temp.t202_from(p_ip text) returns void language plpgsql as $$
begin
  perform set_config('request.headers', case when p_ip is null then '' else json_build_object('cf-connecting-ip', p_ip)::text end, true);
end $$;

-- One statement that gives one text: that text, or the error (nothing kept on an error).
create or replace function pg_temp.t202_one(q text) returns text language plpgsql as $$
declare v text;
begin
  execute q into v;
  return coalesce(v, 'null');
exception when others then
  return sqlerrm;
end $$;

-- A save at the desk on the gym's present version: 'ok', or the error.
create or replace function pg_temp.t202_push(p_key text, p_rows jsonb) returns text language plpgsql as $$
declare v bigint;
begin
  select crm_version into v from public.gyms where gym_id = public._owner_gym(p_key);
  perform public.crm_push(p_key, v, p_rows);
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- Expenses that count for exactly p_total bytes (each one: its text + 200).
create or replace function pg_temp.t202_rows(p_tag text, p_total bigint) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('k', 'expense', 'id', p_tag || '-' || i, 'd', jsonb_build_object('name', repeat('x',
           (p_total / n + case when i = 1 then p_total % n else 0 end - 212)::int))))
    from (select ceil(p_total / 18000.0)::bigint as n) s, generate_series(1, s.n) i
$$;

-- Fill the desk side of a gym with rows that do not pack, until it holds at least p_to bytes (at most about 0.4 MB more).
create or replace function pg_temp.t202_fill(p_gym uuid, p_to bigint) returns bigint language plpgsql as $$
declare u bigint;
begin
  loop
    u := public._try_out_used(p_gym, 'desk');
    if u >= p_to then return u; end if;
    insert into public.crm_records(gym_id, kind, id, data, version)
      select p_gym, 'expense', 'fill-' || gen_random_uuid(), jsonb_build_object('name',
               (select string_agg(md5(u || '/' || g || '/' || i), '') from generate_series(1, 560) i)), 1
        from generate_series(1, greatest(1, least(400, (p_to - u) / 18500))::int) g;
  end loop;
end $$;

-- A gym with an owner key 't202-key-<tag>' and one member, plan and membership. p_kind: demo (nobody on the staff list),
-- new (an owner on the list), real (HQ marked it), verified (its number was verified).
create or replace function pg_temp.t202_gym(p_tag text, p_kind text, p_phone text) returns uuid language plpgsql as $$
declare g uuid; st uuid;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T202 ' || p_tag, 'T2' || p_tag, 1) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t202-key-' || p_tag));
  if p_kind <> 'demo' then
    insert into public.gym_staff(gym_id, name, phone, role) values (g, 'Owner ' || p_tag, p_phone, 'owner') returning staff_id into st;
    insert into public.gym_staff_pins(staff_id, pin_hash) values (st, extensions.crypt('730611', extensions.gen_salt('bf', 4)));
  end if;
  if p_kind = 'real' then
    perform set_config('forgeai.hq', 'on', true);
    update public.gyms set status = 'active', status_at = now() where gym_id = g;
    perform set_config('forgeai.hq', 'off', true);
  end if;
  if p_kind = 'verified' then insert into public.trial_phones(phone, gym_id) values (p_phone, g); end if;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'm1', '{"fullName":"Asha Verma","phone":"+919820102990","archived":false,"createdAt":1}', 1),
    (g, 'plan', 'p1', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":100000000,"joiningFeeP":0}', 1),
    (g, 'membership', 'ms1', '{"memberId":"m1","planId":"p1","startsOn":"2020-01-01","endsOn":"2099-01-01","priceP":100000000,"joiningFeeP":0,"cancelled":false}', 1);
  insert into public.gym_members(gym_id, name, checkin_phone, phone_checked_at, key_hash)
    values (g, 'Asha', '+919820102990', now(), public._hash_key('t202-app-' || p_tag));
  return g;
end $$;

-- A normal day at the desk and in the app. Every word must be 'ok'.
create or replace function pg_temp.t202_day(p_tag text, p_no int, p_phone text) returns text language plpgsql as $$
declare k text := 't202-key-' || p_tag; td text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'); s text; m jsonb;
begin
  s := 'receipt ' || pg_temp.t202_push(k, jsonb_build_array(jsonb_build_object('k', 'payment', 'id', 'pay-' || p_no, 'd', jsonb_build_object(
         'memberId', 'm1', 'membershipId', 'ms1', 'amountP', 10000, 'method', 'cash', 'paidOn', td, 'receiptNo', '2026-27/' || (1000 + p_no), 'voided', false))));
  s := s || ', check-in ' || pg_temp.t202_push(k, jsonb_build_array(jsonb_build_object('k', 'visit', 'id', 'v-' || p_no, 'd',
         jsonb_build_object('memberId', 'm1', 'visitedOn', td, 'checkedInAt', 1, 'source', 'desk'))));
  s := s || ', edit ' || pg_temp.t202_push(k, jsonb_build_array(jsonb_build_object('k', 'member', 'id', 'm1', 'd',
         (select data from public.crm_records where gym_id = public._owner_gym(k) and kind = 'member' and id = 'm1') || jsonb_build_object('note', repeat('n', 100 + p_no)))));
  s := s || ', delete ' || pg_temp.t202_push(k, jsonb_build_array(jsonb_build_object('k', 'visit', 'id', 'v-' || p_no, 'x', true)));
  m := public.member_join('T2' || p_tag, 'New Person');
  s := s || ', join ' || case when m->>'memberKey' is not null then 'ok' else coalesce(m::text, 'null') end;
  s := s || ', open ' || case when (public.member_me(m->>'memberKey'))::text is not null then 'ok' else 'null' end;
  if p_phone is null then
    s := s || ', sign-in ' || case when public.owner_gym(k)->>'gymId' is not null then 'ok' else 'null' end;
  else
    m := public.staff_sign_in(p_phone, '730611', 't202');
    s := s || ', sign-in ' || case when m->>'error' is null then 'ok' else m->>'error' end;
  end if;
  return s;
end $$;

-- The app's own check-in, without the time. Good = exactly t202_in_want.
create or replace function pg_temp.t202_in(p_tag text) returns text language sql as $$
  select (public.member_check_in('t202-app-' || p_tag, 'T2' || p_tag) - 'checkedInAt')::text
$$;
create or replace function pg_temp.t202_in_want(p_tag text) returns text language sql as $$
  select jsonb_build_object('ok', true, 'alreadyIn', false, 'gymName', 'T202 ' || p_tag, 'memberName', 'Asha',
    'day', to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'), 'planOk', true)::text
$$;

create or replace function pg_temp.t202_upload(p_name text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  insert into storage.objects(bucket_id, name) values ('gym-logos', p_name);
  reset role;
  return 'ok';
exception when others then
  reset role;
  return case when sqlerrm like '%row-level security%' then 'refused' else sqlerrm end;
end $$;

do $$
declare
  fails text := ''; checks int := 0; r jsonb; t text; i int; u bigint; room bigint; n bigint; a text; b text; f record;
  gd uuid; ge uuid; gn uuid; gr uuid; gv uuid; g uuid; rq uuid; other_before text;
  full_code constant text := 'GYM_FULL TOO_MANY PLAN_BASIC';
  day_ok constant text := 'receipt ok, check-in ok, edit ok, delete ok, join ok, open ok, sign-in ok';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  good jsonb; year_small jsonb; year_big jsonb; diet jsonb; prod jsonb; jpg text;
begin
  -- ---------------------------------------------------------------- 0. through the app's own calls only (red without 0202)
  perform pg_temp.t202_from('198.51.100.1');
  for i in 1..30 loop r := public.demo_start_gym('T202 start'); end loop;
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('0starts', pg_temp.t202_one($q$select public.demo_start_gym('T202 start')->>'name'$q$), 'BUSY');

  gd := pg_temp.t202_gym('DA', 'demo', null);
  -- Its own ticket by hand: owner_photo_ticket also clears old tickets of other gyms, which would make them wait here.
  t := public._new_key();
  insert into public.photo_tickets(ticket, gym_id, expires_at) values (t, gd, now() + interval '15 minutes');
  checks := checks + 2;
  fails := fails || pg_temp.t202_is('0ticket first', pg_temp.t202_upload(t || '/a.png'), 'ok');
  fails := fails || pg_temp.t202_is('0ticket', pg_temp.t202_upload(t || '/b.png'), 'refused');

  -- Before 0202 this save goes in: 5.1 MB of one letter, which packs to about 0.1 MB, and is rolled back at the end.
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('0total', pg_temp.t202_push('t202-key-DA', pg_temp.t202_rows('zero', 5100000)), full_code);

  prod := jsonb_build_object('name', 'T202 Shake', 'priceP', 10000, 'optionName', 'Taste');
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('0options', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-DA',
    prod || jsonb_build_object('options', jsonb_build_array(jsonb_build_object('id', 'a', 'label', repeat('b', 8000), 'stock', 1))))), 'BAD_OPTIONS');

  if to_regprocedure('public._try_out(uuid)') is null then raise exception 'RESULT FAIL (0202 is not here):%', fails; end if;

  -- ---------------------------------------------------------------- 1. who has a limit
  perform pg_temp.t202_from('198.51.100.2');
  gn := pg_temp.t202_gym('NA', 'new', '9820102001');
  gr := pg_temp.t202_gym('RA', 'real', '9820102002');
  gv := pg_temp.t202_gym('VA', 'verified', '9820102003');
  checks := checks + 9;
  fails := fails || pg_temp.t202_is('1demo', public._try_out(gd), 'demo');
  fails := fails || pg_temp.t202_is('1new', public._try_out(gn), 'new');
  fails := fails || pg_temp.t202_is('1marked by HQ', public._try_out(gr), null);
  fails := fails || pg_temp.t202_is('1verified', public._try_out(gv), null);
  fails := fails || pg_temp.t202_is('1no such gym', public._try_out(gen_random_uuid()), null);
  g := pg_temp.t202_gym('PA', 'new', '9820102004');
  perform set_config('forgeai.hq', 'on', true);  -- 0030: only HQ sets a plan
  update public.gyms set plan = 'pro', billing = 'monthly', paid_until = now() + interval '30 days' where gym_id = g;
  fails := fails || pg_temp.t202_is('1paid', public._try_out(g), null);
  update public.gyms set paid_until = now() - interval '300 days' where gym_id = g;
  perform set_config('forgeai.hq', 'off', true);
  fails := fails || pg_temp.t202_is('1paid long ago', public._try_out(g), null);
  g := pg_temp.t202_gym('TA', 'demo', null);
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set is_test = true where gym_id = g;
  perform set_config('mettleup.gym_mark', 'off', true);
  fails := fails || pg_temp.t202_is('1test run', public._try_out(g), null);
  -- A second branch of a verified gym is known too.
  g := pg_temp.t202_gym('GA', 'new', '9820102005');
  insert into public.gym_groups(name) values ('T202 Group') returning group_id into ge;
  update public.gyms set group_id = ge where gym_id in (g, gv);
  fails := fails || pg_temp.t202_is('1branch', public._try_out(g), null);
  update public.gyms set group_id = null where gym_id in (g, gv);

  -- ---------------------------------------------------------------- 2. a full gym, with made-up counts and no big data
  -- The address has added its 60 MB and the gym has used its small saves. The same doors, the same answers as a truly full gym.
  perform pg_temp.t202_from('198.51.100.62');
  perform pg_temp.t202_gym('EA', 'demo', null);
  g := pg_temp.t202_gym('EB', 'new', '9820102006');
  checks := checks + 4;
  fails := fails || pg_temp.t202_is('2demo app check-in', pg_temp.t202_in('EA'), pg_temp.t202_in_want('EA'));
  fails := fails || pg_temp.t202_is('2new app check-in', pg_temp.t202_in('EB'), pg_temp.t202_in_want('EB'));
  fails := fails || pg_temp.t202_is('2demo day', pg_temp.t202_day('EA', 11, null), day_ok);
  fails := fails || pg_temp.t202_is('2new day', pg_temp.t202_day('EB', 12, '9820102006'), day_ok);
  perform pg_temp.t202_from('198.51.100.61');
  perform public._try_out_add('bytes', '198.51.100.61', 60000000);
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('2full day', pg_temp.t202_day('EB', 13, '9820102006'), day_ok);
  perform public._try_out_add('small', 'gym:' || g::text, 1000000);
  prod := prod || jsonb_build_object('options', '[]'::jsonb);
  diet := '{"title":"T202 Diet","meals":[{"name":"Breakfast","time":"8:00 am","items":["2 besan chilla"]}],"assign":{"memberIds":["m1"],"planIds":[]}}';
  jpg := encode('\xffd8ff0102'::bytea, 'base64');
  checks := checks + 9;
  fails := fails || pg_temp.t202_is('2desk save', pg_temp.t202_push('t202-key-EB', pg_temp.t202_rows('light', 1000)), full_code);
  fails := fails || pg_temp.t202_is('2delete', pg_temp.t202_push('t202-key-EB', '[{"k":"visit","id":"v-12","x":true}]'), 'ok');
  fails := fails || pg_temp.t202_is('2product', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-EB', prod)), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('2diet plan', pg_temp.t202_one(format('select public.owner_save_diet_plan(%L, %L::jsonb)->>%L', 't202-key-EB', diet, 'title')), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('2member photo', pg_temp.t202_one(format('select public.owner_save_member_photo(%L, %L, %L)->>%L', 't202-key-EB', 'm1', jpg, 'memberId')), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('2real save', pg_temp.t202_push('t202-key-RA', pg_temp.t202_rows('light', 1000)), 'ok');
  fails := fails || pg_temp.t202_is('2real product', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-RA', prod)), 'T202 Shake');
  fails := fails || pg_temp.t202_is('2real photo', pg_temp.t202_one(format('select public.owner_save_member_photo(%L, %L, %L)->>%L', 't202-key-RA', 'm1', jpg, 'memberId')), 'm1');
  perform pg_temp.t202_from('198.51.100.62');
  fails := fails || pg_temp.t202_is('2other address', pg_temp.t202_push('t202-key-EB', pg_temp.t202_rows('light', 1000)), 'ok');

  -- ---------------------------------------------------------------- 3. doors for the app roles, and a second run of the file
  select string_agg(p.proname, ',') into a from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_try\_out%'
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  checks := checks + 7;
  fails := fails || pg_temp.t202_is('3inner', a, null);
  fails := fails || pg_temp.t202_is('3how many', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_try\_out%')::text, '19');
  fails := fails || pg_temp.t202_is('3table', (has_table_privilege('anon', 'public.try_out_counts', 'select, insert, update, delete')
    or has_table_privilege('authenticated', 'public.try_out_counts', 'select, insert, update, delete'))::text, 'false');
  fails := fails || pg_temp.t202_is('3rls', (select relrowsecurity from pg_class where oid = 'public.try_out_counts'::regclass)::text, 'true');
  fails := fails || pg_temp.t202_is('3rule', (select kind || ' ' || age_column || ' ' || keep_days from public.keep_rules where table_name = 'try_out_counts'), 'age slot 1');
  -- The doors that were open stay open, one form of each.
  select string_agg(x || ' ' || (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x
             and has_function_privilege('anon', p.oid, 'execute') and p.prosecdef), ',' order by x) into a
    from unnest(array['crm_push', 'demo_start_gym', 'owner_go_online', 'owner_photo_ticket', '_photo_ticket_ok', 'owner_gym_page_photo_slot', 'owner_save_member_photo',
      'owner_save_diet_plan', 'member_trainer_share', 'member_trainer_share2', 'member_trainer_share3', 'member_mate_share', 'member_attach_report']) x;
  fails := fails || pg_temp.t202_is('3open doors', (a ~ '^([a-z0-9_]+ 1,){12}[a-z0-9_]+ 1$')::text, 'true');
  fails := fails || pg_temp.t202_is('3products', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'owner_save_product')::text, '2');

  if coalesce(current_setting('room.big', true), '') <> 'on' then
    if fails = '' then raise exception 'RESULT PASS (% checks, light part)', checks; end if;
    raise exception 'RESULT FAIL:%', fails;
  end if;

  -- ================================================================ BIG: only on a throw-away database
  -- ---------------------------------------------------------------- 4. the size of a demo and of a new gym
  perform pg_temp.t202_fill(gr, 200000);
  select md5(string_agg(md5(x::text), ',' order by x.kind, x.id)) into other_before from public.crm_records x where x.gym_id = gr;
  for f in select * from (values ('demo', gd, 'DA', null::text, 5000000::bigint), ('new', gn, 'NA', '9820102001', 30000000)) v(k, gym, tag, phone, total) loop
    perform pg_temp.t202_from(case f.k when 'demo' then '198.51.100.11' else '198.51.100.12' end);
    u := pg_temp.t202_fill(f.gym, f.total - 1300000);
    room := f.total - public._try_out_used(f.gym, 'desk');
    checks := checks + 8;
    fails := fails || pg_temp.t202_is('4' || f.k || ' room', (room between 200000 and 1400000)::text, 'true');
    fails := fails || pg_temp.t202_is('4' || f.k || ' one byte over', pg_temp.t202_push('t202-key-' || f.tag, pg_temp.t202_rows('two', room + 1)), full_code);
    fails := fails || pg_temp.t202_is('4' || f.k || ' nothing kept', (select count(*) from public.crm_records where gym_id = f.gym and id like 'two-%')::text, '0');
    fails := fails || pg_temp.t202_is('4' || f.k || ' just fits', pg_temp.t202_push('t202-key-' || f.tag, pg_temp.t202_rows('two', room)), 'ok');
    -- Full, and far over.
    perform pg_temp.t202_fill(f.gym, f.total + 100000);
    fails := fails || pg_temp.t202_is('4' || f.k || ' full', pg_temp.t202_push('t202-key-' || f.tag, pg_temp.t202_rows('three', 100001)), full_code);
    fails := fails || pg_temp.t202_is('4' || f.k || ' the same again', pg_temp.t202_push('t202-key-' || f.tag, pg_temp.t202_rows('two', room)), 'ok');
    fails := fails || pg_temp.t202_is('4' || f.k || ' a normal day', pg_temp.t202_day(f.tag, 1, f.phone), day_ok);
    -- A big delete goes through: 300 mistyped expenses.
    fails := fails || pg_temp.t202_is('4' || f.k || ' big delete', pg_temp.t202_push('t202-key-' || f.tag,
      (select jsonb_agg(jsonb_build_object('k', 'expense', 'id', x.id, 'x', true)) from (select id from public.crm_records
         where gym_id = f.gym and kind = 'expense' order by id limit 300) x)), 'ok');
  end loop;

  -- The app's own check-in gives the good answer in a full gym too.
  checks := checks + 2;
  fails := fails || pg_temp.t202_is('4demo app check-in', pg_temp.t202_in('DA'), pg_temp.t202_in_want('DA'));
  fails := fails || pg_temp.t202_is('4new app check-in', pg_temp.t202_in('NA'), pg_temp.t202_in_want('NA'));

  -- The small saves of a full gym: 1,000,000 bytes in 24 hours, not more.
  delete from public.try_out_counts where what = 'small';
  perform public._try_out_add('small', 'gym:' || gn::text, 1000000 - 50000);
  checks := checks + 3;
  fails := fails || pg_temp.t202_is('4small over', pg_temp.t202_push('t202-key-NA', pg_temp.t202_rows('small', 50001)), full_code);
  fails := fails || pg_temp.t202_is('4small fits', pg_temp.t202_push('t202-key-NA', pg_temp.t202_rows('small', 50000)), 'ok');
  fails := fails || pg_temp.t202_is('4small counted', public._try_out_sum('small', 'gym:' || gn::text, 24)::text, '1000000');
  delete from public.try_out_counts where what = 'small';

  -- Edits may not make a full gym bigger in bulk: small rows that grow to big ones.
  perform pg_temp.t202_from('198.51.100.13');
  ge := pg_temp.t202_gym('UA', 'demo', null);
  t := pg_temp.t202_push('t202-key-UA', (select jsonb_agg(jsonb_build_object('k', 'expense', 'id', 'grow-' || x, 'd', '{"name":"a"}'::jsonb)) from generate_series(1, 300) x));
  perform pg_temp.t202_fill(ge, 4000000);
  checks := checks + 2;
  fails := fails || pg_temp.t202_is('4edit small', t, 'ok');
  fails := fails || pg_temp.t202_is('4edit bulk', pg_temp.t202_push('t202-key-UA',
    (select jsonb_agg(jsonb_build_object('k', 'expense', 'id', 'grow-' || x, 'd', jsonb_build_object('name', repeat('g', 15000)))) from generate_series(1, 300) x)), full_code);

  -- A verified number: the limit is gone at once. (The full new gym from above.)
  insert into public.trial_phones(phone, gym_id) values ('9820102001', gn);
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('4verified now', pg_temp.t202_push('t202-key-NA', pg_temp.t202_rows('four', 3000000)), 'ok');
  delete from public.trial_phones where gym_id = gn;

  -- A real gym over every number: nothing is refused and nothing is counted.
  perform pg_temp.t202_from('198.51.100.14');
  perform public._try_out_add('bytes', '198.51.100.14', 900000000);
  perform public._try_out_add('written', '198.51.100.14', 900000000);
  g := pg_temp.t202_gym('RB', 'real', '9820102007');
  perform pg_temp.t202_fill(g, 31000000);
  select sum(c.n) into n from public.try_out_counts c;
  checks := checks + 3;
  fails := fails || pg_temp.t202_is('4real big', pg_temp.t202_push('t202-key-RB', pg_temp.t202_rows('big', 6000000)), 'ok');
  fails := fails || pg_temp.t202_is('4real day', pg_temp.t202_day('RB', 2, '9820102007'), day_ok);
  fails := fails || pg_temp.t202_is('4real not counted', (select sum(c.n) from public.try_out_counts c)::text, n::text);

  -- ---------------------------------------------------------------- 5. one address
  perform pg_temp.t202_from('198.51.100.15');
  g := pg_temp.t202_gym('AA', 'new', '9820102008');
  perform public._try_out_add('bytes', '198.51.100.15', 60000000 - 200000);
  checks := checks + 6;
  fails := fails || pg_temp.t202_is('5bytes over', pg_temp.t202_push('t202-key-AA', pg_temp.t202_rows('b', 200001)), full_code);
  fails := fails || pg_temp.t202_is('5bytes fits', pg_temp.t202_push('t202-key-AA', pg_temp.t202_rows('b', 200000)), 'ok');
  fails := fails || pg_temp.t202_is('5receipt still', pg_temp.t202_day('AA', 3, '9820102008'), day_ok);
  perform pg_temp.t202_from('198.51.100.16');
  fails := fails || pg_temp.t202_is('5other address', pg_temp.t202_push('t202-key-AA', pg_temp.t202_rows('c', 200001)), 'ok');
  perform public._try_out_add('written', '198.51.100.16', 150000000 - 200001 - 150000);
  fails := fails || pg_temp.t202_is('5sent over', pg_temp.t202_push('t202-key-AA', pg_temp.t202_rows('c', 150001)), full_code);
  fails := fails || pg_temp.t202_is('5sent fits', pg_temp.t202_push('t202-key-AA', pg_temp.t202_rows('c', 150000)), 'ok');
  -- No address: the gym counts for itself.
  perform pg_temp.t202_from(null);
  checks := checks + 2;
  fails := fails || pg_temp.t202_is('5no address', pg_temp.t202_push('t202-key-AA', pg_temp.t202_rows('d', 120000)), 'ok');
  fails := fails || pg_temp.t202_is('5counts for itself', public._try_out_sum('bytes', 'gym:' || g::text, 24)::text, '120000');

  -- ---------------------------------------------------------------- 6. demo starts: 30 an hour, 100 a day, two addresses apart
  perform pg_temp.t202_from('198.51.100.21');
  checks := checks + 5;
  fails := fails || pg_temp.t202_is('6other address', pg_temp.t202_one($q$select public.demo_start_gym('T202 two')->>'name'$q$), 'T202 two');
  insert into public.try_out_counts(what, who, slot, n) values ('demo_start', '198.51.100.21', date_trunc('hour', now()) - interval '5 hours', 98);
  fails := fails || pg_temp.t202_is('6the 100th', pg_temp.t202_one($q$select public.demo_start_gym('T202 two')->>'name'$q$), 'T202 two');
  fails := fails || pg_temp.t202_is('6the 101st', pg_temp.t202_one($q$select public.demo_start_gym('T202 two')->>'name'$q$), 'BUSY');
  update public.try_out_counts c set slot = c.slot - interval '20 hours' where c.what = 'demo_start' and c.who = '198.51.100.21' and c.n = 98;
  fails := fails || pg_temp.t202_is('6next day', pg_temp.t202_one($q$select public.demo_start_gym('T202 two')->>'name'$q$), 'T202 two');
  -- Our server without a signature: one address for all its visitors, with 4 times the room.
  perform pg_temp.t202_from('2a06:98c0:3600::103');
  perform public._try_out_add('demo_start', public._caller_ip(), 119);
  a := pg_temp.t202_one($q$select public.demo_start_gym('T202 three')->>'name'$q$);
  fails := fails || pg_temp.t202_is('6unsigned', a || '/' || pg_temp.t202_one($q$select public.demo_start_gym('T202 three')->>'name'$q$), 'T202 three/BUSY');

  -- ---------------------------------------------------------------- 7. Go online: 5 an hour, a retry is free, the upload goes through
  perform pg_temp.t202_from('198.51.100.31');
  for i in 1..6 loop perform pg_temp.t202_gym('O' || i, 'demo', null); end loop;
  a := '';
  for i in 1..6 loop
    a := a || pg_temp.t202_one(format('select (public.owner_go_online(%L, %L, %L) is not null)::text', 't202-key-O' || i, 'Owner', '982010210' || i)) || ' ';
  end loop;
  checks := checks + 7;
  fails := fails || pg_temp.t202_is('7five', a, 'true true true true true BUSY ');
  fails := fails || pg_temp.t202_is('7again', pg_temp.t202_one(format('select (public.owner_go_online(%L, %L, %L) is not null)::text', 't202-key-O1', 'Owner', '9820102101')), 'true');
  perform pg_temp.t202_from('198.51.100.32');
  fails := fails || pg_temp.t202_is('7other address', pg_temp.t202_one(format('select (public.owner_go_online(%L, %L, %L) is not null)::text', 't202-key-O6', 'Owner', '9820102106')), 'true');
  select gym_id into g from public.gyms where join_code = 'T2O6';
  fails := fails || pg_temp.t202_is('7now new', public._try_out(g), 'new');
  -- The upload stops after the 8th part, starts again from the first, and ends: each byte is charged one time.
  a := '';
  for i in 1..8 loop a := a || pg_temp.t202_push('t202-key-O6', pg_temp.t202_rows('up' || i, 1900000)) || ' '; end loop;
  for i in 1..15 loop a := a || pg_temp.t202_push('t202-key-O6', pg_temp.t202_rows('up' || i, 1900000)) || ' '; end loop;
  fails := fails || pg_temp.t202_is('7upload', a, repeat('ok ', 23));
  fails := fails || pg_temp.t202_is('7charged once', public._try_out_sum('bytes', '198.51.100.32', 24)::text, (15 * 1900000)::text);
  -- A gym that nearly holds its 30 MB: the last part again, whole.
  perform pg_temp.t202_fill(g, 30000000);
  fails := fails || pg_temp.t202_is('7retry when full', pg_temp.t202_push('t202-key-O6', pg_temp.t202_rows('up15', 1900000)), 'ok');

  -- ---------------------------------------------------------------- 8. pictures
  delete from public.try_out_counts where what = 'pictures';
  perform pg_temp.t202_from('198.51.100.41');
  for i in 1..20 loop t := public.owner_photo_ticket('t202-key-EA'); end loop;
  checks := checks + 7;
  fails := fails || pg_temp.t202_is('8demo 21st', pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-EA'), 0)$q$), 'PICTURES_TODAY BUSY');
  fails := fails || pg_temp.t202_is('8demo page', public.owner_gym_page_photo_slot('t202-key-EA')->>'error', 'PICTURES_TODAY TOO_MANY');
  perform public._try_out_add('pictures', 'demo:198.51.100.41', 179);
  a := pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-UA'), 0)$q$);
  fails := fails || pg_temp.t202_is('8demos of one address', a || '/' || pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-UA'), 0)$q$), '/PICTURES_TODAY BUSY');
  select gym_id into g from public.gyms where join_code = 'T2EB';
  perform public._try_out_add('pictures', 'gym:' || g::text, 99);
  fails := fails || pg_temp.t202_is('8new 100th', public.owner_gym_page_photo_slot('t202-key-EB')->>'ok', 'true');
  fails := fails || pg_temp.t202_is('8new 101st', public.owner_gym_page_photo_slot('t202-key-EB')->>'error', 'PICTURES_TODAY TOO_MANY');
  perform public._try_out_add('pictures', 'new:198.51.100.41', 299);
  fails := fails || pg_temp.t202_is('8new gyms of one address', pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-AA'), 0)$q$), 'PICTURES_TODAY BUSY');
  fails := fails || pg_temp.t202_is('8real', pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-RA'), 0)$q$), '');
  perform pg_temp.t202_from('198.51.100.42');
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('8other address', pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-UA'), 0)$q$)
    || pg_temp.t202_one($q$select left(public.owner_photo_ticket('t202-key-AA'), 0)$q$), '');

  -- Photos of members, in the store of the gym's records.
  for f in select * from (values ('demo', 'EA', 50), ('new', 'EB', 300)) v(k, tag, top) loop
    select gym_id into g from public.gyms where join_code = 'T2' || f.tag;
    insert into public.crm_records(gym_id, kind, id, data, version) select g, 'member', 'ph' || x, '{"fullName":"P"}', 1 from generate_series(1, f.top + 1) x;
    insert into public.gym_member_photos(gym_id, member_id, jpeg) select g, 'ph' || x, '\xffd8ff00'::bytea from generate_series(1, f.top - 1) x;
    a := '';
    foreach t in array array['ph' || f.top, 'ph' || (f.top + 1), 'ph1'] loop
      a := a || pg_temp.t202_one(format('select public.owner_save_member_photo(%L, %L, %L)->>%L', 't202-key-' || f.tag, t, encode('\xffd8ff0102'::bytea, 'base64'), 'memberId')) || ' ';
    end loop;
    checks := checks + 1;
    fails := fails || pg_temp.t202_is('8' || f.k || ' member photos', a, 'ph' || f.top || ' PHOTOS_FULL ph1 ');
  end loop;

  -- ---------------------------------------------------------------- 9. the other doors: products, diet plans, a member's phone
  perform pg_temp.t202_from('198.51.100.51');
  prod := prod || jsonb_build_object('options', jsonb_build_array(jsonb_build_object('id', 'a', 'label', '', 'stock', 1)));
  n := 8000 - octet_length((prod->'options')::text);
  checks := checks + 4;
  fails := fails || pg_temp.t202_is('9options fit', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-EA',
    jsonb_set(prod, '{options,0,label}', to_jsonb(repeat('b', n::int))))), 'T202 Shake');
  fails := fails || pg_temp.t202_is('9options over', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-EA',
    jsonb_set(prod, '{options,0,label}', to_jsonb(repeat('b', n::int + 1))))), 'BAD_OPTIONS');
  fails := fails || pg_temp.t202_is('9options edit', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-EA',
    (select jsonb_set(prod, '{options,0,label}', to_jsonb(repeat('b', n::int + 1))) || jsonb_build_object('productId', x.product_id, 'updatedAt', x.updated_at)
       from public.shop_products x join public.gyms y on y.gym_id = x.gym_id where y.join_code = 'T2EA' and x.name = 'T202 Shake'))), 'BAD_OPTIONS');
  fails := fails || pg_temp.t202_is('9options real', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-RA',
    jsonb_set(prod, '{options,0,label}', to_jsonb(repeat('b', 9000))))), 'T202 Shake');

  -- A full demo (UA): one diet plan is a small save. With its small saves used up, it is refused; a real gym is not.
  perform pg_temp.t202_fill(ge, 5100000);
  checks := checks + 3;
  fails := fails || pg_temp.t202_is('9diet small', pg_temp.t202_one(format('select public.owner_save_diet_plan(%L, %L::jsonb)->>%L', 't202-key-UA', diet, 'title')), 'T202 Diet');
  perform public._try_out_add('small', 'gym:' || ge::text, 1000000);
  fails := fails || pg_temp.t202_is('9diet full', pg_temp.t202_one(format('select public.owner_save_diet_plan(%L, %L::jsonb)->>%L', 't202-key-UA', diet, 'title')), 'GYM_FULL');
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('9product full', pg_temp.t202_one(format('select name from public.owner_save_product(%L, %L::jsonb)', 't202-key-UA', prod)), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('9diet real', pg_temp.t202_one(format('select public.owner_save_diet_plan(%L, %L::jsonb)->>%L', 't202-key-RB', diet, 'title')), 'T202 Diet');

  -- A member's summary: the row has a top size when it is new and when it is changed.
  good := jsonb_build_object('weeks', '[]'::jsonb, 'best', '[]'::jsonb, 'records', '[]'::jsonb, 'last', to_char(td - 1, 'YYYY-MM-DD'));
  select jsonb_agg(jsonb_build_object('d', to_char(td - x, 'YYYY-MM-DD'), 'n', 'Push day', 'x', ex)) filter (where x <= 20), jsonb_agg(jsonb_build_object('d', to_char(td - x, 'YYYY-MM-DD'), 'n', 'Push day', 'x', ex))
    into year_small, year_big
    from generate_series(1, 200) x, (select jsonb_agg(jsonb_build_object('n', 'Exercise ' || y, 'w', 40, 'r', 8, 's', 4)) as ex from generate_series(1, 15) y) e;
  checks := checks + 7;
  fails := fails || pg_temp.t202_is('9sizes', (octet_length(year_small::text) < 100000 and octet_length(year_big::text) between 110000 and 300000)::text, 'true');
  fails := fails || pg_temp.t202_is('9share insert over', pg_temp.t202_one(format('select public.member_trainer_share3(%L, %L::jsonb, %L::jsonb)->>%L', 't202-app-EA', good, year_big, 'on')), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('9share fits', pg_temp.t202_one(format('select public.member_trainer_share3(%L, %L::jsonb, %L::jsonb)->>%L', 't202-app-EA', good, year_small, 'on')), 'true');
  fails := fails || pg_temp.t202_is('9share update over', pg_temp.t202_one(format('select public.member_trainer_share3(%L, %L::jsonb, %L::jsonb)->>%L', 't202-app-EA', good, year_big, 'on')), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('9share new gym', pg_temp.t202_one(format('select public.member_trainer_share3(%L, %L::jsonb, %L::jsonb)->>%L', 't202-app-EB', good, year_big, 'on')), 'true');
  fails := fails || pg_temp.t202_is('9share old phones', pg_temp.t202_one(format('select public.member_trainer_share(%L, %L::jsonb)->>%L', 't202-app-EA', good, 'on'))
    || '/' || pg_temp.t202_one(format('select public.member_trainer_share2(%L, %L::jsonb, %L::jsonb)->>%L', 't202-app-EA', good, '[]', 'on')), 'true/true');
  -- The desk's side is full, the members' side is not: a member of the full demo still shares.
  fails := fails || pg_temp.t202_is('9two sides', pg_temp.t202_one(format('select public.member_trainer_share3(%L, %L::jsonb, %L::jsonb)->>%L', 't202-app-UA', good, year_small, 'on')), 'true');

  -- The members' side of a demo is full (made-up summaries with text that does not pack): shares wait, a report says TOO_BIG.
  select gym_id into g from public.gyms where join_code = 'T2UA';
  with m as (insert into public.gym_members(gym_id, name, key_hash) select g, 'Full ' || x, public._hash_key('t202-full-' || x) from generate_series(1, 100) x returning member_id)
  insert into public.gym_progress_summaries(member_id, gym_id, summary)
    select m.member_id, g, jsonb_build_object('z', (select string_agg(md5(m.member_id::text || z), '') from generate_series(1, 3200) z)) from m;
  t := '{"workouts":[{"id":"w1","d":"' || to_char(td, 'YYYY-MM-DD') || '","name":"Push","min":40,"kg":1000,"ex":[{"n":"Bench","w":60,"r":8}]}]}';
  checks := checks + 6;
  fails := fails || pg_temp.t202_is('9members side', (public._try_out_used(g, 'member') > 5000000)::text, 'true');
  fails := fails || pg_temp.t202_is('9mates full', pg_temp.t202_one(format('select public.member_mate_share(%L, %L::jsonb)->>%L', 't202-app-UA', t, 'ok')), 'GYM_FULL');
  fails := fails || pg_temp.t202_is('9mates fit', pg_temp.t202_one(format('select public.member_mate_share(%L, %L::jsonb)->>%L', 't202-app-EA', t, 'ok')), 'true');
  -- The real call of the phone, after the member's yes: the same file for the full demo and for the demo that has room.
  a := '';
  for f in select * from (values ('UA'), ('EA')) v(tag) loop
    insert into public.gym_report_requests(gym_id, roster_id, from_day, agreed_at)
      select y.gym_id, 'm1', '2026-06-01', now() from public.gyms y where y.join_code = 'T2' || f.tag returning request_id into rq;
    r := public.member_attach_report('t202-app-' || f.tag, rq, '"title","start_time","end_time","description","exercise_title"'
      || E'\n"Push","1 Jun 2026, 18:00","1 Jun 2026, 19:05","","Bench"\n', 1, 1);
    a := a || coalesce(r->>'error', r->'request'->>'status', 'null') || ' ';
  end loop;
  fails := fails || pg_temp.t202_is('9report', a, 'TOO_BIG sent ');
  fails := fails || pg_temp.t202_is('9report real', public._try_out_report(gr, gen_random_uuid(), repeat('r', 3000000))::text, null);
  fails := fails || pg_temp.t202_is('9desk not used up', (public._try_out_used(g, 'desk') < 5600000)::text, 'true');

  -- ---------------------------------------------------------------- 10. other gyms: not one row changed
  checks := checks + 1;
  fails := fails || pg_temp.t202_is('10other gym', (select md5(string_agg(md5(x::text), ',' order by x.kind, x.id)) from public.crm_records x where x.gym_id = gr), other_before);

  if fails = '' then raise exception 'RESULT PASS (% checks, light and big)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
