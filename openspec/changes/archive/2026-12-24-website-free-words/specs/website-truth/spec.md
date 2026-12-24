# Website truth

## ADDED Requirements

### Requirement: The websites say what is free, and for whom
The two websites MUST NOT call a feature free without saying for whom, when the member app closes that feature for some people.

#### Scenario: a visitor without a MettleUp gym reads about the watch app
- WHEN a visitor reads the watch part of mettleup.fit, in English or Hindi
- THEN it says that the watch app is free for members of a MettleUp gym, and free for everyone else for the first 30 days

#### Scenario: a visitor reads what stays free
- WHEN a visitor reads the note under the Google Play button
- THEN it says that every feature is free for 30 days, that the workout log, the history and the backup stay free after that, and that the watch app and some extras stay free only when the person's gym uses MettleUp

#### Scenario: a visitor reads what stops after 30 days
- WHEN a visitor without a MettleUp gym reads the note in the part "Does your gym use MettleUp?"
- THEN it names the watch app, weight suggestions, the calculators, charts older than 3 months and more than 4 routines of your own

#### Scenario: an owner reads the list of the member app
- WHEN an owner opens "Everything in the member app" on gyms.mettleup.fit
- THEN the trainer's plans and the shop wear the mark "Pro", and no other item does

#### Scenario: still works: the website in both languages, R-1246
- WHEN a visitor changes the page to Hindi
- THEN the new lines stand in Hindi, with no sideways scroll at 360 wide

### Requirement: The visits of a printed pamphlet are counted as totals
The server MUST count a visit that comes from a pamphlet's QR code as one total for each India day and language, and MUST NOT keep anything about the person.

#### Scenario: a phone scans the English pamphlet
- WHEN a phone opens gyms.mettleup.fit/?from=paper-en
- THEN the total of paper-en for that day grows by 1, and the page opens as before

#### Scenario: a robot or another link
- WHEN a robot opens the link, or a person opens the page with another word or no word after "from"
- THEN no total changes

#### Scenario: the database does not answer
- WHEN the count fails
- THEN the page opens as before, and one log line names the fault

#### Scenario: still works: the money limit of the help answers
- WHEN pamphlet totals stand in the same table
- THEN the month row of the help answers does not change
