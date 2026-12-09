-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-945 part 3). The live apply waits for the owner's yes, with 0135 and 0136.
-- SQL Editor -> paste this file -> Run. Re-runnable. Test: supabase/tests/0137_talk_waiting.sql.
--
-- 0137: a member's message the gym has not answered stays in "Member messages" until it is answered or marked done,
-- up to the privacy notice's 180 days.
-- WHY: the list and the count showed only threads with a line in the last 90 days, so a question nobody answered
-- quietly dropped off the gym's screen after 90 days while it was still kept (and still unanswered) for 180.
-- WHAT (only these two functions change; 0087 and 0069 are the earlier versions):
--   owner_talk_list(key)   waiting threads (done_at is null, last line from the member) up to 180 days, others
--                          90 days as before; waiting threads first, then newest first; at most 200.
--   owner_talk_count(key)  the same waiting rule, so the badge and the list never disagree.
-- The 180-day delete (here and in 0136's nightly keep rules) is unchanged.

set lock_timeout = '3s';

create or replace function public._talk_in_list(t public.gym_talk_threads) returns boolean
  language sql stable set search_path = public as $$
  select case when t.done_at is null and t.last_from = 'member'
              then t.last_at > now() - interval '180 days'
              else t.last_at > now() - interval '90 days' end
$$;

create or replace function public.owner_talk_count(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb := public._talk_viewer(p_key); n int;
begin
  select count(*) into n from public.gym_talk_threads t
    join public.gym_members m on m.member_id = t.member_id and m.left_at is null
   where t.gym_id = (v->>'gym')::uuid and t.done_at is null and t.last_from = 'member'
     and public._talk_in_list(t) and public._talk_visible(v, t);
  return jsonb_build_object('ok', true, 'waiting', n);
end $$;

create or replace function public.owner_talk_list(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb := public._talk_viewer(p_key); g uuid := (v->>'gym')::uuid; ids uuid[]; list jsonb; n int;
begin
  delete from public.gym_talk_threads where gym_id = g and last_at < now() - interval '180 days';
  select array_agg(q.thread_id) into ids from (
    select t.thread_id from public.gym_talk_threads t
      join public.gym_members m on m.member_id = t.member_id and m.left_at is null
     where t.gym_id = g and public._talk_in_list(t) and public._talk_visible(v, t)
     order by (t.done_at is null and t.last_from = 'member') desc, t.last_at desc, t.thread_id limit 200) q;
  -- "Seen by your gym" on the member's side (a paused gym still reads; this is not a new line).
  update public.gym_talk_threads set gym_seen_at = now()
   where thread_id = any(coalesce(ids, '{}')) and last_from = 'member';
  select coalesce(jsonb_agg(public._talk_gym_row(t)
           order by (t.done_at is null and t.last_from = 'member') desc, t.last_at desc, t.thread_id), '[]'::jsonb)
    into list from public.gym_talk_threads t where t.thread_id = any(coalesce(ids, '{}'));
  select count(*) into n from public.gym_talk_threads t
   where t.thread_id = any(coalesce(ids, '{}')) and t.done_at is null and t.last_from = 'member';
  return jsonb_build_object('ok', true, 'role', case when (v->>'owner')::boolean then 'owner' else 'staff' end,
    -- R-552: does this person see feedback? (false: a trainer who is not the owner.)
    'feedback', (v->>'owner')::boolean or not coalesce((v->>'trainer')::boolean, false),
    'waiting', n, 'threads', list);
end $$;

-- ------------------------------------------------------------------ who may call (as 0069 and 0087 left it)
revoke all on function public._talk_in_list(public.gym_talk_threads) from public, anon, authenticated;
revoke all on function public.owner_talk_list(text) from public;
grant execute on function public.owner_talk_list(text) to anon, authenticated;
revoke all on function public.owner_talk_count(text) from public;
grant execute on function public.owner_talk_count(text) to anon, authenticated;

notify pgrst, 'reload schema';
