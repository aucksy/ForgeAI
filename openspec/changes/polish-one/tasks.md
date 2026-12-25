# Tasks: polish-one (R-1288)

Read design.md first: it holds each value, interface and choice. The words are in the table of proposal.md (T1 to T18, F1 to F7). Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Each package is one commit and one landing, in this order. In each package: the new test first, red on the code of now, then green. On the laptop at most one small test file at a time; every other run is in GitHub Actions. Never edit `src/engine/*`, `src/db/schema.ts`, `restDone.ts`, `restDoneRun.ts`, `PlanNotice.tsx`, `WatchUpdatePrompt.tsx`, `GymIconOffer.tsx`.

## 0. Before the build

- [ ] 0.1 (docs) A fresh critic reads the change folder with the code; `review.md`; the plan is corrected; the Gate line "Critic review" in proposal.md. Proof: that line and the gate check.
- [ ] 0.2 (docs) Run `python D:/Brain/tools/openspec/impact_scan.py .` with the files of packages A to H and the words "Discard and start new", "beat its best", "checked in at", "in a row", "In use opens". Each new neighbour gets a row in the impact map and a "still works" scenario. Proof: the list in verify.md.
- [ ] 0.3 (docs) Read `openspec/changes/smooth-loading/design.md` (R-1287). For `Screen.tsx`, `_layout.tsx`, `HeroCard.tsx` and `Skeleton.tsx` write in both designs which change lands first. The entrance of a page is always R-1287's. Proof: the two lines.
- [ ] 0.4 (docs) `D:/Brain/Dev-Framework/gap-register.md`: one row, NO-ANSWER-TO-THE-FINGER, with the change id. Proof: the row in verify.md.

## A. The set tick (apps/mobile, Android and iPhone)

- [ ] A1 `src/theme/motion.ts` (new) and `src/theme/tokens.ts`. New `test/theme/oneMotionFile.test.ts`. Red first: `Confetti.tsx`, `RecordToast.tsx` and `RestTimerBar.tsx` hold their own numbers; the list of files grows with each package. Proof: the test.
- [ ] A2 `src/lib/haptics.ts`: `androidBuzz(kind, version)` and the calls. New `test/lib/haptics.test.ts`: Android 29, 30 and 35; the iPhone calls are the ones of now. Scenario "still works: the buzz on the iPhone". Proof: the test.
- [ ] A3 `src/components/ui/PressTint.tsx` (new), used in `SetRow.tsx` and `ExerciseLogCard.tsx`. New `test/components/pressTint.test.ts`: tint after the wait in a list, no buzz without `onPress`, no scale on a row. Proof: the test.
- [ ] A4 `src/tracker/components/SetRow.tsx`: empty box, green run, jump, buzz after the save. New `test/tracker/r1288Tick.test.ts`: an open set draws no tick; the store is called before the buzz; a quick second tap leaves the set open; the first draw does not play; a record gives no `thud`. Scenarios of "The app answers each set tick at once" and "still works: a tick from the watch". Proof: the test, and a video in the flow part `anim`.

## B. The rest bar (apps/mobile, Android and iPhone)

- [ ] B1 `src/tracker/lib/inUse.ts` (`autoShort`, `inUseBarHint`). Red first in `test/tracker/machineInUse.test.ts`: the bar says "In use: on", the spoken hint keeps the long sentence. Change `qa/uat-rel-15-inuse-journey.yaml` in the same commit. Proof: the test and the flow.
- [ ] B2 `src/tracker/components/RestTimerBar.tsx`: the native colour layer, in and out, beat, clock 24, one redraw a second. New `test/tracker/r1288RestBar.test.ts`: the place of the layer for a rest of 90 s with 30 s left; after +15; after the app comes back; Skip during the rise. Proof: the test, a video, and pictures at 360 wide and font 1.3 in light and dark.
- [ ] B3 Digits of equal width in the files of design B. New case in `test/theme/oneMotionFile.test.ts`: each named file has `tabular-nums`. Proof: pictures of the set row with "102.5" and "12" at font 1.3, no digit cut.
- [ ] B4 "still works: the end of the rest": the existing rest parts on Android (open, background, killed) and `qa/ios-full-workout.yaml` run again. Proof: the run ids.

## C. Join and the first page (apps/mobile, Android and iPhone)

- [ ] C1 `src/onboarding/components/JoinQuiet.tsx`, `src/onboarding/components/WelcomeScreen.tsx`, `src/shop/InviteScreen.tsx`: own scroll, fixed buttons, logo 48. New `test/onboarding/r1288JoinFooter.test.ts`: `join-quiet-go` is not inside the `ScrollView`; `join-quiet-other-ways` and the video row are. Proof: pictures with and without the keyboard at 360 wide and font 1.3, on the smallest and the largest iPhone.
- [ ] C2 `src/onboarding/joinVerified.ts:14` and `JoinQuiet.tsx`: T2 under the phone box. Red first in the test of C1: the message is a child of the phone block, and nothing is sent. The tests and flows that name "Type your 10-digit mobile number" (list them with `git grep -l`) change in the same commit. Proof: the test and a picture.
- [ ] C3 `src/onboarding/components/SignFirst.tsx`, `src/onboarding/components/WelcomeParts.tsx`: three lines, four colours. Change `test/onboarding/signFirst.test.ts`, `test/onboarding/r1057SignIn.test.ts`, `qa/uat-rel-r1011-a-gym.yaml`, `qa/uat-rel-r1011-b-cancel.yaml`. Scenario "still works: sign in". Proof: the tests and pictures on both phones, light and dark.

## D. Check-in (apps/mobile, Android and iPhone)

- [ ] D1 `src/components/ui/SuccessMark.tsx` and `src/components/ui/WorkingButton.tsx` (new). New `test/components/workingButton.test.ts`: nothing at 399 ms, the working label at 400 ms, the slow line at 4,000 ms, no second call for a second tap. Proof: the test.
- [ ] D2 `src/shop/checkIn.ts`, `src/shop/CheckInScreen.tsx`: T10, T11, the "not active" box, buttons at the bottom. New `test/shop/r1288CheckIn.test.ts`: active, not active, already in, no count, slow. The flows of the row "checked in at" in the impact map change in the same commit. Proof: the test, the flows, and a video on both phones.
- [ ] D3 "still works: check-in from the poster": `qa/uat-rel-7-gym-checkin.yaml` and `qa/ios-gate-qr.yaml`, with the visit read in the panel of the test gym. Proof: the run ids and the picture of the panel.

## E. Finish page and record (apps/mobile, Android and iPhone)

- [ ] E1 `src/tracker/lib/finishHeadline.ts` (new), `src/tracker/services/finishSummary.ts`, `src/tracker/components/KgHeroCard.tsx`, `src/app/session/finish.tsx`: T6 and T7. New `test/tracker/r1288Finish.test.ts`: one record, three records, no record, a first workout, a record on a heavier day, pounds. Change `finishFlow.test.ts`, `phase3-d.yaml`, `phase3-e.yaml`, `v0251-f.yaml` where they read the finish page. "still works: finish without a record" and "still works: the monthly report". Proof: the tests and pictures.
- [ ] E2 `src/components/ui/AnimatedNumber.tsx`, `KgHeroCard.tsx`, `finish.tsx`: M3. New cases: at most 12 steps, a touch ends it, one play for each workout id. Proof: the test and a video.
- [ ] E3 `src/tracker/lib/upNext.ts` (`weekLine`) and `finish.tsx`: T8. Cases: no goal, 2 of 3, 3 of 3, 4 of 3, two workouts on one day, a week that starts on Monday. Proof: the test, and a picture beside the Workout tab with the same number.
- [ ] E4 `src/tracker/components/ExerciseLogCard.tsx`: M4 and M5. `test/tracker/r1154TipClose.test.ts` and `test/tracker/r732BoxNews.test.ts` stay green. New case: no play on the first draw; `success()` one time. Proof: the tests and a video.
- [ ] E5 `src/tracker/components/Confetti.tsx`, `RecordToast.tsx`, `SetRow.tsx`: M6. New case: 20 pieces, 900 ms, no touch is caught, the card stays 6.2 s. Proof: the test and a video with a tick during the confetti.

## F. Safe question, streak, warm line, chart (apps/mobile, Android and iPhone)

- [ ] F1 `src/components/ui/ConfirmSheet.tsx`, `src/components/ui/confirmStore.ts`, `src/tracker/services/workoutStart.ts` and the callers of design F: T4, T5, F1. New `test/tracker/r1288OpenWorkout.test.ts`: 0, 1 and 2 done sets, each action, the order, and closing the sheet. Change `phase2PacketE.test.ts`, `phase2ReviewFixes.test.ts` and the eight flows of the impact map. Proof: the tests, the flows and a picture.
- [ ] F2 `src/tracker/lib/streakCards.ts` (new), `src/app/calendar.tsx`: T13, T14. New `test/tracker/streakCards.test.ts`: 0 weeks with 48 workouts, 1 week, 7 and 8 rest days, no workout. "still works: a living streak". Proof: the test and pictures.
- [ ] F3 `src/tracker/lib/upNext.ts` (`warmLine`), `src/app/(tabs)/workout.tsx`: T15. Cases: 13 and 14 days, no name, no workout, a plan from a trainer. Proof: the test and a picture.
- [ ] F4 `src/tracker/components/DateLineChart.tsx`, `src/tracker/components/profile/HistoryChartCard.tsx`: T9. New `test/tracker/r1288Chart.test.ts`: zero base only with the prop; the dashed part only while the period runs; on a Monday and on the 1st of a month. "still works: the body weight chart". Proof: the test and pictures of both charts.

## G. Pages, cursor, switch, Restore, opening (apps/mobile)

- [ ] G1 (Android) `src/components/ui/scaledText`: cursor colours. New `test/components/cursor.test.ts`: lists the 43 files with a `TextInput` and proves that each gets the shared part. Proof: the test and a picture with a gym look.
- [ ] G2 (Android) `src/components/ui/AppSwitch.tsx` (new), four places. New `test/components/appSwitch.test.ts`: no bare `Switch` outside this file, touch area 48, spoken as a switch. `docs/ios/PARITY.yaml`: the line of the design. Proof: the test and pictures, on and off, light and dark.
- [ ] G3 (both) `src/app/_layout.tsx`: page changes. New `test/app/r1288Pages.test.ts`: `default`; the workout from the bottom; the four pages without a swipe. Proof: the test, one video on each phone.
- [ ] G4 (iPhone) `src/plan/planWords.ts`, `src/app/plus.tsx`: T12. New case in the test of the plan words: title under 40 letters, text apart. Proof: the test and a picture from the iPhone.
- [ ] G5 (both) `src/components/BrandOpening.tsx`, `src/theme/gymTheme.ts`, `src/app/_layout.tsx`: F3. New `test/theme/r1288Opening.test.ts`: first and second start on a day, the next day, another gym, an open workout, the welcome after a join. `waCheckPhase.test.ts` and `gymIconOffer.test.ts` stay green. Proof: the tests and a video of two starts.

## H. Quiet waits (apps/mobile, Android and iPhone)

- [ ] H1 `src/components/ui/Skeleton.tsx`: the two colours of the light look. New `test/components/skeletonLight.test.ts`: the shape differs from the card and from the page in light, dark and one gym look. Proof: the test and pictures.
- [ ] H2 `PressTint` in place of the bare `Pressable` in `src/app/routines/[id].tsx`, `src/tracker/components/WorkoutPrefsCard.tsx`, `src/tracker/components/KgHeroCard.tsx`, `src/app/calendar.tsx` and `src/tracker/phone/PhoneCard.tsx`. `test/components/pressTint.test.ts` counts the bare ones in all files: the count may only go down. Proof: the count before and after.
- [ ] H3 `WorkingButton` in `src/onboarding/components/JoinQuiet.tsx`, `src/app/edit-profile.tsx`, `src/app/bodyweight.tsx` and `src/app/photos/index.tsx`; the button words of now stay, only the spinner moves into the button. Proof: `test/components/workingButton.test.ts` and one picture for each page.
- [ ] H4 `src/lib/offlineLine.ts` (new), the Gym tab, `src/shop/gymActions.ts:339`: T16, T17, F7. New `test/lib/offlineLine.test.ts`: 1.9 s and 2 s, back on the internet loads one time, never on a payment, a join or a check-in. `findGym.test.ts` and `phoneSignIn.test.ts` stay green. Proof: the test and a video with the internet off and on.
- [ ] H5 `src/app/import/index.tsx`: T18. New `test/import/r1288Count.test.ts`: never backwards, at most 4 updates a second, 1 workout, the date from the phone. Proof: the test and a picture in the middle of an import.

## 9. The test build, landing and proof

- [ ] 9.1 Try-out round on `lab/polish-one`: all changed flows, all faults in one run. "Reduce Motion" is switched on in the iPhone tests, with one iPhone test with movement on. Proof: the run id.
- [ ] 9.2 The weak phone: a cloud phone with 2 GB runs tick, rest, finish and check-in as videos. A movement with more than 5% slow frames is taken out and named in proposal.md. Proof: the videos and the counts.
- [ ] 9.3 Push to `preview/polish-one`; he gets the link, the table "Texts and functions that change" and a list of what to try, with one question about the short click, because only a real Android phone can feel it. Proof: his words, on a line of their own here.
- [ ] 9.4 After his words, each package lands with a new commit on `land/r1288-a` to `land/r1288-h`, in this order. Proof: the run ids with unit tests and type check green.
- [ ] 9.5 Full lane on Android (`qa/run-device-qa.sh`) and iPhone (`qa/ios-full-workout.yaml`): one full workout with warm-ups, drops, a superset, each rest and the lock screen card, on a Monday and on a 1st of the month; about 500 workouts; install over the old version with a workout open. Proof: the run ids and the pictures, each number read against its label.
- [ ] 9.6 A fresh-eyes review of the pictures and videos; each real finding is repaired. Proof: the list in verify.md.
- [ ] 9.7 `docs/system-map/features.json`, the help articles that name a changed word (`deploy/panel/helpArticles.js`), the draft of What's new. Proof: the system map check is green.
- [ ] 9.8 A fresh helper writes verify.md: one row for each scenario with its exact title, the proof and PASS. Proof: no row without PASS.

## Open from build

- **Restore on a new phone (idea 10).** Does the restore know the true number of workouts while it runs? Answer: no such count was found in the code, so this page keeps its words, and only the import gets T18. "We are bringing your workouts back" stays.
- **The first line of T3.** Is "Your gym plan and check-in in one place" true for each gym? Answer: the first page does not know the gym of a new member. When the gym is known and has no check-in, the line is "Your gym plan in one place".
