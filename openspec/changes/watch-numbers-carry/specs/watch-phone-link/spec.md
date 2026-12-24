## ADDED Requirements

### Requirement: The newer message always wins
The phone SHALL take a message, give it its number and hand it over as one step, so that a newer content always has the higher number.
#### Scenario: M1 two messages in the same moment
- **WHEN** two parts of the phone app send the next set in the same moment, the second one with newer numbers
- **THEN** the watch shows the newer numbers, and the phone app never waits for itself
#### Scenario: still works: the phone or the watch is away
- **WHEN** a message cannot go (no watch near, Google Play services is updating)
- **THEN** the newest state per kind waits and goes later, as before, and an older state never replaces it; the rest item and the words for a member without MettleUp Plus go the same way

### Requirement: A rest that they ended on the watch stays ended
After they end a rest on the watch, a late message of the phone about the same rest (the same start) SHALL NOT show it again.
#### Scenario: M2 minus 15 and then the end
- **WHEN** they tap "-15" and within a second the bottom line, and the phone's answer to "-15" comes after that
- **THEN** the watch stays at the next set, with no countdown and no buzz
#### Scenario: still works: the next rest
- **WHEN** the next set starts a new rest, or they correct the set
- **THEN** the new rest counts down, ends by itself with one buzz, and "-15" and "+15" work as before
