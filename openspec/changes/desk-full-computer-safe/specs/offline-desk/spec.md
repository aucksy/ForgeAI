# offline-desk

## ADDED Requirements

### Requirement: What waits to be sent comes first on a full computer
The panel SHALL keep a payment, a sale and a new or changed member that wait to be sent, and give up its offline copy of the gym when both do not fit. The copy SHALL come back when nothing waits any more, or at once when nothing could be kept.

#### Scenario: money with no internet on a full computer
- **WHEN** the internet is gone, the computer has no room, and Sunita (front desk) takes Rs 2,000
- **THEN** the payment is kept, the bar says "Offline: 1 waiting to send.", and it reaches the gym one time when the internet is back

#### Scenario: the browser refuses the write itself
- **WHEN** the browser says "full" at the write, not at its end
- **THEN** the same happens as in the scenario before

#### Scenario: even that is not enough
- **WHEN** the payment does not fit after the offline copy went
- **THEN** the form stays open and says "Nothing was saved: this device is out of space. Free up space, or try again when the internet is back."
- **AND** the offline copy is back on the computer

#### Scenario: a check-in on a full computer
- **WHEN** the internet is gone, the computer has no room, and the desk checks a member in
- **THEN** the panel says that nothing was saved, as before, and the offline copy stays

#### Scenario: another failure
- **WHEN** the browser blocks its storage
- **THEN** the offline copy is not removed, and the same words as today show

#### Scenario: still works: a computer with room
- **WHEN** the desk takes money with no internet on a computer with room
- **THEN** the payment waits and is sent, and the offline copy stays

### Requirement: An old offline copy goes only when the new one is saved
The panel SHALL write the new offline copy before it removes an older one.

#### Scenario: the new copy does not fit
- **WHEN** the computer has no room for a newer copy, and the internet goes on the next day
- **THEN** the panel opens from the copy of before, and the bar says "Details shown are from 24 Oct, 7:42 pm."

#### Scenario: room again
- **WHEN** the computer has room again and the gym changes
- **THEN** the newest copy is saved

#### Scenario: still works: one gym on a device
- **WHEN** another gym signs in on the same computer with room
- **THEN** only the copy of that gym stays
