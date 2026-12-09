-- R-947 test (0141): one item of a member's cloud copy may be up to 131,072 characters (a very long workout, about
-- 2,000 sets); one character more is refused with TOO_BIG and nothing is written.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0141 this test fails ('100k saved' answers TOO_BIG).

create or replace function pg_temp.t141_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || left(coalesce(p_got, 'null'), 80) end
$$;

-- Run p_sql as a signed-in member p_sub; the value, or the error it raised.
create or replace function pg_temp.t141_as(p_sub uuid, p_sql text) returns text
  language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_sub)::text, true);
  set local role authenticated;
  execute p_sql into v;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return v;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return sqlerrm;
end $$;

do $$
declare
  m uuid := gen_random_uuid();
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  r text; fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', m, 'authenticated', 'authenticated', 't141-' || m || '@example.invalid');

  -- 1. A 100,000-character workout (over the old 32,768 limit) is kept whole.
  r := pg_temp.t141_as(m, format('select public.member_copy_put(%L)::text',
    jsonb_build_array(jsonb_build_object('k', 'w', 'i', 'long', 'd', repeat('7', 100000), 'e', now_ms))));
  fails := fails || pg_temp.t141_is('100k saved', r::jsonb->>'saved', '1');
  fails := fails || pg_temp.t141_is('100k length', (select length(data)::text from public.member_items where member_id = m and item_id = 'long'), '100000');
  checks := checks + 2;

  -- 2. Exactly 131,072 fits; 131,073 is refused and writes nothing.
  r := pg_temp.t141_as(m, format('select public.member_copy_put(%L)::text',
    jsonb_build_array(jsonb_build_object('k', 'w', 'i', 'edge', 'd', repeat('7', 131072), 'e', now_ms))));
  fails := fails || pg_temp.t141_is('128k saved', r::jsonb->>'saved', '1');
  fails := fails || pg_temp.t141_is('over 128k', pg_temp.t141_as(m, format('select public.member_copy_put(%L)::text',
    jsonb_build_array(jsonb_build_object('k', 'w', 'i', 'over', 'd', repeat('7', 131073), 'e', now_ms)))), 'TOO_BIG');
  fails := fails || pg_temp.t141_is('over not written', (select count(*)::text from public.member_items where member_id = m and item_id = 'over'), '0');
  checks := checks + 3;

  -- 3. The table itself holds the same limit (a write that skips the function is refused too).
  begin
    insert into public.member_items(member_id, kind, item_id, data, edited_at) values (m, 'w', 'raw', repeat('7', 131073), now_ms);
    fails := fails || ' table check:allowed';
  exception when check_violation then null;
  end;
  checks := checks + 1;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
