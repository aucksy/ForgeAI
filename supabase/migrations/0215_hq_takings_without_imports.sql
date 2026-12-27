-- 0215 R-1065 (26 Dec 2026): in HQ, "Gym takings this month" counts only the money that a gym took in MettleUp.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Needs 0026.
-- Test: supabase/tests/0215_hq_takings_without_imports.sql.
--
-- WHY. A gym that moves to MettleUp brings its old receipts in with an Excel file. The gym panel shows them on the member's
--   page, marked "Imported", and leaves them out of "Collected" (R-1065). HQ still added them: a gym that imported 300
--   members with plans of Rs 1,500 from this month showed Rs 4,50,000 of takings in HQ and Rs 0 in its own panel.
-- WHAT. 0026's _hq_gym_counts, copied. The only change: the sums of this month and of the month before leave out a receipt
--   that has an importId. Everything else is the same text.
-- SAFE. It reads only. No table, row or right changes. HQ alone may call it (0026).
-- UNDO: run create or replace function public._hq_gym_counts of 0026 again.

create or replace function public._hq_gym_counts(p_gym uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  with t as (select (now() at time zone 'Asia/Kolkata')::date as today),
  m as (select to_char(today, 'YYYY-MM') as this_m,
               to_char((date_trunc('month', today) - interval '1 day')::date, 'YYYY-MM') as last_m,
               to_char(today - 6, 'YYYY-MM-DD') as d7, to_char(today - 29, 'YYYY-MM-DD') as d30,
               date_trunc('month', today)::date as m_start
          from t),
  g as (select * from public.gyms where gym_id = p_gym),
  o as (select s.name, s.phone from public.gym_staff s
         where s.gym_id = p_gym and s.role = 'owner' and s.removed_at is null
         order by s.created_at limit 1)
  select jsonb_build_object(
    'gymId', g.gym_id, 'name', g.name, 'joinCode', g.join_code, 'createdAt', g.created_at,
    'ownerName', (select name from o), 'ownerPhone', (select phone from o),
    'membersRegister', (select count(*) from public.crm_records r
                         where r.gym_id = p_gym and r.kind = 'member' and not r.deleted),
    'membersApp', (select count(*) from public.gym_members x where x.gym_id = p_gym and x.left_at is null),
    'checkins7', (select count(*) from public.crm_records r, m
                   where r.gym_id = p_gym and r.kind = 'visit' and not r.deleted and r.data->>'visitedOn' >= m.d7),
    'checkins30', (select count(*) from public.crm_records r, m
                    where r.gym_id = p_gym and r.kind = 'visit' and not r.deleted and r.data->>'visitedOn' >= m.d30),
    'orders30', (select count(*) from public.shop_orders x
                  where x.gym_id = p_gym and x.created_at > now() - interval '30 days'),
    'moneyThisMonthP', (select coalesce(sum(public._num(r.data->'amountP')), 0) from public.crm_records r, m
                         where r.gym_id = p_gym and r.kind = 'payment' and not r.deleted
                           and coalesce(r.data->>'voided', 'false') <> 'true' and r.data->>'importId' is null and left(r.data->>'paidOn', 7) = m.this_m),
    'moneyLastMonthP', (select coalesce(sum(public._num(r.data->'amountP')), 0) from public.crm_records r, m
                         where r.gym_id = p_gym and r.kind = 'payment' and not r.deleted
                           and coalesce(r.data->>'voided', 'false') <> 'true' and r.data->>'importId' is null and left(r.data->>'paidOn', 7) = m.last_m),
    'receiptsCancelledThisMonth', (select count(*) from public.crm_records r, m
                                    where r.gym_id = p_gym and r.kind = 'payment' and not r.deleted
                                      and coalesce(r.data->>'voided', 'false') = 'true'
                                      and (r.updated_at at time zone 'Asia/Kolkata')::date >= m.m_start),
    'lastDeskActivity', greatest(
       (select max(r.updated_at) from public.crm_records r where r.gym_id = p_gym),
       (select max(x.last_seen_at) from public.gym_sessions x join public.gym_staff s on s.staff_id = x.staff_id
         where s.gym_id = p_gym)),
    'staff', (select count(*) from public.gym_staff s where s.gym_id = p_gym and s.removed_at is null),
    'failedSignins24h', (select count(*) from public.gym_signin_fails f join public.gym_staff s on s.staff_id = f.staff_id
                          where s.gym_id = p_gym and f.at > now() - interval '24 hours'),
    'liveDevices', (select count(*) from public.gym_sessions x join public.gym_staff s on s.staff_id = x.staff_id
                     where s.gym_id = p_gym and x.ended_at is null and s.removed_at is null
                       and x.last_seen_at > now() - interval '30 days'))
    || public._hq_gym_extra(p_gym)
  from g
$$;
revoke all on function public._hq_gym_counts(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
