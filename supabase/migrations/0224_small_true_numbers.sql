-- 0224 R-1390 (27 Dec 2026): small server rules, so that a number is the same on every page.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Safe to run twice. Needs 0002, 0025, 0031, 0191 and 0205 (before or after 0215).
-- Test: supabase/tests/0224_small_true_numbers.sql.
--
-- WHY and WHAT.
--   A. _hq_gym_counts, hq_groups, hq_system: HQ's "members" counted archived members too. The gym's own panel leaves
--      them out. The three counts keep the same rule as each other.
--   B. A day of the workout offer stayed counted when the desk took its check-in back. Now the day goes with the last
--      check-in of that day (a trigger on the check-in record). An earned or a given reward stays: people decide that.
--   C. owner_set_order_status: "Collected" by mistake was final. The owner may put the order back to "ready" for 7 days.
--      The front desk may not: it takes money out of the takings. The stock does not move ("ready" keeps it too).
--   D. _push_note_order: an order that comes back from "collected" sends no "your order is ready" pop-up.
-- SAFE. No table, row or right changes. Each swap changes one line of the live text and stops when that line is not there.
-- UNDO. A: run _hq_gym_counts of 0215 (of 0026 when 0215 is not live), hq_groups of 0031, hq_system of 0191.
--   B: drop trigger crm_records_offer_day_goes on public.crm_records; drop function public._offer_day_goes();
--   C: run owner_set_order_status of 0002. D: run _push_note_order of 0205.

set lock_timeout = '3s';

do $$
declare
  d text; n int; i int;
  v_fn text[] := array['public._hq_gym_counts(uuid)', 'public.hq_groups(text)', 'public.hq_system(text)',
    'public.owner_set_order_status(text, uuid, text)', 'public._push_note_order()'];
  v_from text[] := array[
    'where r.gym_id = p_gym and r.kind = ''member'' and not r.deleted)',
    'where r.gym_id = g.gym_id and r.kind = ''member'' and not r.deleted)',
    'where kind = ''member'' and not deleted)',
    'or (r.status = ''ready''   and p_status in (''ordered'',''collected'',''cancelled''))',
    'if new.status = ''ready'' then'];
  v_to text[] := array[
    'where r.gym_id = p_gym and r.kind = ''member'' and not r.deleted /* 0224: */ and coalesce(r.data->>''archived'', ''false'') <> ''true'')',
    'where r.gym_id = g.gym_id and r.kind = ''member'' and not r.deleted /* 0224: */ and coalesce(r.data->>''archived'', ''false'') <> ''true'')',
    'where kind = ''member'' and not deleted /* 0224: */ and coalesce(data->>''archived'', ''false'') <> ''true'')',
    'or (r.status = ''ready''   and p_status in (''ordered'',''collected'',''cancelled''))'
      || E'\n    -- 0224: "Collected" by mistake. Only the owner (OWNER_ONLY for the desk), and only for 7 days.'
      || E'\n    or (r.status = ''collected'' and p_status = ''ready'' and r.updated_at > now() - interval ''7 days'''
      || E'\n        and public._owner_only_gym(p_key) = gid)',
    'if new.status = ''ready'' and old.status = ''collected'' then'
      || E'\n        null; -- 0224: the owner took "Collected" back. The member knows this order.'
      || E'\n      elsif new.status = ''ready'' then'];
begin
  for i in 1..5 loop
    select pg_get_functiondef(v_fn[i]::regprocedure) into strict d;
    if position('0224:' in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, v_from[i], ''))) / length(v_from[i]);
    if n <> 1 then raise exception '0224: part % expected 1 hit, found %', i, n; end if;
    execute replace(d, v_from[i], v_to[i]);
  end loop;
end $$;

-- B. The check-in goes, so its day goes too: for an offer that is still counting, and only when no other check-in of that
-- day counts for it (the same rule as the insert in member_offer_days, 0025). A fault here never stops the desk.
create or replace function public._offer_day_goes() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  begin
    delete from public.offer_days x
     using public.offer_members om, public.gym_offers o
     where om.gym_id = new.gym_id and om.roster_id = old.data->>'memberId' and om.earned_at is null
       and o.offer_id = om.offer_id and x.offer_id = om.offer_id and x.roster_id = om.roster_id
       and x.day = public._iso_day(old.data->>'visitedOn')
       and not exists (select 1 from public.crm_records r
                        where r.gym_id = new.gym_id and r.kind = 'visit' and not r.deleted
                          and r.data->>'memberId' = om.roster_id and r.data->>'visitedOn' = old.data->>'visitedOn'
                          and (o.count_app_checkins or coalesce(r.data->>'source', 'desk') <> 'app'));
  exception when others then
    perform public._fault('_offer_day_goes', sqlstate); raise warning 'the offer day of check-in % stays: %', new.id, sqlerrm;
  end;
  return null;
end $$;
revoke all on function public._offer_day_goes() from public, anon, authenticated;

drop trigger if exists crm_records_offer_day_goes on public.crm_records;
create trigger crm_records_offer_day_goes after update on public.crm_records
  for each row when (new.kind = 'visit' and new.deleted and not old.deleted)
  execute function public._offer_day_goes();
