# Verify: small-true-numbers (R-1390)

Runs: small try-out 52120017937 on 64c8151ea (27 Dec 2026): 4,852 unit tests, 17 browser tests and all database tests green. The first try-out (52116445457) and the second (52118606641) were red: one real small fault and four mistakes in new tests, all repaired (review.md). After the screen reader's repairs: small try-out 52126057344 on 1002970d3 (27 Dec 2026, 20:31), all green. The whole run, together with R-1391: 52138158991 on 74f59836d (27 Dec 2026), all jobs green, the money journeys too. After the second reader: small run 52146368849 (27 Dec 2026, 23:14), green, with the database tests. The whole run on the newest main, together with R-1360 and R-1391 to R-1396: GitHub run 52248669621, commit ccd35fdf8, 28 Dec 2026, 13:29: every job green.

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.
Short names: UNIT = apps/dashboard/test/crm/smallTrueNumbers.test.ts, BROWSER = apps/dashboard/e2e/small-true-numbers.spec.mjs (phone 360 dark and computer), DB = supabase/tests/0224_small_true_numbers.sql.

The new tests were not run on the old code. They expect a button, words and functions that the old code does not have.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| 40 days ago; 46 days ago | UNIT "a plan that ended %i days ago" (Messages, call list, All branches) | PASS |
| still works: a number of days in the question | UNIT "the list of the assistant: 45 days, and the days that the owner says win" | PASS |
| a one-week plan from tomorrow | UNIT "ends in 7 days: on Today, in Messages, on All branches, in the Monday summary" and "stands on the call list of Today"; the assistant: UNIT "is on the list of the assistant" | PASS |
| a trial week with a yearly plan after it | UNIT "not when a long plan is booked after it" | PASS |
| the message to that member | UNIT "the message names the last day of the plan, never today" (English and Hindi) | PASS |
| still works: a booked renewal | UNIT "still works: a running plan with a booked renewal is not ending" | PASS |
| the owner cancels a plan with ₹2,000 owed | UNIT "a plan with ₹2,000 owed"; BROWSER "a cancelled plan with money owed says written off" (tile and page; the page names the member, the plan, the day and the sum) | PASS |
| a sale corrected on the same day; a full refund; a wrong plan is replaced; the cancel is undone; a plan cancelled before this panel | UNIT "no words for ..." (8 cases) and "a full refund does not change the line of the days before" | PASS |
| a receipt was corrected long ago | UNIT "a receipt that was cancelled and written again is not money that went back" | PASS |
| the member comes back weeks later | UNIT "a plan sold weeks later is a new sale" | PASS |
| the front desk (money) | apps/dashboard/test/crm/ownerNumbers.test.ts "the front desk's figures never work out money" and "who sees what" | PASS |
| the owner, inside 7 days | BROWSER "the owner puts a collected order back"; DB 7, 8, 9; the takings: UNIT "its money is not in the takings"; the shelf count: DB 8stock | PASS |
| the front desk (order) | BROWSER, the last part (a desk phone with a 1-day-old collected order); DB 10 (OWNER_ONLY) | PASS |
| after 7 days | UNIT "the owner, for 7 days"; BROWSER order 11; DB "9old" (BAD_STEP) | PASS |
| online money must go back | BROWSER order 13 | PASS |
| the desk does not know the online payment yet | BROWSER order 14 | PASS |
| the member's phone | DB 13 (one pop-up for ready, collected, ready, collected); DB 8app (the app reads "ready") | PASS |
| a cancelled order | DB "9cancelled" (BAD_STEP) | PASS |
| the desk takes a check-in back | DB 3 | PASS |
| still works: an earned reward; two check-ins on the day | DB 5, 6 and 2 | PASS |
| a member with two check-ins | UNIT "who came on one day, and who is inside" | PASS |
| days that have not come | UNIT "days that have not come: no number" | PASS |
| an owner who signed in the old way; a gym with one branch | BROWSER "All branches for an owner whose sign-in cannot open the other branches, and for one branch" | PASS |
| a paused gym | UNIT "a gym whose plan has run out"; gymState.test.ts; hqAccess.test.ts | PASS |
| an amount that is not the price | apps/dashboard/e2e/new-branch-own-plan.spec.mjs (types 1499, sees the line, types 749, the line goes) | PARTLY: no test sends the other amount; the line is a hint and stops nothing in the code |
| online payment on the join page is off | deploy/panel/planLists.test.mjs "the page helper says where a visitor pays"; apps/dashboard/test/crm/oneLink.test.ts; the Invite page: apps/dashboard/e2e/onelink-uat.spec.mjs | PASS |
| archived members (HQ) | DB 1 (gym list, group, system page) | PASS |
| a paying gym whose plan ended | apps/hq/test/logic.test.mjs "the list of gyms with a trial or a paid plan that ended says both" | PASS |

## Pictures

r1390-phone-1 to 7 and r1390-computer-1 to 7, read on 27 Dec 2026. One repair from them: the button said "Not collected", which looks like a state next to the tag "Collected"; it says "Mark as not collected" now. Read again after the screen reader (run 52126057344): the card says "Collected yesterday", the question has the button's own words, "Fees due" names the written-off plan, and "All branches" offers "Help and feedback". No new fault.

## Live look

Not done yet: nothing of this change is live.

## The second fresh reader (27 Dec 2026, 22:35)

The reader looked at 17 rows of this table. The code does what each row says. Five rows named more than their tests: the two rows of the assistant, the takings and the shelf count, the word in the member's app, and the texts of the Invite page. Each has a test now. Not looked at again: a receipt that was corrected long ago, a member who comes back, the trial week, the message text, All branches, a paused gym, two check-ins, days that have not come, and HQ.
