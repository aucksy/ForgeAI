# panel-help-privacy: help questions stay with the person who asked (R-850 slice 1)

## ADDED Requirements

### Requirement: Help questions are kept per gym and person (today: one list per browser)
On the panel's Help and feedback page, "Your questions" shows only the questions the signed-in person asked in this
browser for this gym. A browser-only gym (no sign-in, one person by design) keeps its own list in the browser.
Questions from before this change are removed, because nobody can tell whose they are.

#### Scenario: Two people on one desk computer
- WHEN the owner asks a question, signs out, and a staff member signs in on the same browser
- THEN the staff member's "Your questions" does not show the owner's question or its reply

#### Scenario: Another gym on the same browser
- WHEN a person of another gym signs in on that browser
- THEN they see none of the first gym's questions

#### Scenario: Two staff of one gym
- WHEN staff A asks a question, signs out, and staff B of the same gym signs in on that browser
- THEN staff B does not see staff A's question

#### Scenario: Browser-only gym
- WHEN a gym that never signed in asks a question and reloads the page later
- THEN the question and the team's reply still show

#### Scenario: Branch switch
- WHEN an owner of two branches asks in branch A, switches to branch B, then back to A
- THEN branch B shows its own list, and branch A shows the question again

#### Scenario: Old browser-wide list
- WHEN the panel first opens after this change on a browser that holds the old list
- THEN the old list is deleted and shown to nobody

### Requirement: Every sign-out clears the help questions from the browser
Sign out, a key that stopped working, and a person the owner removed all clear this browser's help questions and
the help sender id.

#### Scenario: Sign out
- WHEN a person taps Sign out
- THEN their help questions and sender id are gone from the browser

#### Scenario: Dead key or removed person
- WHEN the panel finds its key no longer works
- THEN the help questions are cleared with the rest of the sign-in

#### Scenario: still works: own question and reply after reload
- WHEN a signed-in owner asks a question and reloads the page
- THEN their question shows, and MettleUp's reply shows when it comes

#### Scenario: still works: other tabs follow sign-out
- WHEN a person signs out in one tab
- THEN the other open tabs sign out too, as today
