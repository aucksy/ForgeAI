-- R-653 C-01 test (0120): test gyms are known by a MARK set when a test makes them, never by their name.
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0120 this test fails (no gyms.is_test, no qa_mark_test_gym).

do $$
declare
  fails text := ''; checks int := 0; r jsonb; ok boolean;
  key text := 'r653-test-key-0123456789abcdef0123456789';
  qa_named uuid; marked_old uuid; marked_new uuid; old_plain uuid; dab uuid; paid uuid; demo jsonb; shop jsonb;
  c_qa text; c_old text; c_new text; c_plain text; c_paid text;
begin
  -- The live key row is replaced inside this test only (the final error undoes it).
  delete from public.qa_gym_key;
  insert into public.qa_gym_key(key_hash) values (encode(extensions.digest(key, 'sha256'), 'hex'));

  insert into public.gyms(name, join_code) values ('QA Real Owner Gym', 'R653A1') returning gym_id, join_code into qa_named, c_qa;
  insert into public.gyms(name, join_code) values ('Plain Test Gym', 'R653A2') returning gym_id, join_code into marked_old, c_old;
  insert into public.gyms(name, join_code) values ('Another Test Gym', 'R653A3') returning gym_id, join_code into marked_new, c_new;
  insert into public.gyms(name, join_code) values ('Old Real Gym', 'R653A4') returning gym_id, join_code into old_plain, c_plain;
  insert into public.gyms(name, join_code, plan, billing, paid_until) values ('Paid Gym', 'R653A5', 'starter', 'monthly', now() + interval '30 days')
    returning gym_id, join_code into paid, c_paid;

  -- 1. The right key marks a gym made in the last 30 minutes.
  r := public.qa_mark_test_gym(c_old, key);
  checks := checks + 1; if coalesce(r->>'ok', '') <> 'true' then fails := fails || ' 1mark:' || r::text; end if;
  r := public.qa_mark_test_gym(c_new, key);
  checks := checks + 1; if coalesce(r->>'ok', '') <> 'true' then fails := fails || ' 1mark2:' || r::text; end if;

  -- 2. A wrong key, an old gym and a paying gym are refused; nothing is marked.
  r := public.qa_mark_test_gym(c_qa, 'wrong-key');
  checks := checks + 1; if r->>'error' is distinct from 'BAD_KEY' then fails := fails || ' 2key:' || r::text; end if;
  update public.gyms set created_at = now() - interval '2 hours' where gym_id = old_plain;
  r := public.qa_mark_test_gym(c_plain, key);
  checks := checks + 1; if r->>'error' is distinct from 'TOO_OLD' then fails := fails || ' 2old:' || r::text; end if;
  r := public.qa_mark_test_gym(c_paid, key);
  checks := checks + 1; if r->>'error' is distinct from 'PAID' then fails := fails || ' 2paid:' || r::text; end if;
  checks := checks + 1;
  if exists (select 1 from public.gyms where gym_id in (qa_named, old_plain, paid) and is_test) then fails := fails || ' 2marked'; end if;

  -- 3. Nothing else can set the mark: a plain update or an insert is refused.
  ok := false;
  begin update public.gyms set is_test = true where gym_id = qa_named; exception when others then ok := true; end;
  checks := checks + 1; if not ok then fails := fails || ' 3update'; end if;
  ok := false;
  begin insert into public.gyms(name, join_code, is_test) values ('Sneaky', 'R653A6', true); exception when others then ok := true; end;
  checks := checks + 1; if not ok then fails := fails || ' 3insert'; end if;
  ok := false;
  begin update public.gyms set is_demo = true where gym_id = qa_named; exception when others then ok := true; end;
  checks := checks + 1; if not ok then fails := fails || ' 3demo'; end if;

  -- 4. The night job deletes only marked gyms over a day old; the name decides nothing; DAB8DE never.
  update public.gyms set created_at = now() - interval '3 days' where gym_id in (qa_named, marked_old);
  select gym_id into dab from public.gyms where join_code = 'DAB8DE';
  if dab is null then
    insert into public.gyms(name, join_code) values ('QA Client', 'DAB8DE') returning gym_id into dab;
  end if;
  -- Marked too, so only its own code keeps it.
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set is_test = true, created_at = now() - interval '3 days' where gym_id = dab;
  perform set_config('mettleup.gym_mark', 'off', true);
  -- A marked gym with a payment to MettleUp is never deleted (the payment would go with it).
  insert into public.gyms(name, join_code) values ('Marked Paying', 'R653A7') returning gym_id into paid;
  perform public.qa_mark_test_gym('R653A7', key);
  update public.gyms set created_at = now() - interval '3 days' where gym_id = paid;
  insert into public.mettleup_payments(gym_id, plan, billing, price_paise, amount_paise, reference, method)
    values (paid, 'starter', 'monthly', 99900, 99900, 'R653TEST01', 'upi');
  r := public.hq_purge_qa_gyms();
  checks := checks + 1; if not exists (select 1 from public.gyms where gym_id = paid) then fails := fails || ' 4paying'; end if;
  checks := checks + 1; if not exists (select 1 from public.gyms where gym_id = qa_named) then fails := fails || ' 4qaname'; end if;
  checks := checks + 1; if exists (select 1 from public.gyms where gym_id = marked_old) then fails := fails || ' 4marked'; end if;
  checks := checks + 1; if not exists (select 1 from public.gyms where gym_id = marked_new) then fails := fails || ' 4young'; end if;
  checks := checks + 1; if not exists (select 1 from public.gyms where gym_id = dab) then fails := fails || ' 4dab'; end if;
  checks := checks + 1; if not (r->'gyms') @> jsonb_build_array(jsonb_build_object('code', c_old)) then fails := fails || ' 4answer:' || r::text; end if;
  -- At most 100 a night: of 101, one waits for the next night.
  perform set_config('mettleup.gym_mark', 'on', true);
  insert into public.gyms(name, join_code, is_test, created_at)
    select 'Many Marked', 'N' || lpad(i::text, 5, '0'), true, now() - interval '3 days' from generate_series(1, 101) i;
  perform set_config('mettleup.gym_mark', 'off', true);
  r := public.hq_purge_qa_gyms();
  checks := checks + 1;
  if (r->>'deleted')::int is distinct from 100 or (select count(*) from public.gyms where name = 'Many Marked') <> 1 then
    fails := fails || ' 4hundred:' || (r->>'deleted'); end if;

  -- 5. HQ can take a wrong mark off (service role only), with an audit row.
  r := public.hq_unmark_test_gym('r653-test@example.com', marked_new);
  checks := checks + 1; if (select is_test from public.gyms where gym_id = marked_new) then fails := fails || ' 5unmark'; end if;
  checks := checks + 1;
  if not exists (select 1 from public.hq_audit where action = 'unmark_test_gym' and gym_id = marked_new) then fails := fails || ' 5audit'; end if;

  -- 6. demo_start_gym marks nothing ("Turn on the member app" for a real gym calls it too). The panel's "Start demo"
  -- marks its gym with owner_mark_demo_gym; a gym with a person on Staff & sign-in is refused; the first person
  -- added takes the mark off.
  demo := public.demo_start_gym('Iron Temple Fitness');
  checks := checks + 1;
  if (select is_demo from public.gyms where gym_id = (demo->>'gymId')::uuid) then fails := fails || ' 6nomark'; end if;
  r := public.owner_mark_demo_gym(demo->>'ownerKey');
  checks := checks + 1;
  if r->>'ok' is distinct from 'true' or not (select is_demo from public.gyms where gym_id = (demo->>'gymId')::uuid) then
    fails := fails || ' 6mark:' || coalesce(r::text, 'null');
  end if;
  shop := public.demo_start_gym('R653 Real Gym');
  insert into public.gym_staff(gym_id, name, phone, role) values ((shop->>'gymId')::uuid, 'Owner R', '9000120001', 'owner');
  r := public.owner_mark_demo_gym(shop->>'ownerKey');
  checks := checks + 1; if r->>'error' is distinct from 'NOT_DEMO' then fails := fails || ' 6staff:' || coalesce(r::text, 'null'); end if;
  shop := public.demo_start_gym('R653 Online Demo');
  perform public.owner_mark_demo_gym(shop->>'ownerKey');
  insert into public.gym_staff(gym_id, name, phone, role) values ((shop->>'gymId')::uuid, 'Owner D', '9000120002', 'owner');
  checks := checks + 1;
  if (select is_demo from public.gyms where gym_id = (shop->>'gymId')::uuid) then fails := fails || ' 6online'; end if;

  -- 7. HQ's list carries both marks.
  r := public.hq_gyms('r653-test@example.com');
  checks := checks + 1;
  if not exists (select 1 from jsonb_array_elements(r) e where e->>'gymId' = (demo->>'gymId') and (e->>'isDemo')::boolean)
  then fails := fails || ' 7isDemo'; end if;
  checks := checks + 1;
  if not exists (select 1 from jsonb_array_elements(r) e where e ? 'isTest') then fails := fails || ' 7isTest'; end if;

  -- 8. Who may call what; nobody outside reads the key fingerprint.
  checks := checks + 1;
  if not has_function_privilege('anon', 'public.qa_mark_test_gym(text, text)', 'execute')
     or has_function_privilege('anon', 'public.hq_unmark_test_gym(text, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.hq_unmark_test_gym(text, uuid)', 'execute')
     or has_table_privilege('anon', 'public.qa_gym_key', 'select')
     or has_table_privilege('authenticated', 'public.qa_gym_key', 'select') then
    fails := fails || ' 8grants';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
