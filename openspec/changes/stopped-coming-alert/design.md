# Design: stopped-coming-alert

## Context

The list "Stopped coming" is made in the browser by `atRiskList` (apps/dashboard/src/crm/logic/attendance.ts). The alert must come when no browser is open. The gym's alerts are rows of `gym_alerts`, written with `_alert(...)` (0075). The HQ server sends an urgent row within a minute (deploy/hq/panelPush.js, `hq_panel_push_instant`). The pattern of a daily alert exists: "fees due today" (0126).

## Decisions

**D1. The rule runs in the database, and a cloud test holds it equal to the list.**
Looked at and not taken: (a) the HQ server runs the panel's own rule file. One rule, but this server is on the free plan: 10 ms of computer time for each run, already used for the pop-ups; and it would read members' visits of real gyms. (b) The browser saves the list. No alert when nobody opens the panel, and that is the case we need.
So 0230 holds the same rule in SQL. The danger is that the two rules drift apart. The lock against it:
- `supabase/tests/stopped-coming-cases.json` holds 40 named cases and 200 made-up gyms (fixed seed; 1 to 12 members each), each with the answer of `atRiskList`.
- `apps/dashboard/test/crm/stoppedCases.test.ts` makes the file again from the real rule and fails when it is different. So a change of the rule on the page makes this test red at once.
- `supabase/tests/0230_stopped_coming_alert.sql` reads the file with `\set cases` and `cat` into a temporary table, puts each gym of it into a real database and compares the answer, member by member. So a rule in SQL that is not the same is red too.

**D2. The parts of the rule that SQL must hold** (names as in attendance.ts, membership.ts, pt.ts, passMembers.ts): `isRegisterInUse` (5 days with a visit in 56 days), `quietDays`, the first 14 days of a register, `fewAreCheckedIn` (R-1415, review find 1), archived and pass members out, `gymTerms`, `coverageEndsOn`, `coverageStartsOn`, a plan that ends in 7 days or less without a next plan out (`EXPIRING_WINDOW_DAYS`, `nextBookedStart`), `freezesOf` with the old line in the notes, `freezeRuns`, `awayFacts`, `rhythmGap`, `usualGap`, `absenceThreshold`, `expectedSettlingVisits`, `riskBandFor`. SQL gives back only the member's record id. It never gives back the band or a sentence.

**D3. New tables and one column.**
- `gym_stopped_told (gym_id, member_key, told_on)`, primary key (gym_id, member_key), foreign key to gyms with `on delete cascade`.
- `gym_stopped_runs (gym_id primary key, last_on, looked_on, tried_at, told_on, fault, fault_at)`: the last day this gym was finished, the last day its list was really read (the weekly choice needs it), the last try, the last alert, and the last fault (its SQL code only). Cascade too.
- `gym_alert_settings.stopped text not null default 'daily' check (stopped in ('daily','weekly','off'))`, and `stopped_from date`: no alert before this day.
- `keep_rules` (0136): `gym_stopped_told` gets kind 'gym_fn' with `_stopped_tidy(p_gym)`: each night, also for a gym with "Never", it deletes the rows of members whose record is deleted or gone. `gym_stopped_runs` gets kind 'linked'.
- Both tables: row level security on, no rights for anon and authenticated. A name or a phone number is never in them.

**D4. Who is new.** On the list now, and one of these: no row in `gym_stopped_told`; or a visit after `told_on`, and `told_on` is 7 days or more ago. When a person is counted, `told_on` = today. The visit decides, not the list. So:
- Asha was told on 1 Jan, her plan ended and she renewed on 17 Jan without a visit: she does not count again.
- Ravi was told on 1 Jan, "Never" was on until 2 Feb, he trained in January and stopped: he counts again.
- A new member with few visits, who goes on and off the list, counts at most once in 7 days.

**D5. When it rings.** pg_cron `mettleup-stopped-coming`, `*/5 4-6 * * *` (UTC). The function does nothing before 10:00 and after 12:00 India time. Each run takes at most 5 gyms that are not finished today, the one with the oldest `tried_at` first (a new one before all). So gyms are spread, and an alert about a member at the poster does not wait behind them (the HQ server sends about 10 pop-ups in a minute). 24 runs give room for 120 gyms; more gyms: the number 5 goes up. For each gym, in its own block:
1. `stopped` = 'off', or today is before `stopped_from`: finished, nothing is read or written about members.
2. 'weekly': only when no day of this week, from Monday on, is finished with an alert look.
3. Too few records: no visit yesterday and none the day before; or the last 7 days have less than half of the visits of a usual week (the average of the 28 days before them; this part only when the register is 21 days old or more). Then only `tried_at` is written. The names wait for the next day. Also in the first 14 days of the gym's check-ins: a member who joined before them looks as if they came too little (29 Dec 2026, find 4 of verify.md). A visit at another branch does not count here.
4. Make the list, find the new ones, write `told_on`, set `last_on`. New ones: `_alert`, then read the row with this tag back. It is not there: raise a fault, so the whole block of this gym is taken back.
A fault: `fault`, `fault_at` and `tried_at` are written, and the next gym goes on. Days are read with `_iso_day`; an odd date skips only this plan or visit, as the page does. Two runs at the same time: an advisory lock, the second one stops.

**D6. The row.** kind 'stopped_coming', audience 'all' (each login that may open the list), urgent true (so it does not wait for the summary and keeps its own words), route '/attendance/risk', tag 'stopped:<gym>:<day>'. When the new row is there, the older rows of this kind of this gym are deleted, so the bell has one line. `_alert_needs` gets the kind as 'info': it leaves the number of the bell when it was seen.

**D7. Words** (member-words; the number is the only thing that changes):
- First alert of a gym, 1: `1 member is on your “Stopped coming” list. Open it to see who, and send them a message.`
- First alert, more: `{n} members are on your “Stopped coming” list. Open it to see who, and send them a message.`
- Later, 1: `1 more member is on your “Stopped coming” list. Open it to see who, and send them a message.`
- Later, more: `{n} more members are on your “Stopped coming” list. Open it to see who, and send them a message.`
- Bell button: `See who`. In the group "Do today" on its own day; after that day under "For your info".
- Settings: label `Members who stopped coming`, choices `Every day`, `Once a week, on Monday`, `Never`. Line below: `You get one alert in the morning, and only when one more member stops coming.` For 'Never': `You get no alert. The list on Today and Visits stays.` After a tap: `Saved.` Not saved: `Not saved. Check the internet and try again.`, and the old choice is shown again.
- The sentences "These never wait for the summary: ..." stay as they are (found in the build: with 'Never' the new end would be untrue; the new setting says it all).
- For the desk: `Members who stopped coming: every day.` / `once a week, on Monday.` / `never.` and the present line `Only the owner can change when they come.`

**D8. "Just added" on the list.** `owner_stopped_new(p_key)` gives `{ok, ids}`: the record ids told in the last 7 days. On Visits, "Stopped coming", these members stand first with the small words `Just added`; the order below stays. ("New" is not used: on Today it means "joined lately".) No answer, no internet or an old server: the list as it is now. "Message" on this list opens the ready message that Today has (logic/whatsapp.ts), not an empty chat.

**D9. The setting.** `owner_alert_settings` also gives `stopped`. A new function `owner_save_stopped_alert(p_key, p_when)`: owner only, 'INVALID' for another word. 'weekly' sets `stopped_from` to the next Monday (to today on a Monday before 10:00); 'daily' and 'off' set it to today. The present save function does not change. The line shows only when the server gives `stopped`.

**D10. Order of the live steps.** Panel first (it knows the new kind and hides the setting), then 0230. If 0230 came first, a person with an old open tab would get the pop-up, and the bell of this tab would not show its line. Way back: unschedule the job and delete waiting rows of the kind; the tables may stay.

**Source of truth.** The list: the gym's records, live in the browser. Who was counted: `gym_stopped_told`. The alert says the number of the morning; when a member comes in later, the list is right and the alert is some minutes old.

**Android and iPhone.** The same admin web app. An iPhone gets alerts only when the admin app is on the Home Screen, as today.

## Impact map

| Touched part | Also used by | Still-works scenario | Test that proves it |
| --- | --- | --- | --- |
| gym_alerts kind check | all other alerts | still works: all other alerts | supabase/tests/0230_stopped_coming_alert.sql |
| _alert_needs | the number in the bell | still works: the number in the bell | apps/dashboard/test/crm/alertNeedsSameList.test.ts |
| gym_alert_settings, owner_alert_settings | the summary of the other alerts | still works: the summary of the other alerts | supabase/tests/0076_panel_web_push.sql |
| AlertsCards.tsx | turn alerts on for a device | still works: turn alerts on for a device | apps/dashboard/e2e/alerts-uat.spec.mjs |
| Attendance.tsx | the list "Stopped coming" | still works: the list "Stopped coming" | apps/dashboard/e2e/closed-days-uat.spec.mjs |
| attendance.ts (read only) | one rule for who stopped coming | still works: one rule for who stopped coming | apps/dashboard/test/crm/stoppedCases.test.ts |
| pg_cron from 10:00 | the fees alert at 9:30 | still works: the fees alert at 9:30 | supabase/tests/0126_fee_due_day.sql |
| member app "We miss you" | the member's own reminder | still works: the member's own reminder | supabase/tests/0029_auto_reminders.sql |
| new tables | a deleted gym leaves nothing | still works: a deleted gym leaves nothing | supabase/tests/0230_stopped_coming_alert.sql |
| keep_rules | each table says how long it lives | still works: each table says how long it lives | supabase/tests/0136_keep_rules.sql |

## Who sees what

| Role or state | Alert | Setting |
| --- | --- | --- |
| Owner, alerts on | yes | 3 choices |
| Owner, alerts off on this device | only the line in the bell | 3 choices |
| Desk or trainer, alerts on | yes | text only |
| Owner with 3 branches | one alert for each branch that this device belongs to | one setting for each branch |
| Gym with no check-ins | no | 3 choices; the line below says when it rings |
| Signed out device | no | none |

## Other side

| Action | Who must know | Their screen | How told | How fast |
| --- | --- | --- | --- | --- |
| A member is new on the list | owner, desk | alert, bell line, "Just added" on the list | web push and bell | from 10:00, at the latest 12:00 |
| The owner changes the setting | desk | text in Settings | at the next open | 1 minute |
| The desk sends the member a message | the member | WhatsApp | as today | at once |
