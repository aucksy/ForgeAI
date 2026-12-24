# alarms (delta: hq-mails-what-waits)

## ADDED Requirements

### Requirement: Aakash is told when somebody waits and HQ is closed
HQ SHALL look every 10 minutes at the things that wait in "Needs you" and SHALL email Aakash when there is more of a kind than he was told. The email SHALL hold counts only.

#### Scenario: a gym asks for help
- WHEN a help question comes in at 11:30
- THEN one email says "1 help question waiting for your reply" with a link to HQ, and no name, number or question

#### Scenario: more within the hour
- WHEN two more things come in within an hour after an email
- THEN they come together in one email when the hour is over

#### Scenario: at night
- WHEN something comes in at 22:30
- THEN the email goes at about 8:07 the next morning

#### Scenario: answered, then a new one
- WHEN he answers the question and later another one comes in
- THEN a new email goes

#### Scenario: a new gym
- WHEN a gym starts that no test robot made
- THEN one email says "1 new gym to check", also when old gyms were deleted in the same hour

#### Scenario: test robots
- WHEN the test robots make gyms or ask their test question
- THEN no email goes

#### Scenario: feedback to read
- WHEN only new feedback comes in
- THEN no email goes, and it stands as a line in the next one

#### Scenario: a part cannot be read
- WHEN the gym server does not answer
- THEN the other parts still go, and nothing is told two times

#### Scenario: the email could not be sent
- WHEN Cloudflare refuses the email
- THEN the next look tries again

#### Scenario: still works: pop-ups go first
- WHEN the look falls in a minute with pop-ups
- THEN the pop-ups go out before it

#### Scenario: still works: storage line
- WHEN the hourly storage job runs
- THEN HQ shows the same storage lines as before

#### Scenario: still works: Needs you
- WHEN HQ is open and something new comes in
- THEN the sound, the pop-up and the number on the menu come as before
