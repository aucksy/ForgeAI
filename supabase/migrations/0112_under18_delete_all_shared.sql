-- NOT APPLIED. Needs the owner's yes before it goes live (R-630 G5 code review, 29 Nov 2026). Re-runnable.
-- Apply after 0110, before the app version that calls the under-18 delete ships.
-- Go-live order: 0101, then 0110, then 0112, then the privacy page, then the app, then 0111.
-- Test: supabase/tests/0112_under18_delete_all_shared.sql (CI runs it after every migration; pasted into the SQL
-- Editor it always ends in an error and so changes nothing).
-- Undo: re-run 0110 to put back its gym_member_under18_delete.
--
-- 0112: the under-18 gym delete (0101, widened by 0110) missed some data the member's app sends to the gym. The
-- privacy notice promises "If we learn that we hold data of someone under 18, we delete it." Added here:
--   - gym_exercise_starts: which machines the member used, by day and hour (Busy machines, 0049);
--   - trainer_questions: the questions the member asked the gym's trainers, and their answers (0053);
--   - gym_mate_profiles: the member's gym mate profile, and with it (foreign key) gym_mate_workouts (0040).
-- Kept, as the gym's own records under the data agreement (as 0101 keeps gym_members): orders (shop_orders),
-- check-ins (member_checkin_tries), plan and report requests, messages with the gym (gym_talk_threads), which
-- news the member has seen, offers and friend invites.

create or replace function public.gym_member_under18_delete(p_key text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare m public.gym_members;
begin
  m := public._member(p_key);
  delete from public.gym_progress_summaries where member_id = m.member_id;
  delete from public.gym_member_days where member_id = m.member_id;
  delete from public.gym_member_board where member_id = m.member_id;
  delete from public.member_push_tokens where member_id = m.member_id;
  delete from public.member_terms_ticks where member_id = m.member_id;
  delete from public.gym_exercise_starts where member_id = m.member_id;
  delete from public.trainer_questions where member_id = m.member_id;
  delete from public.gym_mate_workouts where member_id = m.member_id;
  delete from public.gym_mate_profiles where member_id = m.member_id;
  return jsonb_build_object('deleted', true);
end $$;
revoke all on function public.gym_member_under18_delete(text) from public;
grant execute on function public.gym_member_under18_delete(text) to anon, authenticated;
