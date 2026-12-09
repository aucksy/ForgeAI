-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-946 slice 1, family D-09). Apply after 0139-0142, with them, on the owner's
-- yes. Additive and re-runnable. Test: supabase/tests/0144_once_member_delete.sql.
--
-- 0144: a member's once-only save ids go with the member.
-- WHY: once_keys (0139) keeps, for 2 days, which saves a member's phone already made (actor = the member's id, the
-- answer = ids only). The privacy notice promises that an under-18 member's data is deleted, and a member removed by
-- the gym leaves nothing of theirs behind; 2 days of ids is short, but it is still theirs.
-- WHAT:
--   trigger once_keys_go_with_member   when a gym member row is deleted (the gym removes a member, 0132/0134), every
--                                      once row with that member as actor in that gym goes too.
--   gym_member_under18_delete(key)     0112's version (the member record itself is kept, so the trigger does not
--                                      fire) plus: delete the member's once rows.
-- Undo: drop trigger once_keys_go_with_member on public.gym_members; drop function public._once_keys_go_with_member();
--       re-run 0112 to put back its gym_member_under18_delete.
set lock_timeout = '3s';

create or replace function public._once_keys_go_with_member() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  delete from public.once_keys k using gone g where k.gym_id = g.gym_id and k.actor = g.member_id::text;
  return null;
end $$;
revoke all on function public._once_keys_go_with_member() from public, anon, authenticated;

drop trigger if exists once_keys_go_with_member on public.gym_members;
create trigger once_keys_go_with_member after delete on public.gym_members
  referencing old table as gone for each statement execute function public._once_keys_go_with_member();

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
  -- 0144 (R-946): the member's once-only save ids.
  delete from public.once_keys where gym_id = m.gym_id and actor = m.member_id::text;
  return jsonb_build_object('deleted', true);
end $$;
revoke all on function public.gym_member_under18_delete(text) from public;
grant execute on function public.gym_member_under18_delete(text) to anon, authenticated;

-- The privacy notice's line for once_keys (section 6, owner-approved 9 Dec 2026), filling 0139's empty notice_line.
update public.keep_rules set notice_line = $n$one-time save codes: 2 days$n$ where table_name = 'once_keys';
