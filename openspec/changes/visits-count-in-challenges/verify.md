# Verify: visits-count-in-challenges (R-1380)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| four ways on one day | supabase/tests/0223_visit_challenges.sql "1oneday" | PASS |
| a visit before the challenge | 0223 "1oneday" (v-old does not count); 0091_challenge_checkins.sql "3asha" | PASS |
| the desk takes a visit back | 0223 "1oneday" (v-gone is the only visit of today and does not count) | PASS |
| a visit is taken back after the end | 0091 "4taken" (she stays a winner), "4skip" (the owner can skip her) (test added after the check, 27 Dec) | PASS |
| a visit arrives after the winners are kept | 0091 "4late" (2 visits, no goal, 1 winner). Free days by hand: desk-lists-and-amounts.spec.mjs, the freeze test | PASS |
| one person with an old and a new phone | 0223 "5new", "5old", "5one" | PASS |
| a member whose number is not in the Members list | 0091 "3neel", "3priya"; apps/dashboard/test/crm/challenges.test.ts "says the numbers come from members' phones, and the page shows that line under the list" (the same number is needed) | PASS |
| nobody took part yet | apps/dashboard/test/crm/readyChallenges.test.ts "its words: visits, check in on N days, and who took part" (exact words). Unit level: no picture of the page | PASS |
| a cancelled challenge | 0223 "6cancelled" | PASS |
| a family on one number, each known for sure | 0223 "2kid", "2dad" | PASS |
| a family on one number, not known for sure | 0091 "6bvikram", "6bmeera", "6bowner" | PASS |
| a goal of more days than the challenge has | 0091 "2more" (8 visits in 7 days: INVALID; the same rule) | PASS |
| a server without the step | apps/dashboard/e2e/challenges-ready-uat.spec.mjs "R-561 phone: ready-made cards are Off; ..." (no check-in card, the workout cards show) | PASS |
| still works: a workout challenge | 0091 "5workouts", "5kg", "5owner" | PASS |

## Still works

| Row | Proof | State |
| --- | --- | --- |
| member_board: workouts, kg and the leaderboard | supabase/tests/0037_leaderboard.sql "4workouts", "4kg", "5workouts", "5kg"; 0091 "5workouts", "5kg" | PASS |
| Winners list with Give and Skip | supabase/tests/0048 "7a confirm", "7e give", "7f skip"; 0091 "4kept" | PASS |
| A new workout challenge; a second one at one time is refused | 0037 "8overlap", "8inside" (OVERLAP); 0091 "5workouts" (saved) | PASS |
| The workout cards turn on and off, also in Hinglish | challenges-ready-uat.spec.mjs: on and off in English; the same file, Hinglish: "Check-in habit" goes off and on again (test added after the check, 27 Dec) | PASS |
| The visit register | Nothing to test: 0223 only reads it | PASS |

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Database 0223 is live (19:20), its 8 texts and rights read back right. Challenges shows 4 ready-made challenges; "Check-in habit" (12 days in 30, 7 free days) and "Regular month" (20 days in 30, 10 free days) are there, both off. Nothing was turned on.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
