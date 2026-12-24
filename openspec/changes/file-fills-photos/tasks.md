# Tasks: file-fills-photos (card R-1153)

Read design.md first. Paths are under `apps/mobile/`. Base: a branch with R-1152. Laptop: one small test file at a time. Never edit `src/engine/*`, `src/db/schema.ts`. Test names are the scenario titles of the spec.

## 1. Tests first (apps/mobile)

- [x] 1.1 New `test/tracker/filesGone.test.ts` with a stand-in for `expo-file-system/legacy`: the name is not in the folder and `exists: false`: gone; the folder throws, the parent lacks it: gone; the folder and the parent throw: not gone; the name is missing but `exists: true`: not gone; `getInfoAsync` throws: not gone; the name is in the folder: not gone; a name with `%20`; 200 addresses of one folder: one listing. Proof: red before 2.1, the file is not there.
- [ ] 1.2 New `test/backup/r1153FileFillsRows.test.ts` on the real test database, with `MemIo` as the only file store, also behind the mock of the legacy file system. One case for each row of the table of D2, and one or more for each scenario of the first two requirements, except the four of task 1.4. In detail: `result.photos` with filled and added photos together; the sentence for 1 and for 3 photos in `restoredText`; `io.gone` called one time per restore; an error after COMMIT (a stand-in runs the real transaction, then throws), on a phone with data and on a new phone, whose profile stays; the same with rows that cannot be read; a killed restore: the module is loaded again after the files are written and before the transaction, then `sweepAtStart()`, and in a second case a new restore; `renewPhotoCopies` after a changed, a removed and an unreadable profile photo, and a read of the source that `BackupFilePanels.tsx` and `BackupCard.tsx` call it. Proof: red on the base: 0 photos come in for rows without a picture; after the error behind COMMIT the photos are gone.
- [ ] 1.3 In the same file: the scenarios "Undo restore" and `Undo after "Replace"`. `test/backup/driveBackup.test.ts`: its file system mock (line 27) reads and writes the `MemIo` files (text as UTF-8 bytes; `modificationTime` in seconds; `readDirectoryAsync` = `list`), `docs` goes. New cases there: "Undo the last restore, a day later" (module loaded again, the folder moved, an exercise video), "Undo after a second try" (the first `afterReplace` fails), "Old pictures after "Replace"" with the undo copy at 1 hour and at 25 hours, and "still works: old Google Drive backup" with an undo copy without `refilled`. Proof: red on the base: the exercise and the profile have a dead address after the undo; after the second try the photos of the first stay.
- [ ] 1.4 New `test/tracker/bringBackKeeps.test.ts`: "Picture that cannot be read" for `relinkPhotosFromBackup`, `profilePhotoAtStartWith` and `clearMissingExerciseMedia`; "Restore beside the start-up bring-back" in both orders, with a stand-in that waits in `copy`, also when the row names the address of the small copy already; "Profile photo changes during the bring-back". Proof: red on the base: the small copy is written over the full photo; the exercise row is empty.

## 2. The code (apps/mobile)

- [x] 2.1 D1: new `src/tracker/services/filesGone.ts`; `gone` in `src/backup/backupIo.ts` and `test/backup/memIo.ts`. Proof: test 1.1 green.
- [x] 2.2 D11: `src/tracker/services/photoBackup.ts`, `src/tracker/services/profilePhoto.ts`, `src/tracker/db/profileExtras.ts`, `src/tracker/services/exerciseMedia.ts`. The stand-ins in `test/tracker/auditPhase5Body.test.ts`, `test/tracker/auditPhase5Fixes.test.ts`, `test/tracker/profileBackupR917.test.ts`, `test/tracker/failedReadChangesNothing.test.ts` and `test/allOrNothing.test.ts` get `gone` from their own file map; no expected value changes. Proof: test 1.4 and these five files green.
- [ ] 2.3 D8, D9, D10, D16: new `src/backup/restoreLeftovers.ts`, `src/onboarding/store/onboardingStore.ts`, `src/backup/backupCoverage.ts`. Proof: test 1.2 "Restore that was killed"; `test/backup/backupCoverage.test.ts` and `test/onboarding/startup.test.ts` green.
- [ ] 2.4 D2 to D6, D9 (the transaction part), D13: `src/backup/backupRestore.ts`, `src/backup/backupText.ts`, `src/components/settings/BackupFilePanels.tsx`. Proof: test 1.2 green; `test/backup/backupRoundTrip.test.ts` and `test/backup/backupFormat.test.ts` green with no edit of an expected value.
- [ ] 2.5 D7 and D12: `src/backup/backupRestore.ts`, `src/store/backupStore.ts`. Proof: test 1.3 green; `test/cloud/undoRestore.test.ts` green.
- [ ] 2.6 D14: new `src/backup/renewPhotoCopies.ts`, `src/tracker/services/profilePhoto.ts`, `src/components/settings/BackupFilePanels.tsx`, `src/components/settings/BackupCard.tsx`. Proof: test 1.2, "Small copies after a restore".

## 3. Landing and proof

- [ ] 3.1 New `docs/changes/R-1153.json` from `docs/changes/_TEMPLATE.json`: lane full, findings F327 and this folder. The main chat puts the commit on its landing branch with one line in `PROGRESS.md`. Proof: the CI run id with the unit tests, the type check and `scripts/ci/card_check.py` green, in verify.md.
- [ ] 3.2 Android, exactly as in design.md, "Phone proof": `qa/tools/make_backup_zip.py` also makes `qa/fixtures/qa-r1153-photos.zip`; new `part_u1153` in `qa/run-device-qa.sh`, in the form of `part_u1145w` and called where that is called; new flow `qa/uat-r1153-file.yaml` with `STEP=first`, `second` and `third`. Proof: the run id of a try-out round on `lab/file-fills-photos` with `only=u1153`, its pictures read, and its sizes.
- [ ] 3.3 iPhone, design.md, "Phone proof": the same steps at the end of the step `ios_photos` of R-1152 in `.github/workflows/ios.yml`, with the new flow `qa/ios-r1153-file.yaml`. Proof: that run and its pictures read.
- [ ] 3.4 `docs/system-map/features.json`: rows F-phone-1414 and F-phone-1624 name the filled photos, the sentence of D13 and the new files. Proof: the system map check of the CI run green.
- [ ] 3.5 A fresh helper reviews the code (Full lane) and runs openspec-verify-change; `openspec/changes/file-fills-photos/verify.md` has one row for each scenario with its exact title, its proof and PASS. Proof: no row without PASS.

## Open from build

- 2.2: the stand-in `save` in `profileBackupR917.test.ts` had to answer true (the row changed), and the line of `relinkNow` in the list of `allOrNothing.test.ts` had to go. Answer: done; no expected value of a case changed.
- D8: the sweep before a restore can leave names in the list (the rows could not be read, a file could not be removed). Answer: after a restore take only the names of THIS run out of the list; the key goes when the list is empty.
- D4: in "Replace" two entries of the file can point at the same exercise row (`c:key` and `x:id`). Answer: the last one wins as today; the earlier new file joins `unused`, so it is removed and not counted.

## State of the build (25 Dec 2026, first builder; delete this part at the end)

Done and green: 1.1, 2.1, 2.2, and `bringBackKeeps.test.ts` without its block "Restore beside the start-up bring-back" (4 cases). That block stands uncommitted in the worktree; it is red until 2.4 (the restore brings 0 photos).
Left: 1.2, 1.3, that block, 2.3 to 2.6, 3.1.

Ready for the next tests:
- `test/backup/memIo.ts` has `gone`, `goneCalls`, `unreadable`, `times` (ms), `moveApp(to)` and `legacyFiles(() => io)`, the older file API over the same files. In a `vi.mock` factory use `Object.assign((await import('./memIo')).legacyFiles(() => h.io), {...})`, never a spread: the spread freezes `documentDirectory`. The phone's native packages are one module: `Platform`, `AppState`, `NativeModules`, `default` (AsyncStorage) and `ImageManipulator` go into the same mock (form: `bringBackKeeps.test.ts`). Mock `@/backup/backupIo` as `driveBackup.test.ts` does.
- The small runner registers mocks after static imports: load app code with `await import()` in the test.
- A moment inside the restore: `onProgress` with `step: 'data'` comes just before the transaction (put a stand-in on `db.withExclusiveTransactionAsync` there, one time: run, then throw; or never end = killed). `settings.read()` is awaited in "Replace" after the look and before the first file. Killed: do not await the restore, then `bootRealApp({ db, startup: false })`.
- Damaged entry: change `opened.entries.get(file).crc`. Two entries: push a copy into `opened.file.photos`.

Notes for the code:
- `<folder>/<name>` of an address: `rebasePath(uri, 'rel:')` gives `rel:<folder>/<name>` for our own folders, else the address as it was.
- `photosOtherWorkout`: placed workout photos without a workout here, whose workout is in the file, but not in the workouts that `planAdd` applies.
- In `photosToBring` read the exercises `ORDER BY rowid` and keep the first of a `catalog_key`, as `exerciseIdOf` does.
- `restoreLeftovers.ts` must not import `backupStore.ts` (a circle): put `UNDO_RESTORE_TTL_MS` there and export it again from `backupStore.ts`. Read the two keys with `getMeta(NAME)` of an exported constant, else `backupCoverage.test.ts` asks for a line in `DYNAMIC_KEYS`.
- After COMMIT and an error, when `restore_done` cannot be read: `recordsDone(false)`, so the records are worked out later.
