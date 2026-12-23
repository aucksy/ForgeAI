# Tasks: watch-small-faults
Card R-1170. Read design.md first (WEAR, WEARTEST, JS, T1 to T7 stand there). Own worktree and branch `lab/watch-small-faults`, from origin/main when `git merge-base --is-ancestor 053378ab9 origin/main` says yes, else from 053378ab9. No build and no test run on the laptop: `gh workflow run wear-build.yml` and `gh workflow run ci.yml`, both with `--ref lab/watch-small-faults`. Frozen: `src/engine/*`, `src/db/schema.ts`. Not touched: `activeWorkoutStore.ts`, `restCard.ts`.

## 1. Tests first (apps/mobile)
- [ ] 1.1 The red tests T1 (list), T3, T5 (the form for the old code) and T7 in `apps/mobile/test/tracker/watchContract.test.ts`, `WEARTEST/WatchLinkTest.kt`, `WEARTEST/SetSenderTest.kt` and `apps/mobile/test/tracker/restDone.test.ts`, in one commit with no app code. Proof: these tests, and no other, are red in one wear-build run and one ci run (ids in verify.md)

## 2. The watch app (apps/mobile)
- [ ] 2.1 `WEAR/WatchLog.kt` and `WEAR/LogScreens.kt`: design.md 2, points 1 and 2 (X1, X2). Proof: tests T1 and T2; picture L06 on 384, 480 and 466 px, bright and dim
- [ ] 2.2 `WEAR/WatchState.kt` and `WEAR/RestText.kt`: point 3 (X3, X4). Proof: tests T3 and T4, negative included
- [ ] 2.3 `WEAR/SetSender.kt` and `WEAR/MainActivity.kt`: points 4, 5 and 6; `newSender()` of `SetSenderTest.kt` gets `keep = { HeldStore.save(ctx, it) }` and `startOver()` deletes the kept set (X5, X6). Proof: tests T5 and T6, and SetSenderTest D8, D11 and D12 unchanged and green

## 3. The phone and the cloud check (apps/mobile, scripts)
- [ ] 3.1 `JS/restDoneRun.ts`: point 7 (X7). Proof: test T7, and the cases K1 to K10 of `restDone.test.ts` unchanged and green
- [ ] 3.2 `scripts/ci/watch_keep_screen_uat.sh`: point 8. Proof: in the round of task 4.1 `B-service` and `K-done-killed` are PASS on all 3 watches, and `B-services.txt` holds the line "ACTIVITY MANAGER SERVICES"

## 4. Proof and papers
- [ ] 4.1 One wear-build run and one ci run of the whole branch; read L06, L43, L44 and the picture of `K-done-killed`. Proof: both green, run ids and pictures in `verify.md`
- [ ] 4.2 A fresh review at high effort of the diff and the pictures (fresh-eyes-screens for L06), with the question "can a set be sent twice, late or into another workout?". Proof: review.md with an answer to each find
- [ ] 4.3 Papers in one commit: `docs/changes/R-1170.json`; `docs/system-map/features.json`, F-watch-106 ("; the phone's 9 efforts; a set outlives the app for 10 minutes") and F-watch-103 ("; one buzz also after -15"); `docs/system-map/FIX-QUEUE.md` item 56; `PROGRESS.md`, "Waiting for release": "The watch now has 9.5 for how hard a set was." (the release task runs it through member-words before a member reads it). Gap lines of proposal.md, "Root cause", to the main manager. Proof: test_card_check.py and the map tests green in ci.yml
- [ ] 4.4 Push a new commit to `land/watch-small-faults`. Proof: its GitHub Actions run is green (id in verify.md)
- [ ] 4.5 A fresh agent at high effort runs openspec-verify-change. Proof: `verify.md`, one row for each scenario with its exact title, built, the proof and PASS

## Open from build
