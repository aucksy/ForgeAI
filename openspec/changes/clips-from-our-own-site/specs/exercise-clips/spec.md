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
- **THEN** the still picture stays and the error is logged

### Requirement: New clips appear with no app update
The app SHALL read the list of clips from the site at most one time in 24 hours and SHALL use the last good list when the read fails.

#### Scenario: A clip is added on the site
- **WHEN** a clip is added to the list, and a member opens the exercise on the next day
- **THEN** the clip shows, with the same app version

#### Scenario: A clip is taken away
- **WHEN** a key leaves the list and the phone has read the new list
- **THEN** the exercise page is as without a clip, and the files are removed

#### Scenario: A newer version
- **WHEN** the number of a clip goes from 1 to 2
- **THEN** the old film plays until the new one is complete, and then the old files are removed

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

#### Scenario: Reduce motion
- **WHEN** "Remove animations" or "Reduce Motion" is on
- **THEN** only the still picture shows, and the film is not downloaded

### Requirement: Clips load before they are needed, only on Wi-Fi
The app SHALL load the clips of the open workout one after the other when the phone is on Wi-Fi, and SHALL never do so on mobile data.

#### Scenario: Workout on Wi-Fi
- **WHEN** a member starts a workout with 6 exercises that have clips, on Wi-Fi
- **THEN** all 6 clips are on the phone soon after, and each opens at once

#### Scenario: Workout on the hotspot of another phone
- **WHEN** the phone is on Wi-Fi that the system marks as costing money
- **THEN** it behaves as on mobile data

#### Scenario: Workout on mobile data
- **WHEN** the same workout starts on mobile data
- **THEN** nothing loads until the member opens an exercise

### Requirement: The clips use a limited part of the phone
The clips folder SHALL hold at most 200 MB, SHALL drop the clips that were opened longest ago first, and SHALL never be in a backup of the member.

#### Scenario: The folder is full
- **WHEN** a new clip would make the folder bigger than 200 MB
- **THEN** the clips opened longest ago go first, and never one of the open workout

#### Scenario: iPhone backup
- **WHEN** an iPhone makes its iCloud backup
- **THEN** the clips are not in it

### Requirement: What was there before still works
The member's own media, the drawings and the old app versions SHALL work as before.

#### Scenario: Own photo or video
- **WHEN** the member has added a photo or video of the exercise
- **THEN** that one shows, and our clip is not downloaded

#### Scenario: Exercise without a clip
- **WHEN** an exercise has no clip
- **THEN** its page is the same as today

#### Scenario: Erase this phone
- **WHEN** the member erases the workouts on the phone
- **THEN** everything of the member goes as today; the clips may stay, because they are the same for everybody

#### Scenario: Old app version
- **WHEN** a member has an app of before this change
- **THEN** its two old clips still load from the old place
