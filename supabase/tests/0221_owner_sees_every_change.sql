-- 0221 (R-1368). Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor.
-- It ALWAYS ends in an error, which undoes the test rows: "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Red without 0221: kinds, count, private, member, twice.
create or replace function pg_temp.t221_is(p_label text, p_got text, p_want text) returns text language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare a uuid; b uuid; s uuid; k text; fails text := ''; checks int := 0; got jsonb;
  more text[] := array['delete_request_added', 'delete_request_called', 'delete_request_reminded', 'delete_request_cancel',
    'delete_request_member_done', 'confirm_payment', 'reject_payment', 'billing_refunded', 'billing_applied_by_hand',
    'ai_credits_added', 'assist_limit_set', 'hide_gym_page', 'show_gym_page', 'gym_page_on', 'gym_page_off'];
begin
  insert into public.gyms(name, join_code, crm_version) values ('T221 Gym A', 'T221GA', 1) returning gym_id into a;
  insert into public.gyms(name, join_code, crm_version) values ('T221 Gym B', 'T221GB', 1) returning gym_id into b;
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Owner', '9876522101', 'owner') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t221-owner'));
  insert into public.gym_staff(gym_id, name, phone, role) values (a, 'Desk', '9876522102', 'staff') returning staff_id into s;
  insert into public.gym_sessions(staff_id, key_hash) values (s, public._hash_key('t221-desk'));

  foreach k in array more || array['set_plan', 'view_gym', 'view_delete_requests'] loop
    insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail) values ('hq@test', k, a, 'T221 Gym A', 'Note of ' || k, '{}');
  end loop;
  insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail) values ('hq@test', 'confirm_payment', b, 'T221 Gym B', 'Another gym', '{}');
  -- HQ wrote the line first, and the change was not saved.
  insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail) values
    ('hq@test', 'assist_limit_set', a, 'T221 Gym A', null, '{"perDay": 77}'), ('hq@test', 'assist_limit_set_not_saved', a, 'T221 Gym A', null, '{"perDay": 77}');

  -- The first change was saved; the same change was tried again a minute later and that one was not saved: the first stays.
  insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail, at) values
    ('hq@test', 'ai_credits_added', a, 'T221 Gym A', null, '{"add": 5}', now() - interval '3 minutes'),
    ('hq@test', 'ai_credits_added', a, 'T221 Gym A', null, '{"add": 5}', now() - interval '2 minutes'),
    ('hq@test', 'ai_credits_added_not_saved', a, 'T221 Gym A', null, '{"add": 5}', now() - interval '2 minutes');
  -- A delete request for one member has its own name.
  insert into public.hq_audit(actor, action, gym_id, gym_name, reason, detail) values
    ('hq@test', 'delete_request_added', a, 'T221 Gym A', 'Note', '{"kind": "member"}');

  got := public.owner_hq_access('t221-owner')->'actions';
  checks := checks + 1; fails := fails || pg_temp.t221_is('kinds', (select string_agg(x, ',' order by x) from unnest(more) x
    where (select count(*) from jsonb_array_elements(got) e where e->>'action' = x) <> case x when 'ai_credits_added' then 2 else 1 end), null);
  checks := checks + 1; fails := fails || pg_temp.t221_is('count', jsonb_array_length(got)::text, '18');
  checks := checks + 1; fails := fails || pg_temp.t221_is('member', (select count(*) from jsonb_array_elements(got) e
    where e->>'action' = 'delete_request_added_member')::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t221_is('twice', (select count(*) from jsonb_array_elements(got) e
    where e->>'action' = 'ai_credits_added' and (e->>'at')::timestamptz < now() - interval '1 minute')::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t221_is('private', (select string_agg(e->>'action', ',' order by e->>'action')
    from jsonb_array_elements(got) e where e->>'reason' is not null), 'hide_gym_page,reject_payment,set_plan,show_gym_page');
  checks := checks + 1; fails := fails || pg_temp.t221_is('looks', (got::text like '%view_%')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t221_is('other', (got::text like '%Another gym%')::text, 'false');
  begin
    perform public.owner_hq_access('t221-desk');
    k := 'ok';
  exception when others then k := sqlerrm;
  end;
  checks := checks + 1; fails := fails || pg_temp.t221_is('desk', k, 'OWNER_ONLY');
  checks := checks + 1; fails := fails || pg_temp.t221_is('rights', has_function_privilege('anon', 'public.owner_hq_access(text)', 'execute')::text, 'true');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
