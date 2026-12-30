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
| S10 every member app can read it | workoutOffer.test.ts "never above what the member app can read" reads the app's own file; only the app in this code, older apps by reading (proposal.md) | PASS |
| S11 the server file is not there yet | offers.spec.mjs, "F662 a server without 0234". The refusal is made up by the pretend server, not by the real old server | PASS |
| S12, S13 the member app | Not built: tasks 4.1 and 4.2, for the app version after 0.89.0 | LATER |

Neighbours (still works): supabase/tests/0025_workout_offer.sql green; the older offer tests in offers.spec.mjs (a tap for 3 days, the history line, 10 / 30 / 3 in the boxes, "Ready for reward", the new last day) and the receipt test in workoutOffer.test.ts green; checkin-spot.spec.mjs, done-another-way and reminders green.

Weaker proof, said openly: older member apps (0.80.0 to 0.89.0) were checked by reading the code; the dots of the member's card were tested with 6 of 10 and not with 20 or 60; the join page was tested with 10, 30 and 3. A look at these with 60 belongs to task 4.1 (Mobile).

The live steps and the way back were run on an empty cloud database (run 52671980762, 30 Dec 2026): the look says BEFORE, then AFTER; after the undo an offer of 60 / 90 / 30 that runs keeps its numbers and can be changed and stopped; 0234 runs a second time with no fault.

A fresh verifier read all of this on 30 Dec 2026 (code, tests, 8 pictures, the live sheet): no serious find; no way to give days two times, to the wrong member, or more than typed; the function differs from 0025 in one line. Its 3 paper points are repaired here and in the live sheet. For later: the words about a wrong number could stand at the box itself.
