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

## Phone runs with the real functions (task 4.1)

Each run has its own small server with file 0239 in it. Made-up people only; nothing of it is live.

| Run | Commit | Result |
|---|---|---|
| 53004405123, 53025795741, 53035872417 | try-outs of 31 Dec 2026 and 1 Jan 2027 | red, each time a fault of the test (the page stayed where it was; TF-661; TF-663) |
| 53042453409, Android 34, 1 Jan 2027 04:35 | 767b8a4c6 | GREEN, 15 of 15: join, photo, off, on, workout, ranking, like, end, person, report, block, unblock, hide, share, stop. Run 1 of 2 |
| 53025813012, iPhone | try-out of 1 Jan 2027 | red, a fault of the test (TF-662) |
| 53042468155, iPhone big (dark) and small (light), 1 Jan 2027 05:34 | 767b8a4c6 | GREEN, 12 pages on each phone, made-up people inside the app. Run 1 of 2 |
| 53101071844, Android 34, 1 Jan 2027 12:51 | f18c0b32b (with the app package of main) | GREEN, 15 of 15, 23 pictures read. Run 2 of 2: Android is done |
| 53101086541, iPhone big (dark) and small (light), 1 Jan 2027 13:11 | f18c0b32b | Green, 24 pictures read, but NOT COUNTED as a clean run: the small iPhone had just started and got no answer from the server on its first try, so the flow passed on its second try (TF-674, no app fault, repaired in 602393a5d). The next line is the run that counts |
| 53132408526, iPhone big (dark) and small (light), 1 Jan 2027 18:31 | fa50a69a3 (on main bdbffee8e, with the app package) | GREEN, 24 pictures read, no second try (0 FLAKY lines). Run 2 of 2: iPhone is done |
| 53259724510, Android 34, 2 Jan 2027 12:23 | e75256d4c (the post in the app's own look) | GREEN, all steps |

Read in its pictures, numbers against labels: Rohan D. has 6,200 on 1 Jan and 3,000 on 29 Dec, and 9,200 in the ranking of the past 30 days. Kabir S. has 2,600 in the ranking and 2.6k at the newest point of the chart. The card counts 6 people while the member shares and 5 after "Stop sharing". After the stop the switch is off and no post, name or ranking row stands on the page.

Read in the 24 iPhone pictures: nothing is cut or covered by the home bar, the tabs stay under the title, and the numbers fit (Asha R.: 15 workouts in December and 15 in the ranking; a streak of 11 weeks, and the chart has its one empty week 12 weeks back). The own post says "Gym mates see it tomorrow at 4:30 am": the cloud iPhone has the clock of London, and 10:00 am in India is 4:30 am there. The line follows the clock of the phone; a phone in India shows 10:00 am. The round help button covers the end of a line on the ranking page, as on every page of the app (known, on the list for MAIN).

Read in the 24 pictures of the counted iPhone run: the same pages and numbers as before. Asha R.: 11 weeks from 19 October to 28 December have a point, and the week of 12 October is 0, so "Streak 11 weeks" is right; 4,388 kg stands in Feed and on the workout's page; the question before a block names the way back ("You can unblock them in Gym feed settings."). On the small iPhone the round help button covers two numbers of the ranking until the page moves (known, on the list for MAIN).

## The test app's two checks (2 Jan 2027, 13:48)

- Database, panel and HQ parts: pass.
- Phone proof: ok, 137 parts, on commit e75256d4c (proof commit e8e173f18). The whole round is run 53246511472. Its one red check is a fault of the test (TF-699); the same part is green in 53246564255 and 53267433816. TF-695 and TF-696 are repaired and green.

## A report, from the phone to the desk and HQ (2 Jan 2027, live, Crispy Curves, two made-up people)

| Step | Result |
|---|---|
| Two made-up people join, one shares a workout, the other reports it (08:19 to 08:21) | 1 report saved |
| The gym's desk shows the report, and the desk answers it with "Keep it" | Seen by the Websites chat |
| HQ shows the report | Seen by the owner: "I see it" (2 Jan 2027, told by MAIN) |
| Both people stop and leave (08:33) | Done; the desk takes them off its list |
