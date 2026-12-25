# Verify: failed-alerts-are-seen (F567, F568, R-1234)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **db** = supabase/tests/0191_failed_alerts.sql: RESULT PASS, 18 checks.
- **alerts** = deploy/hq/failedAlerts.test.mjs. **screen** = apps/dashboard/e2e/hq-system-uat.spec.mjs, "R-1234 HQ"; picture hq-system-7-needs-phone looked at: both lines, the second one with a red edge, number 2 on the menu.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | An alert cannot be made | db check 3 (the member is in, one row "_alert 23514"); alerts "the hourly look"; room.test "at minute 5 of the hour"; screen | PASS |
| 2 | Many failures | db check 7: 250 failures give 200 rows, another job still gets its row. alerts "failed jobs: one email, then at most one a day". "No save waits for another" has no test: nothing runs two saves at the same time. By reading, there is no lock (0191, _fault), but then two saves at once can pass 200 by a few | NOT PROVEN (the part about two saves) |
| 3 | A later database file forgets the line | Better, not whole. Check 1 names a function that keeps "raise warning" without the call. The new check 1b (supabase/tests/0191_failed_alerts.sql) names a function that lost both, from a list of 44 names; green in CI run 51563104224 (19 checks). Missing in that list, by reading the files: `_plan_requests_clean_up`, `_plan_request_done_by_sale` (0182) and `_alert_request_says_it` (0189). 0191 gave these three the call too; a later file that drops both from one of them stays green | NOT PROVEN |
| 4 | No failure any more | alerts "the lines in HQ" (no line at 48 hours) | PASS |
| 5 | Still works: the save goes through | db check 3 | PASS |
| 6 | Still works: alerts come as before | db check 4 (a good pop-up and a good alert are made, no new row); supabase/tests/0075 and 0054 green | PASS |
| 7 | Still works: storage line | room.test (15 tests) and hq.test "storage line" (3 tests) | PASS |
| 8 | Google refuses the key | alerts "Google refuses our key" (told at 14 minutes, not at 9) and "one email each time it starts"; screen | PASS |
| 9 | One bad minute | alerts "one bad minute at Google is no news" | PASS |
| 10 | It works again | alerts "Google refuses our key", last part; push.test "the access token is kept about 55 minutes" | PASS |
| 11 | Google takes the key but sends nothing | alerts "Google takes the key but sends no pop-up" and "a message that goes at once" | PASS |
| 12 | Still works: help question email | needsMail.test "a gym asks for help" (every word of the email) | PASS |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1: both counts of functions after 0191, and check 1 as a query | The live functions got the call; live can differ from the test database |
| Task 2.2: /api/system holds "faults" an hour after the HQ deploy | HQ reads it |

## Finds

1. Medium. Row 3, supabase/tests/0191_failed_alerts.sql, check 1: a function that hides its error with no warning at all is not seen. That is the most silent failure, and the one this change is for. Smallest fix: keep the list of the functions that have the call today in the test, and go red when one of them has lost it.
2. Low. Row 2: write "about 200 rows", and add a check with two sessions, or take "no save waits for another" out of the scenario.

## Counts

12 scenarios: 10 PASS, 2 NOT PROVEN (2, 3), 0 LIVE LATER.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- Database 0191, 12:02 IST: the two texts match, 45 functions write a fault down (46 after 0192), none hides one, 0 rows in server_faults.
- HQ version 569e347d (24 Dec 2026, 11:59 IST), from 3358059ff. HQ System opened at 12:01; no line about failed alerts, as it must be with 0 faults.

## Third look (24 Dec 2026, a fresh verifier, on commit 0bdc680be)

- Row 2 stays NOT PROVEN: no test runs two saves at the same time. `_fault` holds no lock (read). To close: a check with two sessions, or take "no save waits for another" out of the scenario.
- Row 3 stays NOT PROVEN only for the three names. To close: add them to the list of check 1b.
