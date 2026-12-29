# photo-addresses

## ADDED Requirements

### Requirement: Photo addresses are put right at each start
The app SHALL point each photo row (progress, workout, own exercise, profile) at the app's present folder at each start, before a photo is read or a row is removed.

#### Scenario: The iPhone moved the app's folder
- **WHEN** a member with one photo of each kind starts the app after the iPhone gave it a new folder
- **THEN** all four photos show in full size

#### Scenario: Deleted photo leaves the phone after a move
- **WHEN** the folder moved, and the member deletes a photo of any kind
- **THEN** its file is deleted from the phone too

#### Scenario: Photo of a workout that is gone
- **WHEN** the folder moved, and a photo row has no workout any more
- **THEN** the row and the file go at the same start

#### Scenario: The folder did not move
- **WHEN** each address is right already, or a row has no address
- **THEN** no row is written

#### Scenario: Unknown folder or an address outside the photo folders
- **WHEN** the phone does not tell the app's folder, or an address is not directly in a photo folder
- **THEN** the address stays as it is

#### Scenario: still works: app start
- **WHEN** a member with no photos starts the app
- **THEN** no row changes, and the app opens as before

### Requirement: A failed address step loses nothing
When the database refuses the step, the app SHALL open, SHALL keep every row and file, and SHALL try again at the next start.

#### Scenario: Address step fails
- **WHEN** one of the addresses cannot be written
- **THEN** no address changes, the failure is logged, the app opens, no photo is removed, and the next start puts all right

#### Scenario: Photo deleted after a failed step
- **WHEN** the folder moved, the step failed, and the member deletes or replaces a photo of any kind
- **THEN** its file is deleted from the phone too, and no file outside that kind's photo folder is deleted

#### Scenario: Small copies after a failed step
- **WHEN** the step failed, and small copies of the progress photo and the profile photo are on the phone
- **THEN** the full photos come back in their places, not the small copies

#### Scenario: still works: progress photos after a reinstall
- **WHEN** a photo's file is gone and only its small copy is here
- **THEN** the small copy comes back as before

#### Scenario: still works: profile photo after a reinstall
- **WHEN** the profile photo's file is gone and only its small copy is here
- **THEN** the small copy comes back as before

### Requirement: An erase that did not finish finds its old photos after a move
The app SHALL note an old photo file by its photo folder and name, and SHALL delete it from the app's present folder at the next start.

#### Scenario: Old photos of an erase after a move
- **WHEN** an erase could not delete photo files, and the folder moved before the next start
- **THEN** those files are deleted at that start, also when an older version wrote the note

#### Scenario: Wrong line in the erase note
- **WHEN** a line of the note does not name one file directly in a photo folder
- **THEN** nothing is deleted for it, it is dropped, and this is logged

#### Scenario: still works: erase all data
- **WHEN** the folder did not move
- **THEN** the same old files are deleted at the next start as before, and no file of a new member

### Requirement: A Drive restore and its undo keep the photos of this phone
After a restore from Google Drive and after its undo, the app SHALL put the addresses right before it clears exercise photos that are not on this phone.

#### Scenario: Undo after the folder moved
- **WHEN** a member restored from Google Drive, the iPhone moved the folder, and the member taps "Undo the last restore"
- **THEN** all photos of before the restore show, and the photo files that the restore brought are deleted

#### Scenario: Old backup after the folder moved
- **WHEN** the member restores a Drive backup from before the move
- **THEN** the photos that are on this phone show

#### Scenario: Address step fails after a restore or undo
- **WHEN** the addresses cannot be written
- **THEN** no exercise photo is cleared, and the failure is logged

#### Scenario: still works: Google Drive restore and its undo
- **WHEN** a restored exercise names a photo that is not on this phone
- **THEN** the library drawing shows, as before

### Requirement: An open workout keeps its exercise photo
A saved open workout SHALL show the member's own exercise photo from the app's present folder.

#### Scenario: Open workout after a move
- **WHEN** a workout with an own exercise photo is open, the app is closed, and the folder moves
- **THEN** the workout opens again, and the photo shows

#### Scenario: still works: open workout after a restart
- **WHEN** the folder did not move
- **THEN** the workout opens with its sets and pictures as before
