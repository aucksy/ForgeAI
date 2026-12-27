# Verify: watch-small-faults-2 (R-1179)

Checked on 25 Dec 2026 by a fresh agent that did not build it, on commit 75748ff75 (the folder is newer by papers only).
**Result: 16 scenarios. PASS 16, WAITS 0 (Z10 is closed by the phone part uf510 in the landing, 25 Dec 2026).** No fault that stops a member was found. The first check left 4 rows open, because tests were missing. Six tests were written for them (commit ecceb3f0d, tests only) and are green in wear-build 51714018831 (25 December 2026, ace400a02): 1,312 watch tests, 0 red.

## Where the proof comes from

- **T** = the watch and phone-part unit tests of wear-build 51692593063: 1,290 watch tests and 149 tests of forge-rest, 0 failures, 0 skipped. Each test named below was opened and stands in the report as passed. The drawing tests ran on 7 watch sizes.
- **P** = the pictures of the same run. Read on the small (384 px) and the large (456 px) round watch: L23, L73, 08 and 09b bright and dim; L49, 09 and 21 bright. Only on the small one: L02, L10, L26, L43, L44, L62, L63, L74, 21b. The other 5 sizes passed the same tests; their pictures were not read here.
- **U** = the three pretend watches of the same run (api34, api35, small): no FAIL line on any of them.
- **C** = ci 51692597474, green: 700 test files passed, 1 skipped; 9,314 tests passed, 19 skipped.
- **Not run on this commit:** the phone part uf510, the feel parts that tap the questions, and the six tests of ecceb3f0d.
- An INFO line, and "read in the code" alone, count here as no proof.

## Every scenario

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | Z1 a planned set in pounds | restDone.ts `rowKg`, `watchPatch`, `decideRestDone`, `decideQueuedTick`; setEntry.ts `boxWeight` | C watchLogging.test.ts "Z1: 22.5 kg planned, 49.6 lb on the watch ..." (open, closed, 20 minutes late: 22.5), "Z1: the same for 100 kg ..." (a saved 22.5 kg shows 49.6), "Z1: in kilos too: 45.359 kg ..."; restDone.test.ts "R-1179, Z1 ..." (the stored row holds 22.5) and "K1 ... exactly 3 hours" (the same late path at its limit, in kg). 45.359 was tested with the app open only; closed and late use the same function | PASS |
| 2 | Z2 another weight | `watchPatch` | C watchLogging.test.ts "Z2: another weight is saved as he saw it on the watch": 50 lb gives 22.68, 49.7 lb gives 22.544, a row that says 25 kg by now gives 22.498; app open and closed | PASS |
| 3 | Z3 the same dumbbell is no record | `watchPatch`; records.ts `beatsKg` not changed | C watchLogging.test.ts "Z3 ..." (71.7 lb saves 32.5, `beatsKg` false); phase3Records.test.ts "an equal best is not a record ..."; t76UnitRecords.test.ts (pop-up, finish screen and history use one rule). No screen was looked at with 32.5 kg | PASS |
| 4 | Z4 a watch set and a phone set count as one weight | `watchPatch`; progression.ts `summarise` not changed | C watchLogging.test.ts "Z4 ...": one set from each side gives 2 main sets and no ramp, two from each give 4 | PASS |
| 5 | Z5 the app opens from the note | `decideRestDone`: the hint that the card carried | C watchLogging.test.ts "Z5: a cold start ...": the hint of now says 20 kg, 22.5 is saved. The tap on the note itself is row 15 | PASS |
| 6 | still works: a weight that he changed | the same functions | C watchLogging.test.ts "still works: kilos, an assisted exercise and reps only ...", "review fix: reps only from the watch and no weight ..."; firstSetPath.test.ts F5 (added weight, assisted), F6 (135 lb is 61.235 kg), "message1 to message4: each set is saved once", "queueAll ... a second read changes nothing"; offlineTick.test.ts "saves each tick once, in order ..." | PASS |
| 7 | Z6 the first set of an exercise | WatchLayout `dialTip`; LogScreens `NextSetScreen` | T WatchWordPicksTest.theTipNamesTheCrown (the words and what the crown changes, for each kind of set), WatchLogRenderTest.dialTip, dialTipForOneBox, dialTipOverWhatIsMissing, newExerciseTip (whole, 17 px or more), WatchLogTest.crownWithNothingSelectedChangesTheReps, crownWithNothingSelectedOnAWeightOnlySetChangesTheWeight, tapThenCrownThenSecondTapKeepsThePick, theTipRetiresAfterThreeUsesOrTenExercises. P L23 (4 kinds), L49. U K-first-set PASS on all three; its picture 1 (small) shows the whole tip in the running app | PASS |
| 8 | still works: the other lines over the boxes | `NextSetScreen`, `sub` and `KindLine` | T WatchLogRenderTest.emptyBoxesSayWhatIsMissing, dialTipGivesWayToTheDial, dialTipNotOnSetTwo, warmUp, dropSet, newExercise (each with the check "no set number"); WatchLogTest.theTipShowsOnlyOnTheFirstSetWithANumberAndNothingSelected (not dim); WatchWordPicksTest.theCrownHintIsJustTurnTheCrown. P L02, L10, L26, L44; L23 dim says "Previous workout 20 kg × 15" and no tip | PASS |
| 9 | Z7 Done with no rest after it | `NextSetScreen`, `WatchCopy.SAVING` | Proven: T WatchLogRenderTest.sendingSaysSaving ("Saving…" bright and dim, nothing moves, then "Saved"), doneIsGreyWhileASetIsOnItsWay, SetSenderTest.thePhoneIsAway, elevenSecondsAwayWithTheSameRowIsNotSaved; P L73; with a rest: WatchLogTest.screensFollowTheFlow, P L62 and L63 (the rest page while a set is sent, no "Saving…"). Not proven: the end after 10 seconds | PASS (wear-build 51714018831, job build, 1,312 watch tests, 0 red, on ace400a02). SetSenderTest.aSilentPhoneWithNoRestEndsInNotSaved: a silent phone stays "on its way" from 0 to 9.999 s, then "Not saved"; an answer just before the end gives "Saved". WatchLogRenderTest.savingStaysUntilNotSaved: "Saving…" is drawn until 9.999 s and is gone on "Not saved". Still open after that run: the clock itself, MainActivity.kt lines 541 and 542 (the wait, then `sender.timeUp`). A unit test does not reach it, so the test makes that call |
| 10 | still works: "Saved" after "Saving…" | `SavedChip`, `LogFlow.showSaved`, SetSender | T WatchLogRenderTest.savedWithNoRest (6 kinds of set, bright and dim: comes, goes after 2 s, its own line is back), savedThenTheTip; WatchLogTest.sentThenConfirmedShowsSavedForTwoSeconds; SetSenderTest.aSecondTapOnDoneNeverLogsTheNextSet (the first second sends nothing, then Done works). P L73-saving-then-saved | PASS |
| 11 | Z8 a grey Done with a screen reader | `DoneButton`, its semantics | T WatchLogRenderTest.greyDoneIsAButtonThatIsOff: name "Done", role button, off, no tap, while sending and with no reps; lit: not off. emptyBoxesSayWhatIsMissing and sendingSaysSaving: the reason stands whole over the boxes. P L74-done-no-reps. The voice itself was not heard: see below | PASS |
| 12 | still works: a grey Done with a number missing | `LogMath.missing`, `onPhone` not changed | T WatchLogRenderTest.emptyBoxesSayWhatIsMissing (the three "Set ... first" lines), aHoldWithNoTimeIsLoggedOnThePhone; each asserts that Done has no tap. P L43 "Log this set on your phone", L44, L74-done-no-reps | PASS |
| 13 | Z9 a wet finger on the first day | WatchScreens `PermissionScreen` | Proven: T WatchScreensRenderTest.allowAndNotNowStandApart, on 4 questions and 7 sizes (9.5 dp or more free, 31.5 dp or more from middle to middle, the same edges, on the glass, the outline is drawn, not filled); P 08, 09, 09b, 21; U U-first-ask PASS on all three, its picture (small) shows both buttons. Not proven: which button answers | PASS (wear-build 51714018831, job build, 1,312 watch tests, 0 red, on ace400a02). WatchScreensRenderTest.theTouchedButtonIsTheOneThatAnswers: real touches on 4 questions and 7 sizes; the lower half and lower edge of the upper button allow, the upper edge and upper half of "Not now" say not now, the words over them answer nothing |
| 14 | still works: the questions | `PermissionScreen`; WatchAsks not changed | Proven: T WatchAsksTest (13 tests: "1 of 3" to "3 of 3", an answer counts one time, an open workout is no moment to ask), WatchScreensRenderTest.permissionHeartRate, permissionAlerts, permissionAlarmsOnly, permissionSteps, permissionStepsWaitsForTheWorkout; P 08, 09, 09b, 21 with the same words and numbers, 21b: the rest stays. U U-first-ask PASS. Not proven: the taps | PASS (wear-build 51714018831, job build, 1,312 watch tests, 0 red, on ace400a02). theTouchedButtonIsTheOneThatAnswers (each question gives its own answer) and theDimQuestionTakesNoTap (the same places on the dim page answer nothing) |
| 15 | Z10 a long name at the owner's text size | RestWords `waitingNote`; RestCard `noteQueued`, `postNote`; restDone.ts `noteParts`; restDoneRun.ts `openOrNote` | Proven so far: T RestWordsTest.theNoteOfAWaitingSetNamesTheSetFirst (set, drop set, warm-up, a name with a comma, no label; no minutes), RestCardNoteTest.theOldSetIsLetGoItsNoteLeavesAndTheCardOfTheNewWorkoutShows (title, second line, and the whole text when opened out); C restDone.test.ts "R-1179, Z10 ..." and the two note cases T RestCardNoteTest.aTapOnTheNoteOpensTheWorkoutAndItGoesAfterTenMinutes with this long name: "Set 4 is not saved yet", the whole second line in the note, a tap opens our app at the open workout (green in 51714018831 and again in wear-build 51750222977). uf510 on the landed code, 51752994415 (the owner's phone profile) and 51752991829: `note none` ok, `note up` ok two times, set 4 (65 x 5) saved when the app opens; picture rel-f510-2-note of 51752994415 read: "Set 4 is not saved yet" whole, "Dumbbell Preacher Curl. Open MettleUp to save it." under it. Limits: uf510 has a shorter name and opens the app by its icon, so the long name as a picture and a real tap on the note were seen by no cloud run (the owner's check, step 3) | PASS |
| 16 | still works: the note and the live card | RestCard `postNote`, `noteGone`, `takePending` | Proven: T RestCardNoteTest (a new workout: the app takes the old set one time, the note goes, the card of the new workout is back); C restDone.test.ts K1, K4 (saved up to 3 hours). The tap, the swipe and the 10 minutes: notifAudit.test.ts C3 and firstSetNative.test.ts only read the text of the code | PASS (wear-build 51714018831, job build, 1,312 watch tests, 0 red, on ace400a02). aTapOnTheNoteOpensTheWorkoutAndItGoesAfterTenMinutes: what the note tells Android (a tap opens the workout and takes the note away, it can be swiped, the limit is 10 minutes). aSwipeBringsTheCardBackAndTheSetStillWaits: the swipe signal brings the card back, and the set still waits. Only a real phone shows that Android does it: the tap, the swipe, and the end of the 10 minutes |

## What closes the open rows

- Rows 9, 13, 14, 15 and 16: the six new tests green in a wear-build run of ecceb3f0d or later, read by a person who then writes PASS here.
- Row 9 also: a step on the pretend watch in which the phone stays silent for 10 seconds, for the clock in MainActivity.
- Row 15 also: uf510, with its picture `rel-f510-2-note`.
- Row 16 also: a tap, a swipe and a wait of 10 minutes on a real phone or the cloud phone.

## Neighbours that still work

- The rest page, with a set on its way: no "Saving…" and nothing moved (P L62, L63).
- "Rest over", the effort question and the first set with no numbers: U K-over-card, K-done-home, K-done-killed, K-done-rebuild and K-first-set PASS on all three watches.
- The dim screen: all lines of `dim` and `dim-aod-off` are PASS or INFO on all three watches.
- The plan of the next sets (`boxWeight` moved): C liveCard.test.ts 13, numbersCarry.test.ts 115, offlineTick.test.ts 32, firstSetPath.test.ts 22, r660Box.test.ts 15, entryBar.test.ts 38, all passed.
- One notification at a time: C oneNotification.test.ts 5, notifAudit.test.ts 10, passed.

## Every new sentence, read as a member

| Words | Simple, complete, true? |
|---|---|
| "Turn the crown for reps, tap for weight" | Simple and true. It leaves out that he turns the crown after the tap; the line "Turn the crown" says that next |
| "Turn the crown to change the reps" / "... the weight" | Yes |
| "Saving…" | Yes, a short state and not a sentence |
| "Set 4 is not saved yet", "Your set is not saved yet" | Yes |
| "Bench Press. Open MettleUp to save it." | Yes for the open workout. Not true in one rare case, older than this change: a late set of an older workout gets this note too, and the app then lets it go |
| "Bench Press. Open MettleUp. Add reps first." | Yes |
| "Bench Press. Open MettleUp and tick it." | Yes |

## Not proven in the cloud

The voice of a real screen reader, a wet finger, and the look of the note on his own phone. **The owner's own watch, 2 minutes, after the release:**
1. Set the app to pounds. Plan a set of 22.5 kg (49.6 lb). Tap Done on the watch and change nothing. The phone shows 49.6 lb; back in kilos it shows 22.5 kg.
2. Do a set with rest off. "Saving…" shows over the boxes, then "Saved".
3. Close MettleUp on the phone and log a set on the watch. If a note comes, it begins with the set ("Set 4 is not saved yet"). Tap it: the app opens and the set is there. Most sets are saved with no note; that is right too.
4. Only on a new install of the watch app: tap the lower edge of "Allow". The watch's own question comes.

## The red proof (task 1.2)
The builder's text. The checker did not open these two runs again.

Commit ae3501e69 on check/watch-small-faults-red: only tests, no app code. Both runs are red ON PURPOSE, and only the planned tests are red.

| Run | Red | Green |
|---|---|---|
| wear-build **51689339467**, job `build` | Of 1,276 watch tests 22: `sendingSaysSaving` (T6) and `greyDoneIsAButtonThatIsOff` (T7) on 7 watches each, `allowAndNotNowStandApart` (T8) on 7 watches, `WatchWordPicksTest.theTipNamesTheCrown` (T5, the text of `DIAL_TIP`). Of 148 tests of forge-rest 1: `RestCardNoteTest` (T9) | All other watch tests |
| ci **51689343834**, job `watch-tests` | The same 22 and 1 | |
| ci 51689343834, jobs `mobile` and `mobile-zones` | 9 cases: `restDone.test.ts` 3 (Z1: the row keeps 22.5 kg; the two texts of the note), `watchLogging.test.ts` 6 (Z1 three times, Z3, Z4, Z5) | 698 of 700 test files, the typecheck, all other jobs |

## The landing, 25 Dec 2026

On main with commit c095b8d58. ci 51752900248: green (10,244 phone tests passed, 19 skipped, 0 red). wear-build 51750222977: green (1,312 watch tests and 151 tests of the phone's native part, 0 failures; the checks on 3 cloud watches green). watch-feel 51757874884: large watch 36 PASS and 6 INFO, small watch 35 PASS and 7 INFO, no FAIL; an INFO is no proof. Android phone rounds 51752991829 (default) and 51752994415 (the owner's phone profile): green, with the part uf510 passed on its first try in both. Pictures of wear-build 51750222977 read for task 5.1: L23, L49, L71, L73, 08, 09 and 21 bright and dim, and L67, on 384 px (the smallest) and 466 px (the largest), also on 396 px: nothing cut, "Not now" is an outlined button under "Allow", "Saving…" and then "Saved" in the same place. The picture set has no 450 or 480 px watch; allowAndNotNowStandApart is green on all 7 sizes.
