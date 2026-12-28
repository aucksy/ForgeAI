# exercise-clips

## ADDED Requirements

### Requirement: A clip comes from our own site and is kept on the phone
The app SHALL download the still picture and the film of an exercise from `https://clips.mettleup.fit/` the first time they are needed, SHALL keep them, and SHALL play them with no internet after that.

#### Scenario: First visit with internet
- **WHEN** a member opens an exercise that has a clip, and the phone has internet
- **THEN** the still picture shows first, and the film starts by itself when it is complete, with no sound and no buttons

#### Scenario: Later visit with no internet
- **WHEN** the member opens the same exercise in flight mode
- **THEN** the film plays

#### Scenario: First visit with no internet
- **WHEN** the member opens an exercise with a clip for the first time and has no internet
- **THEN** the start and end drawings show as today, with no error text and no empty frame

#### Scenario: A download is cut off
- **WHEN** the internet stops while a film loads
- **THEN** the still picture stays, no half film plays, and the next visit after 5 minutes tries again

#### Scenario: The film cannot play on this phone
- **WHEN** the video part reports an error
- **THEN** the still picture stays, the error is logged, and the damaged file is removed and loaded one time more after 5 minutes

#### Scenario: Internet that does not answer
- **WHEN** the phone has Wi-Fi but no answer comes within 2 seconds
- **THEN** the start and end drawings show, and the clip takes their place when it is complete

#### Scenario: Film or drawings, never both
- **WHEN** an exercise has a clip
- **THEN** the page and the sheet show the clip and not the drawings; when the clip is taken away, they show the drawings

### Requirement: The film follows the body figure
The film and its still picture SHALL show the person of the member's "Body figure" setting, the same as the muscle picture. The app SHALL NOT ask a new question for it, and SHALL download only the film of that person.

#### Scenario: Female is picked
- **WHEN** "Body figure" is Female and the member opens an exercise that has a man's and a woman's film
- **THEN** the woman's still picture and film show, and the man's film is not downloaded

#### Scenario: No pick yet
- **WHEN** the member never changed "Body figure"
- **THEN** the man's film shows, as the muscle picture shows the man

#### Scenario: Only one film exists
- **WHEN** "Body figure" is Female and the list has only the man's film of this exercise
- **THEN** the man's film shows

#### Scenario: The setting changes with no internet
- **WHEN** the member changes "Body figure", the phone has no internet, and only the other person's film is on the phone
- **THEN** that kept film plays, and the picked person's film comes at the next visit with internet

#### Scenario: Erase this phone
- **WHEN** a member erases the phone and the next member sets it up
- **THEN** the film shows the man until that member picks another figure

### Requirement: New clips appear with no app update
The app SHALL read the list of clips from the site at most one time in 24 hours and SHALL use the last good list when the read fails.

#### Scenario: A clip is added on the site
- **WHEN** a clip is added to the list, and a member opens the exercise more than 24 hours after the last read of the list
- **THEN** the clip shows, with the same app version

#### Scenario: A clip is taken away
- **WHEN** a key leaves the list and the phone has read the new list
- **THEN** the exercise page is as without a clip, and the files are removed

#### Scenario: A newer version
- **WHEN** the number of a clip goes from 1 to 2
- **THEN** the old film plays until the new one is complete, and then the old files are removed

#### Scenario: One bad row
- **WHEN** one row of the list has no valid number or size
- **THEN** only that exercise is as without a clip, also after a restart with no internet; no page stops working

#### Scenario: A phone with an older list
- **WHEN** the site has number 2 of a clip and a phone still asks for number 1
- **THEN** number 1 loads and plays

#### Scenario: The app is newer than the kept list
- **WHEN** an app update brings a list with a higher `rev` than the kept one
- **THEN** the list of the app counts

#### Scenario: A broken list
- **WHEN** the site answers with an error, with no valid list, or with fewer than half of the clips of the app's own list
- **THEN** the app keeps its last good list

### Requirement: A clip never disturbs the member
A clip SHALL never stop the sound of another app, keep the screen on, or show in the notification area.

#### Scenario: Music goes on
- **WHEN** music plays and a clip starts
- **THEN** the music goes on at the same loudness

#### Scenario: The rest ends while a clip plays
- **WHEN** the how-to sheet is open in a workout and the rest ends
- **THEN** the rest sound and the buzz come as today

#### Scenario: Silent iPhone
- **WHEN** the silent switch is on, a clip has played, and the rest ends
- **THEN** there is no sound, as today; the buzz comes

#### Scenario: The how-to sheet over the exercise page
- **WHEN** the sheet is open on top of the page
- **THEN** only the film in the sheet plays

#### Scenario: Reduce motion
- **WHEN** "Remove animations" or "Reduce Motion" is on
- **THEN** only the still picture shows, and the film is not downloaded

### Requirement: The clips use a limited part of the phone
The clips folder SHALL hold at most 200 MB, SHALL drop the clips that were opened longest ago first, and SHALL never be in a backup of the member.

#### Scenario: The folder is full
- **WHEN** a new clip would make the folder bigger than 200 MB
- **THEN** the clips opened longest ago go first, and never one of the open workout

#### Scenario: iPhone backup
- **WHEN** an iPhone makes its iCloud backup
- **THEN** the clips are not in it

### Requirement: A clip teaches the right movement
Each clip SHALL pass a review of its movement by somebody who did not draw it, before a member can see it. The review looks at set-up, start, path, end, joints, safety for a beginner, physics, muscles and view.

#### Scenario: clip that passed
- **WHEN** a clip file has a row "OK" in the review list, with the same checksum as the file
- **THEN** it may go on the list of the site

#### Scenario: clip without a review
- **WHEN** a clip has no row, a row "FIX" or "DANGER", or the file changed after its review
- **THEN** the tool of the site refuses it, and the member sees the still pictures as today

#### Scenario: a fault is found later
- **WHEN** a member, a trainer or we find a wrong movement in a clip that is live
- **THEN** the clip goes off the list the same day, and each phone stops to show it after 24 hours at the latest that it is used

### Requirement: What was there before still works
The member's own media, the drawings and the old app versions SHALL work as before.

#### Scenario: still works: own photo or video
- **WHEN** the member has added a photo or video of the exercise
- **THEN** that one shows, and our clip is not downloaded

#### Scenario: still works: exercise without a clip
- **WHEN** an exercise has no clip
- **THEN** its page is the same as today

#### Scenario: still works: erase this phone
- **WHEN** the member erases the workouts on the phone
- **THEN** everything of the member goes as today, also the note of which clips were opened and when; the clips may stay, because they are the same for everybody

#### Scenario: still works: old app version
- **WHEN** a member has an app of before this change
- **THEN** its two old clips still load from the old place
