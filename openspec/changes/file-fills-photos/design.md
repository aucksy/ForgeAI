# Design: R-1153, the file fills missing photos

Paths are under `apps/mobile/`. Base: a branch that holds R-1152 (`src/tracker/services/photoPaths.ts` must exist).

## Today, read in the code on 24 Dec 2026

- `photosToBring` (`src/backup/backupRestore.ts`) looks only at rows: a progress or workout photo with a row, and in "Add" an exercise or profile with an address, is skipped.
- `destFor` names a progress or workout file by the photo's id. `openWrite` (`backupIo.ts`) deletes a file of that name first.
- `fileSize` (`backupIo.ts`) and `size` (`photoBackup.ts`, `profilePhoto.ts`) answer null for "not there" and for "could not be read". `Directory.list()` of expo-file-system 56.0.11 gives an empty list on Android when the folder cannot be read (`JavaFile.kt`, `listFiles() ?: emptyList()`). The older `readDirectoryAsync` throws then, on Android and on iPhone.
- `relinkNow`, `profilePhotoAtStartWith` and `clearMissingExerciseMedia` take a failed read for "gone": a small copy goes over the full photo, or the exercise loses its picture.
- expo-sqlite runs COMMIT inside the `try`, then ROLLBACK, then closes. An error can come after the data is in. The restore then removes every new file, and on a new phone the profile too, and says "Nothing was changed".
- In "Add" the exercise update has `AND media_uri IS NULL`, so a row with a dead address is never filled.
- Both undo ways put exercise and profile rows back from the copy, with the dead address. The Google Drive undo copy keeps for 24 hours and through a restart.
- "Replace" leaves the old picture of an exercise and the old profile photo on the phone for ever; nothing sweeps those folders.

## Decisions

**D1. Is the picture gone?** New `src/tracker/services/filesGone.ts`, on `expo-file-system/legacy`:
`filesGone(uris: readonly string[]): Promise<Set<string>>` gives the addresses that are surely gone. It lists each folder one time per call. An address is gone only when both are true:
1. the folder was listed and has no file of that name (the raw name and `decodeURIComponent` of it are compared), or listing the folder threw and its parent was listed and has no such folder;
2. `getInfoAsync(uri)` answered, without an error, `exists: false`.
Any error means: not gone. It never throws.
Users: `BackupIo.gone(uris)` (`deviceBackupIo` calls `filesGone`), and `gone(uris)` in `BackupFs` (`photoBackup.ts`) and `ProfileBackupFs` (`profilePhoto.ts`), required in all three. Test stand-ins answer from their own file map. `MemIo` also gets `unreadable: Set<string>`: such a file gives `fileSize` null and is not gone.

**D2. What to do with each photo of the file.** New pure function `photoStep` in `src/backup/backupRestore.ts`:

| Kind | Row on the phone | Its picture | Step |
|---|---|---|---|
| progress, workout | none | | `bring` (as today) |
| progress, workout | yes | gone | `bring` |
| progress, workout | yes | here, size known, smaller than the file's entry | `bring` |
| progress, workout | yes | here, or cannot be read | `skip` |
| exercise, profile, "Replace" | any | any | `bring` (as today) |
| exercise, profile, "Add" | no address | | `bring` (as today) |
| exercise, "Add" | address | gone | `bring` |
| profile, "Add" | address | gone, and the file is of this member | `bring` |
| profile, "Add" | address | gone, and the file shares nothing with this phone | `skip` |
| exercise, profile, "Add" | address | here, or cannot be read | `skip` |

- "The file is of this member": at least one workout id, progress photo id or workout photo id of the file is on this phone.
- The look (`photosToBring`) reads all rows, puts each address through `rebasePath(uri, io.docDir)`, and calls `io.gone` ONE time with all of them. It gives for each photo `{ photo, before, gone }`: `before` is the address that was read, or null.
- A second entry for the same photo is skipped; the first counts. The key is the kind and the id; for an exercise the kind and the `ref`; there is one profile photo.
- `restoreBackup` calls `rebasePhotoPaths(io.docDir)` one time before the look; a failure of it ends the restore before anything is written. `restoreRoomShort` only looks and never writes. So a Google Drive restore looks two times: for the room, and for the restore.
- Size says "the same picture, only smaller" only for progress and workout photos, because their id belongs to one picture. An exercise or the profile can have another picture by now.

**D3. A new name, always.** `destFor` gives `<id>-<8 letters of uuid()>.<ext>` for progress and workout photos. No other code reads an id from these names. All names are made before the first file is written (D8 needs them).

**D4. The row turns in the restore's own transaction** (`restoreInTransaction`). No moment exists where the workouts are in and a row still names the old file.
- Progress, workout: as today `INSERT OR IGNORE`. When nothing changed: read the row's address, `UPDATE ... SET uri = ? WHERE id = ?`, and add `{ kind, id, uri, before: <the address just read>, mediaType: null }` to `refilled`. A workout photo needs its workout on this phone, as today. The start-up bring-back is the only code that can change this row meanwhile, and it writes a small copy, so the file's picture wins.
- Exercise: "Add" gets `AND (media_uri IS NULL OR media_uri = ?)` with `before`. "Replace" has no condition. When the picture was gone and the row still named `before`, `refilled` gets the line with the media type.
- Profile, "Add": `WHERE photo_uri IS NULL OR photo_uri = '' OR photo_uri = ?` with `before`. Nothing changed: the file is unused. "Replace": reads the row inside the transaction and writes without a condition, so nothing can come in between. `refilled` as for the exercise.

**D5. Old files go last, and only when it is sure.** After the commit:
- Progress and workout photos in `refilled`: remove `before` only when it is in our own folder, its size can be read and is smaller than the size of the new file, and no row names it.
- Exercise and profile photos in "Add": never remove anything.
- Exercise and profile photos in "Replace": see D9.

**D6. An error of the transaction.** `restoreBackup` makes a run id with `uuid()`. The last write of the transaction is `meta.restore_done = <run id>`.
- `restoreInTransaction` did not end: the data is not in. Remove all new files, throw.
- It ended, then an error came: read `restore_done`. It is this run: the data is in; log the error and go on as after any restore. It is not: read all photo addresses, remove only new files that no row names, throw. The read fails: keep every file and the list of D8, throw.
- A new phone's profile after a failure: `DELETE FROM user_profile WHERE NOT EXISTS (SELECT 1 FROM meta WHERE key = 'restore_done' AND value = ?)` with the run id.

**D7. Undo keeps the filled photos.** `UndoToken` and `SafetyFile.added` get `refilled` (absent in an older file: nothing is written). Their `files` list leaves those files out. New `putBackRefilled(io, refilled, mark)` in `src/backup/backupRestore.ts`, exercise and profile lines only (progress and workout rows are not in the undo copy and keep the new address), in one step in the write queue, after `stopIfErased(mark)`:
1. `uri` and `before` go through `rebasePath(…, io.docDir)`; a line whose new file is gone (`io.gone`, one call) is left out;
2. read the row's address and put it through `rebasePath` too; only when it is the same as `before`, write the new address, for an exercise with `media_type`.
`undoRestore` in `backupRestore.ts` calls it after `restoreSafetyCopy` and before the files go. `undoAdded` in `backupStore.ts` calls it before its files go, so it runs before `tidyPhotoPaths`.

**D8. A restore that was killed.** New `src/backup/restoreLeftovers.ts`. Before the first file is written, in the write queue after `stopIfErased(mark)`, `meta.restore_new_files` takes a JSON list of the new names as `<folder>/<name>`, joined with what is in it. When that write fails, the restore ends with nothing changed. After a restore that ended, and after a failure whose files were removed, the key goes.
`sweepNewFiles(io)`: for each name in the list, remove the file when no row of the four address columns names it (compared as `<folder>/<name>`), then the key goes; a name whose file could not be removed stays in the list. When the rows cannot be read, nothing goes. It runs at the start of `restoreBackup` and at the start of the app.

**D9. "Replace" and the old exercise and profile pictures.** They cannot go right after the commit: "Undo restore" puts back rows that name them. So the transaction compares the exercise and profile addresses before its first write and after its last one. Names in our own folders that no row names any more join `meta.restore_old_files`. `sweepOldFiles(io)` runs only at the start of the app, when the undo of the page is gone. While the undo copy of a Google Drive restore (`RESTORE_COPY_FILE`) is on the phone and was written less than 24 hours ago (`modificationTime`; not known: it counts as new), or cannot be looked at, the list stays. Else it works as `sweepNewFiles`. After an undo the rows name the files again, so they stay.

**D10. At the start of the app.** `sweepAtStart()` in `restoreLeftovers.ts` reads the two keys, stops when both are empty, and only then imports `backupIo.ts`. `openAndUpgrade` (`onboardingStore.ts`) awaits it directly after the address step of R-1152 and before the sweep of workout photos; a failure is logged with `repairFailed('restore leftovers', e)` and never stops the start. It is awaited, so it never runs beside a restore.

**D11. The start-up bring-back.** All three places use D1.
- `relinkNow` (`photoBackup.ts`): one `fs.gone` call with, for each row that has a small copy, its present address (`rebasePath`) and the address of the small copy in `progress-photos/` (`to`, the name of today). The picture is not gone: only the row is put right, when it names another folder and the size of the picture can be read; else nothing. The picture is gone: when `to` is gone, the small copy is written there; when `to` is here and its size can be read, it is used as it is; else nothing. Then, in one queued job: `UPDATE progress_photos SET uri = ? WHERE id = ? AND uri = ?` with the address that was read (left out when it is `to` already), and ALWAYS read the row again. When the row does not name `to` and this run wrote `to`, `to` is removed. A full picture is safe from that, because a restore uses other names (D3). The answer counts only rows that name a picture this run put right.
- `profilePhotoAtStartWith` (`profilePhoto.ts`): the same look at `rebasePath(photo)`. Not gone and not readable: nothing is touched, answer 'ok'. `save(uri, from)` writes with `AND photo_uri = ?` and says if it changed the row; when not, the copied file is removed and the answer is 'ok'. `setProfileExtras` stays; `profileExtras.ts` gets the new `turnProfilePhoto(uri, from): Promise<boolean>`.
- `clearMissingExerciseMedia` (`exerciseMedia.ts`): one `filesGone` call; only rows whose picture is gone are cleared, with `AND media_uri = ?`.

**D12. A Google Drive restore that is tried again** (`backupStore.ts`): `added` of the first try is joined, not replaced (new pure function `joinAdded(first, second)`): photo rows and files are united; `settings` are those of the first try; `refilled` is united by kind and id, with `before` of the first and `uri` of the second. A `uri` in `refilled` is never in `files`.

**D13. What the result says.** `photos` = the files that a row names after the transaction, filled ones too. The undo's `files` is another list (without the filled ones). `DbOutcome.photosOtherWorkout` counts photos of a workout that is in the file but on this phone under another id ("Add" only). They stay out. `restoredText` gets the optional `photosOtherWorkout` and adds this sentence after the one about workouts and before the one about photos that failed:
- 1: "1 photo was not added, because its workout is already here from another import."
- more: "3 photos were not added, because their workout is already here from another import."
`BackupFilePanels.tsx` passes the number on. A photo whose workout is not in the file and not on the phone stays out without a word, as today.

**D14. The small copies follow.** New `renewPhotoCopies()` in `src/backup/renewPhotoCopies.ts`: first `renewProfileCopy()` (new in `profilePhoto.ts`), then `refreshPhotoBackup()`. It never throws. `renewProfileCopy` reads the address: none: the small copy goes; the picture can be read: a new small copy; else nothing. When the phone was erased meanwhile (`eraseMark`), the small copy goes. `refreshAfterRestore()` (`BackupFilePanels.tsx`: restore, undo, welcome) and `BackupCard.tsx` (after a restore, also the untidy one, and after an undo) call `void renewPhotoCopies()`, so the result never waits.

**D15. The profile photo, honestly.** After a reinstall the phone brings its own small copy (512 points) of the profile photo back at the start. In "Add" that is a picture that is here, and nobody can know if the file's photo is newer. So it stays. The full photo comes with "Replace", or in "Add" when no small copy came back. The owner summary, the spec and the phone test say exactly that.

**D16. The three new `meta` keys** (`restore_new_files`, `restore_old_files`, `restore_done`) join `META_LEFT_OUT` in `src/backup/backupCoverage.ts`, each with "R-1153: files or mark of a restore on this phone". An erase removes them with the other keys.

No new design: one sentence joins the result line; the layout stays.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `backupRestore.ts` | welcome restore on an empty phone | still works: restore on an empty phone | test/backup/backupRoundTrip.test.ts |
| `backupRestore.ts` undo | "Undo restore" on the page | still works: undo a restore | test/backup/backupRoundTrip.test.ts |
| `backupStore.ts` undo | old Google Drive backup | still works: old Google Drive backup | test/backup/driveBackup.test.ts, test/cloud/undoRestore.test.ts |
| `photoBackup.ts` | progress photos after a reinstall | still works: progress photos after a reinstall | test/tracker/auditPhase5Body.test.ts, test/tracker/auditPhase5Fixes.test.ts |
| `profilePhoto.ts` | profile photo after a reinstall | still works: profile photo after a reinstall | test/tracker/profileBackupR917.test.ts |
| `backupIo.ts` | "Download my data" | still works: Download my data | test/backup/backupRoundTrip.test.ts |
| `onboardingStore.ts` | app start | still works: app start | test/onboarding/startup.test.ts |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member after a reinstall, with a file | The photos of the file, and "12 photos" in the result line as today | Undo |
| Member whose workout came from another import | Its photos stay out, and one sentence says so with the number | As before |
| Member whose photos are here | No difference | As before |
| New member on the welcome screen | No difference | As before |
| Trainer, gym owner, staff, HQ | Nothing | Nothing |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| Photos come in | the member | the result line and the photos | the words of today | at the end of the restore |
| Photos stay out, because the workout is here from another import | the member | the result line | the new sentence with the number | the same |
| Some could not be put back | the member | the result line | "2 photos couldn’t be put back." as today | the same |

## Phone proof (tasks 3.2 and 3.3)

**The file** `qa-r1153-photos.zip`: 1 workout with 2 photos, 1 progress photo, 1 own exercise with a photo, a profile photo. Five drawn pictures of 1200 x 1200, each in one flat colour, no person.

**The steps:**
1. `STEP=first`: a fresh install restores the file on the welcome screen, as `qa/uat-bk.yaml` does. Pictures of the four places.
2. The script stops the app and empties `workout-photos/`, `progress-photos/`, `exercise-media/` and `profile-photo/` in the app's files (Android: as root, after `uat_root_ready`; iPhone: in `Documents`). It does not touch `profile-backup/`: on a real phone the small copy is there too.
3. `STEP=second`: open the app; the profile photo is back by itself. "Backup and restore", "Restore from a backup", the same file, "Add to what’s here". The page says "Restored 0 workouts, 0 routines, 0 measurements and 4 photos. 1 workout was already here, so it was left out." Pictures of the four places.
4. The script reads the sizes (Android: `uat-root.sh ls`; iPhone: `ls -l`): the two workout photos, the progress photo and the exercise photo have the size of the file's entries; the profile photo is another, smaller file.
5. Step 2 again. `STEP=third`: the same restore, then "Undo restore" on the same page, then the pictures of the four places: each still has its colour.

**Not proven by this:** a real reinstall with Google's own restore. The unit tests hold a killed restore, an error after the data is in, and a folder that cannot be read; no phone test can make these on purpose.

## Truth and refresh

The file on the phone is the truth, the row is only the list. The restore looks again each time it runs, so a second try fills what the first could not.

## States that do not apply

Gym, plan, paused, under 18, offline: the file and the phone are all that is used. Android and iPhone run the same code. Watches: no photos.
