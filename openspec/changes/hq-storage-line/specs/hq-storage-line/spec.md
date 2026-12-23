# hq-storage-line (delta: hq-storage-line)

## ADDED Requirements

### Requirement: HQ shows the storage on the System page (today)
HQ SHALL show how many MB are used when Aakash opens the System page.

#### Scenario: the page of today
- WHEN he opens System
- THEN he sees "{used} MB of the free {limit} MB"

### Requirement: Aakash knows early how full our storage is
HQ SHALL check every hour, and SHALL show a line and send an email at 60%, at 80% and when the check does not work.

#### Scenario: all fine
- WHEN the storage is under 60%
- THEN there is no line and no email

#### Scenario: 60 percent
- WHEN it passes 60%
- THEN the 60% line shows and "HQ has a new line for you" is sent once

#### Scenario: two days later
- WHEN 48 hours passed at 60%
- THEN the notice closes with its own words and the line in HQ stays

#### Scenario: 80 percent after 60 percent
- WHEN it passes 80%
- THEN the line changes, "HQ has an urgent line for you" is sent, and the first notice closes

#### Scenario: a second alarm later
- WHEN a notice was closed, and weeks later the level goes up again
- THEN a new notice and a new email come

#### Scenario: up and down around 60 percent
- WHEN the storage goes 60, 59, 60
- THEN it is one alarm

#### Scenario: down from 80 percent
- WHEN the storage goes 60, 80, 70 inside 48 hours
- THEN the urgent notice closes, the 60% line shows, and no "new line" email comes
- AND a real rise later sends one

#### Scenario: 60 to 80 percent with HQ open
- WHEN the line changes from 60% to 80%
- THEN HQ gives its sound and pop-up

#### Scenario: pictures and storage at different times
- WHEN the storage passed 60% three days ago and the pictures pass 60% now
- THEN a notice comes for the pictures

#### Scenario: a first deploy
- WHEN HQ has no record yet
- THEN it checks in the next minute, and no line and no email come

#### Scenario: the check stops working
- WHEN no check worked for 150 minutes, or none worked since the first try 150 minutes ago
- THEN the line says since when, and the urgent notice is sent

#### Scenario: HQ cannot read its own record
- WHEN HQ cannot read its last storage check
- THEN "Needs you" shows "HQ could not read its last storage check. Ask Claude to look at it now." and the urgent notice is sent

#### Scenario: a full storage
- WHEN the last level was 80 and the check fails now
- THEN the 80% line stays, with the time of the last check

#### Scenario: the check works again
- WHEN a check works and the level is under 60
- THEN the lines go and the notice closes

#### Scenario: a stranger
- WHEN anybody opens the status address or the public issue
- THEN there is no number and no reason

#### Scenario: true words
- WHEN a notice opens or closes
- THEN it never says "not affected" or "Everything answers again"

### Requirement: Connected journeys stay the same

#### Scenario: still works: pop-ups go out
- WHEN the check runs or fails
- THEN the pop-ups of that minute go out

#### Scenario: still works: the other lines
- WHEN HQ shows "Needs you"
- THEN all lines of today and their count are as before

#### Scenario: still works: the System page
- WHEN there is no record yet
- THEN the page shows all it shows today

#### Scenario: still works: outage emails
- WHEN the panel is down while a notice is open
- THEN the outage issue opens and closes with its words of today

#### Scenario: still works: the Log page
- WHEN he opens Log
- THEN he sees every row but those of the hourly storage check, and the line "The hourly storage check is not listed."
- AND "Show older" is there also when a page has only such rows

User states: only Aakash, signed in to HQ. Signed out: nothing is shown. Gym and member states do not apply: they see nothing.
