## ADDED Requirements

### Requirement: Un-pause gives back the status from before the pause
The server SHALL give an un-paused gym the status that HQ's log holds from before the pause.

#### Scenario: S1 a new gym
- **WHEN** HQ pauses a gym with the status "trial" and un-pauses it
- **THEN** its status is "trial", also when it was paused two times

#### Scenario: S1b a second press
- **WHEN** "Un-pause" is pressed again on a gym that works already
- **THEN** nothing changes and nothing is written in the log

#### Scenario: S2 a checked gym
- **WHEN** HQ pauses a checked gym and un-pauses it
- **THEN** its status is "active"

#### Scenario: S3 no line in the log
- **WHEN** the log does not know the pause
- **THEN** the status is "active", as before

### Requirement: The last class is booked once
The server SHALL refuse a booking with NO_CLASSES when classes are left and all of them are booked already.

#### Scenario: S4 two desks, one class
- **WHEN** a second desk books the member's last class after the first desk
- **THEN** the second booking is refused, the panel says that all classes left are already booked, and the schedule shows the first booking

#### Scenario: S5 the class is free again
- **WHEN** the first booking is cancelled
- **THEN** the next booking is taken

#### Scenario: S6 no class left at all
- **WHEN** a member has no class left
- **THEN** the server takes the booking, as before

### Requirement: A credit comes back only when the work is not there
The server SHALL answer TASK_DONE when every part of the task is saved since its credit was taken.

#### Scenario: S7 the work was saved
- **WHEN** the answer of a save was lost and the panel asks for the credit
- **THEN** the server keeps it, and the card says "This was saved."

#### Scenario: S8 the work was not saved, or only a part of it
- **WHEN** a part of the task is not there, or the server cannot recognise it
- **THEN** the credit comes back, once

### Requirement: The neighbours work as before
Each part that also uses the changed code SHALL work as before.

#### Scenario: still works: HQ marks a new gym as checked, and a pause closes the gym
- **WHEN** HQ marks a new gym as checked, and later pauses it
- **THEN** the gym is active, and after the pause it is closed

#### Scenario: still works: a class is booked, the same press again makes no second one, and a member with no class left is booked as before
- **WHEN** the desk books a class two times with the same press, and books a member who has no class left
- **THEN** one booking stands for the press, and the member with no class left is booked

#### Scenario: still works: a task that did not save gives its credit back once
- **WHEN** the panel asks two times for the credit of a task that did not save
- **THEN** the credit comes back one time

#### Scenario: still works: a payment is saved after its credit was taken
- **WHEN** the owner says yes to a payment that the assistant wrote
- **THEN** the credit is taken first, and then the payment is saved
