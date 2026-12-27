# Gym panel sign-in

## ADDED Requirements

### Requirement: A saved PIN does not need a second check
The forgot-PIN form SHALL use the check one time and SHALL only sign in when this PIN is saved already.
#### Scenario: the internet goes after the PIN is saved
- WHEN the new PIN is saved and the sign-in fails
- THEN the next tap only signs in, and no new check is asked for

#### Scenario: the answer of the save gets lost
- WHEN the server saves the PIN and the internet goes before the answer comes
- THEN the next tap signs in with the new PIN, and no new check is asked for

#### Scenario: another PIN after that
- WHEN the person types a different PIN after the first one was saved
- THEN the words say that the check ran out, and a new check starts

### Requirement: The current PIN can be typed when the server asks for it
The PIN box SHALL show the field for the current PIN when the server asks for it.
#### Scenario: a PIN was set on another device
- WHEN "Set my PIN" is open without a box for the current PIN, and the server asks for it
- THEN the box comes in the same window, the new PIN stays typed, and the next tap saves it
