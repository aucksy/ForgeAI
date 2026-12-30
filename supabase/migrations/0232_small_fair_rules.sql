-- 0232 R-1421 (30 Dec 2026): three small server rules.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Needs 0027, 0065, 0071 and 0139.
-- Test: supabase/tests/0232_small_fair_rules.sql.
--
-- WHAT.
--   A. hq_set_gym_status: "Un-pause" gives the gym back the status it had before the pause (HQ's own log says which).
--      No such line in the log: "active", as before. HQ's button says "Un-pause" as its reason: on a gym that is not paused
--      it changes nothing (a second press, a second tab).
--   B. owner_book_pt: personal-training classes booked from now on are at most the classes left (NO_CLASSES). The bookings
--      of a gym are decided one after the other already. A member with no class left at all: as before (the panel asks
--      the desk to sell first; the server lets it pass).
--   C. owner_ai_refund: the server looks if the work of the task is there, saved since its credit was taken (TASK_DONE).
--      A task that the server cannot recognise (a member without a plan, a workout or diet plan): as before.
-- ORDER. The gym panel and HQ of the same commit go live BEFORE this file: they have the words for NO_CLASSES and TASK_DONE.
-- SAFE. No table, row or right changes. Each swap adds lines at one place of the live text, and stops when that place is
--   not there exactly once.
-- UNDO. A: run hq_set_gym_status of 0027. B: run owner_book_pt of 0065. C: run owner_ai_refund of 0071, then
--   drop function public._ai_task_saved(uuid, uuid, timestamptz);

set lock_timeout = '3s';

-- Is everything of this AI task there, saved since its credit was taken? Only what the server can prove; no proof = false.
create or replace function public._ai_task_saved(p_gym uuid, p_task uuid, p_since timestamptz) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((
    select bool_and(
      case
        when length(coalesce(d.v->>'requestId', '')) < 8 then false
        when d.v->>'tool' = 'draft_message' then
          length(coalesce(d.v->>'once', '')) >= 8
          and exists (select 1 from public.once_keys k
                       where k.scope = 'owner_send_message' and k.gym_id = p_gym and k.state = 'done' and k.at >= p_since
                         and left(k.key, length(d.v->>'once') + 1) = (d.v->>'once') || '-')
        when d.v->>'tool' = 'extend' then
          exists (select 1 from public.crm_records r
                   where r.gym_id = p_gym and r.kind = 'membership' and r.id = d.v->>'membershipId' and not r.deleted
                     and r.data->>'endsOn' = d.v->>'endsOn'
                     and r.updated_at >= p_since)
        else
          exists (select 1 from public.crm_records r
                   where r.gym_id = p_gym and not r.deleted and r.updated_at >= p_since
                     and r.data->>'requestId' = d.v->>'requestId'
                     and r.kind = case d.v->>'tool'
                           when 'add_member' then 'membership' when 'renew' then 'membership'
                           when 'record_payment' then 'payment' when 'add_enquiry' then 'enquiry'
                           when 'add_expense' then 'expense' end)
      end)
      from public.gym_ai_tasks t
     cross join lateral jsonb_array_elements(case when jsonb_typeof(t.result->'drafts') = 'array' then t.result->'drafts' else '[]'::jsonb end) d(v)
     where t.task_id = p_task and t.gym_id = p_gym), false)
$$;
revoke all on function public._ai_task_saved(uuid, uuid, timestamptz) from public, anon, authenticated;

do $$
declare
  d text; n int; i int;
  v_fn text[] := array['public.hq_set_gym_status(text, uuid, text, text)',
    'public.owner_book_pt(text, uuid, text, date, integer, integer, boolean, text)', 'public.owner_ai_refund(text, uuid)'];
  v_at text[] := array[
    '  perform set_config(''forgeai.hq'', ''on'', true);',
    '  -- Working hours: only when some are set. A day with no shift is a day off.',
    '  -- The refund belongs to the spend''s month, so "free left" of that month comes back too.'];
  v_add text[] := array[
    $a$  -- 0232: "Un-pause" gives back the status from before the pause.
  if p_status = 'active' and cur <> 'suspended' and why = 'Un-pause' then return public._hq_gym_counts(p_gym); end if;
  if cur = 'suspended' and p_status = 'active' then
    p_status := coalesce((select a.detail->>'from' from public.hq_audit a
                           where a.gym_id = p_gym and a.action = 'suspend_gym' and a.detail->>'from' in ('trial', 'active')
                           order by a.audit_id desc limit 1), 'active');
  end if;
$a$,
    $b$  -- 0232: the last class once. Classes left on the running packs, and classes booked from now on (as the panel counts).
  if exists (
    select 1 from
      (select coalesce(sum(greatest(0, (r.data->>'ptSessions')::int
                - case when jsonb_typeof(r.data->'ptLog') = 'array' then jsonb_array_length(r.data->'ptLog') else 0 end)), 0) as n
         from public.crm_records r
        where r.gym_id = g and r.kind = 'membership' and not r.deleted and r.data->>'memberId' = p_member
          and r.data->>'ptSessions' ~ '^[0-9]{1,4}$' and coalesce(r.data->>'cancelled', 'false') <> 'true'
          and r.data->>'startsOn' <= to_char(td, 'YYYY-MM-DD') and r.data->>'endsOn' >= to_char(td, 'YYYY-MM-DD')) l,
      (select count(*) as n from public.gym_pt_bookings x
        where x.gym_id = g and x.roster_id = p_member and x.cancelled_at is null
          and (x.day > td or (x.day = td and x.start_min + x.length_min > now_min))) a
     where l.n > 0 and a.n >= l.n) then
    raise exception 'NO_CLASSES';
  end if;
$b$,
    $c$  -- 0232: is the work of the task there?
  if public._ai_task_saved(g, p_task_id, s.created_at) then raise exception 'TASK_DONE'; end if;
$c$];
begin
  for i in 1..3 loop
    select pg_get_functiondef(v_fn[i]::regprocedure) into strict d;
    if position('0232:' in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, v_at[i], ''))) / length(v_at[i]);
    if n <> 1 then raise exception '0232: part % expected 1 hit, found %', i, n; end if;
    execute replace(d, v_at[i], v_add[i] || v_at[i]);
  end loop;
end $$;
