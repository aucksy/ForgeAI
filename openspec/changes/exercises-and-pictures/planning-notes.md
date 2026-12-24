# Input for the helper that writes this change (24 Dec 2026)

Older than `review-2.md`: where they differ, design and tasks win. New since: place 12 is Smith Machine Front Squat (picture seen at commit
d5e0934), 5 new Smith exercises, 10 sore-area entries, 17 in busy machines, 86 missing in all (66 left).
**Corrected on 24 Dec 2026, 16:30:** the T-bar machine that the owner uses is the chest-supported one (24 Dec 2026, about 15:30, through the main
manager). Every line below that gives "t bar row machine", "t bar machine" or "plate loaded" to Plate-Loaded T-Bar Row, or takes "t bar row
machine" away from chest_supported_t_bar_row, is out of date: see design D4. So are the picture numbers (30, 64, 53, 24): see design D5 and D9.
**Renamed on 24 Dec 2026, after review 3:** the new row `plate_loaded_t_bar_row` is now "Standing T-Bar Row Machine". Below it still has its old name, Plate-Loaded T-Bar Row.
"plate loaded t bar row" now opens Chest-Supported T-Bar Row, and `lower_back` is no helping muscle of the new row.

The change files (proposal, design, specs, tasks) are NOT written yet. `picture-sources.csv` is finished: 161 rows,
every RepDB picture named in it was looked at. Do not judge them again.

## Decided, with the evidence
- **New rows go in** `docs/exercise-library/part_*.json`; `build-exercise-catalog.py` generates `catalogData.ts`.
  Bump `CATALOG_VERSION` 2 -> 3 (`exerciseCatalog.ts`) or existing phones never get the rows (`catalogSync.ts`).
- **RepDB and shared pictures** are only rows in `docs/exercise-library/repdb-match.json`; two keys may name the same
  RepDB id (cable_lateral_raise already does). `build-exercise-pictures.py` regenerates `pictures.ts`. All batch 1 ids
  exist at the pinned commit d5e0934: no new pin. Keep the pictures out of git (public repo, licence term 3).
- **Our own pictures**: `exercise-clips.yml` mode stills -> `export_pictures.py --look D` -> `--index`; add the key to
  EXPECTED in `apps/mobile/test/tracker/exercisePictures.test.ts` and to `qa.json`.
- **Caption bug to fix first**: `ExercisePictures.tsx` writes "Hold" under every single picture. Only plank has one
  today. Batch 1 adds single pictures of moving exercises (running, walking, rope, bikes, elliptical, battle ropes,
  high knees, hiking), so "Hold" would be wrong there. Needs a "moving" mark in repdb-match.json, carried into
  `pictures.ts`; proposed caption "During the exercise". dead_hang, copenhagen_plank and rkc_plank keep "Hold".
- **Older app version bug (read in code, not run)**: `copyLocal.ts` near line 390. A phone on an older app that gets a
  set with a key it does not know makes an exercise NAMED like the key ("plate_loaded_t_bar_row", core, other).
  After the update the row links by key, but `planCatalogSync` only restyles near-equal names, so the raw name stays.
  Fix: in `refresh`, when `r.name === entry.key`, take `entry.name`. Test both steps. Old versions cannot be fixed.
- **Custom exercise with the same name**: a member's own row (`muscles` set) is never linked, and the library row with
  that exact name is then not inserted. The member keeps the history; they do not get our picture.
- **Search**: `t bar row machine` is an alias of chest_supported_t_bar_row today; the new row needs it too, and
  "plate loaded" words go on plate machines, including existing ones. Aliases may repeat across rows; names and
  linkNames may not.
- **Muscles**: the app has 20 muscle keys, none for the shin (Tibialis Raise, batch 3).
- **Gym panel**: `apps/dashboard/src/crm/logic/exerciseCatalog.ts` is a separate hand list of about 110; its test
  demands the same key, name, type and first muscles. Trainers do not see new rows unless they are added there.
- **Website**: `apps/dashboard/public/member-site/index.html:391` says 402 in Hindi; read the English on that line too.
- **Tests that will need a change**: exercisePictures.test.ts uses `iso_lateral_chest_press` as its "no picture"
  example, and that key is in batch 1.
- weighted_russian_twist step 2: "Hold a plate, dumbbell, kettlebell or medicine ball in front of your chest."

## Checked by helper 2 (24 Dec 2026, read in the code; nothing was built)

**Rows are ready:** `new-rows.json` = the 20 rows, the part file each goes in, and its picture source. The real library
checker accepted all 422 rows on a copy; the aliases of the reverse lunge were changed after that run. Muscles follow the sibling row
in our library and were compared with RepDB's muscle list. No Hevy titles (`linkNames`): none could be proven.

**Must be in the plan (dangers)**
1. `exercises.name` is UNIQUE. The name repair of the notes above, done as written, can throw when a member also has an
   own exercise with that name. Then the whole sync rolls back, version 3 is never stamped, and the phone NEVER gets the
   new rows (`onboardingStore.ts` swallows the error and tries again at each start). Fix: when the name is taken, use
   "<name> 2", then 3 (the pattern of `ensureExercise`). Test this state first.
2. The repair must also write muscle_group, secondary_muscles, equipment, is_compound, increment_kg and log_type
   (COALESCE with `linkLogType`): `resolveExercise` reads the kg step and the log type from the ROW. A raw row has step
   2.5 and group "core". Only rows with `muscles` NULL (never a member's own).
3. `src/tracker/plans/fit.ts` holds hand lists for "Go easy on" (sore areas). A new key not added there is offered to a
   member with that sore area. Add: shoulder = plate_loaded_shoulder_press, single_arm_machine_shoulder_press,
   ez_bar_upright_row, behind_the_neck_lat_pulldown; elbow = smith_machine_close_grip_bench_press; lower_back =
   plate_loaded_t_bar_row, smith_machine_romanian_deadlift; knee = smith_machine_reverse_lunge,
   smith_machine_bulgarian_split_squat. Test `soreAreasOf` for each of the 9.
4. behind_the_neck_lat_pulldown is searchable but never suggested: export a set `NEVER_SUGGESTED` from `fit.ts`, and skip
   it in `SWAP_POOL` (`plans/builder.ts`) and in the CATALOG loop of `bestFor` (`src/tracker/engine/balanceBlock.ts`; this
   folder is not the frozen `src/engine`). Slots, programs, quick workout, COMMON_FIRST and carry-over groups name keys by
   hand: no change.
5. For the NEXT batches: `resolve` in `copyLocal.ts` should name an unknown key in words ("Plate Loaded T Bar Row", not
   plate_loaded_t_bar_row), and the repair accepts both forms.

**Search** (read, not run): an alias equal to the typed words leads all others. Only the T-bar row gets "plate loaded" and
"t bar row machine". REMOVE "t bar row machine" from chest_supported_t_bar_row (with both, Chest-Supported wins by A to Z;
it is still found by its other words) and "neutral grip pulldown" from close_grip_lat_pulldown. "t bar row" still opens
T-Bar Row. Add: hack_squat "plate loaded hack squat", leg_press "plate loaded leg press", iso_lateral_high_row "plate
loaded high row", iso_lateral_low_row "plate loaded low row". Put the expected first result of each word in a test.

**Captions:** `"moving": true` beside `"single": true` for exactly 10: air_bike, battle_ropes, elliptical, high_knees,
jump_rope, outdoor_cycling, outdoor_run, treadmill_run, walking, hiking. `"single"` alone for dead_hang, copenhagen_plank,
rkc_plank (RepDB has one picture for all 13, read in its list at the pinned commit). `"swap": true`:
neutral_grip_dumbbell_press, smith_machine_romanian_deadlift. Caption "During the exercise", spoken "<name>, during the
exercise". Same family: `FrameLoop` in `ExerciseDemoSheet.tsx` says "Moving demo of the exercise" for a still picture too;
say "Picture of the exercise" when there is no second frame.

**Correction to the notes above:** `iso_lateral_chest_press` needs a render, so it keeps no picture in part 1. The unit
test and the flow `apps/mobile/qa/uat-rel-pics-own.yaml` (Iso-Lateral Chest Press = no picture) stay right until change 2.

**No work needed**
- Watches: a search found no catalogue key and no muscle in the Wear OS code or the phone's watch module. No Apple Watch
  code is in the repo. The longest new name has 36 letters; the longest today has 38.
- iPhone: `ios.yml` and `ios-release.yml` use the same picture action. The screens are shared code.
- Gym mates: the share sends the name with the key; an older app shows the name without a picture.
- New phone: setup inserts the whole library. (The rest of this line was wrong: see helper 3, point 1.)
- Store text: "more than 400 exercises" stays true. No help article names a number.
- App size: about 74 new files, about 0.4 MB (estimate: our own picture files average 5 KB; the RepDB files not measured).

**Trainers' list: leave it out of this change (my pick).** An older app that opens a gym plan with an unknown key makes an
OWN exercise with that name. After the update it stays the member's own: no picture or steps, and our row is never added.
It cannot be told apart from an exercise he made. Add the 20 to the trainers' list after most phones have the new version.
The same already happens with a routine file sent to a friend on an older app: name it under known limits.

**Website:** `member-site/index.html:391`, English and Hindi on one line: 402 becomes 422 (421 if the T-bar row waits). It
goes live only after the release.

**Gate, my picks:** Lane Full (it writes to the saved library at an app update, and touches restore). Source: new work.
Preview: yes. No new design: the layout of the exercise page and lists stays the same.

**Phone parts that exist:** `upic` (pictures, 4.4 min) and the search flow `uat-rel-r788-search.yaml` in
`run-device-qa.sh`. New: one flow for the new rows, the captions, and an update over the old version.

## Checked by helper 3 (24 Dec 2026). The plan files are still NOT written: write them from here

Method for "run": the new catalogue was generated in a scratch folder with the real `build-exercise-catalog.py` (OK: 422
entries), and the app's own search, swap and focus code was run on the old and the new list. Nothing in the app changed.
No unit test, build or phone ran.

**Corrections and new facts**
1. Restore on a NEW phone (read, `copyLocal.ts` case 'x'): an own exercise with exactly a library name is joined to the
   library row, and its sets go there. History is kept, but it is no longer an own exercise. This is how it works today
   for all 402. "His own stays, ours is not added" is true only for an UPDATE on the same phone. Write two scenarios.
2. Gym plan or routine file on an older app (read, `plansService.ts` sharedLookup): unknown key and name -> an OWN
   exercise. After the update the same plan still finds it by name: no crash, no second copy, no picture.
3. A row with that exact name and `muscles` NULL (from a Hevy import) is linked to the new entry and keeps its history.
4. Pictures left after part 1: 64 of 422 have no start/end picture = 53 old exercises (13 in batch 1, 40 in batch 2) + 11
   new ones. The "24 own renders" are only 13 + 11. The owner asked for ALL, so a later change must also name the 40.
   With the T-bar picture: 30 new pictures; without it, 29 pictures and 19 new exercises.
5. Busy machines (`packages/theme/src/busyMachines.ts`, copy on the gym server): the 4 new Smith exercises are not in the
   Smith machine list, so they do not count in "busy times". My pick: known limit, add with the trainers' list.
6. `openspec/specs` has no exercise library spec: write "(today)" requirements first. Suggested name: `exercise-library`.

**Impact scan works** with ONE file per call (about 17 s each). Done for four files:
- catalogSync.ts -> onboarding/db/catalog.ts, onboarding/db/dataActions.ts, onboardingStore.ts, backupStore.ts,
  folderRepo.ts. Features F-phone-1101, 1614, 1602, 1608, 1609, 1610, 1612, 1613, 1624, 1011. Also `copySync.ts` (dynamic
  import, not in the scan). Tests: helpers/realDb.ts, onboarding/catalog, tracker/exerciseMerge, phase2Catalog, phase4Exercises.
- fit.ts -> plan/build.tsx, quick.tsx, balanceBlock.ts, builder.ts, quickWorkout.ts, plansService.ts,
  quickWorkoutService.ts, planBuilderStore.ts. Features F-phone-924, 925, 929, 903, 539, 1013, 128, 605.
- copyLocal.ts -> backupRestore.ts, readItems.ts, account.ts, copySync.ts, restoreAsk.ts, onboardingStore.ts,
  accountStore.ts. Features F-phone-1521, 1522, 1524, 1511, 1512, 1520, 1523.
- ExercisePictures.tsx -> exercise/[id].tsx. Features F-phone-711, 109, 236, 512, 517.
- Not scanned: ExerciseDemoSheet.tsx, build-exercise-pictures.py, member-site/index.html. F-phone-1100 = the library itself.

**Search, first result (run on the new list; put these in the test)**
- "t bar row machine", "t bar machine", "plate loaded", "plate loaded t bar row" -> Plate-Loaded T-Bar Row
- "t bar row" -> T-Bar Row; "chest supported t bar row" -> Chest-Supported T-Bar Row
- "neutral grip pulldown" -> Neutral-Grip Lat Pulldown; "close grip pulldown" -> Close-Grip Lat Pulldown
- "plate loaded hack squat" -> Hack Squat; "plate loaded leg press" -> Leg Press; "plate loaded high row" -> Iso-Lateral
  High Row; "plate loaded low row" -> Iso-Lateral Low Row; "plate loaded row" -> Iso-Lateral Row
- "behind the neck pulldown" -> Behind-the-Neck Lat Pulldown; "smith rdl" -> Smith Machine Romanian Deadlift
- The name and every alias of all 20 rows put that row first.
- Unchanged first result: back, chest, legs, core, squat, row, lat pulldown, leg curl, hack squat, rdl, shoulder press.
- Point to settle: "lat pulldown" and "pulldown" now show Behind-the-Neck as the SECOND row (A to Z order). My pick: accept,
  as search is allowed; the other way is to sort `NEVER_SUGGESTED` keys last in their group, which changes the search code.

**Swap and focus lists (run, before the NEVER_SUGGESTED rule)**
- 30 old exercises get a new one in their swap list of 4. Behind-the-Neck shows in 5: close_grip_lat_pulldown,
  kneeling_cable_pulldown, reverse_grip_lat_pulldown, single_arm_cable_row, single_arm_lat_pulldown. Use these 5 as the
  test that fails first.
- `bestFor('obliques')` now offers Cable Side Bend, also with a sore lower back; Dumbbell Side Bend is treated the same.

**Name repair, exact design** (`planCatalogSync`, `applyCatalogSync` in `catalogSync.ts`)
- Only rows that have a known key, `muscles` NULL, and `r.name === entry.key`.
- Wanted name = `entry.name`. Taken = `normName` of every OTHER row's name plus the names given in this run. When taken:
  "<name> 2", then 3. One UPDATE writes the name and the fields of danger 2, `WHERE id = ? AND muscles IS NULL`.
- First test (red today: the raw name stays; red with the simple repair: UNIQUE error, version not 3): real SQLite through
  `bootRealApp`, a row `plate_loaded_t_bar_row` with 3 sets + an own "Plate-Loaded T-Bar Row" with 5 sets, stored
  version 2. After the sync: 3 and 5 sets unchanged, names "Plate-Loaded T-Bar Row 2" and "Plate-Loaded T-Bar Row",
  version 3, the other 19 rows added. A second sync changes nothing.

**Tests and flows that exist**
- Update over the previous release: Android `scripts/ci/update_proof.py` + `apps/mobile/qa/update-proof-save.yaml` and
  `-read.yaml` (runs in every release; try-out `update-proof-try.yml` on `lab/update-proof**` uses the published app twice,
  so it cannot show new rows). iPhone: `ios-update-a-save.yaml`, `ios-update-b-read.yaml`, trial `ios-update` in `ios.yml`.
- iPhone exercise page: `apps/mobile/qa/ios-r985-whole-words.yaml` opens "View Barbell Bench Press" (ios.yml near 1954).
- Android `upic`: `part_upic` in `run-device-qa.sh` near 2651; 4.4 min in `scripts/ci/qa_shards.py`. A new flow file added
  inside `part_upic` needs no new part name.
- The flow's "Moving demo of the exercise" check is on Tate Press (2 pictures): stays right.
- `exercisePictures.test.ts` line "a hold (plank) has one picture" already loops over all `single` rows.

**Still open for the writer:** the owner's earlier decisions in the tracker (F597, F603); What's new words (member-words
skill); scan of the 3 files above; then proposal, design, specs, tasks, `openspec_guard.py --impact`, and the critic.
