# Design: photos-come-back

All paths are under `apps/mobile/` unless they start with another folder. `docs` = the app's documents folder (`FileSystem.documentDirectory`). Option A of the owner question is planned. If the owner picks B, only D2 changes: `null` means off for everybody.

Base: a branch that holds R-1152 (`photo-addresses`) and R-1153 (`file-fills-photos`). Both are closed inside themselves; this plan only uses `rebasePath`, `rebasePhotoPaths` and `filesGone` from them.

## Today, read in the code on 24 Dec 2026

| Kind | File | Database row |
|---|---|---|
| Progress photo | `docs/progress-photos/<id>.<ext>` | `progress_photos.uri`, full address |
| Workout photo | `docs/workout-photos/<id>.<ext>` | `workout_photos.uri`, full address, and the workout id |
| Own exercise photo | `docs/exercise-media/<time>-<random>.<ext>` | `exercises.media_uri`, `media_type = 'image'`, full address |
| Own exercise video (at most 30 s, 80 MB) | same folder | same, `media_type = 'video'` |
| Profile photo | `docs/profile-photo/<id>.<ext>`, and a small copy `docs/profile-backup/profile.jpg` | `user_profile.photo_uri`, full address |
| Food and coach photo | the picker's file, not copied | `meals.photo_uri`, `chat_messages.image_uri`. Food log and coach are switched off (`src/lib/features.ts`) |
| Other files | `SQLite/` (database), `exercise-clips/` (the app's own), `photo-backup/` (small copies), `forgeai-before-restore.json` (undo copy, 24 hours) | none |

| Event | Progress | Workout | Exercise photo | Exercise video | Profile |
|---|---|---|---|---|---|
| Android, same phone, app installed again, Google backup on | Row back; picture only if the hidden switch was on | Row back, picture lost, blank square | Row back, picture lost, blank square | the same | Small copy back |
| Any new phone, only the MettleUp account | Lost (the account holds dates only) | Lost | Lost | Lost | Lost |
| Android 12+ phone-to-phone copy | Full size | Row only | Row only | Row only | Small copy |
| iPhone set up from iCloud Backup | File back, old address in the row: not found | the same | the same | the same | Small copy replaces the full photo |
| iPhone, app deleted and installed again | Lost | Lost | Lost | Lost | Lost |
| The member's own file, empty phone | Back | Back | Back | Back | Back |
| The member's own file, after a Google restore | Skipped: the row is there | Skipped: the row is there | Back with "Replace"; skipped with "Add" | the same | Back with "Replace" |
| Erase | Deleted, copies too | Deleted | Deleted | Deleted | Deleted |
| "Delete my account" | Stays on the phone; dates leave the server after 7 days | Stays | Stays | Stays | Stays |
| Another account on this phone | Refused until the phone is erased | the same | the same | the same | the same |

## D1. Moved out

Photo addresses are R-1152. They are right when any step below runs.

## D2. Who gets copies

In `src/tracker/services/photoBackup.ts`:
- `copiesOn({ stored, iphone, age })`, PURE: iPhone -> false. `'1'` -> true. `'0'` -> false. `null` -> true only when `age` is known and 18 or more. An unknown age is off.
- `photoCopiesState(): Promise<'on' | 'off' | 'unknown'>`: a failed read of the choice or of the age -> 'unknown'. The age is `ageNow(age, age_set_at, now)` (`src/cloud/ageRule.ts`), so a member who was 17 last year counts as 18 when that is so. Not `backupAllowedForAge`: it lets an unknown age through.
- 'unknown' copies nothing and deletes nothing. `isPhotoBackupOn()` keeps its name and returns `state === 'on'`.
- The two places that delete the folder when the choice is not `'1'` (`setPhotoBackupOn`, `photoBackupAtStart`) act only on 'off', and call `dropCopies(fs)`: each copy that is the only picture left is first moved to its place (D4); one that cannot be moved stays; every other copy is deleted; the folder goes when it is empty.
- When a profile with an age is saved (`src/app/edit-profile.tsx`, `src/components/settings/ProfileCard.tsx`, the end of the set-up in `src/onboarding/db/dataActions.ts`), `photoCopiesAfterAge()` runs without a wait: now 18 or more and no choice stored: copies are made; now under 18 and no choice stored: `dropCopies`.
- `src/backup/backupSettings.ts` line 116: a restored `null` deletes the stored key and does NOT call `setPhotoBackupOn(false)`; then it calls `refreshPhotoBackup()`.

Why no copies on iPhone: iCloud Backup carries the real files.

## D3. What is copied, and in what order

- Same folder `photo-backup/`, same size (long side 1080, JPEG 70 %), same limits (`photoBudgetBytes`). No change to Android's cloud rules.
- One list from three tables. Copy name: progress and workout photos `<row id>.jpg`; exercise photos `ex-<file name without its ending>.jpg`. Videos are never in the list.
- Order: 1. copies that are the only picture left (the photo's file is missing); 2. exercise photos, newest file first, at most 3 MB together; 3. progress and workout photos together, newest first (progress: its day; workout: the day it was added). Group 3 stops at the first that does not fit.
- **The 22 MB limit always wins.** A run first works out the list, then DELETES what falls out, then copies. Before, it copied first, so the folder could be over the limit for a moment, or for good when the app was closed.
- A copy that is the only picture left is never deleted. It leaves the folder by the move of D4, which needs no free space, so it does not hold the limit up. When even the move fails, all other copies go first.
- New `fitPhotoBackup()`: works out the limit again and only deletes. It runs when the app goes to the background (one place in `src/app/_layout.tsx`, no new listener) and at the end of every import (`src/tracker/services/hevyImport.ts`), restore and undo (`BackupFilePanels.tsx`, `src/store/backupStore.ts`, `src/cloud/copySync.ts` after a bring-back from the account). It copies nothing, so it is over in a moment. It also runs when the state is 'unknown'.
- `PhotoBackupState` gets `videos: number` (own exercise videos on this phone).
- `refreshPhotoBackup()` runs after each add and delete of a workout photo or exercise photo, as it does for progress photos. It never blocks the screen.
- Delete: `deleteWorkoutPhoto`, `removeWorkoutPhotos`, `sweepOrphanWorkoutPhotos` and `deleteKeptMedia` delete the copy too.

## D4. Bringing back

`relinkPhotosFromBackup` covers the three kinds. For a row whose file is gone (`filesGone`) and whose copy is here: MOVE the copy to its place, then update the row with `AND uri = <the address that was read>`. A move inside the app's folder needs no free space and never leaves half a picture, so it also works on a full phone. The next copy run makes a new copy when there is room. Closed between the move and the row: the next start finds the picture under its new name (`<folder><copy name>`) and only writes the row. Exercise photos follow the row's present file name: `ex-<name>.jpg` goes to `exercise-media/<name>.jpg`.

The run takes `eraseMark()` at its start and looks before each photo; after an erase it stops and removes what it moved last. The erase itself deletes `photo-backup/` first: it becomes the first name of `PHOTO_FOLDERS` (`src/onboarding/eraseList.ts`), and the step `progress-photos` goes before `exercise-media` and `workout-photos` in `src/onboarding/eraseDevice.ts`. Order at start (`photoBackupAtStart`): profile photo, bring back, D5, then copies.

After that, an exercise whose file is missing loses its address, so the library drawing or the plain mark shows. Rule: list `exercise-media/` once. Clear only when the list was read (or the folder does not exist), the file NAME is not in it (names are compared, never full addresses), and no copy `ex-<name>.jpg` waits in `photo-backup/`. A failed list of either folder clears nothing. `clearMissingExerciseMedia` (Drive restore) uses the same rule. New function `clearGoneExerciseMedia(fs)` in `src/tracker/services/exerciseMedia.ts`.

## D5. Photos that are not here

New `src/tracker/services/photoPresence.ts`: zustand store `usePhotoPresence` with `missing: ReadonlySet<string>` (row ids). `refreshPhotoPresence()` lists `progress-photos/`, `workout-photos/` and `photo-backup/` once and compares names with the rows. Missing = no file AND no copy that waits. A failed list -> an empty set: the app never says "not here" on a guess. It runs after EVERY bring-back (at the start, and again when a later run brings photos), after a restore and after an undo.

- `WorkoutPhotos` and the photos page draw a grey square with W7 for a missing id. A tap looks at the file again first (`filesGone` and no copy): when the photo is here by now, the square shows it and nothing is asked. Else the question that removes it opens, never an empty full-screen picture. The yes to the question looks one more time.
- Profile feed (`src/tracker/services/profileService.ts`): `getWorkoutPhotoUris` gets a second, optional argument `skip: ReadonlySet<string>`, so a missing photo has no square in the feed.
- "Compare two photos" and the before and after picture offer only photos that are here.
- Rows are kept, so the member's own file can fill them later.

## D6. Moved out

The member's own file is R-1153. After its restore and its undo, `refreshPhotoPresence()`, `fitPhotoBackup()` and then `refreshPhotoBackup()` run.

## D7. Android phone-to-phone copy

`plugins/backup-rules/forgeai_data_extraction_rules.xml` and its copy in `android/app/src/main/res/xml/`: add to `<device-transfer>` only: `workout-photos/`, `exercise-media/`, `profile-photo/`. `<cloud-backup>` and `forgeai_backup_rules.xml` keep their rules. The comments in both files name the three kinds. Android 11 and older: small copies only.

## D7b. Later part: files that no row names (iPhone)

On an iPhone all files are in iCloud Backup, so a picture that no row names stays for ever. A later card, not this change: at a start where `rebasePhotoPaths()` of R-1152 ended well, remove a file in the four photo folders that no row, no open workout and no undo copy names, and that is older than one day. Task 7.8 writes it in the plan queue.

## D8. Words

The app promises only what it knows: it made copies; it does not know if the phone's backup is on or when it ran.

| # | Where | Now | New |
|---|---|---|---|
| W1 | Backup page, card title | not there | Photos |
| W2 | Switch, Android | Include photos in my backup | Keep copies of my photos |
| W3 | Under the switch | Your newest progress photos go into Android’s backup... | MettleUp keeps small copies of your newest photos for your phone’s own Google backup. If that backup is on, the copies come back when you install MettleUp again with the same Google account. |
| W4 | Status line (`photoBackupLine`) | Backing up all 12 photos (1.8 MB). and its other forms | Ready for your phone’s backup: 12 photos (1.8 MB). / Ready for your phone’s backup: your newest 42 of 60 photos (15 MB). The older ones are only on this phone. / Ready for your phone’s backup: 1 photo (0.2 MB). The lines for no photos, no room and photos that could not be copied start the same way or stay. |
| W5 | Card, switch on | Android’s backup holds 25 MB... | You turn the backup itself on in your phone’s settings. Videos are too big, so they are not copied. Your MettleUp account does not keep photos. |
| W5b | Card, switch off | Off: photos stay on this phone only... | Your photos are only on this phone. If you remove the app, you lose them. |
| W6 | Card, iPhone | not there | Your photos and videos are part of your iPhone’s iCloud Backup when it is on in iPhone settings. They come back when you set up an iPhone from that backup. If you delete the app and install it again, they do not come back. Your MettleUp account does not keep photos. |
| W6b | Button on the card, both phones | not there | Save a file with all my photos (opens "Download my data") |
| W7 | Square of a missing photo | a blank square | Not here (screen reader: "Photo 2 is not on this phone. Remove") |
| W8 | Line under missing photos | not there | 1 photo is not on this phone any more. / 3 photos are not on this phone any more. Then: If you saved a backup file, you can bring them back. ("it" for one) |
| W8b | Button under W8 | not there | Restore from a backup |
| W9 | Under "Photos" on a workout; subtitle of "Progress photos" | Private. They stay on this phone. / Private. Your newest are in your phone's backup too. | Android on: Private. Your phone’s own backup can keep small copies. Android off: Private. They are only on this phone. iPhone: Private. They are on this phone, and in its iCloud Backup when that is on. |
| W10 | "Add a photo to this workout" sheet | Up to 4. Private: they stay on this phone. | Up to 4. Private. |
| W11 | Account card (`ACCOUNT_WORDS.privacy`) | Only you can see what is saved. Your gym cannot. Progress photos stay on this phone. | Only you can see what is saved. Your gym cannot. Photos are not saved in your account. |
| W12 | What's new, Android | | Your photos can come back. MettleUp now keeps small copies of your newest photos for your phone’s own Google backup. If your phone’s backup is on, they come back when you install MettleUp again. To turn this off, open Settings, then "Backup and restore". |
| W10b | Body page (`src/app/measures/index.tsx`, "Add a progress photo...") | Add a progress photo. It stays on your phone. | Add a progress photo. It is private. |
| W10c | "Add picture" when you log your body (`src/app/measures/add.tsx`) | 2 pictures added. They stay on your phone. / A progress photo for this day. It stays on your phone. | 2 pictures added. They are private. / A progress photo for this day. It is private. |
| W14 | Help, end of "Log body weight, measurements and progress photos" | Your photos are private. | Your photos are private: MettleUp and your gym never get them. On Android, MettleUp keeps small copies of your newest photos for your phone's own Google backup, and you can turn that off in Settings, "Backup and restore". On iPhone, they are in iCloud Backup when it is on. Videos do not fit in the Google backup. To keep everything, tap "Download my data" on the same page. |

What's new for iPhone comes from R-1152 and is not in this change. W2 to W9 live in one file, `src/tracker/services/photoBackupPlan.ts` (`PHOTO_WORDS`, `photoPlaceLine({ iphone, on })`, `missingLine(n)`).

## D9. Privacy notice: all lines in one release

`docs/legal/privacy.body.html` and `docs/legal/privacy-hi.body.html` (the same places; Hindi in simple words), then `python scripts/legal_pages.py` makes the pages:
1. "On Android 12 or newer...": "your data and progress photos are copied" becomes "your data, photos and exercise videos are copied".
2. "Progress photos:" becomes **"Your photos (workout, progress and exercise photos):** they are kept on this phone. On Android, small copies of your newest photos, up to 15 MB, also go into your phone's own Google backup when that backup is on. You can turn this off in Settings, "Backup and restore". Turning it off deletes those copies, and Android's next backup drops them. If your profile says you are under 18, or has no age, this is off until you turn it on. Everybody who sets up a phone with the same Google account can get these copies. Videos are not copied. On iPhone, iCloud Backup also keeps your photos and videos when you have that backup turned on. MettleUp never gets these photos and videos."
3. The table row "Google (your phone's own backup)": "your newest progress photos if you turned that on" becomes "small copies of your newest photos, unless you turned that off".
4. The later line "We never get your progress photos. On Android, if you turned on..." and the short summary near the end: the same facts.
5. The date of the notice.

The notice goes live with the app release that carries this change, not before and not in parts. With other waiting notice changes it is ONE edit. `docs/legal/data-flows.json`: rows `phone-progress-photos` and `android-backup-photos` name all kinds, the new switch words and "on unless turned off; under 18 or no age: off". Store forms: no new answer, because MettleUp receives no photo.

## Impact map

In the spec, the scenario title is the part before the brackets.

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `photoBackup.ts` | profile photo at start | still works: profile photo | test/tracker/profileBackupR917.test.ts |
| `photoBackup.ts` | before and after picture (`shrinkPhoto`) | still works: before and after picture | existing before/after test and flow |
| Copy limits | workouts in Google's backup | still works: workouts in the phone's backup | auditPhase5Body.test.ts, part M |
| `_layout.tsx`, `photoBackupAtStart` | app start | still works: app start | r1150PhotoCopies.test.ts, part M |
| `workoutPhotos.ts`, `WorkoutPhotos.tsx` | saved workout, live workout, summary, workout delete | still works: workout photos (summary, saved workout, live workout, workout delete) | test/db/workoutPhotosReal.test.ts, qa/uat-d.yaml (summary and saved workout) |
| `exerciseMedia.ts` | exercise form, exercise page, lists, demo sheet | still works: own exercise with a photo or video (form, page, lists, demo sheet) | new cases in r1150PhotoCopies.test.ts; pictures of the page, a list and the demo sheet in task 6.1 |
| `BackupFilePanels.tsx`, `backupStore.ts` (after a restore or undo) | "Restore from a backup" and its undo | still works: restore and undo | test/backup/backupRoundTrip.test.ts, driveBackup.test.ts, uat-rel-11-backup.yaml |
| `hevyImport.ts`, `copySync.ts` (the limit runs after them) | import from Hevy or Strong; workouts from the account | still works: import and bring-back | their present tests, and a case in r1150PhotoCopies.test.ts |
| `edit-profile.tsx`, `ProfileCard.tsx`, `dataActions.ts` (age saved) | save a profile, set-up | still works: save a profile | r1150PhotoCopies.test.ts, the set-up flow of the whole phone set |
| `backupSettings.ts` | settings in a backup file | still works: settings in a backup file | backupRoundTrip.test.ts |
| `getWorkoutPhotoUris` | Profile feed | still works: Profile feed | test/db/workoutPhotosReal.test.ts |
| `eraseList.ts`, `eraseDevice.ts` (order) | erase, start over | still works: erase | test/onboarding/eraseCoverage.test.ts, uat-rel-r632-erase.yaml |
| `accountWords.ts` privacy line | account card, sign-in | still works: account card (also shown at the sign-in) | test/cloud/accountWords.test.ts; part M passes the sign-in |
| Backup rules XML | sign-in first after a restore (R-1054) | still works: sign in first after a restore | test/known-defects/L01-backup-rules.test.ts, part M |
| Notice and help pages | website, app links, help coverage | still works: privacy and help pages open (website, and the app links to them) | legal pages check, help_coverage.mjs, live read in task 7.6 |

The impact scan of 24 Dec 2026 lists no journeys for F-phone-536 and F-phone-1412 (the two switch rows). Task 7.2 adds them.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, Android, 18 or older | Card with the switch on | Switch off, save a file |
| Member, Android, who switched it off before | Switch off, as they left it | Switch on |
| Member, Android, under 18 or age not given | Switch off | Switch on, or give the age |
| Member, iPhone | W6, no switch | Save a file |
| Member, not signed in, or with no gym | The same: no account and no gym is needed | The same |
| Member with missing photos | W7, W8 | Restore from a file, or remove |
| Gym owner, staff, trainer, HQ | Nothing | Nothing |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Copies are made | the member | the card | status line on the card | 5 s for 10 photos; "Copying your newest photos…" while it runs |
| Switch off | the member; Google's backup | the card | the switch and W5b | copies deleted at once; Google drops them at the next nightly backup |
| Photos come back after a reinstall | the member | photos where they were | the photos themselves | 30 s after the first screen for 60 photos |
| A photo cannot come back | the member | W7 and W8 | on the workout and photo pages | the same start |
| Gym and HQ | nobody | nothing | not told: no photo leaves the member's own accounts | none |

## States that do not apply

Gym, no gym, paused, plan expired, request pending: photos never leave the member's own accounts, and no gym state changes them. In the spec, "copy" means the small copy in the phone's own backup folder, and "gone" means that neither the file nor a copy is on this phone. The words W1 to W14 are in D8.

## Truth and refresh

The file on the phone is the truth. The row is only the list. The copy counts only while the file is missing. Presence is read again at start, after a restore, and after an undo. The card reads again each time the page opens.

## Android and iPhone

Shared: D5, W7 to W11. Android only: copies, the switch, D4, D7. iPhone only: W6. No native code. Watches: no photos.
