# Tasks: exercises-and-pictures

Read first: `proposal.md`, `specs/exercise-library/spec.md`, `design.md` (D1 to D9), `new-rows.json`. Build in a fresh worktree of origin/main,
after the Saturday 26 December release. Paths starting with `src/`, `test/`, `qa/`, `scripts/build-` are under `apps/mobile/`. Nothing runs on
the laptop except the two generator scripts and at most one small test file. Each group is well under 2 hours of
work for a build chat (all groups together: about an hour, an estimate); cloud runs and the owner's try come on top. Never edit `src/engine/*` or `src/db/schema.ts`.

Test runs before the preview: push to `lab/exercises-and-pictures`, then `gh workflow run ci.yml --ref lab/exercises-and-pictures`
(a lab push starts no check by itself). Write each run id beside its task.

## 1. Start: T-bar picture and the failing tests (apps/mobile)

- [ ] 1.1 `git fetch`, then `git ls-tree -r origin/main --name-only | grep plate_loaded_t_bar_row__`. Three files (`__start`, `__end`, `__thumb`) in
  `apps/mobile/assets/exercise-pictures-own/` = the T-bar is ready. Fewer = follow design D9 in every task below. Write "T-bar: ready" or "T-bar:
  waits" here with the date. Proof: the command's output.
- [ ] 1.2 New file `test/tracker/catalogUpdateV3.test.ts`, real SQLite through `bootRealApp` (`test/helpers/realDb.ts`). A helper `phoneAtV2(db)` removes the 20
  new keys from `exercises` and sets the meta key `exercise_catalog_version` to '2'. Restart with `bootRealApp({ db })`. Tests, exact names:
  - `repairs a raw name: 3 sets kept, name and facts from the library`
  - `name taken by an own exercise: "Plate-Loaded T-Bar Row 2", 3 and 5 sets kept, version 3, the other 19 added`
  - `a second start changes nothing`
  - `negative: an own exercise and an import named "Pull Up" keep their name and facts`
  - `500 workouts, 5 favourites, 6 routines and 3 own exercises are the same after the update`
  - `an own "Pendulum Squat" with 12 sets stays own and no second one is added`
  - `an imported "Pendulum Squat" becomes the library exercise with its history`
  - `an error in the middle keeps nothing and the version stays 2`
  - `new install: 422 library exercises, each once, version 3`
  - `restore of a version 2 copy: all workouts back, 422 library exercises once each`
  - `restore joins an own "Pendulum Squat" to the library one and keeps 12 sets`
  - `a gym plan with an unknown exercise makes an own one; after the update the plan opens the same one, no second copy`
  For "the same", compare the full rows of workouts, `set_entries`, favourites and routines before and after, sorted by id. For the two restore tests, build the
  copy with the calls that `test/cloud/restoreRepairs.test.ts` uses. For the plan test, use `sharedLookup` in `plansService.ts`.
- [ ] 1.3 New file `test/tracker/newExercises.test.ts`. Tests, exact names:
  - `has 422 exercises and the 20 new keys` (the 20 keys written out)
  - `the T-bar row steps say to stand and never name a chest pad`
  - `Single-Arm Machine Row: weight and reps, 5 kg step, upper back`
  - `each new exercise is first for its name and every alias`
  - `machine words open the right exercise` (every row of the D4 second table)
  - `unchanged first results` (back, chest, legs, core, squat, row, lat pulldown, leg curl, hack squat, rdl, shoulder press; expected values read by
    running the search on the unchanged code in task 1.4, then written as fixed names)
  - `soreAreasOf: the nine new entries` (one check for each pair of D3)
  - `five swap lists of 4 without Behind-the-Neck Lat Pulldown` (`close_grip_lat_pulldown`, `kneeling_cable_pulldown`,
    `reverse_grip_lat_pulldown`, `single_arm_cable_row`, `single_arm_lat_pulldown`)
  - `bestFor lats never gives Behind-the-Neck Lat Pulldown` (max 500)
- [ ] 1.4 In `test/tracker/exercisePictures.test.ts` add:
  - `358 of 422 exercises have a picture and 64 have none` (a RepDB or an own picture counts)
  - `exactly 10 single pictures are moving: "During the exercise"` (the 10 keys of D6)
  - `dead_hang, copenhagen_plank, rkc_plank, plank and our own holds say "Hold"`
  - `one frame is "Picture of the exercise", two frames "Moving demo of the exercise"` (source check, as the screen tests in this file do)
  Push to lab and run ci.yml. Proof: the new tests are red for the missing feature, `unchanged first results` prints today's names. Label
  this run "expected red: tests before the build". Note the id.

## 2. The 20 exercises and search words (docs, apps/mobile)

- [ ] 2.1 Copy the `row` object of each entry of `new-rows.json` to the end of the list in `docs/exercise-library/part_<part>.json`.
- [ ] 2.2 Change the aliases of the 6 existing rows as in the first table of D4.
- [ ] 2.3 `weighted_russian_twist`, step 2, becomes exactly: "Hold a plate, dumbbell, kettlebell or medicine ball in front of your chest."
- [ ] 2.4 `CATALOG_VERSION` 2 -> 3 in `src/tracker/catalog/exerciseCatalog.ts`. Run `python apps/mobile/scripts/build-exercise-catalog.py`. Proof: it says OK
  with 422 entries, and the git diff of `catalogData.ts` shows only the rows of 2.1 to 2.3.
- [ ] 2.5 In `docs/exercise-library/LICENSES.md` line 21, "176 of 402" becomes "176 of 422". Leave the 402 in `test/onboarding/fillEmptyLibrary.test.ts`:
  it is a made-up row count of a full library, not the library size.
- [ ] 2.6 `src/tracker/plans/fit.ts`: the nine keys of D3 in `SORE`, and the export `NEVER_SUGGESTED` with the comment "Found by search, never offered: hard on the
  shoulder." `src/tracker/plans/builder.ts`: `SWAP_POOL` also needs `!NEVER_SUGGESTED.has(e.key)`. `src/tracker/engine/balanceBlock.ts`: the CATALOG loop in
  `bestFor` skips those keys. Proof: tests of 1.3 green in the run of 4.5.

## 3. The library update and the name repair (apps/mobile)

- [ ] 3.1 `src/tracker/catalog/catalogSync.ts`: `repairs` in `SyncPlan`, filled in `planCatalogSync` by the rule and the name order of D2.
- [ ] 3.2 Same file, `applyCatalogSync`: the UPDATE of D2 for each repair, after the links and before the inserts, in the same transaction.
- [ ] 3.3 Test both steps on their own: first put in the simple repair (only `entry.name`) and run `test/tracker/catalogUpdateV3.test.ts` in the lab run. Proof: the
  "name taken" test is red with a UNIQUE error. Then the full repair: green. Note both run ids.
- [ ] 3.4 Update any test in `test/onboarding/catalog.test.ts`, `test/tracker/phase4Exercises.test.ts` and other files that fixes version 2 or 402 as the library
  size. Change only that number. Any other red test is a question under "Open from build".

## 4. Pictures and captions (docs, apps/mobile)

- [ ] 4.1 `docs/exercise-library/repdb-match.json`: the 29 rows of D5 with their marks, in A to Z order like the rest.
- [ ] 4.2 `scripts/build-exercise-pictures.py`: carry `moving` into `pictures.ts` and the type `ExercisePictures` (`moving?: true`); stop with "moving needs single: <key>" when
  `single` is missing. Regenerate `src/tracker/catalog/pictures.ts` in the way the head of the script describes. Never commit a RepDB picture file: check
  `git status` for `assets/exercise-pictures/`.
- [ ] 4.3 T-bar ready only: add `plate_loaded_t_bar_row` to `EXPECTED` in `test/tracker/exercisePictures.test.ts` and, when it is not there yet, to
  `tools/exercise-anim/qa.json` and the own-picture index with `export_pictures.py --index`.
- [ ] 4.4 `src/tracker/components/ExercisePictures.tsx`: the two captions and spoken texts of D6. `ExerciseDemoSheet.tsx`: the two spoken texts of `FrameLoop`. Fix the head
  comments that say every single picture is a hold.
- [ ] 4.5 Push to lab, run ci.yml. Proof: all tests of group 1 green, type check green, no other test changed. Note the id.

## 5. Words outside the library (deploy/panel, apps/dashboard, docs)

- [ ] 5.1 `apps/dashboard/public/member-site/index.html` line 391: 402 -> 422 in the visible text and in `data-hi`. Search the same file for another "402" about
  exercises and change it too.
- [ ] 5.2 `deploy/panel/helpArticles.js`, article `exercises-and-your-own`: 'Search, or filter by equipment and muscle.' becomes
  'Search by name or by machine, like "smith" or "plate loaded", or filter by equipment and muscle.' Proof: the help article test (120 words) is green.
- [ ] 5.3 `PROGRESS.md`, waiting list, and the What's new draft there, exact line: "20 new exercises, like the Plate-Loaded T-Bar Row, and pictures for 21 older ones."
  Do not add it to `WHATS_NEW_LOG`: that happens at the release.
- [ ] 5.4 `docs/system-map/features.json`: F-phone-1100 name says 422 exercises; F-phone-1101 name ends with ", repairs raw names from an older app"; F-phone-711 name ends
  with ", captions Start, End, Hold, During the exercise". Add `file#apps/mobile/scripts/build-exercise-pictures.py` to the sources of
  F-phone-711 (the scan does not know it). Add `file#apps/mobile/src/tracker/plans/fit.ts` to the sources of F-phone-924 when it is missing.
- [ ] 5.5 Tracker: rows F597 and F603 get "part 1 built", the 64 without a picture, and parts 2 and 3 by number. Add one new row: "Add the 20 new exercises to the trainers' list and
  the 4 Smith machine ones to busy machines, when at least 80% of active phones have the new version."

## 6. Phone tests written and tried out (apps/mobile/qa, scripts/ci)

- [ ] 6.1 New flow `qa/uat-rel-new-exercises.yaml`; start it like `uat-rel-pics-own.yaml` (demo data, Profile, "Exercises"). Steps, with a picture `rel-newex-NN-<word>.png` at each:
  1. Search "plate loaded": "View Plate-Loaded T-Bar Row" is first. Open it: "Start position of Plate-Loaded T-Bar Row" and "End position of ..." visible.
  2. Search "smith rdl": open Smith Machine Romanian Deadlift: Start and End visible.
  3. Open Treadmill Run: "During the exercise" visible, "^Hold$" not visible.
  4. Open Dead Hang: "^Hold$" visible, "During the exercise" not visible.
  5. Open V-Squat Machine, "How to": "Stand on the foot plate with your back and shoulders against the pads." visible; "Start position of V-Squat Machine" not visible.
  6. Open Weighted Russian Twist, "How to": the text of task 2.3 visible.
  7. Open Barbell Bench Press: Start and End visible.
  8. A workout with Barbell Bench Press and Pendulum Squat, one set each: copy the logging and finish lines of `update-proof-save.yaml` and the picker lines of
     `uat-rel-r788-search.yaml`. The finish screen names both. "Save as routine and finish" is tapped, and the routine names both.
  9. Profile, the workout in history: both names, sets and weights. Tap share: the share picture names Pendulum Squat.
  10. Swap list of Close-Grip Lat Pulldown: "Behind-the-Neck Lat Pulldown" not visible.
- [ ] 6.2 `qa/run-device-qa.sh`, `part_upic`: a second line `uat_flow uatnewex uat-rel-new-exercises.yaml || rc=1`, and `rel-newex-*.png` in its picture copy.
  `scripts/ci/qa_shards.py`: `upic` 4.4 -> 9.0.
- [ ] 6.3 iPhone, `qa/ios-r985-whole-words.yaml`: after its present steps, search "plate loaded", open Plate-Loaded T-Bar Row, see Start and End, picture
  `ios-r985-newex-tbar`; open Treadmill Run, see "During the exercise", picture `ios-r985-newex-moving`.
- [ ] 6.4 Update over the previous version, Android: new flow `qa/update-proof-library.yaml` (Profile, "Exercises", search "pendulum squat", see "View Pendulum Squat"). In
  `scripts/ci/update_proof.py`, `cmd_device`, after the READ_FLOW passed and only when `versionCode` before and after differ, run it with label "library" and report
  ("library", "PASS", "new exercises are there after the update") or "WARN" when it fails. A WARN never stops a release; it is on the list the owner gets before the tag.
- [ ] 6.5 Update over the previous version, iPhone, `qa/ios-update-b-read.yaml`: after the last picture, the same steps as 6.4 and the picture `ios-update-04-new-exercise`.
- [ ] 6.6 Try-out on lab only, all faults in one run, at most 2 rounds: `python scripts/ci/qa_dispatch.py --ref lab/exercises-and-pictures --only upic --profile default --no-affected
  "try-out of a new flow"` (about 9 minutes of test), and the iPhone trial with `ios-r985,ios-update` in `ios.yml`. Keep the new Android flow in the fence until 2 clean runs
  in a row. Read every picture. Note the ids.

## 7. Preview for the owner (then his try)

- [ ] 7.1 Fresh-eyes review of the pictures of 6.6 (fresh-eyes-screens helper): right man, right machine, nothing cut off, caption true. Fix every real finding.
- [ ] 7.2 Push the work to `preview/exercises-and-pictures` (`preview.yml`). Send him the link with this list:
  1. Open Profile, then "Exercises". Search "plate loaded". Your T-bar row machine is first.
  2. Open it. Do the pictures look like the machine at your gym?
  3. Search "treadmill" and open Treadmill Run. Under the picture it says "During the exercise".
  4. Add Pendulum Squat to a workout, log one set and finish.
- [ ] 7.3 Run `python D:/Brain/tools/openspec/impact_scan.py` again on the files really changed, one file for each call. A new neighbour goes into `design.md` and the specs first.
- [ ] 7.4 Fix his finds on the preview branch. After his "looks good", make a new commit with this line filled in here:
  Preview answer line: (none yet)

## 8. Land and full test

- [ ] 8.1 Push the new commit of 7.4 to `land/exercises-and-pictures`. Proof: ci.yml green and main moved to this commit; run id.
- [ ] 8.2 The library is a shared part, so the whole Android set runs: `python scripts/ci/qa_dispatch.py --ref main --only "" --profile default`. It proves the still-works
  scenarios of the plan builder, quick workout, focus block, search, share, routines and restore. Label every red with evidence.
- [ ] 8.3 iPhone: the shared iPhone set through `ios.yml`, with `ios-r985` and `ios-update` in the trial. Android watch: `wear-build.yml`. Proof: run ids and pictures read.
- [ ] 8.4 Fresh-eyes code review (Full lane) of the diff, above all `catalogSync.ts`. Fix the finds.
- [ ] 8.5 A fresh agent at high effort runs openspec-verify-change and writes `verify.md`: one row for each scenario with its exact title, the proof and PASS. "website count" is
  read live only after 9.2, so its row is added then.

## 9. With the release (only after the owner says "release")

- [ ] 9.1 The release run's update proof shows "library: PASS". The What's new line of 5.3 goes to the owner's top 5 list.
- [ ] 9.2 After the release is live: deploy the website and the help article (`forgeai-panel`). Live read of the member page and of the help article: the URL, the date and time, and
  the words "422 exercises" in English and Hindi. Quote it in `verify.md`.
- [ ] 9.3 openspec-archive-change. Tell the owner: 422 exercises, 358 with pictures, 64 still without, part 2 next.

## Open from build
