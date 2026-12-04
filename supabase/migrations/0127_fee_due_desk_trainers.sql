-- R-893 (owner, 4 Dec 2026, "I'm okay with second"): the "Due amount reminders" staff alert (kind fee_due,
-- audience 'dues', 0126) goes to every staff key of the gym, also a person ticked as Trainer. 0126 showed it to the
-- owner and to staff NOT ticked as Trainer; here a trainer sees it too (a trainer is always front-desk staff as well).
-- The owner still sees it. Nothing else changes: _alert_visible is 0126's word for word except the 'dues' line.
-- The phone push (0076) asks _alert_visible too, so a trainer's browser rings for it from now on.
-- Admin panel: logic/gymAlerts.ts alertsFor no longer hides fee_due from a trainer.

create or replace function public._alert_visible(v jsonb, a public.gym_alerts) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare q public.trainer_questions; t public.gym_talk_threads;
begin
  if v is null or a.gym_id is distinct from (v->>'gym')::uuid then return false; end if;
  if a.kind in ('member_question', 'member_feedback', 'member_complaint') then
    if a.kind in ('member_feedback', 'member_complaint') and not coalesce((v->>'owner')::boolean, false)
       and coalesce((v->>'trainer')::boolean, false) then
      return false;
    end if;
    if a.ref_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      select * into t from public.gym_talk_threads where thread_id = a.ref_id::uuid;
    end if;
    if t.thread_id is not null and t.to_who is not null then
      if t.to_who = 'trainer' then
        return t.to_staff is not null and t.to_staff = nullif(v->>'staff', '')::uuid;
      end if;
      return public._talk_visible(v, t);
    end if;
  end if;
  if a.audience = 'all' then return true; end if;
  if a.audience = 'owner' then return coalesce((v->>'owner')::boolean, false); end if;
  -- R-893 (owner, 4 Dec 2026): every staff key of the gym, also one ticked as Trainer (0126 left those out).
  if a.audience = 'dues' then return true; end if;
  if a.audience = 'question' then
    if not (coalesce((v->>'owner')::boolean, false) or coalesce((v->>'trainer')::boolean, false)) then return false; end if;
    select * into q from public.trainer_questions where question_id = a.ref_id::uuid;
    return q.question_id is not null and public._tq_visible(v, q);
  end if;
  return false;
exception when others then
  return false;
end $$;
revoke all on function public._alert_visible(jsonb, public.gym_alerts) from public, anon, authenticated;
