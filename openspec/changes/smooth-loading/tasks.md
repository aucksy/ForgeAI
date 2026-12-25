# Tasks: smooth-loading (R-1287)

Read design.md first: it holds every name, limit and place. Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Test first: red, then green. On the laptop: one small test file at a time; each other run is in GitHub Actions. Never edit `src/engine/*`, `src/db/schema.ts`, `restDone.ts`, `restDoneRun.ts`, `PlanNotice.tsx`, `WatchUpdatePrompt.tsx`, `GymIconOffer.tsx`. Order: group 0 alone, then group 1, then group 2 and 3, then group 4.

## 0. Measure the app of today (F0; built and pushed alone, no app code)

- [ ] 0.1 (apps/mobile) `qa/tools/test_steady.py`, red first: the three made films of design 7.1. Then `qa/tools/steady.py`, design 7.1. Serves "The counting is right". Proof: `test_steady.py` prints 0, 3, 0 steps and 0, 60, 0 dp in the cloud run.
- [ ] 0.2 (apps/mobile) `qa/run-device-qa.sh`: `part_uload` and its `upart` line (design 7.2, cases c1 to c12, two phone settings); flows `qa/uload-a-seed.yaml` (part W's import), `qa/uload-b-gym.yaml` (join steps of `part_ugym`), `qa/uload-c-open.yaml` (one act for each case, chosen with `-e CASE=`). `uload` goes into `scripts/ci/qa_shards.py` with 25 minutes, in a group of its own, and not into `GATE_PARTS`. Proof: the flow check of the CI run is green, and the part's log has one row for each case and setting.
- [ ] 0.3 (.github) `.github/workflows/qa-device.yml`: a step before the emulator installs `pillow numpy imageio-ffmpeg` and runs `qa/tools/test_steady.py`, only when `only` names `uload`. Proof: the test's output in the run.
- [ ] 0.4 (.github, apps/mobile) `.github/workflows/ios.yml`: step "Steady check (numbers)", design 7.3, and `qa/ios-uload.yaml`. Proof: the run id with the table for i1 to i4; the launch pictures of the step before it are still there.
- [ ] 0.5 (apps/mobile) Push to `lab/r1287-measure`. Start `only=uload` two times on the same build and the iPhone group `launch` once. Report the run ids and stop. Proof: both Android tables agree within 1 step for each case, and c1 has more than 1 step. When c1 has 1 step or less, write it under "Open from build" and stop.
- [ ] 0.6 (docs) The table "before", with run ids, both settings and both phones, goes to the new file `openspec/changes/smooth-loading/numbers.md`. Proof: that file, each number read from the CI log.

## 1. The first part (F1 to F4)

- [ ] 1.1 (apps/mobile) Tests first: `test/lib/r1287FirstView.test.ts` for `readTogether`, `phaseAt` and `heldValue`: answers in 6 orders give one result; a failed read; a late read calls `onLate` once; the cap at 800 ms with fake timers; `shown` never goes back. Then `src/lib/firstView.ts`, `src/lib/useVisit.ts`, `src/lib/useFirstView.ts`, `src/lib/useHeldValue.ts` (design 2). Serves "The answers come in any order", "Weak phone". Proof: the test red, then green.
- [ ] 1.2 (apps/mobile) Test first: `test/tracker/r1287OpeningDraft.test.ts`: a draft with Targets that take 2 s gives `openingDraft` before them; `active` and `openingDraft` are never both empty between; broken text ends with both empty; `hurryRestore` ends the wait after 300 ms; the ticks of the closed app are in the opened workout; a workout begun meanwhile wins. Then `src/tracker/store/activeWorkoutStore.ts` (design 3.1, additive). Serves the scenarios of "An open workout comes first". Proof: the test, and `test/tracker/hydrateFailure.test.ts` unchanged and green.
- [ ] 1.3 (apps/mobile) `src/app/(tabs)/workout.tsx`: the Resume part of design 3.1, `resume` and `discard` during the restore, the grey place and `DRAFT_WAIT_MS` of design 3.3. Proof: `test/app/r1287WorkoutTab.test.ts`: "Start" is not drawn while the draft is not read, and Resume is drawn before the other reads answer.
- [ ] 1.4 (apps/mobile) New `src/tracker/services/workoutFirstView.ts` (design 3.2); `workout.tsx` and `src/tracker/components/WorkoutRoutines.tsx` read from it; `listFolders` runs once for each open (one shared promise in `src/tracker/services/workoutFolders.ts`, cleared when it ends). Proof: `test/tracker/r1287WorkoutReads.test.ts`: 0, 1 and 3 routines, a followed plan, a trainer's plan, each failed read, one draw and the same order as today; `listFolders` is called once.
- [ ] 1.5 (apps/mobile) `src/lib/workoutNotices.ts`: `noticeForVisit` (design 3.4); `UpdateLine`, easy-week offer, muscle tip and `NotSavedCard` through `useHeldValue`. Proof: `test/lib/r1287NoticeVisit.test.ts`: late, more important, closed, link, verified, backup stopped, return from the background.
- [ ] 1.6 (apps/mobile) `src/tracker/services/gymWodSync.ts` and `src/tracker/components/GymWodCard.tsx`: the kept copy (design 3.5). Proof: `test/tracker/r1287KeptWod.test.ts`: same day, next day, other gym, leave gym, erase, no internet.
- [ ] 1.7 (apps/mobile) F2: the 18 places of design 4. Test first: `test/components/r1287OneEntrance.test.ts` reads all files under `src` and allows `entering=` only in the 5 files of the list. Proof: the test red, then green.
- [ ] 1.8 (apps/mobile) F3: `src/lib/splashGate.ts` and `src/app/_layout.tsx` (design 5). Test first: `test/lib/r1287SplashGate.test.ts`, one case for each row of the table, a page that never says ready, and a gate that hangs. Proof: the test, and `test/onboarding/restoreGate.test.ts` unchanged and green.
- [ ] 1.9 (apps/mobile) F4: `src/shop/gymReady.ts`, `gymSectionReady.tsx`, `ShopScreen.tsx`, `OfferCard.tsx`, `BringFriendCard.tsx`, `GymTalkRow.tsx`, `GymBusyCard.tsx`, `MachineTipCard.tsx`, `GymHoursRow` (design 6). Tests: `test/shop/gymSectionReady.test.ts` gets 1.5 s for 4 s (the named change of this plan) and new cases: kept copies open the gate with no internet; a late card is held; a pull shows it; the gate stays mounted. Proof: the test red, then green.
- [ ] 1.10 (apps/mobile) Old tests that read the former states of the tab, in the same commit: `test/tracker/f438RoutinesFirst.test.ts`, `f438PlanB`, `f438ShortCard`, `f438SwitcherBottom`, `f438Neighbours`, `upNext`, `test/lib/linkNotice.test.ts`. A test keeps what it expects for the member; only the place where it reads the code changes. Proof: green in CI, and each changed line named in the commit.
- [ ] 1.11 (docs) `python D:/Brain/tools/openspec/impact_scan.py . <each changed file>`; a new neighbour goes into design 8 and the spec. `docs/system-map/features.json`: Workout tab, Gym tab and start. Proof: the system map check in CI is green.
- [ ] 1.12 (deploy/panel, docs) What's new draft in `PROGRESS.md`: "Pages now open in one go, and your open workout is there first when you come back." It goes through the member-words skill. `deploy/panel/helpArticles.js`: search "Loading your gym"; no change when nothing is found. Proof: the words test is green.

## 2. Preview and landing of the first part

- [ ] 2.1 (apps/mobile) Push to `lab/r1287-steady`: unit tests, type check and `only=uload`. Report the run id and stop. A fresh helper writes the "after" table to `numbers.md`. Proof: every goal of design 7.4 is met on both phone settings; a missed one is repaired first.
- [ ] 2.2 (docs) Push to `preview/smooth-loading`. He gets the link, the list "Texts and functions that change", and before and after videos of c1, c2 and c3. His answer goes here as "Preview yes" with his words and the time. Proof: that line in tasks.md.
- [ ] 2.3 Push a new commit to `land/r1287-smooth-1`. Proof: the run id with unit tests and type check green, in verify.md.
- [ ] 2.4 (apps/mobile) Full lane UAT on Android: parts `uload`, `u1132`, `uf438a`, `uf438b`, `ugym`, `ulook`, `anim` and the watch part; one full workout with warm-ups, drops, a superset, the rests and the notification card, the app closed and opened again in the middle, on a Monday and on a 1st of the month; install over the old version with a workout open. Proof: run ids and pictures, each number read against its label.
- [ ] 2.5 (apps/mobile) iPhone: `qa/ios-full-workout.yaml`, `qa/ios-gym-tab-join.yaml`, the group `launch`. Proof: run ids, pictures and the table i1 to i4.
- [ ] 2.6 A fresh-eyes review of the code, and a fresh-eyes-screens review of still pictures before and after of the Workout, Gym, Profile and Charts pages, an exercise page and the welcome. Proof: review.md, every real finding fixed.
- [ ] 2.7 A fresh helper runs openspec-verify-change and writes verify.md: one row for each scenario of the first part with its exact title, the proof and PASS. Proof: no row without PASS.

## 3. Keep it so

- [ ] 3.1 (apps/mobile) `docs/qa/` page of the phone tests: what `uload` counts and how to read it, 20 lines. Proof: the page is named in the review.
- [ ] 3.2 (apps/mobile) `qa/tools/steady.py --limits qa/uload-limits.json` with the numbers of design 7.4 and the "after" table as the worst allowed; `part_uload` turns red above them. It runs in the night set after 2 clean runs in a row. Proof: a run with a made late card in the test film is red, the real one is green.
- [ ] 3.3 (docs) `D:/Brain/Dev-Framework/gap-register.md`: the row of ONLY-STILL-PICTURES-REVIEWED gets the run id of task 0.5 as its proof. Proof: the row, quoted in verify.md.

## 4. The second part (F5 to F9), after 2.7 is done

- [ ] 4.1 (apps/mobile) `qa/uload-c-open.yaml` and `part_uload`: cases for the library, routine page, editor, Settings, calendar and Find my gym; "before" numbers into `numbers.md`. Proof: the run id.
- [ ] 4.2 (apps/mobile) F5, the files of design 14. Test first: `test/tracker/r1287Library.test.ts`: the order is final in the first draw; `r1287RoutinePage.test.ts`: a failed side read leaves Start routine. Proof: tests green, and `uload` with 1 step for each page.
- [ ] 4.3 (apps/mobile) F6, the files of design 14. Test first: `test/app/r1287Profile.test.ts`, one draw for 7 answers in any order. Proof: the test, and c4.
- [ ] 4.4 (apps/mobile) F7, the files of design 14. Test first: `test/tracker/r1287Finish.test.ts` (limit 500 ms, the save does not wait) and `r1287EmptyStart.test.ts` (limit 300 ms, R-444 stays). Proof: the tests, and c5, c8 and c9.
- [ ] 4.5 (apps/mobile) F8, the files of design 14. Test first: `test/app/r1287SettingsRows.test.ts` and `r1287FindGym.test.ts`. Proof: the tests, and "Verify" moved 0 dp.
- [ ] 4.6 (apps/mobile) F9: `qa/uload-d-keyboard.yaml` films the keyboard on both settings, Android and iPhone; numbers into `numbers.md`. No code change. Proof: the run ids.
- [ ] 4.7 Steps 2.1 to 2.7 again for the second part, with `land/r1287-smooth-2`. Proof: their proofs, and verify.md complete.

## Open from build
