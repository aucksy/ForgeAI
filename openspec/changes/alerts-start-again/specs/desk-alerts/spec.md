# desk-alerts

## ADDED Requirements

### Requirement: Alerts start again for the next person of the same gym
The panel SHALL turn alerts on by itself at sign-in on a device where they were on for the same gym, when the browser allows them and nobody of the gym turned them off there.

#### Scenario: shared computer (the reported case)
- **WHEN** Asha (owner) turned alerts on, signs out, and Ravi (front desk) signs in on the same computer
- **THEN** within 10 seconds Settings says "Alerts are on for this device." for Ravi, with no question from the browser

#### Scenario: two gyms on one computer
- **WHEN** people of gym X and gym Y use one computer in turn, each gym with alerts turned on there
- **THEN** alerts start again for the gym of the person who signs in, and nothing of the other gym comes

#### Scenario: the start is refused
- **WHEN** alerts cannot start by themselves for the next person, and the internet works
- **THEN** Today says "Alerts are off for this device." at once, with the button to turn them on

#### Scenario: no internet at sign-in time
- **WHEN** saving the address fails because there is no internet
- **THEN** nothing breaks, and the panel tries again when it comes to the front

#### Scenario: off is kept for the person
- **WHEN** one person turned alerts off here, and a colleague turned them on again later
- **THEN** alerts start again for the colleague and for a new person, and not for the person who turned them off
- **AND** the sign-out question says nothing about alerts while anybody has them off here

#### Scenario: turned off stays off
- **WHEN** somebody of the gym tapped "Turn off on this device" there
- **THEN** alerts stay off for the next person

#### Scenario: still works: the same person keeps alerts
- **WHEN** a person with alerts on opens the panel again
- **THEN** alerts stay on, as before

#### Scenario: still works: another branch on the same device
- **WHEN** alerts were turned on in branch A and the owner opens branch B
- **THEN** the device still gets the alerts of branch A, and nothing moves to branch B by itself

### Requirement: The words at sign-out say what happens to alerts
The panel SHALL say, before a sign-out, that alerts start again when somebody of the gym signs in on this device, and only when that is true.

#### Scenario: alerts are on for this device
- **WHEN** the person taps "Sign out of this device"
- **THEN** the question also says "Alerts start again on this device when somebody from your gym signs in here."

#### Scenario: no alerts on this device
- **WHEN** alerts are not on for this device
- **THEN** the question has no word about alerts

#### Scenario: still works: something waits to be sent
- **WHEN** a payment still waits on this device
- **THEN** the question says only that, and the sign-out button cannot be tapped
