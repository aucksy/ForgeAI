-- R-1188 test (0193), with two real connections: a call that waits for a lock reads its sign-in again after the wait, and
-- two calls in one moment go one after the other (6 to 9). Either one may be first; both must finish.
-- ONLY for the throw-away database of CI (scripts/ci/db_checks.sh). Unlike the other tests it saves rows for a moment
-- (another connection must see them) and deletes its gym at the end. Its connections use the fixed password of that local
-- database, and they are made before anything is written: on any other database the test stops there.
-- Ends in "RESULT PASS (n checks)" or "RESULT FAIL: <labels>". Fake numbers only (90001 851xx).

create or replace function pg_temp.t185t_is(p_label text, p_got text, p_want text) returns text
  language plpgsql as $$
begin
  perform set_config('t185t.n', (coalesce(nullif(current_setting('t185t.n', true), ''), '0')::int + 1)::text, true);
  if p_got is distinct from p_want then return ' ' || p_label || ':' || coalesce(left(p_got, 160), 'null'); end if;
  return '';
end $$;

-- One value from the first connection, saved at once.
create or replace function pg_temp.t185t_one(p_sql text) returns text
  language plpgsql as $$
declare v text;
begin
  select x into v from extensions.dblink('t185a', p_sql) as t(x text);
  return v;
end $$;

-- `p_hold` runs in the first connection and is not saved yet; `p_call` starts in the second one and has to wait; then the
-- first one saves. -> 'waited: <the answer or the error of p_call>', or 'did not wait: ...'.
create or replace function pg_temp.t185t_race(p_pid int, p_hold text, p_call text) returns text
  language plpgsql as $$
declare v text; waited boolean := false;
begin
  perform extensions.dblink_exec('t185a', 'begin');
  perform pg_temp.t185t_one(p_hold);
  perform extensions.dblink_send_query('t185b', p_call);
  for i in 1..100 loop
    waited := exists (select 1 from pg_locks where pid = p_pid and not granted);
    exit when waited or extensions.dblink_is_busy('t185b') = 0;
    perform pg_sleep(0.05);
  end loop;
  perform extensions.dblink_exec('t185a', 'commit');
  begin
    select x into v from extensions.dblink_get_result('t185b') as t(x text);
  exception when others then
    v := sqlerrm;
  end;
  -- Read to the end, so the connection is free for the next one.
  perform * from extensions.dblink_get_result('t185b', false) as t(x text);
  return case when waited then 'waited: ' else 'did not wait: ' end || coalesce(v, 'done');
end $$;

-- The answer of a sent call, or its error; the connection is free after it.
create or replace function pg_temp.t185t_result(p_conn text) returns text
  language plpgsql as $$
declare v text;
begin
  begin
    select x into v from extensions.dblink_get_result(p_conn) as t(x text);
  exception when others then
    v := sqlerrm;
  end;
  perform * from extensions.dblink_get_result(p_conn, false) as t(x text);
  return coalesce(v, 'null');
end $$;

-- `p_a` and `p_b` meet: this connection holds the lock of the number until both of them wait. Then they go.
-- -> '<answer a>/<answer b>'. A circle of locks or a call that never ends shows as its error text.
create or replace function pg_temp.t185t_meet(p_pids int[], p_phone text, p_a text, p_b text) returns text
  language plpgsql as $$
declare l bigint := hashtext('signin:' || p_phone)::bigint; n int := 0; va text; vb text;
begin
  perform pg_advisory_lock(l);
  perform extensions.dblink_send_query('t185a', p_a);
  perform extensions.dblink_send_query('t185b', p_b);
  for i in 1..200 loop
    select count(distinct pid) into n from pg_locks where pid = any(p_pids) and not granted;
    exit when n = 2;
    perform pg_sleep(0.05);
  end loop;
  perform pg_advisory_unlock(l);
  va := pg_temp.t185t_result('t185a');
  vb := pg_temp.t185t_result('t185b');
  return case when n = 2 then '' else 'did not meet: ' end || va || '/' || vb;
end $$;

-- One of the end states that are right.
create or replace function pg_temp.t185t_one_of(p_label text, p_got text, p_right text[]) returns text
  language sql volatile as $$
  select pg_temp.t185t_is(p_label, case when p_got = any(p_right) then 'right' else p_got end, 'right')
$$;

-- The first owner as at the start (number 9000193101, PIN 730801, no sign-in, no try) with one open request for the PIN
-- 730802. p_new: the request also moves the login to that number. p_starts: from now. -> the request's id.
create or replace function pg_temp.t185t_ask(p_staff uuid, p_new text, p_starts text) returns uuid
  language plpgsql as $$
declare w uuid := gen_random_uuid();
begin
  perform extensions.dblink_exec('t185a', format('delete from public.gym_new_pin_waits where staff_id = %L', p_staff));
  perform extensions.dblink_exec('t185a', format('update public.gym_sessions set ended_at = now() where staff_id = %L and ended_at is null', p_staff));
  perform extensions.dblink_exec('t185a', format('delete from public.gym_signin_codes where staff_id = %L', p_staff));
  perform extensions.dblink_exec('t185a', 'delete from public.gym_signin_fails where phone in (''9000193101'', ''9000193106'')');
  perform extensions.dblink_exec('t185a', format('update public.gym_staff set phone = %L, phone_waiting = %L, phone_waiting_until = %s where staff_id = %L',
    '9000193101', p_new, case when p_new is null then 'null' else 'now() + interval ''7 days''' end, p_staff));
  perform extensions.dblink_exec('t185a', format('delete from public.gym_staff_pins where staff_id = %L', p_staff));
  perform extensions.dblink_exec('t185a', format('insert into public.gym_staff_pins(staff_id, pin_hash) values (%L, extensions.crypt(%L, extensions.gen_salt(''bf'', 4)))', p_staff, '730801'));
  perform extensions.dblink_exec('t185a', format('insert into public.gym_new_pin_waits(wait_id, key_hash, staff_id, phone, pin_hash, new_number, starts_at, ends_at)
    values (%L, public._hash_key(%L), %L, %L, extensions.crypt(%L, extensions.gen_salt(''bf'', 4)), %L, now() + %L::interval, now() + %L::interval + interval ''48 hours'')',
    w, w::text, p_staff, coalesce(p_new, '9000193101'), '730802', p_new is not null, p_starts, p_starts));
  return w;
end $$;

-- The request's state, the PIN that is set (old, new or none), the number, and the live sign-ins of this login.
create or replace function pg_temp.t185t_end(p_staff uuid, p_wait uuid) returns text
  language sql as $$
  select (select state from public.gym_new_pin_waits where wait_id = p_wait) || ' '
    || coalesce((select case when pin_hash = extensions.crypt('730801', pin_hash) then 'old' when pin_hash = extensions.crypt('730802', pin_hash) then 'new' else 'other' end
                   from public.gym_staff_pins where staff_id = p_staff), 'none') || ' '
    || (select right(phone, 3) from public.gym_staff where staff_id = p_staff) || ' '
    || (select count(*) from public.gym_sessions where staff_id = p_staff and ended_at is null)
$$;

do $$
declare
  fails text := ''; cs text; pid_a int; pid_b int; w uuid; yes text; other text; g uuid := gen_random_uuid();
  s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); sd uuid := gen_random_uuid();
  k1 text; k2 text; c text; got text; hq_hold text; out_hold text;
begin
  create extension if not exists dblink with schema extensions;
  cs := format('host=%s port=%s dbname=%s user=postgres password=postgres connect_timeout=5', host(inet_server_addr()), inet_server_port(), current_database());
  begin
    perform extensions.dblink_connect('t185a', cs);
    perform extensions.dblink_connect('t185b', cs);
  exception when others then
    raise exception 'RESULT FAIL: no second connection (%)', sqlerrm;
  end;
  select x into pid_b from extensions.dblink('t185b', 'select pg_backend_pid()') as t(x int);
  select x into pid_a from extensions.dblink('t185a', 'select pg_backend_pid()') as t(x int);
  -- A call that hangs ends with an error, so the test always ends.
  perform extensions.dblink_exec('t185a', 'set statement_timeout = ''20s''');
  perform extensions.dblink_exec('t185b', 'set statement_timeout = ''20s''');

  perform extensions.dblink_exec('t185a', format('delete from public.gyms where join_code = %L', 'T185TW'), false);
  perform extensions.dblink_exec('t185a', format('insert into public.gyms(gym_id, name, join_code) values (%L, %L, %L)', g, 'T185 Two sign-ins', 'T185TW'));
  perform extensions.dblink_exec('t185a', format('insert into public.gym_staff(staff_id, gym_id, name, phone, role) values (%L, %L, %L, %L, %L), (%L, %L, %L, %L, %L), (%L, %L, %L, %L, %L)',
    s1, g, 'Asha Two', '9000193101', 'owner', s2, g, 'Ravi Two', '9000193102', 'owner', sd, g, 'Dev Two', '9000193103', 'staff'));
  k2 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s2, 't185t'));
  hq_hold := format('select public.hq_reset_owner_signin(%L, %L, %L, true)->>%L', 'hq@test.example', g, s1, 'code');
  out_hold := format('select public.owner_sign_out_person(%L, %L)::text', k2, s1);

  -- 1. HQ makes a code for the owner; a call of the sign-in that ends in the same moment makes none, and HQ's code opens.
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, hq_hold, format('select public.owner_make_signin_code(%L, %L)->>%L', k1, s1, 'code'));
  fails := fails || pg_temp.t185t_is('1 own code', got, 'waited: BAD_KEY');
  fails := fails || pg_temp.t185t_is('1 one code', (select count(*) from public.gym_signin_codes
    where staff_id = s1 and used_at is null and expires_at > clock_timestamp())::text, '1');
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, hq_hold, format('select public.owner_make_signin_code(%L, %L)->>%L', k1, sd, 'code'));
  fails := fails || pg_temp.t185t_is('1 code for the desk', got, 'waited: BAD_KEY');
  fails := fails || pg_temp.t185t_is('1 no desk code', (select count(*) from public.gym_signin_codes where staff_id = sd)::text, '0');

  -- 2. The same for a PIN.
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, hq_hold, format('select public.staff_set_pin(%L, %L)->>%L', k1, '730899', 'ok'));
  fails := fails || pg_temp.t185t_is('2 PIN', got, 'waited: BAD_KEY');
  fails := fails || pg_temp.t185t_is('2 no PIN', (select count(*) from public.gym_staff_pins where staff_id = s1)::text, '0');

  -- 3. People: added, removed, another number. Another owner signs the caller out in the same moment.
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, out_hold, format('select public.owner_add_person(%L, %L, %L, %L)::text', k1, 'New Two', '9000193104', 'owner'));
  fails := fails || pg_temp.t185t_is('3 add', got, 'waited: BAD_KEY');
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, out_hold, format('select public.owner_remove_person(%L, %L)::text', k1, sd));
  fails := fails || pg_temp.t185t_is('3 remove', got, 'waited: BAD_KEY');
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, out_hold, format('select public.owner_change_person_phone(%L, %L, %L)::text', k1, sd, '9000193105'));
  fails := fails || pg_temp.t185t_is('3 number', got, 'waited: BAD_KEY');
  fails := fails || pg_temp.t185t_is('3 the list is as before', (select string_agg(phone, ',' order by phone) from public.gym_staff where gym_id = g and removed_at is null),
    '9000193101,9000193102,9000193103');

  -- 4. A sign-in that stays is not disturbed: it waits, then its call works.
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  got := pg_temp.t185t_race(pid_b, out_hold, format('select length(public.owner_make_signin_code(%L, %L)->>%L)::text', k2, s1, 'code'));
  fails := fails || pg_temp.t185t_is('4 still works', got, 'waited: 6');

  -- 5. HQ's code opens the gym after such a moment.
  k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
  c := pg_temp.t185t_one(hq_hold);
  fails := fails || pg_temp.t185t_is('5 HQ code', (pg_temp.t185t_one(format('select public.staff_sign_in(%L, %L, %L)->>%L', '9000193101', c, 't185t', 'sessionKey')) is not null)::text, 'true');

  -- 6 to 8 run two times: each call is sent first one time.
  for i in 1..2 loop
    -- 6. Yes on the owner's own device against No of the other owner: one answer counts, the other hears what happened.
    w := pg_temp.t185t_ask(s1, null, '30 hours');
    k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
    yes := format('select (r->>%L) || %L || (r->>%L) from (select public.staff_answer_new_pin(%L, %L, true) as r) x', 'ok', ' ', 'state', k1, w);
    other := format('select (r->>%L) || %L || (r->>%L) from (select public.staff_answer_new_pin(%L, %L, false) as r) x', 'ok', ' ', 'state', k2, w);
    if i = 1 then
      got := pg_temp.t185t_meet(array[pid_a, pid_b], '9000193101', yes, other);
      fails := fails || pg_temp.t185t_one_of('6 yes and no', got || '/' || pg_temp.t185t_end(s1, w),
        array['true started/false started/started new 101 1', 'false stopped/true stopped/stopped old 101 1']);
    else
      got := pg_temp.t185t_meet(array[pid_a, pid_b], '9000193101', other, yes);
      fails := fails || pg_temp.t185t_one_of('6 no and yes', got || '/' || pg_temp.t185t_end(s1, w),
        array['false started/true started/started new 101 1', 'true stopped/false stopped/stopped old 101 1']);
    end if;

    -- 7. Yes with a new number against a sign-in with the old number and the old PIN. In both orders the login moves and only
    -- the device that said Yes stays signed in.
    w := pg_temp.t185t_ask(s1, '9000193106', '30 hours');
    k1 := pg_temp.t185t_one(format('select public._new_session(%L, %L)', s1, 't185t'));
    yes := format('select public.staff_answer_new_pin(%L, %L, true)->>%L', k1, w, 'state');
    other := format('select coalesce(r->>%L, r->>%L) from (select public.staff_sign_in(%L, %L, %L) as r) x', 'via', 'error', '9000193101', '730801', 't185t');
    if i = 1 then
      got := pg_temp.t185t_meet(array[pid_a, pid_b], '9000193101', yes, other);
      fails := fails || pg_temp.t185t_one_of('7 yes and the old number', got || '/' || pg_temp.t185t_end(s1, w),
        array['started/WRONG_CODE/started new 106 1', 'started/pin/started new 106 1']);
    else
      got := pg_temp.t185t_meet(array[pid_a, pid_b], '9000193101', other, yes);
      fails := fails || pg_temp.t185t_one_of('7 the old number and yes', got || '/' || pg_temp.t185t_end(s1, w),
        array['WRONG_CODE/started/started new 106 1', 'pin/started/started new 106 1']);
    end if;
    fails := fails || pg_temp.t185t_is('7 the device that said yes', (select (ended_at is null)::text from public.gym_sessions where key_hash = public._hash_key(k1)), 'true');

    -- 8. A start by time against "Sign out everywhere": in both orders nobody is signed in after it, and no PIN is left.
    w := pg_temp.t185t_ask(s1, null, '-1 minute');
    yes := format('select coalesce(r->>%L, r->>%L) from (select public.staff_sign_in(%L, %L, %L) as r) x', 'via', 'error', '9000193101', '730802', 't185t');
    other := format('select concat(%L, public.owner_sign_out_person(%L, %L)::text)', 'out', k2, s1);
    if i = 1 then
      got := pg_temp.t185t_meet(array[pid_a, pid_b], '9000193101', yes, other);
      fails := fails || pg_temp.t185t_one_of('8 start and sign out', got || '/' || pg_temp.t185t_end(s1, w),
        array['pin/out/started none 101 0', 'WRONG_CODE/out/stopped none 101 0']);
    else
      got := pg_temp.t185t_meet(array[pid_a, pid_b], '9000193101', other, yes);
      fails := fails || pg_temp.t185t_one_of('8 sign out and start', got || '/' || pg_temp.t185t_end(s1, w),
        array['out/pin/started none 101 0', 'out/WRONG_CODE/stopped none 101 0']);
    end if;
  end loop;

  -- 9. A start by time waits for the people of the business while an owner makes a code for the front desk, whose wrong tries
  -- are older than a day: no circle of locks, both work.
  w := pg_temp.t185t_ask(s1, null, '-1 minute');
  perform extensions.dblink_exec('t185a', format('insert into public.gym_signin_fails(phone, ip, staff_id, at) values (%L, %L, %L, now() - interval ''2 days'')', '9000193103', '', sd));
  perform extensions.dblink_exec('t185a', 'begin');
  perform pg_temp.t185t_one(format('select public._branch_lock(%L)::text', g));
  perform extensions.dblink_send_query('t185b', format('select coalesce(r->>%L, r->>%L) from (select public.staff_sign_in(%L, %L, %L) as r) x', 'via', 'error', '9000193101', '730802', 't185t'));
  for i in 1..200 loop
    exit when exists (select 1 from pg_locks where pid = pid_b and not granted);
    perform pg_sleep(0.05);
  end loop;
  got := case when exists (select 1 from pg_locks where pid = pid_b and not granted) then 'waited: ' else 'did not wait: ' end;
  begin
    got := got || coalesce(pg_temp.t185t_one(format('select length(public.owner_make_signin_code(%L, %L)->>%L)::text', k2, sd, 'code')), 'null');
  exception when others then
    got := got || sqlerrm;
  end;
  perform extensions.dblink_exec('t185a', 'commit', false);
  fails := fails || pg_temp.t185t_is('9 a code and a start', got || '/' || pg_temp.t185t_result('t185b') || '/' || pg_temp.t185t_end(s1, w), 'waited: 6/pin/started new 101 1');

  perform extensions.dblink_exec('t185a', format('delete from public.gyms where gym_id = %L', g), false);
  perform extensions.dblink_disconnect('t185b');
  perform extensions.dblink_disconnect('t185a');
  if fails = '' then raise exception 'RESULT PASS (% checks)', current_setting('t185t.n');
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
