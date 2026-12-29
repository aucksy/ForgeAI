# workout-names-travel

## ADDED Requirements

### Requirement: A finished workout is saved with its name (today)
Every workout that a member finishes in the app SHALL be saved with a name: the name in the Finish sheet, else the routine's name, else the time of the day. So each screen and each copy reads the same name. This is so today and it stays.

#### Scenario: A routine workout today
- **WHEN** a member finishes the routine "Push 1" and changes no name
- **THEN** the saved name is "Push 1", and the finish screen, the History card and the exercise page show "Push 1"

### Requirement: A rename reaches Health Connect
When a member renames a saved workout and Health Connect is on, the app SHALL send that workout again with its new name, but only a workout that started at or after the first run of MettleUp on this phone. When that first run is not known, it sends any workout. It SHALL NOT make a second workout there.

#### Scenario: Rename with Health Connect on
- **WHEN** a member on Android with Health Connect on renames "Push 1" to "Chest day"
- **THEN** the same workout there has the name "Chest day"

#### Scenario: A workout from the old ForgeAI app
- **WHEN** the member brought their ForgeAI history over and renames a workout from before MettleUp's first run on this phone
- **THEN** the new name shows in MettleUp, nothing is sent, and Health Connect has no second copy

#### Scenario: A workout from an import
- **WHEN** the member renames a workout from a Hevy or Strong import that started before MettleUp's first run on this phone
- **THEN** the new name shows in MettleUp, nothing is sent, and Health Connect keeps the old name

#### Scenario: Health Connect refuses or is not ready
- **WHEN** Health Connect does not take the workout at that moment
- **THEN** the rename stays saved on the phone, and the workout waits on the list that is sent at the next app start

#### Scenario: Health Connect off, or an iPhone
- **WHEN** Health Connect is off, or the phone is an iPhone
- **THEN** the rename works as today and nothing is sent

#### Scenario: An empty name
- **WHEN** the member saves an empty name
- **THEN** the old name stays and nothing is sent

### Requirement: Neighbours of names stay as they are
The change SHALL NOT alter the names of routines, folders, shared files or imports.

#### Scenario: still works: the History tab of an exercise, the trainer's copy and Send past workouts
- **WHEN** a workout has a saved name, or the member taps "Send past workouts"
- **THEN** the History tab and the trainer's copy show the saved name, and only workouts since MettleUp's first run are sent without a further yes
