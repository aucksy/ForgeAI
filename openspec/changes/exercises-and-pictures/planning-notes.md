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

## Not checked yet
Watch and iPhone paths (a search found no catalogue key in the watch code), the gym plan path for an unknown key
(`plansService.ts`), `balanceBlock.ts` and `carryOver.ts` with more rows, bundle size, help article, What's new,
muscle sources for the 20 rows, docs/system-map row F-phone-1100, owner's earlier decisions in the tracker, and the
minutes per still picture (finished runs 43370176409 and 43374536640 hold them).
