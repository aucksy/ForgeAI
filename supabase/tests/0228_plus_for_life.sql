-- "MettleUp Plus free for life for the first 200 members who finish 4 workouts" test (0228, R-1405, F617).
-- Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS
-- ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Before 0228 it fails at once ("0228 not there"). Fake numbers only (90000 992xx); made-up accounts and coded numbers.
-- Two phones at the same moment: scripts/ci/plus_life_race.sh (one transaction cannot show it).

create or replace function pg_temp.t228_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

create or replace function pg_temp.t228_code(p_phone text) returns text
  language sql as $$
  select substr(encode(extensions.hmac('account:' || p_phone, 'test-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex'), 1, 40)
$$;

-- An account made p_age ago.
create or replace function pg_temp.t228_user(p_email text, p_age interval default interval '10 days') returns uuid
  language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users(id, instance_id, aud, role, email, created_at, updated_at, last_sign_in_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email, now() - p_age, now(), now());
  return v;
end $$;

-- p_n finished workouts of 30 minutes, one each hour from p_from on, in the form the phone sends.
create or replace function pg_temp.t228_w(p_n int, p_from timestamptz default now() - interval '3 days') returns jsonb
  language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('i', 'w' || g, 's', ms + g * 3600000 + 123, 'e', ms + g * 3600000 + 1800123) order by g), '[]')
    from generate_series(1, p_n) g, (select (extract(epoch from p_from) * 1000)::bigint as ms) m
$$;

-- Ask as the phone does: the signed-in role, with only the rights that role has.
create or replace function pg_temp.t228_ask(p_user uuid, p_workouts jsonb, p_shown boolean default false) returns jsonb
  language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', p_user), true);
  set local role authenticated;
  v := public.member_plus_life_ask(p_workouts, p_shown);
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return v;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return jsonb_build_object('raised', sqlerrm);
end $$;

create or replace function pg_temp.t228_taken() returns text
  language sql as $$ select taken::text from public.plus_life_offer where id $$;

create or replace function pg_temp.t228_offer(p_on boolean, p_taken int) returns void
  language sql as $$ update public.plus_life_offer set is_on = p_on, places = 200, taken = p_taken where id $$;

create or replace function pg_temp.t228_gift(p_user uuid) returns text
  language sql as $$ select (select via from public.member_plus_life where user_id = p_user) $$;

do $$
declare
  a uuid; b uuid; c uuid; d uuid; u uuid; kept uuid; kept0 uuid; kid uuid; other uuid;
  r jsonb; w jsonb; e text; n int; line0 bigint; fails text := ''; checks int := 0;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  day10 date := ((now() - interval '10 days') at time zone 'Asia/Kolkata')::date;
  midnight timestamptz;
  n1 text := pg_temp.t228_code('9000099201'); n2 text := pg_temp.t228_code('9000099202');
  n3 text := pg_temp.t228_code('9000099203'); n4 text := pg_temp.t228_code('9000099204');
begin
  if to_regclass('public.plus_life_offer') is null or to_regprocedure('public.member_plus_life_ask(jsonb, boolean)') is null then
    raise exception 'RESULT FAIL: 0228 not there (plus_life_offer, member_plus_life_ask)';
  end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('test-secret-0123456789abcdef0123456789abcdef');

  -- 0. A new offer has 200 places and is off; there is one row.
  checks := checks + 1; fails := fails || pg_temp.t228_is('0off', (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'plus_life_offer' and column_name = 'is_on'), 'false');
  checks := checks + 1; fails := fails || pg_temp.t228_is('0places', (select column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'plus_life_offer' and column_name = 'places'), '200');
  checks := checks + 1; fails := fails || pg_temp.t228_is('0row', (select count(*) from public.plus_life_offer)::text, '1');

  -- 1. The 4th workout with a place left: the gift, one place, "show the page".
  perform pg_temp.t228_offer(true, 137);
  a := pg_temp.t228_user('g228-a@example.test');
  r := pg_temp.t228_ask(a, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('1given', r::text,
    jsonb_build_object('ok', true, 'state', 'given', 'givenOn', today, 'show', true)::text);
  checks := checks + 1; fails := fails || pg_temp.t228_is('1taken', pg_temp.t228_taken(), '138');
  checks := checks + 1; fails := fails || pg_temp.t228_is('1via', pg_temp.t228_gift(a), 'count');

  -- 2. The same account again, also from a phone with no workouts: the same gift, no second place.
  r := pg_temp.t228_ask(a, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('2again', r->>'state', 'given');
  r := pg_temp.t228_ask(a, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('2again4', r->>'state', 'given');
  checks := checks + 1; fails := fails || pg_temp.t228_is('2taken', pg_temp.t228_taken(), '138');

  -- 3. The page was shown: "show" goes false for every phone, and the first moment is kept.
  r := pg_temp.t228_ask(a, '[]', true);
  checks := checks + 1; fails := fails || pg_temp.t228_is('3shown', r->>'show', 'false');
  update public.member_plus_life set shown_at = now() - interval '2 days' where user_id = a;
  r := pg_temp.t228_ask(a, '[]', true);
  checks := checks + 1; fails := fails || pg_temp.t228_is('3once',
    (select (shown_at = now() - interval '2 days')::text from public.member_plus_life where user_id = a), 'true');
  r := pg_temp.t228_ask(a, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('3second phone', r->>'show', 'false');

  -- 4. Fewer than 4 that count: "open", the first day that counts, no place.
  b := pg_temp.t228_user('g228-b@example.test');
  r := pg_temp.t228_ask(b, pg_temp.t228_w(3));
  checks := checks + 1; fails := fails || pg_temp.t228_is('4three', r::text,
    jsonb_build_object('ok', true, 'state', 'open', 'since', day10, 'promise', true)::text);
  r := pg_temp.t228_ask(b, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('4none', r->>'state', 'open');
  -- One workout sent 4 times; 4 names for one start; one name for 4 starts.
  w := pg_temp.t228_w(1);
  r := pg_temp.t228_ask(b, w || w || w || w);
  checks := checks + 1; fails := fails || pg_temp.t228_is('4same', r->>'state', 'open');
  select jsonb_agg((w->0) || jsonb_build_object('i', 'x' || g)) into w from generate_series(1, 4) g;
  r := pg_temp.t228_ask(b, w);
  checks := checks + 1; fails := fails || pg_temp.t228_is('4same start', r->>'state', 'open');
  select jsonb_agg(x || '{"i": "one"}'::jsonb) into w from jsonb_array_elements(pg_temp.t228_w(4)) x;
  r := pg_temp.t228_ask(b, w);
  checks := checks + 1; fails := fails || pg_temp.t228_is('4same id', r->>'state', 'open');
  -- 11 rows are refused as a whole.
  r := pg_temp.t228_ask(b, pg_temp.t228_w(11));
  checks := checks + 1; fails := fails || pg_temp.t228_is('4eleven', r->>'state', 'open');

  -- 5. Bad rows never count and never raise an error.
  w := jsonb_set(pg_temp.t228_w(4), '{2,s}', to_jsonb(pg_temp.t228_w(4)->2->>'s'));   -- the start as text
  r := pg_temp.t228_ask(b, w);
  checks := checks + 1; fails := fails || pg_temp.t228_is('5text', r->>'state', 'open');
  w := jsonb_set(pg_temp.t228_w(4), '{1,e}', to_jsonb((pg_temp.t228_w(4)->1->>'s')::bigint - 1));   -- the end before the start
  r := pg_temp.t228_ask(b, w);
  checks := checks + 1; fails := fails || pg_temp.t228_is('5end', r->>'state', 'open');
  w := pg_temp.t228_w(3) || jsonb_build_array(jsonb_build_object('i', repeat('x', 65), 's', (pg_temp.t228_w(5)->4->>'s')::bigint,
                                                                 'e', (pg_temp.t228_w(5)->4->>'e')::bigint));
  r := pg_temp.t228_ask(b, w);
  checks := checks + 1; fails := fails || pg_temp.t228_is('5long id', r->>'state', 'open');
  foreach e in array array['{}', '"x"', '7', 'null', '[1, "a", null, []]', '[{}, {}, {}, {}]', '[{"i": {}, "s": true, "e": []}]'] loop
    r := pg_temp.t228_ask(b, e::jsonb);
    checks := checks + 1; fails := fails || pg_temp.t228_is('5' || e, coalesce(r->>'raised', r->>'state'), 'open');
  end loop;
  r := pg_temp.t228_ask(b, null, null);
  checks := checks + 1; fails := fails || pg_temp.t228_is('5null', coalesce(r->>'raised', r->>'state'), 'open');
  -- One bad row beside 4 good ones does not block the gift; 10 rows are fine.
  c := pg_temp.t228_user('g228-c@example.test');
  r := pg_temp.t228_ask(c, jsonb_set(pg_temp.t228_w(5), '{0,s}', '"bad"'));
  checks := checks + 1; fails := fails || pg_temp.t228_is('5one bad', r->>'state', 'given');
  c := pg_temp.t228_user('g228-c10@example.test');
  r := pg_temp.t228_ask(c, pg_temp.t228_w(10));
  checks := checks + 1; fails := fails || pg_temp.t228_is('5ten', r->>'state', 'given');
  checks := checks + 1; fails := fails || pg_temp.t228_is('5taken', pg_temp.t228_taken(), '140');

  -- 6. The first day: old workouts of a new account do not count; one day before it still counts, two do not.
  midnight := (day10::timestamp at time zone 'Asia/Kolkata');
  r := pg_temp.t228_ask(b, pg_temp.t228_w(4, midnight - interval '30 days'));
  checks := checks + 1; fails := fails || pg_temp.t228_is('6old', r->>'state', 'open');
  r := pg_temp.t228_ask(b, pg_temp.t228_w(4, midnight - interval '26 hours'));   -- the first one starts 1 hour before the limit
  checks := checks + 1; fails := fails || pg_temp.t228_is('6limit', r->>'state', 'open');
  r := pg_temp.t228_ask(b, pg_temp.t228_w(4, now() + interval '2 days'));
  checks := checks + 1; fails := fails || pg_temp.t228_is('6future', r->>'state', 'open');
  c := pg_temp.t228_user('g228-c1@example.test');
  r := pg_temp.t228_ask(c, pg_temp.t228_w(4, midnight - interval '25 hours'));   -- the first one starts on the limit
  checks := checks + 1; fails := fails || pg_temp.t228_is('6day before', r->>'state', 'given');
  -- A free month that began before the account: its first day counts.
  c := pg_temp.t228_user('g228-c2@example.test', interval '0 days');
  r := pg_temp.t228_ask(c, pg_temp.t228_w(4, now() - interval '20 days'));
  checks := checks + 1; fails := fails || pg_temp.t228_is('6new account', r->>'state', 'open');
  checks := checks + 1; fails := fails || pg_temp.t228_is('6since', r->>'since', today::text);
  insert into public.member_plus_trials(user_id, started_on) values (c, today - 25);
  r := pg_temp.t228_ask(c, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('6since trial', r->>'since', (today - 25)::text);
  r := pg_temp.t228_ask(c, pg_temp.t228_w(4, now() - interval '20 days'));
  checks := checks + 1; fails := fails || pg_temp.t228_is('6trial', r->>'state', 'given');
  -- A free month that began later does not move the first day.
  insert into public.member_plus_trials(user_id, started_on) values (b, today);
  r := pg_temp.t228_ask(b, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('6since later trial', r->>'since', day10::text);

  -- 7. The offer is off: nothing is taken; a gift stays; started later, the member gets it at the next ask.
  perform pg_temp.t228_offer(false, 10);
  r := pg_temp.t228_ask(b, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('7off', r::text,
    jsonb_build_object('ok', true, 'state', 'off', 'since', day10, 'promise', false)::text);
  checks := checks + 1; fails := fails || pg_temp.t228_is('7taken', pg_temp.t228_taken(), '10');
  r := pg_temp.t228_ask(a, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('7kept', r->>'state', 'given');
  perform pg_temp.t228_offer(true, 10);
  r := pg_temp.t228_ask(b, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('7on', r->>'state', 'given');
  checks := checks + 1; fails := fails || pg_temp.t228_is('7on taken', pg_temp.t228_taken(), '11');

  -- 8. All places are taken, the last place, and the promise that stops 10 places before the end.
  d := pg_temp.t228_user('g228-d@example.test');
  perform pg_temp.t228_offer(true, 200);
  r := pg_temp.t228_ask(d, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('8full', r::text,
    jsonb_build_object('ok', true, 'state', 'full', 'since', day10, 'promise', false)::text);
  checks := checks + 1; fails := fails || pg_temp.t228_is('8full gift', pg_temp.t228_gift(d), null);
  checks := checks + 1; fails := fails || pg_temp.t228_is('8full taken', pg_temp.t228_taken(), '200');
  r := pg_temp.t228_ask(a, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('8full kept', r->>'state', 'given');
  perform pg_temp.t228_offer(true, 190);
  r := pg_temp.t228_ask(d, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('8ten left', (r->>'state') || ' ' || (r->>'promise'), 'open true');
  perform pg_temp.t228_offer(true, 191);
  r := pg_temp.t228_ask(d, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('8nine left', (r->>'state') || ' ' || (r->>'promise'), 'open false');
  perform pg_temp.t228_offer(true, 199);
  r := pg_temp.t228_ask(d, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('8last', r->>'state', 'given');
  checks := checks + 1; fails := fails || pg_temp.t228_is('8last taken', pg_temp.t228_taken(), '200');
  -- 0231: at most 400 gifts, because a sleeping gift gives its place back.
  e := 'no error';
  begin update public.plus_life_offer set taken = 401 where id; exception when check_violation then e := 'refused'; end;
  checks := checks + 1; fails := fails || pg_temp.t228_is('8 401', e, 'refused');

  -- 9. One gift for a phone number: a number account with the gift (its row knows only the made-up e-mail) ...
  perform pg_temp.t228_offer(true, 50);
  a := pg_temp.t228_user('m-' || n1 || '@phone.mettleup.fit');
  insert into public.phone_backups(code, email, name_key, via) values (n1, 'm-' || n1 || '@phone.mettleup.fit', 'k', 'number');
  r := pg_temp.t228_ask(a, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('9first', r->>'state', 'given');
  -- ... a second number account before the page was shown: the page still shows there ...
  b := pg_temp.t228_user('m-' || n1 || '-1@phone.mettleup.fit', interval '0 days');
  insert into public.phone_backups(code, email, user_id, name_key, via) values (n1, 'm-' || n1 || '-1@phone.mettleup.fit', b, 'k', 'number');
  r := pg_temp.t228_ask(b, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('9second', (r->>'state') || ' ' || (r->>'show'), 'given true');
  -- ... and a Google account with the number added, after the page was shown, with the offer off and full: no page.
  update public.member_plus_life set given_at = now() - interval '1 hour', shown_at = now() - interval '1 hour' where user_id = a;
  perform pg_temp.t228_offer(false, 200);
  c := pg_temp.t228_user('g228-link@example.test', interval '0 days');
  insert into public.phone_backups(code, user_id, name_key, via) values (n1, c, 'k', 'link');
  r := pg_temp.t228_ask(c, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('9google', (r->>'state') || ' ' || (r->>'show'), 'given false');
  checks := checks + 1; fails := fails || pg_temp.t228_is('9via', pg_temp.t228_gift(b) || ' ' || pg_temp.t228_gift(c), 'number number');
  checks := checks + 1; fails := fails || pg_temp.t228_is('9taken', pg_temp.t228_taken(), '200');
  -- Another number gets nothing.
  perform pg_temp.t228_offer(true, 51);
  d := pg_temp.t228_user('g228-other@example.test');
  insert into public.phone_backups(code, user_id, name_key, via) values (n2, d, 'k', 'link');
  r := pg_temp.t228_ask(d, pg_temp.t228_w(1));
  checks := checks + 1; fails := fails || pg_temp.t228_is('9another', r->>'state', 'open');

  -- 10. A gift member changed the number: the next owner of the old number gets nothing, the member keeps the gift.
  a := pg_temp.t228_user('g228-moved@example.test');
  insert into public.phone_backups(code, user_id, name_key, via) values (n3, a, 'k', 'link');
  r := pg_temp.t228_ask(a, pg_temp.t228_w(4));
  update public.phone_backups set retired_at = now() where user_id = a and code = n3;
  b := pg_temp.t228_user('g228-next@example.test');
  insert into public.phone_backups(code, user_id, name_key, via) values (n3, b, 'k', 'link');
  r := pg_temp.t228_ask(b, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('10next', r->>'state', 'open');
  r := pg_temp.t228_ask(a, '[]');
  checks := checks + 1; fails := fails || pg_temp.t228_is('10kept', r->>'state', 'given');

  -- 11. One of the owner's test numbers, with the offer off and with all places taken: the gift, no place.
  update public.phone_code_settings set owner_test_codes = array[n4] where id;
  perform pg_temp.t228_offer(false, 0);
  a := pg_temp.t228_user('g228-test@example.test');
  insert into public.phone_backups(code, user_id, name_key, via) values (n4, a, 'k', 'link');
  r := pg_temp.t228_ask(a, pg_temp.t228_w(3));
  checks := checks + 1; fails := fails || pg_temp.t228_is('11three', (r->>'state') || ' ' || (r->>'promise'), 'open true');
  r := pg_temp.t228_ask(a, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('11four', (r->>'state') || ' ' || pg_temp.t228_gift(a), 'given test');
  checks := checks + 1; fails := fails || pg_temp.t228_is('11taken', pg_temp.t228_taken(), '0');
  delete from public.member_plus_life where user_id = a;
  perform pg_temp.t228_offer(true, 200);
  r := pg_temp.t228_ask(a, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('11full', (r->>'state') || ' ' || pg_temp.t228_taken(), 'given 200');

  -- 12. "Start fresh" keeps the gift. "Delete my account" takes it, when the sign-in goes and when it is kept for a gym or
  --     a staff role (with and without a saved copy); the taken places stay; nobody else loses anything.
  perform pg_temp.t228_offer(true, 20);
  other := pg_temp.t228_user('g228-stay@example.test');
  insert into public.member_items(member_id, kind, item_id, data, edited_at) values (other, 'w', 't228-o', '[]', 1);
  r := pg_temp.t228_ask(other, pg_temp.t228_w(4));
  u := pg_temp.t228_user('g228-gone@example.test');
  insert into public.member_items(member_id, kind, item_id, data, edited_at) values (u, 'w', 't228-1', '[]', 1);
  r := pg_temp.t228_ask(u, pg_temp.t228_w(4));
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u), true);
  perform public.member_copy_start_fresh(null);
  checks := checks + 1; fails := fails || pg_temp.t228_is('12fresh', pg_temp.t228_gift(u), 'count');
  r := public.member_account_delete();
  checks := checks + 1; fails := fails || pg_temp.t228_is('12account', r->>'account', 'deleted');
  checks := checks + 1; fails := fails || pg_temp.t228_is('12gone', pg_temp.t228_gift(u), null);

  kept := pg_temp.t228_user('g228-kept@example.test');
  insert into public.profiles(id, role) values (kept, 'trainer');
  insert into public.member_items(member_id, kind, item_id, data, edited_at) values (kept, 'w', 't228-2', '[]', 1);
  r := pg_temp.t228_ask(kept, pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('12kept before', r->>'state', 'given');
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', kept), true);
  r := public.member_account_delete();
  checks := checks + 1; fails := fails || pg_temp.t228_is('12kept', r->>'account', 'kept');
  checks := checks + 1; fails := fails || pg_temp.t228_is('12kept gift', pg_temp.t228_gift(kept), null);

  kept0 := pg_temp.t228_user('g228-kept0@example.test');
  insert into public.profiles(id, role) values (kept0, 'owner');
  r := pg_temp.t228_ask(kept0, pg_temp.t228_w(4));
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', kept0), true);
  r := public.member_account_delete();
  checks := checks + 1; fails := fails || pg_temp.t228_is('12no copy', (r->>'account') || ' ' || coalesce(pg_temp.t228_gift(kept0), 'none'), 'kept none');

  kid := pg_temp.t228_user('g228-kid@example.test');
  r := pg_temp.t228_ask(kid, pg_temp.t228_w(4));
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', kid), true);
  perform public.member_under18_delete();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t228_is('12under 18', pg_temp.t228_gift(kid), null);
  checks := checks + 1; fails := fails || pg_temp.t228_is('12taken', pg_temp.t228_taken(), '25');
  checks := checks + 1; fails := fails || pg_temp.t228_is('12others', pg_temp.t228_gift(other), 'count');
  -- The purchases and the free month still go with the copy (0124's part of the same trigger).
  u := pg_temp.t228_user('g228-old@example.test');
  insert into public.profiles(id, role) values (u, 'trainer');
  insert into public.member_items(member_id, kind, item_id, data, edited_at) values (u, 'w', 't228-3', '[]', 1);
  insert into public.member_plus_trials(user_id, started_on) values (u, today);
  insert into public.plus_purchases(token_hash, token, kind, state, user_id) values ('t228-hash', 't228-token', 'lifetime', 'active', u);
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u), true);
  r := public.member_account_delete();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  select (select count(*) from public.member_plus_trials where user_id = u) + (select count(*) from public.plus_purchases where user_id = u) into n;
  checks := checks + 1; fails := fails || pg_temp.t228_is('12old rows', n::text, '0');

  -- 13. HQ: totals only; the switch writes one line in the HQ log, only when something changed; never without a person.
  -- 0231: places and taken are the Android and the iPhone pool together.
  perform pg_temp.t228_offer(false, 37);
  select coalesce(max(audit_id), 0) into line0 from public.hq_audit;
  r := public.hq_plus_life();
  checks := checks + 1; fails := fails || pg_temp.t228_is('13read', (r->>'places') || ' ' || (r->>'taken') || ' ' || (r->>'on'), '400 37 false');
  checks := checks + 1; fails := fails || pg_temp.t228_is('13keys', (select string_agg(k, ',' order by k) from jsonb_object_keys(r) k), 'changedAt,on,places,pools,taken');
  r := public.hq_plus_life_set(true, 'Owner@Example.test');
  checks := checks + 1; fails := fails || pg_temp.t228_is('13start', (r->>'on') || ' ' || (r->>'taken'), 'true 37');
  r := public.hq_plus_life_set(true, 'owner@example.test');
  checks := checks + 1; fails := fails || pg_temp.t228_is('13start twice',
    (select string_agg(actor || ' ' || action || ' ' || (detail->>'taken'), ';') from public.hq_audit where audit_id > line0),
    'owner@example.test plus_life_start 37');
  r := public.hq_plus_life_set(false, 'owner@example.test');
  checks := checks + 1; fails := fails || pg_temp.t228_is('13stop', r->>'on', 'false');
  checks := checks + 1; fails := fails || pg_temp.t228_is('13stop log', (select count(*) from public.hq_audit where audit_id > line0 and action = 'plus_life_stop')::text, '1');
  foreach e in array array['', 'no address'] loop
    begin r := public.hq_plus_life_set(true, e); e := 'no error'; exception when others then e := sqlerrm; end;
    checks := checks + 1; fails := fails || pg_temp.t228_is('13no person', e, 'NO_ACTOR');
  end loop;
  begin r := public.hq_plus_life_set(true, null); e := 'no error'; exception when others then e := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t228_is('13null person', e, 'NO_ACTOR');
  begin r := public.hq_plus_life_set(null, 'owner@example.test'); e := 'no error'; exception when others then e := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t228_is('13no value', e, 'BAD_VALUE');
  checks := checks + 1; fails := fails || pg_temp.t228_is('13still off', public.hq_plus_life()->>'on', 'false');
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', other), true);
  begin r := public.hq_plus_life(); e := 'no error'; exception when others then e := sqlerrm; end;
  checks := checks + 1; fails := fails || pg_temp.t228_is('13member', e, 'HQ_ONLY');

  -- 14. Old app versions: the plan day answers with the same keys as before.
  r := public.member_plan_day(today);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t228_is('14plan day', (select string_agg(k, ',' order by k) from jsonb_object_keys(r) k), 'ok,today,trialStartedOn');

  -- 15. Who may call what. A sign-in whose account is gone gets SIGN_IN; a caller with no sign-in is refused.
  r := pg_temp.t228_ask(gen_random_uuid(), pg_temp.t228_w(4));
  checks := checks + 1; fails := fails || pg_temp.t228_is('15gone account', r::text, '{"ok": false, "error": "SIGN_IN"}');
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;
    r := public.member_plus_life_ask('[]', false);
    reset role; e := 'no error';
  exception when insufficient_privilege then reset role; e := 'refused'; end;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  checks := checks + 1; fails := fails || pg_temp.t228_is('15signed out', e, 'refused');
  begin
    set local role authenticated;
    insert into public.member_plus_life(user_id, via) values (other, 'count');
    reset role; e := 'no error';
  exception when insufficient_privilege then reset role; e := 'refused'; end;
  checks := checks + 1; fails := fails || pg_temp.t228_is('15write', e, 'refused');
  foreach e in array array['public.hq_plus_life()', 'public.hq_plus_life_set(boolean, text)'] loop
    checks := checks + 1; fails := fails || pg_temp.t228_is('15hq ' || e, has_function_privilege('service_role', e, 'execute')::text
      || has_function_privilege('authenticated', e, 'execute')::text || has_function_privilege('anon', e, 'execute')::text, 'truefalsefalse');
  end loop;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
