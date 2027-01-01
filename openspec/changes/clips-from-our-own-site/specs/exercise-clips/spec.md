# exercise-clips

## ADDED Requirements

### Requirement: A clip comes from our own site and is kept on the phone
The app SHALL download the still picture and the film of an exercise from `https://clips.mettleup.fit/` the first time they are needed or ahead of that, SHALL keep them, and SHALL play them with no internet after that.

#### Scenario: First visit with internet
- **WHEN** a member opens an exercise that has a clip, and the phone has internet
- **THEN** the still picture shows first, and the film starts by itself when it is complete, with no sound and no buttons

#### Scenario: Later visit with no internet
- **WHEN** the member opens the same exercise in flight mode
- **THEN** the film plays

#### Scenario: First visit with no internet
- **WHEN** the member opens an exercise with a clip for the first time and has no internet
- **THEN** the start and end drawings show as today, or, where the app has none, only the steps; no error text and no empty frame that stays

#### Scenario: A download is cut off
- **WHEN** the internet stops while a film loads
- **THEN** the still picture stays, no half film plays, and the next visit after 5 minutes tries again

#### Scenario: The film cannot play on this phone
- **WHEN** the video part reports an error
- **THEN** the still picture stays, the error is logged, and the damaged file is removed and loaded one time more after 5 minutes

#### Scenario: Internet that does not answer
- **WHEN** the phone has Wi-Fi but no answer comes within 2 seconds
- **THEN** the start and end drawings show, and the clip takes their place when it is complete

#### Scenario: No answer and no drawing
- **WHEN** no answer comes within 2 seconds and the app has no drawing of the exercise
- **THEN** the calm empty frame stays until the still picture is there or the download has failed, for 10 seconds at most; after that the steps move up one time, and the still picture shows when it is there

#### Scenario: A film and no drawing
- **WHEN** an exercise has a film and the app has no drawing of it
- **THEN** the "How to" card has "Tap to watch the movement" and never says "No picture yet"

#### Scenario: The iPhone made room
- **WHEN** a full iPhone has deleted the films, and the member opens an exercise with internet
- **THEN** the film loads again

#### Scenario: Film or drawings, never both
- **WHEN** an exercise has a clip
- **THEN** the page and the sheet show the clip and not the drawings; when the clip is taken away, they show the drawings

### Requirement: The films of a workout load before they are needed
The app SHALL load the still pictures and films of the open workout ahead, and on Wi-Fi those of the "Next" workout, one download at a time, and SHALL never load other films without a tap. States that do not apply: signed out, unverified, paused, no gym (films are the same for everybody and need no account).

#### Scenario: A workout opens
- **WHEN** a member opens a workout with 8 exercises and has internet
- **THEN** the phone loads first the 8 still pictures and then the 8 films, and each exercise shows its film at once when the member opens it

#### Scenario: The internet goes away in the gym
- **WHEN** the films of the workout are on the phone and the internet stops
- **THEN** each of them plays

#### Scenario: An exercise is added or swapped
- **WHEN** the member adds or swaps an exercise in the open workout
- **THEN** its film loads too, with no tap

#### Scenario: The next workout on Wi-Fi
- **WHEN** a member who has a routine looks at the Workout tab on Wi-Fi
- **THEN** the films of the "Next" workout load, also when the body-part card stands in the place of the "Next" card

#### Scenario: A member with no routine
- **WHEN** a member with no routine looks at the Workout tab on Wi-Fi
- **THEN** nothing loads ahead; the films load when an exercise is added to the open workout

#### Scenario: The next workout on mobile data
- **WHEN** the phone uses mobile data or a metered hotspot and no workout is open
- **THEN** nothing loads ahead

#### Scenario: A weak line
- **WHEN** a download ahead gets no answer
- **THEN** the phone goes on with the next file after 60 seconds and tries this one again at the end, stops after 10 files in a row with no answer, and shows no text

#### Scenario: One bad file
- **WHEN** one film of the workout is not on the site or has a wrong size
- **THEN** the other films load with no wait, and the bad one is not downloaded ahead again until the app starts again

#### Scenario: The member opens an exercise while others load
- **WHEN** films load ahead and the member opens an exercise whose film is not on the phone
- **THEN** that film starts to load at once, also when its download ahead has just failed

#### Scenario: A second time
- **WHEN** the same workout opens again
- **THEN** nothing is downloaded, but the list at most one time in 24 hours

#### Scenario: A past workout is changed
- **WHEN** the member opens a finished workout to change it
- **THEN** nothing loads ahead

#### Scenario: Reduce motion and loading ahead
- **WHEN** "Remove animations" or "Reduce Motion" is on and a workout opens
- **THEN** only the still pictures load ahead

#### Scenario: The app is closed in the middle
- **WHEN** the app is closed while films load ahead
- **THEN** no half film stays in use, and the rest loads when the workout opens again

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

#### Scenario: The old film was wrong
- **WHEN** the new list says that the older numbers of a clip may not play any more, and the new film is not on the phone
- **THEN** the old film does not play and its file goes; the still picture or the drawings show until the new film is complete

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
- **THEN** the clip goes off the list the same day, and each phone stops to show it at its first use with internet after 24 hours; a phone with no internet keeps it until it is online again

### Requirement: Words and film say the same
The how-to steps SHALL say what the film shows, and SHALL be in the same app version as the films.

#### Scenario: The new steps
- **WHEN** a member reads the steps of one of the 114 exercises with new words
- **THEN** each of the 156 steps is exactly the text of `data/new-steps.json`, at most 110 letters long

#### Scenario: A stand-in picture says the same
- **WHEN** the film of Cross-Body Cable Extension or Bent-Over Cable Rear Delt Raise cannot be had
- **THEN** the start and end pictures show the same set-up as the film and the steps

### Requirement: The films have a second copy
All films SHALL stand outside the laptop before the app work starts.

#### Scenario: The laptop is lost
- **WHEN** the laptop is gone
- **THEN** all 402 films and still pictures can be loaded from the GitHub release, with the same checksums as in the list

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

#### Scenario: still works: workout logging with a slow or no line
- **WHEN** a member ticks sets, and the rest timer runs, while films load ahead or cannot load
- **THEN** ticking, the rest sound and the save work as today

#### Scenario: still works: the "Next" card
- **WHEN** the Workout tab opens with slow internet
- **THEN** the "Next" card shows as fast as today; it never waits for a film

#### Scenario: still works: safe steps of all exercises
- **WHEN** the new steps are in the app
- **THEN** each safety rule for the steps holds for all 402 exercises
