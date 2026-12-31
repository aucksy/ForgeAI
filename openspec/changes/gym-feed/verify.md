# Verify: gym-feed (F153, R-1402)

Only the database part so far. Nothing is live. The scenario rows come with task 4.6.

## Speed (task 1.12)

Run 52950050190 of the database try-out, 31 Dec 2026, on commit 288256df6: `supabase/tests/0239_gym_feed.sql` RESULT PASS, 412 checks. Red without the file, green with it, green a second time, red after the undo, green again; then every other database test green, and `0238_ranking_own_places.sql` (16 checks) green with the file and after the undo.

| What | Measured | Limit (no fixed milliseconds: TF-610) |
|---|---|---|
| Import of 2,000 people and 2,000 plans, feed triggers off | 916 ms | |
| The same import, feed triggers on | 1,003 ms | twice the line above |
| One `member_feed` with `own`, 300 sharing and 10,000 posts | 85.8 ms (middle of 87.3, 84.4, 85.5, 85.8, 93.4) | a quarter of the first line |
| One `member_ranking`, the same gym | 73.4 ms (middle of 73.4, 72.9, 75.9, 74.2, 72.1) | a quarter of the first line |

Also printed, without a limit: a change of 2,000 plans with 300 sharing took 971 ms.

These numbers are from the cloud machine, not from the live server. After live step 1, one `member_feed` of the test gym is timed five times and stands here beside them.

## How a workout is saved (task 2.8, read in the code on 31 Dec 2026)

- **Phone:** `src/app/session/active.tsx`, `onFinish` (the one call of `finish`) -> `activeWorkoutStore.finish` -> commit -> `phoneAfterWorkout`.
- **Notification of the open workout** (`modules/forge-rest`, `WorkoutCard.kt`): it has no button since 5 Dec 2026. "All sets done · Finish" is only its text; a tap opens the app on the open workout. The save is the one of the phone.
- **Watch** (`android/wear`, `WatchActions.kt`): it sends done, skip and time changes, no finish. It says "Tap Finish on your phone". A set from the watch goes into the open workout (`restDoneRun.ts`, `tickFromWatch`); the save is the one of the phone.
- **Past workout and saved edit:** `activeWorkoutStore.ts`, both end in `phoneAfterWorkout` after the commit. **Delete:** `workoutDelete.ts` and `prRebuild.ts`, both end in `phoneAfterDelete`.
- **No event:** import (`importWrite.ts`) and restore (`copyLocal.ts`) write workouts and never call the hook.
- **Not open to members:** the AI coach (`src/ai/tools.ts`, `logWorkoutCore`) writes a workout without the hook. The coach is off in every member's app (`FEATURES.coach` is false), and Health Connect and the ranking miss it too.
