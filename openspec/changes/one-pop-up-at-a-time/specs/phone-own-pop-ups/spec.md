## ADDED Requirements

### Requirement: The free month's pop-up opens when nothing else needs the member
The app SHALL open the free month's pop-up only on a main tab, with no workout open, no question open and none of the app's own pop-ups up (phone update, watch update, gym icon, verify membership, gym welcome), after 4 seconds in a row like that. It SHALL count as seen only when it opens. A sheet that the member opened on the tab does not hold it, and a phone update that is found later may open on top of it.

#### Scenario: P1 an app update waits on the same day
- **WHEN** an Android member on day 26 of the free month opens the app and "A new MettleUp is here" is up
- **THEN** only the update is on the screen
- **AND** after "Later", "Your free month has 5 days left" opens once

#### Scenario: P2 they come from a gym's QR
- **WHEN** a member on day 26 opens the app with a gym's QR or link
- **THEN** the join page has nothing over it
- **AND** the free month's pop-up opens when they are back on a main tab

#### Scenario: P3 they finish a workout
- **WHEN** a member on day 26 finishes a workout
- **THEN** the summary has nothing over it
- **AND** the free month's pop-up opens after they leave the summary

#### Scenario: P4 the app closes while the pop-up waits
- **WHEN** the free month's pop-up still waits and the member closes the app
- **THEN** it opens the next time they are on a main tab with none of these pop-ups up

#### Scenario: P5 the day changes while it waits
- **WHEN** the pop-up waits past midnight
- **THEN** it says the days that are left on the new day, or that the month has ended

#### Scenario: still works: shown once
- **WHEN** the member has seen the pop-up and opens the app again on the same day
- **THEN** it does not open again

#### Scenario: still works: "See your plan", which opens the plan page
- **WHEN** the member taps "See your plan" on the pop-up
- **THEN** the plan page opens as before

#### Scenario: still works: a gym member, a new member, an iPhone, no internet
- **WHEN** the member's gym plan is linked, or the free month has more than 5 days left, or the phone is an iPhone
- **THEN** no free month's pop-up opens
- **AND** without internet the pop-up opens as with internet

#### Scenario: still works: the app update comes first
- **WHEN** an app update waits and no free month's notice is due
- **THEN** the app update opens as before, and the orange update line and "New in this version" stay as they are

#### Scenario: still works: the watch update
- **WHEN** a watch update waits and nothing else is up
- **THEN** its pop-up opens as before, after the phone update

### Requirement: The gym icon offer stays out of a workout
The app SHALL offer the gym's icon, and ask Android's notification question that follows it, only on a main tab with no workout open.

#### Scenario: G1 the offer is due during a workout or on its summary
- **WHEN** the offer is due (the first workout was finished on the watch, or the app comes back to the front on the summary) and a workout or its summary is open
- **THEN** the offer does not open there
- **AND** it opens once on a main tab after that

#### Scenario: still works: the first workout on the phone
- **WHEN** a gym member finishes their first workout on the phone and leaves the summary
- **THEN** the offer opens as before, once for this gym

#### Scenario: still works: straight after a join
- **WHEN** a member joins a gym and has no finished workout since
- **THEN** no icon offer opens

#### Scenario: still works: the gym logo from Settings
- **WHEN** a member taps "Gym logo on my home screen" in Settings
- **THEN** the icon is added as before, at once
