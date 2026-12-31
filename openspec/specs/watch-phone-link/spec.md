# watch-phone-link Specification

## Purpose

What the phone and the watch tell each other, and who wins when they differ. The phone owns the workout; the watch shows it and sends back sets, and no set is lost or counted twice when one of them is away, restarted or erased.

## Requirements

### Requirement: One rule book for every watch app
The Wear OS watch app and any later Apple Watch app SHALL follow this spec. Only the carrier may differ: Google's Data Layer on
Android, WatchConnectivity on Apple.

#### Scenario: L0 an Apple Watch app is planned
- **WHEN** a plan for an Apple Watch app is written
- **THEN** it uses the same items, keys, messages and rules as this spec, and names only the carrier's differences

### Requirement: The phone owns the workout (today)
The phone app SHALL be the only place that saves a set. The watch SHALL send what the member did and SHALL show what the
phone names next.

#### Scenario: L1 a set logged on the watch is saved by the phone
- **WHEN** the member taps Done on the watch with the phone in reach
- **THEN** the watch sends the row that the phone named, unchanged, plus the numbers shown
- **AND** the phone ticks that row and names the next one

#### Scenario: L2 the phone gets a set that is already ticked
- **WHEN** the phone receives a Done for a row that is ticked already
- **THEN** it saves nothing, starts no rest and shows no note
- **AND** the numbers and the effort on the phone stay as they are

### Requirement: The items and messages of the link (today)
The phone SHALL send two state items, `/forge/workout` and `/forge/rest`. Only the newest of each counts. Both apps SHALL send one
message for each event. An absent text means empty and an absent switch means off, unless a requirement below says more.

#### Scenario: L20 the workout item
- **WHEN** the phone tells the watch about the workout
- **THEN** `/forge/workout` carries `active`, `title`, `text`, `done` (the row that a tap ticks, in the phone's own text), `set`, `last`,
  `goal`, `accent`, `saved`, `logFlow` and `seq`, and `locked` only in the item "needs MettleUp Plus" (not there = not locked)
- **AND** for a set with boxes also `eOn`, `eWOn`, `eROn`, `eW`, `eR` (-1 = empty), `eUnit`, `eStep`, `eWarm`, `eRpe`, `eRest`, `eWNeed`

#### Scenario: L21 the rest item
- **WHEN** a rest starts, changes or goes on the phone
- **THEN** `/forge/rest` carries `startedAt`, `endsAt` (0 = no rest), `next`, `ended`, `done` and `seq`, and `ringThroughDnd` while a rest runs

#### Scenario: L22 the messages
- **WHEN** the member uses the watch, or starts a workout on the phone
- **THEN** the watch sends `/forge/act/done` (the row unchanged plus `log` with `w`, `r`, `rpe`, `unit`, `at`), `/forge/act/add`,
  `/forge/act/sub` or `/forge/act/skip`
- **AND** the phone sends `/forge/open` with the start time when the open switch is on, and `/forge/nack/done` for a row it cannot read

### Requirement: Every key of the link is in one list
One contract file SHALL list every key and message of the link, who writes it, its type and what its absence means. A new
key SHALL be additive. No key that exists today SHALL change its name, type or meaning. Both sides SHALL ignore a key that
they do not know.

#### Scenario: L3 a key is added without the list
- **WHEN** the phone code writes a key, or the watch code reads a key, that the contract file does not name
- **THEN** a test fails and names the key

#### Scenario: still works: an old watch app with a new phone app (L4)
- **WHEN** a watch app from before this change (0.81.0) gets items from a new phone app
- **THEN** every key it reads is still there with the same name, type and meaning, and the counter still only rises
- **AND** the watch does what it did before, with no second "Workout started" and no lost rest

#### Scenario: still works: an old phone app with a new watch app (L5)
- **WHEN** a new watch app gets items without `link`, `workoutStart`, `openOnWatch` or a workout-level `ringThroughDnd`
- **THEN** it uses today's rules: the higher counter wins, the 10-minute rule joins the two start signals, the open switch
  counts as on, and the rest's own `ringThroughDnd` counts
- **AND** the watch does not ignore the phone, and it does not open twice for one start

### Requirement: The two switches travel as settings
The phone SHALL send `ringThroughDnd` with every workout item, and `openOnWatch` with every workout item once the phone has
read the saved choice. The watch SHALL keep both as settings, apart from any rest. The end of a rest SHALL NOT delete them.
The phone SHALL send the workout item again at once when one of the switches changes while a workout is open. The phone
SHALL NOT send a default before it has read the saved choice.

#### Scenario: L6 a switch changes during a workout
- **WHEN** the member changes "Ring through Do Not Disturb" or "Open MettleUp on my watch" while a workout is open and the
  watch is in reach
- **THEN** the watch has the new value in 2 seconds or less
- **AND** turning the open switch on in the middle of a workout does not open the watch

#### Scenario: L7 the phone app starts cold with a switch set
- **WHEN** the phone app starts and has not yet read the saved choices
- **THEN** it sends no value for the open switch and does not change the saved "Ring through Do Not Disturb"
- **AND** the watch never gets "on" for a member who chose "off"

#### Scenario: L8 the watch is out of reach when a switch changes
- **WHEN** the member changes a switch and the watch is away
- **THEN** the watch keeps its last value and gets the new one with the next item that reaches it

### Requirement: A workout has an identity
Every workout item SHALL carry `workoutStart`, the start time of the workout that it opens, changes or closes. It SHALL be the
same value as in `/forge/open`. The watch SHALL use it only to tell one workout from another. It SHALL NOT compare it with the watch's clock
to decide that a workout is old, when an item names it.

#### Scenario: L9 the clocks of phone and watch differ by 15 minutes
- **WHEN** a workout starts and the watch clock is 15 minutes away from the phone clock
- **THEN** the workout item opens the watch once
- **AND** the start message does not open it a second time

### Requirement: The counter survives a clock change and a reinstall
Every item SHALL carry `seq` and `link`. `link` is a random text that the phone app makes once for each install. `seq` SHALL
be the larger of the phone's clock and the saved counter plus one, and SHALL be saved before the item goes. Both SHALL live
outside the phone's backup.

#### Scenario: L10 the phone clock moves back and the phone app restarts
- **WHEN** the phone's clock is moved back by one day and Android restarts the phone app
- **THEN** the next rest and the next set reach the watch and it follows them

#### Scenario: L11 the phone app is installed again after the clock moved back
- **WHEN** the phone app is removed and installed again on a phone whose clock was moved back
- **THEN** the watch follows the first new item of each kind, because its `link` is new

### Requirement: The watch applies only a newer item
The watch SHALL keep the last `seq` and `link` that it applied, for each of the two items on its own. It SHALL apply an item with
`seq` 0. It SHALL apply a new delivery whose `link` is not empty and differs from the last one, or whose `seq` is higher. It SHALL
apply an item that it reads again from the store only when its `seq` is higher and it has the last `link`, or when no link was
saved yet. It SHALL drop every other item.

#### Scenario: L12 the same item comes twice
- **WHEN** an item with the same `link` and a `seq` that is not higher arrives, or is read again when the watch screen comes up
- **THEN** the watch drops it: no second buzz, no second opening, no older set on the screen

#### Scenario: L13 a stored item from the old install is read again
- **WHEN** the phone's clock was moved back before the reinstall, so the old install's item has the higher `seq`, and the watch
  screen comes up and reads that stored item after it followed the new install
- **THEN** the watch drops that item and stays with the new install

#### Scenario: L23 the watch moves to a new phone
- **WHEN** the member moves his watch to a new phone without a reset, which Wear OS 4 and later allow, or with a reset
- **THEN** the watch follows the first new item of each kind from the new phone, also when that phone's clock is behind
- **AND** a stored item of the old phone does not bring the old workout back

#### Scenario: L14 the watch app is installed in the middle of a workout
- **WHEN** a watch app with no saved link reads the stored items at its first start
- **THEN** it applies them and shows the open workout

### Requirement: One rule says if a watch has our app
The phone SHALL use one rule for the question "does this connected watch have the MettleUp app?": yes, when any of these says
so for a watch that is connected now: the app's capability, its version item, or its log item. The rest countdown, the opening
at a start, "Install on watch" and "Update on watch" SHALL all use this rule. The phone SHALL NOT open a watch that is not
connected. When the phone cannot get an answer, it SHALL keep the last answer.

#### Scenario: L15 an older watch app without a working capability
- **WHEN** a connected watch has MettleUp but its capability does not answer, and its version item or log item is there
- **THEN** the phone treats it as a watch with our app: the rest countdown does not take the quiet path, and the watch is
  asked to open at a start

#### Scenario: L16 a connected watch without our app
- **WHEN** a connected watch has none of the signals
- **THEN** the rest countdown stays on the quiet path, so the watch does not buzz at each rest start
- **AND** the phone does not ask that watch to open

#### Scenario: L17 a watch that is not connected
- **WHEN** a paired watch with the app is out of reach at a start
- **THEN** the phone does not ask it to open, then or later

#### Scenario: L18 the question gets no answer
- **WHEN** the capability question fails and no other signal names a connected watch
- **THEN** the phone keeps the last saved answer and does not switch the rest countdown

### Requirement: The link tells the watch if it is locked (today)
While the watch part is locked (no MettleUp Plus), the phone SHALL send the workout item with `locked` on and no set, and
SHALL send no rest. It SHALL NOT ask the watch to open.

#### Scenario: still works: the locked watch (L19)
- **WHEN** a locked member starts a workout
- **THEN** the watch shows the lock screen when he opens it, does not open by itself, and starts no rest and no workout notice
- **AND** the new keys in the item change nothing on that screen

### Requirement: A set with no numbers travels in the row that exists
When the next set has nothing to save on the phone and has a reps box, the phone SHALL send its row in `done`, with `open` true. When it has no reps box
(a timed or distance set with no numbers), `done` SHALL stay empty. The watch SHALL send an open row back only with `log`. The phone SHALL accept an open row
only with `log`, and SHALL save it only when every number that this set needs is there.

#### Scenario: L24 the item of a set with no numbers
- **WHEN** the next set has no typed number and no number from an earlier workout
- **THEN** the item has `done` with the row and `open` true, and the boxes with `eW` empty and `eR` -1
- **AND** a set with its own numbers goes in `done` with `open` false, as today, and a hold with no time has an empty `done`

#### Scenario: still works: an old watch app with a new phone app (L25)
- **WHEN** a watch app from 4 December 2026 or later (0.81.0, 0.86.0) gets the item of a set with no numbers, and he sets 60 kg and 8 reps
- **THEN** Done lights up and the phone saves the set, without an update of the watch app
- **AND** no "Complete set" button shows for this set, and no "Saved" shows before the phone names another set

#### Scenario: still works: an old phone app with a new watch app (L26)
- **WHEN** the phone app sends an empty `done` for a set with no numbers
- **THEN** Done stays grey, as today, and nothing is sent
- **AND** for a timed or distance set the line says "Log this set on your phone", which is true with every phone app

#### Scenario: still works: a set with nothing to save is refused (L27)
- **WHEN** a Done for an open row reaches the phone without `log`
- **THEN** the phone saves nothing and answers `/forge/nack/done`, and the watch shows "Not saved"

#### Scenario: L28 the workout is sent again while a first-time set shows
- **WHEN** he set 60 kg and 8 reps, and a switch changes on the phone, or the phone app starts again, or its MettleUp Plus lock opens
- **THEN** the new item has the same row in `done`, the boxes keep 60 kg and 8 reps, and Done stays lit
- **AND** when the set is on its way, the new item does not make the watch say "Saved"

#### Scenario: L29 a number is missing in the message
- **WHEN** a watch app from before 0.81.0 sends an open weight and reps set with reps and no weight, and the phone app is closed
- **THEN** the phone does not put it in its list, starts no rest and names no next set, so the watch does not say "Saved"
- **AND** the phone keeps it and shows its note, and the app opens that set with "weight" missing

### Requirement: The newer message always wins
The phone SHALL take a message, give it its number and hand it over as one step, so that a newer content always has the higher number.
#### Scenario: M1 two messages in the same moment
- **WHEN** two parts of the phone app send the next set in the same moment, the second one with newer numbers
- **THEN** the watch shows the newer numbers, and the phone app never waits for itself
#### Scenario: still works: the phone or the watch is away
- **WHEN** a message cannot go (no watch near, Google Play services is updating)
- **THEN** the newest state per kind waits and goes later, as before, and an older state never replaces it; the rest item and the words for a member without MettleUp Plus go the same way

### Requirement: A rest that they ended on the watch stays ended
After they end a rest on the watch, a late message of the phone about the same rest (the same start and an end not later; up to 7.5 seconds more counts as the same end) SHALL NOT show it again. A message with a later end SHALL show it.
#### Scenario: M2 minus 15 and then the end
- **WHEN** they tap "-15" and within a second the bottom line, and the phone's answer to "-15" (the same start, an end not later) comes after that
- **THEN** the watch stays at the next set, with no countdown and no buzz
#### Scenario: M3 the end did not reach the phone and they add time there
- **WHEN** they end a rest on the watch, the message "end" is lost, and they add 15 seconds to that rest on the phone
- **THEN** the watch counts down again to the new end
- **AND** when they then take 15 seconds off on the phone, the watch ends the rest 15 seconds sooner too
#### Scenario: still works: the next rest
- **WHEN** the next set starts a new rest, or they correct the set
- **THEN** the new rest counts down, ends by itself with one buzz, and "-15" and "+15" work as before

### Requirement: A set from the watch stays with the phone until the app has saved it
A set that the phone keeps for its app SHALL stay on the phone's storage until the workout with its tick is saved. The app SHALL save it once, in its own workout, with the numbers, the effort and the time of Done. A set that the app does not save SHALL be let go at once. One set that the app cannot tick because of an error SHALL NOT stop the start of the app or the other sets.
#### Scenario: S1 the phone app ends before it has saved the sets
- **WHEN** he logged 2 sets on the watch with the phone app closed, the phone app starts, takes them over and is ended before its save, and he opens it again
- **THEN** both sets are ticked, each once, with their numbers, effort and time
#### Scenario: S2 the phone app ends right after a Done
- **WHEN** the phone app is open or in the background, a Done comes from the watch or the phone's card, and the app is ended before its save
- **THEN** the next start ticks that set once with the same numbers, also when the Done was 10 minutes to 3 hours old; no rest starts
#### Scenario: S3 two starts quickly after each other
- **WHEN** the app is started, ended and started again within seconds, before or after the save
- **THEN** each set is ticked once, and the phone keeps nothing after the save
#### Scenario: S4 the save fails
- **WHEN** the phone cannot save the workout (storage full)
- **THEN** the set stays with the phone, the app shows its save line as today, and after a later save the phone lets the set go
- **AND** when the phone could not keep the set and he unticks it, no later look of the app ticks it again
#### Scenario: S5 a set that he unticks stays unticked
- **WHEN** a set from the watch is ticked and he unticks it, deletes it, finishes the workout or throws it away, and the app is ended at any moment after that
- **THEN** no later start ticks it again
- **AND** when he taps Done for the unticked set on the watch again, it is saved
#### Scenario: S6 a set of an older workout
- **WHEN** the phone still keeps a set of a workout that is closed, and a new workout is open
- **THEN** the set is let go, nothing is saved into the new workout and nothing opens
#### Scenario: S7 Done again after "Not saved"
- **WHEN** a Done came with the phone app open, that app ended before its save, the watch says "Not saved", and he taps Done again for that set, with the phone app closed or just opening
- **THEN** the phone starts the rest and names the next set as for a first Done, and the set is saved once, with the numbers and the effort of the new Done
#### Scenario: S8 one set cannot be ticked
- **WHEN** the phone keeps 3 sets, and ticking the first one goes wrong in the app
- **THEN** the app starts, the other 2 sets are saved, and the first one stays with the phone and is tried again at each later look
- **AND** the phone lets it go when he ticks it by hand and that is saved, when he deletes the set, or when another workout is open
#### Scenario: still works: a second Done for a set that waits already
- **WHEN** the phone app is closed, the closed phone took the first Done itself, the watch says "Not saved" because the answer did not reach it, and he taps Done again
- **THEN** with the same numbers nothing starts again; with other numbers (corrected within 45 seconds) the set, the next set and "Complete set" in the watch's rest notification get them, and the rest runs on
#### Scenario: still works: sets logged with the phone app closed
- **WHEN** he logs sets on the watch with the phone app closed, corrects one within 45 seconds (a corrected set), or taps Done for the same set again later (a late second Done)
- **THEN** the phone starts the rest and names the next set, and its app saves each set once in the right order, as before
#### Scenario: still works: a Done with the phone app open
- **WHEN** a Done comes with the phone app open: a normal one, one that is read 10 minutes to 3 hours later (the late set), one with a missing weight ("Add reps first"), one whose numbers on the phone changed, or a second one
- **THEN** the phone ticks the set and starts the rest, saves it late with no rest, opens the set with its line, opens the set, or does nothing, as before

### Requirement: The watch redraws the heart line only for a new number
The watch SHALL draw for a heart reading only when the number, its colour or its words change.
#### Scenario: H1 the same number again
- **WHEN** the sensor sends the same number each second, bright or on the app's own dim screen
- **THEN** the screen is not drawn for it, the number stays in its live colour, and "Reading…" comes 10 seconds after the readings stop
#### Scenario: still works: the heart line
- **WHEN** the number changes, the strap slips, the watch is taken off, or readings stop and come back
- **THEN** the new number, the grey number, "Reading…" after 10 seconds and then the number again show as before
#### Scenario: still works: the rest screen and its buzz
- **WHEN** a rest runs and ends on the bright screen (countdown, "Rest over") or on the dim one (dim countdown)
- **THEN** each second shows once, the dim countdown runs, and the watch buzzes once at the end, as before

### Requirement: A question waits for the workout at a second opening
When MettleUp is opened again on a kept watch screen with no workout open, a question SHALL come after 3 seconds, and not at all when a workout opens in that time.
#### Scenario: Q1 a workout is on its way
- **WHEN** a question is still to answer, he opens MettleUp on the watch a second time, and the new workout reaches the watch within 3 seconds
- **THEN** no question shows before the set
- **AND** with no workout the question shows after 3 seconds, and at once when he comes back from the watch's own Allow box or from its settings for a question
#### Scenario: still works: the questions on a new watch
- **WHEN** he opens MettleUp on the watch for the first time, or the phone's link opens it
- **THEN** the first question comes at once, or 15 seconds after the link, each one is asked once, and none stands over a workout

### Requirement: An erase on the phone also clears the watch
When the data on the phone is erased ("Erase all data", "Start over on this phone", or "Delete my account" on that page), the watch SHALL forget the workout, the rest, a set that waits, the start times, the gym's colour and its screen diary, with the diary's copy in the Data Layer. It SHALL keep its permissions, which questions it has asked, which news was read, and whether the newest workout was locked. A watch that is away SHALL do so when it is near the phone again. The phone SHALL not wait for the watch.
#### Scenario: E1 erase with the watch near
- **WHEN** a member erases his data, with MettleUp open or closed on the watch, with or without MettleUp Plus, in the middle of a workout or with none
- **THEN** within 5 seconds the watch holds none of it, no rest buzzes later, and the watch says "Start a workout on your phone" in orange
- **AND** the phone's erase does not wait for the watch, and does not fail with no watch, no Wear OS or on an iPhone
#### Scenario: E2 erase during a rest or the effort question
- **WHEN** a rest runs, or the watch asks "How hard was it?", and he erases his data on the phone
- **THEN** the rest and the question end, the set is not sent, and the old exercise does not come back on the watch, not even for a moment after it was cleared, and not on a new watch that reads the phone's stored items for the first time
#### Scenario: E3 the watch was away for two days
- **WHEN** he erased two days ago and started no workout since, and the watch comes near the phone
- **THEN** the watch forgets its copy, also with MettleUp closed on it
- **AND** the phone's own copy of the watch's screen diary went at the erase, so "Add my watch's screen log" sends nothing of the time before
#### Scenario: E7 the phone could not send for over 6 hours
- **WHEN** Google Play services on the phone could not send at the erase, the app was closed, and he opens MettleUp the next day
- **THEN** the watch is told then, and forgets its copy

### Requirement: A late "forget" never touches what came after the erase
The "forget" SHALL name the phone's last number before the erase. A workout, a rest or a set that began after the erase SHALL stay on the watch, whatever comes first and however late the "forget" is sent. An open workout, its rest and its set that came from another phone, or from another install of MettleUp, SHALL never be touched by the "forget". The same "forget" SHALL count one time.
#### Scenario: E4 a new workout starts before the "forget" arrives
- **WHEN** he erases, starts a new workout with a rest, and the "forget", the workout and the rest reach the watch in any order, with the "forget" sent first, last or again after a failed send, or read again at a later start of the watch app
- **THEN** the new workout, its rest, its set page and a set of it that waits stay as they are, the watch opens one time and the rest buzzes one time; only the diary and a set of an older workout go
#### Scenario: E5 another phone, another person or another install
- **WHEN** the watch now follows another phone with another person's workout open, or MettleUp was installed again and a backup brought the old "forget" along, and that "forget" comes or is still stored
- **THEN** the "forget" wipes nothing of the open workout: its set page, its rest and a set of it that waits stay, whether it began before or after that erase
#### Scenario: E6 an old app on one side
- **WHEN** the watch app is older than this change and the phone is erased, or the phone app is older and the watch app is new
- **THEN** nothing breaks: the old watch app keeps its copy as today and forgets it at its first start after an update, without the workout that is open by then; an old phone app sends no "forget"

### Requirement: The watch asks nothing new after an erase
After an erase the watch SHALL not ask again for heart rate, rest alerts, Alarms & reminders or steps, and a member without MettleUp Plus SHALL be asked nothing.
#### Scenario: E8 a member without MettleUp Plus erases
- **WHEN** his newest workout was locked on the watch, he erases his data, and he opens MettleUp on the watch
- **THEN** he reads "Start a workout on your phone", and no question comes
#### Scenario: still works: a normal workout after an erase
- **WHEN** he sets up MettleUp again on the erased phone and starts a workout
- **THEN** the watch opens it one time, shows his set, takes Done, runs the rest and buzzes once, in the colour of his gym now, and asks no question about permissions again

### Requirement: The erase on the phone works as before
A "forget" that cannot be given to the phone's own watch link SHALL be handled as each other step of the erase. Signing out SHALL not clear the watch: the workouts stay on the phone, and the watch follows the phone.
#### Scenario: still works: the other erase steps
- **WHEN** the step for the watch fails on the phone, or the open workout could not be closed there
- **THEN** it is tried once more, the other steps have run all the same, "Something went wrong." with "Try again" shows as for each other step, and what still stays is done at the next start while the phone is empty
#### Scenario: Signing out on the phone
- **WHEN** a member signs out, or deletes only his account on the backup page, with a workout open or closed
- **THEN** the phone sends the watch no "forget", and an open workout goes on both screens
