-- 0207 (25 Dec 2026): twelve missing indexes (audit list D-37), so a check-in, a receipt, a leave and the desk's lists read
-- only the rows they need, not a gym's whole history.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Apply after 0055, 0132 and 0189.
-- Test: supabase/tests/0207_faster_lookups.sql.
--
-- WHAT: indexes only. No table, function, right or row changes, and no answer changes: the same rows are found faster.
--
-- LOCK: a normal "create index" stops writes to its one table (reads go on) while it is built. The tables are small
--   (crm_records: about 2 MB on 23 Dec 2026), so each takes a moment. Pasted in the SQL Editor the file is one transaction:
--   the locks stay until the end, and all twelve are made or none. If a table is busy for 3 seconds the file stops with
--   "canceling statement due to lock timeout" and nothing is made: run it again. Not "concurrently": that cannot run
--   inside a transaction.
--
-- SIZE: about 4 to 9 MB for a gym of 2,000 members after a year (an estimate, index by index in the plan's README).
--
-- LEFT OUT ON PURPOSE:
--   crm_records(gym_id, updated_at), for HQ's "last desk activity": about 14 MB a year for a gym of 2,000 members, because
--     every check-in is in it. The newest version of the gym (crm_records_version, 0010) can answer it without a new index.
--   Links to a staff login, a gym or a MettleUp payment line that are followed only when a whole gym is deleted.
--
-- UNDO (nothing else has to change):
--   drop index if exists public.crm_records_member_plans;
--   drop index if exists public.crm_records_plan_payments;
--   drop index if exists public.crm_records_paid_month;
--   drop index if exists public.gym_member_days_member;
--   drop index if exists public.gym_member_board_member;
--   drop index if exists public.gym_challenge_hits_member;
--   drop index if exists public.gym_exercise_starts_member;
--   drop index if exists public.gym_message_seen_member;
--   drop index if exists public.gym_plan_requests_app_member;
--   drop index if exists public.gym_plan_requests_decided;
--   drop index if exists public.gym_report_requests_app_member;
--   drop index if exists public.offer_log_gym;

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the gym's records
-- One member's plans: _checkin_plan_ok and member_membership (0055), member_gym_plans (0024), _fee_due_on (0127),
-- _claim_recent_ok (0133), _r950_joined (0147), _plan_request_done_by_sale (0182), _with_running_pack (0196).
create index if not exists crm_records_member_plans on public.crm_records (gym_id, (data->>'memberId'))
  where kind = 'membership' and not deleted;

-- One plan's receipts: _receipt_ok_0041 (0041, called by 0132's _receipt_ok), _fee_due_members (0126), _fee_due_on (0127),
-- receipt_link_open (0177).
create index if not exists crm_records_plan_payments on public.crm_records (gym_id, (data->>'membershipId'))
  where kind = 'payment' and not deleted;

-- A gym's takings of one month: _hq_gym_counts (0026) asks left(paidOn, 7) = 'YYYY-MM', so the index holds the month.
create index if not exists crm_records_paid_month on public.crm_records (gym_id, (left(data->>'paidOn', 7)))
  where kind = 'payment' and not deleted;

-- ------------------------------------------------------------------ one app member's rows, in every gym
-- A member leaves: _board_member_left (0037) and _mbusy_member_left (0049). A member installs again: _member_join_into
-- (0189) looks for the old entry in every list that links to gym_members, and in gym_challenge_hits.
create index if not exists gym_member_days_member on public.gym_member_days (member_id);
create index if not exists gym_member_board_member on public.gym_member_board (member_id);
create index if not exists gym_challenge_hits_member on public.gym_challenge_hits (member_id);
create index if not exists gym_exercise_starts_member on public.gym_exercise_starts (member_id);
create index if not exists gym_message_seen_member on public.gym_message_seen (member_id);
create index if not exists gym_plan_requests_app_member on public.gym_plan_requests (app_member);
create index if not exists gym_report_requests_app_member on public.gym_report_requests (app_member) where app_member is not null;

-- ------------------------------------------------------------------ the desk's list and a gym's offer history
-- owner_plan_requests (0044): "pending, or decided in the last 14 days". The pending half has an index already.
create index if not exists gym_plan_requests_decided on public.gym_plan_requests (gym_id, decided_at)
  where decided_at is not null;

-- owner_remove_test_member (0175) and the delete of a gym (0027).
create index if not exists offer_log_gym on public.offer_log (gym_id);

reset lock_timeout;
