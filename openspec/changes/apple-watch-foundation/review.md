# Review: apple-watch-foundation

Reviewer: goldfish-critic, 23 Dec 2026, round 1. Answers by the planning helper, 23 Dec 2026; each find was checked in the code of origin/main first.
No find was rejected. Three were answered with a change of detail (8, 12, 13); one is still unproven (14).

| # | Size | Find | Answer | Where changed |
|---|---|---|---|---|
| 1 | Blocker | A failed save leaves the row ticked in memory; the retry says "already" and the watch deletes the set | Right. `flushDraft` returns at once when nothing is marked as changed, and hides a failure (`activeWorkoutStore.ts` 797-821). Now `writeQueueIdle`, then a read-back from the database for `saved`, `already` and `differs` | tasks 4.5; design 3 "Custody"; scenario "the save fails" |
| 2 | Blocker | Ticked on the phone, finished, then the watch copy is offered as "Add it" | Right. Finished sets hold no row id (`draftSets.ts` 103-128). New local table `watch_workouts` keeps the rows of each workout; "Save them" is told from the number of saved sets | tasks 4.1, 4.2; design 3 and 4; scenario "ticked on the phone, finished, then the watch copy arrives" |
| 3 | Blocker | An unreadable saved workout gives the final answer "noWorkout" | Right (`activeWorkoutStore.ts` 2266-2268, 2333). `noWorkout` only after both reads worked and found nothing; also waits while Finish is saving | tasks 4.2, 4.5; scenario "the saved workout cannot be read at start" |
| 4 | Major | A late set stops the rest that runs now | Right (`restTimerStore.ts` 190-196). `afterTick` gets `'leave'` and `'stop'`; "newer" counts phone ticks. The "over" count is put back too, because `noteTick` clears it (line 206) | tasks 4.3, 4.5; scenario "a late set leaves the running rest alone" |
| 5 | Major | New member with the phone away gets one row | Right (`livePlan.ts` 78-81). Own list `rowsAhead` that goes on with empty numbers; `livePlan.ts` not edited | tasks 4.4, 2.5; scenario "new member with no earlier numbers" |
| 6 | Major | New table and plugin turn the checks red | Right. Two tables in `TABLES_LEFT_OUT`, the key in `META_LEFT_OUT`, the callers of the table maker named, the plugin in the parity list | tasks 4.1, 3.3 |
| 7 | Major | "Uploads as before" has no proof | Right. One signed export with the switch off, never uploaded; entitlements compared with the newest TestFlight run | task 5.5; build spec |
| 8 | Major | The package's own iPhone part may enter normal builds | Right about the part: its `expo-module.config.json` lists `ExtensionStorageModule`. Installed only inside the workflow; probe P7 tests it. When P7 = no our own plugin makes the target, so `package.json` is untouched in both cases | tasks 1.1, 1.3, 3.2; design 6 |
| 9 | Major | P3 = no can never be archived | Right. Then slice 1 stays on its branch until the real-watch check, and the scenario allows a real pair | design 6; task 6.3; scenario "paired simulators" |
| 10 | Major | 5.4 does not prove "phone away, three sets wait" | Right. The iPhone simulator is shut down, three sets are logged, then it starts again | task 5.4 |
| 11 | Major | 45 s and 60 s count as the same | Right (`setTick.ts` 53-66). Seconds and metres are compared too | task 4.2; scenario "timed set with another time" |
| 12 | Minor | The signing probe copies too few lines; P6 tests one road | Right, with one change: lines 47-64 stay out. Line 64 runs the iPhone release check, which could stop the probe for a reason that has nothing to do with signing. P6 now tests both roads, both ways | tasks 1.2, 1.4 |
| 13 | Minor | No sign-out scenario; the demo skips the erase step | Right (`dataActions.ts` 430-431). No edit in `dataActions.ts` is needed: the wipe deletes every meta key that is not kept (line 323), so the table maker empties both tables when its key is gone | task 4.1; four new scenarios |
| 14 | Minor, suspected | Deleting the iPhone app loses waiting sets | Written down as an accepted loss, marked NOT KNOWN: no Apple page read says it | design 3 "Known loss" |
| Cut | | Rest buttons, `minV`, the set's `link` | Cut from version 1. The rest buttons come with the screens | design 2.1, 2.2; tasks 2.1, 2.6 |

## Found while answering

- A push to `lab/**` starts a whole phone try-out round (`qa-tryout.yml` line 11). Both branches are now `try/...`, which `ci.yml` line 11 also leaves alone.
- `backupCoverage.ts` was not in the list of files the main manager said yes to. Task 4.1 waits for that yes.
