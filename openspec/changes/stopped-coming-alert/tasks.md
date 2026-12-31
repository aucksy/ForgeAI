# Tasks: stopped-coming-alert

Do not start before MAIN writes "BUILD R-1415 ALERT". The calm Today page is on main first.

## 1. Database (supabase)
- [x] 1.1 apps/dashboard/test/crm/stoppedCases.test.ts and supabase/tests/stopped-coming-cases.json: the 40 named cases and 200 made-up gyms of design D1, answers from `atRiskList`. On a difference the test writes the right file to apps/dashboard/test/.out/stopped-coming-cases.json, and .github/workflows/ci.yml keeps it as an artifact. Named cases: each line of D2 two times, one day before and on the day it changes the answer. Proof: the unit test is green; it is red after a change of `MIN_ABSENCE_DAYS_FREQUENT` to 8.
- [x] 1.2 supabase/migrations/0230_stopped_coming_alert.sql, one transaction, `lock_timeout` 3 s: the tables, the column and the keep rules of D3; the kind and `_alert_needs` of D6 (read the newest live text of both first); functions `_stopped_members(p_gym uuid, p_day date) returns setof text` (D2), `stopped_alerts_run(p_now timestamptz) returns int` (D4, D5, D7), `owner_stopped_new(p_key text)` (D8), `owner_alert_settings` with `stopped`, `owner_save_stopped_alert(p_key text, p_when text)` (D9); `_stopped_tidy(p_gym uuid)` (D3); the one time line of D5 in pg_cron; rights: only the three owner functions are open to anon and authenticated. Proof: supabase/tests/0230_stopped_coming_alert.sql, red without the file.
- [x] 1.3 supabase/tests/0230_stopped_coming_alert.sql: all 240 gyms give the same members as the file; each scenario of "One alert", "No wrong alarm" and "The owner sets it"; a desk key is refused; anon cannot read the tables or call the job; a deleted gym leaves no row; a gym with a forced fault (a trigger of the test that refuses its alert row) keeps no `told_on` and does not stop the next one; 7 gyms need two runs; run two times gives one alert; the older line is gone; the read of the file is the first line of the test: a `\set cases` with `cat supabase/tests/stopped-coming-cases.json`, then `create temp table` from `:'cases'::jsonb`, outside each `$$`; one gym with 2,000 members and 60 visits each: its list takes at most 8 times as long as that of a gym with 500, and the alert at most 2.5 times as long as the list (no limit in seconds, the cloud machines are not equally fast). Proof: "RESULT PASS" in the cloud.
- [x] 1.4 supabase/tests/0076_panel_web_push.sql, supabase/tests/0126_fee_due_day.sql, supabase/tests/0029_auto_reminders.sql and supabase/tests/0136_keep_rules.sql run again; the shape checks of 0076 and supabase/tests/0197_alert_devices.sql leave out the new field `stopped`, supabase/tests/security.sql names the two new owner calls. Proof: green in the same run.

## 2. Gym panel (apps/dashboard)
- [x] 2.1 apps/dashboard/src/crm/logic/gymAlerts.ts, alertHandled.ts, bellGroups.ts: the kind 'stopped_coming' (news for the number, "Do today" on its day, "See who"; its notice is always the server's line, as fee_due). In apps/dashboard/test/crm/alertNeedsSameList.test.ts 'stopped_coming' joins the list of the R-1007 test beside 'fee_due'; in apps/dashboard/e2e/support.mjs it joins `box.info`. Proof: that test and bellGroups.test.ts.
- [x] 2.2 apps/dashboard/src/crm/logic/webPush.ts, apps/dashboard/src/crm/shop/webPushApi.ts, apps/dashboard/src/crm/ui/AlertsCards.tsx: the setting of D7 and D9, below "Send the rest". Proof: apps/dashboard/e2e/stopped-alert.spec.mjs.
- [x] 2.3 apps/dashboard/src/crm/ui/screens/Attendance.tsx: "Just added" and the ready message of D8 (the same function that apps/dashboard/src/crm/ui/TodayNeeds.tsx calls). Proof: apps/dashboard/e2e/stopped-alert.spec.mjs and apps/dashboard/e2e/today-calm.spec.mjs.
- [x] 2.4 apps/dashboard/src/crm/lang/hinglish.ts: each new word of D7. Proof: apps/dashboard/test/crm/hinglish.test.ts.
- [x] 2.5 apps/dashboard/src/crm/logic/whatsNew.ts (waiting list, id 'pending-stopped-alert'), deploy/panel/helpArticles.js, deploy/panel/assistCatalogue.js, docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md: what comes, how often, how to set it. Proof: apps/dashboard/test/crm/whatsNew.test.ts and deploy/panel/helpArticles.test.mjs.

## 3. Tests and pictures
- [x] 3.1 apps/dashboard/e2e/support.mjs and apps/dashboard/e2e/stopped-alert.spec.mjs: the alert in the bell, the tap, "Just added", the ready message, the setting for owner and desk, no internet, an old server; 360 wide and computer, dark and bright, Hinglish. Proof: green in the cloud, pictures read.
- [x] 3.2 apps/dashboard/e2e/alerts-uat.spec.mjs runs again without a change. Proof: green in the same run.
- [x] 3.3 openspec/changes/stopped-coming-alert/verify.md by a fresh reader: one row for each scenario. Proof: PASS rows only.

## 4. Land
- [x] 4.1 docs/system-map/features.json (7 rows and the new F-server-stopped-coming-alert) and entities.json, done 30 Dec; docs/OWNER-INBOX.md row F658 with the landing. Proof: same push.
- [x] 4.2 land/stopped-alert with the whole cloud run, openspec/changes/stopped-coming-alert/verify.md. Proof: run id there.

## 5. Live (each step on his own yes)
- [ ] 5.1 Panel deploy by Websites, then 0230, docs/qa/live-db-changes.txt. Proof: a look with function texts and rights before and after.
- [ ] 5.2 docs/qa/live-db-changes.txt: the first morning at 10:05, totals only: gyms finished, alerts made, alerts sent, gyms with a `fault`. The same total again on day 7. Proof: a dated live read. No made-up member on the live database.
- [ ] 5.3 D:/Brain/Handoffs/2026-12-23-new-setup/ANSWERS.md: the line "STOPPED COMING IS LIVE", only after 5.2 shows one alert that really went out. Proof: the line with its time.
- [ ] 5.4 docs/qa/live-db-changes.txt: after 14 days, totals only: alerts for each gym and week, and how many owners picked "Once a week" or "Never". Proof: a dated live read. More than a third "Never": back to the plan.

## Open from build
