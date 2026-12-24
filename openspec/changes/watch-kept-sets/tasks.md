# Tasks: watch-kept-sets
Card R-1175. Read design.md first (REST, RESTTEST, JS, TEST, WEAR, WEARTEST and T1 to T6 stand there). Work in this folder on the branch build/watch-kept-sets; try-out runs go to `lab/watch-kept-sets`. No build and no test run on the laptop: `gh workflow run ci.yml`, `wear-build.yml` and the phone part uf510, all with `--ref lab/watch-kept-sets`. Frozen: `src/engine/*`, `src/db/schema.ts`. Not touched: `activeWorkoutStore.ts`. Only added lines: `restCard.ts`. Two code commits: 1 = section 1, 2 = sections 2 to 4.

## 1. Tests that are red on today's code (apps/mobile)
- [ ] 1.1 `TEST/restDone.test.ts`: the stand-in phone, the `vi.fn` for `setMeta` and the three cases of T1 (S1, S2, S3). `TEST/offlineTick.test.ts` and `TEST/firstSetPath.test.ts`: their stand-in phones get `peekQueuedTicks`, `keepQueuedTick` and `forgetQueuedTicks` beside `takeQueuedTicks`, over the same list. Proof: one ci run in which these three cases are red and each older test is green (id in verify.md)
- [ ] 1.2 `TEST/watchContract.test.ts`: the text checks of T4 (H1) and T5 (Q1), each with one wrong sample text that the check finds. Proof: both red in the same ci run

## 2. The phone (apps/mobile)
- [ ] 2.1 `REST/OfflinePlan.kt`, `REST/OfflineTick.kt` and `REST/ForgeRestModule.kt`: design.md 2 (S1, S4, S5, S6). `OfflineTick.take` and `Function("takeQueuedTicks")` go. Proof: T3 in `RESTTEST/OfflinePlanTest.kt` and `TEST/offlineTick.test.ts`, negative cases included
- [ ] 2.2 `JS/restCard.ts` (only added lines) and `JS/restDoneRun.ts`: design.md 2 (S1 to S6). Proof: T1 green, T2, and the older cases of `restDone.test.ts`, `firstSetPath.test.ts`, `firstSetNative.test.ts` and `offlineTick.test.ts` with the same expectations. Where an older case reads the stand-in list right after the start, it first waits with `await vi.advanceTimersByTimeAsync(0)`, because a set goes after the save now

## 3. The watch app (apps/mobile)
- [ ] 3.1 `WEAR/WatchLayout.kt` and `WEAR/MainActivity.kt`: design.md 3 (H1). Proof: T4 in the new `WEARTEST/HeartRedrawTest.kt`, and the heart cases of `WatchLayoutTest.kt` unchanged and green
- [ ] 3.2 `WEAR/WatchAsks.kt` and `WEAR/MainActivity.kt`: design.md 4 (Q1). Proof: T5 in `WEARTEST/WatchAsksTest.kt`, and its older lines on `wait` unchanged and green

## 4. The phone run (apps/mobile/qa)
- [ ] 4.1 `apps/mobile/qa/run-device-qa.sh`: `uf510_quick_starts` of T6, called in `uf510_play` just before `uf510_flow_b`; each round writes one line with its seconds to `uf510-steps.txt`; after the last round `sleep 2` (S1, S3, S6). Proof: the phone part uf510 alone on `lab/watch-kept-sets` is green, and `uf510-steps.txt` names 4 rounds

## 5. Proof and papers
- [ ] 5.1 One ci run and one wear-build run of the whole branch. Proof: both green; checks T-draws, R-tick, R-end, D-rest-end, D-dim-heart, K-ask-first, K-ask-middle and K-steps-link PASS; ids in `verify.md`
- [ ] 5.2 A fresh review at high effort of the diff, with three questions: "can a set be lost, saved twice or come back after an untick?", "can a set go into another workout?" and "can the heart number stay on the screen after the readings stop?". Proof: `code-review.md` with an answer to each find
- [ ] 5.3 Papers in one commit: `docs/changes/R-1175.json`; `docs/system-map/features.json`, F-phone-1206 ("; a set stays with the phone until the app has saved it") and F-watch-100 ("; a question waits 3 seconds at a second opening"); `docs/system-map/FIX-QUEUE.md` item 57 (what stays open: design.md 3, the phone's switch, the two timers of the phone); `docs/OWNER-INBOX.md`, F515 with card R-1175; `PROGRESS.md`, "Waiting for release": "A set logged on the watch is no longer lost when the phone app closes in the middle of saving it." (the release task runs it through member-words before a member reads it). The gap lines of proposal.md, "Root cause", go to the main manager. Proof: test_card_check.py and the map tests green in ci.yml
- [ ] 5.4 Push a new commit to `land/watch-kept-sets`. Proof: its GitHub Actions run is green (id in verify.md)
- [ ] 5.5 A fresh agent at high effort runs openspec-verify-change. Proof: `verify.md`, one row for each scenario with its exact title, built, the proof and PASS

## Open from build
