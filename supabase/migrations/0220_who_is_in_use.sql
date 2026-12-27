-- 0220 (27 Dec 2026, R-1367, undo-puts-back). SQL Editor -> paste this file -> Run. Safe to run twice. Reads only.
-- Test: supabase/tests/0220_who_is_in_use.sql.
--
-- "Undo this import" keeps every member the gym used since. The panel sees plans, receipts, visits and enquiries itself. It
-- does not see who uses the MettleUp app, who was measured, or who has a door number, a trainer, a booked session, a photo, a
-- diet plan, a request, a message, a question or a report. owner_people_in_use gives the ids of these people on the gym's list, and nothing else: no name, no
-- number. Owner only, as the undo itself.
--
-- A shared number (a family) counts for each person on it: one more member stays, nobody is lost.
--
-- UNDO: drop function if exists public.owner_people_in_use(text);

create or replace function public.owner_people_in_use(p_key text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_only_gym(p_key);
begin
  return jsonb_build_object('ids', coalesce((
    with app as materialized (
      select m.roster_id, public._norm_phone(m.checkin_phone) as a, public._norm_phone(m.phone) as b
        from public.gym_members m where m.gym_id = g and m.left_at is null
    ), numbers as materialized (
      select a as ph from app where a is not null union select b from app where b is not null
    )
    select jsonb_agg(distinct u.id order by u.id) from (
      select roster_id as id from app
      union all select r.id from public.crm_records r
                 where r.gym_id = g and r.kind = 'member' and not r.deleted and public._norm_phone(r.data->>'phone') in (select ph from numbers)
      union all select x.roster_id from public.gym_phone_links x where x.gym_id = g and x.status <> 'declined'
      union all select x.member_id from public.gym_body_measurements x where x.gym_id = g
      union all select x.member_id from public.entry_machine_members x where x.gym_id = g
      union all select x.member_id from public.gym_member_photos x where x.gym_id = g
      union all select x.roster_id from public.gym_trainer_members x where x.gym_id = g
      union all select x.roster_id from public.gym_pt_bookings x where x.gym_id = g
      union all select x.roster_id from public.gym_plan_requests x where x.gym_id = g
      union all select x.roster_id from public.offer_members x where x.gym_id = g
      union all select x.roster_id from public.gym_report_requests x where x.gym_id = g
      union all select x.roster_id from public.trainer_questions x where x.gym_id = g
      union all select x.roster_id from public.gym_talk_threads x where x.gym_id = g
      union all select x.roster_id from public.gym_progress_summaries x where x.gym_id = g
      union all select e.id from public.gym_diet_plans d
                 cross join lateral jsonb_array_elements_text(case when jsonb_typeof(d.assign->'memberIds') = 'array' then d.assign->'memberIds' else '[]'::jsonb end) e(id)
                where d.gym_id = g
    ) u where u.id is not null), '[]'::jsonb));
end $$;
revoke all on function public.owner_people_in_use(text) from public, anon, authenticated;
grant execute on function public.owner_people_in_use(text) to anon, authenticated;

notify pgrst, 'reload schema';
