-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-946 slice 1d, family D-09). The live apply waits for the owner's yes, after
-- 0139 and 0140. SQL Editor -> paste this file -> Run. Additive and re-runnable. Test: supabase/tests/0142_once_member_talk.sql.
--
-- 0142: a member's message to the gym (Gym tab, "Message your gym"), sent again after a lost answer or by a second
-- tap, makes ONE conversation at the desk and uses ONE of the member's 5 new messages a day.
-- Twins with one more argument, p_once, and NO defaults (as 0139/0140), so old phones keep the function they call:
--   member_talk_send(key, kind, anonymous, text, once)
--   member_talk_send_to(key, kind, anonymous, text, to, staff, once)
-- Actor = the member's own id; the stored answer is the thread id only. A retry answers the thread as it is now.
-- Undo: drop the two 'p_once' twins below.
set lock_timeout = '3s';

create or replace function public.member_talk_send(p_key text, p_kind text, p_anonymous boolean, p_text text, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.gym_members := public._member(p_key); prev jsonb; r jsonb; t public.gym_talk_threads;
begin
  if m.left_at is not null then raise exception 'BAD_KEY'; end if;
  prev := public._once_begin('member_talk_send', p_once, m.gym_id, m.member_id::text);
  if prev is not null then
    select * into t from public.gym_talk_threads where thread_id = (prev->>'thread')::uuid and member_id = m.member_id;
    if t.thread_id is null then raise exception 'NOT_FOUND'; end if;
    return jsonb_build_object('ok', true, 'again', true, 'thread', public._talk_member_row(t));
  end if;
  r := public.member_talk_send(p_key, p_kind, p_anonymous, p_text);
  perform public._once_done('member_talk_send', p_once, m.gym_id, m.member_id::text, jsonb_build_object('thread', r->'thread'->>'id'));
  return r;
end $$;

create or replace function public.member_talk_send_to(p_key text, p_kind text, p_anonymous boolean, p_text text,
                                                      p_to text, p_staff uuid, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.gym_members := public._member(p_key); prev jsonb; r jsonb; t public.gym_talk_threads;
begin
  if m.left_at is not null then raise exception 'BAD_KEY'; end if;
  prev := public._once_begin('member_talk_send', p_once, m.gym_id, m.member_id::text);
  if prev is not null then
    select * into t from public.gym_talk_threads where thread_id = (prev->>'thread')::uuid and member_id = m.member_id;
    if t.thread_id is null then raise exception 'NOT_FOUND'; end if;
    return jsonb_build_object('ok', true, 'again', true, 'thread', public._talk_member_row(t));
  end if;
  r := public.member_talk_send_to(p_key, p_kind, p_anonymous, p_text, p_to, p_staff);
  perform public._once_done('member_talk_send', p_once, m.gym_id, m.member_id::text, jsonb_build_object('thread', r->'thread'->>'id'));
  return r;
end $$;

revoke all on function public.member_talk_send(text, text, boolean, text, text) from public;
revoke all on function public.member_talk_send_to(text, text, boolean, text, text, uuid, text) from public;
grant execute on function public.member_talk_send(text, text, boolean, text, text) to anon, authenticated;
grant execute on function public.member_talk_send_to(text, text, boolean, text, text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
