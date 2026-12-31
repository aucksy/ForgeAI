# Verify: offer-numbers-free (R-1422, F662)

Cloud run 52669312136 (30 Dec 2026, commit 21845a495 on the main code of that morning; the run's own commit 69d7a70e0 is the same code with the try-out workflow file): types; unit tests of the panel 4,981 of 4,981; the browser files of the offer and its neighbours 57 of 57; all 181 database tests, with supabase/tests/0234_offer_numbers_free.sql 30 of 30. NOT live: the file and the panel wait for Aakash's own yes.

| Scenario | Proof | Result |
| --- | --- | --- |
| S1 the offer of the reel | offers.spec.mjs, "F662 the owner types the numbers of the gym": the saved offer holds 20, 60, 10 and the title; picture r1422-form-phone-dark read; 0234 test "1 taken" 20/60/10 | PASS |
| S2 the smallest and the biggest | 0234 test "1 taken" 2/2/1 and 60/90/30; workoutOffer.test.ts "takes the numbers of the gym" | PASS |
| S3 the biggest offer to its end | 0234 test "4 at 59", "4 given", "4 plan line" | PASS |
| S3b given by themselves | 0234 test "5 at 19", "5 by itself", "5 plan"; offers.spec.mjs, "F662 the days given by themselves"; picture r1422-by-itself-given-phone read: "automatic", new last day 26 Nov 2026 = 16 Nov + 10 days, no Give button | PASS |
| S3c one day by location only | 0234 test "5 location waits", "5 one tap" | PASS |
| S4 the plain line | offers.spec.mjs (English and Hinglish); pictures r1422-form-phone-dark and r1422-form-phone-hinglish read | PASS |
| S5 100 in place of 10 | offers.spec.mjs: the box keeps 100, the words, the button is off; picture r1422-slip-phone-dark shows the words and the button | PASS |
| S6 more workouts than days | offers.spec.mjs; 0234 test "2 refused 20/14/3" | PASS |
| S6b a lost or an extra zero | offers.spec.mjs: the question, and "Cancel" starts nothing; workoutOffer.test.ts "asks once" | PASS |
| S6c no false picture | offers.spec.mjs | PASS |
| S7 a call past the panel | 0234 test "2 refused ...", "2 none saved", and the table's own 3 checks | PASS |
| S8 the desk | 0234 test "2 desk": OWNER_ONLY | PASS |
| S9 a running offer | 0234 test "3 keeps" | PASS |
| S10 every member app can read it | workoutOffer.test.ts "never above what the member app can read" holds the panel to 60 / 90 / 30, and apps/mobile/test/shop/offer.test.ts "the biggest offer of the gym panel" gives these to the app's own reader; phone run 52768580963; only the app in this code, older apps by reading (proposal.md) | PASS |
| S11 the server file is not there yet | offers.spec.mjs, "F662 a server without 0234". The refusal is made up by the pretend server, not by the real old server | PASS |
| S12, S13 the member app | Not built: tasks 4.1 and 4.2, for the app version after 0.89.0 | LATER |

Neighbours (still works): supabase/tests/0025_workout_offer.sql green; the older offer tests in offers.spec.mjs (a tap for 3 days, the history line, 10 / 30 / 3 in the boxes, "Ready for reward", the new last day) and the receipt test in workoutOffer.test.ts green; checkin-spot.spec.mjs, done-another-way and reminders green.

The member app on a phone, 30 Dec 2026, 19:55 to 20:15 IST: run 52768580963 on 389ec230c, all 12 parts green, one Android phone (360 wide, text 1.3) with its own small server that holds 0234. The app is version 0.89.0, with no change for F662. Seven pictures read, each number held against the server:

| Offer | Card before | Join page | After the join | After one workout on a day with a visit | Server |
| --- | --- | --- | --- | --- | --- |
| 20 workouts, 60 days, 10 extra days | "Train 20 times in 60 days, get 10 extra days" | "Join: 20 workouts, 10 extra days", 20 / 60 / 10 in the text | "0 of 20 workouts", 20 dots, "Until 27 Feb 2027" | "1 of 20 workouts", one full dot | 0, then 1 |
| 60 workouts, 90 days, 30 extra days | "Train 60 times in 90 days, get 30 extra days" | "Join: 60 workouts, 30 extra days", 60 / 90 / 30 in the text | "1 of 60 workouts", 60 dots in 4 rows, "Until 29 Mar 2027" | the workout of that day counts at once | 1 |

The first run of this test (52747964657) was red from the test itself: it looked in the part "Shop" of the Gym tab (TF-615).

Weaker proof, said openly: the older member apps (0.80.0 to 0.88.x) were checked by reading the code; the iPhone app has the same code for this card and was not looked at with these numbers; "all workouts done" was not reached on a phone.

The live steps and the way back were run on an empty cloud database (run 52671980762, 30 Dec 2026): the look says BEFORE, then AFTER; after the undo an offer of 60 / 90 / 30 that runs keeps its numbers and can be changed and stopped; 0234 runs a second time with no fault.

A fresh verifier read all of this on 30 Dec 2026 (code, tests, 8 pictures, the live sheet): no serious find; no way to give days two times, to the wrong member, or more than typed; the function differs from 0025 in one line. Its 3 paper points are repaired here and in the live sheet. For later: the words about a wrong number could stand at the box itself.

Before the landing (31 Dec 2026): two whole runs were red because of the pretend gym server of the browser tests, not because of this change (52810081702 and 52822100047, TF-622). After the repair: the small run 52828636986, 224 of 224 browser tests in 32 files; the quick check 52832571569; the whole big check 52833889389 on commit 49eaf5b4e, all green: all browser tests, unit tests, database tests, watch tests. The same commit then landed. Desk and phone together: 52810678930 (before the repair of the tests), green.

## Checked for the version that goes live (3036a9bb2), 31 Dec 2026

The whole run 52862353065 on exactly this commit is green: 1,333 browser tests (1 skipped, 0 that needed a second try), 5,074 unit tests of the panel, 12,386 unit tests of the app, all database tests (0234: 30 of 30). The builder went through each scenario again and looked for the line of a test that would be red without it. This was not a fresh reader; the fresh reader of 30 Dec stands above.

| Scenario | Proof on 3036a9bb2 | Result |
| --- | --- | --- |
| S1, S4, S5, S6, S6b, S6c | offers.spec.mjs, the owner types 20 / 60 / 10 (also 100, 20 / 14 and 60 / 90 / 30, English and Hinglish) | PASS |
| S2, S3, S7, S8, S9 | the database test 0234: 1 taken, 2 refused, 2 none saved, 2 desk, 3 keeps, 4 at 59, 4 given, 4 plan line | PASS |
| S3b | offers.spec.mjs, the days given by themselves; 0234: 5 at 19, 5 by itself, 5 plan | PASS |
| S3c | 0234: 5 location waits, 5 one tap | PASS |
| S10 | the app's own reader is tested with the biggest and the smallest offer (offer.test.ts). The two files that read and word the offer are the same, byte for byte, in the app versions 0.80.0 to 0.87.0, in 0.89.0 and in this commit. So this green test holds for them too. This is stronger than the reading of 30 Dec | PASS |
| S11 | offers.spec.mjs, a server without 0234. The refusal is made up by the pretend server | PASS |
| today 10 extra days are refused | this says how it works before the live step; it ends with 0234 | not a check of the new version |
| the 11 lines "still works" | offers.spec.mjs (a tap for 3 days, one time only, the history line, the new last day, 10 / 30 / 3 in the boxes, the list of who is ready); the database test 0025 ("6 again", "8 twice"); the receipt test in workoutOffer.test.ts; the dots in offer.test.ts; the join page in the phone run 52768580963 | PASS |
| S12, S13 | not built. They belong to the member app after 0.89.0 (tasks 4.1 and 4.2). The panel cannot send a number that the app does not know: it stops at 60 / 90 / 30 | OPEN |

Pictures of this run, looked at (8: 7 on a phone, 1 on a computer): the form with 20 / 60 / 10 in dark, light and Hinglish, the form with 60 / 90 / 30, the slip with its words and the button off, "Ready for reward" with "Give 10 days", and the days given by themselves. The numbers agree: 16 Nov + 10 days = 26 Nov 2026. No fault seen.

Not looked at: the iPhone app with these numbers, and the live server.

The version with the repaired Today page (a4673efc6, whole run 52874849665, green: 1,347 browser tests, 5,078 unit tests of the panel, the database tests) changes nothing of this. If that version goes live, this proof holds for it too.
