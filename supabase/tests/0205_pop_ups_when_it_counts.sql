-- R-1211 (0205): a member's phone gets a pop-up when it counts, and the desk reads who can see its question. Runs in CI
-- after every migration (scripts/ci/db_checks.sh); can also be pasted into the SQL Editor. It ALWAYS ends in an error:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- Each part names its scenario of specs/member-pop-ups-and-report. now() stands still in one run, so time passes by
-- making the notes older (t205_sent, t205_older).
-- Not here: two saves at the same moment, and 0205 run twice (the cloud run of task 3.6 does that).

create or replace function pg_temp.t205_run(q text) returns text
  language plpgsql as $$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end $$;

create or replace function pg_temp.t205_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- The notes about this plan or order that still wait went out so long ago.
create or replace function pg_temp.t205_sent(p_ref uuid, p_ago interval) returns void
  language sql as $$
  update public.member_push_notes set done_at = now() - p_ago, created_at = now() - p_ago, why_done = 'sent'
   where ref_id = p_ref and done_at is null
$$;

-- So much time passes for the notes about this plan or order that went out already.
create or replace function pg_temp.t205_older(p_ref uuid, p_by interval) returns void
  language sql as $$
  update public.member_push_notes set done_at = done_at - p_by, created_at = created_at - p_by
   where ref_id = p_ref and done_at is not null
$$;

-- "2 1": two notes of this member about it in all, one of them waits.
create or replace function pg_temp.t205_n(p_ref uuid, p_member uuid) returns text
  language sql as $$
  select count(*) || ' ' || count(*) filter (where done_at is null)
    from public.member_push_notes where ref_id = p_ref and member_id = p_member
$$;

-- In how many minutes the waiting note is due ("0" = at once); null when none waits.
create or replace function pg_temp.t205_due(p_ref uuid, p_member uuid) returns text
  language sql as $$
  select round(extract(epoch from created_at - now()) / 60, 3)::float8::text
    from public.member_push_notes where ref_id = p_ref and member_id = p_member and done_at is null
$$;

create or replace function pg_temp.t205_line(p_ref uuid, p_member uuid) returns text
  language sql as $$
  select line from public.member_push_notes where ref_id = p_ref and member_id = p_member and done_at is null
$$;

-- The pop-ups about this plan or order that HQ gets now.
create or replace function pg_temp.t205_hq(p_ref uuid) returns text
  language sql as $$
  select count(*)::text from jsonb_array_elements(public.hq_push_direct_next(500)->'notes') x where x->>'refId' = p_ref::text
$$;

do $$
declare
  gid uuid; gb uuid; s_desk uuid; ks text := 't205-desk'; kob text := 't205-owner-b';
  ma uuid; mb uuid; mc uuid; md uuid;
  ka text := 't205-member-a'; kb text := 't205-member-b';
  fresh text := '[{"name":"Breakfast","items":["Oats"]}]';
  new_line text := 'New diet plan from your gym: Lean bulk. Tap to see your meals.';
  changed_line text := 'Your gym changed your diet plan: Lean bulk. Tap to see your meals.';
  wp jsonb := '{"name":"Push Pull","routines":[{"name":"Push","exercises":[{"name":"Bench Press"}]}],"assign":{"memberIds":["r-asha","r-bina"],"planIds":[]}}';
  dp uuid; wref uuid; o uuid; r jsonb; x text;
  fails text := ''; checks int := 0;
begin
  -- Real notes never get in the way: closed for this test only (undone at the end).
  update public.member_push_notes set done_at = now() where done_at is null;
  delete from public.server_faults;

  insert into public.gyms(name, join_code, crm_version) values ('T205 Gym', 'T205GA', 1) returning gym_id into gid;
  insert into public.gyms(name, join_code, crm_version) values ('T205 Other', 'T205GB', 1) returning gym_id into gb;
  insert into public.gym_staff(gym_id, name, phone, role) values (gid, 'Ravi', '9876520500', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_desk, public._hash_key(ks));
  insert into public.gym_owner_keys(gym_id, key_hash) values (gb, public._hash_key(kob));
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (gid, 'Asha Rao', public._hash_key(ka), '9876520501') returning member_id into ma;
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (gid, 'Bina Shah', public._hash_key(kb), '9876520502') returning member_id into mb;
  update public.gym_members set phone_checked_at = now() where gym_id = gid;
  perform public.member_save_push_token(ka, 't205-token-aaaaaaaaaaaaaaaaaaaa');
  perform public.member_save_push_token(kb, 't205-token-bbbbbbbbbbbbbbbbbbbb');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'member', 'r-asha', '{"fullName":"Asha Rao","phone":"9876520501","joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-bina', '{"fullName":"Bina Shah","phone":"9876520502","joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-none', '{"fullName":"Chand Rao","phone":"9876520503","joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-two-1', '{"fullName":"Dev Nath","phone":"9876520504","joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-two-2', '{"fullName":"Esha Nath","phone":"9876520504","joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-short', '{"fullName":"Farah Ali","phone":"98765","joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-empty', '{"fullName":"Gita Das","phone":null,"joinedOn":"2026-06-01"}', 1),
    (gid, 'member', 'r-typed', '{"fullName":"Hari Om","phone":"9876520505","joinedOn":"2026-06-01"}', 1);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 1. "still works: a new plan rings for each member"
  insert into public.gym_diet_plans(gym_id, title, meals, assign) values (gid, 'Lean bulk', fresh::jsonb,
    '{"memberIds":["r-asha","r-bina"],"planIds":[]}') returning plan_id into dp;
  insert into public.crm_records(gym_id, kind, id, data, version) values (gid, 'workout_plan', 't205-wp', wp, 2);
  wref := md5(gid::text || ':workout_plan:t205-wp')::uuid;
  checks := checks + 5;
  fails := fails || pg_temp.t205_is('1diet', pg_temp.t205_n(dp, ma) || ', ' || pg_temp.t205_n(dp, mb), '1 1, 1 1');
  fails := fails || pg_temp.t205_is('1line', pg_temp.t205_line(dp, ma), new_line);
  fails := fails || pg_temp.t205_is('1due', pg_temp.t205_due(dp, ma) || pg_temp.t205_due(wref, mb), '00');
  fails := fails || pg_temp.t205_is('1workout', pg_temp.t205_line(wref, mb), 'New workout plan from your gym: Push Pull. Tap to see it on the Workout tab.');
  fails := fails || pg_temp.t205_is('1route', (select string_agg(distinct route, ' ' order by route) from public.member_push_notes where ref_id in (dp, wref)), '/shop/diet /workout');
  -- A correction before the first pop-up went out: still one, and it still says "New".
  update public.gym_diet_plans set kcal = 1800 where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('1fix', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_line(dp, ma), '1 1 ' || new_line);

  -- 2. "the reported case: three corrections": the pop-up went out 10 minutes ago.
  perform pg_temp.t205_sent(dp, interval '10 minutes');
  update public.gym_diet_plans set meals = '[{"name":"Breakfast","items":["Oats","Egg"]}]' where plan_id = dp;
  update public.gym_diet_plans set meals = '[{"name":"Breakfast","items":["Oats","Eggs"]}]' where plan_id = dp;
  update public.gym_diet_plans set protein_g = 90 where plan_id = dp;
  checks := checks + 6;
  fails := fails || pg_temp.t205_is('2one', pg_temp.t205_n(dp, ma) || ', ' || pg_temp.t205_n(dp, mb), '2 1, 2 1');
  fails := fails || pg_temp.t205_is('2line', pg_temp.t205_line(dp, ma), changed_line);
  fails := fails || pg_temp.t205_is('2due', (select (w.created_at = s.done_at + interval '30 minutes')::text from public.member_push_notes w, public.member_push_notes s
    where w.ref_id = dp and w.member_id = ma and w.done_at is null and s.ref_id = dp and s.member_id = ma and s.done_at is not null), 'true');
  fails := fails || pg_temp.t205_is('2early', pg_temp.t205_hq(dp), '0');
  -- The time is over: HQ gets it, once.
  update public.member_push_notes set created_at = now() where ref_id = dp and done_at is null;
  fails := fails || pg_temp.t205_is('2late', pg_temp.t205_hq(dp), '2');
  fails := fails || pg_temp.t205_is('2once', pg_temp.t205_hq(dp), '0');

  -- 3. "a real change soon after": 10 minutes after that pop-up. The 30 minutes run from the last one.
  perform pg_temp.t205_older(dp, interval '10 minutes');
  update public.gym_diet_plans set notes = 'No peanuts' where plan_id = dp;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('3waits', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), '3 1 20');
  fails := fails || pg_temp.t205_is('3note', pg_temp.t205_line(dp, ma), changed_line); -- "a changed note"

  -- 4. "a changed meal later": 30 minutes, and longer, after the last pop-up.
  -- (The ones before it get older first, so that this one is the last.)
  perform pg_temp.t205_older(dp, interval '1 hour');
  perform pg_temp.t205_sent(dp, interval '30 minutes');
  update public.gym_diet_plans set meals = '[{"name":"Lunch","items":["Rice"]}]' where plan_id = dp;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('4at', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), '4 1 0');
  fails := fails || pg_temp.t205_is('4hq', pg_temp.t205_hq(dp), '2');

  -- 5. "a new name or goal": no pop-up, also long after the last one.
  perform pg_temp.t205_older(dp, interval '2 hours');
  update public.gym_diet_plans set title = 'Lean bulk 2', goal = 'Muscle' where plan_id = dp;
  update public.gym_diet_plans set updated_at = now() where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('5name', pg_temp.t205_n(dp, ma), '4 0');
  -- The next pop-up says the new name.
  update public.gym_diet_plans set notes = 'No nuts' where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('5next', pg_temp.t205_line(dp, ma), 'Your gym changed your diet plan: Lean bulk 2. Tap to see your meals.');

  -- 6. "back to an old text and forward again": A, B, A, B, each an hour apart.
  delete from public.member_push_notes where ref_id = dp;
  for n in 1 .. 4 loop
    perform pg_temp.t205_older(dp, interval '1 hour');
    perform pg_sleep(0.01);
    update public.gym_diet_plans set notes = case when n % 2 = 1 then 'A' else 'B' end where plan_id = dp;
    checks := checks + 1; fails := fails || pg_temp.t205_is('6-' || n, pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), n || ' 1 0');
    perform pg_temp.t205_sent(dp, interval '0 minutes');
  end loop;

  -- 7. "the plan is taken back while a pop-up waits"
  update public.gym_diet_plans set notes = 'C' where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('7waits', pg_temp.t205_n(dp, ma) || ', ' || pg_temp.t205_n(dp, mb), '5 1, 5 1');
  -- Asha is taken off it: hers does not go out, Bina's stays.
  update public.gym_diet_plans set assign = '{"memberIds":["r-bina"],"planIds":[]}' where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('7off', pg_temp.t205_n(dp, ma) || ', ' || pg_temp.t205_n(dp, mb), '5 0, 5 1');
  -- "taken off and put back while a pop-up waits": Asha is told of the change, once, when the 30 minutes are over.
  update public.gym_diet_plans set assign = '{"memberIds":["r-asha","r-bina"],"planIds":[]}' where plan_id = dp;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('7on', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), '6 1 30');
  fails := fails || pg_temp.t205_is('7online', pg_temp.t205_line(dp, ma), 'Your gym changed your diet plan: Lean bulk 2. Tap to see your meals.');
  -- The same, but the 30 minutes are over: at once. (Each time off keeps its closed note, so the count goes up; one waits.)
  perform pg_temp.t205_older(dp, interval '31 minutes');
  update public.gym_diet_plans set assign = '{"memberIds":["r-bina"],"planIds":[]}' where plan_id = dp;
  update public.gym_diet_plans set assign = '{"memberIds":["r-asha","r-bina"],"planIds":[]}' where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('7over', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), '7 1 0');
  -- A new name alone: no new pop-up, and the ones that wait say the new name.
  update public.gym_diet_plans set title = 'Lean bulk 3' where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('7name', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_line(dp, ma) || ' ' || pg_temp.t205_line(dp, mb),
    '7 1 Your gym changed your diet plan: Lean bulk 3. Tap to see your meals. Your gym changed your diet plan: Lean bulk 3. Tap to see your meals.');
  -- "Stop sending": the ones that wait go. The ones that went out stay.
  update public.gym_diet_plans set withdrawn = true where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('7back', pg_temp.t205_n(dp, ma) || ', ' || pg_temp.t205_n(dp, mb), '6 0, 4 0');

  -- 8. "a member who is new on a plan"
  insert into public.gym_diet_plans(gym_id, title, meals, assign) values (gid, 'Cut', fresh::jsonb, '{"memberIds":["r-asha"],"planIds":[]}') returning plan_id into dp;
  perform pg_temp.t205_sent(dp, interval '10 minutes');
  update public.gym_diet_plans set meals = '[{"name":"Lunch","items":["Dal"]}]', assign = '{"memberIds":["r-asha","r-bina"],"planIds":[]}' where plan_id = dp;
  checks := checks + 3;
  fails := fails || pg_temp.t205_is('8bina', pg_temp.t205_line(dp, mb) || ' ' || pg_temp.t205_due(dp, mb), 'New diet plan from your gym: Cut. Tap to see your meals. 0');
  fails := fails || pg_temp.t205_is('8asha', pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), '2 1 20');
  fails := fails || pg_temp.t205_is('8hq', pg_temp.t205_hq(dp), '1');
  -- "taken off and put back with no change": Asha knows this plan and all its changes, so no pop-up.
  perform pg_temp.t205_sent(dp, interval '1 hour');
  update public.gym_diet_plans set assign = '{"memberIds":["r-bina"],"planIds":[]}' where plan_id = dp;
  update public.gym_diet_plans set assign = '{"memberIds":["r-asha","r-bina"],"planIds":[]}' where plan_id = dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('8again', pg_temp.t205_n(dp, ma), '2 0');

  -- 9. "a pop-up that reached no phone does not count"
  foreach x in array array['no-phone', 'late'] loop
    insert into public.gym_diet_plans(gym_id, title, meals, assign) values (gid, 'Cut', fresh::jsonb, '{"memberIds":["r-asha"],"planIds":[]}') returning plan_id into dp;
    perform pg_temp.t205_sent(dp, interval '10 minutes');
    update public.member_push_notes set why_done = x where ref_id = dp;
    update public.gym_diet_plans set notes = 'Eat slowly' where plan_id = dp;
    checks := checks + 1; fails := fails || pg_temp.t205_is('9' || x, pg_temp.t205_n(dp, ma) || ' ' || pg_temp.t205_due(dp, ma), '2 1 0');
  end loop;

  -- 10. "workout plans follow the same rule"
  -- (HQ sent the first ones in part 2.)
  perform pg_temp.t205_older(wref, interval '10 minutes');
  update public.crm_records set data = jsonb_set(wp, '{routines,0,exercises}', '[{"name":"Dip"}]'), version = 3 where gym_id = gid and kind = 'workout_plan' and id = 't205-wp';
  update public.crm_records set data = jsonb_set(wp, '{routines,0,exercises}', '[{"name":"Row"}]'), version = 4 where gym_id = gid and kind = 'workout_plan' and id = 't205-wp';
  checks := checks + 3;
  fails := fails || pg_temp.t205_is('10one', pg_temp.t205_n(wref, ma) || ', ' || pg_temp.t205_n(wref, mb), '2 1, 2 1');
  fails := fails || pg_temp.t205_is('10due', pg_temp.t205_due(wref, ma), '20');
  fails := fails || pg_temp.t205_is('10line', pg_temp.t205_line(wref, ma), 'Your gym changed your workout plan: Push Pull. Tap to see it on the Workout tab.');
  update public.crm_records set data = data || '{"withdrawn":true}', version = 5 where gym_id = gid and kind = 'workout_plan' and id = 't205-wp';
  checks := checks + 1; fails := fails || pg_temp.t205_is('10back', pg_temp.t205_n(wref, ma) || ', ' || pg_temp.t205_n(wref, mb), '1 0, 1 0');

  -- "over midnight": the due time is the last pop-up plus 30 minutes (2due, 3waits); no day is looked at.

  -- 11. "the reported case: ready by mistake": put back, and ready again 8 minutes later.
  insert into public.shop_orders(gym_id, member_id, member_name, order_no, lines, total_p) values (gid, ma, 'Asha', 5401, '[]', 0) returning order_id into o;
  update public.shop_orders set status = 'ready' where order_id = o;
  perform pg_temp.t205_sent(o, interval '8 minutes');
  perform pg_sleep(0.01);
  update public.shop_orders set status = 'ordered' where order_id = o;
  update public.shop_orders set status = 'ready' where order_id = o;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('11two', pg_temp.t205_n(o, ma) || ' ' || pg_temp.t205_due(o, ma), '2 1 0');
  fails := fails || pg_temp.t205_is('11line', pg_temp.t205_line(o, ma), 'Your order 5401 is ready. Collect it at the desk.');
  -- "a double tap": ready again while one waits, and 90 seconds after one went out.
  update public.shop_orders set status = 'ordered' where order_id = o;
  update public.shop_orders set status = 'ready' where order_id = o;
  checks := checks + 1; fails := fails || pg_temp.t205_is('11waits', pg_temp.t205_n(o, ma), '2 1');
  perform pg_temp.t205_sent(o, interval '90 seconds');
  update public.shop_orders set status = 'ordered' where order_id = o;
  update public.shop_orders set status = 'ready' where order_id = o;
  checks := checks + 1; fails := fails || pg_temp.t205_is('11soon', pg_temp.t205_n(o, ma), '2 0');
  -- One that reached no phone does not count.
  update public.member_push_notes set why_done = 'no-phone' where ref_id = o;
  perform pg_sleep(0.01);
  update public.shop_orders set status = 'ordered' where order_id = o;
  update public.shop_orders set status = 'ready' where order_id = o;
  checks := checks + 1; fails := fails || pg_temp.t205_is('11nophone', pg_temp.t205_n(o, ma), '3 1');
  -- "still works: a cancelled order rings", also within 2 minutes.
  perform pg_temp.t205_sent(o, interval '10 seconds');
  update public.shop_orders set status = 'cancelled', cancelled_by = 'gym' where order_id = o;
  checks := checks + 1; fails := fails || pg_temp.t205_is('11cancel', pg_temp.t205_line(o, ma), 'Your gym cancelled your order 5401. Ask at the desk to know why.');
  -- "collected"
  insert into public.shop_orders(gym_id, member_id, member_name, order_no, lines, total_p) values (gid, ma, 'Asha', 5402, '[]', 0) returning order_id into o;
  update public.shop_orders set status = 'ready' where order_id = o;
  perform pg_temp.t205_sent(o, interval '1 hour');
  update public.shop_orders set status = 'collected' where order_id = o;
  checks := checks + 1; fails := fails || pg_temp.t205_is('11collected', pg_temp.t205_n(o, ma), '1 0');

  -- 12. "a waiting pop-up holds up nobody", and "still works: each kind of pop-up goes out at once"
  update public.member_push_notes set done_at = now(), why_done = 'late' where done_at is null;
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route, created_at)
    select gid, mb, 'diet_plan', dp, 't205-wait-' || i, changed_line, '/shop/diet', now() + interval '20 minutes' from generate_series(1, 250) i;
  insert into public.shop_orders(gym_id, member_id, member_name, order_no, lines, total_p) values (gid, ma, 'Asha', 5403, '[]', 0) returning order_id into o;
  update public.shop_orders set status = 'ready' where order_id = o;
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route)
    select gid, ma, k, gen_random_uuid(), 't205-kind-' || k, 'A line for ' || k, '/shop'
      from unnest(array['plan_request', 'report_request', 'gym_reply', 'measurement', 'challenge', 'fee_request']) k;
  r := public.hq_push_direct_next(40);
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('12kinds', (select string_agg(y->>'kind', ',' order by y->>'kind') from jsonb_array_elements(r->'notes') y),
    'challenge,fee_request,gym_reply,measurement,order,plan_request,report_request');
  fails := fails || pg_temp.t205_is('12wait', (select count(*)::text from public.member_push_notes where tag like 't205-wait-%' and done_at is null), '250');
  delete from public.member_push_notes where tag like 't205-wait-%';

  -- 13. "member with pop-ups off, signed out, or no internet on the phone": no note for a member without a push address.
  delete from public.member_push_tokens where member_id = mb;
  insert into public.gym_diet_plans(gym_id, title, meals, assign) values (gid, 'Cut', fresh::jsonb, '{"memberIds":["r-asha","r-bina"],"planIds":[]}') returning plan_id into dp;
  checks := checks + 1; fails := fails || pg_temp.t205_is('13off', pg_temp.t205_n(dp, ma) || ', ' || pg_temp.t205_n(dp, mb), '1 1, 0 0');

  -- 14. "still works: HQ hears of a pop-up that failed": the save of the plan and of the order goes through.
  alter table public.member_push_notes add constraint t205_none check (kind not in ('diet_plan', 'order')) not valid;
  update public.gym_diet_plans set notes = 'Saved' where plan_id = dp;
  update public.shop_orders set status = 'cancelled', cancelled_by = 'gym' where order_id = o;
  alter table public.member_push_notes drop constraint t205_none;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('14saved', (select notes from public.gym_diet_plans where plan_id = dp) || ' ' || (select status from public.shop_orders where order_id = o), 'Saved cancelled');
  fails := fails || pg_temp.t205_is('14fault', (select string_agg(fn || ' ' || state, ',' order by fn) from public.server_faults where fn like '\_push\_note%'), '_push_note 23514,_push_note_diet_plan 23514');

  -- 15. "the reported case: no app member": the answer says it, and the request stays open for 30 days.
  r := public.owner_request_report(ks, 'r-none');
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('15none', (r->>'reach') || ' ' || (r->>'status'), 'none pending');
  fails := fails || pg_temp.t205_is('15days', ((r->>'expiresAt')::bigint - (r->>'createdAt')::bigint)::text, (30::bigint * 86400 * 1000)::text);
  -- "the member joins later": typed is not enough, a verified number is. The same request, read again.
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (gid, 'Chand Rao', public._hash_key('t205-member-c'), '9876520503') returning member_id into mc;
  checks := checks + 1; fails := fails || pg_temp.t205_is('15typed', public.owner_report_requests(ks, 'r-none')->0->>'reach', 'none');
  update public.gym_members set phone_checked_at = now() where member_id = mc;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('15joined', public.owner_report_requests(ks, 'r-none')->0->>'reach', 'ok');
  fails := fails || pg_temp.t205_is('15sees', public.member_report_requests('t205-member-c')->'requests'->0->>'id', r->>'id');
  -- "the member said yes": nothing to say about the reach any more.
  perform public.member_answer_report_request('t205-member-c', (r->>'id')::uuid, 'yes');
  checks := checks + 1; fails := fails || pg_temp.t205_is('15yes', public.owner_report_requests(ks, 'r-none')->0->>'reach', null);
  -- A member who left the gym in the app sees nothing.
  update public.gym_members set left_at = now() where member_id = mc;
  checks := checks + 1; fails := fails || pg_temp.t205_is('15left', public._report_reach(gid, 'r-none'), 'none');

  -- 16. "the number was only typed"
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (gid, 'Hari Om', public._hash_key('t205-member-h'), '9876520505');
  checks := checks + 1; fails := fails || pg_temp.t205_is('16typed', public.owner_request_report(ks, 'r-typed')->>'reach', 'none');

  -- 17. "a number on two people": also when the number is verified. The app shows the question to nobody.
  insert into public.gym_members(gym_id, name, key_hash, checkin_phone) values (gid, 'Dev Nath', public._hash_key('t205-member-d'), '9876520504') returning member_id into md;
  update public.gym_members set phone_checked_at = now(), roster_id = null where member_id = md;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('17two', (public.owner_request_report(ks, 'r-two-1')->>'reach') || ' ' || (public.owner_request_report(ks, 'r-two-2')->>'reach'), 'shared shared');
  fails := fails || pg_temp.t205_is('17app', coalesce(public.member_report_requests('t205-member-d')->'requests', '[]'::jsonb)::text, '[]');
  -- "a shared number, but the app knows the person"
  update public.gym_members set roster_id = 'r-two-1' where member_id = md;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('17known', public._report_reach(gid, 'r-two-1') || ' ' || public._report_reach(gid, 'r-two-2'), 'ok shared');
  fails := fails || pg_temp.t205_is('17sees', (public.member_report_requests('t205-member-d')->'requests'->0->>'id' is not null)::text, 'true');
  -- "a stand-in on a shared number": the person whom the app remembered left the list.
  update public.gym_members set roster_id = 'r-gone' where member_id = md;
  checks := checks + 2;
  fails := fails || pg_temp.t205_is('17standin', public._report_reach(gid, 'r-two-1'), 'shared');
  fails := fails || pg_temp.t205_is('17nobody', coalesce(public.member_report_requests('t205-member-d')->'requests', '[]'::jsonb)::text, '[]');

  -- 18. "no mobile number", and "an archived member": with a number and with none; back again after "Restore member".
  checks := checks + 1;
  fails := fails || pg_temp.t205_is('18number', (public.owner_request_report(ks, 'r-short')->>'reach') || ' ' || (public.owner_request_report(ks, 'r-empty')->>'reach'), 'no_number no_number');
  checks := checks + 1; fails := fails || pg_temp.t205_is('18before', public.owner_request_report(ks, 'r-asha')->>'reach', 'ok');
  update public.crm_records set data = data || '{"archived":true}' where gym_id = gid and kind = 'member' and id in ('r-asha', 'r-empty');
  checks := checks + 1;
  fails := fails || pg_temp.t205_is('18archived', (public.owner_report_requests(ks, 'r-asha')->0->>'reach') || ' ' || (public.owner_report_requests(ks, 'r-empty')->0->>'reach'), 'archived archived');
  update public.crm_records set data = data || '{"archived":false}' where gym_id = gid and kind = 'member' and id = 'r-asha';
  checks := checks + 1; fails := fails || pg_temp.t205_is('18restored', public.owner_report_requests(ks, 'r-asha')->0->>'reach', 'ok');

  -- 19. "another gym", and who may ask: nobody from outside.
  checks := checks + 3;
  fails := fails || pg_temp.t205_is('19gymb', pg_temp.t205_run(format('select public.owner_request_report(%L, %L)', kob, 'r-none')), 'NO_MEMBER');
  fails := fails || pg_temp.t205_is('19reach', (has_function_privilege('anon', 'public._report_reach(uuid, text)', 'execute')
    or has_function_privilege('authenticated', 'public._report_reach(uuid, text)', 'execute'))::text, 'false');
  fails := fails || pg_temp.t205_is('19rest', (has_function_privilege('anon', 'public.hq_push_direct_next(int)', 'execute')
    or has_function_privilege('authenticated', 'public.hq_push_direct_next(int)', 'execute')
    or not has_function_privilege('service_role', 'public.hq_push_direct_next(int)', 'execute')
    or has_function_privilege('anon', 'public._push_note_rosters(uuid, jsonb, text[], boolean, text, uuid, text, text, text, text)', 'execute')
    or has_function_privilege('anon', 'public._report_desk_json(uuid, public.gym_report_requests)', 'execute'))::text, 'false');
  perform set_config('request.jwt.claims', '', true);

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
