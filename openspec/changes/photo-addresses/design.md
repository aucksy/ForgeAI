# Design: R-1152, photo addresses

Paths are under `apps/mobile/`. `docs` = the app's documents folder (`FileSystem.documentDirectory`).

## Today, read in the code on 24 Dec 2026

Four columns hold a full address: `progress_photos.uri`, `workout_photos.uri`, `exercises.media_uri`, `user_profile.photo_uri`. The saved open workout (`meta`, `activeWorkoutDraft`) holds `mediaUri` of each exercise. The undo copy of a Drive restore (`docs/forgeai-before-restore.json`) holds the addresses of its day. The food log and the coach also hold addresses, and both are switched off.

## Decisions

**D1. The step.** New `src/tracker/services/photoPaths.ts`:
- `PHOTO_DIRS`: `progress-photos/`, `workout-photos/`, `exercise-media/`, `profile-photo/`.
- `rebasePath(uri, docDir)`, PURE: the last photo folder in the address; the text after it is the file name. No folder, no name, a further `/`, or an empty `docDir`: the address stays. Else `docDir + folder + name`.
- `rebasePhotoPaths(docDir = presentDocDir())`: read the four columns, then write only the addresses that differ, in one transaction (`inOneStep`) in the write queue. No file is touched.

**D2. The start.** `openAndUpgrade` in `src/onboarding/store/onboardingStore.ts` calls it after the 'upgrade' step and before `sweepOrphanWorkoutPhotos`. A failure is logged with `repairFailed('photo addresses', e)`. Then the sweep waits for the next start too: it would remove the row and leave the file, because it deletes only files in the present folder.

**D3. After a failed step.** `relinkNow` (`photoBackup.ts`) and `profilePhotoAtStartWith` (`profilePhoto.ts`) look for the photo in the present folder before they take the small copy. Without this a failed step would put a small copy in the place of a full photo.

**D4. Drive restore and undo (`src/store/backupStore.ts`).** Both put the addresses of another day back. `clearMissingExerciseMedia` now runs the step first; when the step throws, nothing is cleared. `tidyPhotoPaths` logs that failure. `undoAdded` looks for the files of the restore in the present folder.

**D5. The open workout.** `restoreSaved` in `activeWorkoutStore.ts` passes the cards through `withPresentMedia`.

**D6. The restore of the member's own file needs nothing.** Its undo lives only in memory, so the folder cannot move in between, and new files are written in the present folder.

**D7. Side effect that is accepted.** A new address of an exercise photo counts as a change of that exercise (trigger `tc_exercises_upd`), so its records are worked out again one time after a move. The result is the same.

**D8. Places the first plan missed (fresh review, 25 Dec 2026).** Two more kinds of saved address were compared with a folder or used as they were:
- *The note of an erase that did not finish* (`src/onboarding/eraseDevice.ts`, `ERASE_LEFT_KEY`) held whole addresses. It now holds `<folder>/<name>`, for all six photo folders (also `photo-backup/` and `profile-backup/`); the address is built at the time of the delete. A note of an older version works: only its folder and name count. A line that does not name one file directly in a photo folder (`..`, a further `/`, no name) deletes nothing, is dropped and is logged. No known documents folder: the note stays for the next start.
- *Deleting a photo after a failed step*: `deleteProgressPhoto`, `deleteFiles` (`workoutPhotos.ts`), `deleteKeptMedia`, `keepProfilePhoto` and `removeProfilePhoto` call `rebasePath` before the folder check. The check itself stays, so nothing outside the photo's own folder is deleted.
- *Known and left as it is:* after a failed step, `src/backup/backupCollect.ts` looks for each photo at its saved address, so a backup made before the next start has no photos. That folder belongs to another change.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `onboardingStore.ts` start | app start, sweep of photos of deleted workouts | still works: app start | test/onboarding/startup.test.ts, test/db/r1152PhotoAddressesReal.test.ts |
| `exerciseMedia.ts`, `backupStore.ts` | Google Drive restore and its undo | still works: Google Drive restore and its undo | test/backup/driveBackup.test.ts, test/cloud/undoRestore.test.ts |
| `photoBackup.ts` | progress photos after a reinstall | still works: progress photos after a reinstall | test/tracker/auditPhase5Body.test.ts, test/tracker/auditPhase5Fixes.test.ts |
| `profilePhoto.ts` | profile photo after a reinstall | still works: profile photo after a reinstall | test/tracker/profileBackupR917.test.ts |
| `eraseDevice.ts`, the delete functions of the four photo kinds | erase all data, start over, delete or replace a photo | still works: erase all data, and start over, which runs the same erase | test/onboarding/eraseQuietRetry.test.ts, test/onboarding/eraseLeftBehind.test.ts, test/tracker/profilePhoto.test.ts |
| `activeWorkoutStore.ts` | open workout after a restart | still works: open workout after a restart | test/tracker/draftUnread.test.ts |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, iPhone, the folder moved | Every photo in its place | As before |
| Member, iPhone or Android, the folder did not move | No difference | As before |
| Member with no photos, or not signed in, or with no gym | No difference | As before |
| Trainer, gym owner, staff, HQ | Nothing. They never see these photos | Nothing |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The addresses are put right | the member | the photos where they were | the photos themselves | at the first start, before the first screen |
| The step fails | nobody | the photos show at a later start | a line in the phone's log | the next start tries again |

## iPhone proof (task 3.2)

A simulator gives an app a new folder when it is uninstalled and installed again. The step puts the app's files back into that new folder. That is what a new iPhone does after an iCloud Backup.

**Where:** `.github/workflows/ios.yml`, new step `ios_photos`, directly after the step "Hand over the previous release's app". It runs `if: steps.maestro.outcome == 'success' && env.CRASHED != '1' && contains(env.MINE, ',ios-r1152-photos,')`, with `continue-on-error: true` and 60 minutes (the step waits for the new day when midnight is less than 25 minutes away). It uses only today's app (`$APP`).

**The step, in this order:**
1. Uninstall and install `$APP`. Run the present flow `ios-share-r858-a.yaml`: demo data, then a saved Dips workout. Stop the app.
2. `OLD` = `simctl get_app_container ... data`, then `/Documents`. A trial Mac has no Pillow, so the step installs it. Draw four pictures of 1200 x 1200 in one flat colour each. Workout: magenta 255,0,255 (`workout-photos/qa-w.jpg`). Progress: cyan 0,255,255 (`progress-photos/qa-p.jpg`). Exercise: green 0,255,0 (`exercise-media/qa-e.jpg`); not orange, because the app's own orange is 255,122,59. Profile: blue 0,0,255 (`profile-photo/qa-me.jpg`). No person is in them.
3. With `sqlite3` on `forgeai.db`: a row in `workout_photos` for the newest workout, a row in `progress_photos` with the date of that day, `media_uri` and `media_type = 'image'` on the exercise of its sets, `photo_uri` in `user_profile`. Each address is `file://$OLD/<folder>/<name>`.
4. Copy `Documents` and `Library` to a safe folder. Uninstall, install `$APP` again, and copy both back.
5. `NEW` = the present container. Print both. `OLD` = `NEW`: red with "the folder did not move: nothing was tested".
6. Input `photos_old_addresses` (true or false, false as the normal value), the proof that the test can fail: add a trigger in the phone's own store that refuses each new photo address. The step MUST end red then, and the run counts as no result. It is a proof only when the picture of the Profile page is there (the app opened) and all four addresses are still in `OLD`; else the step says "NO PROOF".
7. Run `ios-r1152-photos.yaml`. Stop the app.
8. Read the four addresses with `sqlite3`: each starts with `file://$NEW/`, and each file is there with the size of step 2. Else red with "addresses: <the wrong one>".
9. Each of the four pictures holds at least 2,000 points within 40 of its colour, or of the same colour in the wide colour range of an iPhone. Else red with "picture: <name>".

**The flow `apps/mobile/qa/ios-r1152-photos.yaml`:** open the app with `clearState: false`; "Not now" when it asks, as in `ios-update-b-read.yaml`; wait for "Profile".
- Tap "Profile", wait for "Edit profile": picture `ios-r1152-01-profile`.
- `ios-sub-update-read.yaml` opens the workout and reads its sets; scroll to `id: workout-photos-photo-open`: picture `ios-r1152-02-workout`.
- Tap the name "Dips" in the workout, tap the tab "How to", wait for `id: exercise-set-demo`: picture `ios-r1152-03-exercise`.
- Open "Progress photos" (link `forgeai://photos`) on the way that `ios-r878-camera-b.yaml` uses; wait for `id: photos-progress-photo`: picture `ios-r1152-04-progress`.

The flow gets no words of its own to read about photos, because an empty square has the same label as a photo. The colours are the proof.

**Not proven by this:** a real iPhone and a real iCloud restore. `photos-come-back` task 7.7 asks for the look at a real phone.

## States that do not apply

Gym, no gym, paused, plan expired, under 18, offline: the step reads only this phone. No photo and no address leaves it.

## Android and iPhone

The same code. On Android the folder normally stays, so no row is written; it can change with a restore on another phone or a second user of the phone. Watches: no photos.
