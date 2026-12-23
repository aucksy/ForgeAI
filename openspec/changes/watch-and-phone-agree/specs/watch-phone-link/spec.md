## ADDED Requirements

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
