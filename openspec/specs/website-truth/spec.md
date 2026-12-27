# website-truth Specification

## Purpose

What the MettleUp website, its link previews, its terms and the help say must be true for the product that is live now.

## Requirements

### Requirement: The websites say what the product does today
The two websites MUST NOT promise something that the privacy notice or the product does not do.

#### Scenario: where the data is kept
- WHEN an owner reads the tile about the place of the data, in English or Hindi
- THEN it says that the main copy is in Mumbai, and that backup copies are kept in many countries and are deleted after 7 days

#### Scenario: a member reads about the saved workouts
- WHEN a visitor reads mettleup.fit
- THEN it says that workouts are saved on the phone and in the MettleUp account
- AND it does not name Google Drive

#### Scenario: a visitor on an iPhone
- WHEN a visitor opens mettleup.fit on an iPhone
- THEN the note says that the iPhone app is coming soon, until the App Store version is out

#### Scenario: a new phone
- WHEN the page says that workouts come back on a new phone
- THEN it says that the member signs in again

#### Scenario: still works: the website in both languages
- WHEN a visitor changes the page to Hindi
- THEN the new lines stand in Hindi, with no sideways scroll at 360 wide

#### Scenario: still works: the demo form
- WHEN an owner sends the demo form
- THEN it works as before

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

### Requirement: The terms and the link preview say what a plan holds
The terms and the link preview MUST NOT name a feature as free or as part of every plan when it is not.

#### Scenario: a person reads what MettleUp is in the terms
- WHEN a person reads section 3 of the terms
- THEN it calls the workout log free, names the watch app, and points to section 3a for who gets it free and for how long

#### Scenario: a link to the gym website is sent in a chat
- WHEN somebody sends gyms.mettleup.fit in a chat
- THEN the preview says that Pro adds the shop

### Requirement: A demo request names the pamphlet that brought it
A demo request that starts from a pamphlet's QR code MUST carry the language of that pamphlet to HQ.

#### Scenario: an owner scans a pamphlet and asks for a demo
- WHEN the page was opened with ?from=paper-en or ?from=paper-hi and the owner sends the form
- THEN HQ shows "from the English pamphlet" or "from the Hinglish pamphlet" on that request

#### Scenario: a word that nobody knows
- WHEN the page is opened with another word after "from"
- THEN the request is saved and HQ shows no source

#### Scenario: still works: the demo form, R-1248
- WHEN an owner sends the form without a pamphlet, or the browser keeps nothing
- THEN the request is saved as before, and a member's shared link is still named

### Requirement: The help answers know the screens that are live
An article of a live screen MUST be in the help. A hidden article MUST say why it is hidden: a switch that is off, or the app version or the database part that brings the screen.

#### Scenario: a member asks about a screen of the app 0.86.0
- WHEN a member asks how to find a gym by number, about drop sets, the plans, the desk, or the new terms
- THEN the help has the article with the words of the buttons as they are

#### Scenario: an app version comes out and its article is still hidden
- WHEN the version in the app settings reaches the version named in a hidden article, or the list of live database parts names its part
- THEN the test goes red and names the article

#### Scenario: a feature is switched off
- WHEN an article's reason starts with "off"
- THEN it stays hidden and the test stays green

#### Scenario: still works: the help answers, R-1248
- WHEN the 7 articles join the help
- THEN each article has at most 120 words and the whole help stays under its size limit

#### Scenario: still works: the reply helper of HQ, R-1248
- WHEN HQ improves the English of a reply
- THEN its instructions stay under 9,500 letters and hold every rule
