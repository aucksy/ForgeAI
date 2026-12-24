# Code review: watch-numbers-carry

Fresh reviewer, 24 Dec 2026, diff 27bfbe151..b55bc44c9. Read only: nothing was compiled and no test was run. The rule `carried` was copied to a small script and worked through all 37 lines of the table.
Short names as in design.md (JS, REST, WEAR, RESTTEST).

## Finds

| No. | P | Place | Order of events | What the member sees | Smallest repair |
|---|---|---|---|---|---|
| 1 | P2, fix before the release | REST/RestCard.kt `doneLog`; JS/workoutPresence.ts `catchUp` (the `adopt` branch); JS/restDone.ts `decideRestDone`, branch `if (req.log)` | Phone app closed. They log set 1 with 62.5 x 8, so the rest's button gets `log` 62.5 x 8 for set 2. In the same rest they open the phone app and type 50 x 10 in set 2. The app adopts the rest with `showRestCard(...)` without its last argument, so `doneLog` stays. They tap "Complete set" in the watch's rest notification. | Set 2 is saved with 62.5 x 8 and the typed 50 x 10 is gone, with no word. Before this change the button carried `values`, the app compared them with the row, and it opened the set in place of saving it. Also with nothing typed: in C2 the open app and the watch page show 57.5 x 9 and the button saves 57.5 x 8. The same happens when the app is closed again in that rest (`OfflineTick.run` takes the old `log`). | When the living app posts its own row, that row replaces the numbers. In `ForgeRestModule.kt`, `showWorkoutCard` and `hideWorkoutCard`, after the call of `WorkoutCard` (outside its lock): when `RestCard.doneTarget(c)` has a `log` and `done` names the same workout, exercise and set, call `setDoneTarget` with the `open` and `values` of `done` and no `log`, then `WearSync.rest` for the rest that runs. It must be the same set: a post before the queued sets are saved still names set 1. Test: target with `log`, then the app's row: `doneTarget(ctx)?.log` is null and `values` are the app's. |
| 2 | P4 | WEAR/WatchState.kt `onRest`, the new `skipStart` check | They end the rest on the watch, the message "end" is lost, they tap "+15" on the phone (the watch counts down again), then "-15" on the phone. The item has the same start and the old end, so it is ignored although that rest runs again. | The watch counts 15 seconds too long and buzzes 15 seconds late. | Add `cur?.startedAt != startedAt &&` before the new `sameEnd`: only a rest that does not run here can be "ended here". Both new tests stay green. |
| 3 | P4, no repair needed | The same place | Two times "-15" and then the end, all within a second. The phone's answer to the first "-15" ends 15 seconds after the end that the watch stored, more than 7.5 seconds. | The countdown can come back for a moment, until the message "end" is worked off. The same as before this change. | None, or note it under "Known limits". |

No P0, no P1.

**Answer to find 1:** repaired (task 2.7, scenario N12), as proposed. Each post of the app's card calls `RestCard.followApp`; the pure `appTarget` decides, only for a button with a `log` and the same workout, exercise and set. One difference: a typed 50 x 10 is saved by the button in place of opening the set, because the app compares the hint, not the typed number, and a typed number wins, as in each rest that the app starts.

**Answer to find 2:** repaired (task 2.8, scenario M3), as proposed: the check counts only for a rest that does not run here.

**Answer to find 3:** accepted, as before this change; it stands under "Known limits" in design.md.

## Answers

**1. Can a number be saved that nobody saw?** With the phone app closed: no. `nextRow` writes the same numbers to the boxes (`entry`), the words (`goal`, `text`) and `Next.log` from one object (OfflinePlan.kt, `withNumbersAbove`). A changed row is `open` with `values` null, so a Done without numbers is refused (`WearWire.parseDone`, `log == null && open`). The phone's cards have no "Complete set" (RestCard.kt `post`, WorkoutCard.kt `post`), and neither has the watch's "Rest is over" (RestAlerts.kt `postOver`). The rest notification itself shows no numbers, only the set, as before. With the phone app opened during the rest: yes, an older number than the one on the screen, find 1.

**2. Locks.** No deadlock found. `sendLock` is taken only in `sendDue`. Inside it: `takeDue`, `failed` (lock of WearOutbox), `WearLink.next` (its own lock), `scheduleRetry` (posts to a handler). None of these asks for OfflineTick, RestCard or WorkoutCard. The listeners of the put run later on the main thread and take only the lock of WearOutbox. `run` holds OfflineTick and then takes RestCard and WorkoutCard, the order of the old code; the new branch FIXED keeps it. On the main thread there is one small file write for each item, as before; at worst it also waits for the same write of another thread.

**3. The button of the rest.**

| After | Right numbers? | Why |
|---|---|---|
| A changed set | Yes | `target` is made after `nextRow`, with `next.open`, `next.values`, `next.log` |
| A correction | Yes, also back to the planned numbers | Branch FIXED sets the target and sends the rest again; `putString("doneLog", null)` takes the old numbers away |
| The end of the exercise | Yes | The first set of the next exercise has no `from` to this one, so `log` is null |
| "+15 s", "-15 s" | Yes | `add` and `sub` leave the done keys; `WearSync.rest` reads them again |
| The end of the rest, the end of the workout | No button is left | `forget` clears all keys; the watch removes the card |
| The phone app was opened in that rest | **No** | Find 1 |

**4. The table.** All 37 lines: the rule gives the `closed` weight and reps. The 8 cases of the plan with a difference (C2, C4, C8, C13, C19, C21, C22, C29) and `corrected`, so 9 lines, have a `simpler` sentence, and each one names the real reason. Pyramid up (C16 to C19) and down (C20 to C22), lb (C27), bodyweight (C12, C13), added weight (C23, C24) and the own drop set were part of it. The `open`, `plan` and `from` values come from the app's rule and were not run here; numbersCarry.test.ts proves them in the cloud.

**5. Will it compile, will the tests be green?** By reading, I expect yes; the cloud run has to prove it.
- Kotlin: null types, smart casts, the Long and Double sums, `put` with `Double? ?: NULL`, `getLong` on goal and least (never null when read), the default arguments of `Next` and `DoneTarget`, and the visibility of `Changed` are right. `JSONObject` is not used in WearSync.kt any more, so taking out the import is right.
- TypeScript: no `exactOptionalPropertyTypes`, so `beat: undefined` is allowed. livePlan.ts now loads the store at run time; liveCard.ts did that already, and there is no import circle (restDoneRun takes only a type from livePlan).
- Mocks: the three stand-ins of `restDoneRun` have `rowCarry: null`. phase2RestPresence and restCard replace the store without `carriedForSet`, but their workouts have no start time or no exercises, so `livePlan` returns before it is read.
- Old tests of the old rule: firstSetNative is adapted, and its new pattern still forbids `show`, `clear` and `setAllDone`. No other test reads the changed text. The old watch tests that end a rest never send the same start again and expect a countdown.

**6. Phone app open, updates, old watch.** The rests that the open app starts itself are the same: `setDoneTarget` of the app gives no `log`, and `restRow` then writes the text of before. The plan has more fields, and nothing else of the card changes. The exception is a rest that began with the app closed: find 1. An old plan has no `carry`, so a row with numbers stays as planned. An old rest has no `doneLog`, which reads as null. An older watch app sends the row back unchanged, and `parseDone` read `log` before this change.

**7. Superset, sets changed on the phone, typed rows.**
- Superset: the numbers are looked up by exercise and set in the whole queue, so A2 takes A1 with B1 in between. A correction counts only for the newest set, as before.
- A set added or deleted on the phone: the app must be open for this, and it posts a new plan. Sets that are ticked by then are not in `shown`, so the next row shows the app's numbers and has no `from`. A button for a deleted set saves nothing (`stale`).
- A row typed on the phone before the app was closed: `aboveOf` returns null, so it keeps its numbers. Typed during a rest that began with the app closed: find 1.

## Not checked
Compiling, all test runs, the phone part uf510, real Bluetooth, and the 30,000 random workouts of design.md.
