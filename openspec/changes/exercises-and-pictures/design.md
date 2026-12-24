# Design: exercises-and-pictures

Evidence: `planning-notes.md` (three helpers, 24 Dec 2026), `new-rows.json` (the 20 rows), `picture-sources.csv` (every picture
judged). "Run" in the notes means the real generator and the app's own search and swap code on a copy; no phone has run.
Frozen and untouched: `src/engine/*`, `src/db/schema.ts`. No schema change, no migration, no server change.

## D1. Rows and library version
- The rows go in `docs/exercise-library/part_A..E.json`, in the part named in `new-rows.json`, copied without a change.
- `apps/mobile/scripts/build-exercise-catalog.py` writes `apps/mobile/src/tracker/catalog/catalogData.ts`. Never edit it by hand.
- `CATALOG_VERSION` in `apps/mobile/src/tracker/catalog/exerciseCatalog.ts`: 2 -> 3. Without it, updated phones get no new row.

## D2. Name repair in `catalogSync.ts`
- Cause: `resolve` in `src/cloud/copyLocal.ts` names an exercise it does not know after its key, with group "core", equipment
  "other" and a 2.5 kg step. The next library update links it by key but keeps the raw name and facts.
- `SyncPlan` gets `repairs: { id: string; name: string; entry: CatalogEntry; logType: LogType | null }[]`.
- A row is repaired only when all are true: `catalogEntry(r.catalogKey)` exists, `r.own` is not true, `r.name === entry.key`, and
  `entry.key` contains `_`. The last test leaves one-word names such as "plank" to the restyle that exists today.
- Name: `entry.name`. Taken = `normName` of every OTHER row's name, plus the names given in this run. When taken, try
  `${entry.name} 2`, then 3, and so on.
- A repaired row gets `name: null` in `refresh`, so it is never renamed twice.
- One UPDATE for each repair, after `links` and before `insertCatalogEntries`, values made as in `catalogRow`:
  `UPDATE exercises SET name = ?, aliases = ?, muscle_group = ?, secondary_muscles = ?, equipment = ?, is_compound = ?,
  increment_kg = ?, log_type = COALESCE(log_type, ?) WHERE id = ? AND muscles IS NULL`. `logType` = `linkLogType(entry, r.sets)`.
- Rejected: the simple repair (write `entry.name` only). `exercises.name` is UNIQUE, so a member with an own exercise of that
  name gets an error, the whole step rolls back at every start, and the phone never gets the new exercises.
- Rejected: change `resolve` to write "Plate Loaded T Bar Row" and repair that form too. A Hevy import can hold exactly such a
  name ("Pull Up"), and the repair would then overwrite a name the member knows. `copyLocal.ts` is not changed.

## D3. Sore areas and "never suggested" in `src/tracker/plans/fit.ts`
| Sore area | Keys added to `SORE` |
|---|---|
| shoulder | `plate_loaded_shoulder_press`, `single_arm_machine_shoulder_press`, `ez_bar_upright_row`, `behind_the_neck_lat_pulldown` |
| elbow | `smith_machine_close_grip_bench_press` |
| lower_back | `plate_loaded_t_bar_row`, `smith_machine_romanian_deadlift` |
| knee | `smith_machine_reverse_lunge`, `smith_machine_bulgarian_split_squat` |

- New export: `NEVER_SUGGESTED: ReadonlySet<string> = new Set(['behind_the_neck_lat_pulldown'])`.
- Used in `SWAP_POOL` (`src/tracker/plans/builder.ts`) and in the CATALOG loop of `bestFor` (`src/tracker/engine/balanceBlock.ts`,
  which is not the frozen engine folder). Other suggestion lists name their keys by hand, so they need no change.

## D4. Search words and their first result
Changes to existing rows (only `aliases`):
| Row | Remove | Add |
|---|---|---|
| `chest_supported_t_bar_row` | "t bar row machine" | |
| `close_grip_lat_pulldown` | "neutral grip pulldown" | |
| `hack_squat` | | "plate loaded hack squat" |
| `leg_press` | | "plate loaded leg press" |
| `iso_lateral_high_row` | | "plate loaded high row" |
| `iso_lateral_low_row` | | "plate loaded low row" |

| Member types | First result |
|---|---|
| t bar row machine; t bar machine; plate loaded; plate loaded t bar row | Plate-Loaded T-Bar Row |
| t bar row | T-Bar Row |
| chest supported t bar row | Chest-Supported T-Bar Row |
| neutral grip pulldown | Neutral-Grip Lat Pulldown |
| close grip pulldown | Close-Grip Lat Pulldown |
| plate loaded hack squat | Hack Squat |
| plate loaded leg press | Leg Press |
| plate loaded high row | Iso-Lateral High Row |
| plate loaded low row | Iso-Lateral Low Row |
| plate loaded row | Iso-Lateral Row |
| behind the neck pulldown | Behind-the-Neck Lat Pulldown |
| smith rdl | Smith Machine Romanian Deadlift |

"lat pulldown" shows Behind-the-Neck Lat Pulldown second. Accepted: a member who searches may see it. The search code is not changed.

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
| `seated_knee_tuck` | `bench-leg-pull-in` | |
| `weighted_russian_twist` | `kettlebell-russian-twist` | |
| `barbell_21s` | `barbell-curl` | |
| `weighted_back_extension` | `back-extension` | |
| `weighted_push_up` | `push-up` | |
| `smith_machine_romanian_deadlift` | `smith-machine-rdl` | swap |
| `smith_machine_reverse_lunge` | `smith-machine-reverse-lunge` | |
| `smith_machine_bulgarian_split_squat` | `smith-machine-bulgarian-split` | |
| `single_leg_lying_leg_curl` | `single-leg-lying-leg-curl` | |
| `behind_the_neck_lat_pulldown` | `behind-the-neck-lat-pulldown` | |
| `single_arm_machine_shoulder_press` | `single-arm-machine-shoulder-press` | |
| `ez_bar_upright_row` | `ez-bar-upright-row` | |
| `high_to_low_cable_fly` | `cable-fly` | |

That is 21 older and 8 new = 29. Number 30 is our own picture of `plate_loaded_t_bar_row`: three files in
`apps/mobile/assets/exercise-pictures-own/` (`__start`, `__end`, `__thumb`, all `.webp`) and its key in `tools/exercise-anim/qa.json`.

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
- `apps/dashboard/public/member-site/index.html` line 391: 402 -> 422, in the visible English and in `data-hi`. Live only after the release.
- Help article `exercises-and-your-own`: one sentence replaced (tasks 5.2). It stays under the 120-word cap (106 words today).
- What's new draft: "20 new exercises, like the Plate-Loaded T-Bar Row, and pictures for 21 older ones." No button: a line can open only
  a tab or a settings page, and the exercise list is neither.

## D8. Known limits kept on purpose
- Trainers' list (`apps/dashboard/src/crm/logic/exerciseCatalog.ts`) and busy machines (`packages/theme/src/busyMachines.ts` and its copy on
  the gym server) do not get the 20. An older app that opens a gym plan with an unknown exercise makes an own exercise, and the update
  cannot tell it from one the member made. Both follow in one small change when at least 80% of active phones have the new
  version; the main manager decides from the version count.
- Pictures after this part: 64 without = 53 older + 11 new. Part 2 draws 13 older + 11 new. Part 3 = the other 40 older.

## D9. When the T-bar picture is not ready
Checked once, in task 1.1. If the three files are not on origin/main: leave `plate_loaded_t_bar_row` out of the part files and out of `SORE`;
keep "t bar row machine" on `chest_supported_t_bar_row`; use 421, 19 and 29 for 422, 20 and 30; use `pendulum_squat` in place of
`plate_loaded_t_bar_row` in the repair test and "Pendulum Squat" in the words of D7; leave out the first row of the D4 search table.
Without pictures stays 64, with pictures becomes 357.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| catalogData.ts, exerciseCatalog.ts (F-phone-1100) | exercise list, exercise picker, exercise detail | still works: exercise list; still works: exercise picker; still works: exercise detail page | `uat-rel-new-exercises.yaml` (new), `uat-rel-pics-own.yaml`, `ios-r985-whole-words.yaml` |
| Exercise names | workout, history, share | still works: workout; still works: workout history; still works: workout share | `uat-rel-new-exercises.yaml` |
| Exercise names | routines, Android watch | still works: routines; still works: Android watch | `uat-rel-new-exercises.yaml`; `wear-build.yml` run |
| Search words | exercise search, body area search | still works: search | `test/tracker/newExercises.test.ts`, `exerciseSearchEveryday.test.ts`, `exerciseSearchBodyAreas.test.ts`, `uat-rel-r788-search.yaml` |
| catalogSync.ts (F-phone-1101) | app update, first set-up (onboarding/db/catalog.ts), demo data (dataActions.ts) | update with 500 workouts, favourites, routines and own exercises; new install has all 422 (first set-up); demo data tests | `test/tracker/catalogUpdateV3.test.ts` (new), `test/onboarding/catalog.test.ts`, `update_proof.py` |
| catalogSync.ts after a restore (copySync.ts, backupStore.ts) | cloud copy restore, backup file restore, folder backup | restore from an old cloud copy on a new phone; backup file and folder restore tests | `test/tracker/catalogUpdateV3.test.ts`, `test/cloud/backupSafety.test.ts` |
| fit.ts, builder.ts (F-phone-924, 925, 929, 903) | plan builder, quick workout, swaps | still works: plan builder, quick workout and focus block; negative: five swap lists without it | `test/tracker/newExercises.test.ts` and the present plan tests |
| balanceBlock.ts (F-phone-539) | focus block | still works: plan builder, quick workout and focus block | `test/tracker/balanceBlock.test.ts` |
| ExercisePictures.tsx, pictures.ts (F-phone-711) | exercise detail, holds | still works: exercise detail page; still works: a real hold | `exercisePictures.test.ts`, `uat-rel-pics-own.yaml` |
| ExerciseDemoSheet.tsx (F-phone-711, 900) | exercise pop-up in the workout, exercise pop-up in the picker, exercise clips | a still picture is not called a moving demo (pop-up from the workout and the picker); still works: workout; still works: exercise picker; the clips test | `exercisePictures.test.ts`, `exerciseClips.test.ts`, `onePictureLook.test.ts`, `phase0RestLateCredits.test.ts` |
| build-exercise-pictures.py | none: only the build uses it | the picture list test | `exercisePictures.test.ts` |
| Gym plans (plansService.ts reads names) | gym plans, routine files | an older app gets a gym plan with a new exercise; the routine file test | `test/tracker/catalogUpdateV3.test.ts` |
| Trainers' list (not changed) | gym panel plan view | still works: gym panel plan view | the present dashboard exercise list test |
| member-site/index.html | website count | website count | live read after the release |

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| New member | 422 exercises, 358 with pictures | Log, plan and favourite any of them |
| Member who updates | The same, with all their own data | The same |
| Member with an own exercise of the same name | Their own exercise as before, without our picture | Keep using it |
| Member on an older version | The app as before; a new exercise from a plan shows by name | Update from the store |
| Member with a sore area | The nine exercises are not suggested for that area | Still find them by search |
| Signed-out or offline member | The same as others; the library is in the app | The same |
| Trainer, owner, staff | The same list as today, without the 20 | Type the name in a note to the member |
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
- History, favourites, routines: the phone's database. The cloud copy is a backup of it.
- Pictures: bundled in the app, so there is no loading state and no internet need.

## Android and iPhone
Same code, words and pictures, same batch. The difference is only in proof: `update_proof.py` on Android, the `ios-update` trial on iPhone.
