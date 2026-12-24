# Review 1: goldfish-critic, 24 Dec 2026

Reviewed by reading only: nothing was run, and I read this worktree, not origin/main. "Plan" means `D:/Apps/ForgeAI/wt-exercises/openspec/changes/exercises-and-pictures/`. Code paths are under `D:/Apps/ForgeAI/wt-exercises/apps/mobile/` unless they are written in full.

## Serious finds

**1. The T-bar "ready" check can never pass, so the owner's number 1 exercise would always be left out.** Proven by code. Certain. Trust.
- Task 1.1 calls the T-bar ready only when its three files are on origin/main.
- `test/tracker/exercisePictures.test.ts:155-164` needs every file in the own-picture folder to belong to a real library exercise. That exercise exists only after this change, so the files turn main's tests red if they land first. The builder then always follows D9 and ships 421.
- Repair: task 1.1 checks the T-bar work branch by exact name. Task 4.3 brings the three files, the `EXPECTED` key, `qa.json` and the own-picture index into the same commit as the library row. Use D9 only when that branch has no approved pictures.

CLOSED: tasks 1.1 (looks at lab/tbar-machine and the clip folder, never at main), 2.8 and 4.3 (one commit); design D9 says what "ready" and "approved" mean.

**2. A member with an own exercise of the same name gets a dead button.** Proven by code. Fairly rare, but it hits people who already met these machines. Trust.
- On an update the library row is not added (`src/tracker/catalog/catalogSync.ts:122-123`), but the swap lists still offer it from the bundle.
- `src/tracker/db/folderRepo.ts:739-742` then does INSERT OR IGNORE. The name is taken, so no id comes back.
  - In a workout or routine: "Could not swap. Please try again." every time (`src/tracker/components/ExerciseLogCard.tsx:540-543`, `src/app/routines/[id].tsx:415-420`).
  - In the plan builder: the exercise is silently dropped from the saved plan (`src/tracker/services/plansService.ts:45-48`).
- An own "pendulum squat" in small letters gets a second "Pendulum Squat", because UNIQUE is case-sensitive (`src/db/schema.ts:36`). That breaks spec line 72.
- Repair: new task 2.7. In `exerciseIdsForKeys`, before the insert, a missing key uses the row whose `normName` equals the entry's name. Test both spellings: the own id comes back and the row count stays the same. Add a scenario "swap to a name the member already has".

CLOSED: task 2.7 and six tests in 1.2 (workout, routine, plan builder; same spelling and small letters); design D2b; spec "swap to a name the member already has".

**3. The two restore tests are built on the wrong restore.** Proven by code. Certain. The builder gets stuck or "fixes" good code.
- Task 1.2 says to use the calls of `test/cloud/restoreRepairs.test.ts`. Those are `exportSnapshot` and `importSnapshot`, which replace the whole exercise table (`src/cloud/snapshot.ts:56,292`). The own "Pendulum Squat" stays own, nothing joins, and there are 421 library rows.
- The join in the spec (lines 104-106) happens only in `src/cloud/copyLocal.ts:553-562` (cloud copy and the new backup file).
- Repair: build both tests like `test/cloud/cloudCopy.test.ts`. Split the scenario in two: cloud copy or new backup file = joined; old snapshot = stays own, 421 library rows. Correct proposal line 112.

CLOSED: task 1.5 (cloud copy, in `cloudCopy.test.ts`) and the old-style backup guard in 1.2; the spec scenario is split in two; proposal Known limits.

**4. Exercise favourites do not exist in the app.** Proven by code. Certain. The owner summary promises something that is not there.
- The word appears only for the most-done exercises in the reports (`src/app/report/[period].tsx:80`). There is no table, column or button.
- Proposal line 15, spec lines 63, 66, 67 and 102, and task 1.2 ("5 favourites", "compare the full rows") cannot be built.
- Repair: replace favourites everywhere with what exists: rest times and records-from dates (`exercise_prefs`), hidden exercises, and the "never give me" list.

CLOSED: favourites are out of proposal (also the owner summary), spec, design and tasks; replaced by rest times, records start dates, hidden exercises and the "never give me" list.

**5. Half of the "red first" tests are green before anything is built.** Proven by code. Certain. A broken update could pass.
- In unchanged code the bundled version is 2 and the phone's is 2, so the sync never runs (`src/tracker/catalog/catalogSync.ts:255`).
- Green at once: second start, negative names, 500 workouts, own Pendulum Squat, error in the middle, and gym plan. Task 1.4 says the new tests are red.
- "Error in the middle" also never says how to cause the error, so it can pass with no error at all.
- Repair:
  - List which 6 must be red and which 6 are guards. Each guard also asserts version 3 and the new rows.
  - For the error test, make the database wrapper throw on the first `INSERT OR IGNORE INTO exercises`. Assert that the start throws, an earlier link is undone and the version is 2. Then a normal start gives version 3.

CLOSED: task 1.2 lists new-behaviour tests and guards apart; each guard asserts version 3 and a new row; the error test says how to throw. 1.4 and 3.3 say which reds to expect.

**6. If the update fails on real phones, nobody finds out.** Proven by code. Low chance, but this is the main risk of the change.
- `src/onboarding/store/onboardingStore.ts:227` swallows the error with no log. Task 6.4 makes the only check on the real app a WARN that never stops a release.
- Repair: log it as `[ForgeErr] library update failed`, like the lines beside it. Make "library" a FAIL when the previous release has library version 2 and this one has 3. Under the owner's 23 December rule, a fault in what the release ships is fixed first.

CLOSED: task 3.5 (log line), task 6.4 ("library" is a FAIL for old 2 and new 3), task 9.3 (check removed after that release); two spec scenarios.

**7. Task 1.2 cannot be followed as written.** Proven by code. Certain. The builder must decide.
- `sharedLookup` is private (`src/tracker/services/plansService.ts:228`). Only `resolveSharedRoutines` can be imported.
- With the new library in the test, "Pendulum Squat" is a known name, so an old app cannot be imitated through the plan code.
- `bootRealApp` on a fresh database has no profile, so the sync is skipped (`test/helpers/realDb.ts:204`).
- Repair: write the exact steps: `completeOnboarding(MEMBER)`, then `phoneAtV2`, then `createCustomExercise` with the row an old app would make, then restart, then `resolveSharedRoutines` with the key. Expect the same id and `added` empty.

CLOSED: task 1.2, steps 1 to 4 and the gym plan test, with only functions that can be imported.

**8. The fallback D9 leaves gaps.** Proven from the plan's own text. It matters if the T-bar waits.
- D9 does not say what changes in tasks 1.3 (T-bar steps test), 6.1 step 1, 6.3, 7.2 items 1 and 2, or 9.3. All of these name the T-bar row.
- "The other 19 added" becomes 18. The proposal text and the exact What's new line also change.
- Repair: a small table in D9, one line per task, with the replacement exercise and words.

CLOSED: design D9, one table row for each task that changes, with the replacement exercise and words.

**9. A trainer can already send one of the 20 names.** Proven by code. Likely at the owner's own gym. Trust.
- The panel offers "+ Add “Pendulum Squat” as your own exercise" (`D:/Apps/ForgeAI/wt-exercises/apps/dashboard/src/crm/ui/screens/WorkoutPlans.tsx:757-759`).
- Members on an old version then get an own exercise, with no picture ever. Waiting for 80% does not prevent this. Design line 168 ("Type the name in a note") is wrong.
- Repair: correct that row and proposal lines 44-45, and add this case to Known limits.

CLOSED: proposal "What can go wrong", Other side and Known limits; design D8 and the trainer row of Who sees what. Kept as a known limit.

**10. The name repair can change the total of a past workout.** Code read, effect suspected. Rare (one account on two phones).
- 8 of the 20 rows count per side, which doubles volume (`src/tracker/engine/logTypes.ts:119-123`). A set logged on the old phone under the raw name counted once. After the update it counts twice (`src/tracker/db/exerciseInfo.ts:89`). The plan is silent.
- Repair: state in D2 that the repair does not freeze the counting and why (sets from the newer phone need it). Add it to Known limits, and test one per-side key.

CLOSED: design D2 (counting is not frozen, and why) and D8; proposal Known limits; spec scenario and a test in 1.2 on `single_arm_machine_row`.

## Small finds
- **Name style:** "EZ-Bar Upright Row" does not match the 8 existing "EZ Bar ..." names (`src/tracker/catalog/catalogData.ts:94-155,405`). Use "EZ Bar Upright Row" everywhere.
  CLOSED: "EZ Bar Upright Row" in proposal, design, spec, tasks, `new-rows.json` and `picture-sources.csv`.
- **Wrong count of steps:** spec line 14 says three steps for every exercise. Behind-the-Neck has four. Write "two to four".
  CLOSED: spec, first requirement: "two to four written steps".
- **"Steps only" is not true for all 64:** 25 of them show the old grey line drawing (7 + 18 rows in `picture-sources.csv`). Correct the owner table.
  CLOSED: owner table and Who sees what: 64 without, 25 with the old grey line drawing, 39 with steps only.
- **Impact map misses these places:**
  - live workout card picture (`src/tracker/services/liveCardImage.ts:17`)
  - "In use" screen (`src/tracker/lib/inUse.ts`)
  - Hevy and Strong import with its "Same as?" step (`src/tracker/services/importMatch.ts`)
  - the guess on the New exercise form (`src/tracker/services/exerciseGuess.ts:27`)
  CLOSED: four rows in design, four "still works" scenarios in the spec, four tests in task 1.3.
- **Exercises made by the chat coach:** they store no muscles (`src/ai/tools.ts:174,1116`), so an update turns them into the library one. Spec line 32 says an own exercise is never changed. Name this case beside "imported".
  CLOSED: spec line on "own exercise" and the imported scenario; design D8; proposal Known limits.
- **"Pull Up" negative test is weak:** it never equals a raw key, so it does not test the main rule. Add an own row named exactly `pendulum_squat`.
  CLOSED: spec "negative: other names are left alone" and the guard in task 1.2 now have an own row named `pendulum_squat`.
- **Two-phone case missing from Known limits:** after the join on a new phone, the old phone can move the 12 sets to the raw name, then show "Pendulum Squat" (0 sets) and "Pendulum Squat 2" (12). Suspected.
  CLOSED: proposal Known limits and design D8, marked as suspected.
- **Update check 6.4 works once:** from the next release both versions hold the row, so it always passes. Say so, or remove it then.
  CLOSED: task 9.3 removes it after the first release with library version 3.
- **Task 2.1:** say how to format the pasted row, or the diff check in 2.4 is hard to read.
  CLOSED: task 2.1 says how to write the row and that the diff shows only added lines.

## Claims checked and true
1. The library has 402 rows; version is 2 (`exerciseCatalog.ts:15`), and without 3 no phone updates.
2. Pictures today: 247 RepDB + 81 own = 328. So 74 without; after: 358 and 64; fallback 357, 64 and 421.
3. D5 has 29 rows: 10 moving, 3 holds, 16 pairs; 21 older and 8 new. 13 + 11 = 24, and part 3 = 40.
4. None of the 21 older keys is matched, on the "dropped" list or in the clip list. Plank is the only single RepDB picture.
5. An old app names an unknown exercise by its key, with core, other and 2.5 kg (`copyLocal.ts:390-395,459`).
6. `exercises.name` is UNIQUE, so the simple repair can fail and undo the whole step.
7. The sync is one transaction and the version is stored after it (`catalogSync.ts:259-264`). A repeat is safe.
8. The member's own exercise is never linked (line 110); an imported one is.
9. An exact-name match joins on the cloud copy (`copyLocal.ts:556-561`).
10. The generator refuses a double key and a name that differs only in capitals, and sorts by key.
11. "Hold" is written under every single picture; the pop-up always says "Moving demo".
12. `SWAP_POOL` and the `bestFor` loop are the two places for the "never suggested" rule; other suggestion lists I read name their keys by hand.
13. The two aliases to remove are where D4 says. I found no other new search word that takes an older exercise's exact word.
14. Muscles, type and kg step agree with the sibling rows I compared (T-bar, hack squat, leg curls, reverse lunge, side bend, pulldowns).
15. The nine sore-area keys are missing today and fit their sibling rows.
16. Website line 391 holds 402 in English and Hindi; `LICENSES.md:21` and the help sentence exist as quoted.
17. `part_upic` exists. With 9.0 minutes its shard is about 138, under the 145 limit.
18. The picture action's cache key includes the match list and the script, so new pictures are fetched.
19. `ios-r985` and `ios-update` exist as trials. Iso-Lateral Chest Press rightly stays the "no picture" example.
20. None of the four new Smith exercises is in the busy machines list.

# Review 3: ten finds on the changes of 24 Dec, 16:00, and the answers (24 Dec 2026)

All ten taken, by decision of the main manager. Papers only; nothing has run in the app.

| No | Find | Answer |
|---|---|---|
| 1 | "plate loaded t bar" showed the standing machine first, not the owner's machine | The new row is named "Standing T-Bar Row Machine" (key stays), search word "standing t bar row". "plate loaded t bar row" goes to Chest-Supported T-Bar Row. The first two answers of 7 searches are in D4, the spec and task 1.3. Added while repairing: the word "t-bar row machine", because the chat coach would otherwise take the standing row |
| 2 | Smith Machine Bulgarian Split Squat, step 2: nothing about the neck | "Rest the bar on your upper back, not your neck. Unhook it, then put one foot on the bench, front heel flat." |
| 3 | The owner summary did not say that neither T-bar picture is ready | Said in plain words with the numbers of that case: 421 exercises, 29 new pictures, 357 with, 64 without |
| 4 | The style of the chest-supported picture was not a clear question | A or B in the summary: A = the dark style of the others (our pick, and used when he does not answer), B = the new colour style on this one only |
| 5 | The muscles in that picture were not fixed | D9 "Ready": main = upper back, helping = lats |
| 6 | The standing row had 4 helping muscles; SPEC.md allows 3 | `lower_back` is out of `new-rows.json`, D1 and task 1.3. The sore-area entry in D3 stays |
| 7 | The generator command had no folder and would stop with an error | From the repo root: `python apps/mobile/scripts/build-exercise-catalog.py docs/exercise-library` (D1, task 2.4) |
| 8 | The plan did not know R-1146 | "Read first" names SPEC.md and its eight safety rules; start only when R-1146 is on main; task 4.5 wants `r1146SafeSteps.test.ts` green |
| 9 | Body map and muscle totals were missing in the impact map | Impact map row, two "still works" scenarios, two tests in 1.3 with one set of Single-Arm Machine Row |
| 10 | Single-Leg Seated Leg Curl: change legs with the thigh pad still locked | Step 4: "Straighten the leg slowly. Finish all the reps, lift the thigh pad, then change legs." |
