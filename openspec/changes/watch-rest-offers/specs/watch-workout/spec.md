## MODIFIED Requirements

### Requirement: A rest ends with a buzz also without permissions
Without any permission the member MUST feel the end of his rest while his phone is near or MettleUp is in front. The heart rate stays away.

#### Scenario: MettleUp in front
- **WHEN** no permission is given, a rest ends, and MettleUp is on the watch's screen, bright or dim
- **THEN** the watch buzzes one time within 2 seconds after the end, and MettleUp has asked the watch to keep the phone's "Rest is over" away

#### Scenario: MettleUp closed, phone near
- **WHEN** no permission is given, a rest ends, and MettleUp is closed on a watch with Wear OS 5 or newer
- **THEN** the watch buzzes when the phone's message about the end comes
- **AND** MettleUp does not ask the watch to keep the phone's "Rest is over" away, so two buzzes are normal here

#### Scenario: MettleUp closed, phone away
- **WHEN** no permission is given, a rest ends, MettleUp is closed on a watch with Wear OS 5 or newer, and the phone is out of reach
- **THEN** the watch buzzes late by itself, up to 5 minutes after the end
- **AND** an alarm that comes later than that is silent

#### Scenario: The alerts question is still left
- **WHEN** a rest starts and the member has not answered the alerts question
- **THEN** MettleUp asks the watch to keep the phone's rest countdown away, so nothing buzzes at the start of a rest

#### Scenario: A member without MettleUp Plus rests
- **WHEN** his workout is locked on the watch (MettleUp Plus is needed), he never allowed alerts for the watch app, and a rest starts on the phone
- **THEN** MettleUp does not ask the watch to keep the phone's countdown away, as before this change, because the question about alerts cannot come to him
- **AND** when a workout opens without the lock and the question is still left, MettleUp asks the watch to keep the countdown away until he answers

#### Scenario: Not now to alerts, a rest starts
- **WHEN** a member said "Not now" to alerts and a rest starts
- **THEN** MettleUp does not ask the watch to keep the phone's rest countdown away, as today

#### Scenario: No heart rate
- **WHEN** heart rate was not asked yet and a rest runs
- **THEN** no number shows, and on the bright screen the small button "Turn on" stands at its place (R-1412); after "Don't allow" nothing marks the place

### Requirement: "Not now" is not for ever
With no workout open, the page "Start a workout on your phone" SHALL show at most one quiet button for a thing that is off on the watch and whose first question is answered. The order SHALL be: rest alerts ("Turn on rest alerts"), heart rate ("Turn on heart rate"), Alarms & reminders ("Get alerts on time"), steps ("Turn on steps"). A tap SHALL open the same question again, or the watch's settings when Android does not ask any more. This button of the calm page SHALL never show in a workout, on another page or beside a first question, and no question SHALL open by itself because of it. After "Not now" on a page that the button opened, the button for heart rate or steps SHALL rest for 30 days; the button for rest alerts SHALL be back at the next opening.
#### Scenario: V1 a member said "Not now" on the first day
- **WHEN** they said "Not now" to rest alerts and heart rate, no workout is open, and MettleUp shows the calm page
- **THEN** "Turn on rest alerts" stands under the two texts, as an outlined button, and nothing else on the page changes its words
- **AND** the same for a thing that they allowed and then switched off in the watch's settings
#### Scenario: V2 the same question again
- **WHEN** they tap "Turn on rest alerts"
- **THEN** the page "Rest alerts" shows with no number ("1 of 3"), and "Allow" opens the watch's own box
- **AND** after Allow the calm page is back without that button, and the next rest shows the watch's own card and buzzes
- **AND** after "Not now", or "no" in the box, the calm page shows the next thing that is off (after rest alerts: heart rate, not "Get alerts on time") or no button; at the next opening "Turn on rest alerts" is there again
#### Scenario: V17 "Not now" to heart rate or steps rests for 30 days
- **WHEN** they tap "Turn on heart rate" or "Turn on steps" on the calm page and then say "Not now"
- **THEN** that button is not there for 30 days, also after a new start, and after 31 days it is there again
- **AND** "Turn on rest alerts" does not rest: a rest with no alert is the biggest loss. Something that was switched on and off again in between is offered at once
#### Scenario: V3 Android does not ask any more
- **WHEN** they refused two times in the watch's own box, or switched it off in the watch's settings, and tap the button
- **THEN** the page has "Open settings" in place of "Allow", and it opens the switch or MettleUp's page in the watch's settings
- **AND** when "Allow" is still there and opens no box, the calm page is back with the same button, and the next tap on it shows the page with "Open settings"
- **AND** back from there with the thing on, the button is gone; with it still off, the button is there again
#### Scenario: V4 nothing to offer
- **WHEN** everything is allowed, or what is off cannot be used (no heart sensor, a watch that cannot count steps), or the member is locked or had a locked workout last
- **THEN** no button shows, and the page is the page of today
#### Scenario: V5 a workout comes
- **WHEN** a workout starts on the phone while the button, the opened question, the watch's box or the watch's settings are on screen
- **THEN** the first set shows at once, a tap in the first half second logs nothing (whatever page of MettleUp stood there before), nothing is saved as answered, and in the workout there is no question and none of these buttons (a rest has its own small button for heart rate or steps that were never answered, R-1412)
- **AND** when the phone opened the watch app, the button comes only after the same 15 seconds as a first question
#### Scenario: V6 the page stays calm
- **WHEN** the button comes on a small or a large watch, bright or dim, also when the watch says only a moment later whether it can count steps
- **THEN** the button does not flash up and go again, the texts do not move, the button is whole and clear of the clock and the round edge, and the dim page takes no tap
#### Scenario: still works: the first questions
- **WHEN** a new member opens MettleUp, answers, closes the box with a swipe, or a workout closes the box
- **THEN** each question comes by itself one time, with the same true number, only with no workout open, the steps question at the next opening, and the phone's card is copied to the watch only while alerts are not allowed
#### Scenario: still works: the calm page with nothing off
- **WHEN** nothing is off
- **THEN** the page looks as before, to the pixel
#### Scenario: still works: the other pages with no workout open
- **WHEN** "Workout saved", "New on your watch", "Phone not connected", "Get MettleUp on your phone" or the lock page shows, and rest alerts are off
- **THEN** that page is the page of today, with no button of this change
