# Verify: done-another-way (R-1369)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| a join request of a person on the list with a plan | apps/dashboard/e2e/done-another-way.spec.mjs "R-1369 ...: a join request of a person on the list with a plan says so and closes; nothing is added" (member id, the same counts) | PASS |
| a family number | "R-1369: a request that is paid online has no "Close the request", and a family number names only the same first name"; apps/dashboard/test/crm/selfJoin.test.ts "a family number: only the one with the same first name; else nobody" | PASS |
| a request that is paid online | The same browser test (no join-close button) | PASS |
| the reward was given by hand | "R-1369 ...: days given by hand: the reward asks first; Yes marks it and adds no day; the mark can go back"; supabase/tests/0222_done_another_way.sql "marked", "no day added" | PASS |
| the days had another reason | "R-1369: days by hand for another reason: No gives the reward as before; with no days by hand nothing is asked" | PASS |
| the owner took the reward back | 0222 "desk mark after undo" (TAKEN_BACK), "undone, then given" | PASS |
| a challenge prize given by hand | "R-1369 ...: a challenge prize that the owner gave by hand is marked, and the mark can go back"; 0222 "prize", "prize undo"; challenges.test.ts "R-1369: a prize that the owner marked ..." and "a past challenge's line counts who still needs the days by hand" (the count) | PASS |
| a pause whose dates are over | "R-1369 ...: a pause request whose dates are over says so; one that is not over does not; Approve stays"; planRequests.test.ts "is over the day after its last day, only while it waits" | PASS |
| a request closed by mistake | The join request test, last step (Undo: open again, no member id) | PASS |
| the owner takes a mark back | The days by hand test, last step (the plan keeps its last day); 0222 "desk undo", "desk give after undo" | PASS |
| an offer that gives by itself | 0222 "auto waits" (BY_HAND), "auto after a freeze"; 0222 "auto still asks" (reached, not given) (test added after the check, 27 Dec) | PASS |
| a question of more than 14 days | 0222 "two wait", "new waits" | PASS |
| a called person asks again | 0222 "new request" (the old alert stays closed); 0222 "its own alert" (test added after the check, 27 Dec) | PASS |
| still works: the desk moves the day | 0222 "a person moved it" | PASS |

## Still works

| Row | Proof | State |
| --- | --- | --- |
| Joined online: Approve, Call later, Decline, paid request, trial that runs | apps/dashboard/e2e/today-rows-end.spec.mjs "F592 ...: a join request: call later, undo, back on its day, decline" and "always on Today: a trial that runs, a paid request, ..." (no Decline on a trial that runs); selfjoin-uat.spec.mjs has the Approve; apps/dashboard/e2e/done-another-way.spec.mjs "R-1369: a request that is paid online ...": Make member and Decline stay, no Call later (test added after the check, 27 Dec) | PASS |
| Workout offer: one tap, take-back, the give by itself | apps/dashboard/e2e/offers.spec.mjs J37; supabase/tests/0025_workout_offer.sql "8 given", "9 back", "11 auto"; 0222 "auto after a freeze" | PASS |
| Pause and renewal requests | apps/dashboard/e2e/request-done-by-hand.spec.mjs (the pause adds 7 more days; the renewal asks) | PASS |
| Challenges: the copied list, Give and Skip | challenges.test.ts "the copied list carries each winner's reward"; challengeConfirm.test.ts "sends the challenge, the member and give / skip" | PASS |
| Member questions: the answer closes the alert, the count is the same | supabase/tests/0053 "4ok", "4count" (the answer, and the count goes to 0); 0222 "answered" (test added after the check, 27 Dec) | PASS |
| The bell: a day that the desk moves opens the alert again | 0222 "a person moved it" | PASS |

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Database 0222 is live (19:19), its 5 texts and rights read back right. The test gym has no reward and no winner that waits, so the new buttons were not seen live.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
