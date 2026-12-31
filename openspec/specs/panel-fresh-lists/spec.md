# panel-fresh-lists Specification

## Purpose

How the open gym panel gets the new thing at once when an alert rings.

## Requirements

### Requirement: An alert that rings also refreshes the open panel
When an alert reaches a device, each open page of the admin app on that device MUST read its lists at once, and MUST NOT ask the server more often than once in 3 seconds because of alerts.

#### Scenario: a person asks to join while the desk looks at Today
- WHEN the owner has Today open on a computer with alerts on, and an alert "New request to join" comes in
- THEN the new request stands on Today and the bell counts it within a few seconds, and nobody touched the page

#### Scenario: ten alerts in one moment
- WHEN ten alerts come in together
- THEN each list looks two times, not ten times

#### Scenario: an alert during a slow look
- WHEN an alert comes in while the page still waits for the answer of a look
- THEN the page looks one more time after that answer

#### Scenario: a trainer has Questions for trainers open
- WHEN the gym gets its alerts "Instantly" and a member's question rings
- THEN the new question stands in the open list, and a half-typed reply stays

#### Scenario: the tab is hidden
- WHEN an alert comes in while the tab is hidden
- THEN the tab asks the server nothing, and it looks at once when the owner comes back to it

#### Scenario: a form is half typed
- WHEN the desk types in a form and an alert comes in
- THEN the form stays open with its words

#### Scenario: a test alert
- WHEN the owner taps "Send a test alert"
- THEN the alerts card says that it showed, and the lists are not read again for it

#### Scenario: an old page and a new service worker
- WHEN the page was opened before this update
- THEN the alert shows as before, and the page keeps its own pace

#### Scenario: still works: alerts are off on this device
- WHEN alerts are off on this device
- THEN the page looks every 15 seconds, 60 seconds and 2 minutes, as before

#### Scenario: still works: a tap on an alert
- WHEN the owner taps the alert
- THEN its page opens in the open panel, and a half-typed form asks first

#### Scenario: still works: the demo gym and the join pages
- WHEN a demo gym or a gym's join page is open on the same device
- THEN it gets no message and asks nothing
