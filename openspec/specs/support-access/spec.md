# support-access Specification

## Purpose

What the gym owner reads about looks at the gym's records by MettleUp.

## Requirements

### Requirement: The card says what its list holds and what it does not
The card "MettleUp access" MUST NOT say that every look is listed. Under the list it MUST name what is not in it, in English and in Hinglish.

#### Scenario: an owner reads what is not listed
- WHEN the list of an online gym is shown, with entries or empty
- THEN under it the owner reads "The person who runs MettleUp’s systems can also read or change records without support access. Those reads and changes are not in this list. Automatic work by our servers, and looks at the nightly backup copy, are not in this list either."

#### Scenario: no support look
- WHEN the server sends no opening of support access
- THEN the list says "MettleUp support has not opened your records in the last 2 years."
- AND MettleUp's other actions, if there are any, stand below that line

#### Scenario: the server also sends direct reads
- WHEN the answer holds direct reads
- THEN the list has no line for them, and the sentence under the list says that they are not in it

#### Scenario: the list is at its limit
- WHEN the server sends 100 openings of support access, or 50 other actions
- THEN the list ends with "This list shows only the newest entries. There may be older ones."

#### Scenario: the panel is in Hinglish
- WHEN the owner reads the panel in Hinglish
- THEN each sentence and button of the card is in Hinglish, and the lines of the list and the error messages stay in English, as before

### Requirement: One list by time
The card MUST show support looks and MettleUp's other actions in one list, newest first.

#### Scenario: support looks and other actions
- WHEN the list holds both
- THEN they stand in one list, newest first

#### Scenario: another year, and midnight
- WHEN an entry is not from this year
- THEN its date has the year
- AND five minutes after midnight reads "00:05"

### Requirement: The card shows its own state
The card MUST show when the list loads and when it could not load.

#### Scenario: the list loads
- WHEN the server has not answered yet
- THEN the card says "Loading…"

#### Scenario: the read fails
- WHEN the server cannot be reached
- THEN the card says why and offers "Try again", and it does not say that support has not opened the records
- AND "Try again" asks the server again and shows the list

#### Scenario: still works: support access opens and closes
- WHEN an owner lets MettleUp support look and closes it early
- THEN the list shows it as before

#### Scenario: still works: the emergency alert leads to the card
- WHEN an owner taps "See why" on the alert
- THEN the page with the card opens, and the reason is in the list

#### Scenario: still works: the free trial line
- WHEN the server sends a free trial in the same answer
- THEN Today shows the free trial line as before

#### Scenario: still works: a paused gym reads why
- WHEN MettleUp paused the gym
- THEN the card shows the pause and its reason

#### Scenario: a demo gym or a desk person
- WHEN a demo gym, or a person who is not an owner, opens Help and feedback
- THEN the card is not there, as before
