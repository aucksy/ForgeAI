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
Every member, enquiry, staff person and trainer of the demo, and the demo gym itself, SHALL have a phone number of the kind +91 98765 and five digits. No two members SHALL have the same number, and no member and no enquiry SHALL have a number of the gym or its staff. No code and no message text of the demo SHALL hold a member's phone number.

#### Scenario: One kind of number
- **WHEN** the demo gym is made for any day
- **THEN** each number in it is of the one kind, each member has their own, and no enquiry has the number of the gym or of a staff person

#### Scenario: A joined enquiry and its member
- **WHEN** an enquiry of the demo became a member
- **THEN** the enquiry and the member have the same number

#### Scenario: The member card and the message texts
- **WHEN** a visitor opens the card of a member, or any WhatsApp button of the demo
- **THEN** the QR code holds the member's id only, the card shows the mobile with hidden digits, and the text has no phone number of a member

#### Scenario: still works: the facts of the demo
- **WHEN** the demo gym is made two times for one day
- **THEN** its names, plans, dates, amounts and receipt numbers are the same both times, and the same as on main

### Requirement: WhatsApp opens with the text only
On the demo page (/demo), a WhatsApp button SHALL open WhatsApp with the text and no receiver, also when the panel opens it by itself after a tap. A button with no text of its own SHALL open it with "Hello". A call or SMS button SHALL open nothing and SHALL say so in the demo bar.

#### Scenario: A WhatsApp button
- **WHEN** a visitor taps a WhatsApp button on any page of the demo
- **THEN** WhatsApp opens with the text typed in and asks who to send it to

#### Scenario: A WhatsApp button with no text of its own
- **WHEN** a visitor taps "Message" beside a member on Today or on Visits
- **THEN** WhatsApp opens with the text "Hello" and asks who to send it to

#### Scenario: A WhatsApp button that the page opens itself
- **WHEN** a visitor sends the member card, the app link or the next message of a list on WhatsApp
- **THEN** WhatsApp opens with the text only

#### Scenario: Numbers in plain text on an iPhone
- **WHEN** a visitor opens the demo on an iPhone
- **THEN** a number in plain text is no call link

#### Scenario: A person the visitor added
- **WHEN** a visitor adds a member with any number and taps WhatsApp on that member
- **THEN** WhatsApp opens with the text only

#### Scenario: A call button
- **WHEN** a visitor taps "Call" on an enquiry in the demo
- **THEN** no call starts, and the demo bar says "This is the demo gym, so this does nothing here. It works in your own gym." for 5 seconds

#### Scenario: still works: WhatsApp and calls in a real gym
- **WHEN** a desk person of a real gym taps WhatsApp or "Call" on a member
- **THEN** the chat or the call of that member opens, as before

### Requirement: The practice gym of a new owner opens WhatsApp with the text only
The practice gym is the sample gym that "Start demo", "Load demo gym" or "Open the demo without the shop" opens in the panel. In it, a WhatsApp button for a person of that gym SHALL open WhatsApp with the text and no receiver, and a call or SMS button for that person SHALL open nothing and SHALL say so. This SHALL end when the person leaves the practice gym. It SHALL never be on in a real gym.

#### Scenario: WhatsApp in the practice gym
- **WHEN** a new owner taps a WhatsApp button for a member or an enquiry of the practice gym
- **THEN** WhatsApp opens with the text typed in and asks who to send it to

#### Scenario: A call button in the practice gym
- **WHEN** a new owner taps the number or "Call" of a person of the practice gym
- **THEN** no call starts, and a short message says "This is the demo gym, so this does nothing here. It works in your own gym." for 5 seconds

#### Scenario: Leaving the practice gym
- **WHEN** the owner taps "Erase and start fresh" or "Start over", or signs in to an own gym, and adds a member there
- **THEN** WhatsApp and "Call" on that member open the chat and the call of that member, with no new page load

#### Scenario: still works: "Verify with WhatsApp" from the practice gym
- **WHEN** a person in the practice gym taps "Your gym is already online? Sign in instead" and verifies with WhatsApp
- **THEN** WhatsApp opens on the chat with MettleUp with the message typed in, as before

#### Scenario: still works: WhatsApp and calls of a real gym in the panel
- **WHEN** an owner or a desk person of a real gym, online or only in this browser, also one with the name of the sample gym, taps WhatsApp or "Call" on a member or an enquiry
- **THEN** the chat or the call of that person opens, as before

### Requirement: The practice gym stays in this browser
A practice gym SHALL never be put online, also when a sign-in on this device stopped half-way.

#### Scenario: A sign-in that stopped half-way, then the practice gym
- **WHEN** "Put gym online" stopped half-way and the owner then taps "Load demo gym"
- **THEN** Settings shows "This is the demo gym" with no "Finish going online", and nothing more goes up; after "Erase and start fresh" the button "Finish going online" is there again

#### Scenario: The practice gym opened in another tab
- **WHEN** another tab loads the practice gym while "Put gym online" is on the screen, and the owner taps it
- **THEN** nothing of the practice gym goes up, and the card says "This is the demo gym. Its members are made up, so they can’t be put online. First tap “Erase and start fresh” at the bottom of this page."

#### Scenario: still works: a new owner puts the own gym online
- **WHEN** a new owner sets up an own gym in this browser for the first time and taps "Put gym online"
- **THEN** the gym goes online with its members, and the owner is signed in, as before

#### Scenario: still works: going online goes on after a stop
- **WHEN** "Put gym online" of an own gym stopped half-way and the internet is back
- **THEN** "Finish going online" ends the same move with nothing lost and nothing two times

### Requirement: The bell works in the demo
The demo SHALL show the panel's bell with the open jobs of the demo gym. A job SHALL leave the list when it is done on its own page. The bell SHALL show the gym's alerts only, with no MettleUp news.

#### Scenario: The owner opens the bell
- **WHEN** a visitor opens the demo as the owner
- **THEN** the bell says 13 before it is opened, 12 once its news line was seen, and it lists the jobs under "Do now" and "Do today", the news under "For your info", and "History"

#### Scenario: The front desk opens the bell
- **WHEN** a visitor opens the demo as the front desk
- **THEN** the bell says 10 before it is opened and 9 after, with no complaint and no workout question

#### Scenario: A job is done
- **WHEN** the visitor marks a new shop order as ready
- **THEN** within 5 seconds the bell's number is one lower, and the order stands in "History"

#### Scenario: "Call later" on a join request
- **WHEN** the visitor taps "Call later" on a person who asked to join online and picks a later day
- **THEN** within 5 seconds the bell's number is one lower, and the line stands in "History" with "Their next call was moved to a later day."

#### Scenario: "Call later" and a request to be added
- **WHEN** the day to call a person who asked the gym to add them is moved to a later day
- **THEN** the line stays in the bell until the person is added or the request is closed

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
- **THEN** no message, order, question or join request has a time that is still to come

#### Scenario: A device that allows alerts
- **WHEN** a person whose device allows alerts for a real gym uses the demo
- **THEN** the demo makes no sound and shows no pop-up on the device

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

#### Scenario: still works: "Turn on alerts" in a real gym
- **WHEN** something waits in a real gym and this browser was not asked about alerts yet
- **THEN** "Needs you" has the button "Turn on alerts", as before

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
