## ADDED Requirements

### Requirement: Un-pause gives back the status from before the pause
The server SHALL give an un-paused gym the status that HQ's log holds from before the pause.

#### Scenario: S1 a new gym
- **WHEN** HQ pauses a gym with the status "trial" and un-pauses it
- **THEN** its status is "trial", also when it was paused two times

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
- **THEN** the second booking is refused, and the panel says that the last class was just booked on another screen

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
- **THEN** the server keeps it, and the next try of the same task takes no second credit

#### Scenario: S8 the work was not saved, or only a part of it
- **WHEN** a part of the task is not there, or the server cannot recognise it
- **THEN** the credit comes back, once
