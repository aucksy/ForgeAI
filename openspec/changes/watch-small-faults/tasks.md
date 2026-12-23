# Tasks: watch-small-faults
Card R-1170. Read design.md first (WEAR, WEARTEST, JS, T1 to T7 stand there). Own worktree and branch `lab/watch-small-faults`, from origin/main when `git merge-base --is-ancestor 053378ab9 origin/main` says yes, else from 053378ab9. No build and no test run on the laptop: `gh workflow run wear-build.yml` and `gh workflow run ci.yml`, both with `--ref lab/watch-small-faults`. Frozen: `src/engine/*`, `src/db/schema.ts`. Not touched: `activeWorkoutStore.ts`, `restCard.ts`.

## 1. Tests first (apps/mobile)
- [ ] 1.1 First commit, only `scripts/ci/watch_keep_screen_uat.sh` (scripts): design.md 2, point 8, on the old app; one wear-build run. Proof: this run is the red test of X5: `K-done-killed` is FAIL on at least one watch and PASS on none, no other check is FAIL, and `B-services.txt` holds the line "ACTIVITY MANAGER SERVICES" (id in verify.md). Built in 613d74ded, the run is still to do. Red on the old app: `held` lives in memory only and an ended app gets no `onStop`, so the line "the app was ended during the question" never comes
- [ ] 1.2 Second commit, no app code: the red tests T1 (list), T3 and T7 in `apps/mobile/test/tracker/watchContract.test.ts`, `WEARTEST/WatchLinkTest.kt` and `apps/mobile/test/tracker/restDone.test.ts`; one wear-build run and one ci run. Proof: these tests, and no other, are red (ids in verify.md). Built, the runs are still to do. Red on the old code: T1 because `LogMath.RPE` has 8 values; T3 `minusFifteenNearTheEndBuzzesOnce` because `onRest` takes the later end as a new rest; T7 "X7: a new workout starts ..." because `offStore` looks only at `hydrated`

## 2. The watch app (apps/mobile)
- [ ] 2.1 `WEAR/WatchLog.kt` and `WEAR/LogScreens.kt`: design.md 2, points 1, 2 and 9 (X1, X2). Proof: tests T1 and T2; picture L06 on 384, 480 and 466 px, bright and dim. Built, the cloud proof is still to do
- [ ] 2.2 `WEAR/WatchState.kt` and `WEAR/RestText.kt`: point 3 (X3, X4). Proof: tests T3 and T4, negative included. Built, the cloud proof is still to do
- [ ] 2.3 `WEAR/SetSender.kt`, `WEAR/WatchSync.kt` and `WEAR/MainActivity.kt`: points 4, 5 and 6; `newSender()` of `SetSenderTest.kt` gets `keep = { HeldStore.save(ctx, it) }` and `drop = { HeldStore.drop(ctx, it) }`, and `startOver()` calls `HeldStore.drop(ctx)` (X5, X6). Proof: tests T5 and T6, and SetSenderTest D8, D11 and D12 unchanged and green. Built, the cloud proof is still to do

## 3. The phone (apps/mobile)
- [ ] 3.1 `JS/restDoneRun.ts`: point 7 (X7). Proof: test T7, and the cases K1 to K10 of `restDone.test.ts` unchanged and green. Built, the cloud proof is still to do

## 4. Proof and papers
- [ ] 4.1 One wear-build run and one ci run of the whole branch; read L06, L43, L44 and the picture of `K-done-killed`, and give L06 (before and after, 384 px) to the main manager for the owner's morning list. Proof: both green, `B-service` and `K-done-killed` PASS on all 3 watches, run ids and pictures in `verify.md`
- [ ] 4.2 A fresh review at high effort of the diff and the pictures (fresh-eyes-screens for L06), with the question "can a set be sent twice, late or into another workout?". Proof: review.md with an answer to each find
- [ ] 4.3 Papers in one commit: `docs/changes/R-1170.json`; `docs/system-map/features.json`, F-watch-106 ("; the phone's 9 efforts; a set outlives the app for 10 minutes") and F-watch-103 ("; one buzz also after -15"); `docs/system-map/FIX-QUEUE.md` item 56; `PROGRESS.md`, "Waiting for release": "The watch now has 9.5 for how hard a set was." (the release task runs it through member-words before a member reads it). Gap lines of proposal.md, "Root cause", to the main manager. Proof: test_card_check.py and the map tests green in ci.yml. Written, the ci run is still to do; the gap lines go to the main manager with the report
- [ ] 4.4 Push a new commit to `land/watch-small-faults`. Proof: its GitHub Actions run is green (id in verify.md)
- [ ] 4.5 A fresh agent at high effort runs openspec-verify-change. Proof: `verify.md`, one row for each scenario with its exact title, built, the proof and PASS

## Open from build
- `scripts/ci/watch_feel.sh` (the picture round of the watch) starts the app again and again with no phone, 10 minutes long, and with the same workout: a set kept by one case would come up as "Not saved" in the next one. The plan does not name this file. Answer: its `load` deletes `forgeai_watch_done.xml` before each start (one line, no app code), because a picture round must not show the case before; the file is added to the card's list.
- What does `HeldStore.save` do with a set that has no boxes? Answer: nothing; the effort question is asked only for a set with boxes, so no such set can be kept.
- Do T4, T5 and T6 go in the red commit? Answer: no; T5 and T6 need code that is not there, and T4 is green on the old code, so they are in the commit of the repair, as T5 says.
