-- NOT APPLIED LIVE. Waits for the owner's yes ("No LIVE database changes without my yes").
--
-- 0106 (R-657, F291): a new member does not get a pile of old gym messages. Owner, 29 Nov 2026, after his mother's
-- first sign-in showed a gym message from 14 days before she joined: "not show them messages from the gym or
-- notifications which are older than 30 days ... maybe there is more logic needed, not just the number of days".
-- Design: docs/designs/R-657.md. Test: supabase/tests/0106_new_member_messages.sql (CI runs it after every
-- migration; pasted into the SQL Editor it always ends in an error and so changes nothing).
--
-- THE RULE, for a gym message that appeared BEFORE the member joined ("appeared" = its send time, or its creation
-- time when it was not scheduled):
--   1. member_messages lists it only when it appeared at most 7 days before the member joined. Was: 14 days.
--      Counted from the join, not from today (G3 numbers check): what a member sees on day one never vanishes later.
--   2. It comes already read ("seen": true): no red dot, no count and no pop-up on the phone (noticeAlerts skips
--      seen ones). Only the answer says so: no seen row is written, so the admin panel's "seen by N of M"
--      (owner_messages, which counts only members who were there when it was sent) is untouched.
--   3. hq_push_next never sends it to that member, and never sends a workout offer's push to a member who joined
--      after the offer's push was due (the Gym tab still lists the offer with its own end dates).
-- Messages that appear after the member joined: no change. Withdrawn and group messages: as before.
--
-- Changes: member_messages (0025's, with the rule above) and hq_push_next (0053's, byte for byte except the two
-- lines marked 0106). Additive and re-runnable; no table changes; grants as before.
-- Undo: re-run 0025's member_messages and 0053's hq_push_next.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ 1. the member's inbox
create or replace function public.member_messages(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare mem public.gym_members := public._member(p_key);
begin
  return (select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) from (
    select coalesce(m.send_at, m.created_at) as at,
           public._message_json(m) || jsonb_build_object(
             'createdAt', coalesce(m.send_at, m.created_at),
             -- 0106: from before joining = already read (no red dot, no pop-up); no seen row is written.
             'seen', coalesce(m.send_at, m.created_at) < mem.joined_at
                     or exists (select 1 from public.gym_message_seen s where s.message_id = m.message_id and s.member_id = mem.member_id)) as j
    from public.gym_messages m
    where m.gym_id = mem.gym_id and m.withdrawn_at is null
      and coalesce(m.send_at, m.created_at) <= now()
      -- 0106: after joining, every message; from before joining, only one from the 7 days before the join (was 14).
      and coalesce(m.send_at, m.created_at) >= mem.joined_at - interval '7 days'
      and (not m.to_group or exists (select 1 from public.gym_message_to t where t.message_id = m.message_id and t.member_id = mem.member_id))
    order by coalesce(m.send_at, m.created_at) desc
    limit 50) x);
end $$;

-- ------------------------------------------------------------------ 2. the push sender (0053's, two lines added)
-- The next due job's next addresses (at most p_max, 1-500), with the words; null = nothing to send.
-- -> {jobId, kind ('message'|'offer'|'trainer_reply'), refId, gymId, gymName, title, body, msgKind, tokens, last}
-- trainer_reply: title = the first name of who replied, body = the reply; only the asking member's phones.
create or replace function public.hq_push_next(p_max int default 40)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  j public.push_jobs;
  msg public.gym_messages;
  ofr public.gym_offers;
  tq public.trainer_questions;
  gname text;
  lim int := least(greatest(coalesce(p_max, 40), 1), 500);
  toks text[];
  tries int := 0;
begin
  perform public._hq_guard();
  -- Tidy now and then (cheap): finished jobs after 30 days, addresses not refreshed for 60 days.
  if random() < 0.02 then
    delete from public.push_jobs where done_at < now() - interval '30 days';
    delete from public.member_push_tokens where updated_at < now() - interval '60 days';
  end if;
  loop
    tries := tries + 1;
    if tries > 25 then return null; end if;
    select * into j from public.push_jobs
     where done_at is null and due_at <= now()
     order by due_at, job_id
     limit 1
     for update skip locked;
    if j.job_id is null then return null; end if;

    if j.due_at < now() - interval '6 hours' then
      update public.push_jobs set done_at = now(), why_done = 'late' where job_id = j.job_id;
      continue;
    end if;
    select name into gname from public.gyms where gym_id = j.gym_id;

    if j.kind = 'message' then
      select * into msg from public.gym_messages where message_id = j.ref_id;
      if msg.message_id is null or msg.withdrawn_at is not null then
        update public.push_jobs set done_at = now(), why_done = 'withdrawn' where job_id = j.job_id;
        continue;
      end if;
      select array_agg(x.token order by x.token) into toks from (
        select t.token from public.member_push_tokens t
          join public.gym_members gm on gm.member_id = t.member_id
         where t.gym_id = j.gym_id and gm.gym_id = j.gym_id and gm.left_at is null
           and gm.joined_at <= coalesce(msg.send_at, msg.created_at)  -- 0106: never a message from before joining
           and t.token > coalesce(j.after_token, '')
           and (not msg.to_group or exists (select 1 from public.gym_message_to mt
                                             where mt.message_id = msg.message_id and mt.member_id = gm.member_id))
         order by t.token
         limit lim) x;
    elsif j.kind = 'offer' then
      select * into ofr from public.gym_offers where offer_id = j.ref_id;
      if ofr.offer_id is null or ofr.stopped_at is not null then
        update public.push_jobs set done_at = now(), why_done = 'withdrawn' where job_id = j.job_id;
        continue;
      end if;
      select array_agg(x.token order by x.token) into toks from (
        select t.token from public.member_push_tokens t
          join public.gym_members gm on gm.member_id = t.member_id
         where t.gym_id = j.gym_id and gm.gym_id = j.gym_id and gm.left_at is null
           and gm.joined_at <= j.due_at  -- 0106: never an offer push from before joining (the Gym tab still lists it)
           and t.token > coalesce(j.after_token, '')
         order by t.token
         limit lim) x;
    elsif j.kind = 'trainer_reply' then
      select * into tq from public.trainer_questions where question_id = j.ref_id;
      if tq.question_id is null or tq.answer is null or tq.withdrawn_at is not null then
        update public.push_jobs set done_at = now(), why_done = 'withdrawn' where job_id = j.job_id;
        continue;
      end if;
      select array_agg(x.token order by x.token) into toks from (
        select t.token from public.member_push_tokens t
          join public.gym_members gm on gm.member_id = t.member_id
         where t.member_id = tq.member_id and t.gym_id = j.gym_id and gm.gym_id = j.gym_id and gm.left_at is null
           and t.token > coalesce(j.after_token, '')
         order by t.token
         limit lim) x;
    else
      update public.push_jobs set done_at = now(), why_done = 'unknown' where job_id = j.job_id;
      continue;
    end if;

    toks := coalesce(toks, array[]::text[]);
    if array_length(toks, 1) is null then
      update public.push_jobs set done_at = now(), why_done = 'sent' where job_id = j.job_id;
      continue;
    end if;
    -- Moved past these addresses before they are sent: never twice.
    update public.push_jobs
       set after_token = toks[array_length(toks, 1)], sent = sent + array_length(toks, 1),
           done_at = case when array_length(toks, 1) < lim then now() end,
           why_done = case when array_length(toks, 1) < lim then 'sent' end
     where job_id = j.job_id;
    return jsonb_build_object(
      'jobId', j.job_id, 'kind', j.kind, 'refId', j.ref_id, 'gymId', j.gym_id, 'gymName', coalesce(gname, ''),
      'title', case when j.kind = 'message' then msg.title
                    when j.kind = 'offer' then ofr.title
                    else coalesce(nullif(split_part(btrim(coalesce(tq.answered_by_name, '')), ' ', 1), ''), 'Your trainer') end,
      'body', case when j.kind = 'message' then msg.body when j.kind = 'trainer_reply' then tq.answer else '' end,
      'msgKind', case when j.kind = 'message' then msg.kind when j.kind = 'offer' then 'offer' else 'trainer_reply' end,
      'tokens', to_jsonb(toks),
      'last', array_length(toks, 1) < lim);
  end loop;
end $$;

-- ------------------------------------------------------------------ grants (as before)
revoke all on function public.member_messages(text) from public;
grant execute on function public.member_messages(text) to anon, authenticated;
revoke all on function public.hq_push_next(int) from public, anon, authenticated;
grant execute on function public.hq_push_next(int) to service_role;

-- PostgREST learns the changed functions at once (instead of on its next schema reload).
notify pgrst, 'reload schema';
