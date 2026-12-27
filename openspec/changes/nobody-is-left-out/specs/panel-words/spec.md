# Panel words

## ADDED Requirements

### Requirement: The assistant's choice of a name is complete
When more than one member fits a name, the card SHALL say the true number and SHALL let the owner pick each of them.

#### Scenario: 7 members with one name
- WHEN the owner asks about "Rahul" and 7 members are called Rahul
- THEN the card says "7 members are called Rahul. Which one?", shows 5, and "Show all 7" shows the rest

#### Scenario: two members with the same full name
- WHEN two of the members have the same full name
- THEN these two rows also show the last 4 digits of the mobile number

#### Scenario: still works: two members with one name
- WHEN 2 members fit
- THEN both show and there is no "Show all"

### Requirement: Notes for the desk do not go out to a person
The follow-up message SHALL NOT hold a note that our server wrote for the desk.

#### Scenario: a person who joined online
- WHEN the note is "Joined online: Monthly, starts 20 Oct. Pays at the desk."
- THEN the message says "you asked to join {gym}."

#### Scenario: a question from the web page
- WHEN the note is "Asked on your web page: Is there a ladies batch?"
- THEN the message says "you asked us on our web page: “Is there a ladies batch?”"

#### Scenario: a long question
- WHEN the question has more than 160 letters
- THEN the message holds its first whole words and "…"

#### Scenario: somebody who says that they are a member
- WHEN the note is "Says they are a member."
- THEN the message asks "How can we help you?", not "Would you like to start this week?"

#### Scenario: still works: what the desk typed
- WHEN the desk typed "3 months, evening batch"
- THEN the message says "you asked about {gym} (3 months, evening batch)."

### Requirement: The words of a running challenge say who gives the prize
The words SHALL say that the owner gives each winner the free days.
#### Scenario: free days as a prize
- WHEN the challenge still runs
- THEN the owner reads that they tap "Give {n} free days" for each winner, and the desk reads that the owner gives them
#### Scenario: the challenge ended and every winner was skipped
- WHEN the owner skipped each winner
- THEN the line says "No free days were given."
#### Scenario: the challenge ended and the owner gave the days
- WHEN each winner got the days
- THEN the line says that the free days are on each winner's plan, and never "by themselves"
