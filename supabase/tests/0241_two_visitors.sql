-- R-1435 (F689) test (0241): two visitors of the one public stats page at the same moment. It needs two real connections
-- (dblink, as in 0193), so its example rows are saved and taken out again at the end. Runs in CI after every migration
-- (scripts/ci/db_checks.sh). It ALWAYS ends in an error: "RESULT PASS (n checks)" or "RESULT FAIL: ...". EXAMPLES ONLY.
create or replace function pg_temp.t241v_ask(p_conn text, p_sql text) returns text language plpgsql as $$
declare v text;
begin
  select x into v from extensions.dblink(p_conn, p_sql) as t(x text);
  return v;
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  a uuid := gen_random_uuid(); cs text; fails text := ''; first text; second text;
  ask text := 'select public.public_stats_page()::text';
begin
  create extension if not exists dblink with schema extensions;
  cs := format('host=%s port=%s dbname=%s user=postgres password=postgres connect_timeout=5', host(inet_server_addr()), inet_server_port(), current_database());
  begin
    perform extensions.dblink_connect('t241a', cs);
    perform extensions.dblink_connect('t241b', cs);
    perform extensions.dblink_connect('t241c', cs);
  exception when others then
    raise exception 'RESULT FAIL: no second connection (%)', sqlerrm;
  end;
  perform extensions.dblink_exec('t241c', format('insert into auth.users(instance_id, id, aud, role, email) values (%L, %L, %L, %L, %L)',
    '00000000-0000-0000-0000-000000000000', a, 'authenticated', 'authenticated', 't241-v@example.invalid'));
  perform extensions.dblink_exec('t241c', format('insert into public.member_items(member_id, kind, item_id, data, edited_at) values (%L, %L, %L, %L, 1)',
    a, 'w', 'w1', '[[["c:barbell_bench_press", [[1,50,10]]]], "2026-12-28", 1798430000000, "push"]'));
  perform extensions.dblink_exec('t241c', 'delete from public.public_stats_pages');
  perform extensions.dblink_exec('t241c', format('insert into public.public_stats_pages(member_id) values (%L)', a));
  -- Both visitors use the public app key. A visitor who has to wait for the other one ends with an error here.
  perform extensions.dblink_exec('t241a', 'set role anon');
  perform extensions.dblink_exec('t241b', 'set role anon');
  perform extensions.dblink_exec('t241b', 'set statement_timeout = ''2s''');

  -- 1. The first count is not finished and nothing is kept: the second visitor hears "busy" at once, never "off".
  perform extensions.dblink_exec('t241a', 'begin');
  first := pg_temp.t241v_ask('t241a', ask);
  if first::jsonb->>'kg' is distinct from '500' then fails := fails || ' 1 first:' || coalesce(first, 'null'); end if;
  second := pg_temp.t241v_ask('t241b', ask);
  if second is distinct from '{"state": "busy"}' then fails := fails || ' 1 second:' || coalesce(second, 'null'); end if;

  -- 2. The first count is saved: the second visitor tries again and gets the same numbers.
  perform extensions.dblink_exec('t241a', 'commit');
  second := pg_temp.t241v_ask('t241b', ask);
  if second is distinct from first then fails := fails || ' 2 again:' || coalesce(second, 'null'); end if;

  -- 3. A new count after 6 hours, with an older answer kept: the second visitor gets the older answer, without a wait.
  perform extensions.dblink_exec('t241c', format('insert into public.member_items(member_id, kind, item_id, data, edited_at) values (%L, %L, %L, %L, 1)',
    a, 'w', 'w2', '[[["c:barbell_bench_press", [[1,10,10]]]], "2026-12-29", 1798520000000, "push"]'));
  perform extensions.dblink_exec('t241c', 'update public.public_stats_pages set made_at = now() - interval ''6 hours 1 minute''');
  perform extensions.dblink_exec('t241a', 'begin');
  second := pg_temp.t241v_ask('t241a', ask);
  if second::jsonb->>'kg' is distinct from '600' then fails := fails || ' 3 new:' || coalesce(second, 'null'); end if;
  second := pg_temp.t241v_ask('t241b', ask);
  if second is distinct from first then fails := fails || ' 3 kept:' || coalesce(second, 'null'); end if;
  perform extensions.dblink_exec('t241a', 'commit');

  perform extensions.dblink_exec('t241c', format('delete from public.member_items where member_id = %L', a));
  perform extensions.dblink_exec('t241c', format('delete from auth.users where id = %L', a));
  if exists (select 1 from public.public_stats_pages) then fails := fails || ' 4 a row stays'; end if;
  perform extensions.dblink_disconnect('t241a');
  perform extensions.dblink_disconnect('t241b');
  perform extensions.dblink_disconnect('t241c');
  if fails = '' then raise exception 'RESULT PASS (6 checks)';
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
