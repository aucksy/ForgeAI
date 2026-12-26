-- The alert of a number typed at the check-in poster (0204). Runs in CI after every migration (scripts/ci/db_checks.sh); can
-- also be pasted into the live SQL Editor. It ALWAYS ends in an error, which undoes the test rows:
--   "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Red without 0204: other, second, archived and rights.

create or replace function pg_temp.t204_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A person with this name in the app types this number; the line of the alert comes back.
create or replace function pg_temp.t204_line(p_gym uuid, p_app text, p_roster text, p_phone text) returns text
  language plpgsql as $$
declare mid uuid; lid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash) values (p_gym, p_app, public._hash_key('t204-' || gen_random_uuid())) returning member_id into mid;
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (p_gym, mid, p_roster, p_phone) returning link_id into lid;
  return (select audience || ' ' || urgent || ' ' || route || ' ' || line from public.gym_alerts where tag = 'phone_link:' || lid);
end $$;

do $$
declare
  g uuid; fails text := ''; checks int := 0; w record;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T204 Gym', 'T204GY', 1) returning gym_id into g;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 'rahul', '{"fullName":"Rahul Verma","phone":"+919000204001"}', 1),
    (g, 'member', 'asha',  '{"fullName":"Asha Rao","phone":"+919000204002"}', 1),
    (g, 'member', 'bina',  '{"fullName":"Bina Rao","phone":"+919000204002"}', 1),
    (g, 'member', 'chetan','{"fullName":"Chetan Das","phone":"+919000204003"}', 1),
    (g, 'member', 'dev',   '{"fullName":"Dev Das","phone":"+919000204003","archived":true}', 1),
    (g, 'member', 'hindi', '{"fullName":"\u0930\u093e\u0939\u0941\u0932","phone":"+919000204004"}', 1),
    (g, 'member', 'empty', '{"fullName":" ","phone":"+919000204005"}', 1);

  for w in select * from (values
    ('other',    'Sonu Verma', 'rahul',  '+919000204001', 'Sonu typed Rahul''s number'),
    ('same',     'Rahul',      'rahul',  '+919000204001', 'Rahul typed their number'),
    ('letters',  'RAHUL. V',   'rahul',  '+919000204001', 'Rahul typed their number'),
    ('family',   'Bina',       'asha',   '+919000204002', 'Asha typed their number'),
    ('second',   'Kiran',      'asha',   '+919000204002', 'Kiran typed Asha''s number'),
    ('archived', 'Dev',        'chetan', '+919000204003', 'Dev typed Chetan''s number'),
    ('hindi',    'Rahul',      'hindi',  '+919000204004', U&'\0930\093E\0939\0941\0932 typed their number'),
    ('noname',   'Sonu',       'empty',  '+919000204005', 'Sonu typed their number'),
    ('notthere', 'Farid',      'nobody', '+919000204006', 'Farid typed their number'),
    ('sign',     '...',        'rahul',  '+919000204001', 'Rahul typed their number')) as v(label, app, roster, phone, want) loop
    checks := checks + 1;
    fails := fails || pg_temp.t204_is(w.label, pg_temp.t204_line(g, w.app, w.roster, w.phone), 'all true / ' || w.want || ' at the check-in poster. Confirm it on Today.');
  end loop;

  checks := checks + 1; fails := fails || pg_temp.t204_is('rights',
    (has_function_privilege('anon', 'public._poster_other_name(uuid, text, uuid, text)', 'execute')
     or has_function_privilege('authenticated', 'public._poster_other_name(uuid, text, uuid, text)', 'execute')
     or has_function_privilege('anon', 'public._alert_phone_link()', 'execute'))::text, 'false');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
