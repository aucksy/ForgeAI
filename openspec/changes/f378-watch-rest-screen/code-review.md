# Code review: f378-watch-rest-screen (R-1173) and watch-weight-reps-always (R-873)

Fresh reviewer, 23 Dec 2026. Commit read: 1169dd31a, against 9f7754a03. By reading only: nothing was built or run.
Short paths: `WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear, `WEARTEST` = the same under src/test.

## SERIOUS FINDS

None. I found no way in this change to lose a set, save it two times, save it with another set's numbers, or save it for the
wrong exercise. I found no way for the step count to leave the watch, and no crash.

## Finds

| # | How bad | Where | The concrete case | Proposed fix |
|---|---|---|---|---|
| 1 | P3 (test gap) | WEAR/MainActivity.kt:847 | The tests call `LogFlow.movedOn` and `LogFlow.named` themselves (SetSenderTest 324-355, WatchLogTest `newAt`). Nothing tests that the app calls them. Delete line 847: "Not saved" stays for ever again, "New exercise" never shows, and all tests I read stay green. | Drive it on the cloud watch: Bench 3 of 3, then Incline 1 of 3, and look for "New exercise". At the least, a source test for this line, as StepsPrivateTest does for others. |
| 2 | P4 | WEAR/WatchLog.kt:537-541 | "Not saved" shows because the phone was out of reach. On the phone he does not tick that set, but adds a warm-up before it, or deletes or moves the exercise. The phone names another row, so "Not saved" goes by itself, although the set is still open. The code takes "another row" as "he logged it". The set is still unticked on the phone, and he is at the phone. | Accept and write it under "Known limits" in design.md. The watch cannot tell the two cases apart without a new field from the phone. |
| 3 | P4 | WEAR/WatchLog.kt:539; MainActivity.kt:694, 844 | The screen is rebuilt while "Not saved" shows (`keptLogUi`), and the phone names the next set in that same moment. The new screen has no earlier item (`lastSnap` is null), so `movedOn` does nothing. "Not saved" stays until he taps OK or the next row change. | Compare with the key of the set that was not saved, not with the item before. `LogUi.rowKey` holds it after `notSaved` when the set had boxes. |
| 4 | P4 (spec) | specs/watch-rest-screen/spec.md, "Tap with the phone away"; WEAR/WatchLayout.kt (`!phoneConnected`) | He taps the orange line with the phone out of reach, and the watch knows that it is away. The spec says "opens the next set at once". The app shows "Phone not connected". The other design (section 2, known limits) says the same as the app. The behaviour is the old one. | Correct the scenario: "the rest ends; the watch shows the next set, or 'Phone not connected' when it knows that the phone is away". |
| 5 | P4 | WEAR/StepCount.kt `onRegistrationFailed` | Health Services refuses the registration one time. `wanted` stays true, so `start()` does nothing until the screen goes away and comes back. The right side stays empty and the heart rate stays left. The rest works. | Accept, or try one more time at the next rest. |
| 6 | P4 (words) | apps/mobile/src/lib/whatsNew.ts, 0.87.0, line 1 | "On your watch, the rest screen shows your heart rate and the steps of your day." This is not true for a member who refused one, or whose watch cannot count steps. Line 2 tells him to tap Allow, but that watch never asks. | "On your watch, the rest screen can show your heart rate and the steps of your day." |
| 7 | P4 (comment) | WEAR/WatchLayout.kt:393 | The comment of `restNext` says "the screen then keeps SetCard.next". The rest screen now uses `restLine`. | Correct the comment. |

## A. Will the Kotlin compile?

I expect yes. I found no fault, but only the cloud build proves it.
- Gone names: `git grep` finds no use of `exDone`, `doneExercise`, `doneSets`, `LogFlow.go`, `onGo`, `NEXT_EXERCISE`, `setsDone`, `RoundButton`,
  `EXERCISE_DONE`, `ExerciseDoneScreen`, `SWIPE_PX` or the arrow paths. `setIndex` and `setCount` are left only on `SetCard`, where they belong.
- `HeldSet` is built in two places (WatchLog.kt:442, WatchLogRenderTest.kt:319). Both use the new names. Every `LogFlow.sent` call has three arguments.
- Imports: `detectHorizontalDragGestures` is gone together with its only use. The new ones for the tap area are there.
- Clashes: `fillIcon` is now internal, and there is only one. The test helpers `named`, `newAt`, `after` and `screenNow` do not clash.
- `future.addListener` in StepCount.kt is the form that HeartRate.kt uses already.

## B. Lost, double or wrong sets

- **Second tap on Done:** while the set is on its way the phase stops it (SetSender.kt:43). After "Saved" the 1-second rule stops it (line 45). There is no gap between the two: the phase leaves SENDING in the same step that sets `savedAt`.
- **Late answer after "Not saved":** with no answer in time the key stays, `movedOn` does nothing, and the screen says "Saved". Right.
- **Workout closed, new one opened, during "Not saved":** the closed item dismisses it. If the closed item was never seen, the new row key does it. This needs keys that differ between workouts. The phone makes them with `makeKey()`; I did not read that function.
- **The same during the effort question:** `sameWorkout` stops the send, as before this change. The set is then not sent, and the member is not told. That is old behaviour.
- **Clock moved back:** the difference is below 0, so Done works at once. The orange line also takes a tap again.
- **Same row again:** `movedOn` changes nothing. `named` changes nothing.
- **No rest after the final set:** Done is grey until the phone answers, then sleeps 1 second. Right.
- **Superset:** only B1 says "New exercise". The numbers belong to the row key, so they do not mix.
- **Old phone app:** with no start time (0), the closed item still clears the list of exercises. If that item is missed, the first exercise of the next workout can say "New exercise". Only the words are wrong.

## C. Stuck, or a tap he does not expect

- **Rest screen:** a bright rest always gets a line, after 3 seconds at most, and the line takes a tap about 1 to 2 seconds after it first shows. The screen draws once a second, so the exact moment varies.
- **Tap area:** y 238 to 304. It starts 1 px under -15 / +15 and ends where the numbers start. The two number boxes take their own taps. Dim: no tap area, and the first touch only wakes.
- **Two fast taps on the line:** the second one lands on the weight or reps box of the next set and only selects it. Done starts at 304. Harmless.
- **"Rest over":** leaves after 5 seconds. On a dim screen it can stay up to a minute (known limit in the design).
- **"Not saved":** OK always works. See finds 2 and 3.
- **Steps question:** "Not now" and any system answer close it for good. A back swipe leaves the app without an answer, so it comes again at a later start.
- **Touches around the question:** new touches are dropped for 500 ms when it comes and when it goes.

## D. Steps

- **One time, at a calm moment:** yes. It needs no open workout, no lock, 3 seconds in front (15 after the phone's link) and a clear "I can count" from the watch. `ScreenSelector` also blocks it in a workout.
- **"No":** the steps have no place, the heart rate stands in the middle, and the rest is as before.
- **Taken away later:** read again at each start. The number is cleared, and nothing asks again, because an earlier "allowed" also stores the answer.
- **Midnight:** the old number goes at the next draw (1 second bright, up to 1 minute dim).
- **No sensor:** no question and no place. **No answer from the step service:** no question. If steps were allowed before, the right side stays empty.
- **Memory only:** yes. The number is in `MainActivity` state and in the drawing code. I found it in no preference, message, diary or log line. The privacy notice is right on this.

## E. Do the tests prove what they say?

Most do. Many do not compile on the old code, so I judged by what they check.

Tests that would stay green with the old behaviour:
- SetSenderTest `aRaisedWeightCanBeTurnedBack`: it starts at the Incline set, with no final set before it.
- SetSenderTest `aLateAnswerStillSaysSaved` and WatchLogTest `notSavedForgetsTheSetAndOkEndsIt`: they guard old behaviour, as they should.
- SetSenderTest `aSecondTapOnDoneNeverLogsTheNextSet`: the first half only (the tap while the set is on its way). The second half is new.
- RestTapTest `theEffortScreenKeepsItsSkip`, WatchLogRenderTest `dropSet`: they guard old behaviour.

Tests that read the source as text, so they prove that the line is there, not that it works: StepsPrivateTest
`noTouchCountsWhenTheQuestionComesAndWhenItGoes`, `backInFrontThePermissionItselfCounts`, `onlyAStopClearsTheListener`, `theQuestionHasItsOwnKey`.
The cloud check K-steps-tap covers the first one, when the image can count steps.

Scenarios with no test that I found, in watch-rest-screen:
- "Tap with the phone away" (also wrong, find 4).
- "Only the steps change" (the wait before dim). It holds by design, because the number is not in `Snapshot`.
- "No jump between bright and dim" on the watch's own always-on screen: the cloud check uses only the app's own dim screen. I saw no picture with the heart rate gone and the steps still right.
- "The workout ends": the stop after HOME is checked; the stop and the forgotten number at the end of a workout are not.
- "Steps are allowed" with the phone away, and "A new watch" as a real run of the three questions (only the order rule is tested).
- "The store forms are true": a live read, not a test.

Scenarios with no full test in watch-workout:
- W1, the crown on the new exercise's first set right after "Rest over": the parts are tested, not the path.
- W10, "a tap only wakes it" on this screen: covered by the general dim check, not here.
- W11 and "New exercise" in the running app: find 1.

Cloud script: part D turns "could not decide" into INFO, and INFO is not red. A run with 0 FAIL can therefore prove little. Read the line "Not PASS".

## F. Battery

- No new endless loop and no new wake lock. The waits for the question end by themselves.
- The step listener is the only new listener. It stops when the screen goes away, the workout ends, the watch is locked, or the permission is lost.
- "On screen" includes the watch's always-on dim screen, so it listens for the whole workout there. It is the low-power passive kind. The use is not measured; the design says so.
- If the phone goes silent in a workout, the listener runs until the screen goes away. The heart rate follows the same snapshot. Not new.

## G. Member words

- **Privacy notice, English and Hindi:** true. The "not saved, not sent" line and the way to turn it off are there. Both fingerprints in no-tick-needed.json match the files (I computed them).
- The English table of legal reasons has a new row for heart rate and steps. I found no such row in the Hindi text. The English text is the binding one, and the notice says so.
- **What's new:** lines 2 and 3 agree with the app. Line 1 is too strong for some members (find 6).
- **Banned words:** none in the three lines or on the new screens. "Counted today" in the notice is about steps, not workouts.

## What I did not read

- The phone app's side: how it names the next row, ticks a set and refuses one. I read only a part of WearWire.kt.
- `makeKey()` in activeWorkoutStore.ts, and FakePhone.kt apart from its start.
- watch_vital.py, most of the changes to legal_pages.py, and the last part of watch_dim_aod_off_uat.sh. In watch_feel.sh I read the changed lines, with the longest lines cut.
- WatchLogRenderTest: the added lines only, some cut. The changes to WatchScreensRenderTest: not read.
- No picture, no cloud run and no log. The Play Console forms: not seen.
- proposal.md and tasks.md of both changes, apart from a search. In review.md I saw only the headings.
