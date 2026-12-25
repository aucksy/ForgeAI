# Tasks: apple-watch-phone-silent

Card R-1273. Build chat: fresh, effort high (Full lane), given only this folder and `openspec/changes/apple-watch-screens/`. Read design.md first; every choice, word and sum is there (LINK, LINKTEST, WATCH, SCREENS, PICS stand there). App area: apps/mobile, .github, scripts, docs.
Work folder `D:/Apps/ForgeAI/wt-watch-native`, branch `build/apple-watch-silent`. Nothing heavy on the laptop: no build, no Swift, no simulator. App files only with the Write or Edit tool. Cloud: `.github/workflows/apple-watch.yml`, from the branch `try/apple-watch-silent`; the main chat pushes, one push at a time, and asks for the Mac first. Never wait for a run: write its id here and stop.
Frozen: `src/engine/*`, `src/db/schema.ts`. Not touched: everything under `apps/mobile/src`, `apps/mobile/android`, `PhoneSession.swift`, `LinkTypes.swift`, `LinkEngine.swift`, `contract-v1.json`, the server.

## 1. Before the code
- [ ] 1.1 A fresh reader (goldfish-critic) reads this folder with the code of 769220ccc; each find gets its answer in `openspec/changes/apple-watch-phone-silent/review.md`, and the plan is repaired. Proof: the table "Fresh reader" in review.md with an answer in every row
- [ ] 1.2 The five new texts of design.md section 3 go through the member-words skill (with its second reader). They stay as they stand here; another wording that it proposes goes under "Open from build" of `tasks.md` with its width at 40 mm. Proof: one line with date and result in `review.md`

## 2. Stubs and red tests (apps/mobile, job `kit` on Linux)
- [ ] 2.1 Own commit, stubs that compile and do nothing: `LINK/SilentPhone.swift` (the interface of design.md section 2; `says` and `asksAgain` give false, `nextChanges` gives `[]`), `LINK/GymColour.swift` (`init?` gives nil, `readable` gives its input, `contrastOnBlack` gives 1), `LINK/TipRules.swift` (`shows` and `isUse` give false), in `LINK/WatchWords.swift` the constants `savedNextSet`, `openOnIphoneShort`, `openOnIphone` with their final texts, `safeOnWatch(_:)` and `restLineSpoken(_:)` that give `""`, in `LINK/WatchPages.swift` `var accent: String { "" }`. `.github/workflows/apple-watch.yml`: `try/apple-watch-silent` joins the push branches, `"$LINK/GymColour.swift"` joins the list "Has a page of the watch changed". Proof: job `kit` green, all old tests unchanged, run id: ____
- [ ] 2.2 Red tests, own commit, only files in `LINKTEST`. The private `Desk` in `WatchPagesTests.swift` gets one helper, "a watch that draws only when it said that it will":
  ```swift
  func live(_ ms: Int64) {
    let end = now + ms
    _ = page
    while let next = pages.nextChange(now: now), next <= end {
      clock.pass(next - now)
      _ = page
    }
    clock.pass(end - now)
    _ = page
  }
  ```
  Rows for these tests: `four` with `last` = "60 kg × 7", `goal` = "62.5 kg × 8", `rest` = 120, if nothing else stands there. All times count from Done. Proof: job `kit` is red with exactly the new tests of the lists 2.3 to 2.7 that are not marked (guard), run id: ____. A guard is green on the stubs too: it holds what must not come
- [ ] 2.3 `LINKTEST/WatchPagesTests.swift`, new part "The iPhone does not answer". Proof: each test is red on the stubs of 2.1, but for the four guards:
  - `testTheWordsComeAfterAMinuteInTheRest`: `live(59_999)`: status "", previous "Previous workout 60 kg × 7", pill none; `live(1)`: status "Open MettleUp on iPhone", previous "", pill `.savedOnWatch`, line "Next: 62.5 kg × 8", name and `endsAt` as before; `live(2000)`: pill none, status as before
  - `testThePillComesOneTimeInARest`: after the test above `leaveScreen`, 10 s, `woke`, page: pill none, status "Open MettleUp on iPhone" at once
  - `testTheWordsGoWithTheAnswer`: 70 s, then `desk.save(set, rest: ...)`: pill `.saved`, status "", previous back; `live(120_000)` with a second set that is answered too: never the words
  - `testTheWordsNeverCoverASet` (guard): `noRest` rows, 90 s: `desk.set` is the second row, its `saved` is nil; the same with the effort question open (`asking`), with "Rest over" (rest 60: at 60 s the page is `.restOver`), with a notice for another set, with `lock`
  - `testTheFinalSetWithNoRest`: one row, rest 0: at 60 s the message "Open MettleUp on your iPhone", blocks ["Your set is safe on your watch."], symbol `.phone`, `ok` false; three rows, rest 0, logged one after the other: "Your 3 sets are safe on your watch."; the answer to all: "All sets done. Tap Finish on your phone."
  - `testTheFinalRestKeepsTapFinish`: one row, rest 120, 60 s: status "Tap Finish on your phone", pill `.savedOnWatch`
  - `testAMemberWithNoRestTimer`: `noRest`, first set 61 s old, second Done: `desk.set?.saved == .watch`, 2 s after it nil; with the first set 30 s old: nil
  - `testTwoSetsOneAnswered`: `noRest` with two rows, both older than 60 s: "Your 2 sets are safe on your watch."; the first answered: "Your set is safe on your watch."
  - `testTheNewerSetHasItsOwnMinute`: set 1 at 0 s, set 2 at 50 s, the words at 60 s, the answer to set 1 at 70 s: no words; again at 110 s
  - `testASlowIPhone` (guard): answers at 10, 30 and 50 s: at no drawing before it one of the words
  - `testALostAnswerIsAskedForAgain`: `contextCount` goes up by exactly 1 at 45 s and by 0 in the drawings after it up to 200 s; the answer at 46 s: never the words
  - `testBackFromTheLocker`: two rows, rest 0; near for 10 s, then away, both sets, 20 minutes, near: `live(59_999)` no words, `live(1)` the words; the same with an answer at 5 s: never
  - `testTheReachGoesOffAndOn`: the words at 60 s, `phoneNear` false: no words, 2 s later true: the words at once
  - `testRaisingTheArm`: a watch that did not draw from 1 s to 80 s, `woke`: at 80 and 84.999 s no words, at 85 s the words
  - `testFinishedOnTheIPhone`: a set of 10 s, the iPhone closes the workout with "saved" and no answer: "Workout saved" for 4 s, then "Start a workout on your phone", at 60 s "Open MettleUp on your iPhone"
  - `testTheUpdatePageComesInstead` (guard): answer `update`, OK, 200 s: never the words
  - `testAfterANewStart`: one row, rest 0; a set of 10 minutes, `restart()`, near: the words at 60 s after it, not before
  - `testTheDimPageDrawsAtTheMinute`: no rest, no row left: `dimMoments` holds Done + 45 s and Done + 60 s; in a rest it holds both beside the old moments and is sorted
  - `testNoExtraDrawingWithoutASet` (guard): no set waits: `nextChange` nil on the set page, `dimMoments` []
- [ ] 2.4 `LINKTEST/SilentPhoneTests.swift`: `says` at 59 999 and 60 000; never when not near; the 5 s after `near`, `woke` and `asksAgain`, only before the first time; `leftWithoutPhone` + `near` begins the minute again, `near` false/true alone does not; an empty list; a clock that is set back by an hour gives no words; `asksAgain` true one time for one newest set, again for the next one; `nextChanges` holds nothing at or before `now`. Proof: red on the stubs
- [ ] 2.5 `LINKTEST/GymColourTests.swift`: the cases of `BrandColourTest.kt` (parse, 21.0 and 1.0, orange and `#16A34A` unchanged, navy keeps its hue and is only as light as it needs, the way to HSL and back within 1) and each line of the table of design.md section 4 with these exact numbers; for 200 colours (each channel in steps) `bright` and `dim` have 4.5 or more. Proof: red on the stubs
- [ ] 2.6 `LINKTEST/TipRulesTests.swift` and `LINKTEST/WatchPagesTests.swift`: the cases of `theTipRetiresAfterThreeUsesOrTenExercises`, `theTipShowsOnlyOnTheFirstSetWithANumberAndNothingSelected` and `aUseIsATapOrTheFirstTurnNotEachStep` of `WatchLogTest.kt`; on the pages: tip on "Set 1 of 3", none on "Set 2 of 3"; one box yes, a hold no; counted one time for many drawings, not while `leaveScreen` came and `woke` did not, not with "Set reps first"; the 10th exercise keeps it, the 11th has none; 3 uses and it is gone, also after `restart()`; a full disk changes no page. Proof: red on the stubs
- [ ] 2.7 `LINKTEST/WatchWordsTests.swift`: each text of design.md section 3, letter for letter; the three texts of the page and the line join `testNoForbiddenWord`. That one more sending gives one set and brings a lost answer back is held already by `testALostAnswerIsGivenAgain` and `testARepeatedAndAMixedUpDelivery` in `LINKTEST/LinkEngineTests.swift`; they stay as they are. Proof: job `kit`

## 3. The rules (apps/mobile)
- [ ] 3.1 The bodies: `LINK/SilentPhone.swift` letter for letter from design.md section 2; `LINK/GymColour.swift` (section 4); `LINK/TipRules.swift` (section 6); `LINK/WatchWords.swift` (`safeOnWatch(1)` is the sentence for one set). Proof: the tests of 2.4, 2.5, 2.7 and the first half of 2.6 green in job `kit`
- [ ] 3.2 `LINK/WatchPages.swift`: the 8 points of design.md section 2, `accent` of section 4, the tip of section 6. No old test changes. Proof: job `kit` green, run id: ____

## 4. The pages (apps/mobile)
- [ ] 4.1 `SCREENS/Look.swift`: `gymColour`, `Paint(dim:gym:)`; `SetPage.swift`, `EffortPage.swift`, `RestPage.swift`, `RestOverPage.swift`, `MessagePage.swift`, `QuestionPage.swift`, `NewsPage.swift` in `SCREENS` read it. Proof: one Grep for `Paint(dim: dim)` in `SCREENS` finds nothing; job `watch` builds; pictures W72 to W77
- [ ] 4.2 `SCREENS/RestPage.swift`: the weight of the quiet line (section 3) and the spoken line (section 5). `SCREENS/SetPage.swift`: "Saved · Next set" (section 3). `LINK/WatchFace.swift`: the comment of `SavedLine` says "Saved · Next set". Proof: pictures W70, W37 and W78, `testTheWordsOfThePages`
- [ ] 4.3 `WATCH/WatchModel.swift` and `WATCH/WatchRoot.swift`: `gym()` and the environment value (section 4). Proof: job `watch` builds; the line `gym #3473E1` of task 4.4
- [ ] 4.4 `WATCH/LinkTestCommands.swift`: the test command `look` writes the line `gym <bright of WatchModel.shared.gym() as #RRGGBB, or none>` one time at its start and at each change, only with `-linkTest`; its lines `page ...` stay letter for letter. Proof: `test_apple_watch_pair.py` green; job `pair` shows `gym none` for a member with no gym, run id: ____

## 5. The pictures (apps/mobile, scripts)
- [ ] 5.1 `PICS/Samples.swift` (10 new faces and `gym(_:)`), `PICS/PicturesApp.swift` (the environment value), `PICS/project.yml` (one more path: `../../modules/forge-rest/ios/Link/Sources/WatchLink/GymColour.swift`), all as design.md section 7. Proof: `test_each_name_stands_one_time_and_the_picture_app_knows_the_same_names`
- [ ] 5.2 `scripts/ci/watch_pictures.py`: the 10 names after W44, `W70` in `NO_HEART`, the check `gym`, the command `same`; the list `ONLY` in `.github/workflows/apple-watch.yml`. `scripts/ci/test_watch_pictures.py` first, red before: 58 becomes 68; a picture `W72-...` with one orange box of 20 × 20 is found, the same picture as `W01-...` is not, a blue one is not; `same` finds one changed pixel under the band and one changed fact, and does not find a changed clock. Proof: `python -m unittest discover -s scripts/ci -p test_watch_pictures.py` (seconds, on the laptop), then job `kit`
- [ ] 5.3 The run of the jobs `watch` and `pictures` from `try/apple-watch-silent`, run id: ____. A name with "no time left" runs one more time with only the missing names in `ONLY`. Then `same` against the newest green picture run of the pages (branch `try/apple-watch-screens-live`): only `W37-set-saved` differs. The new pictures have no find `cut`, `clash`, `small`, `gym`, `clock`; the finds `calm` of W71 are those of W27. A new find on 40 mm at W70: stop and write it under "Open from build". Proof: `report.md` of the run and the output of `same`, both named in `openspec/changes/apple-watch-phone-silent/pictures-review.md`
- [ ] 5.4 A fresh reader with no plan (fresh-eyes-screens) reads W37, W70 to W78 and D73 on both sizes and says for each what he would do next. Wanted: W70 and W71 "open the app on the iPhone, my sets are safe"; W37 "go on with the next set"; W76 "Done can be tapped". Proof: his words in `pictures-review.md`, each find answered

## 6. Review, papers, landing
- [ ] 6.1 A fresh review at high effort of the diff, with these questions: "Can the words cover a set, or stay after the answer?", "Can the watch and the iPhone write to each other without an end?", "Can a drawing change something at the second call?", "Can the minute never end, or begin again at each raise of the arm?", "Is an orange left with a gym?", "Did an old test change?". Proof: `code-review.md`, each find answered with its commit
- [ ] 6.2 Papers: `openspec/changes/apple-watch-phone-silent/real-watch.md` (the 3 points of design.md section 8 as a table: do this, what is right, what was seen), `docs/ios/PARITY.yaml` row `watch-app` (built, switched off: the gym's colour, the spoken line, the tip, the words for a silent iPhone), `docs/system-map/features.json` F-watch-3402, `docs/changes/R-1273.json`. No What's new, no website word: the watch app is switched off. Proof: ci.yml
- [ ] 6.3 UAT for the Full lane from the runs, pictures read: happy path (W72, W73 and the pages with an answer), negative (no words before the minute, none with an answer), regression (`same`, the old tests, job `pair`), the other side (`apple_watch_pair.py`: each set one time on the iPhone). A fresh helper runs openspec-verify-change and writes `verify.md`: one row for each of the 54 scenarios, with its proof; what only a real watch shows says "waits for test version 1". Proof: `verify.md`
- [ ] 6.4 After R-1166 and R-1167 are on main: `land/apple-watch-phone-silent`, then openspec-archive-change. Proof: the green run and the commit on main

## Open from build
