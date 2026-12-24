# HQ sign-in

## ADDED Requirements

### Requirement: The owner can sign out of HQ on every device
HQ SHALL end every sign-in that is older than the owner's last "Sign out of all devices".

#### Scenario: A lost phone
- **WHEN** the owner taps "Sign out of all devices" on the computer and says yes
- **THEN** the computer shows the signed-out page, and the phone's next call after about a minute answers 401 and opens the sign-in page

#### Scenario: The lost phone is still signed in to Google
- **WHEN** the owner opens the card
- **THEN** it says first to remove the phone from the Google account, with a link to that Google page

#### Scenario: The owner signs in again
- **WHEN** the owner signs in after the tap, also in the same minute
- **THEN** HQ opens, and stays signed in for 30 days as before

#### Scenario: The store cannot be written
- **WHEN** the tap reaches HQ but the moment cannot be saved
- **THEN** HQ says "Not signed out" and to try again, and nothing changes

#### Scenario: The store cannot be read
- **WHEN** HQ cannot read the moment
- **THEN** HQ keeps working with the last moment it knows, and writes one error line in its log

#### Scenario: still works: HQ sign-in, 30 days
- **WHEN** there is no saved moment
- **THEN** every sign-in of today works until its 30 days end

### Requirement: "Needs you" reads only open messages
HQ SHALL count help questions that need a reply without reading finished messages.

#### Scenario: still works: "Needs you" numbers
- **WHEN** the table holds messages of every status
- **THEN** the count and the list are the same as before, and finished, spam and crash rows are not read
