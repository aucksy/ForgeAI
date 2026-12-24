## ADDED Requirements

### Requirement: The invite page is reached from Today, More and the menu (today)
The panel SHALL keep its ways to Invite members: a quick button and the gym code card on Today, More on a phone, and the menu on a computer.

#### Scenario: still works: the quick buttons on Today
- **WHEN** a person taps "Invite poster" among the quick buttons, or changes the order of the quick buttons
- **THEN** both work as before

### Requirement: An invite button on every page (F586)
The panel SHALL show a button at the bottom right of every page for the owner and the front desk of every gym. One tap SHALL open Invite members.

#### Scenario: the owner on a computer (his words)
- **WHEN** the owner is on any page and the AI Assistant is on
- **THEN** "Invite & QR poster" stands above the "AI Assistant" button with a 12 px gap, and one tap opens Invite members

#### Scenario: the owner on a phone
- **WHEN** the owner is on any page of a 360 px phone
- **THEN** "Invite poster" stands above the "AI Assistant" button, above the bottom bar, and nothing lies over either button

#### Scenario: no AI Assistant
- **WHEN** the gym has no AI Assistant, or the front desk is signed in
- **THEN** the invite button stands in the AI Assistant button's place, with no empty gap

#### Scenario: a tap from far down a page
- **WHEN** a person taps the button after a long scroll
- **THEN** Invite members opens at its top, with its title on the screen

#### Scenario: the page scrolls on a phone
- **WHEN** the page scrolls down
- **THEN** the button shrinks to a 48 by 48 px QR square with the spoken name "Invite poster"; the words come back on the way up

#### Scenario: a button of the page is under it on a phone (F596)
- **WHEN** the page rests and a button of the page stands under the words of the invite button
- **THEN** the invite button is the 48 by 48 px QR square, the button of the page can be tapped, and the words come back over free space

#### Scenario: hidden when it would be in the way
- **WHEN** a sheet, a toast or the AI side panel is open, a payment QR stands on the page (F596), a phone's text box has the focus, or the page is Invite members, the check-in poster or the AI Assistant
- **THEN** the button is not shown, and it comes back when that ends

#### Scenario: Hinglish
- **WHEN** the panel is in Hinglish
- **THEN** the words are "Invite poster" on a phone and "Invite aur QR poster" on a computer, and nothing runs past the edge

#### Scenario: the demo gym
- **WHEN** a visitor is in the demo gym
- **THEN** there is no invite button

#### Scenario: still works: the end of every page
- **WHEN** a person scrolls to the end of a page
- **THEN** the last words stand higher than the invite button

#### Scenario: still works: the AI Assistant button
- **WHEN** the owner uses the AI Assistant's button and side panel
- **THEN** place, size, shrinking and hiding are as before

#### Scenario: still works: the demo gym
- **WHEN** a visitor uses the demo gym
- **THEN** its pages are as before

#### Scenario: still works: the help article
- **WHEN** a person reads "Put up the join poster so members join in the app"
- **THEN** step 1 names the new button and Invite members, and the other steps are as before
