# app-start (delta: f443-photo-start-check)

## Purpose

The member app opens its database once at start-up and every read finds that open link.

User states: new, returning,
signed out, verified or not, with or without a gym all start the same way (the scenarios below hold for each). App
killed and opened again is the quick-restart scenario. Offline and slow network do not apply: the phone's own
database needs no network. Second phone does not apply: each phone has its own database.

## ADDED Requirements

### Requirement: The app opens its database and checks it before it shows (today)

At start-up the app SHALL open its own database link, run every upgrade step, read once before the app is shown, and
open the link again once if that read finds it stale (R-1051). Then background start-up jobs run: the profile photo
check (R-917), the account load and the restore question check.

#### Scenario: a normal start
- **WHEN** a member opens the app (new, returning, signed out, with or without a gym)
- **THEN** the database opens, the app shows, and the background start-up jobs run

### Requirement: A database read never misses a live link on Android

On Android, looking up a live shared object (a database link, a statement, a file) SHALL read the library's list of
live objects under the same lock that adds and removes them, so a read that runs while other reads start never
reports a live link as released or invalid.

#### Scenario: many reads at once right after a quick restart
- **WHEN** the app is force-stopped and opened again, and the profile photo check, the account load and the restore check read the database in the same moment
- **THEN** each read finds the open link, and no "start check failed", "already released" or "doesn't contain valid id" error is logged

#### Scenario: the installed library is patched
- **WHEN** `npm ci` runs (in any cloud build)
- **THEN** the Android library file has no read of its live-object list outside a lock, and the install prints that the patch is applied

#### Scenario: the checker finds the unlocked reads (negative)
- **WHEN** the lock checker reads the stock expo-modules-core 56.0.27 file
- **THEN** it reports exactly the 3 unlocked reads, so a pass on the installed file means it is patched

#### Scenario: an upgraded library is not patched blindly (negative)
- **WHEN** the library file no longer holds the exact old block or the fixed block
- **THEN** the install fails and says the library changed, so a person checks whether the patch is still needed

#### Scenario: still works: database reads and writes at start-up and in a workout
- **WHEN** the member logs a workout, edits it and opens History after the patch
- **THEN** every read and write works as before (the vitest database tests and the robot's phone parts pass)

#### Scenario: still works: file and picker objects, audio, video and the photo shrink
- **WHEN** the app reads photo files, picks or shrinks a picture, plays the feedback voice or an exercise demo video
- **THEN** they work as before (the robot's phone parts with photos and demos pass)

#### Scenario: still works: the profile photo at start (add, change, remove, reinstall, fresh install with no photo)
- **WHEN** a member has no photo (a fresh install), adds one, changes it, removes it, or reinstalls with a backup copy
- **THEN** the start-up check does what R-917 says: nothing with no photo, makes a copy for a new photo, deletes the copy after a remove, and brings the photo back after a reinstall

#### Scenario: still works: the expo-task-manager patch and every install
- **WHEN** `npm ci` runs
- **THEN** the gym message task patch is still applied, and the install passes

#### Scenario: iPhone is unchanged
- **WHEN** the iPhone build runs `npm ci`
- **THEN** only the Android file is patched, and the iPhone app works as before
