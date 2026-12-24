# Tasks: exercises-and-pictures

Read first: `proposal.md`, `specs/exercise-library/spec.md`, `design.md` (D1 to D9), `new-rows.json`. Build in a fresh worktree of origin/main,
after the Saturday 26 December release. Paths starting with `src/`, `test/`, `qa/`, `scripts/build-` are under `apps/mobile/`. Nothing runs on
the laptop except the generator and picture scripts named below (seconds each) and at most one small test file. Each group is well under 2 hours of
work for a build chat (all groups together: about an hour, an estimate); cloud runs and the owner's try come on top. Never edit `src/engine/*` or `src/db/schema.ts`.

Test runs before the preview: push to `lab/exercises-and-pictures`, then `gh workflow run ci.yml --ref lab/exercises-and-pictures`
(a lab push starts no check by itself). Write each run id beside its task.

## 1. Start: T-bar picture and the failing tests (apps/mobile)

- [ ] 1.1 Is the T-bar picture ready? Rule: design D9. `git fetch`; the branch is `origin/lab/tbar-machine`, or the local `lab/tbar-machine` when origin has none.
  Run `git ls-tree -r <branch> --name-only | grep -E "(plate_loaded_t_bar_row|standing_t_bar_row_machine)__(start|end)"` and
  `ls D:/Brain/Projects/mettleup-exercise-clips/tbar-machine/`; then look for the line "Approved pictures:" in the two files D9 names. A start and an end
  picture plus that line = "T-bar: ready". Anything less = "T-bar: waits": follow the D9 table in every task below, and first change the numbers in
  `proposal.md` and `specs/exercise-library/spec.md` as its first row says. Write the result here with the date. Proof: the output of the commands.
- [ ] 1.2 New file `test/tracker/catalogUpdateV3.test.ts`, real SQLite. Each test starts with these steps:
  (1) `const db = await bootRealApp()` (`test/helpers/realDb.ts`), then `completeOnboarding(MEMBER)` from `@/onboarding/db/dataActions` (copy `MEMBER` from
     `test/cloud/cloudCopy.test.ts`). Without a profile the sync is skipped.
  (2) `phoneAtV2(db)`, a helper in this file: delete the 20 new keys from `exercises`, set the meta key `exercise_catalog_version` to '2'.
  (3) Put in the rows of the test. An own exercise = `createCustomExercise`. A raw row = an INSERT with name = key, `catalog_key` = key, group 'core', equipment
     'other', 2.5 kg, `muscles` NULL. An imported row = an INSERT with the library name, `catalog_key` NULL and `muscles` NULL.
  (4) Restart with `bootRealApp({ db })`. Import app modules only after it.

  Tests of the new behaviour (red before the build), exact names:
  - `repairs a raw name: 3 sets kept, name and facts from the library`
  - `name taken by an own exercise: "Plate-Loaded T-Bar Row 2", 3 and 5 sets kept, version 3, the other 19 added`
  - `repairs a per-side raw name: load_mode stays empty and 20 kg x 10 counts as 400 kg` (`single_arm_machine_row`; volume read as the app reads it, with
    `src/tracker/engine/volume.ts`)
  - `an imported "Pendulum Squat" becomes the library exercise with its history`
  - `new install: 422 library exercises, each once, version 3` (steps 1 only)
  - `swap in a workout uses the own exercise: same spelling` and `swap in a workout uses the own exercise: small letters`
  - `swap in a routine uses the own exercise: same spelling` and `swap in a routine uses the own exercise: small letters`
  - `the plan builder saves the own exercise: same spelling` and `the plan builder saves the own exercise: small letters`

  For the six swap tests the own exercise is "Pendulum Squat" or "pendulum squat", made before the restart. All three places first ask
  `exerciseIdsForKeys(['pendulum_squat'])`. Workout: `getExerciseById`, then `swapExercise` of the store (copy the helper `swap` in
  `test/tracker/phase2PacketE.test.ts`), and the card has the own id. Routine: `replaceRoutineExercise` (`src/tracker/db/routineRepo.ts`), and the
  `plan_exercises` row has the own id. Plan builder: `buildPlan`, then `swapInPlan(plan, input, 0, 0, 'pendulum_squat')` (`src/tracker/plans/builder.ts`), then `saveBuiltPlan`, and
  the saved routine has as many exercises as the plan and holds the own id. Each one also: the number of `exercises` rows is the same before and after the swap, and
  the own row still has no `catalog_key`.

  Guards (they hold today; each one ALSO asserts version 3 and that `v_squat_machine` is there, so only that line is red before the build):
  - `a second start changes nothing`
  - `negative: an own exercise, an own one named exactly "pendulum_squat" and an import named "Pull Up" keep their name and facts`
  - `500 workouts, 6 routines, 3 own exercises and all exercise settings are the same after the update`: compare the full rows of workouts, `set_entries`, routines,
    `plan_exercises`, `exercise_prefs` (5 rest times, 2 `records_from` dates), the own rows of `exercises`, the meta key `hidden_exercises` (3 ids) and the folder
    settings with 2 keys in `avoid` (the "never give me" list), before and after, sorted by id
  - `an own "Pendulum Squat" with 12 sets stays own and no second one is added` (also with "pendulum squat")
  - `an error in the middle keeps nothing and the version stays 2`: one imported "Pendulum Squat" row. Replace `db.runAsync` by a function that throws once, on the first
    SQL that starts with "INSERT OR IGNORE INTO exercises" and holds "catalog_key". Assert: the function threw, `bootRealApp({ db })` rejects, the imported row still has
    `catalog_key` NULL, the version is 2. Put `runAsync` back and start again: version 3, the row is linked
  - `a gym plan with an unknown exercise makes an own one; after the update the plan opens the same one, no second copy`: before the restart call `createCustomExercise` with the
    input that `resolveSharedRoutines` gives it (`src/tracker/services/plansService.ts`) for "Pendulum Squat". Restart. `resolveSharedRoutines` with a routine that has
    the name "Pendulum Squat" and the key `pendulum_squat` gives the same id, and `added` is empty
  - `an old-style backup file keeps an own "Pendulum Squat" with 12 sets, 421 library exercises`: `exportSnapshot` at version 2, then `importSnapshot` on a new phone, with the calls in
    `test/cloud/restoreRepairs.test.ts`; no second "Pendulum Squat"
  Proof: the run of 1.4.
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
  - `live workout card: a picture for smith_machine_romanian_deadlift, none for pendulum_squat` (`thumbChoice`, and `demoFrames` gives no error)
  - `In use names the new machines: Machine, Cable, EZ bar` (`inUseKit` for Plate-Loaded T-Bar Row, Neutral-Grip Lat Pulldown, EZ Bar Upright Row)
  - `import suggests Pendulum Squat for "Pendulum Squat (Machine)" and still Seated Cable Row for "Seated Cable Row - V Grip (Cable)"` (`suggestFor` with the whole
    library as the list)
  - `the New exercise form guesses quads and machine for "pendulum squat", and abs and time for "Wall Plank Hold"` (`guessFromName`)
  - `a failed library update is logged` (source check: `src/onboarding/store/onboardingStore.ts` holds "[ForgeErr] library update failed")
- [ ] 1.4 In `test/tracker/exercisePictures.test.ts` add:
  - `358 of 422 exercises have a picture and 64 have none` (a RepDB or an own picture counts)
  - `exactly 10 single pictures are moving: "During the exercise"` (the 10 keys of D6)
  - `dead_hang, copenhagen_plank, rkc_plank, plank and our own holds say "Hold"`
  - `one frame is "Picture of the exercise", two frames "Moving demo of the exercise"` (source check, as the screen tests in this file do)
  Do 1.5 first, then push to lab and run ci.yml. Proof: every new behaviour test is red for the missing feature; every guard is red only at its line for version 3 or
  `v_squat_machine`; `unchanged first results` prints today's names. Label this run "expected red: tests before the build". Note the id.
- [ ] 1.5 `test/cloud/cloudCopy.test.ts`: a new `describe('library version 3')` at the end, with the helpers of that file (`phone`, `workout`, `signIn`, `FakeServer`). The first
  phone is set to version 2 with the same steps as `phoneAtV2`; then `scanCopy` and `drainCopy`; then a new phone and `bringBackCopy`. Tests, exact names:
  - `restore of a version 2 copy: all workouts back, routines back, 422 library exercises once each`
  - `restore joins an own "Pendulum Squat" to the library one and keeps 12 sets` (one "Pendulum Squat" row, with its `catalog_key`)
  Proof: red in the run of 1.4 (no library "Pendulum Squat", 402 rows), green in the run of 4.5.

## 2. The 20 exercises and search words (docs, apps/mobile)

- [ ] 2.1 (proof: the diff) Copy the `row` object of each entry of `new-rows.json` to the end of the list in `docs/exercise-library/part_<part>.json`, written like the
  rows there: 2 spaces for each level, one list item on a line, keys in the same order, letters such as "é" not escaped, the line ends the file has. Do not
  rewrite the file with a script that changes other rows. Proof: `git diff --stat` shows only added lines, apart from the comma after the last old row.
- [ ] 2.2 (`docs/exercise-library/part_*.json`; proof: `machine words` test of 1.3) Change the aliases of the 6 existing rows as in the first table of D4.
- [ ] 2.3 (`docs/exercise-library/part_*.json`; proof: picture of step 6 in 6.1) `weighted_russian_twist`, step 2, becomes exactly: "Hold a plate, dumbbell, kettlebell or medicine ball in front of your chest."
- [ ] 2.4 `CATALOG_VERSION` 2 -> 3 in `src/tracker/catalog/exerciseCatalog.ts`. Run `python apps/mobile/scripts/build-exercise-catalog.py`. Proof: it says OK
  with 422 entries, and the git diff of `catalogData.ts` shows only the rows of 2.1 to 2.3.
- [ ] 2.5 In `docs/exercise-library/LICENSES.md` line 21, "176 of 402" becomes "176 of 422". Leave the 402 in `test/onboarding/fillEmptyLibrary.test.ts`:
  it is a made-up row count of a full library, not the library size.
- [ ] 2.6 (proof: tests of 1.3) `src/tracker/plans/fit.ts`: the nine keys of D3 in `SORE`, and the export `NEVER_SUGGESTED` with the comment "Found by search, never offered: hard on the
  shoulder." `src/tracker/plans/builder.ts`: `SWAP_POOL` also needs `!NEVER_SUGGESTED.has(e.key)`. `src/tracker/engine/balanceBlock.ts`: the CATALOG loop in
  `bestFor` skips those keys. Proof: tests of 1.3 green in the run of 4.5.
- [ ] 2.7 (proof: the six swap tests) `src/tracker/db/folderRepo.ts`, `exerciseIdsForKeys`: a missing key uses the row that already has its name (design D2b: exact name first, then the oldest row with the
  same `normName`). Only the rest is inserted. Commit it on its own, AFTER the first run of 3.3. Proof: the six swap tests of 1.2 are red in the first run of 3.3 and
  green in the second.
- [ ] 2.8 T-bar ready only. Bring the pictures in: `plate_loaded_t_bar_row__start.webp`, `__end.webp` and `__thumb.webp` in `apps/mobile/assets/exercise-pictures-own/`. From
  `.png` stills: copy them to a scratch folder as `plate_loaded_t_bar_row__start.png` and `__end.png`, then `python tools/exercise-anim/export_pictures.py <stills> <the app folder>
  --look D --keys plate_loaded_t_bar_row`. From `.webp`: copy the three under these names. Then `python tools/exercise-anim/export_pictures.py --index`, the key in
  `EXPECTED` in `test/tracker/exercisePictures.test.ts`, and an entry in `tools/exercise-anim/qa.json` like `alternating_dumbbell_curl` (date, run id, look "D", qa "pass", tries).
  Commit 2.1 to 2.6 and 2.8 as ONE commit: the test needs the library row and the files together. Proof: 4.3.

## 3. The library update and the name repair (apps/mobile)

- [ ] 3.1 (proof: tests of 1.2) `src/tracker/catalog/catalogSync.ts`: `repairs` in `SyncPlan`, filled in `planCatalogSync` by the rule and the name order of D2.
- [ ] 3.2 (`src/tracker/catalog/catalogSync.ts`; proof: tests of 1.2) Same file, `applyCatalogSync`: the UPDATE of D2 for each repair, after the links and before the inserts, in the same transaction.
- [ ] 3.3 Two lab runs of ci.yml. First run: the simple repair (only `entry.name`) and without 2.7. Proof: `test/tracker/catalogUpdateV3.test.ts` has these reds and no other: "name
  taken" with a UNIQUE error, "repairs a raw name" on the facts, and the six swap tests. All guards are green. Label it "expected red: simple repair". Second run: the full repair, 2.7
  and 3.5: all green. The second run may be the run of 4.5. Note both run ids.
- [ ] 3.4 Update any test in `test/onboarding/catalog.test.ts`, `test/tracker/phase4Exercises.test.ts` and other files that fixes version 2 or 402 as the library
  size. Change only that number. Any other red test is a question under "Open from build".
- [ ] 3.5 (proof: test of 1.3) `src/onboarding/store/onboardingStore.ts`: `syncExerciseCatalog().catch(() => false)` becomes `syncExerciseCatalog().catch((e: unknown) => console.warn('[ForgeErr] library update failed
  (tries again next launch)', e))`, the string on one line. Proof: the test `a failed library update is logged` of 1.3.

## 4. Pictures and captions (docs, apps/mobile)

- [ ] 4.1 (proof: tests of 1.4) `docs/exercise-library/repdb-match.json`: the 29 rows of D5 with their marks, in A to Z order like the rest.
- [ ] 4.2 `scripts/build-exercise-pictures.py`: carry `moving` into `pictures.ts` and the type `ExercisePictures` (`moving?: true`); stop with "moving needs single: <key>" when
  `single` is missing. Regenerate `src/tracker/catalog/pictures.ts` in the way the head of the script describes. Never commit a RepDB picture file: check
  `git status` for `assets/exercise-pictures/`.
- [ ] 4.3 T-bar ready only: check 2.8 with `git show --stat <commit>`. Proof: one commit has `docs/exercise-library/part_B.json`, `catalogData.ts`, the three `.webp` files, `ownPictures.ts`,
  `qa.json` and `test/tracker/exercisePictures.test.ts`.
- [ ] 4.4 (proof: tests of 1.4) `src/tracker/components/ExercisePictures.tsx`: the two captions and spoken texts of D6. `ExerciseDemoSheet.tsx`: the two spoken texts of `FrameLoop`. Fix the head
  comments that say every single picture is a hold.
- [ ] 4.5 Push to lab, run ci.yml. Proof: all tests of group 1 green, type check green, no other test changed. Note the id.

## 5. Words outside the library (deploy/panel, apps/dashboard, docs)

- [ ] 5.1 (proof: `git diff`, then the live read of 9.2 in `verify.md`) `apps/dashboard/public/member-site/index.html` line 391: 402 -> 422 in the visible text and in `data-hi`. Search the same file for another "402" about
  exercises and change it too.
- [ ] 5.2 (proof: the help article test) `deploy/panel/helpArticles.js`, article `exercises-and-your-own`: 'Search, or filter by equipment and muscle.' becomes
  'Search by exercise or machine name, like "smith" or "plate loaded", or filter by equipment and muscle.' Proof: the help article test (120 words) is green.
- [ ] 5.3 (proof: the line is in the file) `PROGRESS.md`, waiting list, and the What's new draft there, exact line: "There are 20 new exercises, like the Plate-Loaded T-Bar Row, and 21 older ones
  now have pictures."
  Do not add it to `WHATS_NEW_LOG`: that happens at the release.
- [ ] 5.4 (proof: the system map test in ci.yml) `docs/system-map/features.json`: F-phone-1100 name says 422 exercises; F-phone-1101 name ends with ", repairs raw names from an older app"; F-phone-711 name ends
  with ", captions Start, End, Hold, During the exercise". Add `file#apps/mobile/scripts/build-exercise-pictures.py` to the sources of
  F-phone-711 (the scan does not know it). Add `file#apps/mobile/src/tracker/plans/fit.ts` to the sources of F-phone-924 when it is missing.
- [ ] 5.5 (`docs/OWNER-INBOX.md`; proof: the rows) Tracker: rows F597 and F603 get "part 1 built", the 64 without a current picture (25 with the old grey line drawing, 39 with steps only), and parts 2 and 3 by number. Add one new row: "Add the 20 new exercises to the trainers' list and
  the 4 Smith machine ones to busy machines, when at least 80% of active phones have the new version."

## 6. Phone tests written and tried out (apps/mobile/qa, scripts/ci)

- [ ] 6.1 New flow `qa/uat-rel-new-exercises.yaml`; start it like `uat-rel-pics-own.yaml` (demo data, Profile, "Exercises"). Steps, with a picture `rel-newex-NN-<word>.png` at each:
  (1) Search "plate loaded": "View Plate-Loaded T-Bar Row" is first. Open it: "Start position of Plate-Loaded T-Bar Row" and "End position of ..." visible.
  (2) Search "smith rdl": open Smith Machine Romanian Deadlift: Start and End visible.
  (3) Open Treadmill Run: "During the exercise" visible, "^Hold$" not visible.
  (4) Open Dead Hang: "^Hold$" visible, "During the exercise" not visible.
  (5) Open V-Squat Machine, "How to": "Stand on the foot plate with your back and shoulders against the pads." visible; "Start position of V-Squat Machine" not visible.
  (6) Open Weighted Russian Twist, "How to": the text of task 2.3 visible.
  (7) Open Barbell Bench Press: Start and End visible.
  (8) A workout with Barbell Bench Press and Pendulum Squat, one set each: copy the logging and finish lines of `update-proof-save.yaml` and the picker lines of
     `uat-rel-r788-search.yaml`. The finish screen names both. "Save as routine and finish" is tapped, and the routine names both.
  (9) Profile, the workout in history: both names, sets and weights. Tap share: the share picture names Pendulum Squat.
  (10) Swap list of Close-Grip Lat Pulldown: "Behind-the-Neck Lat Pulldown" not visible.
- [ ] 6.2 `qa/run-device-qa.sh`, `part_upic`: a second line `uat_flow uatnewex uat-rel-new-exercises.yaml || rc=1`, a third line
  `uat_flow uatnewexlib update-proof-library.yaml || rc=1` (so the flow of 6.4 is tried out before a release needs it), and `rel-newex-*.png` in its picture copy.
  `scripts/ci/qa_shards.py`: `upic` 4.4 -> 9.5 (9.0 for the two UAT flows, 0.5 for the third; an estimate). Its shard is then about 138.5, under the 145 limit.
- [ ] 6.3 iPhone, `qa/ios-r985-whole-words.yaml`: after its present steps, search "plate loaded", open Plate-Loaded T-Bar Row, see Start and End, picture
  `ios-r985-newex-tbar`; open Treadmill Run, see "During the exercise", picture `ios-r985-newex-moving`.
- [ ] 6.4 (`scripts/ci/update_proof.py`; proof: four tests) Update over the previous version, Android. This check is for ONE release: the first one with library version 3.
  - New flow `qa/update-proof-library.yaml`: `launchApp` without clearing the app, then Profile, "Exercises", search "pendulum squat", see "View Pendulum Squat". Its head comment
    says "remove after the first release with library version 3 (task 9.3)".
  - `.github/actions/update-proof/action.yml`: the `git archive` line also takes `apps/mobile/src/tracker/catalog/exerciseCatalog.ts`.
  - `scripts/ci/update_proof.py`: `library_version(path)` reads the number of `CATALOG_VERSION` (None when it cannot). Old = the file next to `--old-flows`
    (`../src/tracker/catalog/exerciseCatalog.ts`), new = the file of this checkout. PURE `judge_library(old, new, shown)`: old 2 and new 3 = ("library", "PASS", "the new
    exercises are there after the update") or ("library", "FAIL", "the new exercises are NOT THERE after the update (see library-*.log and the pictures)"); a version that
    cannot be read = "FAIL" with "the library version could not be read"; every other pair = "INFO" with "no library update in this release".
  - `cmd_device`: after the READ_FLOW passed and only for old 2 and new 3, run the flow with the label "library"; then report `judge_library`. A FAIL stops the release: this
    is what the release ships, so it is fixed first (owner's rule of 23 Dec 2026).
  - Proof: four new tests in `scripts/ci/test_release_checks.py` (shown, not shown, unreadable, same version), green in the run of 4.5 or a later lab run.
- [ ] 6.5 Update over the previous version, iPhone, `qa/ios-update-b-read.yaml`: after the last picture, the same steps as 6.4 and the picture `ios-update-04-new-exercise`.
- [ ] 6.6 Try-out on lab only, all faults in one run, at most 2 rounds: `python scripts/ci/qa_dispatch.py --ref lab/exercises-and-pictures --only upic --profile default --no-affected
  "try-out of a new flow"` (about 9.5 minutes of test), and the iPhone trial with `ios-r985,ios-update` in `ios.yml`. Keep the new Android flow in the fence until 2 clean runs
  in a row. Read every picture. Note the ids.

## 7. Preview for the owner (then his try)

- [ ] 7.1 Fresh-eyes review of the pictures of 6.6 (fresh-eyes-screens helper): right man, right machine, nothing cut off, caption true. Fix every real finding.
- [ ] 7.2 Push the work to `preview/exercises-and-pictures` (`preview.yml`). Send him the link with this list:
  (1) Open Profile, then "Exercises". Search "plate loaded". Your T-bar row machine is first.
  (2) Open it. Do the pictures look like the machine at your gym?
  (3) Search "treadmill" and open Treadmill Run. Under the picture it says "During the exercise".
  (4) Add Pendulum Squat to a workout, log one set and finish.
- [ ] 7.3 (proof: its output) Run `python D:/Brain/tools/openspec/impact_scan.py` again on the files really changed, one file for each call. A new neighbour goes into `design.md` and the specs first.
- [ ] 7.4 (proof: his words in `tasks.md`) Fix his finds on the preview branch. After his "looks good", make a new commit with this line filled in here:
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

- [ ] 9.1 (`release-apk.yml` run; proof: run id) The release run's update proof shows "library: PASS". The What's new line of 5.3 goes to the owner's top 5 list.
- [ ] 9.2 (`verify.md`; proof: the live read) After the release is live: deploy the website and the help article (`forgeai-panel`). Live read of the member page and of the help article: the URL, the date and time, and
  the words "422 exercises" in English and Hindi. Quote it in `verify.md`.
- [ ] 9.3 Remove the check of 6.4 in one small commit: `qa/update-proof-library.yaml`, its line in `part_upic`, `judge_library` and `library_version` with their four tests, the extra
  file in `action.yml`, and `upic` 9.5 -> 9.0. From the next release on both versions hold the new exercises, so it proves nothing. Proof: ci.yml green; run id.
- [ ] 9.4 (`openspec/specs/exercise-library/spec.md`; proof: the archive commit) openspec-archive-change. Tell the owner: 422 exercises; 358 with the current pictures; 64 without (25 show the old grey line drawing, 39 show steps only); part 2 next.

## Open from build
