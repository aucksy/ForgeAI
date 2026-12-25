-- The words of the reply pop-up (0203). Runs in CI after every migration (scripts/ci/db_checks.sh); can also be pasted into
-- the live SQL Editor. It ALWAYS ends in an error, which undoes the test rows:
--   "RESULT PASS (n checks)" or "RESULT FAIL: label:what came back".
-- Red without 0203: nameless, complaint, complaint2, desk, nowords and newline.

create or replace function pg_temp.t203_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  ga uuid; s_owner uuid; s_desk uuid; ma uuid;
  kop text := 't203-owner-session'; kd text := 't203-desk-session'; ka text := 't203-member-asha';
  tq uuid; tf uuid; tn uuid; tc uuid; td uuid; r jsonb;
  fails text := ''; checks int := 0;
  secret text := 'We asked Bharat to look at the locker.';
begin
  -- Real notes (live SQL Editor) never get in the way: closed for this test only (undone at the end).
  update public.member_push_notes set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T203 Gym', 'T203GY', 1) returning gym_id into ga;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Owner Singh', '9876520301', 'owner') returning staff_id into s_owner;
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Ravi Desk', '9876520302', 'staff') returning staff_id into s_desk;
  insert into public.gym_sessions(staff_id, key_hash) values (s_owner, public._hash_key(kop)), (s_desk, public._hash_key(kd));
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'member', 'm-asha', '{"fullName":"Asha Verma","phone":"+919829020301"}', 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash) values (ga, 'Asha', '+919829020301', public._hash_key(ka)) returning member_id into ma;
  update public.gym_members set phone_checked_at = now() where gym_id = ga;
  perform public.member_save_push_token(ka, 't203-token-asha-xxxxxxxxxxxx');

  tq := (public.member_talk_send(ka, 'question', false, 'Are you open on Diwali?')->'thread'->>'id')::uuid;
  tf := (public.member_talk_send(ka, 'feedback', false, 'More racks please.')->'thread'->>'id')::uuid;
  tn := (public.member_talk_send(ka, 'feedback', true, 'The music is too loud.')->'thread'->>'id')::uuid;
  tc := (public.member_talk_send(ka, 'complaint', false, 'My phone was taken from the locker.')->'thread'->>'id')::uuid;
  td := (public.member_talk_send_to(ka, 'complaint', false, 'The changing room is not clean.', 'desk')->'thread'->>'id')::uuid;
  checks := checks + 1; fails := fails || pg_temp.t203_is('threads', (select count(*)::text from public.gym_talk_threads where gym_id = ga), '5');
  -- One transaction has one now(): the member last looked a minute ago, so a reply is newer (0069's test does the same).
  update public.gym_talk_threads set member_seen_at = now() - interval '1 minute' where gym_id = ga;
  delete from public.member_push_notes where gym_id = ga;

  -- 1. A question: the words stay in the pop-up, spaces and lines made one, 150 letters at most (as before).
  perform public.owner_talk_reply(kd, tq, E'Yes,\n 6 am to 12 noon.');
  checks := checks + 1; fails := fails || pg_temp.t203_is('question',
    (select string_agg(kind || '|' || route || '|' || line, ';') from public.member_push_notes where gym_id = ga),
    'gym_reply|/shop/message|Reply to your message: Yes, 6 am to 12 noon.');
  delete from public.member_push_notes where gym_id = ga;
  perform public.owner_talk_reply(kd, tq, repeat('a', 400));
  checks := checks + 1; fails := fails || pg_temp.t203_is('long',
    (select string_agg(line, ';') from public.member_push_notes where gym_id = ga), 'Reply to your message: ' || repeat('a', 150));
  delete from public.member_push_notes where gym_id = ga;

  -- 2. Feedback with the member's name: as before.
  perform public.owner_talk_reply(kop, tf, 'A second rack comes next month.');
  checks := checks + 1; fails := fails || pg_temp.t203_is('feedback',
    (select string_agg(line, ';') from public.member_push_notes where gym_id = ga), 'Reply to your message: A second rack comes next month.');
  delete from public.member_push_notes where gym_id = ga;

  -- 3. Feedback without a name: the sentence.
  perform public.owner_talk_reply(kop, tn, 'We turn the music down from 6 pm.');
  checks := checks + 1; fails := fails || pg_temp.t203_is('nameless',
    (select string_agg(kind || '|' || route || '|' || line, ';') from public.member_push_notes where gym_id = ga),
    'gym_reply|/shop/message|Your gym replied to your message. Tap to read it.');
  delete from public.member_push_notes where gym_id = ga;

  -- 4. A complaint: the sentence, also in the panel's own form with an id for the save (0139), and once only.
  perform public.owner_talk_reply(kop, tc, secret);
  checks := checks + 1; fails := fails || pg_temp.t203_is('complaint',
    (select string_agg(kind || '|' || route || '|' || line, ';') from public.member_push_notes where gym_id = ga),
    'gym_reply|/shop/message|Your gym replied to your message. Tap to read it.');
  delete from public.member_push_notes where gym_id = ga;
  perform public.owner_talk_reply(kop, tc, secret, 'act2030001ab-00000000');
  perform public.owner_talk_reply(kop, tc, secret, 'act2030001ab-00000000');
  checks := checks + 1; fails := fails || pg_temp.t203_is('complaint2',
    (select string_agg(line, ';') from public.member_push_notes where gym_id = ga), 'Your gym replied to your message. Tap to read it.');
  delete from public.member_push_notes where gym_id = ga;
  -- A complaint to "Gym admin" that the front desk answers (0096).
  perform public.owner_talk_reply(kd, td, 'Bharat cleans it from tomorrow.');
  checks := checks + 1; fails := fails || pg_temp.t203_is('desk',
    (select string_agg(line, ';') from public.member_push_notes where gym_id = ga), 'Your gym replied to your message. Tap to read it.');
  checks := checks + 1; fails := fails || pg_temp.t203_is('nowords',
    (select count(*)::text from public.member_push_notes where gym_id = ga and line like '%Bharat%'), '0');

  -- 5. The member still reads the whole reply in the app, and sees that it is new.
  checks := checks + 1; fails := fails || pg_temp.t203_is('inapp',
    (select count(*)::text from public.gym_talk_messages where thread_id = tc and from_gym and body = secret), '2');
  checks := checks + 1; fails := fails || pg_temp.t203_is('unread', (coalesce((public.member_talk_unread(ka)->>'unread')::int, 0) > 0)::text, 'true');
  r := public.member_talk_list(ka);
  checks := checks + 1; fails := fails || pg_temp.t203_is('list', (position('Bharat' in r::text) > 0)::text, 'true');
  checks := checks + 1; fails := fails || pg_temp.t203_is('read', public.member_talk_unread(ka)->>'unread', '0');

  -- 6. The function: one new line only, the same rights.
  checks := checks + 1; fails := fails || pg_temp.t203_is('newline',
    (select ((length(prosrc) - length(replace(prosrc, 'Your gym replied to your message. Tap to read it.', ''))) / length('Your gym replied to your message. Tap to read it.'))::text
       from pg_proc where oid = 'public.owner_talk_reply(text, uuid, text)'::regprocedure), '1');
  checks := checks + 1; fails := fails || pg_temp.t203_is('rights',
    (has_function_privilege('anon', 'public.owner_talk_reply(text, uuid, text)', 'execute')
     and has_function_privilege('authenticated', 'public.owner_talk_reply(text, uuid, text, text)', 'execute'))::text, 'true');

  -- 7. The notes of before 0203: its two UPDATE commands, word for word (apps/dashboard/test/crm/privateReplyNotes.test.ts
  -- compares them with the file). In CI the file itself ran on an empty table.
  delete from public.member_push_notes where gym_id = ga;
  insert into public.member_push_notes(gym_id, member_id, kind, ref_id, tag, line, route, done_at)
    select ga, ma, 'gym_reply', x.ref, 't203:' || x.tag, 'Reply to your message: old words', '/shop/message', x.done
      from (values
        ('1-complaint', (select msg_id from public.gym_talk_messages where thread_id = tc order by msg_id limit 1), null::timestamptz),
        ('2-nameless',  (select msg_id from public.gym_talk_messages where thread_id = tn order by msg_id limit 1), now()),
        ('3-question',  (select msg_id from public.gym_talk_messages where thread_id = tq order by msg_id limit 1), now()),
        ('4-left',      gen_random_uuid(), now())) as x(tag, ref, done);
update public.member_push_notes n set line = 'Your gym replied to your message. Tap to read it.'
  from public.gym_talk_messages m join public.gym_talk_threads t on t.thread_id = m.thread_id
 where n.kind = 'gym_reply' and m.msg_id = n.ref_id and (t.kind = 'complaint' or t.anonymous)
   and n.line like 'Reply to your message: %';
update public.member_push_notes n set line = 'Your gym replied to your message. Tap to read it.'
 where n.kind = 'gym_reply' and n.done_at is not null and n.line like 'Reply to your message: %'
   and not exists (select 1 from public.gym_talk_messages m where m.msg_id = n.ref_id);
  checks := checks + 1; fails := fails || pg_temp.t203_is('oldnotes',
    (select string_agg(substr(tag, 6) || '|' || line, ';' order by tag) from public.member_push_notes where gym_id = ga),
    '1-complaint|Your gym replied to your message. Tap to read it.;2-nameless|Your gym replied to your message. Tap to read it.;'
    || '3-question|Reply to your message: old words;4-left|Your gym replied to your message. Tap to read it.');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
