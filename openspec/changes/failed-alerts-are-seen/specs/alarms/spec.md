# alarms (delta: failed-alerts-are-seen)

## ADDED Requirements

### Requirement: A job that fails in silence is written down and told
When the gym server hides an error so that a save can go on, it SHALL write down the name of the job and the error code, and nothing about a gym or a person. HQ SHALL show it and SHALL email Aakash at most once a day about it.

#### Scenario: an alert cannot be made
- WHEN a member joins and the bell alert fails
- THEN the member is in, one row holds "_alert" and its code, and HQ shows a line within an hour

#### Scenario: many failures
- WHEN the same job fails hundreds of times in an hour
- THEN at most 200 rows an hour are written for that job, another job still gets its row, no save waits for another, and one email goes that day

#### Scenario: a later database file forgets the line
- WHEN a new file replaces one of these functions without the call
- THEN the database test goes red and names the function

#### Scenario: no failure any more
- WHEN 48 hours went by after the last one
- THEN the line in HQ is gone

#### Scenario: still works: the save goes through
- WHEN an alert fails while a person saves something
- THEN the save is there, as before

#### Scenario: still works: alerts come as before
- WHEN nothing fails
- THEN each bell alert and pop-up is made with the same words, and no row is written

#### Scenario: still works: storage line
- WHEN the hourly look runs
- THEN HQ shows the same storage lines as before

### Requirement: Aakash is told when pop-ups to phones stop
HQ SHALL tell Aakash when no pop-up can leave for 10 minutes because of our key or of Google, with one email each time it starts.

#### Scenario: Google refuses the key
- WHEN Google gives no pass, and still none 10 minutes later
- THEN HQ shows a red line with the time and the reason, and one email goes

#### Scenario: one bad minute
- WHEN Google fails for one minute
- THEN nothing is told

#### Scenario: it works again
- WHEN the pass comes again
- THEN the red line is gone, at the latest 55 minutes later

#### Scenario: Google takes the key but sends nothing
- WHEN Google refuses our key for pop-ups two times, in the every-minute run or in the one that a message starts at once
- THEN he is told, and only a pop-up that left ends it

#### Scenario: still works: help question email
- WHEN a gym asks for help
- THEN the email goes with the same words as before
