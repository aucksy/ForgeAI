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
