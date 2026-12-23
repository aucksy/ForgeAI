# Design: watch-weight-reps-always

Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = `apps/mobile/android/wear/src/test/java/com/forgeai/wear`.

## 1. The cause, in the code

`LogFlow.screen` (WEAR/WatchLog.kt) has this line before the set screen:

`ui.exDone && ui.phase != LogPhase.SENDING && snap.entry != null && snap.title.trim() != ui.doneExercise.trim() -> LogScreen.EXERCISE_DONE`

- `ui.exDone` becomes true in `SetSender.send` when the set sent is the final working set ("Set 3 of 3"). No weight is read, so a raised suggested weight has no part in it.
- `ui.exDone` becomes false only in `LogFlow.go` (the arrow or a swipe), `LogFlow.notSaved`, or the next set that the WATCH sends. A set that he ticks on the phone does not clear it. So the screen comes back after the rest of each set that he logs on the phone.
- The screen `ExerciseDoneScreen` (WEAR/LogScreens.kt) has no weight box, no reps box and no crown.

Red test on the old code: S1 and S2 in `SetSenderTest` (section 5) on the branch `lab/watch-first-old-fault`.

## 2. The change

1. `LogScreen.EXERCISE_DONE` goes away with its line in `LogFlow.screen`, `ExerciseDoneScreen`, `SWIPE_PX`, `LogFlow.go`, `LogActions.onGo`, the arrow of `RoundButton` (`arrow` parameter, `ARROW_LINE`, `ARROW_HEAD`) and `WatchCopy.NEXT_EXERCISE`. After it, `LogFlow.screen` ends with: named set (`snap.entry != null`) -> `NEXT_SET`, else `BETWEEN`.
2. `LogUi` loses `exDone`, `doneExercise`, `doneSets`. `LogFlow.sent` loses `lastOfExercise`, `exercise`, `sets`: `fun sent(ui: LogUi, rowKey: String, now: Long): LogUi`. `SetSender.send` loses `val last`.
3. `LogUi` gets one field, `exercise: ExerciseNow = ExerciseNow()`:

```kotlin
/** R-873: the exercise the phone names now ([LogFlow.named]), for the words "New exercise". */
data class ExerciseNow(
  /** The start time of its workout. */
  val of: Long = 0L,
  val name: String = "",
  /** The set on which it was named first: "Set 1", "Warm-up 1". */
  val first: String = "",
  /** Every exercise named in this workout. */
  val seen: Set<String> = emptySet(),
  /** Named for the first time, after another exercise. */
  val isNew: Boolean = false,
)
```

4. Pure functions in `LogFlow` (`LogMath.setName("Set 1 of 4")` = "Set 1": the part before " of "):

```kotlin
fun named(ui: LogUi, snap: WatchState.Snapshot): LogUi {
  if (!snap.workoutActive) return ui.copy(exercise = ExerciseNow())
  val name = snap.title.trim()
  if (snap.entry == null || name.isEmpty()) return ui
  val was = if (snap.workoutStart == ui.exercise.of) ui.exercise else ExerciseNow(of = snap.workoutStart)
  if (name == was.name) return ui
  val isNew = was.seen.isNotEmpty() && name !in was.seen
  return ui.copy(exercise = ExerciseNow(was.of, name, LogMath.setName(snap.next.set), was.seen + name, isNew))
}

fun newExercise(ui: LogUi, snap: WatchState.Snapshot): Boolean =
  ui.exercise.isNew && ui.exercise.name == snap.title.trim() &&
    LogMath.firstSet(snap.next.set) && LogMath.setName(snap.next.set) == ui.exercise.first
```

5. `MainActivity.onSnapshot`: `logUi = LogFlow.named(logUi, snap)` straight before the line with `LogFlow.fromPhone`. It runs for each item of the phone, on any screen, also in a rest.
6. `NextSetScreen`, the row with the set line: when `LogFlow.newExercise(ui, snap)` and the small chip (`LogMath.showsWarmChip`) is not drawn, a `Line(WatchCopy.NEW_EXERCISE, ...)` stands first in the row, with the size and line height of the set line, `FontWeight.Bold`, colour `ink.acc`, tag "newExercise". Then a gap of 6 px, a grey `Line("·", ...)` and a gap of 6 px before a plain set line; a gap of 8 px and no dot before the warm-up pill. The set line itself (tag "setLabel") does not change.
7. `WatchCopy.NEW_EXERCISE = "New exercise"`.
8. **"Not saved" goes when he logs that set on the phone** (critic, find 3). Today it stays, also over the next rest, because `sentKey` is empty after a refusal. New: `fun movedOn(ui: LogUi, old: WatchState.Snapshot?, snap: WatchState.Snapshot, now: Long): LogUi`: when `ui.phase == NOT_SAVED`, `ui.sentKey` is empty, `old` is not null and the workout closed or the key of the named row changed between `old` and `snap`, it gives `dismiss(ui, now)`; else `ui`. `MainActivity.onSnapshot` calls it before `named`. With a `sentKey` (no answer in time) the rule of today stays: a late answer shows "Saved".
9. **A late second tap on Done** (critic, find 4). The arrow stood where Done stands and took such a tap. New: `SetSender.doneTapped` does nothing in the first second after "Saved" (`LogMath.DONE_WAKE_MS = 1_000L`, `savedAt > 0` and `now - savedAt in 0 until 1000`). With a rest nobody can meet it: the rest screen is there.
10. `LogMath.setsDone` has no reader any more and goes, with its test line; the comments at the top of WatchLog.kt and LogScreens.kt lose "Exercise done".

The stack keeps its height (no new row), so nothing on the screen moves.

**Known limits:** an exercise that comes back in the same workout does not say "New exercise". When the watch app starts in the middle of a workout, the words are missing until the next change (W9). When he swaps the first exercise before its first set, the new one says "New exercise". While "Not saved" shows, a warm-up that he adds, or an exercise that he deletes or moves on the phone, also takes "Not saved" away: his numbers stay in the boxes. When the watch builds its screen again in the same moment as the phone moves on, "Not saved" stays until OK. As today and not in this change: with the phone out of reach, a tap on the bottom line of the rest screen leads to "Phone not connected"; a dim "Rest over" can stay up to a minute, until the watch draws again.

## 3. Each screen has a job

A workout is open and the watch logs sets. "Boxes" = he can set weight and reps there.

| Screen | When | His job there | Leaves by itself? |
|---|---|---|---|
| Next set | A set is named, nothing else below holds | Boxes, Done | No |
| How hard was it? | "Track RPE" is on, after Done | Pick the effort | Yes, 4 seconds |
| Rest | A rest runs | Wait; -15s, +15s; a tap on the bottom line opens the set | Yes, at the end |
| Rest over | The rest ran to its end | See that it is time | Yes, 5 seconds |
| Not saved | The phone did not take the set | Read it, OK; his numbers stay | New: yes, when the phone names another set or the workout closes. Else no: he must know it |
| All sets done | No set is left | Go to the phone and finish | No |
| Lock (MettleUp Plus) | The free month is over and he did not buy | Read what to do | No, as today |
| Questions for heart rate, alerts, steps | Never in a workout with set logging, but alerts can come first | Allow or Not now | No, as today |
| Phone not connected | No rest runs and the phone is out of reach: a set could not be saved | Bring the phone near | Yes, when it is near |
| ~~Next exercise~~ | ~~The final set of an exercise was logged on the watch~~ | ~~None: it repeats the rest screen and the set screen~~ | ~~No~~ |

## 4. Source of truth and refresh

The phone names the exercise, the set and its numbers in each item. The watch keeps only the two names, in the memory of the app. A retry sends nothing new. No setting, no storage, no message changes.

## 5. Test cases

In `SetSenderTest` (the real sender, the pretend phone `FakePhone`, a clock that the test moves), with the same text on the old code and on the new code. After Done and the effort the test calls `LogFlow.confirmed`, as `MainActivity` does when the phone names the next row.
- **S1 (W1, W2):** `theNextExerciseOpensAtItsWeightAndReps`: the final set of Bench Press is saved, Incline Press comes with a higher, an equal, a lower and an empty weight. All four answers are collected and compared at once. Old code: all four are EXERCISE_DONE. That proves that the weight has no part in it.
- **S2 (W3):** `setsTickedOnThePhoneLeadToTheNextBoxes`: set 1 and set 2 of Incline Press are ticked on the phone. Old code: EXERCISE_DONE three times.

In `SetSenderTest`, new code only:
- **S4 (W4):** a rest from the phone, then `WatchState.skipRest`: the boxes of the new exercise.
- **S5 (W5):** no rest; a second `doneTapped` while the set is on its way, and one 900 ms after "Saved": one message only. 1,000 ms after "Saved" Done works. The same with the effort question answered by Skip while the phone ticked the set.
- **S6 (W2):** the box holds 25 kg, he turns it to 22.5 kg, Done sends 22.5 kg.
- **S7 (W11):** the phone refuses the set ("Not saved"); he ticks it on the phone: the next set's boxes. The workout closes while "Not saved" shows: the next workout starts at its boxes. With no answer in time and a late row: "Saved", as today. "Not saved" stays when the phone sends the same row again.

In `WatchLogTest`:
- **S3:** a loop over weight (empty, 0, 22.5), reps (empty, 8), set line ("Set 1 of 3", "Set 3 of 3", "Warm-up 1 of 2", "Set 3 of 3 · drop") and the phases IDLE and SENDING: with a named set and no rest the screen is `NEXT_SET`.
- **N1 (W1, W3, W6):** Bench 3 of 3, then Incline 1 of 3 = true; Incline 2 of 3 = false; superset A1, B1, A2, B2: true only at B1.
- **N2 (W7):** "Warm-up 1 of 2" = true, "Warm-up 2 of 2" and "Set 1 of 3" after it = false.
- **N3 (W8):** a second workout with another start time, with and without a closed item between them = false.
- **N4 (W9):** an empty `LogUi` at "Set 1 of 4" of the third exercise = false.
- **N5:** an item with no set named ("All sets done", title = the workout's name) changes nothing.
- **N6:** "Set 1 of 3" becomes "Set 1 of 4" (he adds a set) = still true. He unticks a set of Bench Press and the phone goes back to it = false.

Pictures (`WatchLogRenderTest`, all sizes, bright and dim): L10 becomes "L10-new-exercise" (Incline Dumbbell Press, set 1 of 3, 22.5 kg, 11), L22 becomes "L22-long-name-new-exercise" (the two-line name), new "L48-new-exercise-warm-up" (the pill) and "L49-new-exercise-tip" (with the tip line). Each checks the text whole, no overlap, and the Done button at its usual place.

## User states

| State | Applies? | Where |
|---|---|---|
| New member, empty history: boxes are empty | Yes | S1, S3; F1 of `watch-first-sets` |
| Raised, equal, lower, empty suggested weight | Yes | W2, S1 |
| All sets on the watch; a part on the phone; the final set on the phone | Yes | W1, W3 |
| Superset, warm-up, drop set | Yes | W6, W7, S3 |
| First exercise; second workout on the same day; watch app started again | Yes | W8, W9 |
| No rest time | Yes | W5 |
| "Not saved", then the set logged on the phone | Yes | W11 |
| Dim screen | Yes | W10 |
| Kilograms and pounds, reps only, timed set | Yes: the set screen is the same as today | WatchLogRenderTest |
| Old phone app | Yes | still works: an old phone app |
| Locked without MettleUp Plus, signed out, no gym | No: the lock comes first and no set is named | WatchLockTest |

## Who sees what

| Who | What he sees | What he can do |
|---|---|---|
| Member with the new watch app | After each rest the boxes of the next set; "New exercise" on the first set of the next exercise | Change weight and reps and tap Done at once |
| Member with an old watch app | "Next exercise" with the arrow, as today | Tap the arrow, as today |
| Locked member | The lock screen | The same as today |
| Member without a watch, iPhone member, gym, HQ | Nothing new | The same as today |

## Other side

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member logs the final set on the watch | His phone | The set ticked, the rest, the next exercise | The message of today | As today |
| Member ticks a set on the phone | His watch | The rest, then the boxes of the next set | The item of today | As today, 2 seconds or less |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| LogFlow.screen | The rest after the final set, with the next name (R-355) | still works: the rest after the final set | WatchNextExerciseTest `theLoggingFlowFollowsTheNextExercise` (changed), WatchLogTest `theScreensFollowTheState` |
| LogFlow.screen | "Rest over" for 5 seconds | still works: "Rest over" | WatchLogTest; picture L09-rest-over |
| LogFlow.sent, SetSender.send | A final set ticked on the phone in the effort question (`watch-and-phone-agree` D4) | still works: the final set is ticked on the phone in the effort question | SetSenderTest `theLastSetTickedOnThePhone` (its screen line changes to NEXT_SET, Squat) |
| LogUi, LogFlow.notSaved | His numbers after "Not saved" (R-1164) and from the phone (R-689) | still works: his numbers | FirstSetPathTest, WatchR689Test, SetSenderTest (run again) |
| MainActivity.onSnapshot | A late answer turns "Not saved" into "Saved" | still works: a late answer after "Not saved" | SetSenderTest S7; WatchLogTest `noAnswerKeepsTheKeySoALateConfirmStillCounts` |
| LogFlow.screen | The end of the workout | still works: all sets are done | WatchNextExerciseTest (its last case), FirstSetPathTest `thePathToItsEnd` |
| Next set screen, the set line | The tip on the first set (R-455) | still works: the tip on the first set of an exercise | WatchLogRenderTest L49; the tip tests in WatchLogTest |
| LogFlow.screen | An old phone app that sends no boxes | still works: an old phone app | FirstSetPathTest `anOldPhoneAppStaysAsToday`; WatchLogTest |
| RoundButton | The Done button of the set screen | none: Done keeps its size, place and spoken name; only the arrow variant goes | none: WatchLogRenderTest (all set pictures compared with the run before) |

## Cloud time

It goes with `f378-watch-rest-screen` in one watch run (1 machine for about 21 minutes, then 3 machines for about 28 minutes). The red test runs on `lab/watch-first-old-fault`, in the run that waits there already. No phone round.

## What stays unproven in the cloud

The real Bluetooth way between a phone and a watch. His 2-minute check covers it.

## The owner's 2-minute check (after the release, with his watch)

1. Start a workout with two exercises. Log all sets of the first one on the watch.
2. Wait until the rest is over. The watch shows the second exercise with its weight and reps. Turn the crown: the reps change.
3. Tick set 1 on the phone. After the rest the watch shows set 2 with its weight and reps.
