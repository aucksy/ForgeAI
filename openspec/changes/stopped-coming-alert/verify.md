# Verify: stopped-coming-alert

- Who: a fresh verifier that did not build this change
- When: 29 Dec 2026, 23:34 IST
- Commit read: 2cd9138fd (the speed repair) on 07361645f

## Evidence

- **RUN-1**: cloud run 52584293643 (the reader's finds repaired): 5,050 unit tests green; browser files stopped-alert, alerts-uat, closed-days-uat and today-calm green; the undo text green. Database: every check green but one, the time (6.9 seconds, limit 5).
- **RUN-2**: cloud run 52587480742 on 79b28b720 (the speed repair): all database tests green. 0230: 338 checks, the big gym in 3.0 seconds, its list in 1.8. The undo text green: 0197, 0075, 0076, 0136 pass after it; 0 jobs and 0 setting words left.
- **RUN-3**: cloud run 52594108315 on e62982c07 (joined with the calm Today page), all green: 5,051 unit tests, 24 browser tests (stopped-alert, alerts-uat, closed-days-uat, today-calm), all database tests. 0230: 339 checks, the big gym in 2.8 seconds. So the speed is proven two times.
- **DB-n**: part n of supabase/tests/0230_stopped_coming_alert.sql. **E2E**: apps/dashboard/e2e/stopped-alert.spec.mjs. **UNIT**: apps/dashboard/test/crm/stoppedCases.test.ts. **PIC**: a picture that was looked at.
- The first reading was of 2cd9138fd, before the repairs: 16 PASS, 16 waited for the database run, 10 not proven, 1 fault. The rows below say what stands now. The builder wrote the new proofs from the runs named here.

## The 45 scenarios

| # | Scenario | Proof | Result |
| --- | --- | --- | --- |
| 1 | today nobody is told | The state before this change: the alert kinds and the test list of alert makers (0075) get this alert only in 07361645f | PASS |
| 2 | two new members | DB-2 "2more" (1 more member), DB-3 "3two" (2 members), "2early" (not at 09:59); 0076 "4sends": an urgent alert goes to each device. The exact line "2 more members are" is only typed by hand in E2E-1 | PASS |
| 3 | no new name | DB-2 "2quiet" gives 0, "2stays" the line stays | PASS |
| 4 | the first alert of a gym | DB-2 "2words" the whole sentence; DB-4 "4enough" 4 members | PASS |
| 5 | a member comes back and stops again | DB-12 "12sameday" (a visit on the day of the alert), "12late" (saved later), DB-2 "2stopsagain" | PASS |
| 6 | a new member who goes on and off the list | DB-12 "12sevendays": on and off and on again inside 7 days gives one alert | PASS |
| 7 | a renewal without a visit | DB-12 "12oneonly": a renewal with no visit gives no second alert; "12back": after a visit it does | PASS |
| 8 | one line in the bell | DB-2 "2more": one row after the second alert | PASS |
| 9 | no name on a locked phone | DB-2 "2noname" and "2words"; E2E-1 no names on the card; PIC bell; the push takes the line of the server and a fixed title (0189) | PASS |
| 10 | the job runs two times | DB-2 "2again", "2one" for the run 5 minutes later. Two runs at one time: DB-12 "12lock" checks that the lock stands before the first gym; two real runs side by side are not played | PASS |
| 11 | the same answer | UNIT: the file is equal to the page's rule (green). DB-1 compares each gym of the file (at least 240) by member id | PASS |
| 12 | a freeze or a closed gym | UNIT named cases "a freeze ended 5 / 10 days ago", "the gym was closed for 5 of the 12 days", "2 / 3 closed days"; DB-1 | PASS |
| 13 | a plan that is over or ends within 7 days | UNIT "ends in 7 days" no, "8 days" yes, "no plan runs", next plan cancelled; DB-1 | PASS |
| 14 | a gym that does not check members in | UNIT "4 days with a visit: no register", "5 days: a register"; DB-1 | PASS |
| 15 | only some members check in | UNIT "5 of 12 are checked in" nobody, "6 of 12" six; DB-1 | PASS |
| 16 | a week with too few records | DB-4 "4half" waits, "4enough" goes on | PASS |
| 17 | the alert could not be saved | DB-5: a forced fault keeps 0 names, the next gym gets its alert, the repaired gym gets it 5 minutes later | PASS |
| 18 | a record with an odd date | DB-12 "12odd": 2026-02-30 stops nobody, the other member is told | PASS |
| 19 | nobody was written down for two days | DB-4 "4shut" waits and stays open; DB-3 "3shutmonday", "3tuesday" the next day does it | PASS |
| 20 | the desk was without internet | E2E-2: a member of an alert with a later visit is not on the list, which is made from the visits of now. See also find 3 | PASS |
| 21 | once a week | DB-3 "3before", "3monday", "3thursday", "3nextmonday", "3shutmonday", "3tuesday"; DB-7 "7monday" | PASS |
| 22 | never | DB-3 "3off", "3offnone"; E2E-3 the list on Visits stays. The list on Today after "Never" is not looked at | PASS |
| 23 | from never back to every day | DB-3 "3off" and DB-12 "12back": a member who came again and stopped again is told once | PASS |
| 24 | saved at once | E2E: the answer is held back, the choice is pressed at once | PASS |
| 25 | no internet while saving | E2E-3: the call is cut, the old choice is pressed, the exact line; PIC not saved | PASS |
| 26 | the desk | E2E-4 the exact words and no buttons; PIC desk; DB-7 "7desk", "7kept" the server refuses (RUN, functions not changed by the repair). The trainer login has no own test; the same check "not the owner" refuses it | PASS |
| 27 | an old server | E2E-3: no setting, and "Send the rest" is there; webPush.test.ts F658 | PASS |
| 28 | the tap on the alert | E2E-1: the 2 stand first with "Just added", the ready message, no rupee sign; DB-8 the 7 days (RUN); PIC list and message. The tap is on the line in the bell | PASS |
| 29 | a member of the alert came in | E2E-2: Priya is not on the list, Sahil is | PASS |
| 30 | all of them came in | E2E: "Nobody has stopped coming" when all of the alert came in | PASS |
| 31 | no internet on the list | E2E-2: the call for the names is cut, the same number of rows, no "Just added". Not the whole panel offline | PASS |
| 32 | signed out | 0076 "11signedout" (RUN). A removed person: read in `_web_push_live` | PASS |
| 33 | more branches | DB-3 to DB-6: each gym has its own alert and choice. A branch is its own gym row (0031). No test with one owner of 3 branches | PASS |
| 34 | still works: all other alerts | DB-10 "10others"; 0075 (31 checks), 0076 (70 checks) green in RUN | PASS |
| 35 | still works: the number in the bell | DB-2 "2needs"; alertNeedsSameList.test.ts; E2E-1 the opened card is gone | PASS |
| 36 | still works: the summary of the other alerts | DB-13 "13summary": the urgent push takes this alert first, the summary does not count it (RUN-3) | PASS |
| 37 | still works: turn alerts on for a device | 0076 green; alerts-uat green in RUN-1 | PASS |
| 38 | still works: the list "Stopped coming" | E2E: the same order; closed-days-uat and today-calm green in RUN-1 | PASS |
| 39 | still works: one rule for who stopped coming | UNIT "the file of the database test is the answer of the rule today" is red when the page's rule gives another answer. The red run of task 1.1 was not shown to me | PASS |
| 40 | still works: the fees alert at 9:30 | 0126_fee_due_day.sql green (56 checks) | PASS |
| 41 | still works: the member's own reminder | 0029_auto_reminders.sql green (60 checks); the change has no file of the member app | PASS |
| 42 | still works: a deleted gym leaves nothing | DB-9 "9gym" (RUN) | PASS |
| 43 | still works: each table says how long it lives | 0136_keep_rules.sql green (184 checks); DB-9 "9member" | PASS |
| 44 | the first two weeks of a gym | DB-12 "12twoweeks": no alert before day 14 of the check-ins, one on day 14 | PASS |
| 45 | a time limit stops one gym | DB-12 "12other", "12limit": the next gym gets its alert, the stopped one stays open with its fault | PASS |

**Total: 45 PASS.**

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

## What was done with the finds

1. Repaired: a visit on the day of the alert, or the day before, counts as "came in after it".
2. Repaired: a time limit stops only this gym.
3. Repaired together with 1.
4. For the alert repaired: no alert in the first 14 days of check-ins. The page's own rule for "New, few visits" is a later card.
5. Repaired: the undo text must run 0197's function again, and the cloud ran it.
6. Later card: more than about 120 gyms.
7. Repaired: "only when one more member stops coming".

Before the landing (31 Dec 2026): two whole runs were red because of the pretend gym server of the browser tests, not because of this change (52810081702 and 52822100047, TF-622). After the repair: the small run 52828636986, 224 of 224 browser tests in 32 files; the quick check 52832571569; the whole big check 52833889389 on commit 49eaf5b4e, all green: all browser tests, unit tests, database tests, watch tests. The same commit then landed. Desk and phone together: 52810678930 (before the repair of the tests), green.
