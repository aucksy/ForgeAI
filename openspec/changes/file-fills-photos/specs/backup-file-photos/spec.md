# backup-file-photos

## ADDED Requirements

### Requirement: The member's own file fills missing photos
"Restore from a backup" SHALL bring in each photo whose picture is not on the phone, also when the phone still has its row.

#### Scenario: File after a Google restore
- **WHEN** the phone has the rows of a workout, a progress and an exercise photo but no picture, and the member restores their file with "Add to what's here"
- **THEN** all three show in full size, each one time

#### Scenario: Profile photo whose small copy came back
- **WHEN** the phone brought its small copy of the profile photo back at the start, and the member restores their file with "Add to what's here"
- **THEN** that small copy stays, and "Replace everything on this phone" brings the full photo

#### Scenario: Profile photo that is gone
- **WHEN** the profile photo is gone, no small copy came back, and the file shares a workout or a photo with this phone
- **THEN** "Add to what's here" brings the full profile photo

#### Scenario: File of another person
- **WHEN** the profile photo is gone, and the file shares no workout and no photo with this phone
- **THEN** "Add to what's here" does not bring the profile photo of the file

#### Scenario: File of another person, and no profile photo here
- **WHEN** the member has no profile photo, and the file shares no workout and no photo with this phone
- **THEN** "Add to what's here" leaves the profile without a photo, and a restore on an empty phone brings it

#### Scenario: Only a small copy is here
- **WHEN** the phone has a small copy of a workout or progress photo, and the file has the full picture
- **THEN** the full picture takes its place, and the small copy is removed after that

#### Scenario: Picture that is here
- **WHEN** the phone has the picture of a row in the same or a larger size
- **THEN** the restore leaves it as it is

#### Scenario: Picture that cannot be read
- **WHEN** the phone gives an error for a photo, or for the folder that holds it
- **THEN** the photo counts as here, nothing is written over it, and it is not removed

#### Scenario: Another picture of an exercise
- **WHEN** an exercise has a picture that is here, and the file has a larger one, with "Add to what's here"
- **THEN** the phone's own picture stays

#### Scenario: Picture under another address
- **WHEN** the picture is in the app's folder and the row names an old folder
- **THEN** only the row is put right, and no file is written

#### Scenario: The same photo two times in the file
- **WHEN** the file has two entries for one photo
- **THEN** the first comes in, the second is skipped, and the count says one

#### Scenario: Workout that is here from another import
- **WHEN** the file has 3 photos of a workout that is on this phone under another id, with "Add to what's here"
- **THEN** they stay out, and the result says "3 photos were not added, because their workout is already here from another import."
- **AND** they need no room on the phone

#### Scenario: Number of photos in the result
- **WHEN** a restore fills photos of rows that were here and adds new ones
- **THEN** the result counts all of them, each one time

#### Scenario: No room for the photos
- **WHEN** the phone has too little room for the photos of the file
- **THEN** nothing changes, and the app says how much room is needed

#### Scenario: Small copies after a restore
- **WHEN** a restore or its undo changed the profile photo or progress photos
- **THEN** the small copies for the phone's own backup follow, and the result does not wait for them

#### Scenario: still works: restore on an empty phone
- **WHEN** a new phone restores the file on the welcome screen
- **THEN** workouts and photos come in as before

#### Scenario: still works: Download my data
- **WHEN** the member saves a file after such a restore
- **THEN** the file holds every photo

### Requirement: A failed restore keeps every picture that was here
A restore SHALL NOT overwrite or delete a picture of the phone before the database has taken the new one.

#### Scenario: Damaged photo in the file
- **WHEN** the entry of a photo is damaged, and the phone has a small copy of it
- **THEN** the small copy stays and shows, and the result line counts one photo that could not be put back

#### Scenario: Database refuses the restore
- **WHEN** the transaction is refused after the pictures were written
- **THEN** every row and every picture of before is there, and the new files are gone

#### Scenario: Error after the data is in
- **WHEN** the database has taken the restore and gives an error after that
- **THEN** the workouts, the profile and every new photo stay, and the member sees the normal result, also when the error came while the records were worked out (they are worked out later)

#### Scenario: Error, and the rows cannot be read
- **WHEN** the database gives an error at the end of the restore and cannot be read after it
- **THEN** no picture is removed, and the next start of the app removes only those that no row names

#### Scenario: Restore that was killed
- **WHEN** the app was closed while photos came in
- **THEN** the next start, or the next restore, removes the photos that no row names, and no other file

#### Scenario: A second restore while one runs
- **WHEN** a restore still runs and the member starts another one
- **THEN** the second is refused with "Your backup is still being restored. Wait a minute, then try again.", and every photo of the first is there

#### Scenario: Second start-up while a restore runs
- **WHEN** Android makes the app's screen again during a restore or its undo (another font size, density or language)
- **THEN** no photo of the restore and none that the undo needs is removed

#### Scenario: Leaving the page during a restore
- **WHEN** the member taps Back on Settings, "Restore from a backup", while a restore or its undo runs
- **THEN** the page stays until it ends

#### Scenario: Erased while photos come in
- **WHEN** the member erases the phone during the restore
- **THEN** nothing is put back, and no picture stays

#### Scenario: Restore beside the start-up bring-back
- **WHEN** the app is still bringing small copies of progress photos back while the restore runs
- **THEN** the full picture of the file shows at the end, whichever ends first, and no unused small copy stays

#### Scenario: Profile photo changes during the bring-back
- **WHEN** the profile photo changes while the app brings its small copy back
- **THEN** the new photo stays

#### Scenario: Old pictures after "Replace"
- **WHEN** "Replace everything on this phone" gave an exercise and the profile another picture
- **THEN** the old ones go at a later start of the app, only when no row names them and no undo needs them

#### Scenario: still works: progress photos after a reinstall
- **WHEN** no restore runs
- **THEN** small copies come back at the start as before

#### Scenario: still works: profile photo after a reinstall
- **WHEN** the profile photo is gone and its small copy is here
- **THEN** the small copy comes back at the start as before

#### Scenario: still works: app start
- **WHEN** no restore left anything behind, or the removal of leftovers fails
- **THEN** the app opens as before

### Requirement: Undo keeps the filled photos
An undo of the restore SHALL take away what the restore added, and SHALL keep the pictures that filled rows of the phone.

#### Scenario: Undo restore
- **WHEN** the file filled a workout, a progress, an exercise and the profile photo, and the member taps "Undo restore"
- **THEN** all four still show, and the workouts and photos that the file added are gone

#### Scenario: Undo after "Replace"
- **WHEN** "Replace" put another picture in the place of an exercise picture that was here, and the member taps "Undo restore"
- **THEN** the old picture shows again

#### Scenario: Undo the last restore, a day later
- **WHEN** the restore came from an old Google Drive backup file, the app was closed, its folder moved, and the member taps "Undo the last restore" within 24 hours
- **THEN** the filled photos still show, a video of an exercise as a video, and the workouts and photos that the file added are gone

#### Scenario: Undo after a restart brings the photos of a removed workout
- **WHEN** a Google Drive restore took a workout with a photo away, the app was closed and opened, and the member taps "Undo the last restore" within 24 hours
- **THEN** the workout is back with its photo; without an undo, the photo goes at a start after the 24 hours

#### Scenario: Undo when the app closed right after the data was in
- **WHEN** the app was closed after the database took a Google Drive restore, before the restore had ended
- **THEN** "Undo the last restore" takes away the photos that the restore added, and the filled photos still show

#### Scenario: Undo after a second try
- **WHEN** a Google Drive restore was tried again after its last steps failed, and the member taps "Undo the last restore"
- **THEN** the photos and settings of both tries are undone, and the filled photos stay

#### Scenario: still works: undo a restore
- **WHEN** no row was missing its picture
- **THEN** undo puts the phone back as before

#### Scenario: still works: old Google Drive backup
- **WHEN** an undo copy was written by the version before this change
- **THEN** the undo works as before
