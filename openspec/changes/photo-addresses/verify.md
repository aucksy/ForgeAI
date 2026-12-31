# Verify: photo-addresses (R-1152)

Fresh reviewer, 25 Dec 2026, on commit d5dea16ec. Each named test and picture was opened and read. Not on a real phone.

**Added on 25 Dec 2026 by the builder of the repairs, in the third batch (tasks 2.7 to 2.9), not by the reviewer:** rows 13 and 17 to 20, and the answers under "Finds". The five delete functions and the erase note changed after the runs below. So those runs do not prove the new code, and these rows stay OPEN until the cloud suite is green and a fresh helper has read them. "Laptop" = one small test file on the builder's laptop.

Short names for the proof:

- **suite** = run 51717829192, job "mobile" green: 773 test files, 10,864 tests, and the type check step. The run is red only in job "check". It ran on b356f80a3, which holds all commits of this change AND other changes. One of them (R-1153) rewrote parts of `backupStore.ts`, `photoBackup.ts`, `profilePhoto.ts`, `exerciseMedia.ts` and the start. So it proves the joined code, not this branch alone.
- **real** = `apps/mobile/test/db/r1152PhotoAddressesReal.test.ts`, 19 of 19 in the suite. The test file is the same in both commits (since then it has 8 more cases: laptop 27 of 27). Real SQLite; the phone's files are a stand-in.
- **iPhone** = run 51723642968 on d5dea16ec, without R-1153: green, on a simulator. The log shows another folder before and after, four addresses in the new folder, and no change in the size of the files. All four pictures show the colour of their photo.

## Scenarios

| # | Scenario | Built in (apps/mobile/src) | Proof | Result |
|---|---|---|---|---|
| 1 | The iPhone moved the app's folder | `tracker/services/photoPaths.ts`, `onboarding/store/onboardingStore.ts` | iPhone, pictures 01 to 04; real "the folder moved: all four photos have an address that is there" | PASS |
| 2 | Deleted photo leaves the phone after a move | the start step; the delete functions are unchanged | real "a photo that the member deletes leaves the phone, each kind" (it calls the delete functions; no taps on a screen) | PASS |
| 3 | Photo of a workout that is gone | `onboardingStore.ts` (the sweep runs after the addresses) | real "the photo of a workout that is gone leaves the phone too, row and file" | PASS |
| 4 | The folder did not move | `photoPaths.ts` `rebasePhotoPaths` | real "an address that is right is not written, and a row without an address stays without one" | PASS |
| 5 | Unknown folder or an address outside the photo folders | `photoPaths.ts` `rebasePath` | real "with no known folder no row changes" and "an address that is not directly in a photo folder stays the same" | PASS |
| 6 | still works: app start | `onboardingStore.ts` | suite: `test/onboarding/startup.test.ts` 16 of 16 (a member with no photos opens to "ready"); that no address is written is read in real, row 4 | PASS |
| 7 | Address step fails | `onboardingStore.ts`, `db/oneStep.ts` | real "it is logged, the app opens, no row and no file goes, and the next start puts all right" | PASS |
| 8 | Small copies after a failed step | `photoBackup.ts` `relinkNow`, `profilePhoto.ts` `profilePhotoAtStartWith` | real "the steps after it find the photo itself, never only its small copy" | PASS |
| 9 | still works: progress photos after a reinstall | `photoBackup.ts` | suite: `auditPhase5Body.test.ts` 33 of 33 ("a fresh install with the backup folder relinks the photos"), `auditPhase5Fixes.test.ts` 29 of 29 | PASS |
| 10 | still works: profile photo after a reinstall | `profilePhoto.ts` | suite: `profileBackupR917.test.ts` 14 of 14 ("saved photo missing, copy present: copied back") | PASS |
| 11 | Undo after the folder moved | `store/backupStore.ts` `undoAdded`, `tidyPhotoPaths` | real "the folder moved after the restore: the undo keeps the photos, and takes the files of the restore away" | PASS |
| 12 | Old backup after the folder moved | `exerciseMedia.ts` `clearMissingExerciseMedia` | real "a backup from before the move, restored after it, keeps the photos"; also one case each way between Android and iPhone | PASS |
| 13 | Address step fails after a restore or undo | `backupStore.ts` `tidyPhotoPaths` | The undo: real "the address step fails: no photo is cleared, and it is logged". The restore: new case "the address step fails after a restore: no photo is cleared, it is logged, and the next start puts all right"; laptop green, and red when the failure is swallowed on purpose. Missing: the cloud suite | OPEN |
| 14 | still works: Google Drive restore and its undo | `backupStore.ts`, `exerciseMedia.ts` | real "a photo that is not on this phone is cleared as before"; suite: `driveBackup.test.ts` 9 of 9, `undoRestore.test.ts` 4 of 4 | PASS |
| 15 | Open workout after a move | `tracker/store/activeWorkoutStore.ts`, `withPresentMedia` | real "an open workout shows the own photo of its exercise" (the address; no picture of the screen) | PASS |
| 16 | still works: open workout after a restart | `activeWorkoutStore.ts` | suite: `draftUnread.test.ts` 26 of 26 ("still works: close the app in the middle of a workout: all sets are there"); a right address stays the same: real, "an Android address that is right stays the same" | PASS |
| 17 | Photo deleted after a failed step | `progressPhotos.ts`, `workoutPhotos.ts`, `exerciseMedia.ts`, `profilePhoto.ts` (`tracker/services/`) | real, group "a photo is deleted while the rows still hold the old folder", 7 cases; laptop: 6 red on the old code, all green now. Missing: the cloud suite | OPEN |
| 18 | Old photos of an erase after a move | `onboarding/eraseDevice.ts` | `eraseQuietRetry.test.ts`, "the erase notes folder and name; after the move the next start deletes them, in every photo folder" and "a note of an older version, with whole addresses, works too"; laptop: red on the old code, green now. Missing: the cloud suite | OPEN |
| 19 | Wrong line in the erase note | `onboarding/eraseDevice.ts` `oldFileName` | `eraseQuietRetry.test.ts`, "a line that is not one file in a photo folder deletes nothing, is dropped and is logged" (12 lines); laptop: red on the old code, green now. Missing: the cloud suite | OPEN |
| 20 | still works: erase all data | `onboarding/eraseDevice.ts` | `eraseQuietRetry.test.ts` 40 of 40 (with "Android, the folder did not move: a whole address is deleted at that same address"), `eraseLeftBehind.test.ts` 6 of 6, both on the laptop. Missing: the cloud suite | OPEN |

## Proofs of the tasks

| Task | Proof | Result |
|---|---|---|
| 3.0 The six neighbour tests in the cloud | suite: all six files green | PASS |
| 3.1 Unit tests and type check | suite, on the joined commit. The landing itself is not done | OPEN |
| 2.7 to 2.9 The repairs | laptop, see rows 13 and 17 to 20 | OPEN |
| 3.2 iPhone, green run | iPhone (before the repairs) | PASS |
| 3.2 iPhone, the run that must end red | run 51728367720 was still in the queue | OPEN |
| 3.3 Android, an update with one photo of each kind | not run | OPEN |

## Finds

No case was found where a member loses a photo or sees the wrong one.

1. **Photos of an erase that did not finish can stay on the phone.** `onboarding/eraseDevice.ts` keeps full addresses of files it could not delete, for the next start. After a move that delete finds nothing, counts as done, and the note goes. Older than this change, but the same fault; design.md does not name this place. Very rare: the erase fails twice and the folder moves before the next start. **Repaired (task 2.7), rows 18 to 20.**
2. **A photo deleted while the address step has failed keeps its file.** The four delete functions remove only files in the present folder, so the row goes and the file stays. Very rare: a move, a database error at that start, and a delete before the next start. **Repaired (task 2.8), row 17.**
3. The iPhone pictures are of this branch, not of the code joined with R-1153.
4. Found by the builder, not repaired: after a failed step, a backup or "Download my data" made before the next start leaves the photos out (`backup/backupCollect.ts` looks at the saved address). No photo on the phone is lost.

---

# Verify: photo-addresses

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:22, built nothing

Code judged: b531552d5 (app code same as 9e413c584 but for the What's new text, compared). "suite" = run 52273798018, job mobile: 818 test files and 12,125 tests passed. "real" = apps/mobile/test/db/r1152PhotoAddressesReal.test.ts, 27 of 27 in the suite; "erase" = apps/mobile/test/onboarding/eraseQuietRetry.test.ts, 40 of 40 in the suite. Both were read. The phone's files are a stand-in in them; the database is real SQLite.

| Scenario | Grade | Proof |
|---|---|---|
| The iPhone moved the app's folder | PASS | suite, real "the folder moved: all four photos have an address that is there". Pictures ios-r1152-01 to 04 of iPhone run 51723642968 opened: profile blue, workout magenta, exercise green, progress cyan. That run is on the older commit d5dea16ec; no newer iPhone run has these pictures |
| Deleted photo leaves the phone after a move | PASS | suite, real "a photo that the member deletes leaves the phone, each kind" (delete functions, no taps) |
| Photo of a workout that is gone | PASS | suite, real "the photo of a workout that is gone leaves the phone too, row and file (the sweep runs after the addresses)" |
| The folder did not move | PASS | suite, real "an address that is right is not written, and a row without an address stays without one" |
| Unknown folder or an address outside the photo folders | PASS | suite, real "with no known folder no row changes" and "an address that is not directly in a photo folder stays the same" |
| still works: app start | PASS | suite, real "an address that is right is not written, and a row without an address stays without one" and test/onboarding/startup.test.ts (16 of 16, status "ready") |
| Address step fails | PASS | suite, real "it is logged, the app opens, no row and no file goes, and the next start puts all right" |
| Photo deleted after a failed step | PASS | suite, real, group "a photo is deleted while the rows still hold the old folder", 7 cases, one of them for an address outside the folder |
| Small copies after a failed step | PASS | suite, real "the steps after it find the photo itself, never only its small copy" |
| still works: progress photos after a reinstall | PASS | run 52311252438, pictures 187-after-reinstall-photos and 188-after-reinstall-photo-open; suite, auditPhase5Body.test.ts "a fresh install with the backup folder relinks the photos (before: every photo gone)" |
| still works: profile photo after a reinstall | PASS | suite, profileBackupR917.test.ts "saved photo missing, copy present: copied back into profile-photo/ and the path saved" |
| Old photos of an erase after a move | PASS | suite, erase "the erase notes folder and name; after the move the next start deletes them, in every photo folder" and "a note of an older version, with whole addresses, works too" |
| Wrong line in the erase note | PASS | suite, erase "a line that is not one file in a photo folder deletes nothing, is dropped and is logged" |
| still works: erase all data | PASS | suite, erase "Android, the folder did not move: a whole address is deleted at that same address" and "the next start deletes only those old names, even after a new member set the app up" |
| Undo after the folder moved | PASS | suite, real "the folder moved after the restore: the undo keeps the photos, and takes the files of the restore away" |
| Old backup after the folder moved | PASS | suite, real "a backup from before the move, restored after it, keeps the photos" |
| Address step fails after a restore or undo | PASS | suite, real "the address step fails after a restore: no photo is cleared, it is logged, and the next start puts all right" and "the address step fails: no photo is cleared, and it is logged" |
| still works: Google Drive restore and its undo | PASS | suite, real "a photo that is not on this phone is cleared as before" (the row is empty, so the drawing is used; no picture of the drawing) |
| Open workout after a move | PASS | suite, real "an open workout shows the own photo of its exercise" (the address in the open workout; no picture) |
| still works: open workout after a restart | PASS | run 52311252438, picture j3-after-restart (sets and exercise pictures are there); suite, draftUnread.test.ts "still works: close the app in the middle of a workout: all sets are there, Finish saves one time, no extra key and no extra write" |

The five rows that the older verify.md left OPEN (13, 17 to 20) have now run green in the suite.

## Screen finds
| Screen | What | Picture | Bad: high/middle/small |
|---|---|---|---|
| This phone's backup | "Backing up your 1 photo (0 MB)." A photo of 0 MB reads as if nothing is saved | 189-after-reinstall-photos-backup-on | small |
