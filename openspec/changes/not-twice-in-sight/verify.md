# Verify: not-twice-in-sight (R-1392)

28 Dec 2026. The builder wrote this table from the logs.

- Run A: GitHub run 52162527700, a try-out, commit 7da57e3c2: 226 of 234 browser tests and 4,826 of 4,827 unit tests green. The reds: the new file had 3 faults of its own; money and r534-training looked for the old place or the old words of a line; one count needed its reason in the list of pluralGuard.test.ts. No fault of the panel.
- Run B: GitHub run 52166304572, a try-out, commit 2e73b4841 (main 0628aa872 inside): 54 of 58 browser tests and 4,828 of 4,828 unit tests green. The 4 reds were 2 steps of the new file on both sizes (the button is called "Skip Asha Verma"; a pause request has the kind "freeze").
- Run C: GitHub run 52171642267, a try-out, commit 45cd99d11 (the joined branch with R-1360, R-1390, R-1391): 12 of 12 browser tests of the new file and 4,844 of 4,844 unit tests green. Before it, run 52170732412 on the same code: 63 of 65 green with paid-or-not-known, today-rows-end, desk-small-3 and feedback; the 2 reds were one step of the new file (the pretend server still answered with no internet).
- Run D: GitHub run 52198383579, the whole set, together with R-1360, R-1390 and R-1391 and joined with a824396b4 (commit 0a2d8468a): red in one test of 1. r1196-contact-mail-uat asked for the HQ sound, and its pretend sound maker could not wake up, which each browser can (TF-531, a fault of the test). All other jobs green, 418 other browser tests of that part too. While reading the code for it I found one small real fault of R-1392: with no tap on the page yet, the browser holds the sound and plays it at the first tap. Repaired in task 6.2.
- Run E: GitHub run 52203524426, a try-out, commit df759e1ec (05deabbca plus the try-out file): 47 of 47 browser tests (the new file, r1196-contact-mail, hq-system) and 4,849 of 4,849 unit tests green.
- Run E2: GitHub run 52204122567, red on purpose, commit 1fc709b24 (the HQ code of before the repair, all tests of run E): only the new test "on, no tap yet" is red, 46 of 47 green. So the test finds the fault.
- Run F: the whole set again, with R-1360, R-1390 to R-1396 and main 0af0495b0 inside. GitHub run 52248669621, commit ccd35fdf8, 28 Dec 2026, 13:29: every job green.

"new" = apps/dashboard/e2e/not-twice-in-sight.spec.mjs, each test on a phone (360 dark) and a computer (light). UNIT = apps/dashboard/test/crm. Pictures: r1392-*.png.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | A plan that ends soon, member in the app | PASS | new "the desk reads that the member's app sends this message too"; UNIT appSends "a plan that ends"; pictures 2 and 3 |
| 2 | The reminder is off, the member is not in the app, or nobody knows | PASS | The same browser test (Ravi has no app, Dev did not open it for 9 days, the owner switches the reminders off); UNIT appSends "not known" |
| 3 | Today counts them | PASS | The same test: "1 of them also gets a reminder..."; picture 1. The line for 2 or more people is in the words list and in hinglish.test.ts; no picture of it |
| 4 | The next plan is booked | PASS | UNIT appSends "a later plan is booked" |
| 5 | Nobody is in the app | PASS | new "Saved. is true with nobody in the app": "Saved.", and with one member "Saved. Members see it now." |
| 6 | A member with a confirmed number in the app | PASS | new, the first test: "Using the app" on Asha's page, not on Ravi's |
| 7 | A refused save on a phone | PASS | new "a refused save is seen where it is wrong" |
| 8 | A wrong amount in Collect payment | PASS | The same test, picture 4; money J3 and desk2 (the day too) |
| 9 | A pass with no company | PASS | The same test, picture 5 |
| 10 | The question of the AI Assistant | PASS | new "a question goes along to Help and feedback"; UNIT helpDraft; picture 7 |
| 11 | Sending fails | PASS | The e-mail address stands on the page at all times, so also then: the same test, and "the demo's Help page has the e-mail address"; pictures 7 and 10 |
| 12 | No answer in 6 seconds, and a kept page | PASS | UNIT swKeeps "no answer in 6 seconds" and "the kept page misses a file" |
| 13 | Still works: a good line | PASS | UNIT swKeeps "our site answers in time" |
| 14 | Still works: no internet at all | PASS | UNIT swKeeps; new "a request cannot be answered without internet", picture 9 |
| 15 | Still works: approve of a pause or renewal | PASS | desk-request-parts, desk-day-fixes, run A |
| 18 | HQ: alerts on, nobody tapped yet: the pop-up comes, and the first tap does not play the old sound | PASS | new "HQ, alerts on, no tap yet", run E |
| 16 | Still works: the bell's "Read the reply" | PASS | r1320-replies-uat, run F |
| 17 | HQ makes a sound only where alerts are on | PASS | new "HQ, alerts on" and "HQ, alerts not turned on"; hq-system-uat, run A |

## Pictures
Read with the skills impeccable and ui-ux-pro-max, on both sizes. The new lines are quiet grey text under the thing they speak about; an error is red at its own box; the main button of each screen did not change.

## Not proven here
- The 6 seconds on a real weak phone line: the test plays it with a clock. After the deploy the owner's phone keeps the page on its first good visit.
