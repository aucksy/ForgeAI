-- R-893 fixes after the owner's answers and the G5 code review (4 Dec 2026). File only: NOT applied until the owner
-- says yes. Re-runnable. Tested by supabase/tests/0126_fee_due_day.sql (sections 4, 5 and 6; CI runs it).
--
-- 1. TRAINERS GET THE ALERT (owner, "I'm okay with second"). The "Due amount reminders" staff alert (kind fee_due,
--    audience 'dues', 0126) goes to every staff key of the gym, also a person ticked as Trainer (a trainer is always
--    front-desk staff as well). 0126 left trainers out. _alert_visible is 0126's word for word except the 'dues' line.
--    The phone push (0076) asks _alert_visible too, so a trainer's browser rings for it from now on.
--    Admin panel: logic/gymAlerts.ts alertsFor no longer hides fee_due from a trainer.
-- 2. THE SERVER STAMPS WHO (G5 B1, B2). On every save through crm_push, a membership's pay-by day stamps
--    (dueSetBy, dueSetByName, dueSetAt, dueMoves) and its snooze stamps (dueSnoozedBy, dueSnoozedByName,
--    dueSnoozedAt) come from the signed-in person and the server's clock; whatever the device wrote is ignored.
--    A first day sets dueMoves 0; moving an existing day adds 1; nothing else may change it. 0126's desk rule
--    ("one move: refused when the stored dueMoves >= 1") now reads a number only the server writes, so a desk key
--    can move a day once. The owner may move it again (the owner may change anything); dueMoves still counts it.
--    A one-time clean-up fixes any odd dueMoves a device wrote before this file (_fee_due_moves_clean).
-- 3. ONE RULE FOR HOW LATE A MEMBER IS REMINDED (G5 B5). The owner may pick reminder days up to 30 days after the
--    pay-by day (0126's switch, -7..30). 0126 sent the member's phone the day only until 7 days after it, so a
--    "14 days after" reminder never came. Now the phone gets the day until 30 days after it (the switch is unchanged,
--    so no saved setting breaks).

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

-- ------------------------------------------------------------------ 2. the server stamps who (G5 B1, B2)
create or replace function public._fee_due_stamp() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  who text := nullif(current_setting('forgeai.actor_id', true), '');
  who_name text := nullif(current_setting('forgeai.actor_name', true), '');
  prev jsonb := case when tg_op = 'UPDATE' then old.data end;
  d jsonb := new.data;
  at_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  tk text;
  old_due jsonb; new_due jsonb; old_sn jsonb; new_sn jsonb;
begin
  -- Only a save through crm_push names a person (0021); anything else (HQ, a copy, the SQL Editor) is left as written.
  if who_name is null or coalesce(current_setting('forgeai.hq', true), '') = 'on' then return new; end if;
  if jsonb_typeof(d) is distinct from 'object' then return new; end if;
  if who !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then who := null; end if;

  -- The pay-by day.
  old_due := coalesce(prev->'dueOn', 'null'::jsonb);
  new_due := coalesce(d->'dueOn', 'null'::jsonb);
  if prev is not null and old_due = new_due then
    foreach tk in array array['dueSetBy', 'dueSetByName', 'dueSetAt', 'dueMoves'] loop
      if prev ? tk then d := jsonb_set(d, array[tk], prev->tk); else d := d - tk; end if;
    end loop;
  elsif new_due = 'null'::jsonb then
    -- No day (a sale without one, or the owner took it away): no stamps of who set it; the count stays.
    d := d - 'dueSetBy' - 'dueSetByName' - 'dueSetAt' - 'dueMoves';
    if prev ? 'dueMoves' then d := d || jsonb_build_object('dueMoves', prev->'dueMoves'); end if;
  else
    d := d || jsonb_build_object('dueSetBy', who, 'dueSetByName', who_name, 'dueSetAt', at_ms,
      'dueMoves', case when jsonb_typeof(prev->'dueMoves') = 'number'
                       then greatest(0, least(floor((prev->>'dueMoves')::numeric), 1000))::int else 0 end
                  + case when old_due = 'null'::jsonb then 0 else 1 end);
  end if;

  -- "Remind me later".
  old_sn := coalesce(prev->'dueSnoozeUntil', 'null'::jsonb);
  new_sn := coalesce(d->'dueSnoozeUntil', 'null'::jsonb);
  if prev is not null and old_sn = new_sn then
    foreach tk in array array['dueSnoozedBy', 'dueSnoozedByName', 'dueSnoozedAt'] loop
      if prev ? tk then d := jsonb_set(d, array[tk], prev->tk); else d := d - tk; end if;
    end loop;
  elsif new_sn = 'null'::jsonb then
    d := d - 'dueSnoozedBy' - 'dueSnoozedByName' - 'dueSnoozedAt';
    if d ? 'dueSnoozeUntil' then
      d := d || jsonb_build_object('dueSnoozedBy', null, 'dueSnoozedByName', null, 'dueSnoozedAt', null);
    end if;
  else
    d := d || jsonb_build_object('dueSnoozedBy', who, 'dueSnoozedByName', who_name, 'dueSnoozedAt', at_ms);
  end if;

  new.data := d;
  return new;
end $$;
revoke all on function public._fee_due_stamp() from public, anon, authenticated;

drop trigger if exists crm_records_fee_due_stamp on public.crm_records;
create trigger crm_records_fee_due_stamp before insert or update on public.crm_records
  for each row when (new.kind = 'membership')
  execute function public._fee_due_stamp();

-- Clean-up (2nd G5 review B3): between 0126 and this file, dueMoves came from the device. A value that is not a whole
-- number of 0 or more becomes 0; above 1 becomes 1 (the most 0126 let the desk make; the device never counted).
-- Then nothing odd can break a later save or give the desk extra moves. Returns how many plans it changed. Run ONCE,
-- here (after this file the server keeps the count, and an owner's later moves may pass 1); p_gym is for the test.
create or replace function public._fee_due_moves_clean(p_gym uuid default null) returns int
  language sql security definer set search_path = public as $$
  with u as (
    update public.crm_records
       set data = jsonb_set(data, '{dueMoves}', to_jsonb(case
             when jsonb_typeof(data->'dueMoves') <> 'number' or (data->>'dueMoves')::numeric < 0
               or (data->>'dueMoves')::numeric <> trunc((data->>'dueMoves')::numeric) then 0 else 1 end))
     where kind = 'membership' and (p_gym is null or gym_id = p_gym) and coalesce(jsonb_typeof(data->'dueMoves'), 'null') <> 'null'
       and (jsonb_typeof(data->'dueMoves') <> 'number' or (data->>'dueMoves')::numeric < 0
            or (data->>'dueMoves')::numeric <> trunc((data->>'dueMoves')::numeric) or (data->>'dueMoves')::numeric > 1)
    returning 1)
  select count(*)::int from u
$$;
revoke all on function public._fee_due_moves_clean(uuid) from public, anon, authenticated;
-- As an HQ action, so a paused gym's row or a plan gate does not stop it (0027, 0062); no person is stamped.
do $$ begin
  perform set_config('forgeai.hq', 'on', true);
  perform public._fee_due_moves_clean();
  perform set_config('forgeai.hq', '', true);
end $$;

-- ------------------------------------------------------------------ 3. the member's phone: up to 30 days after (G5 B5)
-- 0126's _fee_due_on word for word, except "from 7 days ago" is now "from 30 days ago" (the switch's latest day).
create or replace function public._fee_due_on(p_gym uuid, p_roster text) returns text
  language sql stable security definer set search_path = public as $$
  select to_char(min(public._iso_day(ms.data->>'dueOn')), 'YYYY-MM-DD')
    from public.crm_records ms
   where p_roster is not null and ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
     and ms.data->>'memberId' = p_roster and coalesce(ms.data->>'cancelled', 'false') <> 'true'
     and public._iso_day(ms.data->>'dueOn') >= (now() at time zone 'Asia/Kolkata')::date - 30
     and coalesce(case when jsonb_typeof(ms.data->'priceP') = 'number' then (ms.data->>'priceP')::numeric end, 0)
       + coalesce(case when jsonb_typeof(ms.data->'joiningFeeP') = 'number' then (ms.data->>'joiningFeeP')::numeric end, 0)
       - coalesce((select sum((p.data->>'amountP')::numeric) from public.crm_records p
                    where p.gym_id = ms.gym_id and p.kind = 'payment' and not p.deleted
                      and p.data->>'membershipId' = ms.id and coalesce(p.data->>'voided', 'false') <> 'true'
                      and jsonb_typeof(p.data->'amountP') = 'number'), 0) > 0
$$;
revoke all on function public._fee_due_on(uuid, text) from public, anon, authenticated;
