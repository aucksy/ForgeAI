# Verify: setup-step-location (R-1424, F664)

Cloud run 52672430725 (30 Dec 2026, commit 789e118f4; the run's own commit 5c2a29078 is the same code with the try-out workflow file): types and build; all unit tests of the panel; the browser files of the step and its neighbours 49 of 49; all database tests, with 0235 11 of 11 and 0234 30 of 30.

| Scenario | Proof | Result |
| --- | --- | --- |
| S1 a new gym | setup-location-uat.spec.mjs, "the step stands before the poster"; pictures 1-list (phone, computer) read: step 8 of 10, right before "Print the check-in poster" | PASS |
| S2 the owner saves the spot from the step | same test; pictures 5-saved and 6-list-ticked read: the tick, "Saved on 17 Oct 2026", the ring in the menu goes from 0/10 to 1/10 | PASS |
| S3 the spot was saved before, or is turned off | getStarted.test.ts, spotStep.test.ts | PASS |
| S4 the owner had finished the list | getStarted.test.ts | PASS |
| S5, S6c more than one branch | setup-location-uat.spec.mjs, "a second branch"; picture 10-branches read | PASS |
| S6, S6b no calls on the server, or no answer | same test; getStarted.test.ts | PASS |
| S6d the other device | same test, "another device" | PASS |
| S7 no jump at the second visit | spotStep.test.ts, setup-location-uat.spec.mjs | PASS |
| S8, S9 skip, and a later yes | setup-location-uat.spec.mjs, "Skip this step" on phone and computer; pictures 7-skipped and 8-list-skipped read; 0235 test | PASS |
| S10 a server without 0235 | setup-location-uat.spec.mjs, "a server that cannot keep the skip" | PASS |
| S11 the desk | 0235 test: OWNER_ONLY | PASS |
| S12 before the tap | pictures 2-page (phone, computer) read: the two buttons stand above the folded text; the line about the check-in button stands above the buttons | PASS |
| S13 how it works | picture 4-how-it-works read | PASS |
| S14 the page cannot load | picture 9-not-loaded read: "Try again" | PASS |

Neighbours (still works): getstarted, r1000-setup-ticks-uat, r526-uat, r561-uat, checkin-spot, offers, demo, whatsnew and online browser files green in the same run.

Pictures judged with the skills impeccable and ui-ux-pro-max (rules read earlier the same week): order, spacing and tap sizes are good. One repair after the pictures: "The newest member app then has no check-in button" had a "then" that points at nothing; it is now "When this is on, the newest member app has no check-in button". The second cloud run (52678583714) shows it, in English and in Hinglish.

Not proven here: a real owner's phone that gives its location (the browser gives a made-up one), and the live server.

Second cloud run 52678583714 (30 Dec 2026, commit 3cb2ab16c, joined with R-1422): unit tests 4,998 of 4,998; browser 49 of 49; 0234 30 of 30; 0235 11 of 11. One database test of another change was red: the speed test in 0230 had a limit in seconds and the cloud machine was slow (TF-610). It is repaired in 39e6af68d; the run after the join with version 0.89.0 has to show it green.

Cloud run 52680515430 (30 Dec 2026, an empty database): the look, file 0235, the way back and file 0235 again all worked. After the way back the other ticks of the setup list stayed.

Third cloud run 52812937783 (30 Dec 2026, commit f9118ba41, joined with main and the free offer numbers): unit tests of the panel 4,998 of 4,998; browser 49 of 49; all database tests green, with 0230 340 checks, 0234 30 of 30 and 0235 11 of 11. The speed test of 0230 (TF-610) is green now. New pictures read after the three repairs: phone 2-page, 3-page-below and 5-saved, computer 2-page. The app line stands once, "Not at your gym now?" stands in the card, "Skip this step" stands on the left line.

Seen and left: on a phone, in the saved state with "How it works" open, the round corner button can stand over a word in the middle of the page. The page scrolls, so the word can be read (known result of R-1410).

## Checked for the version that goes live (3036a9bb2), 31 Dec 2026

The whole run 52862353065 on exactly this commit is green: 1,333 browser tests (1 skipped, 0 that needed a second try), 5,074 unit tests of the panel, all database tests (0235: 11 of 11). The builder went through each scenario again and looked for the line of a test that would be red without it. This was not a fresh reader.

| Scenario | Proof on 3036a9bb2 | Result |
| --- | --- | --- |
| S1, S2, S7, S12, S13 | setup-location-uat.spec.mjs, the step stands before the poster (phone and computer); getStarted.test.ts, spotStep.test.ts | PASS |
| S3, S4 | getStarted.test.ts | PASS |
| S5, S6, S6b, S6c, S6d, S14 | setup-location-uat.spec.mjs, the two tests of other states; getStarted.test.ts, spotStep.test.ts | PASS |
| S8, S9, S10 | setup-location-uat.spec.mjs, "Skip this step" (phone and computer) and a server that cannot keep the skip; setupState.test.ts; the database test 0235 | PASS |
| S11 | the database test 0235: OWNER_ONLY for the desk and for another gym | PASS |
| the 6 lines "still works" | getstarted.spec.mjs, r1000-setup-ticks-uat, r526-uat (the ring), checkin-spot.spec.mjs (Settings; "Desk and QR poster" when the gym has no location), r561-uat | PASS |

Pictures of this run, looked at (19: 11 on a phone, 8 on a computer): the list, the page before the tap, "How it works", saved, ticked, skipped, Hinglish, a gym with branches, and "We could not load this" with "Try again". The count goes from 0 of 10 to 1 of 10. The round corner button can stand over a word on a phone; the page scrolls (known result of R-1410). No new fault seen.

Not proven here: a real owner's phone that gives its location, and the live server.

The version with the repaired Today page (a4673efc6, whole run 52874849665, green: 1,347 browser tests, 5,078 unit tests of the panel, the database tests) changes nothing of this. If that version goes live, this proof holds for it too.

## The step waits for the app (addition of 31 Dec 2026, commit 82da8c2de)

**The new tests are red on the old code** (cloud run 52939029140, the sources of 5cb2ec7cd with the tests of 82da8c2de): switches.test.mjs 5 red, pageChat.test.mjs 1, newAppOut.test.mjs 1, spotStep.test.ts 5, gymPagesOpen.test.ts 3, whatsNew.test.ts 2, and the database test 0231 with "7limit no start". The browser test: run 52944795156, 2 red (phone and computer), 6 green. The first run ended red itself, because my try-out checked the types of the old code too (TF-638); its results count.

**They are green on the new code:** quick check 52930882450; the whole run 52931983362 on exactly 82da8c2de: 1,349 browser tests (1 skipped, 0 that needed a second try), all unit tests, all database tests (0231 117 checks, 0230 340, 0234 30, 0235 11).

| Scenario | Proof | Result |
| --- | --- | --- |
| S15 the app is not out | setup-location-uat.spec.mjs, "before the new member app is out" (phone and computer); spotStep.test.ts; switches.test.mjs (the 2 help articles); whatsNew.test.ts (7 lines); pictures 12-before-the-app read: 9 steps, "0 of 9 done", the ring in the menu says 0/9 | PASS |
| S16 the app comes out while the panel is live | same browser test and spotStep.test.ts; pictures 13-after-the-signal read: 10 steps, the step is number 8, right before the poster | PASS |
| S16b the signal comes on another page | spotStep.test.ts, two tests (the browser test does not turn the signal on while another page is open) | PASS |
| S16c a new gift limit is no signal | the database test 0231, "7limit no start" | PASS |
| S17 the spot was saved before the app is out | spotStep.test.ts. Also green on the old code: it holds what was right before | PASS |
| S18 one bad answer later | spotStep.test.ts. This test is also green on the old code: it holds what was right before | PASS |
| S19 the answer of the gym comes first | spotStep.test.ts | PASS |

Not proven here: the real tap "Start the offer" on the live HQ, and the 10 to 85 minutes after it.

**The landed commit 8e3d0940f** (82da8c2de joined with main 186041d6d; no file of both sides): quick check 52948440477 green; whole run 52949863751 green (1,349 browser tests, 1 skipped, 0 that needed a second try, all unit and database tests); desk and phone 52950437634 green (17:05, all 7 journeys, 51 steps).

**Read by a fresh checker** (31 Dec 2026, high effort, did not build it): S15, S16, S16b, S16c, S17, S18 and S19 PASS, each with the assertion of its test and the line of the code; 25 pictures of the landed run read, every number fits its label; no text of tonight says that check-in by location is ready or that the free Plus offer runs. No serious find. Seen and left: on Today "2 people to call today" stands on the same page as "Enquiries to call 4" (the 2 leaves out the requests); the round corner button can stand over a "Message" button until the page scrolls (R-1410).
