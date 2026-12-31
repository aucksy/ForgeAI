# Verify: owner-sees-every-change (R-1368)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| test link, no UPI ID | deploy/hq/payFeed.test.mjs "R-1368: a request with only a TEST link never becomes a pop-up; with the gym's UPI ID, a live link or no link it does" | PASS |
| test link and the gym's UPI ID | The same test (pr_testupi01 goes) | PASS |
| the UPI ID comes later | The same test, last step (goes one time in two runs); deploy/panel/pay.test.mjs "a request makes a Razorpay link (paise, reference, no SMS); the desk check finds it paid once" (the same request shows the new UPI ID) | PASS |
| still works: a live link, or no online way to pay | The same payFeed test (pr_livelink01, pr_nolink0001) | PASS |
| a payment was not confirmed | supabase/tests/0221_owner_sees_every_change.sql "kinds", "private"; apps/dashboard/test/crm/hqAccess.test.ts "other MettleUp actions in plain words"; apps/dashboard/e2e/forgeaccess.spec.mjs J51c (the change and the reason on the screen) | PASS |
| a note that HQ wrote for itself | 0221 "kinds" (the change is there) and "private" (a reason only for 4 kinds; not for AI credits or a delete request) | PASS |
| a change that was not saved | 0221 "kinds" and "count" (18 lines: the unsaved limit is not one of them) | PASS |
| the same change tried twice | 0221 "twice" | PASS |
| a delete request for one member | 0221 "member" (the kind has its own name); apps/dashboard/test/crm/hqAccess.test.ts: "delete the details of one member", never "delete your gym" (test added after the check, 27 Dec) | PASS |
| still works: the desk | 0221 "desk" (OWNER_ONLY) | PASS |

## Still works

| Row | Proof | State |
| --- | --- | --- |
| The support access lines keep their words and order | forgeaccess.spec.mjs J51c (6 lines, exact words and order) | PASS |
| A fee request asked again: the same link; a changed amount closes the old one | pay.test.mjs (same id, one link made); payAngles.test.mjs W-56; payBudget.test.mjs R4-8 | PASS |
| The "please pay" pop-up goes for a live link, a UPI ID or no link, once | payFeed.test.mjs "R-1368 ..." and "a request handed once is not handed again by this copy; a new one is" | PASS |
| HQ pages: words only | deploy/hq/hq.test.mjs "R-1368: the Log page says what is not in the list" (test added after the check, 27 Dec) | PASS |
| Help articles stay under the limit of letters | deploy/panel/helpArticles.test.mjs "all article text together is under ... characters" | PASS |

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Database 0221 is live (19:08), its text and rights read back right. Help and feedback, "MettleUp access" opens: the new words stand there, and the 2 changes of November (gym approved, end of the trial changed) show as before. The gym has no change of the 15 new kinds, so none shows.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
