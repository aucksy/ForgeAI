# photos

## ADDED Requirements

### Requirement: Where photos are kept (today)
The app SHALL keep workout, progress, exercise and profile photos, and exercise videos, in its own folders on the phone, and SHALL NOT send any of them to MettleUp, a gym or HQ.

#### Scenario: No photo reaches MettleUp
- **WHEN** a signed-in member adds a workout photo, and the account copy runs
- **THEN** the account copy holds no photo and no photo address

#### Scenario: still works: workout photos
- **WHEN** a member adds up to 4 photos to a workout on the summary after Finish, on the saved workout or on the live workout, opens one, and removes one
- **THEN** all works as before, and the fifth is refused with "4 of 4 photos. Remove one to add another."

#### Scenario: still works: own exercise with a photo or video
- **WHEN** a member adds a photo or a video of up to 30 seconds to an own exercise
- **THEN** it shows in the form, on the exercise page, in the exercise lists and on the demo sheet as before

#### Scenario: still works: before and after picture
- **WHEN** a member shares a before and after picture of two photos that are here
- **THEN** the picture is made as before

### Requirement: Small copies of photos go into the phone's own backup on Android
The app SHALL keep small copies of the newest workout, progress and exercise photos in the backup folder, on Android, unless the member turned it off, or is under 18 or has no age in the profile and did not turn it on.

#### Scenario: New member
- **WHEN** a new Android member, 18 or older, adds a first workout photo
- **THEN** a small copy is in the backup folder within 5 seconds, and the card says "Ready for your phone’s backup: 1 photo (0.2 MB)." with its own size

#### Scenario: Existing member after the update
- **WHEN** a member, 18 or older, with 12 photos who never used the switch opens the updated app
- **THEN** copies are made in the background, and the card says "Ready for your phone’s backup: 12 photos" with the size

#### Scenario: Member who had turned it off
- **WHEN** a member turned the old switch off before the update
- **THEN** it stays off, and no copy is made

#### Scenario: Member under 18
- **WHEN** the profile says 16 and the switch was never used
- **THEN** it is off and no copy is made; after the member turns it on, copies are made

#### Scenario: Age not known
- **WHEN** the profile has no age and the switch was never used
- **THEN** it is off and no copy is made

#### Scenario: Age is saved later
- **WHEN** a member with 12 photos and no age saves an age of 25
- **THEN** copies are made without a new start; an age of 16 makes none, and removes copies that were made without a choice

#### Scenario: Birthday
- **WHEN** the member gave the age 17 more than a year ago and never used the switch
- **THEN** the member counts as 18, and copies are made

#### Scenario: Workouts grow after the copies were made
- **WHEN** 15 MB of copies are there, and an import, a restore, an undo or a bring-back from the account makes the workouts 20 MB
- **THEN** copies are deleted at once until all is under 22 MB, before any new copy is made

#### Scenario: App goes to the background over the limit
- **WHEN** the member logs workouts and leaves the app
- **THEN** the copies are fitted to the limit again, before Android's nightly backup

#### Scenario: Not signed in, no gym, offline
- **WHEN** a member, 18 or older, with no account, no gym and no internet adds a photo
- **THEN** the copy is made as for everybody

#### Scenario: Copies never push out the workouts
- **WHEN** the workouts take 20 MB and the photos would take 15 MB
- **THEN** the copies stop at what is left under 22 MB, newest first, and the card says "your newest" with both numbers and "The older ones are only on this phone."

#### Scenario: Exercise photos do not fill the space
- **WHEN** a member has 40 own exercise photos of 0.2 MB each and 60 workout photos
- **THEN** exercise photos take at most 3 MB, and workout photos get the rest

#### Scenario: Videos are not copied
- **WHEN** an own exercise has a video
- **THEN** no copy of it is made, and the card says that videos are too big

#### Scenario: Photo deleted
- **WHEN** a member removes a photo, or deletes the workout that it is on
- **THEN** the photo and its copy leave the phone at once

#### Scenario: Turned off while copies are made
- **WHEN** the member turns the switch off during a run
- **THEN** the run stops, all copies are deleted, and the photos stay

#### Scenario: Turned off while a copy is the only picture
- **WHEN** a photo is not back in its place yet, and the switch goes off or the age says under 18
- **THEN** its copy is moved to its place first, and only then the other copies are deleted

#### Scenario: Choice cannot be read
- **WHEN** the phone cannot read the choice or the age at start
- **THEN** nothing is copied and nothing is deleted, and the next start tries again

#### Scenario: Phone is full
- **WHEN** no room is left for a copy
- **THEN** the photo itself is saved or refused as before, no copy is made, and the next start tries again

#### Scenario: Two phones
- **WHEN** a member uses the same account on two Android phones
- **THEN** each phone copies only its own photos, and a photo of one phone does not appear on the other

#### Scenario: iPhone makes no copies
- **WHEN** an iPhone member adds a photo
- **THEN** the backup folder stays empty, and iCloud Backup takes the photo itself

#### Scenario: still works: workouts in the phone's backup
- **WHEN** a member with 500 workouts and 200 photos is backed up by Android
- **THEN** the backup succeeds, and all workouts come back after a reinstall

#### Scenario: still works: profile photo
- **WHEN** an Android member with a profile photo installs the app again
- **THEN** the profile photo comes back as before

### Requirement: Photos come back after the app is installed again
The app SHALL put each copied photo back in its place at the first start after Android's restore.

#### Scenario: Real reinstall on Android
- **WHEN** a member with a workout photo, a progress photo and an exercise photo is backed up, removes the app and installs it again
- **THEN** all three show in their places, and the files are not empty

#### Scenario: App closed half-way
- **WHEN** the app is closed while photos are put back
- **THEN** no half picture shows, and the next start brings back the rest

#### Scenario: Full phone at the restore
- **WHEN** there is no room for new files
- **THEN** the photos still come back, because the copies are moved and not copied, and new copies are made at the first start with room

#### Scenario: Exercise photo that waits
- **WHEN** an exercise photo could not be put back yet
- **THEN** the exercise keeps its address, and the next start brings the photo back

#### Scenario: Erased while photos come back
- **WHEN** the member erases the phone during the bring-back
- **THEN** the copies go first, the bring-back stops, and no photo is on the phone

#### Scenario: Copy that is the only picture left
- **WHEN** a photo could not be put back yet, and newer photos need room in the backup folder
- **THEN** its copy is not deleted

#### Scenario: Exercise video after a reinstall
- **WHEN** the exercise had a video
- **THEN** the exercise shows its library drawing or plain mark, not a blank square, and the member can add a video again

#### Scenario: Android phone-to-phone copy
- **WHEN** a member copies apps and data to a new phone with Android 12 or newer
- **THEN** the rules carry workout photos, exercise photos and videos, progress photos and the profile photo in full size

#### Scenario: still works: sign in first after a restore
- **WHEN** a signed-in member installs the app again and Android brings the data back
- **THEN** "Welcome back" asks for the sign-in first, and after it the photos are in their places

### Requirement: The app says what is not here
The app SHALL show a photo that is gone as "not here", with the way to bring it back, and SHALL NOT show an empty picture.

#### Scenario: One photo is gone
- **WHEN** a workout has 2 photos and the file and copy of one are gone
- **THEN** its square says "Not here", and below it "1 photo is not on this phone any more. If you saved a backup file, you can bring it back." with the button "Restore from a backup"

#### Scenario: Member removes the gone photo
- **WHEN** the member taps the "Not here" square and confirms
- **THEN** the square and the line go away

#### Scenario: Photo comes back while the page is open
- **WHEN** a square says "Not here" and a later run brings the photo back
- **THEN** the square shows the photo without a new start

#### Scenario: Tap on a photo that is here by now
- **WHEN** the member taps a "Not here" square, or says yes to its question, and the photo or its copy is on the phone
- **THEN** nothing is removed, and the photo shows

#### Scenario: Only the copy is here
- **WHEN** the file is gone and its copy waits in the backup folder
- **THEN** the photo is not called "not here"

#### Scenario: The folder cannot be read
- **WHEN** the phone cannot list the photo folder
- **THEN** no photo is called "not here"

#### Scenario: iPhone reinstall
- **WHEN** an iPhone member deletes the app, installs it again and signs in
- **THEN** the workouts come back, no blank square shows, and the Photos card says that photos do not come back in this case

#### Scenario: still works: Profile feed
- **WHEN** a workout in the feed has one photo here and one gone
- **THEN** the feed shows the one that is here

### Requirement: The Photos card says what comes back
"Backup and restore" SHALL have a "Photos" card that says, for this kind of phone, what comes back and what does not.

#### Scenario: Android card
- **WHEN** an Android member opens "Backup and restore"
- **THEN** the card shows W1 to W5 with the real number of photos, and W5b when the switch is off

#### Scenario: iPhone card
- **WHEN** an iPhone member opens the page
- **THEN** the card shows W1 and W6, and no switch

#### Scenario: One tap to save everything
- **WHEN** the member taps "Save a file with all my photos"
- **THEN** "Download my data" opens

#### Scenario: Photo lines are true
- **WHEN** the member looks at a workout's photos or at "Progress photos"
- **THEN** the line is the one of W9 for this phone and this choice; "Body" and "Add picture" say that the photo is private, and no page says that it stays on the phone

#### Scenario: still works: account card
- **WHEN** a member looks at the account card, signed in or at the sign-in
- **THEN** it says who can see what is saved, as before, with "Photos are not saved in your account."

### Requirement: Photos end with the member's choice
The app SHALL delete photos and copies on erase, and SHALL leave them on the phone at sign-out and account deletion.

#### Scenario: Sign-out
- **WHEN** a member signs out
- **THEN** photos, copies and the switch stay as they are

#### Scenario: Account deletion
- **WHEN** a member deletes the MettleUp account
- **THEN** the photos stay on the phone, as the workouts do, and MettleUp had none to delete

#### Scenario: Another account on the same phone
- **WHEN** another person tries to sign in on a phone that holds this member's workouts
- **THEN** the sign-in is refused as before, so nobody gets another person's photos

#### Scenario: still works: erase
- **WHEN** a member erases all data
- **THEN** all photo folders and copies are gone from the phone, and the next person starts with an empty folder

### Requirement: Neighbours keep working
The steps that now fit the copies or read the age SHALL NOT change what the member sees there.

#### Scenario: still works: app start
- **WHEN** a member with no photos starts the app
- **THEN** no row changes, and the app opens as before

#### Scenario: still works: restore and undo
- **WHEN** a member restores a file and takes it back
- **THEN** both work as before, and the settings of a file from a phone with an unused switch store no choice

#### Scenario: still works: import and bring-back
- **WHEN** a member imports from Hevy or Strong, or the account brings workouts back
- **THEN** the result and its words are as before

#### Scenario: still works: save a profile
- **WHEN** a member saves the profile or ends the set-up
- **THEN** it is saved at once, also when the copies cannot be made

### Requirement: Notice, help and news tell the truth
The privacy notice in English and Hindi, the data list, the help article and What's new SHALL say the same as the app, in one release.

#### Scenario: Notice and app go live together
- **WHEN** the app release with this change goes live
- **THEN** app.mettleup.fit/privacy shows the lines of D9 in both languages, with that date

#### Scenario: still works: privacy and help pages open
- **WHEN** a visitor opens the privacy page and the help article on the website, or a member opens them from the app
- **THEN** both open, and every link in them works
