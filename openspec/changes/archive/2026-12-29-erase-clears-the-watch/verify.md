# Verify: erase-clears-the-watch (R-1270)

A fresh checker who did not build it, 25 Dec 2026, on commit e10a5c7af. Each named test was opened and read, and its line was found in the log or the report of the run.

## Where the proof comes from
- **CI** = ci.yml run 51691855224 on e10a5c7af, green. Job `mobile`: 701 test files and 9,324 tests passed. The 19 skipped tests are in 4 files of other subjects. Job `watch-tests`: green, the tests of the watch app and of the phone's native part ran as a release build.
- **WATCH** = wear-build.yml run 51691851378 on e10a5c7af, green. Report `wear-unit-tests`: 1,212 tests of the watch app and 152 of the phone's native part, 0 failed, 0 skipped.
- **WATCH2** = wear-build.yml run 51718127954 on e22f9b3b4, green, with the three pretend watches: 1,212 tests of the watch app and 153 of the phone's native part, 0 failed. **CI2** = ci.yml run 51718134556 on e22f9b3b4, green.
- **RED** = ci.yml run 51689445909 on 2f5e41a78 (only the tests, the old app). Red on purpose, 14 different tests:
  - Watch, 5: `anEraseClearsTheWatch`, `aNewWorkoutSurvivesTheForget`, `anOldForgetNeverComesBack`, `aForgetNeverTouchesAnotherPhone`, `aWatchAppThatWasUpdated`.
  - Phone, 9: 5 cases of onboardingStore.test.ts, 4 cases of watchContract.test.ts.
  - Every other job but `mobile-zones` (the same phone tests) was green.
- **Pictures**: `watch-screens` of WATCH. `large-07-nothing-open-round.png` was looked at: "Start a workout on your phone", white words, the phone sign in orange.
- **The three pretend watches** of WATCH show that the watch app still works. They prove nothing about the erase: no phone is connected to them, no "forget" was sent to them, and with no workout they say "Phone not connected".
- **ue** = the erase on the cloud phone, run 52017411370 on 6d3a8a9d4 (the repair on the main code of 27 Dec 2026), green on its first try. The log has "watch told to forget its copy" two times, 22:52:33 (solo) and 22:58:01 (gym member), one for each erase. Pictures looked at: ue-02-erased-welcome.png, ue-03-reopened-welcome.png (after a new start of the app) and step-381 (after the erase as a gym member): each is the clean welcome page "Get stronger every week". The phone had no watch.
- **NEW** = the same tests once more on 6d3a8a9d4: ci.yml 52017393146 and wear-build.yml 52017396716. Both green: 10,726 phone tests passed, 19 skipped; the watch tests (1399 tests of the watch app and 156 of the phone's native part, 0 and 0 failed); the three pretend watches 55, 55 and 56 PASS, 0 FAIL.

- **MAIN** = the main code of 0.88.0, ci.yml 52448584662 on e63ed56ac, 29 Dec 2026: every job ran and is green, `mobile` and `watch-tests` too.

Short names: LinkTest = WatchLinkTest, all in WATCH. "Read" = seen in the code, not run.

## Every scenario

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | E1 erase with the watch near | onboardingStore.ts `erase`; eraseDevice.ts `eraseWatchCopy`; WearSync.kt `clearWatch`; WatchState.kt `onClear` | The watch: LinkTest `anEraseClearsTheWatch` (workout, name, start, rest, alarm, colour, kept set, diary and cards are there first and gone after; the old alarm does not buzz; the page is "nothing open") and `aCardThatWaitsGoesWithTheErase`; the picture above. The phone: ClearWatchTest `anEraseLeavesOnlyClosedStatesAndTheForget`, `aLockedWatchIsToldToo`; eraseClearsWatch.test.ts "tells it once", "an older native part does not know it". A real erase on a phone with no watch ends well: ue, both erases. Not shown by any cloud run: the 5 seconds over Bluetooth | PASS |
| 2 | E2 erase during a rest or the effort question | onboardingStore.ts `erase` (the order); WatchState.kt `onClear`, `erased` | SetSenderTest `anEraseDuringTheQuestion` (question gone, nothing sent, nothing kept, nothing at the next start); LinkTest `anOldStateAfterTheForgetIsNotRead` (also on a new watch), `anOldRestStartsNothingInANewWorkout`. The order on the phone: onboardingStore.test.ts "the watch is told once, after the rest and the workout are gone"; notifAudit.test.ts "no card follows" | PASS |
| 3 | E3 the watch was away for two days | WatchSync.kt `refresh`, `clear`; AmbientDiag.kt `forget`; WearSync.kt `clearWatch` | LinkTest `anEraseClearsTheWatch`, both as a new item and as a stored one, with no watch screen open. The phone's copy of the diary: eraseClearsWatch.test.ts, the two text checks (weak, see below). Read: the listener wakes for every `/forge` item, also with the app closed (manifest, not changed) | PASS |
| 4 | E7 the phone could not send for over 6 hours | WearWire.kt `WearOutbox.restore`; ForgeRestModule.kt `OnCreate` -> `probeWatch` -> `flush` | In parts: ClearWatchTest reads the "forget" from the phone's storage; WearWireTest `aForgetIsNeverTooOld` (after 7 hours, and after a clock that went back, only the "forget" comes back and is due); the watch obeys (row 1). The start of the app: ClearWatchTest `aForgetOfSevenHoursAgoGoesAtTheNextStartOfTheApp`, green in WATCH2 | PASS |
| 5 | E4 a new workout starts before the "forget" arrives | WatchLink.kt `writtenBefore`; WatchState.kt `onClear`; WorkoutStarted.kt `forget` | LinkTest `aNewWorkoutSurvivesTheForget` (6 orders, each with a kept set of the old and of the new workout; one buzz, one opening), `aRestThatTheWatchBeganSurvivesTheForget`, `aStartBeforeTheForgetOpensOnce`, `theOldRestEndsAlsoAfterTheForget`, `anOldForgetNeverComesBack` (new and stored). The phone: ClearWatchTest `aNewWorkoutWaitsBesideTheForget`. In all of them the "forget" has the higher number, as after a failed send | PASS |
| 6 | E5 another phone, another person or another install | WatchLink.kt `writtenBefore`, `erased`; WatchState.kt `onClear` | LinkTest `aForgetNeverTouchesAnotherPhone` (8 cases: began before or after, from a backup or not, new or stored; workout, rest, kept set, next set and one buzz stay); WatchLinkRuleTest `theForgetKnowsWhatWasBefore` (another install at 99, 100 and 101) | PASS |
| 7 | E6 an old app on one side | WatchSync.kt `apply`; WatchState.kt `onClear`; restCard.ts `clearWatch` | Old watch app: RED, `anEraseClearsTheWatch` stops at "the workout" (line 1300): the old app read the "forget", did not break and kept its copy. After its update: LinkTest `aWatchAppThatWasUpdated`, both sides. Old native part: eraseClearsWatch.test.ts "an older native part does not know it: nothing fails". An old phone app has no code that sends it | PASS |
| 8 | E8 a member without MettleUp Plus erases | WatchState.kt `KEPT_AT_CLEAR` (`lastLocked`); MainActivity.kt `calm` | WatchLockTest `anEraseLeavesALockedMemberInPeace` (`lastLocked` stays, no alerts question, the "nothing open" page; negative: a workout with no lock); the picture above. The test sets the heart question to "no" itself; read: heart rate, alerts, Alarms & reminders and steps all wait for `calm`, which is false while `lastLocked` stands | PASS |
| 9 | still works: a normal workout after an erase | WatchState.kt `onWorkout`, `onRest`; restCard.ts `clearWatch`, `syncWatchAccent` | LinkTest `anOldStateAfterTheForgetIsNotRead`, last part (the next workout opens the watch once, its rest runs) and `aNewWorkoutSurvivesTheForget` (the set can be logged, one buzz); all 48 tests of SetSenderTest (Done). Colour: eraseClearsWatch.test.ts "the next workout hands the gym's colour over again". Questions: `anEraseClearsTheWatch` "which questions were asked stays" | PASS |
| 10 | still works: the other erase steps | onboardingStore.ts `erase`; eraseDevice.ts `retryEraseLeft` | onboardingStore.test.ts, the 6 cases of "R-1270" (after the other failed steps; closed once more; stays open = not told and failed; "Try again", then kept); eraseClearsWatch.test.ts "it fails one time", "it fails two times", "what an erase left for the next start" (4 cases); eraseQuietRetry.test.ts ("Something went wrong." and "Try again" on the erase page, a text check) | PASS |
| 11 | Signing out on the phone | Nothing built, on purpose | eraseClearsWatch.test.ts "never tells the watch to forget" for account.ts and dataActions.ts. Read: only `erase` and the retry of an erase call the "forget"; `signOutAccount` and `deleteAccount` do not touch the open workout | PASS |

11 PASS (row 4 since 25 Dec 2026, row 1 since 27 Dec 2026).

## Every neighbour of the impact map

| Neighbour | Proof (CI for phone tests, WATCH for native ones) | Result |
|---|---|---|
| `erase`: "Erase all data", "Start over on this phone", "Delete my account" there, "Try again" | onboardingStore.test.ts (35), eraseQuietRetry (35), r704-erase-later-fixes (20) | PASS |
| The next start after an erase that left something | eraseLeftBehind (5), eraseQuietRetry, eraseClearsWatch (14) | PASS |
| Loading the demo, finishing the welcome | onboardingStore.test.ts "negative: nothing was erased, the demo was loaded ..."; demoSandbox (17) | PASS |
| States that wait over a restart of the app | WearWireTest: `theOutboxSurvivesARestartOfTheApp`, `aRestoreNeverOverwritesNewerStateAndDropsOldOrBadText`, and "5 hours ago: all, as before" | PASS |
| Rests, end buzz, "Workout saved", kept set, lock | LinkTest (72), SetSenderTest (48), WatchLockTest (10) | PASS |
| Opening the watch app at a start, its card | LinkTest, the opening cases; WorkoutStartedTest (3); K-start-on, K-start-off, K-start-same on the three pretend watches | PASS |
| The key list of the link | watchContract.test.ts (36) | PASS |
| Sign-out, delete only the account, the under-18 sign-out | Row 11; the under-18 way calls `signOutAccount` (read) | PASS |
| The dim screen, the screen diary | watchDiag.test.ts (24), AmbientDiagStoreTest (5); the dim checks on the three pretend watches | PASS |
| The gym's colour on the watch | Rows 1 and 9; BrandColourTest (8) | PASS |
| The live workout on the watch, its buttons that log on the phone | WearWireTest (51), ClosedAppDoneTest (6), WearLinkTest (4) | PASS |
| `ForgeRestModule`, `restCard.ts` | restCard.test.ts (10), all 152 tests of the phone's native part, the iPhone parity gate in job `check` | PASS |

## Tried to break it
- **Watch far away, watch app closed:** rows 3 and 1. No fault found.
- **The erase stops half way:** when wiping the storage fails, the watch is not told and the phone keeps its page (row 10). When Android ends the app between the wipe and the "forget", the phone is empty and the watch keeps its copy; nobody tells it later. The design names this limit.
- **They close the app at "Something went wrong.", without "Try again":** what stayed is written down only after "Try again" (`keepEraseLeft` stands behind `lastTry`). So the watch keeps its copy, as every other failed step keeps its part today. An old rule, very rare, not caused by this change.
- **A second erase:** by reading, it gets higher numbers and is obeyed; an empty watch loses nothing more. No test sends two different "forgets" to a watch that filled again in between.
- **A new member on the same phone right after:** the same as row 5.
- **A phone with no watch or no Wear OS:** the native part does not throw with the link paused (ClearWatchTest). The real erase: `ue`, two times.
- **Other stores on the watch:** all were listed. The two that stay hold no training data: `forgeai_watch_ui` (questions, news) and the bridging setting.

## Missing
1. E7, the step at the app's start: done, 25 Dec 2026, see row 4.
2. **`ue`:** done, 27 Dec 2026, run 52017411370.
3. **The real Bluetooth way and the 5 seconds:** no cloud run can show it. The 2-minute check in design.md is the only proof.

## Weak tests
- Also green on the old app, because it ignores the "forget": `aRestThatTheWatchBeganSurvivesTheForget`, `aStartBeforeTheForgetOpensOnce`, the new case in notifAudit.test.ts, and "the watch is not told" in onboardingStore.test.ts. `aForgetNeverTouchesAnotherPhone` was red only by its diary line. These tests guard against a "forget" that takes too much; they do not show that it works.
- The deletion of the diary's copy, on both sides, is proven only by a text check of the code: it says that the call stands there, not that the copy is gone.
- Row 11 is a text check too. It would also be green on the old code, which is right for a "nothing changes" scenario.

## Small find
The impact map does not name a fourth way to erase: the erase link on the sign-in page of a phone that has old workouts (SignFirst.tsx, `erase({ lastTry: true })`). It runs the same `erase`, so the watch is told there too. No repair is needed; one line in the map is.
