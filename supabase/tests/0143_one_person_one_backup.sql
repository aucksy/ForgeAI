-- "One person keeps one backup; a recycled number never opens the old owner's workouts" test (0143, R-808 slice 1).
-- Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS
-- ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Before 0143 it fails at the first call (phone_account_open, phone_account_link, phone_backups do not exist).
-- Fake numbers only (90000 991xx); the secret here is a test value.

create or replace function pg_temp.t143_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t143_proof(p_phone text, p_nonce text) returns text
  language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.member.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;

create or replace function pg_temp.t143_code(p_phone text) returns text
  language sql as $$
  select substr(encode(extensions.hmac('account:' || p_phone, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex'), 1, 40)
$$;

-- An auth account as the Edge Function (or Google sign-in) makes it.
create or replace function pg_temp.t143_user(p_email text, p_name_key text) returns uuid
  language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at, last_sign_in_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          jsonb_build_object('via', 'phone', 'name_key', p_name_key), now(), now(), now());
  return v;
end $$;

-- Make every backup of a number look unused (by number) for 120 days.
create or replace function pg_temp.t143_age(p_phone text) returns void
  language sql as $$
  update public.phone_backups set last_proved_at = now() - interval '120 days' where code = pg_temp.t143_code(p_phone)
$$;

-- Act as a signed-in account (null = nobody signed in).
create or replace function pg_temp.t143_as(p_user uuid) returns void
  language sql as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '{"role":"anon"}' else format('{"role":"authenticated","sub":"%s"}', p_user) end, true)
$$;

do $$
declare
  a_ph text := '9000099101'; d1_ph text := '9000099102'; d2_ph text := '9000099103'; e_ph text := '9000099104';
  f_ph text := '9000099105'; g2_ph text := '9000099106'; g3_ph text := '9000099107'; k_ph text := '9000099108';
  l_ph text := '9000099109';
  r jsonb; r2 jsonb; fails text := ''; checks int := 0; n int := 0;
  base text; u uuid; u1 uuid; u2 uuid; gf uuid; gh uuid; gi uuid; own uuid; kid uuid; phu uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  nbsp text := chr(160);
begin
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');

  -- 0. Name cleaning: titles, every space kind, dots, case; first word; a title alone stays.
  checks := checks + 1; fails := fails || pg_temp.t143_is('0dr', public._person_name_clean('  Dr. ASHA  Rao'), 'asha');
  checks := checks + 1; fails := fails || pg_temp.t143_is('0nbsp', public._person_name_clean('Shri' || nbsp || 'Ravi'), 'ravi');
  checks := checks + 1; fails := fails || pg_temp.t143_is('0dot', public._person_name_clean('Mrs.Meena'), 'meena');
  checks := checks + 1; fails := fails || pg_temp.t143_is('0two', public._person_name_clean('Smt  Kumari Nisha'), 'nisha');
  checks := checks + 1; fails := fails || pg_temp.t143_is('0zw', public._person_name_clean(chr(8203) || 'Vik' || chr(9) || 'Shah'), 'vik');
  checks := checks + 1; fails := fails || pg_temp.t143_is('0alone', public._person_name_clean('Shri'), 'shri');
  checks := checks + 1; fails := fails || pg_temp.t143_is('0empty', public._person_name_clean(' Mr. '), 'mr');

  -- 1. A first sign-in: a new backup to make (m-<code>@), one row for the number, no number in the e-mail.
  r := public.phone_account_open(pg_temp.t143_proof(a_ph, repeat('a', 32)), 'Asha Rao');
  base := 'm-' || pg_temp.t143_code(a_ph) || '@phone.mettleup.fit';
  checks := checks + 1; fails := fails || pg_temp.t143_is('1email', r->>'email', base);
  checks := checks + 1; fails := fails || pg_temp.t143_is('1create', r->>'create', 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('1linked', r->>'linked', 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('1rows',
    (select count(*) from public.phone_backups where code = pg_temp.t143_code(a_ph))::text, '1');

  -- 2. Used (proved) 3 days ago: reopened whatever name is typed; no try counted.
  u := pg_temp.t143_user(base, r->>'name_key');
  update public.phone_backups set last_proved_at = now() - interval '3 days' where email = base;
  r2 := public.phone_account_open(pg_temp.t143_proof(a_ph, repeat('b', 32)), 'Someone');
  checks := checks + 1; fails := fails || pg_temp.t143_is('2email', r2->>'email', base);
  checks := checks + 1; fails := fails || pg_temp.t143_is('2create', r2->>'create', 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('2clock',
    (select (last_proved_at > now() - interval '1 minute')::text from public.phone_backups where email = base), 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('2notry',
    (select count(*) from public.phone_name_tries where code = pg_temp.t143_code(a_ph))::text, '0');

  -- 3. Q3: unused 120 days, another name -> NAME_CHECK (no new backup); 3 wrong a day, the 4th refused even if right.
  r := public.phone_account_open(pg_temp.t143_proof(d1_ph, repeat('c', 32)), 'Ravi');
  u := pg_temp.t143_user(r->>'email', r->>'name_key');
  perform pg_temp.t143_age(d1_ph);
  r2 := public.phone_account_open(pg_temp.t143_proof(d1_ph, repeat('d', 32)), 'Meena');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3ask', r2->>'error', 'NAME_CHECK');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3left2', r2->>'tries_left', '2');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3noemail', r2->>'email', null);
  r2 := public.phone_account_open(pg_temp.t143_proof(d1_ph, repeat('e', 32)), 'Sita');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3left1', r2->>'tries_left', '1');
  r2 := public.phone_account_open(pg_temp.t143_proof(d1_ph, repeat('f', 32)), 'Rav');   -- one letter off: not a match
  checks := checks + 1; fails := fails || pg_temp.t143_is('3left0', r2->>'tries_left', '0');
  r2 := public.phone_account_open(pg_temp.t143_proof(d1_ph, repeat('1', 32)), 'Ravi');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3toomany', r2->>'error', 'TOO_MANY');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3onerow',
    (select count(*) from public.phone_backups where code = pg_temp.t143_code(d1_ph))::text, '1');
  checks := checks + 1; fails := fails || pg_temp.t143_is('3stillstale',
    (select (last_proved_at < now() - interval '90 days')::text from public.phone_backups where code = pg_temp.t143_code(d1_ph)), 'true');

  -- 4. Q3: a wrong name, then the right one with a title, a non-breaking space and capitals -> the old backup opens.
  r := public.phone_account_open(pg_temp.t143_proof(d2_ph, repeat('2', 32)), 'Ravi');
  u := pg_temp.t143_user(r->>'email', r->>'name_key');
  perform pg_temp.t143_age(d2_ph);
  r2 := public.phone_account_open(pg_temp.t143_proof(d2_ph, repeat('3', 32)), 'Meena');
  checks := checks + 1; fails := fails || pg_temp.t143_is('4ask', r2->>'error', 'NAME_CHECK');
  r2 := public.phone_account_open(pg_temp.t143_proof(d2_ph, repeat('4', 32)), 'Mr.' || nbsp || 'RAVI');
  checks := checks + 1; fails := fails || pg_temp.t143_is('4back', r2->>'email', r->>'email');
  checks := checks + 1; fails := fails || pg_temp.t143_is('4create', r2->>'create', 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('4clock',
    (select (last_proved_at > now() - interval '1 minute')::text from public.phone_backups where email = r->>'email'), 'true');

  -- 5. "Start a new backup": only when stale; a new -1 backup; the old one is not cut off (reachable by name later).
  r := public.phone_account_open(pg_temp.t143_proof(e_ph, repeat('5', 32)), 'Ravi');
  u1 := pg_temp.t143_user(r->>'email', r->>'name_key');
  perform pg_temp.t143_age(e_ph);
  r2 := public.phone_account_open(pg_temp.t143_proof(e_ph, repeat('6', 32)), 'Meena', 'new');
  checks := checks + 1; fails := fails || pg_temp.t143_is('5new', ((r2->>'email') ~ '^m-[0-9a-f]{40}-1@phone\.mettleup\.fit$')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('5create', r2->>'create', 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('5oldkept',
    (select (retired_at is null)::text from public.phone_backups where email = r->>'email'), 'true');
  u2 := pg_temp.t143_user(r2->>'email', r2->>'name_key');
  -- 'new' while the newest is in use: no second new backup, the newest opens.
  r := public.phone_account_open(pg_temp.t143_proof(e_ph, repeat('7', 32)), 'Gita', 'new');
  checks := checks + 1; fails := fails || pg_temp.t143_is('5nosecond', r->>'email', r2->>'email');
  checks := checks + 1; fails := fails || pg_temp.t143_is('5rows',
    (select count(*) from public.phone_backups where code = pg_temp.t143_code(e_ph))::text, '2');
  -- The old owner's name with 'old' reaches the OLDER backup (newest first, every backup the number opened).
  r := public.phone_account_open(pg_temp.t143_proof(e_ph, repeat('8', 32)), 'ravi', 'old');
  checks := checks + 1; fails := fails || pg_temp.t143_is('5old',
    r->>'email', (select email from auth.users where id = u1));
  checks := checks + 1; fails := fails || pg_temp.t143_is('5badchoice',
    public.phone_account_open(pg_temp.t143_proof(e_ph, repeat('9', 32)), 'ravi', 'drop')->>'error', 'BAD_CHOICE');

  -- 6. Q1 + critic 1: a Google member adds the number; the number then opens the Google backup. 120 days of Google
  --    sign-ins and saved copies, no number sign-in: a new phone proving the number gets the name question.
  r := public.phone_account_open(pg_temp.t143_proof(f_ph, repeat('a', 31) || '1'), 'Asha');   -- an empty number backup
  gf := pg_temp.t143_user('g143-f@example.test', null);
  perform pg_temp.t143_as(gf);
  r2 := public.phone_account_link(pg_temp.t143_proof(f_ph, repeat('a', 31) || '2'), 'Asha');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t143_is('6link', r2->>'linked', 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6other', r2->>'other_backup', '0');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6emptyretired',
    (select (retired_at is not null)::text from public.phone_backups where email = r->>'email'), 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6notdeleted',
    (select count(*) from public.phone_backups where email = r->>'email')::text, '1');
  r := public.phone_account_open(pg_temp.t143_proof(f_ph, repeat('a', 31) || '3'), 'Asha');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6opens', r->>'email', 'g143-f@example.test');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6opencreate', r->>'create', 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6openlinked', r->>'linked', 'true');
  perform pg_temp.t143_age(f_ph);
  update auth.users set last_sign_in_at = now() where id = gf;
  insert into public.member_items(member_id, kind, item_id, data, edited_at, saved_at)
    values (gf, 'w', 't143-w1', '[]', 1, now());
  r := public.phone_account_open(pg_temp.t143_proof(f_ph, repeat('a', 31) || '4'), 'Bala');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6critic1', r->>'error', 'NAME_CHECK');
  r := public.phone_account_open(pg_temp.t143_proof(f_ph, repeat('a', 31) || '5'), 'Asha');
  checks := checks + 1; fails := fails || pg_temp.t143_is('6rightname', r->>'email', 'g143-f@example.test');

  -- 7. A number backup with a saved copy, or with a Plus purchase, is never retired by a link (counted instead).
  r := public.phone_account_open(pg_temp.t143_proof(g2_ph, repeat('b', 31) || '1'), 'Hari');
  u := pg_temp.t143_user(r->>'email', r->>'name_key');
  insert into public.member_items(member_id, kind, item_id, data, edited_at) values (u, 'w', 't143-w2', '[]', 1);
  gh := pg_temp.t143_user('g143-h@example.test', null);
  perform pg_temp.t143_as(gh);
  r2 := public.phone_account_link(pg_temp.t143_proof(g2_ph, repeat('b', 31) || '2'), 'Hari');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t143_is('7other', r2->>'other_backup', '1');
  checks := checks + 1; fails := fails || pg_temp.t143_is('7kept',
    (select (retired_at is null)::text from public.phone_backups where email = r->>'email'), 'true');
  r := public.phone_account_open(pg_temp.t143_proof(g3_ph, repeat('b', 31) || '3'), 'Hari');
  u := pg_temp.t143_user(r->>'email', r->>'name_key');
  insert into public.plus_purchases(token_hash, token, kind, state, user_id) values ('t143-hash', 't143-token', 'lifetime', 'active', u);
  perform pg_temp.t143_as(gh);
  r2 := public.phone_account_link(pg_temp.t143_proof(g3_ph, repeat('b', 31) || '4'), 'Hari');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t143_is('7plus', r2->>'other_backup', '1');
  checks := checks + 1; fails := fails || pg_temp.t143_is('7pluskept',
    (select (retired_at is null)::text from public.phone_backups where email = r->>'email'), 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('7plusrow',
    (select count(*) from public.plus_purchases where token_hash = 't143-hash')::text, '1');
  -- One number per account: linking g3 replaced g2 for this account.
  checks := checks + 1; fails := fails || pg_temp.t143_is('7replaced',
    (select (retired_at is not null)::text from public.phone_backups where via = 'link' and user_id = gh
       and code = pg_temp.t143_code(g2_ph)), 'true');

  -- 8. Refusals: a number another account added in the last 90 days; a staff login; a number account; nobody signed in.
  gi := pg_temp.t143_user('g143-i@example.test', null);
  perform pg_temp.t143_as(gi);
  r := public.phone_account_link(pg_temp.t143_proof(g3_ph, repeat('c', 31) || '1'), 'Ira');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8taken', r->>'error', 'NUMBER_TAKEN');
  own := pg_temp.t143_user('g143-owner@example.test', null);
  insert into public.profiles(id, role) values (own, 'owner');
  perform pg_temp.t143_as(own);
  r := public.phone_account_link(pg_temp.t143_proof(l_ph, repeat('c', 31) || '2'), 'Om');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8staff', r->>'error', 'STAFF_LOGIN');
  phu := (select id from auth.users where email = 'm-' || pg_temp.t143_code(a_ph) || '@phone.mettleup.fit');
  perform pg_temp.t143_as(phu);
  r := public.phone_account_link(pg_temp.t143_proof(l_ph, repeat('c', 31) || '3'), 'Asha');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8phone', r->>'error', 'PHONE_ACCOUNT');
  perform pg_temp.t143_as(null);
  r := public.phone_account_link(pg_temp.t143_proof(l_ph, repeat('c', 31) || '4'), 'Asha');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8signin', r->>'error', 'SIGN_IN');
  perform pg_temp.t143_as(gi);
  r := public.phone_account_link('v1.member.' || l_ph || '.9999999999.' || repeat('c', 32) || '.' || repeat('0', 64), 'Ira');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8proof', r->>'error', 'BAD_PROOF');
  r := public.phone_account_link(pg_temp.t143_proof(l_ph, repeat('c', 31) || '5'), '  ');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8noname', r->>'error', 'NO_NAME');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t143_is('8nolinkrows',
    (select count(*) from public.phone_backups where code = pg_temp.t143_code(l_ph))::text, '0');
  r := public.phone_account_open(pg_temp.t143_proof(l_ph, repeat('c', 31) || '6'), '');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8opennoname', r->>'error', 'NO_NAME');
  r := public.phone_account_open('v1.member.' || l_ph || '.9999999999.' || repeat('d', 32) || '.' || repeat('0', 64), 'Ira');
  checks := checks + 1; fails := fails || pg_temp.t143_is('8openproof', r->>'error', 'BAD_PROOF');

  -- 9. One free month per number: a new backup of the number keeps the old backup's free-month first day.
  r := public.phone_account_open(pg_temp.t143_proof(k_ph, repeat('e', 31) || '1'), 'Kiran');
  u1 := pg_temp.t143_user(r->>'email', r->>'name_key');
  insert into public.member_plus_trials(user_id, started_on) values (u1, today - 20);
  perform pg_temp.t143_age(k_ph);
  r2 := public.phone_account_open(pg_temp.t143_proof(k_ph, repeat('e', 31) || '2'), 'Neha', 'new');
  u2 := pg_temp.t143_user(r2->>'email', r2->>'name_key');
  insert into public.member_plus_trials(user_id, started_on) values (u2, today);
  checks := checks + 1; fails := fails || pg_temp.t143_is('9nosecond',
    (select started_on::text from public.member_plus_trials where user_id = u2), (today - 20)::text);
  checks := checks + 1; fails := fails || pg_temp.t143_is('9oldkept',
    (select started_on::text from public.member_plus_trials where user_id = u1), (today - 20)::text);
  -- An account with no number backup at all is untouched by the rule.
  u := pg_temp.t143_user('g143-k@example.test', null);
  insert into public.member_plus_trials(user_id, started_on) values (u, today);
  checks := checks + 1; fails := fails || pg_temp.t143_is('9plain',
    (select started_on::text from public.member_plus_trials where user_id = u), today::text);

  -- 10. Under 18: deleting the child's account leaves no row of its number and no try row behind.
  kid := pg_temp.t143_user('g143-kid@example.test', null);
  perform pg_temp.t143_as(kid);
  r := public.phone_account_link(pg_temp.t143_proof(l_ph, repeat('f', 31) || '1'), 'Kabir');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform pg_temp.t143_age(l_ph);
  r := public.phone_account_open(pg_temp.t143_proof(l_ph, repeat('f', 31) || '2'), 'Other');
  checks := checks + 1; fails := fails || pg_temp.t143_is('10ask', r->>'error', 'NAME_CHECK');
  perform pg_temp.t143_as(kid);
  perform public.member_under18_delete();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t143_is('10rows',
    (select count(*) from public.phone_backups where code = pg_temp.t143_code(l_ph))::text, '0');
  checks := checks + 1; fails := fails || pg_temp.t143_is('10tries',
    (select count(*) from public.phone_name_tries where code = pg_temp.t143_code(l_ph))::text, '0');

  -- 11. Who may call what: the number sign-in only by the server; the link only signed in; the tables by nobody.
  checks := checks + 1; fails := fails || pg_temp.t143_is('11openanon',
    has_function_privilege('anon', 'public.phone_account_open(text, text, text)', 'execute')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('11openauth',
    has_function_privilege('authenticated', 'public.phone_account_open(text, text, text)', 'execute')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('11openservice',
    has_function_privilege('service_role', 'public.phone_account_open(text, text, text)', 'execute')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('11linkanon',
    has_function_privilege('anon', 'public.phone_account_link(text, text)', 'execute')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('11linkauth',
    has_function_privilege('authenticated', 'public.phone_account_link(text, text)', 'execute')::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t143_is('11table',
    has_table_privilege('authenticated', 'public.phone_backups', 'select')::text, 'false');
  checks := checks + 1; fails := fails || pg_temp.t143_is('11tries',
    has_table_privilege('anon', 'public.phone_name_tries', 'select')::text, 'false');

  -- 12. The proof is only looked at, never used up (it still joins the gym afterwards, as in 0099).
  checks := checks + 1; fails := fails || pg_temp.t143_is('12notused',
    (select count(*) from public.phone_proofs_used where nonce = repeat('a', 32))::text, '0');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
