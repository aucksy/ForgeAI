# Critic review

A fresh goldfish-critic (extra high effort), 24 Dec 2026, by reading. 12 findings, all answered in the plan. Each one was checked again in the code before it was taken. The critic's own text is under the table.

| # | Part | Finding | Answer |
|---|---|---|---|
| 1 | C | L1 and D1 say too much: the leaderboard's kg does not use the same rule yet | YES. L1 names only the numbers that it is true for, and L1b is new. The kg number is a group of its own (part C, tasks 3.1 to 3.4) and lands only together with, or after, the leaderboard's kg by the same rule (R-856, question 5 to the owner). Parts A and B never wait for it |
| 2 | B | the buttons say "+ 2.5" and add 5 | YES. `entryBarModel` and `useEntryBar` are in D7; the test reads the text "+ 5" (2.5), and a phone picture shows it (2.6) |
| 3 | C | trainers do not see the weekly kg | YES, also checked in apps/hq and supabase: the number is stored and no screen shows it. The owner summary, the tables and part C say it. No line in the admin app's What's new about kg. The help article is one line for the Admin lane in the proposal, no task here |
| 4 | A | "This week: 3 of 1 workout" | YES. Up next and the coach use only the days that the plan itself states (`statedDaysPerWeek`, D3); else nothing shows. Cases with 1 and 7 routines are in 1.3. The widget stays as it is (under "later"). Found on the way: the phone flow of the old task 1.5 follows a folder with no stated days, so it would have gone red. It now proves "no goal line", and part g proves the line (1.5) |
| 5 | B | the phone and the watch disagree | YES. `watchEntry` uses `memberStepKg` in the same commit, and a change of the setting goes to the watch at once (workoutPresence.ts, D7, 2.5). It is phone code; the watch app does not change |
| 6 | A | "New best" can contradict the progress page | PARTLY. True for the tag "Dropping", the order of the list and the "Well done" message: they are in the table under D2, and the news line explains it. Not true for "Best lifts": that list shows only for a member with an old app, who sends the old kind of bests |
| 7 | B | "One answer stops both" works in one direction only | YES. `quietAdvice` also quiets each group whose muscles are all put away (D4, 2.1, new scenario "a bigger group and its parts") |
| 8 | B | "Bring back" misses "Not now" from before the update | YES. `moveOldQuiet` moves the old list into the one list, also after an old backup comes back. The row in Settings shows each time something is put away (D4, 2.1, 2.2) |
| 9 | B | `swapContextFor` is mapped wrongly | YES. Quick workout is in D6, the impact map, 2.4 and two scenarios. The requirement now names the places that it is true for. The plan builder's swap is under "later": the builder has its own list of exercises to leave out |
| 10 | C | what does a failed read do in mateSync.ts:68 | YES. A failed read stops this send, and the sharer's own rule tries again (D1, 3.2, new scenario) |
| 11 | A | the coach can disagree with the tab | YES. One count for both: `weekGoal: { goal, daysDone }` with the day count of the Workout tab (D3, 1.3, new scenario "two workouts on one day") |
| 12 | A | "before it happens" against "on release day" | YES. The day of the app release, in each place |

Not built, with the reason, in the proposal under "later": the plan builder and hidden exercises, the widget's count for a plan with no stated days, and the strength score after "Start records fresh".

Checked by this repair, which the critic left open: 114 of the 402 library exercises count two dumbbells or two sides (50 both, 57 one side, 7 both and one side).

## The critic's own text

Paths are under the repo. The critic read only and ran nothing. "Proven" means proven by code.

**1.** Lock L1 and D1 are not true for the leaderboard (`apps/mobile/src/shop/leaderboardSync.ts:53`). Repair: correct L1 and D1; the leaderboard gets its own row and owner decision before the kg part ships.

**2. P1, proven. The buttons will say "+ 2.5" and add 5.**
- The label and the enabled state come from `entryBarModel` with `ex.incrementKg` (`apps/mobile/src/tracker/services/setEntry.ts:331-332`, called at `components/EntryBar.tsx:40`).
- D7 changes only `stepSetValue` and the warm-ups. Task 2.4's test (50 to 55) passes with the wrong label.
- Repair: add `setEntry.ts` and `EntryBar.tsx` to D7, and test the text "+ 5".

**3. P1, proven for `apps/dashboard/src`. Trainers do not see the weekly kg.**
- `weekLine` (`logic/trainerView.ts:210`) and `weekPoints` (`logic/memberProgress.ts:95`) have no caller in the UI. `ProgressView.tsx` shows workouts per week and strength score only.
- So the trainer half of owner row 1, the "who sees which number" table and the planned admin news line describe a number that is not on screen. I did not search `deploy/` or `supabase/`.
- The help article also promises this line (`deploy/panel/helpArticles.js:440`), and the tasks forbid editing `deploy/*`.
- Repair: say "gym mates see it; trainers do not today", drop the admin kg news line, and correct the article.

**4. P1, proven. "This week: 3 of 1 workout" on the main tab.**
- With no stated days, `planDaysPerWeek` falls back to the number of routines (`planState.ts:203-210`). A folder made by "New routine" is followed too (`planState.ts:111`).
- `goalLine` does not cap (`lib/upNext.ts:80-83`). One handmade routine gives a goal of 1; seven imported and followed routines give 7. The coach would state it as the member's goal.
- No spec or test covers this state.
- Repair: on Up next and for the coach, use only stated days (folder, program or builder), else null. Add both cases to 1.3.

**5. P2, proven. Phone and watch will disagree.**
- `liveCard.ts:104` sends the watch step "as the phone's +/- uses". After D7 the phone moves 5 and the watch 2.5.
- The plan leaves this to "the watch lane" without the owner's named yes.
- Repair: use `memberStepKg` there in the same commit. It is phone code.

**6. P2, proven. "New best" can contradict the same member's progress page.**
- After "Start records fresh", My members says "New best: 45 kg" (`trainerView.ts:190`). Best lifts still shows 60 kg (`memberProgress.ts:149`), and the tag can say "Dropping".
- New bests also drive the list order (`trainerView.ts:196`) and the "Well done" message (`:232`). Newcomers' second workouts will now fill that list. The design mentions neither.
- Repair: explain fresh records in the admin news line, and add these readers to the impact map.

**7. P3, proven. "One answer stops both" works in one direction only.**
- `quietAdvice` silences "legs" when quads are put away. Putting "legs" away does not silence a later quads tip on Up next, while Charts stays quiet.
- Repair: also quiet every group whose muscles are all put away, and test it.

**8. P3, proven. "Bring back" misses "Not now" from before the update.**
- D4 keeps reading the old list, but `unmuteAll` clears only the store (`muscleTipsStore.ts:75`). Settings does not name that muscle.
- With owner answer B, the "Bring back" row is also hidden while the switch is off (`WorkoutPrefsCard.tsx:496`).
- Repair: copy old snoozes into the store once. Show the row whenever something is put away.

**9. P3, proven. `swapContextFor` is mapped wrongly.**
- Quick workout also uses it (`quickWorkoutService.ts:67`) and is not in the impact map.
- The plan builder's swap does not use it (`app/plan/build.tsx:132`), so "a swap SHALL never offer a hidden exercise" stays false.
- Repair: add quick workout with a scenario. Fix the builder swap or narrow the requirement.

**10. P3. The builder must decide what a failed read does in `mateSync.ts:68`.**
- The fallback map holds only `catalogKey`, so `pictureTotals` probably fails the type check (suspected). An empty map would send the old half count.
- Repair: state that a failed read stops this send and retries.

**11. P3, proven. The coach can disagree with the tab.**
- The coach counts workouts (`services/dashboard.ts:141`); Up next counts days (`upNextService.ts:39`). Two workouts in one day read as 2 against 1.
- Repair: give the coach the day count beside the goal.

**12. P3, proven. The plan contradicts itself on timing.**
- The mentor view says to tell gyms "before it happens". Design and task 1.6 say on release day, "not before".
- Repair: pick one.

**Checked and holds:** all 12 weeks (60 days for mates) are resent, so an update never mixes old and new counting for one member. A member who changes an exercise's counting will still show a step up to mates, as the spec says.

**Not checked:** the "114 of 402" count and the QA flow steps.
