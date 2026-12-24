-- One alert for a new person (0189, R-1189 slice 2: openspec/changes/desk-side-of-joining/design.md D8 to D12). Runs in CI
-- after every migration (scripts/ci/db_checks.sh); can also be pasted into the live SQL Editor. It ALWAYS ends in an
-- error, so it changes nothing:
--   "RESULT PASS (n checks)"  - everything worked; the error only undoes the test rows;
--   "RESULT FAIL: ..."         - the checks that failed (label:what came back).
-- One transaction, so now() stands still: time moves by setting created_at back (as 0076). Fake numbers only.

create or replace function pg_temp.t189_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- A person joins the gym in the app p_age ago (the real trigger writes the "joined" row). p_pending: the number they
-- verified that is not on the list. The key is 't189-' and the name in small letters.
create or replace function pg_temp.t189_join(p_gym uuid, p_name text, p_age interval, p_pending text default null) returns uuid
  language plpgsql as $$
declare mid uuid;
begin
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    values (p_gym, p_name, public._hash_key('t189-' || lower(p_name)), now() - p_age, now() - p_age) returning member_id into mid;
  if p_pending is not null then
    insert into public.member_pending_phones(member_id, gym_id, phone) values (mid, p_gym, p_pending);
  end if;
  update public.gym_alerts set created_at = now() - p_age where tag = 'joined:' || mid;
  return mid;
end $$;

-- The join is p_age ago now (only a row that was not sent).
create or replace function pg_temp.t189_age(p_member uuid, p_age interval) returns void
  language sql as $$
  update public.gym_alerts set created_at = now() - p_age where tag = 'joined:' || p_member and sent_at is null
$$;

-- "Become a member": the request and its alert (as 0077, 0081 and 0088 write them), p_age ago. An old one was sent.
create or replace function pg_temp.t189_form(p_gym uuid, p_id text, p_name text, p_phone text, p_age interval, p_more jsonb default '{}')
  returns void language plpgsql as $$
begin
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (p_gym, 'enquiry', p_id, jsonb_build_object('id', p_id, 'name', p_name, 'phone', '+91' || p_phone, 'status', 'open',
       'selfJoin', jsonb_build_object('v', 1, 'name', p_name, 'pay', 'desk', 'paid', false) || p_more), 1);
  perform public._alert(p_gym, 'online_join', p_id, 'online_join:' || p_id || ':1', 'all', true,
    public._alert_first_name(p_name) || ' sent the form.', '/');
  update public.gym_alerts set created_at = now() - p_age,
         sent_at = case when p_age > interval '10 minutes' then now() - p_age end,
         sent_how = case when p_age > interval '10 minutes' then 'instant' end
   where tag = 'online_join:' || p_id || ':1';
end $$;

-- One HQ round: what this test's browser gets, sorted; 'nothing' when it gets nothing. What was sent before counts as 2
-- hours old, so the busy hour of 0175 stays out of these cases.
create or replace function pg_temp.t189_round(p_gym uuid) returns text
  language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims', '', true);
  update public.gym_alerts set sent_at = now() - interval '2 hours' where gym_id = p_gym and sent_at is not null;
  r := public.hq_panel_push_instant(40);
  return coalesce((select string_agg(x->>'body', ' | ' order by (x->>'body') collate "C") from jsonb_array_elements(r->'sends') x
                    where x->>'endpoint' like '%t189-browser-bell'), 'nothing');
end $$;

-- What became of this person's "joined" row: 'waiting', how it was sent, or 'no row'.
create or replace function pg_temp.t189_how(p_member uuid) returns text
  language sql as $$
  select coalesce((select coalesce(sent_how, 'waiting') from public.gym_alerts where tag = 'joined:' || p_member), 'no row')
$$;

-- Is the row in the bell (owner_alert_list) and in the open panel's list (owner_alerts)? '1/1', '0/0'.
create or replace function pg_temp.t189_seen(p_member uuid) returns text
  language sql as $$
  with me as (select alert_id::text as id from public.gym_alerts where tag = 'joined:' || p_member)
  select (select count(*) from jsonb_array_elements(public.owner_alert_list('t189-owner')->'open') x where x->>'id' in (select id from me))
      || '/' || (select count(*) from jsonb_array_elements(public.owner_alerts('t189-owner')->'alerts') x where x->>'id' in (select id from me))
$$;

-- A "Become a member" form that this app opened p_age ago; p_used: the join page took it then.
create or replace function pg_temp.t189_ticket(p_gym uuid, p_member uuid, p_phone text, p_age interval, p_used boolean) returns void
  language sql as $$
  insert into public.join_tickets(ticket_hash, gym_id, member_id, phone, expires_at, created_at, used_at)
    values (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), p_gym, p_member, p_phone,
            now() - p_age + interval '15 minutes', now() - p_age, case when p_used then now() - p_age end)
$$;

do $$
declare
  g uuid; ua uuid := gen_random_uuid(); m uuid; m2 uuid; o uuid; off uuid; j0 timestamptz;
  on_list text := ' joined your gym in the MettleUp app. Their phone number is on your member list.';
  off_list text := ' joined your gym in the MettleUp app. Their phone number is not on your member list. Tap to add them.';
  see text := ' joined your gym in the MettleUp app. See them in Members using the app.';
  asks text := ' asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.';
  g2 uuid; t0 timestamptz; ms int; ms2 int;
  fails text := ''; checks int := 0; r jsonb; x text; sig text; k text;
begin
  if to_regprocedure('public._alert_joined_due(public.gym_alerts)') is null then
    raise exception 'RESULT FAIL: 0189 is not there';
  end if;
  insert into public.gyms(name, join_code, crm_version) values ('T189 Gym', 'T189GG', 1) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key('t189-owner'));
  perform public.owner_save_web_push('t189-owner', 'https://fcm.googleapis.com/fcm/send/t189-browser-bell', repeat('B', 87), repeat('A', 22));

  -- 1. The number is on the list: nothing at 39 seconds, one push at 41 seconds, and the row at the same time.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't189-vikram', '{"fullName":"Vikram Rao","phone":"+919000189001"}', 1);
  m := pg_temp.t189_join(g, 'Vikram', interval '39 seconds');
  update public.gym_members set checkin_phone = '+919000189001', phone_checked_at = now() where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t189_is('1early', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '0/0 nothing');
  perform pg_temp.t189_age(m, interval '41 seconds');
  checks := checks + 1; fails := fails || pg_temp.t189_is('1due', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Vikram' || on_list);
  checks := checks + 1; fails := fails || pg_temp.t189_is('1once', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 nothing');

  -- 2. Not on the list: nothing anywhere at 4 minutes, one push and one row at 6 minutes. No number yet: the same.
  m := pg_temp.t189_join(g, 'Ravi', interval '4 minutes', '9000189002');
  checks := checks + 1; fails := fails || pg_temp.t189_is('2early', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_how(m), '0/0 nothing waiting');
  perform pg_temp.t189_age(m, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('2due', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Ravi' || off_list);
  checks := checks + 1; fails := fails || pg_temp.t189_is('2once', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 nothing');
  m := pg_temp.t189_join(g, 'Sana', interval '4 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('2noNumberEarly', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '0/0 nothing');
  perform pg_temp.t189_age(m, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('2noNumber', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Sana' || see);
  -- The desk adds the number by hand in the wait: the next round.
  m := pg_temp.t189_join(g, 'Tina', interval '2 minutes', '9000189003');
  checks := checks + 1; fails := fails || pg_temp.t189_is('2beforeAdd', pg_temp.t189_round(g), 'nothing');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't189-tina', '{"fullName":"Tina Das","phone":"+919000189003"}', 1);
  update public.gym_members set checkin_phone = '+919000189003', phone_checked_at = now() where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t189_is('2added', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Tina' || on_list);
  -- Only the record is new, and the app has not joined it to the person yet: the alert still comes at the next round. It
  -- says where to see them, because "is on your member list" is not proven yet.
  m := pg_temp.t189_join(g, 'Tara', interval '2 minutes', '9000189042');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (g, 'member', 't189-tara', '{"fullName":"Tara Sen","phone":"+919000189042"}', 1);
  checks := checks + 1; fails := fails || pg_temp.t189_is('2addedRecordOnly', pg_temp.t189_round(g), 'Tara' || see);

  -- 3. The form is open: opened 4 minutes after the join and not sent. A new form each time ends at 30 minutes.
  m := pg_temp.t189_join(g, 'Uma', interval '12 minutes', '9000189004');
  perform pg_temp.t189_ticket(g, m, '9000189004', interval '8 minutes', false);
  checks := checks + 1; fails := fails || pg_temp.t189_is('3open', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '0/0 nothing');
  perform pg_temp.t189_age(m, interval '20 minutes');
  update public.join_tickets set created_at = now() - interval '16 minutes' where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t189_is('3left', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Uma' || off_list);
  m := pg_temp.t189_join(g, 'Wali', interval '29 minutes', '9000189005');
  perform pg_temp.t189_ticket(g, m, '9000189005', interval '14 minutes', true);
  perform pg_temp.t189_ticket(g, m, '9000189005', interval '1 minute', false);
  checks := checks + 1; fails := fails || pg_temp.t189_is('3again', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '0/0 nothing');
  perform pg_temp.t189_age(m, interval '31 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('3end', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Wali' || off_list);

  -- 4. A request 3 minutes after the join: one push for the request, no "joined" row.
  m := pg_temp.t189_join(g, 'Asha', interval '3 minutes', '9000189010');
  r := public.member_ask_desk('t189-asha');
  checks := checks + 1; fails := fails || pg_temp.t189_is('4ask', (r->>'sent') || ' ' || pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_round(g),
    'true no row Asha' || asks || ' nothing');
  foreach k in array array['paid', 'notpaid', 'trial'] loop
    m := pg_temp.t189_join(g, initcap(k), interval '3 minutes', '900018902' || length(k));
    perform pg_temp.t189_form(g, 't189-form-' || k, initcap(k) || ' Rao', '900018902' || length(k), interval '0',
      case k when 'paid' then '{"pay":"online","paid":true}'::jsonb when 'trial' then '{"trial":{"days":3}}'::jsonb else '{}'::jsonb end);
    checks := checks + 1; fails := fails || pg_temp.t189_is('4form-' || k, pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_round(g),
      'no row ' || initcap(k) || ' sent the form. nothing');
  end loop;
  m := pg_temp.t189_join(g, 'Farid', interval '3 minutes');
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (g, m, 't189-none', '+919000189011');
  checks := checks + 1; fails := fails || pg_temp.t189_is('4poster', pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_round(g),
    'no row Farid typed their number at the check-in poster. Confirm it on Today. nothing');

  -- 5. The same 15 minutes after the join, when the "joined" alert went: a second push for the job, and the row goes.
  m := pg_temp.t189_join(g, 'Bina', interval '15 minutes', '9000189012');
  checks := checks + 1; fails := fails || pg_temp.t189_is('5first', pg_temp.t189_round(g) || ' ' || pg_temp.t189_how(m), 'Bina' || off_list || ' instant');
  perform public.member_ask_desk('t189-bina');
  checks := checks + 1; fails := fails || pg_temp.t189_is('5ask', pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g), 'no row Bina' || asks);
  m := pg_temp.t189_join(g, 'Chetan', interval '15 minutes', '9000189013');
  x := pg_temp.t189_round(g);
  perform pg_temp.t189_form(g, 't189-form-chetan', 'Chetan Das', '9000189013', interval '0');
  checks := checks + 1; fails := fails || pg_temp.t189_is('5form', x || ' ' || pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g),
    'Chetan' || off_list || ' no row Chetan sent the form.');
  m := pg_temp.t189_join(g, 'Dev', interval '15 minutes');
  x := pg_temp.t189_round(g);
  insert into public.gym_phone_links(gym_id, app_member, roster_id, phone) values (g, m, 't189-none', '+919000189014');
  checks := checks + 1; fails := fails || pg_temp.t189_is('5poster', x || ' ' || pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g),
    'Dev' || see || ' no row Dev typed their number at the check-in poster. Confirm it on Today.');

  -- 6. The web form first, the app after it. Still open, 1 hour or 23 hours before the join: only that alert.
  perform pg_temp.t189_form(g, 't189-web-esha', 'Esha Nair', '9000189015', interval '66 minutes');
  m := pg_temp.t189_join(g, 'Esha', interval '6 minutes', '9000189015');
  checks := checks + 1; fails := fails || pg_temp.t189_is('6hour', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_how(m), '0/0 nothing no row');
  perform pg_temp.t189_form(g, 't189-web-gita', 'gita bose', '9000189016', interval '23 hours 6 minutes');
  m := pg_temp.t189_join(g, 'Gita', interval '6 minutes', '9000189016');
  checks := checks + 1; fails := fails || pg_temp.t189_is('6day', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_how(m), '0/0 nothing no row');
  -- 25 hours before; finished; or another number: the join alert goes too.
  perform pg_temp.t189_form(g, 't189-web-hari', 'Hari Om', '9000189017', interval '25 hours 6 minutes');
  m := pg_temp.t189_join(g, 'Hari', interval '6 minutes', '9000189017');
  checks := checks + 1; fails := fails || pg_temp.t189_is('6old', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Hari' || off_list);
  perform pg_temp.t189_form(g, 't189-web-isha', 'Isha Rao', '9000189018', interval '66 minutes');
  update public.crm_records set data = data || '{"status":"joined"}' where gym_id = g and kind = 'enquiry' and id = 't189-web-isha';
  m := pg_temp.t189_join(g, 'Isha', interval '6 minutes', '9000189018');
  checks := checks + 1; fails := fails || pg_temp.t189_is('6finished', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Isha' || off_list);
  perform pg_temp.t189_form(g, 't189-web-jaya', 'Jaya Rao', '9000189019', interval '66 minutes');
  m := pg_temp.t189_join(g, 'Jaya', interval '6 minutes', '9000189030');
  checks := checks + 1; fails := fails || pg_temp.t189_is('6number', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Jaya' || off_list);

  -- 7. Two persons with one first name: only the row of the one who asks goes.
  m := pg_temp.t189_join(g, 'Kiran', interval '3 minutes', '9000189031');
  m2 := pg_temp.t189_join(g, 'Kiran Pal', interval '3 minutes', '9000189032');
  perform public.member_ask_desk('t189-kiran pal');
  checks := checks + 1; fails := fails || pg_temp.t189_is('7name', pg_temp.t189_how(m) || ' ' || pg_temp.t189_how(m2) || ' ' || pg_temp.t189_round(g), 'waiting no row Kiran' || asks);
  perform pg_temp.t189_age(m, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('7other', pg_temp.t189_round(g), 'Kiran' || off_list);
  -- 8. A mother and her child with one number: the mother asks, the child's alert still goes at 6 minutes.
  m := pg_temp.t189_join(g, 'Lata', interval '3 minutes', '9000189033');
  m2 := pg_temp.t189_join(g, 'Mini', interval '3 minutes', '9000189033');
  perform public.member_ask_desk('t189-lata');
  checks := checks + 1; fails := fails || pg_temp.t189_is('8mother', pg_temp.t189_how(m) || ' ' || pg_temp.t189_how(m2) || ' ' || pg_temp.t189_round(g), 'no row waiting Lata' || asks);
  perform pg_temp.t189_age(m2, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('8child', pg_temp.t189_seen(m2) || ' ' || pg_temp.t189_round(g), '1/1 Mini' || off_list);

  -- 9. No real name in the app: the form that was opened from this app tells who it is (the ticket). Without the ticket the
  --    two cannot be matched, so both go.
  m := pg_temp.t189_join(g, 'A member', interval '7 minutes', '9000189034');
  perform pg_temp.t189_ticket(g, m, '9000189034', interval '4 minutes', true);
  perform pg_temp.t189_form(g, 't189-form-neha', 'Neha Gupta', '9000189034', interval '0');
  checks := checks + 1; fails := fails || pg_temp.t189_is('9ticket', pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_round(g), 'no row Neha sent the form. nothing');
  -- Two persons with one number both opened the form: the row of the one who sent it goes, the other's stays.
  m := pg_temp.t189_join(g, 'Lakshmi', interval '3 minutes', '9000189041');
  m2 := pg_temp.t189_join(g, 'Ravindra', interval '3 minutes', '9000189041');
  perform pg_temp.t189_ticket(g, m, '9000189041', interval '2 minutes', true);
  perform pg_temp.t189_ticket(g, m2, '9000189041', interval '1 minute', true);
  perform pg_temp.t189_form(g, 't189-form-minu', 'Minu Das', '9000189041', interval '0');
  checks := checks + 1; fails := fails || pg_temp.t189_is('9one number', pg_temp.t189_how(m) || ' ' || pg_temp.t189_how(m2) || ' ' || pg_temp.t189_round(g), 'waiting no row Minu sent the form.');
  perform pg_temp.t189_age(m, interval '18 minutes');
  update public.join_tickets set created_at = now() - interval '16 minutes' where member_id = m;  -- the form's wait is over
  checks := checks + 1; fails := fails || pg_temp.t189_is('9the other', pg_temp.t189_seen(m) || ' ' || pg_temp.t189_round(g), '1/1 Lakshmi' || off_list);
  m := pg_temp.t189_join(g, 'Friend', interval '6 minutes', '9000189035');
  perform pg_temp.t189_form(g, 't189-form-omar', 'Omar Ali', '9000189035', interval '0');
  checks := checks + 1; fails := fails || pg_temp.t189_is('9noticket', pg_temp.t189_round(g), 'Friend' || off_list || ' | Omar sent the form.');

  -- 10. The person asks, and the request is closed: no "joined" row comes back, and the request stands in History.
  m := pg_temp.t189_join(g, 'Pooja', interval '3 minutes', '9000189036');
  perform public.member_ask_desk('t189-pooja');
  update public.crm_records set data = data || '{"status":"lost"}'
   where gym_id = g and kind = 'enquiry' and data->'deskAsk'->>'appMember' = m::text;
  checks := checks + 1; fails := fails || pg_temp.t189_is('10back', pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g) || ' '
    || (select count(*) from jsonb_array_elements(public.owner_alert_list('t189-owner')->'history') h where h->>'line' = 'Pooja' || asks), 'no row nothing 1');

  -- 11. The person left in the wait: no push, and no row before or after the round.
  m := pg_temp.t189_join(g, 'Rohan', interval '6 minutes', '9000189037');
  update public.gym_members set left_at = now() where member_id = m;
  checks := checks + 1; fails := fails || pg_temp.t189_is('11left', concat_ws(' ', pg_temp.t189_seen(m), pg_temp.t189_round(g), pg_temp.t189_how(m)), '0/0 nothing none');
  update public.gym_alerts set sent_at = now() where tag = 'joined:' || m;  -- the round above, not "2 hours ago"
  checks := checks + 1; fails := fails || pg_temp.t189_is('11after', pg_temp.t189_seen(m), '0/0');

  -- 12. Installs again 3 minutes after the join, and the two entries are joined by the number: one push, 6 minutes after
  --     the FIRST join. The list record (which holds the visits) and the offers go with the person.
  o := pg_temp.t189_join(g, 'Sunil', interval '3 minutes');
  update public.gym_members set checkin_phone = '+919000189038', phone_checked_at = now(), roster_id = 't189-sunil' where member_id = o;
  insert into public.gym_offers(gym_id, title, starts_on, join_until) values (g, 'T189 offer', current_date - 1, current_date + 5) returning offer_id into off;
  insert into public.offer_members(offer_id, roster_id, gym_id, member_id, joined_on, window_ends_on, notice_version)
    values (off, 't189-sunil', g, o, current_date, current_date + 30, 'v1');
  m := pg_temp.t189_join(g, 'Sunil S', interval '0');
  update public.gym_members set checkin_phone = '+919000189038', phone_checked_at = now() where member_id = m;
  select created_at into j0 from public.gym_alerts where tag = 'joined:' || m and ref_id = m::text;
  checks := checks + 1; fails := fails || pg_temp.t189_is('12joined', concat_ws(' ', (select left_reason from public.gym_members where member_id = o),
    pg_temp.t189_how(o), pg_temp.t189_how(m), (j0 = now() - interval '3 minutes')::text, pg_temp.t189_round(g)), 'merged no row waiting true nothing');
  checks := checks + 1; fails := fails || pg_temp.t189_is('12kept', concat_ws('/', (select roster_id from public.gym_members where member_id = m),
    (select count(*) from public.offer_members where member_id = m and left_at is null)), 't189-sunil/1');
  perform pg_temp.t189_age(m, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('12push', pg_temp.t189_round(g) || ' ' || pg_temp.t189_round(g), 'Sunil' || see || ' nothing');
  -- After the push: no second one.
  m2 := pg_temp.t189_join(g, 'Sunil T', interval '0');
  update public.gym_members set joined_at = now() - interval '7 minutes' where member_id = m;
  update public.gym_members set checkin_phone = '+919000189038', phone_checked_at = now() where member_id = m2;
  perform pg_temp.t189_age(m2, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('12second', concat_ws(' ', (select left_reason from public.gym_members where member_id = m),
    pg_temp.t189_how(m2), pg_temp.t189_round(g)), 'merged no row nothing');
  -- The same, joined by the same MettleUp account (no number).
  insert into auth.users(instance_id, id, aud, role, email) values
    ('00000000-0000-0000-0000-000000000000', ua, 'authenticated', 'authenticated', 't189-' || ua || '@example.invalid');
  o := pg_temp.t189_join(g, 'Veer', interval '3 minutes');
  m := pg_temp.t189_join(g, 'Veer S', interval '0');
  insert into public.gym_member_signins(member_id, user_id, gym_id) values (o, ua, g), (m, ua, g);
  checks := checks + 1; fails := fails || pg_temp.t189_is('12account', concat_ws(' ', public._member_join_up(m)::text, pg_temp.t189_how(o), pg_temp.t189_how(m), pg_temp.t189_round(g)),
    '1 no row waiting nothing');
  perform pg_temp.t189_age(m, interval '6 minutes');
  checks := checks + 1; fails := fails || pg_temp.t189_is('12accountPush', pg_temp.t189_round(g) || ' ' || pg_temp.t189_round(g), 'Veer' || see || ' nothing');

  -- 13. Other alerts touch no "joined" row, and go as before.
  m := pg_temp.t189_join(g, 'Zoya', interval '3 minutes', '9000189039');
  perform public._alert(g, 'plan_request', m::text, 't189:plan', 'all', true, 'Zoya asked to pause.', '/');
  perform public._alert(g, 'shop_order', m::text, 't189:order', 'all', true, 'New shop order.', '/shop');
  perform public._alert(g, 'member_complaint', 't189-c', 't189:complaint', 'owner', true, 'Zoya sent a complaint.', '/member-messages');
  perform public._alert(g, 'member_question', 't189-q', 't189:question', 'all', false, 'Zoya sent a question.', '/member-messages');
  perform public._alert(g, 'paid_online', 't189-p', 't189:paid', 'all', false, 'Zoya paid online.', '/money');
  perform public._alert(g, 'test_alert', 't189-t', 't189:test', 'all', true, 'This is a test.', '/');
  checks := checks + 1; fails := fails || pg_temp.t189_is('13others', pg_temp.t189_how(m) || ' ' || pg_temp.t189_round(g) || ' ' || pg_temp.t189_how(m),
    'waiting New shop order. | This is a test. | Zoya asked to pause. | Zoya sent a complaint. waiting');
  -- A row that names nobody: no error, and it is sent to nobody.
  insert into public.gym_alerts(gym_id, kind, ref_id, tag, audience, urgent, line, route, created_at)
    values (g, 'member_joined', 'not-an-id', 'joined:not-an-id', 'all', true, 'Nobody' || see, '/members/app', now() - interval '6 minutes');
  x := pg_temp.t189_round(g);
  checks := checks + 1; fails := fails || pg_temp.t189_is('13nobody', x || ' '
    || (select sent_how from public.gym_alerts where tag = 'joined:not-an-id'), 'nothing none');

  -- 14. Nobody outside may call the helpers, and each reads with a fixed search path.
  foreach sig in array array['_alert_joined_phone(uuid)', '_alert_joined_due(public.gym_alerts)', '_alert_request_people(public.gym_alerts, uuid)',
                             '_alert_joined_heard(public.gym_alerts)', '_alert_joined_wanted(public.gym_alerts)',
                             '_alert_joined_shown(public.gym_alerts)', '_alert_joined_line(text, boolean)', '_alert_request_says_it()',
                             '_member_join_into(uuid, uuid)', 'hq_panel_push_instant(int)'] loop
    checks := checks + 1;
    if has_function_privilege('anon', 'public.' || sig, 'execute')
       or has_function_privilege('authenticated', 'public.' || sig, 'execute')
       or not exists (select 1 from pg_proc p where p.oid = ('public.' || sig)::regprocedure and p.proconfig::text like '%search_path=public%')
    then fails := fails || ' 14:' || sig; end if;
  end loop;

  -- 16. A big gym: 1,000 members, 50 joins that are due and 50 open requests. The push and the bell stay fast.
  insert into public.gyms(name, join_code, crm_version) values ('T189 Big Gym', 'T189BG', 1) returning gym_id into g2;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g2, public._hash_key('t189-owner2'));
  insert into public.gym_members(gym_id, name, key_hash, joined_at, last_seen)
    select g2, 'Person ' || n, public._hash_key('t189-big-' || n), now() - interval '6 minutes', now() from generate_series(1, 1000) n;
  insert into public.member_pending_phones(member_id, gym_id, phone)
    select member_id, g2, (9100000000 + substr(name, 8)::int)::text from public.gym_members where gym_id = g2;
  delete from public.gym_alerts where gym_id = g2 and alert_id not in
    (select alert_id from public.gym_alerts where gym_id = g2 and tag like 'joined:%' order by alert_id limit 50);
  update public.gym_alerts set created_at = now() - interval '6 minutes' where gym_id = g2;
  for n in 1..50 loop
    perform pg_temp.t189_form(g2, 't189-big-' || n, 'Other ' || n, (9200000000 + n)::text, interval '20 minutes');
  end loop;
  t0 := clock_timestamp();
  perform public.owner_alert_list('t189-owner2');
  ms := 1000 * extract(epoch from clock_timestamp() - t0);
  t0 := clock_timestamp();
  perform pg_temp.t189_round(g2);
  ms2 := 1000 * extract(epoch from clock_timestamp() - t0);
  raise notice '0189 big gym: bell % ms, push % ms', ms, ms2;
  checks := checks + 1; fails := fails || pg_temp.t189_is('16sent', (select count(*)::text from public.gym_alerts
    where gym_id = g2 and tag like 'joined:%' and sent_at is not null), '50');
  -- 50 x 50 pairs take about 1 to 2.5 s on a cloud machine (a slow one said 2,288 ms); a real gym has some joins and some
  -- requests in 30 minutes. The limit is only there to find a step that also walks over all 1,000 members (minutes).
  checks := checks + 1; if ms > 15000 or ms2 > 15000 then fails := fails || format(' 16slow:bell %s ms, push %s ms', ms, ms2); end if;

  -- 15. LAST (it breaks a helper for the rest of this transaction): the part that takes the row away fails. The request
  --     is saved, its alert goes, the member sees no error, and the "joined" row stays.
  m := pg_temp.t189_join(g, 'Yash', interval '3 minutes', '9000189040');
  create or replace function public._alert_request_people(a public.gym_alerts, p_only uuid default null) returns setof uuid
    language plpgsql stable security definer set search_path = public as $f$ begin raise exception 't189 broken'; end $f$;
  r := public.member_ask_desk('t189-yash');
  checks := checks + 1; fails := fails || pg_temp.t189_is('15broken', concat_ws(' ', r->>'ok', r->>'sent',
    (select count(*) from public.crm_records where gym_id = g and kind = 'enquiry' and data->'deskAsk'->>'appMember' = m::text),
    (select count(*) from public.gym_alerts where gym_id = g and line = 'Yash' || asks), pg_temp.t189_how(m)), 'true true 1 1 waiting');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
