# Verify: join-one-journey (R-1148: groups B, C and D; group A is card R-1131)

Written 25 Dec 2026, evening, by a fresh helper from the runs, the tests and the picture review.

Runs (each one read on 25 Dec 2026: ended, and with the result named here):
- **CI** = 51689967952 on e41d90831, green. Its job "mobile" ran 731 test files, 10,005 tests passed, 19 skipped. The run of the landing commit b1ac9876a (51745717568, green) took over these results and did not run the app's tests again.
- **Android** = 51690471644 (default phone, green at attempt 2; attempt 1 was red in one group) and 51690474456 (owner's phone settings, green), both on e41d90831, the whole phone set.
- **iPhone**, all green, on 2d68d3cf2 (the same app code as e41d90831): 51640519688 (find the gym), 51640526019 (answers of the desk).

The answers of the desk, of Play and "no gym has this number" are made up by the test build. Group D is only in part in this build: tasks 8.1 to 8.3 are in, tasks 7.1 to 7.4 are not. The card stays open.

How to read it. "Test" = a test with a fitting title in a file that is green in CI; the title was matched and the file's result was read, not each test body. Pictures were read by the picture review of 25 Dec 2026, not again by the writer of this file. OPEN = no full proof was found. iPhone and Android share this code; where only one phone has a picture, the other one has the test.

**Split, 25 Dec 2026, about 20:32 IST.** Tasks 7.1 to 7.4 (welcome back) are not built. "still works: Welcome back for a real account" goes with them as their neighbour. "reset or erased on the welcome, came by the QR" goes too: its erase part has a test (joinReferrerStep) and a phone flow (uat-join-start-play), its reset part is not built. The 23 open scenarios of these parts are now in card R-1291, word for word. Nobody proved them. This list holds only the scenarios of code that is on main.

Count: 80 PASS, 8 OPEN (26 Dec 2026).

## join-start

| Scenario | Proof | Result |
|---|---|---|
| still works: join on the welcome | iPhone: picture ios-42, the Workout tab with "membership is verified". Android: picture rel-r1023-a-5-workout-verified of runs 51804348408 and 51804350916, both phones: "Your QA Test Gym membership is verified." | PASS |
| still works: a found gym joins without a second WhatsApp | Test: keptProof, group B3: "one tap joins and links, one time" | PASS |
| still works: find my gym from the Gym tab | Pictures rel-r1131g-1 (Android, both phones) and ios-r1131g-1 (51640519688). Test: r1060GymDoor. | PASS |
| still works: scan the QR again | Test: inviteLanding, "a card that was open before the scan moves nothing" and "nothing waits: in keeps Check in now" iPhone picture ios-43. | PASS |
| still works: a waiting check-in link | Test: inviteLanding, "still works: a waiting check-in code stays" | PASS |
| still works: other ways on the join form | No run or test for this scenario was found. | OPEN |
| still works: a waiting request | Test: gymFirstApi.desk, "still waiting: the not-yet line"; deskAskCard, "ONE card" Pictures r1131c-21 to -25 on both phones. | PASS |
| still works: every way out of the welcome opens the Workout tab | Test: g27SkipForNow; r1060GymDoor, "Start training lands on the Workout tab, with or without a gym" | PASS |
| a gym link, then an account that has a profile and no gym (S05) | Card R-1131. Flow uat-join-start-play (part u1131) in both Android runs; iPhone picture ios-r1131-7. | PASS |
| "Not your gym?" after a gym link | No run or test for this scenario was found. | OPEN |
| "Verify later", then a late answer of Play | Card R-1131. Test: joinReferrerStep, "she said Verify later: a late answer opens nothing" | PASS |
| a join, a leave or an erase while Play is asked | Card R-1131. Test: joinReferrerStep, "she joined, left or erased while Play was asked: its late answer brings no gym" | PASS |
| still works: a link of the member's own gym | No run or test for this scenario was found. | OPEN |
| opened from the home screen, Play is slow (his case F483) | Card R-1131. Pictures rel-r1131-1 to -4 (Android, both phones). Test: joinReferrerStep, "his case: an answer after 6 s is kept". The answer of Play is made up by the test build. | PASS |
| Play fails at the first start | Card R-1131. Test: joinReferrerStep, error, unavailable, timeout and an empty answer are not marked | PASS |
| Play answers after the setup started | Card R-1131. Test: joinReferrerStep, "the welcome keeps the setup questions: a late code never opens over them" | PASS |
| Play answers on a later day | Card R-1131. Test: joinReferrerStep, "set up, no gym, a fresh tap: the join opens" and "the Play code waits and opens when the workout ends" | PASS |
| Play answers during a join | Card R-1131. Test: joinReferrerStep, "a join waits for WhatsApp: only the Gym tab card, no second join screen" | PASS |
| Play does not say when the link was tapped | Card R-1131. Test: joinReferrerStep, "no tap time on a new install is kept, as unknown" and the cases of the place | PASS |
| updated from 0.86, set up with no gym | Card R-1131. Test: joinReferrerStep, "the old mark, no gym: card only" and "no account and the old mark: nothing opens" | PASS |
| a phone backup put the old mark back | Card R-1131. Test: joinReferrerStep, "a mark from a phone backup: asked again" and "in another gym: the switch screen only for a fresh tap" | PASS |
| still works: a stale gym link is ignored | Card R-1131. Test: joinReferrerStep, "F358: an old tap is read once and never kept" | PASS |
| after a join, Leave gym or erase | Card R-1131. Test: joinReferrerStep, "exactly 3 callers: every join, Leave gym, the erase in Settings" | PASS |
| update from an older version | Card R-1131. Test: joinReferrerStep, "written on this install: Play is asked one more time" and "the old mark, no gym: card only" | PASS |
| the code cannot be saved | Card R-1131. Test: joinReferrerStep, "a refused save is not marked, so the next start asks again" | PASS |
| Apple sign-in, the account has a profile with no gym (his case F481) | Card R-1131. Test: findGymAsk, the same title: the page opens on top of the app | PASS |
| Apple sign-in, new account | Card R-1131. Test: findGymAsk, "the page opens after Start training" | PASS |
| the phone closes the app on Find your gym | Card R-1131. Test: findGymAsk, "it opens at the next starts, for 7 days" | PASS |
| skip | Card R-1131. Test: findGymAsk, "skip, Back, swipe back, scan then Verify later: never opens by itself again" | PASS |
| verify later on the join screen | Card R-1131. Test: findGymAsk, the same title | PASS |
| no account | Card R-1131. Test: findGymAsk, "no account: the page does not open by itself" | PASS |
| Android | Card R-1131. Test: findGymAsk, "Android: the app opens as now" | PASS |
| number on no list, scan the QR (his case F482) | Pictures rel-r1131g-1 to 3 (Android, both phones) and ios-r1131g-1 to 3 (51640519688). | PASS |
| the join runs with a kept number | Test: verifyShows, "Verifying your number… with a spinner" and "never an empty page" | PASS |
| "Switch to {gym}" with a kept number | Test: keptProof, "a switch to another gym: her number is in the box, and no second WhatsApp" Words: verifyShows. | PASS |
| number on no list, type the code | Pictures rel-r1131g-7 to 10 (Android, both phones) and ios-r1131g-7 to 10 (51640519688). On Android with the owner's settings and on iPhone the keyboard covers part of this page in picture 8 (gate G5 in the card). | PASS |
| number on no list, the member has a gym | Pictures rel-r1131g-6 (Android, both phones) and ios-r1131g-6 (51640519688). | PASS |
| another number on the join screen | Test: keptProof, "another number: WhatsApp verifies the new number" | PASS |
| the proof is older than 15 minutes | Test: keptProof, "16 minutes later: WhatsApp again, with no error" | PASS |
| "Become a member" long after the verify | Test: keptProof, "14 minutes old at the join, Become a member 6 minutes later asks to verify again" | PASS |
| another person on the same phone | Test: keptProof, "an erase drops both proofs", "a sign-out drops both proofs", "B signs in: the box is empty" | PASS |
| the gym does not use MettleUp | Pictures rel-r1131g-1 (Android, both phones) and ios-r1131g-1 (51640519688). Test: r1060GymDoor. | PASS |
| a found gym refuses the link | Test: keptProof, "the gym refuses the link: the newest cards, never silence" | PASS |
| joined, number not on the list, later | Pictures rel-r1131g-5 (Android, both phones) and ios-r1131g-5 (51640519688). | PASS |
| under 18 | Tests cover the desk card and the ask (gymFirstApi.desk, deskAskCard). No test of the stopped join itself was matched. | OPEN |
| too many people on the gym's Wi-Fi (F465) | Test: findGym, "F465: a busy network has its own words" No picture. The web page: its own test (phoneInbound), not read again. | PASS |
| still works: other refusals keep their words | Test: findGym, "F465 negative" | PASS |
| still works: the owner's limit is unchanged | deploy/panel/phoneInbound.test.mjs, "F465 still works: owner PIN reset and gym sign-up keep 10 an hour per address" (CI 51804265253) | PASS |
| closed in WhatsApp, app already set up | Card R-1131. Test: heldAppResume, the same title Flow uat-join-start-killed (part u1131). | PASS |
| closed, and the message was never sent | Card R-1131. Test: heldAppResume, the same title | PASS |
| a switch was held | Card R-1131. Test: heldAppResume, "she stays in the old gym, nothing changed" | PASS |
| a member joins from the Gym tab | The desk side belongs to another plan. No proof was read here. | OPEN |
| the member asks the desk at once | supabase/tests/0189_one_alert_for_a_new_person.sql, check 4ask, "RESULT PASS (61 checks)" (CI 51804265253) | PASS |
| the old proof is refused | scripts/ci/test_flow_fault_lint.py, "test_the_old_proofs_of_s06_are_refused_by_name" and "test_the_old_proof_of_s02_is_refused_by_name" (CI 51804265253) | PASS |
| still works: today's flows pass the lint | CI 51804265253, job check: "phone-test fault lint: 0 findings"; also "test_the_real_table_passes" | PASS |
| the account cannot be read | Test: accountWait, 13 cases; accountStuck, 4 cases No picture. | PASS |
| iPhone number pad | iPhone picture ios-r1131g-1a in 51640519688: the "Done" bar is there (it was missing in 51547634224 and was repaired in b698e1532). Seen on Find my gym only. Test: numberPadDone. | PASS |
| skip for now after a join on the welcome | Test: g27SkipForNow, "Skip for now shows no wrong note" | PASS |

## join-answers

| Scenario | Proof | Result |
|---|---|---|
| still works: a waiting request | Test: gymFirstApi.desk, "still waiting: the not-yet line"; deskAskCard, "ONE card" Pictures r1131c-21 to -25 on both phones. | PASS |
| the gym removed the join (owner's case F475) | Pictures rel-r1131c-04 (Android, both phones) and ios-r1131c-04 (51640526019). Test: gymApi. | PASS |
| join again on the welcome | Picture r1131c-05, read on 401cd4f75 (batch table). Test: gymFirstApi.desk. | PASS |
| join again in the app | Test: gymFirstApi.desk, "in the app: nothing is held any more, and the page of that gym opens" | PASS |
| join again after a reset, the old sign-in has ended | Tests cover the phone side (gymFirstApi.desk, deadAccount). A real reset on the server was not walked. | OPEN |
| a late answer of the old gym | Test: gymFirstApi.desk, "a late answer of the old gym never removes the new gym" | PASS |
| still works: other gym errors | Test: gymApi, "still works: other gym screens keep their words" | PASS |
| skip after the join was removed | Pictures rel-r1131c-07 and 08 (Android, both phones) and ios-r1131c-07 and 08 (51640526019). No second message; the repair is 0049d8b76. | PASS |
| another reader noticed first | Test: gymFirstApi.desk, "another reader noticed first: never silent" | PASS |
| the join is gone when the member asks the desk | Pictures rel-r1131c-06 (Android, both phones) and ios-r1131c-06 (51640526019). | PASS |
| the gym server gives an error | Pictures rel-r1131c-01 and 13 (Android, both phones) and ios-r1131c-01 and 13 (51640526019). Test: gymApi, also "statement timeout". | PASS |
| no internet | Pictures rel-r1131c-02 and 14 (Android, both phones) and ios-r1131c-02 and 14 (51640526019). | PASS |
| Gym tab card | Test: deskAskCard, 3 cases with F475; deskAskFront, "the Gym tab card" Pictures r1131c-21 to -25. | PASS |
| still works: join form sent | Test: comeBack, "still works: the join page come-back (Request sent)" | PASS |
| still works: under 18 verifies again | Test: gymFirstApi.desk, "under 18: linked goes in; not added verifies again; each failed read says its reason" | PASS |
| still works: workouts stay when a gym lets go | slowGymStop, "every workout stays, with its sets and the routine of the gym; only the label of the plan changes", and its negative (test on build/night-apps-3, green in cloud run 51834730081; the code it tests is the same in bafd26af6 (fresh checker, 26 Dec 2026)) | PASS |
| desk adds the member, app open on the invite page (owner's case F477) | Pictures rel-r1131c-17 (Android, both phones) and ios-r1131c-17 (51640526019). Test: inviteLanding. The answer of the desk is made up by the test build. | PASS |
| app closed while the request waits, the desk added the member | Pictures rel-r1131c-26 (Android, both phones) and ios-r1131c-26 (51640526019). Test: inviteLanding, "the verified end". | PASS |
| app closed while the request waits, the desk has not answered | Test: inviteLanding, "the desk has not answered: the Gym tab with its waiting card" | PASS |
| app closed, join removed meanwhile | Test: inviteLanding, "the gym removed the join meanwhile: a fresh join of that gym" | PASS |
| app closed, no internet | Test: inviteLanding, "no internet, no answer: the page as it was" | PASS |
| the gym removed the join and the member scans the QR | Test: inviteLanding, "one read behind it, and only gone makes it a fresh join" | PASS |
| an old link does not come back | Test: inviteLanding, "a finished join drops its saved code, also when the code is only in storage" | PASS |
| switch from another gym | No case with two gyms and a later answer of the new desk was matched. | OPEN |
| still works: scan the QR again | Test: inviteLanding, "a card that was open before the scan moves nothing" and "nothing waits: in keeps Check in now" iPhone picture ios-43. | PASS |
| still works: verify from the Gym tab | Test: inviteLanding, the same title | PASS |
| still works: a waiting check-in link | Test: inviteLanding, "still works: a waiting check-in code stays" | PASS |
| still works: note tap | Test: deskNoteTap, "a desk_added tap lands on the Workout tab with the verified card" | PASS |
| iPhone | Test: restoreGate, "iPhone, or a build that cannot sign in: open without touching the mark" | PASS |
| still works: other ways on the join form | No run or test for this scenario was found. | OPEN |
