# Tasks: watch-heart-rate-is-now (all app files are in apps/mobile/android/wear)
Audit rows C-80 and D-88 (watch part); the card is R-1178. Read design.md first: the short names, every line of code and the tests T1 to T10 stand there.
**Built together with the next watch change, never as a round of its own:** on that change's branch, in its worktree, with its cloud runs. Commit 1 goes before that change's red run, commit 2 before its green run. No build and no test on the laptop. If a name of Google does not compile: design.md 2, last lines. No file of the phone app changes.

## 1. Commit 1: the red tests, with nothing changed for a member
- [ ] 1.1 `WEAR/HeartRate.kt` (`heartStatus`, `HeartMarks`, the log line), `WEAR/SelfDim.kt` (`forgetsHeart`), `WEAR/MainActivity.kt` (`onHeartStatus`), as in design.md 3, commit 1 (H8). Proof: wear-build compiles; HeartRedrawTest and all old tests of SelfDimTest and WatchLayoutTest are green and unchanged
- [ ] 1.2 `WEARTEST/HeartReadingTest.kt`, new, the whole text of design.md 5 (H1, H4, H7, H8, H10, H11). Proof: T1, T2, T5 and T7 red; T3, T4 and T6 green (negative)
- [ ] 1.3 `WEARTEST/WatchLayoutTest.kt` T8 and `WEARTEST/SelfDimTest.kt` T9 (H2, H5, H9). Proof: T8 red at `HeartHold()`, T9 red at `OFF_WRIST` to `WAITING`; the negative lines stand before them and pass
- [ ] 1.4 `scripts/ci/watch_feel.sh`, T10: `d_heart_now` and its call (H7; still works: heart rate and steps in the rest). Proof: `bash -n scripts/ci/watch_feel.sh` is clean
- [ ] 1.5 Commit only the files of 1.1 to 1.4 and start wear-build.yml. Proof: of this plan only T1, T2, T5, T7, T8 and T9 are red; the run id stands in `verify.md`

## 2. Commit 2: the repairs
- [ ] 2.1 `WEAR/HeartRate.kt`, `HeartMarks`: the five steps of design.md 3, commit 2 (H1, H3, H4, H7, H11; still works: a steady pulse). Proof: T1 to T6 green; HeartRedrawTest green and unchanged
- [ ] 2.2 `WEAR/HeartRate.kt`, `heartStatus`, with the comment in `WEAR/SelfDim.kt` (H10). Proof: T7 green
- [ ] 2.3 `WEAR/WatchLayout.kt`, `shownStatus` and its comment, with the changed old lines of `WEARTEST/WatchLayoutTest.kt` (H2, H9; still works: the set page, the effort question and "Not saved"; still works: the watch's own dimmed screen; still works: a screen reader). Proof: T8 green; all other tests of the file green and unchanged
- [ ] 2.4 `WEAR/SelfDim.kt`, `forgetsHeart` (H5; still works: a phone change while the watch lies on a bench). Proof: T9 green; the old tests of SelfDimTest green and unchanged
- [ ] 2.5 Commit, start wear-build.yml, then `gh workflow run watch-feel.yml -f part=rest -f wear_run=<id of this wear-build run>` on the same branch. Proof: wear-build green; on both watches K-heart-now is PASS or INFO, K-rest-mix, K-rest-mix-dim, K-steps-listen and K-steps-gone are not worse than in run 51495969763, and nothing is FAIL; the pictures d-mix-bright and d-mix-dim of both watches were opened and read

## 3. Proof and papers
- [ ] 3.1 A fresh review at high effort of both commits, with three questions: can a watch that shows a number today show none after this; can an old number come back; does any log line have a number. Proof: `code-review.md` with an answer to each find
- [ ] 3.2 Papers in the next change's papers commit: `docs/system-map/features.json`, row F-watch-110 (bright, and on the app's own dimmed screen; the three states; never sent); `PROGRESS.md`, one line under "Waiting for release"; no line in "What's new": the member has nothing to do. The report gives the main chat the text for the audit rows: C-80 repaired by R-636, with the rest here; D-88: FN-L7-watch-app-02 repaired by R-1163, FN-L7-watch-app-01 left by the owner's wish. Proof: both files are in the commit, and the report has the text
- [ ] 3.3 One line at the end of `D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md`, in its form: "Watch, 5 minutes, on the first test build that has the new heart rate rule, before it goes to more people. Wear the watch tight and start a workout: a white heart number shows within half a minute. Do one real set with a weight: a number shows again within half a minute after the set. Take the watch off for a few seconds: the number goes. Put it back on: \"Reading…\", then a new number, never the old one. Then wear it loosely: tell me which words show." Proof: the line is there before 3.4. If a tight watch shows no white number: in `HeartMarks` the line `if (bad && goodMark) 0.0 else point.value` becomes `point.value`, the `goodMark` and `bad` lines go, and T1, T2 and T5 go with them
- [ ] 3.4 Push to `land/` with the next watch change. Proof: its GitHub Actions run is green (id in `verify.md`)
- [ ] 3.5 A fresh agent at high effort runs openspec-verify-change. Proof: `verify.md`, one row for each scenario with its exact title, built, the proof and PASS; H1 and H5 also say "real wrist: task 3.3, open"

## Open from build
