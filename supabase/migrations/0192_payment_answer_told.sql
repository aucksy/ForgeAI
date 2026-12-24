-- 0192 R-1235 F569 (24 Dec 2026): the owner is told when MettleUp confirms or refuses the payment he sent.
-- Plan: openspec/changes/payment-answer-is-told.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0191 (it calls _fault).
-- Test: supabase/tests/0192_payment_answer_told.sql.
--
-- WHY: an owner pays MettleUp by UPI or bank transfer and sends the reference (0060). HQ confirms or refuses it, and the
--   answer stood only on the page "Pay MettleUp". A refused payment could wait there until the plan ended.
--
-- WHAT:
--   1. Two alert kinds. plan_paid is news. plan_payment_refused is a job: it stays in the bell until the owner sends the
--      payment again or takes the line away.
--   2. One trigger on mettleup_payments writes them: owners only, at once. HQ's own functions (0060) are not changed. When
--      the alert cannot be made, the answer of HQ is still saved, and the fault is written down (0191).
--   3. A new payment that is sent, or a confirmed one, closes the refused lines of that gym. A refused payment that the
--      owner already corrected with a later one makes no line.
--   4. _alert_needs (0156's): plan_paid is on the news list.
--
-- Undo: drop trigger mettleup_payment_told on public.mettleup_payments; drop function public._alert_mettleup_payment();
--   _alert_needs of 0156. The two kinds may stay.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._fault(text, text)') is null then
    raise exception '0192 needs 0191 first (its _fault). Nothing was changed.';
  end if;
end $$;

-- ------------------------------------------------------------------ 0075's alert kinds + the two (0179's way)
do $$
declare c record; k text; done boolean := false;
begin
  foreach k in array array['plan_paid', 'plan_payment_refused'] loop
    done := false;
    for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
              where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
                and pg_get_constraintdef(oid) like '%trainer_question%' loop
      if position(quote_literal(k) in c.def) = 0 then
        execute format('alter table public.gym_alerts drop constraint %I', c.conname);
        execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                       regexp_replace(c.def, '\](\)+)\s*$', ', ' || quote_literal(k) || '::text]\1'));
      end if;
      done := true;
    end loop;
    if not done or not exists (select 1 from pg_constraint where conrelid = 'public.gym_alerts'::regclass and contype = 'c'
                                and position(quote_literal(k) in pg_get_constraintdef(oid)) > 0) then
      raise exception '0192: % could not be added to the gym_alerts kind check', k;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------ news or a job (0156's; new: plan_paid)
create or replace function public._alert_needs(p_kind text, p_route text) returns text
  language sql immutable set search_path = public as $$
  select case when p_kind in ('paid_online', 'report_sent', 'member_joined', 'ai_credits_low', 'ai_members_limit', 'test_alert',
                              'fee_due', 'plan_paid')
                or (p_kind = 'friend_referred' and coalesce(p_route, '') <> '/enquiries')
              then 'info' else 'action' end
$$;
revoke all on function public._alert_needs(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ the trigger
create or replace function public._alert_mettleup_payment() returns trigger
  language plpgsql security definer set search_path = public as $$
declare money text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  if new.status in ('pending', 'confirmed') then
    update public.gym_alerts set handled_at = now(), handled_how = 'moved_on'
     where gym_id = new.gym_id and kind = 'plan_payment_refused' and handled_at is null;
  end if;
  money := '₹' || to_char(new.amount_paise / 100.0, case when new.amount_paise % 100 = 0 then 'FM99,99,999' else 'FM99,99,990.00' end);
  if new.status = 'confirmed' then
    perform public._alert(new.gym_id, 'plan_paid', new.payment_id::text, 'plan_paid:' || new.payment_id, 'owner', true,
      'MettleUp confirmed your payment of ' || money || ' for ' || initcap(new.plan) || '. Your plan is paid until '
        || to_char(new.paid_until at time zone 'Asia/Kolkata', 'FMDD Mon YYYY') || '.', '/settings/mettleup');
  -- A wrong reference that the owner corrected already (a later payment waits or is confirmed) asks for nothing: no line.
  elsif new.status = 'rejected' and not exists (select 1 from public.mettleup_payments p
      where p.gym_id = new.gym_id and p.reported_at > new.reported_at and p.status in ('pending', 'confirmed')) then
    perform public._alert(new.gym_id, 'plan_payment_refused', new.payment_id::text, 'plan_payment_refused:' || new.payment_id, 'owner', true,
      'MettleUp could not confirm your payment of ' || money || '. Your plan has not changed. Open Pay MettleUp to see the reason and send the details again.',
      '/settings/mettleup');
  end if;
  return new;
exception when others then
  perform public._fault('_alert_mettleup_payment', sqlstate); raise warning 'alert for payment % not made: %', new.payment_id, sqlerrm;
  return new;
end $$;
revoke all on function public._alert_mettleup_payment() from public, anon, authenticated;

drop trigger if exists mettleup_payment_told on public.mettleup_payments;
create trigger mettleup_payment_told after insert or update of status on public.mettleup_payments
  for each row execute function public._alert_mettleup_payment();

notify pgrst, 'reload schema';
