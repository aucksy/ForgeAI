-- 0126: discount with a reason, the day the rest of a fee is paid, and the staff "Due amount reminders" (R-893,
-- owner 4 Dec 2026; design docs/designs/R-893.md). NOT LIVE until the owner's separate yes. Apply after 0125.
-- Re-runnable. The test is supabase/tests/0126_fee_due_day.sql (CI runs it after every migration).
--
-- 1. NO DESK DISCOUNT LIMIT. Owner, 4 Dec 2026, replaces admin audit C7-13 (0019's 10% limit): "we are not limiting
--    the amount of discount ... whatever they give, it's accurately recorded." A front-desk sale at any price from
--    Rs 0 up is accepted; the sale keeps who sold it (soldBy/soldByName, crm_push stamps them, 0019) and why
--    (discountReason, at most 60 characters). 0019's joining-fee rule for a member's first plan stays.
-- 2. PAY-BY DAY. A new sale may carry dueOn (the day the member will pay the rest): a real day, from the sale's own
--    day minus 1 to the sale's own day plus 60 (the sale's own day, from createdAt, so an offline sale that syncs the
--    next day is not refused). The server never REQUIRES a reason or a day (imports, approvals, the assistant and old
--    browser tabs keep working). On a saved sale the desk may change only dueOn and the reminder snooze (plus the
--    stamps): a first day on a sale with none that is not late yet, or one move (dueMoves < 1) of at most 15 days,
--    never in the past (one day of grace), never on a cancelled plan. Anything else stays the owner's (OWNER_ONLY).
-- 3. "REMIND ME LATER". dueSnoozeUntil (+ dueSnoozedBy, dueSnoozedByName, dueSnoozedAt) on the membership record: a
--    day after today, at most 15 days ahead, not after the plan's last day. No new table.
-- 4. THE STAFF ALERT. kind 'fee_due', audience 'dues' (the owner and the front desk; NEVER a person ticked as Trainer),
--    URGENT (so its push goes at 9:30 at once, never in a daily or weekly summary). At 9:30 am India time a job writes
--    one alert per gym that has members due that day (pay-by day today, or a snooze ending today on a due or late plan;
--    unpaid; plan not cancelled; member not left). The stored line, and so every push, is a COUNT only:
--    "1 member has a fee due today." / "3 members have fees due today." Names and phone numbers are read LIVE by the
--    signed-in admin app from the gym's records (apps/dashboard/src/crm/logic/feeDue.ts); this row is only the trigger.
--    Once a day per gym (tag fee_due:<gym>:<day>); never repeated by itself.
-- 5. THE MEMBER'S PHONE. member_auto_reminders also answers feeDueOn (the soonest pay-by day of the member's own
--    unpaid plan, today or later or up to 7 days past; never an amount) when the owner's fee_due switch is on (default
--    on), and feeUpi (the gym has a UPI ID saved). The owner's switch: fee_due {on, days: up to 4 of -7..30}.
-- Undo: re-run 0019's _staff_write_ok, 0096's _alert_visible, 0029's _auto_reminders_clean; drop function
--   public.fee_due_alerts_run(timestamptz), public._fee_due_on(uuid, text), public._gym_has_upi(uuid);
--   select cron.unschedule('mettleup-fee-due-alerts'); member_auto_reminders: re-run 0104's swap on 0029's body.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the front desk's rules (0019 + R-893)
create or replace function public._staff_write_ok(p_gym uuid, p_kind text, p_id text, p_new jsonb)
  returns void language plpgsql stable set search_path = public as $$
declare
  prev jsonb; gone boolean; plan jsonb;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  today_s text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  tomorrow_s text := to_char((now() at time zone 'Asia/Kolkata')::date + 1, 'YYYY-MM-DD');
  old_log jsonb; new_log jsonb; n_all int; n_distinct int; cap numeric; st date; en date; cnt numeric;
  fee_p numeric; due date; old_due date; snooze date; sale_day date;
  -- R-893: the fields the desk may change on a saved sale (besides the PT log), and the server's stamps.
  free_keys text[] := array['ptLog', 'updatedAt', 'soldBy', 'soldByName', 'dueOn', 'dueSetBy', 'dueSetByName', 'dueSetAt',
                            'dueMoves', 'dueSnoozeUntil', 'dueSnoozedBy', 'dueSnoozedByName', 'dueSnoozedAt'];
begin
  if p_kind in ('plan', 'expense', 'gym') then raise exception 'OWNER_ONLY'; end if;
  if p_kind not in ('payment', 'membership') then return; end if;

  select data, deleted into prev, gone from public.crm_records where gym_id = p_gym and kind = p_kind and id = p_id;
  if prev is not null and gone then raise exception 'OWNER_ONLY'; end if;

  if p_kind = 'payment' then
    if prev is not null then
      if (prev - 'collectedBy' - 'collectedByName') = (p_new - 'collectedBy' - 'collectedByName') then return; end if;
      raise exception 'OWNER_ONLY';
    end if;
    if jsonb_typeof(p_new->'amountP') is distinct from 'number'
       or (p_new->>'amountP')::numeric <= 0
       or (p_new->>'amountP')::numeric <> trunc((p_new->>'amountP')::numeric)
       or coalesce(p_new->>'voided', 'false') <> 'false' then
      raise exception 'OWNER_ONLY';
    end if;
    return;
  end if;

  -- A membership.
  new_log := coalesce(p_new->'ptLog', '[]'::jsonb);
  if jsonb_typeof(new_log) = 'null' then new_log := '[]'::jsonb; end if;
  if jsonb_typeof(new_log) <> 'array' then raise exception 'OWNER_ONLY'; end if;

  if prev is not null then
    -- Nothing but the PT log, the pay-by day, the reminder snooze (and the stamps) may differ.
    if (prev - free_keys) is distinct from (p_new - free_keys) then
      raise exception 'OWNER_ONLY';
    end if;
    -- R-893: the pay-by day.
    if (prev->'dueOn') is distinct from (p_new->'dueOn') then
      if coalesce(prev->>'cancelled', 'false') = 'true' then raise exception 'OWNER_ONLY'; end if;
      due := public._iso_day(p_new->>'dueOn');
      if due is null or due < today - 1 then raise exception 'OWNER_ONLY'; end if;
      old_due := public._iso_day(prev->>'dueOn');
      if old_due is null then
        -- A first day, only on a sale that is not late yet (its plan has not started).
        if coalesce(public._iso_day(prev->>'startsOn'), today) <= today then raise exception 'OWNER_ONLY'; end if;
      else
        if coalesce((prev->>'dueMoves')::numeric, 0) >= 1 or due > old_due + 15 then raise exception 'OWNER_ONLY'; end if;
      end if;
    end if;
    -- R-893: "Remind me later".
    if (prev->'dueSnoozeUntil') is distinct from (p_new->'dueSnoozeUntil') and jsonb_typeof(p_new->'dueSnoozeUntil') is distinct from 'null'
       and p_new ? 'dueSnoozeUntil' then
      if coalesce(prev->>'cancelled', 'false') = 'true' then raise exception 'OWNER_ONLY'; end if;
      snooze := public._iso_day(p_new->>'dueSnoozeUntil');
      if snooze is null or snooze <= today or snooze > today + 15
         or snooze > coalesce(public._iso_day(prev->>'endsOn'), today + 15) then
        raise exception 'OWNER_ONLY';
      end if;
    end if;
    old_log := coalesce(prev->'ptLog', '[]'::jsonb);
    if jsonb_typeof(old_log) <> 'array' then old_log := '[]'::jsonb; end if;
    if old_log = new_log then return; end if;
    if exists (select 1 from jsonb_array_elements(new_log) e
                where jsonb_typeof(e) <> 'string' or public._iso_day(e #>> '{}') is null) then
      raise exception 'OWNER_ONLY';
    end if;
    select count(*), count(distinct e) into n_all, n_distinct from jsonb_array_elements_text(new_log) e;
    if n_all <> n_distinct then raise exception 'OWNER_ONLY'; end if;
    if exists (select 1 from jsonb_array_elements_text(old_log) o(v)
                where not (new_log ? o.v) and o.v < today_s) then
      raise exception 'OWNER_ONLY';
    end if;
    if exists (select 1 from jsonb_array_elements_text(new_log) e(v) where not (old_log ? e.v)) then
      if coalesce(prev->>'cancelled', 'false') = 'true' then raise exception 'OWNER_ONLY'; end if;
      if exists (select 1 from jsonb_array_elements_text(new_log) e(v)
                  where not (old_log ? e.v)
                    and (e.v > tomorrow_s or e.v < coalesce(prev->>'startsOn', '9999') or e.v > coalesce(prev->>'endsOn', ''))) then
        raise exception 'OWNER_ONLY';
      end if;
      cap := case when jsonb_typeof(prev->'ptSessions') = 'number' then (prev->>'ptSessions')::numeric else 0 end;
      if n_all > cap then raise exception 'OWNER_ONLY'; end if;
    end if;
    return;
  end if;

  -- A new membership: from one of the gym's plans, no longer than that plan, not far back.
  select data into plan from public.crm_records
   where gym_id = p_gym and kind = 'plan' and id = p_new->>'planId' and not deleted;
  st := public._iso_day(p_new->>'startsOn');
  en := public._iso_day(p_new->>'endsOn');
  if plan is null or st is null or en is null then raise exception 'OWNER_ONLY'; end if;
  if st < today - 31 then raise exception 'OWNER_ONLY'; end if;
  cnt := case when jsonb_typeof(plan->'durationCount') = 'number' then (plan->>'durationCount')::numeric else 1 end;
  if en < st or en > public._plan_end(st, plan->>'durationUnit', cnt) then raise exception 'OWNER_ONLY'; end if;
  -- R-893: any price from Rs 0 up (no desk discount limit any more).
  if jsonb_typeof(p_new->'priceP') is distinct from 'number' or (p_new->>'priceP')::numeric < 0 then
    raise exception 'OWNER_ONLY';
  end if;
  if coalesce(jsonb_typeof(p_new->'joiningFeeP'), 'null') not in ('null', 'number')
     or coalesce((p_new->>'joiningFeeP')::numeric, 0) < 0 then
    raise exception 'OWNER_ONLY';
  end if;
  -- 0019 (C7-13): the plan's joining fee, unless the member already has a plan here (renewal).
  fee_p := case when jsonb_typeof(plan->'joiningFeeP') = 'number' then (plan->>'joiningFeeP')::numeric else 0 end;
  if coalesce((p_new->>'joiningFeeP')::numeric, 0) < fee_p
     and not exists (select 1 from public.crm_records o
                      where o.gym_id = p_gym and o.kind = 'membership' and not o.deleted and o.id <> p_id
                        and o.data->>'memberId' = p_new->>'memberId') then
    raise exception 'OWNER_ONLY';
  end if;
  if coalesce(p_new->>'cancelled', 'false') <> 'false' then raise exception 'OWNER_ONLY'; end if;
  if coalesce(jsonb_typeof(p_new->'ptSessions'), 'null') not in ('null', 'number') then raise exception 'OWNER_ONLY'; end if;
  cap := case when jsonb_typeof(plan->'ptSessions') = 'number' then (plan->>'ptSessions')::numeric else 0 end;
  if coalesce((p_new->>'ptSessions')::numeric, 0) > cap then raise exception 'OWNER_ONLY'; end if;
  if jsonb_array_length(new_log) > 0 then raise exception 'OWNER_ONLY'; end if;
  -- R-893: shapes only. A reason is null or at most 60 characters; a pay-by day is a real day near the sale's own day.
  if coalesce(jsonb_typeof(p_new->'discountReason'), 'null') not in ('null', 'string')
     or length(coalesce(p_new->>'discountReason', '')) > 60 then
    raise exception 'OWNER_ONLY';
  end if;
  if coalesce(jsonb_typeof(p_new->'dueOn'), 'null') <> 'null' then
    due := public._iso_day(p_new->>'dueOn');
    sale_day := case when jsonb_typeof(p_new->'createdAt') = 'number' and (p_new->>'createdAt')::numeric > 0
                     then (to_timestamp((p_new->>'createdAt')::numeric / 1000) at time zone 'Asia/Kolkata')::date end;
    if sale_day is null or sale_day > today or sale_day < today - 31 then sale_day := today; end if;
    if due is null or due < sale_day - 1 or due > sale_day + 60 then raise exception 'OWNER_ONLY'; end if;
  end if;
  if coalesce(jsonb_typeof(p_new->'dueSnoozeUntil'), 'null') <> 'null' then raise exception 'OWNER_ONLY'; end if;
end $$;

-- ------------------------------------------------------------------ 0075's alert kinds + 'fee_due', audiences + 'dues'
do $$
declare c record; kind_done boolean := false; aud_done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c' loop
    if c.def like '%trainer_question%' then
      if position('''fee_due''' in c.def) = 0 then
        execute format('alter table public.gym_alerts drop constraint %I', c.conname);
        execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                       regexp_replace(c.def, '\](\)+)\s*$', ', ''fee_due''::text]\1'));
      end if;
      kind_done := true;
    elsif c.def like '%''question''%' and c.def like '%audience%' then
      if position('''dues''' in c.def) = 0 then
        execute format('alter table public.gym_alerts drop constraint %I', c.conname);
        execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                       regexp_replace(c.def, '\](\)+)\s*$', ', ''dues''::text]\1'));
      end if;
      aud_done := true;
    end if;
  end loop;
  if not kind_done then raise exception '0126: the gym_alerts kind check was not found'; end if;
  if not aud_done then raise exception '0126: the gym_alerts audience check was not found'; end if;
end $$;

-- May this viewer see this alert? 0096 word for word, plus 'dues' (R-893): the owner, and staff not ticked as Trainer.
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
  if a.audience = 'dues' then
    return coalesce((v->>'owner')::boolean, false) or not coalesce((v->>'trainer')::boolean, false);
  end if;
  if a.audience = 'question' then
    if not (coalesce((v->>'owner')::boolean, false) or coalesce((v->>'trainer')::boolean, false)) then return false; end if;
    select * into q from public.trainer_questions where question_id = a.ref_id::uuid;
    return q.question_id is not null and public._tq_visible(v, q);
  end if;
  return false;
exception when others then
  return false;
end $$;

-- ------------------------------------------------------------------ who is due on a day (one rule: logic/feeDue.ts)
-- The members of a gym due on p_day: an unpaid, not cancelled plan whose pay-by day is p_day and that is not snoozed
-- past it, or whose snooze ends on p_day while its pay-by day has come; the member has not left. One row per member.
create or replace function public._fee_due_members(p_gym uuid, p_day date) returns setof text
  language sql stable security definer set search_path = public as $$
  select distinct ms.data->>'memberId'
    from public.crm_records ms
    join public.crm_records mem on mem.gym_id = ms.gym_id and mem.kind = 'member' and mem.id = ms.data->>'memberId'
                               and not mem.deleted and coalesce(mem.data->>'archived', 'false') <> 'true'
   where ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
     and coalesce(ms.data->>'cancelled', 'false') <> 'true'
     and public._iso_day(ms.data->>'dueOn') is not null
     and (
       (public._iso_day(ms.data->>'dueOn') = p_day
         and coalesce(public._iso_day(ms.data->>'dueSnoozeUntil'), p_day) <= p_day)
       or (public._iso_day(ms.data->>'dueSnoozeUntil') = p_day and public._iso_day(ms.data->>'dueOn') <= p_day)
     )
     and coalesce(case when jsonb_typeof(ms.data->'priceP') = 'number' then (ms.data->>'priceP')::numeric end, 0)
       + coalesce(case when jsonb_typeof(ms.data->'joiningFeeP') = 'number' then (ms.data->>'joiningFeeP')::numeric end, 0)
       - coalesce((select sum((p.data->>'amountP')::numeric) from public.crm_records p
                    where p.gym_id = ms.gym_id and p.kind = 'payment' and not p.deleted
                      and p.data->>'membershipId' = ms.id and coalesce(p.data->>'voided', 'false') <> 'true'
                      and jsonb_typeof(p.data->'amountP') = 'number'), 0) > 0
$$;

-- The 9:30 am India-time job: one urgent, count-only alert per gym with members due today. Never raises.
create or replace function public.fee_due_alerts_run(p_now timestamptz default now()) returns int
  language plpgsql security definer set search_path = public as $$
declare g record; n int; made int := 0; d date := (p_now at time zone 'Asia/Kolkata')::date;
begin
  for g in select distinct ms.gym_id from public.crm_records ms
            where ms.kind = 'membership' and not ms.deleted
              and (ms.data->>'dueOn' = to_char(d, 'YYYY-MM-DD') or ms.data->>'dueSnoozeUntil' = to_char(d, 'YYYY-MM-DD')) loop
    begin
      select count(*) into n from public._fee_due_members(g.gym_id, d);
      if n > 0 then
        perform public._alert(g.gym_id, 'fee_due', to_char(d, 'YYYY-MM-DD'), 'fee_due:' || g.gym_id || ':' || to_char(d, 'YYYY-MM-DD'),
          'dues', true,
          case when n = 1 then '1 member has a fee due today.' else n || ' members have fees due today.' end,
          '/money/dues');
        made := made + 1;
      end if;
    exception when others then
      raise warning 'fee_due alert for % not made: %', g.gym_id, sqlerrm;
    end;
  end loop;
  return made;
end $$;

-- ------------------------------------------------------------------ the owner's switch (0029 + fee_due)
create or replace function public._auto_reminders_clean(p jsonb) returns jsonb
  language plpgsql immutable set search_path = public as $$
declare
  e record; lo int; hi int; most int; has_days boolean; d jsonb; n int; days int[]; one jsonb;
  out jsonb := '{}'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID'; end if;
  for e in select key, value from jsonb_each(p) loop
    select c.lo, c.hi, c.most, c.lo is not null into lo, hi, most, has_days
      from (values ('plan_ends_soon', 1, 30, 3), ('plan_ends_today', null, null, null), ('plan_ended', 1, 60, 3),
                   ('birthday', null, null, null), ('welcome', null, null, null), ('offer_reward', null, null, null),
                   ('offer_ending', 1, 14, 1), ('offer_near', null, null, null), ('pt_low', 1, 5, 1),
                   ('miss_you', 5, 60, 1), ('anniversary', null, null, null), ('fee_due', -7, 30, 4)) as c(k, lo, hi, most)
     where c.k = e.key;
    if not found then raise exception 'INVALID'; end if;
    if jsonb_typeof(e.value) <> 'object' or jsonb_typeof(e.value->'on') is distinct from 'boolean' then
      raise exception 'INVALID';
    end if;
    one := jsonb_build_object('on', (e.value->>'on')::boolean);
    if e.value ? 'days' and jsonb_typeof(e.value->'days') <> 'null' then
      if not has_days or jsonb_typeof(e.value->'days') <> 'array' then raise exception 'INVALID'; end if;
      days := '{}';
      for d in select value from jsonb_array_elements(e.value->'days') loop
        if jsonb_typeof(d) <> 'number' or d::text !~ '^-?[0-9]{1,3}$' then raise exception 'INVALID'; end if;
        n := d::text::int;
        if n < lo or n > hi then raise exception 'INVALID'; end if;
        if not (n = any(days)) then days := days || n; end if;
      end loop;
      if coalesce(array_length(days, 1), 0) not between 1 and most then raise exception 'INVALID'; end if;
      one := one || jsonb_build_object('days', (select jsonb_agg(x order by x desc) from unnest(days) x));
    end if;
    out := out || jsonb_build_object(e.key, one);
  end loop;
  return out;
end $$;

-- An older admin app saves without fee_due: keep the stored one (R-893).
create or replace function public.owner_save_auto_reminders(p_key text, p_settings jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  clean jsonb := public._auto_reminders_clean(p_settings);
  old jsonb;
begin
  select settings into old from public.gym_auto_reminders where gym_id = g;
  if not (clean ? 'fee_due') and old ? 'fee_due' then clean := clean || jsonb_build_object('fee_due', old->'fee_due'); end if;
  insert into public.gym_auto_reminders(gym_id, settings, updated_at, updated_by, updated_by_name)
  values (g, clean, now(), st.staff_id, coalesce(st.name, 'Owner (old owner key)'))
  on conflict (gym_id) do update
    set settings = excluded.settings, updated_at = excluded.updated_at,
        updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name;
  return public._auto_reminders_json(g, true);
end $$;

-- ------------------------------------------------------------------ the member's phone (day only, never an amount)
-- The soonest pay-by day of this list person's unpaid, not cancelled plan, from 7 days ago on; null when none.
create or replace function public._fee_due_on(p_gym uuid, p_roster text) returns text
  language sql stable security definer set search_path = public as $$
  select to_char(min(public._iso_day(ms.data->>'dueOn')), 'YYYY-MM-DD')
    from public.crm_records ms
   where p_roster is not null and ms.gym_id = p_gym and ms.kind = 'membership' and not ms.deleted
     and ms.data->>'memberId' = p_roster and coalesce(ms.data->>'cancelled', 'false') <> 'true'
     and public._iso_day(ms.data->>'dueOn') >= (now() at time zone 'Asia/Kolkata')::date - 7
     and coalesce(case when jsonb_typeof(ms.data->'priceP') = 'number' then (ms.data->>'priceP')::numeric end, 0)
       + coalesce(case when jsonb_typeof(ms.data->'joiningFeeP') = 'number' then (ms.data->>'joiningFeeP')::numeric end, 0)
       - coalesce((select sum((p.data->>'amountP')::numeric) from public.crm_records p
                    where p.gym_id = ms.gym_id and p.kind = 'payment' and not p.deleted
                      and p.data->>'membershipId' = ms.id and coalesce(p.data->>'voided', 'false') <> 'true'
                      and jsonb_typeof(p.data->'amountP') = 'number'), 0) > 0
$$;

create or replace function public._gym_has_upi(p_gym uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.crm_records r where r.gym_id = p_gym and r.kind = 'gym' and not r.deleted
                  and coalesce(btrim(r.data->>'upiId'), '') <> '')
$$;

create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0126: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_auto_reminders';
  if position('feeDueOn' in d) = 0 then
    d := pg_temp.swap(d, '''lastVisitOn'', last_visit);',
      '''lastVisitOn'', last_visit,' || E'\n'
      || '    ''feeDueOn'', case when coalesce(s->''fee_due''->>''on'', ''true'') = ''true'' then public._fee_due_on(m.gym_id, roster.id) end,' || E'\n'
      || '    ''feeUpi'', public._gym_has_upi(m.gym_id));', 1, 'member_auto_reminders fee');
    execute d;
  end if;
end $mig$;

-- ------------------------------------------------------------------ grants and the 9:30 job
revoke all on function public._fee_due_members(uuid, date) from public, anon, authenticated;
revoke all on function public.fee_due_alerts_run(timestamptz) from public, anon, authenticated;
revoke all on function public._fee_due_on(uuid, text) from public, anon, authenticated;
revoke all on function public._gym_has_upi(uuid) from public, anon, authenticated;
revoke all on function public._alert_visible(jsonb, public.gym_alerts) from public, anon, authenticated;
grant execute on function public.fee_due_alerts_run(timestamptz) to service_role;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mettleup-fee-due-alerts';
  -- 04:00 UTC = 9:30 am India time (all gyms are in India today).
  perform cron.schedule('mettleup-fee-due-alerts', '0 4 * * *', 'select public.fee_due_alerts_run(now())');
end $$;
