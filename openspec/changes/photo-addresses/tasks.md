# Tasks: photo-addresses (card R-1152)

Read design.md first. Paths are under `apps/mobile/`. Laptop: one small test file at a time. Never edit `src/engine/*`, `src/db/schema.ts`.

## 1. Tests first (apps/mobile)

- [x] 1.1 New `test/db/r1152PhotoAddressesReal.test.ts` on the real test database, with files in a folder that can move: one case or more for each scenario of the spec. Proof: red on the code before the change.
  - State: on the old code 2 of 17 cases passed (24 Dec, 23:40), each red for the reason it names: old addresses, a deleted photo that stays, a small copy in the place of the full photo, exercise photos cleared after a restore. The two green ones guard what is true today (a right address is not written; a photo that is not here is cleared). With the change: 17 of 17.

## 2. The code (apps/mobile)

- [x] 2.1 D1: new `src/tracker/services/photoPaths.ts`. Proof: test 1.1, "one address".
- [x] 2.2 D2: `src/onboarding/store/onboardingStore.ts`. Proof: test 1.1, "at the start" and "the address step fails".
- [x] 2.3 D3: `src/tracker/services/photoBackup.ts`, `src/tracker/services/profilePhoto.ts`. Proof: test 1.1, "the steps after it find the photo itself".
- [x] 2.4 D4: `src/tracker/services/exerciseMedia.ts`, `src/store/backupStore.ts`. Proof: test 1.1, "a restore from Google Drive and its undo".
- [x] 2.5 D5: `src/tracker/store/activeWorkoutStore.ts`. Proof: test 1.1, "an open workout".
  - State: written. Test 1.1 is 17 of 17 green with it; `test/allOrNothing.test.ts` 4 of 4 and `test/backup/driveBackup.test.ts` 1 of 1 (24 Dec, 23:47 to 23:57). NOT run on the laptop, because the push line was busy: `test/cloud/undoRestore.test.ts`, `test/tracker/profileBackupR917.test.ts`, `test/tracker/auditPhase5Body.test.ts`, `test/tracker/auditPhase5Fixes.test.ts`, `test/tracker/draftUnread.test.ts` and `test/onboarding/startup.test.ts`. The cloud suite must prove these six before land/.
- [x] 2.6 The base of the Saturday batch (25 Dec): two helpers of another branch were missing there. `src/db/oneStep.ts` is added, the same file as on that branch; `repairFailed` is added in `onboardingStore.ts`. Proof: test 1.1.
  - State: without them 10 of 17 cases passed, and a failed address step stopped the start of the app. With them 17 of 17 (25 Dec). `test/allOrNothing.test.ts` is not on this base (it belongs to the other branch), so it did not run here.

Repairs after the fresh review (25 Dec 2026, on the third batch; design.md D8). Laptop runs of one test file at a time.

- [x] 2.7 The note of an erase that did not finish: `src/onboarding/eraseDevice.ts`. Proof: `test/onboarding/eraseQuietRetry.test.ts`, 34 of 40 on the old code, 40 of 40 with the change (5 new cases, 2 with the new short form); negative: a line that is not one file in a photo folder deletes nothing.
- [x] 2.8 A photo deleted or replaced after a failed step: `progressPhotos.ts`, `workoutPhotos.ts`, `exerciseMedia.ts`, `profilePhoto.ts` in `src/tracker/services/`. Proof: test 1.1, 21 of 27 on the old code (the 6 delete cases red), 27 of 27 with the change; negative: an address outside the photo folder of its kind deletes no file.
- [x] 2.9 The missing case "the address step fails after a restore" in test 1.1. Proof: green on the present code (the code was right). With the failure swallowed on purpose in `clearMissingExerciseMedia` the case is red (25 of 27); the code was then put back.

## 3. Landing and proof

- [ ] 3.7 Before land/: the cloud suite and the type check are green on the commit that holds 2.7 to 2.9, and a fresh helper checks rows 13 and 17 to 20 of verify.md. Proof: the CI run id in verify.md.
- [ ] 3.0 Before land/: the six neighbour tests that did not run on the laptop (named under 2.5) are green in the cloud suite: `.github/workflows/ci.yml` on the branch that holds the commit. Proof: the CI run id in verify.md.
- [ ] 3.1 (the line and the row are written, 25 Dec) The main chat puts the commit on its landing branch with one line in `PROGRESS.md` and row F327 in `docs/OWNER-INBOX.md`. Proof: the CI run id with the unit tests and the type check green, in verify.md.
- [ ] 3.2 iPhone proof, trial name `ios-r1152-photos`, step `ios_photos`, exactly as in design.md, "iPhone proof". Files: `.github/workflows/ios.yml` (the step, `TRIAL_NAMES`, the group `update`, the set `trial_only`, the words of the input `only`), new `apps/mobile/qa/ios-r1152-photos.yaml`, `scripts/ci/flows_to_check.py` and `scripts/ci/whole-run-allowlist.json` (one line each, beside `ios-update`). Proof: two runs in one try-out round on `lab/photo-addresses`: green with the change, and red at "addresses" with the input `photos_old_addresses`; the four pictures read.
  - State: written on 25 Dec, not run yet. `scripts/ci/test_tryout_ios.py`, `test_ios_switches.py`, `test_r874_test_guards.py`, `test_ios_previous_app.py` and both flow lints are green. A push to lab/ starts the green run; the red proof is started by hand on the same branch.
- [ ] 3.3 Android: the upgrade over the last release with one photo of each kind (`qa/run-device-qa.sh`): the photos show as before. Proof: the run id and its pictures in verify.md.
  - State: no photo step is written (25 Dec). `qa/run-conditions.sh` C1 updates over the last release, but it has no photo, and its open workout with a running rest must not be touched by a write into the database. Four pictures, their rows, a check and a new flow need more than 40 lines. What stands instead: Android keeps the app's folder at an update, so no row is written; test 1.1 proves this ("an Android address that is right stays the same" and "The folder did not move"). Part M of `run-device-qa.sh` shows a progress photo again after a reinstall. NOT proven on a phone: an Android update with one photo of each kind. The main chat decides if that is enough for the Full lane.
- [x] 3.4 `docs/system-map/features.json`: rows F-phone-100, F-phone-112, F-phone-517, F-phone-601 and F-phone-1624 name the step, and `src/tracker/services/photoPaths.ts` joins their files. Proof: the system map check of the CI run green.
- [x] 3.5 `D:/Brain/Dev-Framework/gap-register.md`: type "a saved address is trusted after the phone moved the file". Proof: a review of the row by the main chat.
- [ ] 3.6 A fresh helper reviews the code (Full lane) and runs openspec-verify-change; `openspec/changes/photo-addresses/verify.md` has one row for each scenario with its exact title, its proof and PASS. Proof: no row without PASS.

## Open from build

- Must the four pictures of 3.2 wait for the bigger step of `photos-come-back`? Answer: no; the step is written one time here, and `photos-come-back` adds its card and its reinstall to it.
