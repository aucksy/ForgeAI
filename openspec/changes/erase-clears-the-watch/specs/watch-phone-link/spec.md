## ADDED Requirements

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
