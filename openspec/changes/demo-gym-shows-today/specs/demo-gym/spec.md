# demo-gym

## ADDED Requirements

### Requirement: The demo stays locked in (today)
The demo page SHALL keep everything in the memory of the page. It SHALL NOT call the gym server or the Worker, and it SHALL NOT read, change or sign out the gym of this device. The demo bar SHALL stand on every page.

#### Scenario: still works: nothing leaves the demo
- **WHEN** a visitor opens every main page of the demo and uses the bell
- **THEN** no request goes to the gym server or to the Worker, and the demo bar is on each page

#### Scenario: still works: the gym of this device is untouched
- **WHEN** a person who is signed in to a real gym opens the demo, uses the bell and goes back
- **THEN** the storage of this device is the same as before, except the dark or light choice

#### Scenario: A reload starts the demo again
- **WHEN** a visitor finishes a job from the bell and loads the page again
- **THEN** the bell shows its first list again

### Requirement: The demo's made-up numbers are all of one kind
Every member, enquiry, staff person and trainer of the demo, and the demo gym itself, SHALL have a phone number of the kind +91 98765 and five digits. No two members SHALL have the same number.

#### Scenario: One kind of number
- **WHEN** the demo gym is made for any day
- **THEN** each number in it is of the one kind, and each member has their own

#### Scenario: A joined enquiry and its member
- **WHEN** an enquiry of the demo became a member
- **THEN** the enquiry and the member have the same number

#### Scenario: still works: the facts of the demo
- **WHEN** the demo gym is made two times for one day
- **THEN** its names, plans, dates, amounts and receipt numbers are the same both times, and the same as on main

### Requirement: WhatsApp opens with the text only
In the demo, a WhatsApp button SHALL open WhatsApp with the text and no receiver. A call or SMS button SHALL open nothing and SHALL say so in the demo bar.

#### Scenario: A WhatsApp button
- **WHEN** a visitor taps a WhatsApp button on any page of the demo
- **THEN** WhatsApp opens with the text typed in and asks who to send it to

#### Scenario: A person the visitor added
- **WHEN** a visitor adds a member with any number and taps WhatsApp on that member
- **THEN** WhatsApp opens with the text only

#### Scenario: A call button
- **WHEN** a visitor taps "Call" on an enquiry in the demo
- **THEN** no call starts, and the demo bar says "This is the demo gym, so this does nothing here. It works in your own gym." for 5 seconds

#### Scenario: still works: WhatsApp and calls in a real gym
- **WHEN** a desk person of a real gym taps WhatsApp or "Call" on a member
- **THEN** the chat or the call of that member opens, as before

### Requirement: The bell works in the demo
The demo SHALL show the panel's bell with the open jobs of the demo gym. A job SHALL leave the list when it is done on its own page. The bell SHALL show the gym's alerts only, with no MettleUp news.

#### Scenario: The owner opens the bell
- **WHEN** a visitor opens the demo as the owner
- **THEN** the bell says 13, and it lists the jobs under "Do now" and "Do today", the news under "For your info", and "History"

#### Scenario: The front desk opens the bell
- **WHEN** a visitor opens the demo as the front desk
- **THEN** the bell says 10, with no complaint and no workout question

#### Scenario: A job is done
- **WHEN** the visitor marks a new shop order as ready
- **THEN** within 5 seconds the bell's number is one lower, and the order stands in "History"

#### Scenario: A card opens its own row
- **WHEN** the visitor taps "Review" on a plan request in the bell
- **THEN** Today opens at that person's request

#### Scenario: Remove and Undo
- **WHEN** the visitor taps the X on a card, and then "Undo"
- **THEN** the card leaves the list at once, and it comes back at its place

#### Scenario: No MettleUp news in the demo
- **WHEN** a visitor opens the bell in the demo
- **THEN** there is no "What's new" and no "From MettleUp" part in it

#### Scenario: Opened early in the morning
- **WHEN** a visitor opens the demo at 5 in the morning
- **THEN** no message, order or question has a time that is still to come

#### Scenario: still works: the bell of a real gym
- **WHEN** an owner or a desk person of a real gym opens the bell
- **THEN** it is the same as before, with "What's new" and "From MettleUp"

#### Scenario: still works: "Start demo" on the welcome page
- **WHEN** a person taps "Start demo" on the welcome page
- **THEN** the sample gym opens as before, with the same members and numbers

### Requirement: The news from members is on Today in the demo
Today SHALL show "Latest from your members" with at most 5 lines of the last 24 hours.

#### Scenario: The newest lines
- **WHEN** a visitor opens Today in the demo
- **THEN** the card shows 5 lines, the newest first, and each line opens its own page

#### Scenario: A device with no choice about alerts yet
- **WHEN** a visitor opens Today in the demo on a new device
- **THEN** "Needs you" has no button "Turn on alerts", and the browser asks nothing

### Requirement: One number for the same thing
In the demo, the number on the menu for Member messages SHALL be the number of messages that this person can see and that wait.

#### Scenario: The front desk's messages
- **WHEN** a visitor opens the demo as the front desk
- **THEN** Member messages says 2, and the page lists 2 that wait

### Requirement: The demo says only what is true
A part that is switched off for real gyms SHALL NOT look live in the demo. The sales script SHALL say only what the demo and a real gym do.

#### Scenario: The sales script
- **WHEN** the owner reads the sales script
- **THEN** it has a line about the bell, it says that people join with a link or QR, and it says that an offer goes to members in the app
