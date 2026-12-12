-- R-1003 (12 Dec 2026): "Fees due today" is news, not a job. File only: NOT applied until the owner says yes.
-- Re-runnable. Tested by supabase/tests/0156_alert_needs_info_kinds.sql (CI runs it after every migration) and kept in
-- step with the admin app by apps/dashboard/test/crm/alertNeedsSameList.test.ts.
--
-- 0098's _alert_needs lists the news kinds by hand. fee_due (0126, one a day per gym) was never added, while the admin
-- app (logic/alertHandled.ts) already treats it as news: the Due amounts card is its own live list. No rule ever marks
-- a fee_due item done, so each day's item stayed in the bell number for 30 days and the number grew by one a day.
-- Now it leaves a person's number once they have seen it, and moves to History after 7 days, like other news.
--
-- pin_reset (0121) stays a job on purpose (docs/designs/R-1003.md section 4): as news it could move to History after
-- 7 days unseen and read as done. The notifications redesign gives it its own buttons and done rule.
--
-- Same signature and body as 0098 except the list. Keep in step with apps/dashboard/src/crm/logic/alertHandled.ts.
create or replace function public._alert_needs(p_kind text, p_route text) returns text
  language sql immutable set search_path = public as $$
  select case when p_kind in ('paid_online', 'report_sent', 'member_joined', 'ai_credits_low', 'ai_members_limit', 'test_alert',
                              'fee_due')
                or (p_kind = 'friend_referred' and coalesce(p_route, '') <> '/enquiries')
              then 'info' else 'action' end
$$;

revoke all on function public._alert_needs(text, text) from public, anon, authenticated;
