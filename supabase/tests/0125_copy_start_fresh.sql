-- R-680 test (0125): Start fresh and Delete my account keep the saved copy 7 days, then it is gone for good. Runs in CI after every migration
-- (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an error, so it changes nothing:
-- "RESULT PASS (n checks)" or "RESULT FAIL: ...". Made-up accounts and made-up workouts only.

do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid(); u5 uuid := gen_random_uuid();
  u6 uuid := gen_random_uuid();
  ga uuid; r jsonb; n int; e bigint; fails text := ''; checks int := 0;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  old_ms bigint := now_ms - 86400000::bigint * 30;
begin
  insert into auth.users(id, email) values (u1, 'r680-a@example.test'), (u2, 'r680-b@example.test'), (u3, 'r680-c@example.test');
  insert into public.gyms(name, join_code) values ('R680 Gym', 'R680GY') returning gym_id into ga;
  insert into public.profiles(id, gym_id, role) values (u3, ga, 'owner');
  insert into public.member_items(member_id, kind, item_id, v, data, edited_at) values
    (u1, 'w', 'w-1', 1, '["A"]', old_ms), (u1, 'w', 'w-2', 1, '["B"]', old_ms + 5),
    (u1, 'w', 'w-gone', 1, null, old_ms), (u1, 'u', 'me', 1, '["Old profile"]', old_ms),
    (u2, 'w', 'w-1', 1, '["Other member"]', old_ms),
    (u3, 'w', 'w-1', 1, '["Owner login"]', old_ms);

  -- 1. Start fresh: the signed-in member's rows with data go to the trash; the live rows become tombstones.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u1), true);
  r := public.member_copy_start_fresh();
  checks := checks + 1; if (r->>'trashed')::int is distinct from 3 then fails := fails || ' 1trashed:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.member_copy_trash where member_id = u1;
  checks := checks + 1; if n <> 3 then fails := fails || ' 1trash:' || n; end if;

  -- 2. A deleted copy no longer comes back on sign-in: the read a sign-in makes holds no data, and the count says 0.
  r := public.member_copy_get('', '', 1000);
  select count(*) into n from jsonb_array_elements(r) x where x->>'d' is not null;
  checks := checks + 1; if n <> 0 then fails := fails || ' 2get:' || r::text; end if;
  r := public.member_copy_count();
  checks := checks + 1; if (r->>'workouts')::int is distinct from 0 then fails := fails || ' 2count:' || r::text; end if;
  -- The tombstone is stamped just after the old edit (never the server's clock), so the phone's own next save wins.
  select edited_at into e from public.member_items where member_id = u1 and kind = 'w' and item_id = 'w-2';
  checks := checks + 1; if e is distinct from old_ms + 6 then fails := fails || ' 2stamp:' || coalesce(e::text, 'null'); end if;
  -- An older copy from another phone cannot bring it back.
  r := public.member_copy_put(jsonb_build_array(jsonb_build_object('k', 'w', 'i', 'w-1', 'd', '["A"]', 'e', old_ms)));
  checks := checks + 1; if (r->>'saved')::int is distinct from 0 then fails := fails || ' 2older:' || r::text; end if;
  -- Another member's copy is untouched.
  select count(*) into n from public.member_items where member_id = u2 and data is not null;
  checks := checks + 1; if n <> 1 then fails := fails || ' 2other:' || n; end if;

  -- 3. The phone that tapped Start fresh saves its new profile (stamped with the phone's clock): it is kept.
  r := public.member_copy_put(jsonb_build_array(jsonb_build_object('k', 'u', 'i', 'me', 'd', '["New profile"]', 'e', now_ms)));
  checks := checks + 1; if (r->>'saved')::int is distinct from 1 then fails := fails || ' 3phone:' || r::text; end if;

  -- 4. A member can neither read the trash nor restore or purge it.
  checks := checks + 1; if has_table_privilege('authenticated', 'public.member_copy_trash', 'select') then fails := fails || ' 4read'; end if;
  checks := checks + 1; if has_function_privilege('authenticated', 'public.member_copy_trash_restore(uuid, uuid)', 'execute') then fails := fails || ' 4restore'; end if;
  checks := checks + 1; if has_function_privilege('authenticated', 'public.member_copy_trash_purge(timestamptz)', 'execute') then fails := fails || ' 4purge'; end if;
  checks := checks + 1; if has_function_privilege('anon', 'public.member_copy_start_fresh(bigint)', 'execute') then fails := fails || ' 4anon'; end if;
  checks := checks + 1; if not has_function_privilege('authenticated', 'public.member_copy_start_fresh(bigint)', 'execute') then fails := fails || ' 4member'; end if;

  -- 5. Support restores it inside the 7 days (day 6): both workouts come back with data, stamped newer than the
  --    tombstone; the profile saved since is NOT overwritten and stays in the trash.
  update public.member_copy_trash set trashed_at = now() - interval '6 days' where member_id = u1;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.member_copy_trash_restore(u1);
  checks := checks + 1; if r::text is distinct from '{"kept": 1, "restored": 2}' then fails := fails || ' 5restore:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.member_items where member_id = u1 and kind = 'w' and data is not null and edited_at > old_ms + 6;
  checks := checks + 1; if n <> 2 then fails := fails || ' 5back:' || n; end if;
  checks := checks + 1;
  if (select data from public.member_items where member_id = u1 and kind = 'u' and item_id = 'me') is distinct from '["New profile"]' then
    fails := fails || ' 5profile';
  end if;
  -- The member's next sign-in reads them again.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u1), true);
  r := public.member_copy_count();
  checks := checks + 1; if (r->>'workouts')::int is distinct from 2 then fails := fails || ' 5count:' || r::text; end if;

  -- 6. A second Start fresh keeps both copies of the profile (each with its own 7 days); the purge removes what is
  --    older than 7 days, and only that.
  r := public.member_copy_start_fresh();
  checks := checks + 1; if (r->>'trashed')::int is distinct from 3 then fails := fails || ' 6trashed:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.member_copy_trash where member_id = u1 and item_id = 'me';
  checks := checks + 1; if n <> 2 then fails := fails || ' 6twocopies:' || n; end if;
  update public.member_copy_trash set trashed_at = now() - interval '8 days' where member_id = u1 and item_id = 'w-1';
  update public.member_copy_trash set trashed_at = now() - interval '1 day' where member_id = u1 and item_id = 'w-2';
  n := public.member_copy_trash_purge(now());
  checks := checks + 1; if n <> 1 then fails := fails || ' 6purged:' || n; end if;
  checks := checks + 1;
  if (select string_agg(item_id, ',' order by item_id) from public.member_copy_trash where member_id = u1) is distinct from 'me,me,w-2' then
    fails := fails || ' 6left:' || coalesce((select string_agg(item_id, ',' order by item_id) from public.member_copy_trash where member_id = u1), 'none');
  end if;
  -- Support restore puts back the NEWEST copy of each item (the new profile, not the old one), and every copy of a
  -- restored item leaves the trash.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.member_copy_trash_restore(u1);
  checks := checks + 1; if r::text is distinct from '{"kept": 0, "restored": 2}' then fails := fails || ' 6restore:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1;
  if (select data from public.member_items where member_id = u1 and kind = 'u' and item_id = 'me') is distinct from '["New profile"]' then
    fails := fails || ' 6newest';
  end if;
  -- After the 7 days nothing is left to restore.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u1), true);
  r := public.member_copy_start_fresh();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  n := public.member_copy_trash_purge(now() + interval '8 days');
  select count(*) into n from public.member_copy_trash where member_id = u1;
  checks := checks + 1; if n <> 0 then fails := fails || ' 6all:' || n; end if;
  r := public.member_copy_trash_restore(u1);
  checks := checks + 1; if (r->>'restored')::int is distinct from 0 then fails := fails || ' 6none:' || r::text; end if;

  -- 7. Delete my account keeps the saved copy 7 days too, also where the login is kept (an owner's login).
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u3), true);
  r := public.member_account_delete();
  checks := checks + 1; if r->>'account' is distinct from 'kept' then fails := fails || ' 7kept:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.member_copy_trash where member_id = u3;
  checks := checks + 1; if n <> 1 then fails := fails || ' 7trash:' || n; end if;
  select count(*) into n from public.member_items where member_id = u3;
  checks := checks + 1; if n <> 0 then fails := fails || ' 7copy:' || n; end if;
  -- A plain member's account is deleted, and the copy stays in the trash without the login, findable by its e-mail.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u2), true);
  r := public.member_account_delete();
  checks := checks + 1; if r->>'account' is distinct from 'deleted' then fails := fails || ' 7deleted:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1; if exists (select 1 from auth.users where id = u2) then fails := fails || ' 7login'; end if;
  select count(*) into n from public.member_copy_trash where member_id = u2 and who is not null;
  checks := checks + 1; if n <> 1 then fails := fails || ' 7kepttrash:' || n; end if;
  checks := checks + 1;
  if exists (select 1 from public.member_copy_trash where who ilike '%example.test%') then fails := fails || ' 7plainmail'; end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.member_copy_trash_find('R680-B@example.test');
  checks := checks + 1;
  if jsonb_array_length(r) <> 1 or (r->0->>'id')::uuid is distinct from u2 or r->0->>'account' is distinct from 'deleted' then
    fails := fails || ' 7find:' || r::text;
  end if;
  -- Support brings it back: not into the deleted account, but into the new one the member signs in to.
  begin
    r := public.member_copy_trash_restore(u2);
    fails := fails || ' 7gone';
  exception when others then
    if sqlerrm <> 'ACCOUNT_GONE' then fails := fails || ' 7goneerr:' || sqlerrm; end if;
  end;
  checks := checks + 1;
  insert into auth.users(id, email) values (u6, 'r680-b@example.test');
  r := public.member_copy_trash_restore(u2, u6);
  checks := checks + 1; if (r->>'restored')::int is distinct from 1 then fails := fails || ' 7into:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1;
  if (select data from public.member_items where member_id = u6 and item_id = 'w-1') is distinct from '["Other member"]' then
    fails := fails || ' 7intodata';
  end if;
  -- The under-18 delete (a direct delete of the copy) still takes the trash at once.
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u3), true);
  delete from public.member_items where member_id = u3;
  select count(*) into n from public.member_copy_trash where member_id = u3;
  checks := checks + 1; if n <> 0 then fails := fails || ' 7under18:' || n; end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 8. Not signed in: refused.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    r := public.member_copy_start_fresh();
    fails := fails || ' 8anon';
  exception when others then
    if sqlerrm <> 'SIGN_IN' then fails := fails || ' 8err:' || sqlerrm; end if;
  end;
  checks := checks + 1;

  -- 9. The hourly purge job is scheduled.
  checks := checks + 1;
  if not exists (select 1 from cron.job where jobname = 'mettleup-copy-trash-purge' and schedule = '10 * * * *') then
    fails := fails || ' 9job';
  end if;

  -- 10. Support finds the account from the Google e-mail or the phone number (made-up number and made-up secret).
  checks := checks + 1; if has_function_privilege('authenticated', 'public.member_copy_trash_find(text)', 'execute') then fails := fails || ' 10member'; end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.member_copy_trash_find('R680-A@example.test');
  checks := checks + 1; if jsonb_array_length(r) <> 1 or (r->0->>'id')::uuid is distinct from u1 then fails := fails || ' 10mail:' || r::text; end if;
  delete from public.phone_code_settings;
  insert into public.phone_code_settings(secret) values ('r680-made-up-secret-0123456789abcdef');
  insert into auth.users(id, email) values (u5, 'm-' || substr(encode(extensions.hmac('account:9876543210', 'r680-made-up-secret-0123456789abcdef', 'sha256'), 'hex'), 1, 40) || '@phone.mettleup.fit');
  insert into public.member_items(member_id, kind, item_id, v, data, edited_at, saved_at) values
    (u5, 'w', 'w-1', 1, '["Phone member"]', old_ms, now()),
    (u5, 'w', 'w-later', 1, '["Saved by another phone later"]', now_ms + 60000, now() + interval '1 minute');
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u5), true);
  -- 11. A Start fresh that waited offline trashes only what was edited before the tap, never a later save.
  r := public.member_copy_start_fresh(now_ms);
  checks := checks + 1; if (r->>'trashed')::int is distinct from 1 then fails := fails || ' 11trashed:' || coalesce(r::text, 'null'); end if;
  checks := checks + 1;
  if (select data from public.member_items where member_id = u5 and item_id = 'w-later') is distinct from '["Saved by another phone later"]' then
    fails := fails || ' 11later';
  end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.member_copy_trash_find('+91 98765 43210');
  checks := checks + 1;
  if jsonb_array_length(r) <> 1 or (r->0->>'id')::uuid is distinct from u5 or (r->0->>'trashed')::int <> 1 or r->0->>'until' is null then
    fails := fails || ' 10phone:' || r::text;
  end if;
  r := public.member_copy_trash_find('9123456780');
  checks := checks + 1; if jsonb_array_length(r) <> 0 then fails := fails || ' 10nobody:' || r::text; end if;

  -- 12. A member who asks us to erase the kept copy now: support clears it at once; the account stays.
  checks := checks + 1; if has_function_privilege('authenticated', 'public.member_copy_trash_clear(uuid)', 'execute') then fails := fails || ' 12member'; end if;
  r := public.member_copy_trash_clear(u5);
  checks := checks + 1; if (r->>'cleared')::int is distinct from 1 then fails := fails || ' 12cleared:' || coalesce(r::text, 'null'); end if;
  select count(*) into n from public.member_copy_trash where member_id = u5;
  checks := checks + 1; if n <> 0 then fails := fails || ' 12left:' || n; end if;
  checks := checks + 1; if not exists (select 1 from auth.users where id = u5) then fails := fails || ' 12account'; end if;

  -- 13. A phone clock set ahead cannot trash what is saved after the server's own now.
  insert into public.member_items(member_id, kind, item_id, v, data, edited_at, saved_at) values
    (u5, 'w', 'w-future', 1, '["Saved later"]', now_ms + 3600000, now() + interval '1 hour');
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', u5), true);
  r := public.member_copy_start_fresh(now_ms + 86400000);
  checks := checks + 1;
  if (select data from public.member_items where member_id = u5 and item_id = 'w-future') is distinct from '["Saved later"]' then
    fails := fails || ' 13future:' || coalesce(r::text, 'null');
  end if;

  -- 14. Review G5 #2: an item the server saved before the tap goes, even when the phone's clock stamped its edit
  -- 2 hours ahead. Before, it escaped Start fresh and came back.
  insert into public.member_items(member_id, kind, item_id, v, data, edited_at) values
    (u5, 'w', 'w-ahead', 1, '["Edited on a phone set ahead"]', now_ms + 7200000);
  r := public.member_copy_start_fresh(now_ms + 1000);
  checks := checks + 1;
  if (select data from public.member_items where member_id = u5 and item_id = 'w-ahead') is not null then
    fails := fails || ' 14ahead:' || coalesce(r::text, 'null');
  end if;
  checks := checks + 1;
  if (select data from public.member_items where member_id = u5 and item_id = 'w-future') is distinct from '["Saved later"]' then
    fails := fails || ' 14future';
  end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
