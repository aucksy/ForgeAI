# Website truth

## ADDED Requirements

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
