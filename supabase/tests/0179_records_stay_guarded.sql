-- R-1224 F552 (0179): the owner is told when MettleUp opens the gym's records; the backup holds no PIN and no sign-in
-- code. Plan: openspec/changes/records-stay-guarded.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Before 0179 checks 1, 3, 5, 6 and 8 to 12 fail: no alert was made, and the copy held both tables.
-- 0179 also stops at its own top when 0175 is not there (its helpers send every pop-up). A test after every migration
-- cannot show that; a database without 0175 does: 0179 ends with "0179 needs 0175 first".
-- Check 12 (part B2 of the design) goes red when a later change adds a column whose name sounds like a secret, until
-- somebody writes here why it may be in the nightly copy, or leaves its table out in _hq_backup_build.
-- The copy -> wipe -> restore round trip is scripts/backup/ci_drill.sh.

create or replace function pg_temp.t179_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t179_try(p_sql text) returns text
  language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

-- What a person's bell holds, as 'kind:needs' or, in History, 'kind:left'.
create or replace function pg_temp.t179_bell(p_key text, p_part text) returns text
  language sql as $$
  select coalesce(string_agg((x->>'kind') || ':' || coalesce(x->>'left', x->>'needs'), ',' order by x->>'kind', x->>'left'), '')
    from jsonb_array_elements(public.owner_alert_list(p_key)->p_part) x
$$;

do $$
declare
  hq text := 'owner@example.com';
  ga uuid; ga2 uuid; gb uuid; gz uuid; grp uuid;
  s_o uuid; s_o2 uuid; s_d uuid; s_t uuid; s_oa2 uuid; s_ob uuid;
  ko text := 't179-owner-key'; ko2 text := 't179-owner-two'; kd text := 't179-desk-key'; kt text := 't179-trainer-key';
  ka2 text := 't179-branch-key'; kb text := 't179-other-key';
  pk text := repeat('B', 87); au text := repeat('A', 22);
  title text := 'MettleUp: your records were opened';
  r jsonb; snap jsonb; one uuid; n int; bad text; cfg text[];
  fails text := ''; checks int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  insert into public.gym_groups(name) values ('T179 Group') returning group_id into grp;
  insert into public.gyms(name, join_code, group_id, branch_no) values ('T179 Gym One', 'T179G1', grp, 1) returning gym_id into ga;
  insert into public.gyms(name, join_code, group_id, branch_no) values ('T179 Gym Two', 'T179G2', grp, 2) returning gym_id into ga2;
  insert into public.gyms(name, join_code) values ('T179 Other', 'T179G3') returning gym_id into gb;
  insert into public.gyms(name, join_code) values ('T179 Nobody', 'T179G4') returning gym_id into gz;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner One', '9876517901', 'owner') returning staff_id into s_o;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner Two', '9876517902', 'owner') returning staff_id into s_o2;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Desk Dev', '9876517903', 'staff') returning staff_id into s_d;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Trainer Tina', '9876517904', 'staff') returning staff_id into s_t;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga2, 'Owner One', '9876517901', 'owner') returning staff_id into s_oa2;
  insert into public.gym_staff(gym_id, name, phone, role) values (gb, 'Owner Other', '9876517905', 'owner') returning staff_id into s_ob;
  insert into public.gym_trainers(gym_id, staff_id) values (ga, s_t);
  insert into public.gym_sessions(staff_id, key_hash) values
    (s_o, public._hash_key(ko)), (s_o2, public._hash_key(ko2)), (s_d, public._hash_key(kd)), (s_t, public._hash_key(kt)),
    (s_oa2, public._hash_key(ka2)), (s_ob, public._hash_key(kb));
  perform public.owner_save_web_push(ko, 'https://fcm.googleapis.com/fcm/send/t179-browser-own001', pk, au);
  perform public.owner_save_web_push(kd, 'https://fcm.googleapis.com/fcm/send/t179-browser-dsk002', pk, au);

  -- 1. HQ opens one branch: one urgent line for the owners in each branch of the group, with that gym's name. The list
  --    "MettleUp access" with the reason is in the opened gym, so the other branch says to open that gym.
  r := public.hq_open_emergency(hq, ga, 'leak', 'A data leak was reported to us', 30);
  checks := checks + 8;
  fails := fails || pg_temp.t179_is('1open', r->>'open', 'true');
  fails := fails || pg_temp.t179_is('1rows', (select count(*)::text from public.gym_alerts where kind = 'support_open' and gym_id in (ga, ga2, gb, gz)), '2');
  select string_agg(distinct a.audience || '/' || a.urgent || '/' || a.route || '/' || a.line, ' | ') into bad
    from public.gym_alerts a where a.gym_id = ga and a.kind = 'support_open';
  fails := fails || pg_temp.t179_is('1line', bad,
    'owner/true//feedback/MettleUp opened the records of T179 Gym One for 30 minutes in an emergency, only to read them. See why under MettleUp access.');
  select string_agg(distinct a.audience || '/' || a.urgent || '/' || a.route || '/' || a.line, ' | ') into bad
    from public.gym_alerts a where a.gym_id = ga2 and a.kind = 'support_open';
  fails := fails || pg_temp.t179_is('1branchline', bad,
    'owner/true//feedback/MettleUp opened the records of T179 Gym One for 30 minutes in an emergency, only to read them. Open that gym to see why, under MettleUp access.');
  fails := fails || pg_temp.t179_is('1tag', (select string_agg(a.tag, ',' order by a.tag) from public.gym_alerts a where a.kind = 'support_open' and a.gym_id in (ga, ga2)),
    (select string_agg(x.t, ',' order by x.t) from (select 'support_open:' || h.grant_id || ':' || g.id as t
       from public.hq_grants h, unnest(array[ga, ga2]) as g(id) where h.gym_id = ga and h.opened_by = 'hq') x));
  fails := fails || pg_temp.t179_is('1owner', pg_temp.t179_bell(ko, 'open'), 'support_open:action');
  fails := fails || pg_temp.t179_is('1branch', pg_temp.t179_bell(ka2, 'open'), 'support_open:action');
  fails := fails || pg_temp.t179_is('1number', public.owner_alert_list(ko)->>'count', '1');

  -- 2. The desk, a trainer and another gym do not see it.
  checks := checks + 3;
  fails := fails || pg_temp.t179_is('2desk', pg_temp.t179_bell(kd, 'open'), '');
  fails := fails || pg_temp.t179_is('2trainer', pg_temp.t179_bell(kt, 'open'), '');
  fails := fails || pg_temp.t179_is('2other', pg_temp.t179_bell(kb, 'open'), '');

  -- 3. The pop-up: its own title, to the owner's browser only. Every other kind keeps its title.
  perform public._alert(ga, 'shop_order', 't179-o1', 't179:o1', 'owner', true, 'New shop order 7 from Neha. Get it ready on Shop.', '/shop');
  r := public.hq_panel_push_instant(40);
  checks := checks + 1;
  fails := fails || pg_temp.t179_is('3push',
    (select string_agg(right(x->>'endpoint', 6) || '/' || (x->>'title') || '/' || (x->>'route'), ',' order by x->>'route')
       from jsonb_array_elements(r->'sends') x where x->>'endpoint' like '%t179-browser%'),
    'own001/' || title || '//feedback,own001/MettleUp: news from your members//shop');
  delete from public.gym_alerts where tag = 't179:o1';

  -- 4. Opened by the owner: no alert, and the window is in the list as before.
  r := public.owner_hq_grant(ko);
  checks := checks + 2;
  fails := fails || pg_temp.t179_is('4noalert', (select count(*)::text from public.gym_alerts where kind = 'support_open'
    and tag like '%' || coalesce((select h.grant_id::text from public.hq_grants h where h.gym_id = ga and h.opened_by = 'gym'), '?') || '%'), '0');
  fails := fails || pg_temp.t179_is('4list', (select count(*)::text from jsonb_array_elements(public.owner_hq_access(ko)->'grants')), '2');

  -- 5. The same refusals as before, with no alert.
  select count(*) into n from public.gym_alerts where kind = 'support_open' and gym_id in (ga, ga2, gb, gz);
  checks := checks + 5;
  fails := fails || pg_temp.t179_is('5reason', pg_temp.t179_try(format('select public.hq_open_emergency(%L, %L, %L, %L, 15)', hq, ga, 'legal', 'short')), 'NEED_REASON');
  fails := fails || pg_temp.t179_is('5minutes', pg_temp.t179_try(format('select public.hq_open_emergency(%L, %L, %L, %L, 90)', hq, ga, 'legal', 'Police letter dated 22 Oct')), 'INVALID');
  fails := fails || pg_temp.t179_is('5kind', pg_temp.t179_try(format('select public.hq_open_emergency(%L, %L, %L, %L, 15)', hq, ga, 'curious', 'Just wanted to look around')), 'INVALID');
  fails := fails || pg_temp.t179_is('5gone', pg_temp.t179_try(format('select public.hq_open_emergency(%L, %L, %L, %L, 15)', hq, gen_random_uuid(), 'legal', 'Police letter dated 22 Oct')), 'GONE');
  fails := fails || pg_temp.t179_is('5none', (select count(*)::text from public.gym_alerts where kind = 'support_open' and gym_id in (ga, ga2, gb, gz)) || ' of ' || n, '2 of 2');

  -- 6. Opened again the same day: a second line. A gym with nobody signed up: the opening works, the row is there.
  perform public.hq_open_emergency(hq, ga, 'legal', 'A second look on the same day', 15);
  r := public.hq_open_emergency(hq, gz, 'other', 'A gym with nobody signed up', 60);
  checks := checks + 3;
  fails := fails || pg_temp.t179_is('6second', (select count(*)::text from public.gym_alerts where kind = 'support_open' and gym_id = ga), '2');
  fails := fails || pg_temp.t179_is('6nobody', (r->>'open') || '/' || (select count(*) from public.gym_alerts where gym_id = gz and kind = 'support_open'), 'true/1');
  fails := fails || pg_temp.t179_is('6audit', (select count(*)::text from public.hq_audit where gym_id = ga and action = 'support_open'), '2');

  -- 7. HQ closes it early, as before.
  perform public.hq_end_access(hq, ga);
  checks := checks + 1;
  fails := fails || pg_temp.t179_is('7closed', pg_temp.t179_try(format('select public.hq_gym_records(%L, %L, %L)', hq, ga, 'member')), 'NO_ACCESS');

  -- 8. Not opened for 8 days: still in the bell, not in History.
  delete from public.gym_alerts where kind = 'support_open' and gym_id = ga
    and alert_id <> (select a.alert_id from public.gym_alerts a where a.kind = 'support_open' and a.gym_id = ga order by a.line limit 1);
  update public.gym_alerts set created_at = now() - interval '8 days' where kind = 'support_open' and gym_id = ga;
  checks := checks + 2;
  fails := fails || pg_temp.t179_is('8open', pg_temp.t179_bell(ko, 'open'), 'support_open:action');
  fails := fails || pg_temp.t179_is('8history', pg_temp.t179_bell(ko, 'history'), '');

  -- 9. The owner opens it: out of the bell and its number, into History. Another owner still sees it. Any other job
  --    (a changed PIN) stays in the bell after it was opened.
  perform public._alert(ga, 'pin_reset', s_d::text, 't179:pin', 'owner', true, 'Desk Dev''s PIN was reset with a WhatsApp code.', '/settings/people');
  select a.alert_id into one from public.gym_alerts a where a.kind = 'support_open' and a.gym_id = ga;
  -- As the panel does it: the open bell reads the line first, then the tap opens it.
  perform public.owner_alerts_read(ko, array[one]);
  r := public.owner_alert_opened(ko, one);
  checks := checks + 6;
  fails := fails || pg_temp.t179_is('9answer', r->>'opened', 'true');
  fails := fails || pg_temp.t179_is('9open', pg_temp.t179_bell(ko, 'open'), 'pin_reset:action');
  fails := fails || pg_temp.t179_is('9history', pg_temp.t179_bell(ko, 'history'), 'support_open:removed');
  fails := fails || pg_temp.t179_is('9number', public.owner_alert_list(ko)->>'count', '1');
  fails := fails || pg_temp.t179_is('9second', pg_temp.t179_bell(ko2, 'open'), 'pin_reset:action,support_open:action');
  perform public.owner_alert_opened(ko, (select a.alert_id from public.gym_alerts a where a.tag = 't179:pin'));
  fails := fails || pg_temp.t179_is('9pin', pg_temp.t179_bell(ko, 'open'), 'pin_reset:action');

  -- 10. The alert cannot be written: the records do not open, and nothing is left behind.
  alter table public.gym_alerts add constraint t179_no_alert check (kind <> 'support_open') not valid;
  select count(*) into n from public.hq_grants where gym_id = gb;
  checks := checks + 2;
  fails := fails || pg_temp.t179_is('10refused',
    (pg_temp.t179_try(format('select public.hq_open_emergency(%L, %L, %L, %L, 15)', hq, gb, 'legal', 'Police letter dated 22 Oct')) like '%t179_no_alert%')::text, 'true');
  fails := fails || pg_temp.t179_is('10closed', (select count(*)::text from public.hq_grants where gym_id = gb) || '/'
    || pg_temp.t179_try(format('select public.hq_gym_records(%L, %L, %L)', hq, gb, 'member')), n || '/NO_ACCESS');
  alter table public.gym_alerts drop constraint t179_no_alert;

  -- 11. The copy: no PIN (0193: also no waiting PIN) and no sign-in code, also not in base64; the names under leftOut; every other table is in it.
  insert into public.gym_staff_pins(staff_id, pin_hash) values (s_d, 't179-pin-hash-in-no-copy');
  insert into public.gym_signin_codes(staff_id, code_hash, expires_at) values (s_d, 't179-code-in-no-copy'::bytea, now() + interval '30 minutes');
  insert into public.gym_new_pin_waits(key_hash, staff_id, phone, pin_hash, starts_at, ends_at)
    values ('t179-wait-key'::bytea, s_d, '9000000179', 't179-waiting-pin-in-no-copy', now() + interval '1 day', now() + interval '3 days');
  snap := public._hq_backup_build();
  checks := checks + 8;
  fails := fails || pg_temp.t179_is('11format', snap->>'format', 'mettleup-backup-2');
  fails := fails || pg_temp.t179_is('11leftOut', snap->>'leftOut', '["gym_new_pin_waits", "gym_signin_codes", "gym_staff_pins"]');
  -- The other way of the copy (0188, in pieces) leaves the same tables out.
  fails := fails || pg_temp.t179_is('11pieces', (select (string_agg(p, '')::jsonb)->>'leftOut' || (position('t179-waiting-pin' in string_agg(p, '')) > 0)::text
    from public._hq_backup_pieces(6000000) as p), '["gym_new_pin_waits", "gym_signin_codes", "gym_staff_pins"]false');
  select string_agg(p.part || '.' || t.name, ',' order by p.part, t.name) into bad
    from unnest(array['tables', 'counts', 'b64']) as p(part), unnest(array['gym_new_pin_waits', 'gym_signin_codes', 'gym_staff_pins']) as t(name)
   where snap->p.part ? t.name;
  fails := fails || pg_temp.t179_is('11parts', coalesce(bad, ''), '');
  fails := fails || pg_temp.t179_is('11values', (position('t179-pin-hash-in-no-copy' in snap::text) > 0 or position('t179-waiting-pin-in-no-copy' in snap::text) > 0
    or position(encode('t179-code-in-no-copy'::bytea, 'base64') in snap::text) > 0
    or position(encode('t179-code-in-no-copy'::bytea, 'hex') in snap::text) > 0)::text, 'false');
  select string_agg(c.relname, ',' order by c.relname) into bad
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition and not snap->'tables' ? c.relname::text;
  fails := fails || pg_temp.t179_is('11others', bad, 'gym_new_pin_waits,gym_signin_codes,gym_staff_pins');
  -- "Forgot PIN" needs last_seen_at after a restore, so the sign-ins stay in the copy.
  fails := fails || pg_temp.t179_is('11sessions', (jsonb_array_length(snap->'tables'->'gym_sessions') >= 6)::text, 'true');
  select proconfig into cfg from pg_proc where oid = 'public.hq_backup_snapshot()'::regprocedure;
  fails := fails || pg_temp.t179_is('11limit', ('statement_timeout=8s' = any(coalesce(cfg, '{}')))::text, 'true');

  -- 12. Every column that sounds like a secret is in a left-out table, or is on this list with its reason.
  select string_agg(c.table_name || '.' || c.column_name, ', ' order by c.table_name, c.column_name) into bad
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
   where c.table_schema = 'public'
     and c.column_name ~* '(secret|token|hash|pin|key|code|auth|p256dh)'
     and not coalesce(snap->'leftOut' ? c.table_name::text, false)
     and c.table_name || '.' || c.column_name not in (
       'app_config.key',                       -- the name of a setting, not a secret
       'gym_friend_invites.code',              -- the invite code that a member gives to friends
       'gym_friend_referrals.code',            -- the same invite code, on the friend's row
       'gym_known_browsers.key_hash',          -- the same hash as in gym_sessions; a restore ends each open sign-in
       'gym_known_browsers.mark_hash',         -- only a hash of a long random mark; the mark itself is in the browser only
       'gym_members.key_hash',                 -- only a hash of a long random key; without it each member's app must join again
       'gym_members.join_hash',                -- only a hash of a random join number, of use for one day
       'gym_message_to.due_key',               -- a sum of what was due, to see that it changed; opens nothing, empty after 90 days
       'gym_owner_keys.key_hash',              -- only a hash of a long random key; a very old owner key must still open its gym
       'gym_sessions.key_hash',                -- only a hash of 24 random bytes, and a restore ends each open sign-in
       'gym_stopped_told.member_key',          -- the id of a member's record, not a secret; without it each old name is told again
       'gym_terms_acceptance.ip_hash',         -- only a hash; it is the proof that the gym accepted the terms
       'gym_web_push.key_hash',                -- only a hash of the sign-in's long random key
       'gym_web_push.p256dh',                  -- a browser's public key; a push also needs our own private push key
       'gym_web_push.auth',                    -- a push also needs our own private push key, which is not in the database
       'gyms.join_code',                       -- printed on the gym's poster
       'hq_delete_requests.join_code',         -- the same poster code
       'join_tickets.ticket_hash',             -- only a hash of a random join ticket
       'member_desk_reveals.phone_hash',       -- finds the row of a number; the numbers themselves are in the copy
       'member_push_tokens.token',             -- a push also needs our own Google key, which is not in the database
       'once_keys.key',                        -- a random number that stops the same save from running twice
       'phone_backups.code',                   -- finds a member's account; opening it needs a WhatsApp proof
       'phone_backups.name_key',               -- compares a name; opens nothing without a WhatsApp proof
       'phone_code_settings.secret',           -- finds each member's account after a restore; its split is its own change (F552)
       'phone_code_settings.owner_test_codes', -- the coded test numbers of the owner of MettleUp
       'phone_name_tries.code',                -- the same coded number as in phone_backups
       'plus_purchases.token',                 -- Google's name of a purchase; using it needs our own Play key
       'plus_purchases.token_hash',            -- only a hash of the same
       'push_jobs.after_token',                -- how far a push job has come; see member_push_tokens.token
       'qa_gym_key.key_hash',                  -- only a hash; the key of our own test robot
       'receipt_links.phone_hash',             -- only a hash of the number together with the link's random ticket
       'receipt_links.ticket_hash');           -- only a hash of a random ticket; without it a sent link stops after a restore
  checks := checks + 1;
  if bad is not null then
    fails := fails || ' 12:may these be in the nightly copy? Write the reason in this list, or leave the table out: ' || bad;
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
