# Data agreement

## ADDED Requirements

### Requirement: An owner accepts each version once (today)
The admin app MUST ask an owner to accept when the gym accepted no version or an earlier one. It MUST NOT ask staff.

#### Scenario: an owner who accepted an earlier version
- WHEN the owner of a gym that accepted 2026-12-12 opens the admin app with internet
- THEN the card "Before you go on" says that the terms and the agreement changed on 24 Dec 2026, what the new version is about, and that staff are not asked
- AND after the tick and "Agree and continue" the admin app opens, and the card does not come again

#### Scenario: an owner presses the button without the tick
- WHEN the box is empty and the owner taps "Agree and continue"
- THEN the card says "Tick the box first. Then tap “Agree and continue”." and nothing is saved

#### Scenario: an owner closes the page before accepting
- WHEN the owner reloads the page or signs out on the card
- THEN nothing is saved, and the card comes again at the next opening

#### Scenario: a second owner or another branch
- WHEN one owner of the business accepted the version
- THEN the other owners and branches are not asked

#### Scenario: Settings shows the acceptance
- WHEN an owner who accepted opens Settings, "Sign-in & data"
- THEN it shows the date and "version 2026-12-24"

#### Scenario: still works: a new gym is created with the tick
- WHEN a new owner ticks the box at "Create my gym"
- THEN the gym is made, version 2026-12-24 is kept, and the card does not come

#### Scenario: still works: the desk signs in and is never asked
- WHEN a desk person or a trainer signs in before the owner accepted
- THEN the admin app opens without the card

#### Scenario: still works: an offline desk opens
- WHEN the version cannot be read, or the answer takes longer than 4 seconds
- THEN the admin app opens, and the owner is asked at a later opening

#### Scenario: still works: an older admin app accepts its own version
- WHEN an admin app from before this change sends 2026-12-12
- THEN the server accepts it, and still refuses a date that is not in its list

### Requirement: The agreement names who can reach the records
The agreement and the privacy notice MUST say how support looks at records, and who can reach them on our servers.

#### Scenario: an owner reads section 4
- WHEN an owner reads section 4 of the agreement
- THEN it says that support pages open the records only in a window, who opens it, for how long, and that the admin app lists it
- AND it says that the person who runs our servers can reach the database and its backup copy, can read and change records, for which four reasons (repairs, safety, the law, or because the gym asks), and that this work is not in the list in the admin app

#### Scenario: a person reads section 4E of the notice
- WHEN a person reads section 4E in English or Hindi
- THEN it gives the same reasons, and it names "Ask MettleUp to call me", which section 6 keeps for 30 days

### Requirement: The agreement and the terms promise what the download holds
The words MUST name the records in the download, and MUST say how an owner gets the rest.

#### Scenario: an owner reads how to get the data out
- WHEN an owner reads section 8 of the agreement or section 9 of part B of the terms
- THEN the names are those of the sheets in the download
- AND for the rest it says how to ask, that we call the gym's number to confirm, and that we send the records within 30 days

#### Scenario: a person reads about the download in another place
- WHEN a person reads the refund page, the about page, the website (English or Hindi) or the card "Download a backup"
- THEN it speaks of the main records, and says how to get the others

#### Scenario: still works: an owner downloads the records
- WHEN an owner taps "Download main records"
- THEN an Excel file and a file for other software are saved, and the card says so

#### Scenario: still works: an owner asks us to delete the gym
- WHEN an owner sends the delete request
- THEN the sheet first says to download the main records and to ask for others, and the request goes to MettleUp

### Requirement: The words say what stays after a gym is deleted
The agreement MUST name what MettleUp keeps after a delete, and the notice MUST say for how long.

#### Scenario: an owner reads what is kept
- WHEN an owner reads section 9 of the agreement and section 6 of the notice
- THEN they name the delete request, the list of support work, sign-in times, payments to MettleUp, the trial number, help questions and our own log of work on the database (2 years)

### Requirement: The notice says what happens when a member is under 18
The notice MUST say what the app deletes, and whether the gym is told.

#### Scenario: a person reads section 9 of the notice
- WHEN a person reads it in English or Hindi
- THEN it says that the app deletes the account and what it shares with the gym, that the app does not tell the gym, and when the gym must delete its own records

#### Scenario: an owner has not accepted yet
- WHEN an owner reads section 14 before accepting
- THEN it says that the version accepted before still counts

### Requirement: More exact words for gyms do not ask members again
A change of words that changes nothing in what the member app collects or shares MUST NOT ask members for a new tick.

#### Scenario: still works: the member app does not ask for a new tick
- WHEN a member who ticked the version of 21 Dec 2026 opens the app
- THEN the app does not ask again, and the notice shows a dated line about the words of 27 December 2026

#### Scenario: still works: each legal page opens from its link
- WHEN a person opens the terms, the notice or the agreement from an app or a website
- THEN the page opens with the words of its source file

#### Scenario: still works: the help box answers about Settings
- WHEN an owner asks the help box about "Download a backup"
- THEN the answer calls it an Excel file of the main records

States that do not apply: a member's plan, a pause, a request or a number check play no part in the owner's acceptance. A demo gym and a gym in one browser have no server record, so they are not asked.
