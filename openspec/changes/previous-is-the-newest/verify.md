# Verify: previous-is-the-newest (F350, R-1151)

Not verified yet. The PASS rows (task 4.6) are written by a fresh helper after the CI run and the phone runs.

## Impact scan of the build (task 4.3, 24 December 2026)

`impact_scan.py` on the five changed app files. Direct users:


### src/tracker/db/historyScope.ts

- Used by (10): src/app/settings/index.tsx, src/app/settings/workout-choices.tsx, src/tracker/components/WorkoutPrefsCard.tsx, src/tracker/db/exerciseHistory.ts, src/tracker/db/exercisePrefs.ts, src/tracker/db/progressionHistory.ts, src/tracker/db/routineRepo.ts, src/tracker/services/coachTargets.ts, src/tracker/services/volumeService.ts, src/tracker/store/activeWorkoutStore.ts

### src/tracker/store/activeWorkoutStore.ts

- Used by (69): src/app/(tabs)/workout.tsx, src/app/_layout.tsx, src/app/calendar.tsx, src/app/exercise/[id].tsx, src/app/library/new.tsx, src/app/quick.tsx, src/app/routines/[id].tsx, src/app/routines/view/[id].tsx, src/app/session/active.tsx, src/app/session/add-exercise.tsx, src/app/session/pick.tsx, src/app/today.tsx, src/app/workout/start.tsx, src/components/UpdateLine.tsx, src/components/UpdatePrompt.tsx, src/components/WatchUpdatePrompt.tsx, src/components/settings/BackupCard.tsx, src/components/settings/BackupFilePanels.tsx, src/lib/updateStore.ts, src/onboarding/store/onboardingStore.ts, src/plan/PlanNotice.tsx, src/plan/planSync.ts, src/shop/CheckInScreen.tsx, src/tracker/clips/clipFs.ts, src/tracker/components/EntryBar.tsx

### src/tracker/services/coachTargets.ts

- Used by (9): src/ai/localCoach.ts, src/ai/tools.ts, src/app/(tabs)/workout.tsx, src/app/today.tsx, src/tracker/components/ExerciseKgRow.tsx, src/tracker/services/dashboardPhase2.ts, src/tracker/services/keptData.ts, src/tracker/services/todayGoalService.ts, src/tracker/store/targetStore.ts

### src/tracker/store/targetStore.ts

- Used by (6): src/app/session/active.tsx, src/tracker/components/EntryBar.tsx, src/tracker/components/ExerciseLogCard.tsx, src/tracker/services/restDoneRun.ts, src/tracker/services/workoutPresence.ts, src/tracker/store/activeWorkoutStore.ts

### src/tracker/db/exercisePrefs.ts

- Used by (2): src/app/routines/[id].tsx, src/tracker/store/activeWorkoutStore.ts

New neighbour: the AI coach (`src/ai/localCoach.ts`, `src/ai/tools.ts`) reads `getTodaysWorkoutWithTargets`, as Up next does. It is in design.md and the spec now. `src/tracker/services/keptData.ts` only empties the Target memory. The other users were in the design already, or use the store without its previous numbers.

## Runs on the laptop (small runner, not vitest; 24 December 2026)

| Test | Before | After |
|---|---|---|
| test/db/f350PreviousReal.test.ts | 18 of 30 | 30 of 30 |
| test/tracker/r951ActiveWorkout.test.ts | 21 of 24 | 24 of 24 |
| test/db/historyScopeReal.test.ts (a copy that skips the settings storage) | not run | 15 of 15 |
| test/tracker/historyScope.test.ts (the same kind of copy) | not run | 10 of 11; the last one needs the real settings store |
| test/db/r727PreviousFallback.test.ts (copy) | not run | 21 of 21 |
| test/db/warmupPreviousReal.test.ts (copy) | not run | 8 of 10; the other two need a fixed clock |
| test/db/targetSettingsReal.test.ts (copy) | not run | 4 of 4 |
| test/tracker/r698LooseReal.test.ts | not run | 6 of 6 |
| test/db/pauseWorkoutReal.test.ts | not run | 7 of 7 |

---

# Verify: previous-is-the-newest

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker B, 29 Dec 2026 00:40 IST, built nothing

R = phone round 52311252438 (picture opened). C = cloud check 52273798018, job "mobile" (test file seen green in the log, test read). F350 = apps/mobile/test/db/f350PreviousReal.test.ts (43 tests, real database, green).

| Scenario | Grade | Proof |
|---|---|---|
| The owner's report of 21 December 2026 | PASS | F350 "his case" (2 tests: 80 kg of the newest workout, also when the file was imported first). R rel-r951-07-machine-added: Machine Lat Pulldown with a 105 kg record of 2024 in the routine shows 80 x 10, 10, 9 and "Previous: 14 Dec · R951 Pull Day". Its newest workout is a named one; a line that ends in "Morning workout" is in no picture |
| Two routines, two exercises at once, or a swap | PASS | F350 "both of his reports in one history", "two exercises added at once, and an exercise swapped in" |
| An exercise of the routine with an own number of 2024 | PASS | F350 "an exercise of the routine itself, two years after its own last time". R rel-r951-02-same-routine-newest |
| Own number of 3 weeks ago, or of 5 weeks ago for an added exercise | PASS | F350 "own number of 3 weeks ago keeps it"; "own number of 5 weeks ago ... Any workout shows the newest" (Target too) |
| Exactly 8 weeks | PASS | F350 "exactly 8 weeks: day 56 ... day 57" |
| The old workout is the only one, or the exercise was never done | PARTLY | F350 "an old number that is the only one is still shown, and an exercise never done is blank". R rel-r727-03-band-pull-blank: no line. The words with the year, "Previous: 17 Dec 2024 · Pull 2", are in no picture and no test that I found |
| An old workout is edited | PASS | F350 "an old workout is edited: the newest number before that day"; "the routine of now decides ... counted back from that day" |
| The second card's own sets are 12 or more workouts back | PASS | F350 "12 workouts with it once since" (both settings; at the start and added twice; PREVIOUS, Target, box) |
| The second card's own sets are fewer than 12 workouts back | PASS | F350 "11 workouts since" |
| Only the second card is old | PASS | F350 "the age is the exercise's, not the card's" and "Up next and the AI coach name the same last time for both cards" |
| Target and weight box of a machine | PASS | F350 "a machine: the Target, the weight box, the notification and the watch". R rel-r951-08-machine-ticked, rel-r951-09-machine-notification: "Set 2 of 3 · 80 kg × 11" |
| A machine never done in this routine | PASS | F350 "a machine never done in this routine" (box and watch empty) |
| A member without suggested weights | PASS | F350 "a member without suggested weights" |
| An assisted machine without a Target | PASS | F350 "an assisted machine with no Target, done here long ago: no 0 kg" |
| Pounds | PASS | F350 "pounds: the newest number, and the box, the notification and the watch show the Target in lb" |
| The newest workout replaces the old one (note) | PASS | F350 "added, and an exercise of the routine itself: the note of the newest workout" |
| The newest workout has no note | PASS | F350 "the newest workout has no note: no note" |
| An easy week and only warm-ups after the newest workout | PASS | F350 "an easy week and only warm-ups after it" |
| No ticked set | PASS | F350 "a card with no ticked set reads PREVIOUS again" |
| A ticked set | PASS | F350 "a card with a ticked set keeps its numbers, the Target too" |
| "Done" pressed while the app was closed | PASS | F350 "Done was pressed on the notification while the app was closed" |
| The history cannot be read | PASS | F350 "a history that cannot be read holds the workout for 3 seconds in all" (the card is there) |
| The member opens "Previous numbers" | PASS | R rel-r951-01-same-routine-setting: read word by word, equal to the scenario |
| still works: the setting page, body-weight moves and renaming a routine | PASS | C db/historyScopeReal "the choice is frozen at the start", "A3: renaming a routine keeps its imported history"; tracker/r136BodyWeightScope (7 tests) |
| still works: an added exercise keeps this routine's own fresh number | PASS | F350 "added, and this routine has its own number" (35 days against 4 days: the same rule, the harder case); tracker/r698LooseReal R1 |
| still works: the routine's own recent number, first time in a routine, and warm-up and drop rows | PASS | F350 "own number of 3 weeks ago"; db/r727PreviousFallback rows 2, 3, 11, 11b. R rel-r727-02 |
| still works: an edit shows only numbers before that day | PASS | F350 "an old workout is edited"; r727PreviousFallback row 8 |
| still works: ticked sets, typed numbers and a paused workout, opened again | PASS | C db/pauseWorkoutReal "a restart while paused stays paused"; F350 "a ticked set". R rel-r951-l-reopened ("3 sets done"), rel-r951-l2-after-turn-screen-off-killed ("990 kg lifted · 3 sets", 30 × 11 × 3) |
| still works: a routine's own note, and a cleared note stays away | PASS | Regraded by a second checker, 29 Dec 2026. Run 52273798018: routinesHevyReal "Start builds exactly those rows" (the routine's own note shows); realRepos "a later workout with no note stops the note carrying"; f350PreviousReal "the newest workout has no note" = no note (a cleared note is saved as no note). f350 lines 492-503 alone prove only a note of the routine's workouts |
| still works: no note goes away outside this fault | PASS | F350, the 4 tests under "no note goes away outside this fault" |
| still works: Up next, the start screen and the Profile goal | PARTLY | F350 "Up next and the AI coach name the same last time" proves Up next. The start screen and the Profile goal are not shown for this rule |
| still works: the AI coach names the same Target as Up next | PARTLY | F350 tests the one function that both use, and only for a routine with its own number. A coach answer after the fall to the newest workout is not tested |
| still works: the notification card, the watch and the finish screen | PARTLY | R rel-r951-09 (notification 80 kg × 11, as the card); F350 (watch box). The finish screen is not shown for it |

## Screen finds

| Screen | What | Picture | Bad |
|---|---|---|---|
| Workout, an exercise that is new in the routine | PREVIOUS is 30 × 9, 8, 7 and the boxes suggest 11 reps for each set, with no Target box and no reason. In the next picture set the same exercise has its Target box. Check if the box was only late (the picture is 14 seconds after the start) | rel-r727-02-curl-previous-from-pull-day | middle |
| Previous numbers | The line under "Same routine" is 9 rows of small text. True, but heavy for a first reader | rel-r951-01-same-routine-setting | small |
