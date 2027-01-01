-- Only the length and the sum of the answer of make-undo.sql. It only reads.
-- F673: prints the UNDO of 0236 and 0237, made from the functions as they are NOW. It only reads.
-- On the live evening: run it BEFORE 0236 and save the answer as undo-both.sql; run it again BEFORE 0237 and save it as undo-0237.sql.
-- To go back: paste the saved text in the SQL Editor and run it. undo-0237.sql goes back to "0236 only", undo-both.sql to before both.
-- 0238 is taken back first, with its own file. The new columns, the wider checks, the index and the alerts that were made stay: the
-- functions of before do not read them. A challenge with more than 60 free days stays as it is; today's apps can not show it.
with want(fn) as (values
  ('public._challenge_entrants(public.gym_challenges)'), ('public._challenge_hitters(public.gym_challenges)'),
  ('public._challenge_value(public.gym_challenges, uuid)'), ('public.member_board_push(text, jsonb, boolean)'), ('public.member_board(text)'),
  ('public._challenge_results(uuid)'), ('public._challenge_rewards(uuid)'), ('public.owner_confirm_challenge_reward(text, uuid, uuid, boolean)'),
  ('public.owner_challenge_prize_by_hand(text, uuid, uuid, boolean)'), ('public.owner_challenges(text)'), ('public.owner_offers(text)'),
  ('public._member_fresh_install(uuid)'), ('public._member_join_into(uuid, uuid)'), ('public.owner_save_challenge(text, jsonb)'),
  ('public._challenge_people(uuid, date, date, uuid)'), ('public._challenge_entries(uuid, uuid)'), ('public._challenge_sure_roster(public.gym_members)'),
  ('public._board_new_phone(uuid)'), ('public._challenge_settles_at(date)'), ('public._challenge_can_add(public.gym_challenges, uuid)'),
  ('public._challenge_same_person(uuid, uuid, text)'), ('public._challenge_line(public.gym_challenges, public.gym_challenge_hits)'),
  ('public._challenge_waiting(uuid)'), ('public._challenge_alert_done(uuid, uuid)'), ('public._challenge_waiting_all(uuid, public.gym_staff)'),
  ('public.challenge_winners_run()'), ('public.owner_replace_challenge(text, uuid, jsonb, jsonb)')),
now_(fn, id) as (select fn, to_regprocedure(fn) from want),
part(o, line) as (
  select 1, E'begin;\nset local lock_timeout = ''3s'';\nset local check_function_bodies = off;'
  union all
  select 2, E'do $cron$ begin perform cron.unschedule(jobid) from cron.job where jobname = ''mettleup-challenge-winners''; end $cron$;'
    where not exists (select 1 from cron.job where jobname = 'mettleup-challenge-winners')
  union all
  -- Not there now: it goes. _challenge_hitters has other columns after 0236, so it always goes first.
  select 3, 'drop function if exists ' || fn || ';' from now_ where id is null or fn like 'public.\_challenge\_hitters%'
  union all
  select 4, pg_get_functiondef(id) || E';\nrevoke all on function ' || fn || ' from public, anon, authenticated, service_role;'
      || coalesce((select string_agg(E'\ngrant execute on function ' || fn || ' to ' || case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end || ';', '' order by a.grantee)
                     from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                    where p.oid = id and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner), '')
    from now_ where id is not null
  union all
  select 5, E'notify pgrst, ''reload schema'';\ncommit;')
select length(u) || ' letters, md5 ' || md5(u) as sum from (select string_agg(line, E'\n\n' order by o, line) as u from part) x;
