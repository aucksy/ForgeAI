# panel-words Specification

## Purpose

What the check-in poster page, the AI credits sheet, the AI Assistant and HQ say, so that each screen gives a true next step.

## Requirements

### Requirement: Each new screen gives a true next step
A sentence on these screens MUST be true today, and MUST say what the reader can do next.

#### Scenario: an iPhone member who has the app opens the poster page
- WHEN the page opens on an iPhone
- THEN it says to open the app, tap "Gym", "My gym", "Check in", and scan the poster there, in English and Hinglish

#### Scenario: the owner reads the credits sheet
- WHEN the sheet opens
- THEN it says that work without the AI is free and that one message is 1 credit for any number of members
- AND each row of "Recently used" has its day

#### Scenario: a message for later with members who do not have the app
- WHEN the message is saved
- THEN the card names the WhatsApp button for now, and says that writing on the day is done by hand

#### Scenario: alerts cannot be set up in HQ
- WHEN the browser or our server does not answer
- THEN the card gives the reason and "Try again"

#### Scenario: the browser can never show alerts for a closed HQ
- WHEN it has no push alerts
- THEN the card says so, and shows no "Try again"

#### Scenario: alerts are blocked in the browser
- WHEN HQ opens
- THEN the card gives the steps to allow them, and nothing is sent

#### Scenario: an HQ line has no page of its own
- WHEN "Needs you" shows it
- THEN it is no link and has no arrow; with other lines the page says "Tap one with an arrow to open it", and with none it says nothing about a tap

#### Scenario: the help AI answers with a broken text
- WHEN the answer is not JSON
- THEN the log says so without a letter of it

#### Scenario: still works: iPhone without the app gets the app
- WHEN an iPhone without the app opens the poster page
- THEN the button and the 3 steps are there as before

#### Scenario: still works: the prices and the members' limit
- WHEN the sheet opens
- THEN every price and limit is as before

#### Scenario: still works: the message waits and the WhatsApp button opens
- WHEN a message for later is sent
- THEN it waits for its time, and the button is there

#### Scenario: still works: a line with a page opens it
- WHEN a line of "Needs you" has a page
- THEN it is a link with an arrow

#### Scenario: still works: a person gets an answer when the help AI fails
- WHEN the help AI does not give an answer
- THEN the message is saved, and the person reads the same words as before this change
