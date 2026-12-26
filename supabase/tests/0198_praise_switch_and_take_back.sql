-- R-1251 and R-1253, beside 0198_praise_own_limit.sql: a member who switched "Messages from my gym" off gets no pop-up for
-- "Well done", and still finds it in the inbox; a message that is taken back or cancelled leaves the member's inbox.
-- (The switch lives on the phone: off = the phone takes its push address away, member_clear_push_token, 0038.)
-- Runs in CI after every migration (scripts/ci/db_checks.sh); pasted into the SQL Editor it always ends in an error and so
-- changes nothing: "RESULT PASS (n checks)" or "RESULT FAIL: ..." (label:what came back). Made-up gym only.

create or replace function pg_temp.t198b_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- What the sender gets next: the title and the push addresses, or 'nothing'.
create or replace function pg_temp.t198b_next() returns text language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.hq_push_next(40);
  perform set_config('request.jwt.claims', '', true);
  return coalesce((r->>'title') || '>' || (select string_agg(x, ',' order by x) from jsonb_array_elements_text(r->'tokens') x), 'nothing');
end $$;

-- The titles in a member's inbox, A to Z.
create or replace function pg_temp.t198b_inbox(p_key text) returns text language sql as $$
  select coalesce(string_agg(e->>'title', ',' order by e->>'title'), 'empty') from jsonb_array_elements(public.member_messages(p_key)) e
$$;

do $t198b$
declare
  g uuid; ma uuid; mb uuid; m jsonb; one uuid; late_kept uuid; late_gone uuid;
  ko text := 't198b-owner'; ka text := 't198b-asha'; kb text := 't198b-bina';
  ta text := 't198b-token-asha-aaaaaaaaaaaa'; tb text := 't198b-token-bina-bbbbbbbbbbbb';
  noon timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day 12 hours') at time zone 'Asia/Kolkata';
  fails text := ''; checks int := 0;
begin
  -- Real jobs (live SQL Editor) never get in the way: finished for this test only (undone at the end).
  update public.push_jobs set done_at = now() where done_at is null;

  insert into public.gyms(name, join_code, crm_version) values ('T198B Gym', 'T198BG', 1) returning gym_id into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g, public._hash_key(ko));
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Asha', public._hash_key(ka)) returning member_id into ma;
  insert into public.gym_members(gym_id, name, key_hash) values (g, 'Bina', public._hash_key(kb)) returning member_id into mb;
  perform public.member_save_push_token(ka, ta);
  perform public.member_save_push_token(kb, tb);

  -- 1. The member with the switch on: "Well done" goes to her phone. (So the sender works in this test.)
  perform public.owner_send_message(ko, 'announcement', 'Well done Asha', '', array[ma]);
  checks := checks + 1; fails := fails || pg_temp.t198b_is('1on', pg_temp.t198b_next(), 'Well done Asha>' || ta);

  -- 2. Bina switches gym messages off. Her "Well done" is marked and has a job, and no phone gets it; the inbox has it.
  checks := checks + 1; fails := fails || pg_temp.t198b_is('2switch', public.member_clear_push_token(kb, tb)->>'removed', '1');
  m := public.owner_send_message(ko, 'announcement', 'Well done Bina', '', array[mb]);
  checks := checks + 1; fails := fails || pg_temp.t198b_is('2marked', (m->>'apart') || '/' || (m->>'quiet'), 'person/false');
  checks := checks + 1; fails := fails || pg_temp.t198b_is('2job',
    (select count(*)::text from public.push_jobs where ref_id = (m->>'id')::uuid and done_at is null), '1');
  checks := checks + 1; fails := fails || pg_temp.t198b_is('2off', pg_temp.t198b_next(), 'nothing');
  checks := checks + 1; fails := fails || pg_temp.t198b_is('2sent',
    (select sent || '/' || (done_at is not null) from public.push_jobs where ref_id = (m->>'id')::uuid), '0/true');
  checks := checks + 1; fails := fails || pg_temp.t198b_is('2inbox', pg_temp.t198b_inbox(kb), 'Well done Bina');

  -- 3. On again: the next one goes to her phone.
  perform public.member_save_push_token(kb, tb);
  perform public.owner_send_message(ko, 'announcement', 'Great week', '', array[mb]);
  checks := checks + 1; fails := fails || pg_temp.t198b_is('3onAgain', pg_temp.t198b_next(), 'Great week>' || tb);

  -- 4. Take back: it leaves every inbox, the others stay.
  one := (public.owner_send_message(ko, 'closed', 'Closed on Sunday', '')->>'id')::uuid;
  checks := checks + 1; fails := fails || pg_temp.t198b_is('4before', pg_temp.t198b_inbox(ka) || ' | ' || pg_temp.t198b_inbox(kb),
    'Closed on Sunday,Well done Asha | Closed on Sunday,Great week,Well done Bina');
  perform public.owner_withdraw_message(ko, one);
  checks := checks + 1; fails := fails || pg_temp.t198b_is('4after', pg_temp.t198b_inbox(ka) || ' | ' || pg_temp.t198b_inbox(kb),
    'Well done Asha | Great week,Well done Bina');

  -- 5. Cancel: two messages wait for tomorrow and one is cancelled. When their time has come, only the other one is there.
  late_kept := (public.owner_send_message(ko, 'announcement', 'Late kept', '', null, noon)->>'id')::uuid;
  late_gone := (public.owner_send_message(ko, 'announcement', 'Late cancelled', '', null, noon)->>'id')::uuid;
  perform public.owner_withdraw_message(ko, late_gone);
  checks := checks + 1; fails := fails || pg_temp.t198b_is('5waits', pg_temp.t198b_inbox(ka), 'Well done Asha');
  update public.gym_messages set send_at = now() - interval '1 minute' where message_id in (late_kept, late_gone);
  checks := checks + 1; fails := fails || pg_temp.t198b_is('5came', pg_temp.t198b_inbox(ka), 'Late kept,Well done Asha');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks; end if;
  raise exception 'RESULT FAIL:%', fails;
end $t198b$;
