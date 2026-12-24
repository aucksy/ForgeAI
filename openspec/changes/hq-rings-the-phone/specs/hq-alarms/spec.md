# HQ alarms on his devices

## ADDED Requirements

### Requirement: An alarm goes to the email and to his devices
HQ MUST send each alarm to the email and to each device that turned alerts on, and MUST NOT lose an alarm that only a device took.

#### Scenario: HQ is closed and somebody waits
- WHEN a help question comes in by day and HQ is closed on a device with alerts on
- THEN that device shows an alert, and the email goes out too

#### Scenario: the email is refused
- WHEN the email is refused and one device takes the alert
- THEN the device does not ring again 10 minutes later
- AND the email goes out at a later check

#### Scenario: both fail
- WHEN the email is refused and no device takes the alert
- THEN the alarm is sent again at the next check
- AND the devices stay on the list

#### Scenario: a device that is gone
- WHEN a push company says that a device no longer exists
- THEN that device leaves the list, and the others still get the alarm

#### Scenario: still works: no device
- WHEN no device turned alerts on, or the push key is missing
- THEN the email goes out by the same rules as before

### Requirement: A device joins with one tap, and comes back by itself
HQ MUST add a device only for a signed-in owner, MUST ring it one time when it is new, MUST save only one that rang, and MUST keep the 3 used last.

#### Scenario: alerts turned on
- WHEN he taps "Turn on alerts" and allows them
- THEN the device rings one time, and the card says that alerts work also when HQ is closed

#### Scenario: alerts were on before
- WHEN HQ opens on a device where alerts are allowed already
- THEN the device is on the list with no tap
- AND nothing rings when it was on the list before

#### Scenario: the browser cannot do it
- WHEN the browser or the push company refuses
- THEN the card says that alerts work on this device only while HQ is open, with the button "Try again"
- AND the next try rings again

#### Scenario: something that is no browser address
- WHEN the door gets another web address or broken keys
- THEN it answers "bad request" and saves nothing

#### Scenario: a fourth device
- WHEN a fourth device joins
- THEN the one that was not used for the longest time leaves the list

#### Scenario: signed out of all devices
- WHEN he taps "Sign out of all devices"
- THEN no device gets an alarm until HQ is opened on it again with a new sign-in

#### Scenario: the normal sign-out
- WHEN he taps "Sign out" on one device
- THEN that device gets no alarm until he signs in there again

#### Scenario: two devices at the same time
- WHEN two devices join in the same minute
- THEN both get the alarms

### Requirement: The alert opens HQ
The alert MUST open "Needs you".

#### Scenario: a tap
- WHEN he taps the alert
- THEN "Needs you" opens in the open HQ window, or in a new one
- AND words that are half typed in the open window stay

#### Scenario: something is down
- WHEN the outage alarm told him that a part is down
- THEN every HQ page and "Needs you" show it in red until it works again

#### Scenario: a second alarm
- WHEN a new alarm comes while an old one is unread
- THEN the device sounds again

#### Scenario: a guess by night
- WHEN "no WhatsApp message came" is told from 10 pm to 8 am
- THEN only the email goes out

#### Scenario: an alert that cannot be read
- WHEN the content of the alert cannot be read
- THEN the device shows "MettleUp HQ: needs you"

#### Scenario: System says the truth
- WHEN he opens System
- THEN the card "Errors and outages" says what HQ looks at every 10 minutes
