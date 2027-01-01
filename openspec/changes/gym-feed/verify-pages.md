# Verify: the two report pages of the Gym feed (R-1433, part of gym-feed)

Written on 1 January 2027, 12:55. It covers the page "Gym feed" in the gym panel, the page "Feed reports" in HQ, and the
database files 0238 and 0239. The app part has its own rows in verify.md. **Nothing of it is live when this is written.**

All rows are on the landed commit 0775faa26. Its runs: whole run 53102512541 (all parts green), desk and phone 53101076662
(green), quick check 53101049496 (green). The four database files with each way back: run 53080265037, RESULT PASS.

| Short name | What it is |
|---|---|
| PAGE | `apps/dashboard/e2e/gym-feed-uat.spec.mjs`, 6 tests in a real browser at 360 and 1280 wide, with a pretend server; green in 53102512541 |
| UNIT | `feedPanel`, `gymFeedPage`, `demoFeed`, `feedAccess` tests of the panel; the same run |
| DB | `supabase/tests/0239_gym_feed.sql`, RESULT PASS, 423 checks on a real Postgres; the word after it is the name of the check |
| DB8 | `supabase/tests/0238_ranking_own_places.sql`, RESULT PASS, 16 checks |
| HQ | `deploy/hq/hq.test.mjs`, `deploy/hq/needsMail.test.mjs`, `apps/hq/test/logic.test.mjs`; the same run |

| Scenario (spec gym-feed-safety) | Result | Proof |
|---|---|---|
| owner opens "Gym feed" in the panel | PASS | PAGE owner: "8 of 42 members in the app share their workouts", reports first, 30 posts, then 32. DB "team owner": full names, both branches, no hour and no phone number |
| desk | PASS, narrower than the spec | PAGE desk; DB "team desk", "team desk no stop". The desk sees its own gym only, never all branches. This is safe; the spec needs the new sentence |
| trainer | PASS | DB "team trainer and member": all five calls refused; UNIT: no menu line |
| owner of another gym | PASS | DB "team other business": nothing to read, nothing changed |
| remove a post | PASS | PAGE: asks first, Cancel sends nothing; DB "team remove" with the line for the member |
| put back | PASS | PAGE; DB "team put back" (the like is there again), "team too late" after 30 days |
| stop and allow a member | PASS | PAGE: a reason of 3 letters is needed; DB "team stop", "team allow", "team stop stays" (left and joined again, both branches) |
| a report in the bell | PASS | PAGE: the alert opens the page; `supabase/tests/0075_gym_alerts.sql`. The 60 seconds are the present beat of the bell; not measured |
| a report about the gym's own team | PASS | DB, block "report and block": only HQ gets it; PAGE HQ: "The gym does not see this report: only you can answer it." |
| feed off for the gym | PASS | PAGE: off, the day when the posts go, on again; DB "team off", "team off twice", "team on again" |
| gym with nobody sharing | PASS | PAGE: the line before the app is out; UNIT: the message to copy after it |
| owner without internet | PASS | PAGE: "You need internet for this.", the buttons are off; UNIT |
| demo gym and try-out gym | PASS for the demo gym | PAGE demo: 14 share, no call to a server; UNIT. A try-out gym was not looked at apart: it is the page with nobody sharing |
| report arrives | PASS | PAGE HQ: "2 reports in the Gym feed, the oldest is late", "3 hours left", the photo; DB "team hq list" |
| HQ answers the report | PASS | PAGE HQ: remove with a stop, keep, "Put it back"; DB "team hq removes on hold", "team by mettleup" |
| HQ is told in time | PASS | HQ, needsMail: the mail before 22:00 with the time; late reports; no second mail in the morning |
| many blocks | PASS | DB "team many blocks": HQ sees the number, the gym sees nothing; PAGE HQ: "Blocked by 3 people" |
| gym decided first | PASS | DB "team decided"; PAGE HQ: "Kept by the gym (Sunita)" |
| report kept | PASS | DB, block "deletes": after 180 days the report goes with its copy |
| direct table read | PASS | `supabase/tests/security.sql` for the seven tables; DB "team hq rights" |

| Scenario (spec gym-tab) | Result | Proof |
|---|---|---|
| equal workouts, equal kg, equal in both | PASS | DB8: own places in both lists, the same at each opening |
| the own place agrees with the list | PASS | DB8 "5own": 0 differences for all people |
| still works: the panel's bell, the Challenges page | PASS | whole run 53102512541 (all browser tests of the panel); desk and phone 53101076662 |
| still works: HQ's list | PASS | PAGE HQ: "1 new lead to call" stands beside the reports, and the count is 3 |

**Before 0239 is on:** the new panel has no menu line (PAGE, "a server without the feed"), and HQ is as before (HQ test "before 0239").

**Looked at:** the pictures of the last round on the phone and on the computer, English and Hinglish, by the builder; one
fresh reader (15 points, repaired in 0f5dd9ca0 or answered); Admin as second eyes (PASS, 2 menu faults, repaired in ebbd5a8cd).

**Not proven here:** the live server, a real phone that sends a real report, and one real report seen by a desk and in HQ.
That last one is the lock before the app version with the feed: without it the feed is closed first. The speed on the live
server is measured after the live step.
