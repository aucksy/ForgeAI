# Verify: stopped-coming-alert

- Who: a fresh verifier that did not build this change
- When: 29 Dec 2026, 23:34 IST
- Commit read: 2cd9138fd (the speed repair) on 07361645f

## Evidence

- **RUN**: cloud run 52577530121, on 587264d4e (the files of 07361645f plus the try-out workflow).
  - Panel unit tests: 5,050 passed. Panel server and HQ tests: 1,419 passed. Browser tests: 43 passed.
  - Database job red in two places: 0191 (a text rule about the fault line) and 0230 ("11: it took 51.0 seconds", limit 5). 0230 lists every failed check, and this was the only one.
- **DB-n**: part n of supabase/tests/0230_stopped_coming_alert.sql.
- **E2E-n**: test n of apps/dashboard/e2e/stopped-alert.spec.mjs (1 bell and tap, 2 came in / no answer, 3 Settings of the owner, 4 Settings of the desk).
- **UNIT**: apps/dashboard/test/crm/stoppedCases.test.ts. **PIC**: a picture I looked at (all 10 were read).
- **The repaired file has no run yet.** At 23:32 the newest run was still 52577530121, and origin/try/stopped-alert still stood on 587264d4e. The commit ca94347e9 exists on this laptop and was not on GitHub.

The repair 2cd9138fd changes two functions, `_stopped_members` and `stopped_alerts_run`. I read its diff: the same filters, joins and sorting, only "materialized" lists, and the fault line on one line. I found no changed answer. This is reading, not a run. So a row that needs these two functions says WAITS. A row that needs only the other functions of 0230 can use RUN.

Results: **PASS**; **WAITS** = the test asserts it and it passed before the repair, now it waits for the database run; **NOT PROVEN** = no test asserts it (or a part of it); **FAIL** = the code does something else.

## The 43 scenarios

| # | Scenario | Proof | Result |
| --- | --- | --- | --- |
| 1 | today nobody is told | The state before this change: the alert kinds and the test list of alert makers (0075) get this alert only in 07361645f | PASS |
| 2 | two new members | DB-2 "2more" (1 more member), DB-3 "3two" (2 members), "2early" (not at 09:59); 0076 "4sends": an urgent alert goes to each device. The exact line "2 more members are" is only typed by hand in E2E-1 | WAITS |
| 3 | no new name | DB-2 "2quiet" gives 0, "2stays" the line stays | WAITS |
| 4 | the first alert of a gym | DB-2 "2words" the whole sentence; DB-4 "4enough" 4 members | WAITS |
| 5 | a member comes back and stops again | DB-2 "2stopsagain" proves it for a visit 3 days after the alert. A visit on the day of the alert is not seen (find 1) | FAIL |
| 6 | a new member who goes on and off the list | The 7-day limit is in the code. The test member can be on the list again only 13 days after the alert, so the test is green without the limit too | NOT PROVEN |
| 7 | a renewal without a visit | DB-2 "2told": Ravi, no visit, is not counted again in 12 days, but he never leaves the list. No test with a plan that ends and a renewal. The code reads right | NOT PROVEN |
| 8 | one line in the bell | DB-2 "2more": one row after the second alert | WAITS |
| 9 | no name on a locked phone | DB-2 "2noname" and "2words"; E2E-1 no names on the card; PIC bell; the push takes the line of the server and a fixed title (0189) | WAITS |
| 10 | the job runs two times | DB-2 "2again", "2one" for the run 5 minutes later. Two runs that overlap: the lock is only read, no test | NOT PROVEN |
| 11 | the same answer | UNIT: the file is equal to the page's rule (green). DB-1 compares each gym of the file (at least 240) by member id | WAITS |
| 12 | a freeze or a closed gym | UNIT named cases "a freeze ended 5 / 10 days ago", "the gym was closed for 5 of the 12 days", "2 / 3 closed days"; DB-1 | WAITS |
| 13 | a plan that is over or ends within 7 days | UNIT "ends in 7 days" no, "8 days" yes, "no plan runs", next plan cancelled; DB-1 | WAITS |
| 14 | a gym that does not check members in | UNIT "4 days with a visit: no register", "5 days: a register"; DB-1 | WAITS |
| 15 | only some members check in | UNIT "5 of 12 are checked in" nobody, "6 of 12" six; DB-1 | WAITS |
| 16 | a week with too few records | DB-4 "4half" waits, "4enough" goes on | WAITS |
| 17 | the alert could not be saved | DB-5: a forced fault keeps 0 names, the next gym gets its alert, the repaired gym gets it 5 minutes later | WAITS |
| 18 | a record with an odd date | `_iso_day` gives nothing for 2026-02-30 and the plan is left out (read). No case and no test has an odd date | NOT PROVEN |
| 19 | nobody was written down for two days | DB-4 "4shut" waits and stays open; DB-3 "3shutmonday", "3tuesday" the next day does it | WAITS |
| 20 | the desk was without internet | E2E-2: a member of an alert with a later visit is not on the list, which is made from the visits of now. See also find 3 | PASS |
| 21 | once a week | DB-3 "3before", "3monday", "3thursday", "3nextmonday", "3shutmonday", "3tuesday"; DB-7 "7monday" | WAITS |
| 22 | never | DB-3 "3off", "3offnone"; E2E-3 the list on Visits stays. The list on Today after "Never" is not looked at | WAITS |
| 23 | from never back to every day | DB-3 goes from "Never" to weekly, not to "Every day". Nobody in the test was told, came in during "Never" and stopped again. Find 1 is here too | NOT PROVEN |
| 24 | saved at once | E2E-3 "Saved." and pressed after the answer. "Pressed at once", before the answer, is in the code and no test holds the answer back | NOT PROVEN |
| 25 | no internet while saving | E2E-3: the call is cut, the old choice is pressed, the exact line; PIC not saved | PASS |
| 26 | the desk | E2E-4 the exact words and no buttons; PIC desk; DB-7 "7desk", "7kept" the server refuses (RUN, functions not changed by the repair). The trainer login has no own test; the same check "not the owner" refuses it | PASS |
| 27 | an old server | E2E-3: no setting, and "Send the rest" is there; webPush.test.ts F658 | PASS |
| 28 | the tap on the alert | E2E-1: the 2 stand first with "Just added", the ready message, no rupee sign; DB-8 the 7 days (RUN); PIC list and message. The tap is on the line in the bell | PASS |
| 29 | a member of the alert came in | E2E-2: Priya is not on the list, Sahil is | PASS |
| 30 | all of them came in | The words are in the code. The one browser test of an empty list (closed-days-uat) was not in RUN, and it is about closed days | NOT PROVEN |
| 31 | no internet on the list | E2E-2: the call for the names is cut, the same number of rows, no "Just added". Not the whole panel offline | PASS |
| 32 | signed out | 0076 "11signedout" (RUN). A removed person: read in `_web_push_live` | PASS |
| 33 | more branches | DB-3 to DB-6: each gym has its own alert and choice. A branch is its own gym row (0031). No test with one owner of 3 branches | WAITS |
| 34 | still works: all other alerts | DB-10 "10others"; 0075 (31 checks), 0076 (70 checks) green in RUN | PASS |
| 35 | still works: the number in the bell | DB-2 "2needs"; alertNeedsSameList.test.ts; E2E-1 the opened card is gone | PASS |
| 36 | still works: the summary of the other alerts | The summary itself is as before: 0076 parts 9 and 10, DB-7 "7summary" (RUN). "Without this alert in it" has no test: the summary (0175 `hq_panel_digest_claim`) leaves out only urgent rows of people who joined. The urgent push goes first in each run, so this alert is normally sent before 11:00; one that still waits then would be counted in "3 new updates" | NOT PROVEN |
| 37 | still works: turn alerts on for a device | Server side: 0076 green. The browser test that task 3.2 asks for (alerts-uat) was not in RUN | NOT PROVEN |
| 38 | still works: the list "Stopped coming" | E2E-2 asserts the same number of rows, not the same order. closed-days-uat and today-calm were not in RUN. The code keeps the order | NOT PROVEN |
| 39 | still works: one rule for who stopped coming | UNIT "the file of the database test is the answer of the rule today" is red when the page's rule gives another answer. The red run of task 1.1 was not shown to me | PASS |
| 40 | still works: the fees alert at 9:30 | 0126_fee_due_day.sql green (56 checks) | PASS |
| 41 | still works: the member's own reminder | 0029_auto_reminders.sql green (60 checks); the change has no file of the member app | PASS |
| 42 | still works: a deleted gym leaves nothing | DB-9 "9gym" (RUN) | PASS |
| 43 | still works: each table says how long it lives | 0136_keep_rules.sql green (184 checks); DB-9 "9member" | PASS |

**Total: 16 PASS, 26 not PASS without a fault (16 WAITS, 10 NOT PROVEN), 1 FAIL.**

## Extra rows (asked during the check)

These are read from the code with real dates. No test runs these stories from day to day.

| # | Question | Answer | Result |
| --- | --- | --- | --- |
| A1 | A brand new gym, 0 visits | No alert. The job waits and tries again | Read, right |
| A2 | The first day with check-ins | No alert: only visits before today count. On the next days the list is empty until 5 different days have a visit | Read, right |
| A3 | Day 5 or 6 of the register | The first alert can come: "{n} members are on your “Stopped coming” list. Open it to see who, and send them a message." It can hold members who train well (find 4) | Read, a fault of the shared rule |
| A4 | Day 14 of the register | Members older than 30 days who were never checked in join the list, when at least half of the paying members were seen | Read, as planned |
| A5 | The first live morning of an old gym with many away | One alert with all of them, for example "40 members are on your “Stopped coming” list. ..." There is no upper limit. For 7 days all 40 say "Just added", also who left months ago | Read; DB-11 has "600 members are on" |
| B1 | Closed Mon 7 to Sun 13 Dec 2026: the closed days | 7 and 8 Dec: the job still looks, because there was a visit in the two days before. On 8 Dec the closed 7 Dec still counts as a day away (fewer than 3 closed days), so a frequent member last seen on 1 Dec is named one day too early. 9 to 13 Dec: it waits | Small wrong name possible on 8 Dec |
| B2 | The day it opens, Mon 14 Dec | It waits: no visit on 12 and 13 Dec | Right |
| B3 | 15 and 16 Dec | It waits: 1 and 2 days of visits against 27 and 26 in the 4 weeks before (it needs an eighth). With usual visits it looks again on Fri 18 Dec, and the 7 closed days do not count then | Right |
| B4 | A gym with fewer than 5 days of visits before it closed | The closed days count as days away, and the "half of a usual week" check starts only at 21 days. It can name members wrongly after it opens | Rare, small |
| C | Does the UNDO text take everything back? | No, see the table below | One thing hurts |

UNDO of 0230, thing by thing:

| Thing | After the UNDO text | Does it hurt? |
| --- | --- | --- |
| The time line in cron | Gone | No |
| The alerts of this kind | Gone. Alerts already on a phone stay there | No |
| `owner_alert_settings` | Still says "stopped". The text only says that 0197's version "can" be run again | **Yes**: Settings still shows the choice and "You get one alert in the morning", and no alert comes (find 5) |
| `_alert_needs` | Still knows the kind | No |
| The kind check of `gym_alerts` | Still allows the kind; the text does not name it | No |
| `keep_rules`, 2 rows | Stay; the text does not name them | No, while the tables and `_stopped_tidy` stay. If somebody drops the tables, the two rows must go first, or the nightly clean-up reports an error for each gym |
| The 2 tables and 2 columns | Stay, as the text says | No. "Just added" stays for up to 7 days |
| The new functions | Stay; the text does not name them | No, nobody calls the job |
| What's new and the help article | Stay in the panel until a panel deploy | Yes, a little: they promise the alert |

## Finds

1. **Serious: a member who comes in on the day of the alert, and then stops, is never told again** (supabase/migrations/0230_stopped_coming_alert.sql, in `stopped_alerts_run`: `visitedOn > o.told_on`).
   The alert comes at 10:00, the desk writes to Asha, she trains the same evening and then stays away. Her visit has the same date as the alert, so it does not count as "came in after it". She is on the list again, but no alert comes until she has a visit on a later day. This is the best case of the feature, so it can happen often.
   Repair: `>=`. Whoever is counted at 10:00 had no visit on that day or the day before, so a visit with that date is always later. It needs a test with a visit on the day of the alert.
2. **Medium: one very slow gym can stop the alert for all gyms.** Each gym is its own block with `when others`, but Postgres does not catch a cancel by a time limit there. The whole run is then taken back, also `tried_at`, and the next run starts with the same gym. Before the repair one big gym took 51 seconds in the cloud, and a run takes up to 5 gyms. Not proven: I do not know the time limit of the live job or the time after the repair. The next database run must show the seconds.
3. **Low to medium: a visit that is saved late.** The desk was offline, Asha came yesterday and is counted this morning by mistake. Her visit arrives later with the date of yesterday, which is before `told_on`. If yesterday was really her last day, no alert comes for her. `>=` does not repair this one.
4. **Low to medium: the first alert of a new register can name members who train well.** It is the page's own rule, and the alert now makes it louder. Joined 25 days ago, the register is 5 days old, 3 visits in it, the last one 2 days ago: the rule wants 4 visits and puts the member on the list as "New, few visits" (attendance.ts `riskBandFor` and `atRiskList`; the guard `justBegan` is only for who was never seen).
5. **Low: the UNDO text leaves the setting on the screen** (0230, lines "UNDO"). "can be run again" must be "must be run again" for 0197's `owner_alert_settings`.
6. **Low: more than about 120 gyms.** 24 runs of 5 gyms. A gym that waits is tried again and takes a place each time, so the limit comes earlier when many gyms have no check-ins. The order is fair: a gym that is left out comes first on the next day.
7. **Low: words.** "only when a new member is on the list" (Settings, What's new, help) can be read as "somebody who joined now".

Looked for and not found: a name in the alert, two alerts on one day, a wrong day at midnight or at the end of a month (each day is taken in India time; the test goes over 31 Dec), a desk login that can change the setting, a changed answer through 2cd9138fd.

## Before this can be all PASS

1. Repair find 1 and add its test.
2. Push and run the database job on the repaired file.
3. Add small tests for rows 6, 7, 10, 18, 23, 24, 30, 36, 38.
4. Run alerts-uat, closed-days-uat and today-calm on this commit (rows 30, 37, 38).
