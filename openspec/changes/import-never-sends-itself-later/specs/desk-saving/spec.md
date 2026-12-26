# desk-saving

## ADDED Requirements

### Requirement: An import is never sent later by itself
When the save of an import gets no answer, the panel SHALL NOT keep it to send it later. The import page tells the owner how to finish it.

#### Scenario: the internet stops during an import
- **WHEN** an import gets no answer
- **THEN** nothing of it is on the waiting list, and the page says "Undo this import" and to import the same file again

#### Scenario: the next payment after a stopped import
- **WHEN** an import gets no answer and the owner then records a payment for a member
- **THEN** the payment is saved at once, and nothing of the import arrives

#### Scenario: an import of plans without a paid amount
- **WHEN** such an import gets no answer, and the panel looks again or the owner records a payment
- **THEN** no plan of the import arrives, and the payment is saved at once

#### Scenario: still works: a change of an imported plan
- **WHEN** more days, a cancel or a renewal of an imported plan gets no answer
- **THEN** the panel sends it at its next look, as before

#### Scenario: the same file comes in from another device
- **WHEN** another device imports the same file, and the first device is online again
- **THEN** each plan and each receipt is there once

#### Scenario: only the answer was lost
- **WHEN** the import had arrived, and the owner taps "Undo this import" and imports the file again
- **THEN** each plan and each receipt is there once

#### Scenario: an import that waits from an older panel
- **WHEN** the new panel opens on a device that still holds such an import, and another device saved in between
- **THEN** no part of it is sent, and one line says how to finish it

### Requirement: The cancel of a receipt arrives
When the cancel of a receipt gets no answer, the panel SHALL keep it and send it, with its reason, and change nothing else of the receipt.

#### Scenario: another device saves in between
- **WHEN** a cancel gets no answer and another device saves
- **THEN** the receipt is cancelled on every device, with the reason that was typed and the same person who took the money

#### Scenario: a cancel that waits
- **WHEN** the owner looks at the list of what waits
- **THEN** the row says "Cancel of receipt" with its number, and it is not counted as a payment

#### Scenario: another device cancelled it first
- **WHEN** another device cancelled the same receipt in between
- **THEN** the first reason stays

#### Scenario: still works: one payment without an answer
- **WHEN** one payment gets no answer and another device saves in between
- **THEN** it waits on the device and is saved once

#### Scenario: The right payment comes just after a cancel that waits
- **GIVEN** the cancel of a receipt got no answer and waits on this device
- **WHEN** the desk takes the right payment of the same member with no internet
- **THEN** the payment is kept, not refused, and waits behind the cancel
- **AND** when the internet is back, both arrive once, in this order

#### Scenario: The server refuses a cancel
- **WHEN** the server refuses the cancel of a receipt
- **THEN** it is never counted as money that was taken

#### Scenario: The front desk takes the right payment while an owner's cancel waits on this device
- **GIVEN** an owner cancelled a receipt, the cancel got no answer and waits on this device, and the front desk signs in here
- **WHEN** the front desk takes the right payment of that member
- **THEN** the payment is refused with the true reason: a cancelled receipt of this member is not sent yet, and that owner or another owner must sign in on this device first
- **AND** the bar at the top says the same reason, and nothing about who took money

#### Scenario: An old import that did not finish is the only thing that waited
- **WHEN** the panel takes such an import off the list
- **THEN** the bar says that the import did not finish, and never "All sent"
