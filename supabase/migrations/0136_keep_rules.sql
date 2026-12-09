-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-944, fix queue A-08). DRAFT before its G2 review; the live apply waits for
-- the owner's yes. SQL Editor -> paste this file -> Run. Additive and re-runnable.
--
-- 0136: every keep-for limit the privacy notice promises is kept by ONE nightly job.
-- WHY: most deletes ran only inside on-demand functions (when someone opened a screen, or the gym was busy), so a quiet
-- gym, a gym that left, or a member who stopped opening the app kept records past the notice's limits.
-- WHAT:
--   public.keep_rules        one row per public table: how it is kept.
--       kind 'age'      deleted when age_column is older than keep_days (the notice line is in notice_line);
--            'gym_fn'   the table's own per-gym tidy function (run_fn) is run for EVERY gym each night;
--            'job'      another function already deletes it (run_fn names it): a nightly or minute job, or for
--                       misuse counters with no notice line, the function that uses them;
--            'linked'   kept while the gym or member link exists (the gym decides; deleted with the gym);
--            'account'  kept until the member's account is deleted;
--            'config'   holds no personal data.
--   public.hq_keep_rules_run(now)  runs every 'age' and 'gym_fn' rule; one hq_audit row (actor 'keep-rules').
--   Called by HQ's nightly run right after a SUCCESSFUL backup (deploy/hq/worker.js), so the 7-day backup still holds
--   what it removes; skipped on a night the backup failed.
-- THE GUARD: supabase/tests/0136_keep_rules.sql fails when any public table has no rule, so a new table cannot ship
-- without saying how long it lives.
-- The existing on-demand deletes stay; this job makes the notice true when nobody opens a screen.
-- Undo: drop function public.hq_keep_rules_run(timestamptz);
--       drop table public.keep_rules;
set lock_timeout = '3s';

create table if not exists public.keep_rules (
  table_name  text primary key,
  kind        text not null check (kind in ('age', 'gym_fn', 'job', 'linked', 'account', 'config')),
  age_column  text,
  keep_days   int check (keep_days is null or keep_days between 1 and 3650),
  run_fn      text,
  notice_line text,
  check ((kind = 'age') = (age_column is not null and keep_days is not null)),
  check (kind <> 'gym_fn' or run_fn ~ '^_[a-z0-9_]+$')
);
alter table public.keep_rules enable row level security;
revoke all on public.keep_rules from public, anon, authenticated;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('app_config', 'config', null, null, null, null),
  ('branch_lookups', 'age', 'at', 1, null, $n$misuse counter: 1 day$n$),
  ('crm_push_log', 'age', 'at', 1, null, $n$misuse counter: 1 day$n$),
  ('crm_records', 'job', null, null, $n$hq_door_punch_purge$n$, null),
  ('db_direct_reads', 'job', null, null, $n$hq_db_reads_ingest$n$, null),
  ('db_read_log_state', 'config', null, null, null, null),
  ('entry_machine_commands', 'linked', null, null, null, null),
  ('entry_machine_members', 'linked', null, null, null, null),
  ('entry_machine_punches', 'job', null, null, $n$hq_door_punch_purge$n$, null),
  ('entry_machine_strangers', 'age', 'last_at', 30, null, $n$unknown cards at the entry machine: 30 days after last seen$n$),
  ('entry_machines', 'linked', null, null, null, null),
  ('gym_access_log', 'job', null, null, $n$hq_nightly_cleanup$n$, null),
  ('gym_ai_credit_ledger', 'linked', null, null, null, null),
  ('gym_ai_member_rules', 'linked', null, null, null, null),
  ('gym_ai_question_slots', 'linked', null, null, null, null),
  ('gym_ai_questions', 'age', 'at', 400, null, $n$AI Assistant requests 400 days$n$),
  ('gym_ai_tasks', 'job', null, null, $n$hq_ai_purge_old$n$, null),
  ('gym_alert_reads', 'linked', null, null, null, null),
  ('gym_alert_settings', 'linked', null, null, null, null),
  ('gym_alerts', 'age', 'created_at', 30, null, $n$Alerts in the admin app Up to 30 days$n$),
  ('gym_auto_reminders', 'linked', null, null, null, null),
  ('gym_billing_reminders', 'linked', null, null, null, null),
  ('gym_board_meta', 'config', null, null, null, null),
  ('gym_body_measurements', 'linked', null, null, null, null),
  ('gym_challenge_hits', 'linked', null, null, null, null),
  ('gym_challenges', 'linked', null, null, null, null),
  ('gym_checkin_misses', 'age', 'at', 1, null, $n$misuse counter: 1 day$n$),
  ('gym_checkouts', 'linked', null, null, null, null),
  ('gym_creator_ips', 'job', null, null, $n$hq_nightly_cleanup$n$, null),
  ('gym_diet_plans', 'linked', null, null, null, null),
  ('gym_exercise_starts', 'age', 'day', 63, null, $n$Machine use 63 days$n$),
  ('gym_friend_invites', 'linked', null, null, null, null),
  ('gym_friend_referrals', 'linked', null, null, null, null),
  ('gym_groups', 'linked', null, null, null, null),
  ('gym_machine_guesses', 'age', 'week_start', 371, null, $n$machine-use guesses: 371 days$n$),
  ('gym_machine_setup', 'linked', null, null, null, null),
  ('gym_mate_profiles', 'gym_fn', null, null, '_mate_cleanup', null),
  ('gym_mate_workouts', 'gym_fn', null, null, '_mate_cleanup', null),
  ('gym_member_board', 'linked', null, null, null, null),
  ('gym_member_days', 'age', 'day', 62, null, $n$Leaderboard numbers 62 days$n$),
  ('gym_member_photos', 'linked', null, null, null, null),
  ('gym_members', 'linked', null, null, null, null),
  ('gym_message_seen', 'linked', null, null, null, null),
  ('gym_message_to', 'linked', null, null, null, null),
  ('gym_messages', 'linked', null, null, null, null),
  ('gym_offers', 'linked', null, null, null, null),
  ('gym_owner_keys', 'linked', null, null, null, null),
  ('gym_page_asks', 'linked', null, null, null, null),
  ('gym_page_chats', 'linked', null, null, null, null),
  ('gym_page_off', 'linked', null, null, null, null),
  ('gym_page_photo_slots', 'age', 'expires_at', 1, null, $n$upload slot: 1 day after it expires$n$),
  ('gym_page_reports', 'linked', null, null, null, null),
  ('gym_pages', 'linked', null, null, null, null),
  ('gym_payment_ledger', 'linked', null, null, null, null),
  ('gym_phone_links', 'linked', null, null, null, null),
  ('gym_plan_changes', 'linked', null, null, null, null),
  ('gym_plan_requests', 'linked', null, null, null, null),
  ('gym_plus_settings', 'linked', null, null, null, null),
  ('gym_progress_summaries', 'age', 'updated_at', 90, null, $n$Trainer summary ... deleted after 90 days with no update$n$),
  ('gym_pt_bookings', 'linked', null, null, null, null),
  ('gym_receipts', 'linked', null, null, null, null),
  ('gym_report_files', 'age', 'made_at', 30, null, $n$A workout report you sent 30 days$n$),
  ('gym_report_requests', 'linked', null, null, null, null),
  ('gym_self_joins', 'linked', null, null, null, null),
  ('gym_sessions', 'linked', null, null, null, null),
  ('gym_signin_codes', 'linked', null, null, null, null),
  ('gym_signin_fails', 'age', 'at', 1, null, $n$Wrong sign-in attempts: 1 day$n$),
  ('gym_staff', 'linked', null, null, null, null),
  ('gym_staff_pins', 'linked', null, null, null, null),
  ('gym_talk_messages', 'linked', null, null, null, null),
  ('gym_talk_threads', 'age', 'last_at', 180, null, $n$Messages you send to your gym ... kept for 180 days after the last message$n$),
  ('gym_terms_acceptance', 'linked', null, null, null, null),
  ('gym_timings', 'config', null, null, null, null),
  ('gym_trainer_members', 'linked', null, null, null, null),
  ('gym_trainer_profiles', 'linked', null, null, null, null),
  ('gym_trainers', 'linked', null, null, null, null),
  ('gym_web_push', 'linked', null, null, null, null),
  ('gym_wods', 'linked', null, null, null, null),
  ('gyms', 'linked', null, null, null, null),
  ('hq_audit', 'job', null, null, $n$hq_nightly_cleanup$n$, null),
  ('hq_delete_requests', 'job', null, null, $n$hq_nightly_cleanup$n$, null),
  ('hq_grants', 'job', null, null, $n$hq_nightly_cleanup$n$, null),
  ('member_checkin_tries', 'age', 'at', 2, null, $n$misuse counter: 2 days$n$),
  ('member_copy_trash', 'job', null, null, $n$member_copy_trash_purge (pg_cron, hourly)$n$, null),
  ('member_find_tries', 'age', 'at', 1, null, $n$Find my gym: a count of tries, to stop misuse (never the number) 1 day$n$),
  ('member_items', 'account', null, null, null, $n$until the account is deleted (7-day hidden copy: member_copy_trash)$n$),
  ('member_plus_trials', 'linked', null, null, null, null),
  ('member_push_notes', 'age', 'created_at', 30, null, $n$The pop-up notes: 30 days$n$),
  ('member_push_tokens', 'age', 'updated_at', 60, null, $n$The code that lets pop-ups reach your phone ... after 60 days unused$n$),
  ('member_summary', 'account', null, null, null, $n$until the account is deleted$n$),
  ('member_terms_ticks', 'linked', null, null, null, null),
  ('mettleup_payments', 'linked', null, null, null, null),
  ('offer_days', 'gym_fn', null, null, '_offer_tidy', null),
  ('offer_log', 'gym_fn', null, null, '_offer_tidy', null),
  ('offer_members', 'gym_fn', null, null, '_offer_tidy', null),
  ('phone_code_settings', 'config', null, null, null, null),
  ('phone_gym_check_settings', 'linked', null, null, null, null),
  ('phone_gym_checks', 'age', 'at', 30, null, $n$The daily check whether a gym has added your phone number ... About 30 days$n$),
  ('phone_proofs_used', 'linked', null, null, null, null),
  ('photo_tickets', 'age', 'expires_at', 1, null, $n$upload ticket: 1 day after it expires$n$),
  ('plan_features', 'config', null, null, null, null),
  ('platform_payment_details', 'config', null, null, null, null),
  ('plus_purchases', 'linked', null, null, null, null),
  ('profiles', 'account', null, null, null, $n$until the account is deleted$n$),
  ('push_jobs', 'job', null, null, $n$hq_push_next (every minute)$n$, null),
  ('qa_gym_key', 'config', null, null, null, null),
  ('receipt_counters', 'config', null, null, null, null),
  ('receipt_history', 'linked', null, null, null, null),
  ('removed_test_records', 'linked', null, null, null, null),
  ('shop_orders', 'linked', null, null, null, null),
  ('shop_products', 'linked', null, null, null, null),
  ('trainer_questions', 'age', 'asked_at', 180, null, $n$Questions to a trainer 180 days$n$),
  ('trial_phones', 'linked', null, null, null, null)
  , ('keep_rules', 'config', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- G2 (9 Dec 2026): every rule runs in its own sub-block, so one bad rule (a renamed column, a refused per-gym tidy)
-- never undoes the others; every failure is listed in the audit row and the answer, which HQ logs and the nightly
-- watch reads. A rule whose column is missing or not a date is a FAILURE, not a warning. Lock and statement limits
-- are set inside the function, so the night never stalls the every-minute jobs.
create or replace function public.hq_keep_rules_run(p_now timestamptz default now())
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  r      record;
  g      uuid;
  n      bigint;
  typ    text;
  today  date := (p_now at time zone 'Asia/Kolkata')::date;
  done   jsonb := '{}'::jsonb;
  errs   jsonb := '[]'::jsonb;
  fns    text[] := '{}';
begin
  perform set_config('lock_timeout', '3s', true);
  perform set_config('statement_timeout', '120s', true);
  for r in select * from public.keep_rules where kind = 'age' order by table_name loop
    begin
      select data_type into typ from information_schema.columns
       where table_schema = 'public' and table_name = r.table_name and column_name = r.age_column;
      if typ = 'date' then
        execute format('delete from public.%I where %I < $1', r.table_name, r.age_column) using today - r.keep_days;
      elsif typ = 'timestamp with time zone' then
        execute format('delete from public.%I where %I < $1', r.table_name, r.age_column) using p_now - make_interval(days => r.keep_days);
      else
        raise exception 'NO_DATE_COLUMN %.%', r.table_name, r.age_column;
      end if;
      get diagnostics n = row_count;
      if n > 0 then done := done || jsonb_build_object(r.table_name, n); end if;
    exception when others then
      errs := errs || jsonb_build_object('rule', r.table_name, 'error', left(sqlerrm, 120));
    end;
  end loop;

  select coalesce(array_agg(distinct run_fn), '{}') into fns from public.keep_rules where kind = 'gym_fn';
  for g in select gym_id from public.gyms loop
    for i in 1 .. coalesce(array_length(fns, 1), 0) loop
      begin
        execute format('select public.%I($1)', fns[i]) using g;
      exception when others then
        errs := errs || jsonb_build_object('rule', fns[i], 'gym', g, 'error', left(sqlerrm, 120));
      end;
    end loop;
  end loop;

  insert into public.hq_audit(actor, action, detail)
    values ('keep-rules', 'cleanup', jsonb_build_object('deleted', done, 'gymFns', to_jsonb(fns), 'errors', errs));
  return jsonb_build_object('ok', jsonb_array_length(errs) = 0, 'deleted', done, 'errors', errs);
end $$;

revoke all on function public.hq_keep_rules_run(timestamptz) from public, anon, authenticated;
grant execute on function public.hq_keep_rules_run(timestamptz) to service_role;

-- No pg_cron job (G2, 9 Dec 2026): HQ's nightly run calls hq_keep_rules_run right after the backup, and ONLY when the
-- backup succeeded (deploy/hq/worker.js), so nothing is deleted on a night with no copy. An earlier draft's cron job is
-- removed if present.
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-keep-rules';
  end if;
end $cron$;
