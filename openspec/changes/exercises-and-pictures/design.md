# Design: exercises-and-pictures

Evidence: `planning-notes.md` (three helpers, 24 Dec 2026), `new-rows.json` (the 20 rows), `picture-sources.csv` (every picture
judged). "Run" in the notes means the real generator and the app's own search and swap code on a copy; no phone has run.
Frozen and untouched: `src/engine/*`, `src/db/schema.ts`. No schema change, no migration, no server change.

## D1. Rows and library version
- The rows go in `docs/exercise-library/part_A..E.json`, in the part named in `new-rows.json`, copied without a change.
- From the repo root, `python apps/mobile/scripts/build-exercise-catalog.py docs/exercise-library` writes
  `apps/mobile/src/tracker/catalog/catalogData.ts` (the folder is a must: the script reads it as its first argument). Never edit the output by hand.
- R-1146 (`safe-exercise-steps`) must be on main first. It changed the steps of 97 old exercises, so the part files come from the newest main. Its
  test `r1146SafeSteps.test.ts` reads every row, also the 20 new ones.
- `CATALOG_VERSION` in `apps/mobile/src/tracker/catalog/exerciseCatalog.ts`: 2 -> 3. Without it, updated phones get no new row.
- Which T-bar row is which. `chest_supported_t_bar_row`: the member lies on a pad; in the app today with steps only; the machine at the
  owner's gym (24 Dec 2026, about 15:30). `plate_loaded_t_bar_row`: the member stands, no pad; new; its name
  is "Standing T-Bar Row Machine" (the key stays), because the owner's machine is plate-loaded too. `t_bar_row`: the barbell one; no change.
- The steps in `new-rows.json` come from the 20 movement cards in `D:/Brain/Projects/mettleup-exercise-clips/cards/`. Helping muscles of
  `plate_loaded_t_bar_row`: lats, biceps, rear delts, like the two other T-bar rows. `SPEC.md` allows three at most, so the lower back is not one of
  them. The sore-area entry in D3 stays.

## D2. Name repair in `catalogSync.ts`
- Cause: `resolve` in `src/cloud/copyLocal.ts` names an exercise it does not know after its key, with group "core", equipment
  "other" and a 2.5 kg step. The next library update links it by key but keeps the raw name and facts.
- `SyncPlan` gets `repairs: { id: string; name: string; entry: CatalogEntry; logType: LogType | null }[]`.
- A row is repaired only when all are true: `catalogEntry(r.catalogKey)` exists, `r.own` is not true, `r.name === entry.key`, and
  `entry.key` contains `_`. The last test leaves one-word names such as "plank" to the restyle that exists today.
- Name: `entry.name`. Taken = `normName` of every OTHER row's name, plus the names given in this run. When taken, try
  `${entry.name} 2`, then 3, and so on.
- A repaired row gets `name: null` in `refresh`, so it is never renamed twice. An imported row also counts as taken (D8).
- One UPDATE for each repair, after `links` and before `insertCatalogEntries`, values made as in `catalogRow`:
  `UPDATE exercises SET name = ?, aliases = ?, muscle_group = ?, secondary_muscles = ?, equipment = ?, is_compound = ?,
  increment_kg = ?, log_type = COALESCE(log_type, ?) WHERE id = ? AND muscles IS NULL`. `logType` = `linkLogType(entry, r.sets)`.
- **Counting is not frozen.** 8 of the 20 rows count per side, which doubles the total weight. The repair leaves `load_mode` empty, so the
  library's counting applies to all sets of the row. Sets that came from the newer phone need this: they were made to count for both
  sides. A set that the old phone logged under the raw name counted once there and counts twice after the repair. The row does not say
  which phone made a set, so the two cannot be told apart. This is a known limit (D8), with one test on `single_arm_machine_row`.
- Rejected: the simple repair (write `entry.name` only). `exercises.name` is UNIQUE, so a member with an own exercise of that
  name gets an error, the whole step rolls back at every start, and the phone never gets the new exercises.
- A failure is logged: in `src/onboarding/store/onboardingStore.ts` the empty `catch` of `syncExerciseCatalog()` becomes
  `console.warn('[ForgeErr] library update failed (tries again next launch)', e)`, like the exercise list fill beside it.
- Rejected: change `resolve` to write "Plate Loaded T Bar Row" and repair that form too. A Hevy import can hold exactly such a
  name ("Pull Up"), and the repair would then overwrite a name the member knows. How `resolve` names a row is not changed (D12 changes the counting only).

## D2b. A swap to a name the member already has
- Cause: when the member has an own "Pendulum Squat", the update adds no library row. The swap lists still offer the library one.
  `exerciseIdsForKeys` (`src/tracker/db/folderRepo.ts`) then inserts nothing and gives no id: "Could not swap" in a workout and a
  routine, and the plan builder drops the exercise. With "pendulum squat" in small letters it adds a second one.
- Repair, in `exerciseIdsForKeys` before the insert: read `id, name` of all rows, oldest first. A missing key takes the row whose `name` is
  exactly `entry.name`, else the first row with `normName(name) === normName(entry.name)`. Only keys without such a row are inserted.
  The found row is not changed: it gets no `catalog_key` and stays the member's own.
- All callers get it: swap in a workout, swap in a routine, plan builder, ready programs, quick workout, gym plans and routine files.
- The swap list must then not offer what is already there. New PURE export in `src/tracker/plans/builder.ts`:
  `keysInUse(rows: readonly { catalogKey?: string | null; name: string }[]): string[]`. A row gives its `catalogKey`; without one, the key of
  `catalogEntryByName(name)`, only when `normName(entry.name) === normName(name)`. It makes `exclude` in `src/app/routines/[id].tsx` (`onSwap`)
  and in `src/tracker/components/ExerciseLogCard.tsx` (`onOpenSwap`). The plan builder holds library keys only: no change.

## D2c. The 7 free own exercises
`ownExerciseCount` in `src/plan/exerciseLimit.ts` leaves out an own exercise with a library name: `AND LOWER(TRIM(e.name)) NOT IN (?, ...)`, bound
to `CATALOG.map((e) => normName(e.name))` before the ids of `mine`. The form, its line and a routine file all read this count.

## D3. Sore areas and "never suggested" in `src/tracker/plans/fit.ts`
| Sore area | Keys added to `SORE` |
|---|---|
| shoulder | `plate_loaded_shoulder_press`, `single_arm_machine_shoulder_press`, `ez_bar_upright_row`, `behind_the_neck_lat_pulldown` |
| elbow | `smith_machine_close_grip_bench_press` |
| wrist | `smith_machine_front_squat` |
| lower_back | `plate_loaded_t_bar_row`, `smith_machine_romanian_deadlift` |
| knee | `smith_machine_reverse_lunge`, `smith_machine_bulgarian_split_squat` |

- New export: `NEVER_SUGGESTED: ReadonlySet<string> = new Set(['behind_the_neck_lat_pulldown'])`.
- Used in `SWAP_POOL` (`src/tracker/plans/builder.ts`) and in the CATALOG loop of `bestFor` (`src/tracker/engine/balanceBlock.ts`,
  which is not the frozen engine folder). Other suggestion lists name their keys by hand, so they need no change.
- Chat coach: `findExerciseByName` takes the first A to Z row that holds the words, so "lat pull" would be Behind-the-Neck. New function
  `findForChat(words)` in `src/ai/tools.ts`, used in place of its three calls (`logWorkoutCore`, `get_exercise_stats`, `add_exercise_to_routine`): when
  the found row's `catalogKey` (`getTrackerExercise`) is in `NEVER_SUGGESTED` and `/neck|behind/i` is not in the words, it gives the row of
  `exerciseIdsForKeys(['lat_pulldown'])` (by key: an import can name that row "Lat Pulldown (Cable)"), or the found row when there is none.

## D4. Search words and their first result
Changes to existing rows (only `aliases`):
| Row | Remove | Add |
|---|---|---|
| `chest_supported_t_bar_row` | | "plate loaded", "chest supported", "t bar machine", "plate loaded t bar row", "t-bar row machine" (it keeps "t bar row machine") |
| `close_grip_lat_pulldown` | "neutral grip pulldown" | |
| `hack_squat` | | "plate loaded hack squat" |
| `leg_press` | | "plate loaded leg press" |
| `iso_lateral_high_row` | | "plate loaded high row" |
| `iso_lateral_low_row` | | "plate loaded low row" |
| `cable_fly` | | "high to low cable fly", "high to low fly", "high to low cable crossover", "decline cable fly", "lower chest cable fly" |

**How the order is made** (`filterExercises` in `src/tracker/services/exerciseSearch.ts`): first the rows where the typed words ARE a name or a
search word, then the band (0 = the name starts with the words, 3 = a search word), then A to Z. So a search word may stand on ONE row only:
- "plate loaded" on the chest-supported row is exactly the typed text, so it goes before the three names that start with "Plate-Loaded".
- "plate loaded t bar" is only a part of a search word. A name that starts with it would win, so the standing row is not named "Plate-Loaded ..."
  and has no word with "plate loaded". `new-rows.json` gives it only "standing t bar row".
- "t bar row machine" is exactly a search word of the chest-supported row. It goes before the standing row, whose name only holds these words.
- "plate load" is not a whole word yet. The three names that start with "Plate-Loaded" (decline chest press, incline chest press, shoulder press)
  are first. That is right while the member types; two letters later the chest-supported row is first. In the same way "t bar row m" shows
  the standing row first until "machine" is complete.
- "t-bar row machine", with the hyphen, is for the chat coach. The search reads a hyphen as a space, but `findExerciseByName` does not: without this
  word it would take the standing row, because its name holds "t-bar row machine".
- Not solved with words: "tbar row machine" and "tbar machine" show the standing row first, the chest-supported one second. As a search word on the
  chest-supported row they would also put it before T-Bar Row for "tbar". Known limit in `proposal.md`.

**On an updated phone** the search reads two lists: the words in the app (always new) and the words stored on the phone when the row was
added. Read in the code: `applyCatalogSync` writes `aliases` only for rows it inserts, so on a phone with version 2
- the new words are found at once by the search, but the chat coach reads the stored list only (`findExerciseByName`) and misses them;
- the removed word stays and wins: "neutral grip pulldown" still opens Close-Grip Lat Pulldown.

So `catalogSync.ts` gets two lists, both from the table above: `RETIRED_WORDS` = `close_grip_lat_pulldown` "neutral grip pulldown", and
`ADDED_WORDS` = the column "Add" for its six rows. `applyCatalogSync`, after the links: read `id, catalog_key, aliases` of the rows with one of
these seven keys and `muscles IS NULL`, take out the retired word, put the missing new words at the end, and write the list back only when it
changed. Never overwrite the list: a merge keeps the old name there. A restore can bring the old list back; the forced sync after it
(`src/cloud/copySync.ts`, `src/store/backupStore.ts`) repairs it in the same way.

**The first two answers for the T-bar words**
| Member types | First | Second |
|---|---|---|
| plate load | Plate-Loaded Decline Chest Press | Plate-Loaded Incline Chest Press |
| plate loaded | Chest-Supported T-Bar Row | Plate-Loaded Decline Chest Press |
| plate loaded t bar | Chest-Supported T-Bar Row | no other result |
| t bar | T-Bar Row | Chest-Supported T-Bar Row |
| t bar row | T-Bar Row | Chest-Supported T-Bar Row |
| t bar row machine | Chest-Supported T-Bar Row | Standing T-Bar Row Machine |
| standing t bar | Standing T-Bar Row Machine | no other result |

**The first answer for each search word**
| Member types | First result |
|---|---|
| t bar row machine; t bar machine; plate loaded; plate loaded t bar row | Chest-Supported T-Bar Row |
| chest supported; chest supported t bar row; chest supported row machine | Chest-Supported T-Bar Row |
| chest supported row | Chest-Supported Dumbbell Row |
| standing t bar row machine; standing t bar row | Standing T-Bar Row Machine |
| t bar row | T-Bar Row |
| neutral grip pulldown | Neutral-Grip Lat Pulldown |
| close grip pulldown | Close-Grip Lat Pulldown |
| plate loaded hack squat | Hack Squat |
| plate loaded leg press | Leg Press |
| plate loaded high row | Iso-Lateral High Row |
| plate loaded low row | Iso-Lateral Low Row |
| plate loaded row | Iso-Lateral Row |
| behind the neck pulldown | Behind-the-Neck Lat Pulldown |
| smith rdl | Smith Machine Romanian Deadlift |
| smith front squat | Smith Machine Front Squat |
| high to low cable fly; decline cable fly | Cable Fly |

**Proof (24 Dec 2026, after review 3):** read in `exerciseSearch.ts` (`bandOf`, `score` and the sort in `filterExercises`). As a second check, a
small copy of these rules, written by hand in Python, ran on the 402 rows of the R-1146 branch, the 20 new rows and the first table. Every line of both tables came
out as written. All 422 names, and all 74 names and search words of the 20 rows, put their own row first. The app's own search file ran only before the
new name (16:30); with the new name it runs first in the tests of task 1.3. No phone and no unit test has run.

"lat pulldown" shows Behind-the-Neck Lat Pulldown second. Accepted: a member who searches may see it, and
its first step is the warning. The search code is not changed.

## D5. The pictures
In `docs/exercise-library/repdb-match.json`. All ids exist at the pinned commit d5e0934. The RepDB files stay out of git (licence term
3); the picture action fetches them in each Android and iPhone build.

| Key | `repdb` | Mark |
|---|---|---|
| `air_bike` | `air-bike` | single, moving |
| `battle_ropes` | `battle-ropes` | single, moving |
| `elliptical` | `elliptical-trainer` | single, moving |
| `high_knees` | `high-knees` | single, moving |
| `jump_rope` | `jump-rope` | single, moving |
| `outdoor_cycling` | `cycling` | single, moving |
| `outdoor_run` | `running` | single, moving |
| `treadmill_run` | `treadmill-running` | single, moving |
| `walking` | `walking` | single, moving |
| `hiking` | `walking` | single, moving |
| `copenhagen_plank` | `copenhagen-plank` | single |
| `dead_hang` | `dead-hang` | single |
| `rkc_plank` | `plank` | single |
| `neutral_grip_dumbbell_press` | `close-grip-db-bench-press` | swap |
| `hindu_push_up` | `downward-dog-to-upward-dog` | |
| `seated_barbell_overhead_extension` | `barbell-overhead-extension` | |
| `seated_knee_tuck` | `bench-leg-pull-in` | swap (since D13) |
| `weighted_russian_twist` | `kettlebell-russian-twist` | |
| `barbell_21s` | `barbell-curl` | |
| `weighted_back_extension` | `back-extension` | out since D13: our own picture |
| `weighted_push_up` | `push-up` | out since D13: our own picture |
| `smith_machine_romanian_deadlift` | `smith-machine-rdl` | swap |
| `smith_machine_reverse_lunge` | `smith-machine-reverse-lunge` | |
| `smith_machine_bulgarian_split_squat` | `smith-machine-bulgarian-split` | |
| `single_leg_lying_leg_curl` | `single-leg-lying-leg-curl` | |
| `behind_the_neck_lat_pulldown` | `behind-the-neck-lat-pulldown` | |
| `single_arm_machine_shoulder_press` | `single-arm-machine-shoulder-press` | |
| `ez_bar_upright_row` | `ez-bar-upright-row` | |
| `smith_machine_front_squat` | `smith-machine-front-squat` | |

That is 21 older and 8 new = 29. Numbers 30 and 31 are our own pictures of `chest_supported_t_bar_row` (older) and `plate_loaded_t_bar_row`
(new): three files each in `apps/mobile/assets/exercise-pictures-own/` (`__start`, `__end`, `__thumb`, all `.webp`) and the key in
`tools/exercise-anim/qa.json`. 18 of the 31 have a start and an end picture, 13 are single.

**The sum, counted from the code on 24 Dec 2026** (`pictures.ts` 247 + `ownPictures.ts` 81 = 328 of 402):
| | Exercises | With the current pictures | Without | Old grey line drawing | Steps only |
|---|---|---|---|---|---|
| Today | 402 | 328 | 74 | 26 | 48 |
| Older ones that get a picture (21 + 1) | | +22 | -22 | -1 | -21 |
| New ones with a picture (8 + 1) | +9 | +9 | | | |
| New ones without | +11 | | +11 | | +11 |
| After this part | 422 | 359 | 63 | 25 | 38 |

The 63 = 52 older + 11 new. Part 2 draws 23 of them (12 older + 11 new), part 3 the other 40. The numbers when a T-bar picture is late: D9.

## D6. Captions
- `"moving": true` beside `"single": true` for the 10 rows marked above. `build-exercise-pictures.py` writes `moving: true` into the entry
  in `pictures.ts`; the type `ExercisePictures` gets `moving?: true`. The script stops with an error when `moving` has no `single`.
- `ExercisePictures.tsx`, one picture: `moving` -> label "During the exercise", spoken "<name>, during the exercise". Not `moving` ->
  "Hold", spoken "Hold position of <name>", as today. Our own single pictures are all holds and have no mark.
- `FrameLoop` in `ExerciseDemoSheet.tsx`: with `frames[1]` "Moving demo of the exercise"; without it "Picture of the exercise".

| Before | After |
|---|---|
| "Hold" under every single picture | "During the exercise" under the 10 moving ones, "Hold" under real holds |
| "Moving demo of the exercise" (spoken) for one still picture | "Picture of the exercise" |

## D7. Words outside the library
- `apps/dashboard/public/member-site/index.html` line 391: 402 -> 422, in the visible English and in `data-hi`. Every panel deploy
  publishes this file, so it is its own commit after the release is live (task 9.2). **Live** = public on Play and out on iPhone.
- Store text (`branding/mettleup/store/listing-draft.txt`, `docs/ios/APP-STORE-LISTING.md`): "with steps and drawings" becomes "with steps, most of them with
  pictures" (359 + 25 = 384 of 422; 328 + 26 = 354 of 402 today).
- Credits (`src/lib/credits.ts`): "Exercise pictures" and "Resized and recoloured for the app."
- Help article `exercises-and-your-own`: one sentence replaced (tasks 5.2). It stays under the 120-word cap (106 words today, 115 after).
- What's new draft: the line of task 5.3. No button: a line can open only
  a tab or a settings page, and the exercise list is neither.

## D8. Known limits kept on purpose
- Trainers' list (`apps/dashboard/src/crm/logic/exerciseCatalog.ts`) and busy machines (`packages/theme/src/busyMachines.ts` and its copy on
  the gym server) do not get the 20. An older app that opens a gym plan with an unknown exercise makes an own exercise, and the update
  cannot tell it from one the member made. A trainer can cause this today: for a typed name the gym panel offers "+ Add “Pendulum Squat”
  as your own exercise" (`WorkoutPlans.tsx`). Both lists follow in one small change when at least 80% of active phones have the new
  version; the main manager decides from the version count.
- The counting of a repaired per-side row (D2). Rare: one account on two phones.
- Longer Hevy names, an imported row beside a raw row, and free places on an old app: Known limits in `proposal.md`. The repo holds no real
  Hevy title of the 20, so `linkNames` stays empty.
- One account on two phones, after the own "Pendulum Squat" joined the library one on the new phone: the old phone can move its 12 sets to
  the raw name, and after its update show "Pendulum Squat" with 0 sets and "Pendulum Squat 2" with 12. Suspected, not run. No set is lost.
- An exercise the chat coach made (`src/ai/tools.ts`) stores no muscles, so the sync treats it like an imported one and links it.
- An old-style backup file (`src/cloud/snapshot.ts`) replaces the whole exercise table, so an own exercise stays own after it. The cloud
  copy and the new backup file (`src/cloud/copyLocal.ts`) join an exact name.
- Pictures after this part: 63 without = 52 older + 11 new. 25 of the older ones show the old grey line drawing; the other 27 older and
  the 11 new show steps only (38). Part 2 draws 12 older + 11 new. Part 3 = the other 40 older.
- The End picture of Behind-the-Neck Lat Pulldown (seen at commit d5e0934) shows the bar at the top of the neck, a little under ear level. The
  step says "stop at ear level", as the movement card does. Kept: the words are the safer of the two.
- The chest-supported picture has the same dark style as the others (A), unless the owner picks B, the new colour style on white. Only with B it
  looks different in the list, and that is then his choice.

## D9. When a T-bar picture is not ready
**The rule.** A late picture never holds up the exercises.
- (a) `chest_supported_t_bar_row` is in the app already. Picture late = it ships without it, with steps only as today, and with its new search
  words. The picture comes in the next part.
- (b) `plate_loaded_t_bar_row` is new. Picture late = the exercise waits for the next part and comes with its picture.
- The 11 new exercises marked "none in part 1" in `new-rows.json` ship with steps only, as planned. This rule does not touch them.

**Ready** (checked once for each picture, in task 1.1) = every point below is true in its folder under `D:/Brain/Projects/mettleup-exercise-clips/`:
| Exercise | Folder |
|---|---|
| `chest_supported_t_bar_row` | `tbar-chest-supported/` |
| `plate_loaded_t_bar_row` | `tbar-machine/` |

- the three finished files are there: `<key>__start.webp` and `<key>__end.webp` (384 x 384) and `<key>__thumb.webp` (144 x 144);
- its `README.md` has a line in this form: `Approved pictures: "<the owner's words>" (<date, time>), look <name>, run <run id>, tries <number>`;
- only for `chest_supported_t_bar_row`: the End picture shows the muscles as the library row has them: main = upper back, helping = lats. Lats in the main
  colour = late. The movement card in the folder also calls the lats a main muscle; for the picture this line wins.

Anything less = late. The builder never draws, exports or renames a picture. The helper that draws it makes the three files after the owner's
yes. For the standing machine: `export_pictures.py --look D` from the clear stills of run 51554884869, not from `round3-start.png` and
`round3-end.png`, which already have the dark card in them. For the chest-supported one: `--look D` too, when
the owner says A or does not answer; the colour look only when he says B (the script has no white look yet).
On 24 Dec 2026, 16:30 both are late: the standing one has passed pictures but no approval line and no finished files; the other is not drawn yet.

Never look for the files on origin/main: `exercisePictures.test.ts` allows a picture there only for an exercise that is in the library, so
the pictures and the library rows land in one commit (task 2.8).

**The numbers.** Every file of this change is written for "both ready".
| | Both ready | Only chest-supported ready | Only standing ready | None ready |
|---|---|---|---|---|
| Exercises in the library | 422 | 421 | 422 | 421 |
| New exercises | 20 | 19 | 20 | 19 |
| New pictures (older + new) | 22 + 9 = 31 | 22 + 8 = 30 | 21 + 9 = 30 | 21 + 8 = 29 |
| Of these start and end / single | 18 / 13 | 17 / 13 | 17 / 13 | 16 / 13 |
| With the current pictures (328 + new) | 359 | 358 | 358 | 357 |
| Without | 63 | 63 | 64 | 64 |
| Old grey line drawing / steps only | 25 / 38 | 25 / 38 | 25 / 39 | 25 / 39 |
| Part 2 draws (older + new) | 12 + 11 = 23 | 23 and the standing T-bar row | 13 + 11 = 24 | 24 and the standing T-bar row |

**(a) The chest-supported picture is late: what changes**
| Task or file | Change |
|---|---|
| specs, proposal, 1.4, 5.5, 9.4 | the numbers of the table above |
| specs, "the owner's case" | "and its page shows a "Start" and an "End" picture" becomes "and its page shows no picture frame" |
| 2.8, 4.3 | without its three files, its key in `EXPECTED` and its entry in `qa.json` |
| 5.3 | "22 more exercises now have new pictures, like the Chest-Supported T-Bar Row." becomes "21 more exercises now have new pictures." |
| 5.5 | one more tracker row: "Picture of Chest-Supported T-Bar Row, the machine at the owner's gym" |
| 6.1 step 1, 6.3 | "Lie face down on the angled pad with your feet on the platform." visible under "How to"; "Start position of Chest-Supported T-Bar Row" not visible |
| 7.2 item 2 | "Open it and tap How to. Are the steps right for your machine? Its picture comes in the next part." |

**(b) The standing picture is late: what changes**
| Task or file | Change |
|---|---|
| specs, proposal | the numbers of the table above; "the other 19" becomes "the other 18"; 421 after an old-style backup file becomes 420. The scenario "the standing T-bar row machine has its own row and no chest pad" goes out, and so do the lines with Standing T-Bar Row Machine in "the first two answers". The two raw name scenarios and the In use scenario use Pendulum Squat |
| 1.2, 1.5 | key `pendulum_squat`, name "Pendulum Squat 2"; "the other 18 added"; 422 becomes 421, 421 becomes 420 |
| 1.3 | 421 and 19 keys; no test of the standing T-bar steps; nine sore areas; the D4 tables without the standing row: "t bar row machine" then has no second result, and the lines "standing t bar" and "standing t bar row machine" go out; Pendulum Squat = "Machine" in the In use test |
| 1.4, 9.4 | the numbers of the table above |
| 2.1, 2.6 | leave out the row and its `SORE` key |
| 2.4, 2.5, 5.4, 9.2 | 422 becomes 421 |
| 2.8, 4.3 | without its three files, its key in `EXPECTED` and its entry in `qa.json` |
| 5.3 | "20 new exercises" becomes "19 new exercises" |
| 5.5 | 16 exercises in place of 17, without the T-bar row; one more tracker row: "Add the Standing T-Bar Row Machine with its picture" |
| 6.1 step 1b | goes out |

Both late = do both tables. Then 2.8 and 4.3 have nothing to bring in: write "both pictures late" there.

## D10. 21 more own pictures (added 25 Dec 2026)
Drawn by us with the cloud Blender recipe of `tools/exercise-anim` (look D, the dark style of the main set), Rs 0, no outside source. Each has a start, an end and a
list picture. No row, name, step or search word changes, so the library version stays 3. The code does not change: `ownPictures.ts` is written by
`export_pictures.py --index` from the files in the folder.

- Older, had the old grey line drawing (11): `barbell_spider_curl`, `cable_hip_adduction`, `cable_preacher_curl`, `cable_shrug`, `cable_skull_crusher`,
  `chest_supported_reverse_fly`, `incline_bench_preacher_curl`, `lying_cable_curl`, `single_arm_overhead_cable_extension`, `straight_bar_cable_row`, `zottman_curl`
- Older, had steps only (6): `cable_woodchop`, `curtsy_lunge`, `incline_y_raise`, `kneeling_cable_pulldown`, `kneeling_cable_triceps_extension`, `single_arm_cable_preacher_curl`
- New in this change (4): `cable_side_bend`, `neutral_grip_lat_pulldown`, `single_arm_machine_row`, `single_arm_rope_pushdown`

**The picture numbers with these 21. This table wins over the numbers of D5, D8, D9 and "Who sees what". The tables of D11 (19 more) and D13 are newer and win over this one. `zottman_curl` is out since D13.**
| | Both T-bar pictures ready | Only chest-supported ready | Only standing ready | None ready (today) |
|---|---|---|---|---|
| Exercises in the library | 422 | 421 | 422 | 421 |
| New pictures (29 to 31 of D9, and 21) | 52 | 51 | 51 | 50 |
| Of these start and end / single | 39 / 13 | 38 / 13 | 38 / 13 | 37 / 13 |
| With the current pictures | 380 | 379 | 379 | 378 |
| Without | 42 | 42 | 43 | 43 |
| Old grey line drawing / steps only | 14 / 28 | 14 / 28 | 14 / 29 | 14 / 29 |
| Still to draw: part 2 / part 3 | 17 / 25 | 17 / 25 | 18 / 25 | 18 / 25 |

6 of the 21 were on the list of part 2 and 15 on the list of part 3.

**A phone test that this breaks.** `qa/phase2-c.yaml` proves the drawing credit on Zottman Curl, which now has our picture and no credit. It moves to Stomach Vacuum,
one of the 14 that keep the line drawing (the tool cannot draw a belly that pulls in, so it stays longest). A unit test reads the name from that flow and is red
as soon as the exercise gets a picture, so the next batch finds it before a cloud run does.

## D11. 19 more own pictures (added 25 Dec 2026)
Made the same way as the 21 of D10 (look D, cloud Blender, Rs 0, no outside source; start, end and list picture). No row, name, step or search word changes, so the
library version stays 3. Source folders: `D:/Brain/Projects/mettleup-exercise-clips/pictures-batch/ready-4/` (4, Smith machine), `ready-5/` (8, free weights), `ready-6/` (7, plate-loaded; `iso_lateral_chest_press`,
`plate_loaded_decline_chest_press` and `plate_loaded_incline_chest_press` were drawn again and come from `ready-redo-b/`).

- Older, had the old grey line drawing (8): `behind_the_head_skull_crusher`, `jm_press`, `reverse_grip_bench_press`, `seated_dumbbell_calf_raise`, `smith_machine_deadlift`,
  `smith_machine_good_morning`, `smith_machine_incline_press`, `standing_barbell_overhead_extension`
- Older, had steps only (5): `iso_lateral_chest_press`, `iso_lateral_high_row`, `meadows_row`, `reverse_preacher_curl`, `trap_bar_shrug`
- New in this change (6): `pendulum_squat`, `plate_loaded_decline_chest_press`, `plate_loaded_incline_chest_press`, `plate_loaded_shoulder_press`, `smith_machine_close_grip_bench_press`,
  `v_squat_machine`

**The picture numbers. This table wins over every older one (D5, D8, D9, D10, "Who sees what"); the table of D13 is newer and wins over this one.** Counted from the library, `repdb-match.json` (276), our own pictures (102 + 19 = 121) and `media.ts`.
| | Both T-bar pictures ready | Only chest-supported ready | Only standing ready | None ready (today) |
|---|---|---|---|---|
| Exercises in the library | 422 | 421 | 422 | 421 |
| New pictures (29 to 31 of D9, 21 of D10, and 19) | 71 | 70 | 70 | 69 |
| Of these start and end / single | 58 / 13 | 57 / 13 | 57 / 13 | 56 / 13 |
| With the current pictures | 399 | 398 | 398 | 397 |
| Without | 23 | 23 | 24 | 24 |
| Old grey line drawing / steps only | 6 / 17 | 6 / 17 | 6 / 18 | 6 / 18 |
| Still to draw: part 2 / part 3 | 7 / 16 | 7 / 16 | 8 / 16 | 8 / 16 |

10 of the 19 were on the list of part 2 and 9 on the list of part 3. Of the 19 new exercises, 18 now have a picture; only Single-Leg Seated Leg Curl shows steps only.

**The phone tests that this breaks.** Two flows prove "no picture frame" on an exercise that now has our picture. `qa/uat-rel-pics-own.yaml`: Iso-Lateral Chest Press -> Swimming (the tracker
says it stays with steps only, so it stays longest). `qa/uat-rel-new-exercises.yaml`, step 5: V-Squat Machine -> Single-Leg Seated Leg Curl, the last new exercise with steps only. A unit test
reads the names from both flows and is red as soon as one of them gets a picture. The drawing credit stays on Stomach Vacuum, one of the 6 that keep the line drawing.

## D12. An own exercise keeps its counting after a restore (added 25 Dec 2026, review find F1)
**The fault.** A restore puts the sets of an own exercise on the exercise of the same name that the phone already has (`applyOne` case `x`, `sameAs`, in
`src/cloud/copyLocal.ts`). It dropped how the own exercise counts its weight. A normal set has no counting of its own (`load_mode` NULL) and is read with the
counting of its exercise (`setVolumeKg`, `setCounting`). So a set logged as total became "per side" and its total weight doubled. The other way round it halved.

**The decision.** The same rule as the merge screen (`mergeExercise`, "Sets keep the counting they were logged with"):
- The counting of an exercise is read in one place, `countingOf(stored, entry)` in `src/tracker/db/exerciseInfo.ts`: the stored `load_mode`, else the library's, else `one`. `resolveExercise` uses it too.
- On `mapped`, the restore compares the copy's exercise with this phone's row, after ALL own exercises are written: a later one can change that row's counting (three phones). When they count differently, it remembers the copy's counting for that exercise, for this run.
- Case `w` writes that counting on a set that has none. A set with its own counting keeps it. Same counting: nothing is written.
- The same in `resolve` for a library exercise of the copy that lands on the member's OWN exercise of that name (a phone where the own exercise took the name,
  so the library one was never added): the other phone's counting goes on the set. A backup FILE says it where the member changed it (`libraryEdits`, given to
  `applyInTransaction` as an optional argument); else it is the library's counting. The row found is remembered, so it is read once and not for each set.
- The ACCOUNT copy does not say it (card R-1330): there the library's counting is taken, not this phone's as before. It is right for every member who never changed the counting
  of that library exercise, the usual case; it is wrong only after such a change, or when the other phone's is a linked import that keeps "as typed".
- The exercise row of this phone is not changed. No schema change.

**Why one run is enough.** The server's own exercise is never on this phone under its id, so every bring-back applies it again (`planMerge`), before the workouts (`ORDER`).
The map is made again each time. `pullCopy` always reads the whole copy.

**What needs no change.**
- Routines: `sets_json` can hold a target weight. All 8 new per-side exercises use `side`: the member types the same number as before, so the target stays right.
  For "each dumbbell" against "as typed" the target is not converted; the merge screen and the Counting menu do not convert it either.
- The last empty workout holds exercises and a number of sets; "routine from a workout" holds a day. No weight in either.
- Records: `rebuildRecordLog` and the exercise page read the sets again after the restore, so they follow the counting on the set. Records compare only sets
  of one counting (R-358): the page shows no best for the new counting until the member logs the first set in it, as after a merge.
- An app update without a restore: the own exercise stays the member's (`planCatalogSync` skips it). Present test in `catalogUpdateV3.test.ts`.

Rejected: write the counting on the library row of this phone. That row's counting is not in the cloud copy, so the next phone would double the sets again.

## D13. The last own pictures, and the pictures that a coach found wrong (added 25 Dec 2026)
A coach looked at every picture, ours and those of the bought library (RepDB). Made the same way as D10 (look D, cloud Blender, Rs 0, no outside source). No row, name, step or
search word changes, so the library version stays 3. Source: `ready-7/`, `ready-8/`, `ready-9/`, `ready-redo-a/`, `ready-redo-c/`, `ready-redo-d/` in `D:/Brain/Projects/mettleup-exercise-clips/pictures-batch/`.

- **(a) 8 older exercises that had no current picture.** Old grey line drawing: `decline_dumbbell_skull_crusher`, `decline_oblique_crunch` (from `ready-redo-d/`). Steps only: `burpee`,
  `dumbbell_leg_curl`, `handstand_push_up` (from `ready-redo-d/`), `plank_shoulder_tap`, `toes_to_bar`, `waiter_curl`.
- **(b) 9 pictures of the bought library that show another movement or leave out the weight.** `weighted_push_up`, `weighted_back_extension`, `seated_leg_press`, `barbell_sumo_squat`,
  `dumbbell_triceps_kickback`, `single_arm_cable_pushdown` (`ready-8/`), `arnold_press`, `rear_delt_fly`, `fire_hydrant` (`ready-9/`). `picturesFor` takes the library picture first, so the
  key goes out of `matches` in `repdb-match.json` and into `dropped` with the reason. Then the build does not make or pack the library file, and our picture shows. `pictures.ts` is
  written again by `write_ts` of `build-exercise-pictures.py`. The code of `picturesFor` does not change.
- **(c) 13 own pictures drawn again.** In the app since November (8, `ready-redo-c/`): `behind_the_back_wrist_curl`, `iso_lateral_low_row`, `kettlebell_clean_and_press`, `knee_plank` (one
  picture, "Hold"), `seated_cable_rear_delt_fly`, `weighted_chin_up`, `weighted_sissy_squat`, `wide_grip_ez_bar_curl`. Only in this build (5): `curtsy_lunge`, `lying_cable_curl`,
  `single_arm_machine_row`, `standing_barbell_overhead_extension` (`ready-redo-a/`), `meadows_row` (`ready-8/`, not the one in `ready-redo-a/`). Same file names, new files.
- **(d) 2 library pictures in the wrong order.** `barbell_hip_thrust` and `seated_knee_tuck` get `"swap": true`: RepDB draws the end first. The list picture is cut from the new start.
- **(e) `zottman_curl` goes out.** Three tries did not show the turn of the hands. It shows the old line drawing with its credit, as before this change. RepDB stays `dropped` for it.

(b) and (c) are 22 pictures drawn again. 15 of the 22 are in the live app (8 own, 7 library), and so is the Barbell Hip Thrust of (d): 16 exercises of the live app get a corrected picture.

**The picture numbers. This table wins over every older one (D5, D8, D9, D10, D11).** Since D14 its first column holds. Counted from the library, `repdb-match.json` (276 - 9 = 267), our own pictures (121 + 8 + 9 - 1 = 137) and `media.ts`.
| | Both T-bar pictures ready | Only chest-supported ready | Only standing ready | None ready (today) |
|---|---|---|---|---|
| Exercises in the library | 422 | 421 | 422 | 421 |
| Exercises with a new picture (had none before this change) | 78 | 77 | 77 | 76 |
| Of these start and end / single | 65 / 13 | 64 / 13 | 64 / 13 | 63 / 13 |
| With the current pictures | 406 | 405 | 405 | 404 |
| Without | 16 | 16 | 17 | 17 |
| Old grey line drawing / steps only | 5 / 11 | 5 / 11 | 5 / 12 | 5 / 12 |
| Still to draw: part 2 / part 3 | 6 / 10 | 6 / 10 | 7 / 10 | 7 / 10 |

**The phone test that this breaks.** `qa/uat-rel-pics-own.yaml` proves the way from line drawing to own picture on Zottman Curl. It moves to Decline Oblique Crunch. One more block there: Arnold
Press, our picture in place of the library one. The drawing credit stays on Stomach Vacuum, one of the 5 that keep the line drawing.

**A picture that must stay out later.** (a) or (c): take its files and its key out again. (b): also move the key back from `dropped` to `matches`; then the library picture shows as before.

## D14. The two T-bar pictures came in (25 Dec 2026)
The owner saw both machines on one sheet and said: "And number 6, that is the T-bar picture, that also looks great." (main chat, 25 Dec 2026, about 09:47). That is answer 6A: the dark
style, look D. Both are "ready" (D9), so nothing of tables (a) and (b) of D9 holds any more. The row, its search words, its sore area and its tests are in. The library version stays 3: it
is not released yet.
- Runs: `chest_supported_t_bar_row` 51657782440, `plate_loaded_t_bar_row` 51554884869.
- One point of D9 goes out: "the End picture shows the muscles". Look D shows no muscles in colour in any picture, and the owner picked look D. The muscles stand in words on the page.

**The newest numbers. This table wins over every older one.** Counted from the part files, `repdb-match.json` (267), our own pictures (137 + 2 = 139, 412 files) and the `ek` field.
| | After part 1 |
|---|---|
| Exercises in the library / new | 422 / 20 |
| Exercises with a new picture (older / new) | 78 (59 / 19) |
| Of these start and end / single | 65 / 13 |
| With the current pictures | 406 |
| Without | 16 |
| Old grey line drawing / steps only | 5 / 11 |
| Still to draw: part 2 / part 3 | 6 / 10 |

## D15. A clean floor in the library pictures (25 Dec 2026)
Found by the MAIN chat in the real phone pictures of round 51723592944: the End picture of Wide-Grip Bench Press stood on a light blue disc.
Cause: `recolour()` in `apps/mobile/scripts/build-exercise-pictures.py` made only the outer 9 dots of the floor shadow dark. Checked on all 520 pictures:
79 pictures of 65 exercises had such a disc or bits of one, most of them in the live app too.
Repair: `floor_shadow()`. The shadow has the colour of metal, but no dark line between it and the ground; a mat, a bench and a plate have that line.
Proof: all 79 looked at before and after, the other 441 are the same dot for dot (limit 38 of 255, 40 dots). No file name, count, word or credit changes.
Phone proof: `uat-rel-pics-own` shows Wide-Grip Bench Press.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| catalogData.ts, exerciseCatalog.ts (F-phone-1100) | exercise list, exercise picker, exercise detail | still works: exercise list; still works: exercise picker; still works: exercise detail page | `uat-rel-new-exercises.yaml` (new), `uat-rel-pics-own.yaml`, `ios-r985-whole-words.yaml` |
| Exercise names | workout, history, share | still works: workout; still works: workout history; still works: workout share | `uat-rel-new-exercises.yaml` |
| Exercise names | routines, Android watch | still works: routines; still works: Android watch | `uat-rel-new-exercises.yaml`; `wear-build.yml` run |
| Search words | exercise search, body area search | still works: search | `test/tracker/newExercises.test.ts`, `exerciseSearchEveryday.test.ts`, `exerciseSearchBodyAreas.test.ts`, `uat-rel-r788-search.yaml` |
| catalogSync.ts (F-phone-1101) | app update, first set-up (onboarding/db/catalog.ts), demo data (dataActions.ts), search on an updated phone | an updated phone finds the right machine first; the chat coach knows the new words on an updated phone; update with 500 workouts, routines, own exercises and exercise settings; the library update fails; new install has all 422 (first set-up); demo data tests | `test/tracker/catalogUpdateV3.test.ts` (new), `test/onboarding/catalog.test.ts`, the "library" check in `update_proof.py` |
| catalogSync.ts after a restore (copySync.ts, backupStore.ts) | cloud copy restore, backup file restore, folder backup | restore from an old cloud copy on a new phone; restore from the cloud copy or a new backup file joins an own exercise; restore from an old-style backup file keeps an own exercise; folder restore tests | `test/cloud/cloudCopy.test.ts`, `test/tracker/catalogUpdateV3.test.ts`, `test/cloud/backupSafety.test.ts` |
| copyLocal.ts `applyOne`, `resolve` (D12) | cloud copy restore, backup file restore (replace and add), two phones with one account, history totals, records, routines, last empty workout | an own exercise that counts the total keeps its weight; an own exercise that counts per side keeps its weight; a second restore gives the same numbers; negative: same counting, nothing is written; a new workout of the other phone keeps its counting; still works: records after a restore; still works: routines after a restore | `test/cloud/cloudCopy.test.ts` |
| exerciseInfo.ts `countingOf` (D12) | every screen that reads an exercise through `resolveExercise` | still works: exercise detail page; still works: workout history | `test/cloud/cloudCopy.test.ts`, `setCounting.test.ts`, `phase2Types.test.ts` |
| Picture and search words of `chest_supported_t_bar_row` | plan builder (back rows, middle and advanced level), ready programs, swap lists, "busy machines" (it is on that list already) | still works: plan builder, quick workout and focus block; still works: swap lists; the owner's case; the two T-bar machines show their own pictures. Its key, name and muscles do not change | `test/tracker/newExercises.test.ts`, `exercisePictures.test.ts`, the present tests of programs and plans |
| Main and helping muscles of the 20 rows, read by `volume.ts` (`muscleSets`) and `bodyMap.ts` (F-phone-906, 1103, 1314, 604) | body map, muscle totals | still works: body map; still works: muscle totals | `test/tracker/newExercises.test.ts`, `bodyMapRanges.test.ts`, `phase2Types.test.ts` |
| fit.ts, builder.ts (F-phone-924, 925, 929, 903) | plan builder, quick workout, swaps | still works: plan builder, quick workout and focus block; negative: five swap lists without it | `test/tracker/newExercises.test.ts` and the present plan tests |
| folderRepo.ts `exerciseIdsForKeys` | swap in a workout, swap in a routine, plan builder, ready programs, quick workout, gym plans | swap to a name the member already has (workout, routine, plan builder); still works: plan builder, quick workout and focus block; an older app gets a gym plan with a new exercise | `test/tracker/catalogUpdateV3.test.ts` and the present tests of programs and plans |
| builder.ts `keysInUse` | swap list in a workout and in a routine | negative: a swap list never offers what is already there | `test/tracker/newExercises.test.ts` |
| exerciseLimit.ts | New exercise form, its line, opening a routine file | an own exercise that the library now has frees a place (New exercise form and its line); still works: opening a routine file | `test/plan/r729ExerciseLimit.test.ts` |
| tools.ts `findForChat` | chat coach, offline coach (`localCoach.ts`) | the chat coach takes "lat pull" as Lat Pulldown | `test/ai/auditC3Coach.test.ts` |
| credits.ts | Credits screen | the credits say what we changed | `test/tracker/newExercises.test.ts` |
| pictures.ts read by liveCardImage.ts | live workout card picture | still works: live workout card picture | `test/tracker/newExercises.test.ts`, `onePictureLook.test.ts` |
| Exercise names read by inUse.ts | In use screen | still works: In use screen | `test/tracker/newExercises.test.ts`, `machineInUse.test.ts` |
| Exercise names read by importMatch.ts | Hevy import, Strong import, "Same as?" step | still works: import with "Same as?" (Hevy and Strong file) | `test/tracker/newExercises.test.ts`, `phase4ImportsC.test.ts`, `strongImport.test.ts` |
| Search words read by exerciseGuess.ts | New exercise form | still works: guess on the New exercise form | `test/tracker/newExercises.test.ts`, `phase4Exercises.test.ts` |
| balanceBlock.ts (F-phone-539) | focus block | still works: plan builder, quick workout and focus block | `test/tracker/balanceBlock.test.ts` |
| repdb-match.json, pictures.ts, ownPictures.ts (D13) | exercise page, list, pop-up, How to card, live workout card, build action | still works: exercise list; still works: exercise detail page; the build action makes exactly the files of the match list (picture list test, cloud); still works: live workout card picture; still works: a real hold | `exercisePictures.test.ts`, `onePictureLook.test.ts`, `newExercises.test.ts`, `uat-rel-pics-own.yaml` |
| ExercisePictures.tsx, pictures.ts (F-phone-711) | exercise detail, holds | still works: exercise detail page; still works: a real hold | `exercisePictures.test.ts`, `uat-rel-pics-own.yaml` |
| ExerciseDemoSheet.tsx (F-phone-711, 900) | exercise pop-up in the workout, exercise pop-up in the picker, exercise clips | a still picture is not called a moving demo (pop-up from the workout and the picker); still works: workout; still works: exercise picker; the clips test | `exercisePictures.test.ts`, `exerciseClips.test.ts`, `onePictureLook.test.ts`, `phase0RestLateCredits.test.ts` |
| build-exercise-pictures.py | none: only the build uses it | the picture list test | `exercisePictures.test.ts` |
| Gym plans (plansService.ts reads names) | gym plans, routine files | an older app gets a gym plan with a new exercise; the routine file test | `test/tracker/catalogUpdateV3.test.ts` |
| Trainers' list (not changed) | gym panel plan view | still works: gym panel plan view | the present dashboard exercise list test |
| member-site/index.html | website count | website count | live read after the release |

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| New member | 422 exercises: 406 with the current pictures, 5 with the old grey line drawing, 11 with steps only | Log and plan any of them |
| Member who updates | The same, with all their own data | The same |
| Member with an own exercise of the same name | Their own exercise as before, without our picture, also after a swap to that name | Keep using it |
| Member on an older version | The app as before; a new exercise from a plan shows by name | Update from the store |
| Member with a sore area | The ten exercises are not suggested for that area | Still find them by search |
| Signed-out or offline member | The same as others; the library is in the app | The same |
| Trainer, owner, staff | The same list as today, without the 20 | Type a new name and add it to a plan as an own exercise, as today. A member on an old version then gets an own exercise without our picture |
| HQ | No change | No change |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Member logs a new exercise | Gym mates who see the shared workout | The exercise name; no picture on an older app | As for any shared workout today | As today; no new message |
| Trainer sends a plan with a new name | Member on the new version | The library exercise with steps and picture | As for any plan today | As today, when the app comes to the front |
| Trainer sends a plan with a new name | Member on an older version | An own exercise with that name | As for any plan today | As today |
| The release goes out | All members | "What's new" card | In the app, first start after the update | At once on that start |

## Source of truth and refresh
- Library: the part files in the repo, bundled in the app; the phone's `exercises` table is a copy, renewed at the first start of a new version.
- History, routines, rest times, hidden exercises: the phone's database. The cloud copy is a backup of it.
- Pictures: bundled in the app, so there is no loading state and no internet need.

## Android and iPhone
Same code, words and pictures, same batch. The difference is only in proof: `update_proof.py` on Android, the `ios-update` trial on iPhone.
