-- 0221 (R-1368, audit D-58): the gym's owner sees the changes that MettleUp made to the gym. NOT APPLIED until the owner's yes.
-- Safe to run twice. Needs 0030, 0193 and 0206. Do not run 0028, 0030 or 0097 again after this file: they bring the short list
-- back (if one was run, run 0193's swap, 0206 and this file again). Test: supabase/tests/0221_owner_sees_every_change.sql.
--
-- owner_hq_access named 11 kinds of change. It left out: delete requests, payments confirmed or not confirmed, online payments
-- put right by hand, AI credits, the AI Assistant's limit, and the gym's web page taken down or switched off.
-- Three swaps on the live text, so nothing of 0097 is needed and nothing of 0193 and 0206 is lost:
--   A. 15 kinds more. A line that HQ wrote first and could not save after that ("..._not_saved") is not shown as a change.
--   B. Of the 15 new kinds the reason goes along only for a payment not confirmed and a web page taken down or put back. For the
--      others the note stays in HQ. The old kinds send their reason as before, and HQ now says so at each box.
--   C. A delete request for ONE member gets its own name, so the owner does not read that the whole gym may be deleted.
-- Not in the list, on purpose: a branch that was deleted (its lines go with its own gym id) and the mark "test gym".
-- It changes no row and shows no new person, number or amount.
--
-- UNDO: run the block "create or replace function public.owner_hq_access" of 0030 (of 0097, once that is live), then the
--       owner_hq_access swap of 0193 and part C of 0206.

begin;
set lock_timeout = '3s';

do $$
declare
  d text; n int; i int;
  v_from text[] := array[
    '''set_trial'', ''set_plan'')',
    '''reason'', a.reason)',
    '''action'', a.action,'];
  v_to text[] := array[
    '''set_trial'', ''set_plan'','
      || ' ''delete_request_added'', ''delete_request_called'', ''delete_request_reminded'', ''delete_request_cancel'', ''delete_request_member_done'','
      || ' ''confirm_payment'', ''reject_payment'', ''billing_refunded'', ''billing_applied_by_hand'', ''ai_credits_added'', ''assist_limit_set'','
      || ' ''hide_gym_page'', ''show_gym_page'', ''gym_page_on'', ''gym_page_off'')'
      || ' and not exists (select 1 from public.hq_audit n where n.gym_id = g and n.action = hq_audit.action || ''_not_saved'''
      || ' and n.detail is not distinct from hq_audit.detail and n.at between hq_audit.at and hq_audit.at + interval ''2 minutes'''
      || ' and not exists (select 1 from public.hq_audit m where m.gym_id = g and m.action = hq_audit.action'
      || ' and m.detail is not distinct from hq_audit.detail and m.at > hq_audit.at and m.at <= n.at))',
    '''reason'', case when a.action like ''delete_request%'' or a.action like ''billing%'' or a.action in'
      || ' (''confirm_payment'', ''ai_credits_added'', ''assist_limit_set'', ''gym_page_on'', ''gym_page_off'') then null else a.reason end)',
    '''action'', case when a.action = ''delete_request_added'' and a.detail->>''kind'' = ''member'' then ''delete_request_added_member'' else a.action end,'];
begin
  select pg_get_functiondef('public.owner_hq_access(text)'::regprocedure) into strict d;
  if position('''support_signin_code''' in d) = 0 or position('''restore_owner''' in d) = 0 then raise exception '0221 needs 0193 and 0206 first'; end if;
  if position('''delete_request_added''' in d) > 0 then return; end if;
  for i in 1..3 loop
    n := (length(d) - length(replace(d, v_from[i], ''))) / length(v_from[i]);
    if n <> 1 then raise exception '0221: part % expected 1 hit, found %', i, n; end if;
    d := replace(d, v_from[i], v_to[i]);
  end loop;
  execute d;
end $$;

commit;
