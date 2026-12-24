# Input for the helper that writes this change (24 Dec 2026)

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
- New phone: setup inserts the whole library. Member with own exercise of the same name: his stays, ours is not added.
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

## Still open
- impact_scan.py printed nothing in 100 s with 9 files: run it again with fewer files and more time.
- Which iPhone part can show the exercise page (`ios.yml`); docs/system-map row F-phone-1100; the owner's earlier
  decisions in the tracker; What's new words (member-words skill); minutes per still picture (change 2 only).
- wt-tbar-clip had no commit of its own and no changed file on 24 Dec: the T-bar picture does not exist yet.
- Then write proposal, design, specs and tasks, and run `python ~/.claude/hooks/openspec_guard.py --impact <folder>`.
  Each "Also used by" item must be named again in its own row's still-works cell.
