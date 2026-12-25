# alerts-heard

## ADDED Requirements

### Requirement: Kinds of alerts on Android (today)
Android has a switch for each kind of alert. MettleUp makes the kinds "Messages from your gym" (high), "Gym reminders" (normal), "Workout reminders" (normal), and the kinds of the rest alert. An iPhone has one switch for the whole app.

#### Scenario: all notifications off
- **WHEN** a member switched all MettleUp notifications off and opens Reminders
- **THEN** the line "Notifications are off for MettleUp" shows under each gym switch that is on

### Requirement: A gym message rings on a phone that takes the sound

#### Scenario: an OPPO phone took the sound
- **WHEN** an OPPO, OnePlus or realme phone lowered the kind to normal, took its sound and marked it as set by the member, and a gym message arrives with the app closed
- **THEN** the app plays the phone's notification sound one time

#### Scenario: the member chose no sound
- **WHEN** the member picked "None" as the sound of this kind in the settings of a phone that is not an OPPO, a OnePlus or a realme, with the banner on or off
- **THEN** the app plays nothing

#### Scenario: "None" on an OPPO, OnePlus or realme phone
- **WHEN** the member picked "None" as the sound of this kind in the settings of such a phone, and a gym message arrives
- **THEN** the app still plays the sound when the phone also lowered the kind, because the phone gives the same answer when it took the sound itself; when the kind was not lowered the app plays nothing; and in both cases the Reminders page says under "Messages from my gym": "MettleUp can play the sound for these messages itself, even if you choose "None" in your phone's settings. To stop the sound and the pop-ups, turn off "Messages from my gym"."

#### Scenario: the app's own switch stops the sound
- **WHEN** the member turns "Messages from my gym" off in MettleUp, on any Android phone, and the gym sends a message
- **THEN** no pop-up comes and no sound plays

#### Scenario: a gym message in the same moment as the end of a rest
- **WHEN** the app itself plays "Rest is over" on an OPPO phone, and a gym message arrives before that sound ended
- **THEN** "Rest is over" plays to its end, and the gym message shows with no sound

#### Scenario: the phone is on silent, on vibrate, or in Do Not Disturb
- **WHEN** a gym message arrives in one of these modes
- **THEN** the app plays nothing

### Requirement: The app says which alert the phone blocks

#### Scenario: one kind is off
- **WHEN** an Android member switched only "Messages from your gym" off in the phone's settings and opens Reminders
- **THEN** the line "Messages from your gym are off in your phone's settings", with "Tap to turn them on.", shows under this switch, and a tap opens the setting of this kind

#### Scenario: only the workout reminders are off
- **WHEN** an Android member switched only "Workout reminders" off in the phone's settings, and the reminders are on in MettleUp
- **THEN** the caption says "This switch is on, but your phone blocks workout reminders, so you will not get any.", the line "Workout reminders are off in your phone's settings" stands under it, and the button "Turn on notifications" does not show

#### Scenario: back from the phone's settings
- **WHEN** the member turned the kind on and comes back to the app
- **THEN** the line is gone with no other tap

#### Scenario: the phone took the sound of the workout reminder
- **WHEN** the kind "Workout reminders" has no sound and no buzz, and the reminders are on
- **THEN** the line "Workout reminders make no sound on this phone", with "Tap to turn the sound on.", shows

#### Scenario: a kind with buzz only
- **WHEN** the member keeps the buzz and takes the sound away
- **THEN** no line shows

#### Scenario: the member's own switch is off
- **WHEN** "Reminders from my gym" is off in MettleUp and the kind is off in the phone too
- **THEN** no line shows

#### Scenario: no new question
- **WHEN** one kind is off and the member opens the app
- **THEN** the app asks no permission question and shows no pop-up about it

#### Scenario: Settings on a phone that blocks notifications
- **WHEN** workout reminders are on and the phone blocks them
- **THEN** the Reminders row in Settings says "Reminders on, but your phone blocks them"

#### Scenario: only the rest alert is off
- **WHEN** an Android member switched only a rest alert off in the phone's settings and starts a rest
- **THEN** the workout shows "One rest alert is off in your phone's settings." with "Turn on", one time in this workout, and a tap opens the phone's page of this alert

#### Scenario: still works: all notifications are off in a workout
- **WHEN** a member with all notifications of MettleUp off starts a rest
- **THEN** the workout shows the "Alerts off" line as before, and "Turn on" opens the notification page of the app

#### Scenario: iPhone lines do not change
- **WHEN** an iPhone member opens Reminders or Settings
- **THEN** the lines are as before, and no line about one kind of alert shows

### Requirement: No loud sound on a silent phone

#### Scenario: a record on a silent Android phone
- **WHEN** the phone is on silent or on vibrate and the member ticks a set that is a record
- **THEN** the record shows on the screen and no sound plays

#### Scenario: a record with the ringer on
- **WHEN** the ringer is on, "Workout sounds" is on, and the phone's own alert rang for a rest earlier in this workout
- **THEN** the record sound plays, as before

#### Scenario: the end of a plank on a silent phone
- **WHEN** a plank countdown ends with the app open and the phone on silent
- **THEN** the phone buzzes and no sound plays

#### Scenario: the end of a plank with the ringer on
- **WHEN** a plank countdown ends with the app open and the ringer on, after a rest in the same workout
- **THEN** the phone buzzes and the bell sounds, as before

### Requirement: Undo stays long enough

#### Scenario: a set removed in a workout
- **WHEN** a member removes a set and waits 5 seconds
- **THEN** "Set removed" with "Undo" is still there, and a tap brings the set back

#### Scenario: the time is over
- **WHEN** nobody touches the bar for 8 seconds
- **THEN** the bar is gone and the set stays removed

#### Scenario: two sets removed one after the other
- **WHEN** a member removes a second set 3 seconds after the first
- **THEN** the bar starts its 6 seconds again, and Undo brings the second set back

#### Scenario: a screen reader is on
- **WHEN** a screen reader is on and something is removed
- **THEN** the bar is read out one time and stays 20 seconds, on Android and on iPhone

### Requirement: The neighbours of the alerts stay the same

#### Scenario: still works: "Rest is over" rings once
- **WHEN** a rest ends with the screen off, on Android and on iPhone
- **THEN** one alert with one sound comes, as before

#### Scenario: still works: a gym message during a rest
- **WHEN** a gym message arrives in the middle of a rest with the screen off
- **THEN** the message comes as it does with no rest, and "Rest is over" rings one time at the end of the rest

#### Scenario: still works: all notifications off on the Reminders page
- **WHEN** all MettleUp notifications are off and workout reminders are on
- **THEN** the caption "Notifications are off for MettleUp, so no reminder can arrive." and the button "Turn on notifications" show, and no line about one kind of alert

#### Scenario: still works: the rest bell and the sound choice
- **WHEN** a rest ends with the app open and the ringer on, and when the member taps a sound in Settings
- **THEN** the chosen sound plays, as before

#### Scenario: still works: every other Undo bar
- **WHEN** a member deletes a routine, a measurement or a photo, or copies sets
- **THEN** the Undo bar stays at least 6 seconds, stands still under a finger, and works

#### Scenario: still works: the other lines of Settings
- **WHEN** reminders are on and the phone allows them, or reminders are off
- **THEN** the row says "Reminders on, 6:00 pm" or "Reminders off"

#### Scenario: still works: the ask for alerts on time
- **WHEN** notifications are on and "Alarms & reminders" is off
- **THEN** the app asks as before, at most each 7 days
